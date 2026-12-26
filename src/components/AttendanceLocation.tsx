import { previewRange, type Point } from '@/services/attendanceRange';
import { Tag } from 'antd';
import { useEffect, useState } from 'react';
type Result = ManagementAPI.RangeResult;

export const locationOptions = [
  { label: '全部地点', value: '' },
  { label: '有外勤', value: 'OUTSIDE' },
  { label: '无外勤', value: 'INSIDE' },
  { label: '含未判定', value: 'UNKNOWN' },
];
export function dayLocation(row: ManagementAPI.AttendanceSummary) {
  const {
    punchCount: n,
    outsideCount: out = 0,
    unknownCount: unknown = n,
  } = row;
  if (!n) return '—';
  if (out) return <Tag color="orange">外勤 {out} 次</Tag>;
  return unknown ? (
    <Tag>{unknown === n ? '未判定' : '部分未判定'}</Tag>
  ) : (
    <Tag color="green">范围内</Tag>
  );
}
export const locationColumn = {
  title: '地点',
  key: 'location',
  render: (_: unknown, row: ManagementAPI.AttendanceSummary) =>
    dayLocation(row),
};
export function locationLabel(r?: Result) {
  switch (r?.rangeStatus) {
    case 'INSIDE':
      return '正常';
    case 'OUTSIDE':
      return '外勤';
    default:
      return '未判定';
  }
}
export function LocationResult({
  result,
  accuracy,
}: {
  result: Result;
  accuracy?: number;
}) {
  const out = result.rangeStatus === 'OUTSIDE';
  const distance = result.distanceM;
  const radius = result.radiusM;
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <Tag
        color={
          out ? 'orange' : result.rangeStatus === 'INSIDE' ? 'green' : 'default'
        }
      >
        {locationLabel(result)}
      </Tag>
      {result.siteName}
      {distance != null && radius != null && (
        <div>
          距中心 {Math.round(distance)} 米 · 半径 {radius} 米
          {out ? ' · 超出 ' + Math.ceil(distance - radius) + ' 米' : ''}
        </div>
      )}
      {!!accuracy && <small>定位精度约 {Math.ceil(accuracy)} 米</small>}
    </div>
  );
}
export function punchLocation(row: ManagementAPI.AttendancePunch) {
  return (
    <>
      <LocationResult result={row} accuracy={row.locationAccuracy} />
      {row.latitude != null && row.longitude != null && (
        <a
          target="_blank"
          rel="noreferrer"
          href={
            'https://www.openstreetmap.org/?mlat=' +
            row.latitude +
            '&mlon=' +
            row.longitude +
            '#map=17/' +
            row.latitude +
            '/' +
            row.longitude
          }
        >
          查看地图
        </a>
      )}
    </>
  );
}
export function CorrectionPreview({
  point,
  time,
}: {
  point: Point;
  time?: string;
}) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState(false);
  useEffect(() => {
    setResult(undefined);
    setError(false);
    if (!time) return;
    let active = true;
    const timer = setTimeout(() => {
      void previewRange(point, time)
        .then((r) => {
          if (active) setResult(r.data);
        })
        .catch(() => {
          if (active) setError(true);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [time, point.latitude, point.longitude]);
  if (!time) return null;
  return (
    <div>
      补卡申报 ·{' '}
      {error ? (
        '暂时无法预判，以审批后记录为准'
      ) : result ? (
        <LocationResult result={result} />
      ) : (
        '正在核对当时的打卡范围…'
      )}
    </div>
  );
}
