import { SCENARIOS, scenarioById } from '../config/scenarios';
import { simControls } from '../sim/client';
import { formatClock, hm } from '../sim/time';
import { useApp } from '../state/store';
import { BRAND } from '../world/layout';

const SPEEDS = [1, 4, 8, 16, 30, 60];
const START_HOURS = [6.5, 7.5, 8, 9, 10, 12, 14, 16, 17, 18, 19, 20, 21, 22];

const hourLabel = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;

export function TopBar() {
  const t = useApp((s) => s.metrics?.t ?? null);
  const scenarioId = useApp((s) => s.scenario);
  const startTime = useApp((s) => s.startTime);
  const speed = useApp((s) => s.speed);
  const paused = useApp((s) => s.paused);
  const achieved = useApp((s) => s.metrics?.achievedSpeed ?? 0);
  const panelsOpen = useApp((s) => s.panelsOpen);
  const set = useApp((s) => s.set);
  const scenario = scenarioById(scenarioId);

  const startValue = startTime === null ? 'default' : String(startTime);
  const lagging = !paused && achieved > 0 && achieved < speed * 0.8;

  return (
    <header className="panel topbar">
      <div className="brand">
        <span className="name">{BRAND.stationName}</span>
        <span className="tag">{BRAND.subtitle}</span>
      </div>
      <div className="clock">
        <span className="time num" aria-label="模擬時間">
          {t === null ? '--:--:--' : formatClock(t)}
        </span>
        <span className="meta">
          模擬時間・{scenario.name}
          {scenario.surge ? `（${scenario.surge.label}）` : ''}
        </span>
      </div>
      <div className="toolbar grow">
        <label className="label-sm" htmlFor="scenario">
          情境
        </label>
        <select id="scenario" value={scenarioId} onChange={(e) => simControls.reset(e.target.value as typeof scenarioId)} title={scenario.description}>
          {SCENARIOS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <label className="label-sm" htmlFor="start">
          起始時刻
        </label>
        <select
          id="start"
          value={startValue}
          onChange={(e) => simControls.reset(scenarioId, e.target.value === 'default' ? undefined : Number(e.target.value))}
        >
          <option value="default">預設（{formatClock(scenario.defaultStart, false)}）</option>
          {START_HOURS.map((h) => (
            <option key={h} value={hm(Math.floor(h), h % 1 ? 30 : 0)}>
              {hourLabel(h)}
            </option>
          ))}
        </select>
        <button className="btn" onClick={() => simControls.reset(scenarioId, startTime ?? undefined)} title="重新開始模擬">
          ↺ 重新開始
        </button>
        <span className="spacer" />
        <button className={`btn ${paused ? 'active' : ''}`} onClick={() => simControls.pause(!paused)} aria-pressed={paused} style={{ minWidth: 70 }}>
          {paused ? '▶ 繼續' : '❚❚ 暫停'}
        </button>
        <div className="seg" role="group" aria-label="模擬倍速">
          {SPEEDS.map((v) => (
            <button key={v} className={`btn ${speed === v ? 'active' : ''}`} onClick={() => simControls.speed(v)} aria-pressed={speed === v}>
              {v}×
            </button>
          ))}
        </div>
        <span className="label-sm num" title="實際達成的模擬倍速" style={{ color: lagging ? 'var(--warn)' : undefined, minWidth: 64 }}>
          實際 {achieved.toFixed(1)}×
        </span>
        <button className="btn" onClick={() => set({ panelsOpen: !panelsOpen })} aria-pressed={!panelsOpen}>
          {panelsOpen ? '隱藏面板' : '顯示面板'}
        </button>
      </div>
    </header>
  );
}
