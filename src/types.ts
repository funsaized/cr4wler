import type { Point } from './spider';
import type { Target } from './targets';
import type { Fragment } from './effects';

export type Approach = { target: Target; source: 'hover' | 'autonomous'; age: number } & (
  | { phase: 'notice' | 'investigate' }
  | { phase: 'lock' | 'prepare'; contact: Point; bounds: DOMRect }
);
export type Hunt =
  | { phase: 'arrive' | 'scan' | 'settle' | 'aftermath' | 'recover' }
  | Approach
  | { phase: 'strike'; record: Fragment };

export type Personality = 'curious' | 'feral' | 'dreamy';
export interface Settings {
  personality: Personality;
  intensity: number;
  followMouse: boolean;
}
export interface Status extends Settings {
  active: boolean;
  paused: boolean;
  reducedMotion: boolean;
  fragments: number;
  visibleFragments: number;
  recordLimitReached: boolean;
  phase: Hunt['phase'] | 'off' | 'occupied' | 'limit' | 'quiet' | 'paused';
}
export type Command = { type: 'CR4WLER' } & (
  | { action: 'summon'; settings: Settings; firstUse: boolean }
  | { action: 'configure'; settings: Settings }
  | { action: 'pause' | 'restore' | 'status' }
);

export const defaults: Settings = { personality: 'curious', intensity: 0.55, followMouse: false };
export const touchOnlyMedia = '(any-hover: none) and (any-pointer: coarse)';
export function settingsFrom(value?: Partial<Settings> | null): Settings {
  const { personality, intensity, followMouse } = value ?? {};
  return {
    personality:
      personality === 'feral' || personality === 'dreamy' ? personality : defaults.personality,
    followMouse: followMouse === true,
    intensity:
      typeof intensity === 'number' && Number.isFinite(intensity)
        ? Math.max(0, Math.min(1, intensity))
        : defaults.intensity,
  };
}
