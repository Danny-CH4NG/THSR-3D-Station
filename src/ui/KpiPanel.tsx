import { useApp } from '../state/store';
import { EXITS, GATES } from '../world/layout';
import { CATEGORY_COLORS } from '../render/People';

const fmt = (n: number) => Math.round(n).toLocaleString('zh-TW');

export function KpiPanel() {
  const m = useApp((s) => s.metrics);
  if (!m) return <section className="panel section empty">等待模擬資料…</section>;
  const inStation = m.zones.ground + m.zones.unpaid + m.zones.paid + m.zones.waiting + m.zones.platform + m.zones.vertical;
  const tot = m.totals;
  return (
    <section className="panel" aria-label="即時指標">
      <div className="section">
        <h3>
          站內旅客<span className="sub">即時</span>
        </h3>
        <div className="kpi-hero">
          <span className="v num">{fmt(inStation)}</span>
          <span className="u">人</span>
        </div>
        <div className="label-sm" style={{ marginTop: 4 }}>
          進站需求 {fmt(m.rates.entryPerHour)} 人/時・出站 {fmt(m.rates.exitPerHour)} 人/時・班距 {Math.round(m.rates.headway / 60)} 分
        </div>
      </div>
      <div className="section">
        <h3>
          累計<span className="sub">自模擬開始</span>
        </h3>
        <div className="kpi-grid">
          <div className="kpi">
            <div className="k">進站刷票</div>
            <div className="v num">
              {fmt(tot.tapIn)}
              <small>人次</small>
            </div>
          </div>
          <div className="kpi">
            <div className="k">出站刷票</div>
            <div className="v num">
              {fmt(tot.tapOut)}
              <small>人次</small>
            </div>
          </div>
          <div className="kpi">
            <div className="k">上車</div>
            <div className="v num">
              {fmt(tot.boarded)}
              <small>人</small>
            </div>
          </div>
          <div className="kpi">
            <div className="k">下車</div>
            <div className="v num">
              {fmt(tot.alighted)}
              <small>人</small>
            </div>
          </div>
          <div className="kpi">
            <div className="k">錯過列車（改搭下班）</div>
            <div className="v num">{fmt(tot.missed)}</div>
          </div>
          <div className="kpi">
            <div className="k">候車區座位</div>
            <div className="v num">
              {m.waitingArea.seated}
              <small>/ {m.waitingArea.seats}</small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Horizontal bar list (one measure, one axis). */
function Bars({ rows, max, color }: { rows: { name: string; title?: string; value: number; color?: string }[]; max: number; color: string }) {
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar-row" key={r.name}>
          <span className="name" title={r.title ?? r.name}>
            {r.color && <i className="swatch" style={{ background: r.color }} />}
            {r.name}
          </span>
          <div className="bar-track">
            <div className="bar-fill" style={{ width: `${max > 0 ? (r.value / max) * 100 : 0}%`, background: r.color ?? color }} />
          </div>
          <span className="val num">{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function ZonePanel() {
  const m = useApp((s) => s.metrics);
  if (!m) return null;
  const z = m.zones;
  const zones = [
    { name: '1F 地面/廣場', value: z.ground },
    { name: '2F 非付費區', value: z.unpaid },
    { name: '2F 付費區', value: z.paid },
    { name: '2F 候車區', value: z.waiting },
    { name: '3F 月台', value: z.platform },
    { name: '電扶梯/樓梯', value: z.vertical },
  ];
  const zmax = Math.max(1, ...zones.map((r) => r.value));

  const gateSides = ([-1, 1] as const).map((side) => {
    const ids = new Set(GATES.filter((g) => g.side === side).map((g) => g.id));
    const list = m.gates.filter((g) => ids.has(g.id));
    return {
      side,
      inCount: list.reduce((s, g) => s + g.inCount, 0),
      outCount: list.reduce((s, g) => s + g.outCount, 0),
      queue: list.reduce((s, g) => s + g.queue, 0),
    };
  });

  const exits = m.exits
    .map((e) => ({ name: e.id === 'T' ? '轉乘臺鐵/捷運' : `出口 ${e.id}`, title: EXITS.find((x) => x.id === e.id)?.label ?? e.id, value: e.inCount + e.outCount }))
    .sort((a, b) => b.value - a.value);
  const emax = Math.max(1, ...exits.map((e) => e.value));

  return (
    <section className="panel" aria-label="區域分布">
      <div className="section">
        <h3>
          區域人數<span className="sub">人</span>
        </h3>
        <Bars rows={zones} max={zmax} color="#338ced" />
      </div>
      <div className="section">
        <h3>
          驗票閘門<span className="sub">累計人次・排隊</span>
        </h3>
        <table className="board">
          <thead>
            <tr>
              <th>閘門組</th>
              <th>進站</th>
              <th>出站</th>
              <th>排隊</th>
            </tr>
          </thead>
          <tbody>
            {gateSides.map((g) => (
              <tr key={g.side}>
                <td>{g.side === -1 ? '南側' : '北側'}</td>
                <td className="num">{fmt(g.inCount)}</td>
                <td className="num">{fmt(g.outCount)}</td>
                <td className="num" style={{ color: g.queue > 25 ? 'var(--warn)' : undefined }}>
                  {g.queue}
                  {g.queue > 25 ? ' ▲' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="section">
        <h3>
          出入口使用<span className="sub">進＋出 人次</span>
        </h3>
        <Bars rows={exits} max={emax} color="#338ced" />
      </div>
      <div className="section">
        <h3>旅客顏色（資料著色模式）</h3>
        <div className="legend" style={{ flexDirection: 'column', gap: 4 }}>
          {['進站中（付費區外）', '進站中（付費區內）', '候車中', '出站中（付費區內）', '出站中（付費區外）'].map((l, i) => (
            <span key={l}>
              <i className="swatch" style={{ background: CATEGORY_COLORS[i], width: 10, height: 10 }} />
              {l}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
