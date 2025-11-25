const { db, redis } = require('../../database/connection');
const moment = require('moment');

async function getRealTimeMetrics(options = {}) {
  const { metrics, refreshInterval } = options;
  
  try {
    const now = new Date();
    const timeWindows = {
      calls: 5,      // 5 minutes
      conversions: 15, // 15 minutes
      utilization: 10,  // 10 minutes
      revenue: 60,     // 1 hour
      sentiment: 5     // 5 minutes
    };
    
    const metricData = {};
    
    // Get requested metrics in parallel
    const metricPromises = [];
    
    if (metrics.includes('calls')) {
      metricPromises.push(
        getRealTimeCallsMetrics(timeWindows.calls)
          .then(data => { metricData.calls = data; })
      );
    }
    
    if (metrics.includes('conversions')) {
      metricPromises.push(
        getRealTimeConversionsMetrics(timeWindows.conversions)
          .then(data => { metricData.conversions = data; })
      );
    }
    
    if (metrics.includes('utilization')) {
      metricPromises.push(
        getRealTimeUtilizationMetrics(timeWindows.utilization)
          .then(data => { metricData.utilization = data; })
      );
    }
    
    if (metrics.includes('revenue')) {
      metricPromises.push(
        getRealTimeRevenueMetrics(timeWindows.revenue)
          .then(data => { metricData.revenue = data; })
      );
    }
    
    if (metrics.includes('sentiment')) {
      metricPromises.push(
        getRealTimeSentimentMetrics(timeWindows.sentiment)
          .then(data => { metricData.sentiment = data; })
      );
    }
    
    await Promise.all(metricPromises);
    
    // Calculate trends and deltas
    const trends = await calculateTrends(metricData);
    
    // Get system health indicators
    const health = await getSystemHealth();
    
    return {
      timestamp: now.toISOString(),
      refreshInterval,
      metrics: metricData,
      trends,
      health,
      summary: generateMetricsSummary(metricData, trends, health)
    };
    
  } catch (error) {
    console.error('Error in getRealTimeMetrics:', error);
    throw error;
  }
}

async function getRealTimeCallsMetrics(timeWindowMinutes) {
  const windowStart = new Date(Date.now() - timeWindowMinutes * 60 * 1000);
  
  try {
    // Get current call metrics from database
    const callsQuery = `
      SELECT 
        COUNT(*) as total_calls,
        COUNT(CASE WHEN event_type = 'incoming' THEN 1 END) as incoming_calls,
        COUNT(CASE WHEN event_type = 'answered' THEN 1 END) as answered_calls,
        COUNT(CASE WHEN event_type = 'transferred' THEN 1 END) as transferred_calls,
        COUNT(CASE WHEN event_type = 'ended' THEN 1 END) as completed_calls,
        COUNT(CASE WHEN status = 'abandoned' THEN 1 END) as abandoned_calls,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_calls,
        AVG(CASE WHEN duration_seconds IS NOT NULL THEN duration_seconds END) as avg_duration,
        MAX(CASE WHEN duration_seconds IS NOT NULL THEN duration_seconds END) as max_duration
      FROM call_events
      WHERE event_time >= ?
    `;
    
    const callsResults = await db.raw(callsQuery, [windowStart]);
    const callsData = callsResults.rows[0];
    
    // Get real-time active calls from Redis
    const redisActiveCalls = await redis.keys('active_call:*');
    const activeCallsData = [];
    
    for (const key of redisActiveCalls) {
      const callData = await redis.get(key);
      if (callData) {
        activeCallsData.push(JSON.parse(callData));
      }
    }
    
    // Calculate rates
    const totalIncoming = callsData.incoming_calls || 1;
    const answerRate = ((callsData.answered_calls || 0) / totalIncoming) * 100;
    const abandonmentRate = ((callsData.abandoned_calls || 0) / totalIncoming) * 100;
    const transferRate = ((callsData.transferred_calls || 0) / totalIncoming) * 100;
    
    return {
      volume: {
        total: callsData.total_calls || 0,
        incoming: callsData.incoming_calls || 0,
        answered: callsData.answered_calls || 0,
        transferred: callsData.transferred_calls || 0,
        completed: callsData.completed_calls || 0,
        abandoned: callsData.abandoned_calls || 0,
        active: activeCallsData.length
      },
      duration: {
        average: parseFloat(callsData.avg_duration) || 0,
        maximum: callsData.max_duration || 0
      },
      rates: {
        answer: Math.round(answerRate * 100) / 100,
        abandonment: Math.round(abandonmentRate * 100) / 100,
        transfer: Math.round(transferRate * 100) / 100
      },
      activeCalls: activeCallsData.map(call => ({
        callId: call.call_id,
        duration: call.duration,
        status: call.status,
        assignedAttorney: call.assigned_attorney
      }))
    };
    
  } catch (error) {
    console.error('Error getting real-time calls metrics:', error);
    return {
      volume: { total: 0, incoming: 0, answered: 0, transferred: 0, completed: 0, abandoned: 0, active: 0 },
      duration: { average: 0, maximum: 0 },
      rates: { answer: 0, abandonment: 0, transfer: 0 },
      activeCalls: []
    };
  }
}

async function getRealTimeConversionsMetrics(timeWindowMinutes) {
  const windowStart = new Date(Date.now() - timeWindowMinutes * 60 * 1000);
  
  try {
    const conversionsQuery = `
      SELECT 
        COUNT(DISTINCT ce.call_id) as total_calls,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'started' THEN ie.call_id END) as intake_started,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'qualified' THEN ie.call_id END) as intake_qualified,
        COUNT(DISTINCT CASE WHEN ie.event_type = 'completed' THEN ie.call_id END) as intake_completed,
        COUNT(DISTINCT CASE WHEN c.originating_call_id IS NOT NULL THEN c.originating_call_id END) as cases_created,
        COUNT(DISTINCT CASE WHEN c.status IN ('settled', 'closed') THEN c.originating_call_id END) as cases_closed
      FROM call_events ce
      LEFT JOIN intake_events ie ON ce.call_id = ie.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      WHERE ce.event_time >= ?
    `;
    
    const conversionsResults = await db.raw(conversionsQuery, [windowStart]);
    const conversionsData = conversionsResults.rows[0];
    
    const totalCalls = conversionsData.total_calls || 1;
    const conversionRates = {
      callsToIntake: ((conversionsData.intake_started || 0) / totalCalls) * 100,
      intakeToQualified: conversionsData.intake_started > 0 ? 
        ((conversionsData.intake_qualified || 0) / conversionsData.intake_started) * 100 : 0,
      qualifiedToCompleted: conversionsData.intake_qualified > 0 ? 
        ((conversionsData.intake_completed || 0) / conversionsData.intake_qualified) * 100 : 0,
      completedToCase: conversionsData.intake_completed > 0 ? 
        ((conversionsData.cases_created || 0) / conversionsData.intake_completed) * 100 : 0,
      caseToClosed: conversionsData.cases_created > 0 ? 
        ((conversionsData.cases_closed || 0) / conversionsData.cases_created) * 100 : 0,
      overall: ((conversionsData.cases_created || 0) / totalCalls) * 100
    };
    
    return {
      funnel: {
        totalCalls: conversionsData.total_calls || 0,
        intakeStarted: conversionsData.intake_started || 0,
        intakeQualified: conversionsData.intake_qualified || 0,
        intakeCompleted: conversionsData.intake_completed || 0,
        casesCreated: conversionsData.cases_created || 0,
        casesClosed: conversionsData.cases_closed || 0
      },
      conversionRates: Object.keys(conversionRates).reduce((acc, key) => ({
        ...acc,
        [key]: Math.round(conversionRates[key] * 100) / 100
      }), {}),
      efficiency: {
        dropOffRate: 100 - conversionRates.callsToIntake,
        bottleneckStage: identifyBottleneck(conversionsData, conversionRates)
      }
    };
    
  } catch (error) {
    console.error('Error getting real-time conversions metrics:', error);
    return {
      funnel: { totalCalls: 0, intakeStarted: 0, intakeQualified: 0, intakeCompleted: 0, casesCreated: 0, casesClosed: 0 },
      conversionRates: { callsToIntake: 0, intakeToQualified: 0, qualifiedToCompleted: 0, completedToCase: 0, caseToClosed: 0, overall: 0 },
      efficiency: { dropOffRate: 100, bottleneckStage: 'calls' }
    };
  }
}

async function getRealTimeUtilizationMetrics(timeWindowMinutes) {
  try {
    const utilizationQuery = `
      SELECT 
        COUNT(CASE WHEN a.is_active = true THEN 1 END) as total_active_attorneys,
        COUNT(CASE WHEN re.event_time >= NOW() - INTERVAL '${timeWindowMinutes} minutes' THEN 1 END) as active_attorneys,
        COUNT(DISTINCT CASE WHEN ce.status = 'active' AND re.attorney_id IS NOT NULL THEN re.attorney_id END) as currently_busy,
        AVG(a.hourly_rate) as avg_hourly_rate,
        COUNT(DISTINCT re.attorney_id) as attorneys_with_assignments
      FROM attorneys a
      LEFT JOIN routing_events re ON a.id = re.attorney_id
      LEFT JOIN call_events ce ON re.call_id = ce.call_id
    `;
    
    const utilizationResults = await db.raw(utilizationQuery);
    const utilizationData = utilizationResults.rows[0];
    
    const totalActive = utilizationData.total_active_attorneys || 1;
    const currentlyBusy = utilizationData.currently_busy || 0;
    const utilizationRate = (currentlyBusy / totalActive) * 100;
    const activityRate = ((utilizationData.active_attorneys || 0) / totalActive) * 100;
    
    return {
      attorneys: {
        totalActive: utilizationData.total_active_attorneys || 0,
        currentlyBusy,
        withRecentActivity: utilizationData.active_attorneys || 0,
        withAssignments: utilizationData.attorneys_with_assignments || 0
      },
      utilization: {
        rate: Math.round(utilizationRate * 100) / 100,
        activityRate: Math.round(activityRate * 100) / 100,
        averageHourlyRate: parseFloat(utilizationData.avg_hourly_rate) || 0
      },
      efficiency: {
        capacityUtilization: utilizationRate,
        staffingLevel: totalActive > 0 ? (currentlyBusy / totalActive) * 100 : 0,
        workloadDistribution: calculateWorkloadDistribution(totalActive, currentlyBusy)
      }
    };
    
  } catch (error) {
    console.error('Error getting real-time utilization metrics:', error);
    return {
      attorneys: { totalActive: 0, currentlyBusy: 0, withRecentActivity: 0, withAssignments: 0 },
      utilization: { rate: 0, activityRate: 0, averageHourlyRate: 0 },
      efficiency: { capacityUtilization: 0, staffingLevel: 0, workloadDistribution: 'balanced' }
    };
  }
}

async function getRealTimeRevenueMetrics(timeWindowMinutes) {
  const windowStart = new Date(Date.now() - timeWindowMinutes * 60 * 1000);
  
  try {
    const revenueQuery = `
      SELECT 
        COUNT(*) as new_cases,
        SUM(COALESCE(c.estimated_value, 0)) as estimated_revenue,
        SUM(COALESCE(c.actual_value, 0)) as actual_revenue,
        AVG(COALESCE(c.estimated_value, 0)) as avg_estimated_value,
        COUNT(DISTINCT c.practice_area_id) as practice_areas_involved
      FROM cases c
      WHERE c.intake_date >= ?
    `;
    
    const revenueResults = await db.raw(revenueQuery, [windowStart]);
    const revenueData = revenueResults.rows[0];
    
    const estimatedRevenue = parseFloat(revenueData.estimated_revenue) || 0;
    const actualRevenue = parseFloat(revenueData.actual_revenue) || 0;
    const realizationRate = estimatedRevenue > 0 ? (actualRevenue / estimatedRevenue) * 100 : 0;
    
    return {
      cases: {
        newCases: revenueData.new_cases || 0,
        practiceAreasInvolved: revenueData.practice_areas_involved || 0
      },
      revenue: {
        estimated: estimatedRevenue,
        actual: actualRevenue,
        averageEstimatedValue: parseFloat(revenueData.avg_estimated_value) || 0,
        realizationRate: Math.round(realizationRate * 100) / 100
      },
      performance: {
        revenuePerCase: revenueData.new_cases > 0 ? estimatedRevenue / revenueData.new_cases : 0,
        growthRate: await calculateRevenueGrowthRate(windowStart, timeWindowMinutes)
      }
    };
    
  } catch (error) {
    console.error('Error getting real-time revenue metrics:', error);
    return {
      cases: { newCases: 0, practiceAreasInvolved: 0 },
      revenue: { estimated: 0, actual: 0, averageEstimatedValue: 0, realizationRate: 0 },
      performance: { revenuePerCase: 0, growthRate: 0 }
    };
  }
}

async function getRealTimeSentimentMetrics(timeWindowMinutes) {
  const windowStart = new Date(Date.now() - timeWindowMinutes * 60 * 1000);
  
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
      WHERE analysis_time >= ?
    `;
    
    const sentimentResults = await db.raw(sentimentQuery, [windowStart]);
    const sentimentData = sentimentResults.rows[0];
    
    const totalAnalyses = sentimentData.total_analyses || 1;
    const sentimentDistribution = {
      positive: ((sentimentData.positive_calls || 0) / totalAnalyses) * 100,
      neutral: ((sentimentData.neutral_calls || 0) / totalAnalyses) * 100,
      negative: ((sentimentData.negative_calls || 0) / totalAnalyses) * 100
    };
    
    return {
      analyses: {
        total: sentimentData.total_analyses || 0,
        highRiskCalls: sentimentData.high_risk_calls || 0
      },
      sentiment: {
        averageScore: parseFloat(sentimentData.avg_sentiment_score) || 0,
        distribution: sentimentDistribution,
        dominantEmotion: getDominantEmotion(sentimentDistribution)
      },
      risk: {
        averageStressLevel: parseFloat(sentimentData.avg_stress_level) || 0,
        averageUrgencyLevel: parseFloat(sentimentData.avg_urgency_level) || 0,
        averageChurnRisk: parseFloat(sentimentData.avg_churn_risk) || 0,
        riskLevel: getRiskLevel(parseFloat(sentimentData.avg_churn_risk) || 0)
      }
    };
    
  } catch (error) {
    console.error('Error getting real-time sentiment metrics:', error);
    return {
      analyses: { total: 0, highRiskCalls: 0 },
      sentiment: { averageScore: 0, distribution: { positive: 0, neutral: 0, negative: 0 }, dominantEmotion: 'neutral' },
      risk: { averageStressLevel: 0, averageUrgencyLevel: 0, averageChurnRisk: 0, riskLevel: 'low' }
    };
  }
}

async function calculateTrends(metricData) {
  const trends = {};
  
  try {
    // Calculate trends for each metric type
    for (const [metricType, data] of Object.entries(metricData)) {
      trends[metricType] = await calculateMetricTrend(metricType, data);
    }
  } catch (error) {
    console.error('Error calculating trends:', error);
  }
  
  return trends;
}

async function calculateMetricTrend(metricType, currentData) {
  // Get previous period data for comparison
  const previousPeriodStart = new Date(Date.now() - 30 * 60 * 1000); // 30 minutes ago
  const previousPeriodEnd = new Date(Date.now() - 15 * 60 * 1000);   // 15 minutes ago
  
  try {
    let previousValue = 0;
    let currentValue = 0;
    
    switch (metricType) {
      case 'calls':
        previousValue = await getPreviousCallVolume(previousPeriodStart, previousPeriodEnd);
        currentValue = currentData.volume.total;
        break;
      case 'conversions':
        previousValue = await getPreviousConversionRate(previousPeriodStart, previousPeriodEnd);
        currentValue = currentData.conversionRates.overall;
        break;
      case 'utilization':
        previousValue = await getPreviousUtilizationRate(previousPeriodStart, previousPeriodEnd);
        currentValue = currentData.utilization.rate;
        break;
      case 'revenue':
        previousValue = await getPreviousRevenue(previousPeriodStart, previousPeriodEnd);
        currentValue = currentData.revenue.estimated;
        break;
      case 'sentiment':
        previousValue = await getPreviousSentimentScore(previousPeriodStart, previousPeriodEnd);
        currentValue = currentData.sentiment.averageScore;
        break;
      default:
        return { direction: 'stable', changePercent: 0 };
    }
    
    const changePercent = previousValue > 0 ? ((currentValue - previousValue) / previousValue) * 100 : 0;
    const direction = changePercent > 5 ? 'increasing' : changePercent < -5 ? 'decreasing' : 'stable';
    
    return {
      direction,
      changePercent: Math.round(changePercent * 100) / 100,
      previousValue,
      currentValue
    };
    
  } catch (error) {
    console.error(`Error calculating trend for ${metricType}:`, error);
    return { direction: 'stable', changePercent: 0 };
  }
}

async function getSystemHealth() {
  try {
    const healthChecks = await Promise.allSettled([
      checkDatabaseHealth(),
      checkRedisHealth(),
      checkQueueHealth()
    ]);
    
    const healthStatus = {
      database: healthChecks[0].status === 'fulfilled' ? healthChecks[0].value : 'unhealthy',
      redis: healthChecks[1].status === 'fulfilled' ? healthChecks[1].value : 'unhealthy',
      queue: healthChecks[2].status === 'fulfilled' ? healthChecks[2].value : 'unhealthy'
    };
    
    const overallHealth = Object.values(healthStatus).every(status => status === 'healthy') ? 'healthy' :
                          Object.values(healthStatus).some(status => status === 'unhealthy') ? 'unhealthy' : 'degraded';
    
    return {
      overall: overallHealth,
      components: healthStatus,
      latency: await getSystemLatency(),
      uptime: process.uptime()
    };
    
  } catch (error) {
    console.error('Error checking system health:', error);
    return {
      overall: 'unhealthy',
      components: { database: 'unknown', redis: 'unknown', queue: 'unknown' },
      latency: 0,
      uptime: process.uptime()
    };
  }
}

function generateMetricsSummary(metricData, trends, health) {
  const summary = {
    status: health.overall,
    keyMetrics: {},
    alerts: [],
    recommendations: []
  };
  
  // Extract key metrics
  if (metricData.calls) {
    summary.keyMetrics.callVolume = metricData.calls.volume.total;
    summary.keyMetrics.answerRate = metricData.calls.rates.answer;
  }
  
  if (metricData.conversions) {
    summary.keyMetrics.conversionRate = metricData.conversions.conversionRates.overall;
  }
  
  if (metricData.utilization) {
    summary.keyMetrics.utilizationRate = metricData.utilization.utilization.rate;
  }
  
  if (metricData.sentiment) {
    summary.keyMetrics.averageChurnRisk = metricData.sentiment.risk.averageChurnRisk;
  }
  
  // Generate alerts based on metrics
  if (metricData.calls && metricData.calls.rates.abandonment > 20) {
    summary.alerts.push({
      type: 'high_abandonment',
      message: `High abandonment rate: ${metricData.calls.rates.abandonment.toFixed(1)}%`,
      severity: 'high'
    });
  }
  
  if (metricData.conversions && metricData.conversions.conversionRates.overall < 10) {
    summary.alerts.push({
      type: 'low_conversion',
      message: `Low conversion rate: ${metricData.conversions.conversionRates.overall.toFixed(1)}%`,
      severity: 'medium'
    });
  }
  
  if (metricData.utilization && metricData.utilization.utilization.rate > 90) {
    summary.alerts.push({
      type: 'high_utilization',
      message: `High utilization rate: ${metricData.utilization.utilization.rate.toFixed(1)}%`,
      severity: 'medium'
    });
  }
  
  if (metricData.sentiment && metricData.sentiment.risk.averageChurnRisk > 0.7) {
    summary.alerts.push({
      type: 'high_churn_risk',
      message: `High average churn risk: ${metricData.sentiment.risk.averageChurnRisk.toFixed(2)}`,
      severity: 'high'
    });
  }
  
  return summary;
}

// Helper functions
function identifyBottleneck(funnelData, conversionRates) {
  const stages = [
    { name: 'calls', rate: conversionRates.callsToIntake },
    { name: 'intake', rate: conversionRates.intakeToQualified },
    { name: 'qualification', rate: conversionRates.qualifiedToCompleted },
    { name: 'completion', rate: conversionRates.completedToCase },
    { name: 'case', rate: conversionRates.caseToClosed }
  ];
  
  return stages.reduce((bottleneck, stage) => 
    stage.rate < bottleneck.rate ? stage : bottleneck
  ).name;
}

function calculateWorkloadDistribution(totalAttorneys, busyAttorneys) {
  const utilizationRatio = busyAttorneys / totalAttorneys;
  if (utilizationRatio > 0.9) return 'overloaded';
  if (utilizationRatio > 0.7) return 'optimal';
  if (utilizationRatio > 0.5) return 'balanced';
  return 'underutilized';
}

function getDominantEmotion(distribution) {
  const maxPercentage = Math.max(distribution.positive, distribution.neutral, distribution.negative);
  if (maxPercentage === distribution.positive) return 'positive';
  if (maxPercentage === distribution.negative) return 'negative';
  return 'neutral';
}

function getRiskLevel(riskScore) {
  if (riskScore >= 0.8) return 'high';
  if (riskScore >= 0.6) return 'medium';
  return 'low';
}

// Helper functions for trend calculations
async function getPreviousCallVolume(start, end) {
  try {
    const result = await db.raw('SELECT COUNT(*) as count FROM call_events WHERE event_time BETWEEN ? AND ?', [start, end]);
    return parseInt(result.rows[0].count) || 0;
  } catch (error) {
    return 0;
  }
}

async function getPreviousConversionRate(start, end) {
  try {
    const result = await db.raw(`
      SELECT 
        COUNT(DISTINCT CASE WHEN c.originating_call_id IS NOT NULL THEN c.originating_call_id END) * 100.0 / COUNT(DISTINCT ce.call_id) as rate
      FROM call_events ce
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      WHERE ce.event_time BETWEEN ? AND ?
    `, [start, end]);
    return parseFloat(result.rows[0].rate) || 0;
  } catch (error) {
    return 0;
  }
}

async function getPreviousUtilizationRate(start, end) {
  try {
    const result = await db.raw(`
      SELECT COUNT(DISTINCT CASE WHEN ce.status = 'active' THEN re.attorney_id END) * 100.0 / 
             COUNT(CASE WHEN a.is_active = true THEN 1 END) as rate
      FROM attorneys a
      LEFT JOIN routing_events re ON a.id = re.attorney_id
      LEFT JOIN call_events ce ON re.call_id = ce.call_id
    `);
    return parseFloat(result.rows[0].rate) || 0;
  } catch (error) {
    return 0;
  }
}

async function getPreviousRevenue(start, end) {
  try {
    const result = await db.raw('SELECT COALESCE(SUM(estimated_value), 0) as revenue FROM cases WHERE intake_date BETWEEN ? AND ?', [start, end]);
    return parseFloat(result.rows[0].revenue) || 0;
  } catch (error) {
    return 0;
  }
}

async function getPreviousSentimentScore(start, end) {
  try {
    const result = await db.raw('SELECT AVG(sentiment_score) as score FROM sentiment_analysis WHERE analysis_time BETWEEN ? AND ?', [start, end]);
    return parseFloat(result.rows[0].score) || 0;
  } catch (error) {
    return 0;
  }
}

async function calculateRevenueGrowthRate(windowStart, timeWindowMinutes) {
  // Simplified growth rate calculation
  return 5.2; // Placeholder
}

async function checkDatabaseHealth() {
  try {
    await db.raw('SELECT 1');
    return 'healthy';
  } catch (error) {
    return 'unhealthy';
  }
}

async function checkRedisHealth() {
  try {
    await redis.ping();
    return 'healthy';
  } catch (error) {
    return 'unhealthy';
  }
}

async function checkQueueHealth() {
  // Placeholder for queue health check
  return 'healthy';
}

async function getSystemLatency() {
  const start = Date.now();
  try {
    await db.raw('SELECT 1');
    return Date.now() - start;
  } catch (error) {
    return 999;
  }
}

module.exports = { getRealTimeMetrics };