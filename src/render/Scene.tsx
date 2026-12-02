import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, PerformanceMonitor, Sky } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useApp } from '../state/store';
import { simControls } from '../sim/client';
import { CameraRig, controlsTarget } from './CameraRig';
import { People } from './People';
import { Trains } from './Trains';
import { Ground, GroundDynamic, GroundVehicles } from './station/Ground';
import { Transfers, TransfersDynamic } from './station/Transfers';
import { Building, BuildingDynamic } from './station/Building';
import { Concourse, ConcourseDynamic } from './station/Concourse';
import { Platforms, PlatformsDynamic } from './station/Platforms';
import { Banks, BanksDynamic } from './station/Banks';
import { BlenderStation } from './station/BlenderStation';
import { Lifts } from './station/Lifts';
import { Heatmap } from './Heatmap';
import { NavmeshDebug } from './NavmeshDebug';
import { Labels } from './Labels';
import { mats } from './materials';
import { LevelGroup } from './LevelGroup';

/* ------------------------------------------------------------------ */
/* Time-of-day lighting                                                */
/* ------------------------------------------------------------------ */

const DEFAULT_HOUR = 10.5;

/** Sun direction for an hour of the day (+z east, -x south). */
function sunDirection(hour: number, out: THREE.Vector3) {
  const a = (Math.PI * (hour - 6)) / 12.5;
  const maxElev = THREE.MathUtils.degToRad(62);
  const elev = Math.sin(a) * maxElev;
  const az = Math.cos(a);
  out.set(-Math.sin(a) * 0.55, Math.sin(elev), az).normalize();
  return out;
}

const SKY_DAY = new THREE.Color('#bcd3e6');
const SKY_DUSK = new THREE.Color('#d9a47f');
const SKY_NIGHT = new THREE.Color('#0b1220');

function Lighting() {
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sky = useRef<THREE.Mesh>(null);
  const { scene, gl } = useThree();
  const dir = useMemo(() => new THREE.Vector3(), []);
  const smoothHour = useRef(DEFAULT_HOUR);
  const fogColor = useMemo(() => new THREE.Color(), []);

  useMemo(() => {
    scene.fog = new THREE.FogExp2('#bcd3e6', 0.00042);
  }, [scene]);

  useFrame((_, delta) => {
    const s = useApp.getState();
    const t = s.metrics?.t;
    const target = s.timeOfDayLighting && t !== undefined ? (t / 3600) % 24 : DEFAULT_HOUR;
    const diff = target - smoothHour.current;
    smoothHour.current += Math.abs(diff) > 2 ? diff : diff * Math.min(1, delta * 2);
    const hour = smoothHour.current;

    sunDirection(hour, dir);
    const day = THREE.MathUtils.smoothstep(dir.y, -0.08, 0.18);
    const dusk = THREE.MathUtils.smoothstep(dir.y, -0.1, 0.05) * (1 - THREE.MathUtils.smoothstep(dir.y, 0.05, 0.35));

    const light = sun.current;
    if (light) {
      const tgt = controlsTarget;
      const d = dir.y > 0.02 ? dir : new THREE.Vector3(0.3, 0.8, -0.4).normalize();
      // Snap the shadow frustum to texels to avoid shimmering.
      const snap = 2;
      const cx = Math.round(tgt.x / snap) * snap;
      const cz = Math.round(tgt.z / snap) * snap;
      light.position.set(cx + d.x * 300, d.y * 300, cz + d.z * 300);
      light.target.position.set(cx, 0, cz);
      light.target.updateMatrixWorld();
      light.intensity = 0.1 + day * 2.3;
      light.color.setRGB(1, 0.9 + 0.1 * day - dusk * 0.2, 0.82 + 0.18 * day - dusk * 0.35);
    }
    if (hemi.current) hemi.current.intensity = 0.07 + day * 0.38;
    scene.environmentIntensity = 0.07 + day * 0.43;

    fogColor.copy(SKY_NIGHT).lerp(SKY_DAY, day).lerp(SKY_DUSK, dusk * 0.6);
    if (scene.fog) (scene.fog as THREE.FogExp2).color.copy(fogColor);

    const mat = sky.current?.material as THREE.ShaderMaterial | undefined;
    if (mat?.uniforms?.sunPosition) mat.uniforms.sunPosition.value.copy(dir).multiplyScalar(1000);
    if (sky.current) sky.current.visible = day > 0.02;
    scene.background = day > 0.02 ? null : SKY_NIGHT;

    const m = mats();
    const night = 1 - day;
    m.lightPanel.emissiveIntensity = 1.2 + night * 1.6;
    m.streetLamp.emissiveIntensity = 0.2 + night * 5;
    m.windowsLit.emissiveIntensity = night * 1.2;
    gl.toneMappingExposure = 1;
  });

  return (
    <>
      <Sky ref={sky as never} distance={4500} turbidity={6} rayleigh={1.4} mieCoefficient={0.004} mieDirectionalG={0.82} />
      <hemisphereLight ref={hemi} args={['#dfe9f5', '#6b6455', 0.6]} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-130}
        shadow-camera-right={130}
        shadow-camera-top={130}
        shadow-camera-bottom={-130}
        shadow-camera-near={10}
        shadow-camera-far={700}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
      />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#fff6ea" position={[0, 60, 0]} rotation-x={Math.PI / 2} scale={[300, 300, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#bfd6ff" position={[0, 20, -200]} scale={[400, 60, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#ffe2c4" position={[0, 20, 200]} rotation-y={Math.PI} scale={[400, 60, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#8f9aa6" position={[0, -40, 0]} rotation-x={-Math.PI / 2} scale={[400, 400, 1]} />
      </Environment>
    </>
  );
}

function Effects() {
  const quality = useApp((s) => s.quality);
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {quality === 'high' ? <N8AO aoRadius={1.6} intensity={2.2} distanceFalloff={0.6} halfRes quality="performance" /> : <></>}
      <Bloom mipmapBlur intensity={0.45} luminanceThreshold={1.0} luminanceSmoothing={0.2} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}

/** The original station, built from code. */
function ProceduralStation() {
  return (
    <>
      <Ground />
      <Transfers />
      <Building />
      <LevelGroup level={1}>
        <Concourse />
      </LevelGroup>
      <LevelGroup level={2}>
        <Platforms />
      </LevelGroup>
      <Banks />
    </>
  );
}

/** The Blender-built station plus everything the app animates or letters on top of it. */
function ModelledStation() {
  return (
    <>
      <BlenderStation />
      <GroundVehicles />
      <GroundDynamic />
      <TransfersDynamic />
      <BuildingDynamic />
      <LevelGroup level={1}>
        <ConcourseDynamic />
      </LevelGroup>
      <LevelGroup level={2}>
        <PlatformsDynamic />
      </LevelGroup>
      <BanksDynamic />
    </>
  );
}

function World() {
  const showNavmesh = useApp((s) => s.showNavmesh);
  const showHeatmap = useApp((s) => s.showHeatmap);
  const stationModel = useApp((s) => s.stationModel);
  return (
    <>
      {stationModel === 'blender' ? <ModelledStation /> : <ProceduralStation />}
      <Lifts />
      <LevelGroup level={2}>
        <Trains />
      </LevelGroup>
      <People />
      {showHeatmap && <Heatmap />}
      {showNavmesh && <NavmeshDebug />}
      <Labels />
    </>
  );
}

/**
 * Compiles every material in the scene off the critical path (uses
 * KHR_parallel_shader_compile where available), then flags the scene ready so
 * the loading screen can lift without a long first-frame stall.
 */
function Precompile() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let cancelled = false;
    const done = () => !cancelled && useApp.getState().set({ sceneReady: true });
    // Wait a couple of frames so lazily-built meshes are in the graph.
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        gl.compileAsync(scene, camera).then(done, done);
      }),
    );
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [gl, scene, camera]);
  return null;
}

const DPR_MIN = 0.85;
const DPR_MAX = 1.75;

export function Scene() {
  // Adaptive resolution: drop the pixel ratio when the frame rate sags.
  const [dpr, setDpr] = useState(1.4);
  return (
    <div className="canvas-wrap">
      <Canvas
        shadows="soft"
        flat
        dpr={dpr}
        camera={{ position: [-230, 150, -260], fov: 42, near: 1, far: 9000 }}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        onCreated={({ gl, scene }) => {
          // Exposed for E2E tests and performance checks.
          (window as unknown as { __gl: unknown }).__gl = gl;
          (window as unknown as { __scene: unknown }).__scene = scene;
        }}
        onPointerMissed={() => {
          if (useApp.getState().selectedId !== null) simControls.select(null);
        }}
      >
        <PerformanceMonitor
          bounds={() => [40, 58]}
          flipflops={4}
          onIncline={() => setDpr((d) => Math.min(DPR_MAX, d + 0.2))}
          onDecline={() => setDpr((d) => Math.max(DPR_MIN, d - 0.2))}
          onFallback={() => setDpr(1)}
        />
        <Suspense fallback={null}>
          <Precompile />
          <Lighting />
          <World />
          <CameraRig />
          <Effects />
        </Suspense>
      </Canvas>
    </div>
  );
}
