import { uid } from '@/services/ai';
import type {
  Block,
  Field,
  Input as FieldValue,
  Message,
  Submit,
  Values,
} from '@/services/aiTypes';
import { history } from '@umijs/max';
import { Button, Input, Modal, Radio, Select, Switch } from 'antd';
import { useRef, useState } from 'react';

const routes: Record<string, (id: string) => string> = {
  'dailyPlan.item': (id) => '/crm/daily-plans/items/' + id,
  'weeklyPlan.item': (id) => '/crm/weekly-plans/items/' + id,
  'customer.list': () => '/crm/customers',
  'user.list': () => '/system/users',
  'customer.detail': (id) => '/crm/customers/' + id,
  'dailyPlan.list': () => '/crm/daily-plans',
  'weeklyPlan.list': () => '/crm/weekly-plans',
};
function Control({
  f,
  value,
  change,
  disabled,
}: {
  f: Field;
  value: FieldValue | undefined;
  change: (v: FieldValue) => void;
  disabled: boolean;
}) {
  const common = { 'aria-label': f.label, disabled: disabled || f.readOnly };
  if (f.kind === 'select') {
    if (f.appearance === 'rows' || f.appearance === 'chips') {
      if (f.multiple) {
        const selected = Array.isArray(value) ? value : [];
        const allSelected = selected.length === f.options.length;
        return (
          <div className="ai-multi-select">
            <div className="ai-selection-count">
              <span>已选 {selected.length} / {f.options.length}</span>
              <Button type="link" size="small" disabled={common.disabled}
                onClick={() => change(allSelected ? [] : f.options.map((o) => o.value))}>
                {allSelected ? '取消全选' : '全选'}
              </Button>
            </div>
            <div className="ai-checkbox-options" role="group" aria-label={f.label}>
              {f.options.map((option) => (
                <label className="ai-checkbox-row" key={option.value}>
                  <input
                    type="checkbox"
                    checked={selected.includes(option.value)}
                    disabled={common.disabled}
                    onChange={(event) => change(event.target.checked
                      ? [...selected, option.value]
                      : selected.filter((v) => v !== option.value))}
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </div>
          </div>
        );
      }
      return (
        <Radio.Group
          {...common}
          value={value}
          onChange={(e) => change(e.target.value)}
        >
          {f.options.map((o) => (
            <Radio key={o.value} value={o.value}>
              {o.label}
              {o.description && <small>{o.description}</small>}
            </Radio>
          ))}
        </Radio.Group>
      );
    }
    return (
      <Select
        {...common}
        mode={f.multiple ? 'multiple' : undefined}
        value={value ?? undefined}
        options={f.options}
        onChange={change}
        placeholder="请选择"
      />
    );
  }
  if (f.kind === 'boolean')
    return <Switch {...common} checked={value === true} onChange={change} />;
  if (f.kind === 'textarea')
    return (
      <Input.TextArea
        {...common}
        value={String(value ?? '')}
        maxLength={f.maxLength}
        onChange={(e) => change(e.target.value)}
      />
    );
  return (
    <Input
      {...common}
      type={
        f.kind === 'number'
          ? 'number'
          : f.kind === 'date'
          ? 'date'
          : f.kind === 'tel'
          ? 'tel'
          : 'text'
      }
      value={String(value ?? '')}
      onChange={(e) =>
        change(
          f.kind === 'number' && e.target.value !== ''
            ? Number(e.target.value)
            : e.target.value,
        )
      }
    />
  );
}
export default function MessageBlocks({
  msg,
  disabled,
  canResume,
  command,
  compose,
}: {
  msg: Message;
  canResume: boolean;
  disabled: boolean;
  command: (s: Submit) => Promise<void>;
  compose: (text: string) => void;
}) {
  const draftKey = 'xinhe.ai.form.' + msg.conversationId + '.' + msg.id;
  const [values, setValues] = useState<Record<string, Values>>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(draftKey) || '{}');
    } catch {
      return {};
    }
  });
  const retry = useRef({ signature: '', key: '' });
  const [invalid, setInvalid] = useState('');
  const [pending, setPending] = useState(false);
  const action = (id: string) => {
    const a = msg.actions.find((v) => v.id === id);
    if (!a || (a.kind === 'compose' && id === 'revise')) return null;
    const busy =
      pending ||
      (a.kind === 'compose' && disabled) ||
      (a.kind === 'command' &&
        ((disabled && !(canResume && id === 'resume')) ||
          Boolean(a.disabledReason)));
    const invoke = async () => {
      if (a.kind === 'compose') {
        compose(a.text);
        return;
      }
      if (a.kind === 'navigate') {
        const path = routes[a.routeKey];
        if (path) history.push(path(encodeURIComponent(a.params.id || '')));
        return;
      }
      const input: Record<string, Values> = {};
      const blocks = msg.blocks.flatMap((b) =>
        b.type === 'group' ? b.children : [b],
      );
      for (const formId of a.formIds || []) {
        const b = blocks.find((item) => item.id === formId);
        if (b?.type !== 'form') return;
        const fields = { ...b.values, ...values[b.id] };
        for (const f of b.fields)
          if (
            f.required &&
            (fields[f.key] == null || String(fields[f.key]).trim() === '')
          ) {
            setInvalid('请填写' + f.label);
            return;
          }
        input[b.id] = fields;
      }
      const execute = async () => {
        setPending(true);
        setInvalid('');
        try {
          const signature = JSON.stringify([a.handle, input]);
          if (retry.current.signature !== signature)
            retry.current = { signature, key: uid() };
          await command({
            clientActionId: retry.current.key,
            messageId: msg.id,
            revision: msg.revision,
            actionId: a.id,
            handle: a.handle,
            inputs: input,
          });
        } finally {
          setPending(false);
        }
      };
      if (a.style === 'danger') {
        const target = blocks.find((b) => b.type === 'facts');
        const title =
          target?.type === 'facts'
            ? target.items.find((i) => i.label === '当前记录')?.value
            : '';
        Modal.confirm({
          title: '确认删除' + (title ? '「' + title + '」' : '这条记录') + '？',
          content: (target?.type === 'facts' && target.items.find((i) => i.label === '影响')?.value) || '提交后，所选记录将从业务列表中移除。',
          okText: '确认删除',
          okButtonProps: { danger: true },
          cancelText: '取消',
          onOk: execute,
        });
      } else await execute();
    };
    return (
      <Button
        key={id}
        type={a.style === 'primary' ? 'primary' : 'default'}
        danger={a.style === 'danger'}
        disabled={Boolean(busy)}
        onClick={() => void invoke()}
      >
        {a.label}
      </Button>
    );
  };
  const render = (b: Block): React.ReactNode => {
    switch (b.type) {
      case 'text':
        if (msg.role === 'assistant' && msg.blocks.length === 1 &&
            /待办业务[：:]|记录\s*\d+[：:]\s*\{|完成状态[：:]\s*(true|false)|已完成[：:]\s*(创建计划项|删除计划项|新增客户跟进|设置计划完成状态)/.test(b.text))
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
      case 'status':
        return (
          <div key={b.id} className={'ai-status ' + b.tone} role="status">
            <strong>{b.title}</strong>
            {b.detail && <p>{b.detail}</p>}
          </div>
        );
      case 'facts':
        return (
          <dl key={b.id} className="ai-facts">
            {b.items.map((i, n) => (
              <div key={n}>
                <dt>{i.label}</dt>
                <dd>
                  {i.previous && <del>{i.previous} → </del>}
                  {i.value}
                </dd>
              </div>
            ))}
          </dl>
        );
      case 'form':
        return (
          <div className="ai-form" key={b.id}>
            {b.fields.map((f) => (
              <div key={f.key}>
                <label>
                  {f.label}
                  {f.required && <sup> *</sup>}
                </label>
                <Control
                  f={f}
                  disabled={disabled || pending}
                  value={values[b.id]?.[f.key] ?? b.values[f.key]}
                  change={(v) => {
                    const next = {
                      ...values,
                      [b.id]: { ...values[b.id], [f.key]: v },
                    };
                    setValues(next);
                    sessionStorage.setItem(draftKey, JSON.stringify(next));
                    setInvalid('');
                  }}
                />
                {b.errors?.[f.key] && (
                  <small role="alert">{b.errors[f.key]}</small>
                )}
              </div>
            ))}
          </div>
        );
      case 'records':
        return (
          <div key={b.id} className="ai-records">
            {!b.rows.length ? (
              <p>{b.emptyText}</p>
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
                  {b.rows.map((row) => (
                    <tr key={row.id}>
                      {b.columns.map((c, i) => (
                        <td key={c.key} data-label={c.label}>
                          {String(row.cells[c.key] ?? '—')}
                          {i === b.columns.length - 1 && (
                            <>
                              {row.details?.map((f, n) => (
                                <div key={n}>
                                  {f.label} · {f.value}
                                </div>
                              ))}
                              {Boolean(row.actionIds?.length) && <span className="ai-row-actions">{row.actionIds?.map(action)}</span>}
                            </>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {b.moreActionId && action(b.moreActionId)}
          </div>
        );
      case 'actions':
        return (
          <div className="ai-actions" key={b.id}>
            {b.actionIds.map(action)}
          </div>
        );
      case 'group':
        return (
          <section key={b.id}>
            {b.title && <strong>{b.title}</strong>}
            {b.children.map(render)}
          </section>
        );
      default:
        return <p key={(b as Block).id}>{(b as Block).fallback}</p>;
    }
  };
  return (
    <>
      {msg.blocks.map(render)}
      {canResume && action('resume')}
      {invalid && (
        <p role="alert" className="ai-error">
          {invalid}
        </p>
      )}
    </>
  );
}
