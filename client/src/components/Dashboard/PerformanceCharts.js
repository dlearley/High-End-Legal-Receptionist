import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, Select, DatePicker, Spin } from 'antd';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

const PerformanceCharts = () => {
  const { requestHistoricalData, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('24h');
  const [chartData, setChartData] = useState({
    callVolume: [],
    conversionTrends: [],
    revenueData: [],
    practiceAreaDistribution: []
  });

  useEffect(() => {
    const loadHistoricalData = () => {
      const timeRanges = {
        '1h': 60,
        '6h': 360,
        '24h': 1440,
        '7d': 10080,
        '30d': 43200
      };
      
      const minutes = timeRanges[timeRange] || 1440;
      
      requestHistoricalData(
        timeRange,
        ['calls', 'conversions', 'revenue', 'utilization'],
        timeRange === '30d' ? 'day' : timeRange === '7d' ? 'hour' : 'minute'
      );
    };

    if (connected) {
      loadHistoricalData();
    } else {
      // Mock data for demonstration
      generateMockData();
      setLoading(false);
    }
  }, [timeRange, requestHistoricalData, connected]);

  const generateMockData = () => {
    const now = moment();
    const dataPoints = timeRange === '30d' ? 30 : timeRange === '7d' ? 168 : timeRange === '24h' ? 24 : timeRange === '6h' ? 6 : 1;
    const interval = timeRange === '30d' ? 'day' : timeRange === '7d' ? 'hour' : 'minute';
    
    const callVolume = Array.from({ length: dataPoints }, (_, i) => {
      const time = moment(now).subtract((dataPoints - i) * (interval === 'day' ? 1 : interval === 'hour' ? 1 : 5), interval);
      return {
        time: time.format(interval === 'day' ? 'MM/DD' : interval === 'hour' ? 'HH:mm' : 'HH:mm'),
        calls: Math.floor(Math.random() * 50) + 100,
        answered: Math.floor(Math.random() * 40) + 80,
        abandoned: Math.floor(Math.random() * 10) + 5
      };
    });

    const conversionTrends = Array.from({ length: dataPoints }, (_, i) => {
      const time = moment(now).subtract((dataPoints - i) * (interval === 'day' ? 1 : interval === 'hour' ? 1 : 5), interval);
      return {
        time: time.format(interval === 'day' ? 'MM/DD' : interval === 'hour' ? 'HH:mm' : 'HH:mm'),
        conversionRate: Math.random() * 20 + 10,
        intakeQualified: Math.random() * 30 + 60,
        caseCreated: Math.random() * 15 + 5
      };
    });

    const revenueData = Array.from({ length: dataPoints }, (_, i) => {
      const time = moment(now).subtract((dataPoints - i) * (interval === 'day' ? 1 : interval === 'hour' ? 1 : 5), interval);
      return {
        time: time.format(interval === 'day' ? 'MM/DD' : interval === 'hour' ? 'HH:mm' : 'HH:mm'),
        estimatedRevenue: Math.floor(Math.random() * 50000) + 25000,
        actualRevenue: Math.floor(Math.random() * 40000) + 20000,
        costs: Math.floor(Math.random() * 30000) + 15000
      };
    });

    const practiceAreaDistribution = [
      { name: 'Personal Injury', value: 35, color: '#1890ff' },
      { name: 'Family Law', value: 25, color: '#52c41a' },
      { name: 'Criminal Defense', value: 20, color: '#faad14' },
      { name: 'Real Estate', value: 12, color: '#722ed1' },
      { name: 'Business Law', value: 8, color: '#eb2f96' }
    ];

    setChartData({
      callVolume,
      conversionTrends,
      revenueData,
      practiceAreaDistribution
    });
  };

  const COLORS = ['#1890ff', '#52c41a', '#faad14', '#722ed1', '#eb2f96'];

  if (loading) {
    return (
      <Card title="Performance Charts" loading={true}>
        <div style={{ height: 400 }} />
      </Card>
    );
  }

  return (
    <div>
      {/* Time Range Selector */}
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Title level={4} style={{ margin: 0 }}>Performance Charts</Title>
        <Select value={timeRange} onChange={setTimeRange} style={{ width: 120 }}>
          <Option value="1h">Last Hour</Option>
          <Option value="6h">Last 6 Hours</Option>
          <Option value="24h">Last 24 Hours</Option>
          <Option value="7d">Last 7 Days</Option>
          <Option value="30d">Last 30 Days</Option>
        </Select>
      </div>

      <Row gutter={[16, 16]}>
        {/* Call Volume Chart */}
        <Col xs={24} lg={12}>
          <Card title="Call Volume Trends" size="small">
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={chartData.callVolume}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="calls" 
                  stroke="#1890ff" 
                  strokeWidth={2}
                  name="Total Calls"
                />
                <Line 
                  type="monotone" 
                  dataKey="answered" 
                  stroke="#52c41a" 
                  strokeWidth={2}
                  name="Answered"
                />
                <Line 
                  type="monotone" 
                  dataKey="abandoned" 
                  stroke="#ff4d4f" 
                  strokeWidth={2}
                  name="Abandoned"
                />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>

        {/* Conversion Trends */}
        <Col xs={24} lg={12}>
          <Card title="Conversion Trends" size="small">
            <ResponsiveContainer width="100%" height={250}>
              <LineChart data={chartData.conversionTrends}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="conversionRate" 
                  stroke="#52c41a" 
                  strokeWidth={2}
                  name="Conversion Rate %"
                />
                <Line 
                  type="monotone" 
                  dataKey="intakeQualified" 
                  stroke="#1890ff" 
                  strokeWidth={2}
                  name="Intake Qualified %"
                />
                <Line 
                  type="monotone" 
                  dataKey="caseCreated" 
                  stroke="#722ed1" 
                  strokeWidth={2}
                  name="Case Created %"
                />
              </LineChart>
            </ResponsiveContainer>
          </Card>
        </Col>

        {/* Revenue Chart */}
        <Col xs={24} lg={12}>
          <Card title="Revenue Performance" size="small">
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={chartData.revenueData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="estimatedRevenue" fill="#1890ff" name="Estimated Revenue" />
                <Bar dataKey="actualRevenue" fill="#52c41a" name="Actual Revenue" />
                <Bar dataKey="costs" fill="#ff4d4f" name="Costs" />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </Col>

        {/* Practice Area Distribution */}
        <Col xs={24} lg={12}>
          <Card title="Practice Area Distribution" size="small">
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={chartData.practiceAreaDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {chartData.practiceAreaDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default PerformanceCharts;