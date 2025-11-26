import { CallerModel } from '../models/Caller';
import { CaseModel } from '../models/Case';
import { redisClient, cacheKeys } from '../config/redis';
import { 
  Caller, 
  Case, 
  Interaction, 
  InteractionChannel,
  CallerPreferences,
  CallerFlags,
  PracticeArea
} from '../types';

export class CallerMemoryService {
  static async getCallerProfile(callerId: string): Promise<Caller | null> {
    return await CallerModel.findById(callerId);
  }

  static async updateCallerMemory(callerId: string, updates: Partial<Caller>): Promise<void> {
    await CallerModel.update(callerId, updates);
    
    // Invalidate relevant caches
    await Promise.all([
      redisClient.del(cacheKeys.caller(callerId)),
      redisClient.del(cacheKeys.callerHistory(callerId))
    ]);
  }

  static async detectRepeatCaller(phone: string, email?: string): Promise<Caller | null> {
    return await CallerModel.detectRepeatCaller(phone, email);
  }

  static async enrichCallerContext(
    callerId: string, 
    currentCase: {
      practiceArea: PracticeArea;
      caseType: string;
      description: string;
    }
  ): Promise<{
    callerInfo: Caller;
    similarCases: Case[];
    previousInteractions: Interaction[];
    patterns: {
      isChronicLitigant: boolean;
      potentialFraud: boolean;
      preferredChannels: InteractionChannel[];
      contactFrequency: number;
    };
    recommendations: string[];
  }> {
    const caller = await CallerModel.findById(callerId);
    if (!caller) {
      throw new Error('Caller not found');
    }

    // Get similar cases
    const similarCases = await CaseModel.getSimilarCases(
      callerId, 
      currentCase.practiceArea, 
      currentCase.caseType
    );

    // Get recent interactions
    const recentInteractions = caller.interactionTimeline.slice(0, 10);

    // Analyze patterns
    const patterns = await this.analyzeCallerPatterns(caller, similarCases, recentInteractions);

    // Generate recommendations
    const recommendations = this.generateRecommendations(caller, patterns, currentCase);

    return {
      callerInfo: caller,
      similarCases,
      previousInteractions: recentInteractions,
      patterns,
      recommendations
    };
  }

  private static async analyzeCallerPatterns(
    caller: Caller,
    similarCases: Case[],
    recentInteractions: Interaction[]
  ): Promise<{
    isChronicLitigant: boolean;
    potentialFraud: boolean;
    preferredChannels: InteractionChannel[];
    contactFrequency: number;
  }> {
    // Check for chronic litigant patterns
    const isChronicLitigant = this.isChronicLitigant(caller, similarCases);

    // Check for potential fraud indicators
    const potentialFraud = this.detectPotentialFraud(caller, recentInteractions);

    // Analyze preferred contact channels
    const channelFrequency = recentInteractions.reduce((acc, interaction) => {
      acc[interaction.channel] = (acc[interaction.channel] || 0) + 1;
      return acc;
    }, {} as Record<InteractionChannel, number>);

    const preferredChannels = Object.entries(channelFrequency)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 2)
      .map(([channel]) => channel as InteractionChannel);

    // Calculate contact frequency (interactions per month)
    const now = new Date();
    const threeMonthsAgo = new Date(now.getTime() - (90 * 24 * 60 * 60 * 1000));
    const recentCount = recentInteractions.filter(
      interaction => new Date(interaction.createdAt) >= threeMonthsAgo
    ).length;
    const contactFrequency = Math.round(recentCount / 3); // per month

    return {
      isChronicLitigant,
      potentialFraud,
      preferredChannels,
      contactFrequency
    };
  }

  private static isChronicLitigant(caller: Caller, similarCases: Case[]): boolean {
    // Check if caller has many similar cases in a short time
    const recentSimilarCases = similarCases.filter(
      case_ => {
        const caseDate = new Date(case_.createdAt);
        const oneYearAgo = new Date(Date.now() - (365 * 24 * 60 * 60 * 1000));
        return caseDate >= oneYearAgo;
      }
    );

    // Flag as chronic litigant if:
    // - More than 5 similar cases in the past year
    // - More than 10 total cases ever
    const totalCases = caller.caseHistory.length;
    
    return recentSimilarCases.length >= 5 || totalCases >= 10;
  }

  private static detectPotentialFraud(caller: Caller, interactions: Interaction[]): boolean {
    // Check for fraud indicators:
    // 1. Frequent changes in contact information
    // 2. Inconsistent case details
    // 3. Unusual urgency patterns
    // 4. Multiple similar cases with different attorneys

    const indicators = [];

    // Check for multiple attorneys in similar cases
    const attorneyVariation = new Set(
      caller.caseHistory
        .filter(case_ => case_.attorneyId)
        .map(case_ => case_.attorneyId)
    ).size;

    if (attorneyVariation > 3) {
      indicators.push('high_attorney_variation');
    }

    // Check for unusual urgency patterns
    const emergencyCases = caller.caseHistory.filter(
      case_ => case_.urgency === 'emergency'
    ).length;

    if (emergencyCases > 2) {
      indicators.push('excessive_emergency_claims');
    }

    // Check for inconsistent contact patterns
    const recentPhoneChanges = interactions.filter(
      interaction => interaction.metadata?.phone_change
    ).length;

    if (recentPhoneChanges > 1) {
      indicators.push('frequent_contact_changes');
    }

    // Flag if multiple indicators present
    return indicators.length >= 2;
  }

  private static generateRecommendations(
    caller: Caller,
    patterns: any,
    currentCase: any
  ): string[] {
    const recommendations: string[] = [];

    // VIP recommendations
    if (caller.isVip) {
      recommendations.push('Prioritize senior partner assignment');
      recommendations.push('Provide white-glove service and dedicated support');
    }

    // Chronic litigant recommendations
    if (patterns.isChronicLitigant) {
      recommendations.push('Screen for case viability carefully');
      recommendations.push('Consider conflict check escalation');
      recommendations.push('Document all interactions thoroughly');
    }

    // Fraud prevention recommendations
    if (patterns.potentialFraud) {
      recommendations.push('Enhanced identity verification required');
      recommendations.push('Escalate to senior attorney for review');
      recommendations.push('Consider retainer requirements');
    }

    // Communication preferences
    if (patterns.preferredChannels.length > 0) {
      recommendations.push(`Use preferred channels: ${patterns.preferredChannels.join(', ')}`);
    }

    // Contact frequency recommendations
    if (patterns.contactFrequency > 10) {
      recommendations.push('High-frequency client - consider dedicated case manager');
    } else if (patterns.contactFrequency < 1) {
      recommendations.push('Low-contact client - provide proactive updates');
    }

    // Practice area specific recommendations
    if (currentCase.practiceArea === PracticeArea.LITIGATION) {
      recommendations.push('Ensure conflict check completion');
      recommendations.push('Document statute of limitations');
    }

    return recommendations;
  }

  static async updateInteractionHistory(
    callerId: string,
    interaction: Omit<Interaction, 'id' | 'createdAt'>
  ): Promise<Interaction> {
    const newInteraction = await CallerModel.addInteraction(interaction);
    
    // Update caller's last contact timestamp
    await CallerModel.update(callerId, {
      updatedAt: new Date()
    });

    // Invalidate caches
    await Promise.all([
      redisClient.del(cacheKeys.caller(callerId)),
      redisClient.del(cacheKeys.callerHistory(callerId))
    ]);

    return newInteraction;
  }

  static async getCallerHistory(callerId: string, limit: number = 50): Promise<{
    cases: Case[];
    interactions: Interaction[];
    summary: {
      totalCases: number;
      openCases: number;
      totalInteractions: number;
      lastContact: Date | null;
      preferredAttorney: string | null;
    };
  }> {
    const caller = await CallerModel.findById(callerId);
    if (!caller) {
      throw new Error('Caller not found');
    }

    const cases = caller.caseHistory.slice(0, limit);
    const interactions = caller.interactionTimeline.slice(0, limit);

    const openCases = cases.filter(case_ => 
      ['open', 'in_progress', 'pending'].includes(case_.status)
    ).length;

    const lastContact = interactions.length > 0 
      ? new Date(interactions[0].createdAt)
      : null;

    // Find most frequently assigned attorney
    const attorneyFrequency = cases
      .filter(case_ => case_.attorneyId)
      .reduce((acc, case_) => {
        const attorneyId = case_.attorneyId!;
        acc[attorneyId] = (acc[attorneyId] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

    const preferredAttorney = Object.entries(attorneyFrequency)
      .sort(([, a], [, b]) => b - a)[0]?.[0] || null;

    return {
      cases,
      interactions,
      summary: {
        totalCases: cases.length,
        openCases,
        totalInteractions: interactions.length,
        lastContact,
        preferredAttorney
      }
    };
  }

  static async identifyVipClients(): Promise<Caller[]> {
    return await CallerModel.getVipCallers();
  }

  static async updateCallerPreferences(
    callerId: string,
    preferences: Partial<CallerPreferences>
  ): Promise<void> {
    const caller = await CallerModel.findById(callerId);
    if (!caller) {
      throw new Error('Caller not found');
    }

    const updatedPreferences = {
      ...caller.preferences,
      ...preferences
    };

    await CallerModel.update(callerId, {
      preferences: updatedPreferences
    });
  }

  static async addCallerFlag(
    callerId: string,
    flag: keyof CallerFlags,
    value: boolean,
    details?: string
  ): Promise<void> {
    const caller = await CallerModel.findById(callerId);
    if (!caller) {
      throw new Error('Caller not found');
    }

    const updatedFlags = {
      ...caller.flags,
      [flag]: value
    };

    // Add to conflicts if it's a conflict flag
    if (flag === 'conflicts' && details) {
      updatedFlags.conflicts = [...(updatedFlags.conflicts || []), details];
    }

    await CallerModel.update(callerId, {
      flags: updatedFlags
    });
  }
}