const request = require('supertest');
const { app } = require('../src/index');

describe('API Endpoints', () => {
  describe('Health Check', () => {
    test('GET /health should return healthy status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('healthy');
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.uptime).toBeDefined();
    });
  });

  describe('Compliance API', () => {
    describe('POST /api/compliance/check-conflict', () => {
      test('should check conflict successfully', async () => {
        const conflictRequest = {
          attorneyId: 'attorney_001',
          callerInfo: {
            name: 'John Doe',
            phone: '555-123-4567',
            email: 'john@example.com'
          }
        };

        const response = await request(app)
          .post('/api/compliance/check-conflict')
          .send(conflictRequest)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.conflictFound).toBeDefined();
        expect(response.body.data.responseTimeMs).toBeDefined();
        expect(response.body.requestId).toBeDefined();
      });

      test('should return validation error for missing attorney ID', async () => {
        const conflictRequest = {
          callerInfo: {
            name: 'John Doe'
          }
        };

        const response = await request(app)
          .post('/api/compliance/check-conflict')
          .send(conflictRequest)
          .expect(400);

        expect(response.body.error).toBe('Validation failed');
        expect(response.body.details).toBeDefined();
      });
    });

    describe('POST /api/compliance/record-disclaimer', () => {
      test('should record disclaimer successfully', async () => {
        const disclaimerRequest = {
          sessionId: 'session_001',
          attorneyId: 'attorney_001',
          disclaimerType: 'attorney_client_privilege',
          disclaimerText: 'Test disclaimer text',
          clientResponse: 'accepted'
        };

        const response = await request(app)
          .post('/api/compliance/record-disclaimer')
          .send(disclaimerRequest)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.disclaimerId).toBeDefined();
        expect(response.body.data.response).toBe('accepted');
      });

      test('should return validation error for invalid disclaimer type', async () => {
        const disclaimerRequest = {
          sessionId: 'session_002',
          attorneyId: 'attorney_001',
          disclaimerType: 'invalid_type',
          disclaimerText: 'Test disclaimer',
          clientResponse: 'accepted'
        };

        const response = await request(app)
          .post('/api/compliance/record-disclaimer')
          .send(disclaimerRequest)
          .expect(400);

        expect(response.body.error).toBe('Validation failed');
      });
    });

    describe('POST /api/compliance/record-consent', () => {
      test('should record consent successfully', async () => {
        const consentRequest = {
          userId: 'user_001',
          consentType: 'call_recording',
          consentGiven: true,
          consentText: 'I consent to call recording'
        };

        const response = await request(app)
          .post('/api/compliance/record-consent')
          .send(consentRequest)
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.consentId).toBeDefined();
        expect(response.body.data.version).toBe(1);
      });
    });

    describe('GET /api/compliance/disclaimers', () => {
      test('should return mandatory disclaimers', async () => {
        const response = await request(app)
          .get('/api/compliance/disclaimers')
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.attorneyClientPrivilege).toBeDefined();
        expect(response.body.data.recordingConsent).toBeDefined();
        expect(response.body.data.conflictAcknowledgment).toBeDefined();
      });
    });

    describe('GET /api/compliance/report', () => {
      test('should generate compliance report', async () => {
        const response = await request(app)
          .get('/api/compliance/report')
          .query({ timeframe: '7d' })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.timeframe).toBe('7d');
        expect(response.body.data.violations).toBeDefined();
        expect(response.body.data.disclaimers).toBeDefined();
        expect(response.body.data.consents).toBeDefined();
        expect(response.body.data.complianceScore).toBeDefined();
      });
    });
  });

  describe('Dashboard API', () => {
    describe('GET /api/dashboard/compliance', () => {
      test('should return compliance dashboard data', async () => {
        const response = await request(app)
          .get('/api/dashboard/compliance')
          .query({ timeframe: '30d' })
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(response.body.data.timeframe).toBe('30d');
        expect(response.body.data.summary).toBeDefined();
        expect(response.body.data.violations).toBeDefined();
        expect(response.body.data.conflictDetection).toBeDefined();
        expect(response.body.data.recentActivity).toBeDefined();
      });
    });

    describe('GET /api/dashboard/alerts', () => {
      test('should return active alerts', async () => {
        const response = await request(app)
          .get('/api/dashboard/alerts')
          .expect(200);

        expect(response.body.success).toBe(true);
        expect(Array.isArray(response.body.data)).toBe(true);
      });
    });
  });

  describe('Error Handling', () => {
    test('should return 404 for non-existent routes', async () => {
      const response = await request(app)
        .get('/api/non-existent')
        .expect(404);

      expect(response.body.error).toBe('Route not found');
      expect(response.body.requestId).toBeDefined();
    });
  });
});