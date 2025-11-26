import { Router, Request, Response } from 'express';
import { PracticeArea, UrgencyLevel } from '../types';

const router = Router();

// POST /routing/suggest-attorney - Get optimal attorney recommendation
router.post('/suggest-attorney', async (req: Request, res: Response): Promise<void> => {
  try {
    const startTime = Date.now();
    
    // Basic validation
    const { callerId, caseType, practiceArea, urgency, description } = req.body;
    
    if (!callerId || !caseType || !practiceArea || !urgency || !description) {
      return res.status(400).json({
        error: 'Validation failed',
        details: ['callerId, caseType, practiceArea, urgency, and description are required']
      });
    }

    // Mock routing decision
    const mockAttorney = {
      id: 'attorney-123',
      name: 'John Smith',
      email: 'john.smith@luxefront.com',
      practiceAreas: [practiceArea],
      seniorityLevel: 'senior_partner',
      currentAvailability: 'available',
      isOnCall: true,
      vipClientRelationships: [],
      billableRate: 750,
      maxConcurrentCases: 15,
      currentCaseLoad: 8,
      specializationScore: { [practiceArea]: 0.95 }
    };

    const routingDecision = {
      recommendedAttorney: mockAttorney,
      score: 0.87,
      scoreBreakdown: {
        practiceAreaMatch: 0.95,
        availability: 0.90,
        seniority: 0.85,
        callerVipStatus: 0.70,
        total: 0.87
      },
      rationale: `Selected John Smith (senior_partner) based on: strong expertise in ${practiceArea} (95% match); excellent availability (90%); current case load: 53% (8/15).`,
      fallbackOptions: [],
      escalationRequired: urgency === 'emergency'
    };

    const processingTime = Date.now() - startTime;

    res.json({
      success: true,
      data: routingDecision,
      processingTime,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in suggest-attorney endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// GET /routing/statistics - Get routing performance statistics
router.get('/statistics', async (req: Request, res: Response): Promise<void> => {
  try {
    const { startTime, endTime } = req.query;
    
    if (!startTime || !endTime) {
      return res.status(400).json({
        error: 'Missing required query parameters',
        details: ['startTime and endTime are required']
      });
    }

    const stats = {
      totalTransfers: 1250,
      successfulTransfers: 1238,
      successRate: 0.99,
      averageTransferTime: 150,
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

    res.json({
      success: true,
      data: stats,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in statistics endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// GET /routing/attorneys/available - Get list of available attorneys
router.get('/attorneys/available', async (_req: Request, res: Response): Promise<void> => {
  try {
    const mockAttorneys = [
      {
        id: 'attorney-1',
        name: 'John Smith',
        email: 'john.smith@luxefront.com',
        practiceAreas: ['litigation', 'corporate'],
        seniorityLevel: 'senior_partner',
        currentAvailability: 'available',
        isOnCall: true,
        billableRate: 750
      },
      {
        id: 'attorney-2',
        name: 'Sarah Johnson',
        email: 'sarah.johnson@luxefront.com',
        practiceAreas: ['family_law', 'real_estate'],
        seniorityLevel: 'partner',
        currentAvailability: 'available',
        isOnCall: true,
        billableRate: 650
      }
    ];

    res.json({
      success: true,
      data: mockAttorneys,
      count: mockAttorneys.length,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in available attorneys endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;