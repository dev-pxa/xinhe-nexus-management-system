import { data } from '@/services/ai';
import {
  CalendarOutlined,
  FilterOutlined,
  InfoCircleOutlined,
  LockOutlined,
  RightOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { history, Navigate, useAccess, useModel } from '@umijs/max';
import {
  Alert,
  Button,
  DatePicker,
  Empty,
  Grid,
  Input,
  Modal,
  Popover,
  Segmented,
  Select,
  Tag,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Composition, Features, Issues, Rank, Stats, Trend } from './Charts';
import { budgetUrl, Console } from './Console';
import {
  base,
  cacheRate,
  cash,
  changeRate,
  download,
  duration,
  fee,
  Filter,
  fmt,
  initial,
  known,
  mean,
  Metric,
  pct,
  period,
  PickItem,
  rate,
  Report,
  share,
  short,
  today,
} from './metrics';
import { FilterPanel, Records, TaskPanel } from './Panels';
import { SymbolIcon } from './Symbols';
import './usage.less';
import { UsageError, UsageLoading } from './UsageStates';

const titles = ['总览', '功能分析', '缓存分析', '调用记录', '质量与异常'];
const periods = [
  '今天',
  '昨日',
  '本周',
  '近 7 天',
  '本月',
  '近 30 天',
  '自定义',
];
const byId = (items: PickItem[], id?: number | null, fallback = '') =>
  items.find((i) => i.id === id)?.label || fallback;
export default function Usage() {
  if (new URLSearchParams(history.location.search).get('tab') === 'budget') {
    return <Navigate replace to={budgetUrl()} />;
  }
  return <Analytics />;
}

function Analytics() {
  const { md } = Grid.useBreakpoint();
  const { isPlatformAdmin } = useAccess();
  const { initialState } = useModel('@@initialState');
  const account = initialState?.currentUser;
  const sorts = ['总消耗', '次均消耗', '参考费用', '办理量', '次均费用'];
  const [f, filter] = useState<Filter>(initial),
    [r, report] = useState<Report>(),
    [loading, wait] = useState(true),
    [error, fail] = useState(false);
  const entry = new URLSearchParams(history.location.search).get('tab');
  const [tab, switchTo] = useState(
      entry && /^[1-4]$/.test(entry) ? Number(entry) : 0,
    ),
    [sheet, open] = useState(''),
    [task, view] = useState(''),
    [search, find] = useState(''),
    [version, reload] = useState(0);
  const [feature, focus] = useState(''),
    [metric, order] = useState('总消耗'),
    [range, setRange] = useState('近 7 天');
  const [dates, choose] = useState([f.from, f.to]);
  const refresh = () => {
    wait(true);
    fail(false);
    reload((x) => x + 1);
  };
  useEffect(() => {
    let live = true;
    wait(true);
    fail(false);
    data<Report>(base, 'POST', f)
      .then((v) => {
        if (live) report(v);
      })
      .catch(() => {
        if (live) {
          fail(true);
          // Keep only the last scope labels visible, never render stale metrics.
          open('');
          view('');
        }
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [f, version]);
  function patch(change: Partial<Filter>) {
    find('');
    view('');
    focus('');
    open('');
    wait(true);
    filter((prev) => ({ ...prev, page: 0, ...change }));
  }
  function navigate(n: number, change: Partial<Filter> = {}) {
    switchTo(n);
    patch({
      requests: false,
      issue: undefined,
      ...(n < 3
        ? { retry: undefined, device: undefined, result: undefined }
        : {}),
      ...change,
    });
  }
  function reset() {
    switchTo(0);
    setRange('近 7 天');
    find('');
    open('');
    filter(initial());
  }
  useEffect(() => {
    const url = new URLSearchParams(history.location.search);
    const view = tab ? String(tab) : null;
    if (url.get('tab') === view) return;
    if (view) url.set('tab', view);
    else url.delete('tab');
    history.replace({
      pathname: history.location.pathname,
      search: url.toString(),
    });
  }, [tab]);
  function selectPanel(n: number) {
    if (n === 0) reset();
    else navigate(n);
    window.scrollTo(0, 0);
  }
  const ready = !error && !loading && !!r;
  const platform = r?.platform ?? isPlatformAdmin;
  const company = ready
    ? r?.scope ?? undefined
    : platform
    ? f.company
    : account?.companyId;
  const name =
    company == null
      ? '全部公司'
      : byId(
          r?.companies || [],
          company,
          platform ? '所选公司' : account?.companyName || '本公司',
        );
  const personal = f.employee != null;
  const department = byId(r?.departments || [], f.dept, '所选部门');
  const employee = byId(r?.employees || [], f.employee, '所选员工');
  const title = tab
    ? titles[tab]
    : f.employee != null
    ? employee
    : f.dept != null
    ? department
    : company != null
    ? name
    : '平台总览';
  const level = company == null ? '公司' : f.dept == null ? '部门' : '员工';
  const conditions: [string, Partial<Filter>][] = [];
  f.actions?.forEach((a) =>
    conditions.push([a, { actions: f.actions?.filter((x) => x !== a) }]),
  );
  if (f.model)
    conditions.push([
      r?.models.find((m) => m.id === f.model)?.label || '所选模型',
      { model: undefined },
    ]);
  if (f.device) conditions.push([f.device, { device: undefined }]);
  if (f.issue) conditions.push([f.issue, { issue: undefined }]);
  if (f.result) conditions.push([f.result, { result: undefined }]);
  if (f.retry != null)
    conditions.push([f.retry ? '仅重试' : '排除重试', { retry: undefined }]);
  const clear = {
    actions: [],
    device: undefined,
    model: undefined,
    retry: undefined,
    result: undefined,
    issue: undefined,
  };
  const setPeriod = (v: string) => {
    if (v === '自定义') {
      choose([f.from, f.to]);
      open('dates');
      return;
    }
    setRange(v);
    patch(period([1, -1, -7, 7, 0, 30][periods.indexOf(v)]));
  };
  function showDay(day: string) {
    setRange('自定义');
    patch({ from: day, to: day, hourly: true });
  }
  const go = (v: Metric) =>
    navigate(
      0,
      level === '公司'
        ? { company: +v.id, dept: undefined, employee: undefined }
        : level === '部门'
        ? { dept: +v.id, employee: undefined }
        : { employee: +v.id },
    );
  const only = (v: Metric) => navigate(3, { actions: [String(v.id)] });
  const chooseCompany = (id?: number) =>
    navigate(0, { company: id, dept: undefined, employee: undefined });
  function body(r: Report) {
    const t = r.total,
      b = r.budget;
    const issues = r.issues ?? r.results.filter((x) => x.label !== '成功');
    const source =
      tab === 1 || tab === 3 || (personal && tab !== 4)
        ? r.features
        : tab === 4
        ? issues
        : r.groups;
    const exportBtn = (
      <Button
        size="small"
        disabled={!source.length}
        onClick={() =>
          download(
            source,
            f,
            source === r.groups ? level : tab === 4 ? '异常原因' : '业务功能',
          )
        }
      >
        导出汇总
      </Button>
    );
    const rows = r.groups.filter((x) => x.label.includes(search.trim()));
    const current = r.features.find((x) => x.id === feature) || r.features[0];
    const chart = <Trend data={r.trend} f={f} onDay={showDay} />;
    const bar = (m: Metric) =>
      metric === '次均消耗'
        ? mean(m)
        : metric === '办理量'
        ? m.jobs
        : metric === '次均费用'
        ? Number(m.fee || 0) / Math.max(m.jobs, 1)
        : metric === '参考费用'
        ? Number(m.fee || 0)
        : m.tokens;
    const budgetValue = b.amount ? share(b.used || 0, b.amount) : 0;
    const warned = b.amount != null && budgetValue >= (b.warning ?? 80);
    const issueChart = !issues.length ? (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有异常请求" />
    ) : (
      <Issues
        rows={issues}
        onPick={(v) =>
          navigate(3, {
            ...(r.issues ? { issue: v.label } : { result: v.label }),
            requests: true,
          })
        }
      />
    );
    const kpis = [
      {
        label: '总消耗',
        icon: <SymbolIcon name="layers" />,
        value:
          t.missing === t.requests
            ? '待核对'
            : t.tokens >= 1e8
            ? short(t.tokens)
            : fmt(t.tokens),
        detail:
          fmt(t.tokens) +
          ' Token · ' +
          (t.missing || r.previous.missing
            ? '用量不完整，暂不对比'
            : '较上期 ' + changeRate(t, r.previous)),
      },
      {
        label: '参考费用',
        icon: <SymbolIcon name="coins" />,
        value:
          t.fee != null && Math.abs(t.fee) >= 0.01
            ? '¥' +
              t.fee.toLocaleString('zh-CN', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })
            : fee(t),
        detail:
          fee(t) +
          ' · ' +
          (personal
            ? '办理 ' + fmt(t.jobs) + ' 次'
            : f.dept != null
            ? '活跃员工 ' + fmt(t.people) + ' 人'
            : '本月预算 ' + (b.amount ? pct(b.used || 0, b.amount) : '未设置')),
      },
      {
        label: '缓存命中率',
        icon: <ThunderboltOutlined />,
        value: cacheRate(t),
        detail: '命中 ' + fmt(t.cached) + ' Token · 节省 ' + cash(t.savings),
      },
      {
        label: '请求成功率',
        icon: <SafetyCertificateOutlined />,
        value: rate(t),
        detail:
          '共 ' +
          fmt(t.requests) +
          ' 次请求 · 成功 ' +
          fmt(t.successes) +
          ' 次',
      },
    ];
    const budgetButton = (
      <button
        className="usage-link"
        onClick={() => history.push(budgetUrl(company))}
      >
        查看预算 ›
      </button>
    );
    return (
      <>
        {warned && (
          <Alert
            type="warning"
            showIcon
            message={
              budgetValue >= 100 ? '本月预算已用完' : '本月预算已达到提醒线'
            }
            action={budgetButton}
          />
        )}
        {!t.requests ? (
          <section className="usage-box">
            <Empty description="当前范围暂无模型请求">
              <Button onClick={reset}>重置筛选</Button>{' '}
              {!warned && budgetButton}
            </Empty>
          </section>
        ) : (
          <>
            {tab === 0 && (
              <>
                <div className="usage-hero usage-stats">
                  {kpis.map((k) => (
                    <Popover
                      key={k.label}
                      title={k.label}
                      content={k.detail}
                      trigger={['hover', 'click']}
                    >
                      <button
                        type="button"
                        className="usage-box indicator"
                        aria-label={k.label + ' ' + k.value + '，查看详情'}
                      >
                        <span className="metric-icon">{k.icon}</span>
                        <span className="metric-label">
                          {k.label}
                          <InfoCircleOutlined />
                        </span>
                        <strong
                          className={
                            String(k.value).length > 9 ? 'wide-number' : ''
                          }
                        >
                          {k.value}
                        </strong>
                      </button>
                    </Popover>
                  ))}
                </div>
                <div className="usage-overview">
                  <section className="usage-box">
                    <h3>Token 用量趋势</h3>
                    {chart}
                  </section>
                  <section className="usage-box">
                    <h3>功能占比</h3>
                    <Features
                      rows={r.features}
                      onPick={(v) => patch({ actions: [String(v.id)] })}
                    />
                  </section>
                </div>
                <div className="overview-health">
                  <section className="usage-box">
                    <h3>请求耗时</h3>
                    <Trend
                      kind="latency"
                      data={r.trend}
                      f={f}
                      onDay={showDay}
                    />
                  </section>
                  <section className="usage-box">
                    <h3>异常原因</h3>
                    {issueChart}
                  </section>
                </div>
                <div className="overview-spend">
                  <section className="usage-box">
                    <h3>缓存节省费用</h3>
                    <Trend kind="saving" data={r.trend} f={f} onDay={showDay} />
                  </section>
                  {personal ? (
                    <section className="usage-box">
                      <h3>请求成功率</h3>
                      <Trend
                        kind="success"
                        data={r.trend}
                        f={f}
                        onDay={showDay}
                      />
                    </section>
                  ) : (
                    <section className="usage-box org-chart">
                      <div className="usage-row">
                        <h3>
                          {level === '员工'
                            ? '员工用量'
                            : '各' + level + '用量'}
                        </h3>
                        <div className="org-actions">
                          <Popover
                            trigger="click"
                            placement="bottomRight"
                            content={
                              <Input
                                allowClear
                                value={search}
                                prefix={<SearchOutlined />}
                                onChange={(e) => find(e.target.value)}
                                placeholder={'搜索' + level}
                              />
                            }
                          >
                            <Button
                              type="text"
                              size="small"
                              aria-label={'搜索' + level}
                              icon={<SearchOutlined />}
                            />
                          </Popover>
                          {exportBtn}
                        </div>
                      </div>
                      {search && (
                        <Tag closable onClose={() => find('')}>
                          {search}
                        </Tag>
                      )}
                      {!rows.length ? (
                        <Empty description="未找到匹配项" />
                      ) : (
                        <Rank
                          compact={!!md}
                          items={rows}
                          value={(x) => x.tokens}
                          format={(x) =>
                            x.missing === x.requests
                              ? '待核对'
                              : x.tokens >= 1e8
                              ? short(x.tokens)
                              : fmt(x.tokens)
                          }
                          info={(x) =>
                            (level === '员工'
                              ? fmt(x.jobs) + ' 次办理 · '
                              : level === '部门'
                              ? '活跃人数 ' + fmt(x.people) + ' 人 · '
                              : '') + fee(x)
                          }
                          onPick={go}
                        />
                      )}
                    </section>
                  )}
                </div>
                {personal && (
                  <>
                    <section className="usage-box">
                      <div className="usage-row">
                        <h3>最近办理</h3>
                        <button
                          className="usage-link"
                          onClick={() => navigate(3)}
                        >
                          查看全部 ›
                        </button>
                      </div>
                      <Records f={f} r={r} patch={patch} onTask={view} recent />
                    </section>
                  </>
                )}
              </>
            )}
            {tab === 1 && (
              <>
                <section className="usage-box">
                  <div className="usage-row">
                    <h3>各功能消耗</h3>
                    {exportBtn}
                  </div>
                  {md ? (
                    <Segmented
                      options={sorts}
                      value={metric}
                      onChange={(v) => order(String(v))}
                    />
                  ) : (
                    <div className="usage-row usage-sort">
                      <small>排序指标</small>
                      <Select
                        aria-label="排序指标"
                        style={{ width: 144 }}
                        options={sorts.map((value) => ({ value }))}
                        value={metric}
                        onChange={order}
                      />
                    </div>
                  )}
                  <Rank
                    items={r.features}
                    selected={current?.id}
                    value={bar}
                    format={(v) =>
                      metric === '办理量'
                        ? fmt(v.jobs) + ' 次'
                        : metric === '次均费用'
                        ? cash(!v.jobs || v.fee == null ? null : v.fee / v.jobs)
                        : metric === '参考费用'
                        ? fee(v)
                        : metric === '次均消耗'
                        ? v.requests === v.missing
                          ? '待核对'
                          : fmt(mean(v)) + ' Token'
                        : known(v) + ' Token'
                    }
                    onPick={(v) => focus(String(v.id))}
                  />
                </section>
                {current && (
                  <section className="usage-box feature-detail">
                    <div className="usage-row">
                      <h3>{current.label}</h3>
                      <button
                        className="usage-link"
                        onClick={() => only(current)}
                      >
                        查看办理记录 ›
                      </button>
                    </div>
                    <Stats
                      items={[
                        ['办理量', fmt(current.jobs) + ' 次'],
                        [
                          '次均用量',
                          current.missing === current.requests
                            ? '待核对'
                            : fmt(mean(current)) + ' Token',
                        ],
                        [
                          '次均费用',
                          cash(
                            !current.jobs || current.fee == null
                              ? null
                              : current.fee / current.jobs,
                          ),
                        ],
                        ['参考费用', fee(current)],
                      ]}
                    />
                    <Composition total={current} />
                  </section>
                )}
                <div className="usage-split">
                  <section className="usage-box">
                    <h3>参考费用趋势</h3>
                    <Trend onDay={showDay} kind="fee" data={r.trend} f={f} />
                  </section>
                  <section className="usage-box">
                    <h3>模型用量</h3>
                    <Rank
                      items={r.modelStats}
                      value={(m) => m.tokens}
                      format={(m) => known(m) + ' Token'}
                      onPick={(m) => patch({ model: String(m.id) })}
                    />
                  </section>
                </div>
                <section className="usage-box">
                  <h3>消耗拆解</h3>
                  <Stats
                    items={[
                      ['办理次数', fmt(t.jobs)],
                      ['次均请求', t.jobs ? fmt(t.requests / t.jobs) : '—'],
                      ['调用模型的轮次', fmt(t.turns)],
                      [
                        '每次请求已知 Token',
                        t.missing === t.requests
                          ? '待核对'
                          : fmt(t.tokens / t.requests),
                      ],
                    ]}
                  />
                </section>
              </>
            )}
            {tab === 2 && (
              <>
                <section className="usage-box">
                  <Stats
                    items={[
                      ['输入命中率', cacheRate(t)],
                      ['命中 Token', fmt(t.cached)],
                      ['节省费用', cash(t.savings)],
                      [
                        '费用节省率',
                        t.savings == null
                          ? '—'
                          : pct(t.savings, Number(t.fee) + Number(t.savings)),
                      ],
                    ]}
                  />
                  <small>
                    已返回缓存统计 {fmt(t.cacheKnown)} / {fmt(t.requests)}{' '}
                    次　·　请求命中率 {pct(t.hits, t.cacheKnown)}
                    　·　命中量已包含在输入内
                  </small>
                </section>
                <div className="usage-split">
                  <section className="usage-box">
                    <h3>输入命中率趋势</h3>
                    <Trend onDay={showDay} data={r.trend} f={f} kind="rate" />
                  </section>
                  <section className="usage-box">
                    <h3>节省费用趋势</h3>
                    <Trend onDay={showDay} data={r.trend} f={f} kind="saving" />
                  </section>
                </div>
                <section className="usage-box">
                  <h3>输入与输出构成</h3>
                  <Stats
                    items={[
                      ['输入 Token', fmt(t.inputTokens)],
                      ['其中缓存命中', fmt(t.cached)],
                      ['输出 Token', fmt(t.outputTokens)],
                    ]}
                  />
                  <div className="usage-breakdown">
                    {chart}
                    <Composition total={t} />
                  </div>
                </section>
                {[
                  ['功能', r.features],
                  ['模型', r.modelStats],
                  [level, r.groups],
                ].map(([name, items]: any, i) => (
                  <section key={i} className="usage-box">
                    <h3>{name}缓存命中率</h3>
                    <Rank
                      items={items}
                      percent
                      value={(m) => share(m.cached, m.cacheBase)}
                      format={cacheRate}
                      onPick={(v) =>
                        i === 0
                          ? only(v)
                          : i === 1
                          ? patch({ model: String(v.id) })
                          : go(v)
                      }
                    />
                  </section>
                ))}
              </>
            )}
            {tab === 3 && (
              <section className="usage-box">
                <div className="usage-row">
                  <Segmented
                    options={['按办理', '按请求']}
                    value={f.requests ? '按请求' : '按办理'}
                    onChange={(v) => patch({ requests: v === '按请求' })}
                  />
                  {exportBtn}
                </div>
                <small>
                  共 {fmt(t.jobs)} 次办理 · {fmt(t.turns)} 轮 ·{' '}
                  {fmt(t.requests)} 次模型请求 · 结果按模型请求统计
                </small>
                <Records r={r} f={f} patch={patch} onTask={view} />
              </section>
            )}
            {tab === 4 && (
              <>
                <section className="usage-box usage-quality-stats">
                  <Stats
                    items={[
                      ['请求成功率', rate(t)],
                      ['P95 耗时', duration(r.latency.p95)],
                      ['P50 耗时', duration(r.latency.p50)],
                      ['失败请求', fmt(t.requests - t.successes)],
                      ['重试请求', fmt(t.retries)],
                      ['重试率', pct(t.retries, t.requests)],
                      ['用量完整率', pct(t.requests - t.missing, t.requests)],
                      ['核价覆盖率', pct(t.requests - t.unpriced, t.requests)],
                    ]}
                  />
                </section>
                <div className="usage-split">
                  <section className="usage-box usage-issues">
                    <div className="usage-row">
                      <h3>异常原因</h3>
                      {exportBtn}
                    </div>
                    <small className="usage-issue-note">
                      用量不完整 {fmt(t.missing)} 次 · 待核价 {fmt(t.unpriced)}{' '}
                      次
                      <br />
                      每次请求只计一个主要原因，费用仅含已核价请求。
                    </small>
                    {issueChart}
                  </section>
                  <section className="usage-box">
                    <h3>请求成功率</h3>
                    <Trend
                      onDay={showDay}
                      data={r.trend}
                      f={f}
                      kind="success"
                    />
                  </section>
                </div>
                <section className="usage-box">
                  <h3>请求耗时</h3>
                  <Trend onDay={showDay} data={r.trend} f={f} kind="latency" />
                </section>
              </>
            )}
          </>
        )}
        <div className="usage-row usage-foot">
          <small>
            北京时间 · {f.from} 至 {f.to} · 费用仅供参考
          </small>
          {t.requests > 0 && !warned && budgetButton}
          <button className="usage-link" onClick={refresh}>
            刷新数据
          </button>
        </div>
        {sheet === 'filters' && (
          <FilterPanel
            advanced={tab >= 3}
            r={r}
            f={{ ...f, company }}
            apply={(v) => {
              filter({ ...v, page: 0 });
              find('');
              focus('');
              open('');
            }}
            close={() => open('')}
          />
        )}
        {task && (
          <TaskPanel task={task} company={company} close={() => view('')} />
        )}
        <Modal
          open={sheet === 'dates'}
          title="统计日期"
          okText="应用日期"
          cancelText="取消"
          onCancel={() => open('')}
          onOk={() => {
            setRange('自定义');
            patch({
              from: dates[0],
              to: dates[1],
              hourly: dates[0] === dates[1],
            });
          }}
          okButtonProps={{
            disabled:
              dates[0] > dates[1] ||
              dayjs(dates[1]).diff(dates[0], 'day') > 365,
          }}
        >
          <div className="usage-tools">
            {['起始日期', '结束日期'].map((v, i) => (
              <DatePicker
                key={i}
                aria-label={v}
                allowClear={false}
                value={dayjs(dates[i])}
                disabledDate={(d) => d.isAfter(today(), 'day')}
                onChange={(d) =>
                  choose(
                    dates.map((x, j) =>
                      j === i ? d!.format('YYYY-MM-DD') : x,
                    ),
                  )
                }
              />
            ))}
          </div>
          <p>请选择一年以内的日期范围</p>
        </Modal>
      </>
    );
  }
  return (
    <Console
      active={tab}
      select={selectPanel}
      company={company}
      warning={
        ready &&
        !!r?.budget.amount &&
        share(r.budget.used || 0, r.budget.amount) >= (r.budget.warning ?? 80)
      }
      problems={
        !ready
          ? undefined
          : (r?.issues ?? r?.results.filter((x) => x.label !== '成功'))?.reduce(
              (sum, x) => sum + x.requests,
              0,
            )
      }
    >
      <main className="ai-usage">
        <div className="usage-row usage-heading">
          <h1>
            {title}
            {loading && <span className="usage-pending" aria-hidden="true" />}
          </h1>
          <div className="usage-scope">
            {platform ? (
              <Select
                prefix={<SymbolIcon name="company" />}
                aria-label="切换公司"
                disabled={!ready}
                popupMatchSelectWidth={240}
                showSearch
                optionFilterProp="label"
                value={company ?? -1}
                onChange={(id) => chooseCompany(id < 0 ? undefined : id)}
                options={[
                  { value: -1, label: '全部公司' },
                  ...(r?.companies ?? []).map((i) => ({
                    value: i.id,
                    label: i.label,
                  })),
                ]}
              />
            ) : (
              <b>
                <LockOutlined /> {name}
              </b>
            )}
            {company != null && f.dept != null && (
              <>
                <RightOutlined />
                <button
                  onClick={() =>
                    navigate(0, { dept: undefined, employee: undefined })
                  }
                >
                  全部部门
                </button>
                <RightOutlined />
                <button onClick={() => navigate(0, { employee: undefined })}>
                  {department}
                </button>
              </>
            )}
            {personal && (
              <>
                <RightOutlined />
                {f.dept == null && (
                  <button onClick={() => navigate(0, { employee: undefined })}>
                    全部员工 ›
                  </button>
                )}
                <b>{employee}</b>
              </>
            )}
          </div>
          <div className="usage-tools">
            <Select
              prefix={<CalendarOutlined />}
              aria-label="统计日期"
              disabled={!ready}
              value={range}
              popupMatchSelectWidth={140}
              onSelect={setPeriod}
              options={periods.map((value) => ({ value }))}
            />
            <Button
              disabled={!ready}
              icon={<FilterOutlined />}
              type={conditions.length ? 'primary' : 'default'}
              onClick={() => open('filters')}
            >
              筛选{conditions.length ? ' ' + conditions.length : ''}
            </Button>
          </div>
        </div>
        {range === '自定义' && (
          <button
            disabled={!ready}
            className="usage-link"
            onClick={() => setPeriod('自定义')}
          >
            {f.from} 至 {f.to}　修改日期
          </button>
        )}
        {!!conditions.length && (
          <div className="usage-chips">
            {conditions.map(([label, change], i) => (
              <Tag
                key={i}
                closable
                onClose={(e) => {
                  e.preventDefault();
                  patch(change);
                }}
                color="blue"
              >
                {label}
              </Tag>
            ))}
            <button onClick={() => patch(clear)}>清空条件</button>
          </div>
        )}
        {loading ? (
          <UsageLoading
            tab={tab}
            organization={
              personal
                ? undefined
                : level === '员工'
                ? '员工用量'
                : '各' + level + '用量'
            }
          />
        ) : error || !r ? (
          <UsageError retry={refresh} />
        ) : (
          body(r)
        )}
      </main>
    </Console>
  );
}
