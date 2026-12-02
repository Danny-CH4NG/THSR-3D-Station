/**
 * Live crowd controls: scale entering / alighting volumes, override the
 * service frequency and trigger one-off surges ("mass inflow", "mass arrival").
 */
import { useEffect, useState } from 'react';
import { simControls } from '../sim/client';
import { useApp } from '../state/store';
import { EXITS } from '../world/layout';

const TPH: { v: number | null; label: string }[] = [
  { v: null, label: '時刻表' },
  { v: 4, label: '4' },
  { v: 6, label: '6' },
  { v: 8, label: '8' },
  { v: 10, label: '10' },
  { v: 12, label: '12' },
];

function ScaleSlider({ label, value, onChange, hint }: { label: string; value: number; onChange: (v: number) => void; hint: string }) {
  // Local state while dragging; every change is sent to the worker (cheap).
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <label className="ctl-slider">
      <span className="label-sm">{label}</span>
      <input
        type="range"
        min={0}
        max={400}
        step={10}
        value={Math.round(v * 100)}
        onChange={(e) => {
          const n = Number(e.target.value) / 100;
          setV(n);
          onChange(n);
        }}
        aria-label={label}
      />
      <b className="num">{Math.round(v * 100)}%</b>
      <span className="label-sm hint-sm num">{hint}</span>
    </label>
  );
}

export function ScenarioPanel() {
  const tuning = useApp((s) => s.metrics?.tuning);
  const pending = useApp((s) => s.metrics?.pending);
  const rates = useApp((s) => s.metrics?.rates);
  const [surgeCount, setSurgeCount] = useState(600);
  const [surgeExit, setSurgeExit] = useState<string>('');
  const [surgeMin, setSurgeMin] = useState(10);

  const entry = tuning?.entryScale ?? 1;
  const alight = tuning?.alightScale ?? 1;
  const tph = tuning?.trainsPerHour ?? null;

  return (
    <section className="panel section scenario-panel" aria-label="旅客量控制">
      <h3>
        旅客量與班次<span className="sub">即時調整</span>
      </h3>
      <ScaleSlider label="進站旅客" value={entry} onChange={(n) => simControls.tune({ entryScale: n })} hint={rates ? `${rates.entryPerHour.toLocaleString()} 人/時` : ''} />
      <ScaleSlider label="下車旅客" value={alight} onChange={(n) => simControls.tune({ alightScale: n })} hint={rates ? `${rates.exitPerHour.toLocaleString()} 人/時` : ''} />
      <div className="view-row" style={{ marginTop: 4 }}>
        <span className="label-sm">每方向班次/時</span>
        <div className="seg" role="group" aria-label="每小時班次">
          {TPH.map((o) => (
            <button key={o.label} className={`btn ${tph === o.v ? 'active' : ''}`} aria-pressed={tph === o.v} onClick={() => simControls.tune({ trainsPerHour: o.v })}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="ctl-events">
        <div className="view-row">
          <span className="label-sm ctl-label">大量湧入</span>
          <select value={surgeCount} onChange={(e) => setSurgeCount(Number(e.target.value))} aria-label="湧入人數">
            {[200, 400, 600, 1000, 1500].map((n) => (
              <option key={n} value={n}>
                {n} 人
              </option>
            ))}
          </select>
          <select value={surgeMin} onChange={(e) => setSurgeMin(Number(e.target.value))} aria-label="湧入時間">
            {[5, 10, 20].map((n) => (
              <option key={n} value={n}>
                {n} 分內
              </option>
            ))}
          </select>
          <select value={surgeExit} onChange={(e) => setSurgeExit(e.target.value)} aria-label="湧入出入口">
            <option value="">各出入口</option>
            {EXITS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.id === 'T' ? '台鐵/捷運' : `出口 ${x.id}`}
              </option>
            ))}
          </select>
          <button className="btn primary" onClick={() => simControls.event({ kind: 'surgeIn', count: surgeCount, minutes: surgeMin, exitId: surgeExit || null })}>
            觸發
          </button>
        </div>
        <div className="view-row">
          <span className="label-sm ctl-label">大量到站</span>
          <span className="label-sm" style={{ flex: 1 }}>
            接下來 4 班滿載進站、大量下車
          </span>
          <button className="btn primary" onClick={() => simControls.event({ kind: 'surgeArrive', trains: 4 })}>
            觸發
          </button>
        </div>
        {pending && (pending.surgeIn > 0 || pending.heavyTrains > 0) && (
          <div className="label-sm num" role="status" style={{ color: 'var(--warn)' }}>
            {pending.surgeIn > 0 ? `湧入中：尚有 ${pending.surgeIn} 人陸續抵達` : ''}
            {pending.surgeIn > 0 && pending.heavyTrains > 0 ? '・' : ''}
            {pending.heavyTrains > 0 ? `尚有 ${pending.heavyTrains} 班滿載列車將到站` : ''}
          </div>
        )}
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => simControls.tune({ entryScale: 1, alightScale: 1, trainsPerHour: null })}>
          恢復預設
        </button>
      </div>
    </section>
  );
}
