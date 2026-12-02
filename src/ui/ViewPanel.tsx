import { useApp, type LevelFocus, type RoofMode, type StationModel } from '../state/store';
import { CAMERA_PRESETS } from '../render/CameraRig';
import { HEAT_MAX, HEAT_RAMP } from '../render/Heatmap';

const FOCUS: { id: LevelFocus; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'ground', label: '1F' },
  { id: 'concourse', label: '2F' },
  { id: 'platform', label: '3F' },
];

const ROOF: { id: RoofMode; label: string }[] = [
  { id: 'full', label: '完整' },
  { id: 'frame', label: '骨架' },
  { id: 'off', label: '隱藏' },
];

const MODELS: { id: StationModel; label: string }[] = [
  { id: 'blender', label: 'Blender 精模' },
  { id: 'procedural', label: '程序化原版' },
];

export function ViewPanel() {
  const s = useApp();
  const presets = Object.entries(CAMERA_PRESETS) as [keyof typeof CAMERA_PRESETS, (typeof CAMERA_PRESETS)[keyof typeof CAMERA_PRESETS]][];
  return (
    <section className="panel view-panel" aria-label="檢視設定">
      <div className="view-row">
        <span className="label-sm">視角</span>
        {presets.map(([id, p]) => (
          <button key={id} className={`btn ${s.cameraPreset === id ? 'active' : ''}`} onClick={() => s.goCamera(id)}>
            {p.label}
          </button>
        ))}
      </div>
      <div className="view-row">
        <span className="label-sm">車站</span>
        <div className="seg" role="group" aria-label="車站模型">
          {MODELS.map((m) => (
            <button key={m.id} className={`btn ${s.stationModel === m.id ? 'active' : ''}`} onClick={() => s.set({ stationModel: m.id })} aria-pressed={s.stationModel === m.id}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <div className="view-row">
        <span className="label-sm">樓層</span>
        <div className="seg" role="group" aria-label="樓層剖切">
          {FOCUS.map((f) => (
            <button key={f.id} className={`btn ${s.levelFocus === f.id ? 'active' : ''}`} onClick={() => s.set({ levelFocus: f.id })} aria-pressed={s.levelFocus === f.id}>
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="view-row">
        <span className="label-sm">屋頂</span>
        <div className="seg" role="group" aria-label="屋頂顯示">
          {ROOF.map((r) => (
            <button key={r.id} className={`btn ${s.roofMode === r.id ? 'active' : ''}`} onClick={() => s.set({ roofMode: r.id })} aria-pressed={s.roofMode === r.id}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <div className="view-row">
        <span className="label-sm">著色</span>
        <div className="seg" role="group" aria-label="旅客著色">
          <button className={`btn ${s.colorMode === 'natural' ? 'active' : ''}`} onClick={() => s.set({ colorMode: 'natural' })}>
            真實
          </button>
          <button className={`btn ${s.colorMode === 'category' ? 'active' : ''}`} onClick={() => s.set({ colorMode: 'category' })}>
            依動線狀態
          </button>
        </div>
      </div>
      <div className="view-row">
        <label className="toggle">
          <input type="checkbox" checked={s.showHeatmap} onChange={(e) => s.set({ showHeatmap: e.target.checked })} />
          密度熱區
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.showLabels} onChange={(e) => s.set({ showLabels: e.target.checked })} />
          標籤
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.timeOfDayLighting} onChange={(e) => s.set({ timeOfDayLighting: e.target.checked })} />
          日夜光影
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.showNavmesh} onChange={(e) => s.set({ showNavmesh: e.target.checked })} />
          導航網格
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.quality === 'high'} onChange={(e) => s.set({ quality: e.target.checked ? 'high' : 'balanced' })} />
          高畫質
        </label>
      </div>
      {s.showHeatmap && (
        <div className="view-row" aria-label="密度圖例">
          <span className="label-sm">密度</span>
          <div style={{ flex: 1 }}>
            <div style={{ height: 8, borderRadius: 4, background: `linear-gradient(90deg,${HEAT_RAMP.join(',')})` }} />
            <div className="label-sm num" style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <span>0</span>
              <span>{(HEAT_MAX / 2).toFixed(2)}</span>
              <span>≥{HEAT_MAX} 人/m²</span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
