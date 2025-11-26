export interface Attorney {
  id: string;
  name: string;
  email: string;
  phone: string;
  practiceAreas: PracticeArea[];
  seniorityLevel: SeniorityLevel;
  currentAvailability: AvailabilityStatus;
  isOnCall: boolean;
  vipClientRelationships: string[];
  billableRate: number;
  maxConcurrentCases: number;
  currentCaseLoad: number;
  specializationScore: Record<string, number>;
}

export interface Caller {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone: string;
  isVip: boolean;
  preferredAttorneyId?: string;
  caseHistory: Case[];
  interactionTimeline: Interaction[];
  preferences: CallerPreferences;
  flags: CallerFlags;
  createdAt: Date;
  updatedAt: Date;
}

export interface Case {
  id: string;
  callerId: string;
  attorneyId?: string;
  practiceArea: PracticeArea;
  caseType: string;
  status: CaseStatus;
  urgency: UrgencyLevel;
  description: string;
  conflictFlags: string[];
  outcome?: CaseOutcome;
  createdAt: Date;
  updatedAt: Date;
  closedAt?: Date;
}

export interface Interaction {
  id: string;
  callerId: string;
  caseId?: string;
  attorneyId?: string;
  type: InteractionType;
  channel: InteractionChannel;
  duration?: number;
  summary?: string;
  transcript?: string;
  metadata: Record<string, any>;
  createdAt: Date;
}

export interface RoutingRequest {
  callerId: string;
  caseType: string;
  practiceArea: PracticeArea;
  urgency: UrgencyLevel;
  description: string;
  preferredAttorneyId?: string;
  conflictFlags?: string[];
}

export interface RoutingDecision {
  recommendedAttorney: Attorney;
  score: number;
  scoreBreakdown: ScoreBreakdown;
  rationale: string;
  fallbackOptions: Attorney[];
  escalationRequired: boolean;
}

export interface ScoreBreakdown {
  practiceAreaMatch: number;
  availability: number;
  seniority: number;
  callerVipStatus: number;
  total: number;
}

export interface TransferBriefing {
  callerInfo: CallerSummary;
  caseContext: CaseContext;
  urgencyInfo: UrgencyInfo;
  recommendedActions: string[];
  transferRationale: string;
}

export interface CallerSummary {
  id: string;
  name: string;
  isVip: boolean;
  previousCases: number;
  lastContact?: Date;
  preferredAttorney?: string;
  flags: string[];
}

export interface CaseContext {
  caseType: string;
  practiceArea: PracticeArea;
  description: string;
  conflictFlags: string[];
  similarCases: number;
}

export interface UrgencyInfo {
  level: UrgencyLevel;
  requiresImmediateAction: boolean;
  escalationNeeded: boolean;
}

export enum PracticeArea {
  CORPORATE = 'corporate',
  LITIGATION = 'litigation',
  REAL_ESTATE = 'real_estate',
  FAMILY_LAW = 'family_law',
  CRIMINAL = 'criminal',
  IMMIGRATION = 'immigration',
  INTELLECTUAL_PROPERTY = 'intellectual_property',
  TAX = 'tax',
  EMPLOYMENT = 'employment',
  BANKRUPTCY = 'bankruptcy'
}

export enum SeniorityLevel {
  JUNIOR = 'junior',
  ASSOCIATE = 'associate',
  SENIOR_ASSOCIATE = 'senior_associate',
  PARTNER = 'partner',
  SENIOR_PARTNER = 'senior_partner'
}

export enum AvailabilityStatus {
  AVAILABLE = 'available',
  BUSY = 'busy',
  UNAVAILABLE = 'unavailable',
  ON_VACATION = 'on_vacation',
  IN_COURT = 'in_court'
}

export enum UrgencyLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  EMERGENCY = 'emergency'
}

export enum CaseStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  PENDING = 'pending',
  CLOSED = 'closed',
  ARCHIVED = 'archived'
}

export enum CaseOutcome {
  FAVORABLE = 'favorable',
  UNFAVORABLE = 'unfavorable',
  SETTLED = 'settled',
  DISMISSED = 'dismissed',
  ONGOING = 'ongoing'
}

export enum InteractionType {
  INITIAL_CONSULTATION = 'initial_consultation',
  FOLLOW_UP = 'follow_up',
  CASE_UPDATE = 'case_update',
  DOCUMENT_REVIEW = 'document_review',
  COURT_APPEARANCE = 'court_appearance',
  GENERAL_INQUIRY = 'general_inquiry'
}

export enum InteractionChannel {
  PHONE = 'phone',
  SMS = 'sms',
  EMAIL = 'email',
  CHAT = 'chat',
  VIDEO = 'video',
  IN_PERSON = 'in_person'
}

export interface CallerPreferences {
  preferredChannel: InteractionChannel;
  preferredContactTime: string;
  language: string;
  timezone: string;
  doNotCallTimes: string[];
}

export interface CallerFlags {
  isChronicLitigant: boolean;
  potentialFraud: boolean;
  highMaintenance: boolean;
  paymentIssues: boolean;
  conflicts: string[];
}

export interface QueueItem {
  id: string;
  callerId: string;
  caseId?: string;
  priority: number;
  createdAt: Date;
  estimatedWaitTime: number;
  callbackScheduled?: Date;
}

export interface TransferEvent {
  id: string;
  callerId: string;
  fromAttorneyId?: string;
  toAttorneyId: string;
  caseId?: string;
  briefing: TransferBriefing;
  decision: RoutingDecision;
  success: boolean;
  transferTime: number;
  createdAt: Date;
}