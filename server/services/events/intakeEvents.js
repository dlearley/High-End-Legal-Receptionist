const { db, redis } = require('../../database/connection');

async function processIntakeEvent(eventData) {
  try {
    // Validate event data
    const validatedEvent = validateIntakeEvent(eventData);
    
    // Store event in database
    const storedEvent = await storeIntakeEvent(validatedEvent);
    
    // Update real-time data in Redis
    await updateRealTimeIntakeData(validatedEvent);
    
    // Update conversion metrics
    await updateConversionMetrics(validatedEvent);
    
    // Trigger case creation if intake completed
    if (validatedEvent.eventType === 'completed') {
      await triggerCaseCreation(validatedEvent);
    }
    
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
    console.error('Error processing intake event:', error);
    throw error;
  }
}

function validateIntakeEvent(eventData) {
  const requiredFields = ['callId', 'eventType', 'eventTime'];
  const missingFields = requiredFields.filter(field => !eventData[field]);
  
  if (missingFields.length > 0) {
    throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
  }
  
  // Validate event type
  const validEventTypes = ['started', 'qualified', 'disqualified', 'completed'];
  if (!validEventTypes.includes(eventData.eventType)) {
    throw new Error(`Invalid event type: ${eventData.eventType}`);
  }
  
  // Validate practice area if provided
  if (eventData.practiceAreaId && !isValidUUID(eventData.practiceAreaId)) {
    throw new Error(`Invalid practice area ID format: ${eventData.practiceAreaId}`);
  }
  
  // Validate case type if provided
  if (eventData.caseTypeId && !isValidUUID(eventData.caseTypeId)) {
    throw new Error(`Invalid case type ID format: ${eventData.caseTypeId}`);
  }
  
  return {
    callId: eventData.callId,
    eventType: eventData.eventType,
    eventTime: new Date(eventData.eventTime),
    clientId: eventData.clientId || null,
    practiceAreaId: eventData.practiceAreaId || null,
    caseTypeId: eventData.caseTypeId || null,
    estimatedValue: eventData.estimatedValue || null,
    notes: eventData.notes || null,
    metadata: eventData.metadata || {}
  };
}

function isValidUUID(uuid) {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(uuid);
}

async function storeIntakeEvent(validatedEvent) {
  try {
    const [storedEvent] = await db('intake_events').insert({
      call_id: validatedEvent.callId,
      event_type: validatedEvent.eventType,
      event_time: validatedEvent.eventTime,
      client_id: validatedEvent.clientId,
      practice_area_id: validatedEvent.practiceAreaId,
      case_type_id: validatedEvent.caseTypeId,
      estimated_value: validatedEvent.estimatedValue,
      notes: validatedEvent.notes,
      metadata: JSON.stringify(validatedEvent.metadata)
    }).returning('*');
    
    return storedEvent;
  } catch (error) {
    console.error('Error storing intake event:', error);
    throw error;
  }
}

async function updateRealTimeIntakeData(validatedEvent) {
  try {
    const redisKey = `intake:${validatedEvent.callId}`;
    
    // Get existing intake data or create new
    const existingData = await redis.get(redisKey);
    const intakeData = existingData ? JSON.parse(existingData) : {};
    
    // Update intake data based on event type
    switch (validatedEvent.eventType) {
      case 'started':
        intakeData.callId = validatedEvent.callId;
        intakeData.startTime = validatedEvent.eventTime.toISOString();
        intakeData.status = 'in_progress';
        intakeData.events = intakeData.events || [];
        intakeData.events.push({
          type: 'started',
          timestamp: validatedEvent.eventTime.toISOString()
        });
        break;
        
      case 'qualified':
        intakeData.status = 'qualified';
        intakeData.qualifiedTime = validatedEvent.eventTime.toISOString();
        intakeData.practiceAreaId = validatedEvent.practiceAreaId;
        intakeData.caseTypeId = validatedEvent.caseTypeId;
        intakeData.estimatedValue = validatedEvent.estimatedValue;
        intakeData.events = intakeData.events || [];
        intakeData.events.push({
          type: 'qualified',
          timestamp: validatedEvent.eventTime.toISOString(),
          practiceAreaId: validatedEvent.practiceAreaId,
          caseTypeId: validatedEvent.caseTypeId,
          estimatedValue: validatedEvent.estimatedValue
        });
        break;
        
      case 'disqualified':
        intakeData.status = 'disqualified';
        intakeData.disqualifiedTime = validatedEvent.eventTime.toISOString();
        intakeData.disqualificationReason = validatedEvent.metadata.reason || 'Not specified';
        intakeData.events = intakeData.events || [];
        intakeData.events.push({
          type: 'disqualified',
          timestamp: validatedEvent.eventTime.toISOString(),
          reason: validatedEvent.metadata.reason
        });
        break;
        
      case 'completed':
        intakeData.status = 'completed';
        intakeData.completedTime = validatedEvent.eventTime.toISOString();
        intakeData.finalNotes = validatedEvent.notes;
        intakeData.events = intakeData.events || [];
        intakeData.events.push({
          type: 'completed',
          timestamp: validatedEvent.eventTime.toISOString(),
          notes: validatedEvent.notes
        });
        break;
    }
    
    // Store updated intake data
    await redis.setex(redisKey, 86400, JSON.stringify(intakeData)); // 24 hours TTL
    
    // Update real-time statistics
    await updateRealTimeStatistics(validatedEvent);
    
  } catch (error) {
    console.error('Error updating real-time intake data:', error);
    throw error;
  }
}

async function updateRealTimeStatistics(validatedEvent) {
  try {
    const statsKey = `intake_stats:${new Date().toISOString().slice(0, 16)}`; // YYYY-MM-DDTHH:MM
    
    // Increment counters based on event type
    switch (validatedEvent.eventType) {
      case 'started':
        await redis.hincrby(statsKey, 'intake_started', 1);
        break;
      case 'qualified':
        await redis.hincrby(statsKey, 'intake_qualified', 1);
        if (validatedEvent.practiceAreaId) {
          await redis.hincrby(`${statsKey}:practice:${validatedEvent.practiceAreaId}`, 'qualified', 1);
        }
        break;
      case 'disqualified':
        await redis.hincrby(statsKey, 'intake_disqualified', 1);
        break;
      case 'completed':
        await redis.hincrby(statsKey, 'intake_completed', 1);
        if (validatedEvent.estimatedValue) {
          await redis.hincrbyfloat(statsKey, 'total_estimated_value', validatedEvent.estimatedValue);
        }
        break;
    }
    
    // Set TTL for stats (keep for 24 hours)
    await redis.expire(statsKey, 86400);
    
  } catch (error) {
    console.error('Error updating real-time statistics:', error);
  }
}

async function updateConversionMetrics(validatedEvent) {
  try {
    const metricTime = validatedEvent.eventTime;
    const metricType = `intake_${validatedEvent.eventType}`;
    
    // Store conversion metrics
    await db('performance_metrics').insert({
      metric_time: metricTime,
      metric_type: metricType,
      dimension_type: validatedEvent.practiceAreaId ? 'practice_area' : 'intake',
      dimension_id: validatedEvent.practiceAreaId,
      metric_value: 1, // Count of events
      metadata: JSON.stringify({
        callId: validatedEvent.callId,
        practiceAreaId: validatedEvent.practiceAreaId,
        caseTypeId: validatedEvent.caseTypeId,
        estimatedValue: validatedEvent.estimatedValue
      })
    });
    
    // Update specific metrics based on event type
    if (validatedEvent.eventType === 'qualified' && validatedEvent.estimatedValue) {
      await db('performance_metrics').insert({
        metric_time: metricTime,
        metric_type: 'estimated_value',
        dimension_type: 'practice_area',
        dimension_id: validatedEvent.practiceAreaId,
        metric_value: validatedEvent.estimatedValue,
        metadata: JSON.stringify({
          callId: validatedEvent.callId,
          caseTypeId: validatedEvent.caseTypeId
        })
      });
    }
    
  } catch (error) {
    console.error('Error updating conversion metrics:', error);
  }
}

async function triggerCaseCreation(validatedEvent) {
  try {
    // Check if this intake should result in a case
    if (validatedEvent.eventType !== 'completed' || !validatedEvent.practiceAreaId) {
      return;
    }
    
    // In a real system, this would be more sophisticated with business rules
    // For now, we'll create a case if the intake was completed with a practice area
    
    const caseData = {
      caseNumber: generateCaseNumber(),
      originatingCallId: validatedEvent.callId,
      practiceAreaId: validatedEvent.practiceAreaId,
      caseTypeId: validatedEvent.caseTypeId,
      estimatedValue: validatedEvent.estimatedValue,
      status: 'intake',
      intakeDate: validatedEvent.eventTime,
      description: validatedEvent.notes || 'Auto-generated from intake completion'
    };
    
    // Queue case creation (in a real system, this would use a message queue)
    setTimeout(async () => {
      try {
        await createCase(caseData);
      } catch (error) {
        console.error('Error creating case from intake:', error);
      }
    }, 500); // Process after 0.5 seconds
    
  } catch (error) {
    console.error('Error triggering case creation:', error);
  }
}

async function createCase(caseData) {
  try {
    const [createdCase] = await db('cases').insert({
      case_number: caseData.caseNumber,
      originating_call_id: caseData.originatingCallId,
      practice_area_id: caseData.practiceAreaId,
      case_type_id: caseData.caseTypeId,
      estimated_value: caseData.estimatedValue,
      status: caseData.status,
      intake_date: caseData.intakeDate,
      description: caseData.description,
      created_at: new Date(),
      updated_at: new Date()
    }).returning('*');
    
    console.log(`Case created: ${createdCase.case_number} from call ${caseData.originatingCallId}`);
    
    // Store case creation event for real-time updates
    const updateData = {
      type: 'case_created',
      data: {
        caseId: createdCase.id,
        caseNumber: createdCase.case_number,
        originatingCallId: caseData.originatingCallId,
        practiceAreaId: caseData.practiceAreaId,
        estimatedValue: caseData.estimatedValue,
        status: createdCase.status
      },
      timestamp: new Date().toISOString()
    };
    
    await redis.lpush('realtime_updates', JSON.stringify(updateData));
    
    return createdCase;
    
  } catch (error) {
    console.error('Error creating case:', error);
    throw error;
  }
}

function generateCaseNumber() {
  const date = new Date();
  const year = date.getFullYear().toString().slice(-2);
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
  
  return `CASE-${year}${month}${day}-${random}`;
}

async function emitRealTimeUpdate(validatedEvent) {
  try {
    // Store event for WebSocket broadcasting
    const updateData = {
      type: 'intake_event',
      data: {
        callId: validatedEvent.callId,
        eventType: validatedEvent.eventType,
        eventTime: validatedEvent.eventTime.toISOString(),
        practiceAreaId: validatedEvent.practiceAreaId,
        caseTypeId: validatedEvent.caseTypeId,
        estimatedValue: validatedEvent.estimatedValue,
        status: getIntakeStatus(validatedEvent.eventType)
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

function getIntakeStatus(eventType) {
  switch (eventType) {
    case 'started': return 'in_progress';
    case 'qualified': return 'qualified';
    case 'disqualified': return 'disqualified';
    case 'completed': return 'completed';
    default: return 'unknown';
  }
}

async function getIntakeEventHistory(callId, limit = 50) {
  try {
    const events = await db('intake_events')
      .where({ call_id: callId })
      .orderBy('event_time', 'asc')
      .limit(limit);
    
    return events.map(event => ({
      id: event.id,
      callId: event.call_id,
      eventType: event.event_type,
      eventTime: event.event_time,
      clientId: event.client_id,
      practiceAreaId: event.practice_area_id,
      caseTypeId: event.case_type_id,
      estimatedValue: event.estimated_value,
      notes: event.notes,
      metadata: event.metadata ? JSON.parse(event.metadata) : {}
    }));
    
  } catch (error) {
    console.error('Error getting intake event history:', error);
    throw error;
  }
}

async function getIntakeStatistics(startDate, endDate) {
  try {
    const stats = await db('intake_events')
      .whereBetween('event_time', [startDate, endDate])
      .select(
        db.raw('COUNT(*) as total_events'),
        db.raw('COUNT(DISTINCT call_id) as unique_calls'),
        db.raw('COUNT(CASE WHEN event_type = \'started\' THEN 1 END) as intake_started'),
        db.raw('COUNT(CASE WHEN event_type = \'qualified\' THEN 1 END) as intake_qualified'),
        db.raw('COUNT(CASE WHEN event_type = \'disqualified\' THEN 1 END) as intake_disqualified'),
        db.raw('COUNT(CASE WHEN event_type = \'completed\' THEN 1 END) as intake_completed'),
        db.raw('SUM(COALESCE(estimated_value, 0)) as total_estimated_value'),
        db.raw('AVG(COALESCE(estimated_value, 0)) as avg_estimated_value')
      )
      .first();
    
    // Calculate conversion rates
    const totalStarted = stats.intake_started || 1;
    const qualificationRate = ((stats.intake_qualified || 0) / totalStarted) * 100;
    const completionRate = ((stats.intake_completed || 0) / totalStarted) * 100;
    const disqualificationRate = ((stats.intake_disqualified || 0) / totalStarted) * 100;
    
    return {
      totalEvents: parseInt(stats.total_events) || 0,
      uniqueCalls: parseInt(stats.unique_calls) || 0,
      intakeStarted: parseInt(stats.intake_started) || 0,
      intakeQualified: parseInt(stats.intake_qualified) || 0,
      intakeDisqualified: parseInt(stats.intake_disqualified) || 0,
      intakeCompleted: parseInt(stats.intake_completed) || 0,
      totalEstimatedValue: parseFloat(stats.total_estimated_value) || 0,
      averageEstimatedValue: parseFloat(stats.avg_estimated_value) || 0,
      rates: {
        qualification: Math.round(qualificationRate * 100) / 100,
        completion: Math.round(completionRate * 100) / 100,
        disqualification: Math.round(disqualificationRate * 100) / 100
      }
    };
    
  } catch (error) {
    console.error('Error getting intake statistics:', error);
    throw error;
  }
}

async function getIntakeByPracticeArea(startDate, endDate) {
  try {
    const practiceAreaStats = await db('intake_events')
      .join('practice_areas', 'intake_events.practice_area_id', 'practice_areas.id')
      .whereBetween('intake_events.event_time', [startDate, endDate])
      .whereNotNull('intake_events.practice_area_id')
      .select(
        'practice_areas.id as practice_area_id',
        'practice_areas.name as practice_area',
        db.raw('COUNT(DISTINCT intake_events.call_id) as unique_calls'),
        db.raw('COUNT(CASE WHEN intake_events.event_type = \'started\' THEN 1 END) as intake_started'),
        db.raw('COUNT(CASE WHEN intake_events.event_type = \'qualified\' THEN 1 END) as intake_qualified'),
        db.raw('COUNT(CASE WHEN intake_events.event_type = \'completed\' THEN 1 END) as intake_completed'),
        db.raw('SUM(COALESCE(intake_events.estimated_value, 0)) as total_estimated_value'),
        db.raw('AVG(COALESCE(intake_events.estimated_value, 0)) as avg_estimated_value')
      )
      .groupBy('practice_areas.id', 'practice_areas.name')
      .orderBy('total_estimated_value', 'desc');
    
    return practiceAreaStats.map(stat => {
      const totalStarted = stat.intake_started || 1;
      const qualificationRate = ((stat.intake_qualified || 0) / totalStarted) * 100;
      const completionRate = ((stat.intake_completed || 0) / totalStarted) * 100;
      
      return {
        practiceAreaId: stat.practice_area_id,
        practiceArea: stat.practice_area,
        uniqueCalls: parseInt(stat.unique_calls) || 0,
        intakeStarted: parseInt(stat.intake_started) || 0,
        intakeQualified: parseInt(stat.intake_qualified) || 0,
        intakeCompleted: parseInt(stat.intake_completed) || 0,
        totalEstimatedValue: parseFloat(stat.total_estimated_value) || 0,
        averageEstimatedValue: parseFloat(stat.avg_estimated_value) || 0,
        rates: {
          qualification: Math.round(qualificationRate * 100) / 100,
          completion: Math.round(completionRate * 100) / 100
        }
      };
    });
    
  } catch (error) {
    console.error('Error getting intake by practice area:', error);
    throw error;
  }
}

module.exports = {
  processIntakeEvent,
  getIntakeEventHistory,
  getIntakeStatistics,
  getIntakeByPracticeArea
};