import { Avatar, Card, Empty, List, Segmented, Space, Statistic, Tag, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { MODE_META } from '../../constants';
import type { OverlayRegionItem, UserBrief } from '../../types';

interface Props {
  users: UserBrief[];
  regions: OverlayRegionItem[];
}

export default function OverlaySidePanel({ users, regions }: Props) {
  const [scope, setScope] = useState<'all' | 'shared'>('all');

  const stats = useMemo(() => {
    const sharedVisited = regions.filter((r) => r.visited_user_ids.length >= 2).length;
    const sharedWishlist = regions.filter((r) => r.wishlist_user_ids.length >= 2).length;
    return {
      total: regions.length,
      sharedVisited,
      sharedWishlist,
    };
  }, [regions]);

  const list = useMemo(
    () => (scope === 'shared' ? regions.filter((r) => r.entries.length >= 2) : regions),
    [regions, scope],
  );

  return (
    <Card
      size="small"
      style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
      styles={{ body: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: 12, gap: 10 } }}
      title={'多人叠加明细（' + users.length + ' 人）'}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, background: '#fafafa', padding: 10, borderRadius: 8 }}>
        <Statistic title="覆盖区域" value={stats.total} valueStyle={{ fontSize: 18 }} />
        <Statistic title="共同已去" value={stats.sharedVisited} valueStyle={{ fontSize: 18, color: '#cf1322' }} />
        <Statistic title="共同想去" value={stats.sharedWishlist} valueStyle={{ fontSize: 18, color: '#2f54eb' }} />
      </div>

      <Segmented
        block
        value={scope}
        onChange={(v) => setScope(v as 'all' | 'shared')}
        options={[
          { value: 'all', label: '全部叠加 (' + regions.length + ')' },
          { value: 'shared', label: '多人重合 (' + regions.filter((r) => r.entries.length >= 2).length + ')' },
        ]}
      />

      <div style={{ flex: 1, overflow: 'auto' }}>
        {list.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无匹配的叠加区域" />
        ) : (
          <List
            size="small"
            dataSource={list}
            renderItem={(item) => (
              <List.Item style={{ display: 'block', padding: '8px 4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Space size={6}>
                    <b>{item.name}</b>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {item.level === 'county' ? (item.parent_name ? item.parent_name + ' · 区县' : '区县') : item.province || ''}
                    </Typography.Text>
                  </Space>
                  {item.entries.length >= 2 && <Tag color="gold" style={{ margin: 0 }}>{item.entries.length} 人重合</Tag>}
                </div>
                <Space size={[4, 4]} wrap>
                  {item.entries.map((e) => (
                    <Tag key={e.user_id} style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Avatar size={14} style={{ backgroundColor: e.avatar_color, fontSize: 10 }}>
                        {e.nickname.slice(0, 1)}
                      </Avatar>
                      <span>{e.nickname}</span>
                      <span style={{ color: MODE_META[e.mode].color, fontWeight: 600 }}>
                        {MODE_META[e.mode].label}
                      </span>
                    </Tag>
                  ))}
                </Space>
              </List.Item>
            )}
          />
        )}
      </div>
    </Card>
  );
}
