import React, { useState, useEffect } from 'react';
import { Card, Typography, Row, Col, DatePicker, Select, Spin, Table, Tag, Alert } from 'antd';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { ExclamationCircleOutlined, PhoneOutlined } from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Title } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

const ChurnAnalytics = () => {
  const { requestAnalytics, connected } = useWebSocket();
  const [loading, setLoading] = useState(true);
  const [churnData, setChurnData] = useState(null);
  const [dateRange, setDateRange] = useState([
    moment().subtract(7, 'days'),
    moment()
  ]);

  useEffect(() => {
    const loadChurnData = () => {
      requestAnalytics('churn_risk', {
        riskThreshold: 0.5,
        includeActiveCalls: true,
        limit: 50
      });
    };

    if (connected) {
      loadChurnData();
    } else {
      // Mock data
      setChurnData({
        highRiskCalls: [
          {
            callId: 'call_001',
            phoneNumber: '+1-555-0123',
            riskScore: 0.92,
            sentiment: { score: -0.8, label: 'negative' },
            context: { practiceArea: 'Personal Injury', caseStatus: 'intake' },
            alertLevel: 'critical'
          },
          {
            callId: 'call_002',
            phoneNumber: '+1-555-0124',
            riskScore: 0.78,
            sentiment: { score: -0.3, label: 'neutral' },
            context: { practiceArea: 'Family Law', caseStatus: 'active' },
            alertLevel: 'high'
          },
          {
            callId: 'call_003',
            phoneNumber: '+1-555-0125',
            riskScore: 0.65,
            sentiment: { score: 0.2, label: 'positive' },
            context: { practiceArea: 'Criminal Defense', caseStatus: 'qualified' },
            alertLevel: 'medium'
          }
        ],
        summary: {
          highRiskCount: 3,
          averageRiskScore: 0.78,
          criticalAlerts: 1
        },
        analysis: {
          byPracticeArea: [
            { practiceArea: 'Personal Injury', callCount: 1, averageRiskScore: 0.92, riskLevel: 'critical' },
            { practiceArea: 'Family Law', callCount: 1, averageRiskScore: 0.78, riskLevel: 'high' },
            { practiceArea: 'Criminal Defense', callCount: 1, averageRiskScore: 0.65, riskLevel: 'medium' }
          ],
          trends: [
            { date: '2024-01-20', highRiskCount: 2, averageRiskScore: 0.75 },
            { date: '2024-01-21', highRiskCount: 3, averageRiskScore: 0.82 },
            { date: '2024-01-22', highRiskCount: 1, averageRiskScore: 0.68 },
            { date: '2024-01-23', highRiskCount: 4, averageRiskScore: 0.85 },
            { date: '2024-01-24', highRiskCount: 2, averageRiskScore: 0.71 }
          ]
        }
      });
      setLoading(false);
    }
  }, [requestAnalytics, connected, dateRange]);

  const columns = [
    { title: 'Call ID', dataIndex: 'callId', key: 'callId' },
    { title: 'Phone Number', dataIndex: 'phoneNumber', key: 'phoneNumber' },
    { 
      title: 'Risk Score', 
      dataIndex: 'riskScore', 
      key: 'riskScore',
      render: (score) => (
        <Tag color={score > 0.8 ? 'red' : score > 0.6 ? 'orange' : 'yellow'}>
          {(score * 100).toFixed(1)}%
        </Tag>
      )
    },
    { 
      title: 'Sentiment', 
      dataIndex: ['sentiment', 'label'], 
      key: 'sentiment',
      render: (label) => (
        <Tag color={label === 'positive' ? 'green' : label === 'negative' ? 'red' : 'blue'}>
          {label}
        </Tag>
      )
    },
    { title: 'Practice Area', dataIndex: ['context', 'practiceArea'], key: 'practiceArea' },
    { title: 'Case Status', dataIndex: ['context', 'caseStatus'], key: 'caseStatus' },
    { 
      title: 'Alert Level', 
      dataIndex: 'alertLevel', 
      key: 'alertLevel',
      render: (level) => (
        <Tag color={level === 'critical' ? 'red' : level === 'high' ? 'orange' : 'yellow'}>
          {level.toUpperCase()}
        </Tag>
      )
    }
  ];

  const riskDistribution = [
    { name: 'Critical', value: churnData?.highRiskCalls?.filter(c => c.alertLevel === 'critical').length || 0, color: '#ff4d4f' },
    { name: 'High', value: churnData?.highRiskCalls?.filter(c => c.alertLevel === 'high').length || 0, color: '#faad14' },
    { name: 'Medium', value: churnData?.highRiskCalls?.filter(c => c.alertLevel === 'medium').length || 0, color: '#52c41a' }
  ];

  return (
    <div style={{ padding: 24 }}>
      <Title level={3}>Churn Risk Analytics</Title>
      
      {/* Critical Alerts */}
      {(churnData?.summary?.criticalAlerts || 0) > 0 && (
        <Alert
          message={`${churnData.summary.criticalAlerts} Critical Churn Risk Alert${churnData.summary.criticalAlerts > 1 ? 's' : ''}`}
          description="Immediate intervention required for high-risk callers."
          type="error"
          showIcon
          style={{ marginBottom: 24 }}
        />
      )}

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
                <ExclamationCircleOutlined style={{ fontSize: 32, color: '#ff4d4f', marginBottom: 8 }} />
                <div style={{ fontSize: 24, fontWeight: 'bold', color: '#ff4d4f' }}>
                  {churnData?.summary?.highRiskCount || 0}
                </div>
                <div style={{ color: '#666' }}>High Risk Calls</div>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 24, fontWeight: 'bold', color: '#faad14' }}>
                  {((churnData?.summary?.averageRiskScore || 0) * 100).toFixed(1)}%
                </div>
                <div style={{ color: '#666' }}>Average Risk Score</div>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 24, fontWeight: 'bold', color: '#52c41a' }}>
                  {churnData?.summary?.criticalAlerts || 0}
                </div>
                <div style={{ color: '#666' }}>Critical Alerts</div>
              </div>
            </Card>
          </Col>

          {/* Risk Distribution */}
          <Col xs={24} lg={8}>
            <Card title="Risk Distribution">
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={riskDistribution}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, value }) => `${name}: ${value}`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {riskDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* Risk Trends */}
          <Col xs={24} lg={16}>
            <Card title="Risk Trends (Last 5 Days)">
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={churnData?.analysis?.trends || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="highRiskCount" stroke="#ff4d4f" name="High Risk Count" />
                  <Line type="monotone" dataKey="averageRiskScore" stroke="#faad14" name="Avg Risk Score" />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          {/* High Risk Calls Table */}
          <Col xs={24}>
            <Card 
              title={
                <span>
                  <PhoneOutlined /> High Risk Calls
                </span>
              }
            >
              <Table
                columns={columns}
                dataSource={churnData?.highRiskCalls || []}
                rowKey="callId"
                pagination={{ pageSize: 10 }}
                scroll={{ x: 800 }}
              />
            </Card>
          </Col>

          {/* Practice Area Risk Analysis */}
          <Col xs={24}>
            <Card title="Practice Area Risk Analysis">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={churnData?.analysis?.byPracticeArea || []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="practiceArea" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="callCount" fill="#1890ff" name="Call Count" />
                  <Bar dataKey="averageRiskScore" fill="#ff4d4f" name="Avg Risk Score" />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
};

export default ChurnAnalytics;