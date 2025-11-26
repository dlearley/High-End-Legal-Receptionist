import 'dotenv/config';

// Mock external dependencies for testing
jest.mock('../src/config/openai', () => ({
  openaiClient: {
    chat: {
      completions: {
        create: jest.fn().mockResolvedValue({
          choices: [{
            message: {
              content: 'Test AI response for attorney briefing'
            }
          }]
        })
      }
    }
  },
  generateWhisperSummary: jest.fn().mockResolvedValue('Test briefing summary')
}));

jest.mock('../src/config/redis', () => ({
  redisClient: {
    connect: jest.fn().mockResolvedValue(undefined),
    get: jest.fn().mockResolvedValue(null),
    setEx: jest.fn().mockResolvedValue('OK'),
    del: jest.fn().mockResolvedValue(1),
    sAdd: jest.fn().mockResolvedValue(1),
    sRem: jest.fn().mockResolvedValue(1),
    sMembers: jest.fn().mockResolvedValue([]),
    quit: jest.fn().mockResolvedValue('OK')
  },
  cacheKeys: {
    attorney: (id: string) => `attorney:${id}`,
    caller: (id: string) => `caller:${id}`,
    routingDecision: (callerId: string, caseId: string) => `routing:${callerId}:${caseId}`,
    callerHistory: (callerId: string) => `history:${callerId}`,
    attorneyAvailability: () => 'attorney_availability',
    vipCallers: () => 'vip_callers',
  }
}));

jest.mock('../src/config/database', () => ({
  pool: {
    query: jest.fn().mockResolvedValue({ rows: [] }),
    end: jest.fn().mockResolvedValue(undefined)
  },
  initDatabase: jest.fn().mockResolvedValue(undefined)
}));

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-jwt-secret';
process.env.OPENAI_API_KEY = 'test-openai-key';

// Increase timeout for async operations
jest.setTimeout(30000);