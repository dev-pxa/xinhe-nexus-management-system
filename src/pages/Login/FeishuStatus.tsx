import logo from '@/assets/xinhe-logo.png';
import {
  ArrowRightOutlined,
  PauseOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import css from './FeishuStatus.less';

export default function FeishuStatus({
  problem,
  retry,
}: {
  problem: string | null;
  retry: () => void;
}) {
  return (
    <main className={css.stage}>
      <div className={css.content}>
        <div className={css.brand}>
          <img src={logo} alt="" />
          芯河智枢
        </div>
        <section className={css.panel} aria-labelledby="auth-status-title">
          <div
            className={css.art}
            data-paused={Boolean(problem)}
            aria-hidden="true"
          >
            <div className={css.orbit}>
              <i />
            </div>
            <div className={css.innerOrbit} />
            <div className={css.core}>
              <img src={logo} alt="" />
            </div>
            {problem && (
              <span className={css.pause}>
                <PauseOutlined />
              </span>
            )}
          </div>
          <div className={css.copy} role={problem ? 'alert' : 'status'}>
            <div className={css.source}>
              飞书工作台 <ArrowRightOutlined /> 芯河 Nexus
            </div>
            <h1 id="auth-status-title">
              {problem ? '登录暂未完成' : '正在验证飞书身份'}
            </h1>
            <p>{problem || '验证完成后，将自动继续前往你打开的页面。'}</p>
            {problem && (
              <button className={css.retry} onClick={retry}>
                <ReloadOutlined /> 重新验证
              </button>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
