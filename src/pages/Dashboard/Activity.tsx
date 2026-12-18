import {
  FileSearchOutlined,
  FormOutlined,
  LoadingOutlined,
  MessageOutlined,
  SyncOutlined,
} from '@ant-design/icons';

const stages = {
  understand: { icon: MessageOutlined, label: '正在理解你的请求' },
  query: { icon: FileSearchOutlined, label: '正在查询相关记录' },
  preview: { icon: FormOutlined, label: '正在准备核对内容' },
  submit: { icon: LoadingOutlined, label: '正在提交' },
  reconnect: { icon: SyncOutlined, label: '正在恢复连接' },
};
export type ActivityState = { phase: keyof typeof stages; label?: string };
export function Activity({ state }: { state: ActivityState }) {
  const current = Object.hasOwn(stages, state.phase)
    ? stages[state.phase]
    : stages.understand;
  const Symbol = current.icon;
  return (
    <div className="ai-working" role="status" aria-live="polite">
      <Symbol aria-hidden spin={state.phase === 'reconnect'} />
      <span>{state.label || current.label}</span>
      <span className="ai-dots" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    </div>
  );
}
