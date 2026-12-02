import type { ReactNode } from 'react';
import { useApp, type LevelFocus } from '../state/store';

/** Cut-away order: 0 ground, 1 concourse, 2 platform, 3 roof. */
const FOCUS_MAX: Record<LevelFocus, number> = { all: 3, ground: 0, concourse: 1, platform: 2 };

export const useLevelVisible = (level: number) => useApp((s) => level <= FOCUS_MAX[s.levelFocus]);

/** Hides its children when the level focus cuts away this level. */
export function LevelGroup({ level, children }: { level: number; children: ReactNode }) {
  const visible = useLevelVisible(level);
  return <group visible={visible}>{children}</group>;
}
