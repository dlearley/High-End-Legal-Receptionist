const { redis } = require('../database/connection');

let io = null;

function initializeWebSocket(socketIo) {
  io = socketIo;
  
  io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);
    
    // Join dashboard room for real-time updates
    socket.on('join_dashboard', () => {
      socket.join('dashboard');
      console.log(`Client ${socket.id} joined dashboard room`);
    });
    
    // Join analytics room for analytics updates
    socket.on('join_analytics', () => {
      socket.join('analytics');
      console.log(`Client ${socket.id} joined analytics room`);
    });
    
    // Handle subscription to specific metrics
    socket.on('subscribe_metrics', (data) => {
      const { metrics, filters } = data;
      
      // Create subscription key
      const subscriptionKey = `${socket.id}:${JSON.stringify(metrics)}:${JSON.stringify(filters)}`;
      
      // Store subscription
      redis.setex(`subscription:${subscriptionKey}`, 3600, JSON.stringify({
        socketId: socket.id,
        metrics,
        filters,
        subscribedAt: new Date().toISOString()
      }));
      
      socket.emit('subscribed', { metrics, filters });
      console.log(`Client ${socket.id} subscribed to metrics: ${metrics.join(', ')}`);
    });
    
    // Handle unsubscription
    socket.on('unsubscribe_metrics', (data) => {
      const { metrics, filters } = data;
      const subscriptionKey = `${socket.id}:${JSON.stringify(metrics)}:${JSON.stringify(filters)}`;
      
      redis.del(`subscription:${subscriptionKey}`);
      socket.emit('unsubscribed', { metrics, filters });
      console.log(`Client ${socket.id} unsubscribed from metrics: ${metrics.join(', ')}`);
    });
    
    // Handle request for historical data
    socket.on('get_historical_data', async (data) => {
      try {
        const { timeRange, metrics, granularity } = data;
        
        // Get historical data from database
        const historicalData = await getHistoricalData(timeRange, metrics, granularity);
        
        socket.emit('historical_data', {
          timeRange,
          metrics,
          granularity,
          data: historicalData,
          timestamp: new Date().toISOString()
        });
        
      } catch (error) {
        console.error('Error getting historical data:', error);
        socket.emit('error', { message: 'Failed to get historical data' });
      }
    });
    
    // Handle request for live intelligence
    socket.on('get_live_intelligence', async (data) => {
      try {
        const { options } = data;
        
        const { getLiveIntelligence } = require('./dashboard/liveIntelligence');
        const liveData = await getLiveIntelligence(options);
        
        socket.emit('live_intelligence', liveData);
        
      } catch (error) {
        console.error('Error getting live intelligence:', error);
        socket.emit('error', { message: 'Failed to get live intelligence' });
      }
    });
    
    // Handle request for real-time metrics
    socket.on('get_real_time_metrics', async (data) => {
      try {
        const { options } = data;
        
        const { getRealTimeMetrics } = require('./dashboard/realTimeMetrics');
        const metricsData = await getRealTimeMetrics(options);
        
        socket.emit('real_time_metrics', metricsData);
        
      } catch (error) {
        console.error('Error getting real-time metrics:', error);
        socket.emit('error', { message: 'Failed to get real-time metrics' });
      }
    });
    
    // Handle request for predictive alerts
    socket.on('get_predictive_alerts', async (data) => {
      try {
        const { filters } = data;
        
        const { getPredictiveAlerts } = require('./dashboard/predictiveAlerts');
        const alertsData = await getPredictiveAlerts(filters);
        
        socket.emit('predictive_alerts', alertsData);
        
      } catch (error) {
        console.error('Error getting predictive alerts:', error);
        socket.emit('error', { message: 'Failed to get predictive alerts' });
      }
    });
    
    // Handle request for analytics data
    socket.on('get_analytics', async (data) => {
      try {
        const { type, filters } = data;
        
        let analyticsData;
        switch (type) {
          case 'conversion_funnel':
            const { getConversionFunnel } = require('./analytics/conversion');
            analyticsData = await getConversionFunnel(filters);
            break;
            
          case 'profitability_heatmap':
            const { getProfitabilityHeatmap } = require('./analytics/profitability');
            analyticsData = await getProfitabilityHeatmap(filters);
            break;
            
          case 'attorney_utilization':
            const { getAttorneyUtilization } = require('./analytics/utilization');
            analyticsData = await getAttorneyUtilization(filters);
            break;
            
          case 'churn_risk':
            const { getChurnRiskAnalysis } = require('./analytics/churn');
            analyticsData = await getChurnRiskAnalysis(filters);
            break;
            
          default:
            throw new Error(`Unknown analytics type: ${type}`);
        }
        
        socket.emit('analytics_data', {
          type,
          filters,
          data: analyticsData,
          timestamp: new Date().toISOString()
        });
        
      } catch (error) {
        console.error('Error getting analytics data:', error);
        socket.emit('error', { message: 'Failed to get analytics data' });
      }
    });
    
    // Handle client disconnect
    socket.on('disconnect', () => {
      console.log(`Client disconnected: ${socket.id}`);
      
      // Clean up subscriptions
      redis.keys(`subscription:${socket.id}:*`).then(keys => {
        if (keys.length > 0) {
          redis.del(...keys);
        }
      });
    });
    
    // Send initial connection confirmation
    socket.emit('connected', {
      message: 'Connected to LuxeFront Legal Analytics WebSocket',
      timestamp: new Date().toISOString(),
      socketId: socket.id
    });
  });
  
  // Start broadcasting real-time updates
  startRealTimeBroadcasting();
}

async function startRealTimeBroadcasting() {
  console.log('Starting real-time broadcasting...');
  
  // Broadcast real-time updates every 2 seconds
  setInterval(async () => {
    try {
      // Get latest updates from Redis
      const updates = await redis.lrange('realtime_updates', 0, -1);
      
      if (updates.length > 0) {
        const updateData = updates.map(update => JSON.parse(update));
        
        // Broadcast to dashboard room
        io.to('dashboard').emit('real_time_updates', {
          updates: updateData,
          timestamp: new Date().toISOString()
        });
        
        // Clear processed updates
        await redis.del('realtime_updates');
      }
      
    } catch (error) {
      console.error('Error broadcasting real-time updates:', error);
    }
  }, 2000);
  
  // Broadcast metrics updates every 5 seconds
  setInterval(async () => {
    try {
      // Get active subscriptions
      const subscriptionKeys = await redis.keys('subscription:*');
      
      for (const key of subscriptionKeys) {
        const subscriptionData = await redis.get(key);
        if (subscriptionData) {
          const subscription = JSON.parse(subscriptionData);
          
          // Get metrics for this subscription
          const { getRealTimeMetrics } = require('./dashboard/realTimeMetrics');
          const metricsData = await getRealTimeMetrics({
            metrics: subscription.metrics,
            refreshInterval: 5000
          });
          
          // Send to specific client
          io.to(subscription.socketId).emit('metrics_update', {
            subscription: {
              metrics: subscription.metrics,
              filters: subscription.filters
            },
            data: metricsData,
            timestamp: new Date().toISOString()
          });
        }
      }
      
    } catch (error) {
      console.error('Error broadcasting metrics updates:', error);
    }
  }, 5000);
  
  // Broadcast alerts every 10 seconds
  setInterval(async () => {
    try {
      // Get critical alerts from Redis
      const alertKeys = await redis.keys('churn_alert:*');
      const criticalAlerts = [];
      
      for (const key of alertKeys) {
        const alertData = await redis.get(key);
        if (alertData) {
          const alert = JSON.parse(alertData);
          if (alert.churn_risk >= 0.9) {
            criticalAlerts.push({
              id: key.replace('churn_alert:', ''),
              ...alert,
              type: 'churn_risk',
              severity: 'critical'
            });
          }
        }
      }
      
      if (criticalAlerts.length > 0) {
        io.to('dashboard').emit('critical_alerts', {
          alerts: criticalAlerts,
          timestamp: new Date().toISOString()
        });
      }
      
    } catch (error) {
      console.error('Error broadcasting alerts:', error);
    }
  }, 10000);
}

async function getHistoricalData(timeRange, metrics, granularity) {
  // This would implement historical data retrieval
  // For now, return placeholder data
  const dataPoints = [];
  const now = new Date();
  const interval = getIntervalMs(granularity);
  const points = getTimePoints(timeRange, granularity);
  
  for (const point of points) {
    const dataPoint = {
      timestamp: point,
      metrics: {}
    };
    
    for (const metric of metrics) {
      dataPoint.metrics[metric] = Math.random() * 100; // Placeholder
    }
    
    dataPoints.push(dataPoint);
  }
  
  return dataPoints;
}

function getIntervalMs(granularity) {
  switch (granularity) {
    case 'minute': return 60 * 1000;
    case 'hour': return 60 * 60 * 1000;
    case 'day': return 24 * 60 * 60 * 1000;
    case 'week': return 7 * 24 * 60 * 60 * 1000;
    default: return 60 * 60 * 1000;
  }
}

function getTimePoints(timeRange, granularity) {
  const points = [];
  const now = new Date();
  const interval = getIntervalMs(granularity);
  
  let pointCount;
  switch (timeRange) {
    case '1h': pointCount = 60; break;
    case '6h': pointCount = 6 * 60; break;
    case '24h': pointCount = 24 * 60; break;
    case '7d': pointCount = 7 * 24; break;
    case '30d': pointCount = 30 * 24; break;
    default: pointCount = 24;
  }
  
  for (let i = pointCount; i >= 0; i--) {
    points.push(new Date(now.getTime() - i * interval));
  }
  
  return points;
}

// Utility functions for broadcasting specific events
async function broadcastCallEvent(eventData) {
  if (io) {
    io.to('dashboard').emit('call_event', {
      type: 'call_event',
      data: eventData,
      timestamp: new Date().toISOString()
    });
  }
}

async function broadcastIntakeEvent(eventData) {
  if (io) {
    io.to('dashboard').emit('intake_event', {
      type: 'intake_event',
      data: eventData,
      timestamp: new Date().toISOString()
    });
  }
}

async function broadcastRoutingEvent(eventData) {
  if (io) {
    io.to('dashboard').emit('routing_event', {
      type: 'routing_event',
      data: eventData,
      timestamp: new Date().toISOString()
    });
  }
}

async function broadcastCaseCreated(caseData) {
  if (io) {
    io.to('dashboard').emit('case_created', {
      type: 'case_created',
      data: caseData,
      timestamp: new Date().toISOString()
    });
  }
}

async function broadcastAlert(alertData) {
  if (io) {
    io.to('dashboard').emit('alert', {
      type: 'alert',
      data: alertData,
      timestamp: new Date().toISOString()
    });
  }
}

module.exports = {
  initializeWebSocket,
  broadcastCallEvent,
  broadcastIntakeEvent,
  broadcastRoutingEvent,
  broadcastCaseCreated,
  broadcastAlert
};