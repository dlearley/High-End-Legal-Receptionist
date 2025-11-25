const { db, redis } = require('../../database/connection');
const Sentiment = require('sentiment');
const sentiment = new Sentiment();

async function getChurnRiskAnalysis(filters) {
  const { riskThreshold, includeActiveCalls, limit } = filters;
  
  try {
    // Get recent sentiment analysis data
    const sentimentQuery = `
      SELECT 
        sa.id,
        sa.call_id,
        sa.analysis_time,
        sa.sentiment_score,
        sa.sentiment_label,
        sa.stress_level,
        sa.urgency_level,
        sa.churn_risk,
        sa.emotional_indicators,
        sa.keywords,
        ce.phone_number,
        ce.duration_seconds,
        ce.status as call_status,
        ie.event_type as intake_status,
        pa.name as practice_area,
        c.id as case_id,
        c.status as case_status
      FROM sentiment_analysis sa
      LEFT JOIN call_events ce ON sa.call_id = ce.call_id
      LEFT JOIN intake_events ie ON sa.call_id = ie.call_id
      LEFT JOIN cases c ON ce.call_id = c.originating_call_id
      LEFT JOIN practice_areas pa ON ie.practice_area_id = pa.id
      WHERE sa.churn_risk >= ?
      ORDER BY sa.churn_risk DESC, sa.analysis_time DESC
      LIMIT ?
    `;
    
    const sentimentResults = await db.raw(sentimentQuery, [riskThreshold, limit]);
    const highRiskCalls = sentimentResults.rows;
    
    // Analyze churn patterns and trends
    const churnAnalysis = await analyzeChurnPatterns(riskThreshold);
    
    // Generate critical alerts for immediate action
    const criticalAlerts = generateCriticalAlerts(highRiskCalls);
    
    // Calculate churn risk by practice area
    const riskByPracticeArea = calculateRiskByPracticeArea(highRiskCalls);
    
    // Get churn risk trends over time
    const riskTrends = await getChurnRiskTrends(riskThreshold);
    
    // Predictive insights
    const predictiveInsights = generatePredictiveInsights(highRiskCalls, churnAnalysis);
    
    return {
      highRiskCalls: highRiskCalls.map(call => ({
        callId: call.call_id,
        phoneNumber: call.phone_number,
        riskScore: parseFloat(call.churn_risk),
        sentiment: {
          score: parseFloat(call.sentiment_score),
          label: call.sentiment_label,
          stressLevel: parseFloat(call.stress_level),
          urgencyLevel: parseFloat(call.urgency_level)
        },
        emotionalIndicators: call.emotional_indicators,
        keywords: call.keywords,
        context: {
          callStatus: call.call_status,
          duration: call.duration_seconds,
          intakeStatus: call.intake_status,
          practiceArea: call.practice_area,
          caseId: call.case_id,
          caseStatus: call.case_status
        },
        analysisTime: call.analysis_time,
        alertLevel: getAlertLevel(parseFloat(call.churn_risk))
      })),
      summary: {
        highRiskCount: highRiskCalls.length,
        averageRiskScore: highRiskCalls.length > 0 ? 
          highRiskCalls.reduce((sum, call) => sum + parseFloat(call.churn_risk), 0) / highRiskCalls.length : 0,
        criticalAlerts: criticalAlerts.length,
        riskDistribution: calculateRiskDistribution(highRiskCalls)
      },
      analysis: {
        patterns: churnAnalysis,
        byPracticeArea: riskByPracticeArea,
        trends: riskTrends,
        insights: predictiveInsights
      },
      criticalAlerts,
      metadata: {
        filters,
        analyzedAt: new Date().toISOString(),
        dataPoints: highRiskCalls.length
      }
    };
    
  } catch (error) {
    console.error('Error in getChurnRiskAnalysis:', error);
    throw error;
  }
}

async function analyzeSentiment(callId, transcript, metadata = {}) {
  try {
    // Perform sentiment analysis
    const sentimentResult = sentiment.analyze(transcript);
    
    // Calculate additional metrics
    const stressLevel = calculateStressLevel(sentimentResult);
    const urgencyLevel = calculateUrgencyLevel(transcript);
    const churnRisk = calculateChurnRisk(sentimentResult, stressLevel, urgencyLevel);
    
    // Extract emotional indicators
    const emotionalIndicators = extractEmotionalIndicators(transcript, sentimentResult);
    
    // Extract key phrases and keywords
    const keywords = extractKeywords(transcript, sentimentResult);
    
    // Store analysis results
    const analysisData = {
      call_id: callId,
      analysis_time: new Date(),
      sentiment_score: sentimentResult.score / Math.max(sentimentResult.comparative * 10, 1),
      sentiment_label: getSentimentLabel(sentimentResult.score),
      stress_level: stressLevel,
      urgency_level: urgencyLevel,
      churn_risk: churnRisk,
      emotional_indicators: emotionalIndicators,
      keywords: keywords
    };
    
    await db('sentiment_analysis').insert(analysisData);
    
    // Cache high-risk calls in Redis for real-time alerts
    if (churnRisk >= 0.7) {
      await redis.setex(`churn_alert:${callId}`, 3600, JSON.stringify({
        ...analysisData,
        transcript: transcript.substring(0, 500), // Store first 500 chars
        metadata
      }));
    }
    
    return analysisData;
    
  } catch (error) {
    console.error('Error analyzing sentiment:', error);
    throw error;
  }
}

function calculateStressLevel(sentimentResult) {
  // Stress indicators: negative words, exclamation marks, question marks
  const negativeWords = sentimentResult.negative.length;
  const positiveWords = sentimentResult.positive.length;
  
  // Calculate stress based on negative sentiment intensity
  let stressLevel = 0;
  
  if (sentimentResult.score < -2) {
    stressLevel = Math.min(0.9, Math.abs(sentimentResult.score) / 10);
  } else if (sentimentResult.score < 0) {
    stressLevel = Math.abs(sentimentResult.score) / 20;
  }
  
  // Factor in word count ratio
  const totalWords = negativeWords + positiveWords;
  if (totalWords > 0) {
    const negativeRatio = negativeWords / totalWords;
    stressLevel = Math.max(stressLevel, negativeRatio * 0.8);
  }
  
  return Math.round(stressLevel * 100) / 100;
}

function calculateUrgencyLevel(transcript) {
  // Urgency indicators: time-sensitive words, exclamation marks
  const urgencyWords = [
    'urgent', 'emergency', 'immediately', 'asap', 'right now', 'today',
    'quickly', 'fast', 'need help', 'can\'t wait', 'desperate'
  ];
  
  const urgencyRegex = new RegExp(urgencyWords.join('|'), 'gi');
  const matches = transcript.match(urgencyRegex) || [];
  const exclamationCount = (transcript.match(/!/g) || []).length;
  const questionCount = (transcript.match(/\?/g) || []).length;
  
  let urgencyScore = 0;
  urgencyScore += matches.length * 0.3;
  urgencyScore += exclamationCount * 0.1;
  urgencyScore += questionCount * 0.05;
  
  return Math.min(Math.round(urgencyScore * 100) / 100, 1.0);
}

function calculateChurnRisk(sentimentResult, stressLevel, urgencyLevel) {
  // Combine multiple factors to calculate churn risk
  let churnRisk = 0;
  
  // Sentiment factor (40% weight)
  const sentimentFactor = sentimentResult.score < -1 ? 
    Math.min(0.8, Math.abs(sentimentResult.score) / 10) : 0;
  churnRisk += sentimentFactor * 0.4;
  
  // Stress factor (30% weight)
  churnRisk += stressLevel * 0.3;
  
  // Urgency factor (20% weight)
  churnRisk += urgencyLevel * 0.2;
  
  // Negative word density factor (10% weight)
  const totalWords = sentimentResult.negative.length + sentimentResult.positive.length + 10;
  const negativeDensity = sentimentResult.negative.length / totalWords;
  churnRisk += Math.min(negativeDensity * 2, 1) * 0.1;
  
  return Math.round(Math.min(churnRisk, 1.0) * 100) / 100;
}

function extractEmotionalIndicators(transcript, sentimentResult) {
  const indicators = {
    anger: ['angry', 'furious', 'mad', 'irritated', 'frustrated'].some(word => 
      transcript.toLowerCase().includes(word)),
    fear: ['scared', 'afraid', 'worried', 'anxious', 'panic'].some(word => 
      transcript.toLowerCase().includes(word)),
    sadness: ['sad', 'depressed', 'upset', 'crying', 'devastated'].some(word => 
      transcript.toLowerCase().includes(word)),
    confusion: ['confused', 'don\'t understand', 'unclear', 'what do you mean'].some(word => 
      transcript.toLowerCase().includes(word)),
    impatience: ['hurry', 'quick', 'fast', 'how long', 'when'].some(word => 
      transcript.toLowerCase().includes(word))
  };
  
  // Add emotional intensity based on sentiment
  indicators.intensity = Math.abs(sentimentResult.score) / 10;
  indicators.dominantEmotion = Object.keys(indicators)
    .filter(key => indicators[key] && key !== 'intensity')[0] || 'neutral';
  
  return indicators;
}

function extractKeywords(transcript, sentimentResult) {
  const keywords = {
    positive: sentimentResult.positive.slice(0, 5),
    negative: sentimentResult.negative.slice(0, 5),
    legal: extractLegalTerms(transcript),
    emotional: extractEmotionalTerms(transcript),
    time: extractTimeReferences(transcript)
  };
  
  return keywords;
}

function extractLegalTerms(transcript) {
  const legalTerms = [
    'lawsuit', 'attorney', 'lawyer', 'court', 'case', 'legal', 'sue',
    'contract', 'agreement', 'divorce', 'custody', 'injury', 'accident'
  ];
  
  return legalTerms.filter(term => transcript.toLowerCase().includes(term));
}

function extractEmotionalTerms(transcript) {
  const emotionalTerms = [
    'happy', 'satisfied', 'pleased', 'angry', 'frustrated', 'worried',
    'confused', 'help', 'support', 'understand', 'listen'
  ];
  
  return emotionalTerms.filter(term => transcript.toLowerCase().includes(term));
}

function extractTimeReferences(transcript) {
  const timeRegex = /\b(today|tomorrow|yesterday|week|month|year|morning|afternoon|evening|asap|immediately|urgent)\b/gi;
  return (transcript.match(timeRegex) || []).slice(0, 3);
}

function getSentimentLabel(score) {
  if (score > 2) return 'positive';
  if (score > -1) return 'neutral';
  return 'negative';
}

function getAlertLevel(riskScore) {
  if (riskScore >= 0.9) return 'critical';
  if (riskScore >= 0.8) return 'high';
  if (riskScore >= 0.7) return 'medium';
  return 'low';
}

async function analyzeChurnPatterns(riskThreshold) {
  // Analyze patterns in high-risk calls
  const patternQuery = `
    SELECT 
      COUNT(*) as total_high_risk,
      AVG(churn_risk) as avg_risk_score,
      AVG(stress_level) as avg_stress_level,
      AVG(urgency_level) as avg_urgency_level,
      COUNT(CASE WHEN sentiment_label = 'negative' THEN 1 END) as negative_sentiment_count,
      COUNT(CASE WHEN sentiment_label = 'neutral' THEN 1 END) as neutral_sentiment_count,
      COUNT(CASE WHEN sentiment_label = 'positive' THEN 1 END) as positive_sentiment_count
    FROM sentiment_analysis
    WHERE churn_risk >= ?
    AND analysis_time >= NOW() - INTERVAL '7 days'
  `;
  
  const patternResults = await db.raw(patternQuery, [riskThreshold]);
  return patternResults.rows[0];
}

function calculateRiskByPracticeArea(highRiskCalls) {
  const grouped = _.groupBy(highRiskCalls, 'practice_area');
  
  return Object.keys(grouped).map(practiceArea => {
    const calls = grouped[practiceArea];
    const avgRisk = calls.reduce((sum, call) => sum + parseFloat(call.churn_risk), 0) / calls.length;
    
    return {
      practiceArea,
      callCount: calls.length,
      averageRiskScore: Math.round(avgRisk * 100) / 100,
      riskLevel: getAlertLevel(avgRisk)
    };
  });
}

async function getChurnRiskTrends(riskThreshold) {
  const trendsQuery = `
    SELECT 
      DATE_TRUNC('day', analysis_time) as day,
      COUNT(*) as high_risk_count,
      AVG(churn_risk) as avg_risk_score
    FROM sentiment_analysis
    WHERE churn_risk >= ?
    AND analysis_time >= NOW() - INTERVAL '30 days'
    GROUP BY day
    ORDER BY day ASC
  `;
  
  const trendsResults = await db.raw(trendsQuery, [riskThreshold]);
  return trendsResults.rows.map(row => ({
    date: row.day,
    highRiskCount: row.high_risk_count,
    averageRiskScore: parseFloat(row.avg_risk_score)
  }));
}

function generateCriticalAlerts(highRiskCalls) {
  const criticalCalls = highRiskCalls.filter(call => parseFloat(call.churn_risk) >= 0.9);
  
  return criticalCalls.map(call => ({
    id: `alert_${call.call_id}`,
    callId: call.call_id,
    phoneNumber: call.phone_number,
    riskScore: parseFloat(call.churn_risk),
    practiceArea: call.practice_area,
    alertType: 'critical_churn_risk',
    message: `Critical churn risk detected for call ${call.call_id}`,
    recommendedAction: 'Immediate supervisor intervention required',
    timestamp: call.analysis_time
  }));
}

function calculateRiskDistribution(highRiskCalls) {
  const distribution = {
    critical: 0,    // 0.9 - 1.0
    high: 0,        // 0.8 - 0.9
    medium: 0,      // 0.7 - 0.8
    low: 0          // 0.7 - threshold
  };
  
  highRiskCalls.forEach(call => {
    const risk = parseFloat(call.churn_risk);
    if (risk >= 0.9) distribution.critical++;
    else if (risk >= 0.8) distribution.high++;
    else if (risk >= 0.7) distribution.medium++;
    else distribution.low++;
  });
  
  return distribution;
}

function generatePredictiveInsights(highRiskCalls, churnAnalysis) {
  const insights = [];
  
  // Insight 1: Peak risk times
  const riskByHour = _.groupBy(highRiskCalls, call => 
    new Date(call.analysis_time).getHours()
  );
  const peakRiskHour = Object.keys(riskByHour).reduce((peak, hour) => 
    riskByHour[hour].length > riskByHour[peak].length ? hour : peak
  , '0');
  
  insights.push({
    type: 'temporal_pattern',
    title: 'Peak Risk Time Identified',
    description: `Highest churn risk occurs around ${peakRiskHour}:00`,
    recommendation: 'Schedule experienced staff during peak risk hours'
  });
  
  // Insight 2: Common emotional indicators
  const emotionalPatterns = _.flatten(highRiskCalls.map(call => call.emotional_indicators));
  const commonEmotions = _.countBy(emotionalPatterns.map(e => e.dominantEmotion));
  const topEmotion = Object.keys(commonEmotions).reduce((top, emotion) => 
    commonEmotions[emotion] > commonEmotions[top] ? emotion : top
  );
  
  insights.push({
    type: 'emotional_pattern',
    title: 'Common Emotional Pattern',
    description: `${topEmotion} is the most common emotional state in high-risk calls`,
    recommendation: `Train staff on de-escalation techniques for ${topEmotion} callers`
  });
  
  return insights;
}

module.exports = { 
  getChurnRiskAnalysis,
  analyzeSentiment
};