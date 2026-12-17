import { ArrowLeftOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Segmented, Select, Space, Spin, Tag } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { MODE_META, otherMode } from '../../constants';
import {
  NATIONAL_MAP, bbox, loadCounties, loadIndex, loadNational,
  type GeoFC, type GeoIndexItem, type GeoProps,
} from '../../geo';
import type { Mode, Region, Spot, SpotInput, Stats } from '../../types';
import MapView, { type MarkerDatum } from './MapView';
import SidePanel from './SidePanel';
import SpotModal from './SpotModal';

type Tool = 'light' | 'drill' | 'spot';
interface CityView { adcode: string; name: string; province: string }
interface PopoverState { props: GeoProps; region: Region; x: number; y: number }

export default function FootprintMap() {
  const { message } = App.useApp();
  const [mode, setMode] = useState<Mode>('visited');
  const [tool, setTool] = useState<Tool>('light');
  const [national, setNational] = useState<GeoFC | null>(null);
  const [index, setIndex] = useState<GeoIndexItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<CityView | null>(null);
  const [cityGeo, setCityGeo] = useState<GeoFC | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [spotDraft, setSpotDraft] = useState<{ lng?: number; lat?: number } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [r, s, st] = await Promise.all([api.listRegions(), api.listSpots(), api.stats()]);
      setRegions(r);
      setSpots(s);
      setStats(st);
    } catch (e) {
      message.error('加载足迹数据失败：' + (e as Error).message + '（请确认后端已启动）');
    }
  }, [message]);

  // 首次加载：地图数据 + 足迹数据
  useEffect(() => {
    Promise.all([loadNational(), loadIndex()])
      .then(([n, i]) => {
        setNational(n);
        setIndex(i);
      })
      .catch((e: Error) => setLoadError(e.message));
    refresh();
  }, [refresh]);

  // 进入某个城市的区县视图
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
  const indexByCode = useMemo(() => new Map(index.map((i) => [i.adcode, i])), [index]);

  const markers = useMemo<MarkerDatum[]>(() => {
    const out: MarkerDatum[] = [];
    const box = view && cityGeo ? bbox(cityGeo) : null;
    for (const s of spots) {
      if (box && (s.lng < box[0] - 0.2 || s.lng > box[2] + 0.2 || s.lat < box[1] - 0.2 || s.lat > box[3] + 0.2)) continue;
      out.push({ name: s.name, lng: s.lng, lat: s.lat, mode: s.mode, kind: 'spot' });
    }
    if (!view) {
      // 全国视图只到市级，已点亮的区县用小圆点标出
      for (const r of regions) {
        if (r.level !== 'county') continue;
        const it = indexByCode.get(r.adcode);
        if (it) out.push({ name: r.name, lng: it.center[0], lat: it.center[1], mode: r.mode, kind: 'county' });
      }
    }
    return out;
  }, [spots, regions, view, cityGeo, indexByCode]);

  const lightRegion = async (p: GeoProps | GeoIndexItem, m: Mode) => {
    try {
      await api.upsertRegion({
        adcode: p.adcode, name: p.name, level: p.level, mode: m,
        province: p.province || null, parent_name: p.parentName || null,
      });
      await refresh();
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const removeRegion = async (r: Region) => {
    try {
      await api.deleteRegion(r.adcode);
      await refresh();
      message.success('已取消点亮「' + r.name + '」');
    } catch (e) {
      message.error((e as Error).message);
    }
  };
  const switchRegion = async (r: Region, m: Mode) => {
    try {
      await api.setRegionMode(r.adcode, m);
      await refresh();
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const handleRegionClick = (name: string, x: number, y: number) => {
    if (tool === 'spot' || !geo) return;
    const props = geo.features.find((f) => f.properties.name === name)?.properties;
    if (!props) return;
    if (tool === 'drill') {
      if (!view && props.hasChildren) setView({ adcode: props.adcode, name: props.name, province: props.province });
      else message.info(view ? '已经是最细的区县级别了' : '「' + props.name + '」没有下辖区县数据');
      return;
    }
    const existing = regionByCode.get(props.adcode);
    if (existing) {
      setPopover({ props, region: existing, x, y });
    } else {
      setPopover(null);
      lightRegion(props, mode).then(() => message.success('已点亮「' + props.name + '」· ' + MODE_META[mode].label));
    }
  };

  const handlePick = (lng: number, lat: number) => setSpotDraft({ lng, lat });

  const addSpot = async (s: SpotInput) => {
    try {
      await api.createSpot(s);
      setSpotDraft(null);
      await refresh();
      message.success('已点亮景点「' + s.name + '」');
    } catch (e) {
      message.error((e as Error).message);
    }
  };

  const searchOptions = useMemo(
    () => index.map((i) => ({
      value: i.adcode,
      search: i.name + i.province + i.parentName,
      label: i.name + '　' + (i.level === 'county' ? i.parentName + '·' : '') + i.province + (i.level === 'county' ? '（区县）' : '（市）'),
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

  const popoverBtn = popover && (
    <Card
      size="small"
      style={{ position: 'absolute', left: Math.max(8, popover.x + 8), top: Math.max(8, popover.y + 8), zIndex: 10, width: 220, boxShadow: '0 4px 16px rgba(0,0,0,.18)' }}
      title={<>{popover.props.name} <Tag color={MODE_META[popover.region.mode].color}>{MODE_META[popover.region.mode].label}</Tag></>}
      extra={<a onClick={() => setPopover(null)}>关闭</a>}
    >
      <Space direction="vertical" style={{ width: '100%' }}>
        <Button block onClick={() => { switchRegion(popover.region, otherMode(popover.region.mode)); setPopover(null); }}>
          改为「{MODE_META[otherMode(popover.region.mode)].label}」
        </Button>
        <Button block danger onClick={() => { removeRegion(popover.region); setPopover(null); }}>取消点亮</Button>
        {!view && popover.props.hasChildren && (
          <Button block type="link" onClick={() => { setView({ adcode: popover.props.adcode, name: popover.props.name, province: popover.props.province }); }}>
            查看下辖区县 →
          </Button>
        )}
      </Space>
    </Card>
  );

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', padding: 16, gap: 12, boxSizing: 'border-box', minHeight: 560 }}>
      <Card size="small" styles={{ body: { padding: '8px 12px' } }}>
        <Space wrap size={[16, 8]}>
          <Segmented
            value={mode}
            onChange={(v) => setMode(v as Mode)}
            options={(Object.keys(MODE_META) as Mode[]).map((m) => ({
              value: m,
              label: <span style={{ color: mode === m ? MODE_META[m].color : undefined, fontWeight: 600 }}>● {MODE_META[m].label}</span>,
            }))}
          />
          <Segmented
            value={tool}
            onChange={(v) => setTool(v as Tool)}
            options={[
              { value: 'light', label: '点击点亮' },
              { value: 'drill', label: '点击下钻' },
              { value: 'spot', label: '点击标景点' },
            ]}
          />
          <Select
            showSearch
            style={{ width: 260 }}
            placeholder="搜索城市或区县并点亮，如：成都、朝阳区"
            value={null as unknown as undefined}
            options={searchOptions}
            filterOption={(input, opt) => ((opt as { search?: string })?.search ?? '').includes(input.trim())}
            onSelect={(v) => onSearchSelect(String(v))}
            notFoundContent="没有匹配的城市或区县"
          />
          <Button icon={<PlusOutlined />} onClick={() => setSpotDraft({})}>输入景点</Button>
          <span style={{ fontSize: 12, color: '#666' }}>
            图例：
            {(Object.keys(MODE_META) as Mode[]).map((m) => (
              <Tag key={m} color={MODE_META[m].color} style={{ marginLeft: 4 }}>{MODE_META[m].label}</Tag>
            ))}
          </span>
        </Space>
        {tool === 'spot' && (
          <Alert style={{ marginTop: 8 }} type="info" showIcon message="选点模式：在地图上点击景点所在位置，填写名称后即可点亮（可滚轮缩放、拖动地图）。" />
        )}
      </Card>

      <div style={{ flex: 1, display: 'flex', gap: 12, minHeight: 0 }}>
        <Card
          size="small"
          style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}
          styles={{ body: { flex: 1, minHeight: 0, padding: 0, position: 'relative' } }}
          title={
            view ? (
              <Space>
                <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => setView(null)}>返回全国</Button>
                <span>全国 › {view.province !== view.name ? view.province + ' › ' : ''}{view.name}（区县）</span>
              </Space>
            ) : (
              '全国 · 地级市视图'
            )
          }
          extra={<span style={{ fontSize: 12, color: '#888' }}>滚轮缩放 · 拖动平移</span>}
        >
          {geo ? (
            <MapView
              mapName={view ? 'city-' + view.adcode : NATIONAL_MAP}
              geo={geo}
              regions={regions}
              markers={markers}
              showLabel={!!view}
              picking={tool === 'spot'}
              onRegionClick={handleRegionClick}
              onPick={handlePick}
            />
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Spin tip="地图加载中…"><div style={{ padding: 40 }} /></Spin>
            </div>
          )}
          {popoverBtn}
        </Card>
        <div style={{ width: 340, flexShrink: 0, minHeight: 0 }}>
          <SidePanel
            stats={stats}
            regions={regions}
            spots={spots}
            onRegionMode={switchRegion}
            onRegionDelete={removeRegion}
            onSpotMode={(s, m) => api.setSpotMode(s.id, m).then(refresh).catch((e: Error) => message.error(e.message))}
            onSpotDelete={(s) => api.deleteSpot(s.id).then(refresh).then(() => message.success('已删除景点')).catch((e: Error) => message.error(e.message))}
          />
        </div>
      </div>

      <SpotModal open={spotDraft !== null} initial={spotDraft} defaultMode={mode} onOk={addSpot} onCancel={() => setSpotDraft(null)} />
    </div>
  );
}
