const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
require('dotenv').config();

const analyticsRoutes = require('./routes/analytics');
const dashboardRoutes = require('./routes/dashboard');
const eventsRoutes = require('./routes/events');
const { initializeWebSocket } = require('./services/websocket');
const { initializeDatabase } = require('./database/connection');
const { startAnalyticsEngine } = require('./services/analyticsEngine');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Middleware
app.use(helmet());
app.use(cors());
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/analytics', analyticsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/events', eventsRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// Initialize WebSocket
initializeWebSocket(io);

// Initialize services
async function initializeServices() {
  try {
    await initializeDatabase();
    console.log('Database initialized successfully');
    
    startAnalyticsEngine(io);
    console.log('Analytics engine started');
  } catch (error) {
    console.error('Failed to initialize services:', error);
    process.exit(1);
  }
}

const PORT = process.env.PORT || 3000;

server.listen(PORT, async () => {
  console.log(`LuxeFront Legal Analytics Server running on port ${PORT}`);
  await initializeServices();
});

module.exports = { app, server, io };