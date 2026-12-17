import type { Mode } from './types';

export const MODE_META: Record<Mode, { label: string; color: string }> = {
  visited: { label: '已去', color: '#fa541c' },
  wishlist: { label: '想去', color: '#1890ff' },
};

export const otherMode = (m: Mode): Mode => (m === 'visited' ? 'wishlist' : 'visited');
