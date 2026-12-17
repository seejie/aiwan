import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import { MODE_META } from '../../constants';
import type { GeoFC } from '../../geo';
import type { Mode, Region } from '../../types';

export interface MarkerDatum {
  name: string;
  lng: number;
  lat: number;
  mode: Mode;
  kind: 'spot' | 'county';
}

interface Props {
  mapName: string;
  geo: GeoFC;
  regions: Region[];
  markers: MarkerDatum[];
  showLabel: boolean;
  picking: boolean;
  onRegionClick: (name: string, x: number, y: number) => void;
  onPick: (lng: number, lat: number) => void;
}

/** 与数据相关的部分：区域着色 + 标记点。数据变化时合并更新，不会重置缩放位置。 */
function dynamicPart(geo: GeoFC, regions: Region[], markers: MarkerDatum[]) {
  const modeBy = new Map(regions.map((r) => [r.adcode, r.mode]));
  const list: unknown[] = [];
  for (const f of geo.features) {
    const m = modeBy.get(f.properties.adcode);
    if (!m) continue;
    const color = MODE_META[m].color;
    list.push({
      name: f.properties.name,
      itemStyle: { areaColor: color, borderColor: '#fff' },
      emphasis: { itemStyle: { areaColor: color, opacity: 0.85 } },
    });
  }
  const data = markers.map((m) => ({
    name: m.name,
    kind: m.kind,
    mode: m.mode,
    value: [m.lng, m.lat],
    symbol: m.kind === 'spot' ? 'pin' : 'circle',
    symbolSize: m.kind === 'spot' ? 26 : 7,
    itemStyle: { color: MODE_META[m.mode].color, borderColor: '#fff', borderWidth: 1 },
  }));
  return { geo: { regions: list }, series: [{ id: 'markers', data }] };
}

export default function MapView(props: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const latest = useRef(props);
  latest.current = props;

  // 初始化图表，只执行一次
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
      if (!latest.current.picking) return;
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

  // 切换地图（全国 / 某个城市）时整体重建
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    echarts.registerMap(props.mapName, props.geo as any);
    const dyn = dynamicPart(props.geo, props.regions, props.markers);
    const option: any = {
      tooltip: {
        trigger: 'item',
        formatter: (p: any) => {
          const cur = latest.current;
          if (p.componentType === 'geo') {
            const f = cur.geo.features.find((x) => x.properties.name === p.name);
            const r = f && cur.regions.find((x) => x.adcode === f.properties.adcode);
            return p.name + (r ? '　<b style="color:' + MODE_META[r.mode].color + '">' + MODE_META[r.mode].label + '</b>' : '');
          }
          const d = p.data;
          return d.name + '　<b style="color:' + MODE_META[d.mode as Mode].color + '">' +
            MODE_META[d.mode as Mode].label + '</b>' + (d.kind === 'spot' ? '（景点）' : '（区县）');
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
  }, [props.mapName, props.geo, props.showLabel]);

  // 数据变化时增量更新
  useEffect(() => {
    chartRef.current?.setOption(dynamicPart(props.geo, props.regions, props.markers) as any);
  }, [props.geo, props.regions, props.markers]);

  // 选点模式下使用十字光标
  useEffect(() => {
    chartRef.current?.getZr().setCursorStyle(props.picking ? 'crosshair' : 'default');
  }, [props.picking, props.mapName]);

  return <div ref={elRef} style={{ width: '100%', height: '100%' }} />;
}
