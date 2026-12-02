import { useApp } from '../state/store';
import { TRAIN_STATE_NAME, TrainState } from '../sim/protocol';
import { formatClock } from '../sim/time';
import { TRACKS, TRAIN } from '../world/layout';

const DIR_COLOR: Record<1 | -1, string> = { 1: '#338ced', [-1]: '#e76624' };
const DIR_SHORT: Record<1 | -1, string> = { 1: '北上', [-1]: '南下' };

/** Occupancy colour: one hue, darker = fuller (sequential). */
const loadColor = (r: number) => (r < 0.5 ? '#6aabf1' : r < 0.8 ? '#338ced' : r < 1 ? '#1b64be' : '#0e3d7e');

export function TrainPanel() {
  const trains = useApp((s) => s.metrics?.trains);
  const t = useApp((s) => s.metrics?.t ?? 0);
  const list = (trains ?? []).filter((tr) => tr.state !== TrainState.Departing || tr.eta > -60);
  return (
    <section className="panel section" aria-label="站內列車">
      <h3>
        站內列車<span className="sub">各車廂載客（每車定員 {TRAIN.capacityPerCar}）</span>
      </h3>
      {list.length === 0 && <div className="empty">目前無列車進站</div>}
      {list.map((tr) => {
        const track = TRACKS[tr.track];
        const pct = Math.round((tr.load / tr.capacity) * 100);
        const state = tr.state === -1 ? '' : TRAIN_STATE_NAME[tr.state as TrainState];
        const when = tr.state === TrainState.Approach ? `${Math.max(0, Math.round(tr.eta))} 秒後到站` : state;
        return (
          <div className="train-card" key={tr.key}>
            <div className="head">
              <span className="dir-pill" style={{ background: DIR_COLOR[tr.dir] }}>
                {DIR_SHORT[tr.dir]}
              </span>
              <span className="no num">{tr.number}</span>
              <span className="label-sm">
                {tr.kind}・{track.platform} 月台
              </span>
              <span className="state">{when}</span>
            </div>
            <div className="cars" role="img" aria-label={`各車廂載客，總計 ${tr.load} 人`}>
              {tr.carLoads.map((l, i) => {
                const r = l / TRAIN.capacityPerCar;
                return (
                  <div className="car" key={i} title={`${i + 1} 車：${l} 人（${Math.round(r * 100)}%）`}>
                    <div className="fill" style={{ height: `${Math.min(100, r * 100)}%`, background: loadColor(r) }} />
                    <span className="n">{i + 1}</span>
                  </div>
                );
              })}
            </div>
            <div className="stats">
              <span>
                載客 <b className="num">{tr.load}</b> 人（{pct}%）
              </span>
              <span>
                下車 <b className="num">{tr.alighted}</b>
              </span>
              <span>
                上車 <b className="num">{tr.boarded}</b>
              </span>
            </div>
          </div>
        );
      })}
      {list.length > 0 && <div className="label-sm" style={{ marginTop: 6 }}>模擬時刻 {formatClock(t, false)}・車廂顏色越深代表越擁擠</div>}
    </section>
  );
}

export function UpcomingPanel() {
  const upcoming = useApp((s) => s.metrics?.upcoming);
  const log = useApp((s) => s.metrics?.trainLog);
  const t = useApp((s) => s.metrics?.t ?? 0);
  return (
    <section className="panel" aria-label="時刻表">
      <div className="section">
        <h3>
          即將到站<span className="sub">模擬時刻表</span>
        </h3>
        {(upcoming ?? []).length === 0 ? (
          <div className="empty">本時段已無列車</div>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>車次</th>
                <th>方向</th>
                <th>月台</th>
                <th>到站</th>
                <th>剩餘</th>
              </tr>
            </thead>
            <tbody>
              {(upcoming ?? []).slice(0, 6).map((u) => (
                <tr key={`${u.number}-${u.track}`}>
                  <td className="num">{u.number}</td>
                  <td>
                    <i className="swatch" style={{ background: DIR_COLOR[u.dir] }} />
                    {DIR_SHORT[u.dir]}
                  </td>
                  <td>{TRACKS[u.track].platform}</td>
                  <td className="num">{formatClock(t + Math.max(0, u.eta), false)}</td>
                  <td className="num">{u.eta < 60 ? '即將' : `${Math.round(u.eta / 60)} 分`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="section">
        <h3>
          已離站<span className="sub">最近 6 班</span>
        </h3>
        {(log ?? []).length === 0 ? (
          <div className="empty">尚無離站紀錄</div>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th>車次</th>
                <th>離站</th>
                <th>下車</th>
                <th>上車</th>
                <th>離站載客</th>
              </tr>
            </thead>
            <tbody>
              {(log ?? [])
                .slice(-6)
                .reverse()
                .map((e) => (
                  <tr key={`${e.number}-${e.departure}`}>
                    <td className="num">
                      <i className="swatch" style={{ background: DIR_COLOR[e.dir] }} />
                      {e.number}
                    </td>
                    <td className="num">{formatClock(e.departure, false)}</td>
                    <td className="num">{e.alighted}</td>
                    <td className="num">{e.boarded}</td>
                    <td className="num">{Math.round((e.departLoad / e.capacity) * 100)}%</td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
