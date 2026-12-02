import { useMemo } from 'react';
import * as THREE from 'three';
import { useApp } from '../state/store';

/** Wireframe of the Recast navmesh used by the crowd simulation. */
export function NavmeshDebug() {
  const nav = useApp((s) => s.navMesh);
  const geometry = useMemo(() => {
    if (!nav) return null;
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(nav.positions);
    for (let i = 1; i < pos.length; i += 3) pos[i] += 0.12;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(nav.indices, 1));
    return g;
  }, [nav]);
  if (!geometry) return null;
  return (
    <group>
      <mesh geometry={geometry} renderOrder={6}>
        <meshBasicMaterial color="#00a888" transparent opacity={0.18} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometry} renderOrder={7}>
        <meshBasicMaterial color="#00a888" wireframe transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </group>
  );
}
