const { db, redis } = require('../../database/connection');
const moment = require('moment');

async function getPredictiveAlerts(filters = {}) {
  const { alertType, severity, timeHorizon } = filters;
  
  try {
    const now = new Date();
    const horizonEnd = new Date(now.getTime() + timeHorizon * 60 * 1000);
    
    // Generate all types of predictive alerts
    const alertGenerators = [];
    
    if (alertType.includes('staffing') || alertType.includes('all')) {
      alertGenerators.push(generateStaffingAlerts(timeHorizon));
    }
    
    if (alertType.includes('churn') || alertType.includes('all')) {
      alertGenerators.push(generateChurnAlerts(timeHorizon));
    }
    
    if (alertType.includes('capacity') || alertType.includes('all')) {
      alertGenerators.push(generateCapacityAlerts(timeHorizon));
    }
    
    if (alertType.includes('conversion') || alertType.includes('all')) {
      alertGenerators.push(generateConversionAlerts(timeHorizon));
    }
    
    // Generate alerts in parallel
    const alertResults = await Promise.allSettled(alertGenerators);
    const allAlerts = alertResults
      .filter(result => result.status === 'fulfilled')
      .flatMap(result => result.value);
    
    // Filter by severity if specified
    const filteredAlerts = severity !== 'all' ? 
      allAlerts.filter(alert => alert.severity === severity) : allAlerts;
    
    // Sort by priority and timestamp
    const sortedAlerts = filteredAlerts.sort((a, b) => {
      const priorityOrder = { critical: 3, high: 2, medium: 1, low: 0 };
      const priorityDiff = priorityOrder[b.severity] - priorityOrder[a.severity];
      if (priorityDiff !== 0) return priorityDiff;
      return new Date(b.predictedTime) - new Date(a.predictedTime);
    });
    
    // Enhance alerts with recommendations
    const enhancedAlerts = sortedAlerts.map(alert => ({
      ...alert,
      recommendations: generateRecommendations(alert),
      relatedMetrics: await getRelatedMetrics(alert),
      estimatedImpact: calculateEstimatedImpact(alert)
    }));
    
    return enhancedAlerts;
    
  } catch (error) {
    console.error('Error in getPredictiveAlerts:', error);
    throw error;
  }
}

async function generateStaffingAlerts(timeHorizonMinutes) {
  const alerts = [];
  const now = new Date();
  const horizonEnd = new Date(now.getTime() + timeHorizonMinutes * 60 * 1000);
  
  try {
    // Predict call volume based on historical patterns
    const volumePrediction = await predictCallVolume(horizonEnd);
    
    // Get current attorney capacity
    const capacityData = await getCurrentAttorneyCapacity();
    
    // Identify staffing gaps
    const staffingGap = volumePrediction.predictedVolume - capacityData.availableCapacity;
    
    if (staffingGap > 0) {
      alerts.push({
        id: `staffing_gap_${Date.now()}`,
        type: 'staffing',
        severity: staffingGap > 10 ? 'critical' : staffingGap > 5 ? 'high' : 'medium',
        title: 'Predicted Staffing Shortage',
        message: `Expected ${staffingGap} more calls than available capacity in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: volumePrediction.confidence,
        metrics: {
          predictedVolume: volumePrediction.predictedVolume,
          availableCapacity: capacityData.availableCapacity,
          staffingGap,
          currentUtilization: capacityData.currentUtilization
        },
        practiceAreas: volumePrediction.byPracticeArea
      });
    }
    
    // Predict overtime requirements
    const overtimePrediction = await predictOvertimeRequirements(timeHorizonMinutes);
    if (overtimePrediction.overtimeHours > 0) {
      alerts.push({
        id: `overtime_prediction_${Date.now()}`,
        type: 'staffing',
        severity: overtimePrediction.overtimeHours > 20 ? 'high' : 'medium',
        title: 'Overtime Requirements Predicted',
        message: `Estimated ${overtimePrediction.overtimeHours} overtime hours needed in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: overtimePrediction.confidence,
        metrics: {
          overtimeHours: overtimePrediction.overtimeHours,
          estimatedCost: overtimePrediction.estimatedCost,
          affectedAttorneys: overtimePrediction.affectedAttorneys
        }
      });
    }
    
    return alerts;
    
  } catch (error) {
    console.error('Error generating staffing alerts:', error);
    return [];
  }
}

async function generateChurnAlerts(timeHorizonMinutes) {
  const alerts = [];
  const now = new Date();
  const horizonEnd = new Date(now.getTime() + timeHorizonMinutes * 60 * 1000);
  
  try {
    // Analyze recent sentiment trends
    const sentimentTrends = await analyzeSentimentTrends(timeHorizonMinutes);
    
    // Identify callers at high risk of dropping out
    const highRiskCallers = await identifyHighRiskCallers();
    
    if (highRiskCallers.length > 0) {
      alerts.push({
        id: `churn_risk_${Date.now()}`,
        type: 'churn',
        severity: highRiskCallers.length > 5 ? 'critical' : highRiskCallers.length > 2 ? 'high' : 'medium',
        title: 'High Churn Risk Detected',
        message: `${highRiskCallers.length} callers at high risk of dropping out in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: 0.85,
        metrics: {
          highRiskCallers: highRiskCallers.length,
          averageRiskScore: highRiskCallers.reduce((sum, caller) => sum + caller.riskScore, 0) / highRiskCallers.length,
          riskFactors: sentimentTrends.riskFactors
        },
        affectedCallers: highRiskCallers.slice(0, 10) // Limit to top 10 for display
      });
    }
    
    // Predict no-show probability for scheduled appointments
    const noShowPrediction = await predictNoShowProbability();
    if (noShowPrediction.highRiskAppointments > 0) {
      alerts.push({
        id: `no_show_prediction_${Date.now()}`,
        type: 'churn',
        severity: noShowPrediction.highRiskAppointments > 3 ? 'high' : 'medium',
        title: 'High No-Show Risk',
        message: `${noShowPrediction.highRiskAppointments} appointments at high risk of no-show`,
        predictedTime: horizonEnd.toISOString(),
        confidence: noShowPrediction.confidence,
        metrics: {
          highRiskAppointments: noShowPrediction.highRiskAppointments,
          totalAppointments: noShowPrediction.totalAppointments,
          averageNoShowProbability: noShowPrediction.averageProbability
        }
      });
    }
    
    return alerts;
    
  } catch (error) {
    console.error('Error generating churn alerts:', error);
    return [];
  }
}

async function generateCapacityAlerts(timeHorizonMinutes) {
  const alerts = [];
  const now = new Date();
  const horizonEnd = new Date(now.getTime() + timeHorizonMinutes * 60 * 1000);
  
  try {
    // Predict system capacity constraints
    const capacityPrediction = await predictSystemCapacity(timeHorizonMinutes);
    
    if (capacityPrediction.cpuUtilization > 85) {
      alerts.push({
        id: `cpu_capacity_${Date.now()}`,
        type: 'capacity',
        severity: capacityPrediction.cpuUtilization > 95 ? 'critical' : 'high',
        title: 'CPU Capacity Warning',
        message: `Predicted CPU utilization of ${capacityPrediction.cpuUtilization.toFixed(1)}% in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: capacityPrediction.confidence,
        metrics: {
          currentUtilization: capacityPrediction.currentCpuUtilization,
          predictedUtilization: capacityPrediction.cpuUtilization,
          threshold: 85
        }
      });
    }
    
    if (capacityPrediction.memoryUtilization > 90) {
      alerts.push({
        id: `memory_capacity_${Date.now()}`,
        type: 'capacity',
        severity: capacityPrediction.memoryUtilization > 95 ? 'critical' : 'high',
        title: 'Memory Capacity Warning',
        message: `Predicted memory utilization of ${capacityPrediction.memoryUtilization.toFixed(1)}% in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: capacityPrediction.confidence,
        metrics: {
          currentUtilization: capacityPrediction.currentMemoryUtilization,
          predictedUtilization: capacityPrediction.memoryUtilization,
          threshold: 90
        }
      });
    }
    
    // Predict database performance issues
    const dbPerformancePrediction = await predictDatabasePerformance(timeHorizonMinutes);
    if (dbPerformancePrediction.slowQueryRisk > 0.7) {
      alerts.push({
        id: `db_performance_${Date.now()}`,
        type: 'capacity',
        severity: 'medium',
        title: 'Database Performance Risk',
        message: `High probability of slow queries in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: dbPerformancePrediction.confidence,
        metrics: {
          slowQueryRisk: dbPerformancePrediction.slowQueryRisk,
          currentQueryTime: dbPerformancePrediction.averageQueryTime,
          predictedQueryTime: dbPerformancePrediction.predictedQueryTime
        }
      });
    }
    
    return alerts;
    
  } catch (error) {
    console.error('Error generating capacity alerts:', error);
    return [];
  }
}

async function generateConversionAlerts(timeHorizonMinutes) {
  const alerts = [];
  const now = new Date();
  const horizonEnd = new Date(now.getTime() + timeHorizonMinutes * 60 * 1000);
  
  try {
    // Predict conversion rate drops
    const conversionPrediction = await predictConversionRate(timeHorizonMinutes);
    
    if (conversionPrediction.predictedRate < conversionPrediction.currentRate * 0.8) {
      const dropPercentage = ((conversionPrediction.currentRate - conversionPrediction.predictedRate) / conversionPrediction.currentRate) * 100;
      
      alerts.push({
        id: `conversion_drop_${Date.now()}`,
        type: 'conversion',
        severity: dropPercentage > 30 ? 'critical' : dropPercentage > 15 ? 'high' : 'medium',
        title: 'Conversion Rate Drop Predicted',
        message: `Conversion rate expected to drop by ${dropPercentage.toFixed(1)}% in the next ${timeHorizonMinutes} minutes`,
        predictedTime: horizonEnd.toISOString(),
        confidence: conversionPrediction.confidence,
        metrics: {
          currentRate: conversionPrediction.currentRate,
          predictedRate: conversionPrediction.predictedRate,
          dropPercentage,
          affectedPracticeAreas: conversionPrediction.affectedAreas
        }
      });
    }
    
    // Identify script performance issues
    const scriptPerformance = await analyzeScriptPerformance(timeHorizonMinutes);
    const lowPerformingScripts = scriptPerformance.filter(script => script.conversionRate < script.baseline * 0.7);
    
    if (lowPerformingScripts.length > 0) {
      alerts.push({
        id: `script_performance_${Date.now()}`,
        type: 'conversion',
        severity: 'medium',
        title: 'Low Script Performance Detected',
        message: `${lowPerformingScripts.length} scripts performing below baseline conversion rates`,
        predictedTime: horizonEnd.toISOString(),
        confidence: 0.75,
        metrics: {
          lowPerformingScripts: lowPerformingScripts.length,
          totalScripts: scriptPerformance.length,
          averagePerformanceDrop: lowPerformingScripts.reduce((sum, script) => 
            sum + (1 - script.conversionRate / script.baseline), 0) / lowPerformingScripts.length * 100
        },
        affectedScripts: lowPerformingScripts.map(script => ({
          scriptId: script.id,
          scriptName: script.name,
          currentRate: script.conversionRate,
          baselineRate: script.baseline
        }))
      });
    }
    
    return alerts;
    
  } catch (error) {
    console.error('Error generating conversion alerts:', error);
    return [];
  }
}

// Prediction helper functions
async function predictCallVolume(horizonEnd) {
  try {
    // Get historical call patterns for the same time of day/day of week
    const historicalQuery = `
      SELECT 
        EXTRACT(HOUR FROM event_time) as hour,
        EXTRACT(DOW FROM event_time) as day_of_week,
        COUNT(*) as call_count
      FROM call_events
      WHERE event_type = 'incoming'
        AND event_time >= NOW() - INTERVAL '30 days'
      GROUP BY hour, day_of_week
      ORDER BY call_count DESC
    `;
    
    const historicalResults = await db.raw(historicalQuery);
    const currentHour = new Date().getHours();
    const currentDayOfWeek = new Date().getDay();
    
    // Find similar historical periods
    const similarPeriods = historicalResults.rows.filter(row => 
      Math.abs(row.hour - currentHour) <= 1 && Math.abs(row.day_of_week - currentDayOfWeek) <= 1
    );
    
    const averageVolume = similarPeriods.length > 0 ? 
      similarPeriods.reduce((sum, period) => sum + period.call_count, 0) / similarPeriods.length : 10;
    
    // Apply seasonal adjustments and growth factors
    const growthFactor = 1.05; // 5% growth assumption
    const seasonalFactor = getSeasonalFactor(currentHour, currentDayOfWeek);
    
    const predictedVolume = Math.round(averageVolume * growthFactor * seasonalFactor);
    
    // Get prediction by practice area
    const practiceAreaQuery = `
      SELECT 
        pa.name as practice_area,
        COUNT(*) as call_count
      FROM call_events ce
      JOIN intake_events ie ON ce.call_id = ie.call_id
      JOIN practice_areas pa ON ie.practice_area_id = pa.id
      WHERE ce.event_type = 'incoming'
        AND ce.event_time >= NOW() - INTERVAL '30 days'
      GROUP BY pa.id, pa.name
      ORDER BY call_count DESC
    `;
    
    const practiceAreaResults = await db.raw(practiceAreaQuery);
    const totalHistoricalCalls = practiceAreaResults.rows.reduce((sum, row) => sum + row.call_count, 0);
    
    const byPracticeArea = practiceAreaResults.rows.map(row => ({
      practiceArea: row.practice_area,
      predictedVolume: Math.round((row.call_count / totalHistoricalCalls) * predictedVolume)
    }));
    
    return {
      predictedVolume,
      confidence: 0.78,
      byPracticeArea
    };
    
  } catch (error) {
    console.error('Error predicting call volume:', error);
    return { predictedVolume: 10, confidence: 0.5, byPracticeArea: [] };
  }
}

async function getCurrentAttorneyCapacity() {
  try {
    const capacityQuery = `
      SELECT 
        COUNT(CASE WHEN a.is_active = true THEN 1 END) as total_active,
        COUNT(CASE WHEN ce.status = 'active' AND re.attorney_id IS NOT NULL THEN 1 END) as currently_busy,
        COUNT(CASE WHEN a.is_active = true AND ce.status != 'active' THEN 1 END) as available
      FROM attorneys a
      LEFT JOIN routing_events re ON a.id = re.attorney_id
      LEFT JOIN call_events ce ON re.call_id = ce.call_id AND ce.status = 'active'
    `;
    
    const capacityResults = await db.raw(capacityQuery);
    const capacity = capacityResults.rows[0];
    
    const totalActive = capacity.total_active || 1;
    const currentlyBusy = capacity.currently_busy || 0;
    const available = capacity.available || 0;
    const currentUtilization = (currentlyBusy / totalActive) * 100;
    
    return {
      totalActiveAttorneys: totalActive,
      currentlyBusy,
      availableCapacity: available,
      currentUtilization
    };
    
  } catch (error) {
    console.error('Error getting attorney capacity:', error);
    return { totalActiveAttorneys: 0, currentlyBusy: 0, availableCapacity: 0, currentUtilization: 0 };
  }
}

async function predictOvertimeRequirements(timeHorizonMinutes) {
  try {
    // Simplified overtime prediction based on current utilization and predicted volume
    const capacity = await getCurrentAttorneyCapacity();
    const volumePrediction = await predictCallVolume(new Date(Date.now() + timeHorizonMinutes * 60 * 1000));
    
    const capacityGap = Math.max(0, volumePrediction.predictedVolume - capacity.availableCapacity);
    const averageCallDuration = 15; // minutes
    const overtimeHours = (capacityGap * averageCallDuration) / 60;
    
    const averageHourlyRate = 350; // Average attorney hourly rate
    const estimatedCost = overtimeHours * averageHourlyRate * 1.5; // 1.5x for overtime
    
    return {
      overtimeHours: Math.round(overtimeHours * 100) / 100,
      estimatedCost: Math.round(estimatedCost),
      affectedAttorneys: Math.ceil(capacityGap / 2), // Assume 2 calls per attorney
      confidence: 0.72
    };
    
  } catch (error) {
    console.error('Error predicting overtime requirements:', error);
    return { overtimeHours: 0, estimatedCost: 0, affectedAttorneys: 0, confidence: 0.5 };
  }
}

async function analyzeSentimentTrends(timeHorizonMinutes) {
  try {
    const trendQuery = `
      SELECT 
        AVG(sentiment_score) as avg_sentiment,
        AVG(stress_level) as avg_stress,
        AVG(urgency_level) as avg_urgency,
        AVG(churn_risk) as avg_churn_risk,
        COUNT(*) as total_analyses
      FROM sentiment_analysis
      WHERE analysis_time >= NOW() - INTERVAL '60 minutes'
    `;
    
    const trendResults = await db.raw(trendQuery);
    const trends = trendResults.rows[0];
    
    const riskFactors = [];
    if (trends.avg_churn_risk > 0.6) riskFactors.push('high_churn_risk');
    if (trends.avg_stress > 0.7) riskFactors.push('high_stress');
    if (trends.avg_urgency > 0.8) riskFactors.push('high_urgency');
    if (trends.avg_sentiment < -0.5) riskFactors.push('negative_sentiment');
    
    return {
      sentiment: parseFloat(trends.avg_sentiment) || 0,
      stress: parseFloat(trends.avg_stress) || 0,
      urgency: parseFloat(trends.avg_urgency) || 0,
      churnRisk: parseFloat(trends.avg_churn_risk) || 0,
      riskFactors
    };
    
  } catch (error) {
    console.error('Error analyzing sentiment trends:', error);
    return { sentiment: 0, stress: 0, urgency: 0, churnRisk: 0, riskFactors: [] };
  }
}

async function identifyHighRiskCallers() {
  try {
    const highRiskQuery = `
      SELECT 
        sa.call_id,
        sa.churn_risk,
        sa.sentiment_label,
        ce.phone_number,
        ie.practice_area_id,
        pa.name as practice_area,
        sa.analysis_time
      FROM sentiment_analysis sa
      JOIN call_events ce ON sa.call_id = ce.call_id
      LEFT JOIN intake_events ie ON sa.call_id = ie.call_id
      LEFT JOIN practice_areas pa ON ie.practice_area_id = pa.id
      WHERE sa.churn_risk >= 0.8
        AND sa.analysis_time >= NOW() - INTERVAL '30 minutes'
        AND ce.status IN ('active', 'completed')
      ORDER BY sa.churn_risk DESC
      LIMIT 20
    `;
    
    const highRiskResults = await db.raw(highRiskQuery);
    
    return highRiskResults.rows.map(row => ({
      callId: row.call_id,
      phoneNumber: row.phone_number,
      practiceArea: row.practice_area,
      riskScore: parseFloat(row.churn_risk),
      sentiment: row.sentiment_label,
      analysisTime: row.analysis_time
    }));
    
  } catch (error) {
    console.error('Error identifying high-risk callers:', error);
    return [];
  }
}

// Additional helper functions (simplified implementations)
async function predictNoShowProbability() {
  return { highRiskAppointments: 2, totalAppointments: 10, averageProbability: 0.25, confidence: 0.65 };
}

async function predictSystemCapacity(timeHorizonMinutes) {
  return {
    cpuUtilization: 78,
    memoryUtilization: 65,
    currentCpuUtilization: 45,
    currentMemoryUtilization: 52,
    confidence: 0.70
  };
}

async function predictDatabasePerformance(timeHorizonMinutes) {
  return {
    slowQueryRisk: 0.3,
    averageQueryTime: 120,
    predictedQueryTime: 180,
    confidence: 0.68
  };
}

async function predictConversionRate(timeHorizonMinutes) {
  return {
    currentRate: 15.5,
    predictedRate: 12.2,
    confidence: 0.73,
    affectedAreas: ['Personal Injury', 'Family Law']
  };
}

async function analyzeScriptPerformance(timeHorizonMinutes) {
  return [
    { id: 1, name: 'Standard Intake', conversionRate: 12.5, baseline: 18.0 },
    { id: 2, name: 'Emergency Protocol', conversionRate: 22.0, baseline: 20.0 }
  ];
}

function getSeasonalFactor(hour, dayOfWeek) {
  // Simple seasonal adjustment factors
  if (dayOfWeek === 0 || dayOfWeek === 6) return 0.7; // Weekend
  if (hour >= 9 && hour <= 11) return 1.3; // Morning peak
  if (hour >= 14 && hour <= 16) return 1.2; // Afternoon peak
  if (hour >= 17 && hour <= 19) return 1.4; // Evening peak
  return 1.0; // Normal hours
}

function generateRecommendations(alert) {
  const recommendations = [];
  
  switch (alert.type) {
    case 'staffing':
      if (alert.title.includes('Shortage')) {
        recommendations.push('Consider calling in on-call attorneys');
        recommendations.push('Redirect non-urgent calls to callback queue');
        recommendations.push('Offer overtime to available attorneys');
      }
      if (alert.title.includes('Overtime')) {
        recommendations.push('Approve overtime requests in advance');
        recommendations.push('Schedule additional staff for next shift');
        recommendations.push('Review call distribution patterns');
      }
      break;
      
    case 'churn':
      if (alert.title.includes('Risk')) {
        recommendations.push('Assign senior attorneys to high-risk calls');
        recommendations.push('Provide additional training on de-escalation');
        recommendations.push('Review and update intake scripts');
      }
      if (alert.title.includes('No-Show')) {
        recommendations.push('Send reminder calls/emails to clients');
        recommendations.push('Offer flexible scheduling options');
        recommendations.push('Implement confirmation system');
      }
      break;
      
    case 'capacity':
      if (alert.title.includes('CPU')) {
        recommendations.push('Scale up server resources');
        recommendations.push('Optimize database queries');
        recommendations.push('Implement caching strategies');
      }
      if (alert.title.includes('Memory')) {
        recommendations.push('Clear application cache');
        recommendations.push('Restart non-critical services');
        recommendations.push('Monitor memory leaks');
      }
      break;
      
    case 'conversion':
      if (alert.title.includes('Drop')) {
        recommendations.push('Review and update intake scripts');
        recommendations.push('Provide additional staff training');
        recommendations.push('Analyze competitor performance');
      }
      if (alert.title.includes('Script')) {
        recommendations.push('A/B test new script variations');
        recommendations.push('Gather feedback from top performers');
        recommendations.push('Update training materials');
      }
      break;
  }
  
  return recommendations;
}

async function getRelatedMetrics(alert) {
  // Return metrics relevant to the specific alert type
  const baseMetrics = {
    timestamp: new Date().toISOString(),
    systemLoad: process.cpuUsage(),
    memoryUsage: process.memoryUsage()
  };
  
  switch (alert.type) {
    case 'staffing':
      return {
        ...baseMetrics,
        currentCalls: await getCurrentCallCount(),
        availableAttorneys: await getAvailableAttorneyCount()
      };
    case 'churn':
      return {
        ...baseMetrics,
        recentChurnRate: await getRecentChurnRate(),
        averageSentiment: await getAverageSentiment()
      };
    default:
      return baseMetrics;
  }
}

function calculateEstimatedImpact(alert) {
  // Estimate business impact of the alert
  switch (alert.type) {
    case 'staffing':
      return {
        revenueImpact: alert.metrics.staffingGap * 2500, // $2500 per missed call
        customerImpact: alert.metrics.staffingGap * 1.5, // 1.5 customers per missed call
        operationalImpact: 'high'
      };
    case 'churn':
      return {
        revenueImpact: alert.metrics.highRiskCallers * 5000, // $5000 per lost customer
        customerImpact: alert.metrics.highRiskCallers,
        operationalImpact: 'medium'
      };
    case 'capacity':
      return {
        revenueImpact: 0,
        customerImpact: 0,
        operationalImpact: alert.severity === 'critical' ? 'high' : 'medium'
      };
    case 'conversion':
      return {
        revenueImpact: alert.metrics.dropPercentage * 10000, // Estimated based on drop percentage
        customerImpact: alert.metrics.dropPercentage * 5,
        operationalImpact: 'medium'
      };
    default:
      return { revenueImpact: 0, customerImpact: 0, operationalImpact: 'low' };
  }
}

// Simplified helper functions for related metrics
async function getCurrentCallCount() {
  try {
    const result = await db.raw('SELECT COUNT(*) as count FROM call_events WHERE status = \'active\'');
    return parseInt(result.rows[0].count) || 0;
  } catch (error) {
    return 0;
  }
}

async function getAvailableAttorneyCount() {
  try {
    const result = await db.raw(`
      SELECT COUNT(*) as count FROM attorneys 
      WHERE is_active = true 
      AND id NOT IN (
        SELECT DISTINCT attorney_id FROM routing_events re 
        JOIN call_events ce ON re.call_id = ce.call_id 
        WHERE ce.status = 'active'
      )
    `);
    return parseInt(result.rows[0].count) || 0;
  } catch (error) {
    return 0;
  }
}

async function getRecentChurnRate() {
  try {
    const result = await db.raw(`
      SELECT AVG(churn_risk) as rate FROM sentiment_analysis 
      WHERE analysis_time >= NOW() - INTERVAL '1 hour'
    `);
    return parseFloat(result.rows[0].rate) || 0;
  } catch (error) {
    return 0;
  }
}

async function getAverageSentiment() {
  try {
    const result = await db.raw(`
      SELECT AVG(sentiment_score) as score FROM sentiment_analysis 
      WHERE analysis_time >= NOW() - INTERVAL '1 hour'
    `);
    return parseFloat(result.rows[0].score) || 0;
  } catch (error) {
    return 0;
  }
}

module.exports = { getPredictiveAlerts };