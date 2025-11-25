const { db, redis } = require('../../database/connection');
const moment = require('moment');

async function getLiveIntelligence(options = {}) {
  const { includeHistorical, timeWindow } = options;
  
  try {
    const now = new Date();
    const windowStart = new Date(now.getTime() - timeWindow * 60 * 1000);
    
    // Get real-time call stream data
    const activeCalls = await getActiveCalls();
    const callMetrics = await getCallMetrics(windowStart, now);
    const conversionMetrics = await getLiveConversionMetrics(windowStart, now);
    const utilizationMetrics = await getLiveUtilizationMetrics();
    const sentimentMetrics = await getLiveSentimentMetrics(windowStart, now);
    
    // Get performance heatmaps
    const performanceHeatmaps = await getPerformanceHeatmaps(windowStart, now);
    
    // Get real-time alerts
    const alerts = await getRealTimeAlerts();
    
    // Combine into comprehensive intelligence view
    const intelligence = {
      timestamp: now.toISOString(),
      timeWindow: `${timeWindow} minutes`,
      callStream: {
        activeCalls,
        metrics: callMetrics
      },
      conversion: conversionMetrics,
      utilization: utilizationMetrics,
      sentiment: sentimentMetrics,
      heatmaps: performanceHeatmaps,
      alerts,
      summary: generateLiveSummary({
        activeCalls,
        callMetrics,
        conversionMetrics,
        utilizationMetrics,
        sentimentMetrics,
        alerts
      })
    };
    
    // Add historical data if requested
    if (includeHistorical) {
      intelligence.historical = await getHistoricalData(timeWindow * 2);
    }
    
    return intelligence;
    
  } catch (error) {
    console.error('Error in getLiveIntelligence:', error);
    throw error;
  }
}

async function getActiveCalls() {
  try {
    // Get currently active calls from database and Redis
    const activeCallsQuery = `
      SELECT 
        ce.call_id,
        ce.phone_number,
        ce.event_time as call_start_time,
        ce.duration_seconds,
        ce.status,
        ie.event_type as intake_status,
        pa.name as practice_area,
        a.first_name || ' ' || a.last_name as assigned_attorney,
        re.event_time as assignment_time,
        sa.churn_risk,
        sa.sentiment_label
      FROM call_events ce
      LEFT JOIN intake_events ie ON ce.call_id = ie.call_id
      LEFT JOIN routing_events re ON ce.call_id = re.call_id AND re.event_type = 'assigned'
      LEFT JOIN attorneys a ON re.attorney_id = a.id
      LEFT JOIN practice_areas pa ON ie.practice_area_id = pa.id
      LEFT JOIN sentiment_analysis sa ON ce.call_id = sa.call_id
      WHERE ce.status = 'active'
      ORDER BY ce.event_time DESC
    `;
    
    const activeCallsResults = await db.raw(activeCallsQuery);
    
    // Get additional real-time data from Redis
    const redisActiveCalls = [];
    for (const call of activeCallsResults.rows) {
      const redisData = await redis.get(`active_call:${call.call_id}`);
      if (redisData) {
        const parsedData = JSON.parse(redisData);
        redisActiveCalls.push({
          ...call,
          realTimeData: parsedData
        });
      } else {
        redisActiveCalls.push(call);
      }
    }
    
    return redisActiveCalls.map(call => ({
      callId: call.call_id,
      phoneNumber: call.phone_number,
      startTime: call.call_start_time,
      duration: call.duration_seconds || 0,
      status: call.status,
      intakeStatus: call.intake_status,
      practiceArea: call.practice_area,
      assignedAttorney: call.assigned_attorney,
      assignmentTime: call.assignment_time,
      risk: {
        churnRisk: call.churn_risk ? parseFloat(call.churn_risk) : 0,
        sentiment: call.sentiment_label || 'unknown'
      },
      realTimeData: call.realTimeData || null
    }));
    
  } catch (error) {
    console.error('Error getting active calls:', error);
    return [];
  }
}

async function getCallMetrics(windowStart, windowEnd) {
  try {
    const metricsQuery = `
      SELECT 
        COUNT(*) as total_calls,
        COUNT(CASE WHEN event_type = 'incoming' THEN 1 END) as incoming_calls,
        COUNT(CASE WHEN event_type = 'answered' THEN 1 END) as answered_calls,
        COUNT(CASE WHEN event_type = 'transferred' THEN 1 END) as transferred_calls,
        COUNT(CASE WHEN event_type = 'ended' THEN 1 END) as completed_calls,
        AVG(duration_seconds) as avg_duration_seconds,
        MAX(duration_seconds) as max_duration_seconds,
        COUNT(CASE WHEN status = 'abandoned' THEN 1 END) as abandoned_calls
      FROM call_events
      WHERE event_time BETWEEN ? AND ?
    `;
    
    const metricsResults = await db.raw(metricsQuery, [windowStart, windowEnd]);
    const metrics = metricsResults.rows[0];
    
    // Calculate derived metrics
    const totalIncomingCalls = metrics.incoming_calls || 1;
    const answerRate = ((metrics.answered_calls || 0) / totalIncomingCalls) * 100;
    const abandonmentRate = ((metrics.abandoned_calls || 0) / totalIncomingCalls) * 100;
    const transferRate = ((metrics.transferred_calls || 0) / totalIncomingCalls) * 100;
    
    return {
      total: metrics.total_calls || 0,
      incoming: metrics.incoming_calls || 0,
      answered: metrics.answered_calls || 0,
      transferred: metrics.transferred_calls || 0,
      completed: metrics.completed_calls || 0,
      abandoned: metrics.abandoned_calls || 0,
      averageDuration: parseFloat(metrics.avg_duration_seconds) || 0,
      maxDuration: metrics.max_duration_seconds || 0,
      rates: {
        answer: Math.round(answerRate * 100) / 100,
        abandonment: Math.round(abandonmentRate * 100) / 100,
        transfer: Math.round(transferRate * 100) / 100
      }
    };
    
  } catch (error) {
    console.error('Error getting call metrics:', error);
    return {
      total: 0, incoming: 0, answered: 0, transferred: 0, 
      completed: 0, abandoned: 0, averageDuration: 0, maxDuration: 0,
      rates: { answer: 0, abandonment: 0, transfer: 0 }
    };
  }
}

async function getLiveConversionMetrics(windowStart, windowEnd) {
  try {
    const conversionQuery = `
      SELECT 
        COUNT(DISTINCT ce.call_id) as total_calls,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'started' THEN ie.call_id END) as intake_started,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'qualified' THEN ie.call_id END) as intake_qualified,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'completed' THEN ie.call_id END) as intake_completed,
        COUNT(DISTINCT CASE WHEN c.originating_call_id IS NOT NULL THEN c.originating_call_id END) as cases_created
      FROM call_events ce
      LEFT JOIN intake_events ie ON ce.call_id = ie.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      WHERE ce.event_time BETWEEN ? AND ?
    `;
    
    const conversionResults = await db.raw(conversionQuery, [windowStart, windowEnd]);
    const conversion = conversionResults.rows[0];
    
    const totalCalls = conversion.total_calls || 1;
    const conversionRates = {
      callsToIntake: ((conversion.intake_started || 0) / totalCalls) * 100,
      intakeToQualified: conversion.intake_started > 0 ? 
        ((conversion.intake_qualified || 0) / conversion.intake_started) * 100 : 0,
      qualifiedToCompleted: conversion.intake_qualified > 0 ? 
        ((conversion.intake_completed || 0) / conversion.intake_qualified) * 100 : 0,
      completedToCase: conversion.intake_completed > 0 ? 
        ((conversion.cases_created || 0) / conversion.intake_completed) * 100 : 0,
      overall: ((conversion.cases_created || 0) / totalCalls) * 100
    };
    
    return {
      funnel: {
        totalCalls: conversion.total_calls || 0,
        intakeStarted: conversion.intake_started || 0,
        intakeQualified: conversion.intake_qualified || 0,
        intakeCompleted: conversion.intake_completed || 0,
        casesCreated: conversion.cases_created || 0
      },
      conversionRates: Object.keys(conversionRates).reduce((acc, key) => ({
        ...acc,
        [key]: Math.round(conversionRates[key] * 100) / 100
      }), {})
    };
    
  } catch (error) {
    console.error('Error getting conversion metrics:', error);
    return {
      funnel: { totalCalls: 0, intakeStarted: 0, intakeQualified: 0, intakeCompleted: 0, casesCreated: 0 },
      conversionRates: { callsToIntake: 0, intakeToQualified: 0, qualifiedToCompleted: 0, completedToCase: 0, overall: 0 }
    };
  }
}

async function getLiveUtilizationMetrics() {
  try {
    const utilizationQuery = `
      SELECT 
        COUNT(CASE WHEN a.is_active = true THEN 1 END) as total_active_attorneys,
        COUNT(CASE WHEN re.event_time >= NOW() - INTERVAL '1 hour' THEN 1 END) as attorneys_with_recent_activity,
        COUNT(DISTINCT CASE WHEN ce.status = 'active' AND re.attorney_id IS NOT NULL THEN re.attorney_id END) as currently_busy_attorneys,
        AVG(a.hourly_rate) as avg_hourly_rate
      FROM attorneys a
      LEFT JOIN routing_events re ON a.id = re.attorney_id
      LEFT JOIN call_events ce ON re.call_id = ce.call_id
    `;
    
    const utilizationResults = await db.raw(utilizationQuery);
    const utilization = utilizationResults.rows[0];
    
    const totalActive = utilization.total_active_attorneys || 1;
    const currentlyBusy = utilization.currently_busy_attorneys || 0;
    const utilizationRate = (currentlyBusy / totalActive) * 100;
    
    return {
      totalActiveAttorneys: utilization.total_active_attorneys || 0,
      attorneysWithRecentActivity: utilization.attorneys_with_recent_activity || 0,
      currentlyBusyAttorneys: currentlyBusy,
      utilizationRate: Math.round(utilizationRate * 100) / 100,
      averageHourlyRate: parseFloat(utilization.avg_hourly_rate) || 0
    };
    
  } catch (error) {
    console.error('Error getting utilization metrics:', error);
    return {
      totalActiveAttorneys: 0,
      attorneysWithRecentActivity: 0,
      currentlyBusyAttorneys: 0,
      utilizationRate: 0,
      averageHourlyRate: 0
    };
  }
}

async function getLiveSentimentMetrics(windowStart, windowEnd) {
  try {
    const sentimentQuery = `
      SELECT 
        COUNT(*) as total_analyses,
        AVG(sentiment_score) as avg_sentiment_score,
        AVG(stress_level) as avg_stress_level,
        AVG(urgency_level) as avg_urgency_level,
        AVG(churn_risk) as avg_churn_risk,
        COUNT(CASE WHEN churn_risk >= 0.8 THEN 1 END) as high_risk_calls,
        COUNT(CASE WHEN sentiment_label = 'positive' THEN 1 END) as positive_calls,
        COUNT(CASE WHEN sentiment_label = 'neutral' THEN 1 END) as neutral_calls,
        COUNT(CASE WHEN sentiment_label = 'negative' THEN 1 END) as negative_calls
      FROM sentiment_analysis
      WHERE analysis_time BETWEEN ? AND ?
    `;
    
    const sentimentResults = await db.raw(sentimentQuery, [windowStart, windowEnd]);
    const sentiment = sentimentResults.rows[0];
    
    const totalAnalyses = sentiment.total_analyses || 1;
    const sentimentDistribution = {
      positive: ((sentiment.positive_calls || 0) / totalAnalyses) * 100,
      neutral: ((sentiment.neutral_calls || 0) / totalAnalyses) * 100,
      negative: ((sentiment.negative_calls || 0) / totalAnalyses) * 100
    };
    
    return {
      totalAnalyses: sentiment.total_analyses || 0,
      averageSentimentScore: parseFloat(sentiment.avg_sentiment_score) || 0,
      averageStressLevel: parseFloat(sentiment.avg_stress_level) || 0,
      averageUrgencyLevel: parseFloat(sentiment.avg_urgency_level) || 0,
      averageChurnRisk: parseFloat(sentiment.avg_churn_risk) || 0,
      highRiskCalls: sentiment.high_risk_calls || 0,
      sentimentDistribution
    };
    
  } catch (error) {
    console.error('Error getting sentiment metrics:', error);
    return {
      totalAnalyses: 0,
      averageSentimentScore: 0,
      averageStressLevel: 0,
      averageUrgencyLevel: 0,
      averageChurnRisk: 0,
      highRiskCalls: 0,
      sentimentDistribution: { positive: 0, neutral: 0, negative: 0 }
    };
  }
}

async function getPerformanceHeatmaps(windowStart, windowEnd) {
  try {
    // Practice area performance heatmap
    const practiceAreaQuery = `
      SELECT 
        pa.name as practice_area,
        COUNT(DISTINCT ce.call_id) as call_volume,
        COUNT(DISTINCT c.id) as cases_created,
        AVG(sa.churn_risk) as avg_risk_score,
        AVG(CASE WHEN c.actual_value IS NOT NULL THEN c.actual_value ELSE 0 END) as avg_case_value
      FROM practice_areas pa
      LEFT JOIN intake_events ie ON pa.id = ie.practice_area_id
      LEFT JOIN call_events ce ON ie.call_id = ce.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      LEFT JOIN sentiment_analysis sa ON ce.call_id = sa.call_id
      WHERE ce.event_time BETWEEN ? AND ?
      GROUP BY pa.id, pa.name
      ORDER BY call_volume DESC
    `;
    
    const practiceAreaResults = await db.raw(practiceAreaQuery, [windowStart, windowEnd]);
    
    const practiceAreaHeatmap = practiceAreaResults.rows.map(area => ({
      practiceArea: area.practice_area,
      metrics: {
        callVolume: area.call_volume || 0,
        casesCreated: area.cases_created || 0,
        conversionRate: area.call_volume > 0 ? ((area.cases_created || 0) / area.call_volume) * 100 : 0,
        averageRiskScore: parseFloat(area.avg_risk_score) || 0,
        averageCaseValue: parseFloat(area.avg_case_value) || 0
      },
      heatScore: calculatePracticeAreaHeatScore(area)
    }));
    
    return {
      practiceAreas: practiceAreaHeatmap
    };
    
  } catch (error) {
    console.error('Error getting performance heatmaps:', error);
    return { practiceAreas: [] };
  }
}

function calculatePracticeAreaHeatScore(area) {
  // Calculate heat score based on volume, conversion, and value
  const volumeScore = Math.min(area.call_volume / 20, 1) * 0.3;
  const conversionScore = area.call_volume > 0 ? 
    Math.min((area.cases_created || 0) / area.call_volume, 1) * 0.4 : 0;
  const valueScore = Math.min((parseFloat(area.avg_case_value) || 0) / 50000, 1) * 0.3;
  
  return Math.round((volumeScore + conversionScore + valueScore) * 100) / 100;
}

async function getRealTimeAlerts() {
  try {
    // Get high-risk calls from Redis cache
    const alertKeys = await redis.keys('churn_alert:*');
    const alerts = [];
    
    for (const key of alertKeys) {
      const alertData = await redis.get(key);
      if (alertData) {
        const parsed = JSON.parse(alertData);
        alerts.push({
          id: key.replace('churn_alert:', ''),
          type: 'churn_risk',
          severity: parsed.churn_risk >= 0.9 ? 'critical' : 'high',
          callId: parsed.call_id,
          riskScore: parsed.churn_risk,
          message: `High churn risk detected: ${parsed.churn_risk.toFixed(2)}`,
          timestamp: parsed.analysis_time
        });
      }
    }
    
    // Get system alerts
    const systemAlerts = await getSystemAlerts();
    
    return [...alerts, ...systemAlerts].sort((a, b) => 
      new Date(b.timestamp) - new Date(a.timestamp)
    ).slice(0, 20); // Limit to 20 most recent alerts
    
  } catch (error) {
    console.error('Error getting real-time alerts:', error);
    return [];
  }
}

async function getSystemAlerts() {
  const alerts = [];
  
  try {
    // Check for high abandonment rate
    const abandonmentQuery = `
      SELECT 
        COUNT(CASE WHEN status = 'abandoned' THEN 1 END) as abandoned,
        COUNT(*) as total
      FROM call_events
      WHERE event_time >= NOW() - INTERVAL '30 minutes'
    `;
    
    const abandonmentResults = await db.raw(abandonmentQuery);
    const abandonmentData = abandonmentResults.rows[0];
    
    if (abandonmentData.total > 0) {
      const abandonmentRate = (abandonmentData.abandoned / abandonmentData.total) * 100;
      if (abandonmentRate > 15) {
        alerts.push({
          id: `abandonment_${Date.now()}`,
          type: 'high_abandonment_rate',
          severity: abandonmentRate > 25 ? 'critical' : 'high',
          message: `High abandonment rate: ${abandonmentRate.toFixed(1)}%`,
          timestamp: new Date().toISOString()
        });
      }
    }
    
    // Check for low answer rate
    const answerQuery = `
      SELECT 
        COUNT(CASE WHEN event_type = 'answered' THEN 1 END) as answered,
        COUNT(CASE WHEN event_type = 'incoming' THEN 1 END) as incoming
      FROM call_events
      WHERE event_time >= NOW() - INTERVAL '30 minutes'
    `;
    
    const answerResults = await db.raw(answerQuery);
    const answerData = answerResults.rows[0];
    
    if (answerData.incoming > 0) {
      const answerRate = (answerData.answered / answerData.incoming) * 100;
      if (answerRate < 70) {
        alerts.push({
          id: `answer_rate_${Date.now()}`,
          type: 'low_answer_rate',
          severity: answerRate < 50 ? 'critical' : 'high',
          message: `Low answer rate: ${answerRate.toFixed(1)}%`,
          timestamp: new Date().toISOString()
        });
      }
    }
    
  } catch (error) {
    console.error('Error generating system alerts:', error);
  }
  
  return alerts;
}

function generateLiveSummary(data) {
  const { activeCalls, callMetrics, conversionMetrics, utilizationMetrics, sentimentMetrics, alerts } = data;
  
  return {
    activeCalls: activeCalls.length,
    callVolume: callMetrics.total,
    conversionRate: conversionMetrics.conversionRates.overall,
    utilizationRate: utilizationMetrics.utilizationRate,
    averageChurnRisk: sentimentMetrics.averageChurnRisk,
    criticalAlerts: alerts.filter(a => a.severity === 'critical').length,
    status: determineSystemStatus(data)
  };
}

function determineSystemStatus(data) {
  const { callMetrics, conversionMetrics, utilizationMetrics, sentimentMetrics, alerts } = data;
  
  const criticalAlerts = alerts.filter(a => a.severity === 'critical').length;
  const highAbandonment = callMetrics.rates.abandonment > 20;
  const lowConversion = conversionMetrics.conversionRates.overall < 10;
  const highChurnRisk = sentimentMetrics.averageChurnRisk > 0.7;
  const overUtilization = utilizationMetrics.utilizationRate > 90;
  
  if (criticalAlerts > 0 || highAbandonment || overUtilization) {
    return 'critical';
  } else if (lowConversion || highChurnRisk) {
    return 'warning';
  } else {
    return 'healthy';
  }
}

async function getHistoricalData(minutes) {
  // Implementation for historical data comparison
  // This would compare current metrics with historical averages
  return {
    comparisonAvailable: false,
    message: 'Historical comparison not implemented'
  };
}

module.exports = { getLiveIntelligence };