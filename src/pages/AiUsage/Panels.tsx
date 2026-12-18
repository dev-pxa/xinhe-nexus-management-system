import { data } from '@/services/ai';
import {
  Alert,
  Button,
  Drawer,
  Form,
  Pagination,
  Select,
  Spin,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { Stats } from './Charts';
import {
  base,
  cash,
  duration,
  Entry,
  fee,
  Filter,
  fmt,
  known,
  PickItem,
  Report,
} from './metrics';
const exact = (value: number | null) =>
  value == null
    ? '待核对'
    : '¥' +
      value.toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 14,
      });
const width = 'min(480px,100vw)';
export function FilterPanel({
  advanced,
  f,
  r,
  apply,
  close,
}: {
  advanced: boolean;
  f: Filter;
  r: Report;
  apply: (f: Filter) => void;
  close: () => void;
}) {
  const [draft, update] = useState(f);
  const [choices, set] = useState(r),
    [pending, wait] = useState(false),
    [failed, fail] = useState(false);
  const patch = (values: Partial<Filter>) =>
    update((prev) => ({ ...prev, ...values }));
  useEffect(() => {
    if (
      draft.company === f.company &&
      draft.dept === f.dept &&
      draft.employee === f.employee
    ) {
      set(r);
      wait(false);
      fail(false);
      return;
    }
    let live = true;
    wait(true);
    fail(false);
    data<Report>(base, 'POST', { ...draft, page: 0 })
      .then((v) => {
        if (live) set(v);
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
  }, [draft.company, draft.dept, draft.employee]);
  const options = (values: PickItem[]) =>
    values.map((v) => ({ value: v.id, label: v.label }));
  const select = (
    label: string,
    field: 'company' | 'dept' | 'employee',
    items: PickItem[],
    disabled: boolean,
  ) => (
    <Form.Item label={label}>
      <Select
        aria-label={label}
        showSearch
        allowClear
        disabled={disabled}
        optionFilterProp="label"
        placeholder={'全部' + label}
        options={options(items)}
        value={draft[field]}
        onChange={(v) =>
          patch({
            [field]: v,
            ...(field !== 'employee'
              ? { employee: undefined, actions: [], model: undefined }
              : {}),
            ...(field === 'company' ? { dept: undefined } : {}),
          })
        }
      />
    </Form.Item>
  );
  return (
    <Drawer
      title="筛选"
      open
      width={width}
      onClose={close}
      rootClassName="usage-drawer"
      footer={
        <div className="usage-buttons">
          <Button
            onClick={() =>
              update({
                from: f.from,
                to: f.to,
                requests: f.requests,
                page: 0,
                hourly: f.hourly,
                company: r.platform ? undefined : r.scope ?? undefined,
              })
            }
          >
            重置
          </Button>
          <Button
            type="primary"
            disabled={pending || failed}
            onClick={() => apply(draft)}
          >
            应用筛选
          </Button>
        </div>
      }
    >
      <Form layout="vertical">
        <h3>选择范围</h3>
        {select('公司', 'company', r.companies, !r.platform)}
        {select(
          '部门',
          'dept',
          choices.departments,
          pending || draft.company == null,
        )}
        {select(
          '员工',
          'employee',
          choices.employees,
          pending || draft.company == null,
        )}
        {failed && (
          <Alert type="error" message="无法获取筛选项，请重新选择公司" />
        )}
        <h3>业务与模型</h3>
        <Form.Item label="业务功能">
          <Select
            aria-label="业务功能"
            placeholder="全部功能"
            mode="multiple"
            allowClear
            maxTagCount={3}
            optionFilterProp="label"
            value={draft.actions}
            options={choices.actions.map((v) => ({
              value: v.id,
              label: v.label,
            }))}
            onChange={(actions) => patch({ actions })}
          />
        </Form.Item>
        <Form.Item label="模型">
          <Select
            aria-label="模型"
            allowClear
            placeholder="全部模型"
            value={draft.model}
            options={choices.models.map((v) => ({
              value: v.id,
              label: v.label,
            }))}
            onChange={(model) => patch({ model })}
          />
        </Form.Item>
        {advanced && (
          <>
            {' '}
            <Form.Item label="终端">
              <Select
                aria-label="终端"
                allowClear
                placeholder="全部终端"
                value={draft.device}
                options={['PC', '移动端', '管理端'].map((value) => ({ value }))}
                onChange={(device) => patch({ device })}
              />
            </Form.Item>
            <Form.Item label="请求结果">
              <Select
                aria-label="请求结果"
                allowClear
                placeholder="全部结果"
                value={draft.result}
                options={[
                  '成功',
                  '限流',
                  '超时',
                  '额度不足',
                  '连接中断',
                  '服务错误',
                  '鉴权失败',
                ].map((value) => ({ value }))}
                onChange={(result) => patch({ result, issue: undefined })}
              />
            </Form.Item>
            <Form.Item label="重试">
              <Select
                aria-label="重试"
                allowClear
                placeholder="全部请求"
                value={draft.retry}
                options={[
                  { value: true, label: '仅重试请求' },
                  { value: false, label: '排除重试' },
                ]}
                onChange={(retry) => patch({ retry })}
              />
            </Form.Item>
          </>
        )}
      </Form>
    </Drawer>
  );
}
export function Records({
  r,
  f,
  patch,
  onTask,
  recent = false,
}: {
  r: Report;
  f: Filter;
  patch: (v: Partial<Filter>) => void;
  onTask: (t: string) => void;
  recent?: boolean;
}) {
  return (
    <>
      <div className="usage-records">
        <div className="record-labels">
          <span>时间</span>
          <span>员工 / 组织</span>
          <span>业务功能</span>
          <span>{f.requests ? '模型' : '请求次数'}</span>
          <span>用量 / 费用</span>
          <span>结果</span>
          <span>操作</span>
        </div>
        {r.records.slice(0, recent ? 3 : 10).map((v, i) => (
          <button key={i} onClick={() => onTask(v.task)}>
            <span>{v.moment.slice(5, 16)}</span>
            <span>
              {v.employee}
              <small>
                {v.company} · {v.dept}
              </small>
            </span>
            <b>{v.actionName}</b>
            <span>{f.requests ? v.model : fmt(v.requests) + ' 次请求'}</span>
            <b>
              {f.requests
                ? v.inputTokens == null || v.outputTokens == null
                  ? '待核对'
                  : fmt(v.inputTokens + v.outputTokens)
                : known(v)}{' '}
              Token<small>{f.requests ? cash(v.fee) : fee(v)}</small>
            </b>
            <span>
              <Tag color={v.result === '成功' && !v.issue ? 'green' : 'orange'}>
                {v.issue || v.result}
              </Tag>
            </span>
            <span className="details-link">办理详情 ›</span>
          </button>
        ))}
      </div>
      {!recent && (
        <Pagination
          className="usage-pages"
          showSizeChanger={false}
          simple
          current={f.page + 1}
          pageSize={10}
          total={f.requests ? r.total.requests : r.total.jobs}
          onChange={(i) => patch({ page: i - 1 })}
        />
      )}
    </>
  );
}
export function TaskPanel({
  task,
  company,
  close,
}: {
  task: string;
  company?: number;
  close: () => void;
}) {
  const [items, set] = useState<Entry[]>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let ok = true;
    data<Entry[]>(
      base +
        '/tasks/' +
        encodeURIComponent(task) +
        (company != null ? '?company=' + company : ''),
    )
      .then((v) => {
        if (ok) set(v);
      })
      .catch(() => {
        if (ok) fail(true);
      });
    return () => {
      ok = false;
    };
  }, [task, company]);
  const v = items?.[0];
  return (
    <Drawer
      open
      title="办理详情"
      width={width}
      onClose={close}
      rootClassName="usage-drawer"
    >
      {items && v ? (
        <>
          <h2>{v.actionName}</h2>
          <p>
            {v.company} · {v.dept} · {v.employee}
          </p>
          <Stats
            items={[
              [
                '已知 Token',
                items.every(
                  (x) => x.inputTokens == null && x.outputTokens == null,
                )
                  ? '待核对'
                  : fmt(
                      items.reduce(
                        (s, x) =>
                          s + (x.inputTokens || 0) + (x.outputTokens || 0),
                        0,
                      ),
                    ),
              ],
              [
                '参考费用',
                items.some((x) => x.fee == null)
                  ? '待核对'
                  : cash(items.reduce((s, x) => s + Number(x.fee), 0)),
              ],
              [
                '请求耗时合计',
                duration(items.reduce((s, x) => s + x.duration, 0)),
              ],
            ]}
          />
          <p>
            以下为本次办理的全部模型请求，可能包含筛选范围外的请求。本地操作不消耗
            Token。
          </p>
          <div className="usage-timeline">
            {items.map((x, i) => (
              <section key={i}>
                <div className="usage-row">
                  <b>
                    第 {i + 1} 次请求 {x.retry ? '· 重试' : ''}
                  </b>
                  <Tag
                    color={x.result === '成功' && !x.issue ? 'green' : 'orange'}
                  >
                    {x.result === '成功' && x.issue
                      ? '请求成功，计量异常'
                      : x.result}
                  </Tag>
                </div>
                {x.issue && <p>异常原因　{x.issue}</p>}
                <p>
                  {x.actionName} · {x.moment} · {duration(x.duration)} ·{' '}
                  {x.device}
                </p>
                <p>
                  输入 {fmt(x.inputTokens)}　其中命中 {fmt(x.cached)}　输出{' '}
                  {fmt(x.outputTokens)}
                </p>
                <details>
                  <summary>参考费用 {exact(x.fee)}　计价明细</summary>
                  <p>
                    {x.provider} · {x.model} · 版本 {x.revision}
                  </p>
                  <p>每百万 Token 单价</p>
                  <p>
                    输入 {exact(x.inputPrice)}　输出 {exact(x.outputPrice)}
                    　缓存 {exact(x.cachePrice)}
                  </p>
                  <p>
                    {x.fee == null
                      ? '计量信息不完整，费用待核对。'
                      : '普通输入 ' +
                        fmt(x.inputTokens - x.cached) +
                        '，缓存节省 ' +
                        exact(x.savings)}
                  </p>
                </details>
              </section>
            ))}
          </div>
        </>
      ) : error ? (
        <Alert type="error" message="无法读取办理记录，请确认权限后重试" />
      ) : (
        <Spin />
      )}
    </Drawer>
  );
}
