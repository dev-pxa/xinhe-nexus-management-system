import type { Message } from '@/services/aiTypes';
import {
  ClockCircleOutlined,
  DownOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { useState, type ReactNode } from 'react';
import { leaves } from './conditions';
import { display } from './presentation';

export function HistoryCard({
  msg,
  expired,
  resume,
  children,
}: {
  msg: Message;
  expired: boolean;
  resume: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const blocks = leaves(msg.blocks);
  const heading = blocks.find(
    (b) => b.type === 'heading' || b.type === 'status',
  );
  const text = blocks.find((b) => b.type === 'text');
  const field = blocks
    .flatMap((b) => (b.type === 'facts' ? b.items : []))
    .find((f) =>
      ['名称', '当前记录', '客户名称', '计划名称'].includes(f.label),
    );
  const subject = field && display(field.displayValue ?? field.value);
  const title = msg.card?.title || heading?.title || text?.text || '历史操作';
  return (
    <section className="aui-history">
      <button
        className="aui-summary"
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ClockCircleOutlined />
        <span>
          <strong>{title}</strong>
          {subject && <span>{subject}</span>}
        </span>
        {open ? <UpOutlined /> : <DownOutlined />}
      </button>
      {open && <div className="aui-readonly">{children}</div>}
      <div className="aui-history-foot">
        {!(expired && resume) && (
          <span>
            {expired
              ? '操作已过期，请重新发起'
              : resume
              ? '草稿未提交'
              : '历史卡片 · 仅供查看'}
          </span>
        )}
        {resume}
      </div>
    </section>
  );
}
