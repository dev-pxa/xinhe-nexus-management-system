import { data } from '@/services/ai';
import {
  LockOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { history, useAccess, useLocation, useModel } from '@umijs/max';
import { Alert, Button, Empty, Input, Progress, Select } from 'antd';
import { useEffect, useState } from 'react';
import './budget.less';
import { BudgetEditor } from './BudgetEditor';
import { Trend } from './Charts';
import { budgetUrl, Console } from './Console';
import {
  base,
  Budget,
  cash,
  Filter,
  fmt,
  known,
  period,
  Report,
  share,
} from './metrics';
import { SymbolIcon } from './Symbols';
import './usage.less';
import { UsageError, UsageLoading } from './UsageStates';

function budgetStatus(b: Budget) {
  const ratio = b.amount ? ((b.used ?? 0) * 100) / b.amount : 0;
  const warning = b.warning ?? 80;
  return {
    ratio,
    warning,
    warned: ratio >= warning,
    color: ratio >= 100 ? '#d14444' : ratio >= warning ? '#e68716' : '#0967ff',
  };
}

function CompanyBudgets({
  items,
  edit,
}: {
  items: Budget[];
  edit: (b: Budget) => void;
}) {
  const [search, setSearch] = useState('');
  const rows = items.filter((b) =>
    b.label.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <section className="usage-box company-budgets">
      <div className="usage-row">
        <h3>公司预算</h3>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          aria-label="搜索公司"
          placeholder="搜索公司"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {rows.length ? (
        <table>
          <thead>
            <tr>
              {['公司', '本月已用', '月预算', '使用率', '提醒比例', '操作'].map(
                (label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => {
              const { ratio, warning, color } = budgetStatus(b);
              return (
                <tr key={b.id}>
                  <th scope="row">
                    {b.label}
                    {!!b.pending && <small>{fmt(b.pending)} 次待核价</small>}
                  </th>
                  <td data-label="本月已用">{cash(b.used ?? 0)}</td>
                  <td data-label="月预算">
                    {b.amount ? cash(b.amount) : '未设置'}
                  </td>
                  <td data-label="使用率">
                    {b.amount ? (
                      <div className="budget-bar" style={{ color }}>
                        <i>
                          <span
                            style={{
                              width: share(b.used ?? 0, b.amount) + '%',
                            }}
                          />
                        </i>
                        {fmt(ratio)}%
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td data-label="提醒比例">
                    {b.amount ? warning + '%' : '—'}
                  </td>
                  <td>
                    <Button type="link" onClick={() => edit(b)}>
                      设置预算
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={search ? '没有匹配的公司' : '暂无公司'}
        />
      )}
    </section>
  );
}

function BudgetContent({
  r,
  f,
  refresh,
}: {
  r: Report;
  f: Filter;
  refresh: () => void;
}) {
  const [target, edit] = useState<Budget>();
  const b = r.budget;
  const { ratio, warning, warned, color } = budgetStatus(b);
  const name =
    r.scope == null
      ? '平台月预算'
      : r.scope === 0
      ? '平台公共用量'
      : '公司月预算';
  const used = b.used ?? 0;
  const metrics = [
    ['本月参考费用', cash(used)],
    ['Token 用量', r.total.requests ? known(r.total) : '0'],
    ['模型请求', fmt(r.total.requests) + ' 次'],
    ['缓存节省', r.total.requests ? cash(r.total.savings) : cash(0)],
  ];
  return (
    <>
      <div className="budget-metrics">
        {metrics.map(([label, value]) => (
          <div key={label} className="usage-box">
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="budget-panels">
        <section className="usage-box budget-summary">
          <div className="usage-row">
            <h3>{name}</h3>
            {r.platform && r.scope !== 0 && (
              <Button
                type="primary"
                onClick={() =>
                  edit({
                    ...b,
                    id: r.scope ?? -1,
                    label:
                      r.companies.find((c) => c.id === r.scope)?.label ?? name,
                  })
                }
              >
                设置预算
              </Button>
            )}
          </div>
          <div className="budget-balance">
            <Progress
              type="circle"
              size={142}
              strokeWidth={9}
              strokeColor={color}
              trailColor="#e9f2ff"
              percent={share(used, b.amount ?? 0)}
              format={() => (
                <>
                  <strong>{b.amount ? fmt(ratio) + '%' : '—'}</strong>
                  <small>预算使用率</small>
                </>
              )}
            />
            <div>
              <small>月预算</small>
              <strong>{b.amount ? cash(b.amount) : '尚未设置预算'}</strong>
              <small>
                {b.amount && used > b.amount ? '超出预算' : '剩余预算'}
              </small>
              <strong>
                {b.amount ? cash(Math.abs(b.amount - used)) : '—'}
              </strong>
            </div>
          </div>
          {warned ? (
            <Alert
              showIcon
              type="warning"
              message={
                ratio >= 100
                  ? '已达到预算上限'
                  : '已达到 ' + warning + '% 提醒线'
              }
            />
          ) : (
            <small>
              {r.scope === 0
                ? '平台公共费用计入平台月预算'
                : b.amount
                ? '每月 1 日重新累计，达到 ' + warning + '% 时提醒'
                : '每月 1 日重新累计，设置预算后可启用提醒'}
            </small>
          )}
        </section>
        <section className="usage-box budget-trend">
          <h3>每日费用趋势</h3>
          {r.total.requests ? (
            <Trend kind="fee" data={r.trend} f={f} />
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="本月暂无模型请求"
            />
          )}
        </section>
      </div>
      {(!!b.pending || !!r.total.missing) && (
        <Alert
          type="info"
          showIcon
          message={[
            b.pending ? fmt(b.pending) + ' 次请求待核价，未计入已用费用' : '',
            r.total.missing
              ? fmt(r.total.missing) + ' 次请求的 Token 用量不完整'
              : '',
          ]
            .filter(Boolean)
            .join('。')}
        />
      )}
      {r.platform && r.scope == null && (
        <CompanyBudgets items={b.allocations ?? []} edit={edit} />
      )}
      <small>
        北京时间 · {f.from} 至 {f.to} ·
        仅统计已核价的参考费用，实际扣费以供应商账单为准。
        {r.platform && r.scope == null
          ? '供应商余额及套餐额度暂不可获取。'
          : ''}
      </small>
      {target && (
        <BudgetEditor
          target={target}
          close={() => edit(undefined)}
          refresh={refresh}
        />
      )}
    </>
  );
}

export default function BudgetPage() {
  const { isPlatformAdmin } = useAccess();
  const { initialState } = useModel('@@initialState');
  const { search } = useLocation();
  const raw = new URLSearchParams(search).get('company');
  const id = raw && /^\d+$/.test(raw) ? Number(raw) : NaN;
  const company = isPlatformAdmin && Number.isSafeInteger(id) ? id : undefined;
  const [version, reload] = useState(0);
  const [result, setResult] = useState<{ r: Report; f: Filter }>();
  const [failed, fail] = useState(false);
  const [loading, wait] = useState(true);
  const refresh = () => reload((v) => v + 1);
  useEffect(() => {
    let live = true;
    const f = { ...period(0), company, requests: false, page: 0 };
    wait(true);
    fail(false);
    data<Report>(base, 'POST', f)
      .then((r) => {
        if (live) setResult({ r, f });
      })
      .catch(() => {
        if (live) fail(true);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [company, version]);
  const ready =
    !loading && !failed && result?.f.company === company ? result : undefined;
  const r = ready?.r;
  const date = (ready?.f ?? period(0)).to;
  return (
    <Console
      active="budget"
      warning={r && budgetStatus(r.budget).warned}
      problems={
        r &&
        (r.issues ?? r.results.filter((x) => x.label !== '成功')).reduce(
          (sum, x) => sum + x.requests,
          0,
        )
      }
    >
      <main className="ai-usage budget-page">
        <div className="usage-heading usage-row">
          <h1>用量与费用</h1>
          <small>
            {date.slice(0, 4)} 年 {Number(date.slice(5, 7))} 月
          </small>
          <div className="usage-scope">
            {isPlatformAdmin ? (
              <Select<number | string>
                aria-label="切换公司"
                prefix={<SymbolIcon name="company" />}
                showSearch
                optionFilterProp="label"
                popupMatchSelectWidth={240}
                disabled={loading}
                value={
                  company != null &&
                  !result?.r.companies.some((c) => c.id === company)
                    ? '所选公司'
                    : company ?? -1
                }
                options={[
                  { value: -1, label: '全部公司' },
                  ...(result?.r.companies ?? []).map((c) => ({
                    value: c.id,
                    label: c.label,
                  })),
                ]}
                onChange={(v) =>
                  history.replace(
                    budgetUrl(typeof v === 'number' && v >= 0 ? v : undefined),
                  )
                }
              />
            ) : (
              <b>
                <LockOutlined />{' '}
                {initialState?.currentUser?.companyName ?? '本公司'}
              </b>
            )}
          </div>
          <Button
            icon={<ReloadOutlined />}
            disabled={loading}
            onClick={refresh}
          >
            刷新数据
          </Button>
        </div>
        {failed ? (
          <UsageError retry={refresh} />
        ) : ready ? (
          <BudgetContent {...ready} refresh={refresh} />
        ) : (
          <UsageLoading tab="budget" />
        )}
      </main>
    </Console>
  );
}
