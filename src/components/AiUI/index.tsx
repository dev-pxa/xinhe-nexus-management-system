import type { Block, Tag } from '@/services/aiTypes';
import { DownOutlined, UpOutlined } from '@ant-design/icons';
import { Fragment } from 'react';
import './cards.less';
import { leaves } from './conditions';
import { useCardActions, type CardProps } from './useCardActions';

import { Control } from './Control';
import { DraftRecovery } from './DraftRecovery';
import { HistoryCard } from './HistoryCard';
import { Cell, Icon, display } from './presentation';
import { Records } from './Records';
import { TaskProgress } from './TaskProgress';

export default function MessageBlocks(props: CardProps) {
  const { msg, disabled, canResume } = props;
  const parts = leaves(msg.blocks);
  const receipt = parts.some(
    (b) => b.type === 'status' && b.tone === 'success',
  );
  const commands = msg.actions.some((a) => a.kind === 'command');
  const editable =
    msg.actions.some(
      (a) =>
        a.kind === 'command' && (a.id === 'confirm' || a.style === 'danger'),
    ) || msg.card?.intent === 'operation';
  function tags(items: Tag[]) {
    return (
      <div className="aui-tags">
        {items.map((v, i) =>
          v.actionId ? (
            action(v.actionId)
          ) : (
            <span key={i} className={'aui-pill ' + (v.tone || '')}>
              <Icon {...v} />
              {v.label}
            </span>
          ),
        )}
      </div>
    );
  }
  function render(b: Block): React.ReactNode {
    if (!shown(b)) return null;
    if (!Object.hasOwn(registry, b.type))
      return <p key={b.id}>{b.fallback || '内容暂不可用'}</p>;
    return <Fragment key={b.id}>{registry[b.type](b as never)}</Fragment>;
  }
  const registry: {
    [K in Block['type']]: (
      b: Extract<Block, { type: K }> extends never
        ? Block
        : Extract<Block, { type: K }>,
    ) => React.ReactNode;
  } = {
    steps: (b) => <TaskProgress block={b} />,
    heading: (b) => (
      <header className="aui-heading">
        <strong>
          <Icon {...b} />
          {b.title}
        </strong>
        {b.subtitle && <small>{b.subtitle}</small>}
      </header>
    ),
    divider: () => <hr />,
    notice: (b) =>
      b.type === 'notice' && (
        <div className={'ai-status ' + (b.tone || '')}>
          <Icon {...b} />
          {b.title}
        </div>
      ),
    empty: (b) => b.type === 'empty' && <p className="aui-empty">{b.title}</p>,
    tags: (b) => tags(b.items),
    metrics: (b) => (
      <div className="aui-metrics">
        {b.items.map((m, i) => {
          const content = (
            <span>
              <strong>{m.value}</strong>
              <span>{m.label}</span>
            </span>
          );
          return m.actionId ? (
            action(m.actionId, content, 'aui-metric')
          ) : (
            <div className="aui-metric" key={i}>
              {content}
            </div>
          );
        })}
      </div>
    ),
    progress: (b) => {
      const pct =
        b.total > 0
          ? Math.min(100, Math.max(0, Math.round((100 * b.current) / b.total)))
          : 0;
      return (
        <div className="aui-progress">
          {b.appearance === 'line' ? (
            <Cell value={pct} format="progress" />
          ) : (
            <div
              className="aui-circle"
              style={{
                background: 'conic-gradient(#3e71fa 0 ' + pct + '%,#e3ebf9 0)',
              }}
            >
              <strong>{b.total ? pct + '%' : '—'}</strong>
            </div>
          )}
          <div>
            <strong>{b.title}</strong>
            {b.description && (
              <div>
                <span className="aui-pill warning">{b.description}</span>
              </div>
            )}
          </div>
        </div>
      );
    },
    text(b) {
      if (
        msg.role === 'assistant' &&
        msg.blocks.length === 1 &&
        /待办业务[：:]|记录\s*\d+[：:]\s*\{|完成状态[：:]\s*(true|false)|已完成[：:]\s*(创建计划项|删除计划项|新增客户跟进|设置计划完成状态)/.test(
          b.text,
        )
      )
        return <p key={b.id}>这条历史回复缺少可核验的业务结果，请重新查询。</p>;
      return (
        <div key={b.id} className="ai-text">
          {b.format === 'markdown'
            ? b.text
                .split(/(\*\*[^*]+\*\*)/g)
                .map((part, i) =>
                  part.startsWith('**') && part.endsWith('**') ? (
                    <strong key={i}>{part.slice(2, -2)}</strong>
                  ) : (
                    part
                  ),
                )
            : b.text}
        </div>
      );
    },
    status(b) {
      return (
        <div key={b.id} className={'ai-status ' + b.tone} role="status">
          <strong>
            <Icon
              icon={
                b.icon ??
                (b.tone === 'success' ||
                b.tone === 'error' ||
                b.tone === 'warning'
                  ? b.tone
                  : undefined)
              }
            />
            {b.title}
          </strong>
          {b.detail && <p>{b.detail}</p>}
        </div>
      );
    },
    facts(b) {
      const items = receipt
        ? [...b.items].sort(
            (a, z) => Number(z.label === '名称') - Number(a.label === '名称'),
          )
        : b.items;
      return (
        <dl key={b.id} className="ai-facts">
          {items.map((i, n) => (
            <div key={n}>
              <dt>
                <Icon {...i} />
                {i.label}
              </dt>
              <dd>
                {i.previous && (
                  <>
                    <del>{display(i.previous)}</del>
                    <span className="aui-arrow"> → </span>
                  </>
                )}
                <Cell {...i} />
              </dd>
            </div>
          ))}
        </dl>
      );
    },
    form(b) {
      if (archived) {
        return (
          <dl className="ai-facts">
            {b.fields.map((f) => {
              const value = b.values[f.key];
              const ids = Array.isArray(value) ? value : [value];
              const text =
                f.kind === 'select'
                  ? f.options
                      .filter((o) => ids.includes(o.value))
                      .map((o) => o.label)
                      .join('、')
                  : f.kind === 'tel' && value
                  ? String(value).replace(/^(...).+(....)$/, '$1***$2')
                  : display(Array.isArray(value) ? value.join('、') : value);
              return (
                <div key={f.key}>
                  <dt>{f.label}</dt>
                  <dd>{text || '未选择'}</dd>
                </div>
              );
            })}
          </dl>
        );
      }
      return (
        <div
          className={'ai-form' + (b.selectActionId ? ' aui-filters' : '')}
          key={b.id}
        >
          {b.fields.map((f) => (
            <div
              key={f.key}
              ref={(el) => register(b.id, f.key, el)}
              className={
                (invalid?.form === b.id && invalid.key === f.key) ||
                b.errors?.[f.key]
                  ? 'aui-invalid'
                  : undefined
              }
            >
              <label
                hidden={
                  !!b.selectActionId ||
                  (f.kind === 'boolean' && f.appearance === 'checkbox')
                }
              >
                {f.label}
                {f.required && <sup> *</sup>}
              </label>
              <Control
                f={f}
                disabled={archived || disabled || pending || !safe}
                value={all[b.id][f.key]}
                change={(v) => change(b, f.key, v)}
              />
              {invalid?.form === b.id && invalid.key === f.key ? (
                <small role="alert">{invalid.message}</small>
              ) : (
                b.errors?.[f.key] && (
                  <small role="alert">{b.errors[f.key]}</small>
                )
              )}
            </div>
          ))}
        </div>
      );
    },
    records: (b) => (
      <Records
        allowPreview={
          !editable &&
          !parts.some((part) => part.type === 'form' && !part.selectActionId)
        }
        block={b}
        action={action}
        tags={tags}
      />
    ),
    actions(b) {
      return (
        <div className="ai-actions" key={b.id}>
          {b.actionIds.map((id) =>
            archived && id === 'resume' ? null : action(id),
          )}
        </div>
      );
    },
    group(b) {
      const title = (
        <>
          <Icon {...b} />
          {b.title}
        </>
      );
      return (
        <section className={'aui-group ' + (b.layout || 'column')}>
          {b.collapsible ? (
            <button
              type="button"
              className="aui-group-toggle"
              aria-expanded={!collapsed[b.id]}
              onClick={() => toggle(b.id)}
            >
              <span>{b.title ? title : '查看详情'}</span>
              {collapsed[b.id] ? <DownOutlined /> : <UpOutlined />}
            </button>
          ) : (
            b.title && <strong>{title}</strong>
          )}
          {!collapsed[b.id] && b.children.map(render)}
        </section>
      );
    },
  };
  const {
    safe,
    action,
    shown,
    toggle,
    collapsed,
    all,
    change,
    invalid,
    register,
    archived,
    tip,
    expired,
    pending,
  } = useCardActions(props, registry);
  if (msg.schemaVersion !== 1)
    return (
      <p>请升级后查看这条消息。{msg.blocks.map((b) => b.fallback).join(' ')}</p>
    );
  const contents = msg.blocks.map(render);
  const recoverable =
    expired &&
    safe &&
    msg.lifecycle &&
    (msg.lifecycle.recoverable || msg.lifecycle.status === 'FORBIDDEN') &&
    (!props.historical || canResume);
  const resume = recoverable ? (
    <DraftRecovery
      msg={msg}
      command={props.command}
      blocked={disabled && !canResume}
    />
  ) : canResume && !expired && safe ? (
    action('resume')
  ) : null;
  if (archived && commands && !receipt && safe)
    return (
      <HistoryCard msg={msg} expired={expired} resume={resume}>
        {contents}
      </HistoryCard>
    );
  return (
    <>
      {contents}
      {tip && (
        <small className="aui-save-state" role="status">
          {tip}
        </small>
      )}
      {archived && resume}
      {receipt && expired && commands && !recoverable && (
        <small>后续操作已过期，请重新发起。</small>
      )}
      {!safe && <p role="alert">当前版本无法完整展示，请刷新升级后操作。</p>}
    </>
  );
}
