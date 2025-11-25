import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, DatePicker, Select, Spin, Table } from 'antd';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

const ProfitabilityAnalytics = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [profitabilityData, setProfitabilityData] = useState(null);
  const [dateRange, setDateRange] = useState([
    moment().subtract(30, 'days'),
    moment()
  ]);

  useEffect(() => {
    const loadProfitabilityData = () => {
      requestAnalytics('profitability_heatmap', {
        startDate: dateRange[0].toDate(),
        endDate: dateRange[1].toDate(),
        includeProjected: false
      });
    };

    if (connected) {
      loadProfitabilityData();
    } else {
      // Mock data
      setProfitabilityData({
        practiceAreas: [
          {
            practiceArea: 'Personal Injury',
            metrics: { totalCases: 45, totalRevenue: 1282500, profitability: 385000, profitMargin: 30.0 },
            heatmap: { heatScore: 4.2, heatCategory: 'hot', avgWeeklyVolume: 15.5 }
          },
          {
            practiceArea: 'Family Law',
            metrics: { totalCases: 38, totalRevenue: 627000, profitability: 188000, profitMargin: 30.0 },
            heatmap: { heatScore: 3.1, heatCategory: 'warm', avgWeeklyVolume: 12.2 }
          },
          {
            practiceArea: 'Criminal Defense',
            metrics: { totalCases: 26, totalRevenue: 572000, profitability: 143000, profitMargin: 25.0 },
            heatmap: { heatScore: 2.8, heatCategory: 'cool', avgWeeklyVolume: 8.7 }
          },
          {
            practiceArea: 'Real Estate',
            metrics: { totalCases: 19, totalRevenue: 798000, profitability: 239000, profitMargin: 30.0 },
            heatmap: { heatScore: 3.5, heatCategory: 'warm', avgWeeklyVolume: 6.3 }
          },
          {
            practiceArea: 'Business Law',
            metrics: { totalCases: 13, totalRevenue: 845000, profitability: 338000, profitMargin: 40.0 },
            heatmap: { heatScore: 4.8, heatCategory: 'hot', avgWeeklyVolume: 4.2 }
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
  }, [requestAnalytics, connected, dateRange]);

  const columns = [
    { title: 'Practice Area', dataIndex: 'practiceArea', key: 'practiceArea' },
    { title: 'Total Cases', dataIndex: ['metrics', 'totalCases'], key: 'totalCases' },
    { title: 'Total Revenue', dataIndex: ['metrics', 'totalRevenue'], key: 'totalRevenue', render: (value) => `$${value?.toLocaleString()}` },
    { title: 'Profitability', dataIndex: ['metrics', 'profitability'], key: 'profitability', render: (value) => `$${value?.toLocaleString()}` },
    { title: 'Profit Margin', dataIndex: ['metrics', 'profitMargin'], key: 'profitMargin', render: (value) => `${value?.toFixed(1)}%` },
    { title: 'Heat Score', dataIndex: ['heatmap', 'heatScore'], key: 'heatScore', render: (value) => value?.toFixed(1) },
  ];

  const COLORS = ['#1890ff', '#52c41a', '#faad14', '#722ed1', '#eb2f96'];

  return (
    <div style={{ padding: 24 }}>
      <Title level={3}>Profitability Analytics</Title>
      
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
          {/* Profitability by Practice Area */}
          <Col xs={24} lg={16}>
            <Card title="Profitability by Practice Area">
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={profitabilityData?.practiceAreas || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="practiceArea" />
                  <YAxis />
                  <Tooltip formatter={(value) => `$${value?.toLocaleString()}`} />
                  <Legend />
                  <Bar dataKey="metrics.totalRevenue" fill="#1890ff" name="Total Revenue" />
                  <Bar dataKey="metrics.profitability" fill="#52c41a" name="Profitability" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Profit Margin Distribution */}
          <Col xs={24} lg={8}>
            <Card title="Profit Margin Distribution">
              <ResponsiveContainer width="100%" height={400}>
                <PieChart>
                  <Pie
                    data={profitabilityData?.practiceAreas || []}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ practiceArea, metrics }) => `${practiceArea}: ${metrics.profitMargin.toFixed(1)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="metrics.profitMargin"
                  >
                    {(profitabilityData?.practiceAreas || []).map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Detailed Table */}
          <Col xs={24}>
            <Card title="Detailed Profitability Analysis">
              <Table
                columns={columns}
                dataSource={profitabilityData?.practiceAreas || []}
                rowKey="practiceArea"
                pagination={false}
                summary={() => (
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0}><strong>Total</strong></Table.Summary.Cell>
                    <Table.Summary.Cell index={1}>
                      <strong>{profitabilityData?.practiceAreas?.reduce((sum, item) => sum + item.metrics.totalCases, 0)}</strong>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={2}>
                      <strong>${profitabilityData?.summary?.totalRevenue?.toLocaleString()}</strong>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={3}>
                      <strong>${profitabilityData?.summary?.totalProfitability?.toLocaleString()}</strong>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={4}>
                      <strong>{profitabilityData?.summary?.averageProfitMargin?.toFixed(1)}%</strong>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={5}></Table.Summary.Cell>
                  </Table.Summary.Row>
                )}
              />
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default ProfitabilityAnalytics;