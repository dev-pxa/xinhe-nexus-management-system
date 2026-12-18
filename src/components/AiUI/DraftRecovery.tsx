import { containsCredential, data, uid } from '@/services/ai';
import type { Message, Submit, Values } from '@/services/aiTypes';
import { Button, Modal } from 'antd';
import { useEffect, useRef, useState } from 'react';

type Fields = Record<string, Values>;
export function useDraft(msg: Message, historical?: boolean) {
  const life = msg.lifecycle;
  const key = 'xinhe.ai.form.' + msg.conversationId + '.' + msg.id;
  const rev = useRef(life?.revision || 1);
  const [values, setValues] = useState<Fields>(() => {
    try {
      const cached = sessionStorage.getItem(key);
      if (
        cached &&
        (!life ||
          Number(sessionStorage.getItem(key + '.revision')) === life.revision)
      )
        return JSON.parse(cached);
    } catch {}
    return life?.values || {};
  });
  const [tip, setTip] = useState(life?.values ? '已恢复暂存资料' : '');
  const pending = useRef<Fields>();
  const timer = useRef<number>();
  const running = useRef(false);
  const saveable =
    !!life?.recoverable && life.status === 'EDITING' && !historical;
  const flush = async () => {
    const current = pending.current;
    if (!current || running.current) return;
    running.current = true;
    pending.current = undefined;
    try {
      const response = await data<{ revision: number }>(
        '/api/ai/conversations/' + msg.conversationId + '/draft',
        'PUT',
        {
          messageId: msg.id,
          revision: rev.current,
          values: current,
        },
      );
      rev.current = response.revision;
      if (pending.current) {
        sessionStorage.setItem(key + '.revision', String(response.revision));
      } else {
        sessionStorage.removeItem(key);
        sessionStorage.removeItem(key + '.revision');
        setTip('资料已暂存');
      }
    } catch (e) {
      const conflict = (e as any)?.response?.status === 409;
      setTip(
        conflict
          ? '草稿已更新，请重新打开会话'
          : '暂存未成功，请检查网络后重试',
      );
    } finally {
      running.current = false;
      if (pending.current) void flush();
    }
  };
  useEffect(() => {
    if (!life || !saveable) return;
    if (life.revision > rev.current && !running.current && !pending.current) {
      rev.current = life.revision;
      setValues(life.values || {});
      setTip('已同步最新草稿');
    }
  }, [life, saveable]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) void flush();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      clearTimeout(timer.current);
      void flush();
    };
  }, [key]);
  function edit(next: Fields) {
    setValues(next);
    if (
      Object.values(next).some((fields) =>
        Object.values(fields).some(
          (v) => typeof v === 'string' && containsCredential(v),
        ),
      )
    ) {
      clearTimeout(timer.current);
      pending.current = undefined;
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(key + '.revision');
      setTip('请移除密码、密钥或登录凭证后再暂存。');
      return;
    }
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
      if (saveable)
        sessionStorage.setItem(key + '.revision', String(rev.current));
    } catch {
      // A blocked browser cache must not prevent server autosave.
    }
    if (!saveable) return;
    pending.current = next;
    setTip('正在暂存…');
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 650);
  }
  return { values, edit, tip: saveable ? tip : '' };
}
export function DraftRecovery({
  msg,
  command,
  blocked,
}: {
  msg: Message;
  command: (s: Submit) => Promise<void>;
  blocked: boolean;
}) {
  const life = msg.lifecycle!;
  const review = msg.actions.some((a) => a.id === 'confirm');
  const resume = (id: string) =>
    command({
      clientActionId: uid(),
      messageId: msg.id,
      revision: msg.revision,
      actionId: id,
      handle: life.recoveryHandle,
      inputs: {},
    });
  if (life.status === 'FORBIDDEN')
    return <div className="aui-renew">当前已无权办理此事项</div>;
  return (
    <section className="aui-renew">
      <span>
        {review ? '上次核对已过期，请重新核对。' : '已保留办理进度和暂存资料。'}
      </span>
      <div>
        <Button
          disabled={blocked}
          type="primary"
          onClick={() => void resume('refreshDraft')}
        >
          {review
            ? '重新核对'
            : life.status === 'PAUSED' ||
              msg.blocks.some(
                (b) => b.type === 'steps' && b.state === 'waiting',
              ) ||
              msg.actions.some((a) => a.id === 'batchNext')
            ? '继续办理'
            : '继续填写'}
        </Button>
        <Button
          disabled={blocked}
          onClick={() =>
            Modal.confirm({
              title: '放弃这份草稿？',
              content: '未提交的资料将被清除，已办理的事项会保留。',
              okText: '放弃草稿',
              okButtonProps: { danger: true },
              cancelText: '返回',
              onOk: () => resume('discardDraft'),
            })
          }
        >
          放弃草稿
        </Button>
      </div>
    </section>
  );
}
