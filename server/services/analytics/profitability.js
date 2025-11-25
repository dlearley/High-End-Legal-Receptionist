const { db } = require('../../database/connection');
const moment = require('moment');
const _ = require('lodash');

async function getProfitabilityHeatmap(filters) {
  const { startDate, endDate, practiceAreaId, includeProjected } = filters;
  
  try {
    // Build base query conditions
    const whereConditions = [];
    const queryParams = [];
    
    if (startDate) {
      whereConditions.push('c.intake_date >= ?');
      queryParams.push(startDate);
    }
    if (endDate) {
      whereConditions.push('c.intake_date <= ?');
      queryParams.push(endDate);
    }
    if (practiceAreaId) {
      whereConditions.push('pa.id = ?');
      queryParams.push(practiceAreaId);
    }
    
    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
    
    // Get profitability data by practice area
    const profitabilityQuery = `
      SELECT 
        pa.id as practice_area_id,
        pa.name as practice_area,
        pa.average_case_value as estimated_case_value,
        COUNT(c.id) as total_cases,
        COUNT(CASE WHEN c.status IN ('settled', 'closed') THEN 1 END) as closed_cases,
        COALESCE(SUM(c.actual_value), 0) as total_revenue,
        COALESCE(SUM(c.estimated_value), 0) as estimated_revenue,
        AVG(CASE WHEN c.status IN ('settled', 'closed') THEN c.actual_value ELSE NULL END) as avg_case_value,
        AVG(EXTRACT(EPOCH FROM (c.closed_date - c.intake_date))/86400) as avg_case_duration_days
      FROM practice_areas pa
      LEFT JOIN cases c ON pa.id = c.practice_area_id
      ${whereClause}
      GROUP BY pa.id, pa.name, pa.average_case_value
      ORDER BY total_revenue DESC
    `;
    
    const profitabilityResults = await db.raw(profitabilityQuery, queryParams);
    const practiceAreas = profitabilityResults.rows.map(row => {
      const totalCosts = calculatePracticeAreaCosts(row.total_cases, row.avg_case_duration_days);
      const profitability = row.total_revenue - totalCosts;
      const profitMargin = row.total_revenue > 0 ? (profitability / row.total_revenue) * 100 : 0;
      const roi = totalCosts > 0 ? (row.total_revenue / totalCosts) * 100 : 0;
      
      return {
        practiceAreaId: row.practice_area_id,
        practiceArea: row.practice_area,
        metrics: {
          totalCases: row.total_cases,
          closedCases: row.closed_cases,
          totalRevenue: parseFloat(row.total_revenue),
          estimatedRevenue: parseFloat(row.estimated_revenue),
          averageCaseValue: parseFloat(row.avg_case_value) || 0,
          averageCaseDuration: parseFloat(row.avg_case_duration_days) || 0,
          totalCosts,
          profitability,
          profitMargin,
          roi
        }
      };
    });
    
    // Get intake volume by practice area over time
    const volumeQuery = `
      SELECT 
        pa.id as practice_area_id,
        pa.name as practice_area,
        DATE_TRUNC('week', c.intake_date) as week_start,
        COUNT(c.id) as weekly_volume,
        COUNT(CASE WHEN c.status IN ('settled', 'closed') THEN 1 END) as weekly_closed
      FROM practice_areas pa
      LEFT JOIN cases c ON pa.id = c.practice_area_id
      ${whereClause}
      GROUP BY pa.id, pa.name, week_start
      ORDER BY pa.name, week_start
    `;
    
    const volumeResults = await db.raw(volumeQuery, queryParams);
    const volumeData = _.groupBy(volumeResults.rows, 'practice_area_id');
    
    // Calculate heat map data
    const heatmapData = practiceAreas.map(area => {
      const weeklyVolumes = volumeData[area.practiceAreaId] || [];
      const avgWeeklyVolume = weeklyVolumes.length > 0 ? 
        weeklyVolumes.reduce((sum, week) => sum + week.weekly_volume, 0) / weeklyVolumes.length : 0;
      
      // Calculate heat score based on profitability and volume
      const profitScore = Math.min(area.metrics.profitMargin / 20, 5); // Normalize to 0-5
      const volumeScore = Math.min(avgWeeklyVolume / 10, 5); // Normalize to 0-5
      const heatScore = (profitScore + volumeScore) / 2;
      
      return {
        ...area,
        heatmap: {
          heatScore: Math.round(heatScore * 100) / 100,
          heatCategory: getHeatCategory(heatScore),
          avgWeeklyVolume: Math.round(avgWeeklyVolume * 100) / 100,
          revenuePerCase: area.metrics.totalCases > 0 ? 
            area.metrics.totalRevenue / area.metrics.totalCases : 0,
          costPerAcquisition: area.metrics.totalCases > 0 ? 
            area.metrics.totalCosts / area.metrics.totalCases : 0
        }
      };
    });
    
    // Get cost per acquisition metrics
    const cpaQuery = `
      SELECT 
        pa.id as practice_area_id,
        pa.name as practice_area,
        COUNT(ce.call_id) as total_calls,
        COUNT(DISTINCT c.id) as converted_cases,
        SUM(CASE WHEN ce.event_type = 'incoming' THEN 1 ELSE 0 END) as marketing_calls
      FROM practice_areas pa
      LEFT JOIN intake_events ie ON pa.id = ie.practice_area_id
      LEFT JOIN call_events ce ON ie.call_id = ce.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      ${whereClause}
      GROUP BY pa.id, pa.name
    `;
    
    const cpaResults = await db.raw(cpaQuery, queryParams);
    const cpaData = cpaResults.rows.map(row => ({
      practiceAreaId: row.practice_area_id,
      practiceArea: row.practice_area,
      totalCalls: row.total_calls,
      convertedCases: row.converted_cases,
      conversionRate: row.total_calls > 0 ? (row.converted_cases / row.total_calls) * 100 : 0,
      costPerCall: 15, // Average cost per call
      costPerAcquisition: row.converted_cases > 0 ? (row.total_calls * 15) / row.converted_cases : 0
    }));
    
    // Merge CPA data with heatmap data
    const enrichedData = heatmapData.map(area => {
      const cpaInfo = cpaData.find(cpa => cpa.practiceAreaId === area.practiceAreaId) || {};
      return {
        ...area,
        acquisition: {
          totalCalls: cpaInfo.totalCalls || 0,
          convertedCases: cpaInfo.convertedCases || 0,
          conversionRate: cpaInfo.conversionRate || 0,
          costPerCall: cpaInfo.costPerCall || 0,
          costPerAcquisition: cpaInfo.costPerAcquisition || 0
        }
      };
    });
    
    // Calculate totals and averages
    const totalRevenue = enrichedData.reduce((sum, area) => sum + area.metrics.totalRevenue, 0);
    const totalCosts = enrichedData.reduce((sum, area) => sum + area.metrics.totalCosts, 0);
    const totalProfitability = totalRevenue - totalCosts;
    const averageProfitMargin = totalRevenue > 0 ? (totalProfitability / totalRevenue) * 100 : 0;
    
    return {
      practiceAreas: enrichedData,
      summary: {
        totalRevenue,
        totalCosts,
        totalProfitability,
        averageProfitMargin,
        topPerformingArea: enrichedData.reduce((best, current) => 
          current.metrics.profitability > best.metrics.profitability ? current : best
        , enrichedData[0])
      },
      volumeData: Object.keys(volumeData).map(practiceAreaId => ({
        practiceAreaId,
        weeklyData: volumeData[practiceAreaId].map(week => ({
          weekStart: week.week_start,
          volume: week.weekly_volume,
          closed: week.weekly_closed
        }))
      })),
      metadata: {
        filters,
        includeProjected,
        dataPoints: enrichedData.length
      }
    };
    
  } catch (error) {
    console.error('Error in getProfitabilityHeatmap:', error);
    throw error;
  }
}

function calculatePracticeAreaCosts(totalCases, avgDurationDays) {
  // Calculate costs based on attorney time, overhead, and operational costs
  const avgAttorneyHourlyRate = 350; // Average hourly rate across practice areas
  const avgHoursPerCase = avgDurationDays * 0.5; // Assume 0.5 hours per day of work
  const attorneyCosts = totalCases * avgHoursPerCase * avgAttorneyHourlyRate;
  
  // Add overhead costs (rent, utilities, admin staff, etc.)
  const overheadPerCase = 2000;
  const overheadCosts = totalCases * overheadPerCase;
  
  // Add marketing costs
  const marketingCostPerCase = 500;
  const marketingCosts = totalCases * marketingCostPerCase;
  
  return attorneyCosts + overheadCosts + marketingCosts;
}

function getHeatCategory(score) {
  if (score >= 4) return 'hot';
  if (score >= 3) return 'warm';
  if (score >= 2) return 'cool';
  return 'cold';
}

module.exports = { getProfitabilityHeatmap };