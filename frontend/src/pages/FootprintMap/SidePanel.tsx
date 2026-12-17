import { DeleteOutlined, SwapOutlined } from '@ant-design/icons';
import { Button, Card, Col, Empty, List, Popconfirm, Row, Segmented, Statistic, Tag, Tooltip } from 'antd';
import { useState } from 'react';
import { MODE_META, otherMode } from '../../constants';
import type { Mode, Region, Spot, Stats } from '../../types';

interface Props {
  stats: Stats | null;
  regions: Region[];
  spots: Spot[];
  onRegionMode: (r: Region, mode: Mode) => void;
  onRegionDelete: (r: Region) => void;
  onSpotMode: (s: Spot, mode: Mode) => void;
  onSpotDelete: (s: Spot) => void;
}

export default function SidePanel({ stats, regions, spots, onRegionMode, onRegionDelete, onSpotMode, onSpotDelete }: Props) {
  const [tab, setTab] = useState<'region' | 'spot'>('region');
  const s = stats;
  const num = (v: number | undefined, color: string) => (
    <Statistic value={v ?? 0} valueStyle={{ color, fontSize: 22 }} />
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, height: '100%', minHeight: 0 }}>
      <Card size="small" title="足迹统计">
        <Row gutter={[8, 12]}>
          <Col span={8}>
            <div style={{ color: '#888', fontSize: 12 }}>已去城市</div>
            {num(s?.visited_cities, MODE_META.visited.color)}
          </Col>
          <Col span={8}>
            <div style={{ color: '#888', fontSize: 12 }}>已去区县</div>
            {num(s?.visited_counties, MODE_META.visited.color)}
          </Col>
          <Col span={8}>
            <div style={{ color: '#888', fontSize: 12 }}>涉及省份</div>
            {num(s?.visited_provinces, MODE_META.visited.color)}
          </Col>
          <Col span={8}>
            <div style={{ color: '#888', fontSize: 12 }}>已去景点</div>
            {num(s?.visited_spots, MODE_META.visited.color)}
          </Col>
          <Col span={8}>
            <div style={{ color: '#888', fontSize: 12 }}>想去城市/区县</div>
            {num(s?.wishlist_regions, MODE_META.wishlist.color)}
          </Col>
          <Col span={8}>
            <div style={{ color: '#888', fontSize: 12 }}>想去景点</div>
            {num(s?.wishlist_spots, MODE_META.wishlist.color)}
          </Col>
        </Row>
      </Card>

      <Card
        size="small"
        style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
        styles={{ body: { flex: 1, minHeight: 0, overflow: 'auto', padding: '4px 12px' } }}
        title={
          <Segmented
            size="small"
            value={tab}
            onChange={(v) => setTab(v as 'region' | 'spot')}
            options={[
              { label: '城市/区县 (' + regions.length + ')', value: 'region' },
              { label: '景点 (' + spots.length + ')', value: 'spot' },
            ]}
          />
        }
      >
        {tab === 'region' ? (
          <List
            size="small"
            locale={{ emptyText: <Empty description="还没有点亮的城市或区县" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            dataSource={regions}
            renderItem={(r) => (
              <List.Item
                actions={[
                  <Tooltip key="m" title={'切换为' + MODE_META[otherMode(r.mode)].label}>
                    <Button type="text" size="small" icon={<SwapOutlined />} onClick={() => onRegionMode(r, otherMode(r.mode))} />
                  </Tooltip>,
                  <Popconfirm key="d" title={'取消点亮「' + r.name + '」？'} okText="取消点亮" cancelText="保留" onConfirm={() => onRegionDelete(r)}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <>
                      <Tag color={MODE_META[r.mode].color} style={{ marginRight: 6 }}>{MODE_META[r.mode].label}</Tag>
                      {r.name}
                    </>
                  }
                  description={[r.province, r.parent_name !== r.province ? r.parent_name : null].filter(Boolean).join(' · ') + (r.level === 'county' ? '（区县）' : '（市）')}
                />
              </List.Item>
            )}
          />
        ) : (
          <List
            size="small"
            locale={{ emptyText: <Empty description="还没有点亮的景点" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
            dataSource={spots}
            renderItem={(sp) => (
              <List.Item
                actions={[
                  <Tooltip key="m" title={'切换为' + MODE_META[otherMode(sp.mode)].label}>
                    <Button type="text" size="small" icon={<SwapOutlined />} onClick={() => onSpotMode(sp, otherMode(sp.mode))} />
                  </Tooltip>,
                  <Popconfirm key="d" title={'删除景点「' + sp.name + '」？'} okText="删除" cancelText="保留" onConfirm={() => onSpotDelete(sp)}>
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <>
                      <Tag color={MODE_META[sp.mode].color} style={{ marginRight: 6 }}>{MODE_META[sp.mode].label}</Tag>
                      {sp.name}
                    </>
                  }
                  description={sp.lng.toFixed(3) + ', ' + sp.lat.toFixed(3) + (sp.note ? ' · ' + sp.note : '')}
                />
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
}
