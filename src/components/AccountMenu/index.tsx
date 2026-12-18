import { confirmAccountDeparture } from '@/services/accountDrafts';
import {
  changePassword,
  listSwitchAccounts,
  logout,
  switchAccount,
  type SwitchAccount,
} from '@/services/auth';
import { announceAccount } from '@/services/authState';
import { beginFeishu, inFeishu, rememberCompany } from '@/services/feishu';
import { PASSWORD_REQUIREMENT, validatePassword } from '@/utils/password';
import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  DoubleRightOutlined,
  IdcardOutlined,
  KeyOutlined,
  LogoutOutlined,
  SwapOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons';
import { history } from '@umijs/max';
import {
  Avatar,
  Button,
  Drawer,
  Form,
  Grid,
  Input,
  message,
  Modal,
  Popover,
  Spin,
} from 'antd';
import { useState } from 'react';
import styles from './index.less';

type PasswordFields = {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

export default function AccountMenu({
  user,
  compact = false,
}: {
  user: API.UserInfo;
  compact?: boolean;
}) {
  const screens = Grid.useBreakpoint();
  const mobile = screens.md === false;
  const [open, setOpen] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const [accounts, setAccounts] = useState<SwitchAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const companyName = user.companyName || '平台管理';
  const displayName = user.name || '用户';

  const openMenu = (next: boolean) => {
    if (busy) return;
    setOpen(next);
    if (next) setShowAccounts(false);
  };

  const showSwitchAccounts = async () => {
    setShowAccounts(true);
    setLoading(true);
    setLoadFailed(false);
    try {
      const response = await listSwitchAccounts();
      if (response.code !== 0) throw new Error(response.message);
      setAccounts(response.data || []);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  };

  const chooseAccount = async (account: SwitchAccount) => {
    if (busy || account.companyId == null || account.accountId === user.id)
      return;
    setBusy(true);
    try {
      if (!(await confirmAccountDeparture('仍要切换'))) return;
      const response = await switchAccount(
        account.accountId,
        account.companyId,
      );
      if (response.code !== 0 || !response.data) {
        message.error(response.message || '切换失败');
        return;
      }
      announceAccount(response.data);
      // Recreate the app state and all queries under the target company.
      if (inFeishu()) {
        rememberCompany(response.data);
        beginFeishu('/dashboard', true);
      } else window.location.replace('/dashboard');
    } catch {
      // The global request handler displays the server error.
    } finally {
      setBusy(false);
    }
  };

  const leave = async (label: string) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await confirmAccountDeparture(label))) return;
      const response = await logout();
      if (response.code !== 0) {
        message.error(response.message || '退出登录失败');
        return;
      }
      window.location.replace('/login');
    } catch {
      // The global request handler displays the server error.
    } finally {
      setBusy(false);
    }
  };

  const trigger = (
    <button
      type="button"
      className={compact ? styles.compact : styles.trigger}
      aria-label="账号菜单"
      aria-expanded={open}
      title={`${displayName} · ${companyName}`}
      onClick={mobile ? () => openMenu(!open) : undefined}
    >
      <Avatar size={mobile ? 30 : 34} className={styles.avatar}>
        {displayName[0]}
      </Avatar>
      <span className={styles.identity} title={companyName}>
        <strong>{displayName}</strong>
        <span>{companyName}</span>
      </span>
      <DoubleRightOutlined className={styles.chevron} aria-hidden="true" />
    </button>
  );

  const content = showAccounts ? (
    <div className={styles.menu}>
      <div className={styles.panelTitle}>
        <Button
          type="text"
          aria-label="返回账号菜单"
          icon={<ArrowLeftOutlined aria-hidden="true" />}
          disabled={busy}
          onClick={() => setShowAccounts(false)}
        />
        <strong>切换账号</strong>
      </div>
      {loading ? (
        <div className={styles.status}>
          <Spin size="small" />
        </div>
      ) : loadFailed ? (
        <div className={styles.status}>
          <span>账号列表加载失败</span>
          <Button type="link" onClick={() => void showSwitchAccounts()}>
            重试
          </Button>
        </div>
      ) : (
        <div className={styles.companyList}>
          {(accounts.length
            ? accounts
            : [
                {
                  accountId: user.id,
                  companyId: user.companyId ?? null,
                  companyName,
                },
              ]
          ).map((account) => (
            <button
              type="button"
              className={styles.company}
              key={`${account.accountId}:${account.companyId}`}
              disabled={
                busy ||
                account.accountId === user.id ||
                account.companyId == null
              }
              onClick={() => void chooseAccount(account)}
            >
              <ApartmentOutlined aria-hidden="true" />
              <span className={styles.companyName}>
                <strong>{account.companyName}</strong>
                {account.positionName && <small>{account.positionName}</small>}
              </span>
              <small>
                {account.accountId === user.id ? '当前账号' : '进入 ›'}
              </small>
            </button>
          ))}
        </div>
      )}
      <div className={styles.divider} />
      <Button
        type="text"
        block
        icon={<UserSwitchOutlined aria-hidden="true" />}
        disabled={busy}
        onClick={() => void leave('使用其他账号登录')}
      >
        使用其他账号登录
      </Button>
    </div>
  ) : (
    <div className={styles.menu}>
      <Button
        type="text"
        block
        icon={<IdcardOutlined aria-hidden="true" />}
        onClick={() => {
          setOpen(false);
          history.push(user.companyId ? '/oa/profile' : '/account/profile');
        }}
      >
        查看个人档案
      </Button>
      <Button
        type="text"
        block
        icon={<KeyOutlined aria-hidden="true" />}
        onClick={() => {
          setOpen(false);
          setPasswordOpen(true);
        }}
      >
        更改密码
      </Button>
      <div className={styles.divider} />
      <Button
        type="text"
        block
        icon={<SwapOutlined aria-hidden="true" />}
        onClick={() => void showSwitchAccounts()}
      >
        切换账号
      </Button>
      <Button
        type="text"
        block
        danger
        icon={<LogoutOutlined aria-hidden="true" />}
        disabled={busy}
        onClick={() => void leave('退出登录')}
      >
        退出登录
      </Button>
    </div>
  );

  return (
    <>
      {mobile ? (
        <>
          {trigger}
          <Drawer
            placement="bottom"
            title={`${displayName} · ${companyName}`}
            open={open}
            height="auto"
            className={styles.mobileSheet}
            onClose={() => openMenu(false)}
          >
            {content}
          </Drawer>
        </>
      ) : (
        <Popover
          arrow={false}
          trigger="click"
          placement={compact ? 'bottomRight' : 'topLeft'}
          open={open}
          onOpenChange={openMenu}
          content={content}
          classNames={{ root: styles.popover }}
        >
          {trigger}
        </Popover>
      )}
      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
      />
    </>
  );
}

export function ChangePasswordModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordForm] = Form.useForm<PasswordFields>();
  const savePassword = async (values: PasswordFields) => {
    if (savingPassword) return;
    setSavingPassword(true);
    try {
      const response = await changePassword(values);
      if (response.code !== 0) {
        message.error(response.message || '密码修改失败');
        return;
      }
      passwordForm.resetFields();
      await logout().catch(() => undefined);
      window.location.replace('/login');
    } catch {
      // The global request handler displays the server error.
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <Modal
      title="更改密码"
      open={open}
      confirmLoading={savingPassword}
      onCancel={() => !savingPassword && onClose()}
      onOk={() => passwordForm.submit()}
      okText="保存新密码"
      cancelText="取消"
      destroyOnHidden
    >
      <Form
        form={passwordForm}
        layout="vertical"
        preserve={false}
        onFinish={savePassword}
      >
        <Form.Item
          name="currentPassword"
          label="当前密码"
          rules={[{ required: true, message: '请输入当前密码' }]}
        >
          <Input.Password autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="新密码"
          extra={PASSWORD_REQUIREMENT}
          rules={[{ validator: validatePassword }]}
        >
          <Input.Password autoComplete="new-password" maxLength={72} />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="确认新密码"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: '请再次输入新密码' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                return !value || value === getFieldValue('newPassword')
                  ? Promise.resolve()
                  : Promise.reject(new Error('两次输入的新密码不一致'));
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" maxLength={72} />
        </Form.Item>
        <span className={styles.hint}>更改后请使用新密码重新登录。</span>
      </Form>
    </Modal>
  );
}
