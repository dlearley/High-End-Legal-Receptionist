const { getDatabase } = require('../database/init');
const { logger, logConflictDetection } = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');

class ConflictDetectionService {
  constructor() {
    this.db = getDatabase();
  }

  async checkConflict(callerInfo, attorneyId) {
    const startTime = Date.now();
    const callerId = callerInfo.id || uuidv4();
    
    try {
      // Normalize caller information for matching
      const normalizedCaller = this.normalizeCallerInfo(callerInfo);
      
      // Check against adverse parties
      const adversePartyConflicts = await this.checkAdverseParties(normalizedCaller);
      
      // Check against existing clients
      const clientConflicts = await this.checkExistingClients(normalizedCaller, attorneyId);
      
      // Combine and score conflicts
      const allConflicts = [...adversePartyConflicts, ...clientConflicts];
      const conflictResult = this.scoreConflicts(allConflicts);
      
      const responseTime = Date.now() - startTime;
      
      // Log the conflict check
      await this.logConflictCheck(callerId, callerInfo, conflictResult, attorneyId, responseTime);
      
      // Log to audit system
      logConflictDetection(callerId, conflictResult.conflictFound, conflictResult.severity, attorneyId);
      
      return {
        callerId,
        conflictFound: conflictResult.conflictFound,
        severity: conflictResult.severity,
        conflictingEntities: conflictResult.conflictingEntities,
        recommendations: conflictResult.recommendations,
        responseTimeMs: responseTime,
        timestamp: new Date().toISOString()
      };
      
    } catch (error) {
      logger.error('Error during conflict detection:', error);
      throw new Error('Conflict detection failed');
    }
  }

  normalizeCallerInfo(callerInfo) {
    return {
      name: callerInfo.name ? callerInfo.name.toLowerCase().trim() : '',
      phone: callerInfo.phone ? this.normalizePhone(callerInfo.phone) : '',
      email: callerInfo.email ? callerInfo.email.toLowerCase().trim() : '',
      company: callerInfo.company ? callerInfo.company.toLowerCase().trim() : '',
      address: callerInfo.address ? callerInfo.address.toLowerCase().trim() : ''
    };
  }

  normalizePhone(phone) {
    // Remove all non-numeric characters
    return phone.replace(/\D/g, '');
  }

  async checkAdverseParties(callerInfo) {
    return new Promise((resolve, reject) => {
      const conflicts = [];
      
      // Build comprehensive search query
      let sql = `
        SELECT entity_name, entity_type, opposing_counsel, case_number, jurisdiction 
        FROM adverse_parties 
        WHERE is_active = 1 AND (
          LOWER(entity_name) LIKE ? OR
          LOWER(entity_name) LIKE ? OR
          ? LIKE '%' || LOWER(entity_name) || '%'
        )
      `;
      
      const params = [
        `%${callerInfo.name}%`,
        `%${callerInfo.company}%`,
        callerInfo.name
      ];
      
      this.db.all(sql, params, (err, rows) => {
        if (err) {
          logger.error('Error checking adverse parties:', err);
          reject(err);
          return;
        }
        
        rows.forEach(row => {
          conflicts.push({
            type: 'adverse_party',
            entity: row.entity_name,
            entityType: row.entity_type,
            caseNumber: row.case_number,
            opposingCounsel: row.opposing_counsel,
            jurisdiction: row.jurisdiction,
            matchType: this.determineMatchType(callerInfo, row)
          });
        });
        
        resolve(conflicts);
      });
    });
  }

  async checkExistingClients(callerInfo, attorneyId) {
    return new Promise((resolve, reject) => {
      const conflicts = [];
      
      // Check for potential conflicts with existing clients
      let sql = `
        SELECT client_name, client_id, attorney_assigned, case_details
        FROM client_records 
        WHERE is_active = 1 AND attorney_assigned != ? AND (
          LOWER(client_name) LIKE ? OR
          LOWER(contact_info) LIKE ? OR
          ? LIKE '%' || LOWER(client_name) || '%'
        )
      `;
      
      const params = [
        attorneyId,
        `%${callerInfo.name}%`,
        `%${callerInfo.phone}%`,
        callerInfo.name
      ];
      
      this.db.all(sql, params, (err, rows) => {
        if (err) {
          logger.error('Error checking existing clients:', err);
          reject(err);
          return;
        }
        
        rows.forEach(row => {
          conflicts.push({
            type: 'existing_client',
            entity: row.client_name,
            clientId: row.client_id,
            conflictingAttorney: row.attorney_assigned,
            caseDetails: row.case_details,
            matchType: this.determineMatchType(callerInfo, row)
          });
        });
        
        resolve(conflicts);
      });
    });
  }

  determineMatchType(callerInfo, record) {
    const nameSimilarity = this.calculateSimilarity(callerInfo.name, record.entity_name || record.client_name);
    const phoneMatch = callerInfo.phone && record.contact_info && record.contact_info.includes(callerInfo.phone);
    const emailMatch = callerInfo.email && record.contact_info && record.contact_info.includes(callerInfo.email);
    
    if (phoneMatch || emailMatch) {
      return 'exact';
    } else if (nameSimilarity > 0.8) {
      return 'high';
    } else if (nameSimilarity > 0.6) {
      return 'medium';
    } else if (nameSimilarity > 0.3) {
      return 'low';
    }
    return 'fuzzy';
  }

  calculateSimilarity(str1, str2) {
    if (!str1 || !str2) return 0;
    
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    
    if (longer.length === 0) return 1.0;
    
    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  levenshteinDistance(str1, str2) {
    const matrix = [];
    
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    
    return matrix[str2.length][str1.length];
  }

  scoreConflicts(conflicts) {
    if (conflicts.length === 0) {
      return {
        conflictFound: false,
        severity: 'none',
        conflictingEntities: [],
        recommendations: ['No conflicts detected. Proceed with client intake.']
      };
    }
    
    // Determine severity based on conflict types and match quality
    let severity = 'low';
    const criticalIndicators = ['exact', 'high'];
    const highIndicators = ['medium'];
    
    const hasCriticalConflict = conflicts.some(c => 
      criticalIndicators.includes(c.matchType) || c.type === 'adverse_party'
    );
    
    const hasHighConflict = conflicts.some(c => 
      highIndicators.includes(c.matchType)
    );
    
    if (hasCriticalConflict) {
      severity = 'critical';
    } else if (hasHighConflict) {
      severity = 'high';
    }
    
    // Generate recommendations
    const recommendations = this.generateRecommendations(conflicts, severity);
    
    return {
      conflictFound: true,
      severity,
      conflictingEntities: conflicts,
      recommendations
    };
  }

  generateRecommendations(conflicts, severity) {
    const recommendations = [];
    
    switch (severity) {
      case 'critical':
        recommendations.push('IMMEDIATE ACTION REQUIRED: Critical conflict detected');
        recommendations.push('Do not proceed with client intake');
        recommendations.push('Escalate to senior partner or ethics committee immediately');
        recommendations.push('Document all details for potential conflict waiver');
        break;
        
      case 'high':
        recommendations.push('High-priority conflict detected');
        recommendations.push('Obtain conflict waiver before proceeding');
        recommendations.push('Consult with supervising attorney');
        recommendations.push('Enhanced documentation required');
        break;
        
      case 'low':
        recommendations.push('Potential conflict detected');
        recommendations.push('Additional due diligence recommended');
        recommendations.push('Consider conflict screening procedures');
        recommendations.push('Document review process');
        break;
    }
    
    // Add specific recommendations based on conflict types
    const hasAdverseParty = conflicts.some(c => c.type === 'adverse_party');
    const hasExistingClient = conflicts.some(c => c.type === 'existing_client');
    
    if (hasAdverseParty) {
      recommendations.push('Adverse party conflict - verify representation scope');
    }
    
    if (hasExistingClient) {
      recommendations.push('Existing client conflict - check privilege implications');
    }
    
    return recommendations;
  }

  async logConflictCheck(callerId, callerInfo, result, attorneyId, responseTime) {
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO conflict_checks (
          caller_id, caller_name, caller_phone, caller_email,
          conflict_found, conflict_severity, conflicting_entities,
          attorney_id, response_time_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      const params = [
        callerId,
        callerInfo.name || null,
        callerInfo.phone || null,
        callerInfo.email || null,
        result.conflictFound,
        result.severity,
        JSON.stringify(result.conflictingEntities),
        attorneyId,
        responseTime
      ];
      
      this.db.run(sql, params, function(err) {
        if (err) {
          logger.error('Error logging conflict check:', err);
          reject(err);
        } else {
          resolve(this.lastID);
        }
      });
    });
  }

  async addAdverseParty(partyInfo, addedBy) {
    return new Promise((resolve, reject) => {
      const sql = `
        INSERT OR REPLACE INTO adverse_parties (
          entity_name, entity_type, opposing_counsel, case_number,
          jurisdiction, added_by, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, 1)
      `;
      
      const params = [
        partyInfo.entityName,
        partyInfo.entityType,
        partyInfo.opposingCounsel || null,
        partyInfo.caseNumber || null,
        partyInfo.jurisdiction || null,
        addedBy
      ];
      
      this.db.run(sql, params, function(err) {
        if (err) {
          logger.error('Error adding adverse party:', err);
          reject(err);
        } else {
          resolve({ id: this.lastID, success: true });
        }
      });
    });
  }

  async getConflictStatistics(timeframe = '30d') {
    return new Promise((resolve, reject) => {
      let dateFilter = '';
      if (timeframe === '7d') {
        dateFilter = "AND check_timestamp >= datetime('now', '-7 days')";
      } else if (timeframe === '30d') {
        dateFilter = "AND check_timestamp >= datetime('now', '-30 days')";
      } else if (timeframe === '90d') {
        dateFilter = "AND check_timestamp >= datetime('now', '-90 days')";
      }
      
      const sql = `
        SELECT 
          COUNT(*) as total_checks,
          SUM(CASE WHEN conflict_found = 1 THEN 1 ELSE 0 END) as conflicts_found,
          SUM(CASE WHEN conflict_severity = 'critical' THEN 1 ELSE 0 END) as critical_conflicts,
          SUM(CASE WHEN conflict_severity = 'high' THEN 1 ELSE 0 END) as high_conflicts,
          AVG(response_time_ms) as avg_response_time,
          MAX(response_time_ms) as max_response_time
        FROM conflict_checks 
        WHERE 1=1 ${dateFilter}
      `;
      
      this.db.get(sql, [], (err, row) => {
        if (err) {
          logger.error('Error getting conflict statistics:', err);
          reject(err);
        } else {
          resolve(row);
        }
      });
    });
  }
}

module.exports = ConflictDetectionService;