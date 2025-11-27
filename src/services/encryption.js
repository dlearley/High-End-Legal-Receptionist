const crypto = require('crypto');
const { getDatabase } = require('../database/init');
const { logger, logEncryptionEvent } = require('../utils/logger');

class EncryptionService {
  constructor() {
    this.db = getDatabase();
    this.algorithm = 'aes-256-gcm';
    this.keyLength = 32; // 256 bits
    this.ivLength = 16; // 128 bits
    this.tagLength = 16; // 128 bits
    this.currentKeyId = null;
    this.currentKey = null;
  }

  async initialize() {
    await this.loadOrCreateKey();
    // Schedule key rotation every 90 days
    setInterval(() => {
      this.rotateKey().catch(err => {
        logger.error('Key rotation failed:', err);
      });
    }, 90 * 24 * 60 * 60 * 1000);
  }

  async loadOrCreateKey() {
    const db = getDatabase();
    return new Promise((resolve, reject) => {
      // Try to load an active key
      const sql = `
        SELECT key_id, key_data, usage_count 
        FROM encryption_keys 
        WHERE is_active = 1 AND (expires_at IS NULL OR expires_at > datetime('now'))
        ORDER BY created_at DESC 
        LIMIT 1
      `;
      
      db.get(sql, [], async (err, row) => {
        if (err) {
          reject(err);
          return;
        }
        
        if (row) {
          // Decrypt the stored key
          try {
            this.currentKey = await this.decryptKey(row.key_data);
            this.currentKeyId = row.key_id;
            logger.info(`Loaded encryption key: ${this.currentKeyId}`);
            resolve();
          } catch (decryptErr) {
            logger.error('Failed to decrypt stored key:', decryptErr);
            // Create new key if decryption fails
            await this.createNewKey();
            resolve();
          }
        } else {
          // Create new key if none exists
          await this.createNewKey();
          resolve();
        }
      });
    });
  }

  async createNewKey() {
    const keyId = `key_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
    const key = crypto.randomBytes(this.keyLength);
    
    // Encrypt the key for storage (using a master key from environment)
    const masterKey = this.getMasterKey();
    const encryptedKey = this.encryptForStorage(key, masterKey);
    
    const db = getDatabase();
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO encryption_keys (
          key_id, algorithm, key_data, created_at, expires_at, is_active
        ) VALUES (?, ?, ?, datetime('now'), datetime('now', '+90 days'), 1)
      `;
      
      db.run(sql, [keyId, this.algorithm, encryptedKey], function(err) {
        if (err) {
          logger.error('Failed to create new encryption key:', err);
          reject(err);
        } else {
          // Deactivate old keys
          db.run(
            "UPDATE encryption_keys SET is_active = 0 WHERE key_id != ?",
            [keyId]
          );
          
          this.currentKeyId = keyId;
          this.currentKey = key;
          
          logEncryptionEvent('key_creation', keyId, 'encryption_key', keyId);
          logger.info(`Created new encryption key: ${keyId}`);
          resolve();
        }
      });
    });
  }

  getMasterKey() {
    // In production, this should come from a secure key management system
    // For now, use environment variable with fallback
    const masterKeyHex = process.env.MASTER_ENCRYPTION_KEY;
    if (!masterKeyHex) {
      throw new Error('MASTER_ENCRYPTION_KEY environment variable not set');
    }
    return Buffer.from(masterKeyHex, 'hex');
  }

  encryptForStorage(data, masterKey) {
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv('aes-256-cbc', masterKey, iv);
    let encrypted = cipher.update(data);
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return iv.toString('hex') + ':' + encrypted.toString('hex');
  }

  async decryptKey(encryptedKeyData) {
    const masterKey = this.getMasterKey();
    const parts = encryptedKeyData.split(':');
    const iv = Buffer.from(parts[0], 'hex');
    const encryptedData = Buffer.from(parts[1], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', masterKey, iv);
    let decrypted = decipher.update(encryptedData);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    return decrypted;
  }

  async encrypt(text, additionalData = null) {
    if (!this.currentKey) {
      await this.loadOrCreateKey();
    }
    
    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, this.currentKey, iv);
    
    if (additionalData) {
      cipher.setAAD(Buffer.from(additionalData));
    }
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const tag = cipher.getAuthTag();
    
    // Increment usage count
    await this.incrementKeyUsage();
    
    return {
      encryptedData: encrypted,
      iv: iv.toString('hex'),
      tag: tag.toString('hex'),
      keyId: this.currentKeyId,
      algorithm: this.algorithm
    };
  }

  async decrypt(encryptedData, iv, tag, keyId, additionalData = null) {
    // Load the specific key if different from current
    const key = keyId !== this.currentKeyId ? 
      await this.loadSpecificKey(keyId) : this.currentKey;
    
    const decipher = crypto.createDecipheriv(this.algorithm, key, Buffer.from(iv, 'hex'));
    
    if (additionalData) {
      decipher.setAAD(Buffer.from(additionalData));
    }
    
    decipher.setAuthTag(Buffer.from(tag, 'hex'));
    
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  }

  async loadSpecificKey(keyId) {
    return new Promise((resolve, reject) => {
      const sql = 'SELECT key_data FROM encryption_keys WHERE key_id = ?';
      
      this.db.get(sql, [keyId], async (err, row) => {
        if (err) {
          reject(err);
          return;
        }
        
        if (!row) {
          reject(new Error(`Key ${keyId} not found`));
          return;
        }
        
        try {
          const key = await this.decryptKey(row.key_data);
          resolve(key);
        } catch (decryptErr) {
          reject(decryptErr);
        }
      });
    });
  }

  async incrementKeyUsage() {
    const db = getDatabase();
    return new Promise((resolve, reject) => {
      const sql = 'UPDATE encryption_keys SET usage_count = usage_count + 1 WHERE key_id = ?';
      
      db.run(sql, [this.currentKeyId], (err) => {
        if (err) {
          logger.error('Failed to increment key usage:', err);
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  async rotateKey() {
    logger.info('Starting key rotation');
    
    // Create new key
    await this.createNewKey();
    
    // Mark old key as inactive but keep it for decryption
    const db = getDatabase();
    return new Promise((resolve, reject) => {
      const sql = 'UPDATE encryption_keys SET is_active = 0 WHERE key_id != ?';
      db.run(sql, [this.currentKeyId], (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
    
    logEncryptionEvent('key_rotation', this.currentKeyId, 'encryption_key', this.currentKeyId);
    logger.info(`Key rotation completed. New key: ${this.currentKeyId}`);
  }

  async encryptFile(buffer, additionalData = null) {
    const encryptionResult = await this.encrypt(buffer.toString('base64'), additionalData);
    
    return {
      data: Buffer.from(encryptionResult.encryptedData, 'hex'),
      metadata: {
        iv: encryptionResult.iv,
        tag: encryptionResult.tag,
        keyId: encryptionResult.keyId,
        algorithm: encryptionResult.algorithm
      }
    };
  }

  async decryptFile(encryptedBuffer, metadata, additionalData = null) {
    const encryptedData = encryptedBuffer.toString('hex');
    
    const decryptedBase64 = await this.decrypt(
      encryptedData,
      metadata.iv,
      metadata.tag,
      metadata.keyId,
      additionalData
    );
    
    return Buffer.from(decryptedBase64, 'base64');
  }

  generateChecksum(data) {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  async secureDelete(recordId, tableName) {
    // First, encrypt the record with random data to overwrite it
    const randomData = crypto.randomBytes(1024).toString('hex');
    const db = getDatabase();
    
    return new Promise((resolve, reject) => {
      const sql = `UPDATE ${tableName} SET encrypted_data = ? WHERE id = ?`;
      
      db.run(sql, [randomData, recordId], (err) => {
        if (err) {
          reject(err);
          return;
        }
        
        // Then actually delete the record
        db.run(`DELETE FROM ${tableName} WHERE id = ?`, [recordId], (deleteErr) => {
          if (deleteErr) {
            reject(deleteErr);
          } else {
            logEncryptionEvent('secure_delete', null, tableName, recordId);
            resolve();
          }
        });
      });
    });
  }

  async getKeyInfo() {
    const db = getDatabase();
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT key_id, algorithm, created_at, expires_at, usage_count, is_active
        FROM encryption_keys 
        ORDER BY created_at DESC
      `;
      
      db.all(sql, [], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }
}

module.exports = EncryptionService;