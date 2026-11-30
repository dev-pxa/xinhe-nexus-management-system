import {
  CompanyChoice,
  feishuRequest,
  enterFeishuPage,
  resumeCompany,
  retryFeishu,
} from '@/services/feishu';
import { Alert, Button, Form, Input, Space, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { CompanyPicker } from './CompanyPicker';
import styles from './index.less';

type Session =
  | { step: 'done'; user: API.UserInfo }
  | { step: 'company'; companies: CompanyChoice[] }
  | { step: 'bind'; name: string };

export default function FeishuLogin() {
  const params = new URLSearchParams(location.search);
  const flow = params.get('feishu');
  const [problem, setProblem] = useState(params.get('feishuError'));
  const [session, setSession] = useState<Session>();
  const [verified, setVerified] = useState<CompanyChoice[]>();
  const [working, setWorking] = useState(false);
  const [selecting, setSelecting] = useState<number>();
  const started = useRef(false);

  async function resolve(accountId?: number, companyId?: number | null) {
    const result = await feishuRequest<Session>('session', {
      flow,
      accountId,
      companyId,
    });
    if (result.step === 'done') {
      enterFeishuPage(result.user);
    } else if (result.step === 'company') {
      const previous = resumeCompany(result.companies);
      if (previous) await resolve(previous.accountId, previous.companyId);
      else setSession(result);
    } else setSession(result);
  }

  const run = async (action: () => Promise<void>) => {
    setWorking(true);
    setProblem(null);
    try {
      await action();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : '请求失败，请重试');
    } finally {
      setWorking(false);
      setSelecting(undefined);
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (params.has('feishuStart')) retryFeishu();
    else if (flow) void run(() => resolve());
  }, []);
  return (
    <div className={styles.loginPage}>
      <main className={styles.selectionCard}>
        {problem && (
          <Alert
            showIcon
            type="error"
            message={problem}
            action={
              <Button size="small" onClick={retryFeishu}>
                重新验证
              </Button>
            }
          />
        )}
        {session?.step === 'company' ? (
          <CompanyPicker
            companies={session.companies}
            selecting={selecting}
            choose={(id, company) => {
              setSelecting(id);
              void run(() => resolve(id, company));
            }}
            back={retryFeishu}
          />
        ) : session?.step === 'bind' ? (
          <>
            <h1>{verified ? '确认绑定账号' : '绑定芯河账号'}</h1>
            <p>当前飞书用户：{session.name}</p>
            {verified ? (
              <Space direction="vertical" style={{ width: '100%' }}>
                {verified.map((u) => (
                  <Button
                    block
                    key={u.accountId}
                    loading={working}
                    onClick={() =>
                      void run(async () => {
                        await feishuRequest('bind', {
                          flow,
                          accountId: u.accountId,
                        });
                        await resolve();
                      })
                    }
                  >
                    确认绑定 {u.name} · {u.companyName || '平台管理'}
                  </Button>
                ))}
                <Button type="link" onClick={() => setVerified(undefined)}>
                  返回验证账号
                </Button>
              </Space>
            ) : (
              <Form
                layout="vertical"
                onFinish={(values) =>
                  void run(async () => {
                    setVerified(
                      await feishuRequest<CompanyChoice[]>('verify', {
                        ...values,
                        flow,
                      }),
                    );
                  })
                }
              >
                <Form.Item
                  name="identifier"
                  label="手机号或账号"
                  rules={[{ required: true }]}
                >
                  <Input autoComplete="username" />
                </Form.Item>
                <Form.Item
                  name="password"
                  label="密码"
                  rules={[{ required: true }]}
                >
                  <Input.Password autoComplete="current-password" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={working}>
                  验证芯河账号
                </Button>
              </Form>
            )}
          </>
        ) : (
          !problem && (
            <Space>
              <Spin />
              正在验证飞书身份…
            </Space>
          )
        )}
      </main>
    </div>
  );
}
