import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, DatePicker, Select, Spin } from 'antd';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

const ConversionAnalytics = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [conversionData, setConversionData] = useState(null);
  const [dateRange, setDateRange] = useState([
    moment().subtract(7, 'days'),
    moment()
  ]);
  const [granularity, setGranularity] = useState('daily');

  useEffect(() => {
    const loadConversionData = () => {
      requestAnalytics('conversion_funnel', {
        startDate: dateRange[0].toDate(),
        endDate: dateRange[1].toDate(),
        granularity
      });
    };

    if (connected) {
      loadConversionData();
    } else {
      // Mock data
      setConversionData({
        funnel: {
          totalCalls: 1245,
          intakeStarted: 987,
          intakeQualified: 823,
          intakeCompleted: 756,
          attorneyAssigned: 698,
          caseCreated: 423,
          caseClosed: 156
        },
        conversionRates: {
          callsToIntake: 79.3,
          intakeToQualified: 83.4,
          qualifiedToCompleted: 91.9,
          completedToAssigned: 92.3,
          assignedToCase: 60.6,
          caseToClosed: 36.9,
          overall: 34.0
        },
        timeSeries: Array.from({ length: 7 }, (_, i) => ({
          date: moment().subtract(6 - i, 'days').format('MM/DD'),
          totalCalls: Math.floor(Math.random() * 50) + 150,
          casesCreated: Math.floor(Math.random() * 20) + 40,
          conversionRate: Math.random() * 10 + 30
        }))
      });
      setLoading(false);
    }
  }, [requestAnalytics, connected, dateRange, granularity]);

  return (
    <div style={{ padding: 24 }}>
      <Title level={3}>Conversion Analytics</Title>
      
      {/* Controls */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col>
          <RangePicker value={dateRange} onChange={setDateRange} />
        </Col>
        <Col>
          <Select value={granularity} onChange={setGranularity} style={{ width: 120 }}>
            <Option value="hourly">Hourly</Option>
            <Option value="daily">Daily</Option>
            <Option value="weekly">Weekly</Option>
          </Select>
        </Col>
      </Row>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 50 }}>
          <Spin size="large" />
        </div>
      ) : (
        <Row gutter={[16, 16]}>
          {/* Conversion Funnel Chart */}
          <Col xs={24}>
            <Card title="Conversion Funnel">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={[
                  { stage: 'Total Calls', value: conversionData?.funnel?.totalCalls || 0 },
                  { stage: 'Intake Started', value: conversionData?.funnel?.intakeStarted || 0 },
                  { stage: 'Intake Qualified', value: conversionData?.funnel?.intakeQualified || 0 },
                  { stage: 'Intake Completed', value: conversionData?.funnel?.intakeCompleted || 0 },
                  { stage: 'Attorney Assigned', value: conversionData?.funnel?.attorneyAssigned || 0 },
                  { stage: 'Case Created', value: conversionData?.funnel?.caseCreated || 0 },
                  { stage: 'Case Closed', value: conversionData?.funnel?.caseClosed || 0 }
                ]}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="stage" />
                  <YAxis />
                  <Tooltip />
                  <Bar dataKey="value" fill="#1890ff" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Conversion Rates Trend */}
          <Col xs={24} lg={12}>
            <Card title="Conversion Rate Trend">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={conversionData?.timeSeries || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="conversionRate" stroke="#52c41a" name="Conversion Rate %" />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Volume vs Cases */}
          <Col xs={24} lg={12}>
            <Card title="Call Volume vs Cases Created">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={conversionData?.timeSeries || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="totalCalls" stroke="#1890ff" name="Total Calls" />
                  <Line type="monotone" dataKey="casesCreated" stroke="#52c41a" name="Cases Created" />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default ConversionAnalytics;