import type {
  AuthResponse,
  CommonWishlistResponse,
  HsrFootprintFilter,
  HsrOriginsResponse,
  HsrReachableResponse,
  MergeOverview,
  MergeRequestItem,
  Mode,
  OverlayResponse,
  Region,
  RegionInput,
  Spot,
  SpotInput,
  Stats,
  User,
  UserSearchItem,
} from './types';

const TOKEN_KEY = 'aiwan_access_token';
let unauthorizedHandler: (() => void) | null = null;

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token: string) => localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);
export const setUnauthorizedHandler = (fn: (() => void) | null) => {
  unauthorizedHandler = fn;
};

async function request<T>(url: string, init?: RequestInit, skipAuthRedirect = false): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = 'Bearer ' + token;
  }
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    if (res.status === 401 && !skipAuthRedirect) {
      clearToken();
      unauthorizedHandler?.();
    }
    let detail = '';
    try {
      const body = await res.json();
      if (typeof body.detail === 'string') {
        detail = body.detail;
      } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      } else if (body.detail) {
        detail = JSON.stringify(body.detail);
      }
    } catch {
      /* ignore */
    }
    throw new Error(detail || '请求失败（' + res.status + '）');
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  // 认证
  register: (payload: { username: string; password: string; nickname?: string }) =>
    request<AuthResponse>('/api/auth/register', json('POST', payload), true),
  login: (payload: { username: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', json('POST', payload), true),
  me: () => request<User>('/api/auth/me'),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // 个人区域与景点
  listRegions: () => request<Region[]>('/api/regions'),
  upsertRegion: (r: RegionInput) => request<Region>('/api/regions', json('POST', r)),
  setRegionMode: (adcode: string, mode: Mode) => request<Region>('/api/regions/' + adcode, json('PATCH', { mode })),
  deleteRegion: (adcode: string) => request<void>('/api/regions/' + adcode, { method: 'DELETE' }),

  listSpots: () => request<Spot[]>('/api/spots'),
  createSpot: (s: SpotInput) => request<Spot>('/api/spots', json('POST', s)),
  setSpotMode: (id: number, mode: Mode) => request<Spot>('/api/spots/' + id, json('PATCH', { mode })),
  deleteSpot: (id: number) => request<void>('/api/spots/' + id, { method: 'DELETE' }),

  stats: () => request<Stats>('/api/stats'),

  // 用户搜索与合并
  searchUsers: (q: string) => request<UserSearchItem[]>('/api/users/search?q=' + encodeURIComponent(q)),
  listMerges: () => request<MergeOverview>('/api/merges'),
  requestMerge: (targetUserId: number, message?: string) =>
    request<MergeRequestItem>('/api/merges/request', json('POST', { target_user_id: targetUserId, message })),
  respondMerge: (requestId: number, action: 'accept' | 'reject') =>
    request<MergeRequestItem>('/api/merges/' + requestId + '/respond', json('POST', { action })),
  deleteMerge: (requestId: number) => request<void>('/api/merges/' + requestId, { method: 'DELETE' }),

  // 多人叠加与共同想去
  getOverlay: (userIds: number[], mode: 'all' | Mode = 'all') =>
    request<OverlayResponse>(
      '/api/footprints/overlay?user_ids=' + encodeURIComponent(userIds.join(',')) + '&mode=' + mode,
    ),
  getCommonWishlist: (userIds: number[], opts?: { minCount?: number; allRequired?: boolean }) => {
    const params = new URLSearchParams();
    params.set('user_ids', userIds.join(','));
    if (opts?.minCount) params.set('min_count', String(opts.minCount));
    if (opts?.allRequired) params.set('all_required', 'true');
    return request<CommonWishlistResponse>('/api/footprints/common-wishlist?' + params.toString());
  },

  // 高铁工具
  hsrOrigins: () => request<HsrOriginsResponse>('/api/hsr/origins'),
  hsrReachable: (originAdcode: string, maxMinutes: number, footprintFilter: HsrFootprintFilter = 'all') =>
    request<HsrReachableResponse>(
      '/api/hsr/reachable?origin_adcode=' +
        encodeURIComponent(originAdcode) +
        '&max_minutes=' +
        maxMinutes +
        '&footprint_filter=' +
        footprintFilter,
    ),
};
