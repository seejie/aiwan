import {
  ArrowLeftOutlined,
  CompassOutlined,
  HeartOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Button,
  Card,
  Segmented,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { MODE_META, otherMode } from '../../constants';
import {
  NATIONAL_MAP,
  loadCounties,
  loadIndex,
  loadNational,
  type GeoFC,
  type GeoIndexItem,
  type GeoProps,
} from '../../geo';
import type { MergeOverview, Mode, OverlayRegionItem, OverlayResponse, Region, Spot, Stats } from '../../types';
import CommonWishlistView from './CommonWishlistView';
import MapView, { resolveOverlayColor, type MarkerDatum } from './MapView';
import MergeDrawer from './MergeDrawer';
import OverlaySidePanel from './OverlaySidePanel';
import SidePanel from './SidePanel';

type Tool = 'light' | 'drill';
type MainTab = 'overlay' | 'common';
interface CityView {
  adcode: string;
  name: string;
  province: string;
}
interface PopoverState {
  props: GeoProps;
  region?: Region;
  overlayItem?: OverlayRegionItem;
  x: number;
  y: number;
}

export default function FootprintMap() {
  const { message } = App.useApp();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [mainTab, setMainTab] = useState<MainTab>('overlay');
  const [mode, setMode] = useState<Mode>('visited');
  const [overlayFilter, setOverlayFilter] = useState<'all' | Mode>('all');
  const [tool, setTool] = useState<Tool>('light');

  const [national, setNational] = useState<GeoFC | null>(null);
  const [index, setIndex] = useState<GeoIndexItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<CityView | null>(null);
  const [cityGeo, setCityGeo] = useState<GeoFC | null>(null);

  const [regions, setRegions] = useState<Region[]>([]);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [merges, setMerges] = useState<MergeOverview>({ incoming: [], outgoing: [], friends: [] });
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>(user ? [user.id] : []);
  const [overlayData, setOverlayData] = useState<OverlayResponse | null>(null);

  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [mergeDrawerOpen, setMergeDrawerOpen] = useState(false);

  // 支持从顶部栏角标一键打开合并抽屉或切换共同想去视图
  useEffect(() => {
    if (searchParams.get('openMerge') === '1') {
      setMergeDrawerOpen(true);
      searchParams.delete('openMerge');
      setSearchParams(searchParams, { replace: true });
    }
    if (searchParams.get('tab') === 'common') {
      setMainTab('common');
      searchParams.delete('tab');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const refreshPersonal = useCallback(async () => {
    try {
      const [r, s, st, m] = await Promise.all([
        api.listRegions(),
        api.listSpots(),
        api.stats(),
        api.listMerges(),
      ]);
      setRegions(r);
      setSpots(s);
      setStats(st);
      setMerges(m);
    } catch (e) {
      message.error('加载足迹数据失败：' + (e as Error).message);
    }
  }, [message]);

  // 切换账号时重置选中成员和视图
  useEffect(() => {
    if (!user) return;
    setSelectedUserIds([user.id]);
    setOverlayData(null);
    setPopover(null);
    refreshPersonal();
  }, [user, refreshPersonal]);

  // 清理已解除合并的好友 ID
  useEffect(() => {
    if (!user) return;
    const allowed = new Set([user.id, ...merges.friends.map((f) => f.user.id)]);
    setSelectedUserIds((prev) => {
      const next = prev.filter((id) => allowed.has(id));
      return next.length > 0 ? next : [user.id];
    });
  }, [user, merges.friends]);

  // 首次加载地图 GeoJSON
  useEffect(() => {
    Promise.all([loadNational(), loadIndex()])
      .then(([n, i]) => {
        setNational(n);
        setIndex(i);
      })
      .catch((e: Error) => setLoadError(e.message));
  }, []);

  const isOverlayMode = useMemo(() => {
    if (!user) return false;
    return selectedUserIds.length > 1 || (selectedUserIds.length === 1 && selectedUserIds[0] !== user.id);
  }, [selectedUserIds, user]);

  const refreshOverlay = useCallback(async () => {
    if (!isOverlayMode || selectedUserIds.length === 0) {
      setOverlayData(null);
      return;
    }
    try {
      const res = await api.getOverlay(selectedUserIds, overlayFilter);
      setOverlayData(res);
    } catch (e) {
      message.error('加载多人叠加数据失败：' + (e as Error).message);
    }
  }, [isOverlayMode, selectedUserIds, overlayFilter, message]);

  useEffect(() => {
    refreshOverlay();
  }, [refreshOverlay]);

  useEffect(() => {
    setCityGeo(null);
    setPopover(null);
    if (!view) return;
    loadCounties(view.adcode)
      .then(setCityGeo)
      .catch((e: Error) => {
        message.error('区县地图加载失败：' + e.message);
        setView(null);
      });
  }, [view, message]);

  const geo = view ? cityGeo : national;
  const regionByCode = useMemo(() => new Map(regions.map((r) => [r.adcode, r])), [regions]);
  const overlayByCode = useMemo(
    () => new Map((overlayData?.regions ?? []).map((r) => [r.adcode, r])),
    [overlayData],
  );
  const indexByCode = useMemo(() => new Map(index.map((i) => [i.adcode, i])), [index]);

  const markers = useMemo<MarkerDatum[]>(() => {
    if (view) return [];
    const out: MarkerDatum[] = [];
    if (isOverlayMode && overlayData) {
      for (const item of overlayData.regions) {
        if (item.level !== 'county') continue;
        const it = indexByCode.get(item.adcode);
        if (!it) continue;
        out.push({
          name: item.name,
          lng: it.center[0],
          lat: it.center[1],
          mode: item.visited_user_ids.length > 0 ? 'visited' : 'wishlist',
          kind: 'county',
          color: resolveOverlayColor(item, user?.id),
          tooltipHtml:
            '<b>' +
            item.name +
            '（区县）</b>' +
            item.entries
              .map(
                (e) =>
                  '<br/>' +
                  e.nickname +
                  '：<b style="color:' +
                  MODE_META[e.mode].color +
                  '">' +
                  MODE_META[e.mode].label +
                  '</b>',
              )
              .join(''),
        });
      }
      return out;
    }
    for (const r of regions) {
      if (r.level !== 'county') continue;
      const it = indexByCode.get(r.adcode);
      if (it) out.push({ name: r.name, lng: it.center[0], lat: it.center[1], mode: r.mode, kind: 'county' });
    }
    return out;
  }, [regions, view, indexByCode, isOverlayMode, overlayData, user]);

  const refreshAll = useCallback(async () => {
    await refreshPersonal();
    if (isOverlayMode) await refreshOverlay();
  }, [refreshPersonal, refreshOverlay, isOverlayMode]);

  const lightRegion = async (p: GeoProps | GeoIndexItem, m: Mode) => {
    try {
      await api.upsertRegion({
        adcode: p.adcode,
        name: p.name,
        level: p.level,
        mode: m,
        province: p.province || null,
        parent_name: p.parentName || null,
      });
      await refreshAll();
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const removeRegion = async (r: Region) => {
    try {
      await api.deleteRegion(r.adcode);
      await refreshAll();
      message.success('已取消点亮「' + r.name + '」');
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const switchRegion = async (r: Region, m: Mode) => {
    try {
      await api.setRegionMode(r.adcode, m);
      await refreshAll();
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const handleRegionClick = (name: string, x: number, y: number) => {
    if (!geo) return;
    const props = geo.features.find((f) => f.properties.name === name)?.properties;
    if (!props) return;
    if (tool === 'drill') {
      if (!view && props.hasChildren) setView({ adcode: props.adcode, name: props.name, province: props.province });
      else message.info(view ? '已经是最细的区县级别了' : '「' + props.name + '」没有下辖区县数据');
      return;
    }
    const myExisting = regionByCode.get(props.adcode);
    if (isOverlayMode) {
      setPopover({ props, region: myExisting, overlayItem: overlayByCode.get(props.adcode), x, y });
      return;
    }
    if (myExisting) {
      setPopover({ props, region: myExisting, x, y });
    } else {
      setPopover(null);
      lightRegion(props, mode).then(() => message.success('已点亮「' + props.name + '」· ' + MODE_META[mode].label));
    }
  };

  const toggleOverlayMember = (uid: number) => {
    setSelectedUserIds((prev) => {
      if (prev.includes(uid)) {
        if (prev.length === 1) {
          message.info('至少需要保留一位成员');
          return prev;
        }
        return prev.filter((id) => id !== uid);
      }
      return [...prev, uid];
    });
  };

  const searchOptions = useMemo(
    () =>
      index.map((i) => ({
        value: i.adcode,
        search: i.name + i.province + i.parentName,
        label:
          i.name +
          '　' +
          (i.level === 'county' ? i.parentName + '·' : '') +
          i.province +
          (i.level === 'county' ? '（区县）' : '（市）'),
      })),
    [index],
  );

  const onSearchSelect = async (adcode: string) => {
    const it = indexByCode.get(adcode);
    if (!it) return;
    const cur = regionByCode.get(adcode);
    if (cur && cur.mode === mode) {
      message.info('「' + it.name + '」已经是' + MODE_META[mode].label + '了');
      return;
    }
    await lightRegion(it, mode);
    message.success('已点亮「' + it.name + '」· ' + MODE_META[mode].label);
  };

  if (loadError) {
    return (
      <Alert
        style={{ margin: 24 }}
        type="warning"
        showIcon
        message="还没有地图数据"
        description={
          <>
            请先在 frontend 目录运行 <code>npm run geo</code> 下载行政区划数据，然后刷新页面。
            <br />
            （错误信息：{loadError}）
          </>
        }
      />
    );
  }

  if (!user) return null;

  const pendingIncoming = merges.incoming.filter((r) => r.status === 'pending').length;
  const allMembers = [
    { user, isSelf: true },
    ...merges.friends.map((f) => ({ user: f.user, isSelf: false })),
  ];

  const popoverCard = popover && (
    <Card
      size="small"
      style={{
        position: 'absolute',
        left: Math.max(8, Math.min(popover.x + 8, 520)),
        top: Math.max(8, popover.y + 8),
        zIndex: 10,
        width: 240,
        boxShadow: '0 4px 16px rgba(0,0,0,.18)',
      }}
      title={
        <Space size={6}>
          <span>{popover.props.name}</span>
          {popover.region && <Tag color={MODE_META[popover.region.mode].color}>我：{MODE_META[popover.region.mode].label}</Tag>}
        </Space>
      }
      extra={<a onClick={() => setPopover(null)}>关闭</a>}
    >
      <Space direction="vertical" style={{ width: '100%' }} size={8}>
        {popover.overlayItem && popover.overlayItem.entries.length > 0 && (
          <div style={{ fontSize: 12, background: '#fafafa', padding: '6px 8px', borderRadius: 6 }}>
            {popover.overlayItem.entries.map((e) => (
              <div key={e.user_id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <span>{e.nickname}</span>
                <b style={{ color: MODE_META[e.mode].color }}>{MODE_META[e.mode].label}</b>
              </div>
            ))}
          </div>
        )}
        {popover.region ? (
          <>
            <Button
              block
              size="small"
              onClick={() => {
                switchRegion(popover.region!, otherMode(popover.region!.mode));
                setPopover(null);
              }}
            >
              我的标记改为「{MODE_META[otherMode(popover.region.mode)].label}」
            </Button>
            <Button
              block
              size="small"
              danger
              onClick={() => {
                removeRegion(popover.region!);
                setPopover(null);
              }}
            >
              取消我的点亮
            </Button>
          </>
        ) : (
          <Space style={{ width: '100%' }}>
            <Button
              size="small"
              type="primary"
              onClick={() => {
                lightRegion(popover.props, 'visited');
                setPopover(null);
              }}
            >
              我已去
            </Button>
            <Button
              size="small"
              onClick={() => {
                lightRegion(popover.props, 'wishlist');
                setPopover(null);
              }}
            >
              我想去
            </Button>
          </Space>
        )}
        {!view && popover.props.hasChildren && (
          <Button
            block
            size="small"
            type="link"
            onClick={() => setView({ adcode: popover.props.adcode, name: popover.props.name, province: popover.props.province })}
          >
            查看下辖区县 →
          </Button>
        )}
      </Space>
    </Card>
  );

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: 16, gap: 12, boxSizing: 'border-box', minHeight: 580 }}>
      {/* 顶层视图切换 + 好友合并入口 */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Segmented
          size="large"
          value={mainTab}
          onChange={(v) => setMainTab(v as MainTab)}
          options={[
            {
              value: 'overlay',
              label: (
                <Space size={6}>
                  <CompassOutlined />
                  <span>足迹叠加地图</span>
                </Space>
              ),
            },
            {
              value: 'common',
              label: (
                <Space size={6}>
                  <HeartOutlined />
                  <span>共同想去目的地</span>
                </Space>
              ),
            },
          ]}
        />

        <Space>
          <Badge count={pendingIncoming} size="small">
            <Button type={pendingIncoming > 0 ? 'primary' : 'default'} icon={<TeamOutlined />} onClick={() => setMergeDrawerOpen(true)}>
              搜索好友与合并（{merges.friends.length} 位已合并）
            </Button>
          </Badge>
        </Space>
      </div>

      {mainTab === 'common' ? (
        <CommonWishlistView
          currentUser={user}
          friends={merges.friends}
          national={national}
          index={index}
          onOpenMerge={() => setMergeDrawerOpen(true)}
        />
      ) : (
        <>
          {/* 成员叠加选择条 + 点亮控制栏 */}
          <Card size="small" styles={{ body: { padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 8 } }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Space wrap size={[6, 6]}>
                <Typography.Text strong style={{ fontSize: 13 }}>
                  叠加成员：
                </Typography.Text>
                {allMembers.map(({ user: m, isSelf }) => {
                  const checked = selectedUserIds.includes(m.id);
                  return (
                    <Tag
                      key={m.id}
                      onClick={() => toggleOverlayMember(m.id)}
                      style={{
                        cursor: 'pointer',
                        userSelect: 'none',
                        padding: '2px 10px',
                        borderRadius: 16,
                        borderColor: checked ? m.avatar_color : '#d9d9d9',
                        backgroundColor: checked ? m.avatar_color : '#fafafa',
                        color: checked ? '#fff' : '#666',
                      }}
                    >
                      {checked ? '✓ ' : '+ '}
                      {m.nickname}
                      {isSelf ? '（我）' : ''}
                    </Tag>
                  );
                })}
                {merges.friends.length === 0 && (
                  <Button size="small" type="link" onClick={() => setMergeDrawerOpen(true)}>
                    + 搜索其他用户并请求合并轨迹
                  </Button>
                )}
              </Space>

              {isOverlayMode && (
                <Space wrap size={8}>
                  <Tag color="purple" style={{ margin: 0 }}>
                    多人叠加模式（已选 {selectedUserIds.length} 人）
                  </Tag>
                  <Segmented
                    size="small"
                    value={overlayFilter}
                    onChange={(v) => setOverlayFilter(v as 'all' | Mode)}
                    options={[
                      { value: 'all', label: '全部' },
                      { value: 'visited', label: '仅看已去' },
                      { value: 'wishlist', label: '仅看想去' },
                    ]}
                  />
                </Space>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Space wrap size={[12, 8]}>
                {!isOverlayMode && (
                  <Segmented
                    value={mode}
                    onChange={(v) => setMode(v as Mode)}
                    options={(Object.keys(MODE_META) as Mode[]).map((m) => ({
                      value: m,
                      label: (
                        <Space size={4}>
                          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: MODE_META[m].color }} />
                          <span>{MODE_META[m].label}</span>
                        </Space>
                      ),
                    }))}
                  />
                )}
                <Segmented
                  value={tool}
                  onChange={(v) => {
                    setTool(v as Tool);
                    setPopover(null);
                  }}
                  options={[
                    { value: 'light', label: isOverlayMode ? '点击查看/标记' : '点击点亮' },
                    { value: 'drill', label: '点击下钻区县' },
                  ]}
                />
                {!isOverlayMode && (
                  <Select
                    showSearch
                    allowClear
                    value={null}
                    placeholder="搜索城市或区县快速点亮…"
                    style={{ width: 240 }}
                    options={searchOptions}
                    filterOption={(input, opt) => (opt?.search ?? '').includes(input.trim())}
                    onSelect={(v) => v && onSearchSelect(v as string)}
                  />
                )}
              </Space>

              {isOverlayMode && (
                <Space size={10} style={{ fontSize: 12 }} wrap>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#cf1322', marginRight: 4 }} />共同已去</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#2f54eb', marginRight: 4 }} />共同想去</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#faad14', marginRight: 4 }} />已去+想去</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#fa541c', marginRight: 4 }} />仅我已去</span>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: '#1890ff', marginRight: 4 }} />仅我想去</span>
                </Space>
              )}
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
                    <span>
                      全国 › {view.province !== view.name ? view.province + ' › ' : ''}
                      {view.name}（区县）
                    </span>
                  </Space>
                ) : isOverlayMode ? (
                  '全国 · 多人足迹叠加视图'
                ) : (
                  '全国 · 地级市视图'
                )
              }
              extra={<span style={{ fontSize: 12, color: '#888' }}>滚轮缩放 · 拖动平移 · 悬浮看详情</span>}
            >
              {geo ? (
                <MapView
                  mapName={view ? 'city-' + view.adcode : NATIONAL_MAP}
                  geo={geo}
                  renderMode={isOverlayMode ? 'overlay' : 'single'}
                  regions={regions}
                  overlayRegions={overlayData?.regions ?? []}
                  currentUserId={user.id}
                  markers={markers}
                  showLabel={!!view}
                  onRegionClick={handleRegionClick}
                />
              ) : (
                <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Spin tip="地图加载中…"><div style={{ padding: 40 }} /></Spin>
                </div>
              )}
              {popoverCard}
            </Card>

            <div style={{ width: 340, flexShrink: 0, minHeight: 0 }}>
              {isOverlayMode && overlayData ? (
                <OverlaySidePanel users={overlayData.users} regions={overlayData.regions} />
              ) : (
                <SidePanel
                  stats={stats}
                  regions={regions}
                  spots={spots}
                  onRegionMode={switchRegion}
                  onRegionDelete={removeRegion}
                  onSpotMode={(s, m) => api.setSpotMode(s.id, m).then(refreshAll).catch((e: Error) => message.error(e.message))}
                  onSpotDelete={(s) =>
                    api
                      .deleteSpot(s.id)
                      .then(refreshAll)
                      .then(() => message.success('已删除景点'))
                      .catch((e: Error) => message.error(e.message))
                  }
                />
              )}
            </div>
          </div>
        </>
      )}

      <MergeDrawer
        open={mergeDrawerOpen}
        onClose={() => setMergeDrawerOpen(false)}
        merges={merges}
        onChanged={refreshAll}
        onSelectFriend={(fid) => {
          setMainTab('overlay');
          setSelectedUserIds((prev) => (prev.includes(fid) ? prev : [...prev, fid]));
        }}
      />
    </div>
  );
}
