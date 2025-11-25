const { db } = require('../../database/connection');
const moment = require('moment');
const _ = require('lodash');

async function getAttorneyUtilization(filters) {
  const { startDate, endDate, practiceAreaId, attorneyId, metric } = filters;
  
  try {
    // Build base query conditions
    const whereConditions = [];
    const queryParams = [];
    
    if (startDate) {
      whereConditions.push('re.event_time >= ?');
      queryParams.push(startDate);
    }
    if (endDate) {
      whereConditions.push('re.event_time <= ?');
      queryParams.push(endDate);
    }
    if (practiceAreaId) {
      whereConditions.push('a.practice_area_id = ?');
      queryParams.push(practiceAreaId);
    }
    if (attorneyId) {
      whereConditions.push('a.id = ?');
      queryParams.push(attorneyId);
    }
    
    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
    
    // Get attorney utilization data
    const utilizationQuery = `
      SELECT 
        a.id as attorney_id,
        a.first_name,
        a.last_name,
        a.email,
        a.hourly_rate,
        a.is_active,
        pa.name as practice_area,
        pa.id as practice_area_id,
        COUNT(DISTINCT c.id) as total_cases,
        COUNT(DISTINCT CASE WHEN c.status IN ('settled', 'closed') THEN c.id END) as closed_cases,
        COALESCE(SUM(CASE WHEN c.actual_value IS NOT NULL THEN c.actual_value ELSE 0 END), 0) as total_revenue,
        AVG(EXTRACT(EPOCH FROM (c.closed_date - c.assignment_date))/86400) as avg_case_resolution_days,
        -- Calculate billable hours (simplified estimation)
        COUNT(DISTINCT re.id) * 0.5 as estimated_billable_hours,
        -- Calculate available working hours
        (EXTRACT(EPOCH FROM (? - ?)) / 3600) * 8 as total_available_hours
      FROM attorneys a
      LEFT JOIN practice_areas pa ON a.practice_area_id = pa.id
      LEFT JOIN routing_events re ON a.id = re.attorney_id AND re.event_type = 'assigned'
      LEFT JOIN cases c ON a.id = c.attorney_id
      ${whereClause}
      GROUP BY a.id, a.first_name, a.last_name, a.email, a.hourly_rate, a.is_active, pa.name, pa.id
      ORDER BY total_revenue DESC
    `;
    
    // Add date parameters for working hours calculation
    queryParams.push(endDate || new Date(), startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000));
    
    const utilizationResults = await db.raw(utilizationQuery, queryParams);
    
    const attorneys = utilizationResults.rows.map(row => {
      const totalAvailableHours = parseFloat(row.total_available_hours) || 160; // Default to 160 hours (40 hrs/week * 4 weeks)
      const estimatedBillableHours = parseFloat(row.estimated_billable_hours) || 0;
      const utilizationRate = totalAvailableHours > 0 ? (estimatedBillableHours / totalAvailableHours) * 100 : 0;
      
      // Calculate productivity metrics
      const casesPerMonth = row.total_cases > 0 ? (row.total_cases / 4) : 0; // Assuming 4-week period
      const revenuePerHour = estimatedBillableHours > 0 ? (row.total_revenue / estimatedBillableHours) : 0;
      const revenuePerCase = row.total_cases > 0 ? (row.total_revenue / row.total_cases) : 0;
      
      // Calculate efficiency score
      const efficiencyScore = calculateEfficiencyScore({
        utilizationRate,
        casesPerMonth,
        revenuePerHour,
        avgResolutionDays: parseFloat(row.avg_case_resolution_days) || 0
      });
      
      return {
        attorneyId: row.attorney_id,
        name: `${row.first_name} ${row.last_name}`,
        email: row.email,
        practiceArea: row.practice_area,
        practiceAreaId: row.practice_area_id,
        hourlyRate: parseFloat(row.hourly_rate),
        isActive: row.is_active,
        metrics: {
          totalCases: row.total_cases,
          closedCases: row.closed_cases,
          totalRevenue: parseFloat(row.total_revenue),
          estimatedBillableHours,
          totalAvailableHours,
          utilizationRate: Math.round(utilizationRate * 100) / 100,
          casesPerMonth: Math.round(casesPerMonth * 100) / 100,
          revenuePerHour: Math.round(revenuePerHour * 100) / 100,
          revenuePerCase: Math.round(revenuePerCase * 100) / 100,
          avgCaseResolutionDays: parseFloat(row.avg_case_resolution_days) || 0,
          efficiencyScore
        }
      };
    });
    
    // Get utilization trends over time
    const trendsQuery = `
      SELECT 
        a.id as attorney_id,
        DATE_TRUNC('week', re.event_time) as week_start,
        COUNT(DISTINCT re.id) as weekly_assignments,
        COUNT(DISTINCT c.id) as weekly_cases_completed
      FROM attorneys a
      LEFT JOIN routing_events re ON a.id = re.attorney_id AND re.event_type = 'assigned'
      LEFT JOIN cases c ON a.id = c.attorney_id 
        AND c.assignment_date >= DATE_TRUNC('week', re.event_time) 
        AND c.assignment_date < DATE_TRUNC('week', re.event_time) + INTERVAL '1 week'
      ${whereClause.replace('re.event_time', 're.event_time')}
      GROUP BY a.id, week_start
      ORDER BY a.id, week_start
    `;
    
    const trendsResults = await db.raw(trendsQuery, queryParams.slice(0, -2)); // Remove date parameters
    const trendsData = _.groupBy(trendsResults.rows, 'attorney_id');
    
    // Merge trends with attorney data
    const enrichedAttorneys = attorneys.map(attorney => ({
      ...attorney,
      trends: (trendsData[attorney.attorneyId] || []).map(week => ({
        weekStart: week.week_start,
        assignments: week.weekly_assignments,
        casesCompleted: week.weekly_cases_completed
      }))
    }));
    
    // Calculate staffing recommendations
    const staffingRecommendations = generateStaffingRecommendations(enrichedAttorneys);
    
    // Calculate summary metrics
    const activeAttorneys = enrichedAttorneys.filter(a => a.isActive);
    const averageUtilizationRate = activeAttorneys.length > 0 ? 
      activeAttorneys.reduce((sum, a) => sum + a.metrics.utilizationRate, 0) / activeAttorneys.length : 0;
    
    const totalRevenue = activeAttorneys.reduce((sum, a) => sum + a.metrics.totalRevenue, 0);
    const totalBillableHours = activeAttorneys.reduce((sum, a) => sum + a.metrics.estimatedBillableHours, 0);
    const totalAvailableHours = activeAttorneys.reduce((sum, a) => sum + a.metrics.totalAvailableHours, 0);
    
    const staffingEfficiency = totalAvailableHours > 0 ? (totalBillableHours / totalAvailableHours) * 100 : 0;
    
    // Group by practice area for comparison
    const practiceAreaStats = _.groupBy(activeAttorneys, 'practiceArea');
    const byPracticeArea = Object.keys(practiceAreaStats).map(practiceArea => {
      const areaAttorneys = practiceAreaStats[practiceArea];
      const areaUtilization = areaAttorneys.reduce((sum, a) => sum + a.metrics.utilizationRate, 0) / areaAttorneys.length;
      const areaRevenue = areaAttorneys.reduce((sum, a) => sum + a.metrics.totalRevenue, 0);
      
      return {
        practiceArea,
        attorneyCount: areaAttorneys.length,
        averageUtilization: Math.round(areaUtilization * 100) / 100,
        totalRevenue: areaRevenue,
        topPerformer: areaAttorneys.reduce((best, current) => 
          current.metrics.efficiencyScore > best.metrics.efficiencyScore ? current : best
        )
      };
    });
    
    return {
      attorneys: enrichedAttorneys,
      summary: {
        totalAttorneys: activeAttorneys.length,
        averageUtilizationRate: Math.round(averageUtilizationRate * 100) / 100,
        staffingEfficiency: Math.round(staffingEfficiency * 100) / 100,
        totalRevenue,
        totalBillableHours,
        totalAvailableHours
      },
      byPracticeArea,
      staffingRecommendations,
      metadata: {
        filters,
        metric,
        dataPoints: enrichedAttorneys.length
      }
    };
    
  } catch (error) {
    console.error('Error in getAttorneyUtilization:', error);
    throw error;
  }
}

function calculateEfficiencyScore(metrics) {
  const { utilizationRate, casesPerMonth, revenuePerHour, avgResolutionDays } = metrics;
  
  // Normalize each component (0-1 scale)
  const utilizationScore = Math.min(utilizationRate / 80, 1); // Ideal utilization is 80%
  const volumeScore = Math.min(casesPerMonth / 10, 1); // 10 cases per month is excellent
  const revenueScore = Math.min(revenuePerHour / 500, 1); // $500/hour is excellent
  const speedScore = avgResolutionDays > 0 ? Math.max(0, 1 - (avgResolutionDays / 180)) : 1; // Faster resolution is better
  
  // Weighted average (adjust weights based on business priorities)
  return Math.round((utilizationScore * 0.3 + volumeScore * 0.2 + revenueScore * 0.3 + speedScore * 0.2) * 100);
}

function generateStaffingRecommendations(attorneys) {
  const recommendations = [];
  
  // Find overutilized attorneys (>85% utilization)
  const overutilized = attorneys.filter(a => a.metrics.utilizationRate > 85 && a.isActive);
  if (overutilized.length > 0) {
    recommendations.push({
      type: 'overutilization',
      severity: 'high',
      title: 'High Utilization Detected',
      description: `${overutilized.length} attorney(s) are over 85% utilized`,
      affectedAttorneys: overutilized.map(a => ({
        id: a.attorneyId,
        name: a.name,
        utilizationRate: a.metrics.utilizationRate,
        practiceArea: a.practiceArea
      })),
      recommendation: 'Consider redistributing workload or hiring additional staff in these practice areas'
    });
  }
  
  // Find underutilized attorneys (<50% utilization)
  const underutilized = attorneys.filter(a => a.metrics.utilizationRate < 50 && a.isActive);
  if (underutilized.length > 0) {
    recommendations.push({
      type: 'underutilization',
      severity: 'medium',
      title: 'Low Utilization Detected',
      description: `${underutilized.length} attorney(s) are under 50% utilized`,
      affectedAttorneys: underutilized.map(a => ({
        id: a.attorneyId,
        name: a.name,
        utilizationRate: a.metrics.utilizationRate,
        practiceArea: a.practiceArea
      })),
      recommendation: 'Review case distribution and consider cross-training or marketing initiatives'
    });
  }
  
  // Find practice areas with staffing imbalances
  const practiceAreaGroups = _.groupBy(attorneys.filter(a => a.isActive), 'practiceArea');
  Object.keys(practiceAreaGroups).forEach(practiceArea => {
    const areaAttorneys = practiceAreaGroups[practiceArea];
    const avgUtilization = areaAttorneys.reduce((sum, a) => sum + a.metrics.utilizationRate, 0) / areaAttorneys.length;
    
    if (avgUtilization > 85 && areaAttorneys.length < 3) {
      recommendations.push({
        type: 'capacity_constraint',
        severity: 'high',
        title: `Capacity Constraint in ${practiceArea}`,
        description: `Average utilization is ${Math.round(avgUtilization)}% with only ${areaAttorneys.length} attorney(s)`,
        practiceArea,
        recommendation: 'Consider hiring additional attorneys for this practice area'
      });
    }
  });
  
  return recommendations;
}

module.exports = { getAttorneyUtilization };