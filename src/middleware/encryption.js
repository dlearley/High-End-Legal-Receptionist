const EncryptionService = require('../services/encryption');
const { logger } = require('../utils/logger');

let encryptionService;

const initializeEncryption = async () => {
  if (!encryptionService) {
    encryptionService = new EncryptionService();
    await encryptionService.initialize();
  }
};

const encryptionMiddleware = async (req, res, next) => {
  try {
    await initializeEncryption();
    
    // Add encryption service to request object
    req.encryptionService = encryptionService;
    
    // Intercept and encrypt sensitive data in request body
    if (req.body && Object.keys(req.body).length > 0) {
      req.body = await encryptSensitiveFields(req.body);
    }
    
    // Intercept and decrypt sensitive data in response
    const originalJson = res.json;
    res.json = function(data) {
      if (data && typeof data === 'object') {
        data = decryptSensitiveFields(data);
      }
      return originalJson.call(this, data);
    };
    
    next();
  } catch (error) {
    logger.error('Encryption middleware error:', error);
    res.status(500).json({ error: 'Encryption service unavailable' });
  }
};

const encryptSensitiveFields = async (data) => {
  const sensitiveFields = [
    'ssn', 'socialSecurityNumber', 'creditCard', 'bankAccount',
    'phoneNumber', 'email', 'address', 'caseDetails', 'clientInfo',
    'confidential', 'privileged', 'private'
  ];
  
  const encrypted = { ...data };
  
  for (const [key, value] of Object.entries(encrypted)) {
    if (typeof value === 'string') {
      // Check if field name suggests sensitive data
      const isSensitiveField = sensitiveFields.some(field => 
        key.toLowerCase().includes(field.toLowerCase())
      );
      
      // Check if value looks like sensitive data
      const isSensitiveValue = 
        value.includes('@') || // Email
        /^\d{3}-?\d{2}-?\d{4}$/.test(value) || // SSN
        /^\d{3}-?\d{3}-?\d{4}$/.test(value) || // Phone
        /^\d{4}-?\d{4}-?\d{4}-?\d{4}$/.test(value); // Credit card
      
      if (isSensitiveField || isSensitiveValue) {
        const encryptedValue = await encryptionService.encrypt(value);
        encrypted[key] = {
          encrypted: true,
          data: encryptedValue
        };
      }
    } else if (typeof value === 'object' && value !== null) {
      encrypted[key] = await encryptSensitiveFields(value);
    }
  }
  
  return encrypted;
};

const decryptSensitiveFields = (data) => {
  const decrypted = { ...data };
  
  for (const [key, value] of Object.entries(decrypted)) {
    if (value && typeof value === 'object' && value.encrypted) {
      try {
        // Note: In a real implementation, you'd decrypt here
        // For now, return placeholder to indicate encrypted data
        decrypted[key] = '[ENCRYPTED]';
      } catch (error) {
        logger.error('Decryption failed:', error);
        decrypted[key] = '[DECRYPTION_ERROR]';
      }
    } else if (typeof value === 'object' && value !== null) {
      decrypted[key] = decryptSensitiveFields(value);
    }
  }
  
  return decrypted;
};

module.exports = { encryptionMiddleware, initializeEncryption };