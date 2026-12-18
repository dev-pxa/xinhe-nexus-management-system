import { RightOutlined } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { useMemo, useState } from 'react';
import {
  blue,
  gradient,
  mint,
  purple,
  tooltip,
  UsageChart,
} from './UsageChart';
import { fmt, Metric, pct, short } from './metrics';
export { Trend } from './Trend';

export function Stats({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <div className="usage-stats">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
export function Rank({
  items,
  value,
  format,
  onPick,
  info,
  percent = false,
  selected,
  compact = false,
}: {
  items: Metric[];
  value: (m: Metric) => number;
  format: (m: Metric) => string;
  onPick: (r: Metric) => void;
  info?: (m: Metric) => string;
  percent?: boolean;
  selected?: Metric['id'];
  compact?: boolean;
}) {
  const rows = [...items].sort((a, b) => value(b) - value(a));
  const limit = compact ? 5 : 8;
  const [all, expand] = useState(false);
  const visible = all ? rows : rows.slice(0, limit);
  // One SVG spans every row. Native buttons keep the labels, keyboard and mobile hit areas.
  const option = {
    grid: { left: 0, right: 0, top: 0, bottom: 0 },
    xAxis: {
      type: 'value',
      show: false,
      min: 0,
      max: percent ? 100 : Math.max(0, ...rows.map(value)) || 1,
    },
    yAxis: {
      type: 'category',
      show: false,
      inverse: true,
      data: visible.map((_, i) => i),
    },
    series: [
      {
        type: 'bar',
        barWidth: compact ? 14 : 10,
        silent: true,
        showBackground: true,
        itemStyle: {
          borderRadius: compact ? 3 : 5,
          color: gradient('#1477ff', '#3896ff', true),
        },
        backgroundStyle: { color: '#eef3fb', borderRadius: compact ? 3 : 5 },
        data: visible.map(value),
      },
    ],
  };
  return (
    <div className={info ? 'usage-list' : 'usage-ranks'}>
      <div
        className={
          'ranking' + (compact ? ' compact' : info ? ' with-info' : '')
        }
      >
        <div className="rank-plot">
          <UsageChart option={option} />
        </div>
        {visible.map((r, i) => (
          <button
            type="button"
            key={r.id}
            aria-pressed={selected == null ? undefined : r.id === selected}
            onClick={() => onPick(r)}
          >
            <span className="rank-name">
              <em>{i + 1}</em>
              <span title={r.label}>{r.label}</span>
            </span>
            {compact ? (
              <Tooltip
                trigger={['focus', 'hover']}
                title={r.label + ' · ' + info?.(r)}
              >
                <b>{format(r)}</b>
              </Tooltip>
            ) : (
              <b>{format(r)}</b>
            )}
            {info && !compact && <small>{info(r)}</small>}
            {!compact && <RightOutlined />}
          </button>
        ))}
      </div>
      {rows.length > limit && (
        <button
          type="button"
          className="usage-link expand-ranking"
          aria-expanded={all}
          onClick={() => expand(!all)}
        >
          {all ? '收起排名' : '查看全部 ' + fmt(rows.length) + ' 项'}
        </button>
      )}
    </div>
  );
}

type Slice = { name: string; value: number; color: string; pick?: () => void };

// The total is a separate HTML layer. Keep the tooltip outside the entire ring.
function ringTipPosition(
  _point: unknown,
  _params: unknown,
  tip: HTMLElement,
  _rect: unknown,
  { contentSize: [width, height] }: { contentSize: number[] },
) {
  const ring = tip.parentElement!.getBoundingClientRect();
  const panel = tip
    .closest('.usage-overview .usage-box')
    ?.getBoundingClientRect();
  const gap = 8;
  if (panel && panel.right - ring.right >= width + gap && height <= ring.height)
    return [ring.width + gap, (ring.height - height) / 2];

  const left = panel
    ? panel.right - width
    : ring.left + (ring.width - width) / 2;
  const x = Math.max(
    gap,
    Math.min(left, document.documentElement.clientWidth - width - gap),
  );
  const y = ring.top >= height + gap ? -height - gap : ring.height + gap;
  return [x - ring.left, y];
}

const colors = [blue, purple, mint, '#86c5ff'];
const warm = [
  '#fa754c',
  '#ffb444',
  '#fa8998',
  '#a58afa',
  '#53a8ef',
  '#52c9bd',
  '#f19f74',
  '#9681d1',
  '#7a99cf',
  '#d573a8',
  '#71b4a5',
  '#d7b677',
];
export function Donut({
  items,
  title,
  count = false,
}: {
  items: Slice[];
  title: string;
  count?: boolean;
}) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const option = useMemo(
    () => ({
      tooltip: {
        ...tooltip,
        trigger: 'item',
        renderMode: 'html',
        confine: false,
        className: 'ring-tip',
        position: ringTipPosition,
        transitionDuration: 0,
        padding: [5, 5],
        textStyle: { ...tooltip.textStyle, lineHeight: 17 },
        extraCssText:
          'width:max-content;white-space:normal;overflow-wrap:anywhere;text-align:center;',
        formatter: ({ dataIndex }: { dataIndex: number }) => {
          const item = items[dataIndex];
          const content = document.createElement('div');
          const value = document.createElement('strong');
          value.textContent = fmt(item.value);
          const share = document.createElement('span');
          share.textContent = pct(item.value, total);
          content.append(item.name, value, share);
          return content;
        },
      },
      series: [
        {
          type: 'pie',
          radius: ['68%', '94%'],
          center: ['50%', '50%'],
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          selectedMode: false,
          itemStyle: { borderWidth: 0 },
          emphasis: { scaleSize: 4 },
          stillShowZeroSum: false,
          data: items.map((s, i) => ({
            id: String(i),
            name: s.name,
            value: s.value,
            cursor: s.pick ? 'pointer' : 'default',
            itemStyle: { color: gradient(s.color + 'bd', s.color) },
          })),
        },
      ],
    }),
    [items, total],
  );
  if (!total) return <div className="plot-empty">暂无可用数据</div>;
  return (
    <div className={'usage-ring' + (count ? ' issue-ring' : '')}>
      <div className="ring">
        <UsageChart
          label={title + ' ' + fmt(total)}
          option={option}
          onSlice={(i) => items[i]?.pick?.()}
        />
        <div className="ring-total">
          <small>{title}</small>
          <b title={fmt(total)}>{total >= 1e7 ? short(total) : fmt(total)}</b>
        </div>
      </div>
      <div className="ring-items">
        {count && (
          <div className="issue-labels">
            <span>异常原因</span>
            <span>次数</span>
          </div>
        )}
        {items.map((item, i) => (
          <button
            key={i}
            type="button"
            disabled={!item.pick}
            onClick={item.pick}
          >
            <i style={{ background: item.color }} />
            <span>{item.name}</span>
            {!count && <small>{pct(item.value, total)}</small>}
            <b title={fmt(item.value)}>
              {item.value >= 1e8 ? short(item.value) : fmt(item.value)}
            </b>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Features({
  rows,
  onPick,
}: {
  rows: Metric[];
  onPick: (v: Metric) => void;
}) {
  const sorted = [...rows].sort((a, b) => b.tokens - a.tokens);
  const top = sorted.length > 4 ? 3 : 4;
  const items: Slice[] = sorted.slice(0, top).map((v, i) => ({
    name: v.label,
    value: v.tokens,
    color: colors[i],
    pick: () => onPick(v),
  }));
  if (sorted.length > 4)
    items.push({
      name: '其他功能',
      color: colors[3],
      value: sorted.slice(top).reduce((a, b) => a + b.tokens, 0),
    });
  return <Donut items={items} title="总消耗" />;
}

export function Composition({ total }: { total: Metric }) {
  return (
    <Donut
      title="Token"
      items={[
        { name: '输入', value: total.inputTokens ?? 0, color: blue },
        { name: '输出', value: total.outputTokens ?? 0, color: mint },
      ]}
    />
  );
}

export function Issues({
  rows,
  onPick,
}: {
  rows: Metric[];
  onPick: (v: Metric) => void;
}) {
  return (
    <Donut
      title="异常总数"
      count
      items={[...rows]
        .sort((a, b) => b.requests - a.requests)
        .map((m, i) => ({
          name: m.label,
          color: warm[i % warm.length],
          value: m.requests,
          pick: () => onPick(m),
        }))}
    />
  );
}
