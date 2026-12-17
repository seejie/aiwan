export type Mode = 'visited' | 'wishlist';
export type Level = 'city' | 'county';

export interface Region {
  id: number;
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

export type RegionInput = Pick<Region, 'adcode' | 'name' | 'level' | 'mode' | 'province' | 'parent_name'>;
export type SpotInput = Pick<Spot, 'name' | 'lng' | 'lat' | 'mode'> & { note?: string | null };
