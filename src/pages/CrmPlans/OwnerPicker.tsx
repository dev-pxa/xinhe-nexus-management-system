import type { PlanOwner } from '@/services/crm';
import { DownOutlined } from '@ant-design/icons';
import {
  Button,
  Drawer,
  Empty,
  Grid,
  Input,
  Select,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';

export default function OwnerPicker({
  owners,
  self,
  value,
  change,
}: {
  owners: PlanOwner[];
  self: number;
  value?: number;
  change: (value?: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const desktop = Grid.useBreakpoint().md;
  const groups = new Map<string, PlanOwner[]>();
  for (const owner of owners) {
    if (owner.id === self) continue;
    const key = owner.department || '其他成员';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(owner);
  }
  const options = [
    {
      label: '常用',
      options: [
        { value: self, label: '本人' },
        { value: 0, label: '全部可见' },
      ],
    },
    ...Array.from(groups, ([department, members]) => ({
      label: department,
      options: members.map((m) => ({
        label: m.name + ' · ' + department,
        value: m.id,
      })),
    })),
  ];
  const selected = value ?? 0;
  const label = options
    .flatMap((g) => g.options)
    .find((o) => o.value === selected)?.label;
  const matching = options
    .map((group) => ({
      ...group,
      options: group.options.filter((o) => o.label.includes(search.trim())),
    }))
    .filter((g) => g.options.length);
  const select = (v: number) => {
    setOpen(false);
    change(v || undefined);
  };
  if (desktop)
    return (
      <Select
        aria-label="按归属筛选"
        showSearch
        optionFilterProp="label"
        popupMatchSelectWidth={260}
        allowClear={selected !== self}
        value={label ? selected : undefined}
        placeholder="选择归属"
        options={options}
        onChange={(v) => select(v ?? self)}
      />
    );
  return (
    <>
      <Button
        aria-label="按归属筛选"
        style={{
          height: 44,
          display: 'flex',
          minWidth: 0,
          justifyContent: 'space-between',
        }}
        onClick={() => {
          setSearch('');
          setOpen(true);
        }}
      >
        <Typography.Text ellipsis>{label || '选择归属'}</Typography.Text>
        <DownOutlined />
      </Button>
      <Drawer
        title="选择归属"
        open={open}
        placement="bottom"
        height="70dvh"
        onClose={() => setOpen(false)}
        styles={{ body: { paddingTop: 0 } }}
      >
        <div
          style={{
            position: 'sticky',
            top: 0,
            background: 'white',
            paddingBlock: 10,
            zIndex: 1,
          }}
        >
          <Input
            size="large"
            allowClear
            placeholder="搜索姓名或部门"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {!matching.length && <Empty description="没有匹配的成员" />}
        {matching.map((g) => (
          <Space
            key={g.label}
            direction="vertical"
            style={{ width: '100%', marginBottom: 16 }}
          >
            <Typography.Text type="secondary">{g.label}</Typography.Text>
            {g.options.map((o) => (
              <Button
                key={o.value}
                block
                style={{ minHeight: 44, height: 'auto', whiteSpace: 'normal' }}
                type={o.value === selected ? 'primary' : 'text'}
                onClick={() => select(o.value)}
              >
                {o.label}
              </Button>
            ))}
          </Space>
        ))}
      </Drawer>
    </>
  );
}
