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
    onBuyUpgrade: (key) => game?.buyMetaUpgrade(key),
    onToggleOpt: (key) => game?.toggleOption(key),
    onPickModal: (idx) => game?.pickModal(idx),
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
