import { AttorneyRoutingService } from './AttorneyRoutingService';
import { CallerMemoryService } from './CallerMemoryService';
import { QueueService } from './QueueService';
import { AttorneyModel } from '../models/Attorney';
import { generateWhisperSummary } from '../config/openai';
import { 
  RoutingRequest, 
  RoutingDecision, 
  TransferBriefing, 
  TransferEvent,
  CallerSummary,
  CaseContext,
  UrgencyInfo
} from '../types';
import { AvailabilityStatus } from '../types';

export class CallTransferService {
  static async executeTransferWithBriefing(
    callerId: string,
    caseId: string,
    routingRequest: RoutingRequest
  ): Promise<{
    success: boolean;
    transferEvent: TransferEvent;
    briefing: TransferBriefing;
    transferTime: number;
  }> {
    const startTime = Date.now();

    try {
      // Get routing decision
      const routingDecision = await AttorneyRoutingService.suggestOptimalAttorney(routingRequest);

      // Generate comprehensive briefing
      const briefing = await this.generateTransferBriefing(
        callerId,
        caseId,
        routingRequest,
        routingDecision
      );

      // Execute the transfer (this would integrate with actual phone system)
      const transferSuccess = await this.performTransfer(
        callerId,
        routingDecision.recommendedAttorney.id,
        briefing
      );

      // Log the transfer event
      const transferEvent: TransferEvent = {
        id: this.generateTransferId(),
        callerId,
        toAttorneyId: routingDecision.recommendedAttorney.id,
        caseId,
        briefing,
        decision: routingDecision,
        success: transferSuccess,
        transferTime: Date.now() - startTime,
        createdAt: new Date()
      };

      await this.logTransferEvent(transferEvent);

      // Update attorney availability if transfer was successful
      if (transferSuccess) {
        await AttorneyModel.updateAvailability(
          routingDecision.recommendedAttorney.id,
          AvailabilityStatus.BUSY
        );
      }

      return {
        success: transferSuccess,
        transferEvent,
        briefing,
        transferTime: Date.now() - startTime
      };

    } catch (error) {
      console.error('Error during call transfer:', error);
      throw error;
    }
  }

  private static async generateTransferBriefing(
    callerId: string,
    _caseId: string,
    routingRequest: RoutingRequest,
    routingDecision: RoutingDecision
  ): Promise<TransferBriefing> {
    // Get caller information and context
    const callerContext = await CallerMemoryService.enrichCallerContext(
      callerId,
      {
        practiceArea: routingRequest.practiceArea,
        caseType: routingRequest.caseType,
        description: routingRequest.description
      }
    );

    const callerInfo: CallerSummary = {
      id: callerContext.callerInfo.id,
      name: `${callerContext.callerInfo.firstName} ${callerContext.callerInfo.lastName}`,
      isVip: callerContext.callerInfo.isVip,
      previousCases: callerContext.callerInfo.caseHistory.length,
      lastContact: callerContext.previousInteractions[0]?.createdAt 
        ? new Date(callerContext.previousInteractions[0].createdAt) 
        : undefined,
      preferredAttorney: callerContext.callerInfo.preferredAttorneyId,
      flags: Object.entries(callerContext.callerInfo.flags)
        .filter(([, value]) => value === true)
        .map(([key]) => key)
    };

    const caseContext: CaseContext = {
      caseType: routingRequest.caseType,
      practiceArea: routingRequest.practiceArea,
      description: routingRequest.description,
      conflictFlags: routingRequest.conflictFlags || [],
      similarCases: callerContext.similarCases.length
    };

    const urgencyInfo: UrgencyInfo = {
      level: routingRequest.urgency,
      requiresImmediateAction: routingRequest.urgency === 'emergency' || routingRequest.urgency === 'high',
      escalationNeeded: routingDecision.escalationRequired
    };

    // Generate Whisper summary using AI
    const whisperSummary = await generateWhisperSummary({
      callerInfo,
      caseContext,
      urgencyInfo,
      previousInteractions: callerContext.previousInteractions.slice(0, 3)
    });

    // Extract recommended actions from the AI summary
    const recommendedActions = this.extractActionItems(whisperSummary);

    return {
      callerInfo,
      caseContext,
      urgencyInfo,
      recommendedActions,
      transferRationale: routingDecision.rationale
    };
  }

  private static extractActionItems(whisperSummary: string): string[] {
    // Extract action items from the AI-generated summary
    const actionItemPatterns = [
      /(?:recommended|should|must|need to|consider|please)\s+([^.\n]+)/gi,
      /(?:action|next step|follow up):\s*([^.\n]+)/gi,
      /(?:immediate|urgent|priority):\s*([^.\n]+)/gi
    ];

    const actionItems: string[] = [];

    for (const pattern of actionItemPatterns) {
      const matches = whisperSummary.match(pattern);
      if (matches) {
        actionItems.push(...matches.map(match => match.trim()));
      }
    }

    // Fallback to general recommendations if no specific actions found
    if (actionItems.length === 0) {
      const sentences = whisperSummary.split(/[.!?]+/);
      const actionSentences = sentences.filter(sentence => 
        sentence.toLowerCase().includes('recommend') ||
        sentence.toLowerCase().includes('should') ||
        sentence.toLowerCase().includes('consider') ||
        sentence.toLowerCase().includes('review')
      );
      
      actionItems.push(...actionSentences.map(s => s.trim()).filter(s => s.length > 0));
    }

    return actionItems.slice(0, 5); // Limit to top 5 action items
  }

  private static async performTransfer(
    callerId: string,
    attorneyId: string,
    briefing: TransferBriefing
  ): Promise<boolean> {
    // This would integrate with the actual phone system (e.g., Twilio, Vonage, etc.)
    // For now, we'll simulate the transfer process
    
    try {
      // Simulate transfer delay
      await new Promise(resolve => setTimeout(resolve, 100));

      // In a real implementation, this would:
      // 1. Initiate call transfer via telephony API
      // 2. Inject context/briefing into the attorney's interface
      // 3. Monitor transfer success
      // 4. Handle transfer failures and fallbacks

      console.log(`Transferring caller ${callerId} to attorney ${attorneyId}`);
      console.log(`Briefing: ${JSON.stringify(briefing, null, 2)}`);

      // Simulate 99% success rate as per requirements
      return Math.random() > 0.01; // 99% success rate
    } catch (error) {
      console.error('Transfer failed:', error);
      return false;
    }
  }

  private static async logTransferEvent(transferEvent: TransferEvent): Promise<void> {
    // In a real implementation, this would be stored in a database
    console.log('Transfer Event:', {
      id: transferEvent.id,
      callerId: transferEvent.callerId,
      attorneyId: transferEvent.toAttorneyId,
      caseId: transferEvent.caseId,
      success: transferEvent.success,
      transferTime: transferEvent.transferTime,
      timestamp: transferEvent.createdAt
    });
  }

  private static generateTransferId(): string {
    return `transfer_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  static async handleTransferFailure(
    callerId: string,
    caseId: string,
    routingRequest: RoutingRequest,
    failedAttorneyId: string,
    _transferEvent: TransferEvent
  ): Promise<{
    success: boolean;
    transferEvent?: TransferEvent;
    fallbackUsed?: boolean;
    queued?: boolean;
  }> {
    try {
      // Try fallback attorneys
      const fallbackAttorney = await AttorneyRoutingService.getFallbackAttorney(
        routingRequest,
        [failedAttorneyId]
      );

      if (fallbackAttorney) {
        // Update routing request with fallback attorney
        const fallbackRequest = {
          ...routingRequest,
          preferredAttorneyId: fallbackAttorney.id
        };

        const fallbackResult = await this.executeTransferWithBriefing(
          callerId,
          caseId,
          fallbackRequest
        );

        return {
          success: fallbackResult.success,
          transferEvent: fallbackResult.transferEvent,
          fallbackUsed: true
        };
      } else {
        // No fallback available - queue the call
        await this.queueCallForLater(callerId, caseId, routingRequest);
        
        return {
          success: false,
          queued: true
        };
      }
    } catch (error) {
      console.error('Error handling transfer failure:', error);
      
      // Last resort - queue the call
      await this.queueCallForLater(callerId, caseId, routingRequest);
      
      return {
        success: false,
        queued: true
      };
    }
  }

  private static async queueCallForLater(
    callerId: string,
    caseId: string,
    routingRequest: RoutingRequest
  ): Promise<void> {
    try {
      const priority = this.calculateQueuePriority(routingRequest.urgency);
      
      await QueueService.addToCallQueue(callerId, caseId, routingRequest, priority);
      
      console.log(`Call queued for caller ${callerId} with priority ${priority}`);
      
      // In a real implementation, this would also:
      // 1. Send confirmation to caller with estimated wait time
      // 2. Offer callback scheduling option
      // 3. Update caller's interaction history
    } catch (error) {
      console.error('Error queuing call:', error);
      throw error;
    }
  }

  private static calculateQueuePriority(urgency: string): number {
    const priorityMap = {
      'emergency': 100,
      'high': 75,
      'medium': 50,
      'low': 25
    };
    
    return priorityMap[urgency as keyof typeof priorityMap] || 50;
  }

  private static calculateWaitTime(urgency: string): number {
    // Estimated wait time in minutes
    const waitTimeMap = {
      'emergency': 5,
      'high': 15,
      'medium': 30,
      'low': 60
    };
    
    return waitTimeMap[urgency as keyof typeof waitTimeMap] || 30;
  }

  static async getTransferStatistics(_timeRange: {
    startTime: Date;
    endTime: Date;
  }): Promise<{
    totalTransfers: number;
    successfulTransfers: number;
    successRate: number;
    averageTransferTime: number;
    transfersByUrgency: Record<string, number>;
    transfersByPracticeArea: Record<string, number>;
  }> {
    // In a real implementation, this would query the database
    // For now, return mock statistics
    
    return {
      totalTransfers: 1250,
      successfulTransfers: 1238,
      successRate: 0.99,
      averageTransferTime: 150, // milliseconds
      transfersByUrgency: {
        'emergency': 45,
        'high': 280,
        'medium': 625,
        'low': 300
      },
      transfersByPracticeArea: {
        'corporate': 350,
        'litigation': 425,
        'real_estate': 200,
        'family_law': 150,
        'criminal': 125
      }
    };
  }
}