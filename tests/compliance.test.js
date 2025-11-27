const ComplianceService = require('../src/services/compliance');
const { getDatabase } = require('../src/database/init');

describe('ComplianceService', () => {
  let complianceService;
  let db;

  beforeAll(async () => {
    db = getDatabase();
    complianceService = new ComplianceService();
    await complianceService.initialize();
  });

  beforeEach(async () => {
    // Clean up test data
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM disclaimer_records', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM consent_records', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    await new Promise((resolve, reject) => {
      db.run('DELETE FROM compliance_violations', (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  });

  describe('recordDisclaimer', () => {
    test('should record accepted disclaimer successfully', async () => {
      const result = await complianceService.recordDisclaimer(
        'session_001',
        'attorney_001',
        'attorney_client_privilege',
        'This is a test disclaimer',
        'accepted',
        { clientId: 'client_001' }
      );

      expect(result.success).toBe(true);
      expect(result.disclaimerId).toBeDefined();
      expect(result.response).toBe('accepted');
    });

    test('should log violation for declined disclaimer', async () => {
      await complianceService.recordDisclaimer(
        'session_002',
        'attorney_001',
        'recording_consent',
        'This call may be recorded',
        'declined'
      );

      // Check if violation was logged
      const violations = await new Promise((resolve, reject) => {
        db.get(
          'SELECT COUNT(*) as count FROM compliance_violations WHERE violation_type = ?',
          ['missing_disclaimer'],
          (err, row) => {
            if (err) reject(err);
            else resolve(row.count);
          }
        );
      });

      expect(violations).toBe(1);
    });
  });

  describe('recordConsent', () => {
    test('should record consent successfully', async () => {
      const result = await complianceService.recordConsent(
        'user_001',
        'call_recording',
        true,
        'I consent to call recording'
      );

      expect(result.success).toBe(true);
      expect(result.consentId).toBeDefined();
      expect(result.version).toBe(1);
    });
  });

  describe('verifyConsent', () => {
    test('should verify valid consent', async () => {
      // First record consent
      const consentRecord = await complianceService.recordConsent(
        'user_002',
        'data_processing',
        true,
        'I consent to data processing'
      );

      // Then verify it
      const verification = await complianceService.verifyConsent(
        'user_002',
        'data_processing',
        consentRecord.consentId
      );

      expect(verification.valid).toBe(true);
      expect(verification.consentId).toBe(consentRecord.consentId);
    });

    test('should handle non-existent consent', async () => {
      const verification = await complianceService.verifyConsent(
        'user_003',
        'marketing',
        'non-existent-id'
      );

      expect(verification.valid).toBe(false);
      expect(verification.reason).toBe('No consent record found');
    });
  });

  describe('withdrawConsent', () => {
    test('should withdraw consent successfully', async () => {
      // First record consent
      await complianceService.recordConsent(
        'user_004',
        'analytics',
        true,
        'I consent to analytics'
      );

      // Then withdraw it
      const result = await complianceService.withdrawConsent('user_004', 'analytics');

      expect(result.success).toBe(true);
      expect(result.withdrawnCount).toBe(1);

      // Verify consent is no longer valid
      const verification = await complianceService.verifyConsent('user_004', 'analytics');
      expect(verification.valid).toBe(false);
    });
  });

  describe('getComplianceReport', () => {
    test('should generate compliance report', async () => {
      const report = await complianceService.getComplianceReport('7d');

      expect(report.timeframe).toBe('7d');
      expect(report.generatedAt).toBeDefined();
      expect(report.violations).toBeDefined();
      expect(report.disclaimers).toBeDefined();
      expect(report.consents).toBeDefined();
      expect(report.complianceScore).toBeGreaterThanOrEqual(0);
      expect(report.complianceScore).toBeLessThanOrEqual(100);
    });
  });

  describe('getMandatoryDisclaimers', () => {
    test('should return all mandatory disclaimers', async () => {
      const disclaimers = await complianceService.getMandatoryDisclaimers();

      expect(disclaimers.attorneyClientPrivilege).toBeDefined();
      expect(disclaimers.recordingConsent).toBeDefined();
      expect(disclaimers.conflictAcknowledgment).toBeDefined();

      expect(disclaimers.attorneyClientPrivilege.required).toBe(true);
      expect(disclaimers.recordingConsent.required).toBe(true);
      expect(disclaimers.conflictAcknowledgment.required).toBe(true);
    });
  });
});