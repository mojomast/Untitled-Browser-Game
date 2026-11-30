import { bindHud } from './hud';
import { createGame } from './game';
import type { UnlockId } from './meta';

async function main(): Promise<void> {
  const hud = bindHud();
  const toggle = document.getElementById('post-toggle')!;
  const card = document.getElementById('title-card')!;
  const offer = document.getElementById('offer')!;
  const summary = document.getElementById('summary')!;
  const meta = document.getElementById('meta')!;
  try {
    const game = await createGame(hud);
    toggle.addEventListener('click', (event) => {
      event.stopPropagation();
      game.cycleGrade();
    });
    card.addEventListener('click', (event) => {
      if ((event.target as HTMLElement).closest('[data-buy]')) return;
      game.start(false);
    });
    offer.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest('[data-pick]');
      if (!button) return;
      game.pick(Number(button.getAttribute('data-pick')));
    });
    summary.addEventListener('click', () => game.restart());
    meta.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest('[data-buy]');
      if (!button) return;
      event.stopPropagation();
      game.buy(button.getAttribute('data-buy') as UnlockId);
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'The yard failed to start.';
    hud.ready(message);
    hud.objective(message);
    console.error(err);
  }
}

void main();
