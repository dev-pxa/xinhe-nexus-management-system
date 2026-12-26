import type { Point } from '@/services/attendanceRange';
import { Button } from 'antd';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';

export default function AttendanceMap({
  label,
  className,
  point,
  radius,
  onPick,
}: {
  label: string;
  className: string;
  point?: Point;
  radius?: number;
  onPick?: (p: Point) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>();
  const tiles = useRef<L.TileLayer>();
  const pick = useRef(onPick);
  pick.current = onPick;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = container.current!;
    const m = L.map(el, {
      scrollWheelZoom: false,
      dragging: !!pick.current,
      touchZoom: !!pick.current,
      doubleClickZoom: !!pick.current,
    });
    map.current = m;
    tiles.current = L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    )
      .on('tileerror', () => setFailed(true))
      .on('loading', () => setFailed(false))
      .addTo(m);
    m.on('click', (e) =>
      pick.current?.({
        latitude: e.latlng.lat,
        longitude: e.latlng.wrap().lng,
      }),
    );
    const resize = new ResizeObserver(() =>
      m.invalidateSize({ animate: false }),
    );
    resize.observe(el);
    return () => {
      resize.disconnect();
      tiles.current?.off();
      tiles.current = undefined;
      m.remove();
      map.current = undefined;
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!point) {
      if (m.getZoom() == null) m.setView([31, 112], 4);
      return;
    }
    const pos = L.latLng(point.latitude, point.longitude);
    if (radius)
      m.fitBounds(pos.toBounds(radius * 2), {
        padding: [14, 14],
        animate: false,
      });
    else m.setView(pos, 16, { animate: false });
    const ring = radius
      ? L.circle(pos, {
          radius,
          color: '#1766aa',
          fillOpacity: 0.18,
          weight: 2,
          interactive: false,
        }).addTo(m)
      : undefined;
    const marker = L.marker(pos, {
      draggable: !!pick.current,
      interactive: !!pick.current,
      keyboard: !!pick.current,
      icon: L.divIcon({
        className: 'range-centre',
        iconSize: [20, 20],
        html: '<div style="width:20px;height:20px;border-radius:50%;border:3px solid white;background:#1766aa;box-shadow:0 1px 6px #32567c"></div>',
      }),
    }).addTo(m);
    marker.on('dragend', () => {
      const p = marker.getLatLng().wrap();
      pick.current?.({ latitude: p.lat, longitude: p.lng });
    });
    return () => {
      marker.remove();
      ring?.remove();
    };
  }, [point?.latitude, point?.longitude, radius]);
  return (
    <>
      <div ref={container} aria-label={label} className={className} />
      {failed && (
        <div role="status">
          底图加载失败，已选坐标不受影响。
          <Button
            size="small"
            type="link"
            onClick={() => tiles.current?.redraw()}
          >
            重新加载地图
          </Button>
        </div>
      )}
    </>
  );
}
