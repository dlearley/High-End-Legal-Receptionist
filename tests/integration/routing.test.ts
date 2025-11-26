import request from 'supertest';
import app from '../../src/index';

describe('Routing API Integration Tests', () => {
  describe('POST /routing/suggest-attorney', () => {
    it('should return optimal attorney suggestion', async () => {
      const routingRequest = {
        callerId: '550e8400-e29b-41d4-a716-446655440000',
        caseType: 'Breach of Contract',
        practiceArea: 'litigation',
        urgency: 'high',
        description: 'Commercial dispute regarding breach of service agreement'
      };

      const response = await request(app)
        .post('/routing/suggest-attorney')
        .send(routingRequest)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('recommendedAttorney');
      expect(response.body.data).toHaveProperty('score');
      expect(response.body.data).toHaveProperty('scoreBreakdown');
      expect(response.body.data).toHaveProperty('rationale');
      expect(response.body.data).toHaveProperty('fallbackOptions');
      expect(response.body.processingTime).toBeLessThan(200);
    });

    it('should validate request body', async () => {
      const invalidRequest = {
        callerId: 'invalid-uuid',
        caseType: '',
        practiceArea: 'invalid-area',
        urgency: 'invalid-urgency'
      };

      const response = await request(app)
        .post('/routing/suggest-attorney')
        .send(invalidRequest)
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
      expect(response.body.details).toBeInstanceOf(Array);
    });
  });

  describe('POST /routing/validate', () => {
    it('should validate routing request successfully', async () => {
      const validRequest = {
        callerId: '550e8400-e29b-41d4-a716-446655440000',
        caseType: 'Breach of Contract',
        practiceArea: 'litigation',
        urgency: 'high',
        description: 'Commercial dispute case'
      };

      const response = await request(app)
        .post('/routing/validate')
        .send(validRequest)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.valid).toBe(true);
    });
  });

  describe('GET /routing/statistics', () => {
    it('should return routing statistics', async () => {
      const startTime = '2024-01-01T00:00:00Z';
      const endTime = '2024-01-31T23:59:59Z';

      const response = await request(app)
        .get(`/routing/statistics?startTime=${startTime}&endTime=${endTime}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('totalTransfers');
      expect(response.body.data).toHaveProperty('successfulTransfers');
      expect(response.body.data).toHaveProperty('successRate');
      expect(response.body.data).toHaveProperty('averageTransferTime');
    });

    it('should require time range parameters', async () => {
      const response = await request(app)
        .get('/routing/statistics')
        .expect(400);

      expect(response.body.error).toBe('Missing required query parameters');
    });
  });

  describe('GET /routing/attorneys/available', () => {
    it('should return available attorneys', async () => {
      const response = await request(app)
        .get('/routing/attorneys/available')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.count).toBeGreaterThanOrEqual(0);
    });

    it('should filter attorneys by practice area', async () => {
      const response = await request(app)
        .get('/routing/attorneys/available?practiceArea=litigation')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
    });
  });

  describe('Health Check', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('healthy');
      expect(response.body).toHaveProperty('timestamp');
      expect(response.body).toHaveProperty('uptime');
      expect(response.body).toHaveProperty('version');
    });
  });

  describe('Root Endpoint', () => {
    it('should return API documentation', async () => {
      const response = await request(app)
        .get('/')
        .expect(200);

      expect(response.body.message).toContain('LuxeFront Legal Edition');
      expect(response.body).toHaveProperty('endpoints');
      expect(response.body.endpoints).toHaveProperty('routing');
      expect(response.body.endpoints).toHaveProperty('caller');
    });
  });
});