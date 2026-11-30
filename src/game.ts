import * as THREE from 'three/webgpu';
import { AudioBus } from './audio';
import { Boss } from './boss';
import { CameraRig } from './cameraRig';
import { BRUTE, STEP, WAVES, WORLD } from './config';
import { Feel } from './feel';
import { Hud } from './hud';
import { Horde } from './horde';
import { Input } from './input';
import { LightField } from './lights';
import { Particles } from './particles';
import { Player } from './player';
import { Post } from './post';
import { emptyStrike, type Strike } from './types';
import { World } from './world';

export interface GameParts {
  renderer: THREE.WebGPURenderer;
  camera: THREE.PerspectiveCamera;
  input: Input;
  hud: Hud;
  world: World;
  player: Player;
  horde: Horde;
  boss: Boss;
  particles: Particles;
  audio: AudioBus;
  feel: Feel;
  cam: CameraRig;
  lights: LightField;
  post: Post;
  isWebGPU: boolean;
}

/**
 * One short run: light the braziers, survive three waves, beat the slamming mini-boss.
 * Boons and the boss name are proposal placeholders.
 */
export class Game {
  private readonly aim = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private last = 0;
  private acc = 0;
  private perfFrames = 0;
  private perfStart = 0;
  private readonly heldStrike: Strike = emptyStrike();
  private held = false;
  private started = false;
  private mode: 'play' | 'dead' | 'won' = 'play';
  private phase: 'intro' | 'pit' | 'boss' = 'intro';
  private wave = 0;
  private spawnLeft = 0;
  private brutesLeft = 0;
  private spawnTimer = 0;
  private between = 0;
  private gate2Announced = false;
  private boonName = '';

  constructor(private readonly p: GameParts) {
    this.aim.set(WORLD.spawn.x, 0, WORLD.spawn.z - 4);
    this.p.input.onFirstGesture(() => {
      this.started = true;
      this.p.audio.unlock();
      this.p.hud.hideTitle();
      this.p.input.clearBuffers();
    });
  }

  resize(): void {
    this.p.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.p.camera.updateProjectionMatrix();
    this.p.renderer.setSize(window.innerWidth, window.innerHeight);
    this.p.post.resize();
  }

  frame(now: number): void {
    if (this.last === 0) this.last = now;
    const dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    this.updateAim();

    if (this.p.input.wasPressed('KeyR')) this.reset();
    if (this.p.input.wasPressed('KeyL')) this.p.lights.toggle();
    if (this.p.input.wasPressed('KeyM')) this.p.post.toggleBlur();
    if (this.p.input.wasPressed('KeyH')) this.p.feel.reduced = !this.p.feel.reduced;

    const imp = this.p.horde.consume(this.p.player.x, this.p.player.z);
    this.onImpResults(imp.playerHit, imp.events);

    let simulated = 0;
    if (this.mode === 'play' && this.p.feel.hitstop > 0) {
      this.p.feel.hitstop -= dt;
    } else if (this.mode === 'play') {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= STEP && steps < 12) {
        this.sim(STEP);
        this.acc -= STEP;
        steps += 1;
        simulated += STEP;
        if (this.p.feel.hitstop > 0) {
          this.acc = 0;
          break;
        }
      }
    }
    this.p.feel.decay(dt);

    const strike = this.held ? this.heldStrike : this.p.player.strike;
    this.held = false;
    this.p.horde.prepare(simulated, this.p.player.x, this.p.player.z, strike);
    this.p.horde.compute(this.p.renderer);
    this.p.particles.setDt(dt);
    this.p.particles.compute(this.p.renderer);

    this.p.horde.syncLights((i, x, y, z, on, score, scale) => {
      this.p.lights.setImp(i, x, y, z, on, score, scale);
    }, this.p.player.x, this.p.player.z);
    this.p.boss.syncLight(this.p.lights);
    this.p.lights.setPlayer(this.p.player.x, this.p.player.z);
    for (let i = 0; i < this.p.world.braziers.length; i++) {
      const b = this.p.world.braziers[i];
      this.p.lights.setBrazier(i, b.x, b.z, b.lit);
    }
    this.p.lights.animateEmbers(now / 1000);
    const lightCount = this.p.lights.apply();

    this.p.player.present(dt);
    this.p.world.reticle.position.set(this.aim.x, 0.06, this.aim.z);
    this.p.cam.update(dt, this.p.player.x, this.p.player.z, this.aim.x, this.aim.z, this.p.feel.shakeAmp());
    this.p.world.updateSun(this.p.cam.x, this.p.cam.z);

    const dash = this.p.player.dashCd <= 0 ? 1 : 1 - this.p.player.dashCd / (0.46 * this.p.player.dashMul);
    this.p.hud.update({
      hp: this.p.player.hp,
      dash,
      objective: this.objective(),
      bossHp: this.phase === 'boss' || this.p.boss.defeated ? this.p.boss.hp : null,
      overlay: this.overlay(),
      tech: {
        backend: this.p.isWebGPU ? 'WebGPU' : 'WebGL2',
        clustered: this.p.lights.usingClustered,
        lights: lightCount,
        blur: this.p.post.blurOn,
        horde: this.p.horde.failed ? 'horde compute failed' : 'compute horde',
        particles: this.p.particles.count,
        fallback: this.p.lights.fallbackReason,
      },
      boons: this.boonLabels(),
      camera: this.p.camera,
    });

    try {
      this.p.post.render();
    } catch {
      if (this.p.lights.usingClustered) this.p.lights.forceFallback('render failed, stock lights');
    }
    this.adaptResolution(now);
    this.p.input.endFrame();
  }

  /** Software GL cannot shade 100 Forward+ lights at full resolution. Ease the buffer until the frame fits. */
  private adaptResolution(now: number): void {
    if (this.p.isWebGPU) return;
    if (this.perfFrames === 0) this.perfStart = now;
    this.perfFrames += 1;
    if (this.perfFrames < 8) return;
    const avg = (now - this.perfStart) / this.perfFrames;
    this.perfFrames = 0;
    const ratio = this.p.renderer.getPixelRatio();
    let next = ratio;
    if (avg > 150 && ratio > 0.55) next = Math.max(0.55, ratio * 0.8);
    else if (avg < 20 && ratio < 1) next = Math.min(1, ratio * 1.25);
    if (Math.abs(next - ratio) > 0.03) {
      this.p.renderer.setPixelRatio(next);
      this.resize();
    }
  }

  private sim(dt: number): void {
    if (!this.started || this.mode !== 'play') return;
    const block = this.p.boss.hp > 0 ? { x: this.p.boss.x, z: this.p.boss.z, r: 1.35 } : null;
    this.p.player.update(dt, this.p.input, this.aim.x, this.aim.z, this.p.world.flags(), block);
    if (this.p.player.strike.active) this.captureStrike(this.p.player.strike);
    const world = this.p.world.update(dt, this.p.player);
    if (world.lit > 0) {
      this.p.audio.brazier();
      this.p.particles.burst(this.p.player.x, 1, this.p.player.z, 24, 4);
      if (this.p.world.allLit()) {
        this.p.audio.gate();
        this.p.hud.say('The gate opens');
      }
    }
    if (world.boon === 'edge') {
      this.p.player.bonus += 1;
      this.boonName = 'Ember Edge';
      this.p.audio.boon();
      this.p.hud.say('Ember Edge');
    } else if (world.boon === 'quick') {
      this.p.player.dashMul = 0.72;
      this.boonName = 'Quick Ash';
      this.p.audio.boon();
      this.p.hud.say('Quick Ash');
    }
    if (this.p.player.justActed === 'dash') this.p.audio.dash();
    if (this.p.player.justActed === 'attack') this.p.audio.slash();
    const down = this.p.boss.update(dt, this.p.player, this.p.horde, this.p.feel, this.p.audio, this.p.particles, this.p.lights);
    if (down) {
      this.mode = 'won';
      this.p.audio.win();
      this.p.hud.say('The pit goes quiet');
    }
    if (!this.p.player.alive) this.markDead();
    this.flow(dt);
  }

  private captureStrike(s: Strike): void {
    this.held = true;
    this.heldStrike.active = true;
    this.heldStrike.id = s.id;
    this.heldStrike.ax = s.ax;
    this.heldStrike.az = s.az;
    this.heldStrike.bx = s.bx;
    this.heldStrike.bz = s.bz;
    this.heldStrike.radius = s.radius;
    this.heldStrike.damage = s.damage;
  }

  private markDead(): void {
    if (this.mode !== 'play') return;
    this.mode = 'dead';
    this.p.audio.die();
    this.p.feel.addTrauma(0.85);
  }

  private flow(dt: number): void {
    if (this.phase === 'intro' && this.p.world.gate1Open && this.p.player.z < 13.2) {
      this.phase = 'pit';
      this.beginWave();
      this.p.hud.say('Wave 1');
    }
    if (this.phase === 'pit') this.updateWave(dt);
    if (this.phase === 'pit' && this.p.world.gate2Open && this.p.player.z < -18 && !this.p.boss.defeated) {
      this.phase = 'boss';
      this.p.boss.activate();
      this.p.audio.roar();
      this.p.hud.say('Ash Warden');
    }
  }

  private beginWave(): void {
    const spec = WAVES[this.wave];
    this.spawnLeft = spec.count;
    this.brutesLeft = spec.brutes;
    this.spawnTimer = 0.3;
  }

  private updateWave(dt: number): void {
    if (this.spawnLeft > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer > 0) return;
      const spec = WAVES[this.wave];
      const brute = this.brutesLeft > 0 && this.spawnLeft <= this.brutesLeft;
      const spot = ringSpawn(0, 0, 7.5, 11.2, this.p.player.x, this.p.player.z);
      const ok = this.p.horde.trySpawn({
        x: spot.x,
        z: spot.z,
        hp: brute ? BRUTE.hp : spec.hp,
        speed: brute ? BRUTE.speed : spec.speed,
        scale: brute ? BRUTE.scale : spec.scale,
        homeX: 0,
        homeZ: 0,
        homeR: WORLD.arenaHomeR,
      });
      if (!ok) return;
      this.spawnLeft -= 1;
      if (brute) this.brutesLeft -= 1;
      this.spawnTimer = spec.interval;
      return;
    }
    if (this.between > 0) {
      this.between -= dt;
      if (this.between <= 0) {
        this.wave += 1;
        this.beginWave();
        this.p.hud.say(`Wave ${this.wave + 1}`);
      }
      return;
    }
    if (this.p.horde.activeCount() > 0) return;
    if (this.wave + 1 < WAVES.length) {
      this.between = 2.4;
      if (this.wave === 0) this.p.world.offerBoons();
      this.p.hud.say('Wave cleared');
      return;
    }
    if (!this.gate2Announced) {
      this.gate2Announced = true;
      this.p.world.openGate2();
      this.p.audio.gate();
      this.p.hud.say('The ash gate opens');
    }
  }

  private onImpResults(playerHit: boolean, events: { x: number; z: number; killed: boolean }[]): void {
    if (this.mode !== 'play') return;
    if (playerHit && this.p.player.applyHit(1, this.p.player.x, this.p.player.z + 1, this.p.feel)) {
      this.p.audio.hurt();
      if (!this.p.player.alive) this.markDead();
    }
    let killed = 0;
    for (const event of events) {
      this.p.particles.burst(event.x, 0.7, event.z, event.killed ? 36 : 18, event.killed ? 8 : 6);
      if (event.killed) killed += 1;
    }
    if (killed > 0) {
      this.p.feel.addHitstop(0.11);
      this.p.feel.addTrauma(0.34);
      this.p.audio.hit();
    } else if (events.length > 0) {
      this.p.feel.addHitstop(0.065);
      this.p.feel.addTrauma(0.18);
      this.p.audio.hit();
    }
  }

  private objective(): string {
    if (this.mode === 'dead') return 'Press R to restart';
    if (this.mode === 'won') return 'Press R to run it again';
    if (!this.p.world.allLit()) return 'Light the three braziers — dash-strike or slash them.';
    if (this.phase === 'intro') return 'The gate is open. Step into the pit.';
    if (this.phase === 'boss') return this.boonName ? `${this.boonName} · dodge the rings` : 'Dodge the rings, then dash through.';
    if (this.p.world.gate2Open) return 'The ash gate is open.';
    if (this.between > 0 && this.wave === 0 && !this.p.world.taken) return 'Walk into a boon: Ember Edge or Quick Ash.';
    const alive = this.p.horde.activeCount() + this.spawnLeft;
    return `Wave ${this.wave + 1} / ${WAVES.length} · ${alive} left${this.boonName ? ` · ${this.boonName}` : ''}`;
  }

  private overlay(): { title: string; body: string } | null {
    if (this.mode === 'dead') return { title: 'You fell', body: 'Press R to restart the pit.' };
    if (this.mode === 'won') return { title: 'The pit goes quiet', body: 'A proposal, not a decision. Press R to run it again.' };
    return null;
  }

  private boonLabels(): { text: string; x: number; y: number; z: number }[] {
    if (!this.p.world.offer || this.p.world.taken) return [];
    return [
      { text: 'Ember Edge · heavier hits', x: WORLD.boons[0].x, y: 1.3, z: WORLD.boons[0].z },
      { text: 'Quick Ash · shorter dash', x: WORLD.boons[1].x, y: 1.3, z: WORLD.boons[1].z },
    ];
  }

  private updateAim(): void {
    this.ndc.set((this.p.input.mouseX / window.innerWidth) * 2 - 1, -(this.p.input.mouseY / window.innerHeight) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.p.camera);
    const dir = this.ray.ray.direction;
    if (Math.abs(dir.y) < 1e-5) return;
    const t = -this.ray.ray.origin.y / dir.y;
    if (t < 0) return;
    this.aim.set(this.ray.ray.origin.x + dir.x * t, 0, this.ray.ray.origin.z + dir.z * t);
  }

  private reset(): void {
    this.mode = 'play';
    this.phase = 'intro';
    this.wave = 0;
    this.spawnLeft = 0;
    this.brutesLeft = 0;
    this.spawnTimer = 0;
    this.between = 0;
    this.gate2Announced = false;
    this.boonName = '';
    this.acc = 0;
    this.held = false;
    this.p.feel.trauma = 0;
    this.p.feel.hitstop = 0;
    this.p.player.reset();
    this.p.world.reset();
    this.p.boss.reset();
    this.p.horde.reset(this.p.renderer);
    this.p.cam.snap(this.p.player.x, this.p.player.z);
    this.aim.set(this.p.player.x, 0, this.p.player.z - 4);
  }
}

function ringSpawn(hx: number, hz: number, minR: number, maxR: number, px: number, pz: number): { x: number; z: number } {
  for (let k = 0; k < 8; k++) {
    const a = Math.random() * Math.PI * 2;
    const rad = minR + Math.random() * (maxR - minR);
    const x = hx + Math.cos(a) * rad;
    const z = hz + Math.sin(a) * rad;
    if (Math.hypot(x - px, z - pz) < 4.5) continue;
    let blocked = false;
    for (const pillar of WORLD.pillars) {
      if (Math.hypot(x - pillar.x, z - pillar.z) < pillar.r + 1.1) blocked = true;
    }
    if (!blocked) return { x, z };
  }
  return { x: hx + 8, z: hz };
}
