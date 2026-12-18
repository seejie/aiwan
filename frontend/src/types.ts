export type Mode = 'visited' | 'wishlist';
export type Level = 'city' | 'county';
export type MergeStatus = 'pending' | 'accepted' | 'rejected';
export type UserRelationStatus = 'none' | 'pending_sent' | 'pending_received' | 'accepted';

export interface UserBrief {
  id: number;
  username: string;
  nickname: string;
  avatar_color: string;
}

export interface User extends UserBrief {
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: 'bearer';
  user: User;
}

export interface Region {
  id: number;
  user_id: number;
  adcode: string;
  name: string;
  level: Level;
  mode: Mode;
  province: string | null;
  parent_name: string | null;
  created_at: string;
}

export interface Spot {
  id: number;
  user_id: number;
  name: string;
  lng: number;
  lat: number;
  mode: Mode;
  note: string | null;
  created_at: string;
}

export interface Stats {
  visited_regions: number;
  visited_cities: number;
  visited_counties: number;
  visited_provinces: number;
  visited_spots: number;
  wishlist_regions: number;
  wishlist_cities: number;
  wishlist_counties: number;
  wishlist_spots: number;
}

export interface UserSearchItem extends UserBrief {
  visited_cities: number;
  wishlist_cities: number;
  visited_regions: number;
  wishlist_regions: number;
  merge_status: UserRelationStatus;
  merge_request_id: number | null;
}

export interface MergeRequestItem {
  id: number;
  requester: UserBrief;
  target: UserBrief;
  status: MergeStatus;
  message: string | null;
  created_at: string;
  updated_at: string;
}

export interface FriendItem {
  merge_id: number;
  user: UserBrief;
  visited_cities: number;
  wishlist_cities: number;
  visited_regions: number;
  wishlist_regions: number;
  merged_at: string;
}

export interface MergeOverview {
  incoming: MergeRequestItem[];
  outgoing: MergeRequestItem[];
  friends: FriendItem[];
}

export interface OverlayEntry {
  user_id: number;
  username: string;
  nickname: string;
  avatar_color: string;
  mode: Mode;
  created_at: string;
}

export interface OverlayRegionItem {
  adcode: string;
  name: string;
  level: Level;
  province: string | null;
  parent_name: string | null;
  entries: OverlayEntry[];
  visited_user_ids: number[];
  wishlist_user_ids: number[];
}

export interface OverlayResponse {
  users: UserBrief[];
  regions: OverlayRegionItem[];
}

export interface CommonWishlistItem {
  adcode: string;
  name: string;
  level: Level;
  province: string | null;
  parent_name: string | null;
  count: number;
  total_users: number;
  users: UserBrief[];
}

export interface CommonWishlistResponse {
  users: UserBrief[];
  total_users: number;
  items: CommonWishlistItem[];
}

export type RegionInput = Pick<Region, 'adcode' | 'name' | 'level' | 'mode' | 'province' | 'parent_name'>;
export type SpotInput = Pick<Spot, 'name' | 'lng' | 'lat' | 'mode'> & { note?: string | null };

// ---------- 高铁工具 ----------
export type HsrFootprintFilter = 'all' | 'unvisited' | 'wishlist' | 'visited';

export interface HsrCity {
  adcode: string;
  name: string;
  province: string | null;
  pinyin: string;
  lng: number | null;
  lat: number | null;
  is_hub: boolean;
  user_mode: Mode | null;
}

export interface HsrOrigin extends HsrCity {
  direct_count: number;
}

export interface HsrReachableItem extends HsrCity {
  min_minutes: number;
  line: string;
  train_type: string;
  bucket: string;
}

export interface HsrBucket {
  key: string;
  label: string;
  count: number;
}

export interface HsrOriginsResponse {
  total: number;
  items: HsrOrigin[];
  data_note: string;
}

export interface HsrReachableResponse {
  origin: HsrCity;
  max_minutes: number;
  footprint_filter: HsrFootprintFilter;
  total: number;
  total_in_time: number;
  buckets: HsrBucket[];
  items: HsrReachableItem[];
  data_note: string;
}
