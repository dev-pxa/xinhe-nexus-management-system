import robot from '@/assets/ai-assistant.png';
import AccountMenu from '@/components/AccountMenu';
import MessageBlocks from '@/components/AiUI';
import * as api from '@/services/ai';
import type { Message, Submit } from '@/services/aiTypes';
import {
  ArrowDownOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  HistoryOutlined,
  PlusOutlined,
  RightOutlined,
  TeamOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { useModel } from '@umijs/max';
import { Button, Drawer, Input, Modal, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Activity, type ActivityState } from './Activity';
import AppSwitcher from './AppSwitcher';
import ComposerIcon from './ComposerIcon';
import HistoryGroups from './HistoryGroups';
import { useTranscript } from './useTranscript';
import './workbench.less';

const quick = [
  {
    label: '建每日计划',
    permission: 'crm:plan:create',
    text: '帮我建一条每日计划',
    icon: <CalendarOutlined />,
  },
  {
    label: '查我的待办',
    permission: 'crm:plan:view',
    text: '我今天有哪些未完成的计划？',
    icon: <CheckSquareOutlined />,
  },
  {
    label: '建客户',
    permission: 'crm:customer:create',
    text: '帮我新建一个客户',
    icon: <UserAddOutlined />,
  },
  {
    label: '查员工',
    permission: 'system:user:view',
    text: '帮我看看公司有哪些员工和岗位',
    icon: <TeamOutlined />,
  },
];
const connectionError = (e: any) =>
  [502, 503, 504].includes(e?.response?.status) ||
  e?.code === 'ERR_NETWORK' ||
  e?.code === 'ECONNABORTED' ||
  /Network Error|Failed to fetch|timeout|连接中断|网络异常/i.test(
    e?.response?.data?.message || e?.message || '',
  );
const errorText = (e: any) =>
  e?.response?.data?.message || e?.message || '连接中断，请重试';
function Workbench({ user }: { user: API.UserInfo }) {
  const storage = 'xinhe.ai.' + user.id + '.' + (user.companyId || 0);
  const [threads, setThreads] = useState<api.Conversation[]>([]);
  const [conversation, setConversation] = useState('');
  const active = useRef('');
  const live = useRef(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [run, setRun] = useState<string | null>(null);
  const [stage, setStage] = useState<ActivityState>({ phase: 'understand' });
  const [submitting, setSubmitting] = useState<string>();
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const locked = useRef(false);
  const retry = useRef({ text: '', id: '' });
  const [text, setText] = useState('');
  const inputRevision = useRef(0);
  const [error, setError] = useState('');
  const [unknown, setUnknown] = useState<{
    conversation: string;
    key: string;
  }>();
  const [recheckable, setRecheckable] = useState(false);
  const [reconnect, setReconnect] = useState(false);
  const reportError = (e: unknown) => {
    const lost = connectionError(e);
    setReconnect(lost);
    setError(
      lost && /Network Error|Failed to fetch|timeout/i.test(errorText(e))
        ? '连接中断，请检查网络后重试。'
        : errorText(e),
    );
  };
  const verify = async (id: string, key: string) => {
    setRecheckable(false);
    const result = await api.actionResult(id, key);
    if (!live.current || active.current !== id) return;
    await restore(id);
    if (!live.current || active.current !== id) return;
    if (result.recorded) {
      sessionStorage.removeItem(storage + '.pending.' + id);
      sessionStorage.removeItem(storage + '.original.' + id);
      setUnknown(undefined);
      setError('');
    } else {
      setRecheckable(!!sessionStorage.getItem(storage + '.original.' + id));
      setError('暂未查到提交结果，请稍后再查，或重新核对原操作。');
    }
  };
  const recheck = async (id: string, key: string) => {
    const original = sessionStorage.getItem(storage + '.original.' + id);
    if (!original || locked.current || active.current !== id) return;
    locked.current = true;
    setPosting(true);
    try {
      await api.recheck(id, key, original);
      await restore(id);
      sessionStorage.removeItem(storage + '.pending.' + id);
      sessionStorage.removeItem(storage + '.original.' + id);
      if (live.current && active.current === id) {
        setUnknown(undefined);
        setRecheckable(false);
        setError('');
      }
    } catch {
      if (live.current && active.current === id)
        setError('暂时无法重新核对，请稍后再查提交结果。');
    } finally {
      locked.current = false;
      if (live.current) setPosting(false);
    }
  };
  const [drawer, setDrawer] = useState(false);
  const [stopping, setStopping] = useState<string>();
  const { frame, scroller, stick, reset, away, bottom, onScroll } =
    useTranscript(messages, loading, storage, conversation);
  const examples = quick.filter(
    (q) =>
      user.companyId &&
      !(
        q.permission === 'system:user:view' &&
        user.roles.includes('PLATFORM_ADMIN')
      ) &&
      (user.roles.includes('COMPANY_ADMIN') ||
        user.permissions.includes('*') ||
        user.permissions.includes(q.permission)),
  );

  const ideas =
    user.companyId && !user.roles.includes('PLATFORM_ADMIN')
      ? ['有哪些申请等着我批？', '这个月我的考勤有哪些异常？', '我想请一天假']
      : [...examples.map((q) => q.text), '怎么创建每日计划？'].slice(0, 3);

  const select = (id: string) => {
    reset(id);
    active.current = id;
    setConversation(id);
    const pending = sessionStorage.getItem(storage + '.pending.' + id);
    setRecheckable(false);
    setUnknown(pending ? { conversation: id, key: pending } : undefined);
    setReconnect(false);
    setRun(null);
    setMessages([]);
    setDrawer(false);
    setError('');
    stick.current = true;
    retry.current = { text: '', id: '' };
    inputRevision.current++;
    const key = storage + '.input.' + id;
    const saved = sessionStorage.getItem(key) || '';
    if (api.containsCredential(saved)) {
      sessionStorage.removeItem(key);
      setText('');
    } else setText(saved);
    if (id) localStorage.setItem(storage, id);
    else localStorage.removeItem(storage);
  };
  const restore = async (id: string) => {
    const s = await api.snapshot(id);
    if (!live.current || active.current !== id) return;
    setMessages(s.messages);
    setRun(s.activeRunId);
  };
  useEffect(() => {
    if (
      !conversation ||
      run ||
      unknown ||
      posting ||
      !messages.some((m) => m.lifecycle)
    )
      return;
    let stopped = false;
    const sync = async () => {
      if (document.hidden || locked.current || active.current !== conversation)
        return;
      const state = await api.snapshot(conversation).catch(() => null);
      if (
        !stopped &&
        state &&
        !locked.current &&
        active.current === conversation
      ) {
        setMessages(state.messages);
        setRun(state.activeRunId);
      }
    };
    const changed = (e: StorageEvent) => {
      if (e.key === storage + '.changed.' + conversation) void sync();
    };
    window.addEventListener('storage', changed);
    document.addEventListener('visibilitychange', sync);
    return () => {
      stopped = true;
      window.removeEventListener('storage', changed);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [conversation, run, posting, unknown, messages, storage]);
  const open = async (id: string) => {
    select(id);
    setLoading(true);
    try {
      if (id) {
        const key = sessionStorage.getItem(storage + '.pending.' + id);
        if (key) await verify(id, key);
        else await restore(id);
      }
    } catch (e) {
      if (live.current && active.current === id) reportError(e);
    } finally {
      if (live.current && active.current === id) setLoading(false);
    }
  };
  const init = async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await api.list();
      if (!live.current) return;
      setThreads(rows);
      const previous = localStorage.getItem(storage) || '';
      await open(rows.some((r) => r.id === previous) ? previous : '');
    } catch (e) {
      if (live.current) {
        reportError(e);
        setLoading(false);
      }
    }
  };
  useEffect(() => {
    live.current = true;
    void init();
    return () => {
      live.current = false;
    };
  }, [storage]);
  useEffect(() => {
    setStage({ phase: 'understand' });
    if (!run || !conversation) return;
    const controller = new AbortController();
    const alive = () =>
      !controller.signal.aborted &&
      live.current &&
      active.current === conversation;
    const monitor = async () => {
      let retryMs = 1200;
      while (alive()) {
        try {
          await api.watch(run, controller.signal, (event) => {
            if (!alive() || event.runId !== run) return;
            if (event.type === 'run.progress')
              setStage({
                phase: event.phase ?? 'understand',
                label: event.label,
              });
            if (event.type === 'text.delta') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id !== event.messageId
                    ? m
                    : {
                        ...m,
                        blocks: m.blocks.map((b) =>
                          b.type === 'text' && b.id === event.blockId
                            ? { ...b, text: b.text + event.append }
                            : b,
                        ),
                      },
                ),
              );
            }
            if (event.type === 'message.snapshot')
              setMessages((prev) => [
                ...prev.filter((m) => m.id !== event.message.id),
                event.message,
              ]);
          });
        } catch {
          if (!alive()) return;
          setStage({ phase: 'reconnect' });
        }
        if (!alive()) return;
        try {
          const state = await api.snapshot(conversation);
          if (!alive()) return;
          setMessages(state.messages);
          setRun(state.activeRunId);
          setError('');
          if (state.activeRunId !== run) return;
          retryMs = 1200;
        } catch (e) {
          if (!alive()) return;
          const failure = e as {
            status?: number;
            response?: { status?: number };
          };
          const status = failure.response?.status ?? failure.status;
          if (status === 404 || status === 403) {
            setThreads((rows) =>
              rows.filter((item) => item.id !== conversation),
            );
            select('');
            setError(
              status === 404
                ? '该会话已删除，已返回新会话。'
                : '当前已无权查看该会话。',
            );
            return;
          }
          if (status === 401 || status === 409) {
            setRun(null);
            reportError(e);
            return;
          }
          setError('正在恢复连接 · ' + errorText(e));
        }
        await new Promise((resolve) => setTimeout(resolve, retryMs));
        retryMs = Math.min(15000, retryMs * 2);
      }
    };
    void monitor();
    return () => controller.abort();
  }, [run, conversation]);
  const edit = (v: string) => {
    inputRevision.current++;
    setText(v);
    const key = storage + '.input.' + active.current;
    if (!v || api.containsCredential(v)) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, v);
  };
  const send = async (value: string) => {
    value = value.trim();
    if (!value || locked.current || run || loading || unknown) return;
    if (api.containsCredential(value)) {
      setError(
        '请移除密码、密钥或登录凭证后再发送。新人请通过入职链接自行填写密码。',
      );
      return;
    }
    const sentRevision = inputRevision.current;
    const fromComposer = value === text.trim();
    locked.current = true;
    setPosting(true);
    setError('');
    setSending(true);
    let id = active.current;
    try {
      if (!id) {
        const created = await api.create();
        if (!live.current || active.current !== id) return;
        id = created.id;
        active.current = id;
        setConversation(id);
        localStorage.setItem(storage, id);
        // Move only this new conversation's current draft, including edits during create().
        const blankKey = storage + '.input.';
        const current = sessionStorage.getItem(blankKey);
        if (current !== null) {
          sessionStorage.setItem(blankKey + id, current);
          sessionStorage.removeItem(blankKey);
        }
      }
      if (retry.current.text !== value)
        retry.current = { text: value, id: api.uid() };
      const last = messages[messages.length - 1];
      const receipt = await api.send(
        id,
        value,
        retry.current.id,
        last ? { messageId: last.id, revision: last.revision } : undefined,
      );
      if (!live.current || active.current !== id) return;
      if (fromComposer && inputRevision.current === sentRevision) edit('');
      retry.current = { text: '', id: '' };
      stick.current = true;
      setRun(receipt.runId);
      await restore(id);
      const list = await api.list();
      if (live.current) setThreads(list);
    } catch (e) {
      if (live.current) {
        reportError(e);
        if (id) await restore(id).catch(() => {});
      }
    } finally {
      locked.current = false;
      if (live.current) {
        setPosting(false);
        setSending(false);
      }
    }
  };
  const command = async (body: Submit, msg: Message) => {
    if (locked.current || unknown) return;
    locked.current = true;
    setPosting(true);
    try {
      setError('');
      const label =
        body.actionId === 'confirm'
          ? '正在提交'
          : body.actionId === 'cancel'
          ? '正在取消'
          : body.actionId === 'resume'
          ? '正在恢复草稿'
          : msg.card?.intent === 'query'
          ? '正在查询相关记录'
          : '正在更新卡片';
      setSubmitting(label);
      const pendingKey = storage + '.pending.' + msg.conversationId;
      if (body.actionId === 'confirm') {
        sessionStorage.setItem(pendingKey, body.clientActionId);
        sessionStorage.setItem(
          storage + '.original.' + msg.conversationId,
          msg.id,
        );
      }
      const result = await api.submit(msg.taskId!, body);
      localStorage.setItem(
        storage + '.changed.' + msg.conversationId,
        result.id,
      );
      const formKey = 'xinhe.ai.form.' + msg.conversationId + '.' + msg.id;
      sessionStorage.removeItem(formKey);
      sessionStorage.removeItem(formKey + '.revision');
      sessionStorage.removeItem(pendingKey);
      sessionStorage.removeItem(storage + '.original.' + msg.conversationId);
      if (live.current && active.current === msg.conversationId) {
        stick.current = true;
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== result.id && m.id !== result.replaces),
          result,
        ]);
        const list = await api.list();
        if (live.current) setThreads(list);
      }
    } catch (e) {
      if (!live.current || active.current !== msg.conversationId) return;
      const id = msg.conversationId;
      if (
        body.actionId === 'confirm' &&
        (connectionError(e) || Number((e as any)?.response?.status) >= 500) &&
        sessionStorage.getItem(storage + '.pending.' + id)
      ) {
        setUnknown({ conversation: id, key: body.clientActionId });
        setError('正在核对提交结果，请勿重复提交。');
        await verify(id, body.clientActionId).catch(() =>
          setError('暂时无法核对提交结果，请恢复网络后再查。'),
        );
      } else {
        sessionStorage.removeItem(storage + '.pending.' + id);
        sessionStorage.removeItem(storage + '.original.' + id);
        const snapshot = await api.snapshot(id).catch(() => null);
        if (active.current !== id) return;
        const expired =
          (e as any)?.response?.status === 410 ||
          /操作已过期|核对已过期/.test(errorText(e));
        if (snapshot || expired) {
          setMessages((prev) =>
            (snapshot?.messages || prev).map((m) =>
              m.id === msg.id && expired && m.lifecycle
                ? {
                    ...m,
                    lifecycle: { ...m.lifecycle, status: 'EXPIRED' as const },
                  }
                : m,
            ),
          );
          if (snapshot) setRun(snapshot.activeRunId);
        }
        if (
          !(expired && msg.lifecycle) &&
          !snapshot?.messages.some((m) => m.replaces === msg.id)
        )
          reportError(e);
      }
    } finally {
      locked.current = false;
      if (live.current) {
        setPosting(false);
        setSubmitting(undefined);
      }
    }
  };
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [modal, modalContext] = Modal.useModal();
  const confirmDelete = (item?: api.Conversation) => {
    modal.confirm({
      title: item ? '删除这条会话？' : '清空全部历史会话？',
      content:
        (item
          ? '会话“' + item.title + '”'
          : '当前账号在本公司的全部 ' + threads.length + ' 条会话') +
        '及其中的消息、草稿将被删除。已办理的业务记录会保留。',
      okText: item ? '删除会话' : '清空历史',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: async () => {
        if (locked.current) throw new Error('请等待当前操作完成');
        locked.current = true;
        setPosting(true);
        try {
          await api.deleteHistory(item?.id);
          if (!live.current) return;
          const formPrefixes = (item ? [item] : threads).map(
            (row) => 'xinhe.ai.form.' + row.id + '.',
          );
          for (const key of Object.keys(sessionStorage)) {
            if (formPrefixes.some((prefix) => key.startsWith(prefix)))
              sessionStorage.removeItem(key);
            for (const kind of ['input', 'scroll']) {
              const prefix = storage + '.' + kind + '.';
              if (item ? key === prefix + item.id : key.startsWith(prefix))
                sessionStorage.removeItem(key);
            }
          }
          if (!item || item.id === active.current) select('');
          setThreads((current) =>
            item ? current.filter((row) => row.id !== item.id) : [],
          );
          if (!item) setExpanded({});
        } catch (err) {
          reportError(err);
          throw err;
        } finally {
          locked.current = false;
          if (live.current) setPosting(false);
        }
      },
    });
  };
  const recent = (
    <>
      <Button
        className="ai-new"
        aria-label="新会话"
        type="primary"
        icon={<PlusOutlined />}
        disabled={posting || loading}
        onClick={() => void open('')}
      >
        新会话
      </Button>
      <div className="ai-history-heading">
        <h3>
          <ClockCircleOutlined /> 最近会话
        </h3>
        {threads.length > 0 && (
          <Button
            size="small"
            type="text"
            danger
            disabled={posting || loading}
            onClick={() => confirmDelete()}
          >
            清空历史
          </Button>
        )}
      </div>
      {threads.length === 0 ? (
        <small>暂无历史对话</small>
      ) : (
        <HistoryGroups
          rows={threads}
          active={conversation}
          busy={posting || loading}
          expanded={expanded}
          toggle={(key, next) =>
            setExpanded((prev) => ({ ...prev, [key]: next }))
          }
          open={(id) => void open(id)}
          remove={confirmDelete}
        />
      )}
    </>
  );
  const activity: ActivityState | undefined = run
    ? stage
    : submitting
    ? { phase: 'submit', label: submitting }
    : sending
    ? { phase: 'understand', label: '正在发送' }
    : undefined;
  const latest = new Map<string, string>();
  for (const msg of messages)
    if (msg.taskId && msg.role === 'assistant') latest.set(msg.taskId, msg.id);
  return (
    <main className="ai-workbench" ref={frame}>
      {modalContext}
      <div className="ai-head" role="group" aria-label="助手工具">
        <AppSwitcher />
        <strong>芯河 AI 助手</strong>
        {away && !loading && messages.length > 0 && (
          <Button
            className="ai-jump"
            shape="round"
            icon={<ArrowDownOutlined />}
            onClick={bottom}
          >
            回到最新
          </Button>
        )}
        <div className="ai-tools">
          <Button
            aria-label="新建对话"
            title="新建对话"
            icon={<PlusOutlined />}
            disabled={posting || loading}
            onClick={() => void open('')}
          />
          <Button
            aria-label="历史会话"
            title="历史会话"
            icon={<HistoryOutlined />}
            onClick={() => setDrawer(true)}
          />
        </div>
        <AccountMenu user={user} compact />
      </div>
      <section className="ai-main">
        <div className="ai-scroll" ref={scroller} onScroll={onScroll}>
          {loading ? (
            <div className="ai-center">
              <Spin /> 正在读取对话
            </div>
          ) : !messages.length && !activity ? (
            <div className="ai-welcome">
              <div className="ai-hero">
                <img src={robot} alt="" />
                <h1>你好，我是芯河助手</h1>
              </div>
              <section className="ai-ideas">
                <h2>
                  <i>?</i> 猜你想办
                </h2>
                {ideas.map((t) => (
                  <button
                    key={t}
                    disabled={posting}
                    onClick={() => void send(t)}
                  >
                    {t}
                    <RightOutlined />
                  </button>
                ))}
              </section>
              <div className="ai-shortcuts">
                {examples.map((q) => (
                  <button
                    aria-label={q.label}
                    key={q.label}
                    disabled={posting}
                    onClick={() => void send(q.text)}
                  >
                    {q.icon}
                    <span>{q.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="ai-transcript" role="log" aria-label="对话消息">
              {messages.map((m, i) => (
                <article className={'ai-message ' + m.role} key={m.id}>
                  {m.role === 'assistant' && (
                    <img className="ai-avatar" alt="芯河助手" src={robot} />
                  )}
                  <div className="ai-bubble">
                    <MessageBlocks
                      key={m.revision}
                      msg={m}
                      historical={i < messages.length - 1}
                      canResume={
                        !run &&
                        !posting &&
                        i < messages.length - 1 &&
                        !!m.taskId &&
                        latest.get(m.taskId) === m.id
                      }
                      disabled={
                        i !== messages.length - 1 ||
                        Boolean(run) ||
                        posting ||
                        !!unknown
                      }
                      compose={(value) => {
                        const draft = text.trimEnd();
                        if (!draft || !draft.endsWith(value))
                          edit(draft ? draft + '\n' + value : value);
                        frame.current
                          ?.querySelector<HTMLTextAreaElement>(
                            '.ai-composer textarea',
                          )
                          ?.focus();
                      }}
                      command={(s) => command(s, m)}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        {activity && <Activity state={activity} />}
        {error && (
          <div className="ai-warning" role="alert">
            {error}
            {unknown ? (
              <div className="ai-verification">
                <Button
                  disabled={posting}
                  size="small"
                  onClick={() =>
                    void verify(unknown.conversation, unknown.key).catch(() =>
                      setError('无法查询结果，请稍后再试。'),
                    )
                  }
                >
                  查询提交结果
                </Button>
                {recheckable && (
                  <Button
                    size="small"
                    disabled={posting}
                    onClick={() =>
                      void recheck(unknown.conversation, unknown.key)
                    }
                  >
                    重新核对
                  </Button>
                )}
              </div>
            ) : (
              reconnect && (
                <Button
                  size="small"
                  onClick={() =>
                    void (conversation ? open(conversation) : init())
                  }
                >
                  重新连接
                </Button>
              )
            )}
          </div>
        )}
        <footer className="ai-composer">
          <Input.TextArea
            aria-label="对话输入"
            placeholder="输入你想办理的事情…"
            value={text}
            onChange={(e) => edit(e.target.value)}
            autoSize={{ minRows: 1, maxRows: 4 }}
            maxLength={4000}
            onKeyDown={(e) => {
              if (
                e.key === 'Enter' &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                e.nativeEvent.keyCode !== 229 &&
                !window.matchMedia('(pointer: coarse)').matches
              ) {
                e.preventDefault();
                void send(text);
              }
            }}
          />
          {run || sending ? (
            <Button
              className="ai-send ai-pause"
              shape="circle"
              aria-label="暂停生成"
              title="暂停生成（停止本轮处理）"
              disabled={!run || stopping === run}
              icon={<ComposerIcon generating />}
              onClick={async () => {
                if (!run || stopping === run) return;
                setStopping(run);
                try {
                  await api.stop(run);
                  await restore(conversation);
                } catch (e) {
                  if (live.current && active.current === conversation)
                    reportError(e);
                } finally {
                  if (live.current)
                    setStopping((id) => (id === run ? undefined : id));
                }
              }}
            />
          ) : (
            <Button
              className="ai-send"
              shape="circle"
              aria-label="发送消息"
              title="发送消息"
              disabled={!text.trim() || posting || loading || !!unknown}
              icon={<ComposerIcon generating={false} />}
              onClick={() => void send(text)}
            />
          )}
        </footer>
      </section>
      <Drawer
        title="历史会话"
        placement="left"
        width="min(84vw, 330px)"
        open={drawer}
        onClose={() => setDrawer(false)}
      >
        <div className="ai-history">{recent}</div>
      </Drawer>
    </main>
  );
}
export default function DashboardPage() {
  const { initialState } = useModel('@@initialState');
  const user = initialState?.currentUser;
  return user ? (
    <Workbench key={user.id + ':' + user.companyId} user={user} />
  ) : null;
}
