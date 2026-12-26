import {
  completePlanItem,
  listPlanItems,
  listPlanOwners,
  type DailyPlanItemSummary,
  type DailyPlanPriority,
  type PlanOwner,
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
  Skeleton,
  theme,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import type { CSSProperties } from 'react';
import { useEffect, useRef, useState } from 'react';
import styles from './index.less';
import OwnerPicker from './OwnerPicker';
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
  const requested = Number(query.get('ownerUserId'));
  const ownerId =
    query.get('scope') === 'all'
      ? undefined
      : requested > 0
      ? requested
      : user?.id;
  const [ownerError, setOwnerError] = useState(false);
  const [ownersReady, setOwnersReady] = useState(false);
  const scrollKey = [
    'planScroll',
    user?.companyId,
    user?.id,
    pathname,
    search,
  ].join(':');
  const filterMonth = dayjs(`${year}-${String(month).padStart(2, '0')}-01`);
  const [owners, setOwners] = useState<PlanOwner[]>([]);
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
    if (!user) return;
    let active = true;
    setOwnersReady(false);
    setOwners([]);
    setOwnerError(false);
    void listPlanOwners(period)
      .then((r) => {
        if (!active) return;
        if (r.code !== 0 || !Array.isArray(r.data)) throw new Error();
        setOwners(r.data);
        setOwnersReady(true);
      })
      .catch(() => {
        if (active) setOwnerError(true);
      });
    return () => {
      active = false;
    };
  }, [period, user?.companyId, user?.id, reload]);

  useEffect(() => {
    if (
      ownersReady &&
      user &&
      ownerId &&
      ownerId !== user.id &&
      !owners.some((o) => o.id === ownerId)
    ) {
      message.warning('该归属已不可查看，已切回本人');
      updateQuery({ year, month, ownerUserId: user.id });
    }
  }, [ownersReady, owners, ownerId, user?.id, year, month]);

  useEffect(() => {
    if (loading || error) return;
    try {
      const y = sessionStorage.getItem(scrollKey);
      if (y) {
        sessionStorage.removeItem(scrollKey);
        requestAnimationFrame(() => window.scrollTo(0, Number(y)));
      }
    } catch {
      /* 设备禁用本地存储时仍可查看计划。 */
    }
  }, [loading, error, scrollKey]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const filters = JSON.stringify([
      period,
      user.companyId,
      user.id,
      year,
      month,
      page,
      ownerId,
    ]);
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
  }, [period, user?.companyId, user?.id, year, month, page, ownerId, reload]);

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
    if (!values.ownerUserId) next.set('scope', 'all');
    else if (values.ownerUserId !== user?.id)
      next.set('ownerUserId', String(values.ownerUserId));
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
            {user && ownersReady && !owners.length && ownerId === user.id ? (
              <Typography.Text>本人</Typography.Text>
            ) : (
              user && (
                <OwnerPicker
                  self={user.id}
                  owners={owners}
                  value={ownerId}
                  change={(v) => updateQuery({ year, month, ownerUserId: v })}
                />
              )
            )}
          </div>
          {(ownerError || ownerId !== user?.id) && (
            <div>
              {user && ownerId !== user.id && (
                <Button
                  type="link"
                  style={{ paddingInline: 0 }}
                  onClick={() =>
                    updateQuery({ year, month, ownerUserId: user.id })
                  }
                >
                  只看本人
                </Button>
              )}
              {ownerError && (
                <Button type="link" onClick={() => setReload((r) => r + 1)}>
                  归属加载失败，重试
                </Button>
              )}
            </div>
          )}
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
            description={
              ownerId === user?.id
                ? '本月暂无我的计划'
                : ownerId
                ? (owners.find((o) => o.id === ownerId)?.name || '该成员') +
                  '本月暂无计划'
                : '暂无计划项'
            }
          >
            {ownerId && owners.length > 0 ? (
              <Button onClick={() => updateQuery({ year, month })}>
                查看全部可见计划
              </Button>
            ) : null}
          </Empty>
        </Card>
      ) : (
        <div
          role="region"
          aria-label="计划项列表"
          onClickCapture={(event) => {
            if ((event.target as HTMLElement).closest('a,button')) {
              try {
                sessionStorage.setItem(scrollKey, String(window.scrollY));
              } catch {
                /* 无存储权限 */
              }
            }
          }}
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
