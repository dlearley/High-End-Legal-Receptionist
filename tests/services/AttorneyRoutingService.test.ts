import { AttorneyRoutingService } from '../../src/services/AttorneyRoutingService';
import { AttorneyModel } from '../../src/models/Attorney';
import { CallerModel } from '../../src/models/Caller';
import { PracticeArea, UrgencyLevel, SeniorityLevel, AvailabilityStatus } from '../../src/types';

// Mock the models
jest.mock('../../src/models/Attorney');
jest.mock('../../src/models/Caller');

describe('AttorneyRoutingService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('suggestOptimalAttorney', () => {
    const mockCaller = {
      id: 'caller-123',
      firstName: 'John',
      lastName: 'Doe',
      isVip: false,
      caseHistory: [],
      interactionTimeline: [],
      preferences: {},
      flags: {}
    };

    const mockAttorneys = [
      {
        id: 'attorney-1',
        name: 'John Smith',
        practiceAreas: [PracticeArea.LITIGATION],
        seniorityLevel: SeniorityLevel.SENIOR_PARTNER,
        currentAvailability: AvailabilityStatus.AVAILABLE,
        isOnCall: true,
        vipClientRelationships: [],
        billableRate: 750,
        maxConcurrentCases: 15,
        currentCaseLoad: 8,
        specializationScore: { [PracticeArea.LITIGATION]: 0.95 }
      },
      {
        id: 'attorney-2',
        name: 'Sarah Johnson',
        practiceAreas: [PracticeArea.LITIGATION, PracticeArea.CORPORATE],
        seniorityLevel: SeniorityLevel.PARTNER,
        currentAvailability: AvailabilityStatus.AVAILABLE,
        isOnCall: false,
        vipClientRelationships: [],
        billableRate: 650,
        maxConcurrentCases: 12,
        currentCaseLoad: 6,
        specializationScore: { [PracticeArea.LITIGATION]: 0.85 }
      }
    ];

    it('should suggest the optimal attorney based on weighted scoring', async () => {
      const routingRequest = {
        callerId: 'caller-123',
        caseType: 'Breach of Contract',
        practiceArea: PracticeArea.LITIGATION,
        urgency: UrgencyLevel.HIGH,
        description: 'Commercial dispute case'
      };

      (CallerModel.findById as jest.Mock).mockResolvedValue(mockCaller);
      (AttorneyModel.findByPracticeArea as jest.Mock).mockResolvedValue(mockAttorneys);

      const result = await AttorneyRoutingService.suggestOptimalAttorney(routingRequest);

      expect(result).toBeDefined();
      expect(result.recommendedAttorney).toBe(mockAttorneys[0]); // Senior partner should score higher
      expect(result.score).toBeGreaterThan(0.7);
      expect(result.scoreBreakdown).toBeDefined();
      expect(result.rationale).toContain('John Smith');
      expect(result.fallbackOptions).toHaveLength(1);
      expect(result.escalationRequired).toBe(false);
    });

    it('should prioritize VIP clients for senior attorneys', async () => {
      const vipCaller = {
        ...mockCaller,
        isVip: true
      };

      const routingRequest = {
        callerId: 'caller-123',
        caseType: 'Breach of Contract',
        practiceArea: PracticeArea.LITIGATION,
        urgency: UrgencyLevel.MEDIUM,
        description: 'VIP client case'
      };

      (CallerModel.findById as jest.Mock).mockResolvedValue(vipCaller);
      (AttorneyModel.findByPracticeArea as jest.Mock).mockResolvedValue(mockAttorneys);

      const result = await AttorneyRoutingService.suggestOptimalAttorney(routingRequest);

      expect(result.scoreBreakdown.callerVipStatus).toBeGreaterThan(0.5);
      expect(result.rationale).toContain('VIP');
    });

    it('should handle emergency escalation to on-call attorneys', async () => {
      const emergencyRequest = {
        callerId: 'caller-123',
        caseType: 'Emergency Injunction',
        practiceArea: PracticeArea.LITIGATION,
        urgency: UrgencyLevel.EMERGENCY,
        description: 'Emergency legal action required'
      };

      // No available attorneys for practice area
      (CallerModel.findById as jest.Mock).mockResolvedValue(mockCaller);
      (AttorneyModel.findByPracticeArea as jest.Mock).mockResolvedValue([]);
      (AttorneyModel.getOnCallAttorneys as jest.Mock).mockResolvedValue(mockAttorneys);

      const result = await AttorneyRoutingService.suggestOptimalAttorney(emergencyRequest);

      expect(result.recommendedAttorney).toBe(mockAttorneys[0]);
      expect(result.escalationRequired).toBe(true);
      expect(result.rationale).toContain('Emergency escalation');
    });

    it('should throw error when no attorneys are available', async () => {
      const routingRequest = {
        callerId: 'caller-123',
        caseType: 'Breach of Contract',
        practiceArea: PracticeArea.LITIGATION,
        urgency: UrgencyLevel.MEDIUM,
        description: 'Test case'
      };

      (CallerModel.findById as jest.Mock).mockResolvedValue(mockCaller);
      (AttorneyModel.findByPracticeArea as jest.Mock).mockResolvedValue([]);
      (AttorneyModel.getOnCallAttorneys as jest.Mock).mockResolvedValue([]);

      await expect(AttorneyRoutingService.suggestOptimalAttorney(routingRequest))
        .rejects.toThrow('No available attorneys found');
    });
  });

  describe('getFallbackAttorney', () => {
    it('should return fallback attorney when primary is unavailable', async () => {
      const routingRequest = {
        callerId: 'caller-123',
        caseType: 'Breach of Contract',
        practiceArea: PracticeArea.LITIGATION,
        urgency: UrgencyLevel.MEDIUM,
        description: 'Test case'
      };

      const mockAttorneys = [
        { id: 'attorney-1', name: 'John Smith' },
        { id: 'attorney-2', name: 'Sarah Johnson' }
      ];

      (CallerModel.findById as jest.Mock).mockResolvedValue({});
      (AttorneyModel.findByPracticeArea as jest.Mock).mockResolvedValue(mockAttorneys);

      const fallback = await AttorneyRoutingService.getFallbackAttorney(
        routingRequest,
        ['attorney-1']
      );

      expect(fallback).toEqual(mockAttorneys[1]);
    });

    it('should return null when no fallback attorneys are available', async () => {
      const routingRequest = {
        callerId: 'caller-123',
        caseType: 'Breach of Contract',
        practiceArea: PracticeArea.LITIGATION,
        urgency: UrgencyLevel.MEDIUM,
        description: 'Test case'
      };

      (CallerModel.findById as jest.Mock).mockResolvedValue({});
      (AttorneyModel.findByPracticeArea as jest.Mock).mockResolvedValue([]);
      (AttorneyModel.getOnCallAttorneys as jest.Mock).mockResolvedValue([]);

      const fallback = await AttorneyRoutingService.getFallbackAttorney(
        routingRequest,
        ['attorney-1']
      );

      expect(fallback).toBeNull();
    });
  });
});