const express = require('express');
const router = express.Router();
const { getConversionFunnel } = require('../services/analytics/conversion');
const { getProfitabilityHeatmap } = require('../services/analytics/profitability');
const { getAttorneyUtilization } = require('../services/analytics/utilization');
const { getChurnRiskAnalysis } = require('../services/analytics/churn');

// GET /api/analytics/conversion-funnel
router.get('/conversion-funnel', async (req, res) => {
  try {
    const { 
      startDate, 
      endDate, 
      practiceAreaId, 
      attorneyId, 
      granularity = 'daily' 
    } = req.query;

    const filters = {
      startDate: startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: endDate ? new Date(endDate) : new Date(),
      practiceAreaId,
      attorneyId,
      granularity
    };

    const conversionData = await getConversionFunnel(filters);
    res.json({
      success: true,
      data: conversionData,
      metadata: {
        filters,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching conversion funnel:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch conversion funnel data'
    });
  }
});

// GET /api/analytics/profitability-heatmap
router.get('/profitability-heatmap', async (req, res) => {
  try {
    const { 
      startDate, 
      endDate, 
      practiceAreaId,
      includeProjected = false 
    } = req.query;

    const filters = {
      startDate: startDate ? new Date(startDate) : new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
      endDate: endDate ? new Date(endDate) : new Date(),
      practiceAreaId,
      includeProjected: includeProjected === 'true'
    };

    const profitabilityData = await getProfitabilityHeatmap(filters);
    res.json({
      success: true,
      data: profitabilityData,
      metadata: {
        filters,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching profitability heatmap:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch profitability heatmap data'
    });
  }
});

// GET /api/analytics/attorney-utilization
router.get('/attorney-utilization', async (req, res) => {
  try {
    const { 
      startDate, 
      endDate, 
      practiceAreaId,
      attorneyId,
      metric = 'all' 
    } = req.query;

    const filters = {
      startDate: startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      endDate: endDate ? new Date(endDate) : new Date(),
      practiceAreaId,
      attorneyId,
      metric
    };

    const utilizationData = await getAttorneyUtilization(filters);
    res.json({
      success: true,
      data: utilizationData,
      metadata: {
        filters,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching attorney utilization:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch attorney utilization data'
    });
  }
});

// GET /api/analytics/churn-risk
router.get('/churn-risk', async (req, res) => {
  try {
    const { 
      riskThreshold = 0.7,
      includeActiveCalls = false,
      limit = 50 
    } = req.query;

    const filters = {
      riskThreshold: parseFloat(riskThreshold),
      includeActiveCalls: includeActiveCalls === 'true',
      limit: parseInt(limit)
    };

    const churnRiskData = await getChurnRiskAnalysis(filters);
    res.json({
      success: true,
      data: churnRiskData,
      metadata: {
        filters,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching churn risk analysis:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch churn risk analysis'
    });
  }
});

// GET /api/analytics/performance-summary
router.get('/performance-summary', async (req, res) => {
  try {
    const { 
      startDate, 
      endDate,
      practiceAreaId 
    } = req.query;

    const filters = {
      startDate: startDate ? new Date(startDate) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      endDate: endDate ? new Date(endDate) : new Date(),
      practiceAreaId
    };

    // Get all analytics data in parallel
    const [conversionData, profitabilityData, utilizationData, churnData] = await Promise.all([
      getConversionFunnel({ ...filters, granularity: 'daily' }),
      getProfitabilityHeatmap(filters),
      getAttorneyUtilization({ ...filters, metric: 'all' }),
      getChurnRiskAnalysis({ riskThreshold: 0.5, limit: 10 })
    ]);

    const summary = {
      conversion: {
        overallRate: conversionData.overallConversionRate,
        trend: conversionData.trend,
        topPerformingAreas: conversionData.byPracticeArea
          .sort((a, b) => b.conversionRate - a.conversionRate)
          .slice(0, 3)
      },
      profitability: {
        totalRevenue: profitabilityData.totalRevenue,
        profitMargin: profitabilityData.averageProfitMargin,
        topPerformingAreas: profitabilityData.practiceAreas
          .sort((a, b) => b.profitability - a.profitability)
          .slice(0, 3)
      },
      utilization: {
        averageRate: utilizationData.averageUtilizationRate,
        staffingEfficiency: utilizationData.staffingEfficiency,
        topPerformers: utilizationData.attorneys
          .sort((a, b) => b.utilizationRate - a.utilizationRate)
          .slice(0, 3)
      },
      risk: {
        highRiskCalls: churnData.highRiskCount,
        averageRiskScore: churnData.averageRiskScore,
        criticalAlerts: churnData.criticalAlerts
      }
    };

    res.json({
      success: true,
      data: summary,
      metadata: {
        filters,
        generatedAt: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching performance summary:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch performance summary'
    });
  }
});

module.exports = router;