export type Hud = {
  hp: (current: number, max: number) => void;
  boss: (current: number, max: number, show: boolean) => void;
  key: (show: boolean) => void;
  objective: (text: string) => void;
  banner: (text: string, show: boolean) => void;
  title: (show: boolean) => void;
  ready: (text: string) => void;
  grade: (text: string) => void;
  backend: (text: string) => void;
};

export function bindHud(): Hud {
  const pips = document.getElementById('pips')!;
  const marks: HTMLElement[] = [];
  for (let i = 0; i < 6; i++) {
    const pip = document.createElement('i');
    pips.append(pip);
    marks.push(pip);
  }
  const boss = document.getElementById('boss')!;
  const bossFill = document.getElementById('boss-fill')!;
  const key = document.getElementById('key')!;
  const objective = document.getElementById('objective')!;
  const banner = document.getElementById('banner')!;
  const title = document.getElementById('title')!;
  const ready = document.getElementById('title-ready')!;
  const grade = document.getElementById('post-toggle')!;
  const backend = document.getElementById('backend')!;

  return {
    hp: (current) => {
      marks.forEach((pip, i) => pip.classList.toggle('on', i < current));
    },
    boss: (current, max, show) => {
      boss.hidden = !show;
      bossFill.style.width = `${Math.max(0, (current / max) * 100)}%`;
    },
    key: (show) => key.classList.toggle('on', show),
    objective: (text) => {
      objective.textContent = text;
    },
    banner: (text, show) => {
      banner.hidden = !show;
      banner.textContent = text;
    },
    title: (show) => {
      title.hidden = !show;
    },
    ready: (text) => {
      ready.textContent = text;
    },
    grade: (text) => {
      grade.textContent = text;
    },
    backend: (text) => {
      backend.textContent = text;
    },
  };
}
