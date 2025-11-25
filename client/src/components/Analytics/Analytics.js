import React, { useState } from 'react';
import { Routes, Route, useNavigate } from 'react-router-dom';
import { Card, Tabs, Typography } from 'antd';
import { BarChartOutlined } from '@ant-design/icons';
import ConversionAnalytics from './ConversionAnalytics';
import ProfitabilityAnalytics from './ProfitabilityAnalytics';
import UtilizationAnalytics from './UtilizationAnalytics';
import ChurnAnalytics from './ChurnAnalytics';

const { Title } = Typography;
const { TabPane } = Tabs;

const Analytics = () => {
  const [activeTab, setActiveTab] = useState('conversion');
  const navigate = useNavigate();

  const handleTabChange = (key) => {
    setActiveTab(key);
    navigate(`/analytics/${key}`);
  };

  return (
    <div style={{ marginLeft: 250, padding: 24 }}>
      <Title level={2} style={{ marginBottom: 24 }}>
        <BarChartOutlined /> Analytics Dashboard
      </Title>
      
      <Card>
        <Tabs activeKey={activeTab} onChange={handleTabChange} type="card">
          <TabPane tab="Conversion Tracking" key="conversion">
            <ConversionAnalytics />
          </TabPane>
          <TabPane tab="Profitability Heatmap" key="profitability">
            <ProfitabilityAnalytics />
          </TabPane>
          <TabPane tab="Attorney Utilization" key="utilization">
            <UtilizationAnalytics />
          </TabPane>
          <TabPane tab="Churn Risk Analysis" key="churn">
            <ChurnAnalytics />
          </TabPane>
        </Tabs>
      </Card>
    </div>
  );
};

export default Analytics;