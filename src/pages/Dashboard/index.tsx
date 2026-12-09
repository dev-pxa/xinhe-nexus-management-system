import robot from '@/assets/ai-assistant.png';
import * as api from '@/services/ai';
import type { Message, Submit } from '@/services/aiTypes';
import {
  CalendarOutlined,
  CheckSquareOutlined,
  ClockCircleOutlined,
  HistoryOutlined,
  PlusOutlined,
  RightOutlined,
  SendOutlined,
  StopOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import { useModel } from '@umijs/max';
import { Button, Drawer, Input, Modal, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import HistoryGroups from './HistoryGroups';
import MessageBlocks from './MessageBlocks';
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
];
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
  const [stage, setStage] = useState('');
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const locked = useRef(false);
  const retry = useRef({ text: '', id: '' });
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [side, setSide] = useState(true);
  const scroller = useRef<HTMLDivElement>(null),
    stick = useRef(true);
  const examples = quick.filter(
    (q) =>
      user.companyId &&
      (user.roles.includes('COMPANY_ADMIN') ||
        user.permissions.includes('*') ||
        user.permissions.includes(q.permission)),
  );
  const restoreScroll = useRef<string | null>(null);
  const select = (id: string) => {
    restoreScroll.current = sessionStorage.getItem(storage + '.scroll.' + id);
    active.current = id;
    setConversation(id);
    setRun(null);
    setMessages([]);
    setDrawer(false);
    setError('');
    stick.current = true;
    retry.current = { text: '', id: '' };
    setText(sessionStorage.getItem(storage + '.input.' + id) || '');
    if (id) localStorage.setItem(storage, id);
    else localStorage.removeItem(storage);
  };
  const restore = async (id: string) => {
    const s = await api.snapshot(id);
    if (!live.current || active.current !== id) return;
    setMessages(s.messages);
    setRun(s.activeRunId);
  };
  const open = async (id: string) => {
    select(id);
    setLoading(true);
    try {
      if (id) await restore(id);
    } catch (e) {
      if (live.current && active.current === id) setError(errorText(e));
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
        setError(errorText(e));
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
    setStage('');
    if (!run || !conversation) return;
    const controller = new AbortController();
    const alive = () =>
      !controller.signal.aborted &&
      live.current &&
      active.current === conversation;
    const monitor = async () => {
      while (alive()) {
        try {
          await api.watch(run, controller.signal, (event) => {
            if (!alive() || event.runId !== run) return;
            if (event.type === 'run.progress') setStage(event.label);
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
        }
        if (!alive()) return;
        try {
          const state = await api.snapshot(conversation);
          if (!alive()) return;
          setMessages(state.messages);
          setRun(state.activeRunId);
          setError('');
          if (state.activeRunId !== run) return;
        } catch (e) {
          if (alive()) setError('正在恢复连接 · ' + errorText(e));
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    };
    void monitor();
    return () => controller.abort();
  }, [run, conversation]);
  useEffect(() => {
    const el = scroller.current;
    if (!el || loading) return;
    if (restoreScroll.current !== null) {
      el.scrollTop = Number(restoreScroll.current);
      restoreScroll.current = null;
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
    } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, run, loading]);
  const edit = (v: string) => {
    setText(v);
    sessionStorage.setItem(storage + '.input.' + active.current, v);
  };
  const send = async (value: string) => {
    value = value.trim();
    if (!value || locked.current || run || loading) return;
    locked.current = true;
    setPosting(true);
    setError('');
    let id = active.current;
    try {
      if (!id) {
        const created = await api.create();
        if (!live.current) return;
        id = created.id;
        active.current = id;
        setConversation(id);
        localStorage.setItem(storage, id);
        sessionStorage.setItem(storage + '.input.' + id, value);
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
      edit('');
      sessionStorage.removeItem(storage + '.input.');
      retry.current = { text: '', id: '' };
      stick.current = true;
      setRun(receipt.runId);
      await restore(id);
      const list = await api.list();
      if (live.current) setThreads(list);
    } catch (e) {
      if (live.current) {
        setError(errorText(e));
        if (id) await restore(id).catch(() => {});
      }
    } finally {
      locked.current = false;
      if (live.current) setPosting(false);
    }
  };
  const command = async (body: Submit, msg: Message) => {
    if (locked.current) return;
    locked.current = true;
    setPosting(true);
    try {
      setError('');
      const result = await api.submit(msg.taskId!, body);
      if (live.current && active.current === msg.conversationId) {
        stick.current = true;
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== result.id),
          result,
        ]);
        const list = await api.list();
        if (live.current) setThreads(list);
      }
    } catch (e) {
      if (live.current) {
        setError(errorText(e));
        await restore(msg.conversationId).catch(() => {});
      }
    } finally {
      locked.current = false;
      if (live.current) setPosting(false);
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
          setError(errorText(err));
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
  return (
    <main className="ai-workbench">
      {modalContext}
      <header className="ai-head">
        <div>
          <span>工作台 / </span>
          <strong>芯河 AI 助手</strong>
        </div>
        <small>{user.companyName || '平台管理'}</small>
        <Button
          aria-label="历史会话"
          icon={<HistoryOutlined />}
          onClick={() =>
            window.matchMedia('(max-width: 760px)').matches
              ? setDrawer(true)
              : setSide(!side)
          }
        />
      </header>
      <div className="ai-shell">
        {side && <aside className="ai-side">{recent}</aside>}
        <section className="ai-main">
          <div
            className="ai-scroll"
            ref={scroller}
            onScroll={() => {
              const e = scroller.current;
              if (e && !loading) {
                stick.current =
                  e.scrollHeight - e.scrollTop - e.clientHeight < 72;
                sessionStorage.setItem(
                  storage + '.scroll.' + active.current,
                  String(e.scrollTop),
                );
              }
            }}
          >
            {loading ? (
              <div className="ai-center">
                <Spin /> 正在读取对话
              </div>
            ) : !messages.length && !run ? (
              <div className="ai-welcome">
                <div className="ai-hero">
                  <img src={robot} alt="" />
                  <h1>你好，我是芯河助手</h1>
                </div>
                <section className="ai-ideas">
                  <h2>
                    <i>?</i> 猜你想办
                  </h2>
                  {[...examples.map((q) => q.text), '怎么创建每日计划？']
                    .slice(0, 3)
                    .map((t) => (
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
                        msg={m}
                        canResume={
                          !run &&
                          !posting &&
                          i < messages.length - 1 &&
                          !messages
                            .slice(i + 1)
                            .some(
                              (other) =>
                                other.taskId === m.taskId &&
                                other.role === 'assistant',
                            )
                        }
                        disabled={
                          i !== messages.length - 1 || Boolean(run) || posting
                        }
                        compose={edit}
                        command={(s) => command(s, m)}
                      />
                    </div>
                  </article>
                ))}
                {run && (
                  <div className="ai-working" role="status">
                    <Spin size="small" /> {stage || '正在处理你的请求…'}
                  </div>
                )}
              </div>
            )}
          </div>
          {error && (
            <div className="ai-warning" role="alert">
              {error}
              <Button
                size="small"
                onClick={() =>
                  void (conversation ? open(conversation) : init())
                }
              >
                重新连接
              </Button>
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
            {run ? (
              <Button
                shape="circle"
                aria-label="停止生成"
                icon={<StopOutlined />}
                onClick={async () => {
                  try {
                    await api.stop(run);
                    await restore(conversation);
                  } catch (e) {
                    setError(errorText(e));
                  }
                }}
              />
            ) : (
              <Button
                type="primary"
                shape="circle"
                aria-label="发送消息"
                disabled={!text.trim() || posting || loading}
                loading={posting}
                icon={<SendOutlined />}
                onClick={() => void send(text)}
              />
            )}
          </footer>
        </section>
      </div>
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
