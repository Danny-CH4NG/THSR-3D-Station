import { useApp } from '../state/store';
import { simControls } from '../sim/client';
import { formatDuration } from '../sim/time';
import { TRACKS, EXITS } from '../world/layout';
import { TopBar } from './TopBar';
import { KpiPanel, ZonePanel } from './KpiPanel';
import { TrainPanel, UpcomingPanel } from './TrainPanel';
import { FlowChart, InStationChart } from './Charts';
import { ViewPanel } from './ViewPanel';
import { ScenarioPanel } from './ScenarioPanel';

const STAGE_LABEL: Record<string, string> = {
  booting: '準備中',
  navmesh: '建立行人導航網格…',
  warmup: '模擬暖機中（預先模擬 20 分鐘，讓車站進入營運狀態）…',
  running: '執行中',
  error: '發生錯誤',
};

function Loading() {
  const status = useApp((s) => s.status);
  const progress = useApp((s) => s.progress);
  const error = useApp((s) => s.error);
  const sceneReady = useApp((s) => s.sceneReady);
  if (status === 'running' && sceneReady) return null;
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <div className="loading" role="status" aria-live="polite">
      <div className="box">
        <div className="title">高鐵台中站 旅客動線數位孿生</div>
        <div className="label-sm">所有人數與班次皆為模擬數據</div>
        <div className={`stage ${status === 'error' ? 'toast-error' : ''}`}>{status === 'error' ? `錯誤：${error}` : status === 'running' ? '編譯 3D 場景材質…' : STAGE_LABEL[status]}</div>
        {status !== 'error' && (
          <div className="bar" aria-label={`進度 ${pct}%`}>
            <div style={{ width: `${status === 'booting' ? 3 : status === 'running' ? 100 : pct}%` }} />
          </div>
        )}
        <div className="note">
          車站內部配置（閘門、電扶梯、商店位置）依公開資料推估重建，
          <br />
          非官方平面圖。
        </div>
      </div>
    </div>
  );
}

function AgentCard() {
  const sel = useApp((s) => s.metrics?.selected ?? null);
  const selectedId = useApp((s) => s.selectedId);
  const preset = useApp((s) => s.cameraPreset);
  const goCamera = useApp((s) => s.goCamera);
  if (selectedId === null || !sel) return null;
  const track = sel.track >= 0 ? TRACKS[sel.track] : null;
  const exit = EXITS.find((e) => e.id === sel.exitId);
  return (
    <div className="panel agent-card" role="dialog" aria-label="旅客資訊">
      <h3>
        旅客 #{sel.id}
        <span className="sub">{sel.journey === 'enter' ? '進站搭車' : '下車出站'}</span>
      </h3>
      <button className="btn icon close" onClick={() => simControls.select(null)} aria-label="關閉">
        ✕
      </button>
      <dl>
        <dt>目前狀態</dt>
        <dd>{sel.stage}</dd>
        <dt>{sel.journey === 'enter' ? '預定車次' : '搭乘車次'}</dt>
        <dd>
          {sel.train || '—'}
          {track?.platform ? `（${track.platform} 月台・${sel.car} 車）` : ''}
        </dd>
        <dt>{sel.journey === 'enter' ? '進站出入口' : '目的出口'}</dt>
        <dd>{exit ? exit.label : '—'}</dd>
        <dt>站內時間</dt>
        <dd className="num">{formatDuration(sel.elapsed)}</dd>
        <dt>排隊等候</dt>
        <dd className="num">{formatDuration(sel.waited)}</dd>
      </dl>
      <div className="toolbar" style={{ marginTop: 10 }}>
        <button className={`btn ${preset === 'follow' ? 'active' : ''}`} onClick={() => goCamera('follow')}>
          鏡頭跟隨
        </button>
        <button className="btn" onClick={() => goCamera('overview')}>
          回到全景
        </button>
      </div>
    </div>
  );
}

export function Overlay() {
  const panelsOpen = useApp((s) => s.panelsOpen);
  return (
    <>
      <div className={`overlay ${panelsOpen ? '' : 'collapsed'}`}>
        <TopBar />
        <div className="side left">
          <KpiPanel />
          <FlowChart />
          <InStationChart />
          <ZonePanel />
        </div>
        <div className="side right">
          <ScenarioPanel />
          <TrainPanel />
          <UpcomingPanel />
          <ViewPanel />
        </div>
      </div>
      <div className="hint">左鍵旋轉・右鍵或方向鍵平移（Shift 加速）・滾輪縮放・點選人物查看動線</div>
      <AgentCard />
      <Loading />
    </>
  );
}
