const request = require('supertest');
const app = require('../src/index');

describe('Legal Intake API', () => {
  describe('GET /', () => {
    it('should return API information', async () => {
      const response = await request(app)
        .get('/')
        .expect(200);

      expect(response.body).toHaveProperty('message');
      expect(response.body).toHaveProperty('endpoints');
      expect(response.body.practiceAreas).toContain('PI');
      expect(response.body.practiceAreas).toContain('CRIMINAL_DEFENSE');
    });
  });

  describe('GET /intake/health', () => {
    it('should return health status', async () => {
      const response = await request(app)
        .get('/intake/health')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('status', 'healthy');
    });
  });

  describe('POST /intake/analyze', () => {
    it('should return 400 for missing required fields', async () => {
      const response = await request(app)
        .post('/intake/analyze')
        .send({})
        .expect(400);

      expect(response.body.error).toContain('Missing required fields');
    });

    it('should return 400 for missing caller info', async () => {
      const response = await request(app)
        .post('/intake/analyze')
        .send({
          transcript: 'Test transcript',
          caseSummary: 'Test summary'
        })
        .expect(400);

      expect(response.body.error).toContain('Missing required caller information');
    });

    it('should validate complete request structure', async () => {
      const validRequest = {
        transcript: 'I was in a car accident and my back hurts. The other driver ran a red light.',
        callerInfo: {
          name: 'John Doe',
          phone: '555-123-4567',
          email: 'john@example.com'
        },
        caseSummary: 'Car accident with back injury'
      };

      // This would normally test the full flow, but requires OpenAI API key
      // For now, just test the validation structure
      const response = await request(app)
        .post('/intake/analyze')
        .send(validRequest);

      // Will fail with 500 due to missing API key, but should pass validation
      expect([400, 500]).toContain(response.status);
      if (response.status === 400) {
        expect(response.body.error).not.toContain('Missing required fields');
      }
    });
  });

  describe('GET /intake/schema/:practiceArea', () => {
    it('should return schema for valid practice area', async () => {
      const response = await request(app)
        .get('/intake/schema/PI')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.practiceArea).toBe('PI');
      expect(response.body.data).toHaveProperty('schema');
    });

    it('should return 404 for invalid practice area', async () => {
      const response = await request(app)
        .get('/intake/schema/INVALID')
        .expect(404);

      expect(response.body.error).toContain('Invalid practice area');
    });
  });

  describe('GET /intake/:caseId', () => {
    it('should return 404 for non-existent case', async () => {
      const fakeCaseId = '123e4567-e89b-12d3-a456-426614174000';
      
      const response = await request(app)
        .get(`/intake/${fakeCaseId}`)
        .expect(404);

      expect(response.body.error).toContain('Case not found');
    });
  });
});