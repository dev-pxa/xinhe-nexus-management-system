import { Button } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import {
  blue,
  gradient,
  mint,
  purple,
  tooltip,
  UsageChart,
} from './UsageChart';
import { cash, duration, Filter, fmt, Metric, pct, short } from './metrics';

const labels = {
  tokens: 'Token 用量',
  rate: '输入命中率',
  saving: '节省费用',
  fee: '参考费用',
  success: '请求成功率',
  latency: '请求耗时',
};
type Kind = keyof typeof labels;
type Line = {
  name: string;
  color: string;
  value: (m: Metric) => number | null;
};
function lines(kind: Kind, data: Metric[]): Line[] {
  switch (kind) {
    case 'tokens': {
      const parts: Line[] = [
        {
          name: '普通输入',
          color: mint,
          value: (m) => (m.cacheBase ?? 0) - (m.cached ?? 0),
        },
        { name: '缓存命中', color: purple, value: (m) => m.cached ?? 0 },
        { name: '输出', color: blue, value: (m) => m.outputTokens ?? 0 },
      ];
      if (data.some((m) => m.inputTokens > m.cacheBase))
        parts.push({
          name: '缓存未知的输入',
          color: '#91a6c9',
          value: (m) => (m.inputTokens ?? 0) - (m.cacheBase ?? 0),
        });
      return parts;
    }
    case 'latency':
      return [
        { name: 'P50（中位数）', color: blue, value: (m) => m.p50 ?? null },
        { name: 'P95（95 分位）', color: purple, value: (m) => m.p95 ?? null },
      ];
    case 'rate':
      return [
        {
          name: labels.rate,
          color: purple,
          value: (m) =>
            m.cacheBase > 0 ? (m.cached / m.cacheBase) * 100 : null,
        },
      ];
    case 'success':
      return [
        {
          name: labels.success,
          color: blue,
          value: (m) =>
            m.requests > 0 ? (m.successes / m.requests) * 100 : null,
        },
      ];
    case 'fee':
      return [{ name: labels.fee, color: blue, value: (m) => m.fee }];
    case 'saving':
      return [{ name: labels.saving, color: mint, value: (m) => m.savings }];
  }
}
const axisNumber = (n: number) =>
  Math.abs(n) >= 10000 ? short(n) : String(+n.toPrecision(4));
type Props = {
  data: Metric[];
  f: Filter;
  kind?: Kind;
  onDay?: (day: string) => void;
};
export function Trend({ data, f, kind = 'tokens', onDay }: Props) {
  const [selected, pick] = useState('');
  const [hidden, hide] = useState<string[]>([]);
  const hours = f.hourly && f.from === f.to;
  const parts = useMemo(() => lines(kind, data), [kind, data]);
  const { points, option, empty, reference } = useMemo(() => {
    const lookup = new Map(data.map((v) => [v.id, v]));
    const days = hours ? 24 : dayjs(f.to).diff(dayjs(f.from), 'day') + 1;
    const percent = kind === 'rate' || kind === 'success';
    const money = kind === 'saving' || kind === 'fee';
    const active = parts.filter((p) => !hidden.includes(p.name));
    const format = (v: number | null) =>
      v == null
        ? '—'
        : percent
        ? pct(v, 100)
        : money
        ? cash(v)
        : kind === 'latency'
        ? duration(v)
        : fmt(v);
    const points = Array.from({ length: days }, (_, index) => {
      const id = hours
        ? String(index).padStart(2, '0')
        : dayjs(f.from).add(index, 'day').format('YYYY-MM-DD');
      const label = hours ? id + '时' : id.slice(5).replace('-', '/');
      const m = lookup.get(id);
      const absent = !m?.requests;
      const missing =
        m &&
        kind === 'tokens' &&
        (m.missing === m.requests ||
          (m.inputTokens == null && m.outputTokens == null));
      const values = active.map((p) =>
        absent || missing ? null : p.value(m!),
      );
      const details = absent
        ? ['无请求']
        : missing
        ? ['用量待核对']
        : active.map((p, i) => p.name + '  ' + format(values[i]));
      if (m?.requests && kind === 'tokens' && !missing) {
        details.unshift(
          (m.missing ? '已知合计' : '合计') + '  ' + fmt(m.tokens),
        );
        if (m.missing) details.push(fmt(m.missing) + ' 次用量不完整');
      }
      if (m?.requests && kind === 'success')
        details.push('失败  ' + fmt(m.requests - m.successes) + ' 次');
      return { id, label, values, details };
    });
    const zoom = days >= 30;
    // An isolated day has no area to draw. Preserve gaps and show its composition.
    const stackedBars =
      kind === 'tokens' &&
      !points.some(
        (p, i) =>
          i > 0 && p.values[0] != null && points[i - 1].values[0] != null,
      );
    const validValues = points
      .map((p) => p.values[0])
      .filter((v): v is number => v != null);
    const mean =
      validValues.length < 2
        ? null
        : kind === 'fee'
        ? validValues.reduce((a, b) => a + b, 0) / validValues.length
        : kind === 'rate'
        ? (data.reduce((a, b) => a + (b.cached || 0), 0) * 100) /
          data.reduce((a, b) => a + (b.cacheBase || 0), 0)
        : null;
    const option = {
      grid: {
        top: 19,
        left: 0,
        right: 17,
        bottom: zoom ? 51 : 6,
        containLabel: true,
      },
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        renderMode: 'html',
        enterable: false,
        axisPointer: {
          type: kind === 'saving' || stackedBars ? 'shadow' : 'line',
          label: { show: false },
          lineStyle: { type: 'dashed', color: '#8a9ec0' },
          crossStyle: { color: '#bfcee4' },
        },
        formatter: (params: { dataIndex: number }[]) => {
          const point = points[params[0]?.dataIndex];
          if (!point) return '';
          // Only generated dates, numbers and fixed UI labels go into the HTML tooltip.
          const rows = (
            kind === 'tokens' ? [...point.details].reverse() : point.details
          ).map((detail) => {
            const [name, value] = detail.split('  ');
            const part = active.find((p) => p.name === name);
            const marker = part
              ? '<i style="background:' + part.color + '"></i>'
              : '';
            return (
              '<div class="' +
              (name.endsWith('合计') ? 'sum' : '') +
              '"><span>' +
              marker +
              name +
              '</span><b>' +
              (value || '') +
              '</b></div>'
            );
          });
          return (
            '<div class="chart-tip"><strong>' +
            (hours ? point.label : point.id) +
            '</strong>' +
            rows.join('') +
            '</div>'
          );
        },
      },
      xAxis: {
        type: 'category',
        data: points.map((p) => p.label),
        boundaryGap: stackedBars || kind === 'saving',
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#dde7f4' } },
        axisLabel: {
          hideOverlap: true,
          color: '#243452',
          fontSize: 11,
          margin: 12,
        },
      },
      yAxis: {
        type: 'value',
        min: percent ? 0 : undefined,
        max: percent ? 100 : undefined,
        splitNumber: 4,
        interval: percent ? 25 : undefined,
        minInterval: kind === 'tokens' ? 1 : undefined,
        splitLine: { lineStyle: { type: 'dashed', color: '#d2e0f6' } },
        axisLabel: {
          fontSize: 11,
          margin: 9,
          color: '#243452',
          hideOverlap: true,
          formatter: (v: number) =>
            percent
              ? axisNumber(v) + '%'
              : money
              ? '¥' + axisNumber(v)
              : kind === 'latency'
              ? fmt(v) + ' ms'
              : fmt(v),
        },
      },
      dataZoom: zoom
        ? [
            {
              type: 'inside',
              zoomOnMouseWheel: 'ctrl',
              moveOnMouseMove: false,
            },
            {
              type: 'slider',
              bottom: 2,
              height: 18,
              brushSelect: false,
              showDetail: false,
              borderColor: '#e6edf7',
              fillerColor: '#396dfa18',
              handleSize: 18,
            },
          ]
        : [],
      series: active.map((p, i) => {
        const vals = points.map((q) => q.values[i]);
        const valid = vals.filter((v): v is number => v != null);

        const line = {
          name: p.name,
          type: 'line',
          smooth: 0.28,
          smoothMonotone: 'x',
          stack: kind === 'tokens' ? 'tokens' : undefined,
          showSymbol: (kind !== 'tokens' && days <= 14) || valid.length < days,
          symbol: 'circle',
          symbolSize: days <= 14 ? 7 : 5,
          lineStyle: { width: 1.6, color: p.color },
          itemStyle: { color: '#fff', borderWidth: 1.8, borderColor: p.color },
          areaStyle: {
            opacity: 1,
            color: gradient(
              p.color + (kind === 'latency' ? '37' : '82'),
              p.color + '0b',
            ),
          },
          emphasis: { focus: 'none' },
          data: vals,
        };
        if (stackedBars)
          return {
            name: p.name,
            type: 'bar',
            stack: 'tokens',
            barMaxWidth: 36,
            data: vals,
            itemStyle: {
              color: p.color,
              borderRadius: i === active.length - 1 ? [5, 5, 0, 0] : 0,
            },
          };
        if (kind === 'saving')
          return {
            name: p.name,
            type: 'bar',
            barMaxWidth: 48,
            label: {
              show: days <= 7,
              position: 'top',
              color: '#10213e',
              fontWeight: 600,
              fontSize: 10,
              formatter: ({ value }: { value: number }) =>
                value == null ? '' : '¥' + Number(value.toPrecision(3)),
            },
            data: vals,
            itemStyle: {
              color: gradient('#6cefb3', '#baf5e9'),
              borderRadius: [6, 6, 0, 0],
            },
          };
        if (kind === 'success')
          return {
            ...line,
            markPoint: {
              silent: true,
              symbol: 'circle',
              symbolSize: 9,
              label: { show: false },
              itemStyle: {
                color: '#f28350',
                borderWidth: 2,
                borderColor: '#fff',
              },
              data: vals.flatMap((v, j) =>
                v != null && v < 100 ? [{ coord: [j, v] }] : [],
              ),
            },
          };
        if (mean != null) {
          return {
            ...line,
            markLine: {
              symbol: 'none',
              silent: true,
              lineStyle: { color: '#90a5c8', type: 'dashed' },
              label: { show: false },
              data: [{ yAxis: mean }],
            },
            markPoint:
              kind === 'fee'
                ? {
                    silent: true,
                    symbol: 'circle',
                    symbolSize: 9,
                    label: { show: false },
                    itemStyle: {
                      color: '#fff',
                      borderColor: blue,
                      borderWidth: 3,
                    },
                    data: [{ type: 'max' }],
                  }
                : undefined,
          };
        }
        return line;
      }),
    };
    return {
      points,
      option,
      reference:
        mean == null
          ? null
          : (kind === 'rate' ? '整体命中率 ' : '均值 ') + format(mean),
      empty: points.every((p) => p.values.every((v) => v == null)),
    };
  }, [parts, hidden, hours, kind, f.from, f.to, data]);
  const current = points.find((p) => p.id === selected);
  return (
    <div className="usage-trend" data-kind={kind}>
      <div className="usage-legend">
        {(kind === 'tokens' ? [...parts].reverse() : parts).map((p) => (
          <button
            type="button"
            key={p.name}
            disabled={parts.length === 1}
            aria-pressed={!hidden.includes(p.name)}
            onClick={() =>
              hide((prev) =>
                prev.includes(p.name)
                  ? prev.filter((n) => n !== p.name)
                  : parts.filter((x) => !prev.includes(x.name)).length === 1
                  ? []
                  : [...prev, p.name],
              )
            }
          >
            <i style={{ background: p.color }} />
            {p.name}
          </button>
        ))}
        {reference && <small className="usage-reference">{reference}</small>}
      </div>
      {empty ? (
        <div className="plot-empty">暂无可用数据</div>
      ) : (
        <div
          className="usage-plot"
          data-points={points.length}
          tabIndex={0}
          role="group"
          aria-label={labels[kind] + '，左右键查看数据'}
          onKeyDown={(event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
              return;
            event.preventDefault();
            const pos = points.findIndex((v) => v.id === selected);
            const next =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                ? points.length - 1
                : pos + (event.key === 'ArrowLeft' ? -1 : 1);
            pick(points[Math.max(0, Math.min(points.length - 1, next))].id);
          }}
        >
          <UsageChart
            label={labels[kind]}
            option={option}
            onPoint={(i) => points[i] && pick(points[i].id)}
          />
        </div>
      )}
      {current && (
        <div className="usage-row plot-info" aria-live="polite">
          <span>
            {current.label}　{current.details.join(' · ')}
          </span>
          {onDay && !hours && (
            <Button size="small" onClick={() => onDay(current.id)}>
              查看分时
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
