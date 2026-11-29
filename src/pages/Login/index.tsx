import xinheLogo from '@/assets/xinhe-logo.png';
import {
  login,
  type LoginParams,
  type LoginSelection,
  selectLoginCompany,
} from '@/services/auth';
import { setAuthenticatedUser } from '@/services/authState';
import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BankOutlined,
  LoadingOutlined,
  LockOutlined,
  QuestionCircleOutlined,
  RightOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { history, useModel } from '@umijs/max';
import { Button, Checkbox, Form, Input, message, Popover } from 'antd';
import { useEffect, useRef, useState } from 'react';
import styles from './index.less';

function Brand() {
  return (
    <div className={styles.brand}>
      <img src={xinheLogo} alt="芯河智枢 Logo" width={44} height={44} />
      <span>芯河智枢</span>
    </div>
  );
}

export default function LoginPage() {
  const { setInitialState } = useModel('@@initialState');
  const [authenticating, setAuthenticating] = useState(false);
  const [selection, setSelection] = useState<LoginSelection>();
  const [selecting, setSelecting] = useState<number>();
  const selectionTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (selection) selectionTitle.current?.focus();
  }, [selection]);
  const finish = (user: API.UserInfo) => {
    setAuthenticatedUser(user);
    setInitialState({ currentUser: user });
    message.success('登录成功');
    history.replace('/dashboard');
  };

  const choose = async (accountId: number) => {
    if (!selection || selecting !== undefined) return;
    setSelecting(accountId);
    try {
      const response = await selectLoginCompany(selection.ticket, accountId);
      if (!response.data || response.code !== 0)
        throw new Error(response.message);
      finish(response.data);
    } catch (error: any) {
      message.error(
        error?.response?.data?.message || '登录选择已失效，请重新登录',
      );
      setSelection(undefined);
    } finally {
      setSelecting(undefined);
    }
  };

  const submitLogin = async (values: LoginParams) => {
    if (authenticating) return;
    setAuthenticating(true);
    try {
      const response = await login({
        identifier: values.identifier,
        password: values.password,
        remember: Boolean(values.remember),
      });
      if (response.code !== 0 || !response.data) {
        message.error(response.message || '登录失败');
        return;
      }
      if ('ticket' in response.data) setSelection(response.data);
      else finish(response.data);
    } catch (error: any) {
      message.error(error?.response?.data?.message || '登录失败，请稍后重试');
    } finally {
      setAuthenticating(false);
    }
  };

  return (
    <div className={styles.loginPage}>
      <main className={selection ? styles.selectionCard : styles.loginCard}>
        {selection ? (
          <section aria-labelledby="company-choice-title">
            <Brand />
            <header className={styles.selectionHeader}>
              <h1 id="company-choice-title" ref={selectionTitle} tabIndex={-1}>
                选择登录公司
              </h1>
              <p>
                该账号关联 {selection.companies.length}{' '}
                家公司，请选择本次进入的公司。
              </p>
            </header>
            <ul className={styles.companyList} aria-label="可登录公司">
              {selection.companies.map(({ accountId, companyName }) => (
                <li key={accountId}>
                  <button
                    type="button"
                    className={styles.companyOption}
                    onClick={() => void choose(accountId)}
                    aria-busy={selecting === accountId}
                    disabled={selecting !== undefined}
                  >
                    <span className={styles.companyIcon} aria-hidden="true">
                      {companyName ? <BankOutlined /> : <ApartmentOutlined />}
                    </span>
                    <span className={styles.companyName}>
                      {companyName || '平台管理'}
                    </span>
                    <span className={styles.companyAction} aria-hidden="true">
                      {selecting === accountId ? (
                        <LoadingOutlined />
                      ) : (
                        <RightOutlined />
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <footer className={styles.selectionFooter}>
              <Button
                type="text"
                icon={<ArrowLeftOutlined />}
                disabled={selecting !== undefined}
                onClick={() => setSelection(undefined)}
              >
                返回登录
              </Button>
            </footer>
          </section>
        ) : (
          <>
            <aside className={styles.brandPanel}>
              <Brand />
              <div className={styles.brandArtwork} aria-hidden="true">
                <div className={styles.artOrbit} />
                <div className={styles.artRing} />
                <div className={styles.logoPlate}>
                  <img src={xinheLogo} alt="" width={124} height={124} />
                </div>
              </div>
              <p>AI 一体化经营协同平台</p>
            </aside>
            <section
              className={styles.loginFormPanel}
              aria-labelledby="login-title"
            >
              <h1 id="login-title">登录</h1>
              <Form<LoginParams>
                layout="vertical"
                onFinish={submitLogin}
                requiredMark={false}
                size="large"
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
                    prefix={<UserOutlined />}
                    placeholder="手机号或账号"
                  />
                </Form.Item>
                <Form.Item
                  name="password"
                  label="密码"
                  rules={[{ required: true, message: '请输入密码' }]}
                >
                  <Input.Password
                    autoComplete="current-password"
                    prefix={<LockOutlined />}
                    placeholder="密码"
                  />
                </Form.Item>
                <div className={styles.rememberRow}>
                  <Form.Item name="remember" valuePropName="checked" noStyle>
                    <Checkbox>自动登录</Checkbox>
                  </Form.Item>
                  <Popover
                    trigger="click"
                    title="自动登录说明"
                    content={
                      <div style={{ maxWidth: 260 }}>
                        勾选后最长保留登录 30 天。未勾选时最长 12
                        小时，关闭浏览器通常需要重新登录。公用电脑建议取消勾选。
                      </div>
                    }
                  >
                    <Button
                      type="text"
                      size="small"
                      aria-label="查看自动登录说明"
                      icon={<QuestionCircleOutlined />}
                    />
                  </Popover>
                </div>
                <Button
                  type="primary"
                  htmlType="submit"
                  aria-label="登录"
                  loading={authenticating}
                  className={styles.loginSubmit}
                >
                  登录 <ArrowRightOutlined aria-hidden="true" />
                </Button>
              </Form>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
