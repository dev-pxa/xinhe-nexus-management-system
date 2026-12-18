import type { Block, Tag } from '@/services/aiTypes';
import { DownOutlined, UpOutlined } from '@ant-design/icons';
import { useRef, useState } from 'react';
import { Cell, display, Icon } from './presentation';

export function Records({
  block: b,
  action,
  tags,
  allowPreview,
}: {
  block: Extract<Block, { type: 'records' }>;
  action: (id: string) => React.ReactNode;
  allowPreview: boolean;
  tags: (items: Tag[]) => React.ReactNode;
}) {
  const start = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const count = b.rows.length;
  const limit =
    allowPreview &&
    b.previewRows &&
    Number.isInteger(b.previewRows) &&
    b.previewRows > 0
      ? b.previewRows
      : count;
  const rows = expanded ? b.rows : b.rows.slice(0, limit);
  const list = b.appearance && b.appearance !== 'table';
  return (
    <div
      ref={start}
      className={'ai-records ' + (list ? 'aui-list ' + b.appearance : '')}
    >
      {count > limit && (
        <div className="aui-count">
          共 {count} 条{!expanded && ' · 已显示 ' + limit + ' 条'}
        </div>
      )}
      {!b.rows.length ? (
        <p className="aui-empty">{b.emptyText}</p>
      ) : list ? (
        rows.map((row) => (
          <div key={row.id} className="aui-unit">
            <div>
              <strong>
                <Icon {...row} />
                {display(row.title)}
              </strong>
              {row.description && (
                <div className="aui-sub">{display(row.description)}</div>
              )}
              {row.tags && tags(row.tags)}
            </div>
            {!!row.actionIds?.length && (
              <span className="aui-row-buttons">
                {row.actionIds.map((id) => action(id))}
              </span>
            )}
          </div>
        ))
      ) : (
        <table>
          <thead>
            <tr>
              {b.columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {b.columns.map((c, i) => (
                  <td key={c.key} data-label={c.label}>
                    <span className="aui-cell">
                      <Cell value={row.cells[c.key]} format={c.format} />
                    </span>
                    {i === b.columns.length - 1 && (
                      <>
                        {row.details?.map((f, n) => (
                          <div key={n}>
                            {f.label} · <Cell {...f} />
                          </div>
                        ))}
                        {!!row.actionIds?.length && (
                          <span className="ai-row-actions">
                            {row.actionIds.map((id) => action(id))}
                          </span>
                        )}
                      </>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {count > limit && (
        <button
          type="button"
          className="aui-disclose"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
            if (expanded)
              requestAnimationFrame(() =>
                start.current?.scrollIntoView({ block: 'nearest' }),
              );
          }}
        >
          {expanded ? (
            <>
              收起列表 <UpOutlined />
            </>
          ) : (
            <>
              展开剩余 {count - limit} 条 <DownOutlined />
            </>
          )}
        </button>
      )}
      {b.moreActionId && (expanded || limit >= count) && action(b.moreActionId)}
    </div>
  );
}
