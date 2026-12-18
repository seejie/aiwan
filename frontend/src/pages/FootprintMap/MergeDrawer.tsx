import {
  CheckOutlined,
  CloseOutlined,
  DeleteOutlined,
  SearchOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import {
  App,
  Avatar,
  Badge,
  Button,
  Drawer,
  Empty,
  Input,
  List,
  Popconfirm,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import type { MergeOverview, UserSearchItem } from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  merges: MergeOverview;
  onChanged: () => Promise<void> | void;
  onSelectFriend?: (friendUserId: number) => void;
}

const STATUS_TAG: Record<string, { color: string; text: string }> = {
  pending: { color: 'processing', text: '待审批' },
  accepted: { color: 'success', text: '已同意' },
  rejected: { color: 'default', text: '已拒绝' },
};

export default function MergeDrawer({ open, onClose, merges, onChanged, onSelectFriend }: Props) {
  const { message } = App.useApp();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [noteByUser, setNoteByUser] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const pendingIncomingCount = merges.incoming.filter((r) => r.status === 'pending').length;

  const doSearch = useCallback(
    async (kw: string) => {
      setSearching(true);
      try {
        const list = await api.searchUsers(kw);
        setResults(list);
      } catch (e) {
        message.error((e as Error).message);
      } finally {
        setSearching(false);
      }
    },
    [message],
  );

  useEffect(() => {
    if (open) {
      doSearch(query);
    }
  }, [open, doSearch, query]);

  const sendRequest = async (u: UserSearchItem) => {
    setBusyId(u.id);
    try {
      await api.requestMerge(u.id, noteByUser[u.id] || '想和你合并旅游足迹，一起看看共同想去的地方');
      message.success('已向「' + u.nickname + '」发送轨迹合并请求');
      await onChanged();
      await doSearch(query);
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const respond = async (reqId: number, action: 'accept' | 'reject') => {
    setBusyId(reqId);
    try {
      await api.respondMerge(reqId, action);
      message.success(action === 'accept' ? '已同意合并请求，现在可以在地图上叠加查看了' : '已拒绝该合并请求');
      await onChanged();
      await doSearch(query);
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const removeMerge = async (reqId: number, tip: string) => {
    setBusyId(reqId);
    try {
      await api.deleteMerge(reqId);
      message.success(tip);
      await onChanged();
      await doSearch(query);
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Drawer
      title={
        <Space>
          <TeamOutlined />
          <span>好友轨迹与合并管理</span>
        </Space>
      }
      width={460}
      open={open}
      onClose={onClose}
      destroyOnClose={false}
    >
      <Tabs
        defaultActiveKey={pendingIncomingCount > 0 ? 'requests' : 'search'}
        items={[
          {
            key: 'search',
            label: (
              <span>
                <SearchOutlined /> 搜索用户
              </span>
            ),
            children: (
              <Space direction="vertical" style={{ width: '100%' }} size={12}>
                <Input.Search
                  allowClear
                  placeholder="输入用户名或昵称（例如 小红、xiaoming）"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onSearch={(v) => doSearch(v)}
                  loading={searching}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  合并前仅展示对方足迹概览；对方同意合并后，双方可在地图上勾选叠加轨迹与查看共同想去目的地。
                </Typography.Text>
                <List
                  loading={searching}
                  dataSource={results}
                  locale={{ emptyText: <Empty description="没有找到其他用户" /> }}
                  renderItem={(u) => (
                    <List.Item style={{ display: 'block', padding: '12px 0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Space>
                          <Avatar style={{ backgroundColor: u.avatar_color }}>{u.nickname.slice(0, 1)}</Avatar>
                          <div>
                            <div>
                              <b>{u.nickname}</b>{' '}
                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                @{u.username}
                              </Typography.Text>
                            </div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              已去 {u.visited_cities} 城 · 想去 {u.wishlist_cities} 城
                            </Typography.Text>
                          </div>
                        </Space>
                        <div>
                          {u.merge_status === 'accepted' && <Tag color="success">已合并</Tag>}
                          {u.merge_status === 'pending_sent' && (
                            <Space size={4}>
                              <Tag color="processing">等待对方同意</Tag>
                              {u.merge_request_id && (
                                <Button
                                  size="small"
                                  type="link"
                                  danger
                                  loading={busyId === u.merge_request_id}
                                  onClick={() => removeMerge(u.merge_request_id!, '已撤回合并请求')}
                                >
                                  撤回
                                </Button>
                              )}
                            </Space>
                          )}
                          {u.merge_status === 'pending_received' && u.merge_request_id && (
                            <Button
                              size="small"
                              type="primary"
                              icon={<CheckOutlined />}
                              loading={busyId === u.merge_request_id}
                              onClick={() => respond(u.merge_request_id!, 'accept')}
                            >
                              同意合并
                            </Button>
                          )}
                          {u.merge_status === 'none' && (
                            <Popconfirm
                              title={'向「' + u.nickname + '」发起合并请求'}
                              description={
                                <Input
                                  size="small"
                                  placeholder="可选附言，例如：一起看看共同想去哪儿"
                                  value={noteByUser[u.id] ?? ''}
                                  onChange={(e) => setNoteByUser((prev) => ({ ...prev, [u.id]: e.target.value }))}
                                  style={{ width: 240, marginTop: 6 }}
                                />
                              }
                              okText="发送请求"
                              cancelText="取消"
                              onConfirm={() => sendRequest(u)}
                            >
                              <Button size="small" type="primary" icon={<UserAddOutlined />} loading={busyId === u.id}>
                                请求合并
                              </Button>
                            </Popconfirm>
                          )}
                        </div>
                      </div>
                    </List.Item>
                  )}
                />
              </Space>
            ),
          },
          {
            key: 'requests',
            label: (
              <Badge count={pendingIncomingCount} size="small" offset={[8, 0]}>
                <span>合并请求</span>
              </Badge>
            ),
            children: (
              <Space direction="vertical" style={{ width: '100%' }} size={16}>
                <div>
                  <Typography.Text strong>我收到的请求（{merges.incoming.length}）</Typography.Text>
                  <List
                    size="small"
                    dataSource={merges.incoming}
                    locale={{ emptyText: '暂无收到的合并请求' }}
                    renderItem={(r) => (
                      <List.Item
                        actions={
                          r.status === 'pending'
                            ? [
                                <Button
                                  key="acc"
                                  size="small"
                                  type="primary"
                                  icon={<CheckOutlined />}
                                  loading={busyId === r.id}
                                  onClick={() => respond(r.id, 'accept')}
                                >
                                  同意
                                </Button>,
                                <Button
                                  key="rej"
                                  size="small"
                                  danger
                                  icon={<CloseOutlined />}
                                  loading={busyId === r.id}
                                  onClick={() => respond(r.id, 'reject')}
                                >
                                  拒绝
                                </Button>,
                              ]
                            : [<Tag key="st" color={STATUS_TAG[r.status]?.color}>{STATUS_TAG[r.status]?.text}</Tag>]
                        }
                      >
                        <List.Item.Meta
                          avatar={<Avatar style={{ backgroundColor: r.requester.avatar_color }}>{r.requester.nickname.slice(0, 1)}</Avatar>}
                          title={
                            <span>
                              {r.requester.nickname}{' '}
                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                @{r.requester.username}
                              </Typography.Text>
                            </span>
                          }
                          description={r.message || '请求与你合并旅游轨迹'}
                        />
                      </List.Item>
                    )}
                  />
                </div>

                <div>
                  <Typography.Text strong>我发出的请求（{merges.outgoing.length}）</Typography.Text>
                  <List
                    size="small"
                    dataSource={merges.outgoing}
                    locale={{ emptyText: '暂无发出的合并请求' }}
                    renderItem={(r) => (
                      <List.Item
                        actions={[
                          <Tag key="st" color={STATUS_TAG[r.status]?.color}>
                            {STATUS_TAG[r.status]?.text}
                          </Tag>,
                          ...(r.status === 'pending'
                            ? [
                                <Button
                                  key="cancel"
                                  size="small"
                                  type="link"
                                  danger
                                  loading={busyId === r.id}
                                  onClick={() => removeMerge(r.id, '已撤回合并请求')}
                                >
                                  撤回
                                </Button>,
                              ]
                            : []),
                        ]}
                      >
                        <List.Item.Meta
                          avatar={<Avatar style={{ backgroundColor: r.target.avatar_color }}>{r.target.nickname.slice(0, 1)}</Avatar>}
                          title={
                            <span>
                              {r.target.nickname}{' '}
                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                @{r.target.username}
                              </Typography.Text>
                            </span>
                          }
                          description={r.message || '请求合并旅游轨迹'}
                        />
                      </List.Item>
                    )}
                  />
                </div>
              </Space>
            ),
          },
          {
            key: 'friends',
            label: '已合并好友（' + merges.friends.length + '）',
            children: (
              <List
                dataSource={merges.friends}
                locale={{ emptyText: <Empty description="还没有已合并的好友，先去「搜索用户」发起请求吧" /> }}
                renderItem={(f) => (
                  <List.Item
                    actions={[
                      ...(onSelectFriend
                        ? [
                            <Button
                              key="show"
                              size="small"
                              type="link"
                              onClick={() => {
                                onSelectFriend(f.user.id);
                                onClose();
                              }}
                            >
                              叠加查看
                            </Button>,
                          ]
                        : []),
                      <Popconfirm
                        key="del"
                        title={'确定解除与「' + f.user.nickname + '」的轨迹合并吗？'}
                        okText="解除"
                        cancelText="取消"
                        onConfirm={() => removeMerge(f.merge_id, '已解除与「' + f.user.nickname + '」的合并关系')}
                      >
                        <Button size="small" type="text" danger icon={<DeleteOutlined />} loading={busyId === f.merge_id} />
                      </Popconfirm>,
                    ]}
                  >
                    <List.Item.Meta
                      avatar={<Avatar style={{ backgroundColor: f.user.avatar_color }}>{f.user.nickname.slice(0, 1)}</Avatar>}
                      title={
                        <span>
                          {f.user.nickname}{' '}
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            @{f.user.username}
                          </Typography.Text>
                        </span>
                      }
                      description={'已去 ' + f.visited_cities + ' 城 · 想去 ' + f.wishlist_cities + ' 城'}
                    />
                  </List.Item>
                )}
              />
            ),
          },
        ]}
      />
    </Drawer>
  );
}
