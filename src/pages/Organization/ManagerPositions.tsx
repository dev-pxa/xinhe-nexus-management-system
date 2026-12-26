import { DownOutlined, TeamOutlined } from '@ant-design/icons';
import {
  Button,
  Checkbox,
  Drawer,
  Grid,
  Input,
  Modal,
  Select,
  Tag,
} from 'antd';
import { useState } from 'react';
import styles from './managers.less';

type Org = ManagementAPI.Organization;
export const jobsOf = (org: Org) =>
  org.managerPositionIds ??
  (org.managerPositionId ? [org.managerPositionId] : []);

export function ManagerSummary({ org }: { org: Org }) {
  const [expanded, setExpanded] = useState(false);
  const jobs =
    org.managerPositions?.map((j) => j.name) ??
    (org.managerPositionName ? [org.managerPositionName] : []);
  const names =
    org.managers?.map((m) => m.name) ??
    (org.managerName ? [org.managerName] : []);
  if (!jobs.length) return <span>{names.join('、') || '未设置'}</span>;
  return (
    <span className={styles.summary}>
      {(expanded ? jobs : jobs.slice(0, 2)).map((job, i) => (
        <Tag key={i} color="blue">
          {job}
        </Tag>
      ))}
      {jobs.length > 2 && (
        <Button size="small" type="link" onClick={() => setExpanded(!expanded)}>
          {expanded ? '收起' : '+' + (jobs.length - 2)}
        </Button>
      )}
      <span>
        {names.length
          ? names.join('、') + '（' + names.length + ' 人）'
          : '暂无在岗人员'}
      </span>
    </span>
  );
}
export default function ManagerPositions({
  value = [],
  onChange,
  positions,
  org,
}: {
  value?: number[];
  onChange?: (ids: number[]) => void;
  positions: ManagementAPI.Position[];
  org: Org;
}) {
  const desktop = Grid.useBreakpoint().md;
  const [draft, setDraft] = useState<number[]>();
  const [query, setQuery] = useState('');
  const available = positions.filter(
    (p) =>
      p.orgUnitId === org.id &&
      (p.status === 'ENABLED' || value.includes(p.id)),
  );
  const selected = available.filter((p) => value.includes(p.id));
  const filtered = available.filter((p) =>
    (p.positionName + p.positionCode)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const names = new Set(
    selected.flatMap((p) => p.members?.map((m) => m.id) || []),
  );
  const apply = (ids: number[]) => {
    const removed = value.filter((id) => !ids.includes(id));
    const commit = () => {
      onChange?.(ids);
      setDraft(undefined);
    };
    if (!removed.length) return commit();
    Modal.confirm({
      zIndex: 1300,
      title: ids.length
        ? '移除 ' + removed.length + ' 个负责人岗位？'
        : '移除全部 ' + removed.length + ' 个负责人岗位？',
      content: (
        <div className={styles.warning}>
          {available
            .filter((j) => removed.includes(j.id))
            .map((j) => j.positionName)
            .join('、')}
          。保存后，相关人员将失去由这些岗位获得的部门管理权限。
          {!ids.length &&
            '本部门将没有负责人岗位，后续审批将按业务规则向上查找或提示配置负责人。'}
          本次仅修改表单，点击「保存修改」后生效。
        </div>
      ),
      okText: '确认移除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: commit,
    });
  };
  return (
    <div className={styles.picker}>
      {desktop ? (
        <Select
          mode="multiple"
          aria-label="负责人岗位"
          showSearch
          allowClear
          placeholder="选择本部门岗位，可多选"
          value={value}
          onChange={apply}
          maxTagCount="responsive"
          optionFilterProp="label"
          options={available.map((j) => ({
            value: j.id,
            label: j.positionName + '（' + j.positionCode + '）',
          }))}
        />
      ) : (
        <Button
          className={styles.open}
          aria-label="选择负责人岗位"
          onClick={() => {
            setQuery('');
            setDraft(value);
          }}
        >
          {value.length
            ? '已选 ' + value.length + ' 个岗位'
            : '选择本部门岗位，可多选'}
          <DownOutlined />
        </Button>
      )}
      {value.length > 0 && (
        <div className={styles.preview}>
          <strong>
            <TeamOutlined /> 已选 {value.length} 个岗位，共 {names.size}{' '}
            名负责人
          </strong>
          {selected.map((j) => (
            <div className={styles.row} key={j.id}>
              <b>{j.positionName}</b>
              {j.status !== 'ENABLED' ? (
                <Tag color="orange">岗位已停用</Tag>
              ) : j.members?.length ? (
                <span>{j.members.map((m) => m.name).join('、')}</span>
              ) : (
                <Tag color="orange">暂无在岗人员</Tag>
              )}
            </div>
          ))}
        </div>
      )}
      <div className={styles.note}>
        同一审批环节由任一符合条件的负责人处理。负责人本人申请时向上级流转。
      </div>
      <Drawer
        open={!!draft}
        placement="bottom"
        height="78dvh"
        title="选择负责人岗位"
        onClose={() => setDraft(undefined)}
        footer={
          <div className={styles.footer}>
            <span>已选 {draft?.length} 个岗位</span>
            <Button type="primary" onClick={() => apply(draft || [])}>
              确定选择
            </Button>
          </div>
        }
      >
        <Input
          allowClear
          placeholder="搜索岗位名称或编码"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {filtered.map((j) => (
          <Checkbox
            className={styles.option}
            key={j.id}
            checked={draft?.includes(j.id)}
            onChange={(e) =>
              setDraft(
                e.target.checked
                  ? [...(draft || []), j.id]
                  : draft?.filter((id) => id !== j.id),
              )
            }
          >
            <strong>{j.positionName}</strong> <small>{j.positionCode}</small>
            <div className={styles.note}>
              {j.members?.map((m) => m.name).join('、') || '暂无在岗人员'}
            </div>
          </Checkbox>
        ))}
        {!filtered.length && <p className={styles.note}>暂无匹配的岗位</p>}
      </Drawer>
    </div>
  );
}
