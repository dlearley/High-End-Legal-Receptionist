import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import routingRouter from './api/routing';
import callerRouter from './api/caller';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// API Routes
app.use('/routing', routingRouter);
app.use('/caller', callerRouter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '1.0.0'
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'LuxeFront Legal Edition - Intelligent Attorney Routing and Caller Memory System',
    version: '1.0.0',
    status: 'System ready for attorney routing and caller memory management',
    endpoints: {
      health: '/health',
      routing: {
        suggestAttorney: 'POST /routing/suggest-attorney',
        statistics: 'GET /routing/statistics',
        availableAttorneys: 'GET /routing/attorneys/available'
      },
      caller: {
        getProfile: 'GET /caller/{callerId}',
        detectRepeat: 'POST /caller/detect',
        getVipClients: 'GET /caller/vip/list'
      }
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
});

// Global error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  
  res.status(err.status || 500).json({
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong',
    timestamp: new Date().toISOString()
  });
});

// Start server
async function startServer() {
  try {
    app.listen(PORT, () => {
      console.log(`🚀 LuxeFront Legal Edition server running on port ${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`⚡ Attorney routing performance target: <200ms`);
      console.log(`🎯 Transfer success rate target: >99%`);
      console.log(`🧠 Caller memory system: Active`);
      console.log(`📞 Call transfer with Whisper summaries: Ready`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  process.exit(0);
});

// Start the server
startServer().catch(console.error);