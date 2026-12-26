import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Empty,
  Grid,
  Input,
  Pagination,
  Select,
  Space,
  Spin,
  Table,
  Tag,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import './center.less';
import {
  api,
  errorText,
  Kind,
  labels,
  nodeLabel,
  Result,
  Task,
} from './tasksApi';

export default function Tasks() {
  const { search } = useLocation();
  const query = new URLSearchParams(search);
  const page = Math.max(1, Number(query.get('page')) || 1);
  const [keyword, setKeyword] = useState(query.get('keyword') || '');
  const [data, setData] = useState<Result>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const desktop = Grid.useBreakpoint().md;
  function update(changes: Record<string, string | undefined>) {
    const next = new URLSearchParams(search);
    next.delete('page');
    Object.entries(changes).forEach(([key, value]) =>
      value ? next.set(key, value) : next.delete(key),
    );
    history.replace({ pathname: '/approval-center', search: next.toString() });
  }
  useEffect(() => {
    setKeyword(new URLSearchParams(search).get('keyword') || '');
  }, [search]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    let inFlight = false;
    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      api<Result>('/api/approval-center/tasks' + search)
        .then((next) => {
          if (!active) return;
          const last = Math.max(1, Math.ceil(next.total / 20));
          if (page > last) {
            update({ page: String(last) });
            return;
          }
          setError('');
          setData(next);
        })
        .catch((e) => {
          if (active) setError(errorText(e));
        })
        .finally(() => {
          inFlight = false;
          if (active) setLoading(false);
        });
    };
    refresh();
    const checkVisible = () => {
      if (!document.hidden) refresh();
    };
    const timer = window.setInterval(checkVisible, 30000);
    document.addEventListener('visibilitychange', checkVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', checkVisible);
    };
  }, [search, retry]);
  function open(row: Task) {
    history.push(
      '/approval-center/' +
        [row.companyId, row.accountId, row.type, row.id].join('/') +
        search,
      { scroll: window.scrollY },
    );
  }
  useEffect(() => {
    if (!loading)
      window.scrollTo(
        0,
        (history.location.state as { scroll?: number })?.scroll || 0,
      );
  }, [loading]);
  const filtered = ['type', 'keyword', 'company', 'from', 'to'].some((k) =>
    query.has(k),
  );
  const reset = () => history.replace('/approval-center');
  const columns = [
    {
      title: '审核类型',
      dataIndex: 'type',
      render: (type: Kind) => labels[type] || '未知事项',
    },
    { title: '所属公司', dataIndex: 'companyName' },
    {
      title: '事项编号',
      dataIndex: 'documentNo',
      render: (v: string) => v || '—',
    },
    { title: '申请人', dataIndex: 'applicantName' },
    {
      title: '当前节点',
      render: (_: unknown, r: Task) => nodeLabel(r.type, r.node),
    },
    {
      title: '申请时间',
      dataIndex: 'submittedAt',
      render: (v: string) => dayjs(v).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      render: (_: unknown, r: Task) => (
        <Button type="link" onClick={() => open(r)}>
          去审核
        </Button>
      ),
    },
  ];
  return (
    <PageContainer title="审核中心">
      <Card className="approval-center">
        <h3>
          {filtered ? '匹配事项' : '待我审核'}{' '}
          {loading || error ? '' : data?.total}
        </h3>
        <div className="approval-filters">
          <Input.Search
            aria-label="搜索编号或申请人"
            placeholder="搜索事项编号或申请人"
            value={keyword}
            allowClear
            onChange={(e) => setKeyword(e.target.value)}
            onSearch={(v) => update({ keyword: v.trim() })}
          />
          {!desktop && (
            <Button onClick={() => setExpanded(!expanded)}>
              {expanded ? '收起筛选' : '筛选'}
            </Button>
          )}
          {(desktop || expanded) && (
            <>
              <Select
                aria-label="所属公司"
                placeholder="全部公司"
                allowClear
                value={query.get('company') || undefined}
                onChange={(v) => update({ company: v })}
                options={data?.companies.map((c) => ({
                  value: String(c.id),
                  label: c.name,
                }))}
              />
              <Select
                aria-label="审核类型"
                placeholder="全部审核类型"
                allowClear
                value={query.get('type') || undefined}
                options={Object.entries(labels).map(([value, label]) => ({
                  value,
                  label,
                }))}
                onChange={(v) => update({ type: v })}
              />
              {desktop ? (
                <DatePicker.RangePicker
                  aria-label="申请日期"
                  inputReadOnly
                  value={
                    query.has('from') && query.has('to')
                      ? [dayjs(query.get('from')), dayjs(query.get('to'))]
                      : null
                  }
                  onChange={(_, v) => update({ from: v[0], to: v[1] })}
                />
              ) : (
                (['from', 'to'] as const).map((key) => (
                  <DatePicker
                    key={key}
                    placeholder={key === 'from' ? '开始日期' : '结束日期'}
                    inputReadOnly
                    value={query.has(key) ? dayjs(query.get(key)) : null}
                    disabledDate={(date) =>
                      key === 'from'
                        ? query.has('to') &&
                          date.isAfter(dayjs(query.get('to')), 'day')
                        : query.has('from') &&
                          date.isBefore(dayjs(query.get('from')), 'day')
                    }
                    onChange={(date) =>
                      update({ [key]: date?.format('YYYY-MM-DD') })
                    }
                  />
                ))
              )}
              <Button onClick={reset}>重置</Button>
            </>
          )}
        </div>
        {loading ? (
          <Spin aria-label="加载中" />
        ) : error ? (
          <Alert
            type="error"
            message={error}
            action={
              <Button onClick={() => setRetry((n) => n + 1)}>重试</Button>
            }
          />
        ) : !data?.items.length ? (
          <Empty
            description={filtered ? '没有匹配的审核事项' : '当前没有待审核事项'}
          >
            {filtered && <Button onClick={reset}>清空筛选</Button>}
          </Empty>
        ) : (
          <>
            {desktop ? (
              <Table<Task>
                rowKey={(r) =>
                  [r.companyId, r.accountId, r.type, r.id].join('/')
                }
                columns={columns}
                dataSource={data.items}
                pagination={false}
              />
            ) : (
              data.items.map((r) => (
                <Card
                  size="small"
                  className="approval-record"
                  key={[r.companyId, r.accountId, r.type, r.id].join('/')}
                  onClick={() => open(r)}
                >
                  <Space wrap>
                    <strong>{labels[r.type]}</strong>
                    <Tag>{nodeLabel(r.type, r.node)}</Tag>
                  </Space>
                  <p>
                    {r.companyName} · {r.applicantName}
                  </p>
                  {r.documentNo && <p>{r.documentNo}</p>}
                  <div>
                    {dayjs(r.submittedAt).format('YYYY-MM-DD HH:mm')}{' '}
                    <Button
                      type="link"
                      onClick={(e) => {
                        e.stopPropagation();
                        open(r);
                      }}
                    >
                      去审核
                    </Button>
                  </div>
                </Card>
              ))
            )}
            <Pagination
              current={page}
              pageSize={20}
              total={data.total}
              hideOnSinglePage
              showSizeChanger={false}
              onChange={(p) => update({ page: String(p) })}
            />
          </>
        )}
      </Card>
    </PageContainer>
  );
}
