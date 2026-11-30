import {
  CompanyChoice,
  enterFeishuPage,
  feishuRequest,
  resumeCompany,
  retryFeishu,
} from '@/services/feishu';
import { startClientLogin } from '@/services/feishuClient';
import { Alert, Button } from 'antd';
import { useEffect, useRef, useState } from 'react';
import BindingCard from './BindingCard';
import { CompanyPicker } from './CompanyPicker';
import FeishuStatus from './FeishuStatus';
import styles from './index.less';

type Session =
  | { step: 'done'; user: API.UserInfo }
  | { step: 'company'; companies: CompanyChoice[] }
  | { step: 'bind'; name: string };

export default function FeishuLogin() {
  const params = new URLSearchParams(location.search);
  const flowRef = useRef(params.get('feishu'));
  const flow = flowRef.current;
  const [problem, setProblem] = useState(params.get('feishuError'));
  const [session, setSession] = useState<Session>();
  const [verified, setVerified] = useState<CompanyChoice[]>();
  const [working, setWorking] = useState(false);
  const [selecting, setSelecting] = useState<number>();
  const started = useRef(false);

  async function resolve(accountId?: number, companyId?: number | null) {
    const result = await feishuRequest<Session>('session', {
      flow: flowRef.current,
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
      const description = e instanceof Error ? e.message : '请求失败，请重试';
      if (/登录已失效|未保留本次登录凭证|授权已使用/.test(description)) {
        setSession(undefined);
        setVerified(undefined);
      }
      setProblem(description);
    } finally {
      setWorking(false);
      setSelecting(undefined);
    }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (params.has('feishuStart'))
      void run(async () => {
        const next = await startClientLogin();
        if (!next) return;
        flowRef.current = next;
        window.history.replaceState(
          window.history.state,
          '',
          '/login?feishu=' + encodeURIComponent(next),
        );
        await resolve();
      });
    else if (flow) void run(() => resolve());
  }, []);
  if (!session) return <FeishuStatus problem={problem} retry={retryFeishu} />;
  const problemAlert = problem && (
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
  );
  return (
    <div className={styles.loginPage}>
      {session.step === 'bind' ? (
        <BindingCard
          name={session.name}
          accounts={verified}
          busy={working}
          error={problem}
          retry={retryFeishu}
          verify={(values) =>
            run(async () => {
              const accounts = await feishuRequest<CompanyChoice[]>('verify', {
                ...values,
                flow,
              });
              if (!accounts.length)
                throw new Error('没有可绑定的芯河账号，请联系管理员');
              setVerified(accounts);
            })
          }
          bind={(accountId) =>
            run(async () => {
              await feishuRequest('bind', { flow, accountId });
              await resolve();
            })
          }
          back={() => {
            setVerified(undefined);
            setProblem(null);
          }}
        />
      ) : session.step === 'company' ? (
        <main className={styles.selectionCard}>
          {problemAlert}
          <CompanyPicker
            companies={session.companies}
            selecting={selecting}
            choose={(id, company) => {
              setSelecting(id);
              void run(() => resolve(id, company));
            }}
            back={retryFeishu}
          />
        </main>
      ) : null}
    </div>
  );
}
