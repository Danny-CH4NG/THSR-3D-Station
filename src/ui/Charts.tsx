/**
 * Time-series charts (SVG): passenger flows per 5-minute bin and the number of
 * passengers inside the station. One y-axis per chart; hover crosshair with
 * tooltip; legend plus direct end labels.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { formatClock } from '../sim/time';

interface SeriesDef {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const INK2 = '#9c9c9c';
const GRID = '#303030';
const AXIS = '#474747';

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 400, h: 140 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

const niceMax = (v: number) => {
  if (v <= 5) return 5;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
};

function LineChart({ series, start, bin, unit, area }: { series: SeriesDef[]; start: number; bin: number; unit: string; area?: boolean }) {
  const { ref, w, h } = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(0, ...series.map((s) => s.values.length));
  const pad = { l: 38, r: series.length > 1 ? 58 : 14, t: 8, b: 20 };
  const iw = Math.max(10, w - pad.l - pad.r);
  const ih = Math.max(10, h - pad.t - pad.b);
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)));
  const x = (i: number) => pad.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  const xTicks = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) if ((start + i * bin) % 1800 === 0) out.push(i);
    return out;
  }, [n, start, bin]);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    if (n === 0) return;
    const i = Math.round(((px - pad.l) / iw) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  // Direct end labels, nudged apart vertically.
  const ends = series
    .map((s) => ({ s, yv: y(s.values[s.values.length - 1] ?? 0) }))
    .sort((a, b) => a.yv - b.yv);
  for (let i = 1; i < ends.length; i++) if (ends[i].yv - ends[i - 1].yv < 12) ends[i].yv = ends[i - 1].yv + 12;

  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      <svg width={w} height={h} onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={series.map((s) => s.label).join('、')}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={pad.l + iw} y1={y(v)} y2={y(v)} stroke={v === 0 ? AXIS : GRID} strokeWidth={1} />
            <text x={pad.l - 6} y={y(v)} fill={INK2} fontSize={10} textAnchor="end" dominantBaseline="middle" className="num">
              {Math.round(v)}
            </text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={x(i)} y={h - 5} fill={INK2} fontSize={10} textAnchor="middle" className="num">
            {formatClock(start + i * bin, false)}
          </text>
        ))}
        {series.map((s) => {
          if (s.values.length === 0) return null;
          const d = s.values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
          return (
            <g key={s.key}>
              {area && <path d={`${d}L${x(s.values.length - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={s.color} opacity={0.18} />}
              <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
        {series.length > 1 &&
          ends.map(({ s, yv }) => (
            <text key={s.key} x={pad.l + iw + 6} y={yv} fill={INK2} fontSize={10} dominantBaseline="middle">
              {s.label}
            </text>
          ))}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + ih} stroke={INK2} strokeDasharray="3 3" />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(s.values[hover] ?? 0)} r={4} fill={s.color} stroke="#121a23" strokeWidth={2} />
            ))}
          </g>
        )}
        <rect x={pad.l} y={pad.t} width={iw} height={ih} fill="transparent" />
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: Math.min(x(hover) + 10, w - 150), top: 4 }}>
          <div className="num" style={{ color: 'var(--text-2)', marginBottom: 3 }}>
            {formatClock(start + hover * bin, false)}–{formatClock(start + (hover + 1) * bin, false)}
          </div>
          {series.map((s) => (
            <div key={s.key}>
              <i className="swatch" style={{ background: s.color }} />
              {s.label} <b className="num">{Math.round(s.values[hover] ?? 0)}</b> {unit}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FlowChart() {
  const s = useApp((st) => st.metrics?.series);
  const series: SeriesDef[] = s
    ? [
        { key: 'in', label: '進站刷票', color: '#338ced', values: s.tapIn },
        { key: 'out', label: '出站刷票', color: '#e76624', values: s.tapOut },
        { key: 'board', label: '上車', color: '#00a888', values: s.boarded },
        { key: 'alight', label: '下車', color: '#d28e05', values: s.alighted },
      ]
    : [];
  return (
    <section className="panel chart-panel" aria-label="旅客流量">
      <h3 style={{ margin: '0 0 4px' }}>
        旅客流量<span className="sub">人次 / 5 分鐘・近 2 小時（最後一格進行中）</span>
      </h3>
      <div className="legend" style={{ marginBottom: 2 }}>
        {series.map((x) => (
          <span key={x.key}>
            <i style={{ background: x.color }} />
            {x.label}
          </span>
        ))}
      </div>
      {s ? <LineChart series={series} start={s.start} bin={s.binSize} unit="人次" /> : <div className="empty">等待資料…</div>}
    </section>
  );
}

export function InStationChart() {
  const s = useApp((st) => st.metrics?.series);
  return (
    <section className="panel chart-panel" aria-label="站內人數" style={{ height: 140 }}>
      <h3 style={{ margin: '0 0 4px' }}>
        站內人數<span className="sub">每 5 分鐘尖峰值</span>
      </h3>
      {s ? (
        <LineChart series={[{ key: 'inStation', label: '站內人數', color: '#338ced', values: s.inStation }]} start={s.start} bin={s.binSize} unit="人" area />
      ) : (
        <div className="empty">等待資料…</div>
      )}
    </section>
  );
}
