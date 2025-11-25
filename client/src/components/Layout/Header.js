import React from 'react';
import { Layout, Typography, Space, Badge, Button, Tooltip } from 'antd';
import { BellOutlined, SettingOutlined, ReloadOutlined } from '@ant-design/icons';
import { useWebSocket } from '../../contexts/WebSocketContext';
import moment from 'moment';

const { Header: AntHeader } = Layout;
const { Title } = Typography;

const Header = () => {
  const { connected, realTimeData, requestLiveIntelligence } = useWebSocket();

  const getStatusColor = () => {
    if (!connected) return 'critical';
    const criticalAlerts = realTimeData.alerts?.filter(alert => alert.severity === 'critical').length || 0;
    if (criticalAlerts > 0) return 'critical';
    const highAlerts = realTimeData.alerts?.filter(alert => alert.severity === 'high').length || 0;
    if (highAlerts > 0) return 'warning';
    return 'healthy';
  };

  const getStatusText = () => {
    if (!connected) return 'Disconnected';
    const status = getStatusColor();
    switch (status) {
      case 'critical': return 'Critical Issues';
      case 'warning': return 'Warning';
      case 'healthy': return 'All Systems Operational';
      default: return 'Unknown';
    }
  };

  const handleRefresh = () => {
    requestLiveIntelligence({ includeHistorical: false, timeWindow: 60 });
  };

  const alertCount = realTimeData.alerts?.filter(alert => 
    alert.severity === 'critical' || alert.severity === 'high'
  ).length || 0;

  return (
    <AntHeader className="dashboard-header">
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <Title level={3} style={{ color: 'white', margin: 0 }}>
          LuxeFront Legal Analytics
        </Title>
        <div style={{ marginLeft: 24 }}>
          <span className={`status-indicator status-${getStatusColor()}`} />
          <span style={{ fontSize: 14, opacity: 0.9 }}>
            {getStatusText()}
          </span>
        </div>
      </div>
      
      <Space size="large">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 12, opacity: 0.7 }}>
              Last Updated
            </div>
            <div style={{ fontSize: 14, fontWeight: 500 }}>
              {moment().format('HH:mm:ss')}
            </div>
          </div>
          
          <Tooltip title="Refresh Data">
            <Button
              type="text"
              icon={<ReloadOutlined />}
              onClick={handleRefresh}
              style={{ color: 'white' }}
            />
          </Tooltip>
          
          <Tooltip title="Settings">
            <Button
              type="text"
              icon={<SettingOutlined />}
              style={{ color: 'white' }}
            />
          </Tooltip>
          
          <Tooltip title={`Alerts (${alertCount})`}>
            <Badge count={alertCount} size="small">
              <Button
                type="text"
                icon={<BellOutlined />}
                style={{ color: 'white' }}
              />
            </Badge>
          </Tooltip>
        </div>
      </Space>
    </AntHeader>
  );
};

export default Header;