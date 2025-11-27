const express = require('express');
const { body, validationResult } = require('express-validator');
const ConflictDetectionService = require('../services/conflictDetection');
const ComplianceService = require('../services/compliance');
const { logger } = require('../utils/logger');

const router = express.Router();
let conflictDetection;
let complianceService;

// Initialize services when database is ready
const initializeServices = async () => {
  if (!conflictDetection) {
    conflictDetection = new ConflictDetectionService();
  }
  if (!complianceService) {
    complianceService = new ComplianceService();
    await complianceService.initialize();
  }
};

// Middleware to ensure services are initialized
const ensureServices = async (req, res, next) => {
  try {
    await initializeServices();
    next();
  } catch (error) {
    logger.error('Failed to initialize services:', error);
    res.status(500).json({
      error: 'Service initialization failed',
      requestId: req.requestId
    });
  }
};

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};

// POST /api/compliance/check-conflict
router.post('/check-conflict', [ensureServices], [
  body('attorneyId').notEmpty().withMessage('Attorney ID is required'),
  body('callerInfo').isObject().withMessage('Caller info must be an object'),
  body('callerInfo.name').optional().isString(),
  body('callerInfo.phone').optional().isString(),
  body('callerInfo.email').optional().isEmail().withMessage('Invalid email format'),
  body('callerInfo.company').optional().isString()
], handleValidationErrors, async (req, res) => {
  try {
    const { attorneyId, callerInfo } = req.body;
    
    logger.info(`Conflict check requested for attorney ${attorneyId}`, {
      requestId: req.requestId,
      attorneyId,
      callerName: callerInfo.name
    });
    
    const result = await conflictDetection.checkConflict(callerInfo, attorneyId);
    
    res.json({
      success: true,
      data: result,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Conflict check failed:', error);
    res.status(500).json({
      error: 'Conflict detection failed',
      requestId: req.requestId
    });
  }
});

// POST /api/compliance/record-disclaimer
router.post('/record-disclaimer', [ensureServices], [
  body('sessionId').notEmpty().withMessage('Session ID is required'),
  body('attorneyId').notEmpty().withMessage('Attorney ID is required'),
  body('disclaimerType').isIn(['attorney_client_privilege', 'recording_consent', 'conflict_acknowledgment']),
  body('disclaimerText').notEmpty().withMessage('Disclaimer text is required'),
  body('clientResponse').isIn(['accepted', 'declined', 'acknowledged']),
  body('clientInfo').optional().isObject()
], handleValidationErrors, async (req, res) => {
  try {
    const { sessionId, attorneyId, disclaimerType, disclaimerText, clientResponse, clientInfo } = req.body;
    
    logger.info(`Disclaimer recording requested`, {
      requestId: req.requestId,
      sessionId,
      attorneyId,
      disclaimerType,
      clientResponse
    });
    
    const result = await complianceService.recordDisclaimer(
      sessionId,
      attorneyId,
      disclaimerType,
      disclaimerText,
      clientResponse,
      {
        ...clientInfo,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    );
    
    res.json({
      success: true,
      data: result,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Disclaimer recording failed:', error);
    res.status(500).json({
      error: 'Disclaimer recording failed',
      requestId: req.requestId
    });
  }
});

// POST /api/compliance/verify-consent
router.post('/verify-consent', [ensureServices], [
  body('userId').notEmpty().withMessage('User ID is required'),
  body('consentType').isIn(['data_processing', 'marketing', 'analytics', 'call_recording']),
  body('consentId').optional().isUUID()
], handleValidationErrors, async (req, res) => {
  try {
    const { userId, consentType, consentId } = req.body;
    
    logger.info(`Consent verification requested`, {
      requestId: req.requestId,
      userId,
      consentType,
      consentId
    });
    
    const result = await complianceService.verifyConsent(userId, consentType, consentId);
    
    res.json({
      success: true,
      data: result,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Consent verification failed:', error);
    res.status(500).json({
      error: 'Consent verification failed',
      requestId: req.requestId
    });
  }
});

// POST /api/compliance/record-consent
router.post('/record-consent', [ensureServices], [
  body('userId').notEmpty().withMessage('User ID is required'),
  body('consentType').isIn(['data_processing', 'marketing', 'analytics', 'call_recording']),
  body('consentGiven').isBoolean().withMessage('Consent given must be boolean'),
  body('consentText').notEmpty().withMessage('Consent text is required')
], handleValidationErrors, async (req, res) => {
  try {
    const { userId, consentType, consentGiven, consentText } = req.body;
    
    logger.info(`Consent recording requested`, {
      requestId: req.requestId,
      userId,
      consentType,
      consentGiven
    });
    
    const result = await complianceService.recordConsent(
      userId,
      consentType,
      consentGiven,
      consentText,
      {
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    );
    
    res.json({
      success: true,
      data: result,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Consent recording failed:', error);
    res.status(500).json({
      error: 'Consent recording failed',
      requestId: req.requestId
    });
  }
});

// POST /api/compliance/withdraw-consent
router.post('/withdraw-consent', [ensureServices], [
  body('userId').notEmpty().withMessage('User ID is required'),
  body('consentType').isIn(['data_processing', 'marketing', 'analytics', 'call_recording']),
  body('withdrawalReason').optional().isString()
], handleValidationErrors, async (req, res) => {
  try {
    const { userId, consentType, withdrawalReason } = req.body;
    
    logger.info(`Consent withdrawal requested`, {
      requestId: req.requestId,
      userId,
      consentType
    });
    
    const result = await complianceService.withdrawConsent(userId, consentType, withdrawalReason);
    
    res.json({
      success: true,
      data: result,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Consent withdrawal failed:', error);
    res.status(500).json({
      error: 'Consent withdrawal failed',
      requestId: req.requestId
    });
  }
});

// GET /api/compliance/disclaimers
router.get('/disclaimers', [ensureServices], async (req, res) => {
  try {
    const disclaimers = await complianceService.getMandatoryDisclaimers();
    
    res.json({
      success: true,
      data: disclaimers,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to get disclaimers:', error);
    res.status(500).json({
      error: 'Failed to retrieve disclaimers',
      requestId: req.requestId
    });
  }
});

// GET /api/compliance/report
router.get('/report', [ensureServices], [
  // Validate timeframe parameter
  (req, res, next) => {
    const { timeframe } = req.query;
    const validTimeframes = ['7d', '30d', '90d'];
    
    if (timeframe && !validTimeframes.includes(timeframe)) {
      return res.status(400).json({
        error: 'Invalid timeframe. Valid options: 7d, 30d, 90d',
        requestId: req.requestId
      });
    }
    
    next();
  }
], async (req, res) => {
  try {
    const { timeframe = '30d' } = req.query;
    
    logger.info(`Compliance report requested`, {
      requestId: req.requestId,
      timeframe
    });
    
    const report = await complianceService.getComplianceReport(timeframe);
    
    res.json({
      success: true,
      data: report,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to generate compliance report:', error);
    res.status(500).json({
      error: 'Failed to generate compliance report',
      requestId: req.requestId
    });
  }
});

// POST /api/compliance/adverse-party
router.post('/adverse-party', [ensureServices], [
  body('entityName').notEmpty().withMessage('Entity name is required'),
  body('entityType').isIn(['individual', 'corporation', 'government', 'other']),
  body('opposingCounsel').optional().isString(),
  body('caseNumber').optional().isString(),
  body('jurisdiction').optional().isString(),
  body('addedBy').notEmpty().withMessage('Added by is required')
], handleValidationErrors, async (req, res) => {
  try {
    const partyInfo = req.body;
    
    logger.info(`Adding adverse party`, {
      requestId: req.requestId,
      entityName: partyInfo.entityName,
      entityType: partyInfo.entityType
    });
    
    const result = await conflictDetection.addAdverseParty(partyInfo, partyInfo.addedBy);
    
    res.json({
      success: true,
      data: result,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to add adverse party:', error);
    res.status(500).json({
      error: 'Failed to add adverse party',
      requestId: req.requestId
    });
  }
});

// GET /api/compliance/statistics
router.get('/statistics', [ensureServices], async (req, res) => {
  try {
    const { timeframe = '30d' } = req.query;
    
    const conflictStats = await conflictDetection.getConflictStatistics(timeframe);
    
    res.json({
      success: true,
      data: {
        timeframe,
        conflictDetection: conflictStats,
        timestamp: new Date().toISOString()
      },
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to get statistics:', error);
    res.status(500).json({
      error: 'Failed to retrieve statistics',
      requestId: req.requestId
    });
  }
});

// GET /api/compliance/encryption-keys
router.get('/encryption-keys', [ensureServices], async (req, res) => {
  try {
    const keyInfo = await complianceService.encryptionService.getKeyInfo();
    
    res.json({
      success: true,
      data: keyInfo,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to get encryption key info:', error);
    res.status(500).json({
      error: 'Failed to retrieve encryption key information',
      requestId: req.requestId
    });
  }
});

module.exports = router;