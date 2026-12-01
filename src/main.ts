import { createGame, type Game } from './game';
import { bindHud } from './hud';
import { makeRandomSeed } from './rng';

async function main(): Promise<void> {
  let game: Game | null = null;
  const hud = bindHud({
    onStartRun: (seed) => game?.startRun(seed),
    onDailyRun: () => game?.startDaily(),
    onRandomSeed: () => makeRandomSeed(),
    onRestart: () => game?.restart(),
    onCycleGrade: () => game?.cycleGrade(),
    onCycleQuality: () => game?.cycleQuality(),
    onSetQuality: (tier) => game?.setQuality(tier),
    onSetGrade: (grade) => game?.setGrade(grade),
    onBuyUpgrade: (key) => game?.buyMetaUpgrade(key),
    onToggleOpt: (key) => game?.toggleOption(key),
    onSetVolume: (volume) => game?.setVolume(volume),
    onSetDeadzone: (deadzone) => game?.setDeadzone(deadzone),
    onArmRebind: (action) => game?.armRebind(action),
    onResetBinds: () => game?.resetBinds(),
    onCloseMap: () => game?.closeMap(),
    onSetOath: (id) => game?.setOath(id),
    onToggleModifier: (id) => game?.toggleModifier(id),
    onPickModal: (idx) => game?.pickModal(idx),
    onRequestPause: () => game?.requestPause(),
    onResume: () => game?.resume(),
    onAbandon: () => game?.abandon(),
    onResetCoach: () => game?.resetCoach(),
    onStick: (x, z) => game?.setStick(x, z),
    onTouchAction: (action) => game?.touchAction(action),
  });

  try {
    game = await createGame(hud);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'The dungeon failed to start.';
    hud.ready(message);
    hud.objective(message);
    console.error(err);
  }
}

void main();
