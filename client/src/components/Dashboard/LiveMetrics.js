import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, Statistic, Progress, Space, Spin } from 'antd';
import { 
  PhoneOutlined, 
  UserOutlined, 
  DollarOutlined, 
  HeartOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;

const LiveMetrics = () => {
  const { 
    realTimeData, 
    requestRealTimeMetrics, 
    connected 
  } = useWebSocket();
  
  const [loading, setLoading] = useState(true);
  const [metricsHistory, setMetricsHistory] = useState([]);

  useEffect(() => {
    const loadLiveMetrics = () => {
      requestRealTimeMetrics({ 
        metrics: ['calls', 'conversions', 'utilization', 'revenue', 'sentiment'],
        refreshInterval: 5000 
      });
    };

    if (connected) {
      loadLiveMetrics();
      
      // Set up periodic refresh
      const interval = setInterval(loadLiveMetrics, 5000);
      
      return () => clearInterval(interval);
    } else {
      setLoading(false);
    }
  }, [requestRealTimeMetrics, connected]);

  // Update metrics history when new data arrives
  useEffect(() => {
    if (realTimeData.metrics?.real_time) {
      const currentMetrics = realTimeData.metrics.real_time;
      
      setMetricsHistory(prev => {
        const newEntry = {
          timestamp: moment().format('HH:mm:ss'),
          calls: currentMetrics.metrics?.calls?.volume?.total || 0,
          conversionRate: currentMetrics.metrics?.conversions?.conversionRates?.overall || 0,
          utilizationRate: currentMetrics.metrics?.utilization?.utilization?.rate || 0,
          averageChurnRisk: currentMetrics.metrics?.sentiment?.risk?.averageChurnRisk || 0
        };
        
        // Keep only last 20 entries
        return [...prev.slice(-19), newEntry];
      });
      
      setLoading(false);
    }
  }, [realTimeData.metrics]);

  // Mock data for demonstration
  useEffect(() => {
    if (!connected) {
      const mockData = Array.from({ length: 10 }, (_, i) => ({
        timestamp: moment().subtract((10 - i) * 2, 'minutes').format('HH:mm:ss'),
        calls: Math.floor(Math.random() * 50) + 100,
        conversionRate: Math.random() * 20 + 10,
        utilizationRate: Math.random() * 30 + 60,
        averageChurnRisk: Math.random() * 0.4 + 0.3
      }));
      
      setMetricsHistory(mockData);
      setLoading(false);
    }
  }, [connected]);

  const currentMetrics = realTimeData.metrics?.real_time?.metrics || {};

  const getMetricColor = (value, type) => {
    switch (type) {
      case 'conversion':
        return value > 15 ? '#52c41a' : value > 10 ? '#faad14' : '#ff4d4f';
      case 'utilization':
        return value > 85 ? '#ff4d4f' : value > 70 ? '#faad14' : '#52c41a';
      case 'churn':
        return value > 0.7 ? '#ff4d4f' : value > 0.5 ? '#faad14' : '#52c41a';
      default:
        return '#1890ff';
    }
  };

  if (loading) {
    return (
      <Card title="Live Metrics" loading={true}>
        <div style={{ height: 300 }} />
      </Card>
    );
  }

  return (
    <Card 
      title={
        <Space>
          <ClockCircleOutlined />
          <span>Live Metrics</span>
          <span className="real-time-indicator">LIVE</span>
        </Space>
      }
    >
      {/* Current Metrics */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Active Calls"
              value={currentMetrics.calls?.volume?.active || 0}
              prefix={<PhoneOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
            <div style={{ marginTop: 8 }}>
              <Progress
                percent={(currentMetrics.calls?.volume?.total || 0) / 2}
                size="small"
                strokeColor="#1890ff"
                showInfo={false}
              />
              <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                Total: {currentMetrics.calls?.volume?.total || 0}
              </div>
            </div>
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Conversion Rate"
              value={currentMetrics.conversions?.conversionRates?.overall || 0}
              precision={1}
              suffix="%"
              prefix={<DollarOutlined />}
              valueStyle={{ 
                color: getMetricColor(
                  currentMetrics.conversions?.conversionRates?.overall || 0, 
                  'conversion'
                ) 
              }}
            />
            <div style={{ marginTop: 8 }}>
              <Progress
                percent={currentMetrics.conversions?.conversionRates?.overall || 0}
                size="small"
                strokeColor={getMetricColor(
                  currentMetrics.conversions?.conversionRates?.overall || 0, 
                  'conversion'
                )}
                showInfo={false}
              />
              <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                Cases: {currentMetrics.conversions?.funnel?.casesCreated || 0}
              </div>
            </div>
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Utilization Rate"
              value={currentMetrics.utilization?.utilization?.rate || 0}
              precision={1}
              suffix="%"
              prefix={<UserOutlined />}
              valueStyle={{ 
                color: getMetricColor(
                  currentMetrics.utilization?.utilization?.rate || 0, 
                  'utilization'
                ) 
              }}
            />
            <div style={{ marginTop: 8 }}>
              <Progress
                percent={currentMetrics.utilization?.utilization?.rate || 0}
                size="small"
                strokeColor={getMetricColor(
                  currentMetrics.utilization?.utilization?.rate || 0, 
                  'utilization'
                )}
                showInfo={false}
              />
              <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                Busy: {currentMetrics.utilization?.attorneys?.currentlyBusy || 0}
              </div>
            </div>
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title="Avg Churn Risk"
              value={currentMetrics.sentiment?.risk?.averageChurnRisk || 0}
              precision={2}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ 
                color: getMetricColor(
                  currentMetrics.sentiment?.risk?.averageChurnRisk || 0, 
                  'churn'
                ) 
              }}
            />
            <div style={{ marginTop: 8 }}>
              <Progress
                percent={(currentMetrics.sentiment?.risk?.averageChurnRisk || 0) * 100}
                size="small"
                strokeColor={getMetricColor(
                  currentMetrics.sentiment?.risk?.averageChurnRisk || 0, 
                  'churn'
                )}
                showInfo={false}
              />
              <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                High Risk: {currentMetrics.sentiment?.analyses?.highRiskCalls || 0}
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* Metrics Trends */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card size="small" title="Call Volume & Conversion">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={metricsHistory}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="timestamp" />
                <YAxis />
                <Tooltip />
                <Line 
                  type="monotone" 
                  dataKey="calls" 
                  stroke="#1890ff" 
                  strokeWidth={2}
                  dot={false}
                  name="Calls"
                />
                <Line 
                  type="monotone" 
                  dataKey="conversionRate" 
                  stroke="#52c41a" 
                  strokeWidth={2}
                  dot={false}
                  name="Conversion %"
                />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>
        
        <Col xs={24} lg={12}>
          <Card size="small" title="Utilization & Churn Risk">
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={metricsHistory}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="timestamp" />
                <YAxis />
                <Tooltip />
                <Line 
                  type="monotone" 
                  dataKey="utilizationRate" 
                  stroke="#faad14" 
                  strokeWidth={2}
                  dot={false}
                  name="Utilization %"
                />
                <Line 
                  type="monotone" 
                  dataKey="averageChurnRisk" 
                  stroke="#ff4d4f" 
                  strokeWidth={2}
                  dot={false}
                  name="Churn Risk"
                />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>
      </Row>

      {/* Additional Metrics */}
      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Answer Rate"
              value={currentMetrics.calls?.rates?.answer || 0}
              precision={1}
              suffix="%"
              valueStyle={{ 
                color: (currentMetrics.calls?.rates?.answer || 0) > 80 ? '#52c41a' : '#ff4d4f' 
              }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Avg Duration"
              value={currentMetrics.calls?.duration?.average || 0}
              suffix="sec"
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic
              title="Sentiment"
              value={currentMetrics.sentiment?.sentiment?.averageScore || 0}
              precision={2}
              prefix={<HeartOutlined />}
              valueStyle={{ 
                color: (currentMetrics.sentiment?.sentiment?.averageScore || 0) > 0 ? '#52c41a' : '#ff4d4f' 
              }}
            />
          </Card>
        </Col>
      </Row>
    </Card>
  );
};

export default LiveMetrics;