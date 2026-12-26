import {
  BellOutlined,
  ClockCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useModel } from '@umijs/max';
import {
  Button,
  Drawer,
  Grid,
  Space,
  Timeline,
  Typography,
  message,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import styles from './Nudge.less';
import { api, errorText, type Kind } from './tasksApi';

type Delivery = {
  attempt: string;
  revision: number;
  node: string;
  triggerType: string;
  name: string;
  time: string;
  status: string;
};
type CopyStatus = {
  name: string;
  status: string;
  attempts?: number;
  time?: string;
};
type History = {
  enabled: boolean;
  revision: number;
  records: Delivery[];
  copies?: CopyStatus[];
};
function currentCopies(data: History, kind: Kind): CopyStatus[] {
  if (data.copies) return data.copies;
  const revision = data.revision - (kind === 'SALES' || kind === 'ERP' ? 1 : 0);
  return data.records.filter(
    (r) => r.triggerType === 'CC' && r.revision === revision,
  );
}
function copyLabel(row: CopyStatus) {
  switch (row.status) {
    case 'READY':
      return row.attempts ? '等待重试' : '等待发送';
    case 'DISABLED':
      return '未发送 · 公司未开启飞书审核提醒';
    case 'UNBOUND':
      return '未发送 · 抄送人未绑定飞书';
    case 'UNAVAILABLE':
      return '未发送 · 抄送人或飞书账号不可用';
    default:
      return label(row.status, false);
  }
}
type Props = {
  kind: Kind;
  id: number;
  node: string;
  company?: number;
  revision?: number;
  past?: boolean;
  readOnly?: boolean;
  previousSalesRevision?: boolean;
};
const pending = new Map<string, Promise<History>>();
function fetchHistory(url: string, scope: string) {
  const key = scope + url;
  const existing = pending.get(key);
  if (existing) return existing;
  const query = api<History>(url).finally(() => pending.delete(key));
  pending.set(key, query);
  return query;
}
const timeLabel = (time: string) =>
  dayjs(time).format(
    dayjs(time).isSame(dayjs(), 'day') ? 'HH:mm' : 'M月D日 HH:mm',
  );
function label(status: string, result: boolean) {
  const labels: Record<string, string> = {
    SENT: '已发送',
    SENDING: '发送中…',
    UNBOUND: '未发送 · ' + (result ? '申请人' : '审核人') + '未绑定飞书',
    UNAVAILABLE: '未发送 · 飞书账号绑定不可用',
    FAILED: '发送失败',
    INVALID: '未发送 · 收件人不可用',
    MOCK: '模拟发送',
    UNKNOWN: '发送结果待确认',
  };
  return labels[status] || '发送结果待确认';
}
function summarize(rows: Delivery[], result: boolean) {
  const statuses = [...new Set(rows.map((r) => r.status))];
  if (statuses.length === 1) return label(statuses[0], result);
  const types: Record<string, number> = {};
  for (const row of rows) {
    const status = ['UNBOUND', 'UNAVAILABLE', 'INVALID'].includes(row.status)
      ? '未发送'
      : label(row.status, result);
    types[status] = (types[status] || 0) + 1;
  }
  return Object.entries(types)
    .map(([s, n]) => n + ' 人' + s)
    .join('，');
}

export default function Nudge(props: Props) {
  const { initialState } = useModel('@@initialState');
  const key = [
    initialState?.currentUser?.id,
    initialState?.currentUser?.companyId,
    props.company,
    props.kind,
    props.id,
    props.node,
    props.revision,
  ].join('/');
  const singleNode = props.kind === 'SALES' ? 'PENDING_APPROVAL' : 'PENDING';
  if (
    ['CORRECTION', 'PROFILE', 'SALES'].includes(props.kind) &&
    ['APPROVED', 'REJECTED'].includes(props.node)
  )
    return (
      <>
        <DeliveryStatus
          key={key + '/review'}
          {...props}
          node={singleNode}
          past
          readOnly
          previousSalesRevision={props.kind === 'SALES'}
        />
        <DeliveryStatus key={key} {...props} />
      </>
    );
  return <DeliveryStatus key={key} {...props} />;
}
function DeliveryStatus({
  kind,
  id,
  node,
  company,
  revision,
  past,
  readOnly,
  previousSalesRevision,
}: Props) {
  const { enabled: localEnabled } = useModel('approvalReminders');
  const { initialState } = useModel('@@initialState');
  const scope = [
    initialState?.currentUser?.companyId,
    initialState?.currentUser?.id,
  ].join('/');
  const [data, setData] = useState<History>();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [waiting, setWaiting] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [stalled, setStalled] = useState(false);
  const [copiesStalled, setCopiesStalled] = useState(false);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const mobile = !Grid.useBreakpoint().md;
  const base = '/api/approval-center/reminders/' + kind + '/' + id;
  const url = company ? base + '?company=' + company : base;
  const approved = node === 'APPROVED' || (kind === 'ERP' && node === 'OPEN');
  const result = approved || node === 'REJECTED';
  useEffect(() => {
    let active = true;
    let checkedEmpty = false;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 30000;
    const copyDeadline = Date.now() + 90000;
    async function load() {
      try {
        const value = await fetchHistory(url, scope);
        if (!active) return;
        if (!Array.isArray(value?.records)) throw new Error('提醒记录暂不可用');
        setData(value);
        setError('');
        const current = value.records.filter(
          (r) =>
            r.triggerType !== 'CC' &&
            r.node === node &&
            r.revision ===
              (revision ?? value.revision - (previousSalesRevision ? 1 : 0)),
        );
        const unresolved =
          current.some((r) => r.status === 'SENDING') ||
          (waiting && !current.some((r) => r.attempt === waiting));
        const pendingCopies =
          approved &&
          currentCopies(value, kind).some(
            (row) => row.status === 'READY' || row.status === 'SENDING',
          );
        const pollCopies = pendingCopies && Date.now() < copyDeadline;
        setCopiesStalled(pendingCopies && !pollCopies);
        if (
          !checkedEmpty &&
          !past &&
          value.enabled &&
          !current.length &&
          !waiting
        ) {
          checkedEmpty = true;
          timer = setTimeout(load, 1500);
        } else if (unresolved && Date.now() < deadline && !stalled)
          timer = setTimeout(load, 1500);
        else {
          if (waiting) setWaiting('');
          if (unresolved) setStalled(true);
          if (pollCopies)
            timer = setTimeout(load, Date.now() < deadline ? 1500 : 5000);
        }
      } catch {
        if (active) {
          setError('提醒记录暂不可用');
          setWaiting('');
        }
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    url,
    scope,
    node,
    revision,
    waiting,
    refresh,
    localEnabled,
    stalled,
    previousSalesRevision,
    past,
    approved,
    kind,
  ]);
  const records = (data?.records || []).filter(
    (r) =>
      r.triggerType !== 'CC' &&
      r.node === node &&
      r.revision ===
        (revision ?? (data?.revision ?? 0) - (previousSalesRevision ? 1 : 0)),
  );
  const copies = approved && data ? currentCopies(data, kind) : [];
  const groups = new Map<string, Delivery[]>();
  for (const row of records) {
    const group = groups.get(row.attempt);
    if (group) group.push(row);
    else groups.set(row.attempt, [row]);
  }
  const attempts = [...groups.values()];
  const latest = attempts[0];
  const enabled = company ? data?.enabled : localEnabled ?? data?.enabled;
  const inFlight =
    sending ||
    !!waiting ||
    (!stalled && latest?.some((r) => r.status === 'SENDING'));
  const warn = !!latest?.some(
    (r) => !['SENT', 'MOCK', 'SENDING'].includes(r.status),
  );
  const title = result
    ? '申请人结果通知'
    : latest?.[0].triggerType === 'NUDGE' || sending || waiting
    ? '飞书催办'
    : '飞书提醒';
  let summary = '暂无提醒记录';
  if (latest) {
    summary =
      title +
      ' · ' +
      summarize(latest, result) +
      ' ' +
      timeLabel(latest[0].time);
    const previous = attempts
      .slice(1)
      .flat()
      .find((r) => r.status === 'SENT');
    if (warn && previous)
      summary += ' · 上次已发送 ' + timeLabel(previous.time);
  } else if (enabled === false && !result) summary = '本公司未开启飞书审核提醒';
  if (stalled) summary = '发送结果待确认';
  if (sending || waiting) summary = '飞书催办 · 发送中…';
  async function send() {
    if (busy.current || inFlight) return;
    busy.current = true;
    setSending(true);
    setStalled(false);
    try {
      const attempt = await api<string>(
        base + '?node=' + encodeURIComponent(node),
        { method: 'POST' },
      );
      message.success('已发起催办');
      setWaiting(attempt || '');
      setRefresh((n) => n + 1);
    } catch (e) {
      message.error(errorText(e));
    } finally {
      busy.current = false;
      setSending(false);
    }
  }
  if (past && !latest) return null;
  return (
    <div className={styles.notice}>
      {!past && (
        <Typography.Text
          type={warn || error ? 'warning' : 'secondary'}
          role="status"
        >
          {warn || error ? <WarningOutlined /> : <ClockCircleOutlined />}{' '}
          {error ||
            (data || enabled === false
              ? !latest && result
                ? '申请人结果通知 · ' + summary
                : summary
              : '正在读取提醒记录…')}
        </Typography.Text>
      )}
      <Space wrap size="middle" className={styles.controls}>
        {(error || stalled || copiesStalled) && (
          <Button
            type="link"
            size="small"
            onClick={() => {
              setStalled(false);
              setRefresh((n) => n + 1);
            }}
          >
            刷新状态
          </Button>
        )}
        {(latest || copies.length > 0) && (
          <Button
            type="link"
            size="small"
            onClick={() => {
              setOpen(true);
              setRefresh((n) => n + 1);
            }}
          >
            {past && ['CORRECTION', 'PROFILE', 'SALES'].includes(kind)
              ? '审核节点提醒记录'
              : '提醒记录'}
          </Button>
        )}
        {!past && !readOnly && !result && enabled && (
          <Button
            className={styles.nudge}
            type="primary"
            icon={<BellOutlined />}
            loading={!!inFlight}
            onClick={send}
          >
            {inFlight ? '催办中' : '催一下'}
          </Button>
        )}
      </Space>
      <Drawer
        title={result ? '申请人结果通知记录' : '提醒记录'}
        open={open}
        onClose={() => setOpen(false)}
        placement={mobile ? 'bottom' : 'right'}
        height={mobile ? '70dvh' : undefined}
        width={mobile ? undefined : 420}
      >
        {copies.length > 0 && (
          <>
            <Typography.Title level={5}>终审抄送</Typography.Title>
            {copies.map((row, index) => (
              <div key={index} className={styles.person}>
                <span>{row.name}</span>
                <Typography.Text type="secondary">
                  {copyLabel(row)}
                  {row.time && ' · ' + timeLabel(row.time)}
                </Typography.Text>
              </div>
            ))}
            {(copiesStalled || error) && (
              <Button type="link" onClick={() => setRefresh((n) => n + 1)}>
                刷新抄送状态
              </Button>
            )}
            {latest && (
              <Typography.Title level={5}>申请人结果通知</Typography.Title>
            )}
          </>
        )}
        <Timeline
          items={attempts.map((rows) => ({
            children: (
              <>
                <Typography.Text strong>
                  {timeLabel(rows[0].time)}　
                  {
                    (
                      {
                        AUTOMATIC: '自动提醒',
                        NUDGE: '申请人催办',
                        RESULT: '结果通知',
                      } as Record<string, string>
                    )[rows[0].triggerType]
                  }
                </Typography.Text>
                {rows.map((r, i) => (
                  <div className={styles.person} key={i}>
                    <span>{r.name}</span>
                    <Typography.Text type="secondary">
                      {label(r.status, result)}
                    </Typography.Text>
                  </div>
                ))}
                {rows.some((r) => r.status === 'UNBOUND') && (
                  <Typography.Paragraph type="secondary">
                    请收件人从飞书进入系统并绑定本人账号。
                  </Typography.Paragraph>
                )}
                {rows.some((r) =>
                  ['FAILED', 'UNKNOWN', 'INVALID'].includes(r.status),
                ) && (
                  <Typography.Paragraph
                    type="secondary"
                    copyable={{ text: rows[0].attempt }}
                  >
                    排查编号 {rows[0].attempt}
                  </Typography.Paragraph>
                )}
              </>
            ),
          }))}
        />
        <Typography.Text type="secondary">
          已发送表示飞书已受理消息，阅读状态未知。
        </Typography.Text>
      </Drawer>
    </div>
  );
}
