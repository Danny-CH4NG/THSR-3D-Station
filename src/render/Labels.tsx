/**
 * Map labels (exits, halls, gate arrays, platforms, banks) as camera-facing sprites, plus
 * live train tags that follow each trainset.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { frames } from '../sim/client';
import { TRAIN_STRIDE, TRAIN_STATE_NAME, type TrainState } from '../sim/protocol';
import { useApp } from '../state/store';
import {
  BANKS,
  BUS_TERMINAL,
  DIR_NAME,
  EAST_DECK_ROAD,
  EAST_PARKING,
  EXITS,
  GATE_ARRAYS,
  HALLS,
  ISLANDS,
  LEVEL_Y,
  Level,
  P1_GARAGE,
  PAID_AREAS,
  RAIL_BRIDGE,
  TAXI_STAND,
  TRACKS,
  TRA_STATION,
  bankBottomApproach,
  bankTopApproach,
  type Rect,
} from '../world/layout';
import { dynamicCanvas, FONT_STACK, textTexture } from './textures';
import { useLevelVisible } from './LevelGroup';
import { exitDestination } from './station/Signs';

interface LabelDef {
  key: string;
  text: string;
  sub?: string;
  pos: [number, number, number];
  color: string;
  level: number;
}

const EXIT_COLOR = '#d28e05';
const GATE_COLOR = '#e76624';
const AREA_COLOR = '#00a888';
const PLACE_COLOR = '#9aa7b4';
const DIR_COLOR: Record<-1 | 1, string> = { [-1]: '#e76624', [1]: '#338ced' };
const Y1 = LEVEL_Y[Level.Ground];
const Y2 = LEVEL_Y[Level.Concourse];
const Y3 = LEVEL_Y[Level.Platform];
const mid = (r: Rect): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];

/** Every label is placed from the layout data, so it follows the station arrangement. */
const LABELS: LabelDef[] = (() => {
  const out: LabelDef[] = [];
  // Exits, just outside their doors (the doors are in the east / west walls).
  for (const e of EXITS) {
    const outward = e.door.z >= 0 ? 1 : -1;
    const upper = e.floor === '2F';
    out.push({ key: `x${e.id}`, text: `出口 ${e.id}`, sub: exitDestination(e), pos: [e.door.x, e.door.y + (upper ? 4.4 : 4.8), e.door.z + outward * 2.5], color: EXIT_COLOR, level: upper ? 1 : 0 });
  }
  // Unpaid halls and paid (waiting) areas of the concourse.
  for (const [id, h] of Object.entries(HALLS)) {
    const [x, z] = mid(h.r);
    out.push({ key: `h${id}`, text: h.name, sub: '非付費區', pos: [x, Y2 + 3.6, z + (h.r.z1 - h.r.z0) * 0.22], color: AREA_COLOR, level: 1 });
  }
  for (const [id, a] of Object.entries(PAID_AREAS)) {
    const [x, z] = mid(a.r);
    out.push({ key: `a${id}`, text: a.name, sub: '候車區', pos: [x, Y2 + 3.6, z], color: AREA_COLOR, level: 1 });
  }
  for (const g of GATE_ARRAYS) out.push({ key: `g${g.id}`, text: g.name, pos: [g.x, Y2 + 3.2, 0], color: GATE_COLOR, level: 1 });
  // Platforms.
  for (const isl of ISLANDS) {
    const faces = TRACKS.filter((t) => t.island === isl.id && t.platform).map((t) => t.platform).join(' / ');
    out.push({ key: `p${isl.id}`, text: isl.name, sub: `${faces}　${DIR_NAME[isl.dir]}`, pos: [-100, Y3 + 5.5, isl.center], color: DIR_COLOR[isl.dir], level: 2 });
  }
  // Escalator / stair banks: one label per group of banks sharing a landing.
  const groups = new Map<string, { text: string; sub?: string; pts: { x: number; z: number }[]; y: number; level: number; color: string }>();
  for (const b of BANKS) {
    let text = b.label;
    let sub: string | undefined;
    let at = bankTopApproach(b);
    let level = 1;
    let color = EXIT_COLOR;
    if (b.upper === Level.Platform) {
      // "第1月台 北側上行電扶梯" -> "往第1月台" / "北側 電扶梯・樓梯"
      const m = /^(\S+)\s+(\S側)/.exec(b.label);
      text = m ? `往${m[1]}` : b.label;
      sub = m ? `${m[2]} 電扶梯・樓梯` : undefined;
      at = bankBottomApproach(b);
      const isl = ISLANDS.find((i) => b.perp > i.z0 && b.perp < i.z1);
      color = isl ? DIR_COLOR[isl.dir] : AREA_COLOR;
    } else if (b.outdoor) {
      // Outdoor stair: label it at street level, at its foot.
      at = bankBottomApproach(b);
      level = 0;
    }
    const key = `${text}|${sub ?? ''}`;
    const g = groups.get(key) ?? { text, sub, pts: [], y: at.y, level, color };
    g.pts.push({ x: at.x, z: at.z });
    groups.set(key, g);
  }
  let n = 0;
  for (const g of groups.values()) {
    const x = g.pts.reduce((a, p) => a + p.x, 0) / g.pts.length;
    const z = g.pts.reduce((a, p) => a + p.z, 0) / g.pts.length;
    out.push({ key: `b${n++}`, text: g.text, sub: g.sub, pos: [x, g.y + 3.9, z], color: g.color, level: g.level });
  }
  // Transfer corridor and the facilities around the station.
  const place = (key: string, text: string, r: Rect, y: number, level: number, sub?: string, color = PLACE_COLOR) => {
    const [x, z] = mid(r);
    out.push({ key, text, sub, pos: [x, y, z], color, level });
  };
  place('corridor', '轉乘通道', RAIL_BRIDGE, Y2 + 5.5, 1, '往臺鐵新烏日站・捷運', AREA_COLOR);
  place('drop', '臨停接送區', EAST_DECK_ROAD, Y2 + 3.2, 1, '2F 高架車道');
  place('bus', '客運轉運站', BUS_TERMINAL, Y1 + 7.5, 0);
  place('taxi', '計程車招呼站', TAXI_STAND, Y1 + 5.2, 0);
  place('garage', '第一停車場', P1_GARAGE, Y1 + 17, 0, '立體停車場');
  place('park', '平面停車場', EAST_PARKING, Y1 + 6, 0);
  place('tra', '臺鐵新烏日站', TRA_STATION, Y1 + 20, 0, '轉乘 臺鐵・捷運');
  return out;
})();

function MapLabel({ def }: { def: LabelDef }) {
  const visible = useLevelVisible(def.level);
  const { texture, aspect } = useMemo(
    () =>
      textTexture({
        lines: def.sub ? [def.text, def.sub] : [def.text],
        bg: 'rgba(16,22,30,0.86)',
        fg: '#ffffff',
        accent: def.color,
        width: 640,
        height: def.sub ? 200 : 140,
        subScale: 0.55,
        align: 'left',
      }),
    [def],
  );
  // Constant on-screen size (fraction of the viewport height).
  const h = def.sub ? 0.042 : 0.03;
  return (
    <sprite visible={visible} position={def.pos} scale={[h * aspect, h, 1]} renderOrder={20}>
      <spriteMaterial map={texture} toneMapped={false} sizeAttenuation={false} />
    </sprite>
  );
}

/* ------------------------------------------------------------------ */
/* Train tags                                                          */
/* ------------------------------------------------------------------ */

const TAG_W = 512;
const TAG_H = 132;

function TrainTag({ slot }: { slot: number }) {
  const ref = useRef<THREE.Sprite>(null);
  const lastKey = useRef(-1);
  const lastMetrics = useRef<unknown>(null);
  const tag = useMemo(() => dynamicCanvas(TAG_W, TAG_H), []);
  useFrame(() => {
    const sp = ref.current;
    const f = frames.curr;
    if (!sp) return;
    if (!f || slot >= f.trainCount) {
      sp.visible = false;
      return;
    }
    const o = slot * TRAIN_STRIDE;
    const key = f.trains[o];
    const track = TRACKS[f.trains[o + 1]];
    const x = f.trains[o + 2];
    sp.visible = Math.abs(x) < 700;
    sp.position.set(x + track.dir * 120, LEVEL_Y[Level.Platform] + 7, track.z);
    const metrics = useApp.getState().metrics;
    if (metrics === lastMetrics.current && lastKey.current === key) return;
    lastMetrics.current = metrics;
    lastKey.current = key;
    const info = metrics?.trains.find((t) => t.key === key);
    const ctx = tag.ctx;
    ctx.clearRect(0, 0, TAG_W, TAG_H);
    if (!info) {
      tag.texture.needsUpdate = true;
      return;
    }
    const load = Math.round((info.load / info.capacity) * 100);
    const state = TRAIN_STATE_NAME[info.state as TrainState] ?? '';
    ctx.fillStyle = 'rgba(16,22,30,0.9)';
    ctx.beginPath();
    ctx.roundRect(0, 0, TAG_W, TAG_H, 18);
    ctx.fill();
    ctx.fillStyle = track.dir === 1 ? '#338ced' : '#e76624';
    ctx.fillRect(0, 0, 14, TAG_H);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.font = `700 46px ${FONT_STACK}`;
    ctx.fillText(`${info.number}  ${info.dir === 1 ? '北上' : '南下'} · ${track.platform ?? ''}`, 36, 42);
    ctx.font = `500 34px ${FONT_STACK}`;
    ctx.fillStyle = '#c9d1d9';
    ctx.fillText(`${state} · 載客 ${load}%`, 36, 98);
    tag.texture.needsUpdate = true;
  });
  return (
    <sprite ref={ref} visible={false} scale={[0.17, 0.17 * (TAG_H / TAG_W), 1]} renderOrder={21}>
      <spriteMaterial map={tag.texture} toneMapped={false} transparent sizeAttenuation={false} />
    </sprite>
  );
}

export function Labels() {
  const show = useApp((s) => s.showLabels);
  const platformVisible = useLevelVisible(2);
  if (!show) return null;
  return (
    <group>
      {LABELS.map((d) => (
        <MapLabel key={d.key} def={d} />
      ))}
      <group visible={platformVisible}>
        {Array.from({ length: 6 }, (_, i) => (
          <TrainTag key={i} slot={i} />
        ))}
      </group>
    </group>
  );
}
