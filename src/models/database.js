const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
  constructor(dbPath = './data/legal_intake.db') {
    this.dbPath = dbPath;
    this.db = null;
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.db = new sqlite3.Database(this.dbPath, (err) => {
        if (err) {
          console.error('Error opening database:', err.message);
          reject(err);
        } else {
          console.log('Connected to SQLite database');
          this.createTables().then(resolve).catch(reject);
        }
      });
    });
  }

  async createTables() {
    const casesTable = `
      CREATE TABLE IF NOT EXISTS cases (
        id TEXT PRIMARY KEY,
        caller_name TEXT NOT NULL,
        contact_info TEXT NOT NULL,
        case_summary TEXT NOT NULL,
        transcript TEXT NOT NULL,
        practice_area TEXT NOT NULL,
        confidence_score REAL NOT NULL,
        urgency_level TEXT NOT NULL,
        risk_score INTEGER NOT NULL,
        case_value_estimate REAL,
        practice_specific_data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    const analysisLogTable = `
      CREATE TABLE IF NOT EXISTS analysis_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        case_id TEXT NOT NULL,
        analysis_type TEXT NOT NULL,
        result TEXT NOT NULL,
        confidence_score REAL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (case_id) REFERENCES cases (id)
      )
    `;

    const followUpQuestionsTable = `
      CREATE TABLE IF NOT EXISTS follow_up_questions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        case_id TEXT NOT NULL,
        question TEXT NOT NULL,
        answer TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (case_id) REFERENCES cases (id)
      )
    `;

    return new Promise((resolve, reject) => {
      this.db.serialize(() => {
        this.db.run(casesTable);
        this.db.run(analysisLogTable);
        this.db.run(followUpQuestionsTable, (err) => {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      });
    });
  }

  async insertCase(caseData) {
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO cases (
          id, caller_name, contact_info, case_summary, transcript, 
          practice_area, confidence_score, urgency_level, risk_score, 
          case_value_estimate, practice_specific_data
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      const values = [
        caseData.id,
        caseData.callerName,
        JSON.stringify(caseData.contactInfo),
        caseData.caseSummary,
        caseData.transcript,
        caseData.practiceArea,
        caseData.confidenceScore,
        caseData.urgencyLevel,
        caseData.riskScore,
        caseData.caseValueEstimate || null,
        JSON.stringify(caseData.practiceSpecificData || {})
      ];

      this.db.run(sql, values, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: caseData.id });
        }
      });
    });
  }

  async getCase(caseId) {
    return new Promise((resolve, reject) => {
      const sql = 'SELECT * FROM cases WHERE id = ?';
      
      this.db.get(sql, [caseId], (err, row) => {
        if (err) {
          reject(err);
        } else if (row) {
          // Parse JSON fields
          row.contact_info = JSON.parse(row.contact_info);
          row.practice_specific_data = JSON.parse(row.practice_specific_data);
          resolve(row);
        } else {
          resolve(null);
        }
      });
    });
  }

  async updateCase(caseId, updateData) {
    return new Promise((resolve, reject) => {
      const setClause = [];
      const values = [];

      Object.keys(updateData).forEach(key => {
        if (key !== 'id') {
          setClause.push(`${key} = ?`);
          values.push(typeof updateData[key] === 'object' 
            ? JSON.stringify(updateData[key]) 
            : updateData[key]);
        }
      });

      if (setClause.length === 0) {
        resolve({ id: caseId, changes: 0 });
        return;
      }

      const sql = `UPDATE cases SET ${setClause.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`;
      values.push(caseId);

      this.db.run(sql, values, function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: caseId, changes: this.changes });
        }
      });
    });
  }

  async logAnalysis(caseId, analysisType, result, confidenceScore) {
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO analysis_log (case_id, analysis_type, result, confidence_score)
        VALUES (?, ?, ?, ?)
      `;

      this.db.run(sql, [caseId, analysisType, result, confidenceScore], function(err) {
        if (err) {
          reject(err);
        } else {
          resolve({ id: this.lastID });
        }
      });
    });
  }

  close() {
    if (this.db) {
      this.db.close((err) => {
        if (err) {
          console.error('Error closing database:', err.message);
        } else {
          console.log('Database connection closed');
        }
      });
    }
  }
}

module.exports = Database;