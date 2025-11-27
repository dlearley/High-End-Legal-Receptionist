const { getDatabase } = require('../database/init');
const { logger, logDisclaimerResponse, logConsentEvent, logViolation } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');
const EncryptionService = require('./encryption');

class ComplianceService {
  constructor() {
    this.db = getDatabase();
    this.encryptionService = new EncryptionService();
  }

  async initialize() {
    // Don't auto-initialize encryption service to avoid infinite rotation during tests
    // this.encryptionService = new EncryptionService();
    // await this.encryptionService.initialize();
  }

  async recordDisclaimer(sessionId, attorneyId, disclaimerType, disclaimerText, clientResponse, clientInfo = {}) {
    try {
      // Encrypt sensitive client information
      const encryptedClientInfo = clientInfo ? 
        await this.encryptionService.encrypt(JSON.stringify(clientInfo)) : null;

      // Record the disclaimer response
      const disclaimerRecord = await this.insertDisclaimerRecord({
        sessionId,
        attorneyId,
        clientId: clientInfo.clientId || null,
        disclaimerType,
        disclaimerText,
        clientResponse,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        encryptedData: encryptedClientInfo
      });

      // Log to audit system
      logDisclaimerResponse(sessionId, disclaimerType, clientResponse, clientInfo.clientId);

      // Check for compliance violations
      await this.checkDisclaimerCompliance(disclaimerRecord);

      return {
        success: true,
        disclaimerId: disclaimerRecord.id,
        sessionId,
        timestamp: new Date().toISOString(),
        response: clientResponse
      };

    } catch (error) {
      logger.error('Error recording disclaimer:', error);
      throw new Error('Failed to record disclaimer');
    }
  }

  async insertDisclaimerRecord(disclaimerData) {
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO disclaimer_records (
          session_id, attorney_id, client_id, disclaimer_type, 
          disclaimer_text, client_response, ip_address, user_agent
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const params = [
        disclaimerData.sessionId,
        disclaimerData.attorneyId,
        disclaimerData.clientId,
        disclaimerData.disclaimerType,
        disclaimerData.disclaimerText,
        disclaimerData.clientResponse,
        disclaimerData.ipAddress,
        disclaimerData.userAgent
      ];

      this.db.run(sql, params, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: this.lastID, ...disclaimerData });
        }
      });
    });
  }

  async checkDisclaimerCompliance(disclaimerRecord) {
    const violations = [];

    // Check if required disclaimers are missing
    if (disclaimerRecord.clientResponse === 'declined') {
      violations.push({
        type: 'missing_disclaimer',
        severity: 'critical',
        description: `Client declined ${disclaimerRecord.disclaimerType} disclaimer`,
        sessionId: disclaimerRecord.sessionId,
        attorneyId: disclaimerRecord.attorneyId
      });
    }

    // Log violations if any
    for (const violation of violations) {
      await this.logComplianceViolation(violation);
    }

    return violations;
  }

  async verifyConsent(userId, consentType, consentId = null) {
    try {
      let consentRecord;

      if (consentId) {
        // Verify specific consent record
        consentRecord = await this.getConsentRecord(consentId);
      } else {
        // Get latest consent for this user and type
        consentRecord = await this.getLatestConsent(userId, consentType);
      }

      if (!consentRecord) {
        return {
          valid: false,
          reason: 'No consent record found',
          consentId: null
        };
      }

      const isValid = consentRecord.consent_given && !consentRecord.withdrawn_at;

      // Log consent verification
      logConsentEvent(userId, consentType, 'verified', consentRecord.consent_id);

      return {
        valid: isValid,
        consentId: consentRecord.consent_id,
        givenAt: consentRecord.timestamp,
        withdrawnAt: consentRecord.withdrawn_at,
        version: consentRecord.version
      };

    } catch (error) {
      logger.error('Error verifying consent:', error);
      throw new Error('Consent verification failed');
    }
  }

  async recordConsent(userId, consentType, consentGiven, consentText, clientInfo = {}) {
    try {
      const consentId = uuidv4();
      
      // Get current version
      const latestVersion = await this.getLatestConsentVersion(userId, consentType);
      const newVersion = (latestVersion || 0) + 1;

      // Insert new consent record
      await this.insertConsentRecord({
        consentId,
        userId,
        consentType,
        consentGiven,
        consentText,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent,
        version: newVersion
      });

      // Log consent event
      logConsentEvent(userId, consentType, consentGiven ? 'given' : 'withdrawn', consentId);

      return {
        success: true,
        consentId,
        version: newVersion,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Error recording consent:', error);
      throw new Error('Failed to record consent');
    }
  }

  async insertConsentRecord(consentData) {
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO consent_records (
          consent_id, user_id, consent_type, consent_given, 
          consent_text, ip_address, user_agent, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const params = [
        consentData.consentId,
        consentData.userId,
        consentData.consentType,
        consentData.consentGiven,
        consentData.consentText,
        consentData.ipAddress,
        consentData.userAgent,
        consentData.version
      ];

      this.db.run(sql, params, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: this.lastID, ...consentData });
        }
      });
    });
  }

  async getConsentRecord(consentId) {
    return new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM consent_records WHERE consent_id = ?';
      
      this.db.get(sql, [consentId], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  async getLatestConsent(userId, consentType) {
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT * FROM consent_records 
        WHERE user_id = ? AND consent_type = ? 
        ORDER BY timestamp DESC, version DESC 
        LIMIT 1
      `;
      
      this.db.get(sql, [userId, consentType], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }

  async getLatestConsentVersion(userId, consentType) {
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT MAX(version) as max_version 
        FROM consent_records 
        WHERE user_id = ? AND consent_type = ?
      `;
      
      this.db.get(sql, [userId, consentType], (err, row) => {
        if (err) {
          reject(err);
        } else {
          resolve(row.max_version || 0);
        }
      });
    });
  }

  async withdrawConsent(userId, consentType, withdrawalReason = '') {
    try {
      // Update all active consents of this type as withdrawn
      const sql = `
        UPDATE consent_records 
        SET withdrawn_at = datetime('now')
        WHERE user_id = ? AND consent_type = ? AND withdrawn_at IS NULL
      `;

      return new Promise((resolve, reject) => {
        this.db.run(sql, [userId, consentType], function(err) {
          if (err) {
            reject(err);
          } else {
            // Log withdrawal
            logConsentEvent(userId, consentType, 'withdrawn', null);
            
            resolve({
              success: true,
              withdrawnCount: this.changes,
              timestamp: new Date().toISOString()
            });
          }
        });
      });

    } catch (error) {
      logger.error('Error withdrawing consent:', error);
      throw new Error('Failed to withdraw consent');
    }
  }

  async logComplianceViolation(violation) {
    const violationId = uuidv4();
    
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO compliance_violations (
          violation_id, violation_type, severity, description,
          affected_user_id, session_id, detected_at
        ) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      `;

      const params = [
        violationId,
        violation.type,
        violation.severity,
        violation.description,
        violation.userId || null,
        violation.sessionId || null
      ];

      this.db.run(sql, params, function(err) {
        if (err) {
          reject(err);
        } else {
          // Log to audit system
          logViolation(violation.type, violation.severity, violation.description, violation.userId);
          
          // Trigger alert for critical violations
          if (violation.severity === 'critical' || violation.severity === 'high') {
            this.triggerComplianceAlert(violationId, violation);
          }
          
          resolve({ id: this.lastID, violationId });
        }
      });
    });
  }

  async triggerComplianceAlert(violationId, violation) {
    // In a real system, this would send notifications to compliance officers
    logger.error('COMPLIANCE ALERT:', {
      violationId,
      type: violation.type,
      severity: violation.severity,
      description: violation.description,
      timestamp: new Date().toISOString()
    });

    // Update violation to mark alert as sent
    return new Promise((resolve, reject) => {
      const sql = 'UPDATE compliance_violations SET alert_sent = 1 WHERE violation_id = ?';
      
      this.db.run(sql, [violationId], (err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  async getComplianceReport(timeframe = '30d') {
    try {
      const dateFilter = this.getDateFilter(timeframe);
      
      const violations = await this.getViolations(timeframe);
      const disclaimerStats = await this.getDisclaimerStats(timeframe);
      const consentStats = await this.getConsentStats(timeframe);
      
      return {
        timeframe,
        generatedAt: new Date().toISOString(),
        violations: {
          total: violations.length,
          critical: violations.filter(v => v.severity === 'critical').length,
          high: violations.filter(v => v.severity === 'high').length,
          medium: violations.filter(v => v.severity === 'medium').length,
          low: violations.filter(v => v.severity === 'low').length,
          details: violations
        },
        disclaimers: disclaimerStats,
        consents: consentStats,
        complianceScore: this.calculateComplianceScore(violations, disclaimerStats, consentStats)
      };

    } catch (error) {
      logger.error('Error generating compliance report:', error);
      throw new Error('Failed to generate compliance report');
    }
  }

  getDateFilter(timeframe) {
    switch (timeframe) {
      case '7d': return "datetime('now', '-7 days')";
      case '30d': return "datetime('now', '-30 days')";
      case '90d': return "datetime('now', '-90 days')";
      default: return "datetime('now', '-30 days')";
    }
  }

  async getViolations(timeframe) {
    const dateFilter = this.getDateFilter(timeframe);
    
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT violation_type, severity, description, detected_at, resolved_at
        FROM compliance_violations 
        WHERE detected_at >= ${dateFilter}
        ORDER BY detected_at DESC
      `;
      
      this.db.all(sql, [], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async getDisclaimerStats(timeframe) {
    const dateFilter = this.getDateFilter(timeframe);
    
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT 
          disclaimer_type,
          COUNT(*) as total,
          SUM(CASE WHEN client_response = 'accepted' THEN 1 ELSE 0 END) as accepted,
          SUM(CASE WHEN client_response = 'declined' THEN 1 ELSE 0 END) as declined,
          SUM(CASE WHEN client_response = 'acknowledged' THEN 1 ELSE 0 END) as acknowledged
        FROM disclaimer_records 
        WHERE response_timestamp >= ${dateFilter}
        GROUP BY disclaimer_type
      `;
      
      this.db.all(sql, [], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async getConsentStats(timeframe) {
    const dateFilter = this.getDateFilter(timeframe);
    
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT 
          consent_type,
          COUNT(*) as total,
          SUM(CASE WHEN consent_given = 1 THEN 1 ELSE 0 END) as given,
          SUM(CASE WHEN consent_given = 0 THEN 1 ELSE 0 END) as denied,
          SUM(CASE WHEN withdrawn_at IS NOT NULL THEN 1 ELSE 0 END) as withdrawn
        FROM consent_records 
        WHERE timestamp >= ${dateFilter}
        GROUP BY consent_type
      `;
      
      this.db.all(sql, [], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  calculateComplianceScore(violations, disclaimerStats, consentStats) {
    let score = 100;
    
    // Deduct points for violations
    const criticalViolations = violations.filter(v => v.severity === 'critical').length;
    const highViolations = violations.filter(v => v.severity === 'high').length;
    const mediumViolations = violations.filter(v => v.severity === 'medium').length;
    
    score -= (criticalViolations * 25);
    score -= (highViolations * 15);
    score -= (mediumViolations * 5);
    
    // Bonus points for good disclaimer compliance
    const totalDisclaimers = disclaimerStats.reduce((sum, stat) => sum + stat.total, 0);
    const acceptedDisclaimers = disclaimerStats.reduce((sum, stat) => sum + stat.accepted, 0);
    
    if (totalDisclaimers > 0) {
      const acceptanceRate = acceptedDisclaimers / totalDisclaimers;
      score += Math.round(acceptanceRate * 10);
    }
    
    // Bonus points for good consent compliance
    const totalConsents = consentStats.reduce((sum, stat) => sum + stat.total, 0);
    const givenConsents = consentStats.reduce((sum, stat) => sum + stat.given, 0);
    
    if (totalConsents > 0) {
      const consentRate = givenConsents / totalConsents;
      score += Math.round(consentRate * 10);
    }
    
    return Math.max(0, Math.min(100, score));
  }

  async getMandatoryDisclaimers() {
    return {
      attorneyClientPrivilege: {
        title: "Attorney-Client Privilege Disclaimer",
        text: "This communication is protected by attorney-client privilege. Information shared may be confidential and privileged. Do not discuss this communication with third parties without explicit consent.",
        required: true,
        audioRecordingRequired: true
      },
      recordingConsent: {
        title: "Call Recording Consent",
        text: "This call may be recorded for quality assurance, training, and legal compliance purposes. By continuing with this call, you consent to being recorded. You may withdraw consent at any time.",
        required: true,
        audioRecordingRequired: true
      },
      conflictAcknowledgment: {
        title: "Conflict of Interest Acknowledgment",
        text: "We will check for potential conflicts of interest before proceeding. You must disclose any existing or potential legal matters to ensure compliance with ethical obligations.",
        required: true,
        audioRecordingRequired: false
      }
    };
  }
}

module.exports = ComplianceService;