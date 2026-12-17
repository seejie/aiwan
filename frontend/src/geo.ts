// 地图数据加载。数据由 npm run geo 下载到 public/geo，运行时不依赖外部 CDN。
export interface GeoProps {
  adcode: string;
  name: string;
  level: 'city' | 'county';
  province: string;
  parent: string;
  parentName: string;
  center: [number, number];
  hasChildren: boolean;
}
export interface GeoFeature {
  type: 'Feature';
  properties: GeoProps;
  geometry: { type: string; coordinates: unknown };
}
export interface GeoFC {
  type: 'FeatureCollection';
  features: GeoFeature[];
}
export type GeoIndexItem = GeoProps;

export const NATIONAL_MAP = 'china-city';

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' → ' + res.status);
  return (await res.json()) as T;
}

export const loadNational = () => getJSON<GeoFC>('/geo/china.json');
export const loadIndex = () => getJSON<GeoIndexItem[]>('/geo/index.json');
export const loadCounties = (adcode: string) => getJSON<GeoFC>('/geo/counties/' + adcode + '.json');

/** 计算 FeatureCollection 的外接矩形 [minLng, minLat, maxLng, maxLat] */
export function bbox(fc: GeoFC): [number, number, number, number] {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    } else if (Array.isArray(c)) {
      c.forEach(walk);
    }
  };
  fc.features.forEach((f) => walk(f.geometry.coordinates));
  return [minX, minY, maxX, maxY];
}
