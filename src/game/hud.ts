import type { MoodId, MoodSpec } from '../render/moods';
import type { QualityTier } from '../render/pipeline';
import { SYNERGIES, type BuildState, type CharmId, type CharmSpec } from './charms';
import { BLESSINGS, type BlessingId, type PlayerSettings, type ProgressionStore } from './progression';

export interface HudCallbacks {
  onQualityChange: (q: QualityTier) => void;
  onMoodChange: (m: MoodId) => void;
  onSettingsChange: (patch: Partial<PlayerSettings>) => void;
  onCharmPick: (id: CharmId) => void;
  onBuyBlessing: (id: BlessingId) => void;
  onNewRun: () => void;
  onReplaySeed: () => void;
}

export interface RecapData {
  won: boolean;
  rank: 'S' | 'A' | 'B' | 'C';
  seed: number;
  moodName: string;
  timeSec: number;
  score: number;
  maxCombo: number;
  kills: number;
  parries: number;
  relics: number;
  shardsEarned: number;
  newBestTime: boolean;
  newBestScore: boolean;
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

export class Hud {
  private hearts: HTMLElement;
  private timerPill: HTMLElement;
  private scorePill: HTMLElement;
  private shardPill: HTMLElement;
  private relicPill: HTMLElement;
  private comboPill: HTMLElement;
  private charmStrip: HTMLElement;
  private boss: HTMLElement;
  private bossFill: HTMLElement;
  private zonePill: HTMLElement;
  private toast: HTMLElement;
  private manual: HTMLElement;
  private title: HTMLElement;
  private titleMeta: HTMLElement;
  private titleBlessings: HTMLElement;
  private charmModal: HTMLElement;
  private charmCards: HTMLElement;
  private end: HTMLElement;
  private endRank: HTMLElement;
  private endKicker: HTMLElement;
  private endTitle: HTMLElement;
  private endBody: HTMLElement;
  private endStats: HTMLElement;
  private endBlessings: HTMLElement;
  private banner: HTMLElement;
  private badge: HTMLElement;
  private settingsDrawer: HTMLElement;
  private moodBtn: HTMLButtonElement;
  private qualityBtn: HTMLButtonElement;
  private optQuality: HTMLSelectElement;
  private optMood: HTMLSelectElement;
  private optShake: HTMLInputElement;
  private optFlash: HTMLInputElement;
  private optContrast: HTMLInputElement;
  private optLargeHud: HTMLInputElement;
  private optGentle: HTMLInputElement;

  private toastUntil = 0;
  private rendererLabel = '';
  private callbacks: HudCallbacks | null = null;
  private currentOffer: CharmSpec[] = [];

  constructor() {
    this.hearts = must('#hearts');
    this.timerPill = must('#timer-pill');
    this.scorePill = must('#score-pill');
    this.shardPill = must('#shard-pill');
    this.relicPill = must('#relic-pill');
    this.comboPill = must('#combo-pill');
    this.charmStrip = must('#charm-strip');
    this.boss = must('#boss');
    this.bossFill = must('#boss-fill');
    this.zonePill = must('#zone-pill');
    this.toast = must('#toast');
    this.manual = must('#manual');
    this.title = must('#title');
    this.titleMeta = must('#title-meta');
    this.titleBlessings = must('#title-blessings');
    this.charmModal = must('#charm-modal');
    this.charmCards = must('#charm-cards');
    this.end = must('#end');
    this.endRank = must('#end-rank');
    this.endKicker = must('#end-kicker');
    this.endTitle = must('#end-title');
    this.endBody = must('#end-body');
    this.endStats = must('#end-stats');
    this.endBlessings = must('#end-blessings');
    this.banner = must('#banner');
    this.badge = must('#badge');
    this.settingsDrawer = must('#settings-drawer');
    this.moodBtn = must('#mood-btn') as HTMLButtonElement;
    this.qualityBtn = must('#quality-btn') as HTMLButtonElement;
    this.optQuality = must('#opt-quality') as HTMLSelectElement;
    this.optMood = must('#opt-mood') as HTMLSelectElement;
    this.optShake = must('#opt-shake') as HTMLInputElement;
    this.optFlash = must('#opt-flash') as HTMLInputElement;
    this.optContrast = must('#opt-contrast') as HTMLInputElement;
    this.optLargeHud = must('#opt-large-hud') as HTMLInputElement;
    this.optGentle = must('#opt-gentle') as HTMLInputElement;

    must('#settings-btn').addEventListener('click', () => this.toggleSettings());
    this.moodBtn.addEventListener('click', () => {
      const order: MoodId[] = ['morning', 'dusk', 'moonlit', 'sunshower'];
      const cur = this.optMood.value as MoodId;
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.callbacks?.onMoodChange(next);
    });
    this.qualityBtn.addEventListener('click', () => {
      const order: QualityTier[] = ['low', 'medium', 'high', 'ultra'];
      const cur = this.optQuality.value as QualityTier;
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.callbacks?.onQualityChange(next);
    });
    this.optQuality.addEventListener('change', () => {
      this.callbacks?.onQualityChange(this.optQuality.value as QualityTier);
    });
    this.optMood.addEventListener('change', () => {
      this.callbacks?.onMoodChange(this.optMood.value as MoodId);
    });
    this.optShake.addEventListener('change', () => {
      this.callbacks?.onSettingsChange({ reducedShake: this.optShake.checked });
    });
    this.optFlash.addEventListener('change', () => {
      this.callbacks?.onSettingsChange({ reducedFlash: this.optFlash.checked });
    });
    this.optContrast.addEventListener('change', () => {
      this.callbacks?.onSettingsChange({ highContrast: this.optContrast.checked });
    });
    this.optLargeHud.addEventListener('change', () => {
      this.callbacks?.onSettingsChange({ largeHud: this.optLargeHud.checked });
    });
    this.optGentle.addEventListener('change', () => {
      this.callbacks?.onSettingsChange({ gentleMode: this.optGentle.checked });
    });
    must('#new-run').addEventListener('click', () => this.callbacks?.onNewRun());
    must('#replay-seed').addEventListener('click', () => this.callbacks?.onReplaySeed());
  }

  bind(callbacks: HudCallbacks): void {
    this.callbacks = callbacks;
  }

  setRenderer(label: string): void {
    this.rendererLabel = label;
    this.badge.textContent = label;
  }

  setPerf(fps: number, gamepad: boolean, seed: number): void {
    const padTag = gamepad ? ' · PAD' : '';
    this.badge.textContent = `${this.rendererLabel} · ${Math.round(fps)} FPS · #${seed}${padTag}`;
  }

  syncSettings(settings: PlayerSettings, quality: QualityTier, mood: MoodSpec): void {
    this.optQuality.value = quality;
    this.qualityBtn.textContent = quality[0].toUpperCase() + quality.slice(1);
    this.optMood.value = mood.id;
    this.moodBtn.textContent = `☀ ${mood.name.split(' ')[0]}`;
    this.optShake.checked = settings.reducedShake;
    this.optFlash.checked = settings.reducedFlash;
    this.optContrast.checked = settings.highContrast;
    this.optLargeHud.checked = settings.largeHud;
    this.optGentle.checked = settings.gentleMode;
    document.body.classList.toggle('large-hud', settings.largeHud);
  }

  toggleSettings(force?: boolean): void {
    this.settingsDrawer.hidden = force !== undefined ? !force : !this.settingsDrawer.hidden;
  }

  showTitle(show: boolean, store?: ProgressionStore): void {
    this.title.hidden = !show;
    if (show && store) this.renderTitleMeta(store);
  }

  renderTitleMeta(store: ProgressionStore): void {
    const d = store.data;
    const best = d.bestTimeSec !== null ? `Best ${formatTime(d.bestTimeSec)}` : 'No clear yet';
    this.titleMeta.textContent = `Sun Shards: ✦ ${d.shards} · Runs: ${d.totalRuns} (${d.victories} wins) · ${best} · High Score: ${d.bestScore}`;
    this.renderBlessingGrid(this.titleBlessings, store);
  }

  private renderBlessingGrid(container: HTMLElement, store: ProgressionStore): void {
    container.innerHTML = '';
    for (const b of BLESSINGS) {
      const rank = store.rank(b.id);
      const maxed = rank >= b.maxRank;
      const price = store.blessingPrice(b.id);
      const canBuy = !maxed && store.data.shards >= price;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'blessing-btn';
      btn.disabled = !canBuy;
      btn.innerHTML = `
        <div class="blessing-top">
          <span>${b.name} (${rank}/${b.maxRank})</span>
          <span>${maxed ? 'MAX' : `✦ ${price}`}</span>
        </div>
        <div class="blessing-desc">${b.desc}</div>
      `;
      btn.addEventListener('click', () => this.callbacks?.onBuyBlessing(b.id));
      container.append(btn);
    }
  }

  setHearts(hp: number, max: number): void {
    if (this.hearts.children.length !== max) {
      this.hearts.innerHTML = '';
      for (let i = 0; i < max; i++) {
        const s = document.createElement('span');
        s.textContent = '♥';
        this.hearts.append(s);
      }
    }
    const nodes = this.hearts.children;
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('on', i < hp);
      nodes[i].classList.toggle('off', i >= hp);
    }
  }

  setRunStats(opts: {
    timeSec: number;
    score: number;
    shards: number;
    relics: number;
    combo: number;
    zone: string;
    moodName: string;
  }): void {
    this.timerPill.textContent = formatTime(opts.timeSec);
    this.scorePill.textContent = `${opts.score} pts`;
    this.shardPill.textContent = `✦ ${opts.shards}`;
    this.relicPill.textContent = `◈ ${opts.relics}/3`;
    this.comboPill.hidden = opts.combo <= 1;
    this.comboPill.textContent = `x${opts.combo} COMBO`;
    this.zonePill.textContent = `${opts.zone} · ${opts.moodName}`;
  }

  setBuild(build: BuildState, charmLookup: (id: CharmId) => CharmSpec): void {
    this.charmStrip.innerHTML = '';
    for (const id of build.charms) {
      const c = charmLookup(id);
      const chip = document.createElement('span');
      chip.className = 'charm-chip';
      chip.textContent = `${c.icon} ${c.name}`;
      this.charmStrip.append(chip);
    }
    for (const synId of build.synergies) {
      const syn = SYNERGIES.find((s) => s.id === synId);
      if (!syn) continue;
      const chip = document.createElement('span');
      chip.className = 'charm-chip synergy';
      chip.textContent = `★ ${syn.name}`;
      this.charmStrip.append(chip);
    }
  }

  setBoss(name: string | null, ratio: number): void {
    this.boss.hidden = name === null;
    if (name !== null) {
      this.bossFill.style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
    }
  }

  showCharmOffer(offer: CharmSpec[], build: BuildState): void {
    this.currentOffer = offer;
    this.charmCards.innerHTML = '';
    offer.forEach((c, idx) => {
      const synMatch = SYNERGIES.find(
        (s) =>
          !build.hasSynergy(s.id) &&
          ((s.pair[0] === c.id && build.has(s.pair[1])) || (s.pair[1] === c.id && build.has(s.pair[0]))),
      );
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'charm-card';
      btn.innerHTML = `
        <div class="charm-head">
          <span class="charm-icon" style="background:${c.color}">${c.icon}</span>
          <span class="charm-slot">[${idx + 1}] ${c.slot}</span>
        </div>
        <div class="charm-title">${c.name}</div>
        <p class="charm-desc">${c.desc}</p>
        ${synMatch ? `<div class="charm-syn-hint">★ Unlocks Duo Synergy: ${synMatch.name}!</div>` : ''}
      `;
      btn.addEventListener('click', () => this.callbacks?.onCharmPick(c.id));
      this.charmCards.append(btn);
    });
    this.charmModal.hidden = false;
  }

  pickOfferIndex(index: number): boolean {
    if (this.charmModal.hidden || !this.currentOffer[index]) return false;
    this.callbacks?.onCharmPick(this.currentOffer[index].id);
    return true;
  }

  hideCharmOffer(): void {
    this.charmModal.hidden = true;
    this.currentOffer = [];
  }

  say(text: string, seconds = 2.8): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastUntil = performance.now() + seconds * 1000;
  }

  tick(): void {
    if (this.toastUntil > 0 && performance.now() > this.toastUntil) {
      this.toast.classList.remove('show');
      this.toastUntil = 0;
    }
  }

  showManual(show: boolean): void {
    this.manual.hidden = !show;
  }

  showRecap(recap: RecapData, store: ProgressionStore): void {
    this.end.hidden = false;
    this.endRank.textContent = recap.rank;
    this.endKicker.textContent = `Seed #${recap.seed} · ${recap.moodName}`;
    this.endTitle.textContent = recap.won ? 'The Moss Warden rests' : 'The garden grows over you';
    const badges: string[] = [];
    if (recap.newBestTime) badges.push('NEW BEST TIME!');
    if (recap.newBestScore) badges.push('NEW HIGH SCORE!');
    this.endBody.textContent =
      (recap.won
        ? `Sanctuary cleared! Earned ✦ ${recap.shardsEarned} Sun Shards (bank: ✦ ${store.data.shards}). `
        : `You kept ✦ ${recap.shardsEarned} Sun Shards (bank: ✦ ${store.data.shards}) toward permanent blessings. `) +
      badges.join(' ');

    this.endStats.innerHTML = `
      <div class="stat-box"><div class="stat-val">${formatTime(recap.timeSec)}</div><div class="stat-lbl">Time</div></div>
      <div class="stat-box"><div class="stat-val">${recap.score}</div><div class="stat-lbl">Score</div></div>
      <div class="stat-box"><div class="stat-val">x${recap.maxCombo}</div><div class="stat-lbl">Max Combo</div></div>
      <div class="stat-box"><div class="stat-val">${recap.relics}/3</div><div class="stat-lbl">Relics</div></div>
    `;
    this.renderBlessingGrid(this.endBlessings, store);
  }

  showBanner(text: string): void {
    this.banner.hidden = false;
    this.banner.textContent = text;
  }

  clearOverlays(): void {
    this.end.hidden = true;
    this.banner.hidden = true;
    this.manual.hidden = true;
    this.charmModal.hidden = true;
    this.settingsDrawer.hidden = true;
  }
}

function must(sel: string): HTMLElement {
  const el = document.querySelector(sel);
  if (!(el instanceof HTMLElement)) throw new Error(`Missing ${sel}`);
  return el;
}
