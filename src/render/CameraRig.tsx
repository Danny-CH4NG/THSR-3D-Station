import { CameraControls, CameraControlsImpl } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useApp, type CameraPreset, type LevelFocus } from '../state/store';
import { selectedPos, selectedState } from './People';

/** Current orbit target (used by the shadow camera). */
export const controlsTarget = new THREE.Vector3();

interface Preset {
  pos: [number, number, number];
  target: [number, number, number];
  focus: LevelFocus;
}

export const CAMERA_PRESETS: Record<Exclude<CameraPreset, 'follow'>, Preset & { label: string }> = {
  overview: { label: '全景', pos: [-235, 150, -255], target: [0, 6, 0], focus: 'all' },
  concourse: { label: '2F 大廳', pos: [-66, 40, -70], target: [-6, 7, 0], focus: 'concourse' },
  gates: { label: '驗票閘門', pos: [-60, 13.5, -15], target: [-38, 7.5, 2], focus: 'concourse' },
  platform: { label: '3F 月台', pos: [-75, 21, -2], target: [10, 15, -15.8], focus: 'all' },
  street: { label: '站前廣場', pos: [-150, 26, -150], target: [-40, 6, -40], focus: 'all' },
};

const configured = new WeakSet<object>();

/** Arrow keys pan the view over the ground: [right, forward]. */
const PAN_KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};
/** Pan speed in view distances per second (so it feels the same at any zoom). */
const PAN_RATE = 0.55;
const PAN_FAST = 2.5;

/** Keys go to form controls (sliders, selects, text) when one of them has the focus. */
const isEditing = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

/** A short tap still nudges the view: every press counts for at least this long (ms). */
const PAN_TAP_MS = 140;

interface PanState {
  /** Key -> time (ms) until which it counts as held (Infinity while down), and whether it has moved the view yet. */
  until: Map<string, { t: number; used: boolean }>;
  fast: boolean;
}

/** Tracks which arrow keys are held down. */
function usePanKeys() {
  const held = useRef<PanState>({ until: new Map(), fast: false });
  useEffect(() => {
    const h = held.current;
    const downAt = new Map<string, number>();
    const down = (e: KeyboardEvent) => {
      h.fast = e.shiftKey;
      if (!(e.key in PAN_KEYS) || e.ctrlKey || e.altKey || e.metaKey || isEditing(e.target)) return;
      if (!e.repeat) {
        downAt.set(e.key, performance.now());
        h.until.delete(e.key);
      }
      h.until.set(e.key, { t: Infinity, used: h.until.get(e.key)?.used ?? false });
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      h.fast = e.shiftKey;
      const k = h.until.get(e.key);
      if (k) k.t = (downAt.get(e.key) ?? 0) + PAN_TAP_MS;
    };
    const clear = () => h.until.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);
  return held;
}

function configure(c: CameraControlsImpl) {
  c.minDistance = 3;
  c.maxDistance = 1400;
  c.maxPolarAngle = Math.PI * 0.495;
  c.dollyToCursor = true;
  c.smoothTime = 0.35;
  c.draggingSmoothTime = 0.12;
  c.mouseButtons.right = CameraControlsImpl.ACTION.TRUCK;
  c.mouseButtons.middle = CameraControlsImpl.ACTION.DOLLY;
  c.setLookAt(...CAMERA_PRESETS.overview.pos, ...CAMERA_PRESETS.overview.target, false);
  // Exposed for E2E tests and debugging.
  (window as unknown as { __controls: unknown }).__controls = c;
}

export function CameraRig() {
  const applied = useRef(-1);
  const pan = usePanKeys();

  // Camera commands are applied from the render loop, so they never race
  // with controls creation or React effect ordering.
  useFrame((state, delta) => {
    const c = state.controls as CameraControlsImpl | null;
    if (!c) return;
    if (!configured.has(c)) {
      configured.add(c);
      configure(c);
    }
    const s = useApp.getState();
    if (applied.current !== s.cameraNonce) {
      applied.current = s.cameraNonce;
      if (s.cameraPreset === 'follow') {
        if (selectedState.visible) {
          const p = selectedPos;
          c.setLookAt(p.x - 14, p.y + 10, p.z - 14, p.x, p.y + 1, p.z, true);
        }
      } else if (s.cameraNonce > 0) {
        const p = CAMERA_PRESETS[s.cameraPreset];
        s.set({ levelFocus: p.focus });
        c.setLookAt(...p.pos, ...p.target, true);
      }
    }
    const following = s.cameraPreset === 'follow' && selectedState.visible;
    // Arrow keys: slide the view over the ground, keeping angle and zoom (off while following a passenger).
    if (pan.current.until.size > 0 && !following) {
      const now = performance.now();
      let right = 0;
      let forward = 0;
      for (const [k, key] of pan.current.until) {
        if (key.t <= now) {
          pan.current.until.delete(k);
          // A released key moves nothing more, unless it was tapped between two frames.
          if (key.used) continue;
        }
        key.used = true;
        right += PAN_KEYS[k][0];
        forward += PAN_KEYS[k][1];
      }
      const step = THREE.MathUtils.clamp(c.distance, 8, 700) * PAN_RATE * (pan.current.fast ? PAN_FAST : 1) * Math.min(delta, 0.1);
      if (right !== 0) c.truck(right * step, 0, false);
      if (forward !== 0) c.forward(forward * step, false);
    }
    c.getTarget(controlsTarget);
    // Follow: move the orbit target with the passenger (keeps the user's angle & distance).
    if (following) c.moveTo(selectedPos.x, selectedPos.y + 1, selectedPos.z, true);
  });

  return <CameraControls makeDefault />;
}
