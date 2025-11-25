const { db, redis } = require('../../database/connection');
const { analyzeSentiment } = require('../analytics/sentiment');

async function processCallEvent(eventData) {
  try {
    // Validate event data
    const validatedEvent = validateCallEvent(eventData);
    
    // Store event in database
    const storedEvent = await storeCallEvent(validatedEvent);
    
    // Update real-time data in Redis
    await updateRealTimeCallData(validatedEvent);
    
    // Trigger sentiment analysis if call ended with transcript
    if (validatedEvent.eventType === 'ended' && validatedEvent.transcript) {
      await triggerSentimentAnalysis(validatedEvent);
    }
    
    // Update performance metrics
    await updatePerformanceMetrics(validatedEvent);
    
    // Emit real-time updates
    await emitRealTimeUpdate(validatedEvent);
    
    return {
      success: true,
      eventId: storedEvent.id,
      callId: validatedEvent.callId,
      eventType: validatedEvent.eventType,
      processedAt: new Date().toISOString()
    };
    
  } catch (error) {
    console.error('Error processing call event:', error);
    throw error;
  }
}

function validateCallEvent(eventData) {
  const requiredFields = ['callId', 'eventType', 'phoneNumber', 'eventTime'];
  const missingFields = requiredFields.filter(field => !eventData[field]);
  
  if (missingFields.length > 0) {
    throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
  }
  
  // Validate event type
  const validEventTypes = ['incoming', 'answered', 'transferred', 'ended'];
  if (!validEventTypes.includes(eventData.eventType)) {
    throw new Error(`Invalid event type: ${eventData.eventType}`);
  }
  
  // Validate phone number format
  const phoneRegex = /^\+?[\d\s\-\(\)]+$/;
  if (!phoneRegex.test(eventData.phoneNumber)) {
    throw new Error(`Invalid phone number format: ${eventData.phoneNumber}`);
  }
  
  return {
    callId: eventData.callId,
    eventType: eventData.eventType,
    phoneNumber: eventData.phoneNumber,
    eventTime: new Date(eventData.eventTime),
    durationSeconds: eventData.durationSeconds || null,
    status: eventData.status || 'active',
    disposition: eventData.disposition || null,
    transcript: eventData.transcript || null,
    metadata: eventData.metadata || {}
  };
}

async function storeCallEvent(validatedEvent) {
  try {
    const [storedEvent] = await db('call_events').insert({
      call_id: validatedEvent.callId,
      event_type: validatedEvent.eventType,
      event_time: validatedEvent.eventTime,
      phone_number: validatedEvent.phoneNumber,
      duration_seconds: validatedEvent.durationSeconds,
      status: validatedEvent.status,
      disposition: validatedEvent.disposition,
      metadata: JSON.stringify(validatedEvent.metadata)
    }).returning('*');
    
    return storedEvent;
  } catch (error) {
    console.error('Error storing call event:', error);
    throw error;
  }
}

async function updateRealTimeCallData(validatedEvent) {
  try {
    const redisKey = `call:${validatedEvent.callId}`;
    
    // Get existing call data or create new
    const existingData = await redis.get(redisKey);
    const callData = existingData ? JSON.parse(existingData) : {};
    
    // Update call data based on event type
    switch (validatedEvent.eventType) {
      case 'incoming':
        callData.callId = validatedEvent.callId;
        callData.phoneNumber = validatedEvent.phoneNumber;
        callData.startTime = validatedEvent.eventTime.toISOString();
        callData.status = 'ringing';
        callData.events = callData.events || [];
        callData.events.push({
          type: 'incoming',
          timestamp: validatedEvent.eventTime.toISOString()
        });
        break;
        
      case 'answered':
        callData.status = 'active';
        callData.answerTime = validatedEvent.eventTime.toISOString();
        callData.events = callData.events || [];
        callData.events.push({
          type: 'answered',
          timestamp: validatedEvent.eventTime.toISOString()
        });
        break;
        
      case 'transferred':
        callData.status = 'transferred';
        callData.transferTime = validatedEvent.eventTime.toISOString();
        callData.transfers = (callData.transfers || 0) + 1;
        callData.events = callData.events || [];
        callData.events.push({
          type: 'transferred',
          timestamp: validatedEvent.eventTime.toISOString(),
          metadata: validatedEvent.metadata
        });
        break;
        
      case 'ended':
        callData.status = validatedEvent.status || 'completed';
        callData.endTime = validatedEvent.eventTime.toISOString();
        callData.duration = validatedEvent.durationSeconds;
        callData.disposition = validatedEvent.disposition;
        callData.transcript = validatedEvent.transcript;
        callData.events = callData.events || [];
        callData.events.push({
          type: 'ended',
          timestamp: validatedEvent.eventTime.toISOString(),
          duration: validatedEvent.durationSeconds,
          disposition: validatedEvent.disposition
        });
        
        // Move to active calls set if still active
        if (callData.status === 'active') {
          await redis.setex(`active_call:${validatedEvent.callId}`, 3600, JSON.stringify(callData));
        }
        break;
    }
    
    // Store updated call data
    await redis.setex(redisKey, 86400, JSON.stringify(callData)); // 24 hours TTL
    
    // Update real-time statistics
    await updateRealTimeStatistics(validatedEvent);
    
  } catch (error) {
    console.error('Error updating real-time call data:', error);
    throw error;
  }
}

async function updateRealTimeStatistics(validatedEvent) {
  try {
    const statsKey = `call_stats:${new Date().toISOString().slice(0, 16)}`; // YYYY-MM-DDTHH:MM
    
    // Increment counters based on event type
    switch (validatedEvent.eventType) {
      case 'incoming':
        await redis.hincrby(statsKey, 'incoming_calls', 1);
        break;
      case 'answered':
        await redis.hincrby(statsKey, 'answered_calls', 1);
        break;
      case 'transferred':
        await redis.hincrby(statsKey, 'transferred_calls', 1);
        break;
      case 'ended':
        await redis.hincrby(statsKey, 'completed_calls', 1);
        if (validatedEvent.status === 'abandoned') {
          await redis.hincrby(statsKey, 'abandoned_calls', 1);
        }
        break;
    }
    
    // Set TTL for stats (keep for 24 hours)
    await redis.expire(statsKey, 86400);
    
  } catch (error) {
    console.error('Error updating real-time statistics:', error);
  }
}

async function triggerSentimentAnalysis(validatedEvent) {
  try {
    if (!validatedEvent.transcript) {
      return;
    }
    
    // Queue sentiment analysis (in a real system, this would use a message queue)
    setTimeout(async () => {
      try {
        await analyzeSentiment(validatedEvent.callId, validatedEvent.transcript, {
          eventType: validatedEvent.eventType,
          duration: validatedEvent.durationSeconds,
          disposition: validatedEvent.disposition
        });
      } catch (error) {
        console.error('Error in sentiment analysis:', error);
      }
    }, 1000); // Process after 1 second
    
  } catch (error) {
    console.error('Error triggering sentiment analysis:', error);
  }
}

async function updatePerformanceMetrics(validatedEvent) {
  try {
    const metricTime = validatedEvent.eventTime;
    const metricType = `call_${validatedEvent.eventType}`;
    
    // Store performance metrics
    await db('performance_metrics').insert({
      metric_time: metricTime,
      metric_type: metricType,
      dimension_type: 'call_center',
      dimension_id: null,
      metric_value: 1, // Count of events
      metadata: JSON.stringify({
        callId: validatedEvent.callId,
        phoneNumber: validatedEvent.phoneNumber,
        duration: validatedEvent.durationSeconds
      })
    });
    
    // Update specific metrics based on event type
    if (validatedEvent.eventType === 'ended' && validatedEvent.durationSeconds) {
      await db('performance_metrics').insert({
        metric_time: metricTime,
        metric_type: 'call_duration',
        dimension_type: 'call_center',
        dimension_id: null,
        metric_value: validatedEvent.durationSeconds,
        metadata: JSON.stringify({
          callId: validatedEvent.callId,
          disposition: validatedEvent.disposition
        })
      });
    }
    
  } catch (error) {
    console.error('Error updating performance metrics:', error);
  }
}

async function emitRealTimeUpdate(validatedEvent) {
  try {
    // Store event for WebSocket broadcasting
    const updateData = {
      type: 'call_event',
      data: {
        callId: validatedEvent.callId,
        eventType: validatedEvent.eventType,
        phoneNumber: validatedEvent.phoneNumber,
        eventTime: validatedEvent.eventTime.toISOString(),
        status: validatedEvent.status,
        duration: validatedEvent.durationSeconds,
        disposition: validatedEvent.disposition
      },
      timestamp: new Date().toISOString()
    };
    
    // Store in Redis for WebSocket broadcast
    await redis.lpush('realtime_updates', JSON.stringify(updateData));
    await redis.ltrim('realtime_updates', 0, 999); // Keep last 1000 updates
    
  } catch (error) {
    console.error('Error emitting real-time update:', error);
  }
}

async function getCallEventHistory(callId, limit = 50) {
  try {
    const events = await db('call_events')
      .where({ call_id: callId })
      .orderBy('event_time', 'asc')
      .limit(limit);
    
    return events.map(event => ({
      id: event.id,
      callId: event.call_id,
      eventType: event.event_type,
      eventTime: event.event_time,
      phoneNumber: event.phone_number,
      durationSeconds: event.duration_seconds,
      status: event.status,
      disposition: event.disposition,
      metadata: event.metadata ? JSON.parse(event.metadata) : {}
    }));
    
  } catch (error) {
    console.error('Error getting call event history:', error);
    throw error;
  }
}

async function getActiveCallsCount() {
  try {
    const result = await db('call_events')
      .where({ status: 'active' })
      .countDistinct('call_id as count');
    
    return parseInt(result[0].count) || 0;
    
  } catch (error) {
    console.error('Error getting active calls count:', error);
    return 0;
  }
}

async function getCallStatistics(startDate, endDate) {
  try {
    const stats = await db('call_events')
      .whereBetween('event_time', [startDate, endDate])
      .select(
        db.raw('COUNT(*) as total_events'),
        db.raw('COUNT(DISTINCT call_id) as unique_calls'),
        db.raw('COUNT(CASE WHEN event_type = \'incoming\' THEN 1 END) as incoming_calls'),
        db.raw('COUNT(CASE WHEN event_type = \'answered\' THEN 1 END) as answered_calls'),
        db.raw('COUNT(CASE WHEN event_type = \'transferred\' THEN 1 END) as transferred_calls'),
        db.raw('COUNT(CASE WHEN event_type = \'ended\' THEN 1 END) as ended_calls'),
        db.raw('AVG(CASE WHEN duration_seconds IS NOT NULL THEN duration_seconds END) as avg_duration'),
        db.raw('MAX(CASE WHEN duration_seconds IS NOT NULL THEN duration_seconds END) as max_duration')
      )
      .first();
    
    // Calculate rates
    const totalIncoming = stats.incoming_calls || 1;
    const answerRate = ((stats.answered_calls || 0) / totalIncoming) * 100;
    const transferRate = ((stats.transferred_calls || 0) / totalIncoming) * 100;
    
    return {
      totalEvents: parseInt(stats.total_events) || 0,
      uniqueCalls: parseInt(stats.unique_calls) || 0,
      incomingCalls: parseInt(stats.incoming_calls) || 0,
      answeredCalls: parseInt(stats.answered_calls) || 0,
      transferredCalls: parseInt(stats.transferred_calls) || 0,
      endedCalls: parseInt(stats.ended_calls) || 0,
      averageDuration: parseFloat(stats.avg_duration) || 0,
      maxDuration: parseInt(stats.max_duration) || 0,
      rates: {
        answer: Math.round(answerRate * 100) / 100,
        transfer: Math.round(transferRate * 100) / 100
      }
    };
    
  } catch (error) {
    console.error('Error getting call statistics:', error);
    throw error;
  }
}

module.exports = {
  processCallEvent,
  getCallEventHistory,
  getActiveCallsCount,
  getCallStatistics
};