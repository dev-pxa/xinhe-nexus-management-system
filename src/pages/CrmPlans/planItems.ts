import type {
  DailyPlanItemSummary,
  DailyPlanPriority,
  PlanFrequency,
} from '@/services/crm';
import dayjs from 'dayjs';

export const plansPath = (period: PlanFrequency) => `/crm/${period}-plans`;

export const planFrequency = (pathname: string): PlanFrequency =>
  pathname.startsWith(plansPath('weekly')) ? 'weekly' : 'daily';

export const priorityLabels: Record<DailyPlanPriority, string> = {
  CRITICAL: '重要又紧急',
  IMPORTANT: '重要不紧急',
  URGENT: '紧急不重要',
  ROUTINE: '不重要不紧急',
};

export const businessDate = () =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

export const planItemPath = (
  period: PlanFrequency,
  id: number | string,
  search = '',
) => `${plansPath(period)}/items/${id}/edit${search}`;

export const planPeriodStart = (period: PlanFrequency, date: string) => {
  const day = dayjs(date);
  return period === 'weekly'
    ? day.subtract((day.day() + 6) % 7, 'day').format('YYYY-MM-DD')
    : date;
};

export const formatPlanPeriod = (period: PlanFrequency, date: string) => {
  const start = dayjs(date);
  return period === 'weekly'
    ? `${start.format('M月D日')}—${start.add(6, 'day').format('M月D日')}`
    : start.format('M月D日');
};

export const planDisplayDate = (item: DailyPlanItemSummary) =>
  item.displayDate || item.planDate;

export const planCarryoverLabel = (
  period: PlanFrequency,
  item: DailyPlanItemSummary,
) => {
  const original = item.sourceDate || item.planDate;
  return original !== planDisplayDate(item)
    ? `由 ${formatPlanPeriod(period, original)} 顺延`
    : undefined;
};
