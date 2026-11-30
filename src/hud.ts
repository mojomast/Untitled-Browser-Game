import * as THREE from 'three/webgpu';
import { BOSS, PLAYER } from './config';

export interface TechStatus {
  backend: string;
  clustered: boolean;
  lights: number;
  blur: boolean;
  horde: string;
  particles: number;
  fallback: string;
}

/** DOM HUD. The layout is a proposal placeholder, not a UI decision. */
export class Hud {
  private readonly title: HTMLDivElement;
  private readonly boot: HTMLDivElement;
  private readonly hpFill: HTMLDivElement;
  private readonly hpText: HTMLDivElement;
  private readonly dashFill: HTMLDivElement;
  private readonly objective: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly bossWrap: HTMLDivElement;
  private readonly bossFill: HTMLDivElement;
  private readonly bossName: HTMLDivElement;
  private readonly overlay: HTMLDivElement;
  private readonly tech: HTMLDivElement;
  private readonly boonLayer: HTMLDivElement;
    private bannerUntil = 0;
  private readonly v = new THREE.Vector3();

  constructor() {
    const style = document.createElement('style');
    style.textContent = `
      #ur { position: fixed; inset: 0; pointer-events: none; color: #f6ead8; font-family: "Segoe UI", system-ui, sans-serif; }
      #ur-title { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: radial-gradient(ellipse at center, rgba(28,10,14,0.2), rgba(8,3,6,0.72)); text-align: center; }
      #ur-title h1 { font-family: Palatino, "Palatino Linotype", Georgia, serif; font-weight: 500; letter-spacing: 0.22em;
        font-size: 56px; margin: 0; color: #ffd7b0; text-shadow: 0 0 24px rgba(255,90,30,0.45); }
      #ur-title p { margin: 10px 0 0; letter-spacing: 0.16em; text-transform: uppercase; font-size: 13px; color: #e7b89a; }
      #ur-title .sub { margin-top: 18px; letter-spacing: 0.04em; text-transform: none; font-size: 15px; color: #f3e6d8; }
      #ur-boot { margin-top: 22px; color: #c9a28a; font-size: 13px; }
      #ur-top { position: absolute; top: 16px; left: 18px; right: 18px; display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
      #ur-card { background: rgba(12,6,8,0.72); border: 1px solid rgba(255,120,60,0.35); padding: 10px 12px 12px; min-width: 240px; }
      #ur-kicker { font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: #ff8a4a; }
      #ur-name { font-family: Palatino, Georgia, serif; font-size: 18px; letter-spacing: 0.08em; margin-top: 2px; }
      .bar { margin-top: 8px; height: 10px; background: #2a1418; border: 1px solid rgba(255,180,140,0.25); }
      .bar > div { height: 100%; background: linear-gradient(90deg, #ff5a24, #ffc27a); width: 100%; }
      #ur-hp-text, #ur-dash-label, #ur-obj { font-size: 13px; margin-top: 6px; color: #f0d8c4; }
      #ur-banner { position: absolute; top: 18%; left: 0; right: 0; text-align: center; font-family: Palatino, Georgia, serif;
        font-size: 32px; letter-spacing: 0.12em; color: #ffe1c4; text-shadow: 0 0 16px rgba(255,80,20,0.55); opacity: 0; }
      #ur-boss { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); width: min(420px, 46vw); text-align: center; display: none; }
      #ur-boss .bar > div { background: linear-gradient(90deg, #ff3a2a, #ffd0a0); }
      #ur-overlay { position: absolute; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(6,2,4,0.55); text-align: center; }
      #ur-overlay h2 { font-family: Palatino, Georgia, serif; font-size: 48px; margin: 0; letter-spacing: 0.08em; }
      #ur-overlay p { color: #f0d2be; }
      #ur-help, #ur-tech { position: absolute; left: 18px; right: 18px; font-size: 12px; color: #d9c2b0; }
      #ur-help { bottom: 14px; }
      #ur-tech { bottom: 34px; color: #b99280; }
      #ur-boons { position: absolute; inset: 0; }
      #ur-boons div { position: absolute; transform: translate(-50%, -130%); font-size: 12px; letter-spacing: 0.08em;
        color: #ffe7d0; text-shadow: 0 1px 4px #000; white-space: nowrap; }
    `;
    document.head.appendChild(style);
    const root = document.getElementById('root') ?? document.body;
    const wrap = document.createElement('div');
    wrap.id = 'ur';
    wrap.innerHTML = `
      <div id="ur-title">
        <div id="ur-kicker">proposal</div>
        <h1>UNDERWORLD RUSH</h1>
        <p>a direction for usr-frank</p>
        <p class="sub">Hades-style wave arena · not a team decision</p>
        <div id="ur-boot">Lighting the pit…</div>
      </div>
      <div id="ur-top">
        <div id="ur-card">
          <div id="ur-kicker">you</div>
          <div id="ur-name">Player</div>
          <div class="bar"><div id="ur-hp-fill"></div></div>
          <div id="ur-hp-text"></div>
          <div id="ur-dash-label">Dash-strike</div>
          <div class="bar"><div id="ur-dash-fill"></div></div>
          <div id="ur-obj"></div>
        </div>
      </div>
      <div id="ur-boss"><div id="ur-boss-name"></div><div class="bar"><div id="ur-boss-fill"></div></div></div>
      <div id="ur-banner"></div>
      <div id="ur-overlay"><div><h2 id="ur-ov-title"></h2><p id="ur-ov-body"></p></div></div>
      <div id="ur-boons"></div>
      <div id="ur-tech"></div>
      <div id="ur-help">WASD move · mouse aim · click slash · Space or right-click dash-strike · R restart · L lights · M blur · H shake</div>
    `;
    root.appendChild(wrap);
    this.title = wrap.querySelector('#ur-title') as HTMLDivElement;
    this.boot = wrap.querySelector('#ur-boot') as HTMLDivElement;
    this.hpFill = wrap.querySelector('#ur-hp-fill') as HTMLDivElement;
    this.hpText = wrap.querySelector('#ur-hp-text') as HTMLDivElement;
    this.dashFill = wrap.querySelector('#ur-dash-fill') as HTMLDivElement;
    this.objective = wrap.querySelector('#ur-obj') as HTMLDivElement;
    this.banner = wrap.querySelector('#ur-banner') as HTMLDivElement;
    this.bossWrap = wrap.querySelector('#ur-boss') as HTMLDivElement;
    this.bossFill = wrap.querySelector('#ur-boss-fill') as HTMLDivElement;
    this.bossName = wrap.querySelector('#ur-boss-name') as HTMLDivElement;
    this.overlay = wrap.querySelector('#ur-overlay') as HTMLDivElement;
    this.tech = wrap.querySelector('#ur-tech') as HTMLDivElement;
    this.boonLayer = wrap.querySelector('#ur-boons') as HTMLDivElement;
    this.bossName.textContent = BOSS.name;
  }

  setBoot(text: string): void {
    this.boot.textContent = text;
    this.title.style.display = 'flex';
  }

  clearBoot(): void {
    this.boot.textContent = 'Click or press a key';
  }

  hideTitle(): void {
    this.title.style.display = 'none';
  }

  fail(message: string): void {
    this.title.style.display = 'flex';
    this.boot.textContent = message;
  }

  say(text: string, seconds = 1.4): void {
    this.banner.textContent = text;
    this.banner.style.opacity = '1';
    this.bannerUntil = performance.now() + seconds * 1000;
  }

  update(opts: {
    hp: number;
    dash: number;
    objective: string;
    bossHp: number | null;
    overlay: { title: string; body: string } | null;
    tech: TechStatus;
    boons: { text: string; x: number; y: number; z: number }[];
    camera: THREE.Camera;
  }): void {
    const hpPct = Math.max(0, opts.hp / PLAYER.maxHp);
    this.hpFill.style.width = `${hpPct * 100}%`;
    this.hpText.textContent = `Life ${Math.ceil(opts.hp)} / ${PLAYER.maxHp}`;
    this.dashFill.style.width = `${Math.max(0, Math.min(1, opts.dash)) * 100}%`;
    this.objective.textContent = opts.objective;
    if (opts.bossHp === null) {
      this.bossWrap.style.display = 'none';
    } else {
      this.bossWrap.style.display = 'block';
      this.bossFill.style.width = `${Math.max(0, opts.bossHp / BOSS.maxHp) * 100}%`;
    }
    if (performance.now() > this.bannerUntil) this.banner.style.opacity = '0';
    if (opts.overlay) {
      this.overlay.style.display = 'flex';
      (this.overlay.querySelector('#ur-ov-title') as HTMLElement).textContent = opts.overlay.title;
      (this.overlay.querySelector('#ur-ov-body') as HTMLElement).textContent = opts.overlay.body;
    } else {
      this.overlay.style.display = 'none';
    }
    const t = opts.tech;
    const lightMode = t.clustered ? `Forward+ ${t.lights} lights` : `fallback ${t.lights} lights${t.fallback ? ` · ${t.fallback}` : ''}`;
    this.tech.textContent = `${t.backend} · ${lightMode} · bloom · ${t.blur ? 'motion blur' : 'blur off'} · ${t.horde} · ${t.particles} particles`;
    this.boonLayer.replaceChildren();
    if (opts.overlay) return;
    for (const boon of opts.boons) {
      this.v.set(boon.x, 1.3, boon.z);
      this.v.project(opts.camera);
      if (this.v.z > 1) continue;
      const el = document.createElement('div');
      el.textContent = boon.text;
      el.style.left = `${(this.v.x * 0.5 + 0.5) * window.innerWidth}px`;
      el.style.top = `${(-this.v.y * 0.5 + 0.5) * window.innerHeight}px`;
      this.boonLayer.appendChild(el);
    }
  }
}
