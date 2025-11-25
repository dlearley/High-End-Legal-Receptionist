const express = require('express');
const router = express.Router();
const { getLiveIntelligence } = require('../services/dashboard/liveIntelligence');
const { getRealTimeMetrics } = require('../services/dashboard/realTimeMetrics');
const { getPredictiveAlerts } = require('../services/dashboard/predictiveAlerts');

// GET /api/dashboard/live-intelligence
router.get('/live-intelligence', async (req, res) => {
  try {
    const { includeHistorical = false, timeWindow = 60 } = req.query;

    const options = {
      includeHistorical: includeHistorical === 'true',
      timeWindow: parseInt(timeWindow) // minutes
    };

    const liveData = await getLiveIntelligence(options);
    res.json({
      success: true,
      data: liveData,
      metadata: {
        latency: Date.now(),
        options,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching live intelligence:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch live intelligence data'
    });
  }
});

// GET /api/dashboard/real-time-metrics
router.get('/real-time-metrics', async (req, res) => {
  try {
    const { metrics = 'all', refreshInterval = 5000 } = req.query;

    const options = {
      metrics: metrics === 'all' ? 
        ['calls', 'conversions', 'utilization', 'revenue', 'sentiment'] : 
        metrics.split(','),
      refreshInterval: parseInt(refreshInterval)
    };

    const realTimeData = await getRealTimeMetrics(options);
    res.json({
      success: true,
      data: realTimeData,
      metadata: {
        nextRefresh: Date.now() + options.refreshInterval,
        options,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching real-time metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch real-time metrics'
    });
  }
});

// GET /api/dashboard/predictive-alerts
router.get('/predictive-alerts', async (req, res) => {
  try {
    const { 
      alertType = 'all', 
      severity = 'medium',
      timeHorizon = 60 // minutes
    } = req.query;

    const filters = {
      alertType: alertType === 'all' ? 
        ['staffing', 'churn', 'capacity', 'conversion'] : 
        [alertType],
      severity,
      timeHorizon: parseInt(timeHorizon)
    };

    const alerts = await getPredictiveAlerts(filters);
    res.json({
      success: true,
      data: alerts,
      metadata: {
        filters,
        totalAlerts: alerts.length,
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching predictive alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch predictive alerts'
    });
  }
});

// GET /api/dashboard/performance-heatmaps
router.get('/performance-heatmaps', async (req, res) => {
  try {
    const { 
      heatmapType = 'practice_area',
      timeRange = '24h',
      granularity = 'hourly'
    } = req.query;

    const options = {
      heatmapType,
      timeRange,
      granularity
    };

    // This would integrate with the analytics services
    const { getProfitabilityHeatmap } = require('../services/analytics/profitability');
    const { getAttorneyUtilization } = require('../services/analytics/utilization');

    let heatmapData = {};
    
    switch (heatmapType) {
      case 'practice_area':
        heatmapData = await getProfitabilityHeatmap({
          startDate: new Date(Date.now() - getTimeRangeMs(timeRange)),
          endDate: new Date()
        });
        break;
      case 'attorney_utilization':
        heatmapData = await getAttorneyUtilization({
          startDate: new Date(Date.now() - getTimeRangeMs(timeRange)),
          endDate: new Date(),
          metric: 'utilization'
        });
        break;
      default:
        throw new Error(`Unknown heatmap type: ${heatmapType}`);
    }

    res.json({
      success: true,
      data: {
        type: heatmapType,
        heatmap: heatmapData,
        options
      },
      metadata: {
        timestamp: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching performance heatmaps:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch performance heatmaps'
    });
  }
});

function getTimeRangeMs(range) {
  const ranges = {
    '1h': 60 * 60 * 1000,
    '6h': 6 * 60 * 60 * 1000,
    '24h': 24 * 60 * 60 * 1000,
    '7d': 7 * 24 * 60 * 60 * 1000,
    '30d': 30 * 24 * 60 * 60 * 1000
  };
  return ranges[range] || ranges['24h'];
}

module.exports = router;