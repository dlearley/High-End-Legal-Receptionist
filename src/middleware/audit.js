const { v4: uuidv4 } = require('uuid');
const { logger, logComplianceEvent } = require('../utils/logger');

const auditLogger = (req, res, next) => {
  // Generate unique request ID
  req.requestId = uuidv4();
  
  // Add request ID to response headers
  res.setHeader('X-Request-ID', req.requestId);
  
  // Capture request start time
  req.startTime = Date.now();
  
  // Log request start
  const auditData = {
    requestId: req.requestId,
    method: req.method,
    url: req.originalUrl,
    userAgent: req.get('User-Agent'),
    ip: req.ip || req.connection.remoteAddress,
    timestamp: new Date().toISOString(),
    userId: req.user?.id || 'anonymous',
    eventType: 'API_REQUEST'
  };
  
  logComplianceEvent(auditData);
  
  // Override res.end to log response
  const originalEnd = res.end;
  res.end = function(chunk, encoding) {
    // Calculate response time
    const responseTime = Date.now() - req.startTime;
    
    // Log response
    const responseAuditData = {
      requestId: req.requestId,
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      responseTime: responseTime,
      ip: req.ip || req.connection.remoteAddress,
      timestamp: new Date().toISOString(),
      userId: req.user?.id || 'anonymous',
      eventType: 'API_RESPONSE',
      success: res.statusCode < 400
    };
    
    logComplianceEvent(responseAuditData);
    
    // Call original end
    originalEnd.call(this, chunk, encoding);
  };
  
  next();
};

module.exports = { auditLogger };