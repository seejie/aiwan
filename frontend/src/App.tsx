import {
  CarryOutOutlined,
  EnvironmentOutlined,
  PictureOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { Layout, Menu, Typography } from 'antd';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import FootprintMap from './pages/FootprintMap';
import Placeholder from './pages/Placeholder';

const { Sider, Header, Content } = Layout;

const MENUS = [
  { key: '/footprint', label: '足迹地图', icon: <EnvironmentOutlined /> },
  { key: '/plans', label: '旅行计划', icon: <CarryOutOutlined /> },
  { key: '/albums', label: '游记相册', icon: <PictureOutlined /> },
  { key: '/settings', label: '设置', icon: <SettingOutlined /> },
];

export default function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = MENUS.find((m) => pathname.startsWith(m.key));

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
        <Header style={{ background: '#fff', padding: '0 20px', borderBottom: '1px solid #f0f0f0', height: 56, lineHeight: '56px' }}>
          <Typography.Title level={5} style={{ margin: 0, lineHeight: '56px' }}>
            {current?.label}
          </Typography.Title>
        </Header>
        <Content style={{ overflow: 'auto', minHeight: 0 }}>
          <Routes>
            <Route path="/" element={<Navigate to="/footprint" replace />} />
            <Route path="/footprint" element={<FootprintMap />} />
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
