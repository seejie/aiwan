import { Form, Input, InputNumber, Modal, Radio } from 'antd';
import { MODE_META } from '../../constants';
import type { Mode, SpotInput } from '../../types';

interface Props {
  open: boolean;
  initial: { lng?: number; lat?: number } | null;
  defaultMode: Mode;
  onOk: (spot: SpotInput) => Promise<void>;
  onCancel: () => void;
}

export default function SpotModal({ open, initial, defaultMode, onOk, onCancel }: Props) {
  const [form] = Form.useForm<SpotInput>();

  return (
    <Modal
      title="点亮景点"
      open={open}
      okText="点亮"
      cancelText="取消"
      onCancel={onCancel}
      onOk={async () => {
        const values = await form.validateFields();
        await onOk(values);
      }}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={{
          mode: defaultMode,
          lng: initial?.lng !== undefined ? Number(initial.lng.toFixed(4)) : undefined,
          lat: initial?.lat !== undefined ? Number(initial.lat.toFixed(4)) : undefined,
        }}
      >
        <Form.Item name="name" label="景点名称" rules={[{ required: true, message: '请输入景点名称' }]}>
          <Input placeholder="例如：故宫博物院" maxLength={128} />
        </Form.Item>
        <Form.Item style={{ marginBottom: 0 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <Form.Item name="lng" label="经度" style={{ flex: 1 }} rules={[{ required: true, message: '请输入经度' }]}>
              <InputNumber min={-180} max={180} step={0.0001} placeholder="如 116.397" style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="lat" label="纬度" style={{ flex: 1 }} rules={[{ required: true, message: '请输入纬度' }]}>
              <InputNumber min={-90} max={90} step={0.0001} placeholder="如 39.918" style={{ width: '100%' }} />
            </Form.Item>
          </div>
        </Form.Item>
        <Form.Item name="mode" label="状态">
          <Radio.Group>
            {(Object.keys(MODE_META) as Mode[]).map((m) => (
              <Radio.Button key={m} value={m}>
                {MODE_META[m].label}
              </Radio.Button>
            ))}
          </Radio.Group>
        </Form.Item>
        <Form.Item name="note" label="备注（可选）">
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
