import { useEffect } from 'react';
import { startSimulation } from './sim/client';
import { Scene } from './render/Scene';
import { Overlay } from './ui/Overlay';

export function App() {
  useEffect(() => {
    startSimulation();
  }, []);

  return (
    <div className="app">
      <Scene />
      <Overlay />
    </div>
  );
}
