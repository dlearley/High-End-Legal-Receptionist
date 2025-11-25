import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, DatePicker, Select, Spin, Progress, Avatar } from 'antd';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';
import { UserOutlined } from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

const UtilizationAnalytics = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [utilizationData, setUtilizationData] = useState(null);
  const [dateRange, setDateRange] = useState([
    moment().subtract(7, 'days'),
    moment()
  ]);

  useEffect(() => {
    const loadUtilizationData = () => {
      requestAnalytics('attorney_utilization', {
        startDate: dateRange[0].toDate(),
        endDate: dateRange[1].toDate(),
        metric: 'all'
      });
    };

    if (connected) {
      loadUtilizationData();
    } else {
      // Mock data
      setUtilizationData({
        attorneys: [
          { name: 'Sarah Johnson', practiceArea: 'Personal Injury', metrics: { utilizationRate: 92.5, efficiencyScore: 85, totalCases: 8 } },
          { name: 'Michael Chen', practiceArea: 'Family Law', metrics: { utilizationRate: 78.3, efficiencyScore: 72, totalCases: 6 } },
          { name: 'Emily Rodriguez', practiceArea: 'Criminal Defense', metrics: { utilizationRate: 65.7, efficiencyScore: 68, totalCases: 4 } },
          { name: 'David Williams', practiceArea: 'Real Estate', metrics: { utilizationRate: 45.2, efficiencyScore: 52, totalCases: 3 } },
          { name: 'Jennifer Taylor', practiceArea: 'Business Law', metrics: { utilizationRate: 88.9, efficiencyScore: 92, totalCases: 7 } }
        ],
        summary: { totalAttorneys: 5, averageUtilizationRate: 74.1, staffingEfficiency: 78.5 },
        byPracticeArea: [
          { practiceArea: 'Personal Injury', averageUtilization: 92.5, attorneyCount: 1 },
          { practiceArea: 'Family Law', averageUtilization: 78.3, attorneyCount: 1 },
          { practiceArea: 'Criminal Defense', averageUtilization: 65.7, attorneyCount: 1 },
          { practiceArea: 'Real Estate', averageUtilization: 45.2, attorneyCount: 1 },
          { practiceArea: 'Business Law', averageUtilization: 88.9, attorneyCount: 1 }
        ]
      });
      setLoading(false);
    }
  }, [requestAnalytics, connected, dateRange]);

  return (
    <div style={{ padding: 24 }}>
      <Title level={3}>Attorney Utilization Analytics</Title>
      
      {/* Controls */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col>
          <RangePicker value={dateRange} onChange={setDateRange} />
        </Col>
      </Row>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 50 }}>
          <Spin size="large" />
        </div>
      ) : (
        <Row gutter={[16, 16]}>
          {/* Summary Cards */}
          <Col xs={24} sm={8}>
            <Card>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 32, fontWeight: 'bold', color: '#1890ff' }}>
                  {utilizationData?.summary?.totalAttorneys}
                </div>
                <div style={{ color: '#666' }}>Total Attorneys</div>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 32, fontWeight: 'bold', color: '#52c41a' }}>
                  {utilizationData?.summary?.averageUtilizationRate?.toFixed(1)}%
                </div>
                <div style={{ color: '#666' }}>Avg Utilization</div>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 32, fontWeight: 'bold', color: '#faad14' }}>
                  {utilizationData?.summary?.staffingEfficiency?.toFixed(1)}%
                </div>
                <div style={{ color: '#666' }}>Staffing Efficiency</div>
              </div>
            </Card>
          </Col>

          {/* Individual Attorney Utilization */}
          <Col xs={24} lg={12}>
            <Card title="Individual Attorney Utilization">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={utilizationData?.attorneys || []} layout="horizontal">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={100} />
                  <Tooltip />
                  <Bar dataKey="metrics.utilizationRate" fill="#1890ff" name="Utilization %" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Practice Area Utilization */}
          <Col xs={24} lg={12}>
            <Card title="Practice Area Utilization">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={utilizationData?.byPracticeArea || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="practiceArea" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="averageUtilization" fill="#52c41a" name="Avg Utilization %" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Attorney Details */}
          <Col xs={24}>
            <Card title="Attorney Performance Details">
              <Row gutter={[16, 16]}>
                {utilizationData?.attorneys?.map((attorney, index) => (
                  <Col xs={24} sm={12} md={8} lg={6} key={index}>
                    <Card size="small" style={{ textAlign: 'center' }}>
                      <Avatar size={64} icon={<UserOutlined />} style={{ marginBottom: 16 }} />
                      <div style={{ fontWeight: 'bold', marginBottom: 4 }}>{attorney.name}</div>
                      <div style={{ color: '#666', fontSize: 12, marginBottom: 8 }}>{attorney.practiceArea}</div>
                      
                      <div style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>Utilization Rate</div>
                        <Progress
                          percent={attorney.metrics.utilizationRate}
                          size="small"
                          strokeColor={attorney.metrics.utilizationRate > 80 ? '#ff4d4f' : attorney.metrics.utilizationRate > 60 ? '#faad14' : '#52c41a'}
                        />
                      </div>
                      
                      <div style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>Efficiency Score</div>
                        <Progress
                          percent={attorney.metrics.efficiencyScore}
                          size="small"
                          strokeColor={attorney.metrics.efficiencyScore > 80 ? '#52c41a' : attorney.metrics.efficiencyScore > 60 ? '#faad14' : '#ff4d4f'}
                        />
                      </div>
                      
                      <div style={{ fontSize: 12, color: '#666' }}>
                        Total Cases: <strong>{attorney.metrics.totalCases}</strong>
                      </div>
                    </Card>
                  </Col>
                ))}
              </Row>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default UtilizationAnalytics;