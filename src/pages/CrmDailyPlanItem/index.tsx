import {
  addPlanItem,
  completePlanItem,
  deletePlanItem,
  getPlanAssignmentOptions,
  getPlanItem,
  listCrmEligiblePlanUsers,
  listMyCrmCustomers,
  updatePlanItem,
  type DailyPlanItemDetail,
  type DailyPlanItemInput,
  type PlanFrequency,
} from '@/services/crm';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation, useModel, useParams } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  message,
  Modal,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
  theme,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import type { CSSProperties, ReactNode } from 'react';
import { useEffect, useState } from 'react';
import PlanHeader from '../CrmPlans/PlanHeader';
import {
  businessDate,
  formatPlanPeriod,
  planCarryoverLabel,
  planDisplayDate,
  planFrequency,
  planItemPath,
  planPeriodStart,
  plansPath,
  priorityLabels,
} from '../CrmPlans/planItems';
import workspace from '../CrmPlans/workspace.less';
import { htmlToPlainText, plainTextToHtml } from '../crmPlanContent';
import styles from './index.less';

type PlanForm = Omit<DailyPlanItemInput, 'contentHtml' | 'version'> & {
  content?: string;
};
type Option = { label: string; value: number };

function withAssociatedOption(
  options: Option[],
  id?: number | null,
  label?: string | null,
) {
  return id && !options.some((option) => option.value === id)
    ? [...options, { value: id, label: label || '当前关联记录' }]
    : options;
}

export default function CrmDailyPlanItemPage() {
  const { initialState } = useModel('@@initialState');
  const user = initialState?.currentUser;
  const { token } = theme.useToken();
  const { id } = useParams<{ id: string }>();
  const { pathname, search } = useLocation();
  const period = planFrequency(pathname);
  const listPath = plansPath(period);
  const isNew = !id;
  const legacyPath = Boolean(id) && !pathname.endsWith('/edit');
  const listUrl = listPath + search;
  const [item, setItem] = useState<DailyPlanItemDetail>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(!isNew);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    if (!id) {
      setItem(undefined);
      setError('');
      setLoading(false);
      return;
    }
    if (legacyPath) return;
    let active = true;
    setItem(undefined);
    setLoading(true);
    setError('');
    void getPlanItem(period, Number(id))
      .then((response) => {
        if (response.code !== 0 || !response.data)
          throw new Error(response.message);
        if (active) setItem(response.data);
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
  }, [period, id, legacyPath, reload]);

  useEffect(() => {
    if (id && legacyPath) history.replace(planItemPath(period, id, search));
  }, [period, id, legacyPath, search]);

  const hasPermission = (permission: string) =>
    user?.roles?.includes('COMPANY_ADMIN') ||
    user?.permissions?.some((code) => code === '*' || code === permission);
  const back = (
    <Button icon={<ArrowLeftOutlined />} onClick={() => history.push(listUrl)}>
      返回列表
    </Button>
  );
  const readOnly = Boolean(item && !item.canEdit);
  const title = isNew ? '新增计划项' : readOnly ? '查看计划项' : '编辑计划项';

  const markCompleted = async () => {
    if (!item) return;
    setChanging(true);
    try {
      const response = await completePlanItem(period, item.id, !item.completed);
      if (response.code !== 0) {
        message.error(response.message || '完成状态更新失败');
        return;
      }
      message.success(item.completed ? '已标为未完成' : '已标为完成');
      setItem((current) =>
        current === item
          ? { ...item, completed: !item.completed, version: item.version + 1 }
          : current,
      );
    } catch {
      // 请求错误由全局处理器展示。
    } finally {
      setChanging(false);
    }
  };

  const removeItem = () => {
    if (!item) return;
    Modal.confirm({
      title: '删除这条计划项？',
      content: item.name,
      okText: '删除计划项',
      cancelText: '取消',
      okType: 'danger',
      onOk: async () => {
        const response = await deletePlanItem(period, item.id, item.version);
        if (response.code !== 0) {
          message.error(response.message || '计划项删除失败');
          return Promise.reject();
        }
        message.success('计划项已删除');
        const query = new URLSearchParams(search);
        query.delete('page');
        history.replace(query.size ? `${listPath}?${query}` : listPath);
      },
    });
  };

  const denied = isNew && !hasPermission('crm:plan:create');
  const itemActions = (saving: boolean) =>
    item && (
      <>
        {item.canComplete && (
          <Button
            disabled={saving}
            loading={changing}
            onClick={() => void markCompleted()}
          >
            {item.completed ? '标为未完成' : '标为完成'}
          </Button>
        )}
        {item.canDelete && (
          <Button danger disabled={saving || changing} onClick={removeItem}>
            删除
          </Button>
        )}
      </>
    );

  return (
    <PageContainer
      title={false}
      className={styles.page}
      style={
        {
          '--daily-plan-border': token.colorBorderSecondary,
          '--daily-plan-muted': token.colorFillQuaternary,
        } as CSSProperties
      }
    >
      <div className={styles.content}>
        <PlanHeader
          title={title}
          compact
          action={(readOnly || error || denied) && back}
        />
        {loading || legacyPath ? (
          <Card>
            <Skeleton active />
          </Card>
        ) : error ? (
          <Alert
            showIcon
            type="error"
            message={error}
            action={
              <Button
                size="small"
                onClick={() => setReload((value) => value + 1)}
              >
                重试
              </Button>
            }
          />
        ) : denied ? (
          <Alert
            showIcon
            type="warning"
            message="当前账号没有新增计划项的权限"
          />
        ) : isNew || item ? (
          <DailyPlanItemForm
            key={`${period}-${item?.id ?? 'new'}`}
            period={period}
            item={item}
            readOnly={readOnly}
            itemActions={itemActions}
            changing={changing}
            search={search}
            userId={user?.id}
            ownerName={user?.name || '本人'}
            canViewCustomers={Boolean(hasPermission('crm:customer:view'))}
          />
        ) : null}
      </div>
    </PageContainer>
  );
}

function DailyPlanItemForm({
  period,
  item,
  readOnly,
  itemActions,
  changing,
  search,
  userId,
  ownerName,
  canViewCustomers,
}: {
  period: PlanFrequency;
  item?: DailyPlanItemDetail;
  readOnly: boolean;
  itemActions: (saving: boolean) => ReactNode;
  changing: boolean;
  search: string;
  userId?: number;
  ownerName: string;
  canViewCustomers: boolean;
}) {
  const listPath = plansPath(period);
  const [form] = Form.useForm<PlanForm>();
  const [saving, setSaving] = useState(false);
  const [customers, setCustomers] = useState<Option[]>([]);
  const [collaborators, setCollaborators] = useState<Option[]>([]);
  const [assignment, setAssignment] = useState<{
    canAssign: boolean;
    employees: Option[];
  }>();
  const assignmentEnabled = Form.useWatch('assignmentEnabled', form);
  const selectedDate = Form.useWatch('planDate', form);
  const originalContent = htmlToPlainText(item?.contentHtml || '');
  const initialValues: PlanForm = {
    planDate: period === 'daily' ? item?.planDate || businessDate() : undefined,
    name: item?.name || '',
    priority: item?.priority || undefined,
    content: originalContent,
    customerId: item?.customerId || undefined,
    collaboratorUserId: item?.collaboratorUserId || undefined,
    remark: item?.remark || '',
    assignmentEnabled: Boolean(item?.assigneeUserId),
    assigneeUserId: item?.assigneeUserId ?? undefined,
  };

  useEffect(() => {
    if (readOnly) return;
    let active = true;
    if (canViewCustomers) {
      void listMyCrmCustomers()
        .then((response) => {
          if (active)
            setCustomers(
              (response.data || []).map(
                (customer: { id: number; customerName: string }) => ({
                  value: customer.id,
                  label: customer.customerName,
                }),
              ),
            );
        })
        .catch(() => {});
    }
    void listCrmEligiblePlanUsers()
      .then((response) => {
        if (active)
          setCollaborators(
            (response.data || []).map(
              (person: { id: number; name: string }) => ({
                value: person.id,
                label: person.name,
              }),
            ),
          );
      })
      .catch(() => {});
    void getPlanAssignmentOptions(period)
      .then((response) => {
        if (active && response.code === 0 && response.data) {
          setAssignment({
            canAssign: response.data.canAssign,
            employees: response.data.employees.map(({ id, name }) => ({
              value: id,
              label: name,
            })),
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [period, canViewCustomers, readOnly]);

  const cancel = () => {
    const path = listPath + search;
    if (!form.isFieldsTouched()) {
      history.push(path);
      return;
    }
    Modal.confirm({
      title: '放弃本条计划的修改？',
      content: '本条尚有未保存的内容。',
      okText: '放弃修改',
      cancelText: '继续编辑',
      onOk: () => history.push(path),
    });
  };

  const save = async (values: PlanForm, continueAdding = false) => {
    if (readOnly || saving || changing) return;
    setSaving(true);
    const {
      content,
      assignmentEnabled: assign,
      assigneeUserId,
      ...fields
    } = values;
    const input = {
      ...fields,
      name: fields.name.trim(),
      priority: fields.priority ?? null,
      customerId: fields.customerId ?? null,
      collaboratorUserId: fields.collaboratorUserId ?? null,
      remark: fields.remark ?? null,
      contentHtml:
        item && content === originalContent
          ? item.contentHtml
          : plainTextToHtml(content || ''),
      version: item?.version,
      assignmentEnabled: assignment?.canAssign ? Boolean(assign) : undefined,
      assigneeUserId:
        assignment?.canAssign && assign ? assigneeUserId : undefined,
    };
    const savedNotice = (id: number, text: string) => {
      const params = new URLSearchParams(search);
      const selected = Number(params.get('ownerUserId')) || userId;
      const target = input.assigneeUserId ?? userId;
      if (params.get('scope') !== 'all' && selected !== target)
        message.success(
          <span>
            {text}，归属已不同于当前筛选{' '}
            <Button
              type="link"
              onClick={() => history.push(planItemPath(period, id, search))}
            >
              查看该计划
            </Button>
          </span>,
          6,
        );
      else message.success(text);
    };
    try {
      if (item) {
        const response = await updatePlanItem(period, item.id, input);
        if (response.code !== 0) {
          message.error(response.message || '计划项保存失败');
          return;
        }
        savedNotice(item.id, '计划项已保存');
        const query = new URLSearchParams(search);
        if (
          period === 'daily' &&
          fields.planDate &&
          fields.planDate !== item.planDate
        ) {
          const [year, month] = fields.planDate.split('-');
          query.set('year', year);
          query.set('month', String(Number(month)));
        }
        history.replace(listPath + '?' + query.toString());
      } else {
        const response = await addPlanItem(period, input);
        if (response.code !== 0 || !response.data) {
          message.error(response.message || '计划项保存失败');
          return;
        }
        savedNotice(response.data.id, '计划项已新增');
        if (continueAdding) {
          form.resetFields();
          form.getFieldInstance('name')?.focus();
        } else {
          const date =
            period === 'weekly' ? businessDate() : response.data.planDate;
          const [year, month] = date.split('-');
          const query = new URLSearchParams({
            year,
            month: String(Number(month)),
          });
          const original = new URLSearchParams(search);
          if (original.get('scope') === 'all') query.set('scope', 'all');
          else if (original.get('ownerUserId'))
            query.set('ownerUserId', original.get('ownerUserId')!);
          history.push(`${listPath}?${query}`);
        }
      }
    } catch {
      // 保存失败时保留填写内容。
    } finally {
      setSaving(false);
    }
  };

  const saveAndContinue = async () => {
    try {
      const values = await form.validateFields();
      await save(values, true);
    } catch {
      // 表单已标出需要修正的字段。
    }
  };

  const carryoverLabel = item && planCarryoverLabel(period, item);
  const date =
    selectedDate ||
    (item ? planDisplayDate(item) : planPeriodStart(period, businessDate()));

  return (
    <Card className={workspace.arrive}>
      <Space size={[12, 4]} wrap>
        <Typography.Text type="secondary">
          {period === 'weekly' ? formatPlanPeriod(period, date) : date} ·{' '}
          {item?.ownerName || ownerName}
        </Typography.Text>
        {carryoverLabel && <Tag>{carryoverLabel}</Tag>}
        {item?.assignerName && (
          <Typography.Text type="secondary">
            指派人：{item.assignerName}
          </Typography.Text>
        )}
        {item && (
          <Tag color={item.completed ? 'success' : 'default'}>
            {item.completed ? '已完成' : '待完成'}
          </Tag>
        )}
      </Space>
      <Form
        form={form}
        id="daily-plan-item-form"
        layout="vertical"
        disabled={readOnly}
        initialValues={initialValues}
        className={styles.form}
        onFinish={(values) => void save(values)}
      >
        <div className={styles.editorGrid}>
          <div>
            <Form.Item
              name="name"
              label="计划名称"
              rules={[
                { required: true, whitespace: true, message: '请填写计划名称' },
                { max: 120, message: '计划名称不能超过120个字符' },
              ]}
            >
              <Input placeholder="请输入计划名称" maxLength={120} />
            </Form.Item>
            {period === 'daily' && (
              <Form.Item
                name="planDate"
                label="计划日期"
                getValueProps={(value?: string) => ({
                  value: value ? dayjs(value) : null,
                })}
                normalize={(value) => value?.format('YYYY-MM-DD')}
                rules={[{ required: true, message: '请选择计划日期' }]}
              >
                <DatePicker
                  allowClear={false}
                  disabledDate={(day) =>
                    day.format('YYYY-MM-DD') < businessDate() &&
                    day.format('YYYY-MM-DD') !== item?.planDate
                  }
                />
              </Form.Item>
            )}
            <Form.Item name="priority" label="级别">
              <Select
                allowClear
                placeholder="请选择级别"
                options={Object.entries(priorityLabels).map(
                  ([value, label]) => ({
                    value,
                    label,
                  }),
                )}
              />
            </Form.Item>
            <Form.Item name="content" label="计划内容（选填）">
              <Input.TextArea
                rows={4}
                autoSize={readOnly}
                placeholder="补充具体安排"
              />
            </Form.Item>
            <Form.Item name="remark" label="备注（选填）">
              <Input.TextArea rows={2} autoSize={readOnly} maxLength={1000} />
            </Form.Item>
          </div>
          <div className={styles.metadata}>
            {assignment?.canAssign ? (
              <>
                <Form.Item
                  name="assignmentEnabled"
                  label="指派给下级员工"
                  valuePropName="checked"
                  extra={
                    !assignment.employees.length && !item?.assigneeUserId
                      ? '暂无可指派的员工'
                      : undefined
                  }
                >
                  <Switch
                    aria-label="指派给下级员工"
                    disabled={
                      !assignment.employees.length && !item?.assigneeUserId
                    }
                  />
                </Form.Item>
                {assignmentEnabled && (
                  <Form.Item
                    name="assigneeUserId"
                    label="被指派人"
                    preserve={false}
                    rules={[{ required: true, message: '请选择被指派员工' }]}
                  >
                    <Select
                      showSearch
                      optionFilterProp="label"
                      placeholder="选择下级员工"
                      options={withAssociatedOption(
                        assignment.employees,
                        item?.assigneeUserId,
                        item?.ownerName,
                      )}
                    />
                  </Form.Item>
                )}
              </>
            ) : item?.assigneeUserId ? (
              <Form.Item label="被指派人">
                <Typography.Text>{item.ownerName || '—'}</Typography.Text>
              </Form.Item>
            ) : null}
            <Form.Item name="customerId" label="关联客户（选填）">
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择关联客户"
                options={withAssociatedOption(
                  customers,
                  item?.customerId,
                  item?.customerName || '已关联客户',
                )}
              />
            </Form.Item>
            <Form.Item name="collaboratorUserId" label="协助人（选填）">
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="选择协助人"
                options={withAssociatedOption(
                  collaborators,
                  item?.collaboratorUserId,
                  item?.collaboratorName,
                )}
              />
            </Form.Item>
          </div>
        </div>
      </Form>
      <Space className={styles.actions} wrap>
        {!readOnly && (
          <>
            <Button
              type="primary"
              loading={saving}
              disabled={changing}
              htmlType="submit"
              form="daily-plan-item-form"
            >
              保存
            </Button>
            {!item && (
              <Button disabled={saving} onClick={() => void saveAndContinue()}>
                保存并继续新增
              </Button>
            )}
            <Button disabled={saving} onClick={cancel}>
              取消
            </Button>
          </>
        )}
        {itemActions(saving)}
      </Space>
    </Card>
  );
}
