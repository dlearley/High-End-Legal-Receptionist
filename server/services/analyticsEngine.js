const { db, redis } = require('../database/connection');
const { analyzeSentiment } = require('./analytics/sentiment');
const { getPredictiveAlerts } = require('./dashboard/predictiveAlerts');

let analyticsInterval = null;
let io = null;

function startAnalyticsEngine(socketIo) {
  io = socketIo;
  console.log('Starting analytics engine...');
  
  // Start continuous analytics processing
  startContinuousAnalytics();
  
  // Start predictive analytics
  startPredictiveAnalytics();
  
  // Start performance monitoring
  startPerformanceMonitoring();
  
  // Start data aggregation
  startDataAggregation();
  
  console.log('Analytics engine started successfully');
}

function startContinuousAnalytics() {
  // Process sentiment analysis every 30 seconds
  setInterval(async () => {
    try {
      await processPendingSentimentAnalysis();
    } catch (error) {
      console.error('Error in continuous sentiment analysis:', error);
    }
  }, 30000);
  
  // Update conversion metrics every 2 minutes
  setInterval(async () => {
    try {
      await updateConversionMetrics();
    } catch (error) {
      console.error('Error updating conversion metrics:', error);
    }
  }, 120000);
  
  // Update utilization metrics every 1 minute
  setInterval(async () => {
    try {
      await updateUtilizationMetrics();
    } catch (error) {
      console.error('Error updating utilization metrics:', error);
    }
  }, 60000);
}

function startPredictiveAnalytics() {
  // Generate predictive alerts every 5 minutes
  setInterval(async () => {
    try {
      await generatePredictiveInsights();
    } catch (error) {
      console.error('Error generating predictive insights:', error);
    }
  }, 300000);
  
  // Update churn predictions every 3 minutes
  setInterval(async () => {
    try {
      await updateChurnPredictions();
    } catch (error) {
      console.error('Error updating churn predictions:', error);
    }
  }, 180000);
}

function startPerformanceMonitoring() {
  // Monitor system performance every 30 seconds
  setInterval(async () => {
    try {
      await monitorSystemPerformance();
    } catch (error) {
      console.error('Error in performance monitoring:', error);
    }
  }, 30000);
  
  // Check for anomalies every 2 minutes
  setInterval(async () => {
    try {
      await checkForAnomalies();
    } catch (error) {
      console.error('Error checking for anomalies:', error);
    }
  }, 120000);
}

function startDataAggregation() {
  // Aggregate hourly data every hour
  setInterval(async () => {
    try {
      await aggregateHourlyData();
    } catch (error) {
      console.error('Error aggregating hourly data:', error);
    }
  }, 3600000);
  
  // Clean up old data every 6 hours
  setInterval(async () => {
    try {
      await cleanupOldData();
    } catch (error) {
      console.error('Error cleaning up old data:', error);
    }
  }, 21600000);
}

async function processPendingSentimentAnalysis() {
  try {
    // Get calls that need sentiment analysis
    const pendingCallsQuery = `
      SELECT DISTINCT ce.call_id, ce.phone_number, ce.event_time
      FROM call_events ce
      LEFT JOIN sentiment_analysis sa ON ce.call_id = sa.call_id
      WHERE ce.event_type = 'ended'
        AND ce.status IN ('completed', 'active')
        AND sa.call_id IS NULL
        AND ce.event_time >= NOW() - INTERVAL '24 hours'
      ORDER BY ce.event_time DESC
      LIMIT 10
    `;
    
    const pendingCalls = await db.raw(pendingCallsQuery);
    
    for (const call of pendingCalls.rows) {
      // Generate mock transcript for demonstration
      const mockTranscript = generateMockTranscript(call.phone_number, call.event_time);
      
      try {
        await analyzeSentiment(call.call_id, mockTranscript, {
          processedBy: 'analytics_engine',
          timestamp: new Date().toISOString()
        });
        
        console.log(`Sentiment analysis completed for call ${call.call_id}`);
        
      } catch (error) {
        console.error(`Failed to analyze sentiment for call ${call.call_id}:`, error);
      }
    }
    
  } catch (error) {
    console.error('Error processing pending sentiment analysis:', error);
  }
}

function generateMockTranscript(phoneNumber, eventTime) {
  // Generate realistic mock transcript based on call patterns
  const transcripts = [
    "Hello, I need help with a legal issue. I was involved in a car accident last week and the other driver's insurance company is not cooperating. I'm really stressed about this situation and need to know my rights.",
    "Hi, I'm calling about a divorce. My husband and I have been separated for six months and we can't agree on custody of our children. I'm feeling overwhelmed and don't know where to start.",
    "Good morning, I need to speak with an attorney about a contract dispute. My business partner breached our agreement and I'm losing money every day. This is urgent and I need immediate legal assistance.",
    "Hello, I was injured at work and my employer is refusing to pay for my medical bills. I'm in a lot of pain and can't afford the treatment. I need help with workers' compensation.",
    "Hi there, I need help with a real estate transaction. The seller is backing out of our deal and I've already spent money on inspections. I'm frustrated and need to understand my options."
  ];
  
  return transcripts[Math.floor(Math.random() * transcripts.length)];
}

async function updateConversionMetrics() {
  try {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    
    // Calculate conversion funnel metrics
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
    
    const conversionResults = await db.raw(conversionQuery, [oneHourAgo, now]);
    const conversion = conversionResults.rows[0];
    
    // Store conversion metrics
    await db('performance_metrics').insert({
      metric_time: now,
      metric_type: 'conversion_funnel',
      dimension_type: 'hourly',
      dimension_id: null,
      metric_value: conversion.total_calls || 0,
      metadata: JSON.stringify({
        intakeStarted: conversion.intake_started || 0,
        intakeQualified: conversion.intake_qualified || 0,
        intakeCompleted: conversion.intake_completed || 0,
        casesCreated: conversion.cases_created || 0,
        conversionRate: conversion.total_calls > 0 ? 
          ((conversion.cases_created || 0) / conversion.total_calls) * 100 : 0
      })
    });
    
  } catch (error) {
    console.error('Error updating conversion metrics:', error);
  }
}

async function updateUtilizationMetrics() {
  try {
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    
    // Calculate attorney utilization
    const utilizationQuery = `
      SELECT 
        COUNT(CASE WHEN a.is_active = true THEN 1 END) as total_active,
        COUNT(CASE WHEN ce.status = 'active' AND re.attorney_id IS NOT NULL THEN 1 END) as currently_busy,
        COUNT(DISTINCT re.attorney_id) as unique_attorneys_working
      FROM attorneys a
      LEFT JOIN routing_events re ON a.id = re.attorney_id
      LEFT JOIN call_events ce ON re.call_id = ce.call_id AND ce.status = 'active'
    `;
    
    const utilizationResults = await db.raw(utilizationQuery);
    const utilization = utilizationResults.rows[0];
    
    const totalActive = utilization.total_active || 1;
    const currentlyBusy = utilization.currently_busy || 0;
    const utilizationRate = (currentlyBusy / totalActive) * 100;
    
    // Store utilization metrics
    await db('performance_metrics').insert({
      metric_time: now,
      metric_type: 'attorney_utilization',
      dimension_type: 'real_time',
      dimension_id: null,
      metric_value: utilizationRate,
      metadata: JSON.stringify({
        totalActiveAttorneys: utilization.total_active || 0,
        currentlyBusyAttorneys: currentlyBusy,
        uniqueAttorneysWorking: utilization.unique_attorneys_working || 0
      })
    });
    
  } catch (error) {
    console.error('Error updating utilization metrics:', error);
  }
}

async function generatePredictiveInsights() {
  try {
    // Generate predictive alerts
    const alerts = await getPredictiveAlerts({
      alertType: 'all',
      severity: 'medium',
      timeHorizon: 60 // 1 hour
    });
    
    // Store high-priority alerts for broadcasting
    const highPriorityAlerts = alerts.filter(alert => 
      alert.severity === 'critical' || alert.severity === 'high'
    );
    
    for (const alert of highPriorityAlerts) {
      await redis.setex(`predictive_alert:${alert.id}`, 3600, JSON.stringify(alert));
    }
    
    console.log(`Generated ${highPriorityAlerts.length} high-priority predictive alerts`);
    
  } catch (error) {
    console.error('Error generating predictive insights:', error);
  }
}

async function updateChurnPredictions() {
  try {
    const now = new Date();
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);
    
    // Get recent sentiment analyses with high churn risk
    const churnQuery = `
      SELECT 
        sa.call_id,
        sa.churn_risk,
        sa.sentiment_score,
        sa.stress_level,
        sa.urgency_level,
        ce.phone_number,
        ce.duration_seconds,
        ie.practice_area_id
      FROM sentiment_analysis sa
      JOIN call_events ce ON sa.call_id = ce.call_id
      LEFT JOIN intake_events ie ON sa.call_id = ie.call_id
      WHERE sa.analysis_time >= ?
        AND sa.churn_risk >= 0.6
      ORDER BY sa.churn_risk DESC
      LIMIT 20
    `;
    
    const churnResults = await db.raw(churnQuery, [thirtyMinutesAgo]);
    
    // Update churn risk predictions and trigger alerts if needed
    for (const row of churnResults.rows) {
      const churnRisk = parseFloat(row.churn_risk);
      
      if (churnRisk >= 0.8) {
        // Create high-risk alert
        await redis.setex(`churn_alert:${row.call_id}`, 1800, JSON.stringify({
          call_id: row.call_id,
          phone_number: row.phone_number,
          churn_risk: churnRisk,
          sentiment_score: row.sentiment_score,
          stress_level: row.stress_level,
          urgency_level: row.urgency_level,
          duration: row.duration_seconds,
          practice_area_id: row.practice_area_id,
          alert_level: churnRisk >= 0.9 ? 'critical' : 'high',
          created_at: now.toISOString()
        }));
      }
    }
    
  } catch (error) {
    console.error('Error updating churn predictions:', error);
  }
}

async function monitorSystemPerformance() {
  try {
    const now = new Date();
    
    // Get system metrics
    const systemMetrics = {
      timestamp: now.toISOString(),
      cpu: process.cpuUsage(),
      memory: process.memoryUsage(),
      uptime: process.uptime(),
      activeConnections: io ? io.engine.clientsCount : 0
    };
    
    // Store system metrics
    await redis.setex('system_metrics', 300, JSON.stringify(systemMetrics));
    
    // Check for performance issues
    const memoryUsage = systemMetrics.memory.heapUsed / systemMetrics.memory.heapTotal;
    if (memoryUsage > 0.85) {
      console.warn('High memory usage detected:', memoryUsage);
      await triggerPerformanceAlert('high_memory', memoryUsage);
    }
    
  } catch (error) {
    console.error('Error monitoring system performance:', error);
  }
}

async function checkForAnomalies() {
  try {
    const now = new Date();
    const tenMinutesAgo = new Date(now.getTime() - 10 * 60 * 1000);
    
    // Check for unusual call patterns
    const anomalyQuery = `
      SELECT 
        COUNT(*) as call_count,
        AVG(CASE WHEN ce.status = 'abandoned' THEN 1 ELSE 0 END) * 100 as abandonment_rate
      FROM call_events ce
      WHERE ce.event_time >= ?
        AND ce.event_type = 'incoming'
    `;
    
    const anomalyResults = await db.raw(anomalyQuery, [tenMinutesAgo]);
    const anomaly = anomalyResults.rows[0];
    
    const callCount = parseInt(anomaly.call_count) || 0;
    const abandonmentRate = parseFloat(anomaly.abandonment_rate) || 0;
    
    // Trigger alerts for anomalies
    if (callCount > 50) {
      await triggerAnomalyAlert('high_call_volume', callCount);
    }
    
    if (abandonmentRate > 25) {
      await triggerAnomalyAlert('high_abandonment_rate', abandonmentRate);
    }
    
  } catch (error) {
    console.error('Error checking for anomalies:', error);
  }
}

async function aggregateHourlyData() {
  try {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    
    // Aggregate call metrics
    const callAggregationQuery = `
      SELECT 
        COUNT(*) as total_calls,
        COUNT(CASE WHEN event_type = 'answered' THEN 1 END) as answered_calls,
        COUNT(CASE WHEN status = 'abandoned' THEN 1 END) as abandoned_calls,
        AVG(duration_seconds) as avg_duration
      FROM call_events
      WHERE event_time BETWEEN ? AND ?
    `;
    
    const callResults = await db.raw(callAggregationQuery, [oneHourAgo, now]);
    const callAgg = callResults.rows[0];
    
    // Store aggregated metrics
    await db('performance_metrics').insert({
      metric_time: oneHourAgo,
      metric_type: 'hourly_call_aggregation',
      dimension_type: 'hourly',
      dimension_id: null,
      metric_value: callAgg.total_calls || 0,
      metadata: JSON.stringify({
        answeredCalls: callAgg.answered_calls || 0,
        abandonedCalls: callAgg.abandoned_calls || 0,
        averageDuration: parseFloat(callAgg.avg_duration) || 0
      })
    });
    
    console.log('Hourly data aggregation completed');
    
  } catch (error) {
    console.error('Error aggregating hourly data:', error);
  }
}

async function cleanupOldData() {
  try {
    const retentionDays = parseInt(process.env.DATA_RETENTION_DAYS) || 365;
    const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
    
    // Clean up old sentiment analysis
    await db('sentiment_analysis')
      .where('analysis_time', '<', cutoffDate)
      .del();
    
    // Clean up old performance metrics
    await db('performance_metrics')
      .where('metric_time', '<', cutoffDate)
      .del();
    
    // Clean up old Redis keys
    const oldKeys = await redis.keys('*');
    for (const key of oldKeys) {
      const ttl = await redis.ttl(key);
      if (ttl === -1) { // No expiry set
        await redis.expire(key, 86400); // Set 24 hour expiry
      }
    }
    
    console.log('Old data cleanup completed');
    
  } catch (error) {
    console.error('Error cleaning up old data:', error);
  }
}

async function triggerPerformanceAlert(type, value) {
  try {
    const alert = {
      id: `perf_${type}_${Date.now()}`,
      type: 'performance',
      severity: type === 'high_memory' ? 'high' : 'medium',
      title: `Performance Alert: ${type}`,
      message: `${type} detected: ${value}`,
      timestamp: new Date().toISOString(),
      metadata: { type, value }
    };
    
    await redis.setex(`performance_alert:${alert.id}`, 3600, JSON.stringify(alert));
    
    if (io) {
      io.to('dashboard').emit('performance_alert', alert);
    }
    
  } catch (error) {
    console.error('Error triggering performance alert:', error);
  }
}

async function triggerAnomalyAlert(type, value) {
  try {
    const alert = {
      id: `anomaly_${type}_${Date.now()}`,
      type: 'anomaly',
      severity: 'medium',
      title: `Anomaly Detected: ${type}`,
      message: `${type} detected: ${value}`,
      timestamp: new Date().toISOString(),
      metadata: { type, value }
    };
    
    await redis.setex(`anomaly_alert:${alert.id}`, 3600, JSON.stringify(alert));
    
    if (io) {
      io.to('dashboard').emit('anomaly_alert', alert);
    }
    
  } catch (error) {
    console.error('Error triggering anomaly alert:', error);
  }
}

function stopAnalyticsEngine() {
  if (analyticsInterval) {
    clearInterval(analyticsInterval);
    analyticsInterval = null;
  }
  console.log('Analytics engine stopped');
}

module.exports = {
  startAnalyticsEngine,
  stopAnalyticsEngine
};