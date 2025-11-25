import React, { useState, useEffect } from 'react';
import { Card, Typography, Space, Spin, Empty, Tooltip } from 'antd';
import { DollarOutlined, FireOutlined } from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';

const { Title } = Typography;

const ProfitabilityHeatmap = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [heatmapData, setHeatmapData] = useState(null);

  useEffect(() => {
    const loadHeatmapData = () => {
      requestAnalytics('profitability_heatmap', {
        startDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
        endDate: new Date(),
        includeProjected: false
      });
    };

    if (connected) {
      loadHeatmapData();
      
      // Set up listener for heatmap data
      const handleAnalyticsData = (data) => {
        if (data.type === 'profitability_heatmap') {
          setHeatmapData(data.data);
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
      setHeatmapData({
        practiceAreas: [
          {
            practiceArea: 'Personal Injury',
            heatmap: {
              heatScore: 4.2,
              heatCategory: 'hot',
              avgWeeklyVolume: 15.5,
              revenuePerCase: 28500,
              costPerAcquisition: 1200
            },
            metrics: {
              totalCases: 45,
              totalRevenue: 1282500,
              profitability: 385000,
              profitMargin: 30.0
            }
          },
          {
            practiceArea: 'Family Law',
            heatmap: {
              heatScore: 3.1,
              heatCategory: 'warm',
              avgWeeklyVolume: 12.2,
              revenuePerCase: 16500,
              costPerAcquisition: 900
            },
            metrics: {
              totalCases: 38,
              totalRevenue: 627000,
              profitability: 188000,
              profitMargin: 30.0
            }
          },
          {
            practiceArea: 'Criminal Defense',
            heatmap: {
              heatScore: 2.8,
              heatCategory: 'cool',
              avgWeeklyVolume: 8.7,
              revenuePerCase: 22000,
              costPerAcquisition: 1500
            },
            metrics: {
              totalCases: 26,
              totalRevenue: 572000,
              profitability: 143000,
              profitMargin: 25.0
            }
          },
          {
            practiceArea: 'Real Estate',
            heatmap: {
              heatScore: 3.5,
              heatCategory: 'warm',
              avgWeeklyVolume: 6.3,
              revenuePerCase: 42000,
              costPerAcquisition: 800
            },
            metrics: {
              totalCases: 19,
              totalRevenue: 798000,
              profitability: 239000,
              profitMargin: 30.0
            }
          },
          {
            practiceArea: 'Business Law',
            heatmap: {
              heatScore: 4.8,
              heatCategory: 'hot',
              avgWeeklyVolume: 4.2,
              revenuePerCase: 65000,
              costPerAcquisition: 2000
            },
            metrics: {
              totalCases: 13,
              totalRevenue: 845000,
              profitability: 338000,
              profitMargin: 40.0
            }
          }
        ],
        summary: {
          totalRevenue: 4124500,
          totalProfitability: 1293000,
          averageProfitMargin: 31.0
        }
      });
      setLoading(false);
    }
  }, [connected]);

  if (loading) {
    return (
      <Card title="Profitability Heatmap" loading={true}>
        <div style={{ height: 300 }} />
      </Card>
    );
  }

  if (!heatmapData) {
    return (
      <Card title="Profitability Heatmap">
        <Empty description="No profitability data available" />
      </Card>
    );
  }

  const getHeatColor = (category) => {
    switch (category) {
      case 'hot': return '#ff4d4f';
      case 'warm': return '#faad14';
      case 'cool': return '#1890ff';
      case 'cold': return '#d9d9d9';
      default: return '#d9d9d9';
    }
  };

  const getHeatIcon = (score) => {
    if (score >= 4) return '🔥';
    if (score >= 3) return '🌡️';
    if (score >= 2) return '❄️';
    return '🧊';
  };

  return (
    <Card 
      title={
        <Space>
          <DollarOutlined />
          <span>Profitability Heatmap</span>
        </Space>
      }
      extra={
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 12, color: '#666' }}>Avg Margin</div>
          <div style={{ fontSize: 18, fontWeight: 'bold', color: '#52c41a' }}>
            {heatmapData.summary.averageProfitMargin.toFixed(1)}%
          </div>
        </div>
      }
    >
      <div className="heatmap-container">
        {heatmapData.practiceAreas.map((area, index) => (
          <Tooltip
            key={index}
            title={
              <div>
                <div><strong>{area.practiceArea}</strong></div>
                <div>Heat Score: {area.heatmap.heatScore.toFixed(1)}</div>
                <div>Weekly Volume: {area.heatmap.avgWeeklyVolume.toFixed(1)}</div>
                <div>Revenue/Case: ${area.heatmap.revenuePerCase.toLocaleString()}</div>
                <div>Cost/Acquisition: ${area.heatmap.costPerAcquisition.toLocaleString()}</div>
                <div>Profit Margin: {area.metrics.profitMargin.toFixed(1)}%</div>
                <div>Total Cases: {area.metrics.totalCases}</div>
                <div>Total Revenue: ${area.metrics.totalRevenue.toLocaleString()}</div>
              </div>
            }
          >
            <div 
              className={`heatmap-item heatmap-${area.heatmap.heatCategory}`}
              style={{ cursor: 'pointer' }}
            >
              <div style={{ fontSize: 24, marginBottom: 8 }}>
                {getHeatIcon(area.heatmap.heatScore)}
              </div>
              <div style={{ fontSize: 14, fontWeight: 'bold', marginBottom: 4 }}>
                {area.practiceArea}
              </div>
              <div style={{ fontSize: 12, opacity: 0.9 }}>
                {area.metrics.profitMargin.toFixed(1)}% margin
              </div>
              <div style={{ fontSize: 11, opacity: 0.7 }}>
                {area.metrics.totalCases} cases
              </div>
            </div>
          </Tooltip>
        ))}
      </div>

      {/* Summary Statistics */}
      <div style={{ marginTop: 24, padding: 16, background: '#fafafa', borderRadius: 6 }}>
        <Title level={5}>Summary</Title>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, color: '#666' }}>Total Revenue</div>
            <div style={{ fontSize: 16, fontWeight: 'bold', color: '#1890ff' }}>
              ${heatmapData.summary.totalRevenue.toLocaleString()}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#666' }}>Total Profit</div>
            <div style={{ fontSize: 16, fontWeight: 'bold', color: '#52c41a' }}>
              ${heatmapData.summary.totalProfitability.toLocaleString()}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: '#666' }}>Avg Margin</div>
            <div style={{ fontSize: 16, fontWeight: 'bold', color: '#13c2c2' }}>
              {heatmapData.summary.averageProfitMargin.toFixed(1)}%
            </div>
          </div>
        </div>
      </div>

      {/* Heat Legend */}
      <div style={{ marginTop: 16, textAlign: 'center' }}>
        <Space split={<span style={{ color: '#d9d9d9' }}>|</span>}>
          <Space>
            <span style={{ color: '#ff4d4f' }}>🔥 Hot</span>
            <span style={{ fontSize: 12, color: '#666' }}>High Volume & Profit</span>
          </Space>
          <Space>
            <span style={{ color: '#faad14' }}>🌡️ Warm</span>
            <span style={{ fontSize: 12, color: '#666' }}>Good Performance</span>
          </Space>
          <Space>
            <span style={{ color: '#1890ff' }}>❄️ Cool</span>
            <span style={{ fontSize: 12, color: '#666' }}>Moderate Performance</span>
          </Space>
          <Space>
            <span style={{ color: '#d9d9d9' }}>🧊 Cold</span>
            <span style={{ fontSize: 12, color: '#666' }}>Low Performance</span>
          </Space>
        </Space>
      </div>
    </Card>
  );
};

export default ProfitabilityHeatmap;