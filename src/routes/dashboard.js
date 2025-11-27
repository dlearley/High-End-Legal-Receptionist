const express = require('express');
const ComplianceDashboard = require('../dashboard/complianceDashboard');
const { logger } = require('../utils/logger');

const router = express.Router();
let dashboard;

const initializeDashboard = async () => {
  if (!dashboard) {
    dashboard = new ComplianceDashboard();
  }
};

const ensureDashboard = async (req, res, next) => {
  try {
    await initializeDashboard();
    next();
  } catch (error) {
    logger.error('Failed to initialize dashboard:', error);
    res.status(500).json({
      error: 'Dashboard initialization failed',
      requestId: req.requestId
    });
  }
};

// GET /api/dashboard/compliance
router.get('/compliance', [ensureDashboard], async (req, res) => {
  try {
    const { timeframe = '30d' } = req.query;
    
    logger.info(`Compliance dashboard requested`, {
      requestId: req.requestId,
      timeframe
    });
    
    const dashboardData = await dashboard.getDashboardData(timeframe);
    
    res.json({
      success: true,
      data: dashboardData,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to generate compliance dashboard:', error);
    res.status(500).json({
      error: 'Failed to generate compliance dashboard',
      requestId: req.requestId
    });
  }
});

// GET /api/dashboard/compliance/export
router.get('/compliance/export', [ensureDashboard], async (req, res) => {
  try {
    const { format = 'json', timeframe = '30d' } = req.query;
    
    logger.info(`Compliance data export requested`, {
      requestId: req.requestId,
      format,
      timeframe
    });
    
    const exportData = await dashboard.exportComplianceData(format, timeframe);
    
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="compliance_report_${timeframe}.csv"`);
      res.send(exportData);
    } else {
      res.json({
        success: true,
        data: exportData,
        requestId: req.requestId
      });
    }
    
  } catch (error) {
    logger.error('Failed to export compliance data:', error);
    res.status(500).json({
      error: 'Failed to export compliance data',
      requestId: req.requestId
    });
  }
});

// GET /api/dashboard/alerts
router.get('/alerts', [ensureDashboard], async (req, res) => {
  try {
    const alerts = await dashboard.getActiveAlerts();
    
    res.json({
      success: true,
      data: alerts,
      requestId: req.requestId
    });
    
  } catch (error) {
    logger.error('Failed to get active alerts:', error);
    res.status(500).json({
      error: 'Failed to retrieve active alerts',
      requestId: req.requestId
    });
  }
});

module.exports = router;