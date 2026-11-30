import logo from '@/assets/xinhe-logo.png';
import type { CompanyChoice } from '@/services/feishu';
import {
  ArrowRightOutlined,
  ExclamationCircleFilled,
  LockOutlined,
  ReloadOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Button, Form, Input } from 'antd';
import { useState } from 'react';
import css from './BindingCard.less';
import styles from './index.less';

type Credentials = { identifier: string; password: string };
type Props = {
  name: string;
  accounts?: CompanyChoice[];
  busy: boolean;
  error: string | null;
  retry: () => void;
  verify: (values: Credentials) => Promise<void>;
  bind: (accountId: number) => Promise<void>;
  back: () => void;
};

export default function BindingCard({
  name,
  accounts,
  busy,
  error,
  retry,
  verify,
  bind,
  back,
}: Props) {
  const [choice, setChoice] = useState<number>();
  const selected = choice ?? accounts?.[0]?.accountId;
  return (
    <main className={styles.loginCard}>
      <aside className={styles.brandPanel}>
        <div className={styles.brand}>
          <img width="36" height="36" src={logo} alt="" />
          芯河 Nexus
        </div>
        <div className={styles.brandArtwork} aria-hidden="true">
          <div className={styles.artOrbit} />
          <div className={styles.artRing} />
          <span className={css.person}>
            <UserOutlined />
          </span>
          <span className={css.logo}>
            <img src={logo} alt="" width="69" height="69" />
          </span>
        </div>
        <div className={css.identity}>
          <span aria-hidden="true">
            {Array.from(name.trim()).pop() || <UserOutlined />}
          </span>
          <div>
            <small>当前飞书身份</small>
            <strong>{name}</strong>
          </div>
        </div>
      </aside>
      <section
        className={styles.loginFormPanel}
        aria-labelledby="binding-title"
      >
        <header className={css.heading}>
          <h1 id="binding-title">
            {accounts ? '确认绑定账号' : '绑定芯河账号'}
          </h1>
          <p>
            {accounts
              ? '选择要与飞书身份「' + name + '」绑定的芯河账号。'
              : '首次使用，请验证已有的芯河账号。'}
          </p>
        </header>
        {error && (
          <div className={css.notice}>
            <div className={css.noticeMessage} role="alert">
              <ExclamationCircleFilled
                className={css.noticeIcon}
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
            <button type="button" className={css.noticeRetry} onClick={retry}>
              <span>
                <ReloadOutlined aria-hidden="true" />
                重新验证
              </span>
            </button>
          </div>
        )}
        {accounts ? (
          <>
            <fieldset
              className={css.choices}
              aria-label="选择芯河账号"
              disabled={busy}
            >
              {accounts.map((account) => (
                <label
                  key={account.accountId}
                  className={css.option}
                  data-selected={selected === account.accountId}
                >
                  <span>
                    <strong>{account.name}</strong>
                    <small>{account.companyName || '平台管理'}</small>
                  </span>
                  <input
                    type="radio"
                    name="binding-account"
                    checked={selected === account.accountId}
                    onChange={() => setChoice(account.accountId)}
                  />
                </label>
              ))}
            </fieldset>
            <Button
              type="primary"
              className={styles.loginSubmit}
              loading={busy}
              disabled={selected === undefined}
              onClick={() => {
                if (selected !== undefined) void bind(selected);
              }}
            >
              确认绑定
            </Button>
            <Button
              type="link"
              className={css.back}
              disabled={busy}
              onClick={() => {
                setChoice(undefined);
                back();
              }}
            >
              返回验证账号
            </Button>
          </>
        ) : (
          <Form<Credentials>
            layout="vertical"
            size="large"
            requiredMark={false}
            onFinish={verify}
          >
            <Form.Item
              name="identifier"
              label="手机号或账号"
              rules={[
                {
                  required: true,
                  whitespace: true,
                  message: '请输入手机号或账号',
                },
              ]}
            >
              <Input
                autoComplete="username"
                placeholder="输入手机号或账号"
                prefix={<UserOutlined />}
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
            >
              <Input.Password
                autoComplete="current-password"
                placeholder="输入芯河账号密码"
                prefix={<LockOutlined />}
              />
            </Form.Item>
            <Button
              htmlType="submit"
              type="primary"
              loading={busy}
              className={styles.loginSubmit}
            >
              验证芯河账号 <ArrowRightOutlined />
            </Button>
          </Form>
        )}
      </section>
    </main>
  );
}
