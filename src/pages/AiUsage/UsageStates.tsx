import { ReloadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useId } from 'react';
import './states.less';

function Rows({ count = 4 }: { count?: number }) {
  return (
    <div className="placeholder-rows">
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}

function TrendPlaceholder() {
  const id = useId();
  return (
    <div className="placeholder-curve">
      <svg viewBox="0 0 480 160" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#dfebff" />
            <stop offset="1" stopColor="#f5f9ff" />
          </linearGradient>
        </defs>
        <path
          d="M0 100 C60 100 71 57 135 71 S200 103 267 70 S335 31 391 53 S447 44 480 24 V160 H0Z"
          fill={`url(#${id})`}
        />
      </svg>
    </div>
  );
}

type Shape = 'trend' | 'ring' | 'bars' | 'list' | 'records';
function Panel({ name, shape }: { name: string; shape: Shape }) {
  return (
    <section className={'usage-box placeholder-panel placeholder-' + shape}>
      <h3>{name}</h3>
      {shape === 'ring' ? (
        <div className="placeholder-breakdown">
          <i />
          <Rows />
        </div>
      ) : shape === 'bars' ? (
        <div className="placeholder-bars-chart">
          {[48, 66, 54, 75, 63, 85, 72].map((n) => (
            <i key={n} style={{ height: n + '%' }} />
          ))}
        </div>
      ) : shape === 'trend' ? (
        <TrendPlaceholder />
      ) : (
        <Rows count={shape === 'records' ? 9 : 5} />
      )}
    </section>
  );
}
function Summary({ labels }: { labels: string[] }) {
  return (
    <div className="placeholder-summary">
      {labels.map((label) => (
        <div key={label} className="usage-box">
          <i />
          <div>
            {label}
            <i />
          </div>
        </div>
      ))}
    </div>
  );
}

export function UsageLoading({
  tab,
  organization,
}: {
  tab: number | 'budget';
  organization?: string;
}) {
  return (
    <div className="usage-loading" role="status" aria-label="正在加载用量数据">
      <div className="usage-placeholder" aria-hidden="true">
        {tab === 'budget' && (
          <>
            <Summary
              labels={['本月参考费用', 'Token 用量', '模型请求', '缓存节省']}
            />
            <div className="budget-panels">
              <Panel name="本月预算" shape="ring" />
              <Panel name="每日费用趋势" shape="trend" />
            </div>
          </>
        )}
        {tab === 0 && (
          <>
            <Summary
              labels={['总消耗', '参考费用', '缓存命中率', '请求成功率']}
            />
            <div className="usage-overview">
              <Panel name="Token 用量趋势" shape="trend" />
              <Panel name="功能占比" shape="ring" />
            </div>
            <div className="overview-health">
              <Panel name="请求耗时" shape="trend" />
              <Panel name="异常原因" shape="ring" />
            </div>
            <div className="overview-spend">
              <Panel name="缓存节省费用" shape="bars" />
              <Panel
                name={organization || '请求成功率'}
                shape={organization ? 'list' : 'trend'}
              />
            </div>
          </>
        )}
        {tab === 1 && (
          <>
            <Panel name="各功能消耗" shape="list" />
            <div className="usage-split">
              <Panel name="参考费用趋势" shape="trend" />
              <Panel name="模型用量" shape="list" />
            </div>
          </>
        )}
        {tab === 2 && (
          <>
            <Summary
              labels={['输入命中率', '命中 Token', '节省费用', '费用节省率']}
            />
            <div className="usage-split">
              <Panel name="输入命中率趋势" shape="trend" />
              <Panel name="节省费用趋势" shape="bars" />
            </div>
            <Panel name="输入与输出构成" shape="trend" />
          </>
        )}
        {tab === 3 && <Panel name="调用记录" shape="records" />}
        {tab === 4 && (
          <>
            <Summary
              labels={['请求成功率', 'P95 耗时', 'P50 耗时', '失败请求']}
            />
            <div className="usage-split">
              <Panel name="异常原因" shape="ring" />
              <Panel name="请求成功率" shape="trend" />
            </div>
            <Panel name="请求耗时" shape="trend" />
          </>
        )}
      </div>
    </div>
  );
}

function UnavailableIcon() {
  return (
    <svg
      className="usage-unavailable-art"
      viewBox="0 0 224 154"
      aria-hidden="true"
      fill="none"
    >
      <ellipse cx="112" cy="134" rx="79" ry="7" fill="#eaf1ff" />
      <circle cx="111" cy="77" r="66" fill="#edf4ff" />
      <circle cx="111" cy="77" r="58" stroke="#d4e4ff" strokeDasharray="3 5" />
      <g strokeLinecap="round" strokeWidth="2.6">
        <path stroke="#a0c5ff" d="M31 65h10m-5-5v10m142-41h9m-4.5-4.5v9" />
        <path stroke="#79dfce" d="M45 115h6m-3-3v6m136-40h8m-4-4v8" />
      </g>
      <circle cx="60" cy="28" r="3" fill="#c4dcff" />
      <rect
        x="73"
        y="25"
        width="85"
        height="96"
        rx="12"
        transform="rotate(11 115 73)"
        fill="#a9cdff"
      />
      <rect x="68" y="30" width="86" height="99" rx="12" fill="#dceaff" />
      <rect
        x="66"
        y="27"
        width="86"
        height="98"
        rx="12"
        stroke="#bdd7ff"
        strokeWidth="1.5"
        fill="#fff"
      />
      <path
        stroke="#adcbfa"
        strokeWidth="5"
        strokeLinecap="round"
        d="M81 44h34"
      />
      <path
        stroke="#e2edff"
        strokeWidth="4"
        strokeLinecap="round"
        d="M81 55h51M81 110h54"
      />
      <rect x="81" y="82" width="11" height="19" rx="3" fill="#91bfff" />
      <rect x="100" y="70" width="11" height="31" rx="3" fill="#4487ff" />
      <rect x="119" y="77" width="11" height="24" rx="3" fill="#76dcca" />
      <circle
        cx="150"
        cy="106"
        r="23"
        fill="#ffad4a"
        stroke="white"
        strokeWidth="4"
      />
      <path
        d="M150 95v12"
        stroke="white"
        strokeWidth="4.5"
        strokeLinecap="round"
      />
      <circle cx="150" cy="115" r="2.5" fill="white" />
    </svg>
  );
}

export function UsageError({ retry }: { retry: () => void }) {
  return (
    <section className="usage-box usage-unavailable">
      <UnavailableIcon />
      <div role="alert">
        <h2>暂时无法加载用量数据</h2>
        <p>
          请检查网络连接或稍后重试。<span>当前筛选条件已保留。</span>
        </p>
      </div>
      <Button type="primary" icon={<ReloadOutlined />} onClick={retry}>
        重新加载
      </Button>
    </section>
  );
}
