import React, { useState, useEffect } from 'react';
import { Card, Typography, Progress, Space, Spin, Empty } from 'antd';
import { FunnelPlotOutlined } from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';

const { Title } = Typography;

const ConversionFunnel = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [conversionData, setConversionData] = useState(null);

  useEffect(() => {
    const loadConversionData = () => {
      requestAnalytics('conversion_funnel', {
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
        endDate: new Date(),
        granularity: 'hourly'
      });
    };

    if (connected) {
      loadConversionData();
      
      // Set up listener for conversion data
      const handleAnalyticsData = (data) => {
        if (data.type === 'conversion_funnel') {
          setConversionData(data.data);
          setLoading(false);
        }
      };

      // Listen for analytics data updates
      const socket = window.socket; // This would come from WebSocket context
      if (socket) {
        socket.on('analytics_data', handleAnalyticsData);
      }

      return () => {
        if (socket) {
          socket.off('analytics_data', handleAnalyticsData);
        }
      };
    }
  }, [requestAnalytics, connected]);

  // Mock data for demonstration
  useEffect(() => {
    if (!connected) {
      setConversionData({
        funnel: {
          totalCalls: 245,
          intakeStarted: 189,
          intakeQualified: 156,
          intakeCompleted: 134,
          attorneyAssigned: 128,
          caseCreated: 87,
          caseClosed: 23
        },
        conversionRates: {
          callsToIntake: 77.1,
          intakeToQualified: 82.5,
          qualifiedToCompleted: 85.9,
          completedToAssigned: 95.5,
          assignedToCase: 68.0,
          caseToClosed: 26.4,
          overall: 35.5
        }
      });
      setLoading(false);
    }
  }, [connected]);

  if (loading) {
    return (
      <Card title="Conversion Funnel" loading={true}>
        <div style={{ height: 300 }} />
      </Card>
    );
  }

  if (!conversionData) {
    return (
      <Card title="Conversion Funnel">
        <Empty description="No conversion data available" />
      </Card>
    );
  }

  const { funnel, conversionRates } = conversionData;

  const stages = [
    { 
      key: 'totalCalls', 
      label: 'Total Calls', 
      value: funnel.totalCalls,
      color: '#1890ff'
    },
    { 
      key: 'intakeStarted', 
      label: 'Intake Started', 
      value: funnel.intakeStarted,
      rate: conversionRates.callsToIntake,
      color: '#52c41a'
    },
    { 
      key: 'intakeQualified', 
      label: 'Intake Qualified', 
      value: funnel.intakeQualified,
      rate: conversionRates.intakeToQualified,
      color: '#13c2c2'
    },
    { 
      key: 'intakeCompleted', 
      label: 'Intake Completed', 
      value: funnel.intakeCompleted,
      rate: conversionRates.qualifiedToCompleted,
      color: '#1890ff'
    },
    { 
      key: 'attorneyAssigned', 
      label: 'Attorney Assigned', 
      value: funnel.attorneyAssigned,
      rate: conversionRates.completedToAssigned,
      color: '#722ed1'
    },
    { 
      key: 'caseCreated', 
      label: 'Case Created', 
      value: funnel.caseCreated,
      rate: conversionRates.assignedToCase,
      color: '#fa541c'
    },
    { 
      key: 'caseClosed', 
      label: 'Case Closed', 
      value: funnel.caseClosed,
      rate: conversionRates.caseToClosed,
      color: '#52c41a'
    }
  ];

  return (
    <Card 
      title={
        <Space>
          <FunnelPlotOutlined />
          <span>Conversion Funnel</span>
        </Space>
      }
      extra={
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 12, color: '#666' }}>Overall Rate</div>
          <div style={{ fontSize: 18, fontWeight: 'bold', color: '#1890ff' }}>
            {conversionRates.overall.toFixed(1)}%
          </div>
        </div>
      }
    >
      <div className="conversion-funnel">
        {stages.map((stage, index) => (
          <div key={stage.key} className="funnel-stage">
            <div 
              style={{ 
                fontSize: 24, 
                fontWeight: 'bold', 
                color: stage.color,
                marginBottom: 4
              }}
            >
              {stage.value.toLocaleString()}
            </div>
            <div className="funnel-label">{stage.label}</div>
            {stage.rate && (
              <div className="funnel-percentage">
                {stage.rate.toFixed(1)}%
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Conversion Rate Details */}
      <div style={{ marginTop: 24 }}>
        <Title level={5}>Conversion Rates</Title>
        <Space direction="vertical" style={{ width: '100%' }}>
          {Object.entries(conversionRates).map(([key, rate]) => {
            const labels = {
              callsToIntake: 'Calls → Intake',
              intakeToQualified: 'Intake → Qualified',
              qualifiedToCompleted: 'Qualified → Completed',
              completedToAssigned: 'Completed → Assigned',
              assignedToCase: 'Assigned → Case',
              caseToClosed: 'Case → Closed',
              overall: 'Overall Conversion'
            };

            if (key === 'overall') return null;

            return (
              <div key={key} style={{ marginBottom: 8 }}>
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  marginBottom: 4 
                }}>
                  <span style={{ fontSize: 12, color: '#666' }}>
                    {labels[key]}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 'bold' }}>
                    {rate.toFixed(1)}%
                  </span>
                </div>
                <Progress
                  percent={rate}
                  size="small"
                  strokeColor={rate > 70 ? '#52c41a' : rate > 40 ? '#faad14' : '#ff4d4f'}
                  showInfo={false}
                />
              </div>
            );
          })}
        </Space>
      </div>
    </Card>
  );
};

export default ConversionFunnel;