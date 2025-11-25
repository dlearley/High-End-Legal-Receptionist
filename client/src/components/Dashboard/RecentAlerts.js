import React from 'react';
import { Card, Typography, Space, Empty, Tag, Button } from 'antd';
import { BellOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import moment from 'moment';

const { Title, Text } = Typography;

const RecentAlerts = ({ alerts = [] }) => {
  const getAlertIcon = (type) => {
    switch (type) {
      case 'churn_risk': return '⚠️';
      case 'staffing': return '👥';
      case 'capacity': return '💾';
      case 'conversion': return '📉';
      case 'performance': return '⚡';
      case 'anomaly': return '🔍';
      default: return '📢';
    }
  };

  const getAlertColor = (severity) => {
    switch (severity) {
      case 'critical': return '#ff4d4f';
      case 'high': return '#faad14';
      case 'medium': return '#52c41a';
      case 'low': return '#1890ff';
      default: return '#d9d9d9';
    }
  };

  const getSeverityTag = (severity) => {
    const colors = {
      critical: 'red',
      high: 'orange',
      medium: 'green',
      low: 'blue'
    };
    return colors[severity] || 'default';
  };

  const formatAlertMessage = (alert) => {
    if (alert.message) {
      return alert.message;
    }
    
    // Generate message from alert data
    switch (alert.type) {
      case 'churn_risk':
        return `High churn risk detected for call ${alert.callId}`;
      case 'staffing':
        return alert.title || 'Staffing alert';
      case 'capacity':
        return alert.title || 'Capacity alert';
      case 'conversion':
        return alert.title || 'Conversion alert';
      default:
        return alert.title || 'System alert';
    }
  };

  const displayAlerts = alerts.slice(0, 5); // Show only 5 most recent

  return (
    <Card 
      title={
        <Space>
          <BellOutlined />
          <span>Recent Alerts</span>
        </Space>
      }
      extra={
        <Button type="link" size="small">
          View All
        </Button>
      }
    >
      {displayAlerts.length === 0 ? (
        <Empty 
          description="No recent alerts" 
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          style={{ margin: '20px 0' }}
        />
      ) : (
        <Space direction="vertical" style={{ width: '100%' }}>
          {displayAlerts.map((alert, index) => (
            <div 
              key={`${alert.id || index}-${alert.timestamp}`}
              className={`alert-item alert-${alert.severity || 'medium'}`}
              style={{ cursor: 'pointer' }}
            >
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'flex-start',
                marginBottom: 4
              }}>
                <Space>
                  <span style={{ fontSize: 16 }}>
                    {getAlertIcon(alert.type)}
                  </span>
                  <div style={{ flex: 1 }}>
                    <Text strong style={{ fontSize: 13 }}>
                      {formatAlertMessage(alert)}
                    </Text>
                    {alert.metadata?.affectedAttorneys && (
                      <div style={{ fontSize: 11, color: '#666', marginTop: 2 }}>
                        {alert.metadata.affectedAttorneys.length} attorney(s) affected
                      </div>
                    )}
                  </div>
                </Space>
                <Tag 
                  color={getSeverityTag(alert.severity)}
                  size="small"
                  style={{ fontSize: 10 }}
                >
                  {alert.severity?.toUpperCase()}
                </Tag>
              </div>
              
              <div style={{ 
                display: 'flex', 
                justifyContent: 'space-between', 
                alignItems: 'center',
                fontSize: 11,
                color: '#666'
              }}>
                <span>
                  {alert.type?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                </span>
                <span>
                  {alert.timestamp ? 
                    moment(alert.timestamp).fromNow() : 
                    moment().fromNow()
                  }
                </span>
              </div>
              
              {/* Additional details for specific alert types */}
              {alert.type === 'churn_risk' && alert.riskScore && (
                <div style={{ 
                  marginTop: 4, 
                  padding: '4px 8px', 
                  background: 'rgba(255, 77, 79, 0.1)', 
                  borderRadius: 4,
                  fontSize: 11
                }}>
                  Risk Score: <strong>{(alert.riskScore * 100).toFixed(1)}%</strong>
                  {alert.phoneNumber && (
                    <span style={{ marginLeft: 8 }}>
                      Phone: {alert.phoneNumber}
                    </span>
                  )}
                </div>
              )}
              
              {alert.type === 'staffing' && alert.metrics?.staffingGap && (
                <div style={{ 
                  marginTop: 4, 
                  padding: '4px 8px', 
                  background: 'rgba(250, 173, 20, 0.1)', 
                  borderRadius: 4,
                  fontSize: 11
                }}>
                  Gap: <strong>{alert.metrics.staffingGap} calls</strong>
                  {alert.metrics.predictedVolume && (
                    <span style={{ marginLeft: 8 }}>
                      Predicted: {alert.metrics.predictedVolume}
                    </span>
                  )}
                </div>
              )}
              
              {alert.recommendations && alert.recommendations.length > 0 && (
                <div style={{ 
                  marginTop: 4, 
                  fontSize: 10, 
                  color: '#666',
                  fontStyle: 'italic'
                }}>
                  💡 {alert.recommendations[0]}
                </div>
              )}
            </div>
          ))}
        </Space>
      )}
      
      {/* Alert Summary */}
      {alerts.length > 0 && (
        <div style={{ 
          marginTop: 16, 
          padding: 12, 
          background: '#fafafa', 
          borderRadius: 6,
          textAlign: 'center'
        }}>
          <Space split={<span style={{ color: '#d9d9d9' }}>|</span>}>
            <span>
              <Text type="danger" strong>
                {alerts.filter(a => a.severity === 'critical').length}
              </Text>{' '}
              Critical
            </span>
            <span>
              <Text type="warning" strong>
                {alerts.filter(a => a.severity === 'high').length}
              </Text>{' '}
              High
            </span>
            <span>
              <Text type="success" strong>
                {alerts.filter(a => a.severity === 'medium').length}
              </Text>{' '}
              Medium
            </span>
          </Space>
        </div>
      )}
    </Card>
  );
};

export default RecentAlerts;