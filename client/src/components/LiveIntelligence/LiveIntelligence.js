import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, Statistic, Table, Tag, Space, Spin, Alert } from 'antd';
import { 
  RadarChartOutlined, 
  PhoneOutlined, 
  UserOutlined, 
  ExclamationCircleOutlined,
  ClockCircleOutlined
} from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;

const LiveIntelligence = () => {
  const { 
    requestLiveIntelligence, 
    realTimeData, 
    connected 
  } = useWebSocket();
  
  const [loading, setLoading] = useState(true);
  const [intelligenceData, setIntelligenceData] = useState(null);

  useEffect(() => {
    const loadLiveIntelligence = () => {
      requestLiveIntelligence({ 
        includeHistorical: false, 
        timeWindow: 60 
      });
    };

    if (connected) {
      loadLiveIntelligence();
      
      // Set up periodic refresh
      const interval = setInterval(loadLiveIntelligence, 10000); // Refresh every 10 seconds
      
      return () => clearInterval(interval);
    } else {
      // Mock data for demonstration
      setIntelligenceData({
        timestamp: new Date().toISOString(),
        callStream: {
          activeCalls: [
            {
              callId: 'call_001',
              phoneNumber: '+1-555-0123',
              startTime: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
              duration: 300,
              status: 'active',
              intakeStatus: 'qualified',
              practiceArea: 'Personal Injury',
              assignedAttorney: 'Sarah Johnson',
              risk: {
                churnRisk: 0.85,
                sentiment: 'negative'
              }
            },
            {
              callId: 'call_002',
              phoneNumber: '+1-555-0124',
              startTime: new Date(Date.now() - 8 * 60 * 1000).toISOString(),
              duration: 480,
              status: 'active',
              intakeStatus: 'in_progress',
              practiceArea: 'Family Law',
              assignedAttorney: null,
              risk: {
                churnRisk: 0.45,
                sentiment: 'neutral'
              }
            },
            {
              callId: 'call_003',
              phoneNumber: '+1-555-0125',
              startTime: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
              duration: 720,
              status: 'active',
              intakeStatus: 'completed',
              practiceArea: 'Business Law',
              assignedAttorney: 'Jennifer Taylor',
              risk: {
                churnRisk: 0.25,
                sentiment: 'positive'
              }
            }
          ],
          metrics: {
            total: 156,
            incoming: 89,
            answered: 76,
            transferred: 12,
            completed: 45,
            abandoned: 13,
            averageDuration: 285,
            rates: {
              answer: 85.4,
              abandonment: 14.6,
              transfer: 13.5
            }
          }
        },
        summary: {
          activeCalls: 3,
          callVolume: 156,
          conversionRate: 18.5,
          utilizationRate: 78.2,
          averageChurnRisk: 0.52,
          criticalAlerts: 1,
          status: 'warning'
        }
      });
      setLoading(false);
    }
  }, [requestLiveIntelligence, connected]);

  // Update intelligence data when real-time data changes
  useEffect(() => {
    if (realTimeData.metrics?.live_intelligence) {
      setIntelligenceData(realTimeData.metrics.live_intelligence);
      setLoading(false);
    }
  }, [realTimeData.metrics]);

  const activeCallsColumns = [
    {
      title: 'Call ID',
      dataIndex: 'callId',
      key: 'callId',
      width: 120,
    },
    {
      title: 'Phone',
      dataIndex: 'phoneNumber',
      key: 'phoneNumber',
      width: 140,
    },
    {
      title: 'Duration',
      key: 'duration',
      width: 100,
      render: (_, record) => (
        <span>{Math.floor(record.duration / 60)}m {record.duration % 60}s</span>
      ),
    },
    {
      title: 'Practice Area',
      dataIndex: 'practiceArea',
      key: 'practiceArea',
      width: 140,
    },
    {
      title: 'Attorney',
      dataIndex: 'assignedAttorney',
      key: 'assignedAttorney',
      width: 140,
      render: (attorney) => attorney || 'Unassigned',
    },
    {
      title: 'Status',
      key: 'status',
      width: 120,
      render: (_, record) => (
        <Space direction="vertical" size="small">
          <Tag color={record.status === 'active' ? 'green' : 'default'}>
            {record.status}
          </Tag>
          <Tag color="blue" size="small">
            {record.intakeStatus}
          </Tag>
        </Space>
      ),
    },
    {
      title: 'Risk',
      key: 'risk',
      width: 120,
      render: (_, record) => (
        <Space direction="vertical" size="small">
          <Tag 
            color={record.risk.churnRisk > 0.8 ? 'red' : 
                   record.risk.churnRisk > 0.6 ? 'orange' : 'green'}
          >
            {(record.risk.churnRisk * 100).toFixed(1)}% risk
          </Tag>
          <Tag color={record.risk.sentiment === 'positive' ? 'green' : 
                     record.risk.sentiment === 'negative' ? 'red' : 'blue'}
            size="small"
          >
            {record.risk.sentiment}
          </Tag>
        </Space>
      ),
    },
  ];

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

  if (!intelligenceData) {
    return (
      <div style={{ marginLeft: 250, padding: 24 }}>
        <Alert
          message="No Intelligence Data Available"
          description="Unable to load live intelligence data. Please check your connection."
          type="warning"
          showIcon
        />
      </div>
    );
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'healthy': return '#52c41a';
      case 'warning': return '#faad14';
      case 'critical': return '#ff4d4f';
      default: return '#d9d9d9';
    }
  };

  return (
    <div style={{ marginLeft: 250, padding: 24 }}>
      <Title level={2} style={{ marginBottom: 24 }}>
        <RadarChartOutlined /> Live Intelligence Center
      </Title>

      {/* Connection Status */}
      {!connected && (
        <Alert
          message="Connection Lost"
          description="Real-time intelligence is currently unavailable. Data may be stale."
          type="error"
          showIcon
          style={{ marginBottom: 24 }}
        />
      )}

      {/* System Status */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="System Status"
              value={intelligenceData.summary?.status || 'unknown'}
              valueStyle={{ 
                color: getStatusColor(intelligenceData.summary?.status),
                textTransform: 'capitalize'
              }}
              prefix={
                <div 
                  className="status-indicator" 
                  style={{ 
                    backgroundColor: getStatusColor(intelligenceData.summary?.status) 
                  }} 
                />
              }
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Active Calls"
              value={intelligenceData.summary?.activeCalls || 0}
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
              title="Call Volume"
              value={intelligenceData.summary?.callVolume || 0}
              prefix={<PhoneOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={12} md={6}>
          <Card>
            <Statistic
              title="Critical Alerts"
              value={intelligenceData.summary?.criticalAlerts || 0}
              prefix={<ExclamationCircleOutlined />}
              valueStyle={{ 
                color: (intelligenceData.summary?.criticalAlerts || 0) > 0 ? '#ff4d4f' : '#52c41a' 
              }}
            />
          </Card>
        </Col>
      </Row>

      {/* Call Metrics */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Conversion Rate"
              value={intelligenceData.summary?.conversionRate || 0}
              precision={1}
              suffix="%"
              valueStyle={{ 
                color: (intelligenceData.summary?.conversionRate || 0) > 15 ? '#52c41a' : '#faad14' 
              }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Utilization Rate"
              value={intelligenceData.summary?.utilizationRate || 0}
              precision={1}
              suffix="%"
              valueStyle={{ 
                color: (intelligenceData.summary?.utilizationRate || 0) > 80 ? '#ff4d4f' : '#1890ff' 
              }}
            />
          </Card>
        </Col>
        
        <Col xs={24} sm={8}>
          <Card>
            <Statistic
              title="Avg Churn Risk"
              value={intelligenceData.summary?.averageChurnRisk || 0}
              precision={2}
              valueStyle={{ 
                color: (intelligenceData.summary?.averageChurnRisk || 0) > 0.7 ? '#ff4d4f' : '#52c41a' 
              }}
            />
          </Card>
        </Col>
      </Row>

      {/* Active Calls Table */}
      <Card 
        title={
          <Space>
            <PhoneOutlined />
            <span>Active Calls</span>
            <span className="real-time-indicator">
              {intelligenceData.callStream?.activeCalls?.length || 0} live
            </span>
          </Space>
        }
        style={{ marginBottom: 24 }}
      >
        <Table
          columns={activeCallsColumns}
          dataSource={intelligenceData.callStream?.activeCalls || []}
          rowKey="callId"
          pagination={false}
          size="small"
          scroll={{ x: 800 }}
        />
      </Card>

      {/* Last Updated */}
      <div style={{ textAlign: 'center', color: '#666', fontSize: 12 }}>
        Last updated: {intelligenceData.timestamp ? 
          moment(intelligenceData.timestamp).format('YYYY-MM-DD HH:mm:ss') : 
          'Unknown'
        }
      </div>
    </div>
  );
};

export default LiveIntelligence;