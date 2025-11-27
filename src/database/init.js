const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { logger } = require('../utils/logger');

const DB_PATH = path.join(__dirname, '../../data/legal_compliance.db');

let db;

async function initializeDatabase() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database(DB_PATH, (err) => {
      if (err) {
        logger.error('Error opening database:', err);
        reject(err);
        return;
      }
      logger.info('Connected to SQLite database');
    });

    /* Enable foreign keys */
    db.run('PRAGMA foreign_keys = ON');

    /* Create tables */
    const tables = [
      /* Adverse Party Registry */
      `CREATE TABLE IF NOT EXISTS adverse_parties (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_name TEXT NOT NULL,
        entity_type TEXT NOT NULL CHECK (entity_type IN ('individual', 'corporation', 'government', 'other')),
        opposing_counsel TEXT,
        case_number TEXT,
        jurisdiction TEXT,
        date_added DATETIME DEFAULT CURRENT_TIMESTAMP,
        added_by TEXT NOT NULL,
        is_active BOOLEAN DEFAULT 1,
        UNIQUE(entity_name, case_number)
      )`,

      /* Client Records */
      `CREATE TABLE IF NOT EXISTS client_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_name TEXT NOT NULL,
        client_id TEXT UNIQUE NOT NULL,
        contact_info TEXT,
        case_details TEXT,
        attorney_assigned TEXT NOT NULL,
        date_engaged DATETIME DEFAULT CURRENT_TIMESTAMP,
        is_active BOOLEAN DEFAULT 1,
        retention_policy_days INTEGER DEFAULT 2555, /* 7 years default */
        encrypted_data TEXT
      )`,

      /* Conflict Detection Results */
      `CREATE TABLE IF NOT EXISTS conflict_checks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        caller_id TEXT NOT NULL,
        caller_name TEXT,
        caller_phone TEXT,
        caller_email TEXT,
        conflict_found BOOLEAN NOT NULL,
        conflict_severity TEXT CHECK (conflict_severity IN ('critical', 'high', 'low', 'none')),
        conflicting_entities TEXT, /* JSON array */
        attorney_id TEXT NOT NULL,
        check_timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        response_time_ms INTEGER,
        UNIQUE(caller_id, check_timestamp)
      )`,

      /* Disclaimer Records */
      `CREATE TABLE IF NOT EXISTS disclaimer_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL UNIQUE,
        attorney_id TEXT NOT NULL,
        client_id TEXT,
        disclaimer_type TEXT NOT NULL CHECK (disclaimer_type IN ('attorney_client_privilege', 'recording_consent', 'conflict_acknowledgment')),
        disclaimer_text TEXT NOT NULL,
        client_response TEXT NOT NULL CHECK (client_response IN ('accepted', 'declined', 'acknowledged')),
        response_timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        audio_recording_path TEXT,
        ip_address TEXT,
        user_agent TEXT
      )`,

      /* Audit Logs (Immutable) */
      `CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT UNIQUE NOT NULL,
        event_type TEXT NOT NULL,
        user_id TEXT,
        resource_id TEXT,
        action TEXT NOT NULL,
        old_values TEXT, /* JSON */
        new_values TEXT, /* JSON */
        ip_address TEXT,
        user_agent TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        severity TEXT DEFAULT 'info' CHECK (severity IN ('debug', 'info', 'warning', 'error', 'critical')),
        compliance_framework TEXT, /* HIPAA, SOC2, GDPR */
        encrypted_payload TEXT
      )`,

      /* Encryption Keys */
      `CREATE TABLE IF NOT EXISTS encryption_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key_id TEXT UNIQUE NOT NULL,
        algorithm TEXT DEFAULT 'AES-256-GCM',
        key_data TEXT NOT NULL, /* Encrypted key storage */
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME,
        is_active BOOLEAN DEFAULT 1,
        usage_count INTEGER DEFAULT 0
      )`,

      /* Call Recordings */
      `CREATE TABLE IF NOT EXISTS call_recordings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL UNIQUE,
        attorney_id TEXT NOT NULL,
        client_id TEXT,
        file_path TEXT NOT NULL,
        file_size_bytes INTEGER,
        duration_seconds INTEGER,
        encryption_key_id TEXT NOT NULL,
        checksum TEXT NOT NULL,
        recording_consent BOOLEAN NOT NULL,
        consent_timestamp DATETIME,
        retention_expires_at DATETIME,
        is_deleted BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (encryption_key_id) REFERENCES encryption_keys(key_id)
      )`,

      /* Compliance Violations */
      `CREATE TABLE IF NOT EXISTS compliance_violations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        violation_id TEXT UNIQUE NOT NULL,
        violation_type TEXT NOT NULL CHECK (violation_type IN ('conflict_of_interest', 'missing_disclaimer', 'unauthorized_access', 'data_retention', 'encryption_failure')),
        severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
        description TEXT NOT NULL,
        affected_user_id TEXT,
        session_id TEXT,
        detected_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        resolved_at DATETIME,
        resolution_notes TEXT,
        alert_sent BOOLEAN DEFAULT 0
      )`,

      /* Consent Management (GDPR) */
      `CREATE TABLE IF NOT EXISTS consent_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        consent_id TEXT UNIQUE NOT NULL,
        user_id TEXT NOT NULL,
        consent_type TEXT NOT NULL CHECK (consent_type IN ('data_processing', 'marketing', 'analytics', 'call_recording')),
        consent_given BOOLEAN NOT NULL,
        consent_text TEXT NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        withdrawn_at DATETIME,
        version INTEGER DEFAULT 1
      )`
    ];

    let completed = 0;
    const total = tables.length;

    tables.forEach((sql, index) => {
      db.run(sql, (err) => {
        if (err) {
          logger.error(`Error creating table ${index + 1}:`, err);
          reject(err);
          return;
        }
        completed++;
        logger.debug(`Table ${index + 1} created successfully`);
        
        if (completed === total) {
          // Create indexes for performance
          const indexes = [
            'CREATE INDEX IF NOT EXISTS idx_adverse_parties_name ON adverse_parties(entity_name)',
            'CREATE INDEX IF NOT EXISTS idx_adverse_parties_active ON adverse_parties(is_active)',
            'CREATE INDEX IF NOT EXISTS idx_client_records_active ON client_records(is_active)',
            'CREATE INDEX IF NOT EXISTS idx_conflict_checks_caller ON conflict_checks(caller_id)',
            'CREATE INDEX IF NOT EXISTS idx_conflict_checks_timestamp ON conflict_checks(check_timestamp)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_event_type ON audit_logs(event_type)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON audit_logs(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_consent_records_user ON consent_records(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_violations_severity ON compliance_violations(severity)',
            'CREATE INDEX IF NOT EXISTS idx_violations_detected ON compliance_violations(detected_at)'
          ];

          let indexCompleted = 0;
          const indexTotal = indexes.length;

          indexes.forEach((indexSql) => {
            db.run(indexSql, (err) => {
              if (err) {
                logger.error('Error creating index:', err);
              } else {
                indexCompleted++;
                logger.debug(`Index ${indexCompleted} created successfully`);
                
                if (indexCompleted === indexTotal) {
                  logger.info('All database tables and indexes created successfully');
                  resolve();
                }
              }
            });
          });
        }
      });
    });
  });
}

function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return db;
}

async function closeDatabase() {
  return new Promise((resolve, reject) => {
    if (db) {
      db.close((err) => {
        if (err) {
          logger.error('Error closing database:', err);
          reject(err);
        } else {
          logger.info('Database connection closed');
          resolve();
        }
      });
    } else {
      resolve();
    }
  });
}

module.exports = {
  initializeDatabase,
  getDatabase,
  closeDatabase
};