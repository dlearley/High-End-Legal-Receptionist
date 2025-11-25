const { db } = require('../../database/connection');
const moment = require('moment');

async function getConversionFunnel(filters) {
  const { startDate, endDate, practiceAreaId, attorneyId, granularity } = filters;
  
  try {
    // Build base query conditions
    const whereConditions = [];
    const queryParams = [];
    
    if (startDate) {
      whereConditions.push('ce.event_time >= ?');
      queryParams.push(startDate);
    }
    if (endDate) {
      whereConditions.push('ce.event_time <= ?');
      queryParams.push(endDate);
    }
    if (practiceAreaId) {
      whereConditions.push('pa.id = ?');
      queryParams.push(practiceAreaId);
    }
    if (attorneyId) {
      whereConditions.push('a.id = ?');
      queryParams.push(attorneyId);
    }
    
    const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
    
    // Get conversion funnel data
    const funnelQuery = `
      WITH call_events AS (
        SELECT 
          ce.call_id,
          ce.event_time,
          ce.phone_number,
          ce.status,
          ROW_NUMBER() OVER (PARTITION BY ce.call_id ORDER BY ce.event_time) as rn
        FROM call_events ce
        ${whereClause}
      ),
      intake_events AS (
        SELECT 
          ie.call_id,
          ie.event_type,
          ie.event_time,
          ie.practice_area_id,
          ROW_NUMBER() OVER (PARTITION BY ie.call_id ORDER BY ie.event_time) as rn
        FROM intake_events ie
        ${whereClause.replace('ce.', 'ie.')}
      ),
      routing_events AS (
        SELECT 
          re.call_id,
          re.event_type,
          re.event_time,
          re.attorney_id,
          ROW_NUMBER() OVER (PARTITION BY re.call_id ORDER BY re.event_time) as rn
        FROM routing_events re
        ${whereClause.replace('ce.', 're.')}
      ),
      cases AS (
        SELECT 
          c.originating_call_id,
          c.status,
          c.intake_date,
          c.assignment_date
        FROM cases c
        ${whereClause.replace('ce.', 'c.')}
      )
      
      SELECT 
        COUNT(DISTINCT ce.call_id) as total_calls,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'started' THEN ie.call_id END) as intake_started,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'qualified' THEN ie.call_id END) as intake_qualified,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'completed' THEN ie.call_id END) as intake_completed,
        COUNT(DISTINCT CASE WHEN re.event_type = 'assigned' THEN re.call_id END) as attorney_assigned,
        COUNT(DISTINCT CASE WHEN c.originating_call_id IS NOT NULL THEN c.originating_call_id END) as case_created,
        COUNT(DISTINCT CASE WHEN c.status IN ('settled', 'closed') THEN c.originating_call_id END) as case_closed
      FROM call_events ce
      LEFT JOIN intake_events ie ON ce.call_id = ie.call_id
      LEFT JOIN routing_events re ON ce.call_id = re.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      LEFT JOIN practice_areas pa ON ie.practice_area_id = pa.id
      LEFT JOIN attorneys a ON re.attorney_id = a.id
      ${whereClause}
    `;
    
    const funnelResult = await db.raw(funnelQuery, queryParams);
    const funnelData = funnelResult.rows[0];
    
    // Calculate conversion rates
    const totalCalls = funnelData.total_calls || 1;
    const conversionRates = {
      callsToIntake: (funnelData.intake_started / totalCalls) * 100,
      intakeToQualified: (funnelData.intake_qualified / Math.max(funnelData.intake_started, 1)) * 100,
      qualifiedToCompleted: (funnelData.intake_completed / Math.max(funnelData.intake_qualified, 1)) * 100,
      completedToAssigned: (funnelData.attorney_assigned / Math.max(funnelData.intake_completed, 1)) * 100,
      assignedToCase: (funnelData.case_created / Math.max(funnelData.attorney_assigned, 1)) * 100,
      caseToClosed: (funnelData.case_closed / Math.max(funnelData.case_created, 1)) * 100,
      overall: (funnelData.case_closed / totalCalls) * 100
    };
    
    // Get conversion by practice area
    const practiceAreaQuery = `
      SELECT 
        pa.name as practice_area,
        pa.id as practice_area_id,
        COUNT(DISTINCT ce.call_id) as total_calls,
        COUNT(DISTINCT CASE WHEN c.originating_call_id IS NOT NULL THEN c.originating_call_id END) as cases_created
      FROM call_events ce
      LEFT JOIN intake_events ie ON ce.call_id = ie.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      LEFT JOIN practice_areas pa ON ie.practice_area_id = pa.id
      ${whereClause}
      GROUP BY pa.id, pa.name
      ORDER BY cases_created DESC
    `;
    
    const practiceAreaResults = await db.raw(practiceAreaQuery, queryParams);
    const byPracticeArea = practiceAreaResults.rows.map(row => ({
      practiceArea: row.practice_area,
      practiceAreaId: row.practice_area_id,
      totalCalls: row.total_calls,
      casesCreated: row.cases_created,
      conversionRate: row.total_calls > 0 ? (row.cases_created / row.total_calls) * 100 : 0
    }));
    
    // Get conversion by time period
    const timeFormat = granularity === 'hourly' ? 'YYYY-MM-DD HH24:00:00' : 
                      granularity === 'daily' ? 'YYYY-MM-DD' : 
                      'YYYY-MM-DD';
    
    const timeSeriesQuery = `
      SELECT 
        DATE_TRUNC('${granularity === 'hourly' ? 'hour' : granularity === 'daily' ? 'day' : 'week'}', ce.event_time) as time_period,
        COUNT(DISTINCT ce.call_id) as total_calls,
        COUNT(DISTINCT CASE WHEN c.originating_call_id IS NOT NULL THEN c.originating_call_id END) as cases_created
      FROM call_events ce
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      ${whereClause}
      GROUP BY time_period
      ORDER BY time_period ASC
    `;
    
    const timeSeriesResults = await db.raw(timeSeriesQuery, queryParams);
    const timeSeries = timeSeriesResults.rows.map(row => ({
      timePeriod: row.time_period,
      totalCalls: row.total_calls,
      casesCreated: row.cases_created,
      conversionRate: row.total_calls > 0 ? (row.cases_created / row.total_calls) * 100 : 0
    }));
    
    // Calculate trend
    const recentPeriods = timeSeries.slice(-7);
    const earlierPeriods = timeSeries.slice(-14, -7);
    
    const recentAvgConversion = recentPeriods.length > 0 ? 
      recentPeriods.reduce((sum, p) => sum + p.conversionRate, 0) / recentPeriods.length : 0;
    
    const earlierAvgConversion = earlierPeriods.length > 0 ? 
      earlierPeriods.reduce((sum, p) => sum + p.conversionRate, 0) / earlierPeriods.length : 0;
    
    const trend = recentAvgConversion > earlierAvgConversion ? 'improving' : 
                 recentAvgConversion < earlierAvgConversion ? 'declining' : 'stable';
    
    return {
      funnel: {
        totalCalls: funnelData.total_calls,
        intakeStarted: funnelData.intake_started,
        intakeQualified: funnelData.intake_qualified,
        intakeCompleted: funnelData.intake_completed,
        attorneyAssigned: funnelData.attorney_assigned,
        caseCreated: funnelData.case_created,
        caseClosed: funnelData.case_closed
      },
      conversionRates,
      byPracticeArea,
      timeSeries,
      overallConversionRate: conversionRates.overall,
      trend,
      metadata: {
        filters,
        granularity,
        dataPoints: timeSeries.length
      }
    };
    
  } catch (error) {
    console.error('Error in getConversionFunnel:', error);
    throw error;
  }
}

module.exports = { getConversionFunnel };