import React, { useState, useEffect } from 'react';
import { Card, Typography, Progress, Space, Spin, Empty, Avatar, Tag } from 'antd';
import { TeamOutlined, UserOutlined } from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';

const { Title, Text } = Typography;

const AttorneyUtilization = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [utilizationData, setUtilizationData] = useState(null);

  useEffect(() => {
    const loadUtilizationData = () => {
      requestAnalytics('attorney_utilization', {
        startDate: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
        endDate: new Date(),
        metric: 'all'
      });
    };

    if (connected) {
      loadUtilizationData();
      
      // Set up listener for utilization data
      const handleAnalyticsData = (data) => {
        if (data.type === 'attorney_utilization') {
          setUtilizationData(data.data);
          setLoading(false);
        }
      };

      const socket = window.socket;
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
      setUtilizationData({
        attorneys: [
          {
            attorneyId: '1',
            name: 'Sarah Johnson',
            practiceArea: 'Personal Injury',
            isActive: true,
            metrics: {
              utilizationRate: 92.5,
              totalCases: 8,
              casesPerMonth: 12.5,
              revenuePerHour: 425.50,
              efficiencyScore: 85
            }
          },
          {
            attorneyId: '2',
            name: 'Michael Chen',
            practiceArea: 'Family Law',
            isActive: true,
            metrics: {
              utilizationRate: 78.3,
              totalCases: 6,
              casesPerMonth: 9.2,
              revenuePerHour: 375.25,
              efficiencyScore: 72
            }
          },
          {
            attorneyId: '3',
            name: 'Emily Rodriguez',
            practiceArea: 'Criminal Defense',
            isActive: true,
            metrics: {
              utilizationRate: 65.7,
              totalCases: 4,
              casesPerMonth: 7.8,
              revenuePerHour: 450.00,
              efficiencyScore: 68
            }
          },
          {
            attorneyId: '4',
            name: 'David Williams',
            practiceArea: 'Real Estate',
            isActive: true,
            metrics: {
              utilizationRate: 45.2,
              totalCases: 3,
              casesPerMonth: 5.5,
              revenuePerHour: 325.75,
              efficiencyScore: 52
            }
          },
          {
            attorneyId: '5',
            name: 'Jennifer Taylor',
            practiceArea: 'Business Law',
            isActive: true,
            metrics: {
              utilizationRate: 88.9,
              totalCases: 7,
              casesPerMonth: 11.2,
              revenuePerHour: 525.00,
              efficiencyScore: 92
            }
          }
        ],
        summary: {
          totalAttorneys: 5,
          averageUtilizationRate: 74.1,
          staffingEfficiency: 78.5,
          totalRevenue: 2456750
        }
      });
      setLoading(false);
    }
  }, [connected]);

  if (loading) {
    return (
      <Card title="Attorney Utilization" loading={true}>
        <div style={{ height: 300 }} />
      </Card>
    );
  }

  if (!utilizationData) {
    return (
      <Card title="Attorney Utilization">
        <Empty description="No utilization data available" />
      </Card>
    );
  }

  const getUtilizationColor = (rate) => {
    if (rate >= 85) return '#ff4d4f';
    if (rate >= 70) return '#faad14';
    if (rate >= 50) return '#1890ff';
    return '#52c41a';
  };

  const getEfficiencyColor = (score) => {
    if (score >= 80) return '#52c41a';
    if (score >= 60) return '#faad14';
    return '#ff4d4f';
  };

  const getEfficiencyLabel = (score) => {
    if (score >= 80) return 'Excellent';
    if (score >= 60) return 'Good';
    return 'Needs Improvement';
  };

  const topPerformers = [...utilizationData.attorneys]
    .sort((a, b) => b.metrics.efficiencyScore - a.metrics.efficiencyScore)
    .slice(0, 3);

  return (
    <Card 
      title={
        <Space>
          <TeamOutlined />
          <span>Attorney Utilization</span>
        </Space>
      }
      extra={
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 12, color: '#666' }}>Avg Utilization</div>
          <div style={{ fontSize: 18, fontWeight: 'bold', color: '#1890ff' }}>
            {utilizationData.summary.averageUtilizationRate.toFixed(1)}%
          </div>
        </div>
      }
    >
      {/* Summary Stats */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 16 }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 24, fontWeight: 'bold', color: '#1890ff' }}>
              {utilizationData.summary.totalAttorneys}
            </div>
            <div style={{ fontSize: 12, color: '#666' }}>Total Attorneys</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 24, fontWeight: 'bold', color: '#52c41a' }}>
              {utilizationData.summary.averageUtilizationRate.toFixed(1)}%
            </div>
            <div style={{ fontSize: 12, color: '#666' }}>Avg Utilization</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 24, fontWeight: 'bold', color: '#faad14' }}>
              {utilizationData.summary.staffingEfficiency.toFixed(1)}%
            </div>
            <div style={{ fontSize: 12, color: '#666' }}>Staffing Efficiency</div>
          </div>
        </div>
      </div>

      {/* Individual Attorney Utilization */}
      <div style={{ marginBottom: 24 }}>
        <Title level={5}>Individual Performance</Title>
        <Space direction="vertical" style={{ width: '100%' }}>
          {utilizationData.attorneys.map((attorney) => (
            <div key={attorney.attorneyId} style={{ 
              padding: 12, 
              border: '1px solid #f0f0f0', 
              borderRadius: 6,
              backgroundColor: 'white'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Space>
                  <Avatar size="small" icon={<UserOutlined />} />
                  <div>
                    <div style={{ fontWeight: 'bold' }}>{attorney.name}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {attorney.practiceArea}
                    </Text>
                  </div>
                </Space>
                <Tag color={getEfficiencyColor(attorney.metrics.efficiencyScore)}>
                  {getEfficiencyLabel(attorney.metrics.efficiencyScore)}
                </Tag>
              </div>
              
              <div style={{ marginBottom: 8 }}>
                <div style={{ 
                  display: 'flex', 
                  justifyContent: 'space-between', 
                  marginBottom: 4 
                }}>
                  <span style={{ fontSize: 12, color: '#666' }}>Utilization</span>
                  <span style={{ fontSize: 12, fontWeight: 'bold' }}>
                    {attorney.metrics.utilizationRate.toFixed(1)}%
                  </span>
                </div>
                <Progress
                  percent={attorney.metrics.utilizationRate}
                  size="small"
                  strokeColor={getUtilizationColor(attorney.metrics.utilizationRate)}
                  showInfo={false}
                />
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: 11 }}>
                <div>
                  <Text type="secondary">Cases:</Text>
                  <strong>{attorney.metrics.totalCases}</strong>
                </div>
                <div>
                  <Text type="secondary">$/Hour:</Text>
                  <strong>${attorney.metrics.revenuePerHour.toFixed(0)}</strong>
                </div>
                <div>
                  <Text type="secondary">Efficiency:</Text>
                  <strong>{attorney.metrics.efficiencyScore}</strong>
                </div>
              </div>
            </div>
          ))}
        </Space>
      </div>

      {/* Top Performers */}
      <div>
        <Title level={5}>Top Performers</Title>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {topPerformers.map((attorney, index) => (
            <div 
              key={attorney.attorneyId}
              style={{
                padding: 12,
                background: '#f0f9ff',
                border: '1px solid #bae7ff',
                borderRadius: 6,
                textAlign: 'center',
                minWidth: 120
              }}
            >
              <div style={{ fontSize: 24, marginBottom: 4 }}>
                {index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉'}
              </div>
              <div style={{ fontWeight: 'bold', fontSize: 12, marginBottom: 2 }}>
                {attorney.name.split(' ')[1]}
              </div>
              <div style={{ fontSize: 11, color: '#666' }}>
                {attorney.practiceArea}
              </div>
              <div style={{ fontSize: 14, fontWeight: 'bold', color: '#52c41a', marginTop: 4 }}>
                {attorney.metrics.efficiencyScore}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
};

export default AttorneyUtilization;