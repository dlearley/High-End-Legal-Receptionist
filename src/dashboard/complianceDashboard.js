const express = require('express');
const { getDatabase } = require('../database/init');
const { logger } = require('../utils/logger');

class ComplianceDashboard {
  constructor() {
    this.db = getDatabase();
  }

  async getDashboardData(timeframe = '30d') {
    try {
      const dateFilter = this.getDateFilter(timeframe);
      
      const [
        violations,
        conflictStats,
        disclaimerStats,
        consentStats,
        recentActivity,
        complianceScore
      ] = await Promise.all([
        this.getViolations(dateFilter),
        this.getConflictStats(dateFilter),
        this.getDisclaimerStats(dateFilter),
        this.getConsentStats(dateFilter),
        this.getRecentActivity(),
        this.calculateOverallComplianceScore(dateFilter)
      ]);
      
      return {
        timeframe,
        generatedAt: new Date().toISOString(),
        summary: {
          complianceScore,
          totalViolations: violations.length,
          criticalViolations: violations.filter(v => v.severity === 'critical').length,
          highViolations: violations.filter(v => v.severity === 'high').length,
          conflictChecks: conflictStats.totalChecks,
          conflictDetectionRate: conflictStats.detectionRate,
          disclaimerComplianceRate: disclaimerStats.complianceRate,
          consentComplianceRate: consentStats.complianceRate
        },
        violations: this.categorizeViolations(violations),
        conflictDetection: conflictStats,
        disclaimerCompliance: disclaimerStats,
        consentManagement: consentStats,
        recentActivity,
        alerts: await this.getActiveAlerts(),
        trends: await this.getComplianceTrends()
      };
      
    } catch (error) {
      logger.error('Error generating dashboard data:', error);
      throw new Error('Failed to generate dashboard data');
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

  async getViolations(dateFilter) {
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT 
          violation_id,
          violation_type,
          severity,
          description,
          affected_user_id,
          session_id,
          detected_at,
          resolved_at,
          resolution_notes,
          alert_sent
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

  async getConflictStats(dateFilter) {
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT 
          COUNT(*) as total_checks,
          SUM(CASE WHEN conflict_found = 1 THEN 1 ELSE 0 END) as conflicts_found,
          SUM(CASE WHEN conflict_severity = 'critical' THEN 1 ELSE 0 END) as critical_conflicts,
          SUM(CASE WHEN conflict_severity = 'high' THEN 1 ELSE 0 END) as high_conflicts,
          AVG(response_time_ms) as avg_response_time,
          MAX(response_time_ms) as max_response_time
        FROM conflict_checks 
        WHERE check_timestamp >= ${dateFilter}
      `;
      
      this.db.get(sql, [], (err, row) => {
        if (err) {
          reject(err);
        } else {
          const detectionRate = row.total_checks > 0 ? 
            (row.conflicts_found / row.total_checks * 100).toFixed(2) : 0;
          
          resolve({
            totalChecks: row.total_checks,
            conflictsFound: row.conflicts_found,
            criticalConflicts: row.critical_conflicts,
            highConflicts: row.high_conflicts,
            avgResponseTime: Math.round(row.avg_response_time || 0),
            maxResponseTime: row.max_response_time,
            detectionRate: parseFloat(detectionRate)
          });
        }
      });
    });
  }

  async getDisclaimerStats(dateFilter) {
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
          const total = rows.reduce((sum, row) => sum + row.total, 0);
          const accepted = rows.reduce((sum, row) => sum + row.accepted, 0);
          const complianceRate = total > 0 ? (accepted / total * 100).toFixed(2) : 0;
          
          resolve({
            byType: rows,
            totalDisclaimers: total,
            totalAccepted: accepted,
            totalDeclined: rows.reduce((sum, row) => sum + row.declined, 0),
            totalAcknowledged: rows.reduce((sum, row) => sum + row.acknowledged, 0),
            complianceRate: parseFloat(complianceRate)
          });
        }
      });
    });
  }

  async getConsentStats(dateFilter) {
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
          const total = rows.reduce((sum, row) => sum + row.total, 0);
          const given = rows.reduce((sum, row) => sum + row.given, 0);
          const complianceRate = total > 0 ? (given / total * 100).toFixed(2) : 0;
          
          resolve({
            byType: rows,
            totalConsents: total,
            totalGiven: given,
            totalDenied: rows.reduce((sum, row) => sum + row.denied, 0),
            totalWithdrawn: rows.reduce((sum, row) => sum + row.withdrawn, 0),
            complianceRate: parseFloat(complianceRate)
          });
        }
      });
    });
  }

  async getRecentActivity(limit = 50) {
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT 
          event_id,
          event_type,
          user_id,
          resource_id,
          action,
          timestamp,
          severity,
          compliance_framework
        FROM audit_logs 
        WHERE timestamp >= datetime('now', '-7 days')
        ORDER BY timestamp DESC
        LIMIT ?
      `;
      
      this.db.all(sql, [limit], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve(rows);
        }
      });
    });
  }

  async getActiveAlerts() {
    return new Promise((resolve, reject) => {
      const sql = `
        SELECT 
          violation_id,
          violation_type,
          severity,
          description,
          affected_user_id,
          detected_at,
          resolved_at
        FROM compliance_violations 
        WHERE (severity = 'critical' OR severity = 'high') 
        AND resolved_at IS NULL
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

  async getComplianceTrends() {
    const sql = `
      SELECT 
        DATE(detected_at) as date,
        COUNT(*) as violations,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
        SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high
      FROM compliance_violations 
      WHERE detected_at >= datetime('now', '-30 days')
      GROUP BY DATE(detected_at)
      ORDER BY date DESC
    `;
    
    return new Promise((resolve, reject) => {
      this.db.all(sql, [], (err, rows) => {
        if (err) {
          reject(err);
        } else {
          resolve({
            violations: rows,
            summary: {
              totalDays: rows.length,
              avgViolationsPerDay: rows.length > 0 ? 
                (rows.reduce((sum, row) => sum + row.violations, 0) / rows.length).toFixed(2) : 0
            }
          });
        }
      });
    });
  }

  categorizeViolations(violations) {
    return {
      critical: violations.filter(v => v.severity === 'critical'),
      high: violations.filter(v => v.severity === 'high'),
      medium: violations.filter(v => v.severity === 'medium'),
      low: violations.filter(v => v.severity === 'low'),
      byType: this.groupByType(violations)
    };
  }

  groupByType(violations) {
    const grouped = {};
    
    violations.forEach(violation => {
      if (!grouped[violation.violation_type]) {
        grouped[violation.violation_type] = {
          total: 0,
          critical: 0,
          high: 0,
          medium: 0,
          low: 0
        };
      }
      
      grouped[violation.violation_type].total++;
      grouped[violation.violation_type][violation.severity]++;
    });
    
    return grouped;
  }

  async calculateOverallComplianceScore(dateFilter) {
    try {
      const [violations, conflictStats, disclaimerStats, consentStats] = await Promise.all([
        this.getViolations(dateFilter),
        this.getConflictStats(dateFilter),
        this.getDisclaimerStats(dateFilter),
        this.getConsentStats(dateFilter)
      ]);
      
      let score = 100;
      
      // Deduct points for violations
      const criticalViolations = violations.filter(v => v.severity === 'critical').length;
      const highViolations = violations.filter(v => v.severity === 'high').length;
      const mediumViolations = violations.filter(v => v.severity === 'medium').length;
      
      score -= (criticalViolations * 25);
      score -= (highViolations * 15);
      score -= (mediumViolations * 5);
      
      // Bonus points for good conflict detection (should be finding conflicts when they exist)
      if (conflictStats.totalChecks > 0) {
        const detectionRate = conflictStats.conflictsFound / conflictStats.totalChecks;
        score += Math.round(detectionRate * 5); // Up to 5 points for good detection
      }
      
      // Bonus points for disclaimer compliance
      score += Math.round(disclaimerStats.complianceRate * 0.25); // Up to 25 points
      
      // Bonus points for consent compliance
      score += Math.round(consentStats.complianceRate * 0.25); // Up to 25 points
      
      // Penalty for slow conflict detection
      if (conflictStats.avgResponseTime > 100) {
        score -= Math.min(10, Math.round((conflictStats.avgResponseTime - 100) / 50));
      }
      
      return Math.max(0, Math.min(100, score));
    } catch (error) {
      logger.error('Error calculating compliance score:', error);
      return 0;
    }
  }

  async exportComplianceData(format = 'json', timeframe = '30d') {
    try {
      const dashboardData = await this.getDashboardData(timeframe);
      
      if (format === 'csv') {
        return this.convertToCSV(dashboardData);
      } else if (format === 'pdf') {
        // In a real implementation, you would use a PDF library
        return { error: 'PDF export not implemented' };
      }
      
      return dashboardData;
    } catch (error) {
      logger.error('Error exporting compliance data:', error);
      throw new Error('Failed to export compliance data');
    }
  }

  convertToCSV(data) {
    // Convert violations to CSV
    const csvHeaders = [
      'Violation ID', 'Type', 'Severity', 'Description', 'User ID', 
      'Session ID', 'Detected At', 'Resolved At'
    ];
    
    const csvRows = data.violations.critical
      .concat(data.violations.high)
      .concat(data.violations.medium)
      .concat(data.violations.low)
      .map(violation => [
        violation.violation_id,
        violation.violation_type,
        violation.severity,
        `"${violation.description.replace(/"/g, '""')}"`,
        violation.affected_user_id || '',
        violation.session_id || '',
        violation.detected_at,
        violation.resolved_at || ''
      ]);
    
    return [csvHeaders, ...csvRows].map(row => row.join(',')).join('\n');
  }
}

module.exports = ComplianceDashboard;