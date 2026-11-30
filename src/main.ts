import { bindHud } from './hud';
import { createGame } from './game';

async function main(): Promise<void> {
  const hud = bindHud();
  const toggle = document.getElementById('post-toggle')!;
  const card = document.getElementById('title-card')!;
  const banner = document.getElementById('banner')!;
  try {
    const game = await createGame(hud);
    toggle.addEventListener('click', (event) => {
      event.stopPropagation();
      game.cycleGrade();
    });
    card.addEventListener('click', () => game.start());
    banner.addEventListener('click', () => game.restart());
  } catch (err) {
    const message = err instanceof Error ? err.message : 'The yard failed to start.';
    hud.ready(message);
    hud.objective(message);
    console.error(err);
  }
}

void main();
