import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import { MODE_META } from '../../constants';
import type { GeoFC } from '../../geo';
import type { CommonWishlistItem, Mode, OverlayRegionItem, Region } from '../../types';

export interface MarkerDatum {
  name: string;
  lng: number;
  lat: number;
  mode: Mode;
  kind: 'spot' | 'county';
  color?: string;
  tooltipHtml?: string;
}

export type MapRenderMode = 'single' | 'overlay' | 'common';

interface Props {
  mapName: string;
  geo: GeoFC;
  renderMode?: MapRenderMode;
  regions?: Region[];
  overlayRegions?: OverlayRegionItem[];
  commonItems?: CommonWishlistItem[];
  currentUserId?: number;
  highlightAdcode?: string | null;
  markers: MarkerDatum[];
  showLabel: boolean;
  picking?: boolean;
  onRegionClick: (name: string, x: number, y: number) => void;
  onPick?: (lng: number, lat: number) => void;
}

/** 根据多人叠加记录决定区域填充色 */
export function resolveOverlayColor(item: OverlayRegionItem, currentUserId?: number): string {
  const hasVisited = item.visited_user_ids.length > 0;
  const hasWishlist = item.wishlist_user_ids.length > 0;
  if (item.entries.length >= 2) {
    if (hasVisited && hasWishlist) return '#faad14'; // 既有已去又有想去（琥珀金）
    if (hasVisited) return '#cf1322'; // 多人共同已去（深珊瑚红）
    return '#2f54eb'; // 多人共同想去（深靛蓝）
  }
  const single = item.entries[0];
  if (!single) return '#eef1f4';
  if (currentUserId && single.user_id === currentUserId) {
    return MODE_META[single.mode].color;
  }
  return single.mode === 'visited' ? single.avatar_color : '#9254de';
}

/** 根据共同想去人数比例决定热力分级色 */
export function resolveCommonColor(item: CommonWishlistItem): string {
  if (item.count >= item.total_users && item.total_users >= 2) {
    return '#722ed1'; // 全员一致想去（星耀紫）
  }
  const ratio = item.total_users > 0 ? item.count / item.total_users : 0;
  if (ratio >= 0.75 || item.count >= 4) return '#1d39c4';
  if (ratio >= 0.5 || item.count >= 3) return '#1677ff';
  return '#69b1ff';
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dynamicPart(props: Props) {
  const renderMode = props.renderMode ?? 'single';
  const list: unknown[] = [];

  if (renderMode === 'single') {
    const modeBy = new Map((props.regions ?? []).map((r) => [r.adcode, r.mode]));
    for (const f of props.geo.features) {
      const m = modeBy.get(f.properties.adcode);
      if (!m) continue;
      const color = MODE_META[m].color;
      list.push({
        name: f.properties.name,
        itemStyle: { areaColor: color, borderColor: '#fff' },
        emphasis: { itemStyle: { areaColor: color, opacity: 0.85 } },
      });
    }
  } else if (renderMode === 'overlay') {
    const overlayBy = new Map((props.overlayRegions ?? []).map((r) => [r.adcode, r]));
    for (const f of props.geo.features) {
      const item = overlayBy.get(f.properties.adcode);
      if (!item) continue;
      const color = resolveOverlayColor(item, props.currentUserId);
      const isMulti = item.entries.length >= 2;
      list.push({
        name: f.properties.name,
        itemStyle: {
          areaColor: color,
          borderColor: isMulti ? '#fff7e6' : '#fff',
          borderWidth: isMulti ? 1.2 : 0.7,
        },
        emphasis: { itemStyle: { areaColor: color, opacity: 0.88 } },
      });
    }
  } else if (renderMode === 'common') {
    const commonBy = new Map((props.commonItems ?? []).map((r) => [r.adcode, r]));
    for (const f of props.geo.features) {
      const item = commonBy.get(f.properties.adcode);
      const isHighlighted = props.highlightAdcode === f.properties.adcode;
      if (!item && !isHighlighted) continue;
      const color = item ? resolveCommonColor(item) : '#ffe9a8';
      list.push({
        name: f.properties.name,
        itemStyle: {
          areaColor: color,
          borderColor: isHighlighted ? '#faad14' : '#fff',
          borderWidth: isHighlighted ? 2.5 : 0.8,
        },
        emphasis: { itemStyle: { areaColor: color, opacity: 0.9 } },
      });
    }
  }

  const data = props.markers.map((m) => ({
    name: m.name,
    kind: m.kind,
    mode: m.mode,
    tooltipHtml: m.tooltipHtml,
    value: [m.lng, m.lat],
    symbol: m.kind === 'spot' ? 'pin' : 'circle',
    symbolSize: m.kind === 'spot' ? 26 : 8,
    itemStyle: {
      color: m.color ?? MODE_META[m.mode].color,
      borderColor: '#fff',
      borderWidth: 1.2,
    },
  }));
  return { geo: { regions: list }, series: [{ id: 'markers', data }] };
}

export default function MapView(props: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const latest = useRef(props);
  latest.current = props;

  useEffect(() => {
    const el = elRef.current!;
    const chart = echarts.init(el);
    chartRef.current = chart;
    chart.on('click', (p: any) => {
      if (p.componentType === 'geo') {
        latest.current.onRegionClick(p.name, p.event?.offsetX ?? 0, p.event?.offsetY ?? 0);
      }
    });
    chart.getZr().on('click', (e: any) => {
      if (!latest.current.picking || !latest.current.onPick) return;
      const pt = chart.convertFromPixel({ geoIndex: 0 }, [e.offsetX, e.offsetY]);
      if (Array.isArray(pt)) latest.current.onPick(pt[0], pt[1]);
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    echarts.registerMap(props.mapName, props.geo as any);
    const dyn = dynamicPart(props);
    const option: any = {
      tooltip: {
        trigger: 'item',
        formatter: (p: any) => {
          const cur = latest.current;
          const rMode = cur.renderMode ?? 'single';
          if (p.componentType === 'geo') {
            const f = cur.geo.features.find((x) => x.properties.name === p.name);
            if (!f) return escapeHtml(p.name);
            if (rMode === 'single') {
              const r = (cur.regions ?? []).find((x) => x.adcode === f.properties.adcode);
              return (
                escapeHtml(p.name) +
                (r
                  ? '　<b style="color:' + MODE_META[r.mode].color + '">' + MODE_META[r.mode].label + '</b>'
                  : '')
              );
            }
            if (rMode === 'overlay') {
              const item = (cur.overlayRegions ?? []).find((x) => x.adcode === f.properties.adcode);
              if (!item || item.entries.length === 0) return escapeHtml(p.name) + '<br/><span style="color:#999">暂无成员标记</span>';
              const lines = item.entries.map((e) => {
                const statusColor = MODE_META[e.mode].color;
                return (
                  '<div style="display:flex;align-items:center;gap:6px;margin-top:3px">' +
                  '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' +
                  e.avatar_color +
                  '"></span>' +
                  '<span>' +
                  escapeHtml(e.nickname) +
                  '</span>：' +
                  '<b style="color:' +
                  statusColor +
                  '">' +
                  MODE_META[e.mode].label +
                  '</b></div>'
                );
              });
              return '<b>' + escapeHtml(p.name) + '</b>' + lines.join('');
            }
            if (rMode === 'common') {
              const item = (cur.commonItems ?? []).find((x) => x.adcode === f.properties.adcode);
              if (!item) return escapeHtml(p.name);
              const tags = item.users
                .map(
                  (u) =>
                    '<div style="display:flex;align-items:center;gap:6px;margin-top:3px">' +
                    '<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' +
                    u.avatar_color +
                    '"></span><span>' +
                    escapeHtml(u.nickname) +
                    '</span></div>',
                )
                .join('');
              return (
                '<b>' +
                escapeHtml(p.name) +
                '</b> <span style="color:#722ed1;font-weight:600">(' +
                item.count +
                '/' +
                item.total_users +
                ' 人想去)</span>' +
                tags
              );
            }
          }
          const d = p.data;
          if (d?.tooltipHtml) return d.tooltipHtml;
          return (
            escapeHtml(d.name) +
            '　<b style="color:' +
            MODE_META[d.mode as Mode].color +
            '">' +
            MODE_META[d.mode as Mode].label +
            '</b>' +
            (d.kind === 'spot' ? '（景点）' : '（区县）')
          );
        },
      },
      geo: {
        map: props.mapName,
        roam: true,
        scaleLimit: { min: 1, max: 40 },
        selectedMode: false,
        label: { show: props.showLabel, fontSize: 10, color: '#444' },
        itemStyle: { areaColor: '#eef1f4', borderColor: '#b8c0c8', borderWidth: 0.5 },
        emphasis: { label: { show: true, color: '#000' }, itemStyle: { areaColor: '#ffe9a8' } },
        regions: dyn.geo.regions,
      },
      series: [
        {
          id: 'markers',
          type: 'scatter',
          coordinateSystem: 'geo',
          geoIndex: 0,
          zlevel: 2,
          data: dyn.series[0].data,
        },
      ],
    };
    chart.setOption(option, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.mapName, props.geo, props.showLabel, props.renderMode]);

  useEffect(() => {
    chartRef.current?.setOption(dynamicPart(props) as any);
  }, [props.geo, props.renderMode, props.regions, props.overlayRegions, props.commonItems, props.currentUserId, props.highlightAdcode, props.markers]);

  useEffect(() => {
    chartRef.current?.getZr().setCursorStyle(props.picking ? 'crosshair' : 'default');
  }, [props.picking, props.mapName]);

  return <div ref={elRef} style={{ width: '100%', height: '100%' }} />;
}
