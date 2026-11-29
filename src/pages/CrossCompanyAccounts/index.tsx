import {
  changeCrossCompanyPhone,
  lookupCrossCompanyAccounts,
  type CrossCompanyAccount,
} from '@/services/management';
import { PageContainer } from '@ant-design/pro-components';
import { history, Link, useLocation } from '@umijs/max';
import {
  Button,
  Card,
  Empty,
  Form,
  Input,
  message,
  Modal,
  Spin,
  Table,
  Tag,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import styles from './index.less';
import { createAccountPath, phoneRules, type SearchState } from './navigation';

const labels: Record<string, string> = { ENABLED: '正常', DISABLED: '已停用' };
const accountKey = (row: CrossCompanyAccount) =>
  `${row.companyId}:${row.userId}`;
const profileStatus = (row: CrossCompanyAccount) =>
  row.profileId ? '已建档' : '待补档';

function accountStatus(row: CrossCompanyAccount) {
  const enabled = row.status === 'ENABLED' && row.companyStatus === 'ENABLED';
  return (
    <Tag color={enabled ? 'green' : 'default'}>
      {row.companyStatus === 'DISABLED'
        ? '公司已停用'
        : labels[row.status] || '未知状态'}
    </Tag>
  );
}

export default function CrossCompanyAccountsPage() {
  const { pathname, state } = useLocation();
  const returnPhone = (state as SearchState | null)?.phone;
  const [search] = Form.useForm<{ phone: string }>();
  const [phoneForm] = Form.useForm<{ newPhone: string }>();
  const [result, setResult] = useState<{
    phone: string;
    rows: CrossCompanyAccount[];
  }>();
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);

  const searchFor = useCallback(async (phone: string) => {
    setSearching(true);
    setResult(undefined);
    try {
      const response = await lookupCrossCompanyAccounts(phone);
      if (response.code !== 0) throw new Error(response.message);
      setResult({ phone, rows: response.data || [] });
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || error?.message || '查询失败',
      );
    } finally {
      setSearching(false);
    }
  }, []);

  const showResults = (phone: string) => {
    if (phone === returnPhone) return searchFor(phone);
    history.replace(pathname, { phone });
  };

  useEffect(() => {
    if (!returnPhone) return;
    search.setFieldValue('phone', returnPhone);
    void searchFor(returnPhone);
  }, [returnPhone, search, searchFor]);

  const submitPhone = async ({ newPhone }: { newPhone: string }) => {
    if (!result?.rows.length || saving) return;
    setSaving(true);
    try {
      const phone = newPhone.trim();
      const response = await changeCrossCompanyPhone({
        phone: result.phone,
        sourceUserId: result.rows[0].userId,
        newPhone: phone,
      });
      if (response.code !== 0) throw new Error(response.message);
      setPhoneOpen(false);
      search.setFieldValue('phone', phone);
      message.success('登录手机号已更新');
      await showResults(phone);
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || error?.message || '手机号更新失败',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer className={styles.page} title="跨公司账号">
      <Card>
        <Form
          form={search}
          layout="vertical"
          className={styles.search}
          onFinish={({ phone }) => showResults(phone.trim())}
        >
          <Form.Item name="phone" label="手机号" rules={phoneRules}>
            <Input type="tel" placeholder="输入完整手机号" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            aria-label="查询"
            loading={searching}
          >
            查询
          </Button>
        </Form>
        {searching ? (
          <div className={styles.loading}>
            <Spin />
          </div>
        ) : !result?.rows.length ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              result ? '未找到该手机号对应的账号' : '输入手机号查询任职公司'
            }
          >
            {result && <Link to="/system/users">前往用户管理</Link>}
          </Empty>
        ) : (
          <>
            <div className={styles.summary}>
              <div className={styles.identity}>
                <strong>{result.rows[0].displayName}</strong>
                <span>{result.phone}</span>
                <span>
                  {new Set(result.rows.map((row) => row.companyId)).size}{' '}
                  家任职公司
                </span>
              </div>
              <div className={styles.actions}>
                <Button
                  type="primary"
                  onClick={() =>
                    history.push(createAccountPath, { phone: result.phone })
                  }
                >
                  添加任职公司
                </Button>
                {result.rows.length > 1 && (
                  <Button
                    onClick={() => {
                      phoneForm.resetFields();
                      setPhoneOpen(true);
                    }}
                  >
                    更换登录手机号
                  </Button>
                )}
              </div>
            </div>
            <div className={styles.desktop}>
              <Table
                rowKey={accountKey}
                dataSource={result.rows}
                pagination={false}
                columns={[
                  { title: '所属公司', dataIndex: 'companyName' },
                  {
                    title: '部门',
                    dataIndex: 'departmentName',
                    render: (value) => value || '—',
                  },
                  {
                    title: '岗位',
                    dataIndex: 'positionName',
                    render: (value) => value || '—',
                  },
                  { title: '账号状态', render: (_, row) => accountStatus(row) },
                  { title: '个人档案', render: (_, row) => profileStatus(row) },
                ]}
              />
            </div>
            <ul className={styles.mobile} aria-label="任职公司">
              {result.rows.map((row) => (
                <li key={accountKey(row)} className={styles.companyCard}>
                  <div className={styles.cardTitle}>
                    <strong>{row.companyName}</strong>
                    {accountStatus(row)}
                  </div>
                  <dl className={styles.details}>
                    <dt>部门</dt>
                    <dd>{row.departmentName || '—'}</dd>
                    <dt>岗位</dt>
                    <dd>{row.positionName || '—'}</dd>
                    <dt>个人档案</dt>
                    <dd>{profileStatus(row)}</dd>
                  </dl>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
      <Modal
        title="更换登录手机号"
        open={phoneOpen}
        onCancel={() => !saving && setPhoneOpen(false)}
        onOk={() => phoneForm.submit()}
        confirmLoading={saving}
        forceRender
      >
        <p>保存后，各任职公司的登录手机号同步更新，需要使用新号码重新登录。</p>
        <Form form={phoneForm} layout="vertical" onFinish={submitPhone}>
          <Form.Item name="newPhone" label="新手机号" rules={phoneRules}>
            <Input type="tel" />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
