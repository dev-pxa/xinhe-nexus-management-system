import { BarChart, LineChart, PieChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  MarkLineComponent,
  MarkPointComponent,
  TooltipComponent,
} from 'echarts/components';
import {
  graphic,
  init,
  use,
  type EChartsCoreOption,
  type EChartsType,
} from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';

use([
  SVGRenderer,
  GridComponent,
  TooltipComponent,
  LineChart,
  BarChart,
  PieChart,
  MarkLineComponent,
  MarkPointComponent,
  DataZoomComponent,
]);

export const blue = '#1579ff';
export const mint = '#15dcad';
export const purple = '#9c6aff';
export const gradient = (from: string, to: string, horizontal = false) =>
  new graphic.LinearGradient(0, 0, horizontal ? 1 : 0, horizontal ? 0 : 1, [
    { offset: 0, color: from },
    { offset: 1, color: to },
  ]);
export const tooltip = {
  confine: true,
  renderMode: 'richText',
  backgroundColor: '#fff',
  borderColor: '#e0e9f7',
  borderWidth: 1,
  padding: [10, 12],
  textStyle: { color: '#203959', fontSize: 12, lineHeight: 21 },
  shadowBlur: 16,
  shadowColor: 'rgba(21,52,108,.12)',
  shadowOffsetY: 4,
};

type Props = {
  option: EChartsCoreOption;
  label?: string;
  onSlice?: (index: number) => void;
  onPoint?: (index: number) => void;
};

export function UsageChart({ option, label, onSlice, onPoint }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const instance = useRef<EChartsType>();
  const events = useRef({ onSlice, onPoint });
  events.current = { onSlice, onPoint };
  useEffect(() => {
    const node = host.current!;
    const chart = init(node, undefined, { renderer: 'svg' });
    instance.current = chart;
    chart.on('click', (event) => {
      if (event.seriesType === 'pie') events.current.onSlice?.(event.dataIndex);
    });
    chart.getZr().on('click', (event) => {
      if (!events.current.onPoint) return;
      const pos = [event.offsetX, event.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, pos)) return;
      const i = chart.convertFromPixel({ xAxisIndex: 0 }, event.offsetX);
      if (typeof i === 'number') events.current.onPoint(Math.round(i));
    });
    const resize = new ResizeObserver(() => {
      if (
        node.clientWidth &&
        node.clientHeight &&
        (chart.getWidth() !== node.clientWidth ||
          chart.getHeight() !== node.clientHeight)
      )
        chart.resize();
    });
    resize.observe(node);
    return () => {
      resize.disconnect();
      chart.dispose();
      instance.current = undefined;
    };
  }, []);
  useEffect(() => {
    instance.current?.setOption(
      {
        animation: false,
        textStyle: {
          fontFamily: 'Inter, -apple-system, "PingFang SC", sans-serif',
        },
        ...option,
      },
      { notMerge: true },
    );
  }, [option]);
  return (
    <div
      ref={host}
      className="usage-chart"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={!label}
    />
  );
}
