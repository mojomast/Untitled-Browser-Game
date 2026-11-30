import * as THREE from 'three/webgpu';
import { ClusteredLighting } from 'three/addons/lighting/ClusteredLighting.js';
import { EMBER_LIGHTS, FALLBACK_LIGHTS, HORDE_MAX, WORLD } from './config';

interface Managed {
  light: THREE.PointLight;
  score: number;
  on: boolean;
}

/**
 * 100+ dynamic point lights. ClusteredLighting (Forward+) is experimental in r187,
 * so L switches to the stock lighting system and a cap of a few lights.
 */
export class LightField {
  readonly embers: Managed[] = [];
  readonly imps: Managed[] = [];
  readonly rings: Managed[] = [];
  readonly braziers: Managed[] = [];
  readonly player: Managed;
  readonly boss: Managed;

  clusteredOn: boolean;
  private readonly clustered: ClusteredLighting | null;
  private readonly standard: THREE.Lighting;
  fallbackReason = '';

  constructor(
    scene: THREE.Scene,
    private readonly renderer: THREE.WebGPURenderer,
    clustered: ClusteredLighting | null,
    standard: THREE.Lighting,
    startOn: boolean,
  ) {
    this.clustered = clustered;
    this.standard = standard;
    this.clusteredOn = startOn && clustered !== null;
    if (!clustered) this.fallbackReason = 'ClusteredLighting unavailable';

    const make = (color: number, intensity: number, distance: number): Managed => {
      const light = new THREE.PointLight(color, intensity, distance, 2);
      light.castShadow = false;
      scene.add(light);
      return { light, score: 0, on: false };
    };

    for (let i = 0; i < EMBER_LIGHTS; i++) this.embers.push(make(0xff6a2a, 0, 3.3));
    for (let i = 0; i < HORDE_MAX; i++) this.imps.push(make(0xff3a18, 0, 5.4));
    for (let i = 0; i < 12; i++) this.rings.push(make(0xffc080, 0, 6));
    for (let i = 0; i < 3; i++) this.braziers.push(make(0xff8a3a, 0, 7));
    this.player = make(0xffb080, 6, 8);
    this.boss = make(0xff5a20, 0, 10);

    this.applyMode();
  }

  get usingClustered(): boolean {
    return this.clusteredOn && this.clustered !== null;
  }

  toggle(): void {
    if (!this.clustered) return;
    this.clusteredOn = !this.clusteredOn;
    this.applyMode();
  }

  forceFallback(reason: string): void {
    this.clusteredOn = false;
    this.fallbackReason = reason;
    this.applyMode();
  }

  private applyMode(): void {
    if (this.usingClustered && this.clustered) this.renderer.lighting = this.clustered;
    else this.renderer.lighting = this.standard;
  }

  animateEmbers(time: number): void {
    const homes = [0, 0, WORLD.boss.z, WORLD.spawn.z];
    for (let i = 0; i < this.embers.length; i++) {
      const m = this.embers[i];
      const homeZ = homes[i % homes.length];
      const homeX = i % 5 === 0 ? (i % 2 === 0 ? -3 : 3) : 0;
      const rad = 2.2 + (i % 6) * 1.15;
      const speed = 0.22 + (i % 4) * 0.05;
      m.light.position.set(
        homeX + Math.cos(time * speed + i) * rad,
        0.35 + (i % 3) * 0.45 + Math.sin(time * 0.9 + i * 0.7) * 0.25,
        homeZ + Math.sin(time * speed * 0.8 + i * 1.3) * rad * 0.85,
      );
      const palette = [0xff6a2a, 0xff3b5c, 0xffc46b, 0xb45bff, 0xff4a1a];
      m.light.color.setHex(palette[i % palette.length]);
      m.light.intensity = this.usingClustered ? 0.7 : 0.35;
      m.on = true;
      m.score = 1;
    }
  }

  setImp(i: number, x: number, y: number, z: number, on: boolean, score: number, scale: number): void {
    const m = this.imps[i];
    m.light.position.set(x, y, z);
    m.light.intensity = on ? 1.7 * scale : 0;
    m.light.distance = 5.2 + scale;
    m.on = on;
    m.score = score;
  }

  setRing(i: number, x: number, y: number, z: number, on: boolean): void {
    const m = this.rings[i];
    if (!m) return;
    m.light.position.set(x, y, z);
    m.light.intensity = on ? 4.5 : 0;
    m.on = on;
    m.score = on ? 46 : 0;
  }

  setBrazier(i: number, x: number, z: number, lit: boolean): void {
    const m = this.braziers[i];
    m.light.position.set(x, 1.1, z);
    m.light.intensity = lit ? 4.2 : 0.35;
    m.on = true;
    m.score = lit ? 72 : 24;
  }

  setPlayer(x: number, z: number): void {
    this.player.light.position.set(x, 1.2, z);
    this.player.light.intensity = 2.8;
    this.player.on = true;
    this.player.score = 100;
  }

  setBoss(x: number, z: number, on: boolean): void {
    this.boss.light.position.set(x, 1.8, z);
    this.boss.light.intensity = on ? 5.5 : 0.8;
    this.boss.on = true;
    this.boss.score = on ? 90 : 30;
  }

  /** Turn lights on or off. The fallback keeps the highest-scoring handful. */
  apply(): number {
    const all = [
      ...this.embers,
      ...this.imps,
      ...this.rings,
      ...this.braziers,
      this.player,
      this.boss,
    ];
    if (this.usingClustered) {
      let n = 0;
      for (const m of all) {
        const show = m.on && m.light.intensity > 0.05;
        m.light.visible = show;
        if (show) n++;
      }
      return n;
    }
    const ranked = all.filter((m) => m.on && m.light.intensity > 0.05).sort((a, b) => b.score - a.score);
    const keep = new Set(ranked.slice(0, FALLBACK_LIGHTS));
    let n = 0;
    for (const m of all) {
      const show = keep.has(m);
      m.light.visible = show;
      if (show) n++;
    }
    return n;
  }
}
