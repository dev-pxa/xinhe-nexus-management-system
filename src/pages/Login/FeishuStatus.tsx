import logo from '@/assets/xinhe-logo.png';
import { ReloadOutlined } from '@ant-design/icons';
import css from './FeishuStatus.less';

export default function FeishuStatus({
  problem,
  retry,
}: {
  problem: string | null;
  retry: () => void;
}) {
  return (
    <main className={css.stage} data-paused={Boolean(problem)}>
      <header className={css.brand}>
        <img src={logo} alt="" /> 芯河 Nexus
      </header>
      <section className={css.content} aria-labelledby="auth-status-title">
        <div className={css.sculpture} aria-hidden="true">
          <div className={css.shadow} />
          <div className={css.wave}>
            <i />
            <i />
            <i />
          </div>
        </div>
        <div role={problem ? 'alert' : 'status'}>
          <h1 id="auth-status-title">
            {problem ? '登录暂未完成' : '正在验证飞书身份'}
          </h1>
          <p>{problem || '稍等片刻，验证后会自动打开原页面。'}</p>
        </div>
        {problem && (
          <button className={css.retry} onClick={retry}>
            <ReloadOutlined /> 重新验证
          </button>
        )}
      </section>
    </main>
  );
}
