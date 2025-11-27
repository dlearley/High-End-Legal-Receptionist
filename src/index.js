require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const fs = require('fs');

// Import routes
const intakeRoutes = require('./routes/intakeRoutes');

// Create Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Ensure required directories exist
const ensureDirectories = () => {
  const dirs = ['data', 'logs'];
  dirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
};

// Routes
app.use('/intake', intakeRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'LuxeFront Legal Edition - Intelligent Case Intake System',
    version: '1.0.0',
    endpoints: {
      'POST /intake/analyze': 'Analyze case intake',
      'GET /intake/:caseId': 'Get case analysis',
      'POST /intake/:caseId/summary': 'Generate case summary',
      'PUT /intake/:caseId/followup': 'Update with follow-up answers',
      'GET /intake/schema/:practiceArea': 'Get practice area schema',
      'GET /intake/health': 'Health check'
    },
    practiceAreas: ['PI', 'CRIMINAL_DEFENSE', 'FAMILY_LAW', 'CORPORATE', 'REAL_ESTATE']
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start server
const startServer = async () => {
  try {
    ensureDirectories();
    
    app.listen(PORT, () => {
      console.log(`
🚀 LuxeFront Legal Edition Server Started!
📍 Port: ${PORT}
🌍 Environment: ${process.env.NODE_ENV || 'development'}
📊 Practice Areas: PI, Criminal Defense, Family Law, Corporate, Real Estate

Available endpoints:
  POST /intake/analyze - Analyze case intake
  GET /intake/:caseId - Get case analysis  
  POST /intake/:caseId/summary - Generate case summary
  PUT /intake/:caseId/followup - Update with follow-up answers
  GET /intake/schema/:practiceArea - Get practice area schema
  GET /intake/health - Health check

Server ready for legal intake analysis! 🏛️
      `);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;