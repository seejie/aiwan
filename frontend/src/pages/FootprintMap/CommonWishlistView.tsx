import { ArrowLeftOutlined, HeartOutlined, TeamOutlined } from '@ant-design/icons';
import { App, Avatar, Button, Card, Empty, List, Segmented, Space, Spin, Statistic, Tag, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import {
  NATIONAL_MAP,
  loadCounties,
  type GeoFC,
  type GeoIndexItem,
} from '../../geo';
import type { CommonWishlistItem, CommonWishlistResponse, FriendItem, User } from '../../types';
import MapView, { resolveCommonColor, type MarkerDatum } from './MapView';

interface CityView {
  adcode: string;
  name: string;
  province: string;
}

interface Props {
  currentUser: User;
  friends: FriendItem[];
  national: GeoFC | null;
  index: GeoIndexItem[];
  onOpenMerge: () => void;
}

export default function CommonWishlistView({ currentUser, friends, national, index, onOpenMerge }: Props) {
  const { message } = App.useApp();
  const [selectedIds, setSelectedIds] = useState<number[]>([currentUser.id, ...friends.map((f) => f.user.id)]);
  const [filterMode, setFilterMode] = useState<'all' | 'min2'>('all');
  const [data, setData] = useState<CommonWishlistResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState<CityView | null>(null);
  const [cityGeo, setCityGeo] = useState<GeoFC | null>(null);
  const [highlightAdcode, setHighlightAdcode] = useState<string | null>(null);

  useEffect(() => {
    const validSet = new Set([currentUser.id, ...friends.map((f) => f.user.id)]);
    setSelectedIds((prev) => {
      const kept = prev.filter((id) => validSet.has(id));
      if (kept.length < 2 && validSet.size >= 2) {
        return Array.from(validSet);
      }
      if (!kept.includes(currentUser.id)) kept.unshift(currentUser.id);
      return kept;
    });
  }, [currentUser.id, friends]);

  const fetchCommon = useCallback(async () => {
    if (selectedIds.length < 2) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getCommonWishlist(selectedIds, {
        minCount: 2,
        allRequired: filterMode === 'all',
      });
      setData(res);
    } catch (e) {
      message.error('加载共同想去目的地失败：' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [selectedIds, filterMode, message]);

  useEffect(() => {
    fetchCommon();
  }, [fetchCommon]);

  useEffect(() => {
    setCityGeo(null);
    if (!view) return;
    loadCounties(view.adcode)
      .then(setCityGeo)
      .catch((e: Error) => {
        message.error('区县地图加载失败：' + e.message);
        setView(null);
      });
  }, [view, message]);

  const indexByCode = useMemo(() => new Map(index.map((i) => [i.adcode, i])), [index]);
  const geo = view ? cityGeo : national;

  const toggleMember = (uid: number) => {
    setSelectedIds((prev) => {
      if (prev.includes(uid)) {
        if (prev.length <= 2) {
          message.info('共同想去视图至少需要选择 2 位成员');
          return prev;
        }
        return prev.filter((id) => id !== uid);
      }
      return [...prev, uid];
    });
  };

  const items = data?.items ?? [];
  const visibleItems = useMemo(() => {
    if (!view) return items;
    return items.filter((i) => i.level === 'county' && i.parent_name === view.name);
  }, [items, view]);

  const markers = useMemo<MarkerDatum[]>(() => {
    if (view) return [];
    const out: MarkerDatum[] = [];
    for (const item of items) {
      if (item.level !== 'county') continue;
      const it = indexByCode.get(item.adcode);
      if (!it) continue;
      out.push({
        name: item.name,
        lng: it.center[0],
        lat: it.center[1],
        mode: 'wishlist',
        kind: 'county',
        color: resolveCommonColor(item),
        tooltipHtml:
          '<b>' +
          item.name +
          '（区县）</b><br/><span style="color:#722ed1">' +
          item.count +
          '/' +
          item.total_users +
          ' 人想去</span>：' +
          item.users.map((u) => u.nickname).join('、'),
      });
    }
    return out;
  }, [items, view, indexByCode]);

  const handleRegionClick = (name: string) => {
    if (!geo) return;
    const props = geo.features.find((f) => f.properties.name === name)?.properties;
    if (!props) return;
    setHighlightAdcode(props.adcode);
    if (!view && props.hasChildren) {
      const hasCountyCommon = items.some((i) => i.level === 'county' && i.parent_name === props.name);
      if (hasCountyCommon) {
        setView({ adcode: props.adcode, name: props.name, province: props.province });
      }
    }
  };

  const focusItem = (item: CommonWishlistItem) => {
    setHighlightAdcode(item.adcode);
    if (item.level === 'county') {
      const it = indexByCode.get(item.adcode);
      if (it?.parent) {
        const parentCity = indexByCode.get(it.parent);
        if (parentCity && parentCity.hasChildren) {
          setView({ adcode: parentCity.adcode, name: parentCity.name, province: parentCity.province });
        }
      }
    } else if (view) {
      setView(null);
    }
  };

  if (friends.length === 0) {
    return (
      <Card style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Space direction="vertical" size={4}>
              <Typography.Text strong>还没有已合并的好友，暂时无法比对「共同想去」</Typography.Text>
              <Typography.Text type="secondary">
                先搜索其他用户（例如模拟账号「林小明」或「苏小红」）并完成轨迹合并，即可一键发现大家共同想去的目的地。
              </Typography.Text>
            </Space>
          }
        >
          <Button type="primary" icon={<TeamOutlined />} onClick={onOpenMerge}>
            搜索好友并请求合并
          </Button>
        </Empty>
      </Card>
    );
  }

  const allMembers = [
    { user: currentUser, isSelf: true },
    ...friends.map((f) => ({ user: f.user, isSelf: false })),
  ];
  const fullConsensusCount = items.filter((i) => i.count === (data?.total_users ?? 0)).length;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
      <Card size="small" styles={{ body: { padding: '10px 14px' } }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Space wrap size={[8, 8]}>
            <Typography.Text strong style={{ fontSize: 13 }}>
              <HeartOutlined style={{ color: '#722ed1', marginRight: 4 }} />
              参与比对成员：
            </Typography.Text>
            {allMembers.map(({ user, isSelf }) => {
              const checked = selectedIds.includes(user.id);
              return (
                <Tag
                  key={user.id}
                  onClick={() => toggleMember(user.id)}
                  style={{
                    cursor: 'pointer',
                    userSelect: 'none',
                    padding: '2px 10px',
                    borderRadius: 16,
                    borderColor: checked ? user.avatar_color : '#d9d9d9',
                    backgroundColor: checked ? user.avatar_color : '#fafafa',
                    color: checked ? '#fff' : '#666',
                  }}
                >
                  {checked ? '✓ ' : '+ '}
                  {user.nickname}
                  {isSelf ? '（我）' : ''}
                </Tag>
              );
            })}
          </Space>

          <Space wrap>
            <Segmented
              value={filterMode}
              onChange={(v) => setFilterMode(v as 'all' | 'min2')}
              options={[
                { value: 'all', label: '全员都想去' },
                { value: 'min2', label: '至少 2 人想去（热力）' },
              ]}
            />
          </Space>
        </div>
      </Card>

      <div style={{ flex: 1, display: 'flex', gap: 12, minHeight: 0 }}>
        <Card
          size="small"
          style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}
          styles={{ body: { flex: 1, minHeight: 0, padding: 0, position: 'relative' } }}
          title={
            view ? (
              <Space>
                <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => setView(null)}>
                  返回全国
                </Button>
                <span>共同想去 · {view.name}（区县）</span>
              </Space>
            ) : (
              '共同想去目的地地图'
            )
          }
          extra={
            <Space size={12} style={{ fontSize: 12 }}>
              <span>
                <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#722ed1', marginRight: 4 }} />
                全员想去
              </span>
              <span>
                <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#1677ff', marginRight: 4 }} />
                多人重合
              </span>
              <span>
                <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#69b1ff', marginRight: 4 }} />
                2人想去
              </span>
            </Space>
          }
        >
          {geo ? (
            <MapView
              mapName={view ? 'common-city-' + view.adcode : NATIONAL_MAP + '-common'}
              geo={geo}
              renderMode="common"
              commonItems={items}
              highlightAdcode={highlightAdcode}
              markers={markers}
              showLabel={!!view}
              onRegionClick={handleRegionClick}
            />
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Spin tip="地图加载中…"><div style={{ padding: 40 }} /></Spin>
            </div>
          )}
        </Card>

        <Card
          size="small"
          style={{ width: 360, flexShrink: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}
          styles={{ body: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: 12, gap: 12 } }}
          title={<span>共同想去榜单（{visibleItems.length}）</span>}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, background: '#fafafa', padding: 10, borderRadius: 8 }}>
            <Statistic title="参与人数" value={selectedIds.length} valueStyle={{ fontSize: 18 }} />
            <Statistic title="命中目的地" value={items.length} valueStyle={{ fontSize: 18, color: '#1677ff' }} />
            <Statistic title="全员一致" value={fullConsensusCount} valueStyle={{ fontSize: 18, color: '#722ed1' }} />
          </div>

          <div style={{ flex: 1, overflow: 'auto' }}>
            {loading ? (
              <div style={{ textAlign: 'center', padding: 32 }}>
                <Spin />
              </div>
            ) : visibleItems.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={view ? '该城市下暂无共同想去的区县' : '当前筛选条件下暂无共同想去的目的地'}
              />
            ) : (
              <List
                dataSource={visibleItems}
                renderItem={(item) => {
                  const selected = highlightAdcode === item.adcode;
                  const idxItem = indexByCode.get(item.adcode);
                  const isFull = item.count === item.total_users;
                  return (
                    <List.Item
                      onClick={() => focusItem(item)}
                      style={{
                        cursor: 'pointer',
                        padding: '10px 10px',
                        marginBottom: 8,
                        borderRadius: 8,
                        border: selected ? '1px solid #faad14' : '1px solid #f0f0f0',
                        backgroundColor: selected ? '#fffbe6' : '#fff',
                        display: 'block',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <Space size={6}>
                          <b style={{ fontSize: 14 }}>{item.name}</b>
                          <Tag style={{ margin: 0 }} color={item.level === 'city' ? 'blue' : 'cyan'}>
                            {item.level === 'city' ? '市' : '区县'}
                          </Tag>
                          {item.province && (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {item.province}
                            </Typography.Text>
                          )}
                        </Space>
                        <Tag color={isFull ? 'purple' : 'geekblue'} style={{ margin: 0 }}>
                          {item.count}/{item.total_users} 人想去
                        </Tag>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <Space size={[4, 4]} wrap>
                          {item.users.map((u) => (
                            <Tag key={u.id} style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Avatar size={14} style={{ backgroundColor: u.avatar_color, fontSize: 10 }}>
                                {u.nickname.slice(0, 1)}
                              </Avatar>
                              <span>{u.nickname}</span>
                            </Tag>
                          ))}
                        </Space>
                        {!view && item.level === 'city' && idxItem?.hasChildren && (
                          <Button
                            size="small"
                            type="link"
                            style={{ padding: 0 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setView({ adcode: idxItem.adcode, name: idxItem.name, province: idxItem.province });
                            }}
                          >
                            看区县 →
                          </Button>
                        )}
                      </div>
                    </List.Item>
                  );
                }}
              />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
