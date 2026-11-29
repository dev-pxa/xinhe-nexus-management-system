import {
  createCrossCompanyAccount,
  listCompanies,
  listPositions,
  lookupCrossCompanyAccounts,
  type CrossCompanyAccount,
} from '@/services/management';
import { PageContainer } from '@ant-design/pro-components';
import { history, useLocation } from '@umijs/max';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  message,
  Select,
  Spin,
  Switch,
} from 'antd';
import { useEffect, useState } from 'react';
import styles from './index.less';
import { accountsPath, type SearchState } from './navigation';

type Appointment = {
  sourceKey: string;
  companyId: number;
  positionId?: number;
  companyAdmin: boolean;
};
const accountKey = (row: CrossCompanyAccount) =>
  `${row.companyId}:${row.userId}`;

export default function CreateCrossCompanyAccountPage() {
  const { state } = useLocation();
  const phone = (state as SearchState | null)?.phone;
  const [form] = Form.useForm<Appointment>();
  const [rows, setRows] = useState<CrossCompanyAccount[]>([]);
  const [companies, setCompanies] = useState<ManagementAPI.Company[]>([]);
  const [positions, setPositions] = useState<ManagementAPI.Position[]>([]);
  const [loading, setLoading] = useState(Boolean(phone));
  const [positionsLoading, setPositionsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const companyId = Form.useWatch('companyId', form);
  const sourceKey = Form.useWatch('sourceKey', form);
  const companyAdmin = Form.useWatch('companyAdmin', form);
  const source = rows.find((row) => accountKey(row) === sourceKey);
  const back = () => history.replace(accountsPath, { phone });

  useEffect(() => {
    if (!phone) return;
    let active = true;
    Promise.all([lookupCrossCompanyAccounts(phone), listCompanies()])
      .then(([accounts, available]) => {
        if (!active) return;
        if (accounts.code !== 0 || available.code !== 0) {
          throw new Error(
            accounts.code !== 0 ? accounts.message : available.message,
          );
        }
        const accountsForPhone = accounts.data || [];
        setRows(accountsForPhone);
        setCompanies(available.data || []);
        const preferred =
          accountsForPhone.find((row) => row.profileId) || accountsForPhone[0];
        if (preferred) form.setFieldValue('sourceKey', accountKey(preferred));
      })
      .catch((error) => {
        if (active)
          setLoadError(
            error?.response?.data?.message || error?.message || '加载失败',
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [form, phone]);

  useEffect(() => {
    setPositions([]);
    if (!companyId) return;
    let active = true;
    setPositionsLoading(true);
    listPositions(companyId)
      .then(({ code, data, message: reason }) => {
        if (code !== 0) throw new Error(reason);
        if (active)
          setPositions(
            (data || []).filter((position) => position.status === 'ENABLED'),
          );
      })
      .catch((error) => {
        if (active)
          message.error(
            error?.response?.data?.message || error?.message || '岗位加载失败',
          );
      })
      .finally(() => {
        if (active) setPositionsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [companyId]);

  const submit = async ({ sourceKey: selected, ...values }: Appointment) => {
    const chosen = rows.find((row) => accountKey(row) === selected);
    if (!phone || !chosen || saving) return;
    setSaving(true);
    try {
      const response = await createCrossCompanyAccount({
        ...values,
        phone,
        sourceUserId: chosen.userId,
        sourceCompanyId: chosen.companyId,
        sourceProfileId: chosen.profileId,
      });
      if (response.code !== 0) throw new Error(response.message);
      message.success(
        response.data?.profileCopied
          ? '账号和档案创建成功'
          : '账号创建成功，待补档',
      );
      back();
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || error?.message || '创建失败',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer className={styles.page} title="添加任职公司">
      <Card className={styles.editor}>
        {loading && (
          <div className={styles.loading}>
            <Spin />
          </div>
        )}
        {!loading && (!rows.length || loadError) && (
          <Alert
            showIcon
            type={loadError ? 'error' : 'info'}
            message={loadError || '请先查询要添加任职公司的账号'}
            action={<Button onClick={back}>返回查询</Button>}
          />
        )}
        <Form
          form={form}
          layout="vertical"
          onFinish={submit}
          initialValues={{ companyAdmin: false }}
          hidden={loading || !rows.length || Boolean(loadError)}
          disabled={saving}
        >
          <Form.Item
            name="companyId"
            label="目标公司"
            rules={[{ required: true, message: '请选择目标公司' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              onChange={() => form.setFieldValue('positionId', undefined)}
              options={companies
                .filter((company) => company.status === 'ENABLED')
                .map((company) => {
                  const exists = rows.some(
                    (row) => row.companyId === company.id,
                  );
                  return {
                    value: company.id,
                    label: company.companyName + (exists ? '（已有账号）' : ''),
                    disabled: exists,
                  };
                })}
            />
          </Form.Item>
          <Form.Item
            name="sourceKey"
            label="来源账号与档案"
            rules={[{ required: true }]}
          >
            <Select
              options={rows.map((row) => ({
                value: accountKey(row),
                label: `${row.companyName} · ${row.displayName}${
                  row.profileId ? '' : '（暂无档案）'
                }`,
              }))}
            />
          </Form.Item>
          <Form.Item label="登录手机号" htmlFor="appointment-phone">
            <Input id="appointment-phone" value={phone} readOnly />
          </Form.Item>
          <Alert
            style={{ marginBottom: 16 }}
            type="info"
            showIcon
            message={
              source?.profileId
                ? '姓名、联系方式和个人档案将复制到目标公司。'
                : '来源账号暂无个人档案，创建后显示为待补档。'
            }
          />
          <Form.Item
            name="positionId"
            label="目标公司岗位"
            rules={[{ required: !companyAdmin, message: '请选择岗位' }]}
          >
            <Select
              showSearch
              allowClear
              optionFilterProp="label"
              disabled={!companyId || positionsLoading}
              loading={positionsLoading}
              options={positions.map((position) => ({
                value: position.id,
                label: `${position.orgName} / ${position.positionName}`,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="companyAdmin"
            label="设为公司管理员"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <div className={styles.editorActions}>
            <Button onClick={back}>返回账号列表</Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={saving}
              disabled={positionsLoading}
            >
              创建账号
            </Button>
          </div>
        </Form>
      </Card>
    </PageContainer>
  );
}
