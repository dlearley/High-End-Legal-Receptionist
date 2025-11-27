const winston = require('winston');
const path = require('path');

// Create logs directory if it doesn't exist
const fs = require('fs');
const logsDir = path.join(__dirname, '../../logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// Custom format for audit logs
const auditFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    return JSON.stringify({
      timestamp,
      level,
      message,
      ...meta,
      service: 'luxefront-legal-edition'
    });
  })
);

// Main logger for application events
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: auditFormat,
  defaultMeta: { service: 'luxefront-legal-edition' },
  transports: [
    // Write all logs with level 'error' and below to error.log
    new winston.transports.File({ 
      filename: path.join(logsDir, 'error.log'), 
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 10
    }),
    // Write all logs with level 'info' and below to combined.log
    new winston.transports.File({ 
      filename: path.join(logsDir, 'combined.log'),
      maxsize: 5242880, // 5MB
      maxFiles: 10
    }),
    // Separate audit log for compliance
    new winston.transports.File({ 
      filename: path.join(logsDir, 'audit.log'),
      level: 'info',
      maxsize: 10485760, // 10MB
      maxFiles: 20
    })
  ]
});

// Separate audit logger for compliance events
const auditLogger = winston.createLogger({
  level: 'info',
  format: auditFormat,
  defaultMeta: { 
    service: 'luxefront-legal-edition-audit',
    immutable: true // Mark as immutable for compliance
  },
  transports: [
    new winston.transports.File({ 
      filename: path.join(logsDir, 'audit.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 20
    })
  ]
});

// If we're not in production, log to console
if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
    format: winston.format.combine(
      winston.format.colorize(),
      winston.format.simple()
    )
  }));
}

// Compliance-specific logging functions
const logComplianceEvent = (event) => {
  auditLogger.info('Compliance Event', {
    complianceEvent: true,
    ...event
  });
};

const logDataAccess = (userId, resource, action, ipAddress) => {
  logComplianceEvent({
    type: 'DATA_ACCESS',
    userId,
    resource,
    action,
    ipAddress,
    timestamp: new Date().toISOString()
  });
};

const logConflictDetection = (callerId, conflictFound, severity, attorneyId) => {
  logComplianceEvent({
    type: 'CONFLICT_DETECTION',
    callerId,
    conflictFound,
    severity,
    attorneyId,
    timestamp: new Date().toISOString()
  });
};

const logDisclaimerResponse = (sessionId, disclaimerType, response, clientId) => {
  logComplianceEvent({
    type: 'DISCLAIMER_RESPONSE',
    sessionId,
    disclaimerType,
    response,
    clientId,
    timestamp: new Date().toISOString()
  });
};

const logEncryptionEvent = (operation, keyId, resourceType, resourceId) => {
  logComplianceEvent({
    type: 'ENCRYPTION_EVENT',
    operation, // encrypt, decrypt, key_rotation
    keyId,
    resourceType,
    resourceId,
    timestamp: new Date().toISOString()
  });
};

const logConsentEvent = (userId, consentType, action, consentId) => {
  logComplianceEvent({
    type: 'CONSENT_EVENT',
    userId,
    consentType,
    action, // given, withdrawn, updated
    consentId,
    timestamp: new Date().toISOString(),
    framework: 'GDPR'
  });
};

const logViolation = (violationType, severity, description, affectedUserId) => {
  logComplianceEvent({
    type: 'COMPLIANCE_VIOLATION',
    violationType,
    severity,
    description,
    affectedUserId,
    timestamp: new Date().toISOString(),
    requiresAlert: severity === 'critical' || severity === 'high'
  });
};

module.exports = {
  logger,
  auditLogger,
  logComplianceEvent,
  logDataAccess,
  logConflictDetection,
  logDisclaimerResponse,
  logEncryptionEvent,
  logConsentEvent,
  logViolation
};