import dayjs from 'dayjs';
export type PickItem = { id: number; label: string };
export type Filter = {
  from: string;
  to: string;
  company?: number;
  dept?: number;
  employee?: number;
  actions?: string[];
  model?: string;
  device?: string;
  result?: string;
  issue?: string;
  retry?: boolean;
  hourly: boolean;
  requests: boolean;
  page: number;
};
export type Metric = {
  id: string | number;
  label: string;
  tokens: number;
  inputTokens: number;
  outputTokens: number;
  cached: number;
  cacheBase: number;
  cacheKnown: number;
  hits: number;
  fee: number | null;
  savings: number | null;
  unpriced: number;
  requests: number;
  jobs: number;
  turns: number;
  p50?: number;
  p95?: number;
  people: number;
  missing: number;
  successes: number;
  retries: number;
  duration: number;
};
export type Entry = Metric & {
  task: string;
  run: string;
  moment: string;
  company: string;
  dept: string;
  employee: string;
  actionName: string;
  model: string;
  provider: string;
  revision: number;
  inputPrice: number;
  outputPrice: number;
  cachePrice: number;
  device: string;
  result: string;
  issue?: string | null;
  retry: boolean;
};
export type Budget = {
  id: number;
  label: string;
  amount?: number;
  warning?: number;
  used?: number;
  pending: number;
  allocations?: Budget[];
};
export type Report = {
  platform: boolean;
  scope: number | null;
  companies: PickItem[];
  departments: PickItem[];
  employees: PickItem[];
  models: { id: string; label: string }[];
  actions: { id: string; label: string }[];
  total: Metric;
  previous: Metric;
  trend: Metric[];
  groups: Metric[];
  features: Metric[];
  modelStats: Metric[];
  results: Metric[];
  issues: Metric[];
  latency: { p50: number; p95: number };
  records: Entry[];
  budget: Budget;
};
export const base = '/api/ai/usage';
export const today = () =>
  dayjs(Date.now() + new Date().getTimezoneOffset() * 60000 + 8 * 3600000);
export function period(days = 7) {
  const d = days === -1 ? today().subtract(1, 'day') : today();
  return {
    from: (days === 0
      ? d.startOf('month')
      : days === -7
      ? d.subtract((d.day() + 6) % 7, 'day')
      : d.subtract(Math.max(0, days - 1), 'day')
    ).format('YYYY-MM-DD'),
    to: d.format('YYYY-MM-DD'),
    hourly: Math.abs(days) === 1,
  };
}
export const initial = (): Filter => ({
  ...period(),
  requests: false,
  page: 0,
});
export const fmt = (v?: number | null) =>
  v == null ? '—' : v.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
export const short = (v: number) =>
  v >= 10000 ? fmt(v / 10000) + ' 万' : fmt(v);
export const pct = (a: number, b: number) =>
  b > 0 && a != null ? fmt((a / b) * 100) + '%' : '—';
export const cash = (n?: number | null) =>
  n == null
    ? '待核对'
    : '¥' +
      (+n).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits:
          Math.abs(n) >= 1
            ? 4
            : Math.abs(n) >= 0.001
            ? 6
            : Math.abs(n) >= 0.00000001
            ? 8
            : 14,
      });
export const fee = (v: Metric) => (v.requests === 0 ? '—' : cash(v.fee));
export const known = (v: Metric) =>
  v.requests > 0 && v.missing === v.requests ? '待核对' : short(v.tokens);
export const share = (n: number, d: number) =>
  d > 0 ? Math.min(100, Math.max(0, (100 * n) / d)) : 0;
export const rate = (v: Metric) =>
  v.requests ? pct(v.successes, v.requests) : '—';
export const mean = (v: Metric) =>
  v.jobs && v.missing < v.requests ? v.tokens / v.jobs : 0;
export const duration = (n?: number) =>
  n == null ? '—' : n < 1000 ? fmt(n) + ' 毫秒' : fmt(n / 1000) + ' 秒';
export const cacheRate = (v: Metric) => pct(v.cached, v.cacheBase);
export const changeRate = (v: Metric, prev: Metric) => {
  if (v.missing || prev.missing) return '用量不完整';
  if (!prev.tokens) return v.tokens > 0 ? '新增' : '暂无可比数据';
  const delta = (v.tokens - prev.tokens) / prev.tokens;
  return (delta > 0 ? '+' : '') + fmt(delta * 100) + '%';
};
export function download(rows: Metric[], f: Filter, dimension: string) {
  const csv = [
    [
      dimension,
      '起始日',
      '结束日',
      '输入 Token',
      '其中命中',
      '输出 Token',
      '合计 Token',
      '请求数',
      '成功率',
      '办理次数',
      '参考费用（元）',
      '节省（元）',
      '待核价请求',
      '用量不全请求',
      '时区',
      '导出时间（UTC）',
    ],
    ...rows.map((m) => [
      m.label,
      f.from,
      f.to,
      m.inputTokens,
      m.cached,
      m.outputTokens,
      m.missing === m.requests ? null : m.tokens,
      m.requests,
      rate(m),
      m.jobs,
      m.fee,
      m.savings,
      m.unpriced,
      m.missing,
      '北京时间',
      new Date().toISOString(),
    ]),
  ]
    .map((r) =>
      r
        .map((v) => {
          const s = String(v ?? '未知');
          return (
            '"' +
            (/^[\s]*[=+@-]/.test(s) ? "'" : '') +
            s.replace(/"/g, '""') +
            '"'
          );
        })
        .join(','),
    )
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }),
  );
  link.download = 'AI用量-' + dimension + '-' + f.from + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
