const express = require('express');
const router = express.Router();
const { processCallEvent } = require('../services/events/callEvents');
const { processIntakeEvent } = require('../services/events/intakeEvents');
const { processRoutingEvent } = require('../services/events/routingEvents');
const { analyzeSentiment } = require('../services/analytics/sentiment');

// POST /api/events/call
router.post('/call', async (req, res) => {
  try {
    const eventData = req.body;
    
    // Validate required fields
    const requiredFields = ['callId', 'eventType', 'phoneNumber', 'eventTime'];
    for (const field of requiredFields) {
      if (!eventData[field]) {
        return res.status(400).json({
          success: false,
          error: `Missing required field: ${field}`
        });
      }
    }

    const processedEvent = await processCallEvent(eventData);
    
    res.status(201).json({
      success: true,
      data: processedEvent,
      metadata: {
        processedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error processing call event:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process call event'
    });
  }
});

// POST /api/events/intake
router.post('/intake', async (req, res) => {
  try {
    const eventData = req.body;
    
    // Validate required fields
    const requiredFields = ['callId', 'eventType', 'eventTime'];
    for (const field of requiredFields) {
      if (!eventData[field]) {
        return res.status(400).json({
          success: false,
          error: `Missing required field: ${field}`
        });
      }
    }

    const processedEvent = await processIntakeEvent(eventData);
    
    res.status(201).json({
      success: true,
      data: processedEvent,
      metadata: {
        processedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error processing intake event:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process intake event'
    });
  }
});

// POST /api/events/routing
router.post('/routing', async (req, res) => {
  try {
    const eventData = req.body;
    
    // Validate required fields
    const requiredFields = ['callId', 'eventType', 'eventTime'];
    for (const field of requiredFields) {
      if (!eventData[field]) {
        return res.status(400).json({
          success: false,
          error: `Missing required field: ${field}`
        });
      }
    }

    const processedEvent = await processRoutingEvent(eventData);
    
    res.status(201).json({
      success: true,
      data: processedEvent,
      metadata: {
        processedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error processing routing event:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process routing event'
    });
  }
});

// POST /api/events/sentiment
router.post('/sentiment', async (req, res) => {
  try {
    const { callId, transcript, metadata = {} } = req.body;
    
    if (!callId || !transcript) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: callId, transcript'
      });
    }

    const sentimentResult = await analyzeSentiment(callId, transcript, metadata);
    
    res.status(201).json({
      success: true,
      data: sentimentResult,
      metadata: {
        processedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error analyzing sentiment:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to analyze sentiment'
    });
  }
});

// POST /api/events/batch
router.post('/batch', async (req, res) => {
  try {
    const { events } = req.body;
    
    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Events must be a non-empty array'
      });
    }

    const results = [];
    const errors = [];

    for (let i = 0; i < events.length; i++) {
      const event = events[i];
      try {
        let processedEvent;
        
        switch (event.type) {
          case 'call':
            processedEvent = await processCallEvent(event.data);
            break;
          case 'intake':
            processedEvent = await processIntakeEvent(event.data);
            break;
          case 'routing':
            processedEvent = await processRoutingEvent(event.data);
            break;
          default:
            throw new Error(`Unknown event type: ${event.type}`);
        }
        
        results.push({ index: i, success: true, data: processedEvent });
      } catch (error) {
        errors.push({ index: i, error: error.message });
      }
    }

    res.status(207).json({
      success: true,
      data: {
        processed: results.length,
        errors: errors.length,
        results,
        errors
      },
      metadata: {
        processedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error processing batch events:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process batch events'
    });
  }
});

module.exports = router;