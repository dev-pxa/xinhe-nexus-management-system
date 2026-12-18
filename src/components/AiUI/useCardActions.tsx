import { containsCredential, uid } from '@/services/ai';
import type { Block, Input, Message, Submit, Values } from '@/services/aiTypes';
import { getCurrentOnboardingLink } from '@/services/onboarding';
import { history } from '@umijs/max';
import { Button, Modal, message } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { compatible, leaves, visible } from './conditions';
import { useDraft } from './DraftRecovery';
import { Icon } from './presentation';

const routes: Record<string, (id: string) => string> = {
  'dailyPlan.item': (id) => '/crm/daily-plans/items/' + id,
  'weeklyPlan.item': (id) => '/crm/weekly-plans/items/' + id,
  'approval.list': () => '/approval-center',
  'correction.list': () => '/oa/approval/correction-requests',
  'customer.list': () => '/crm/customers',
  'employee.list': () => '/system/employees',
  'user.list': () => '/system/users',
  'customer.detail': (id) => '/crm/customers/' + id,
  'dailyPlan.list': () => '/crm/daily-plans',
  'weeklyPlan.list': () => '/crm/weekly-plans',
};

export interface CardProps {
  msg: Message;
  canResume: boolean;
  disabled: boolean;
  historical?: boolean;
  command: (s: Submit) => Promise<void>;
  compose: (text: string) => void;
}

export function useCardActions(
  { msg, disabled, canResume, command, compose, historical }: CardProps,
  registry: object,
) {
  const safe = compatible(msg, registry);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const toggle = (id: string) =>
    setCollapsed((old) => ({ ...old, [id]: !old[id] }));
  const { values, edit, tip } = useDraft(msg, historical);
  const retry = useRef({ signature: '', key: '' });
  const [invalid, setInvalid] = useState<{
    form: string;
    key: string;
    message: string;
  }>();
  const deadlines = msg.actions.flatMap((a) =>
    a.kind === 'command' && a.expiresAt ? [Date.parse(a.expiresAt) || 0] : [],
  );
  const offset = useRef(0);
  const clock = useRef<string>();
  if (msg.lifecycle?.serverTime && clock.current !== msg.lifecycle.serverTime) {
    clock.current = msg.lifecycle.serverTime;
    offset.current = Date.parse(msg.lifecycle.serverTime) - Date.now();
  }
  const invalidated = ['EXPIRED', 'FORBIDDEN', 'STALE'].includes(
    msg.lifecycle?.status || '',
  );
  const deadline = invalidated ? 0 : Math.min(...deadlines) - offset.current;
  const [, refresh] = useState(0);
  const expired = deadline <= Date.now();
  useEffect(() => {
    if (!Number.isFinite(deadline) || expired) return;
    const timer = window.setTimeout(
      () => refresh((n) => n + 1),
      Math.min(2147483647, Math.max(0, deadline - Date.now() + 10)),
    );
    return () => window.clearTimeout(timer);
  }, [deadline, expired]);
  const archived = !!historical || expired;
  const fieldsRef = useRef(new Map<string, HTMLElement>());
  const fieldId = (form: string, key: string) => JSON.stringify([form, key]);
  function register(form: string, key: string, el: HTMLElement | null) {
    const id = fieldId(form, key);
    if (el) fieldsRef.current.set(id, el);
    else fieldsRef.current.delete(id);
  }
  const [pending, setPending] = useState(false);
  const blocks = leaves(msg.blocks);
  const all: Record<string, Values> = {};
  for (const block of blocks)
    if (block.type === 'form')
      all[block.id] = { ...block.values, ...values[block.id] };
  const hidden = new Set(
    msg.blocks.flatMap((b) =>
      b.type === 'group' && !visible(b.visibleWhen, all)
        ? b.children.map((child) => child.id)
        : [],
    ),
  );
  const shown = (b: Block) => !hidden.has(b.id) && visible(b.visibleWhen, all);

  async function invoke(id: string, changed?: Record<string, Values>) {
    const a = msg.actions.find((v) => v.id === id);
    if (!a || !safe || pending) return;

    if (a.kind === 'local') {
      if (a.operation === 'copy') {
        const block = blocks.find(
          (b) => b.id === a.target && b.type === 'text',
        );
        if (block?.type !== 'text' || !shown(block)) return;
        try {
          await navigator.clipboard.writeText(block.text);
          message.success('已复制正文');
        } catch {
          message.warning('无法访问剪贴板，请选中正文手动复制');
        }
      } else if (a.operation === 'toggle') toggle(a.target);
      return;
    }
    if (a.kind === 'compose') {
      compose(a.text);
      return;
    }
    if (a.kind === 'navigate') {
      if (a.routeKey === 'onboarding.copy') {
        const invitation = Number(a.params.id);
        if (
          !/^[1-9]\d*$/.test(a.params.id) ||
          !Number.isSafeInteger(invitation)
        )
          return;
        setPending(true);
        try {
          // Request failures are reported by the shared error handler.
          const response = await getCurrentOnboardingLink(invitation).catch(
            () => undefined,
          );
          if (!response) return;
          const token = response.data?.token;
          if (response.code !== 0 || typeof token !== 'string' || !token) {
            message.error('无法获取入职链接，请检查邀请状态和操作权限');
            return;
          }
          const link =
            window.location.origin + '/onboarding/' + encodeURIComponent(token);
          try {
            await navigator.clipboard.writeText(link);
            message.success('入职链接已复制');
          } catch {
            Modal.info({
              title: '请手动复制入职链接',
              content: (
                <input
                  aria-label="入职链接"
                  readOnly
                  style={{ width: '100%' }}
                  value={link}
                  onFocus={(event) => event.target.select()}
                />
              ),
              okText: '关闭',
            });
          }
        } finally {
          setPending(false);
        }
        return;
      }
      const path = routes[a.routeKey];
      if (a.routeKey === 'approval.detail') {
        const { company, account, type, id } = a.params;
        if (
          [company, account, id].every((v) => /^\d+$/.test(v)) &&
          ['LEAVE', 'CORRECTION', 'PROFILE', 'EXPENSE'].includes(type)
        )
          history.push(
            ['/approval-center', company, account, type, id].join('/'),
          );
        return;
      }
      if (Object.hasOwn(routes, a.routeKey) && path)
        history.push(path(encodeURIComponent(a.params.id || '')));
      return;
    }
    if (
      deadline <= Date.now() ||
      a.disabledReason ||
      (disabled && !(canResume && id === 'resume'))
    )
      return;
    const input: Record<string, Values> = {};
    for (const formId of a.formIds || []) {
      const b = blocks.find((item) => item.id === formId);
      if (b?.type !== 'form') return;
      if (!shown(b)) continue;
      const fields = changed?.[b.id] ?? all[b.id];
      for (const f of b.fields) {
        const value = fields[f.key];
        const sensitive =
          typeof value === 'string' && containsCredential(value);
        if (
          sensitive ||
          (f.required && (value == null || String(value).trim() === ''))
        ) {
          setInvalid({
            form: b.id,
            key: f.key,
            message: sensitive
              ? '请移除密码、密钥或登录凭证后再提交。'
              : (f.kind === 'select' ? '请选择' : '请填写') + f.label,
          });
          const group = msg.blocks.find(
            (part) => part.type === 'group' && part.children.includes(b),
          );
          if (group) setCollapsed((old) => ({ ...old, [group.id]: false }));
          requestAnimationFrame(() => {
            const field = fieldsRef.current.get(fieldId(b.id, f.key));
            const target = field?.querySelector<HTMLElement>(
              'input:not([disabled]),textarea:not([disabled]),[role="combobox"],button:not([disabled])',
            );
            target?.focus({ preventScroll: true });
            // Keep the workspace header fixed when centering a long form.
            const viewport = field?.closest('.ai-scroll');
            if (viewport && field) {
              const area = viewport.getBoundingClientRect();
              const rect = field.getBoundingClientRect();
              viewport.scrollTop +=
                rect.top -
                area.top -
                Math.max(0, (area.height - rect.height) / 2);
            } else field?.scrollIntoView({ block: 'nearest' });
          });
          return;
        }
      }
      input[b.id] = fields;
    }
    const execute = async () => {
      if (deadline <= Date.now()) return;
      setPending(true);
      setInvalid(undefined);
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
    if (a.confirm) {
      Modal.confirm({
        title: a.confirm.title,
        content: a.confirm.content,
        okText: a.confirm.okText,
        cancelText: a.confirm.cancelText,
        okButtonProps: {
          danger: a.confirm.tone === 'error' || a.style === 'danger',
        },
        onOk: execute,
      });
    } else if (a.style === 'danger') {
      const target = blocks.find((b) => b.type === 'facts');
      const title =
        target?.type === 'facts'
          ? target.items.find((i) => i.label === '当前记录')?.value
          : '';
      Modal.confirm({
        title: '确认删除' + (title ? '「' + title + '」' : '这条记录') + '？',
        content:
          (target?.type === 'facts' &&
            target.items.find((i) => i.label === '影响')?.value) ||
          '提交后，所选记录将从业务列表中移除。',
        okText: '确认删除',
        okButtonProps: { danger: true },
        cancelText: '取消',
        onOk: execute,
      });
    } else await execute();
  }
  const action = (id: string, children?: React.ReactNode, extraClass = '') => {
    const a = msg.actions.find((v) => v.id === id);
    if (!a || (a.kind === 'compose' && id === 'revise')) return null;
    if (
      archived &&
      a.kind === 'command' &&
      !(id === 'resume' && canResume && !expired && !a.disabledReason)
    )
      return children ? (
        <div key={id} className={extraClass}>
          {children}
        </div>
      ) : null;
    if (historical && a.kind === 'compose') return null;
    const busy =
      !safe ||
      pending ||
      (a.kind === 'compose' && disabled) ||
      (a.kind === 'command' &&
        ((disabled && !(canResume && id === 'resume')) ||
          Boolean(a.disabledReason)));
    return (
      <Button
        key={id}
        className={extraClass}
        type={
          a.style === 'primary'
            ? 'primary'
            : a.style === 'link'
            ? 'link'
            : 'default'
        }
        danger={a.style === 'danger'}
        disabled={Boolean(busy)}
        onClick={() => void invoke(id)}
      >
        {a.iconPosition !== 'end' && <Icon {...a} />}
        {children ?? a.label}
        {a.iconPosition === 'end' && <Icon {...a} />}
      </Button>
    );
  };

  function change(b: Extract<Block, { type: 'form' }>, key: string, v: Input) {
    const next = {
      ...values,
      [b.id]: { ...values[b.id], [key]: v },
    };
    if (b.selectActionId) {
      void invoke(b.selectActionId, {
        [b.id]: { ...all[b.id], [key]: v },
      });
      return;
    }
    edit(next);
    if (invalid?.form === b.id && invalid.key === key) setInvalid(undefined);
  }
  return {
    safe,
    tip,
    action,
    shown,
    toggle,
    collapsed,
    all,
    change,
    invalid,
    register,
    archived,
    expired,
    pending,
  };
}
