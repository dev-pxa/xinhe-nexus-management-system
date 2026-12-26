import { api } from '@/pages/ApprovalCenter/tasksApi';
import { PlusOutlined } from '@ant-design/icons';
import { useModel } from '@umijs/max';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';

type Person = { id: number; name: string; department?: string; bound: boolean };
type Props = {
  value?: number[];
  onChange?: (ids: number[]) => void;
  disabled?: boolean;
  readOnly?: boolean;
};
const endpoint = '/api/approval-center/cc-options';
const describe = (p?: Person) =>
  p ? [p.name, p.department].filter(Boolean).join(' · ') : '人员已失效';

export default function ApprovalCc({
  value = [],
  onChange,
  disabled,
  readOnly,
}: Props) {
  const { enabled } = useModel('approvalReminders');
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Record<number, Person>>({});
  const [selected, setSelected] = useState<number[]>([]);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [namesLoading, setNamesLoading] = useState(false);
  const [namesError, setNamesError] = useState(false);
  const ids = value.join(',');
  function remember(rows: Person[]) {
    setPeople((previous) => ({
      ...previous,
      ...Object.fromEntries(rows.map((p) => [p.id, p])),
    }));
  }
  useEffect(() => {
    if (!ids) {
      setNamesError(false);
      setNamesLoading(false);
      return;
    }
    setNamesLoading(true);
    let active = true;
    setNamesError(false);
    api<Person[]>(endpoint + '?ids=' + ids)
      .then((rows) => {
        if (active) remember(rows);
      })
      .catch(() => {
        if (active) setNamesError(true);
      })
      .finally(() => {
        if (active) setNamesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ids, retry]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setBusy(true);
    setFailed(false);
    const timer = setTimeout(() => {
      api<Person[]>(
        endpoint + '?q=' + encodeURIComponent(keyword.trim()) + '&page=' + page,
      )
        .then((rows) => {
          if (!active) return;
          remember(rows);
          setItems(rows);
        })
        .catch(() => {
          if (active) setFailed(true);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, keyword, page, retry]);
  const remove = (removed: number[]) => {
    Modal.confirm({
      title:
        removed.length === 1
          ? '确认移除抄送人？'
          : '确认移除 ' + removed.length + ' 名抄送人？',
      content:
        removed.map((id) => describe(people[id])).join('、') +
        ' 将不再收到本次抄送。确认选择后，需保存或提交申请才会生效。',
      okText: '确认移除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: () =>
        setSelected((current) => current.filter((id) => !removed.includes(id))),
    });
  };
  const tags = (list: number[], canRemove: boolean) =>
    list.map((id) => (
      <Tag
        key={id}
        style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', margin: 0 }}
        closable={canRemove}
        onClose={(event) => {
          event.preventDefault();
          remove([id]);
        }}
      >
        {!people[id] && namesLoading
          ? '读取中…'
          : namesError && !people[id]
          ? '姓名加载失败'
          : describe(people[id])}
      </Tag>
    ));
  if (readOnly && !value.length) return null;
  return (
    <div style={{ minWidth: 0 }}>
      <Space wrap size={[6, 6]} style={{ maxWidth: '100%' }}>
        {tags(value, false)}
        {!readOnly && (
          <Button
            disabled={disabled}
            icon={<PlusOutlined />}
            onClick={() => {
              setSelected(value);
              setKeyword('');
              setPage(1);
              setOpen(true);
            }}
          >
            {value.length ? '修改抄送人' : '选择抄送人'}
          </Button>
        )}
        {namesError && (
          <Button type="link" onClick={() => setRetry((n) => n + 1)}>
            重试
          </Button>
        )}
      </Space>
      {!readOnly && (
        <div style={{ marginTop: 6 }}>
          <Typography.Text type={enabled === false ? 'warning' : 'secondary'}>
            {enabled === false
              ? '本公司未开启飞书审核提醒，暂不发送抄送。'
              : '仅终审通过后发送飞书消息，抄送人可查看申请详情。'}
          </Typography.Text>
        </div>
      )}
      <Modal
        title="选择抄送人"
        open={open}
        onCancel={() => setOpen(false)}
        okText={'确认选择（' + selected.length + '）'}
        cancelText="取消"
        centered
        onOk={() => {
          onChange?.(selected);
          setOpen(false);
        }}
        styles={{ body: { maxHeight: '62dvh', overflowY: 'auto' } }}
      >
        <Input
          allowClear
          aria-label="搜索抄送人"
          placeholder="搜索姓名或部门"
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value);
            setPage(1);
          }}
        />
        {selected.length > 0 && (
          <Space wrap size={[6, 6]} style={{ marginTop: 12, maxWidth: '100%' }}>
            {tags(selected, true)}
            <Button type="link" size="small" onClick={() => remove(selected)}>
              清空
            </Button>
          </Space>
        )}
        <div style={{ marginTop: 12 }}>
          {busy ? (
            <Spin />
          ) : failed ? (
            <Alert
              type="warning"
              message="人员加载失败"
              action={
                <Button onClick={() => setRetry((n) => n + 1)}>重试</Button>
              }
            />
          ) : !items.length ? (
            <Typography.Text type="secondary">未找到匹配人员</Typography.Text>
          ) : (
            items.map((p) => (
              <div
                key={p.id}
                style={{ padding: '10px 0', borderBottom: '1px solid #f0f0f0' }}
              >
                <Checkbox
                  checked={selected.includes(p.id)}
                  disabled={!p.bound && !selected.includes(p.id)}
                  onChange={(e) =>
                    e.target.checked
                      ? setSelected((current) => [...current, p.id])
                      : remove([p.id])
                  }
                >
                  {describe(p)}
                  {!p.bound && '（未绑定飞书）'}
                </Checkbox>
              </div>
            ))
          )}
        </div>
        {(page > 1 || items.length === 40) && (
          <Space style={{ marginTop: 8 }}>
            <Button
              disabled={busy || page === 1}
              onClick={() => setPage(page - 1)}
            >
              上一页
            </Button>
            <Button
              disabled={busy || items.length < 40}
              onClick={() => setPage(page + 1)}
            >
              下一页
            </Button>
          </Space>
        )}
      </Modal>
    </div>
  );
}

export function ApprovalCcField() {
  return (
    <Form.Item
      name="ccUserIds"
      label="抄送人（选填）"
      style={{ marginTop: 16 }}
    >
      <ApprovalCc />
    </Form.Item>
  );
}
