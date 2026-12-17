import type { Mode, Region, RegionInput, Spot, SpotInput, Stats } from './types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
    } catch {
      /* ignore */
    }
    throw new Error(detail || '请求失败（' + res.status + '）');
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  listRegions: () => request<Region[]>('/api/regions'),
  upsertRegion: (r: RegionInput) => request<Region>('/api/regions', json('POST', r)),
  setRegionMode: (adcode: string, mode: Mode) => request<Region>('/api/regions/' + adcode, json('PATCH', { mode })),
  deleteRegion: (adcode: string) => request<void>('/api/regions/' + adcode, { method: 'DELETE' }),

  listSpots: () => request<Spot[]>('/api/spots'),
  createSpot: (s: SpotInput) => request<Spot>('/api/spots', json('POST', s)),
  setSpotMode: (id: number, mode: Mode) => request<Spot>('/api/spots/' + id, json('PATCH', { mode })),
  deleteSpot: (id: number) => request<void>('/api/spots/' + id, { method: 'DELETE' }),

  stats: () => request<Stats>('/api/stats'),
};
