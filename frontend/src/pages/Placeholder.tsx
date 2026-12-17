import { Result } from 'antd';

export default function Placeholder({ title }: { title: string }) {
  return <Result status="info" title="开发中" subTitle={'「' + title + '」功能正在开发中，敬请期待。'} />;
}
