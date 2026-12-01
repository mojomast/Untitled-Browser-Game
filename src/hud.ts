import { pxUrl } from './assets';
import {
  META_UPGRADES,
  upgradeCost,
  type AccessibilityOpts,
  type MetaState,
  type MetaUpgradeKey,
} from './meta';
import { getRelicDef, hasSynergy, type RelicDef, type RelicId } from './relics';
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
};

export type SanctuaryOption = {
  id: 'heal' | 'relic';
  title: string;
  badge: string;
  icon: string;
  desc: string;
};

export type HudCallbacks = {
  onStartRun: (seed: string) => void;
  onDailyRun: () => void;
  onRandomSeed: () => string;
  onRestart: () => void;
  onCycleGrade: () => void;
  onCycleQuality: () => void;
  onBuyUpgrade: (key: MetaUpgradeKey) => void;
  onToggleOpt: (key: keyof Pick<AccessibilityOpts, 'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted'>) => void;
  onPickModal: (index: number) => void;
};

export type Hud = {
  hp: (current: number, max: number, shield: number) => void;
  boss: (name: string, current: number, max: number, show: boolean) => void;
  room: (index: number, total: number, title: string, seed: string, isDaily: boolean) => void;
  combo: (score: number, combo: number, mult: number, timerFrac: number, shards: number) => void;
  weapon: (weapon: WeaponId, javelinFrac: number, spinFrac: number) => void;
  relics: (owned: readonly RelicId[]) => void;
  objective: (text: string) => void;
  help: (gamepad: boolean) => void;
  title: (show: boolean, seed: string, meta: MetaState, opts: AccessibilityOpts) => void;
  ready: (text: string) => void;
  grade: (text: string) => void;
  quality: (text: string) => void;
  backend: (text: string) => void;
  refreshMeta: (meta: MetaState, opts: AccessibilityOpts) => void;
  showRelicOffer: (offers: RelicDef[], owned: readonly RelicId[], selected: number) => void;
  showSanctuaryOffer: (options: SanctuaryOption[], selected: number) => void;
  hideModal: () => void;
  setModalSelection: (index: number) => void;
  showRecap: (data: RecapData, meta: MetaState) => void;
  hideRecap: () => void;
  spawnFloatText: (screenX: number, screenY: number, text: string, cls?: string) => void;
  setDoorLabels: (labels: { x: number; y: number; title: string; reward: string }[]) => void;
  flashRoomBanner: (title: string, sub: string) => void;
};

export function bindHud(cb: HudCallbacks): Hud {
  const pipsEl = document.getElementById('pips')!;
  const shieldsEl = document.getElementById('shields')!;
  const roomBadge = document.getElementById('room-badge')!;
  const seedBadge = document.getElementById('seed-badge')!;
  const relicTray = document.getElementById('relic-tray')!;
  const scoreEl = document.getElementById('score-val')!;
  const shardEl = document.getElementById('shard-val')!;
  const comboWrap = document.getElementById('combo-wrap')!;
  const comboVal = document.getElementById('combo-val')!;
  const comboFill = document.getElementById('combo-fill')!;
  const bossWrap = document.getElementById('boss')!;
  const bossName = document.getElementById('boss-name')!;
  const bossFill = document.getElementById('boss-fill')!;
  const weaponIcon = document.getElementById('weapon-icon') as HTMLImageElement;
  const weaponName = document.getElementById('weapon-name')!;
  const javelinFill = document.getElementById('javelin-fill')!;
  const spinFill = document.getElementById('spin-fill')!;
  const objective = document.getElementById('objective')!;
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
  const floatLayer = document.getElementById('float-layer')!;
  const doorLayer = document.getElementById('door-layer')!;
  const roomToast = document.getElementById('room-toast')!;
  const roomToastTitle = document.getElementById('room-toast-title')!;
  const roomToastSub = document.getElementById('room-toast-sub')!;

  let lastMaxHp = -1;
  let lastHp = -1;
  let lastShield = -1;
  let lastRelicKey = '';
  let toastTimer = 0;

  gradeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cb.onCycleGrade();
  });
  qualityBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cb.onCycleQuality();
  });
  optsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    optsPop.hidden = !optsPop.hidden;
  });
  playBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cb.onStartRun(seedInput.value.trim());
  });
  dailyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    cb.onDailyRun();
  });
  randBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    seedInput.value = cb.onRandomSeed();
  });

  const bindOptCheck = (id: string, key: keyof Pick<AccessibilityOpts, 'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted'>) => {
    const el = document.getElementById(id) as HTMLInputElement;
    el.addEventListener('change', () => cb.onToggleOpt(key));
    return el;
  };
  const chkShake = bindOptCheck('opt-shake', 'softShake');
  const chkAssist = bindOptCheck('opt-assist', 'assistMode');
  const chkContrast = bindOptCheck('opt-contrast', 'highContrastTelegraphs');
  const chkMute = bindOptCheck('opt-mute', 'muted');

  const renderMeta = (meta: MetaState, opts: AccessibilityOpts) => {
    metaShards.textContent = `${meta.shards} Ember Shards`;
    metaStats.textContent = `Runs: ${meta.runs} · Wins: ${meta.wins} · Best: ${meta.bestScore.toLocaleString()} · Max Combo: ${meta.bestCombo}`;
    metaList.innerHTML = '';
    for (const def of META_UPGRADES) {
      const rank = meta.upgrades[def.key] ?? 0;
      const maxed = rank >= def.maxRank;
      const cost = upgradeCost(def, rank);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'meta-row';
      btn.disabled = maxed || meta.shards < cost;
      btn.innerHTML = `<span class="meta-name">${def.name} <small>${rank}/${def.maxRank}</small></span><span class="meta-desc">${def.desc}</span><span class="meta-cost">${maxed ? 'MAX' : `${cost}◆`}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        cb.onBuyUpgrade(def.key);
      });
      metaList.append(btn);
    }
    chkShake.checked = opts.softShake;
    chkAssist.checked = opts.assistMode;
    chkContrast.checked = opts.highContrastTelegraphs;
    chkMute.checked = opts.muted;
  };

  const setModalSelection = (idx: number) => {
    const cards = modalCards.querySelectorAll<HTMLElement>('.choice-card');
    cards.forEach((c, i) => c.classList.toggle('selected', i === idx));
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
      }
      if (shield !== lastShield) {
        lastShield = shield;
        shieldsEl.innerHTML = '';
        for (let i = 0; i < shield; i++) {
          const s = document.createElement('span');
          s.className = 'shield-pip';
          s.title = 'Aegis Shield';
          shieldsEl.append(s);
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
      seedBadge.textContent = isDaily ? `★ ${seed}` : seed;
    },

    combo: (score, combo, mult, timerFrac, shards) => {
      scoreEl.textContent = Math.floor(score).toLocaleString();
      shardEl.textContent = `${shards}◆`;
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

    help: (gamepad) => {
      helpEl.textContent = gamepad
        ? 'L-Stick move · R-Stick aim · X sword · B spin · A dodge · Y/RB javelin · LB weapon · P style · V quality · R restart'
        : 'WASD move · Mouse aim · LMB/J sword · RMB/K spin · Space dodge · E/L javelin · Tab weapon · P style · V quality · R restart';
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

    grade: (text) => {
      gradeBtn.textContent = `Style: ${text}`;
    },

    quality: (text) => {
      qualityBtn.textContent = `Quality: ${text}`;
    },

    backend: (text) => {
      backendEl.textContent = text;
    },

    refreshMeta: renderMeta,

    showRelicOffer: (offers, owned, selected) => {
      modalTitle.textContent = 'CHOOSE A RELIC · [1 / 2 / 3] OR CLICK';
      modalCards.innerHTML = '';
      offers.forEach((def, idx) => {
        const syn = hasSynergy(def, owned);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `choice-card${syn ? ' synergy' : ''}${idx === selected ? ' selected' : ''}`;
        card.innerHTML = `
          <div class="card-top">
            <span class="card-key">${idx + 1}</span>
            <span class="card-socket">${def.socket} · ${def.tag}</span>
            ${syn ? '<span class="card-syn">SYNERGY!</span>' : ''}
          </div>
          <img src="${pxUrl(def.icon)}" alt="" />
          <h3>${def.name}</h3>
          <p>${def.desc}</p>
          ${def.synergyHint ? `<small>${def.synergyHint}</small>` : ''}
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          cb.onPickModal(idx);
        });
        modalCards.append(card);
      });
      modalWrap.hidden = false;
    },

    showSanctuaryOffer: (options, selected) => {
      modalTitle.textContent = 'LANTERN SANCTUARY · CHOOSE A BLESSING';
      modalCards.innerHTML = '';
      options.forEach((opt, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `choice-card${idx === selected ? ' selected' : ''}`;
        card.innerHTML = `
          <div class="card-top">
            <span class="card-key">${idx + 1}</span>
            <span class="card-socket">${opt.badge}</span>
          </div>
          <img src="${pxUrl(opt.icon)}" alt="" />
          <h3>${opt.title}</h3>
          <p>${opt.desc}</p>
        `;
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          cb.onPickModal(idx);
        });
        modalCards.append(card);
      });
      modalWrap.hidden = false;
    },

    hideModal: () => {
      modalWrap.hidden = true;
    },

    setModalSelection,

    showRecap: (data, meta) => {
      const mins = Math.floor(data.elapsedSec / 60);
      const secs = String(Math.floor(data.elapsedSec % 60)).padStart(2, '0');
      const relicHtml = data.relics.length === 0
        ? '<span class="muted">None collected</span>'
        : data.relics.map((id) => {
          const r = getRelicDef(id);
          return `<span class="recap-relic" title="${r.name}"><img src="${pxUrl(r.icon)}" alt="${r.name}" />${r.name}</span>`;
        }).join('');

      recapBody.innerHTML = `
        <p class="kicker">${data.won ? 'RUN COMPLETE' : 'RUN ENDED'}</p>
        <h2 class="${data.won ? 'win-head' : 'loss-head'}">${data.won ? 'Sovereign Vanquished!' : 'Fallen in the Crypt'}</h2>
        <div class="recap-seed">${data.isDaily ? '★ DAILY SEED: ' : 'SEED: '}<strong>${data.seed}</strong></div>
        <div class="recap-grid">
          <div><span>Score</span><strong>${Math.floor(data.score).toLocaleString()}</strong></div>
          <div><span>Best Score</span><strong>${Math.floor(data.bestScore).toLocaleString()}</strong></div>
          <div><span>Rooms</span><strong>${data.roomsCleared}/${data.totalRooms}</strong></div>
          <div><span>Enemies Slain</span><strong>${data.kills}</strong></div>
          <div><span>Max Combo</span><strong>${data.maxCombo}</strong></div>
          <div><span>Time</span><strong>${mins}:${secs}</strong></div>
        </div>
        <div class="recap-shards">+${data.shardsEarned} Ember Shards Earned (Bank: ${meta.shards}◆)${data.dailyBest !== null ? ` · Daily Best: ${Math.floor(data.dailyBest).toLocaleString()}` : ''}</div>
        <div class="recap-relics">${relicHtml}</div>
        <div class="recap-actions">
          <button type="button" id="recap-retry" class="primary">Play Again [R]</button>
          <button type="button" id="recap-title">Sanctuary & Upgrades</button>
        </div>
      `;
      recapWrap.hidden = false;
      document.getElementById('recap-retry')!.addEventListener('click', (e) => {
        e.stopPropagation();
        cb.onRestart();
      });
      document.getElementById('recap-title')!.addEventListener('click', (e) => {
        e.stopPropagation();
        recapWrap.hidden = true;
        titleWrap.hidden = false;
        renderMeta(meta, {
          softShake: chkShake.checked,
          assistMode: chkAssist.checked,
          highContrastTelegraphs: chkContrast.checked,
          muted: chkMute.checked,
          quality: 'high',
        });
      });
    },

    hideRecap: () => {
      recapWrap.hidden = true;
    },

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
      while (doorLayer.childElementCount > labels.length) {
        doorLayer.lastElementChild!.remove();
      }
      while (doorLayer.childElementCount < labels.length) {
        const div = document.createElement('div');
        div.className = 'door-tag';
        doorLayer.append(div);
      }
      labels.forEach((lbl, idx) => {
        const el = doorLayer.children[idx] as HTMLElement;
        el.style.left = `${Math.round(lbl.x)}px`;
        el.style.top = `${Math.round(lbl.y)}px`;
        el.innerHTML = `<strong>${lbl.title}</strong><span>${lbl.reward}</span>`;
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
