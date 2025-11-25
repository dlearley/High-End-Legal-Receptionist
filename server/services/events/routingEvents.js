const { db, redis } = require('../../database/connection');

async function processRoutingEvent(eventData) {
  try {
    // Validate event data
    const validatedEvent = validateRoutingEvent(eventData);
    
    // Store event in database
    const storedEvent = await storeRoutingEvent(validatedEvent);
    
    // Update real-time data in Redis
    await updateRealTimeRoutingData(validatedEvent);
    
    // Update utilization metrics
    await updateUtilizationMetrics(validatedEvent);
    
    // Update attorney workload
    await updateAttorneyWorkload(validatedEvent);
    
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
    console.error('Error processing routing event:', error);
    throw error;
  }
}

function validateRoutingEvent(eventData) {
  const requiredFields = ['callId', 'eventType', 'eventTime'];
  const missingFields = requiredFields.filter(field => !eventData[field]);
  
  if (missingFields.length > 0) {
    throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
  }
  
  // Validate event type
  const validEventTypes = ['assigned', 'transferred', 'escalated'];
  if (!validEventTypes.includes(eventData.eventType)) {
    throw new Error(`Invalid event type: ${eventData.eventType}`);
  }
  
  // Validate attorney ID if provided
  if (eventData.attorneyId && !isValidUUID(eventData.attorneyId)) {
    throw new Error(`Invalid attorney ID format: ${eventData.attorneyId}`);
  }
  
  return {
    callId: eventData.callId,
    eventType: eventData.eventType,
    eventTime: new Date(eventData.eventTime),
    attorneyId: eventData.attorneyId || null,
    fromQueue: eventData.fromQueue || null,
    toQueue: eventData.toQueue || null,
    waitTimeSeconds: eventData.waitTimeSeconds || null,
    metadata: eventData.metadata || {}
  };
}

function isValidUUID(uuid) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}

async function storeRoutingEvent(validatedEvent) {
  try {
    const [storedEvent] = await db('routing_events').insert({
      call_id: validatedEvent.callId,
      event_type: validatedEvent.eventType,
      event_time: validatedEvent.eventTime,
      attorney_id: validatedEvent.attorneyId,
      from_queue: validatedEvent.fromQueue,
      to_queue: validatedEvent.toQueue,
      wait_time_seconds: validatedEvent.waitTimeSeconds,
      metadata: JSON.stringify(validatedEvent.metadata)
    }).returning('*');
    
    return storedEvent;
  } catch (error) {
    console.error('Error storing routing event:', error);
    throw error;
  }
}

async function updateRealTimeRoutingData(validatedEvent) {
  try {
    const redisKey = `routing:${validatedEvent.callId}`;
    
    // Get existing routing data or create new
    const existingData = await redis.get(redisKey);
    const routingData = existingData ? JSON.parse(existingData) : {};
    
    // Update routing data based on event type
    switch (validatedEvent.eventType) {
      case 'assigned':
        routingData.callId = validatedEvent.callId;
        routingData.assignedAttorneyId = validatedEvent.attorneyId;
        routingData.assignmentTime = validatedEvent.eventTime.toISOString();
        routingData.fromQueue = validatedEvent.fromQueue;
        routingData.waitTime = validatedEvent.waitTimeSeconds;
        routingData.status = 'assigned';
        routingData.events = routingData.events || [];
        routingData.events.push({
          type: 'assigned',
          timestamp: validatedEvent.eventTime.toISOString(),
          attorneyId: validatedEvent.attorneyId,
          fromQueue: validatedEvent.fromQueue,
          waitTime: validatedEvent.waitTimeSeconds
        });
        break;
        
      case 'transferred':
        routingData.status = 'transferred';
        routingData.transferredTo = validatedEvent.toQueue;
        routingData.transferredFrom = validatedEvent.fromQueue;
        routingData.transferTime = validatedEvent.eventTime.toISOString();
        routingData.transfers = (routingData.transfers || 0) + 1;
        routingData.events = routingData.events || [];
        routingData.events.push({
          type: 'transferred',
          timestamp: validatedEvent.eventTime.toISOString(),
          fromQueue: validatedEvent.fromQueue,
          toQueue: validatedEvent.toQueue,
          attorneyId: validatedEvent.attorneyId
        });
        break;
        
      case 'escalated':
        routingData.status = 'escalated';
        routingData.escalatedTo = validatedEvent.toQueue;
        routingData.escalatedFrom = validatedEvent.fromQueue;
        routingData.escalationTime = validatedEvent.eventTime.toISOString();
        routingData.escalations = (routingData.escalations || 0) + 1;
        routingData.events = routingData.events || [];
        routingData.events.push({
          type: 'escalated',
          timestamp: validatedEvent.eventTime.toISOString(),
          fromQueue: validatedEvent.fromQueue,
          toQueue: validatedEvent.toQueue,
          attorneyId: validatedEvent.attorneyId
        });
        break;
    }
    
    // Store updated routing data
    await redis.setex(redisKey, 86400, JSON.stringify(routingData)); // 24 hours TTL
    
    // Update real-time statistics
    await updateRealTimeStatistics(validatedEvent);
    
  } catch (error) {
    console.error('Error updating real-time routing data:', error);
    throw error;
  }
}

async function updateRealTimeStatistics(validatedEvent) {
  try {
    const statsKey = `routing_stats:${new Date().toISOString().slice(0, 16)}`; // YYYY-MM-DDTHH:MM
    
    // Increment counters based on event type
    switch (validatedEvent.eventType) {
      case 'assigned':
        await redis.hincrby(statsKey, 'assignments', 1);
        if (validatedEvent.attorneyId) {
          await redis.hincrby(`${statsKey}:attorney:${validatedEvent.attorneyId}`, 'assignments', 1);
        }
        if (validatedEvent.waitTimeSeconds) {
          await redis.hincrbyfloat(statsKey, 'total_wait_time', validatedEvent.waitTimeSeconds);
        }
        break;
      case 'transferred':
        await redis.hincrby(statsKey, 'transfers', 1);
        if (validatedEvent.fromQueue) {
          await redis.hincrby(`${statsKey}:queue:${validatedEvent.fromQueue}`, 'transfers_out', 1);
        }
        if (validatedEvent.toQueue) {
          await redis.hincrby(`${statsKey}:queue:${validatedEvent.toQueue}`, 'transfers_in', 1);
        }
        break;
      case 'escalated':
        await redis.hincrby(statsKey, 'escalations', 1);
        if (validatedEvent.fromQueue) {
          await redis.hincrby(`${statsKey}:queue:${validatedEvent.fromQueue}`, 'escalations_out', 1);
        }
        break;
    }
    
    // Set TTL for stats (keep for 24 hours)
    await redis.expire(statsKey, 86400);
    
  } catch (error) {
    console.error('Error updating real-time statistics:', error);
  }
}

async function updateUtilizationMetrics(validatedEvent) {
  try {
    const metricTime = validatedEvent.eventTime;
    const metricType = `routing_${validatedEvent.eventType}`;
    
    // Store utilization metrics
    await db('performance_metrics').insert({
      metric_time: metricTime,
      metric_type: metricType,
      dimension_type: validatedEvent.attorneyId ? 'attorney' : 'queue',
      dimension_id: validatedEvent.attorneyId,
      metric_value: 1, // Count of events
      metadata: JSON.stringify({
        callId: validatedEvent.callId,
        attorneyId: validatedEvent.attorneyId,
        fromQueue: validatedEvent.fromQueue,
        toQueue: validatedEvent.toQueue,
        waitTime: validatedEvent.waitTimeSeconds
      })
    });
    
    // Update specific metrics based on event type
    if (validatedEvent.eventType === 'assigned' && validatedEvent.waitTimeSeconds) {
      await db('performance_metrics').insert({
        metric_time: metricTime,
        metric_type: 'wait_time',
        dimension_type: 'queue',
        dimension_id: validatedEvent.fromQueue,
        metric_value: validatedEvent.waitTimeSeconds,
        metadata: JSON.stringify({
          callId: validatedEvent.callId,
          attorneyId: validatedEvent.attorneyId
        })
      });
    }
    
  } catch (error) {
    console.error('Error updating utilization metrics:', error);
  }
}

async function updateAttorneyWorkload(validatedEvent) {
  try {
    if (!validatedEvent.attorneyId) {
      return;
    }
    
    const attorneyId = validatedEvent.attorneyId;
    const workloadKey = `attorney_workload:${attorneyId}`;
    
    // Get current workload
    const currentWorkload = await redis.hgetall(workloadKey);
    
    switch (validatedEvent.eventType) {
      case 'assigned':
        // Increment active calls for this attorney
        await redis.hincrby(workloadKey, 'active_calls', 1);
        await redis.hincrby(workloadKey, 'total_assignments', 1);
        await redis.hset(workloadKey, 'last_assignment', validatedEvent.eventTime.toISOString());
        break;
        
      case 'transferred':
        // Decrement active calls if attorney is transferring away
        if (currentWorkload && currentWorkload.active_calls > 0) {
          await redis.hincrby(workloadKey, 'active_calls', -1);
        }
        await redis.hincrby(workloadKey, 'transfers_out', 1);
        break;
        
      case 'escalated':
        // Decrement active calls if attorney is escalating
        if (currentWorkload && currentWorkload.active_calls > 0) {
          await redis.hincrby(workloadKey, 'active_calls', -1);
        }
        await redis.hincrby(workloadKey, 'escalations', 1);
        break;
    }
    
    // Update last activity timestamp
    await redis.hset(workloadKey, 'last_activity', validatedEvent.eventTime.toISOString());
    await redis.expire(workloadKey, 86400); // 24 hours TTL
    
  } catch (error) {
    console.error('Error updating attorney workload:', error);
  }
}

async function emitRealTimeUpdate(validatedEvent) {
  try {
    // Store event for WebSocket broadcasting
    const updateData = {
      type: 'routing_event',
      data: {
        callId: validatedEvent.callId,
        eventType: validatedEvent.eventType,
        eventTime: validatedEvent.eventTime.toISOString(),
        attorneyId: validatedEvent.attorneyId,
        fromQueue: validatedEvent.fromQueue,
        toQueue: validatedEvent.toQueue,
        waitTime: validatedEvent.waitTimeSeconds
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

async function getRoutingEventHistory(callId, limit = 50) {
  try {
    const events = await db('routing_events')
      .where({ call_id: callId })
      .orderBy('event_time', 'asc')
      .limit(limit);
    
    return events.map(event => ({
      id: event.id,
      callId: event.call_id,
      eventType: event.event_type,
      eventTime: event.event_time,
      attorneyId: event.attorney_id,
      fromQueue: event.from_queue,
      toQueue: event.to_queue,
      waitTimeSeconds: event.wait_time_seconds,
      metadata: event.metadata ? JSON.parse(event.metadata) : {}
    }));
    
  } catch (error) {
    console.error('Error getting routing event history:', error);
    throw error;
  }
}

async function getAttorneyWorkload(attorneyId) {
  try {
    // Get workload from Redis first (real-time data)
    const workloadKey = `attorney_workload:${attorneyId}`;
    const realtimeWorkload = await redis.hgetall(workloadKey);
    
    // Get historical data from database
    const historicalQuery = `
      SELECT 
        COUNT(*) as total_assignments,
        COUNT(CASE WHEN event_type = 'transferred' THEN 1 END) as transfers,
        COUNT(CASE WHEN event_type = 'escalated' THEN 1 END) as escalations,
        AVG(COALESCE(wait_time_seconds, 0)) as avg_wait_time
      FROM routing_events
      WHERE attorney_id = ?
        AND event_time >= NOW() - INTERVAL '24 hours'
    `;
    
    const historicalResults = await db.raw(historicalQuery, [attorneyId]);
    const historical = historicalResults.rows[0];
    
    // Get attorney details
    const attorneyQuery = `
      SELECT 
        a.id,
        a.first_name,
        a.last_name,
        a.email,
        a.hourly_rate,
        pa.name as practice_area
      FROM attorneys a
      LEFT JOIN practice_areas pa ON a.practice_area_id = pa.id
      WHERE a.id = ?
    `;
    
    const attorneyResults = await db.raw(attorneyQuery, [attorneyId]);
    const attorney = attorneyResults.rows[0];
    
    return {
      attorneyId,
      attorney: attorney ? {
        name: `${attorney.first_name} ${attorney.last_name}`,
        email: attorney.email,
        hourlyRate: parseFloat(attorney.hourly_rate),
        practiceArea: attorney.practice_area
      } : null,
      realtime: {
        activeCalls: parseInt(realtimeWorkload.active_calls) || 0,
        totalAssignments: parseInt(realtimeWorkload.total_assignments) || 0,
        lastAssignment: realtimeWorkload.last_assignment || null,
        lastActivity: realtimeWorkload.last_activity || null
      },
      historical: {
        totalAssignments: parseInt(historical.total_assignments) || 0,
        transfers: parseInt(historical.transfers) || 0,
        escalations: parseInt(historical.escalations) || 0,
        averageWaitTime: parseFloat(historical.avg_wait_time) || 0
      }
    };
    
  } catch (error) {
    console.error('Error getting attorney workload:', error);
    throw error;
  }
}

async function getRoutingStatistics(startDate, endDate) {
  try {
    const stats = await db('routing_events')
      .whereBetween('event_time', [startDate, endDate])
      .select(
        db.raw('COUNT(*) as total_events'),
        db.raw('COUNT(DISTINCT call_id) as unique_calls'),
        db.raw('COUNT(CASE WHEN event_type = \'assigned\' THEN 1 END) as assignments'),
        db.raw('COUNT(CASE WHEN event_type = \'transferred\' THEN 1 END) as transfers'),
        db.raw('COUNT(CASE WHEN event_type = \'escalated\' THEN 1 END) as escalations'),
        db.raw('COUNT(DISTINCT attorney_id) as unique_attorneys'),
        db.raw('AVG(COALESCE(wait_time_seconds, 0)) as avg_wait_time'),
        db.raw('MAX(COALESCE(wait_time_seconds, 0)) as max_wait_time')
      )
      .first();
    
    // Calculate rates
    const totalEvents = stats.total_events || 1;
    const assignmentRate = ((stats.assignments || 0) / totalEvents) * 100;
    const transferRate = ((stats.transfers || 0) / totalEvents) * 100;
    const escalationRate = ((stats.escalations || 0) / totalEvents) * 100;
    
    return {
      totalEvents: parseInt(stats.total_events) || 0,
      uniqueCalls: parseInt(stats.unique_calls) || 0,
      assignments: parseInt(stats.assignments) || 0,
      transfers: parseInt(stats.transfers) || 0,
      escalations: parseInt(stats.escalations) || 0,
      uniqueAttorneys: parseInt(stats.unique_attorneys) || 0,
      averageWaitTime: parseFloat(stats.avg_wait_time) || 0,
      maxWaitTime: parseInt(stats.max_wait_time) || 0,
      rates: {
        assignment: Math.round(assignmentRate * 100) / 100,
        transfer: Math.round(transferRate * 100) / 100,
        escalation: Math.round(escalationRate * 100) / 100
      }
    };
    
  } catch (error) {
    console.error('Error getting routing statistics:', error);
    throw error;
  }
}

async function getQueuePerformance(startDate, endDate) {
  try {
    const queueStats = await db('routing_events')
      .whereBetween('event_time', [startDate, endDate])
      .whereNotNull('from_queue')
      .select(
        'from_queue as queue_name',
        db.raw('COUNT(*) as total_events'),
        db.raw('COUNT(CASE WHEN event_type = \'assigned\' THEN 1 END) as assignments'),
        db.raw('COUNT(CASE WHEN event_type = \'transferred\' THEN 1 END) as transfers_out'),
        db.raw('COUNT(CASE WHEN event_type = \'escalated\' THEN 1 END) as escalations_out'),
        db.raw('AVG(COALESCE(wait_time_seconds, 0)) as avg_wait_time'),
        db.raw('MAX(COALESCE(wait_time_seconds, 0)) as max_wait_time')
      )
      .groupBy('from_queue')
      .orderBy('total_events', 'desc');
    
    return queueStats.map(stat => {
      const totalEvents = stat.total_events || 1;
      const assignmentRate = (stat.assignments / totalEvents) * 100;
      const transferRate = (stat.transfers_out / totalEvents) * 100;
      const escalationRate = (stat.escalations_out / totalEvents) * 100;
      
      return {
        queueName: stat.queue_name,
        totalEvents: parseInt(stat.total_events) || 0,
        assignments: parseInt(stat.assignments) || 0,
        transfersOut: parseInt(stat.transfers_out) || 0,
        escalationsOut: parseInt(stat.escalations_out) || 0,
        averageWaitTime: parseFloat(stat.avg_wait_time) || 0,
        maxWaitTime: parseInt(stat.max_wait_time) || 0,
        rates: {
          assignment: Math.round(assignmentRate * 100) / 100,
          transfer: Math.round(transferRate * 100) / 100,
          escalation: Math.round(escalationRate * 100) / 100
        }
      };
    });
    
  } catch (error) {
    console.error('Error getting queue performance:', error);
    throw error;
  }
}

module.exports = {
  processRoutingEvent,
  getRoutingEventHistory,
  getAttorneyWorkload,
  getRoutingStatistics,
  getQueuePerformance
};