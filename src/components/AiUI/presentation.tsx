import type { Decoration, Format, Tone, Value } from '@/services/aiTypes';
import {
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseCircleFilled,
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleFilled,
  FileDoneOutlined,
  FilterOutlined,
  PhoneOutlined,
  PieChartOutlined,
  PlusOutlined,
  RightOutlined,
  ScheduleOutlined,
  StarFilled,
  StarOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';

const icons = {
  plan: CalendarOutlined,
  schedule: ScheduleOutlined,
  customer: TeamOutlined,
  employee: UserOutlined,
  follow: PhoneOutlined,
  approval: FileDoneOutlined,
  favorite: StarFilled,
  unfavorite: StarOutlined,
  filter: FilterOutlined,
  edit: EditOutlined,
  delete: DeleteOutlined,
  add: PlusOutlined,
  success: CheckCircleFilled,
  warning: ExclamationCircleFilled,
  error: CloseCircleFilled,
  clock: ClockCircleOutlined,
  detail: RightOutlined,
  chart: PieChartOutlined,
};
export function Icon({ icon, iconTone }: Decoration) {
  if (!icon || !Object.hasOwn(icons, icon)) return null;
  const Component = icons[icon];
  return <Component aria-hidden className={'aui-icon ' + (iconTone || '')} />;
}
const labels: Record<string, string> = {
  COMPLETED: '已完成',
  PENDING: '待处理',
  OVERDUE: '已逾期',
  ENABLED: '已启用',
  DISABLED: '已停用',
  IN_PROGRESS: '进行中',
  INCOMPLETE: '未完成',
  ONLINE: '线上',
  VISIT: '拜访',
  PHONE: '电话',
  OTHER: '其他',
};
export function display(v: Value | undefined): string {
  if (v == null || v === '') return '未填写';
  if (typeof v === 'object' || /^\s*[\[{].*[\]}]\s*$/s.test(String(v)))
    return '内容暂不可用';
  if (v === true || v === 'true') return '是';
  if (v === false || v === 'false') return '否';
  if (typeof v === 'string' && /^[A-Z][A-Z_]{2,}$/.test(v))
    return labels[v] || '未知状态';
  return String(v);
}
const formats: Partial<Record<Format, (v: Value) => string>> = {
  date: (v) => String(v).replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$1年$2月$3日'),
  datetime: (v) => String(v).replace('T', ' ').slice(0, 16),
  money: (v) =>
    Number(v).toLocaleString('zh-CN', { style: 'currency', currency: 'CNY' }),
  percent: (v) => Number(v) + '%',
  count: (v) => Number(v).toLocaleString('zh-CN'),
};
export function Cell({
  value,
  format,
  tone,
  displayValue,
}: {
  value: Value;
  format?: Format;
  tone?: Tone;
  displayValue?: string;
}) {
  const label = display(displayValue ?? value);
  if (value == null || value === '' || label === '内容暂不可用')
    return <>{label}</>;
  if (format === 'tag' || format === 'status')
    return <span className={'aui-pill ' + (tone || '')}>{label}</span>;
  if (
    ['money', 'count', 'percent', 'progress'].includes(format || '') &&
    !Number.isFinite(Number(value))
  )
    return <>暂无数据</>;
  if (format === 'progress') {
    const n = Math.max(0, Math.min(100, Number(value)));
    return (
      <span className="aui-bar">
        <progress value={n} max={100} />
        <span>{n}%</span>
      </span>
    );
  }
  return (
    <>
      {!displayValue && format && Object.hasOwn(formats, format)
        ? formats[format]?.(value)
        : label}
    </>
  );
}
