import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { Layout } from 'antd';
import Dashboard from './components/Dashboard/Dashboard';
import Sidebar from './components/Layout/Sidebar';
import Header from './components/Layout/Header';
import Analytics from './components/Analytics/Analytics';
import LiveIntelligence from './components/LiveIntelligence/LiveIntelligence';
import { WebSocketProvider } from './contexts/WebSocketContext';

const { Content } = Layout;

function App() {
  return (
    <WebSocketProvider>
      <Layout style={{ minHeight: '100vh' }}>
        <Sidebar />
        <Layout>
          <Header />
          <Content style={{ margin: '24px 16px 0', overflow: 'initial' }}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/live-intelligence" element={<LiveIntelligence />} />
            </Routes>
          </Content>
        </Layout>
      </Layout>
    </WebSocketProvider>
  );
}

export default App;