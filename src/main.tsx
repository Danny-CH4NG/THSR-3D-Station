import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { useApp } from './state/store';
import { frames, simControls } from './sim/client';

// Test hook for E2E tests and debugging (store, simulation controls, agent frames).
(window as unknown as { __station: unknown }).__station = { useApp, simControls, frames };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
