import { Router, Request, Response } from 'express';

const router = Router();

// GET /caller/{callerId} - Retrieve complete caller profile and history
router.get('/:callerId', async (req: Request, res: Response) => {
  try {
    const { callerId } = req.params;
    
    // Mock caller data
    const mockCaller = {
      id: callerId,
      firstName: 'James',
      lastName: 'Wilson',
      email: 'james.wilson@email.com',
      phone: '+1-555-1001',
      isVip: true,
      caseHistory: [
        {
          id: 'case-1',
          callerId: callerId,
          practiceArea: 'litigation',
          caseType: 'Breach of Contract',
          status: 'in_progress',
          urgency: 'high',
          description: 'Commercial dispute case',
          conflictFlags: [],
          createdAt: new Date('2024-01-10'),
          updatedAt: new Date()
        }
      ],
      interactionTimeline: [
        {
          id: 'interaction-1',
          callerId: callerId,
          type: 'initial_consultation',
          channel: 'phone',
          duration: 1800,
          summary: 'Initial consultation regarding breach of contract dispute',
          metadata: {},
          createdAt: new Date('2024-01-10')
        }
      ],
      preferences: {
        preferredChannel: 'phone',
        preferredContactTime: '09:00-17:00',
        language: 'en',
        timezone: 'America/New_York',
        doNotCallTimes: []
      },
      flags: {
        isChronicLitigant: false,
        potentialFraud: false,
        highMaintenance: false,
        paymentIssues: false,
        conflicts: []
      },
      createdAt: new Date('2024-01-01'),
      updatedAt: new Date()
    };

    res.json({
      success: true,
      data: mockCaller,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in get caller endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// POST /caller/detect - Detect repeat callers
router.post('/detect', async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, email } = req.body;
    
    if (!phone && !email) {
      return res.status(400).json({
        error: 'Validation failed',
        details: ['phone or email is required']
      });
    }

    // Mock detection logic
    const isRepeatCaller = phone === '+1-555-1001' || email === 'james.wilson@email.com';
    
    const mockCaller = isRepeatCaller ? {
      id: 'caller-123',
      firstName: 'James',
      lastName: 'Wilson',
      isVip: true
    } : null;

    res.json({
      success: true,
      data: {
        isRepeatCaller,
        caller: mockCaller
      },
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in detect repeat caller endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

// GET /caller/vip/list - Get all VIP clients
router.get('/vip/list', async (_req: Request, res: Response): Promise<void> => {
  try {
    const mockVipClients = [
      {
        id: 'caller-123',
        firstName: 'James',
        lastName: 'Wilson',
        email: 'james.wilson@email.com',
        phone: '+1-555-1001',
        isVip: true,
        caseHistory: [],
        interactionTimeline: [],
        preferences: {},
        flags: {},
        createdAt: new Date(),
        updatedAt: new Date()
      },
      {
        id: 'caller-456',
        firstName: 'Maria',
        lastName: 'Garcia',
        email: 'maria.garcia@email.com',
        phone: '+1-555-1002',
        isVip: true,
        caseHistory: [],
        interactionTimeline: [],
        preferences: {},
        flags: {},
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];

    res.json({
      success: true,
      data: mockVipClients,
      count: mockVipClients.length,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in VIP clients endpoint:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;