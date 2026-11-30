import { request } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  Grid,
  Input,
  List,
  Modal,
  Pagination,
  Select,
  Space,
  Table,
  Tag,
  message,
} from 'antd';
import { useEffect, useState } from 'react';

type Row = {
  id: number;
  username: string;
  name: string;
  companies: string | null;
  bindingId: number | null;
  feishuName: string | null;
  identitySuffix: string | null;
  boundAt: string | null;
};
const endpoint = '/api/system/feishu-bindings';
export default function FeishuBindings() {
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [revision, refresh] = useState(0);
  const [data, setData] = useState<{ rows: Row[]; total: number }>({
    rows: [],
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const desktop = Grid.useBreakpoint().md;
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    request<API.ApiResponse<typeof data>>(endpoint, {
      params: { keyword, status, page },
      skipErrorHandler: true,
    })
      .then((r) => {
        if (r.code !== 0 || !r.data) throw new Error(r.message);
        if (active) setData(r.data);
      })
      .catch((e) => {
        if (active) {
          setError(e.response?.data?.message || '加载失败，请重试');
          setData({ rows: [], total: 0 });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [keyword, status, page, revision]);
  function unlink(row: Row) {
    Modal.confirm({
      title: '解除飞书绑定？',
      content:
        '将解除 ' +
        row.name +
        '（' +
        row.username +
        '）与飞书身份「' +
        row.feishuName +
        '」的关联。下次从飞书进入需要重新绑定。',
      okText: '确认解绑',
      cancelText: '取消',
      okButtonProps: { danger: true },
      async onOk() {
        try {
          const result = await request<API.ApiResponse<boolean>>(
            endpoint + '/' + row.bindingId,
            { method: 'DELETE', skipErrorHandler: true },
          );
          if (!result.data || result.code !== 0)
            throw new Error(result.message);
          message.success('已解除飞书绑定');
          if (data.rows.length === 1 && page > 1) setPage(page - 1);
          refresh((n) => n + 1);
        } catch (e: any) {
          message.error(e.response?.data?.message || '解绑失败，请刷新后重试');
          throw e;
        }
      },
    });
  }
  const badge = (r: Row) => (
    <Tag color={r.bindingId ? 'green' : undefined}>
      {r.bindingId ? '已绑定' : '未绑定'}
    </Tag>
  );
  const action = (r: Row) =>
    r.bindingId ? (
      <Button danger size="small" onClick={() => unlink(r)}>
        解绑
      </Button>
    ) : null;
  const identity = (r: Row) =>
    r.bindingId ? r.feishuName + ' · …' + r.identitySuffix : '—';
  return (
    <Card title="飞书账号绑定">
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search
          aria-label="搜索账号"
          placeholder="搜索姓名或芯河账号"
          allowClear
          onSearch={(value) => {
            setPage(1);
            setKeyword(value);
          }}
        />
        <Select
          aria-label="绑定状态"
          value={status}
          onChange={(value) => {
            setPage(1);
            setStatus(value);
          }}
          options={[
            { value: '', label: '全部绑定状态' },
            { value: 'bound', label: '已绑定' },
            { value: 'unbound', label: '未绑定' },
          ]}
        />
      </Space>
      {error && (
        <Alert
          type="error"
          message={error}
          action={<Button onClick={() => refresh((n) => n + 1)}>重试</Button>}
        />
      )}
      {desktop ? (
        <Table
          rowKey="id"
          dataSource={data.rows}
          loading={loading}
          pagination={false}
          scroll={{ x: 750 }}
          columns={[
            { title: '姓名', dataIndex: 'name' },
            { title: '芯河账号', dataIndex: 'username' },
            { title: '可用公司', render: (_, r) => r.companies || '—' },
            { title: '绑定状态', render: (_, r) => badge(r) },
            { title: '飞书身份', render: (_, r) => identity(r) },
            { title: '绑定时间', render: (_, r) => r.boundAt || '—' },
            { title: '操作', render: (_, r) => action(r) },
          ]}
        />
      ) : (
        <List
          loading={loading}
          dataSource={data.rows}
          renderItem={(r) => (
            <List.Item>
              <Space direction="vertical">
                <strong>
                  {r.name} · {r.username}
                </strong>
                {badge(r)}
                <span>可用公司：{r.companies || '—'}</span>
                {r.bindingId && (
                  <span>
                    {identity(r)} · {r.boundAt}
                  </span>
                )}
                {action(r)}
              </Space>
            </List.Item>
          )}
        />
      )}
      <Pagination
        style={{ marginTop: 16 }}
        current={page}
        pageSize={25}
        total={data.total}
        showSizeChanger={false}
        onChange={setPage}
      />
    </Card>
  );
}
