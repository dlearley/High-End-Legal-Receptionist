import { AttorneyModel } from '../models/Attorney';
import { CallerModel } from '../models/Caller';
import { 
  Attorney, 
  Caller, 
  RoutingRequest, 
  RoutingDecision, 
  ScoreBreakdown,
  PracticeArea,
  UrgencyLevel,
  SeniorityLevel,
  AvailabilityStatus
} from '../types';

export class AttorneyRoutingService {
  private static readonly PRACTICE_AREA_WEIGHT = 0.40;
  private static readonly AVAILABILITY_WEIGHT = 0.25;
  private static readonly SENIORITY_WEIGHT = 0.20;
  private static readonly VIP_STATUS_WEIGHT = 0.15;

  static async suggestOptimalAttorney(request: RoutingRequest): Promise<RoutingDecision> {
    const startTime = Date.now();
    
    try {
      // Get caller information
      const caller = await CallerModel.findById(request.callerId);
      if (!caller) {
        throw new Error('Caller not found');
      }

      // Get available attorneys for the practice area
      const availableAttorneys = await AttorneyModel.findByPracticeArea(request.practiceArea);
      
      if (availableAttorneys.length === 0) {
        // Try to get on-call attorneys for emergency escalation
        const onCallAttorneys = await AttorneyModel.getOnCallAttorneys();
        if (request.urgency === UrgencyLevel.EMERGENCY && onCallAttorneys.length > 0) {
          return this.createEmergencyDecision(caller, request, onCallAttorneys);
        }
        
        throw new Error('No available attorneys found for this practice area');
      }

      // Score each attorney
      const scoredAttorneys = await Promise.all(
        availableAttorneys.map(attorney => 
          this.scoreAttorney(attorney, caller, request)
        )
      );

      // Sort by score (descending)
      scoredAttorneys.sort((a, b) => b.score - a.score);

      const bestMatch = scoredAttorneys[0];
      const fallbackOptions = scoredAttorneys.slice(1, 4); // Top 3 as fallbacks

      const decision: RoutingDecision = {
        recommendedAttorney: bestMatch.attorney,
        score: bestMatch.score,
        scoreBreakdown: bestMatch.breakdown,
        rationale: this.generateRationale(bestMatch, caller, request),
        fallbackOptions: fallbackOptions.map(option => option.attorney),
        escalationRequired: request.urgency === UrgencyLevel.EMERGENCY && bestMatch.score < 0.7
      };

      // Log routing decision for analytics
      await this.logRoutingDecision(request, decision, Date.now() - startTime);

      return decision;
    } catch (error) {
      console.error('Error in attorney routing:', error);
      throw error;
    }
  }

  private static async scoreAttorney(
    attorney: Attorney, 
    caller: Caller, 
    request: RoutingRequest
  ): Promise<{ attorney: Attorney; score: number; breakdown: ScoreBreakdown }> {
    
    // Practice Area Match (40%)
    const practiceAreaScore = this.calculatePracticeAreaScore(attorney, request.practiceArea);
    
    // Availability Score (25%)
    const availabilityScore = this.calculateAvailabilityScore(attorney);
    
    // Seniority Score (20%)
    const seniorityScore = this.calculateSeniorityScore(attorney, caller, request);
    
    // VIP Status Score (15%)
    const vipScore = this.calculateVipScore(attorney, caller);

    const totalScore = 
      practiceAreaScore * this.PRACTICE_AREA_WEIGHT +
      availabilityScore * this.AVAILABILITY_WEIGHT +
      seniorityScore * this.SENIORITY_WEIGHT +
      vipScore * this.VIP_STATUS_WEIGHT;

    return {
      attorney,
      score: totalScore,
      breakdown: {
        practiceAreaMatch: practiceAreaScore,
        availability: availabilityScore,
        seniority: seniorityScore,
        callerVipStatus: vipScore,
        total: totalScore
      }
    };
  }

  private static calculatePracticeAreaScore(attorney: Attorney, practiceArea: PracticeArea): number {
    if (!attorney.practiceAreas.includes(practiceArea)) {
      return 0;
    }
    
    // Use specialization score if available, otherwise base score
    const specializationScore = attorney.specializationScore?.[practiceArea] || 0.7;
    
    // Boost for primary practice area
    const isPrimaryArea = attorney.practiceAreas[0] === practiceArea;
    const primaryBonus = isPrimaryArea ? 0.2 : 0;
    
    return Math.min(1.0, specializationScore + primaryBonus);
  }

  private static calculateAvailabilityScore(attorney: Attorney): number {
    switch (attorney.currentAvailability) {
      case AvailabilityStatus.AVAILABLE:
        // Factor in current case load
        const loadRatio = attorney.currentCaseLoad / attorney.maxConcurrentCases;
        return Math.max(0.6, 1.0 - loadRatio * 0.4);
      
      case AvailabilityStatus.BUSY:
        // Lower score but still viable
        return 0.4;
      
      case AvailabilityStatus.IN_COURT:
        // Available for urgent matters only
        return 0.2;
      
      case AvailabilityStatus.ON_VACATION:
        // Only for emergencies
        return 0.1;
      
      case AvailabilityStatus.UNAVAILABLE:
      default:
        return 0;
    }
  }

  private static calculateSeniorityScore(attorney: Attorney, caller: Caller, request: RoutingRequest): number {
    const seniorityScores = {
      [SeniorityLevel.JUNIOR]: 0.3,
      [SeniorityLevel.ASSOCIATE]: 0.5,
      [SeniorityLevel.SENIOR_ASSOCIATE]: 0.7,
      [SeniorityLevel.PARTNER]: 0.9,
      [SeniorityLevel.SENIOR_PARTNER]: 1.0
    };

    let score = seniorityScores[attorney.seniorityLevel];

    // Adjust based on case complexity and caller VIP status
    if (caller.isVip) {
      // VIP clients get more senior attorneys
      if (attorney.seniorityLevel === SeniorityLevel.PARTNER || 
          attorney.seniorityLevel === SeniorityLevel.SENIOR_PARTNER) {
        score = Math.min(1.0, score + 0.1);
      } else if (attorney.seniorityLevel === SeniorityLevel.JUNIOR) {
        score = Math.max(0.1, score - 0.2);
      }
    }

    // Emergency cases need senior attorneys
    if (request.urgency === UrgencyLevel.EMERGENCY) {
      if (attorney.seniorityLevel === SeniorityLevel.SENIOR_PARTNER ||
          attorney.seniorityLevel === SeniorityLevel.PARTNER) {
        score = Math.min(1.0, score + 0.15);
      }
    }

    return score;
  }

  private static calculateVipScore(attorney: Attorney, caller: Caller): number {
    if (!caller.isVip) {
      return 0.5; // Neutral score for regular clients
    }

    // Check if attorney has existing relationship with this VIP client
    const hasExistingRelationship = attorney.vipClientRelationships.includes(caller.id);
    
    if (hasExistingRelationship) {
      return 1.0; // Perfect match for existing VIP relationship
    }

    // Check if attorney handles VIP clients
    const handlesVipClients = attorney.vipClientRelationships.length > 0;
    
    if (handlesVipClients) {
      return 0.8; // Good match for VIP-capable attorney
    }

    // Senior attorneys can handle VIPs even if no prior experience
    if (attorney.seniorityLevel === SeniorityLevel.PARTNER ||
        attorney.seniorityLevel === SeniorityLevel.SENIOR_PARTNER) {
      return 0.6;
    }

    return 0.3; // Less optimal for VIP clients
  }

  private static generateRationale(
    bestMatch: { attorney: Attorney; breakdown: ScoreBreakdown },
    caller: Caller,
    request: RoutingRequest
  ): string {
    const { attorney, breakdown } = bestMatch;
    
    let rationale = `Selected ${attorney.name} (${attorney.seniorityLevel}) based on: `;
    
    // Practice area rationale
    if (breakdown.practiceAreaMatch >= 0.8) {
      rationale += `strong expertise in ${request.practiceArea} (${Math.round(breakdown.practiceAreaMatch * 100)}% match); `;
    } else {
      rationale += `relevant experience in ${request.practiceArea} (${Math.round(breakdown.practiceAreaMatch * 100)}% match); `;
    }

    // Availability rationale
    if (breakdown.availability >= 0.8) {
      rationale += `excellent availability (${Math.round(breakdown.availability * 100)}%); `;
    } else if (breakdown.availability >= 0.5) {
      rationale += `moderate availability (${Math.round(breakdown.availability * 100)}%); `;
    } else {
      rationale += `limited availability (${Math.round(breakdown.availability * 100)}%); `;
    }

    // VIP rationale
    if (caller.isVip) {
      if (breakdown.callerVipStatus >= 0.8) {
        rationale += `established VIP client relationship; `;
      } else if (breakdown.callerVipStatus >= 0.6) {
        rationale += `VIP-capable attorney; `;
      }
    }

    // Urgency rationale
    if (request.urgency === UrgencyLevel.EMERGENCY) {
      rationale += `suitable for emergency escalation; `;
    }

    // Case load context
    const loadPercentage = Math.round((attorney.currentCaseLoad / attorney.maxConcurrentCases) * 100);
    rationale += `current case load: ${loadPercentage}% (${attorney.currentCaseLoad}/${attorney.maxConcurrentCases}).`;

    return rationale;
  }

  private static createEmergencyDecision(
    caller: Caller,
    request: RoutingRequest,
    onCallAttorneys: Attorney[]
  ): RoutingDecision {
    const bestAttorney = onCallAttorneys[0]; // Take most senior on-call attorney
    
    return {
      recommendedAttorney: bestAttorney,
      score: 0.8, // Emergency assignments get high priority
      scoreBreakdown: {
        practiceAreaMatch: 0.5, // May not be perfect practice area match
        availability: 1.0, // On-call means available for emergencies
        seniority: 0.9, // On-call attorneys are typically senior
        callerVipStatus: caller.isVip ? 1.0 : 0.5,
        total: 0.8
      },
      rationale: `Emergency escalation to on-call attorney ${bestAttorney.name}. Priority override for ${request.urgency} case.`,
      fallbackOptions: onCallAttorneys.slice(1, 3),
      escalationRequired: true
    };
  }

  private static async logRoutingDecision(
    request: RoutingRequest,
    decision: RoutingDecision,
    processingTime: number
  ): Promise<void> {
    // This would typically be logged to a database or analytics system
    console.log('Routing Decision:', {
      callerId: request.callerId,
      practiceArea: request.practiceArea,
      urgency: request.urgency,
      recommendedAttorney: decision.recommendedAttorney.id,
      score: decision.score,
      processingTime,
      timestamp: new Date().toISOString()
    });
  }

  static async getFallbackAttorney(request: RoutingRequest, excludedAttorneyIds: string[]): Promise<Attorney | null> {
    const availableAttorneys = await AttorneyModel.findByPracticeArea(request.practiceArea);
    
    const filteredAttorneys = availableAttorneys.filter(
      attorney => !excludedAttorneyIds.includes(attorney.id)
    );

    if (filteredAttorneys.length === 0) {
      // Try on-call attorneys as last resort
      const onCallAttorneys = await AttorneyModel.getOnCallAttorneys();
      const filteredOnCall = onCallAttorneys.filter(
        attorney => !excludedAttorneyIds.includes(attorney.id)
      );
      
      return filteredOnCall[0] || null;
    }

    // Return the best available fallback
    const caller = await CallerModel.findById(request.callerId);
    if (!caller) return null;

    const scoredAttorneys = await Promise.all(
      filteredAttorneys.map(attorney => 
        this.scoreAttorney(attorney, caller, request)
      )
    );

    scoredAttorneys.sort((a, b) => b.score - a.score);
    return scoredAttorneys[0]?.attorney || null;
  }
}