import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import type { GeoFC } from '../../geo';
import type { HsrCity, HsrReachableItem, Mode } from '../../types';

export const HSR_BUCKETS: { key: string; label: string; color: string; test: (m: number) => boolean }[] = [
  { key: 'le_1h', label: '≤1小时', color: '#2fbf71', test: (m) => m <= 60 },
  { key: '1_2h', label: '1~2小时', color: '#40a9ff', test: (m) => m > 60 && m <= 120 },
  { key: '2_3h', label: '2~3小时', color: '#faad14', test: (m) => m > 120 && m <= 180 },
  { key: '3_5h', label: '3~5小时', color: '#ff7a45', test: (m) => m > 180 && m <= 300 },
  { key: 'gt_5h', label: '5小时以上', color: '#c41d7f', test: (m) => m > 300 },
];

export function bucketOf(minutes: number) {
  return HSR_BUCKETS.find((b) => b.test(minutes)) ?? HSR_BUCKETS[HSR_BUCKETS.length - 1];
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return m + '分';
  return m === 0 ? h + '小时' : h + '小时' + m + '分';
}

export const MODE_LABEL: Record<Mode, string> = { visited: '已去', wishlist: '想去' };

const MAP_NAME = 'china-city-hsr';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface Props {
  geo: GeoFC;
  origin: HsrCity | null;
  items: HsrReachableItem[];
  showLines: boolean;
  selectedAdcode: string | null;
  onSelect: (adcode: string) => void;
}

export default function HsrMap({ geo, origin, items, showLines, selectedAdcode, onSelect }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const reachableRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!elRef.current) return;
    echarts.registerMap(MAP_NAME, geo as never);
    const chart = echarts.init(elRef.current);
    chartRef.current = chart;
    const onResize = () => chart.resize();
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    ro.observe(elRef.current);
    chart.on('click', (params: any) => {
      const adcode: string | undefined = params?.data?.adcode ?? geo.features.find((f) => f.properties.name === params?.name)?.properties.adcode;
      if (adcode && reachableRef.current.has(adcode)) onSelectRef.current(adcode);
    });
    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, [geo]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    reachableRef.current = new Set(items.map((i) => i.adcode));
    const byName = new Map(geo.features.map((f) => [f.properties.adcode, f.properties.name]));
    const itemByAdcode = new Map(items.map((i) => [i.adcode, i]));

    const regions: unknown[] = [];
    if (origin) {
      regions.push({
        name: byName.get(origin.adcode) ?? origin.name,
        itemStyle: { areaColor: '#13a8a8', borderColor: '#fff', borderWidth: 1 },
        emphasis: { itemStyle: { areaColor: '#13a8a8', opacity: 0.9 } },
        label: { show: true, color: '#fff', fontWeight: 600 },
      });
    }
    for (const it of items) {
      const color = bucketOf(it.min_minutes).color;
      const selected = it.adcode === selectedAdcode;
      regions.push({
        name: byName.get(it.adcode) ?? it.name,
        itemStyle: {
          areaColor: color,
          borderColor: selected ? '#1f1f1f' : '#fff',
          borderWidth: selected ? 2.5 : 0.8,
        },
        emphasis: { itemStyle: { areaColor: color, opacity: 0.85 } },
        label: { show: selected, color: '#000', fontWeight: 600 },
      });
    }

    const originCoord: [number, number] | null =
      origin && origin.lng != null && origin.lat != null ? [origin.lng, origin.lat] : null;

    const lines =
      showLines && originCoord
        ? items
            .filter((i) => i.lng != null && i.lat != null)
            .map((i) => ({
              coords: [originCoord, [i.lng, i.lat]],
              adcode: i.adcode,
              lineStyle: {
                color: bucketOf(i.min_minutes).color,
                width: i.adcode === selectedAdcode ? 3 : 1.2,
                opacity: selectedAdcode && i.adcode !== selectedAdcode ? 0.25 : 0.6,
                curveness: 0.25,
              },
            }))
        : [];

    const scatter = items
      .filter((i) => i.lng != null && i.lat != null)
      .map((i) => ({
        name: i.name,
        adcode: i.adcode,
        value: [i.lng, i.lat],
        symbolSize: i.adcode === selectedAdcode ? 14 : 7,
        itemStyle: {
          color: bucketOf(i.min_minutes).color,
          borderColor: '#fff',
          borderWidth: 1,
        },
      }));

    const tooltipFor = (adcode: string | undefined, name: string) => {
      if (origin && adcode === origin.adcode) {
        return '<b>' + escapeHtml(origin.name) + '</b>（起点）';
      }
      const it = adcode ? itemByAdcode.get(adcode) : undefined;
      if (!it) return escapeHtml(name);
      const b = bucketOf(it.min_minutes);
      const mode = it.user_mode
        ? '<span style="color:' + (it.user_mode === 'visited' ? '#fa541c' : '#1890ff') + '">' + MODE_LABEL[it.user_mode] + '</span>'
        : '<span style="color:#999">未标记</span>';
      return (
        '<b>' + escapeHtml(it.name) + '</b> <span style="color:#888">' + escapeHtml(it.province ?? '') + '</span><br/>' +
        '最快直达：<b style="color:' + b.color + '">' + formatDuration(it.min_minutes) + '</b><br/>' +
        '代表线路：' + escapeHtml(it.line) + '<br/>' +
        '车次类型：' + escapeHtml(it.train_type) + '<br/>' +
        '我的足迹：' + mode
      );
    };

    chart.setOption(
      {
        tooltip: {
          trigger: 'item',
          confine: true,
          formatter: (p: any) => {
            const adcode: string | undefined =
              p?.data?.adcode ?? geo.features.find((f) => f.properties.name === p?.name)?.properties.adcode;
            if (p.seriesType === 'lines') return tooltipFor(p?.data?.adcode, '');
            return tooltipFor(adcode, p?.name ?? '');
          },
        },
        geo: {
          map: MAP_NAME,
          layoutCenter: ['50%', '50%'],
          layoutSize: '100%',
          roam: true,
          scaleLimit: { min: 1, max: 20 },
          selectedMode: false,
          label: { show: false },
          itemStyle: { areaColor: '#eef1f4', borderColor: '#c3cad1', borderWidth: 0.5 },
          emphasis: { label: { show: true, color: '#000', fontSize: 10 }, itemStyle: { areaColor: '#ffe9a8' } },
          regions,
        },
        series: [
          {
            id: 'hsr-lines',
            type: 'lines',
            coordinateSystem: 'geo',
            zlevel: 2,
            effect: { show: true, period: 6, trailLength: 0.2, symbol: 'arrow', symbolSize: 5 },
            lineStyle: { curveness: 0.25 },
            data: lines,
          },
          {
            id: 'hsr-cities',
            type: 'scatter',
            coordinateSystem: 'geo',
            zlevel: 3,
            data: scatter,
          },
          {
            id: 'hsr-origin',
            type: 'effectScatter',
            coordinateSystem: 'geo',
            zlevel: 4,
            rippleEffect: { brushType: 'stroke', scale: 4 },
            symbolSize: 16,
            itemStyle: { color: '#13a8a8', shadowBlur: 8, shadowColor: '#13a8a8' },
            label: {
              show: true,
              position: 'right',
              formatter: (p: any) => p.name,
              color: '#006d75',
              fontWeight: 600,
              backgroundColor: 'rgba(255,255,255,0.8)',
              padding: [2, 4],
              borderRadius: 3,
            },
            data: originCoord && origin ? [{ name: origin.name, adcode: origin.adcode, value: originCoord }] : [],
          },
        ],
      },
      true,
    );
  }, [geo, origin, items, showLines, selectedAdcode]);

  return <div ref={elRef} style={{ width: '100%', height: '100%' }} />;
}
