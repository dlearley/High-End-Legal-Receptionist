import React from 'react';
import { Layout, Menu } from 'antd';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  DashboardOutlined,
  BarChartOutlined,
  RadarChartOutlined,
  AlertOutlined,
  TeamOutlined,
  DollarOutlined,
  PhoneOutlined,
  SettingOutlined
} from '@ant-design/icons';

const { Sider } = Layout;

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    {
      key: '/dashboard',
      icon: <DashboardOutlined />,
      label: 'Executive Dashboard',
    },
    {
      key: '/live-intelligence',
      icon: <RadarChartOutlined />,
      label: 'Live Intelligence',
    },
    {
      key: '/analytics',
      icon: <BarChartOutlined />,
      label: 'Analytics',
      children: [
        {
          key: '/analytics/conversion',
          label: 'Conversion Tracking',
        },
        {
          key: '/analytics/profitability',
          label: 'Profitability Heatmap',
        },
        {
          key: '/analytics/utilization',
          label: 'Attorney Utilization',
        },
        {
          key: '/analytics/churn',
          label: 'Churn Risk Analysis',
        },
      ],
    },
    {
      key: '/alerts',
      icon: <AlertOutlined />,
      label: 'Predictive Alerts',
    },
    {
      key: '/team',
      icon: <TeamOutlined />,
      label: 'Team Performance',
    },
    {
      key: '/revenue',
      icon: <DollarOutlined />,
      label: 'Revenue Analytics',
    },
    {
      key: '/calls',
      icon: <PhoneOutlined />,
      label: 'Call Center',
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: 'Settings',
    },
  ];

  const handleMenuClick = ({ key }) => {
    navigate(key);
  };

  const getSelectedKeys = () => {
    const path = location.pathname;
    
    // Handle nested menu items
    if (path.startsWith('/analytics/')) {
      return [path];
    }
    
    return [path];
  };

  const getOpenKeys = () => {
    const path = location.pathname;
    
    if (path.startsWith('/analytics/')) {
      return ['/analytics'];
    }
    
    return [];
  };

  return (
    <Sider
      width={250}
      style={{
        overflow: 'auto',
        height: '100vh',
        position: 'fixed',
        left: 0,
        top: 0,
        bottom: 0,
      }}
    >
      <div style={{ 
        height: 64, 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        background: 'rgba(255, 255, 255, 0.1)',
        borderBottom: '1px solid rgba(255, 255, 255, 0.1)'
      }}>
        <div style={{ 
          color: 'white', 
          fontSize: 16, 
          fontWeight: 'bold' 
        }}>
          Legal Edition
        </div>
      </div>
      
      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={getSelectedKeys()}
        defaultOpenKeys={getOpenKeys()}
        items={menuItems}
        onClick={handleMenuClick}
        style={{ borderRight: 0 }}
      />
    </Sider>
  );
};

export default Sidebar;