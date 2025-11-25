import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import io from 'socket.io-client';
import { notification } from 'antd';

const WebSocketContext = createContext();

export const useWebSocket = () => {
  const context = useContext(WebSocketContext);
  if (!context) {
    throw new Error('useWebSocket must be used within a WebSocketProvider');
  }
  return context;
};

export const WebSocketProvider = ({ children }) => {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [realTimeData, setRealTimeData] = useState({
    activeCalls: [],
    metrics: {},
    alerts: [],
    updates: []
  });
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;

  useEffect(() => {
    const connectSocket = () => {
      const newSocket = io(process.env.REACT_APP_WS_URL || 'http://localhost:3000', {
        transports: ['websocket', 'polling'],
        timeout: 10000,
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        maxReconnectionAttempts: maxReconnectAttempts
      });

      newSocket.on('connect', () => {
        console.log('Connected to WebSocket server');
        setConnected(true);
        setSocket(newSocket);
        reconnectAttempts.current = 0;
        
        // Join dashboard room for real-time updates
        newSocket.emit('join_dashboard');
        newSocket.emit('join_analytics');
        
        notification.success({
          message: 'Connected',
          description: 'Real-time updates are now active',
          duration: 2,
          placement: 'bottomRight'
        });
      });

      newSocket.on('disconnect', (reason) => {
        console.log('Disconnected from WebSocket server:', reason);
        setConnected(false);
        
        if (reason === 'io server disconnect') {
          // Server initiated disconnect, need to reconnect manually
          newSocket.connect();
        }
      });

      newSocket.on('connect_error', (error) => {
        console.error('WebSocket connection error:', error);
        reconnectAttempts.current++;
        
        if (reconnectAttempts.current >= maxReconnectAttempts) {
          notification.error({
            message: 'Connection Failed',
            description: 'Unable to connect to real-time updates. Please refresh the page.',
            duration: 0,
            placement: 'bottomRight'
          });
        }
      });

      // Listen for real-time updates
      newSocket.on('real_time_updates', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          updates: [...prev.updates.slice(-50), data] // Keep last 50 updates
        }));
      });

      // Listen for call events
      newSocket.on('call_event', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          updates: [...prev.updates.slice(-50), data]
        }));
      });

      // Listen for intake events
      newSocket.on('intake_event', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          updates: [...prev.updates.slice(-50), data]
        }));
      });

      // Listen for routing events
      newSocket.on('routing_event', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          updates: [...prev.updates.slice(-50), data]
        }));
      });

      // Listen for case creation
      newSocket.on('case_created', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          updates: [...prev.updates.slice(-50), data]
        }));
        
        notification.success({
          message: 'New Case Created',
          description: `Case ${data.data.caseNumber} has been created`,
          duration: 3,
          placement: 'topRight'
        });
      });

      // Listen for critical alerts
      newSocket.on('critical_alerts', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          alerts: [...data.alerts, ...prev.alerts.slice(-20)] // Keep last 20 alerts
        }));
        
        data.alerts.forEach(alert => {
          if (alert.severity === 'critical') {
            notification.error({
              message: 'Critical Alert',
              description: alert.message,
              duration: 0,
              placement: 'topRight'
            });
          }
        });
      });

      // Listen for performance alerts
      newSocket.on('performance_alert', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          alerts: [data.data, ...prev.alerts.slice(-20)]
        }));
        
        notification.warning({
          message: 'Performance Alert',
          description: data.data.title,
          duration: 4,
          placement: 'topRight'
        });
      });

      // Listen for anomaly alerts
      newSocket.on('anomaly_alert', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          alerts: [data.data, ...prev.alerts.slice(-20)]
        }));
        
        notification.warning({
          message: 'Anomaly Detected',
          description: data.data.title,
          duration: 4,
          placement: 'topRight'
        });
      });

      // Listen for metrics updates
      newSocket.on('metrics_update', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          metrics: {
            ...prev.metrics,
            [data.subscription.metrics.join('_')]: data.data
          }
        }));
      });

      // Listen for live intelligence updates
      newSocket.on('live_intelligence', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          activeCalls: data.callStream?.activeCalls || [],
          metrics: {
            ...prev.metrics,
            live_intelligence: data
          }
        }));
      });

      // Listen for real-time metrics
      newSocket.on('real_time_metrics', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          metrics: {
            ...prev.metrics,
            real_time: data
          }
        }));
      });

      // Listen for predictive alerts
      newSocket.on('predictive_alerts', (data) => {
        setRealTimeData(prev => ({
          ...prev,
          alerts: [...data, ...prev.alerts.slice(-20)]
        }));
      });

      return newSocket;
    };

    const socketInstance = connectSocket();

    return () => {
      if (socketInstance) {
        socketInstance.disconnect();
      }
    };
  }, []);

  const subscribeToMetrics = (metrics, filters = {}) => {
    if (socket && connected) {
      socket.emit('subscribe_metrics', { metrics, filters });
    }
  };

  const unsubscribeFromMetrics = (metrics, filters = {}) => {
    if (socket && connected) {
      socket.emit('unsubscribe_metrics', { metrics, filters });
    }
  };

  const requestLiveIntelligence = (options = {}) => {
    if (socket && connected) {
      socket.emit('get_live_intelligence', { options });
    }
  };

  const requestRealTimeMetrics = (options = {}) => {
    if (socket && connected) {
      socket.emit('get_real_time_metrics', { options });
    }
  };

  const requestPredictiveAlerts = (filters = {}) => {
    if (socket && connected) {
      socket.emit('get_predictive_alerts', { filters });
    }
  };

  const requestAnalytics = (type, filters = {}) => {
    if (socket && connected) {
      socket.emit('get_analytics', { type, filters });
    }
  };

  const requestHistoricalData = (timeRange, metrics, granularity) => {
    if (socket && connected) {
      socket.emit('get_historical_data', { timeRange, metrics, granularity });
    }
  };

  const value = {
    socket,
    connected,
    realTimeData,
    subscribeToMetrics,
    unsubscribeFromMetrics,
    requestLiveIntelligence,
    requestRealTimeMetrics,
    requestPredictiveAlerts,
    requestAnalytics,
    requestHistoricalData
  };

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
};