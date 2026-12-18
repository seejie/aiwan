import { LockOutlined, LoginOutlined, UserAddOutlined, UserOutlined } from '@ant-design/icons';
import { App, Avatar, Button, Card, Divider, Form, Input, Space, Tabs, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useAuth } from '../auth';

const DEMO_ACCOUNTS = [
  {
    username: 'xiaoming',
    password: '123456',
    nickname: '林小明',
    color: '#fa541c',
    desc: '已去 9 城 · 想去 8 城',
  },
  {
    username: 'xiaohong',
    password: '123456',
    nickname: '苏小红',
    color: '#722ed1',
    desc: '已去 9 城 · 想去 8 城',
  },
];

export default function AuthPage() {
  const { message } = App.useApp();
  const { login, register } = useAuth();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (values: { username: string; password: string }) => {
    setSubmitting(true);
    try {
      const u = await login(values.username, values.password);
      message.success('欢迎回来，' + u.nickname + '！');
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (values: { username: string; nickname?: string; password: string }) => {
    setSubmitting(true);
    try {
      const u = await register(values.username, values.password, values.nickname);
      message.success('注册成功，欢迎加入爱玩，' + u.nickname + '！');
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickLogin = async (username: string, password: string) => {
    setSubmitting(true);
    try {
      const u = await login(username, password);
      message.success('已切换至模拟账号「' + u.nickname + '」');
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #e6fffb 0%, #f0f5ff 55%, #fff2e8 100%)',
        padding: 24,
      }}
    >
      <Card
        style={{ width: 420, maxWidth: '100%', boxShadow: '0 12px 36px rgba(0, 0, 0, 0.08)', borderRadius: 16 }}
        styles={{ body: { padding: '28px 32px' } }}
      >
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>🧭 爱玩 aiwan</div>
          <Typography.Text type="secondary">记录中国足迹，与好友叠加轨迹，发现共同想去的目的地</Typography.Text>
        </div>

        <Tabs
          centered
          activeKey={tab}
          onChange={(k) => setTab(k as 'login' | 'register')}
          items={[
            {
              key: 'login',
              label: (
                <span>
                  <LoginOutlined /> 登录
                </span>
              ),
              children: (
                <Form layout="vertical" onFinish={handleLogin} autoComplete="off">
                  <Form.Item
                    name="username"
                    label="用户名"
                    rules={[{ required: true, message: '请输入用户名' }]}
                  >
                    <Input prefix={<UserOutlined />} placeholder="例如 xiaoming" size="large" />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    label="密码"
                    rules={[{ required: true, message: '请输入密码' }]}
                  >
                    <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" size="large" />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" block size="large" loading={submitting}>
                    登录
                  </Button>
                </Form>
              ),
            },
            {
              key: 'register',
              label: (
                <span>
                  <UserAddOutlined /> 注册
                </span>
              ),
              children: (
                <Form layout="vertical" onFinish={handleRegister} autoComplete="off">
                  <Form.Item
                    name="username"
                    label="用户名"
                    rules={[
                      { required: true, message: '请输入用户名' },
                      { pattern: /^[a-zA-Z0-9_]{3,32}$/, message: '3-32 位字母、数字或下划线' },
                    ]}
                  >
                    <Input prefix={<UserOutlined />} placeholder="3-32 位字母、数字或下划线" size="large" />
                  </Form.Item>
                  <Form.Item name="nickname" label="昵称（可选）">
                    <Input placeholder="在地图和好友列表中显示的名称" size="large" />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    label="密码"
                    rules={[
                      { required: true, message: '请设置密码' },
                      { min: 4, message: '密码至少 4 位' },
                    ]}
                  >
                    <Input.Password prefix={<LockOutlined />} placeholder="至少 4 位字符" size="large" />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" block size="large" loading={submitting}>
                    注册并进入
                  </Button>
                </Form>
              ),
            },
          ]}
        />

        <Divider style={{ margin: '20px 0 12px' }}>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            一键体验 · 模拟账号（密码均为 123456）
          </Typography.Text>
        </Divider>

        <Space direction="vertical" style={{ width: '100%' }} size={8}>
          {DEMO_ACCOUNTS.map((acc) => (
            <Button
              key={acc.username}
              block
              disabled={submitting}
              onClick={() => quickLogin(acc.username, acc.password)}
              style={{
                height: 'auto',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                textAlign: 'left',
              }}
            >
              <Space>
                <Avatar size="small" style={{ backgroundColor: acc.color }}>
                  {acc.nickname.slice(0, 1)}
                </Avatar>
                <span>
                  <b>{acc.nickname}</b>{' '}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    @{acc.username}
                  </Typography.Text>
                </span>
              </Space>
              <Tag color="default" style={{ margin: 0 }}>
                {acc.desc}
              </Tag>
            </Button>
          ))}
        </Space>
      </Card>
    </div>
  );
}
