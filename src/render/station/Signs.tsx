/**
 * Signage: static hanging signs (canvas text, system CJK fonts) and live
 * departure boards driven by the simulation's upcoming-train list.
 */
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { BRAND, DIR_NAME, EXITS, TRACKS, type StationExit } from '../../world/layout';
import { formatClock } from '../../sim/time';
import { useApp } from '../../state/store';
import { dynamicCanvas, FONT_STACK, textTexture, type TextSpec } from '../textures';

export interface SignProps {
  position: [number, number, number];
  /** Yaw of the sign face (0 faces +z). */
  rotationY?: number;
  /** Width in meters. */
  width: number;
  spec: TextSpec;
  /** Both faces show the text. */
  doubleSided?: boolean;
  /** Hanging rods up to this height. */
  hangTo?: number;
}

const rodMat = new THREE.MeshStandardMaterial({ color: '#5d646b', roughness: 0.4, metalness: 0.7 });
const backMat = new THREE.MeshStandardMaterial({ color: '#2a3138', roughness: 0.6 });

export function Sign({ position, rotationY = 0, width, spec, doubleSided = true, hangTo }: SignProps) {
  const { texture, aspect } = useMemo(() => textTexture(spec), [spec]);
  const h = width / aspect;
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.6 }),
    [texture],
  );
  const rod = hangTo !== undefined ? hangTo - (position[1] + h / 2) : 0;
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh material={mat} position-z={0.051}>
        <planeGeometry args={[width, h]} />
      </mesh>
      {doubleSided ? (
        <mesh material={mat} position-z={-0.051} rotation-y={Math.PI}>
          <planeGeometry args={[width, h]} />
        </mesh>
      ) : null}
      <mesh material={backMat}>
        <boxGeometry args={[width + 0.08, h + 0.08, 0.1]} />
      </mesh>
      {rod > 0.05 &&
        [-1, 1].map((s) => (
          <mesh key={s} material={rodMat} position={[s * width * 0.35, h / 2 + rod / 2, 0]}>
            <cylinderGeometry args={[0.02, 0.02, rod, 6]} />
          </mesh>
        ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Departure boards                                                    */
/* ------------------------------------------------------------------ */

export interface BoardProps {
  position: [number, number, number];
  rotationY?: number;
  width: number;
  /** Restrict to these track ids (platform boards). */
  tracks?: number[];
  title?: string;
  rows?: number;
  hangTo?: number;
}

const BOARD_W = 1024;

function drawBoard(
  ctx: CanvasRenderingContext2D,
  h: number,
  title: string,
  now: number | null,
  rows: { number: string; kind: string; dir: 1 | -1; track: number; eta: number }[],
  maxRows: number,
) {
  ctx.fillStyle = '#05080b';
  ctx.fillRect(0, 0, BOARD_W, h);
  const headH = 64;
  ctx.fillStyle = '#121b24';
  ctx.fillRect(0, 0, BOARD_W, headH);
  ctx.fillStyle = '#e8731a';
  ctx.fillRect(0, headH - 4, BOARD_W, 4);
  ctx.textBaseline = 'middle';
  ctx.font = `700 34px ${FONT_STACK}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(title, 24, headH / 2);
  ctx.textAlign = 'right';
  ctx.font = `600 34px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd38a';
  ctx.fillText(now === null ? '--:--' : formatClock(now, false), BOARD_W - 24, headH / 2);

  const cols = [24, 210, 470, 640, 800];
  const labels = ['車次', '開往', '月台', '時間', '狀態'];
  const rowH = (h - headH - 44) / maxRows;
  ctx.font = `500 24px ${FONT_STACK}`;
  ctx.fillStyle = '#7f8c99';
  ctx.textAlign = 'left';
  labels.forEach((l, i) => ctx.fillText(l, cols[i], headH + 22));
  rows.slice(0, maxRows).forEach((r, i) => {
    const y = headH + 44 + rowH * (i + 0.5);
    if (i % 2 === 1) {
      ctx.fillStyle = '#0b1117';
      ctx.fillRect(0, y - rowH / 2, BOARD_W, rowH);
    }
    const track = TRACKS[r.track];
    ctx.font = `700 ${Math.round(rowH * 0.5)}px ${FONT_STACK}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(r.number, cols[0], y);
    ctx.fillStyle = r.dir === 1 ? '#7db8ff' : '#ffb36b';
    ctx.fillText(r.dir === 1 ? '南港' : '左營', cols[1], y);
    ctx.font = `500 ${Math.round(rowH * 0.32)}px ${FONT_STACK}`;
    ctx.fillStyle = '#9aa7b4';
    ctx.fillText(r.kind, cols[1] + 95, y);
    ctx.font = `700 ${Math.round(rowH * 0.5)}px ${FONT_STACK}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(track.platform ?? track.label, cols[2], y);
    ctx.fillStyle = '#ffd38a';
    ctx.fillText(now === null ? '--:--' : formatClock(now + Math.max(0, r.eta), false), cols[3], y);
    const status = r.eta <= 0 ? '停靠中' : r.eta < 150 ? '即將進站' : r.eta < 600 ? `${Math.ceil(r.eta / 60)} 分後` : '準時';
    ctx.fillStyle = r.eta <= 0 ? '#3fb950' : r.eta < 150 ? '#f5a524' : '#c9d1d9';
    ctx.font = `600 ${Math.round(rowH * 0.42)}px ${FONT_STACK}`;
    ctx.fillText(status, cols[4], y);
  });
  if (rows.length === 0) {
    ctx.fillStyle = '#6b7885';
    ctx.font = `500 30px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText('本時段無列車', BOARD_W / 2, (h + headH) / 2);
  }
}

export function DepartureBoard({ position, rotationY = 0, width, tracks, title = '列車資訊 Departures', rows = 4, hangTo }: BoardProps) {
  const h = 120 + rows * 78;
  const board = useMemo(() => dynamicCanvas(BOARD_W, h), [h]);
  const mat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: board.texture, emissiveMap: board.texture, emissive: '#ffffff', emissiveIntensity: 1.25, roughness: 0.4 }),
    [board],
  );
  const upcoming = useApp((s) => s.metrics?.upcoming);
  const now = useApp((s) => (s.metrics ? Math.floor(s.metrics.t / 30) * 30 : null));
  const trains = useApp((s) => s.metrics?.trains);

  useEffect(() => {
    const list: { number: string; kind: string; dir: 1 | -1; track: number; eta: number }[] = [];
    // Standing trains first, then approaching / scheduled.
    for (const t of trains ?? []) if (t.state >= 1 && t.state <= 3 && (!tracks || tracks.includes(t.track))) list.push({ number: t.number, kind: t.kind, dir: t.dir, track: t.track, eta: 0 });
    for (const u of upcoming ?? []) if (!tracks || tracks.includes(u.track)) if (!list.some((l) => l.number === u.number)) list.push(u);
    drawBoard(board.ctx, h, title, now, list, rows);
    board.texture.needsUpdate = true;
  }, [upcoming, trains, now, board, h, title, rows, tracks]);

  const hh = width * (h / BOARD_W);
  const rod = hangTo !== undefined ? hangTo - (position[1] + hh / 2) : 0;
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh material={mat} position-z={0.09}>
        <planeGeometry args={[width, hh]} />
      </mesh>
      <mesh material={mat} position-z={-0.09} rotation-y={Math.PI}>
        <planeGeometry args={[width, hh]} />
      </mesh>
      <mesh material={backMat}>
        <boxGeometry args={[width + 0.2, hh + 0.2, 0.16]} />
      </mesh>
      {rod > 0.05 &&
        [-1, 1].map((s) => (
          <mesh key={s} material={rodMat} position={[s * width * 0.35, hh / 2 + rod / 2, 0]}>
            <cylinderGeometry args={[0.03, 0.03, rod, 6]} />
          </mesh>
        ))}
    </group>
  );
}

/** Spec helpers for consistent sign styles. */
export const signSpec = (main: string, sub?: string, accent?: string, bg = '#1f2933'): TextSpec => ({
  lines: sub ? [main, sub] : [main],
  bg,
  fg: '#ffffff',
  accent,
  width: 1024,
  height: 220,
  subScale: 0.5,
});

export const dirAccent = (dir: 1 | -1) => (dir === 1 ? '#3c8ce7' : '#f08a24');
export const dirLabel = (dir: 1 | -1) => DIR_NAME[dir];

/* ------------------------------------------------------------------ */
/* Exit signs                                                          */
/* ------------------------------------------------------------------ */

/** Exit numbers are shown on yellow, like the wayfinding in the station. */
export const EXIT_ACCENT = '#f5c518';

/** Destination part of an exit label ("出口4A 站前廣場" -> "站前廣場"). */
export const exitDestination = (e: StationExit) => e.label.replace(/^出口\S+\s*/, '');

/**
 * Signs at the doors of every exit on one floor: a hanging sign inside
 * (exit number and destination) and a lintel sign outside (entrance).
 * The doors are in the east / west walls, so "outside" is along z.
 */
export function ExitSigns({ floor, hangTo }: { floor: StationExit['floor']; hangTo?: number }) {
  const list = useMemo(
    () =>
      EXITS.filter((e) => e.floor === floor).map((e) => ({
        e,
        out: e.door.z >= 0 ? 1 : -1,
        inside: signSpec(`出口 ${e.id}`, exitDestination(e), EXIT_ACCENT),
        outside: signSpec(`${BRAND.stationName}  ${e.id} 入口`, `HSR ${BRAND.stationNameEn} Station · Entrance ${e.id}`, EXIT_ACCENT),
      })),
    [floor],
  );
  return (
    <group>
      {list.map(({ e, out, inside, outside }) => (
        <group key={e.id}>
          <Sign position={[e.door.x, e.door.y + 3.65, e.door.z - out * 1.6]} rotationY={out === 1 ? Math.PI : 0} width={4} spec={inside} doubleSided={false} hangTo={hangTo} />
          <Sign position={[e.door.x, e.door.y + 3.25, e.door.z + out * 0.2]} rotationY={out === 1 ? 0 : Math.PI} width={3.6} spec={outside} doubleSided={false} />
        </group>
      ))}
    </group>
  );
}
