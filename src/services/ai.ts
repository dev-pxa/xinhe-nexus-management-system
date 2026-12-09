import { request } from '@umijs/max';
import type {
  Accepted,
  Message,
  Snapshot,
  StreamEvent,
  Submit,
} from './aiTypes';
import { getAuthenticatedUser } from './authState';

export const uid = () =>
  crypto.randomUUID?.() ||
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
    n.toString(16),
  ).join('-');
export async function data<T>(url: string, method = 'GET', body?: unknown) {
  const res = await request<API.ApiResponse<T>>(url, { method, data: body });
  if (res.code !== 0) throw new Error(res.message || '请求失败');
  return res.data;
}
const base = '/api/ai';
export type Conversation = {
  id: string;
  title: string;
  updatedAt: string;
  updatedAtMs?: number;
};
export const list = () => data<Conversation[]>(base + '/conversations');
export const create = () =>
  data<{ id: string }>(base + '/conversations', 'POST');
export const snapshot = (id: string) =>
  data<Snapshot>(base + '/conversations/' + id + '/messages');
export const send = (
  id: string,
  text: string,
  clientMessageId: string,
  replyTo?: { messageId: string; revision: number },
) =>
  data<Accepted>(base + '/conversations/' + id + '/messages', 'POST', {
    text,
    clientMessageId,
    replyTo,
  });
export const submit = (task: string, body: Submit) =>
  data<Message>(base + '/tasks/' + task + '/actions', 'POST', body);
export const stop = (run: string) =>
  data(base + '/runs/' + run + '/stop', 'POST');

export async function watch(
  run: string,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
) {
  const user = getAuthenticatedUser();
  const response = await fetch(base + '/runs/' + run + '/events', {
    signal,
    headers: {
      Accept: 'text/event-stream',
      'X-Xinhe-Account': user?.id + ':' + (user?.companyId || 0),
    },
  });
  if (!response.ok || !response.body) throw new Error('进度连接中断');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      let index: number;
      while ((index = buffer.search(/\r?\n\r?\n/)) >= 0) {
        const frame = buffer.slice(0, index);
        buffer = buffer.slice(index).replace(/^\r?\n\r?\n/, '');
        const payload = frame
          .split(/\r?\n/)
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5))
          .join('\n');
        if (payload) onEvent(JSON.parse(payload));
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export const deleteHistory = (id?: string) =>
  data<number>(
    base + '/conversations' + (id ? '/' + encodeURIComponent(id) : ''),
    'DELETE',
  );
