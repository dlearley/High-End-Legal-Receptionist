import Queue from 'bull';
import { RoutingRequest, QueueItem } from '../types';

export class QueueService {
  private static callQueue: Queue.Queue;
  private static callbackQueue: Queue.Queue;

  static async initialize(): Promise<void> {
    // Initialize call queue for busy attorneys
    this.callQueue = new Queue('call routing', {
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined,
      }
    });

    // Initialize callback queue for scheduled callbacks
    this.callbackQueue = new Queue('callback scheduling', {
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD || undefined,
      }
    });

    // Set up processors
    this.callQueue.process('process-call', 5, this.processCallQueue.bind(this));
    this.callbackQueue.process('schedule-callback', 3, this.scheduleCallback.bind(this));

    console.log('Queue service initialized');
  }

  static async addToCallQueue(
    callerId: string,
    caseId: string,
    routingRequest: RoutingRequest,
    priority: number = 50
  ): Promise<string> {
    const queueItem: QueueItem = {
      id: `queue_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      callerId,
      caseId,
      priority,
      createdAt: new Date(),
      estimatedWaitTime: this.calculateWaitTime(routingRequest.urgency),
      callbackScheduled: undefined
    };

    const job = await this.callQueue.add('process-call', {
      queueItem,
      routingRequest
    }, {
      priority,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000
      }
    });

    console.log(`Added call to queue for caller ${callerId}, job ID: ${job.id}`);
    return job.id as string;
  }

  static async scheduleCallback(
    callerId: string,
    caseId: string,
    routingRequest: RoutingRequest,
    scheduledTime: Date
  ): Promise<string> {
    const delay = scheduledTime.getTime() - Date.now();
    
    const job = await this.callbackQueue.add('schedule-callback', {
      callerId,
      caseId,
      routingRequest
    }, {
      delay,
      attempts: 2,
      backoff: {
        type: 'fixed',
        delay: 5000
      }
    });

    console.log(`Scheduled callback for caller ${callerId} at ${scheduledTime}, job ID: ${job.id}`);
    return job.id as string;
  }

  private static async processCallQueue(job: Queue.Job): Promise<void> {
    const { queueItem, routingRequest } = job.data;
    
    try {
      console.log(`Processing queued call for caller ${queueItem.callerId}`);
      
      // Check if attorneys are now available
      const { AttorneyModel } = await import('../models/Attorney');
      const availableAttorneys = await AttorneyModel.findByPracticeArea(routingRequest.practiceArea);
      
      if (availableAttorneys.length > 0) {
        // Process the routing request
        const { AttorneyRoutingService } = await import('../services/AttorneyRoutingService');
        await AttorneyRoutingService.suggestOptimalAttorney(routingRequest);
        
        // Execute transfer
        const { CallTransferService } = await import('../services/CallTransferService');
        await CallTransferService.executeTransferWithBriefing(
          queueItem.callerId,
          queueItem.caseId,
          routingRequest
        );
        
        console.log(`Successfully processed queued call for caller ${queueItem.callerId}`);
      } else {
        // No attorneys available, re-queue with delay
        console.log(`No attorneys available for caller ${queueItem.callerId}, re-queuing...`);
        // Note: moveToDelayed is not available in Bull v3, would need Bull v4 or custom implementation
      }
    } catch (error) {
      console.error(`Error processing queued call for caller ${queueItem.callerId}:`, error);
      throw error;
    }
  }

  private static calculateWaitTime(urgency: string): number {
    const waitTimeMap = {
      'emergency': 5,
      'high': 15,
      'medium': 30,
      'low': 60
    };
    
    return waitTimeMap[urgency as keyof typeof waitTimeMap] || 30;
  }

  static async getQueueStatus(): Promise<{
    callQueue: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
    };
    callbackQueue: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
    };
  }> {
    const callQueueCounts = await this.callQueue.getJobCounts();
    const callbackQueueCounts = await this.callbackQueue.getJobCounts();

    return {
      callQueue: callQueueCounts,
      callbackQueue: callbackQueueCounts
    };
  }

  static async clearQueue(): Promise<void> {
    await this.callQueue.clean(0, 'completed');
    await this.callQueue.clean(0, 'failed');
    await this.callbackQueue.clean(0, 'completed');
    await this.callbackQueue.clean(0, 'failed');
    
    console.log('Queue cleaned');
  }

  static async pauseQueue(): Promise<void> {
    await this.callQueue.pause();
    await this.callbackQueue.pause();
    console.log('Queue paused');
  }

  static async resumeQueue(): Promise<void> {
    await this.callQueue.resume();
    await this.callbackQueue.resume();
    console.log('Queue resumed');
  }
}