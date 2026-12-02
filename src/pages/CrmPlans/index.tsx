import {
  completePlanItem,
  listCrmEligiblePlanUsers,
  listPlanItems,
  type DailyPlanItemSummary,
  type DailyPlanPriority,
} from '@/services/crm';
import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation, useModel } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  message,
  Pagination,
  Progress,
  Select,
  Skeleton,
  theme,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import type { CSSProperties } from 'react';
import { useEffect, useRef, useState } from 'react';
import styles from './index.less';
import PlanHeader from './PlanHeader';
import {
  businessDate,
  formatPlanPeriod,
  planDisplayDate,
  planFrequency,
  planPeriodStart,
  plansPath,
  priorityLabels,
} from './planItems';
import PlanListItem from './PlanListItem';
import workspace from './workspace.less';

const pageSize = 20;
type ListItem = DailyPlanItemSummary & {
  dayTotal: number;
  dayCompleted: number;
};

export default function CrmPlansPage() {
  const { initialState } = useModel('@@initialState');
  const user = initialState?.currentUser;
  const canCreate =
    user?.roles?.includes('COMPANY_ADMIN') ||
    user?.permissions?.some((permission) =>
      ['*', 'crm:plan:create'].includes(permission),
    );
  const { pathname, search } = useLocation();
  const period = planFrequency(pathname);
  const listPath = plansPath(period);
  const query = new URLSearchParams(search);
  const today = businessDate();
  const currentStart = planPeriodStart(period, today);
  const year = Number(query.get('year')) || Number(today.slice(0, 4));
  const queryMonth = Number(query.get('month'));
  const month =
    queryMonth >= 1 && queryMonth <= 12
      ? queryMonth
      : Number(today.slice(5, 7));
  const page = Math.max(Number(query.get('page')) || 1, 1);
  const ownerId = Number(query.get('ownerUserId')) || undefined;
  const filterMonth = dayjs(`${year}-${String(month).padStart(2, '0')}-01`);
  const [owners, setOwners] = useState<{ id: number; name: string }[]>([]);
  const [rows, setRows] = useState<ListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const loadedFilters = useRef<string>();
  const [openItemId, setOpenItemId] = useState<number>();
  const pending = useRef(new Set<number>());
  const [pendingIds, setPendingIds] = useState<number[]>([]);
  const { token } = theme.useToken();
  const priorityColors = {
    CRITICAL: {
      accent: token.colorError,
      fill: token.colorErrorBg,
    },
    IMPORTANT: {
      accent: token.colorInfo,
      fill: token.colorInfoBg,
    },
    URGENT: {
      accent: token.colorWarning,
      fill: token.colorWarningBg,
    },
    ROUTINE: {
      accent: token.colorTextTertiary,
      fill: token.colorBgLayout,
    },
  } satisfies Record<DailyPlanPriority, { accent: string; fill: string }>;

  useEffect(() => {
    let active = true;
    void listCrmEligiblePlanUsers()
      .then((response) => {
        if (active) setOwners(response.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const filters = JSON.stringify([period, year, month, page, ownerId]);
    if (loadedFilters.current !== filters) {
      setLoading(true);
      setOpenItemId(undefined);
    }
    setError('');
    void listPlanItems(period, { year, month, page, ownerUserId: ownerId })
      .then((response) => {
        if (response.code !== 0 || !response.data)
          throw new Error(response.message);
        if (active) {
          setRows(response.data.items);
          setTotal(response.data.total);
          loadedFilters.current = filters;
        }
      })
      .catch((failure) => {
        if (active)
          setError(
            failure.response?.data?.message ||
              failure.message ||
              '计划项加载失败',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, year, month, page, ownerId, reload]);

  const updateQuery = (values: {
    year: number;
    month: number;
    page?: number;
    ownerUserId?: number;
  }) => {
    const next = new URLSearchParams({
      year: String(values.year),
      month: String(values.month),
    });
    if (values.page && values.page > 1) next.set('page', String(values.page));
    if (values.ownerUserId) next.set('ownerUserId', String(values.ownerUserId));
    history.replace(`${listPath}?${next}`);
  };

  const groups = new Map<string, ListItem[]>();
  for (const item of rows) {
    const date = planDisplayDate(item);
    const group = groups.get(date);
    if (group) group.push(item);
    else groups.set(date, [item]);
  }

  const toggleCompletion = async (item: ListItem) => {
    if (pending.current.has(item.id)) return;
    pending.current.add(item.id);
    setPendingIds([...pending.current]);
    try {
      const completed = !item.completed;
      const response = await completePlanItem(period, item.id, completed);
      if (response.code !== 0) {
        message.error(response.message || '完成状态更新失败');
        return;
      }
      setRows((current) => {
        const previous = current.find((row) => row.id === item.id);
        if (!previous || previous.completed === completed) return current;
        const change = completed ? 1 : -1;
        return current.map((row) =>
          planDisplayDate(row) === planDisplayDate(previous)
            ? {
                ...row,
                completed: row.id === item.id ? completed : row.completed,
                dayCompleted: Math.max(
                  0,
                  Math.min(row.dayTotal, row.dayCompleted + change),
                ),
              }
            : row,
        );
      });
      setOpenItemId((openId) => (openId === item.id ? undefined : openId));
      setReload((attempt) => attempt + 1);
      message.success(completed ? '已标为完成' : '已标为未完成');
    } catch {
      // 请求错误由全局处理器展示。
    } finally {
      pending.current.delete(item.id);
      setPendingIds([...pending.current]);
    }
  };

  return (
    <PageContainer
      title={false}
      className={styles.page}
      style={
        {
          '--daily-plan-border': token.colorBorderSecondary,
          '--daily-plan-surface': token.colorBgContainer,
          '--daily-plan-selection': token.colorPrimaryBg,
          '--daily-plan-label': token.colorPrimaryText,
          '--daily-plan-secondary': token.colorTextSecondary,
          '--daily-plan-action-success': token.colorSuccessBg,
          '--daily-plan-action-success-text': token.colorSuccessText,
          '--daily-plan-action-edit': token.colorInfoBg,
          '--daily-plan-action-edit-text': token.colorInfoText,
          '--daily-plan-text': token.colorText,
          '--daily-plan-muted': token.colorTextTertiary,
        } as CSSProperties
      }
    >
      <PlanHeader
        title={period === 'weekly' ? '每周计划' : '每日计划'}
        plain
        action={
          canCreate && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => history.push(`${listPath}/new${search}`)}
            >
              新增计划项
            </Button>
          )
        }
      />
      <div className={styles.toolbar}>
        <div className={styles.filters}>
          <div className={styles.filter}>
            <Typography.Text className={styles.filterLabel}>
              月份
            </Typography.Text>
            <DatePicker
              aria-label="计划月份"
              picker="month"
              format="YYYY年M月"
              value={filterMonth}
              allowClear={false}
              onChange={(value) =>
                value &&
                updateQuery({
                  year: value.year(),
                  month: value.month() + 1,
                  ownerUserId: ownerId,
                })
              }
            />
          </div>
          <div className={styles.filter}>
            <Typography.Text className={styles.filterLabel}>
              归属
            </Typography.Text>
            <Select
              aria-label="按归属筛选"
              placeholder="全部归属"
              allowClear
              value={ownerId}
              onChange={(value) =>
                updateQuery({ year, month, ownerUserId: value })
              }
              options={[
                ...(user
                  ? [{ value: user.id, label: user.name || '本人' }]
                  : []),
                ...owners
                  .filter(({ id }) => id !== user?.id)
                  .map(({ id, name }) => ({ value: id, label: name })),
              ]}
            />
          </div>
        </div>
        <div className={styles.legend} role="group" aria-label="计划级别图例">
          <Typography.Text className={styles.legendLabel}>
            计划级别
          </Typography.Text>
          <ul className={styles.legendItems}>
            {(Object.keys(priorityColors) as DailyPlanPriority[]).map(
              (priority) => (
                <li key={priority}>
                  <span
                    className={styles.swatch}
                    aria-hidden="true"
                    style={{ backgroundColor: priorityColors[priority].accent }}
                  />
                  {priorityLabels[priority]}
                </li>
              ),
            )}
          </ul>
        </div>
      </div>
      {loading ? (
        <Card>
          <Skeleton active title={false} paragraph={{ rows: 4 }} />
        </Card>
      ) : error ? (
        <Alert
          type="error"
          showIcon
          message={error}
          action={
            <Button
              size="small"
              onClick={() => setReload((attempt) => attempt + 1)}
            >
              重试
            </Button>
          }
        />
      ) : !groups.size ? (
        <Card>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="暂无计划项"
          />
        </Card>
      ) : (
        <div
          role="region"
          aria-label="计划项列表"
          className={`${styles.groups} ${workspace.arrive}`}
        >
          {Array.from(groups, ([date, items]) => (
            <section
              className={styles.group}
              key={date}
              aria-labelledby={`plan-day-${date}`}
            >
              <header className={styles.day}>
                <div className={styles.dayHeading}>
                  <Typography.Title
                    id={`plan-day-${date}`}
                    level={2}
                    style={{ margin: 0, fontSize: 17 }}
                  >
                    <time dateTime={date}>
                      {formatPlanPeriod(period, date)}
                    </time>
                  </Typography.Title>
                  {date === currentStart && (
                    <span className={styles.today}>
                      {period === 'weekly' ? '本周' : '今天'}
                    </span>
                  )}
                </div>
                <div className={styles.dayProgress}>
                  <Typography.Text type="secondary" className={styles.count}>
                    {items[0].dayCompleted}/{items[0].dayTotal} 已完成
                  </Typography.Text>
                  <Progress
                    aria-hidden="true"
                    percent={
                      items[0].dayTotal
                        ? (items[0].dayCompleted / items[0].dayTotal) * 100
                        : 0
                    }
                    showInfo={false}
                    size={['100%', 4]}
                    strokeColor={token.colorPrimary}
                  />
                </div>
              </header>
              <div className={styles.items}>
                {items.map((item) => (
                  <PlanListItem
                    key={item.id}
                    period={period}
                    item={item}
                    search={search}
                    priorityStyle={
                      item.priority ? priorityColors[item.priority] : undefined
                    }
                    open={openItemId === item.id}
                    pending={pendingIds.includes(item.id)}
                    onOpenChange={(opened) =>
                      setOpenItemId((active) =>
                        opened
                          ? item.id
                          : active === item.id
                          ? undefined
                          : active,
                      )
                    }
                    onToggleCompletion={() => void toggleCompletion(item)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {!loading && !error && total > pageSize && (
        <Pagination
          className={styles.pagination}
          current={page}
          pageSize={pageSize}
          total={total}
          showSizeChanger={false}
          onChange={(next) =>
            updateQuery({ year, month, page: next, ownerUserId: ownerId })
          }
        />
      )}
    </PageContainer>
  );
}
