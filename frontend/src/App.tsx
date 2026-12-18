import {
  BellOutlined,
  CarryOutOutlined,
  EnvironmentOutlined,
  LogoutOutlined,
  PictureOutlined,
  SettingOutlined,
  SwapOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { App as AntApp, Avatar, Badge, Button, Dropdown, Layout, Menu, Space, Spin, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api';
import { useAuth } from './auth';
import AuthPage from './pages/AuthPage';
import FootprintMap from './pages/FootprintMap';
import HsrTool from './pages/HsrTool';
import Placeholder from './pages/Placeholder';

const { Sider, Header, Content } = Layout;

const MENUS = [
  { key: '/footprint', label: '足迹地图', icon: <EnvironmentOutlined /> },
  { key: '/hsr', label: '高铁工具', icon: <ThunderboltOutlined /> },
  { key: '/plans', label: '旅行计划', icon: <CarryOutOutlined /> },
  { key: '/albums', label: '游记相册', icon: <PictureOutlined /> },
  { key: '/settings', label: '设置', icon: <SettingOutlined /> },
];

export default function App() {
  const { message } = AntApp.useApp();
  const { user, loading, login, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setPendingCount(0);
      return;
    }
    let cancelled = false;
    const poll = () => {
      api
        .listMerges()
        .then((res) => {
          if (!cancelled) {
            setPendingCount(res.incoming.filter((r) => r.status === 'pending').length);
          }
        })
        .catch(() => {
          /* ignore */
        });
    };
    poll();
    const timer = window.setInterval(poll, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user, pathname]);

  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Spin size="large" tip="正在加载账号状态…"><div style={{ padding: 40 }} /></Spin>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const current = MENUS.find((m) => pathname.startsWith(m.key));

  const switchDemo = async (username: string) => {
    try {
      const u = await login(username, '123456');
      message.success('已切换至「' + u.nickname + '」');
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const userMenuItems = [
    {
      key: 'switch-xiaoming',
      icon: <SwapOutlined />,
      label: '快速切换：林小明 (@xiaoming)',
      disabled: user.username === 'xiaoming',
      onClick: () => switchDemo('xiaoming'),
    },
    {
      key: 'switch-xiaohong',
      icon: <SwapOutlined />,
      label: '快速切换：苏小红 (@xiaohong)',
      disabled: user.username === 'xiaohong',
      onClick: () => switchDemo('xiaohong'),
    },
    { type: 'divider' as const },
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      danger: true,
      onClick: async () => {
        await logout();
        message.info('已退出登录');
      },
    },
  ];

  return (
    <Layout style={{ height: '100%' }}>
      <Sider theme="light" width={200} breakpoint="lg" collapsedWidth={64} style={{ borderRight: '1px solid #f0f0f0' }}>
        <div style={{ height: 56, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 600 }}>
          🧭 爱玩
        </div>
        <Menu
          mode="inline"
          selectedKeys={[current?.key ?? '/footprint']}
          items={MENUS}
          onClick={({ key }) => navigate(key)}
          style={{ borderInlineEnd: 0 }}
        />
      </Sider>
      <Layout style={{ minWidth: 0 }}>
        <Header
          style={{
            background: '#fff',
            padding: '0 20px',
            borderBottom: '1px solid #f0f0f0',
            height: 56,
            lineHeight: '56px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography.Title level={5} style={{ margin: 0, lineHeight: '56px' }}>
            {current?.label}
          </Typography.Title>

          <Space size={16}>
            <Badge count={pendingCount} size="small">
              <Button
                type="text"
                icon={<BellOutlined />}
                onClick={() => navigate('/footprint?openMerge=1')}
              >
                合并请求
              </Button>
            </Badge>

            <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
              <Space style={{ cursor: 'pointer' }}>
                <Avatar size="small" style={{ backgroundColor: user.avatar_color }}>
                  {user.nickname.slice(0, 1)}
                </Avatar>
                <span style={{ fontWeight: 500 }}>{user.nickname}</span>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  @{user.username}
                </Typography.Text>
              </Space>
            </Dropdown>
          </Space>
        </Header>
        <Content style={{ overflow: 'auto', minHeight: 0 }}>
          <Routes>
            <Route path="/" element={<Navigate to="/footprint" replace />} />
            <Route path="/footprint" element={<FootprintMap />} />
            <Route path="/hsr" element={<HsrTool />} />
            <Route path="/plans" element={<Placeholder title="旅行计划" />} />
            <Route path="/albums" element={<Placeholder title="游记相册" />} />
            <Route path="/settings" element={<Placeholder title="设置" />} />
            <Route path="*" element={<Navigate to="/footprint" replace />} />
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}
