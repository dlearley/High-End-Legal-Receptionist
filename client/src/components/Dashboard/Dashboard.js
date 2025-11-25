import React, { useState, useEffect } from 'react';
import { Row, Col, Card, Statistic, Typography, Space, Alert, Spin } from 'antd';
import { 
  PhoneOutlined, 
  UserOutlined, 
  DollarOutlined, 
  ExclamationCircleOutlined,
  TrendingUpOutlined,
  TeamOutlined
} from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';
import ConversionFunnel from './ConversionFunnel';
import ProfitabilityHeatmap from './ProfitabilityHeatmap';
import AttorneyUtilization from './AttorneyUtilization';
import RecentAlerts from './RecentAlerts';
import LiveMetrics from './LiveMetrics';
import PerformanceCharts from './PerformanceCharts';

const { Title } = Typography;

const Dashboard = () => {
  const { 
    connected, 
    realTimeData, 
    requestLiveIntelligence,
    requestRealTimeMetrics,
    requestPredictiveAlerts 
  } = useWebSocket();
  
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState({
    summary: {},
    metrics: {},
    alerts: []
  });

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        setLoading(true);
        
        // Request initial data
        requestLiveIntelligence({ includeHistorical: false, timeWindow: 60 });
        requestRealTimeMetrics({ 
          metrics: ['calls', 'conversions', 'utilization', 'revenue', 'sentiment'],
          refreshInterval: 5000 
        });
        requestPredictiveAlerts({ 
          alertType: 'all', 
          severity: 'medium',
          timeHorizon: 60 
        });
        
        setLoading(false);
      } catch (error) {
        console.error('Error loading dashboard data:', error);
        setLoading(false);
      }
    };

    loadDashboardData();
    
    // Set up periodic refresh
    const interval = setInterval(() => {
      requestLiveIntelligence({ includeHistorical: false, timeWindow: 60 });
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, [requestLiveIntelligence, requestRealTimeMetrics, requestPredictiveAlerts]);

  // Update dashboard data when real-time data changes
  useEffect(() => {
    if (realTimeData.metrics?.live_intelligence) {
      setDashboardData(prev => ({
        ...prev,
        summary: realTimeData.metrics.live_intelligence.summary || {},
        metrics: realTimeData.metrics.live_intelligence.callStream?.metrics || {}
      }));
    }
  }, [realTimeData.metrics]);

  if (loading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '60vh' 
      }}>
        <Spin size="large" />
      </div>
    );
  }

  const criticalAlerts = realTimeData.alerts?.filter(alert => 
    alert.severity === 'critical'
  ) || [];

  return (
    <div style={{ marginLeft: 250 }}>
      {/* Connection Status */}
      {!connected && (
        <Alert
          message="Connection Lost"
          description="Real-time updates are currently unavailable. Some data may be stale."
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {/* Critical Alerts */}
      {criticalAlerts.length > 0 && (
        <Alert
          message={`${criticalAlerts.length} Critical Alert${criticalAlerts.length > 1 ? 's' : ''} Active`}
          description="Immediate attention required. Check alerts section for details."
          type="error"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {/* Key Metrics */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Active Calls"
              value={dashboardData.metrics.total || 0}
              prefix={<PhoneOutlined />}
              valueStyle={{ color: '#1890ff' }}
              suffix={
                <span className="real-time-indicator">LIVE</span>
              }
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Conversion Rate"
              value={dashboardData.summary.conversionRate || 0}
              precision={1}
              suffix="%"
              prefix={<TrendingUpOutlined />}
              valueStyle={{ 
                color: (dashboardData.summary.conversionRate || 0) > 15 ? '#52c41a' : '#faad14' 
              }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Attorney Utilization"
              value={dashboardData.summary.utilizationRate || 0}
              precision={1}
              suffix="%"
              prefix={<TeamOutlined />}
              valueStyle={{ 
                color: (dashboardData.summary.utilizationRate || 0) > 80 ? '#ff4d4f' : '#1890ff' 
              }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Avg Churn Risk"
              value={dashboardData.summary.averageChurnRisk || 0}
              precision={2}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ 
                color: (dashboardData.summary.averageChurnRisk || 0) > 0.7 ? '#ff4d4f' : '#52c41a' 
              }}
            />
          </Card>
        </Col>
      </Row>

      {/* Main Dashboard Content */}
      <Row gutter={[16, 16]}>
        {/* Conversion Funnel */}
        <Col xs={24} lg={12}>
          <ConversionFunnel />
        </Col>
        
        {/* Profitability Heatmap */}
        <Col xs={24} lg={12}>
          <ProfitabilityHeatmap />
        </Col>
        
        {/* Attorney Utilization */}
        <Col xs={24} lg={12}>
          <AttorneyUtilization />
        </Col>
        
        {/* Recent Alerts */}
        <Col xs={24} lg={12}>
          <RecentAlerts alerts={realTimeData.alerts} />
        </Col>
        
        {/* Live Metrics */}
        <Col xs={24}>
          <LiveMetrics />
        </Col>
        
        {/* Performance Charts */}
        <Col xs={24}>
          <PerformanceCharts />
        </Col>
      </Row>
    </div>
  );
};

export default Dashboard;