import type { Conversation } from '@/services/ai';
import { DeleteOutlined, DownOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';

const businessDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const dayMs = 86400000;

function groupsFor(rows: Conversation[], today: string) {
  const groups = new Map<string, Conversation[]>();
  for (const row of rows) {
    const time = new Date(row.updatedAtMs ?? row.updatedAt);
    const key = Number.isFinite(time.getTime())
      ? businessDate.format(time)
      : '';
    const entries = groups.get(key) ?? [];
    entries.push(row);
    groups.set(key, entries);
  }
  return [...groups]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, entries]) => {
      const age = (Date.parse(today) - Date.parse(key)) / dayMs;
      return {
        key,
        entries,
        recent: age >= 0 && age < 3,
        label: ['今天', '昨天', '前天'][age] || key || '日期未知',
      };
    });
}

interface Props {
  rows: Conversation[];
  active: string;
  busy: boolean;
  expanded: Record<string, boolean>;
  toggle: (key: string, next: boolean) => void;
  open: (id: string) => void;
  remove: (item: Conversation) => void;
}
export default function HistoryGroups({
  rows,
  active,
  busy,
  expanded,
  toggle,
  open,
  remove,
}: Props) {
  const [today, setToday] = useState(() => businessDate.format(new Date()));
  useEffect(() => {
    const tick = setInterval(
      () => setToday(businessDate.format(new Date())),
      30000,
    );
    return () => clearInterval(tick);
  }, []);
  return (
    <div className="ai-date-groups">
      {groupsFor(rows, today).map((group) => {
        const shown = expanded[group.key] ?? group.recent;
        return (
          <section key={group.key} className="ai-date-group">
            <button
              type="button"
              className="ai-date-toggle"
              aria-expanded={shown}
              onClick={() => toggle(group.key, !shown)}
            >
              <DownOutlined rotate={shown ? 0 : -90} />
              <span>{group.label}</span>
              <small>{group.entries.length}</small>
            </button>
            {shown &&
              group.entries.map((item) => (
                <div
                  key={item.id}
                  className={
                    'ai-history-row' + (item.id === active ? ' current' : '')
                  }
                >
                  <button
                    className="ai-thread"
                    type="button"
                    title={item.title}
                    aria-current={item.id === active || undefined}
                    disabled={busy}
                    onClick={() => open(item.id)}
                  >
                    {item.title}
                  </button>
                  <button
                    className="ai-thread-delete"
                    type="button"
                    disabled={busy}
                    aria-label={'删除会话：' + item.title}
                    title="删除会话"
                    onClick={() => remove(item)}
                  >
                    <DeleteOutlined />
                  </button>
                </div>
              ))}
          </section>
        );
      })}
    </div>
  );
}
