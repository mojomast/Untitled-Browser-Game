import { pxUrl } from './adapters/dom/pxurl.ts';
import {
  META_UPGRADES,
  upgradeCost,
  type AccessibilityOpts,
  type MetaState,
  type MetaUpgradeKey,
} from './meta';
import type { QualityTier } from './core/types.ts';
import { DIFFICULTIES, type DifficultyId } from './pacing';
import type { Grade } from './core/types.ts';
import type { TextSpeed } from './story';
import { getRelicDef, hasSynergy, type RelicDef, type RelicId } from './relics';
import { MODIFIERS, OATHS, type ModifierId, type OathId } from './runmods';
import type { MapCell } from './region';
import { ACTION_LABEL, ACTIONS, actionGlyph, type Action, type Binds } from './core/actions.ts';
import type { TouchAction } from './core/types.ts';
import { WEAPONS, type WeaponId } from './tune';

export type RecapData = {
  won: boolean;
  seed: string;
  isDaily: boolean;
  score: number;
  bestScore: number;
  dailyBest: number | null;
  roomsCleared: number;
  totalRooms: number;
  kills: number;
  maxCombo: number;
  elapsedSec: number;
  shardsEarned: number;
  relics: RelicId[];
  grade: string;
  gradeReason: string;
  oathName: string;
  modifierNames: string[];
  boonName: string | null;
  curseName: string | null;
  perfectDodges: number;
  ripostes: number;
  damageTaken: number;
  noHitRooms: number;
  bossName: string;
};

export type SanctuaryOption = {
  id: 'heal' | 'relic';
  title: string;
  badge: string;
  icon: string;
  desc: string;
};

export type WellCard = {
  id: 'drink' | 'ambush';
  title: string;
  badge: string;
  icon: string;
  desc: string;
};

type OptKey = keyof Pick<
  AccessibilityOpts,
  'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted' | 'reducedMotion' | 'hudLarge' | 'touchAlways' | 'rumble'
>;

export type HudCallbacks = {
  onStartRun: (seed: string) => void;
  onDailyRun: () => void;
  onRandomSeed: () => string;
  onRestart: () => void;
  onCycleGrade: () => void;
  onCycleQuality: () => void;
  onSetQuality: (tier: QualityTier) => void;
  onSetGrade: (grade: Grade) => void;
  onBuyUpgrade: (key: MetaUpgradeKey) => void;
  onToggleOpt: (key: OptKey) => void;
  onSetVolume: (volume: number) => void;
  onSetMusicVolume?: (volume: number) => void;
  onSetSfxVolume?: (volume: number) => void;
  onSetDeadzone: (deadzone: number) => void;
  onArmRebind: (action: Action) => void;
  onResetBinds: () => void;
  onCloseMap: () => void;
  onSetOath: (id: OathId) => void;
  onToggleModifier: (id: ModifierId) => void;
  onPickModal: (index: number) => void;
  onRequestPause: () => void;
  onResume: () => void;
  onAbandon: () => void;
  onResetCoach: () => void;
  onStick: (x: number, z: number) => void;
  onTouchAction: (action: TouchAction) => void;
};

export type Hud = {
  hp: (current: number, max: number, shield: number) => void;
  boss: (name: string, current: number, max: number, show: boolean) => void;
  room: (index: number, total: number, title: string, seed: string, isDaily: boolean) => void;
  combo: (score: number, combo: number, mult: number, timerFrac: number, shards: number, route?: string) => void;
  weapon: (weapon: WeaponId, javelinFrac: number, spinFrac: number) => void;
  focus: (frac: number, ready: boolean) => void;
  tags: (labels: { text: string; risk?: boolean }[]) => void;
  relics: (owned: readonly RelicId[]) => void;
  objective: (text: string) => void;
  coach: (text: string | null) => void;
  help: (line: string) => void;
  chart: (cells: MapCell[]) => void;
  mapOpen: (open: boolean) => void;
  stamina: (current: number, max: number, show: boolean) => void;
  padMove: (dx: number, dy: number) => void;
  padConfirm: () => boolean;
  refreshBinds: (binds: Binds, device: 'key' | 'pad', standard: boolean) => void;
  title: (show: boolean, seed: string, meta: MetaState, opts: AccessibilityOpts) => void;
  ready: (text: string) => void;
  grade: (text: string, id?: Grade) => void;
  quality: (text: string, id?: QualityTier) => void;
  backend: (text: string) => void;
  refreshMeta: (meta: MetaState, opts: AccessibilityOpts) => void;
  bindAudioSettings: (onSetMusicVolume: (volume: number) => void, onSetSfxVolume: (volume: number) => void) => void;
  bindStorySettings: (
    onDifficulty: (id: DifficultyId) => void,
    onTextSpeed: (speed: TextSpeed) => void,
    onJournal: () => void,
    onAchievements: () => void,
  ) => void;
  story: (difficulty: DifficultyId, textSpeed: TextSpeed, cycle: number) => void;
  optionsOpen: () => boolean;
  closeOptions: () => void;
  refreshSetup: (oath: OathId, modifiers: readonly ModifierId[]) => void;
  showRelicOffer: (offers: RelicDef[], owned: readonly RelicId[], selected: number) => void;
  showSanctuaryOffer: (options: SanctuaryOption[], selected: number) => void;
  showWellOffer: (cards: WellCard[], selected: number) => void;
  hideModal: () => void;
  setModalSelection: (index: number) => void;
  showRecap: (data: RecapData, meta: MetaState) => void;
  hideRecap: () => void;
  paused: (show: boolean) => void;
  playing: (on: boolean) => void;
  getSeed: () => string;
  spawnFloatText: (screenX: number, screenY: number, text: string, cls?: string) => void;
  setDoorLabels: (labels: { x: number; y: number; title: string; reward: string }[]) => void;
  flashRoomBanner: (title: string, sub: string) => void;
  quest: (view: QuestView | null) => void;
  sideQuests: (lines: readonly string[]) => void;
  questToast: (kicker: string, title: string, sub: string, voice: string) => void;
  questMarker: (mark: { x: number; y: number; angle: number; edge: boolean } | null) => void;
};

export type QuestView = {
  step: number;
  total: number;
  best: number;
  title: string;
  hint: string;
  /** Next hop, e.g. "East door → Flooded Cloister". */
  next: string;
  /** Screen angle of the waypoint in radians, 0 = right; null hides the arrow. */
  angle: number | null;
};

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch
  ));
}

function focusPad(id: string): void {
  document.querySelectorAll('.pad-focus').forEach((el) => el.classList.remove('pad-focus'));
  document.getElementById(id)?.classList.add('pad-focus');
}

function activePadLayer(): HTMLElement | null {
  const ids = ['opts-popover', 'map-modal', 'pause-modal', 'modal', 'recap-modal', 'title'];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el && !el.hidden) return el;
  }
  return null;
}

export function bindHud(cb: HudCallbacks): Hud {
  const pipsEl = document.getElementById('pips')!;
  const hpTag = document.getElementById('hp-tag')!;
  const shieldsEl = document.getElementById('shields')!;
  const roomBadge = document.getElementById('room-badge')!;
  const seedBadge = document.getElementById('seed-badge')!;
  const runTags = document.getElementById('run-tags')!;
  const relicTray = document.getElementById('relic-tray')!;
  const scoreEl = document.getElementById('score-val')!;
  const shardEl = document.getElementById('shard-val')!;
  const comboWrap = document.getElementById('combo-wrap')!;
  const comboVal = document.getElementById('combo-val')!;
  const comboFill = document.getElementById('combo-fill')!;
  const bossWrap = document.getElementById('boss')!;
  const bossName = document.getElementById('boss-name')!;
  const bossFill = document.getElementById('boss-fill')!;
  const weaponBox = document.getElementById('weapon-box')!;
  const weaponIcon = document.getElementById('weapon-icon') as HTMLImageElement;
  const weaponName = document.getElementById('weapon-name')!;
  const javelinFill = document.getElementById('javelin-fill')!;
  const spinFill = document.getElementById('spin-fill')!;
  const focusFill = document.getElementById('focus-fill')!;
  const riposteLabel = document.getElementById('riposte-label')!;
  const objective = document.getElementById('objective')!;
  const coachEl = document.getElementById('coach')!;
  const coachText = document.getElementById('coach-text')!;
  const helpEl = document.getElementById('help')!;
  const gradeBtn = document.getElementById('post-toggle')!;
  const qualityBtn = document.getElementById('quality-toggle')!;
  const optsBtn = document.getElementById('opts-toggle')!;
  const optsPop = document.getElementById('opts-popover')!;
  const backendEl = document.getElementById('backend')!;
  const titleWrap = document.getElementById('title')!;
  const readyEl = document.getElementById('title-ready')!;
  const seedInput = document.getElementById('seed-input') as HTMLInputElement;
  const playBtn = document.getElementById('play-btn')!;
  const dailyBtn = document.getElementById('daily-btn')!;
  const randBtn = document.getElementById('rand-btn')!;
  const metaList = document.getElementById('meta-list')!;
  const metaShards = document.getElementById('meta-shards')!;
  const metaStats = document.getElementById('meta-stats')!;
  const modalWrap = document.getElementById('choice-modal')!;
  const modalTitle = document.getElementById('choice-title')!;
  const modalCards = document.getElementById('choice-cards')!;
  const recapWrap = document.getElementById('recap-modal')!;
  const recapBody = document.getElementById('recap-body')!;
  const pauseWrap = document.getElementById('pause-modal')!;
  const floatLayer = document.getElementById('float-layer')!;
  const doorLayer = document.getElementById('door-layer')!;
  const roomToast = document.getElementById('room-toast')!;
  const roomToastTitle = document.getElementById('room-toast-title')!;
  const roomToastSub = document.getElementById('room-toast-sub')!;
  const questEl = document.getElementById('quest')!;
  const questStep = document.getElementById('quest-step')!;
  const questBest = document.getElementById('quest-best')!;
  const questTitle = document.getElementById('quest-title')!;
  const questHintEl = document.getElementById('quest-hint')!;
  const questNext = document.getElementById('quest-next-text')!;
  const sideQuestLines = document.getElementById('side-quest-lines')!;
  const questArrow = document.getElementById('quest-arrow')!;
  const questToastEl = document.getElementById('quest-toast')!;
  const questMarkerEl = document.getElementById('quest-marker')!;
  const questMarkerGlyph = questMarkerEl.firstElementChild as HTMLElement;
  const mapQuest = document.getElementById('map-quest')!;
  let questToastTimer = 0;
  let lastQuestKey = '';
  let lastSideQuestKey = '';
  const oathList = document.getElementById('oath-list')!;
  const modList = document.getElementById('mod-list')!;
  const titleRunMode = document.getElementById('title-run-mode')!;
  const difficultyEls = ['opt-difficulty', 'set-difficulty'].map((id) => document.getElementById(id) as HTMLSelectElement);
  const textSpeedEls = ['opt-textspeed', 'set-textspeed'].map((id) => document.getElementById(id) as HTMLSelectElement);
  let handleDifficulty: (id: DifficultyId) => void = () => undefined;
  let handleTextSpeed: (speed: TextSpeed) => void = () => undefined;
  let handleJournal = (): void => undefined;
  let handleAchievements = (): void => undefined;
  for (const el of difficultyEls) {
    el.addEventListener('change', () => handleDifficulty(el.value as DifficultyId));
  }
  for (const el of textSpeedEls) {
    el.addEventListener('change', () => handleTextSpeed(el.value as TextSpeed));
  }
  for (const id of ['journal-btn', 'title-journal-btn']) {
    document.getElementById(id)!.addEventListener('click', (e) => {
      stop(e);
      handleJournal();
    });
  }
  document.getElementById('title-achievements-btn')!.addEventListener('click', (e) => {
    stop(e);
    handleAchievements();
  });

  let lastMaxHp = -1;
  let lastHp = -1;
  let lastShield = -1;
  let lastRelicKey = '';
  let lastTagKey = '';
  let lastCoach = '\0';
  let toastTimer = 0;
  let latestOpts: AccessibilityOpts | null = null;

  const stop = (e: Event) => e.stopPropagation();

  gradeBtn.addEventListener('click', (e) => {
    stop(e);
    cb.onCycleGrade();
  });
  qualityBtn.addEventListener('click', (e) => {
    stop(e);
    cb.onCycleQuality();
  });
  optsBtn.addEventListener('click', (e) => {
    stop(e);
    optsPop.hidden = !optsPop.hidden;
    optsBtn.setAttribute('aria-expanded', optsPop.hidden ? 'false' : 'true');
  });
  document.getElementById('pause-btn')!.addEventListener('click', (e) => {
    stop(e);
    cb.onRequestPause();
  });
  document.getElementById('resume-btn')!.addEventListener('click', (e) => {
    stop(e);
    cb.onResume();
  });
  document.getElementById('abandon-btn')!.addEventListener('click', (e) => {
    stop(e);
    cb.onAbandon();
  });
  document.getElementById('reset-coach')!.addEventListener('click', (e) => {
    stop(e);
    cb.onResetCoach();
  });
  playBtn.addEventListener('click', (e) => {
    stop(e);
    cb.onStartRun(seedInput.value.trim());
  });
  dailyBtn.addEventListener('click', (e) => {
    stop(e);
    cb.onDailyRun();
  });
  randBtn.addEventListener('click', (e) => {
    stop(e);
    seedInput.value = cb.onRandomSeed();
  });

  const tabs: [string, string][] = [
    ['tab-venture', 'panel-venture'],
    ['tab-sanctuary', 'panel-sanctuary'],
    ['tab-codex', 'panel-codex'],
    ['tab-settings', 'panel-settings'],
  ];
  for (const [tabId, panelId] of tabs) {
    document.getElementById(tabId)!.addEventListener('click', (e) => {
      stop(e);
      for (const [otherTab, otherPanel] of tabs) {
        const on = otherTab === tabId;
        document.getElementById(otherTab)!.setAttribute('aria-selected', on ? 'true' : 'false');
        document.getElementById(otherPanel)!.hidden = !on;
      }
      void panelId;
    });
  }

  for (const oath of OATHS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'oath-card pad-target';
    btn.dataset.oath = oath.id;
    btn.setAttribute('aria-pressed', oath.id === 'unbound' ? 'true' : 'false');
    btn.innerHTML = `<strong>${esc(oath.name)}</strong><span>${esc(oath.blurb)}</span><span>${esc(oath.risk)} · ${esc(oath.reward)}</span>`;
    btn.addEventListener('click', (e) => {
      stop(e);
      cb.onSetOath(oath.id);
    });
    oathList.append(btn);
  }
  for (const mod of MODIFIERS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mod-chip pad-target';
    btn.dataset.mod = mod.id;
    btn.setAttribute('aria-pressed', 'false');
    btn.textContent = `${mod.name}: ${mod.blurb}`;
    btn.addEventListener('click', (e) => {
      stop(e);
      cb.onToggleModifier(mod.id);
    });
    modList.append(btn);
  }

  const checks: [string, OptKey][] = [
    ['opt-shake', 'softShake'],
    ['pause-shake', 'softShake'],
    ['set-shake', 'softShake'],
    ['opt-assist', 'assistMode'],
    ['pause-assist', 'assistMode'],
    ['set-assist', 'assistMode'],
    ['opt-contrast', 'highContrastTelegraphs'],
    ['pause-contrast', 'highContrastTelegraphs'],
    ['set-contrast', 'highContrastTelegraphs'],
    ['opt-mute', 'muted'],
    ['pause-mute', 'muted'],
    ['set-mute', 'muted'],
    ['opt-motion', 'reducedMotion'],
    ['pause-motion', 'reducedMotion'],
    ['set-motion', 'reducedMotion'],
    ['pause-hud', 'hudLarge'],
    ['set-hud', 'hudLarge'],
    ['set-touch', 'touchAlways'],
    ['set-rumble', 'rumble'],
    ['pause-rumble', 'rumble'],
  ];
  const checkEls = new Map<string, HTMLInputElement>();
  for (const [id, key] of checks) {
    const el = document.getElementById(id) as HTMLInputElement;
    checkEls.set(id, el);
    el.addEventListener('change', () => cb.onToggleOpt(key));
  }

  const volumeEls = ['opt-volume', 'pause-volume', 'set-volume'].map((id) => document.getElementById(id) as HTMLInputElement);
  for (const el of volumeEls) {
    el.addEventListener('input', () => cb.onSetVolume(Number(el.value) / 100));
  }
  let handleMusicVolume = (volume: number): void => cb.onSetMusicVolume?.(volume);
  let handleSfxVolume = (volume: number): void => cb.onSetSfxVolume?.(volume);
  const musicEls = ['opt-music', 'pause-music', 'set-music'].map((id) => document.getElementById(id) as HTMLInputElement);
  const sfxEls = ['opt-sfx', 'pause-sfx', 'set-sfx'].map((id) => document.getElementById(id) as HTMLInputElement);
  for (const el of musicEls) {
    el.addEventListener('input', () => handleMusicVolume(Number(el.value) / 100));
  }
  for (const el of sfxEls) {
    el.addEventListener('input', () => handleSfxVolume(Number(el.value) / 100));
  }
  for (const id of ['set-deadzone', 'pause-deadzone']) {
    const el = document.getElementById(id) as HTMLInputElement;
    el.addEventListener('input', () => cb.onSetDeadzone(Number(el.value) / 100));
  }
  const bindList = document.getElementById('bind-list')!;
  const paintBinds = (binds: Binds, device: 'key' | 'pad', standard: boolean) => {
    bindList.replaceChildren();
    for (const action of ACTIONS) {
      const row = document.createElement('div');
      row.className = 'bind-row';
      const name = document.createElement('span');
      name.textContent = ACTION_LABEL[action];
      const keyBtn = document.createElement('button');
      keyBtn.type = 'button';
      keyBtn.className = 'secondary pad-target';
      keyBtn.textContent = actionGlyph(action, 'key', true, binds);
      keyBtn.addEventListener('click', (e) => {
        stop(e);
        cb.onArmRebind(action);
        keyBtn.textContent = '…';
      });
      const padBtn = document.createElement('button');
      padBtn.type = 'button';
      padBtn.className = 'secondary pad-target';
      padBtn.textContent = actionGlyph(action, 'pad', standard, binds);
      padBtn.addEventListener('click', (e) => {
        stop(e);
        cb.onArmRebind(action);
        padBtn.textContent = '…';
      });
      row.append(name, keyBtn, padBtn);
      bindList.append(row);
    }
    void device;
  };
  document.getElementById('reset-binds')!.addEventListener('click', (e) => {
    stop(e);
    cb.onResetBinds();
  });
  document.getElementById('map-close')!.addEventListener('click', (e) => {
    stop(e);
    cb.onCloseMap();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      stop(e);
      cb.onSetQuality(btn.dataset.q as QualityTier);
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-g]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      stop(e);
      cb.onSetGrade(btn.dataset.g as Grade);
    });
  });

  const stick = document.getElementById('stick')!;
  const knob = document.getElementById('knob')!;
  let stickId: number | null = null;
  const moveStick = (clientX: number, clientY: number) => {
    const rect = stick.getBoundingClientRect();
    const dx0 = clientX - (rect.left + rect.width / 2);
    const dy0 = clientY - (rect.top + rect.height / 2);
    const max = rect.width * 0.34;
    const mag = Math.hypot(dx0, dy0) || 1;
    const clamped = Math.min(max, mag);
    const dx = (dx0 / mag) * clamped;
    const dy = (dy0 / mag) * clamped;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    cb.onStick(dx / max, dy / max);
  };
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = null;
    knob.style.transform = 'translate(0px, 0px)';
    cb.onStick(0, 0);
  };
  stick.addEventListener('pointerdown', (e) => {
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    moveStick(e.clientX, e.clientY);
  });
  stick.addEventListener('pointermove', (e) => {
    if (e.pointerId === stickId) moveStick(e.clientX, e.clientY);
  });
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);

  document.querySelectorAll<HTMLButtonElement>('#touch-pad button').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stop(e);
      cb.onTouchAction(btn.dataset.act as TouchAction);
    });
  });

  const coarse = window.matchMedia('(pointer: coarse)');
  const applyTouch = () => {
    const show = Boolean(latestOpts?.touchAlways) || coarse.matches || window.innerWidth < 860;
    document.body.classList.toggle('show-touch', show);
    document.getElementById('touch')!.setAttribute('aria-hidden', show ? 'false' : 'true');
  };
  window.addEventListener('resize', applyTouch);
  coarse.addEventListener('change', applyTouch);

  const applyChrome = (opts: AccessibilityOpts) => {
    latestOpts = opts;
    document.body.classList.toggle('reduced-motion', opts.reducedMotion);
    document.body.classList.toggle('hud-lg', opts.hudLarge);
    const flag: Record<OptKey, boolean> = {
      softShake: opts.softShake,
      assistMode: opts.assistMode,
      highContrastTelegraphs: opts.highContrastTelegraphs,
      muted: opts.muted,
      reducedMotion: opts.reducedMotion,
      hudLarge: opts.hudLarge,
      touchAlways: opts.touchAlways,
      rumble: opts.rumble,
    };
    for (const [id, key] of checks) checkEls.get(id)!.checked = flag[key];
    const pct = String(Math.round(opts.volume * 100));
    for (const el of volumeEls) if (el.value !== pct && document.activeElement !== el) el.value = pct;
    const audioOpts = opts as AccessibilityOpts & { musicVolume?: number; sfxVolume?: number };
    const musicPct = String(Math.round((audioOpts.musicVolume ?? 0.8) * 100));
    const sfxPct = String(Math.round((audioOpts.sfxVolume ?? 0.8) * 100));
    for (const el of musicEls) if (el.value !== musicPct && document.activeElement !== el) el.value = musicPct;
    for (const el of sfxEls) if (el.value !== sfxPct && document.activeElement !== el) el.value = sfxPct;
    const dead = String(Math.round(opts.deadzone * 100));
    for (const id of ['set-deadzone', 'pause-deadzone']) {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el && el.value !== dead && document.activeElement !== el) el.value = dead;
    }
    applyTouch();
  };

  const renderMeta = (meta: MetaState, opts: AccessibilityOpts) => {
    applyChrome(opts);
    metaShards.textContent = `${meta.shards} Ember Shards`;
    metaStats.textContent = `Runs ${meta.runs} · Wins ${meta.wins} · Best ${meta.bestScore.toLocaleString()} · Max combo ${meta.bestCombo}`;
    metaList.innerHTML = '';
    for (const def of META_UPGRADES) {
      const rank = meta.upgrades[def.key] ?? 0;
      const maxed = rank >= def.maxRank;
      const cost = upgradeCost(def, rank);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'meta-row pad-target';
      btn.disabled = maxed || meta.shards < cost;
      btn.innerHTML = `<span class="meta-name">${esc(def.name)} <small>${rank}/${def.maxRank}</small></span><span class="meta-desc">${esc(def.desc)}</span><span class="meta-cost">${maxed ? 'MAX' : `${cost} ◆`}</span>`;
      btn.addEventListener('click', (e) => {
        stop(e);
        cb.onBuyUpgrade(def.key);
      });
      metaList.append(btn);
    }
  };

  const setModalSelection = (idx: number) => {
    modalCards.querySelectorAll<HTMLElement>('.choice-card').forEach((card, i) => {
      card.classList.toggle('selected', i === idx);
    });
  };

  const showCards = (title: string, cards: { className: string; html: string }[]) => {
    modalTitle.textContent = title;
    modalCards.innerHTML = '';
    cards.forEach((spec, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = spec.className;
      card.innerHTML = spec.html;
      card.addEventListener('click', (e) => {
        stop(e);
        cb.onPickModal(idx);
      });
      modalCards.append(card);
    });
    modalWrap.hidden = false;
  };

  return {
    hp: (current, max, shield) => {
      if (max !== lastMaxHp || current !== lastHp) {
        lastMaxHp = max;
        lastHp = current;
        pipsEl.innerHTML = '';
        for (let i = 0; i < max; i++) {
          const pip = document.createElement('i');
          if (i < current) pip.className = 'on';
          pipsEl.append(pip);
        }
        const low = max > 0 && current > 0 && current / max <= 0.34;
        pipsEl.classList.toggle('low', low);
        hpTag.hidden = !low;
      }
      if (shield !== lastShield) {
        lastShield = shield;
        shieldsEl.innerHTML = '';
        for (let i = 0; i < shield; i++) {
          const pip = document.createElement('span');
          pip.className = 'shield-pip';
          pip.title = 'Aegis shield';
          shieldsEl.append(pip);
        }
      }
    },

    boss: (name, current, max, show) => {
      bossWrap.hidden = !show;
      if (show) {
        bossName.textContent = name.toUpperCase();
        bossFill.style.width = `${Math.max(0, Math.min(100, (current / Math.max(1, max)) * 100))}%`;
      }
    },

    room: (index, total, title, seed, isDaily) => {
      roomBadge.textContent = `ROOM ${index + 1}/${total} · ${title.toUpperCase()}`;
      seedBadge.textContent = isDaily ? `DAILY ${seed}` : seed;
    },

    combo: (score, combo, mult, timerFrac, shards, route = '') => {
      scoreEl.textContent = Math.floor(score).toLocaleString();
      shardEl.textContent = `${shards} ◆`;
      comboWrap.hidden = combo < 1;
      if (combo >= 1) {
        const name = route === 'LLL' ? 'CRESCENT'
          : route === 'LLH' ? 'LAUNCH'
            : route === 'HL' ? 'CRUSH'
              : route === 'HH' ? 'SLAM'
                : route === 'C' ? 'CHARGE'
                  : route === 'DH' ? 'DIVE'
                    : route === 'D' ? 'DASH'
                      : route;
        comboVal.textContent = name ? `${combo} HIT · ${name} · x${mult.toFixed(1)}` : `${combo} HIT · x${mult.toFixed(1)}`;
        comboFill.style.width = `${Math.max(0, Math.min(100, timerFrac * 100))}%`;
      }
    },

    weapon: (weapon, javelinFrac, spinFrac) => {
      const spec = WEAPONS[weapon];
      const iconSrc = pxUrl(spec.icon);
      if (weaponIcon.getAttribute('src') !== iconSrc) weaponIcon.src = iconSrc;
      weaponName.textContent = spec.name;
      javelinFill.style.width = `${Math.round(Math.max(0, Math.min(1, javelinFrac)) * 100)}%`;
      spinFill.style.width = `${Math.round(Math.max(0, Math.min(1, spinFrac)) * 100)}%`;
    },

    focus: (frac, ready) => {
      focusFill.style.width = `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%`;
      weaponBox.classList.toggle('ready', ready);
      riposteLabel.textContent = ready ? 'RIPOSTE' : 'Riposte';
    },

    tags: (labels) => {
      const key = labels.map((label) => `${label.risk ? '!' : ''}${label.text}`).join('|');
      if (key === lastTagKey) return;
      lastTagKey = key;
      runTags.innerHTML = '';
      for (const label of labels) {
        const el = document.createElement('span');
        el.className = label.risk ? 'tag risk' : 'tag';
        el.textContent = label.text;
        runTags.append(el);
      }
    },

    relics: (owned) => {
      const key = owned.join(',');
      if (key === lastRelicKey) return;
      lastRelicKey = key;
      relicTray.innerHTML = '';
      for (const id of owned) {
        const def = getRelicDef(id);
        const img = document.createElement('img');
        img.src = pxUrl(def.icon);
        img.alt = def.name;
        img.title = `${def.name} (${def.socket}) — ${def.desc}`;
        relicTray.append(img);
      }
    },

    objective: (text) => {
      objective.textContent = text;
    },

    coach: (text) => {
      const next = text ?? '';
      if (next === lastCoach) return;
      lastCoach = next;
      coachEl.hidden = next.length === 0;
      coachText.textContent = next;
    },

    help: (line) => {
      helpEl.textContent = line;
    },

    chart: (cells) => {
      const paint = (host: HTMLElement, big: boolean) => {
        host.replaceChildren();
        for (const cell of cells) {
          const el = document.createElement('div');
          el.className = `map-cell ${cell.state}${cell.quest ? ' quest' : ''}${cell.route ? ' route' : ''}`;
          el.style.gridColumn = String(cell.col + 1);
          el.style.gridRow = String(cell.row + 1);
          el.textContent = big
            ? `${cell.quest ? '◆ ' : ''}${cell.mark ? `${cell.mark} ` : ''}${cell.name}`
            : (cell.quest ? '◆' : cell.mark || '·');
          el.title = cell.name;
          host.append(el);
        }
      };
      paint(document.getElementById('minimap')!, false);
      paint(document.getElementById('map-grid')!, true);
    },

    mapOpen: (open) => {
      document.getElementById('map-modal')!.hidden = !open;
      if (open) focusPad('map-close');
    },

    stamina: (current, max, show) => {
      const track = document.getElementById('stamina-track')!;
      track.hidden = !show;
      document.getElementById('stamina-fill')!.style.width = `${Math.max(0, Math.min(100, (current / Math.max(1, max)) * 100))}%`;
    },

    padMove: (dx, dy) => {
      const layer = activePadLayer();
      if (!layer) return;
      const list = [...layer.querySelectorAll<HTMLElement>('.pad-target')].filter((el) => el.offsetParent !== null);
      if (list.length === 0) return;
      const current = list.find((el) => el.classList.contains('pad-focus')) ?? list[0];
      const from = current.getBoundingClientRect();
      let best: HTMLElement | null = null;
      let bestScore = Infinity;
      for (const el of list) {
        if (el === current) continue;
        const box = el.getBoundingClientRect();
        const cx = (box.left + box.width / 2) - (from.left + from.width / 2);
        const cy = (box.top + box.height / 2) - (from.top + from.height / 2);
        const along = dx !== 0 ? cx * dx : cy * dy;
        if (along < 12) continue;
        const lateral = dx !== 0 ? Math.abs(cy) : Math.abs(cx);
        const score = lateral * 1.4 + along;
        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }
      for (const el of list) el.classList.remove('pad-focus');
      const next = best ?? current;
      next.classList.add('pad-focus');
      next.focus();
    },

    padConfirm: () => {
      const layer = activePadLayer();
      if (!layer) return false;
      const picked = layer.querySelector<HTMLElement>('.pad-target.pad-focus')
        ?? layer.querySelector<HTMLElement>('.pad-target');
      if (!picked || picked.offsetParent === null) return false;
      if (picked instanceof HTMLSelectElement) {
        picked.selectedIndex = (picked.selectedIndex + 1) % picked.options.length;
        picked.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }
      picked.click();
      return true;
    },

    refreshBinds: (binds, device, standard) => {
      paintBinds(binds, device, standard);
    },

    title: (show, seed, meta, opts) => {
      titleWrap.hidden = !show;
      if (show) {
        seedInput.value = seed;
        renderMeta(meta, opts);
      }
    },

    ready: (text) => {
      readyEl.textContent = text;
    },

    grade: (text, id) => {
      gradeBtn.textContent = `Style: ${text}`;
      if (!id) return;
      document.querySelectorAll<HTMLButtonElement>('[data-g]').forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.g === id ? 'true' : 'false');
      });
    },

    quality: (text, id) => {
      qualityBtn.textContent = `Quality: ${text}`;
      if (!id) return;
      document.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.q === id ? 'true' : 'false');
      });
    },

    backend: (text) => {
      backendEl.textContent = text;
    },

    refreshMeta: renderMeta,

    bindAudioSettings: (onSetMusicVolume, onSetSfxVolume) => {
      handleMusicVolume = onSetMusicVolume;
      handleSfxVolume = onSetSfxVolume;
    },

    bindStorySettings: (onDifficulty, onTextSpeed, onJournal, onAchievements) => {
      handleDifficulty = onDifficulty;
      handleTextSpeed = onTextSpeed;
      handleJournal = onJournal;
      handleAchievements = onAchievements;
    },

    story: (difficulty, textSpeed, cycle) => {
      for (const el of difficultyEls) el.value = difficulty;
      for (const el of textSpeedEls) el.value = textSpeed;
      const mode = DIFFICULTIES.find((entry) => entry.id === difficulty) ?? DIFFICULTIES[1]!;
      titleRunMode.textContent = `${mode.name} · applies to the next run${cycle > 0 ? ` · NG+ ${cycle}` : ''}`;
    },

    optionsOpen: () => !optsPop.hidden,
    closeOptions: () => {
      optsPop.hidden = true;
      optsBtn.setAttribute('aria-expanded', 'false');
    },

    refreshSetup: (oath, modifiers) => {
      document.querySelectorAll<HTMLButtonElement>('.oath-card').forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.oath === oath ? 'true' : 'false');
      });
      document.querySelectorAll<HTMLButtonElement>('.mod-chip').forEach((btn) => {
        btn.setAttribute('aria-pressed', modifiers.includes(btn.dataset.mod as ModifierId) ? 'true' : 'false');
      });
    },

    showRelicOffer: (offers, owned, selected) => {
      showCards('CHOOSE A RELIC · 1 / 2 / 3 OR CLICK', offers.map((def, idx) => {
        const syn = hasSynergy(def, owned);
        return {
          className: `choice-card pad-target${syn ? ' synergy' : ''}${idx === selected ? ' selected' : ''}`,
          html: `
            <div class="card-top">
              <span class="card-key">${idx + 1}</span>
              <span class="card-socket">${esc(def.socket)} · ${esc(def.tag)}</span>
              ${syn ? '<span class="card-syn">SYNERGY</span>' : ''}
            </div>
            <img src="${pxUrl(def.icon)}" alt="" />
            <h3>${esc(def.name)}</h3>
            <p>${esc(def.desc)}</p>
            ${def.synergyHint ? `<small>${esc(def.synergyHint)}</small>` : ''}
          `,
        };
      }));
    },

    showSanctuaryOffer: (options, selected) => {
      showCards('LANTERN SANCTUARY · CHOOSE A BLESSING', options.map((opt, idx) => ({
        className: `choice-card pad-target${idx === selected ? ' selected' : ''}`,
        html: `
          <div class="card-top"><span class="card-key">${idx + 1}</span><span class="card-socket">${esc(opt.badge)}</span></div>
          <img src="${pxUrl(opt.icon)}" alt="" />
          <h3>${esc(opt.title)}</h3>
          <p>${esc(opt.desc)}</p>
        `,
      })));
    },

    showWellOffer: (cards, selected) => {
      showCards('MOONWELL · A BOON WITH A CURSE, OR A FIGHT', cards.map((opt, idx) => ({
        className: `choice-card pad-target${idx === selected ? ' selected' : ''}`,
        html: `
          <div class="card-top"><span class="card-key">${idx + 1}</span><span class="card-socket">${esc(opt.badge)}</span></div>
          <img src="${pxUrl(opt.icon)}" alt="" />
          <h3>${esc(opt.title)}</h3>
          <p>${esc(opt.desc)}</p>
        `,
      })));
    },

    hideModal: () => {
      modalWrap.hidden = true;
    },

    setModalSelection,

    showRecap: (data, meta) => {
      const mins = Math.floor(data.elapsedSec / 60);
      const secs = String(Math.floor(data.elapsedSec % 60)).padStart(2, '0');
      const relicHtml = data.relics.length === 0
        ? '<span class="fine">No relics</span>'
        : data.relics.map((id) => {
          const relic = getRelicDef(id);
          return `<span class="recap-relic"><img src="${pxUrl(relic.icon)}" alt="" />${esc(relic.name)}</span>`;
        }).join('');
      const mods = data.modifierNames.length ? data.modifierNames.map(esc).join(', ') : 'None';
      const pact = data.boonName
        ? `${esc(data.boonName)} / ${esc(data.curseName ?? '')}`
        : '—';

      recapBody.innerHTML = `
        <p class="kicker">${data.won ? 'RUN COMPLETE' : 'RUN ENDED'}</p>
        <p class="grade-letter">${esc(data.grade)}</p>
        <h2 class="${data.won ? 'win-head' : 'loss-head'}">${data.won ? `${esc(data.bossName)} fell` : 'The knight fell'}</h2>
        <p class="grade-reason">${esc(data.gradeReason)}</p>
        <div class="recap-seed">${data.isDaily ? 'Daily seed ' : 'Seed '}<strong>${esc(data.seed)}</strong> · ${esc(data.oathName)} · ${mods}</div>
        <div class="recap-grid">
          <div><span>Score</span><strong>${Math.floor(data.score).toLocaleString()}</strong></div>
          <div><span>Best</span><strong>${Math.floor(data.bestScore).toLocaleString()}</strong></div>
          <div><span>Rooms</span><strong>${data.roomsCleared}/${data.totalRooms}</strong></div>
          <div><span>Slain</span><strong>${data.kills}</strong></div>
          <div><span>Max combo</span><strong>${data.maxCombo}</strong></div>
          <div><span>Time</span><strong>${mins}:${secs}</strong></div>
          <div><span>Damage taken</span><strong>${data.damageTaken}</strong></div>
          <div><span>Clean rooms</span><strong>${data.noHitRooms}</strong></div>
          <div><span>Perfect / Riposte</span><strong>${data.perfectDodges} / ${data.ripostes}</strong></div>
        </div>
        <div class="recap-shards">+${data.shardsEarned} Ember Shards (bank ${meta.shards}) · Pact ${pact}${data.dailyBest !== null ? ` · Daily best ${Math.floor(data.dailyBest).toLocaleString()}` : ''}</div>
        <div class="recap-relics">${relicHtml}</div>
        <div class="recap-actions">
          <button type="button" id="recap-retry" class="primary pad-target">Run it back</button>
          <button type="button" id="recap-title" class="secondary pad-target">Sanctuary</button>
        </div>
      `;
      recapWrap.hidden = false;
      focusPad('recap-retry');
      document.getElementById('recap-retry')!.addEventListener('click', (e) => {
        stop(e);
        cb.onRestart();
      });
      document.getElementById('recap-title')!.addEventListener('click', (e) => {
        stop(e);
        recapWrap.hidden = true;
        titleWrap.hidden = false;
        if (latestOpts) renderMeta(meta, latestOpts);
      });
    },

    hideRecap: () => {
      recapWrap.hidden = true;
    },

    paused: (show) => {
      pauseWrap.hidden = !show;
      if (show) focusPad('resume-btn');
    },

    playing: (on) => {
      document.body.classList.toggle('playing', on);
    },

    getSeed: () => seedInput.value.trim(),

    spawnFloatText: (screenX, screenY, text, cls = 'dmg') => {
      const el = document.createElement('div');
      el.className = `float-txt ${cls}`;
      el.textContent = text;
      el.style.left = `${Math.round(screenX)}px`;
      el.style.top = `${Math.round(screenY)}px`;
      floatLayer.append(el);
      window.setTimeout(() => el.remove(), 780);
    },

    setDoorLabels: (labels) => {
      if (labels.length === 0) {
        if (doorLayer.childElementCount > 0) doorLayer.innerHTML = '';
        return;
      }
      while (doorLayer.childElementCount > labels.length) doorLayer.lastElementChild!.remove();
      while (doorLayer.childElementCount < labels.length) {
        const div = document.createElement('div');
        div.className = 'door-tag';
        doorLayer.append(div);
      }
      labels.forEach((label, idx) => {
        const el = doorLayer.children[idx] as HTMLElement;
        el.style.left = `${Math.round(label.x)}px`;
        el.style.top = `${Math.round(label.y)}px`;
        el.replaceChildren();
        const strong = document.createElement('strong');
        strong.textContent = label.title;
        const span = document.createElement('span');
        span.textContent = label.reward;
        el.append(strong, span);
      });
    },

    quest: (view) => {
      if (!view) {
        if (!questEl.hidden) questEl.hidden = true;
        mapQuest.textContent = '';
        lastQuestKey = '';
        return;
      }
      const key = `${view.step}|${view.total}|${view.best}|${view.title}|${view.hint}|${view.next}`;
      if (key !== lastQuestKey) {
        lastQuestKey = key;
        questEl.hidden = false;
        const finished = view.step > view.total;
        questStep.textContent = finished ? 'COMPLETE' : `${view.step}/${view.total}`;
        questBest.textContent = view.best > 0 ? `BEST ${Math.min(view.best, view.total)}/${view.total}` : '';
        questTitle.textContent = view.title;
        questHintEl.textContent = view.hint;
        questNext.textContent = view.next;
        mapQuest.textContent = finished ? `Quest line complete.` : `Quest ${view.step}/${view.total}: ${view.title}. ${view.hint}`;
      }
      questArrow.style.visibility = view.angle === null ? 'hidden' : 'visible';
      if (view.angle !== null) questArrow.style.transform = `rotate(${view.angle.toFixed(2)}rad)`;
    },

    sideQuests: (lines) => {
      const key = lines.join('|');
      if (key === lastSideQuestKey) return;
      lastSideQuestKey = key;
      sideQuestLines.hidden = lines.length === 0;
      sideQuestLines.textContent = lines.join('\n');
    },

    questToast: (kicker, title, sub, voice) => {
      document.getElementById('quest-toast-kicker')!.textContent = kicker;
      document.getElementById('quest-toast-title')!.textContent = title;
      document.getElementById('quest-toast-sub')!.textContent = sub;
      document.getElementById('quest-toast-voice')!.textContent = voice;
      questToastEl.hidden = false;
      questToastEl.classList.remove('fade');
      window.clearTimeout(questToastTimer);
      questToastTimer = window.setTimeout(() => {
        questToastEl.classList.add('fade');
        questToastTimer = window.setTimeout(() => {
          questToastEl.hidden = true;
        }, 450);
      }, 4200);
    },

    questMarker: (mark) => {
      if (!mark) {
        if (!questMarkerEl.hidden) questMarkerEl.hidden = true;
        return;
      }
      questMarkerEl.hidden = false;
      let { x, y, edge } = mark;
      if (!questEl.hidden) {
        // Never sit under the tracker panel: drop just below it and turn to face the door.
        const box = questEl.getBoundingClientRect();
        if (x > box.left - 24 && x < box.right + 24 && y > box.top - 24 && y < box.bottom + 24) {
          y = box.bottom + 26;
          edge = true;
        }
      }
      questMarkerEl.classList.toggle('edge', edge);
      questMarkerEl.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      // ▼ points down at rest; an edge marker turns to face the off-screen door.
      questMarkerGlyph.style.rotate = edge ? `${(mark.angle - Math.PI / 2).toFixed(2)}rad` : '0rad';
    },

    flashRoomBanner: (title, sub) => {
      roomToastTitle.textContent = title;
      roomToastSub.textContent = sub;
      roomToast.hidden = false;
      roomToast.classList.remove('fade');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        roomToast.classList.add('fade');
        window.setTimeout(() => {
          roomToast.hidden = true;
        }, 400);
      }, 2200);
    },
  };
}
