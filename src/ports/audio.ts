// Audio cue port for Pixel Knight Neon.
//
// This is the engine-neutral surface the game talks to for sound. The Web Audio
// implementation (src/audio.ts, AudioBus) is one adapter; a port to another engine
// replaces it with an AudioStreamPlayer in Godot, an AudioSource in Unity, or a null
// sink for headless runs and tests. Keep this file pure: types only, no imports.

/** Musical mood of a stinger cue. */
export type AudioStingerKind = 'clear' | 'secret' | 'grant' | 'boss' | 'death';

/** Every sound the game asks for. Adapters implement this and may ignore any call. */
export interface AudioCues {
  /** Create/resume the audio device; safe to call repeatedly. */
  unlock(): void;
  setMuted(muted: boolean): void;
  setVolume(volume: number): void;
  setMusicVolume(volume: number): void;
  setSfxVolume(volume: number): void;
  setPaused(paused: boolean): void;
  /** Cross-fade the music bed to the area's theme. */
  setArea(areaId: string): void;
  /** Target combat intensity, clamped by the adapter. */
  setIntensity(level: number): void;
  /** Advance any time-based mixing by the frame delta, in seconds. */
  tick(dt: number): void;
  stinger(kind: AudioStingerKind): void;
  /** Briefly lower the music bed, by an optional depth in decibels. */
  duck(depthDb?: number): void;

  // Weapon and movement cues.
  swing(heavy?: boolean): void;
  spin(): void;
  javelin(): void;
  deflect(): void;
  hit(): void;
  crit(): void;
  shatter(): void;
  bolt(): void;
  hurt(): void;
  shieldBlock(): void;
  dodge(): void;
  perfectDodge(): void;
  push(): void;
  key(): void;

  // Menu cues.
  uiMove(): void;
  uiConfirm(): void;
  uiBack(): void;

  // Pickup, progression and boss cues.
  relic(): void;
  heal(): void;
  door(): void;
  riposte(): void;
  roar(): void;
  die(): void;
  win(): void;

  /** Start the looping procedural score. */
  startDrone(): void;
}

/** A silent adapter for headless runs and tests: every cue is accepted and ignored. */
export function createNullAudio(): AudioCues {
  const noop = (): undefined => undefined;
  return {
    unlock: noop,
    setMuted: noop,
    setVolume: noop,
    setMusicVolume: noop,
    setSfxVolume: noop,
    setPaused: noop,
    setArea: noop,
    setIntensity: noop,
    tick: noop,
    stinger: noop,
    duck: noop,
    swing: noop,
    spin: noop,
    javelin: noop,
    deflect: noop,
    hit: noop,
    crit: noop,
    shatter: noop,
    bolt: noop,
    hurt: noop,
    shieldBlock: noop,
    dodge: noop,
    perfectDodge: noop,
    push: noop,
    key: noop,
    uiMove: noop,
    uiConfirm: noop,
    uiBack: noop,
    relic: noop,
    heal: noop,
    door: noop,
    riposte: noop,
    roar: noop,
    die: noop,
    win: noop,
    startDrone: noop,
  };
}
