import { HeartOutlined, SearchOutlined, ThunderboltOutlined } from '@ant-design/icons';
import {
  App as AntApp,
  Button,
  Card,
  Empty,
  Input,
  Segmented,
  Select,
  Slider,
  Space,
  Spin,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../../api';
import { loadNational, type GeoFC } from '../../geo';
import type { HsrFootprintFilter, HsrOrigin, HsrReachableResponse } from '../../types';
import HsrMap, { HSR_BUCKETS, MODE_LABEL, bucketOf, formatDuration } from './HsrMap';

const HOT_ORIGINS: { adcode: string; label: string }[] = [
  { adcode: '110000', label: '北京' },
  { adcode: '310000', label: '上海' },
  { adcode: '440100', label: '广州' },
  { adcode: '440300', label: '深圳' },
  { adcode: '330100', label: '杭州' },
  { adcode: '510100', label: '成都' },
  { adcode: '420100', label: '武汉' },
  { adcode: '610100', label: '西安' },
];

const QUICK_HOURS = [1, 2, 3, 5, 8];

const FILTERS: { label: string; value: HsrFootprintFilter }[] = [
  { label: '全部直达', value: 'all' },
  { label: '还没去过', value: 'unvisited' },
  { label: '我想去的', value: 'wishlist' },
  { label: '我已去过', value: 'visited' },
];

function ModeTag({ mode }: { mode: 'visited' | 'wishlist' | null }) {
  if (!mode) return null;
  return (
    <Tag color={mode === 'visited' ? 'volcano' : 'blue'} style={{ marginInlineEnd: 0 }}>
      {MODE_LABEL[mode]}
    </Tag>
  );
}

export default function HsrTool() {
  const { message } = AntApp.useApp();
  const [geo, setGeo] = useState<GeoFC | null>(null);
  const [origins, setOrigins] = useState<HsrOrigin[]>([]);
  const [originAdcode, setOriginAdcode] = useState('110000');
  const [hours, setHours] = useState(5);
  const [filter, setFilter] = useState<HsrFootprintFilter>('all');
  const [showLines, setShowLines] = useState(true);
  const [result, setResult] = useState<HsrReachableResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    loadNational()
      .then(setGeo)
      .catch((e) => message.error('地图数据加载失败：' + (e as Error).message));
    api
      .hsrOrigins()
      .then((r) => setOrigins(r.items))
      .catch((e) => message.error('起点列表加载失败：' + (e as Error).message));
  }, [message]);

  const maxMinutes = Math.round(hours * 60);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .hsrReachable(originAdcode, maxMinutes, filter)
      .then((r) => {
        if (!cancelled) setResult(r);
      })
      .catch((e) => {
        if (!cancelled) message.error((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [originAdcode, maxMinutes, filter, reloadKey, message]);

  useEffect(() => {
    setSelected(null);
  }, [originAdcode]);

  const originOptions = useMemo(
    () =>
      origins.map((o) => ({
        value: o.adcode,
        label: o.name + '（' + (o.province ?? '') + '）',
        search: (o.name + (o.province ?? '') + o.pinyin).toLowerCase(),
      })),
    [origins],
  );

  const items = result?.items ?? [];
  const listItems = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return items;
    return items.filter((i) => (i.name + (i.province ?? '') + i.pinyin + i.line).toLowerCase().includes(kw));
  }, [items, keyword]);

  const onSelect = useCallback((adcode: string) => {
    setSelected((prev) => (prev === adcode ? null : adcode));
    window.setTimeout(() => {
      document.getElementById('hsr-item-' + adcode)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, 0);
  }, []);

  const addWishlist = async (adcode: string) => {
    const it = items.find((i) => i.adcode === adcode);
    if (!it) return;
    setAdding(adcode);
    try {
      await api.upsertRegion({
        adcode: it.adcode,
        name: it.name,
        level: 'city',
        mode: 'wishlist',
        province: it.province,
        parent_name: null,
      });
      message.success('已把「' + it.name + '」加入想去，足迹地图已同步');
      setReloadKey((k) => k + 1);
    } catch (e) {
      message.error((e as Error).message);
    } finally {
      setAdding(null);
    }
  };

  const originName = result?.origin.name ?? origins.find((o) => o.adcode === originAdcode)?.name ?? '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', padding: 16, gap: 12, boxSizing: 'border-box' }}>
      <Card size="small" styles={{ body: { padding: '12px 16px' } }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ minWidth: 320 }}>
            <Space size={8} wrap>
              <Typography.Text strong>起点</Typography.Text>
              <Select
                showSearch
                value={originAdcode}
                onChange={setOriginAdcode}
                style={{ width: 230 }}
                placeholder="搜索城市 / 拼音 / 省份"
                options={originOptions}
                filterOption={(input, option) =>
                  (option?.search ?? '').includes(input.trim().toLowerCase()) ||
                  String(option?.value ?? '').includes(input.trim())
                }
                suffix={<SearchOutlined />}
              />
            </Space>
            <div style={{ marginTop: 8 }}>
              <Space size={4} wrap>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  热门枢纽
                </Typography.Text>
                {HOT_ORIGINS.map((h) => (
                  <Tag.CheckableTag
                    key={h.adcode}
                    checked={originAdcode === h.adcode}
                    onChange={() => setOriginAdcode(h.adcode)}
                  >
                    {h.label}
                  </Tag.CheckableTag>
                ))}
              </Space>
            </div>
          </div>

          <div style={{ minWidth: 360, flex: 1 }}>
            <Space size={12} style={{ width: '100%' }}>
              <Typography.Text strong style={{ whiteSpace: 'nowrap' }}>
                时长上限
              </Typography.Text>
              <Slider
                min={0.5}
                max={10}
                step={0.5}
                value={hours}
                onChange={setHours}
                style={{ width: 220 }}
                tooltip={{ formatter: (v) => (v ?? 0) + ' 小时' }}
              />
              <Tag color="cyan" style={{ fontSize: 13 }}>
                {hours} 小时内
              </Tag>
            </Space>
            <div style={{ marginTop: 4 }}>
              <Space size={4} wrap>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  快捷时长
                </Typography.Text>
                {QUICK_HOURS.map((h) => (
                  <Button key={h} size="small" type={hours === h ? 'primary' : 'default'} onClick={() => setHours(h)}>
                    {h}小时
                  </Button>
                ))}
              </Space>
            </div>
          </div>

          <div>
            <Typography.Text strong style={{ marginRight: 8 }}>
              足迹
            </Typography.Text>
            <Segmented value={filter} onChange={(v) => setFilter(v as HsrFootprintFilter)} options={FILTERS} />
            <div style={{ marginTop: 8 }}>
              <Space>
                <Switch size="small" checked={showLines} onChange={setShowLines} />
                <Typography.Text style={{ fontSize: 12 }}>显示飞线</Typography.Text>
              </Space>
            </div>
          </div>
        </div>
      </Card>

      <div style={{ display: 'flex', gap: 12, flex: 1, minHeight: 520 }}>
        <Card
          size="small"
          style={{ flex: 1, minWidth: 0, position: 'relative' }}
          styles={{ body: { padding: 0, height: '100%', position: 'relative' } }}
        >
          {geo ? (
            <HsrMap
              geo={geo}
              origin={result?.origin ?? null}
              items={items}
              showLines={showLines}
              selectedAdcode={selected}
              onSelect={onSelect}
            />
          ) : (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Spin description="加载地图…">
                <div style={{ padding: 30 }} />
              </Spin>
            </div>
          )}
          <div
            style={{
              position: 'absolute',
              left: 12,
              bottom: 12,
              background: 'rgba(255,255,255,0.92)',
              borderRadius: 6,
              padding: '6px 10px',
              fontSize: 12,
              boxShadow: '0 1px 4px rgba(0,0,0,0.1)',
            }}
          >
            <div style={{ marginBottom: 4 }}>
              <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: '#13a8a8', marginRight: 6 }} />
              起点
            </div>
            {HSR_BUCKETS.map((b) => (
              <div key={b.key}>
                <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: b.color, marginRight: 6 }} />
                {b.label}
              </div>
            ))}
          </div>
        </Card>

        <Card
          size="small"
          style={{ width: 380, display: 'flex', flexDirection: 'column' }}
          styles={{ body: { padding: 12, display: 'flex', flexDirection: 'column', height: '100%', boxSizing: 'border-box' } }}
        >
          <div>
            <Typography.Title level={5} style={{ margin: 0 }}>
              <ThunderboltOutlined style={{ color: '#13a8a8', marginRight: 6 }} />
              从 {originName} 出发，{hours} 小时内可直达{' '}
              <span style={{ color: '#13a8a8' }}>{result?.total_in_time ?? 0}</span> 个城市
            </Typography.Title>
            {filter !== 'all' && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                当前足迹筛选后显示 {result?.total ?? 0} 个
              </Typography.Text>
            )}
            <div style={{ marginTop: 8 }}>
              <Space size={[4, 4]} wrap>
                {(result?.buckets ?? [])
                  .filter((b) => b.count > 0)
                  .map((b) => {
                    const meta = HSR_BUCKETS.find((x) => x.key === b.key);
                    return (
                      <Tag key={b.key} style={{ marginInlineEnd: 0, borderColor: meta?.color, color: meta?.color }}>
                        {b.label} · {b.count}
                      </Tag>
                    );
                  })}
              </Space>
            </div>
            <Input
              allowClear
              size="small"
              prefix={<SearchOutlined />}
              placeholder="在结果中筛选城市 / 省份 / 线路"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ marginTop: 8 }}
            />
          </div>

          <div style={{ flex: 1, overflow: 'auto', marginTop: 8, minHeight: 0 }}>
            <Spin spinning={loading}>
              {listItems.length === 0 ? (
                <Empty description={loading ? '查询中…' : '没有符合条件的直达城市'} style={{ marginTop: 40 }} />
              ) : (
                listItems.map((it, idx) => {
                  const b = bucketOf(it.min_minutes);
                  const active = selected === it.adcode;
                  return (
                    <div
                      key={it.adcode}
                      id={'hsr-item-' + it.adcode}
                      onClick={() => onSelect(it.adcode)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        marginBottom: 6,
                        borderRadius: 8,
                        cursor: 'pointer',
                        border: active ? '1.5px solid #13a8a8' : '1px solid #f0f0f0',
                        background: active ? '#e6fffb' : '#fff',
                      }}
                    >
                      <div style={{ width: 22, textAlign: 'right', color: '#999', fontSize: 12 }}>{idx + 1}</div>
                      <div style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: b.color }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <Space size={6} wrap>
                          <Typography.Text strong>{it.name}</Typography.Text>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {it.province}
                          </Typography.Text>
                          <ModeTag mode={it.user_mode} />
                        </Space>
                        <div style={{ fontSize: 12, color: '#888', marginTop: 2 }}>
                          {it.line} · {it.train_type}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <Tag color={undefined} style={{ marginInlineEnd: 0, color: '#fff', background: b.color, border: 'none' }}>
                          {formatDuration(it.min_minutes)}
                        </Tag>
                        {!it.user_mode && (
                          <div style={{ marginTop: 4 }}>
                            <Button
                              size="small"
                              type="link"
                              icon={<HeartOutlined />}
                              loading={adding === it.adcode}
                              onClick={(e) => {
                                e.stopPropagation();
                                addWishlist(it.adcode);
                              }}
                              style={{ padding: 0, fontSize: 12 }}
                            >
                              加入想去
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </Spin>
          </div>

          <Typography.Text type="secondary" style={{ fontSize: 11, marginTop: 8, display: 'block' }}>
            {result?.data_note ?? '数据为全国主要高铁干线日常最快直达耗时参考，实际车次与时刻请以铁路 12306 当日查询为准'}
          </Typography.Text>
        </Card>
      </div>
    </div>
  );
}
