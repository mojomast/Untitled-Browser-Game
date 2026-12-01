import { pxUrl } from './assets';
import {
  META_UPGRADES,
  upgradeCost,
  type AccessibilityOpts,
  type MetaState,
  type MetaUpgradeKey,
} from './meta';
import type { QualityTier } from './particles';
import type { Grade } from './post';
import { getRelicDef, hasSynergy, type RelicDef, type RelicId } from './relics';
import { MODIFIERS, OATHS, type ModifierId, type OathId } from './runmods';
import type { TouchAction } from './input';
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
  'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted' | 'reducedMotion' | 'hudLarge' | 'touchAlways'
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
  combo: (score: number, combo: number, mult: number, timerFrac: number, shards: number) => void;
  weapon: (weapon: WeaponId, javelinFrac: number, spinFrac: number) => void;
  focus: (frac: number, ready: boolean) => void;
  tags: (labels: { text: string; risk?: boolean }[]) => void;
  relics: (owned: readonly RelicId[]) => void;
  objective: (text: string) => void;
  coach: (text: string | null) => void;
  help: (gamepad: boolean) => void;
  title: (show: boolean, seed: string, meta: MetaState, opts: AccessibilityOpts) => void;
  ready: (text: string) => void;
  grade: (text: string, id?: Grade) => void;
  quality: (text: string, id?: QualityTier) => void;
  backend: (text: string) => void;
  refreshMeta: (meta: MetaState, opts: AccessibilityOpts) => void;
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
};

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch
  ));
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
  const oathList = document.getElementById('oath-list')!;
  const modList = document.getElementById('mod-list')!;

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
    btn.className = 'oath-card';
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
    btn.className = 'mod-chip';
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
    };
    for (const [id, key] of checks) checkEls.get(id)!.checked = flag[key];
    const pct = String(Math.round(opts.volume * 100));
    for (const el of volumeEls) if (el.value !== pct && document.activeElement !== el) el.value = pct;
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
      btn.className = 'meta-row';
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

    combo: (score, combo, mult, timerFrac, shards) => {
      scoreEl.textContent = Math.floor(score).toLocaleString();
      shardEl.textContent = `${shards} ◆`;
      comboWrap.hidden = combo < 2;
      if (combo >= 2) {
        comboVal.textContent = `${combo} HIT · x${mult.toFixed(1)}`;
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

    help: (gamepad) => {
      helpEl.textContent = gamepad
        ? 'Stick move · Right stick aim · X attack · B spin · A dodge · Y javelin · Q riposte · LB weapon · Start pause'
        : 'WASD move · Mouse aim · Click / J attack · Right click spin · Space dodge · E javelin · Q riposte · Tab weapon · Esc pause';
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
          className: `choice-card${syn ? ' synergy' : ''}${idx === selected ? ' selected' : ''}`,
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
        className: `choice-card${idx === selected ? ' selected' : ''}`,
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
        className: `choice-card${idx === selected ? ' selected' : ''}`,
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
          <button type="button" id="recap-retry" class="primary">Run it back</button>
          <button type="button" id="recap-title" class="secondary">Sanctuary</button>
        </div>
      `;
      recapWrap.hidden = false;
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
