import {
  ACESFilmicToneMapping,
  BoxGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  MathUtils,
  Mesh,
  MeshStandardNodeMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGPURenderer,
} from 'three/webgpu';
import { loadBank } from './assets';
import { AudioBus } from './audio';
import { combatLevel, type CombatInput } from './sound/cues';
import { createBillboard, decayFlash, facingPose, lookYaw, type SpriteRig } from './billboard';
import { GEAR_PLACEMENTS, grantGear, hasGear, type GearId } from './gear';
import { hitsAny, lineClear, type AABB } from './collision';
import { hasAnyStatus, strikeEnemy, updateEnemy, wakeBoss, type Enemy } from './enemy';
import type { Hud, SanctuaryOption, WellCard } from './hud';
import { Input, type TouchAction } from './input';
import { advanceCoach, coachText, loadCoach, saveCoach, type CoachStep } from './coach';
import {
  buyUpgrade,
  loadMeta,
  loadOpts,
  recordRunResult,
  saveMeta,
  saveOpts,
  type AccessibilityOpts,
  type MetaState,
  type MetaUpgradeKey,
} from './meta';
import { ParticleSystem, type QualityTier } from './particles';
import {
  coneHit,
  createPlayer,
  hurtPlayer,
  refreshPlayerRoom,
  resetPlayerForRun,
  updatePlayer,
  type Buffers,
} from './player';
import { createPost, GRADE_LABEL, QUALITY_LABEL, type Grade } from './post';
import { ProjectileManager } from './projectiles';
import { computeBuildStats, RELICS, rollRelicOffers, type BuildStats, type RelicDef, type RelicId } from './relics';
import { getDailySeed, makeRandomSeed, SeededRng } from './rng';
import {
  letterGrade,
  loadSetup,
  modifierById,
  oathById,
  rollPact,
  saveSetup,
  stackMult,
  type BoonId,
  type CurseId,
  type ModifierId,
  type OathId,
  type WellPact,
} from './runmods';
import {
  buildRoom,
  disposeRoom,
  makeBlueprint,
  spawnFoe,
  updateRoomProps,
  TOTAL_ROOMS,
  type BuiltRoom,
  type PushBlock,
  type RoomKind,
  type RoomRules,
} from './rooms';
import { TUNE, WEAPONS } from './tune';
import {
  AREA_COUNT,
  AREAS,
  areaById,
  auditReachability,
  gateHint,
  linkPassable,
  mapCells,
  opposite,
  verbName,
  type AreaId,
  type Dir,
  type Verb,
} from './region';
import { defaultBinds, loadBinds, saveBinds, type Action, type Binds } from './pad';
import { QUESTS, nextExit, questHint, questIndex } from './quest';
import { createDangerDisc, createPool, createRing, spawn, updateFlipbooks, type TelegraphRing } from './vfx';
import { AREA_CARDS, BARK_SPOTS, BARKS, BarkScheduler, SCRIPTS, SPEAKERS, type Line } from './story';
import { DialoguePanel, showAreaCard, showBark } from './dialogue';
import { completion, LORE, type CodexState } from './codex';
import { JournalPanel, showPickup } from './journal';
import { difficulty, foeBudget, INTENSITY, ngPlus, REST_AREAS, restDuration, type DifficultyId } from './pacing';
import { ACHIEVEMENTS, emptyStats, evaluate, statsRows, type RunStats } from './achievements';
import {
  showAchievementToast,
  showAchievementsList,
  showCredits,
  showEnding,
  showIntro,
  showStats,
  type Screen,
} from './endscreens';
import {
  addAchievements,
  addArea,
  addKill,
  addLore,
  parseSave,
  questBeats,
  SAVE_KEY,
  serialize,
  type CodexSave,
} from './storyflow';
import { BESTIARY } from './bestiary';
import { roomExtent } from './roomsize';
import { buy, emptyWallet, MERCHANT, STOCK } from './shop.ts';
import { ShopPanel } from './shopui.ts';
import {
  accept,
  onEvent,
  SIDE_QUESTS,
  sideStatus,
  turnIn,
  type SideEvent,
  type SideQuest,
} from './sidequests.ts';
import { ArenaRun, SET_PIECES, type SetPiece, type Wave } from './setpieces.ts';
import { effectPlan, EXTRA_KEY, parseExtra, serializeExtra, type EffectPlan, type ExtraSave } from './extrasave.ts';
import {
  PALETTES,
  TEXT_SCALE,
  defaultSettings,
  parseSettings,
  serializeSettings,
  type Settings,
} from './settings.ts';
import { SettingsMenu } from './settingsui.ts';
import { FogGrid, MARKER_ICONS, MarkerSet, layoutMap, type Rect } from './mapfog.ts';
import { TRAVEL_NODES, canTravel, unlockedNodes, type TravelNode } from './travel.ts';
import { Minimap, type MapCellView, type MinimapState } from './minimap.ts';
import { AutoSave, DamageNumbers, detectScheme, glyphFor, type DamageItem } from './qol.ts';
import { DamageLayer, SaveIndicator, type DamagePalette } from './qolui.ts';
import { localStore } from './adapters/storage-local.ts';

const GRADES: Grade[] = ['hd2d', 'pixel', 'crt', 'clean'];
const QUALITIES: QualityTier[] = ['low', 'medium', 'high', 'ultra'];
const QUEST_IDS: readonly string[] = QUESTS.map((quest) => quest.id);
const FOE_NAMES: Readonly<Record<string, string>> = Object.fromEntries(
  BESTIARY.map((entry) => [entry.kind, entry.name]),
);
const ALL_AREA_IDS: ReadonlySet<AreaId> = new Set(AREAS.map((area) => area.id));
const SETTINGS_KEY = 'pixel-knight-neon-settings-v1';
const FOG_KEY = 'pixel-knight-neon-map-fog-v1';
const MARKER_KEY = 'pixel-knight-neon-map-markers-v1';
const MAP_MIN_X = Math.min(...AREAS.map((area) => area.col)) - 0.5;
const MAP_MAX_X = Math.max(...AREAS.map((area) => area.col)) + 1;
const MAP_MIN_Z = Math.min(...AREAS.map((area) => area.row)) - 0.5;
const MAP_MAX_Z = Math.max(...AREAS.map((area) => area.row)) + 1;
const NO_DAMAGE: readonly DamageItem[] = [];

type GameOpts = AccessibilityOpts & {
  musicVolume: number;
  sfxVolume: number;
};

type E2EState = {
  mode: string;
  area: AreaId | null;
  questIndex: number;
  questId: string | null;
  questsDone: number;
  hp: number;
  maxHp: number;
  verbs: Verb[];
  abilities: string[];
  bossesDefeated: string[];
  ended: boolean;
  enemiesAlive: number;
  roomCleared: boolean;
  items: string[];
};

type E2EHook = {
  skipDialogue: boolean;
  state: () => E2EState;
  teleport: (where: string, x?: number, z?: number) => boolean;
  grant: (ability: string) => boolean;
  defeatAll: () => void;
  autoStep: () => { before: number; after: number };
};

export type Game = {
  startRun: (seed?: string) => void;
  startDaily: () => void;
  restart: () => void;
  cycleGrade: () => void;
  cycleQuality: () => void;
  setQuality: (tier: QualityTier) => void;
  setGrade: (next: Grade) => void;
  buyMetaUpgrade: (key: MetaUpgradeKey) => void;
  toggleOption: (key: keyof Pick<AccessibilityOpts, 'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted' | 'reducedMotion' | 'hudLarge' | 'touchAlways' | 'rumble'>) => void;
  setVolume: (volume: number) => void;
  setMusicVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  setDeadzone: (deadzone: number) => void;
  armRebind: (action: Action) => void;
  resetBinds: () => void;
  closeMap: () => void;
  setOath: (id: OathId) => void;
  toggleModifier: (id: ModifierId) => void;
  pickModal: (idx: number) => void;
  requestPause: () => void;
  resume: () => void;
  abandon: () => void;
  resetCoach: () => void;
  setStick: (x: number, z: number) => void;
  touchAction: (action: TouchAction) => void;
  backend: 'WebGPU' | 'WebGL2';
};

export async function createGame(hud: Hud): Promise<Game> {
  const params = new URLSearchParams(location.search);
  const forceGl = params.get('gl') === '1';
  const renderer = new WebGPURenderer({ antialias: false, forceWebGL: forceGl });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  document.body.appendChild(renderer.domElement);
  await renderer.init();

  const isWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  const backend: 'WebGPU' | 'WebGL2' = isWebGPU ? 'WebGPU' : 'WebGL2';
  console.info(`[pixel-knight-neon] renderer=${backend} particles=${isWebGPU ? 'WebGPU-Compute' : 'WebGL2-Instanced'}`);

  const meta: MetaState = loadMeta(localStore);
  let save: CodexSave;
  try {
    save = parseSave(localStore.getItem(SAVE_KEY));
  } catch {
    save = parseSave(null);
  }
  const saveCodex = (): void => {
    try {
      localStore.setItem(SAVE_KEY, serialize(save));
    } catch {
    }
  };
  let extra: ExtraSave;
  try {
    extra = parseExtra(localStore.getItem(EXTRA_KEY));
  } catch {
    extra = parseExtra(null);
  }
  const saveExtra = (): void => {
    try {
      localStore.setItem(EXTRA_KEY, serializeExtra(extra));
    } catch {
    }
  };
  const storedOpts = loadOpts(localStore) as AccessibilityOpts & { musicVolume?: number; sfxVolume?: number };
  const opts: GameOpts = {
    ...storedOpts,
    musicVolume: Math.max(0, Math.min(1, storedOpts.musicVolume ?? 0.8)),
    sfxVolume: Math.max(0, Math.min(1, storedOpts.sfxVolume ?? 0.8)),
  };
  let settings: Settings = defaultSettings();
  try {
    const rawSettings = localStore.getItem(SETTINGS_KEY);
    if (rawSettings) settings = parseSettings(rawSettings);
  } catch {
    // Unreadable settings fall back to the defaults.
  }
  const saveSettings = (): void => {
    try {
      localStore.setItem(SETTINGS_KEY, serializeSettings(settings));
    } catch {
      // Ignore private-mode quota failures.
    }
  };
  const setup = loadSetup(localStore);
  let oathId: OathId = setup.oath;
  let modifiers: ModifierId[] = setup.modifiers.slice();

  const scene = new Scene();
  scene.background = new Color(0x1b2738);
  scene.fog = new Fog(0x1f2d42, 22, 58);

  const camera = new PerspectiveCamera(TUNE.camFov, window.innerWidth / window.innerHeight, 0.1, 160);
  camera.position.set(0, TUNE.camHeight, 10 + TUNE.camBack);

  const hemi = new HemisphereLight(0x9fc2f0, 0x3b2f24, 1.35);
  scene.add(hemi);

  const sun = new DirectionalLight(0xffe4b5, 2.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.035;
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 48;
  scene.add(sun);
  scene.add(sun.target);

  // Classic HD-2D cool front-fill light near the hero so normal-mapped sprites always read crisply
  const heroFill = new PointLight(0x9ec4ff, 2.4, 8.5, 1.6);
  scene.add(heroFill);

  // Distant ridge and moon parallax. They lag the camera so the hall reads as deep.
  const ridgeMat = new MeshStandardNodeMaterial({
    color: 0x1c2838,
    roughness: 1,
    metalness: 0,
    emissive: new Color(0x24344c),
    emissiveIntensity: 0.55,
  });
  const ridge = new Mesh(new PlaneGeometry(96, 22), ridgeMat);
  ridge.position.set(0, 7.2, -32);
  scene.add(ridge);
  const moonMat = new MeshStandardNodeMaterial({
    color: 0xffe6bf,
    emissive: new Color(0xffd7a2),
    emissiveIntensity: 1.15,
    roughness: 1,
  });
  const moon = new Mesh(new PlaneGeometry(5.5, 5.5), moonMat);
  moon.position.set(14, 13.5, -40);
  scene.add(moon);
  const mistMat = new MeshStandardNodeMaterial({
    color: 0x8aa4c4,
    transparent: true,
    opacity: 0.16,
    roughness: 1,
    metalness: 0,
    depthWrite: false,
  });
  const mist = new Mesh(new PlaneGeometry(36, 26), mistMat);
  mist.rotation.x = -Math.PI / 2;
  mist.position.y = 0.06;
  scene.add(mist);

  const bank = await loadBank();

  const particles = new ParticleSystem(renderer, scene, isWebGPU);
  particles.setQuality(opts.quality);
  hud.backend(`${backend} · ${particles.isCompute ? 'Compute' : 'Instanced'}`);

  const projectiles = new ProjectileManager(scene);

  // VFX flipbook pools
  const slashes = createPool(bank.slash, 4, 1.75, 1.45, 8, 'center', 1.65);
  const dusts = createPool(bank.dust, 4, 1.15, 0.9, 8, 'feet', 1.15);
  const impacts = createPool(bank.impact, 4, 1.05, 1.05, 8, 'center', 1.8);
  const sparks = createPool(bank.spark, 4, 1.35, 1.35, 6, 'center', 1.9);
  const smokes = createPool(bank.smoke, 4, 1.35, 1.15, 6, 'feet', 1.1);
  const bolts = createPool(bank.bolt, 4, 1.4, 1.6, 6, 'center', 2.2);
  const ices = createPool(bank.ice, 4, 1.45, 1.45, 6, 'center', 2.0);
  const heals = createPool(bank.heal, 4, 1.35, 1.35, 4, 'feet', 1.9);
  const bursts = [...slashes, ...dusts, ...impacts, ...sparks, ...smokes, ...bolts, ...ices, ...heals];
  for (const b of bursts) scene.add(b.mesh);

  const bossRing = createRing();
  scene.add(bossRing.mesh);

  let ownedRelics: RelicId[] = [];
  let buildStats: BuildStats = computeBuildStats(ownedRelics, meta);

  const playerRig = createBillboard(bank.knight, bank.knightCols, bank.knightRows, 1.12, 1.7, {
    roughness: 0.62,
    metalness: 0.24,
  });
  scene.add(playerRig.mesh);
  const player = createPlayer(playerRig, buildStats);

  const input = new Input();
  input.attach(renderer.domElement);
  input.setDeadzone(opts.deadzone);
  let binds: Binds = loadBinds(localStore);
  input.setBinds(binds);
  input.setBinds({ ...settings.binds });
  input.setGlyphScheme(settings.glyphs);
  const audio = new AudioBus();
  audio.setVolume(opts.volume);
  audio.setMusicVolume(opts.musicVolume);
  audio.setSfxVolume(opts.sfxVolume);
  audio.setMuted(opts.muted);
  const combatInput: CombatInput = {
    awakeFoes: 0,
    bossActive: false,
    nearestFoe: Infinity,
    playerHpFrac: 1,
  };
  const dialogue = new DialoguePanel({
    speed: save.textSpeed,
    onSound: (kind) => {
      if (kind === 'open') audio.key();
    },
  });
  const barks = new BarkScheduler();
  const journal = new JournalPanel({
    onClose: () => audio.setPaused(started && (paused || mapOpen || dialogue.isOpen())),
  });
  let shopCloseGuard = false;
  const shop = new ShopPanel({
    onBuy: (id) => buyFromMerchant(id),
    onClose: () => {
      shopCloseGuard = true;
      audio.setPaused(started && (paused || mapOpen || dialogue.isOpen() || journal.isOpen()));
    },
  });
  let shopGreeting = MERCHANT.greet[0] ?? MERCHANT.name;
  let lastShopBuyAt = -100;
  let lastShopBuyId = '';
  const npcGeometry = new ConeGeometry(0.42, 1.25, 6);
  const npcMaterial = new MeshStandardNodeMaterial({
    color: 0x8ce8ff,
    emissive: new Color(0x286b84),
    emissiveIntensity: 0.7,
    roughness: 0.72,
    flatShading: true,
  });
  const merchantMaterial = new MeshStandardNodeMaterial({
    color: 0xffbd75,
    emissive: new Color(0xb55b28),
    emissiveIntensity: 0.95,
    roughness: 0.65,
    flatShading: true,
  });
  const questAlertMaterial = new MeshStandardNodeMaterial({
    color: 0xffe36e,
    emissive: new Color(0xffb52e),
    emissiveIntensity: 1.6,
    roughness: 0.5,
  });
  const questAlertStemGeometry = new BoxGeometry(0.12, 0.42, 0.12);
  const questAlertDotGeometry = new BoxGeometry(0.15, 0.15, 0.15);
  const merchantStallGeometry = new BoxGeometry(1.35, 0.62, 0.72);
  const merchantStallMaterial = new MeshStandardNodeMaterial({ color: 0x6b442c, roughness: 0.9, flatShading: true });
  const merchantLanternGeometry = new BoxGeometry(0.28, 0.42, 0.28);
  const merchantLanternMaterial = new MeshStandardNodeMaterial({
    color: 0xffd98a,
    emissive: new Color(0xff9c44),
    emissiveIntensity: 1.8,
    roughness: 0.45,
  });
  const loreGeometry = new BoxGeometry(0.58, 0.76, 0.08);
  const loreMaterial = new MeshStandardNodeMaterial({
    color: 0xffe4a0,
    emissive: new Color(0xe2b15a),
    emissiveIntensity: 1.1,
    roughness: 0.58,
  });
  type NpcMarker = { speaker: string; mesh: Mesh; alert: Group; merchant: boolean };
  type LoreMarker = { page: (typeof LORE)[number]; mesh: Mesh; phase: number };
  let npcMarkers: NpcMarker[] = [];
  let loreMarkers: LoreMarker[] = [];
  const gearGeometry = new IcosahedronGeometry(0.28, 0);
  const gearMaterial = new MeshStandardNodeMaterial({
    color: 0xb7f3ff,
    emissive: new Color(0x7ec8ff),
    emissiveIntensity: 1.15,
    roughness: 0.35,
    metalness: 0.2,
    flatShading: true,
  });
  type GearMarker = { id: GearId; mesh: Mesh; phase: number };
  let gearMarkers: GearMarker[] = [];
  const dialogueJobs: { lines: readonly Line[]; done?: () => void }[] = [];
  let dialoguePlaying = false;
  let dialogueDrain: (() => void) | null = null;
  let e2eSkipDialogue = false;
  let activeScreen: Screen | null = null;

  const raycaster = new Raycaster();
  const ndc = new Vector2();
  const projVec = new Vector3();

  const post = createPost(renderer, scene, camera);
  let grade: Grade = 'hd2d';
  let quality: QualityTier = opts.quality;

  // Wave 4: settings, map, travel and QOL state.
  const damageNumbers = new DamageNumbers();
  const damageLayer = new DamageLayer();
  const damagePalette: DamagePalette = {
    hit: '#fff4da',
    crit: '#ffe04a',
    heal: '#6affb0',
    player: '#ff5a52',
  };
  const autoSave = new AutoSave();
  const saveIndicator = new SaveIndicator();
  const minimap = new Minimap({ size: 160, corner: 'br' });
  let fog: FogGrid;
  try {
    const rawFog = localStore.getItem(FOG_KEY);
    fog = rawFog
      ? FogGrid.parse(rawFog, MAP_MIN_X, MAP_MAX_X, MAP_MIN_Z, MAP_MAX_Z, 1)
      : new FogGrid(MAP_MIN_X, MAP_MAX_X, MAP_MIN_Z, MAP_MAX_Z, 1);
  } catch {
    fog = new FogGrid(MAP_MIN_X, MAP_MAX_X, MAP_MIN_Z, MAP_MAX_Z, 1);
  }
  let markers: MarkerSet;
  try {
    markers = MarkerSet.parse(localStore.getItem(MARKER_KEY) ?? '');
  } catch {
    markers = new MarkerSet();
  }
  let mapCellViews: MapCellView[] = [];
  const minimapState: MinimapState = {
    cells: mapCellViews,
    bounds: { minX: MAP_MIN_X, maxX: MAP_MAX_X, minZ: MAP_MIN_Z, maxZ: MAP_MAX_Z },
    player: { x: 0, z: 0, heading: 0 },
    quest: null,
  };
  let lastFogArea: AreaId | null = null;
  let lastFogCX = 0;
  let lastFogCZ = 0;
  let lastFogSave = 0;
  let fogDirty = false;
  let lastMapDraw = 0;
  let chartDirty = true;
  let lastChartArea: AreaId | null = null;
  let lastChartCount = -1;
  let lastChartTarget: AreaId | null = null;
  let lastChartHop: AreaId | null = null;
  let travelOptions: TravelNode[] = [];
  let travelSelected = 0;

  const saveFog = (): void => {
    try {
      localStore.setItem(FOG_KEY, fog.serialize());
    } catch {
      // Ignore private-mode quota failures.
    }
  };
  const saveMarkers = (): void => {
    try {
      localStore.setItem(MARKER_KEY, markers.serialize());
    } catch {
      // Ignore private-mode quota failures.
    }
  };

  /** Push every live preference into audio, input, CSS and HUD toggles. */
  const applySettingsLive = (): void => {
    damageNumbers.enabled = settings.damageNumbers;
    audio.setVolume(settings.master);
    audio.setMusicVolume(settings.music);
    audio.setSfxVolume(settings.sfx);
    input.setBinds({ ...settings.binds });
    input.setGlyphScheme(settings.glyphs);
    const palette = PALETTES[settings.palette];
    const root = document.documentElement;
    root.style.setProperty('--pk-danger', palette.danger);
    root.style.setProperty('--pk-ally', palette.ally);
    root.style.setProperty('--pk-pickup', palette.pickup);
    root.style.setProperty('--pk-telegraph', palette.telegraph);
    root.style.setProperty('--pk-quest', palette.quest);
    root.style.setProperty('--pk-text-scale', String(TEXT_SCALE[settings.textSize]));
    document.body.classList.toggle('quest-off', !settings.questTracker);
    damagePalette.crit = palette.telegraph;
    damagePalette.heal = palette.quest;
    damagePalette.player = palette.danger;
    opts.reducedMotion = settings.reducedMotion;
  };

  const settingsMenu = new SettingsMenu({
    onChange: (next) => {
      settings = next;
      saveSettings();
      applySettingsLive();
    },
    onClose: () => {
      audio.uiBack();
      if (started && !runOver && paused) {
        hud.paused(true);
        audio.setPaused(true);
      }
    },
  });
  window.addEventListener('keydown', (event) => {
    if (!settingsMenu.isOpen()) return;
    if (event.code === 'Escape') audio.uiBack();
    else if (event.code === 'Enter' || event.code === 'Space') audio.uiConfirm();
    else if (event.code.startsWith('Arrow')) audio.uiMove();
  }, true);

  // Run state
  let currentSeed = getDailySeed();
  let isDailyRun = true;
  let rng = new SeededRng(currentSeed);
  let room: BuiltRoom | null = null;
  let started = false;
  let runOver = false;
  let won = false;
  let roomCleared = false;
  let roomRewardClaimed = false;
  let roomTookDamage = false;
  let doorSlide = 0;
  let roomsClearedCount = 0;
  let killsCount = 0;
  let killHealCounter = 0;
  let score = 0;
  let runShards = 0;
  let combo = 0;
  let maxCombo = 0;
  let comboTimer = 0;
  let runElapsed = 0;
  let lavaBurnCd = 0;
  let boon: BoonId | null = null;
  let curse: CurseId | null = null;
  let boonName: string | null = null;
  let curseName: string | null = null;
  let wellPact: WellPact | null = null;
  let riposteGauge = 0;
  let paused = false;
  let coachStep: CoachStep = loadCoach(localStore);
  let perfectDodges = 0;
  let riposteCasts = 0;
  let damageTaken = 0;
  let noHitRooms = 0;
  let bossName = 'Sovereign Beetle';
  let areaId: AreaId | null = null;
  let entryDir: Dir | null = null;
  const visited = new Set<AreaId>();
  const cleared = new Set<AreaId>();
  const verbs = new Set<Verb>();
  const shortcuts = new Set<string>();
  let checkpoint: AreaId | null = null;
  let revives = 0;
  let mapOpen = false;
  let silenceT = 0;
  let shrineCd = 0;
  const phaseHits = new Set<number>();
  const reachProblems = auditReachability();
  let questShown = -1;
  const settledDeaths = new Set<number>();
  const FOCUS_MAX = 100;
  let hitstop = 0;
  let slowmoT = 0;
  let trauma = 0;
  let acc = 0;
  let elapsed = 0;
  let attackTrail = 0;
  let runStats: RunStats = emptyStats();
  let runMods = ngPlus(difficulty(save.difficulty), save.cycle);
  let damageFraction = 0;
  let bossTookDamage = false;
  let calmRemaining = 0;
  let endingRequested = false;
  let presentingEnding = false;
  let endingReached = false;
  let storyGeneration = 0;
  const defeatedBosses = new Set<string>();
  const newAchievements: string[] = [];
  let shopDamageMult = 1;
  let shopCritBonus = 0;
  let shopSpeedMult = 1;
  let shopShieldBonus = 0;
  let sideHudDirty = true;
  let arena: { piece: SetPiece; run: ArenaRun } | null = null;
  const arenaFoes = new Set<Enemy>();
  type PendingArenaSpawn = { kind: Enemy['kind']; x: number; z: number; remaining: number; ring: TelegraphRing };
  let arenaPending: PendingArenaSpawn[] = [];
  let arenaEntryX = 0;
  let arenaEntryZ = 0;

  // Modal state (Relic or Sanctuary choice)
  let modalMode: 'none' | 'relic' | 'sanctuary' | 'well' = 'none';
  let relicOffers: RelicDef[] = [];
  let sanctuaryOptions: SanctuaryOption[] = [];
  let modalSelected = 0;

  const focus = { x: 0, z: 6 };
  const buffers: Buffers = { attack: 0, heavy: 0, dodge: 0, spin: 0, javelin: 0 };

  const pumpDialogue = (): void => {
    if (dialoguePlaying) return;
    const job = dialogueJobs.shift();
    if (!job) {
      const drained = dialogueDrain;
      dialogueDrain = null;
      drained?.();
      return;
    }
    dialoguePlaying = true;
    dialogue.play(job.lines, () => {
      dialoguePlaying = false;
      job.done?.();
      pumpDialogue();
    });
    if (e2eSkipDialogue) dialogue.skip();
  };
  const queueDialogue = (lines: readonly Line[], done?: () => void): void => {
    if (lines.length === 0) {
      done?.();
      return;
    }
    dialogueJobs.push({ lines, done });
    pumpDialogue();
  };
  const queueScript = (key: string): void => {
    if (key === 'ending') return;
    const script = SCRIPTS[key];
    if (script) queueDialogue(script);
  };
  const waitForDialogue = (): Promise<void> => {
    if (!dialoguePlaying && !dialogue.isOpen() && dialogueJobs.length === 0) return Promise.resolve();
    return new Promise((resolve) => {
      dialogueDrain = resolve;
    });
  };
  const trackScreen = <T extends Screen>(screen: T): T => {
    activeScreen = screen;
    void screen.done.then(() => {
      if (activeScreen === screen) activeScreen = null;
    });
    return screen;
  };
  const codexView = (): CodexState => ({
    lore: save.lore,
    kills: save.kills,
    areas: save.areas,
    secrets: meta.foundSecrets,
    upgrades: [
      ...Object.keys(meta.upgrades).filter((key) => meta.upgrades[key as MetaUpgradeKey] > 0),
      ...(meta.gear.dashStrike ? ['dash-strike'] : []),
      ...(meta.gear.charmSlot ? ['charm-slot'] : []),
    ],
  });
  const codexTotals = (): { areas: number; secrets: number; upgrades: number } => ({
    areas: AREA_COUNT,
    secrets: AREAS.filter((area) => area.secret !== undefined).length,
    upgrades: Object.keys(meta.upgrades).length + 2,
  });
  const syncRunStats = (): void => {
    runStats.time = runElapsed;
    runStats.kills = killsCount;
    runStats.damageTaken = damageTaken;
    runStats.lore = save.lore.length;
    runStats.areas = save.areas.length;
    runStats.maxCombo = maxCombo;
  };
  const checkAchievements = (): void => {
    syncRunStats();
    const earned = evaluate(runStats, save.achievements);
    if (earned.length === 0) return;
    save = addAchievements(save, earned);
    saveCodex();
    for (const id of earned) {
      const achievement = ACHIEVEMENTS.find((entry) => entry.id === id);
      if (achievement) showAchievementToast(achievement);
      if (!newAchievements.includes(id)) newAchievements.push(id);
    }
  };
  const journalData = () => {
    syncRunStats();
    return {
      state: codexView(),
      totals: codexTotals(),
      stats: statsRows(runStats),
      names: FOE_NAMES,
      extraLore: SIDE_QUESTS.flatMap((quest) => {
        const reward = quest.reward;
        if (!reward.lore || !reward.loreTitle || !reward.loreBody) return [];
        return [{ id: reward.lore, title: reward.loreTitle, body: reward.loreBody, area: quest.area }];
      }),
    };
  };

  const tickAudio = (dt: number) => {
    if (calmRemaining > 0) {
      calmRemaining = Math.max(0, calmRemaining - dt);
      audio.setIntensity(0);
    } else if (!paused && !mapOpen && !shop.isOpen() && !dialogue.isOpen() && !journal.isOpen() && !activeScreen) {
      combatInput.awakeFoes = 0;
      combatInput.bossActive = false;
      combatInput.nearestFoe = Infinity;
      combatInput.playerHpFrac = Math.max(0, Math.min(1, player.hp / Math.max(1, player.maxHp)));
      if (room) {
        for (const enemy of room.enemies) {
          if (!enemy.alive || !enemy.awake) continue;
          combatInput.awakeFoes += 1;
          combatInput.nearestFoe = Math.min(combatInput.nearestFoe, Math.hypot(enemy.x - player.x, enemy.z - player.z));
          if (enemy.kind === 'boss' || enemy.kind === 'seneschal') combatInput.bossActive = true;
        }
      }
      audio.setIntensity(combatLevel(combatInput));
    }
    audio.tick(dt);
  };

  const projectToScreen = (x: number, y: number, z: number): { x: number; y: number; visible: boolean } => {
    projVec.set(x, y, z).project(camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      x: (projVec.x * 0.5 + 0.5) * w,
      y: (-projVec.y * 0.5 + 0.5) * h,
      visible: projVec.z < 1 && projVec.x >= -1.15 && projVec.x <= 1.15 && projVec.y >= -1.15 && projVec.y <= 1.15,
    };
  };

  const promptGlyph = (action: string): string => {
    const scheme = settings.glyphs === 'auto'
      ? (input.device === 'pad' ? detectScheme(input.gamepadId()) : 'keyboard')
      : settings.glyphs;
    return glyphFor(action, scheme);
  };

  const floatAt = (x: number, y: number, z: number, text: string, cls = 'dmg') => {
    const p = projectToScreen(x, y, z);
    if (p.visible) hud.spawnFloatText(p.x, p.y, text, cls);
    const numeric = /^[+-]?(\d+)/.exec(text);
    if (!numeric) return;
    const value = Math.abs(Number(numeric[1]));
    if (!Number.isFinite(value) || value <= 0) return;
    const kind = cls === 'hurt' ? 'player' : cls === 'heal' ? 'heal' : cls === 'crit' ? 'crit' : 'hit';
    damageNumbers.spawn(
      value,
      x,
      y + 0.25,
      z,
      kind,
      `${Math.round(x * 10)}:${Math.round(z * 10)}`,
    );
  };

  const comboMult = (): number => Math.min(TUNE.maxComboMult, 1 + Math.floor(combo / 3) * 0.5);

  const runScoreMult = () => buildStats.scoreMult * stackMult(oathId, modifiers, 'scoreMult');
  const runShardMult = () => buildStats.scoreMult * stackMult(oathId, modifiers, 'shardMult');
  const gainShards = (amount: number): void => {
    runShards = Math.max(0, Math.floor(runShards + amount));
    extra.wallet = { ...extra.wallet, shards: runShards };
  };

  const addComboHit = (basePoints: number) => {
    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    comboTimer = TUNE.comboDecay;
    score += Math.round(basePoints * comboMult() * runScoreMult());
  };

  const gainFocus = (amount: number) => {
    if (silenceT > 0) return;
    const drill = 1 + (meta.upgrades.focusDrill ?? 0) * 0.25;
    riposteGauge = Math.min(FOCUS_MAX, riposteGauge + amount * drill);
  };

  const syncBuild = () => {
    const base = computeBuildStats(ownedRelics, meta);
    buildStats = {
      ...base,
      roomShields: base.roomShields + shopShieldBonus,
      baseCritChance: base.baseCritChance + shopCritBonus,
      moveSpeedMult: base.moveSpeedMult * shopSpeedMult * (curse === 'leaden' ? 0.88 : 1),
      javelinCdMult: base.javelinCdMult * (curse === 'dulled' ? 1.28 : 1),
      dodgeIFrameMult: base.dodgeIFrameMult * (boon === 'ghost_step' ? 1.18 : 1),
    };
    player.javelinMaxCd = TUNE.javelinCd * buildStats.javelinCdMult;
  };

  const rulesFor = (area?: AreaId): RoomRules => ({
    swarm: oathId === 'swarm',
    thickShell: modifiers.includes('thickShell'),
    ashWarden: oathId === 'glass',
    foeHp: runMods.foeHp,
    eliteChance: runMods.eliteChance,
    remix: runMods.remix,
    extraFoes: area
      ? Math.max(0, foeBudget(area, runStats.difficulty, runStats.cycle) - foeBudget(area, 'normal', 0))
      : 0,
  });

  const foeScale = () => (1 + (room?.blueprint.index ?? 0) * 0.14)
    * (modifiers.includes('thickShell') ? 1.35 : 1) * runMods.foeHp;
  const healAmount = (base: number): number => Math.max(1, Math.round(base * runMods.heal));

  const pushTags = () => {
    if (!started) {
      hud.tags([]);
      return;
    }
    const labels: { text: string; risk?: boolean }[] = [];
    const oath = oathById(oathId);
    if (oath.id !== 'unbound') labels.push({ text: oath.name, risk: true });
    for (const id of modifiers) labels.push({ text: modifierById(id).name, risk: true });
    if (boonName && curseName) labels.push({ text: `${boonName} / ${curseName}` });
    for (const verb of verbs) labels.push({ text: verbName(verb) });
    if (meta.gear.dashStrike) labels.push({ text: 'Gale Dash' });
    if (meta.gear.charmSlot) labels.push({ text: 'Heart Locket' });
    if (revives > 0) labels.push({ text: `Shrine ${revives}` });
    hud.tags(labels);
  };

  const noteCoach = (event: 'move' | 'dodge' | 'strike' | 'riposte' | 'gate') => {
    const next = advanceCoach(coachStep, event);
    if (next === coachStep) return;
    coachStep = next;
    saveCoach(next, localStore);
  };

  const addShake = (amount: number) => {
    trauma = Math.min(1, trauma + amount);
  };

  const applyQuality = (q: QualityTier) => {
    quality = q;
    opts.quality = q;
    saveOpts(opts, localStore);
    particles.setQuality(q);
    post.apply(grade, q);
    hud.quality(QUALITY_LABEL[q], q);
    const mapSize = q === 'low' || q === 'medium' ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== mapSize) {
      sun.shadow.mapSize.set(mapSize, mapSize);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    renderer.setPixelRatio(q === 'low' ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  const resetBursts = () => {
    for (const b of bursts) {
      b.active = false;
      b.mesh.visible = false;
    }
    particles.clearBursts();
    projectiles.clear();
    bossRing.mesh.visible = false;
  };

  const loadRoom = (index: number, kind: RoomKind, forced?: RoomRules) => {
    resetArena();
    disposeRoom(scene, room);
    npcMarkers = [];
    loreMarkers = [];
    resetBursts();

    const use = forced ?? rulesFor();
    const bp = makeBlueprint(index, kind, rng, use.ashWarden);
    if (kind === 'boss' && use.ashWarden) {
      bp.title = 'Ash Warden';
      bossName = 'Ash Warden';
    } else if (kind === 'boss') {
      bossName = 'Sovereign Beetle';
    }
    room = buildRoom(scene, bank, bp, rng, quality, use);
    if (kind === 'well') wellPact = rollPact(rng);

    // Apply room atmosphere & lighting
    scene.background = new Color(room.bgHex);
    scene.fog = new Fog(room.fogHex, 20, 56);
    sun.color.setHex(room.sunHex);
    sun.intensity = room.sunIntensity;
    hemi.color.setHex(room.hemiSky);
    hemi.groundColor.setHex(room.hemiGround);

    particles.setRoom(
      room.bounds,
      room.torches.map((t) => ({ x: t.x, y: 1.3, z: t.z, kind: 'ember' as const })),
      room.emberHex,
    );

    refreshPlayerRoom(player, buildStats, room.spawnX, room.spawnZ);
    focus.x = player.x;
    focus.z = player.z;

    roomCleared = kind === 'sanctuary';
    roomRewardClaimed = false;
    roomTookDamage = false;
    doorSlide = kind === 'sanctuary' ? 1 : 0;
    lavaBurnCd = 0;

    if (kind === 'boss') {
      const boss = room.enemies.find((e) => e.kind === 'boss');
      if (boss) wakeBoss(boss);
      audio.stinger('boss');
    }

    hud.room(index, TOTAL_ROOMS, bp.title, currentSeed, isDailyRun);
    const banner = kind === 'boss'
      ? (use.ashWarden ? 'The Ash Warden answers the Glass Vow.' : 'Defeat the Sovereign!')
      : kind === 'well'
        ? 'Drink a pact, or break the seal and fight.'
        : room.blueprint.reward === 'heal'
          ? 'Rest at the campfire or visit the altar.'
          : 'Clear the chamber to unlock the gates.';
    if (started) hud.flashRoomBanner(`ROOM ${index + 1}/${TOTAL_ROOMS} · ${bp.title}`, banner);
    pushTags();
  };

  const questTarget = (): AreaId | null => {
    const idx = questIndex({ verbs, cleared, visited, won });
    return idx < QUESTS.length ? QUESTS[idx].target : null;
  };
  const sideQuestAtMarker = (npc: NpcMarker): SideQuest | undefined => SIDE_QUESTS.find((quest) => (
    quest.giver === npc.speaker && quest.area === areaId && sideStatus(quest, extra.side) !== 'done'
  ));

  const paintChart = (): void => {
    const target = questTarget();
    const hop = target && areaId ? nextExit(areaId, target, verbs, shortcuts) : null;
    const hopId = hop?.to ?? null;
    const chartVisited = extra.items.includes('chart-of-halls') ? ALL_AREA_IDS : visited;
    if (!chartDirty && areaId === lastChartArea && chartVisited.size === lastChartCount
      && target === lastChartTarget && hopId === lastChartHop) return;
    chartDirty = false;
    lastChartArea = areaId;
    lastChartCount = chartVisited.size;
    lastChartTarget = target;
    lastChartHop = hopId;
    const cells = mapCells(chartVisited, areaId, target, hopId);
    hud.chart(cells);
    refreshMinimapCells(cells);
  };

  const DIR_NAME: Record<Dir, string> = { n: 'North', e: 'East', s: 'South', w: 'West' };

  const mapTravelEl = document.getElementById('map-travel');
  const mapTravelList = document.getElementById('map-travel-list');
  const mapStatusEl = document.getElementById('map-status');

  const refreshMinimapMarkers = (): void => {
    const views = markers.list().map((pin) => ({
      id: pin.id,
      kind: pin.kind,
      x: pin.x,
      z: pin.z,
      label: pin.label,
    }));
    minimap.setMarkers(views, MARKER_ICONS);
  };

  const rebuildMarkers = (): void => {
    for (const pin of markers.list()) {
      if (pin.kind !== 'custom') markers.remove(pin.id);
    }
    const target = questTarget();
    if (target) {
      const area = areaById(target);
      markers.add('quest', area.col + 0.5, area.row + 0.5, 'Objective');
    }
    for (const id of visited) {
      const area = areaById(id);
      if (id === MERCHANT.area) markers.add('shop', area.col + 0.5, area.row + 0.5, 'Merchant');
      if (area.shrine || REST_AREAS.includes(id)) {
        markers.add('rest', area.col + 0.5, area.row + 0.5, area.title.slice(0, 16));
      }
    }
    for (const node of unlockedNodes([...visited])) {
      const area = areaById(node.area as AreaId);
      markers.add('travel', area.col + 0.5, area.row + 0.5, node.name);
    }
    const loreAreas = new Set<string>();
    for (const page of LORE) {
      if (save.lore.includes(page.id)) loreAreas.add(page.area);
    }
    for (const id of loreAreas) {
      if (!ALL_AREA_IDS.has(id as AreaId)) continue;
      const area = areaById(id as AreaId);
      markers.add('lore', area.col + 0.5, area.row + 0.5, 'Lore');
    }
    saveMarkers();
    refreshMinimapMarkers();
  };

  const refreshMinimapCells = (cells: readonly { col: number; row: number; name: string; state: string; mark: string; quest?: boolean; route?: boolean }[]): void => {
    mapCellViews = cells.map((cell) => ({
      col: cell.col,
      row: cell.row,
      revealed: cell.state !== 'seen' || fog.isRevealed(cell.col + 0.5, cell.row + 0.5),
      visited: cell.state === 'visited' || cell.state === 'here',
      here: cell.state === 'here',
      title: cell.name,
      mark: cell.quest ? '◆' : cell.route ? '·' : cell.mark,
    }));
    minimapState.cells = mapCellViews;
    const target = questTarget();
    if (target) {
      const area = areaById(target);
      minimapState.quest = { col: area.col, row: area.row };
    } else {
      minimapState.quest = null;
    }
  };

  const collectHudRects = (): Rect[] => {
    const ids = ['top-left', 'top-center', 'top-right', 'weapon-box', 'objective', 'help', 'coach', 'quest', 'map-travel'];
    const rects: Rect[] = [];
    for (const id of ids) {
      const el = document.getElementById(id);
      if (!el || el.hidden) continue;
      const box = el.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        rects.push({ x: box.left, y: box.top, w: box.width, h: box.height });
      }
    }
    return rects;
  };

  const placeMapTravel = (rect: Rect): void => {
    if (!mapTravelEl) return;
    const width = Math.max(220, Math.min(300, rect.w * 0.38));
    mapTravelEl.style.left = `${Math.round(rect.x + 14)}px`;
    mapTravelEl.style.top = `${Math.round(rect.y + rect.h - 196)}px`;
    mapTravelEl.style.bottom = 'auto';
    mapTravelEl.style.width = `${Math.round(width)}px`;
  };

  const currentTravelNode = (): TravelNode | undefined => (
    areaId ? TRAVEL_NODES.find((node) => node.area === areaId) : undefined
  );

  const showMapStatus = (text: string): void => {
    if (mapStatusEl) mapStatusEl.textContent = text;
  };

  const paintTravelSelection = (): void => {
    if (!mapTravelList) return;
    const buttons = mapTravelList.querySelectorAll<HTMLButtonElement>('.map-travel-btn');
    buttons.forEach((button, index) => {
      button.classList.toggle('selected', index === travelSelected);
    });
  };

  const renderTravelPanel = (): void => {
    if (!mapTravelEl || !mapTravelList) return;
    const node = currentTravelNode();
    if (!mapOpen || !node) {
      mapTravelEl.hidden = true;
      return;
    }
    travelOptions = unlockedNodes([...visited]).filter((entry) => entry.id !== node.id);
    travelSelected = Math.max(0, Math.min(travelSelected, travelOptions.length - 1));
    mapTravelList.replaceChildren();
    travelOptions.forEach((entry, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'map-travel-btn';
      button.textContent = entry.name;
      button.addEventListener('click', () => travelTo(entry));
      if (index === travelSelected) button.classList.add('selected');
      mapTravelList.append(button);
    });
    mapTravelEl.hidden = false;
    showMapStatus(travelOptions.length > 0
      ? 'Up / Down choose · Enter travels · E pins this room'
      : 'Visit another shrine to unlock travel. E pins this room.');
  };

  const travelTo = (node: TravelNode): void => {
    const from = currentTravelNode();
    if (!from) {
      showMapStatus('Stand at a shrine or rest area to travel.');
      return;
    }
    const inCombat = Boolean(room && room.enemies.some((foe) => (
      foe.alive && (foe.kind !== 'gargoyle' || foe.awake)
    ))) || Boolean(arena?.run.sealed);
    const check = canTravel(from.id, node.id, [...visited], inCombat);
    if (!check.ok) {
      const reason = check.reason === 'combat'
        ? 'Foes still stir; travel is sealed in combat.'
        : check.reason === 'locked'
          ? 'Visit that shrine before you can return to it.'
          : check.reason === 'same'
            ? 'You are already here.'
            : 'That waypoint is unknown.';
      showMapStatus(reason);
      audio.uiBack();
      return;
    }
    audio.uiConfirm();
    setMapOpen(false);
    paused = true;
    hud.paused(false);
    audio.setPaused(true);
    const fade = document.getElementById('travel-fade');
    if (fade) {
      fade.hidden = false;
      fade.classList.add('on');
    }
    window.setTimeout(() => {
      enterArea(node.area as AreaId, null);
      paused = false;
      audio.setPaused(false);
      if (fade) {
        fade.classList.remove('on');
        window.setTimeout(() => {
          fade.hidden = true;
        }, 260);
      }
    }, opts.reducedMotion ? 0 : 240);
  };

  const toggleCustomMarker = (): void => {
    if (!areaId) return;
    const area = areaById(areaId);
    const x = area.col + 0.5;
    const z = area.row + 0.5;
    const existing = markers.list().find((pin) => (
      pin.kind === 'custom' && Math.abs(pin.x - x) < 0.01 && Math.abs(pin.z - z) < 0.01
    ));
    if (existing) {
      markers.remove(existing.id);
      saveMarkers();
      refreshMinimapMarkers();
      showMapStatus('Pin removed.');
      audio.uiBack();
      return;
    }
    if (markers.list().filter((pin) => pin.kind === 'custom').length >= 8) {
      showMapStatus('Eight pins is the limit.');
      audio.uiBack();
      return;
    }
    markers.add('custom', x, z, 'Pin');
    saveMarkers();
    refreshMinimapMarkers();
    showMapStatus('Pin dropped here.');
    audio.uiConfirm();
  };

  const setMapOpen = (open: boolean): void => {
    mapOpen = open;
    hud.mapOpen(false);
    minimap.setMode(open ? 'full' : 'mini');
    if (open) {
      const view = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
      const hudRects = collectHudRects();
      placeMapTravel(layoutMap(view, hudRects, 0.8));
      minimap.resize(view, hudRects);
      rebuildMarkers();
      renderTravelPanel();
    } else if (mapTravelEl) {
      mapTravelEl.hidden = true;
      showMapStatus('');
    }
  };

  const revealFog = (): void => {
    if (!started || !areaId) return;
    const area = areaById(areaId);
    const cx = Math.floor(player.x / 4);
    const cz = Math.floor(player.z / 4);
    if (areaId === lastFogArea && cx === lastFogCX && cz === lastFogCZ) return;
    lastFogArea = areaId;
    lastFogCX = cx;
    lastFogCZ = cz;
    fog.reveal(area.col + 0.5, area.row + 0.5, 1.6);
    fogDirty = true;
    chartDirty = true;
    paintChart();
  };

  const drawMinimap = (): void => {
    if (elapsed - lastMapDraw < 0.1) return;
    lastMapDraw = elapsed;
    const mp = minimapState.player;
    const area = areaId ? areaById(areaId) : null;
    if (mp && area) {
      const ext = roomExtent(area.size, area.kind);
      const fx = Math.max(-0.42, Math.min(0.42, player.x / Math.max(1, ext.halfW * 2)));
      const fz = Math.max(-0.42, Math.min(0.42, player.z / Math.max(1, ext.halfD * 2)));
      mp.x = area.col + 0.5 + fx;
      mp.z = area.row + 0.5 + fz;
      mp.heading = Math.atan2(player.facingX, player.facingZ);
    }
    minimap.draw(minimapState);
  };

  const questGlyphs = () => ({
    dodge: promptGlyph('dodge'),
    grapple: promptGlyph('grapple'),
  });

  /** Announce step changes, save progress, and steer the tracker, map and marker. */
  const tickQuest = () => {
    if (!started) {
      hud.quest(null);
      hud.questMarker(null);
      hud.sideQuests([]);
      return;
    }
    if (sideHudDirty) {
      sideHudDirty = false;
      hud.sideQuests(SIDE_QUESTS.flatMap((quest) => {
        const status = sideStatus(quest, extra.side);
        if (status !== 'active' && status !== 'ready') return [];
        const progress = extra.side.progress[quest.id] ?? 0;
        return [`${status === 'ready' ? '✓' : '○'} ${quest.title} · ${progress}/${quest.count}${status === 'ready' ? ' · return' : ''}`];
      }));
    }
    for (const npc of npcMarkers) {
      const quest = SIDE_QUESTS.find((entry) => entry.giver === npc.speaker && entry.area === areaId);
      const status = quest ? sideStatus(quest, extra.side) : 'done';
      npc.alert.visible = status === 'offered' || status === 'ready';
    }
    const idx = questIndex({ verbs, cleared, visited, won });
    if (idx !== questShown) {
      const prev = questShown;
      questShown = idx;
      if (prev >= 0) autoSave.mark('quest');
      for (const key of questBeats(prev, idx, QUEST_IDS)) queueScript(key);
      if (idx > (meta.questBest ?? 0)) {
        meta.questBest = idx;
        saveMeta(meta, localStore);
      }
      if (!runOver) {
        const step = QUESTS[idx];
        if (step) {
          const heard = meta.questHeard.includes(step.id);
          const voice = `“${step.voice}” — ${step.speaker}`;
          if (prev < 0) hud.questToast(`QUEST ${idx + 1}/${QUESTS.length}`, step.title, questHint(step, questGlyphs()), voice);
          else hud.questToast(`QUEST COMPLETE · ${QUESTS[prev].title}`, `Next: ${step.title}`, questHint(step, questGlyphs()), voice);
          if (!heard) {
            meta.questHeard = [...meta.questHeard, step.id];
            saveMeta(meta, localStore);
          }
        }
      }
    }
    const step = QUESTS[idx];
    const playing = !runOver && !paused && !mapOpen && modalMode === 'none' && room !== null && areaId !== null;
    let markX: number | null = null;
    let markZ = 0;
    let next = '';
    if (!step) {
      next = 'The Sovereign is defeated.';
    } else if (areaId === step.target) {
      const grant = room?.extras.find((e) => e.kind === 'grant');
      if (step.done.kind === 'verb' && grant) {
        markX = grant.x;
        markZ = grant.z;
        next = `Here · touch the glowing pedestal for ${verbName(step.done.verb)}`;
      } else if (step.done.kind === 'clear') next = 'Here · defeat the Chain Seneschal';
      else if (step.done.kind === 'boss') next = 'Here · defeat the Sovereign';
      else next = 'Here';
    } else if (areaId) {
      const hop = nextExit(areaId, step.target, verbs, shortcuts);
      const exit = hop && room ? room.exits.find((ex) => ex.dir === hop.dir) : undefined;
      if (hop) {
        const left = hop.hops - 1;
        next = `${DIR_NAME[hop.dir]} door → ${areaById(hop.to).title}${left > 0 ? ` · ${left} more` : ''}`;
        const entrance = entryDir !== null && hop.dir === entryDir;
        if (!roomCleared && !entrance) next += ' (clear the room first)';
        if (exit) {
          markX = exit.x;
          markZ = exit.z;
        }
      } else {
        next = 'Explore to find a way through.';
      }
    }
    let angle: number | null = null;
    if (playing && markX !== null) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const at = projectToScreen(markX, 1.4, markZ);
      const me = projectToScreen(player.x, 1.0, player.z);
      angle = Math.atan2(at.y - me.y, at.x - me.x);
      // Keep the marker clear of the HUD corners; the HUD also nudges it below the tracker.
      const mx = 64;
      const top = 120;
      const bottom = 130;
      const inside = at.visible && at.x >= mx && at.x <= w - mx && at.y >= top && at.y <= h - bottom;
      if (inside) {
        hud.questMarker({ x: at.x, y: at.y - 26, angle, edge: false });
      } else {
        const cx = w / 2;
        const cy = (top + h - bottom) / 2;
        const a = Math.atan2(at.y - cy, at.x - cx);
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        const t = Math.min(Math.abs((w / 2 - mx) / (dx || 1e-6)), Math.abs(((h - top - bottom) / 2) / (dy || 1e-6)));
        hud.questMarker({ x: cx + dx * t, y: cy + dy * t, angle: a, edge: true });
      }
    } else {
      hud.questMarker(null);
    }
    if (settings.questTracker) {
      hud.quest({
        step: idx + 1,
        total: QUESTS.length,
        best: meta.questBest ?? 0,
        title: step ? step.title : 'The Sovereign falls',
        hint: step ? questHint(step, questGlyphs()) : 'Every quest in the region is done.',
        next,
        angle,
      });
    } else {
      hud.quest(null);
    }
    if (endingRequested && idx === QUESTS.length && !presentingEnding) {
      endingRequested = false;
      void presentEnding();
    }
  };

  const addStoryToRoom = (id: AreaId): void => {
    npcMarkers = [];
    loreMarkers = [];
    if (!room) return;
    const def = areaById(id);
    const extent = roomExtent(def.size, def.kind);
    const spots = BARK_SPOTS.map((spot) => ({ ...spot }));
    if (!spots.some((spot) => spot.speaker === MERCHANT.speaker && spot.area === MERCHANT.area)) {
      spots.push({ speaker: MERCHANT.speaker, area: MERCHANT.area });
    }
    for (const quest of SIDE_QUESTS) {
      if (!spots.some((spot) => spot.speaker === quest.giver && spot.area === quest.area)) {
        spots.push({ speaker: quest.giver, area: quest.area });
      }
    }
    let spotIndex = 0;
    for (const spot of spots) {
      if (spot.area !== id) continue;
      const side = spotIndex % 2 === 0 ? -1 : 1;
      const candidates = [
        { x: side * extent.halfW * 0.3, z: extent.halfD * (0.24 + spotIndex * 0.12) },
        { x: -side * extent.halfW * 0.34, z: extent.halfD * 0.34 },
        { x: side * extent.halfW * 0.18, z: extent.halfD * 0.52 },
      ];
      let chosen = candidates[0]!;
      for (const candidate of candidates) {
        if (!hitsAny(candidate.x, candidate.z, 0.55, room.solids)) {
          chosen = candidate;
          break;
        }
      }
      const merchant = spot.speaker === MERCHANT.speaker && spot.area === MERCHANT.area;
      const mesh = new Mesh(npcGeometry, merchant ? merchantMaterial : npcMaterial);
      mesh.position.set(chosen.x, 0.63, chosen.z);
      room.group.add(mesh);
      const alert = new Group();
      const stem = new Mesh(questAlertStemGeometry, questAlertMaterial);
      stem.position.y = 0.18;
      const dot = new Mesh(questAlertDotGeometry, questAlertMaterial);
      dot.position.y = -0.16;
      alert.add(stem, dot);
      alert.position.set(chosen.x, 1.85, chosen.z);
      alert.visible = false;
      room.group.add(alert);
      npcMarkers.push({ speaker: spot.speaker, mesh, alert, merchant });
      if (merchant) {
        const stall = new Mesh(merchantStallGeometry, merchantStallMaterial);
        stall.position.set(chosen.x - side * 0.95, 0.31, chosen.z + 0.25);
        const lantern = new Mesh(merchantLanternGeometry, merchantLanternMaterial);
        lantern.position.set(chosen.x - side * 0.95, 0.9, chosen.z + 0.25);
        room.group.add(stall, lantern);
      }
      spotIndex += 1;
    }
    for (const page of LORE) {
      if (page.area !== id || save.lore.includes(page.id)) continue;
      const mesh = new Mesh(loreGeometry, loreMaterial);
      mesh.position.set(page.dx * extent.halfW, 0.72, page.dz * extent.halfD);
      room.group.add(mesh);
      loreMarkers.push({ page, mesh, phase: loreMarkers.length * 1.7 });
    }
  };

  const merchantBark = (lines: readonly string[]): void => {
    if (lines.length === 0) return;
    const text = lines[Math.floor(elapsed * 3) % lines.length]!;
    const merchant = npcMarkers.find((npc) => npc.merchant);
    const name = SPEAKERS[MERCHANT.speaker]?.name ?? MERCHANT.name;
    if (merchant) {
      const at = projectToScreen(merchant.mesh.position.x, 1.85, merchant.mesh.position.z);
      showBark(text, name, at.x, at.y);
      const barkNodes = document.querySelectorAll<HTMLElement>('.dialogue-bark');
      const latest = barkNodes[barkNodes.length - 1];
      if (latest) latest.style.zIndex = '70';
    } else {
      hud.flashRoomBanner(MERCHANT.name, text);
    }
  };

  const grantVerb = (verb: Verb, x: number, z: number): void => {
    if (verbs.has(verb)) return;
    verbs.add(verb);
    player.phaseVerb = verbs.has('phase');
    audio.relic();
    audio.stinger('grant');
    particles.emitBurst(x, 1.1, z, 24, 'loot', 0x9cefff, 4.4);
    floatAt(x, 1.8, z, verbName(verb), 'relic');
    pushTags();
  };

  const grantWorldGear = (id: GearId, x: number, z: number): void => {
    if (hasGear(meta.gear, id)) return;
    meta.gear = grantGear(meta.gear, id);
    saveMeta(meta, localStore);
    syncBuild();
    if (id === 'charm-slot') {
      player.maxHp += 1;
      player.hp += 1;
      player.maxShield = buildStats.roomShields;
      player.shield = Math.min(player.maxShield, player.shield + 1);
    }
    const marker = gearMarkers.find((item) => item.id === id);
    marker?.mesh.removeFromParent();
    gearMarkers = gearMarkers.filter((item) => item.id !== id);
    audio.relic();
    audio.stinger('grant');
    particles.emitBurst(x, 1.1, z, 22, 'loot', id === 'dash-strike' ? 0x7cefff : 0xffd27a, 4.2);
    floatAt(x, 1.8, z, id === 'dash-strike' ? 'GALE DASH' : 'HEART LOCKET', 'relic');
    showPickup(id === 'dash-strike' ? 'Gale Dash' : 'Heart Locket');
    pushTags();
  };

  const grantRewardItem = (item: string | undefined): void => {
    if (!item) return;
    const def = RELICS.find((relic) => relic.id === item);
    if (!def) return;
    if (!extra.items.includes(item)) {
      extra = { ...extra, items: [...extra.items, item] };
      saveExtra();
    }
    if (!ownedRelics.includes(def.id)) ownedRelics = [...ownedRelics, def.id];
    syncBuild();
    player.maxShield = buildStats.roomShields;
    player.shield = Math.max(player.shield, buildStats.roomShields);
    hud.relics(ownedRelics);
    audio.relic();
    particles.emitBurst(player.x, 1.1, player.z, 24, 'loot', 0xffd255, 4.5);
    floatAt(player.x, 1.9, player.z, `+ ${def.name}`, 'relic');
  };

  const grantSideReward = (reward: SideQuest['reward']): void => {
    if (reward.shards > 0) gainShards(reward.shards);
    if (reward.lore) {
      save = addLore(save, reward.lore);
      saveCodex();
      showPickup(reward.loreTitle ?? 'Side-story fragment');
    }
    grantRewardItem(reward.item);
  };

  const advanceSide = (event: SideEvent): void => {
    const previous = extra.side;
    const next = onEvent(previous, event);
    if (next === previous) return;
    extra = { ...extra, side: next };
    sideHudDirty = true;
    saveExtra();
    for (const quest of SIDE_QUESTS) {
      if (sideStatus(quest, previous) !== 'ready' && sideStatus(quest, next) === 'ready') {
        hud.questToast('SIDE QUEST READY', quest.title, `Return to ${SPEAKERS[quest.giver]?.name ?? quest.giver} in ${ALL_AREA_IDS.has(quest.area as AreaId) ? areaById(quest.area as AreaId).title : quest.area}.`, '');
      }
    }
  };

  const applyShopEffect = (plan: EffectPlan): void => {
    if (plan.maxHp !== undefined) player.maxHp += plan.maxHp;
    if (plan.heal !== undefined) {
      player.hp = Math.min(player.maxHp, player.hp + plan.heal);
      spawn(heals, player.x, 0.1, player.z, 0.36);
      floatAt(player.x, 1.8, player.z, `+${plan.heal} HP`, 'heal');
    }
    if (plan.shield !== undefined) {
      shopShieldBonus += plan.shield;
      syncBuild();
      player.maxShield = buildStats.roomShields;
      player.shield = Math.min(player.maxShield, player.shield + plan.shield);
      floatAt(player.x, 1.8, player.z, `+${plan.shield} AEGIS`, 'heal');
    }
    if (plan.crit !== undefined) {
      shopCritBonus += plan.crit;
      syncBuild();
    }
    if (plan.dmg !== undefined) shopDamageMult += plan.dmg;
    if (plan.riposte !== undefined) riposteGauge = Math.min(FOCUS_MAX, riposteGauge + plan.riposte);
    if (plan.speed !== undefined) {
      shopSpeedMult += plan.speed;
      syncBuild();
    }
    if (plan.revealMap) {
      paintChart();
      shopGreeting = 'Chart of Halls: every room is now marked on your map.';
      hud.flashRoomBanner('CHART OF HALLS', 'Every room is now marked on your map.');
    }
    if (plan.loreCompass) {
      shopGreeting = 'Lore Compass: unfound pages in the current area glow brighter.';
      hud.flashRoomBanner('LORE COMPASS', 'Unfound pages in the current area now glow brighter.');
    }
  };

  const shopData = () => ({
    wallet: extra.wallet,
    cycle: save.cycle,
    merchantName: MERCHANT.name,
    greeting: shopGreeting,
  });
  const openShop = (): void => {
    if (!started || runOver || modalMode !== 'none' || shop.isOpen()) return;
    shopGreeting = MERCHANT.greet[Math.floor(runElapsed / 7) % MERCHANT.greet.length] ?? MERCHANT.name;
    audio.key();
    audio.setPaused(true);
    shop.open(shopData());
  };
  const buyFromMerchant = (id: string): void => {
    if (!shop.isOpen()) return;
    if (lastShopBuyId === id && elapsed - lastShopBuyAt < 0.25) return;
    lastShopBuyId = id;
    lastShopBuyAt = elapsed;
    const result = buy(extra.wallet, id, save.cycle);
    if (!result.ok) {
      if (result.reason === 'funds') merchantBark(MERCHANT.broke);
      else merchantBark(['That shelf space is already empty.']);
      return;
    }
    const item = STOCK.find((entry) => entry.id === id);
    if (!item) return;
    extra.wallet = result.state;
    runShards = extra.wallet.shards;
    if (item.kind === 'trinket' && !extra.items.includes(item.id)) {
      extra = { ...extra, items: [...extra.items, item.id] };
    }
    applyShopEffect(effectPlan(item.effect));
    saveExtra();
    autoSave.mark('shop');
    shop.update(shopData());
    audio.key();
    merchantBark(MERCHANT.thanks);
  };

  const collectLore = (marker: LoreMarker): void => {
    save = addLore(save, marker.page.id);
    saveCodex();
    marker.mesh.removeFromParent();
    const index = loreMarkers.indexOf(marker);
    if (index >= 0) loreMarkers.splice(index, 1);
    runStats.lore = save.lore.length;
    showPickup(marker.page.title);
    advanceSide({ type: 'lore', id: marker.page.id });
    audio.relic();
    audio.stinger('secret');
    checkAchievements();
  };

  const talkToNpc = (): boolean => {
    if (!room || !player.alive || runOver || modalMode !== 'none') return false;
    let nearest: NpcMarker | null = null;
    let nearestDistance = 2.2;
    for (const npc of npcMarkers) {
      const distance = Math.hypot(player.x - npc.mesh.position.x, player.z - npc.mesh.position.z);
      if (distance < nearestDistance) {
        nearest = npc;
        nearestDistance = distance;
      }
    }
    if (!nearest) return false;
    const speaker = nearest.speaker;
    const merchant = nearest.merchant;
    const quest = sideQuestAtMarker(nearest);
    if (quest) {
      const status = sideStatus(quest, extra.side);
      const rawLines = status === 'offered' ? quest.lines.offer : status === 'ready' ? quest.lines.done : quest.lines.progress;
      const lines: Line[] = rawLines.map((text) => ({ speaker: quest.giver, text, mood: status === 'ready' ? 'happy' : 'calm' }));
      queueDialogue(lines, () => {
        barks.quiet(speaker);
        if (status === 'offered') {
          extra = { ...extra, side: accept(extra.side, quest.id) };
          sideHudDirty = true;
          saveExtra();
          hud.questToast('SIDE QUEST ACCEPTED', quest.title, `${quest.count} ${quest.kind === 'slay' ? `${FOE_NAMES[quest.target] ?? quest.target} defeats` : quest.kind === 'collect' ? 'lore pages' : quest.kind === 'visit' ? 'destination reached' : 'arena cleared'}`, '');
          const clearedArena = quest.kind === 'arena' && extra.arenas.includes(quest.target.replace(/^arena:/, ''));
          if (clearedArena) advanceSide({ type: 'arena', id: quest.target });
        } else if (status === 'ready') {
          const result = turnIn(extra.side, quest.id);
          if (result.ok) {
            extra = { ...extra, side: result.state };
            sideHudDirty = true;
            if (result.reward) grantSideReward(result.reward);
            saveExtra();
            hud.questToast('SIDE QUEST COMPLETE', quest.title, `+${quest.reward.shards} Ember shards`, '');
          }
        }
        if (merchant) openShop();
      });
      return true;
    }
    if (merchant) {
      barks.quiet(speaker);
      openShop();
      return true;
    }
    const rawLines = BARKS[speaker] ?? [];
    const lines: Line[] = rawLines.map((text) => ({ speaker, text, mood: 'calm' }));
    queueDialogue(lines, () => barks.quiet(speaker));
    return true;
  };

  const removeArenaTelegraph = (pending: PendingArenaSpawn): void => {
    pending.ring.mesh.removeFromParent();
    pending.ring.mesh.geometry.dispose();
    const material = pending.ring.mesh.material;
    if (Array.isArray(material)) {
      for (const entry of material) entry.dispose();
    } else {
      material.dispose();
    }
  };
  const resetArena = (): void => {
    arena?.run.reset();
    arena = null;
    for (const pending of arenaPending) removeArenaTelegraph(pending);
    arenaPending = [];
    for (const enemy of arenaFoes) {
      enemy.alive = false;
      enemy.model?.dispose();
      enemy.model = null;
      enemy.rig.mesh.removeFromParent();
      enemy.lane.mesh.removeFromParent();
      enemy.disc.mesh.removeFromParent();
    }
    arenaFoes.clear();
  };
  const currentSetPiece = (): SetPiece | undefined => {
    if (!areaId || extra.arenas.some((id) => SET_PIECES.find((piece) => piece.id === id)?.area === areaId)) return undefined;
    return SET_PIECES.find((piece) => piece.area === areaId && !extra.arenas.includes(piece.id));
  };
  const queueArenaWave = (foes: Wave['foes']): void => {
    if (!room) return;
    const b = room.bounds;
    const candidates = [
      { x: b.minX + 2.1, z: b.minZ + 2.1 },
      { x: b.maxX - 2.1, z: b.minZ + 2.1 },
      { x: b.minX + 2.1, z: b.maxZ - 2.1 },
      { x: b.maxX - 2.1, z: b.maxZ - 2.1 },
      { x: 0, z: b.minZ + 2.1 },
      { x: 0, z: b.maxZ - 2.1 },
      { x: b.minX + 2.1, z: 0 },
      { x: b.maxX - 2.1, z: 0 },
    ];
    let slot = 0;
    for (const group of foes) {
      for (let count = 0; count < group.count; count += 1) {
        let chosen = candidates[slot % candidates.length]!;
        for (let attempt = 0; attempt < candidates.length; attempt += 1) {
          const candidate = candidates[(slot + attempt) % candidates.length]!;
          if (!hitsAny(candidate.x, candidate.z, 0.75, room.solids)
            && Math.hypot(candidate.x - player.x, candidate.z - player.z) > 2.2) {
            chosen = candidate;
            break;
          }
        }
        const ring = createDangerDisc();
        ring.mesh.visible = true;
        ring.mesh.scale.setScalar(0.85);
        ring.mesh.position.set(chosen.x, 0.07, chosen.z);
        ring.progress.value = 0;
        room.group.add(ring.mesh);
        arenaPending.push({ kind: group.kind as Enemy['kind'], x: chosen.x, z: chosen.z, remaining: 0.6, ring });
        slot += 1;
      }
    }
  };
  const handleArenaEvents = (events: ReturnType<ArenaRun['start']>): void => {
    const active = arena;
    if (!active) return;
    for (const event of events) {
      if (event.type === 'intro') {
        showAreaCard(active.piece.title, event.text, 3000);
        audio.roar();
      } else if (event.type === 'wave') {
        queueArenaWave(event.foes);
        hud.flashRoomBanner(`${active.piece.title} · WAVE ${event.index + 1}`, 'Watch the floor: arena foes arrive in 0.6 seconds.');
      } else {
        if (!extra.arenas.includes(active.piece.id)) {
          extra = { ...extra, arenas: [...extra.arenas, active.piece.id] };
          gainShards(event.reward.shards);
          grantRewardItem(event.reward.item);
          saveExtra();
          autoSave.mark('arena');
          advanceSide({ type: 'arena', id: `arena:${active.piece.area}` });
        }
        showAreaCard(active.piece.title, event.text, 3200);
        audio.stinger('clear');
        arena = null;
      }
    }
  };
  const updateArena = (dt: number): void => {
    if (!room || runOver) return;
    if (!arena) {
      const piece = currentSetPiece();
      if (!piece || !player.alive || modalMode !== 'none') return;
      const centreRadius = Math.min(room.bounds.maxX - room.bounds.minX, room.bounds.maxZ - room.bounds.minZ) * 0.22;
      const foothold = Math.hypot(player.x - arenaEntryX, player.z - arenaEntryZ) > 3.2;
      if (!foothold || Math.hypot(player.x, player.z) >= centreRadius) return;
      arena = { piece, run: new ArenaRun(piece) };
      for (const exit of room.exits) {
        exit.pad.visible = false;
        exit.gateMesh.position.y = 1.18;
      }
      handleArenaEvents(arena.run.start());
    }
    for (let index = arenaPending.length - 1; index >= 0; index -= 1) {
      const pending = arenaPending[index]!;
      pending.remaining -= dt;
      pending.ring.progress.value = Math.max(0, Math.min(1, 1 - pending.remaining / 0.6));
      if (pending.remaining > 0) continue;
      const enemy = spawnFoe(scene, bank, room, pending.kind, pending.x, pending.z, { hpScale: foeScale() });
      arenaFoes.add(enemy);
      removeArenaTelegraph(pending);
      arenaPending.splice(index, 1);
    }
    let alive = arenaPending.length;
    for (const enemy of arenaFoes) if (enemy.alive) alive += 1;
    handleArenaEvents(arena.run.update(dt, alive));
  };

  const enterArea = (id: AreaId, from: Dir | null) => {
    resetArena();
    const def = areaById(id);
    audio.setArea(id);
    disposeRoom(scene, room);
    resetBursts();
    const use = rulesFor(id);
    const bp = makeBlueprint(visited.size, def.kind, rng, use.ashWarden);
    bp.areaId = id;
    bp.title = def.boss && use.ashWarden ? 'Ash Warden' : def.title;
    bp.squad = def.squad;
    bp.total = AREA_COUNT;
    bp.portals = def.links.map((link) => ({
      dir: link.dir,
      toId: link.to,
      toTitle: areaById(link.to).title,
      gate: link.gate,
      hint: link.gate === 'open' ? areaById(link.to).title : gateHint(link.gate),
    }));
    if (def.boss && use.ashWarden) bossName = 'Ash Warden';
    else if (def.boss) bossName = 'Sovereign Beetle';
    else if (def.miniboss) bossName = id === 'gale-aerie' ? 'Gale Harrier' : 'Chain Seneschal';

    room = buildRoom(scene, bank, bp, rng, quality, use);
    if (def.kind === 'well') wellPact = rollPact(rng);
    if (def.grant && !verbs.has(def.grant)) {
      room.extras.push({ x: -6.4, z: 5.4, kind: 'grant', verb: def.grant, id: `${id}-grant` });
    }
    if (def.shrine && def.kind !== 'sanctuary') {
      room.extras.push({ x: 0.2, z: 6.1, kind: 'shrine', id: `${id}-shrine` });
    }
    if (def.secret && !meta.foundSecrets.includes(`${id}-${def.secret}`)) {
      room.extras.push({ x: 6.6, z: 5.2, kind: 'secret', secret: def.secret, id: `${id}-${def.secret}` });
    }
    gearMarkers = [];
    const gearSpot = GEAR_PLACEMENTS[id];
    if (gearSpot && !hasGear(meta.gear, gearSpot.id)) {
      room.extras.push({ x: gearSpot.x, z: gearSpot.z, kind: 'upgrade', upgrade: gearSpot.id, id: `${id}-${gearSpot.id}` });
      const mesh = new Mesh(gearGeometry, gearMaterial);
      mesh.position.set(gearSpot.x, 0.85, gearSpot.z);
      room.group.add(mesh);
      gearMarkers.push({ id: gearSpot.id, mesh, phase: gearSpot.id === 'dash-strike' ? 0.4 : 1.3 });
    }
    addStoryToRoom(id);

    scene.background = new Color(room.bgHex);
    scene.fog = new Fog(room.fogHex, def.fogNear, def.fogFar);
    sun.color.setHex(room.sunHex);
    sun.intensity = room.sunIntensity;
    hemi.color.setHex(room.hemiSky);
    hemi.groundColor.setHex(room.hemiGround);
    heroFill.color.setHex(def.fill);
    mistMat.color.setHex(room.fogHex);
    mistMat.emissive.setHex(def.fill);
    ridgeMat.emissive.setHex(room.bgHex);

    particles.setRoom(
      room.bounds,
      room.torches.map((t) => ({ x: t.x, y: 1.3, z: t.z, kind: 'ember' as const })),
      room.emberHex,
    );

    const b = room.bounds;
    const spawn = from === 'n' ? { x: 0, z: b.minZ + 2.2 }
      : from === 's' ? { x: 0, z: b.maxZ - 2.2 }
        : from === 'e' ? { x: b.maxX - 2.2, z: 0 }
          : from === 'w' ? { x: b.minX + 2.2, z: 0 }
            : { x: room.spawnX, z: room.spawnZ };
    refreshPlayerRoom(player, buildStats, spawn.x, spawn.z);
    focus.x = player.x;
    focus.z = player.z;
    arenaEntryX = spawn.x;
    arenaEntryZ = spawn.z;
    areaId = id;
    entryDir = from;
    visited.add(id);
    chartDirty = true;
    autoSave.mark('travel');
    lastFogArea = null;
    fog.reveal(def.col + 0.5, def.row + 0.5, 1.6);
    fogDirty = true;
    rebuildMarkers();
    advanceSide({ type: 'enter', area: id });
    if (!save.areas.includes(id)) {
      save = addArea(save, id);
      saveCodex();
      const card = AREA_CARDS[id];
      if (card) {
        const screen = activeScreen;
        if (screen) {
          void screen.done.then(() => {
            if (areaId === id) showAreaCard(card.title, card.subtitle);
          });
        } else {
          showAreaCard(card.title, card.subtitle);
        }
      }
    }
    runStats.areas = save.areas.length;
    checkAchievements();
    if (def.boss) bossTookDamage = false;
    const already = cleared.has(id);
    const quiet = def.kind === 'sanctuary' || def.squad === 'empty';
    roomCleared = already || quiet;
    roomRewardClaimed = already;
    if (!already && quiet) cleared.add(id);
    roomsClearedCount = cleared.size;
    roomTookDamage = false;
    doorSlide = roomCleared ? 1 : 0;
    lavaBurnCd = 0;
    phaseHits.clear();
    player.phaseVerb = verbs.has('phase');

    if (def.boss) {
      const boss = room.enemies.find((e) => e.kind === 'boss');
      if (boss) wakeBoss(boss);
    }
    if (def.boss || def.miniboss) audio.stinger('boss');
    hud.room(Math.max(0, visited.size - 1), AREA_COUNT, bp.title, currentSeed, isDailyRun);
    if (started) {
      hud.flashRoomBanner(bp.title, def.grant && !verbs.has(def.grant)
        ? `${verbName(def.grant)} is in this hall.`
        : def.miniboss
          ? (id === 'gale-aerie'
            ? 'The Gale Harrier hunts. Dodge the dive, then the slam.'
            : 'The Chain Seneschal waits. Riposte the yank.')
          : 'Doors you have earned stay open.');
    }
    paintChart();
    pushTags();
  };

  const tryRevive = () => {
    audio.stinger('death');
    if (revives > 0 && checkpoint) {
      revives -= 1;
      player.alive = true;
      player.hp = player.maxHp;
      player.state = 'idle';
      player.stateT = 0;
      player.rig.scaleY.value = 1;
      score = Math.round(score * 0.9);
      enterArea(checkpoint, null);
      audio.heal();
      floatAt(player.x, 1.8, player.z, 'SHRINE REVIVE', 'heal');
      pushTags();
      return;
    }
    finishRun(false);
  };

  const openRelicModal = () => {
    relicOffers = rollRelicOffers(rng, ownedRelics, 3);
    if (relicOffers.length === 0) {
      roomRewardClaimed = true;
      return;
    }
    modalMode = 'relic';
    modalSelected = 0;
    hud.showRelicOffer(relicOffers, ownedRelics, 0);
  };

  const openSanctuaryModal = () => {
    sanctuaryOptions = [
      {
        id: 'heal',
        title: 'Ember Hearth',
        badge: 'REST · VITALITY',
        icon: 'icons/chalice.png',
        desc: oathId === 'greed'
          ? `Greed Pact: restore only +${healAmount(1)} HP and refill Aegis. No extra Max HP.`
          : `Restore +${healAmount(3)} HP, gain +1 Max HP for this run, and refill Aegis.`,
      },
      {
        id: 'relic',
        title: 'Runic Altar',
        badge: 'FORGE · RELIC',
        icon: 'icons/storm.png',
        desc: 'Commune with the shrine to choose 1 of 3 Relics.',
      },
    ];
    modalMode = 'sanctuary';
    modalSelected = 0;
    hud.showSanctuaryOffer(sanctuaryOptions, 0);
  };

  const openWellModal = () => {
    if (!wellPact || modalMode !== 'none') return;
    const cards: WellCard[] = [
      {
        id: 'drink',
        title: `${wellPact.boonName} / ${wellPact.curseName}`,
        badge: 'DRINK · BOON AND CURSE',
        icon: wellPact.icon,
        desc: `${wellPact.boonDesc} Curse: ${wellPact.curseDesc}`,
      },
      {
        id: 'ambush',
        title: 'Break the Seal',
        badge: REST_AREAS.includes('well') ? 'CLEAN RELIC · SAFE' : 'FIGHT · CLEAN RELIC',
        icon: 'icons/fang.png',
        desc: REST_AREAS.includes('well')
          ? 'Refuse the pact. The keeper stills the shades; the relic is yours with no curse.'
          : 'Refuse the pact. Three shades rise. Win, and the relic is yours with no curse.',
      },
    ];
    modalMode = 'well';
    modalSelected = 0;
    hud.showWellOffer(cards, 0);
  };

  const pickModal = (idx: number) => {
    if (modalMode === 'relic') {
      const chosen = relicOffers[idx];
      if (!chosen) return;
      ownedRelics = [...ownedRelics, chosen.id];
      syncBuild();
      player.maxShield = buildStats.roomShields;
      player.shield = Math.max(player.shield, buildStats.roomShields);
      modalMode = 'none';
      roomRewardClaimed = true;
      hud.hideModal();
      hud.relics(ownedRelics);
      audio.relic();
      particles.emitBurst(player.x, 1.1, player.z, 26, 'loot', 0xffd255, 4.5);
      floatAt(player.x, 1.9, player.z, `+ ${chosen.name}`, 'relic');
    } else if (modalMode === 'sanctuary') {
      const opt = sanctuaryOptions[idx];
      if (!opt) return;
      modalMode = 'none';
      hud.hideModal();
      if (opt.id === 'heal') {
        roomRewardClaimed = true;
        if (oathId === 'greed') {
          player.hp = Math.min(player.maxHp, player.hp + healAmount(1));
        } else {
          player.maxHp += 1;
          player.hp = Math.min(player.maxHp, player.hp + healAmount(3));
        }
        player.shield = player.maxShield;
        if (areaId) checkpoint = areaId;
        audio.heal();
        spawn(heals, player.x, 0.1, player.z, 0.45);
        particles.emitBurst(player.x, 0.8, player.z, 22, 'heal', 0x55ffaa, 3.6);
        floatAt(player.x, 1.8, player.z, oathId === 'greed' ? `+${healAmount(1)} HP` : `+${healAmount(3)} HP · +1 MAX HP`, 'heal');
      } else {
        openRelicModal();
      }
    } else if (modalMode === 'well') {
      const choice = idx === 0 ? 'drink' : 'ambush';
      if (!room || !wellPact) return;
      modalMode = 'none';
      hud.hideModal();
      if (choice === 'drink') {
        boon = wellPact.boon;
        curse = wellPact.curse;
        boonName = wellPact.boonName;
        curseName = wellPact.curseName;
        if (boon === 'iron_lung') {
          player.maxHp += 2;
          player.hp += 2;
        }
        if (curse === 'brittle') {
          player.maxHp = Math.max(1, player.maxHp - 1);
          player.hp = Math.min(player.hp, player.maxHp);
        }
        syncBuild();
        roomCleared = true;
        roomRewardClaimed = true;
        if (areaId) {
          cleared.add(areaId);
          roomsClearedCount = cleared.size;
        } else {
          roomsClearedCount += 1;
        }
        const shardGain = Math.round(14 * runShardMult());
        gainShards(shardGain);
        score += Math.round(180 * runScoreMult());
        audio.relic();
        particles.emitBurst(player.x, 1.1, player.z, 24, 'loot', 0x9ec4ff, 4.4);
        floatAt(player.x, 1.9, player.z, `${boonName} / ${curseName}`, 'relic');
        pushTags();
      } else {
        room.ambush = true;
        if (areaId && REST_AREAS.includes(areaId)) {
          audio.stinger('grant');
          hud.flashRoomBanner('SEAL CALMED', 'The keeper stills the shades. A clean relic is yours.');
        } else {
          spawnFoe(scene, bank, room, 'shade', -2.2, -2.2, { hpScale: foeScale() });
          spawnFoe(scene, bank, room, 'shade', 2.3, -3.1, { hpScale: foeScale() });
          spawnFoe(scene, bank, room, 'moth', 0.2, -5.2, { hpScale: foeScale() });
          audio.roar();
          hud.flashRoomBanner('SEAL BROKEN', 'Shades answer. A clean relic waits if you win.');
        }
      }
    }
  };

  const finishRun = (didWin: boolean) => {
    if (runOver) return;
    resetArena();
    syncRunStats();
    saveCodex();
    runOver = true;
    won = didWin;
    if (didWin) {
      roomsClearedCount = AREA_COUNT;
      const winBonus = Math.round(1200 * runScoreMult());
      const shardBonus = Math.round(45 * runShardMult());
      score += winBonus;
      gainShards(shardBonus);
      audio.win();
      particles.emitBurst(player.x, 1.2, player.z, 48, 'loot', 0xffd255, 5.5);
    } else {
      audio.die();
      spawn(smokes, player.x, 0.2, player.z, 0.45);
    }
    recordRunResult(meta, score, runShards, maxCombo, didWin, isDailyRun ? currentSeed : null, localStore);
    extra.wallet = { ...extra.wallet, shards: 0 };
    saveExtra();
    hud.refreshMeta(meta, opts);
    if (didWin) {
      endingRequested = true;
      return;
    }
    const graded = letterGrade({
      won: didWin,
      roomsCleared: roomsClearedCount,
      noHitRooms,
      damageTaken,
      elapsedSec: runElapsed,
    });
    hud.showRecap({
      won: didWin,
      seed: currentSeed,
      isDaily: isDailyRun,
      score,
      bestScore: meta.bestScore,
      dailyBest: isDailyRun ? (meta.dailyBest[currentSeed] ?? score) : null,
      roomsCleared: roomsClearedCount,
      totalRooms: AREA_COUNT,
      kills: killsCount,
      maxCombo,
      elapsedSec: runElapsed,
      shardsEarned: runShards,
      relics: ownedRelics,
      grade: graded.letter,
      gradeReason: graded.reason,
      oathName: oathById(oathId).name,
      modifierNames: modifiers.map((id) => modifierById(id).name),
      boonName,
      curseName,
      perfectDodges,
      ripostes: riposteCasts,
      damageTaken,
      noHitRooms,
      bossName,
    }, meta);
  };

  const coachGlyphs = () => ({
    move: input.device === 'pad' ? 'the left stick' : 'WASD or arrows',
    dodge: promptGlyph('dodge'),
    attack: promptGlyph('attack'),
    heavy: promptGlyph('heavy'),
    spin: promptGlyph('spin'),
    javelin: promptGlyph('javelin'),
    swap: promptGlyph('swap'),
    riposte: promptGlyph('riposte'),
    grapple: promptGlyph('grapple'),
  });

  const startRun = (customSeed?: string) => {
    if (shop.isOpen()) shop.close();
    if (journal.isOpen()) journal.close();
    storyGeneration += 1;
    presentingEnding = false;
    endingReached = false;
    endingRequested = false;
    defeatedBosses.clear();
    dialogueJobs.length = 0;
    dialoguePlaying = false;
    dialogue.skip();
    dialogueDrain?.();
    dialogueDrain = null;
    newAchievements.length = 0;
    runStats = {
      ...emptyStats(),
      difficulty: save.difficulty,
      cycle: save.cycle,
      lore: save.lore.length,
      areas: save.areas.length,
    };
    runMods = ngPlus(difficulty(save.difficulty), save.cycle);
    damageFraction = 0;
    bossTookDamage = false;
    calmRemaining = 0;
    hud.closeOptions();
    const clean = (customSeed ?? currentSeed).trim().toUpperCase() || getDailySeed();
    currentSeed = clean;
    isDailyRun = clean === getDailySeed();
    rng = new SeededRng(currentSeed);

    ownedRelics = RELICS.filter((relic) => extra.items.includes(relic.id)).map((relic) => relic.id);
    sideHudDirty = true;
    boon = null;
    curse = null;
    boonName = null;
    curseName = null;
    wellPact = null;
    riposteGauge = 0;
    paused = false;
    perfectDodges = 0;
    riposteCasts = 0;
    damageTaken = 0;
    noHitRooms = 0;
    settledDeaths.clear();
    shopDamageMult = 1;
    shopCritBonus = 0;
    shopSpeedMult = 1;
    shopShieldBonus = 0;
    syncBuild();
    resetPlayerForRun(player, buildStats);
    const hpPenalty = Math.max(0, oathById(oathId).hpPenalty - (oathId === 'glass' && meta.upgrades.oathBrand ? 1 : 0));
    if (hpPenalty > 0) {
      player.maxHp = Math.max(3, player.maxHp - hpPenalty);
      player.hp = player.maxHp;
    }
    hud.relics(ownedRelics);

    started = true;
    runOver = false;
    won = false;
    modalMode = 'none';
    roomsClearedCount = 0;
    killsCount = 0;
    killHealCounter = 0;
    score = 0;
    runShards = 0;
    const persistentBought: Record<string, number> = {};
    for (const item of STOCK) {
      if (item.kind === 'trinket' && extra.items.includes(item.id)) persistentBought[item.id] = 1;
    }
    extra.wallet = { ...emptyWallet(0), bought: persistentBought };
    saveExtra();
    combo = 0;
    maxCombo = 0;
    comboTimer = 0;
    runElapsed = 0;
    hitstop = 0;
    slowmoT = 0;
    trauma = 0;
    buffers.attack = 0;
    buffers.heavy = 0;
    buffers.dodge = 0;
    buffers.spin = 0;
    buffers.javelin = 0;

    audio.unlock();
    audio.setPaused(false);
    audio.startDrone();
    hud.title(false, currentSeed, meta, opts);
    hud.hideModal();
    hud.hideRecap();
    hud.paused(false);
    hud.playing(true);
    hud.coach(coachText(coachStep, coachGlyphs()));
    input.clearHeld();

    visited.clear();
    cleared.clear();
    verbs.clear();
    shortcuts.clear();
    checkpoint = 'courtyard';
    questShown = -1;
    revives = 2;
    mapOpen = false;
    minimap.setMode('mini');
    if (mapTravelEl) mapTravelEl.hidden = true;
    silenceT = 0;
    areaId = null;
    entryDir = null;
    player.maxHp += meta.healthShards;
    player.hp = player.maxHp;
    player.maxStamina = 100 + meta.staminaShards * 15;
    player.stamina = player.maxStamina;
    if (!save.seenIntro) {
      save = { ...save, seenIntro: true };
      saveCodex();
      trackScreen(showIntro(SCRIPTS.intro.map((line) => line.text), {
        holdToSkip: settings.holdToSkip,
        reducedMotion: settings.reducedMotion,
      }));
    }
    enterArea('courtyard', null);
  };

  const startDaily = () => startRun(getDailySeed());
  const restart = () => startRun(currentSeed);

  const activeSolids = (): AABB[] => {
    if (!room) return [];
    const list = room.solids.slice();
    if (!room.blueprint.areaId) {
      if (!roomCleared || !roomRewardClaimed) {
        for (const ex of room.exits) list.push(ex.solid);
      }
      return list;
    }
    for (const ex of room.exits) {
      if (ex.dir === 'legacy') continue;
      if (arena?.run.sealed) {
        list.push(ex.solid);
        continue;
      }
      const entrance = entryDir !== null && ex.dir === entryDir;
      const link = areaById(room.blueprint.areaId as AreaId).links.find((item) => item.dir === ex.dir);
      const pass = entrance || (link ? linkPassable(link, verbs, shortcuts) : false);
      if (!pass || !roomCleared && !entrance) {
        list.push(ex.solid);
        continue;
      }
      if (link?.gate === 'phase' && verbs.has('phase') && !entrance) {
        list.push({ ...ex.solid, phase: true });
      } else if ((link?.gate === 'climb' || link?.gate === 'grapple') && !entrance) {
        list.push(ex.solid);
      }
    }
    return list;
  };

  const blockBoxes = (skip?: PushBlock): AABB[] => {
    if (!room) return [];
    return room.blocks.filter((b) => b !== skip).map((b) => ({
      minX: b.x - b.half,
      maxX: b.x + b.half,
      minZ: b.z - b.half,
      maxZ: b.z + b.half,
    }));
  };

  const plateDown = (): boolean => {
    if (!room || !room.plate) return false;
    const b = room.blocks[0];
    if (!b) return false;
    return Math.hypot(b.x - room.plateX, b.z - room.plateZ) < 0.72;
  };

  const slideBlocks = (dt: number) => {
    if (!room) return;
    for (const block of room.blocks) {
      if (!block.sliding) continue;
      block.slide += dt / TUNE.pushTime;
      const k = Math.min(1, block.slide);
      const s = k * k * (3 - 2 * k);
      block.x = block.fromX + (block.toX - block.fromX) * s;
      block.z = block.fromZ + (block.toZ - block.fromZ) * s;
      if (k >= 1) block.sliding = false;
      block.mesh.position.set(block.x, 0.58, block.z);
    }
  };

  const tryPush = (block: PushBlock, dirX: number, dirZ: number): boolean => {
    if (block.sliding || !room) return false;
    if (dirX <= 0 || dirZ !== 0 || block.x >= room.plateX - 0.1) return false;
    const step = Math.min(TUNE.pushStep, room.plateX - block.x);
    const nx = block.x + dirX * step;
    const nz = block.z;
    const walls = activeSolids().concat(blockBoxes(block));
    if (hitsAny(nx, nz, block.half - 0.04, walls)) return false;
    block.sliding = true;
    block.slide = 0;
    block.fromX = block.x;
    block.fromZ = block.z;
    block.toX = nx;
    block.toZ = nz;
    audio.push();
    spawn(dusts, nx, 0.04, nz, 0.28);
    return true;
  };

  const resolveBlocks = () => {
    if (!room || room.blocks.length === 0) return;
    const wish = input.wish();
    const walls = activeSolids();
    for (const block of room.blocks) {
      const dx = player.x - block.x;
      const dz = player.z - block.z;
      const penX = player.r + block.half - Math.abs(dx);
      const penZ = player.r + block.half - Math.abs(dz);
      if (penX <= 0 || penZ <= 0) continue;
      if (penX < penZ) {
        const dir = dx < 0 ? 1 : -1;
        if (!block.sliding && Math.sign(wish.x) === dir && Math.abs(wish.x) > 0.35) tryPush(block, dir, 0);
        const nx = player.x + (dx >= 0 ? penX : -penX);
        if (!hitsAny(nx, player.z, player.r, walls)) player.x = nx;
      } else {
        const nz = player.z + (dz >= 0 ? penZ : -penZ);
        if (!hitsAny(player.x, nz, player.r, walls)) player.z = nz;
      }
    }
  };

  /** Apply damage + elemental relic procs + Thermal Shock synergy + scoring to an enemy. */
  const damageEnemy = (
    enemy: Enemy,
    baseDamage: number,
    dirX: number,
    dirZ: number,
    optsHit: {
      knockMult?: number;
      source: 'melee' | 'spin' | 'javelin' | 'deflect' | 'ember' | 'shatter' | 'lightning' | 'lava';
      isDashStrike?: boolean;
      pierce?: boolean;
      heavy?: boolean;
      charged?: boolean;
      launch?: boolean;
      stagger?: number;
      finisher?: string;
    },
  ) => {
    if (!enemy.alive || !room || (enemy.kind === 'gargoyle' && !enemy.awake)) return;

    // Elemental status application BEFORE crit evaluation
    const wasChilled = enemy.chillT > 0;
    let triggerThermal = false;

    const fromSip = boon === 'ember_sip' && (optsHit.source === 'melee' || optsHit.source === 'spin');
    if (optsHit.source === 'melee' || optsHit.source === 'ember' || fromSip) {
      if (buildStats.hasBurn || optsHit.source === 'ember' || fromSip) {
        enemy.burnT = Math.max(enemy.burnT, fromSip && !buildStats.hasBurn ? 2.1 : 3.3);
        if (wasChilled && buildStats.hasThermalShock) triggerThermal = true;
      }
    }
    if (optsHit.source === 'javelin' || optsHit.source === 'spin') {
      if (buildStats.hasChill) {
        enemy.chillT = 4.2;
        spawn(ices, enemy.x, 0.8, enemy.z, 0.28);
        particles.emitBurst(enemy.x, 0.8, enemy.z, 10, 'ice', 0x6ce2ff, 3.2);
      }
    }
    if (optsHit.source === 'lightning') {
      enemy.shockT = 2.8;
      if (wasChilled && buildStats.hasThermalShock) triggerThermal = true;
    }

    // Critical calculation (base crit + guaranteed Phantom Cloak crit + Executioner's Fang status crit!)
    const statused = hasAnyStatus(enemy);
    const critRoll = player.guaranteedCrit
      || optsHit.source === 'deflect'
      || (statused && buildStats.statusCritMult > 1)
      || Math.random() < buildStats.baseCritChance;

    let dmg = baseDamage;
    if (enemy.kind === 'lancer' && (enemy.state === 'recover' || optsHit.heavy)) dmg += 2;
    if (optsHit.isDashStrike && (enemy.kind === 'shade' || enemy.kind === 'moth')) dmg += 1;
    if (enemy.kind === 'moth' && optsHit.source === 'javelin') dmg += 1;
    if (optsHit.charged && (enemy.kind === 'golem' || enemy.kind === 'boss' || enemy.kind === 'seneschal')) dmg += 1;
    if (enemy.kind === 'gargoyle' && enemy.state === 'recover' && optsHit.heavy) dmg = Math.max(dmg + 1, Math.round(dmg * 1.5));
    if (enemy.broken) dmg = Math.max(dmg + 1, Math.round(dmg * 1.5));
    if (optsHit.source !== 'lava') dmg = Math.max(1, Math.round(dmg * oathById(oathId).damageMult * shopDamageMult));
    if (critRoll && optsHit.source !== 'lava' && optsHit.source !== 'shatter') {
      const mult = statused && buildStats.statusCritMult > 1 ? buildStats.statusCritMult : 1.5;
      dmg = Math.max(baseDamage + 1, Math.round(baseDamage * mult));
      player.guaranteedCrit = false;
    }

    const pierce = Boolean(optsHit.pierce) || Boolean(optsHit.heavy) || Boolean(optsHit.charged)
      || optsHit.source === 'spin' || optsHit.source === 'javelin' || optsHit.source === 'deflect';
    const res = strikeEnemy(enemy, dmg, dirX, dirZ, optsHit.knockMult ?? 1, pierce, optsHit.stagger ?? (optsHit.heavy ? 3 : 1));
    if (res === 'no') return;

    // Ricochet Rune: melee hits cool down Runic Javelin 45% faster!
    if (optsHit.source === 'melee' && buildStats.hasRicochet) {
      player.javelinCd = Math.max(0, player.javelinCd - 0.52);
    }

    // Visual & audio impact feedback
    const midX = (player.x + enemy.x) * 0.5;
    const midZ = (player.z + enemy.z) * 0.5;
    spawn(impacts, midX, 0.9, midZ, 0.22, 0, critRoll ? 0xffe466 : undefined, critRoll ? 1.25 : 1);
    particles.emitBurst(
      enemy.x,
      0.9,
      enemy.z,
      critRoll ? 18 : 10,
      'spark',
      critRoll ? 0xffe066 : optsHit.source === 'javelin' ? 0x6be5ff : 0xff9e44,
      critRoll ? 5.6 : 4.0,
    );
    floatAt(
      enemy.x,
      1.5,
      enemy.z,
      optsHit.finisher ? `${optsHit.finisher} ${dmg}` : critRoll ? `${dmg}!` : `${dmg}`,
      optsHit.finisher ? 'synergy' : critRoll ? 'crit' : 'dmg',
    );
    if (optsHit.launch) enemy.airT = Math.max(enemy.airT, 0.75);

    if (enemy.cue === 'break') {
      hitstop = Math.max(hitstop, opts.reducedMotion ? 0 : 0.09);
      addShake(TUNE.shakeHeavy);
    } else if (critRoll) {
      audio.crit();
      hitstop = Math.max(hitstop, TUNE.hitstopCrit);
      slowmoT = Math.max(slowmoT, 0.14);
      addShake(TUNE.shakeCrit);
      input.rumble(0.55, 0.3, 90, opts.rumble && !opts.reducedMotion);
    } else {
      audio.hit();
      const heavyStop = Boolean(optsHit.heavy) || Boolean(optsHit.charged);
      hitstop = Math.max(hitstop, heavyStop ? TUNE.hitstopHeavy : dmg >= 2 ? TUNE.hitstopHeavy : TUNE.hitstopLight);
      addShake(heavyStop ? TUNE.shakeHeavy : TUNE.shakeHit);
      input.rumble(heavyStop ? 0.45 : 0.18, heavyStop ? 0.25 : 0.12, heavyStop ? 90 : 45, opts.rumble && !opts.reducedMotion);
    }

    addComboHit(optsHit.finisher ? 170 : optsHit.source === 'deflect' ? 140 : critRoll ? 90 : 50);
    if (optsHit.source !== 'lava') gainFocus(optsHit.source === 'deflect' ? 14 : 8);

    // Storm Coil: every 3rd melee hit or Dash-Strike chains lightning to 2 nearby foes!
    if (optsHit.source === 'melee' && buildStats.hasChainLightning) {
      player.hitCounter += 1;
      if (player.hitCounter % 3 === 0 || optsHit.isDashStrike) {
        audio.bolt();
        spawn(bolts, enemy.x, 0.9, enemy.z, 0.28);
        enemy.shockT = 2.8;
        if (wasChilled && buildStats.hasThermalShock) triggerThermal = true;
        const nearby = room.enemies
          .filter((other) => other.alive && other.id !== enemy.id && Math.hypot(other.x - enemy.x, other.z - enemy.z) < 5.5)
          .slice(0, 2);
        for (const other of nearby) {
          spawn(bolts, other.x, 0.9, other.z, 0.3);
          particles.emitBurst(other.x, 0.9, other.z, 10, 'spark', 0x7ceeff, 4.2);
          damageEnemy(other, 2, 0, 0, { knockMult: 0.3, source: 'lightning' });
        }
      }
    }

    // Thermal Shock Synergy: Shatter Nova AoE!
    if (triggerThermal) {
      enemy.chillT = 0;
      audio.shatter();
      spawn(ices, enemy.x, 0.9, enemy.z, 0.38, 0, 0x80f4ff, 1.6);
      particles.emitBurst(enemy.x, 0.9, enemy.z, 26, 'ice', 0x84f2ff, 6.2);
      floatAt(enemy.x, 2.0, enemy.z, 'SHATTER +4!', 'synergy');
      addShake(0.36);
      for (const other of room.enemies) {
        if (!other.alive) continue;
        if (Math.hypot(other.x - enemy.x, other.z - enemy.z) < 3.8) {
          strikeEnemy(other, 4, (other.x - enemy.x) * 0.4, (other.z - enemy.z) * 0.4, 0.8);
          if (!other.alive) handleEnemyDeath(other);
        }
      }
    }

    if (res === 'kill') {
      handleEnemyDeath(enemy);
    }
  };

  const handleEnemyDeath = (enemy: Enemy) => {
    if (settledDeaths.has(enemy.id)) return;
    settledDeaths.add(enemy.id);
    enemy.model?.dispose();
    enemy.model = null;
    killsCount += 1;
    killHealCounter += 1;
    save = addKill(save, enemy.kind);
    saveCodex();
    advanceSide({ type: 'kill', kind: enemy.kind });
    arenaFoes.delete(enemy);
    runStats.killsByKind[enemy.kind] = (runStats.killsByKind[enemy.kind] ?? 0) + 1;
    const baseScore = enemy.kind === 'boss' ? 1000
      : enemy.isElite ? 450
        : enemy.kind === 'golem' ? 280
          : enemy.kind === 'shade' || enemy.kind === 'moth' ? 180
            : 150;
    const shardBase = enemy.kind === 'boss' ? 35
      : enemy.isElite ? 18
        : enemy.kind === 'golem' ? 9
          : enemy.kind === 'shade' || enemy.kind === 'moth' ? 6
            : 5;
    const shardGain = Math.round(shardBase * runShardMult());
    score += Math.round(baseScore * comboMult() * runScoreMult());
    gainShards(shardGain);

    spawn(sparks, enemy.x, 1.0, enemy.z, 0.38);
    spawn(smokes, enemy.x, 0.3, enemy.z, 0.44);
    particles.emitBurst(enemy.x, 0.9, enemy.z, enemy.kind === 'boss' ? 42 : 22, 'loot', 0xffcc44, 5.2);
    hitstop = Math.max(hitstop, TUNE.hitstopKill);
    slowmoT = Math.max(slowmoT, enemy.kind === 'boss' ? 0.35 : 0.14);
    addShake(enemy.kind === 'boss' ? 0.55 : TUNE.shakeKill);

    if (buildStats.hasVampiric && killHealCounter >= 5) {
      killHealCounter = 0;
      if (player.hp < player.maxHp) {
        player.hp = Math.min(player.maxHp, player.hp + healAmount(1));
        audio.heal();
        spawn(heals, player.x, 0.1, player.z, 0.36);
        floatAt(player.x, 1.7, player.z, `+${healAmount(1)} HP`, 'heal');
      }
    }

    if (enemy.kind === 'splitter' && room) {
      spawnFoe(scene, bank, room, 'mite', enemy.x + 0.85, enemy.z + 0.2, { hpScale: foeScale() * 0.85 });
      spawnFoe(scene, bank, room, 'mite', enemy.x - 0.75, enemy.z + 0.35, { hpScale: foeScale() * 0.85 });
      floatAt(enemy.x, 1.6, enemy.z, 'SPLIT', 'hurt');
    }
    if (enemy.kind === 'boss' || enemy.kind === 'seneschal' || enemy.kind === 'harrier') {
      defeatedBosses.add(enemy.name);
    }
    if (enemy.kind === 'boss') {
      runStats.bossDown = true;
      runStats.perfectBoss = !bossTookDamage;
    }
    checkAchievements();
    if (enemy.kind === 'boss') {
      finishRun(true);
    } else {
      audio.die();
    }
  };

  const applyPlayerHurt = (amount: number, dirX: number, dirZ: number, knock: number) => {
    const priced = modifiers.includes('bloodPrice') ? amount + 1 : amount;
    let dealt = priced;
    if (player.alive && player.iframes <= 0 && player.shield <= 0) {
      damageFraction += priced * Math.min(3, runMods.foeDamage);
      dealt = Math.floor(damageFraction);
      damageFraction -= dealt;
      if (dealt <= 0) return true;
    }
    const outcome = hurtPlayer(player, dealt, dirX, dirZ, knock, opts.assistMode);
    if (outcome === 'perfect') {
      perfectDodges += 1;
      gainFocus(26 * buildStats.perfectFocusMult);
      noteCoach('dodge');
      audio.perfectDodge();
      slowmoT = Math.max(slowmoT, opts.reducedMotion ? 0 : 0.22);
      particles.emitBurst(player.x, 0.8, player.z, 18, 'spark', 0x66f2ff, 4.8);
      floatAt(player.x, 1.7, player.z, 'PERFECT DODGE!', 'synergy');
      addComboHit(120);
      if (buildStats.hasPhantomCloak) {
        player.hasteT = 2.0;
        player.guaranteedCrit = true;
      }
      return true;
    }
    if (outcome === 'shield') {
      audio.shieldBlock();
      particles.emitBurst(player.x, 0.9, player.z, 16, 'ice', 0x62d8ff, 4.4);
      floatAt(player.x, 1.7, player.z, 'AEGIS BLOCK!', 'heal');
      addShake(0.22);
      return true;
    }
    if (outcome === 'hit') {
      input.rumble(0.7, 0.35, 140, opts.rumble && !opts.reducedMotion);
      roomTookDamage = true;
      damageTaken += opts.assistMode ? Math.max(1, Math.round(dealt * 0.65)) : dealt;
      if (areaId === 'sanctum') bossTookDamage = true;
      riposteGauge = Math.max(0, riposteGauge - 34);
      combo = 0;
      comboTimer = 0;
      audio.hurt();
      hitstop = Math.max(hitstop, TUNE.hitstopHurt);
      addShake(TUNE.shakeHurt);
      floatAt(player.x, 1.6, player.z, `-${dealt}`, 'hurt');
      if (!player.alive) {
        runStats.deaths += 1;
        tryRevive();
      }
      return true;
    }
    return false;
  };

  const sim = (dt: number, aim: { x: number; z: number } | null) => {
    if (!room) return;
    runElapsed += dt;
    if (combo > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        combo = 0;
        comboTimer = 0;
      }
    }
    lavaBurnCd = Math.max(0, lavaBurnCd - dt);

    slideBlocks(dt);
    const control = player.alive && !runOver && modalMode === 'none';
    const solids = activeSolids();
    const wish = input.wish();
    if (control && Math.hypot(wish.x, wish.z) > 0.35) noteCoach('move');
    silenceT = Math.max(0, silenceT - dt);
    updatePlayer(player, dt, wish.x, wish.z, aim, buffers, solids, control, buildStats, verbs.has('phase'), input.actionDown('heavy'));
    if (player.state !== 'dodge') phaseHits.clear();
    else if (verbs.has('phase') || buildStats.dashStrike) {
      for (const enemy of room.enemies) {
        if (!enemy.alive || phaseHits.has(enemy.id)) continue;
        if (Math.hypot(enemy.x - player.x, enemy.z - player.z) > enemy.r + player.r + 0.15) continue;
        phaseHits.add(enemy.id);
        const dx = enemy.x - player.x;
        const dz = enemy.z - player.z;
        const dist = Math.hypot(dx, dz) || 1;
        const dashDamage = (verbs.has('phase') ? 2 : 0) + (buildStats.dashStrike ? 2 : 0);
        damageEnemy(enemy, dashDamage, dx / dist, dz / dist, { source: 'melee', isDashStrike: true, pierce: true, stagger: 2 });
        gainFocus(8);
        particles.emitBurst(enemy.x, 0.8, enemy.z, 10, 'spark', 0x7cefff, 3.4);
      }
    }
    if (control) {
      resolveBlocks();
      for (const npc of npcMarkers) {
        if (Math.hypot(player.x - npc.mesh.position.x, player.z - npc.mesh.position.z) > 4) continue;
        const line = barks.pick(npc.speaker, runElapsed);
        if (!line) continue;
        const at = projectToScreen(npc.mesh.position.x, 1.75, npc.mesh.position.z);
        if (at.visible) showBark(line, SPEAKERS[npc.speaker]?.name ?? npc.speaker, at.x, at.y);
      }
      for (let i = loreMarkers.length - 1; i >= 0; i -= 1) {
        const marker = loreMarkers[i]!;
        if (Math.hypot(player.x - marker.mesh.position.x, player.z - marker.mesh.position.z) <= 1.1) {
          collectLore(marker);
        }
      }
    }

    player.x = MathUtils.clamp(player.x, room.bounds.minX, room.bounds.maxX);
    player.z = MathUtils.clamp(player.z, room.bounds.minZ, room.bounds.maxZ);

    // Lava hazard check (dash roll crosses lava safely!)
    if (control && player.state !== 'dodge' && lavaBurnCd <= 0 && hitsAny(player.x, player.z, player.r * 0.6, room.lavaZones)) {
      lavaBurnCd = 0.85;
      applyPlayerHurt(1, -player.facingX, -player.facingZ, 4.5);
      particles.emitBurst(player.x, 0.4, player.z, 12, 'ember', 0xff5a18, 3.8);
    }

    // Player action cues
    if (player.cue === 'swing' || player.cue === 'heavy') {
      audio.swing(player.cue === 'heavy');
      const reach = player.weapon === 'halberd' ? 1.35 : 0.95;
      const sc = player.weapon === 'halberd' ? 1.35 : player.swing === 3 ? 1.2 : 1.0;
      spawn(slashes, player.x + player.facingX * reach, 0.95, player.z + player.facingZ * reach, 0.25, player.swing === 2 ? 1 : 0, player.weapon === 'halberd' ? 0x9ceeff : 0xffe4b8, sc);
      spawn(slashes, player.x + player.facingX * reach * 0.45, 0.8, player.z + player.facingZ * reach * 0.45, 0.18, player.swing === 3 ? 1 : 0, 0xfff6d0, sc * 0.72);
    } else if (player.cue === 'spin') {
      audio.spin();
      for (let i = 0; i < 3; i++) {
        const angle = (i / 3) * Math.PI * 2;
        spawn(slashes, player.x + Math.sin(angle) * 1.05, 0.95, player.z + Math.cos(angle) * 1.05, 0.3, i === 1 ? 1 : 0, 0xffd088, 1.15);
      }
      if (buildStats.hasWhirlwindBolts) {
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
          projectiles.spawn({
            owner: 'player',
            kind: 'ember',
            x: player.x + Math.sin(ang) * 0.6,
            z: player.z + Math.cos(ang) * 0.6,
            dirX: Math.sin(ang),
            dirZ: Math.cos(ang),
            speed: 11.5,
            damage: 2,
            life: 0.95,
          });
        }
      }
    } else if (player.cue === 'dodge') {
      audio.dodge();
      spawn(dusts, player.x, 0.04, player.z, 0.28);
      particles.emitBurst(player.x, 0.2, player.z, 8, 'dust', 0xd8c8a8, 2.5);
      if (buildStats.dashStrike) {
        spawn(slashes, player.x + player.facingX * 0.4, 0.7, player.z + player.facingZ * 0.4, 0.22, 0, 0x7cefff, 1.05);
      }
    } else if (player.cue === 'javelin') {
      audio.javelin();
      projectiles.spawn({
        owner: 'player',
        kind: 'javelin',
        x: player.x + player.facingX * 0.55,
        z: player.z + player.facingZ * 0.55,
        dirX: player.facingX,
        dirZ: player.facingZ,
        speed: TUNE.javelinSpeed,
        damage: TUNE.javelinBaseDamage + buildStats.javelinDamageBonus,
        life: 1.4,
        pierce: buildStats.javelinPierce,
        bounces: buildStats.javelinBounces,
      });
      particles.emitBurst(player.x + player.facingX * 0.5, 0.85, player.z + player.facingZ * 0.5, 8, 'spark', 0x6ae8ff, 3.2);
    }

    if (player.attack && player.attack.kind !== 'spin') {
      attackTrail -= dt;
      if (attackTrail <= 0) {
        attackTrail = 0.05;
        spawn(
          slashes,
          player.x - player.facingX * 0.25,
          0.72,
          player.z - player.facingZ * 0.25,
          0.14,
          player.swing === 2 ? 1 : 0,
          player.attack.isDashStrike ? 0x7cefff : 0xfff1c4,
          0.58,
        );
      }
    } else if (player.state === 'dodge' && buildStats.dashStrike) {
      attackTrail -= dt;
      if (attackTrail <= 0) {
        attackTrail = 0.06;
        spawn(slashes, player.x - player.dodgeX * 0.35, 0.55, player.z - player.dodgeZ * 0.35, 0.12, 0, 0x9af6ff, 0.7);
      }
    } else {
      attackTrail = 0;
    }

    // Update enemies
    const movers = solids.concat(blockBoxes());
    for (const enemy of room.enemies) {
      const see = lineClear(enemy.x, enemy.z, player.x, player.z, movers);
      updateEnemy(
        enemy,
        dt,
        player.x,
        player.z,
        movers,
        see,
        opts.highContrastTelegraphs,
        buildStats.wallSlamBonus,
        (modifiers.includes('keenHunt') ? 0.82 : 1) * runMods.teleScale,
      );

      // Enemy knocked into lava takes sizzling bonus damage
      if (enemy.alive && enemy.kind !== 'wisp' && (enemy.kind !== 'gargoyle' || enemy.awake) && enemy.invuln <= 0 && hitsAny(enemy.x, enemy.z, enemy.r * 0.5, room.lavaZones)) {
        damageEnemy(enemy, 2, 0, 0, { knockMult: 0.1, source: 'lava' });
        particles.emitBurst(enemy.x, 0.4, enemy.z, 10, 'ember', 0xff6218, 3.5);
      }
    }

    // Player melee & spin hits (enemies + projectile deflection!)
    if (player.attack) {
      for (const enemy of room.enemies) {
        if (!enemy.alive || player.hitIds.has(enemy.id)) continue;
        if (!coneHit(player.attack, enemy.x, enemy.z, enemy.r)) continue;
        player.hitIds.add(enemy.id);
        const dx = enemy.x - player.x;
        const dz = enemy.z - player.z;
        const dist = Math.hypot(dx, dz) || 1;
        damageEnemy(enemy, player.attack.damage, dx / dist, dz / dist, {
          knockMult: player.attack.knockback,
          source: player.attack.isSpin ? 'spin' : 'melee',
          isDashStrike: player.attack.isDashStrike,
          heavy: player.attack.kind === 'heavy',
          charged: player.attack.charged,
          launch: player.attack.launch,
          stagger: player.attack.stagger,
          finisher: player.attack.finisher || undefined,
        });
      }

      // Deflect enemy firebolts with Sword or Spin!
      for (const p of projectiles.list) {
        if (p.owner !== 'enemy') continue;
        if (!coneHit(player.attack, p.x, p.z, p.r + 0.35)) continue;
        projectiles.deflect(p, player.facingX, player.facingZ);
        audio.deflect();
        hitstop = Math.max(hitstop, 0.045);
        particles.emitBurst(p.x, 0.85, p.z, 14, 'spark', 0x70ffaa, 4.8);
        floatAt(p.x, 1.5, p.z, 'DEFLECT!', 'synergy');
      }
    }

    // Update projectiles & check hits
    projectiles.update(dt, solids, (p) => {
      particles.emitBurst(p.x, 0.8, p.z, 7, 'spark', p.kind === 'javelin' ? 0x6ae8ff : 0xff8832, 3.0);
    });

    for (let i = projectiles.list.length - 1; i >= 0; i--) {
      const p = projectiles.list[i];
      if (p.owner === 'player') {
        for (const enemy of room.enemies) {
          if (!enemy.alive || p.hitIds.has(enemy.id)) continue;
          if (Math.hypot(enemy.x - p.x, enemy.z - p.z) > enemy.r + p.r) continue;
          p.hitIds.add(enemy.id);
          const spd = Math.hypot(p.vx, p.vz) || 1;
          damageEnemy(enemy, p.damage, p.vx / spd, p.vz / spd, {
            knockMult: 0.55,
            source: p.deflected ? 'deflect' : p.kind === 'ember' ? 'ember' : 'javelin',
          });
          if (p.bounces > 0) {
            const nextTarget = room.enemies.find(
              (other) => other.alive && !p.hitIds.has(other.id) && Math.hypot(other.x - p.x, other.z - p.z) < 7.5,
            );
            if (nextTarget) {
              p.bounces -= 1;
              const dx = nextTarget.x - p.x;
              const dz = nextTarget.z - p.z;
              const d = Math.hypot(dx, dz) || 1;
              p.vx = (dx / d) * spd;
              p.vz = (dz / d) * spd;
              p.life = Math.max(p.life, 0.7);
              continue;
            }
          }
          p.pierce -= 1;
          if (p.pierce <= 0) {
            projectiles.remove(p);
            break;
          }
        }
      } else if (player.alive) {
        if (Math.hypot(player.x - p.x, player.z - p.z) <= player.r + p.r) {
          const spd = Math.hypot(p.vx, p.vz) || 1;
          const handled = applyPlayerHurt(p.damage, p.vx / spd, p.vz / spd, 4.5);
          if (handled) projectiles.remove(p);
        }
      }
    }

    // Enemy contact / attack resolution
    for (const enemy of room.enemies) {
      if (!enemy.alive || !player.alive) continue;
      const dx = player.x - enemy.x;
      const dz = player.z - enemy.z;
      const dist = Math.hypot(dx, dz);

      // Charge contact
      if (enemy.touchCd <= 0 && dist <= player.r + enemy.r && enemy.state === 'charge' && enemy.teleKind !== 'dive' && enemy.teleKind !== 'burrow') {
        const dirX = dist > 0.001 ? dx / dist : enemy.facingX;
        const dirZ = dist > 0.001 ? dz / dist : enemy.facingZ;
        if (applyPlayerHurt(enemy.kind === 'boss' ? 2 : 1, dirX, dirZ, enemy.kind === 'boss' ? 8 : 5.5)) {
          enemy.touchCd = 0.85;
        }
      }

      // Enemy action cues
      if (enemy.cue === 'slashHit') {
        audio.swing();
        spawn(slashes, enemy.x + enemy.attackX * 0.9, 0.9, enemy.z + enemy.attackZ * 0.9, 0.22, 0, 0xff6a4a, 0.95);
        if (dist < 2.25 && ((dx / (dist || 1)) * enemy.attackX + (dz / (dist || 1)) * enemy.attackZ > 0.25)) {
          applyPlayerHurt(1, enemy.attackX, enemy.attackZ, 5.2);
        }
      } else if (enemy.cue === 'firebolt') {
        audio.javelin();
        if (enemy.kind === 'caster' || enemy.kind === 'harrier') {
          spawn(ices, enemy.x, 0.7, enemy.z, 0.24, 0, 0x9ad7ff, 1.05);
        }
        const spread = enemy.isElite ? [-0.22, 0, 0.22] : [0];
        const baseAng = Math.atan2(enemy.attackX, enemy.attackZ);
        for (const off of spread) {
          projectiles.spawn({
            owner: 'enemy',
            kind: 'firebolt',
            x: enemy.x + Math.sin(baseAng + off) * 0.6,
            z: enemy.z + Math.cos(baseAng + off) * 0.6,
            dirX: Math.sin(baseAng + off),
            dirZ: Math.cos(baseAng + off),
            speed: 7.4,
            damage: 1,
            life: 2.8,
          });
        }
      } else if (enemy.cue === 'hex') {
        audio.bolt();
        spawn(impacts, enemy.mineX, 0.35, enemy.mineZ, 0.28, 0, 0xb568ff, 1.45);
        particles.emitBurst(enemy.mineX, 0.35, enemy.mineZ, 18, 'spark', 0xb568ff, 4.8);
        const hd = Math.hypot(player.x - enemy.mineX, player.z - enemy.mineZ);
        if (player.alive && hd < 1.4) {
          const dirX = hd > 0.001 ? (player.x - enemy.mineX) / hd : 0;
          const dirZ = hd > 0.001 ? (player.z - enemy.mineZ) / hd : 1;
          applyPlayerHurt(1, dirX, dirZ, 4.8);
        }
      } else if (enemy.cue === 'beam') {
        audio.bolt();
        spawn(bolts, enemy.x + enemy.attackX * 0.8, 0.9, enemy.z + enemy.attackZ * 0.8, 0.2, 0, 0x78eaff, 1.1);
        particles.emitBurst(enemy.x + enemy.attackX * 1.2, 0.85, enemy.z + enemy.attackZ * 1.2, 12, 'spark', 0x78eaff, 4.2);
        const along = dx * enemy.attackX + dz * enemy.attackZ;
        const lateral = Math.abs(dx * enemy.attackZ - dz * enemy.attackX);
        if (player.alive && along > 0 && along <= 10.8 && lateral <= player.r + 0.28 && lineClear(enemy.x, enemy.z, player.x, player.z, movers)) {
          applyPlayerHurt(1, enemy.attackX, enemy.attackZ, 5.4);
        }
      } else if (enemy.cue === 'novaBolts') {
        audio.roar();
        const count = 8;
        for (let k = 0; k < count; k++) {
          const ang = (k / count) * Math.PI * 2 + elapsed * 0.5;
          projectiles.spawn({
            owner: 'enemy',
            kind: 'firebolt',
            x: enemy.x + Math.sin(ang) * 0.9,
            z: enemy.z + Math.cos(ang) * 0.9,
            dirX: Math.sin(ang),
            dirZ: Math.cos(ang),
            speed: 6.4,
            damage: 1,
            life: 3.0,
          });
        }
      } else if (enemy.cue === 'impact') {
        addShake(0.32);
        audio.hit();
        particles.emitBurst(enemy.x, 0.25, enemy.z, 20, 'ember', 0xff9933, 5.2);
        if (enemy.kind === 'gargoyle' || enemy.kind === 'swooper' || enemy.kind === 'burrower' || (enemy.kind === 'harrier' && enemy.teleKind === 'dive')) {
          const gd = Math.hypot(player.x - enemy.mineX, player.z - enemy.mineZ);
          if (player.alive && gd < 1.7) {
            const dirX = gd > 0.001 ? (player.x - enemy.mineX) / gd : 0;
            const dirZ = gd > 0.001 ? (player.z - enemy.mineZ) / gd : 1;
            applyPlayerHurt(1, dirX, dirZ, 6.4);
          }
        } else if (enemy.kind === 'boss') {
          audio.duck();
          // Boss shockwave annulus: safe up close!
          if (dist > 1.15 && dist < 3.65) {
            const dirX = dist > 0.001 ? dx / dist : 0;
            const dirZ = dist > 0.001 ? dz / dist : 1;
            applyPlayerHurt(2, dirX, dirZ, 6.8);
          }
        } else if (dist < 2.8) {
          // Stone Golem solid ground slam
          const dirX = dist > 0.001 ? dx / dist : 0;
          const dirZ = dist > 0.001 ? dz / dist : 1;
          applyPlayerHurt(2, dirX, dirZ, 7.0);
        }
      } else if (enemy.cue === 'wallSlam') {
        audio.crit();
        addShake(0.3);
        particles.emitBurst(enemy.x, 0.8, enemy.z, 16, 'spark', 0xffc855, 4.8);
        floatAt(enemy.x, 1.8, enemy.z, `WALL SLAM +${buildStats.wallSlamBonus}!`, 'synergy');
      } else if (enemy.cue === 'burnTick') {
        particles.emitBurst(enemy.x, 0.9, enemy.z, 6, 'ember', 0xff6622, 2.4);
        floatAt(enemy.x, 1.4, enemy.z, '1', 'burn');
      } else if (enemy.cue === 'mine') {
        audio.bolt();
        particles.emitBurst(enemy.mineX, 0.35, enemy.mineZ, 16, 'ice', 0x79d4ff, 4.2);
        const md = Math.hypot(player.x - enemy.mineX, player.z - enemy.mineZ);
        if (player.alive && md < 1.35) {
          const dirX = md > 0.001 ? (player.x - enemy.mineX) / md : 0;
          const dirZ = md > 0.001 ? (player.z - enemy.mineZ) / md : 1;
          applyPlayerHurt(1, dirX, dirZ, 5.2);
        }
      } else if (enemy.cue === 'summon') {
        audio.roar();
        spawnFoe(scene, bank, room, 'moth', enemy.x + 2.1, enemy.z + 0.8, { hpScale: foeScale() });
        floatAt(enemy.x, 2.1, enemy.z, 'MOTH CALLED', 'hurt');
      } else if (enemy.cue === 'die') {
        handleEnemyDeath(enemy);
      } else if (enemy.cue === 'roar') {
        audio.roar();
      } else if (enemy.cue === 'block') {
        audio.shieldBlock();
        floatAt(enemy.x, 1.6, enemy.z, 'BLOCKED', 'hurt');
        particles.emitBurst(enemy.x, 0.9, enemy.z, 8, 'spark', 0x9ec4ff, 2.4);
      } else if (enemy.cue === 'deflect') {
        audio.deflect();
        floatAt(enemy.x, 1.6, enemy.z, 'DEFLECTED', 'hurt');
        particles.emitBurst(enemy.x, 0.9, enemy.z, 10, 'spark', 0x78eaff, 3.2);
      } else if (enemy.cue === 'interrupt') {
        audio.deflect();
        gainFocus(18);
        floatAt(enemy.x, 1.7, enemy.z, 'INTERRUPTED', 'synergy');
      } else if (enemy.cue === 'silence') {
        const rad = 3.15;
        if (player.alive && dist < rad) {
          silenceT = 4;
          applyPlayerHurt(1, dist > 0.001 ? dx / dist : 0, dist > 0.001 ? dz / dist : 1, 4);
          floatAt(player.x, 1.7, player.z, 'SILENCED', 'hurt');
        }
      } else if (enemy.cue === 'break') {
        audio.shatter();
        audio.duck();
        input.rumble(0.85, 0.55, 170, opts.rumble && !opts.reducedMotion);
        floatAt(enemy.x, 1.9, enemy.z, 'BREAK', 'crit');
        particles.emitBurst(enemy.x, 1.1, enemy.z, 22, 'spark', 0xffe08a, 5.2);
      } else if (enemy.cue === 'land') {
        damageEnemy(enemy, 1, 0, 1, { knockMult: 0.25, source: 'shatter', stagger: 1 });
        floatAt(enemy.x, 1.2, enemy.z, 'BOUNCE', 'dmg');
        hitstop = Math.max(hitstop, opts.reducedMotion ? 0 : TUNE.hitstopLight);
      } else if (enemy.cue === 'yank') {
        if (player.alive && dist < 6.2 && dist > 0.4) {
          player.vx = -dx / dist * 9;
          player.vz = -dz / dist * 9;
          applyPlayerHurt(1, -dx / dist, -dz / dist, 2);
          particles.emitBurst(player.x, 0.8, player.z, 10, 'spark', 0xffc56a, 3.2);
        }
      }
    }

    updateArena(dt);

    // Room clear & interactive shrine/puzzle checks
    const setPiecePending = currentSetPiece() !== undefined;
    if (!runOver && !roomCleared && room.blueprint.kind !== 'boss' && !setPiecePending) {
      const allDead = room.enemies.every((e) => !e.alive || (e.kind === 'gargoyle' && !e.awake));
      const puzzleSolved = room.blueprint.kind !== 'puzzle' || plateDown();
      const waitingWell = room.blueprint.kind === 'well' && !room.ambush;
      if (room.blueprint.kind === 'puzzle' && plateDown() && room.chestClosed && room.chestClosed.mesh.visible) {
        room.chestClosed.mesh.visible = false;
        if (room.chestOpen) room.chestOpen.mesh.visible = true;
        audio.key();
        particles.emitBurst(7.2, 0.8, -4.4, 24, 'loot', 0xffdd55, 4.5);
        player.hp = Math.min(player.maxHp, player.hp + healAmount(2));
        floatAt(7.2, 1.6, -4.4, `VAULT OPEN! +${healAmount(2)} HP`, 'heal');
      }
      const waveKinds: RoomKind[] = ['courtyard', 'crypt', 'forge', 'elite'];
      if (!waitingWell && allDead && puzzleSolved && room.wave === 0 && oathId === 'swarm' && waveKinds.includes(room.blueprint.kind)) {
        room.wave = 1;
        const kind = room.blueprint.kind;
        const pack: [Enemy['kind'], number, number, boolean][] = kind === 'elite'
          ? [['shade', -2.2, -3.2, true], ['moth', 2.4, -4.4, false]]
          : kind === 'forge'
            ? [['moth', -2.1, -4.2, false], ['wisp', 2.2, -5.1, false]]
            : kind === 'crypt'
              ? [['shade', 0.2, -3.4, false], ['skeleton', 3.1, -4.6, false]]
              : [['shade', -2.2, -2.4, false], ['beetle', 2.4, -3.2, false]];
        for (const [ek, x, z, elite] of pack) {
          spawnFoe(scene, bank, room, ek, x, z, { hpScale: foeScale(), elite });
        }
        audio.roar();
        hud.flashRoomBanner('ANOTHER WAVE', 'Swarm Pact — the next pack heard the first fall.');
      } else if (!waitingWell && allDead && puzzleSolved) {
        roomCleared = true;
        if (room.blueprint.areaId) {
          const id = room.blueprint.areaId as AreaId;
          if (!cleared.has(id)) {
            cleared.add(id);
            for (const link of areaById(id).links) {
              if (link.opens && link.shortcut) shortcuts.add(link.shortcut);
            }
          }
          roomsClearedCount = cleared.size;
        } else {
          roomsClearedCount += 1;
        }
        const blood = modifiers.includes('bloodPrice') ? 1.5 : 1;
        const noHitBonus = roomTookDamage ? 0 : Math.round(300 * runScoreMult() * blood);
        const clearShards = Math.round((room.blueprint.kind === 'elite' ? 35 : room.blueprint.kind === 'well' ? 16 : 12) * runShardMult());
        score += Math.round(250 * runScoreMult()) + noHitBonus;
        if (!roomTookDamage) noHitRooms += 1;
        gainShards(clearShards);
        if (noHitBonus > 0) floatAt(player.x, 2.0, player.z, `NO-HIT +${noHitBonus}!`, 'relic');
        if (buildStats.hasVampiric && player.hp < player.maxHp) {
          player.hp = Math.min(player.maxHp, player.hp + healAmount(1));
          spawn(heals, player.x, 0.1, player.z, 0.4);
        }
        if (room.blueprint.areaId) {
          const intensity = INTENSITY[room.blueprint.areaId] ?? 0;
          calmRemaining = Math.max(calmRemaining, restDuration(intensity));
        }
        audio.stinger('clear');
        audio.door();
        openRelicModal();
      }
    }

    if (room.blueprint.kind === 'well' && !room.ambush && !roomRewardClaimed && modalMode === 'none' && room.interactPos) {
      if (Math.hypot(player.x - room.interactPos.x, player.z - room.interactPos.z) < 2.15) openWellModal();
    }

    // Sanctuary interaction
    if (room.blueprint.kind === 'sanctuary' && !roomRewardClaimed && modalMode === 'none' && room.interactPos) {
      if (Math.hypot(player.x - room.interactPos.x, player.z - room.interactPos.z) < 2.2) {
        roomsClearedCount = Math.max(roomsClearedCount, room.blueprint.index + 1);
        openSanctuaryModal();
      }
    }

    if (room.blueprint.areaId && modalMode === 'none' && player.alive) {
      shrineCd = Math.max(0, shrineCd - dt);
      for (const extra of room.extras) {
        if (Math.hypot(player.x - extra.x, player.z - extra.z) > 1.45) continue;
        if (extra.kind === 'shrine' && shrineCd <= 0) {
          shrineCd = 1.5;
          checkpoint = room.blueprint.areaId as AreaId;
          revives = 2;
          player.hp = player.maxHp;
          player.stamina = player.maxStamina;
          audio.heal();
          floatAt(player.x, 1.8, player.z, 'CHECKPOINT', 'heal');
          const quest = QUESTS[questIndex({ verbs, cleared, visited, won })];
          if (quest) hud.questToast('SHRINE · CHECKPOINT', quest.title, questHint(quest, questGlyphs()), `“${quest.voice}” — ${quest.speaker}`);
          pushTags();
        } else if (extra.kind === 'grant' && extra.verb && !verbs.has(extra.verb as Verb)) {
          grantVerb(extra.verb as Verb, extra.x, extra.z);
        } else if (extra.kind === 'secret' && extra.secret && !meta.foundSecrets.includes(extra.id)) {
          meta.foundSecrets = [...meta.foundSecrets, extra.id];
          if (extra.secret === 'health') {
            meta.healthShards = Math.min(3, meta.healthShards + 1);
            player.maxHp += 1;
            player.hp += 1;
          } else {
            meta.staminaShards = Math.min(3, meta.staminaShards + 1);
            player.maxStamina += 15;
            player.stamina += 15;
          }
          saveMeta(meta, localStore);
          runStats.secrets += 1;
          checkAchievements();
          audio.relic();
          audio.stinger('secret');
          floatAt(extra.x, 1.8, extra.z, extra.secret === 'health' ? 'HEALTH SHARD' : 'STAMINA SHARD', 'relic');
        } else if (extra.kind === 'upgrade' && extra.upgrade && !hasGear(meta.gear, extra.upgrade)) {
          grantWorldGear(extra.upgrade, extra.x, extra.z);
        }
      }
      for (const ex of room.exits) {
        if (ex.dir === 'legacy' || !areaId) continue;
        if (arena?.run.sealed) {
          ex.pad.visible = false;
          ex.gateMesh.position.y = 1.18;
          continue;
        }
        const link = areaById(areaId).links.find((item) => item.dir === ex.dir);
        const entrance = entryDir !== null && ex.dir === entryDir;
        const pass = entrance || (link ? linkPassable(link, verbs, shortcuts) : false);
        const openWalk = pass && (entrance || roomCleared) && link?.gate !== 'phase' && link?.gate !== 'climb' && link?.gate !== 'grapple';
        ex.pad.visible = openWalk || (pass && roomCleared && link?.gate === 'phase');
        if (openWalk) {
          ex.gateMesh.position.y = -3;
        }
        const near = Math.hypot(player.x - ex.x, player.z - ex.z) < 1.2;
        if (!near || !link) continue;
        const travel = () => {
          audio.door();
          noteCoach('gate');
          enterArea(link.to, opposite(link.dir));
        };
        if (openWalk) {
          travel();
          return;
        }
        if (link.gate === 'phase' && verbs.has('phase') && player.state === 'dodge' && roomCleared) {
          travel();
          return;
        }
        if (link.gate === 'climb' && verbs.has('climb') && player.stamina >= 16 && (roomCleared || entrance)) {
          player.stamina -= 16;
          particles.emitBurst(player.x, 0.4, player.z, 12, 'dust', 0xc8f0a0, 3);
          travel();
          return;
        }
      }
    }

    // Open gates & check exit portal traversal
    if (!room.blueprint.areaId && roomCleared && roomRewardClaimed) {
      doorSlide = Math.min(1, doorSlide + dt / 0.55);
      for (const ex of room.exits) {
        ex.pad.visible = true;
        ex.gateMesh.position.x = ex.gateBaseX + ex.gateDir * doorSlide * 2.4;
        if (doorSlide > 0.65 && Math.hypot(player.x - ex.x, player.z - ex.z) < 1.25) {
          audio.door();
          noteCoach('gate');
          loadRoom(room.blueprint.index + 1, ex.nextKind);
          return;
        }
      }
    }
  };

  const aimPoint = (): { x: number; z: number } | null => {
    if (input.gpAimFresh > 0) {
      return { x: player.x + input.gpAimX * 4, z: player.z + input.gpAimZ * 4 };
    }
    if (input.aimFresh <= 0) {
      // Soft target: no lock button. The swing faces the nearest foe when the mouse and right stick are idle.
      if (!room) return null;
      let best: Enemy | null = null;
      let bestD = 5.2;
      for (const enemy of room.enemies) {
        if (!enemy.alive || (enemy.kind === 'gargoyle' && !enemy.awake)) continue;
        const d = Math.hypot(enemy.x - player.x, enemy.z - player.z);
        if (d < bestD) {
          best = enemy;
          bestD = d;
        }
      }
      return best ? { x: best.x, z: best.z } : null;
    }
    const size = input.canvasSize();
    ndc.set((input.mx / size.w) * 2 - 1, -(input.my / size.h) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const dir = raycaster.ray.direction;
    if (Math.abs(dir.y) < 1e-4) return null;
    const t = -raycaster.ray.origin.y / dir.y;
    if (t < 0) return null;
    return {
      x: raycaster.ray.origin.x + dir.x * t,
      z: raycaster.ray.origin.z + dir.z * t,
    };
  };

  const placeRig = (rig: SpriteRig, x: number, z: number, yaw: number, threeCol: boolean, alert: boolean) => {
    rig.mesh.position.set(x, 0, z);
    rig.yaw.value = lookYaw(x, z, camera.position.x, camera.position.z);
    if (threeCol && alert) {
      rig.col.value = 2;
      rig.flip.value = 0;
    } else {
      const pose = facingPose(yaw, camera.position.x, camera.position.z, x, z, threeCol);
      rig.col.value = pose.col;
      rig.flip.value = pose.flip;
    }
  };

  const sync = (dt: number) => {
    const shakeScale = settings.reducedMotion || !settings.shake
      ? 0
      : opts.softShake ? 0.15 : 1;
    trauma = Math.max(0, trauma - dt * 1.7);
    const aimX = MathUtils.clamp(player.x + player.facingX * TUNE.lookAhead, -6.5, 6.5);
    const aimZ = MathUtils.clamp(player.z + player.facingZ * TUNE.lookAhead, -6.5, 7.5);
    const blend = 1 - Math.exp(-TUNE.camDamp * dt);
    focus.x += (aimX - focus.x) * blend;
    focus.z += (aimZ - focus.z) * blend;

    const s = trauma * trauma * shakeScale;
    const n = (seed: number) => Math.sin(elapsed * 43 + seed) * 0.55 + Math.sin(elapsed * 27 + seed * 1.6) * 0.45;
    const sx = n(1) * 0.34 * s;
    const sy = n(2) * 0.18 * s;
    const sz = n(3) * 0.3 * s;
    ridge.position.x = focus.x * 0.22;
    moon.position.x = 14 + focus.x * 0.08;
    mist.position.x = player.x;
    mist.position.z = player.z;
    camera.position.set(focus.x + sx, TUNE.camHeight + sy, focus.z + TUNE.camBack + sz);
    camera.lookAt(focus.x + sx, TUNE.camPitchLook + sy, focus.z + sz);

    // Keep Tilt-Shift sharp band centered on the hero's projected screen Y!
    const heroProj = projectToScreen(player.x, 0.85, player.z);
    post.setFocusY(1 - heroProj.y / Math.max(1, window.innerHeight));

    // Directional shadow frustum tracks focus cleanly
    sun.position.set(focus.x + 8.5, 17, focus.z + 5.5);
    sun.target.position.set(focus.x, 0, focus.z);
    const span = 14;
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span });
    sun.shadow.camera.updateProjectionMatrix();

    // Cool HD-2D front fill follows the knight gently
    heroFill.position.set(player.x, 2.2, player.z + 2.1);

    // Update knight sprite
    const pyaw = Math.atan2(player.facingX, player.facingZ);
    placeRig(player.rig, player.x, player.z, pyaw, false, false);
    if (!player.alive) {
      player.rig.scaleY.value = Math.max(0.32, 1 - player.stateT * 1.7);
      player.rig.scaleX.value = 1.06 + Math.min(0.2, player.stateT);
      player.rig.mesh.position.y = 0;
      player.rig.mesh.visible = true;
    } else if (player.hopT > 0) {
      const arc = Math.sin((1 - player.hopT / TUNE.dodgeTime) * Math.PI);
      player.rig.scaleY.value = 1.04 + arc * 0.28;
      player.rig.scaleX.value = 1 - arc * 0.16;
      player.rig.mesh.position.y = arc * 0.42;
      player.rig.mesh.visible = true;
    } else if (player.landT > 0) {
      const squash = player.landT / 0.16;
      player.rig.scaleX.value = 1 + 0.26 * squash;
      player.rig.scaleY.value = 1 - 0.32 * squash;
      player.rig.mesh.position.y = 0;
      player.rig.mesh.visible = true;
    } else if (player.state === 'attack') {
      const pulse = Math.sin(Math.min(1, player.stateT / Math.max(0.05, player.swingDur)) * Math.PI);
      player.rig.scaleX.value = 1 + pulse * 0.1;
      player.rig.scaleY.value = 1 - pulse * 0.08;
      player.rig.mesh.position.y = 0;
      player.rig.mesh.visible = true;
    } else {
      player.rig.scaleX.value = 1;
      player.rig.scaleY.value = 1;
      player.rig.mesh.position.y = 0;
      player.rig.mesh.visible = player.iframes <= 0 || Math.floor(elapsed * 24) % 2 === 0;
    }
    decayFlash(player.rig, dt);

    // Update room torches (organic flicker), props, enemies, boss ring, exit labels
    if (room) {
      updateRoomProps(room, elapsed);
      for (const t of room.torches) {
        const amp = opts.reducedMotion ? 0.02 : 1;
        const flick = 1 + Math.sin(elapsed * 11 + t.phase) * 0.12 * amp + Math.sin(elapsed * 23 + t.phase * 2) * 0.07 * amp;
        t.light.intensity = t.baseIntensity * flick;
      }
      for (const prop of room.props) {
        prop.yaw.value = lookYaw(prop.mesh.position.x, prop.mesh.position.z, camera.position.x, camera.position.z);
      }
      const compassActive = extra.items.includes('lore-compass') && loreMarkers.length > 0;
      loreMaterial.emissiveIntensity = (compassActive ? 2.35 : 1.05) + Math.sin(elapsed * 2.4) * (compassActive ? 0.65 : 0.35);
      for (const npc of npcMarkers) {
        npc.mesh.rotation.y = Math.atan2(camera.position.x - npc.mesh.position.x, camera.position.z - npc.mesh.position.z);
      }
      for (const marker of loreMarkers) {
        marker.mesh.position.y = 0.72 + Math.sin(elapsed * 2 + marker.phase) * 0.12;
        marker.mesh.rotation.y = elapsed * 0.65 + marker.phase;
      }
      for (const marker of gearMarkers) {
        marker.mesh.position.y = 0.85 + Math.sin(elapsed * 2.4 + marker.phase) * 0.14;
        marker.mesh.rotation.y = elapsed * 1.15 + marker.phase;
      }
      for (const chest of [room.chestClosed, room.chestOpen]) {
        if (!chest?.mesh.visible) continue;
        chest.mesh.position.y = Math.sin(elapsed * 2.2) * 0.08;
      }
      if (room.plate) {
        const mat = room.plate.material as unknown as { emissiveIntensity: number };
        mat.emissiveIntensity = plateDown() ? 1.9 : 0.55 + Math.sin(elapsed * 3.2) * 0.2;
      }

      let activeBoss: Enemy | null = null;
      for (const enemy of room.enemies) {
        const featured = enemy.kind === 'boss' || enemy.kind === 'harrier';
        if ((featured || enemy.isElite) && (enemy.alive || enemy.stateT < 1.1)) {
          const currentFeatured = activeBoss?.kind === 'boss' || activeBoss?.kind === 'harrier';
          if (!activeBoss || featured || !currentFeatured) activeBoss = enemy;
        }
        const yaw = Math.atan2(enemy.facingX, enemy.facingZ);
        if (!enemy.alive && enemy.model) {
          enemy.model.dispose();
          enemy.model = null;
        }
        enemy.model?.update(dt, enemy.state);
        if (enemy.model) enemy.model.root.rotation.y = yaw;
        placeRig(enemy.rig, enemy.x, enemy.z, yaw, true, enemy.state === 'tele');
        const diving = (enemy.kind === 'gargoyle' || enemy.kind === 'swooper' || enemy.kind === 'harrier')
          && enemy.state === 'charge' && enemy.teleKind === 'dive';
        const diveHeight = diving ? Math.sin(Math.min(1, enemy.stateT / Math.max(0.05, enemy.chargeDur)) * Math.PI) * 1.15 : 0;
        const flying = enemy.alive && !diving && enemy.state !== 'slam' && enemy.state !== 'hurt' && enemy.state !== 'recover'
          && (enemy.kind === 'swooper' || (enemy.kind === 'harrier' && enemy.hp > enemy.maxHp * 0.5));
        const flyY = flying ? 1.15 + Math.sin(elapsed * 4 + enemy.id) * 0.1 : 0;
        const underground = enemy.kind === 'burrower' && enemy.teleKind === 'burrow'
          && (enemy.state === 'charge' || (enemy.state === 'tele' && enemy.stateT > enemy.teleDur * 0.55));
        enemy.rig.mesh.position.y = underground ? -1.3 : diveHeight + flyY + (enemy.airT > 0 ? Math.sin(Math.min(1, 1 - enemy.airT / 0.75) * Math.PI) * 1.25 : 0);
        if (!enemy.alive) {
          const fall = Math.min(1, enemy.stateT / 0.45);
          enemy.rig.scaleY.value = Math.max(0.12, 1 - fall * 0.88);
          enemy.rig.scaleX.value = 1 + fall * 0.48;
          enemy.rig.flash.value = Math.max(enemy.rig.flash.value, (1 - fall) * 0.85);
          enemy.rig.mesh.visible = enemy.stateT < 0.72;
        } else if (underground) {
          enemy.rig.mesh.visible = false;
        } else if (enemy.kind === 'charger' && enemy.state === 'charge') {
          enemy.rig.scaleX.value = 1.22;
          enemy.rig.scaleY.value = 0.78;
          enemy.rig.mesh.visible = true;
        } else {
          enemy.rig.scaleX.value = 1;
          enemy.rig.scaleY.value = 1;
          enemy.rig.mesh.visible = true;
        }
        decayFlash(enemy.rig, dt);
      }

      const showRing = activeBoss !== null
        && activeBoss.kind === 'boss'
        && activeBoss.alive
        && ((activeBoss.state === 'tele' && activeBoss.teleKind === 'slam') || activeBoss.state === 'slam');
      bossRing.mesh.visible = showRing;
      if (showRing && activeBoss) {
        const k = activeBoss.state === 'slam' ? 1 : Math.min(1, activeBoss.stateT / Math.max(0.01, activeBoss.teleDur));
        bossRing.mesh.scale.setScalar(0.5 + k * 3.15);
        bossRing.mesh.position.set(activeBoss.x, 0.08, activeBoss.z);
        bossRing.progress.value = k;
        if (opts.highContrastTelegraphs) bossRing.color.value.set(0.2, 1.95, 2.25);
        else bossRing.color.value.set(1.55, 0.9, 0.25);
      }

      const flames = room.torches.map((t) => t.flame);
      updateFlipbooks([...flames, ...bursts], dt, camera.position.x, camera.position.z);

      // World-projected Door Reward Labels once gates unlock
      if (started && !runOver && roomCleared && roomRewardClaimed && modalMode === 'none') {
        const labels = room.exits
          .map((ex) => {
            const sp = projectToScreen(ex.x, 2.1, ex.z - 0.35);
            return sp.visible ? { x: sp.x, y: sp.y, title: ex.nextTitle, reward: ex.rewardLabel } : null;
          })
          .filter((v): v is { x: number; y: number; title: string; reward: string } => v !== null);
        hud.setDoorLabels(labels);
      } else {
        hud.setDoorLabels([]);
      }

      // HUD telemetry
      hud.hp(player.hp, player.maxHp, player.shield);
      hud.boss(activeBoss?.name ?? '', activeBoss?.hp ?? 0, activeBoss?.maxHp ?? 1, started && activeBoss !== null);
      hud.combo(score, combo, comboMult(), comboTimer / TUNE.comboDecay, runShards, player.route);
      hud.weapon(
        player.weapon,
        1 - player.javelinCd / Math.max(0.01, player.javelinMaxCd),
        1 - player.spinCd / Math.max(0.01, TUNE.spinCd * buildStats.spinCdMult),
      );
      hud.focus(riposteGauge / FOCUS_MAX, riposteGauge >= FOCUS_MAX);
      hud.help(input.promptLine());
      hud.stamina(player.stamina, player.maxStamina, started && !runOver);
      if (started) paintChart();
      tickQuest();
      hud.coach(started && !runOver && !paused && modalMode === 'none' ? coachText(coachStep, coachGlyphs()) : null);

      const aliveFoes = room.enemies.filter((e) => e.alive && (e.kind !== 'gargoyle' || e.awake)).length;
      let obj = 'Clear the room.';
      if (!started) obj = 'Pick an oath, then begin the run.';
      else if (paused) obj = 'Paused.';
      else if (runOver) obj = won ? `${bossName} defeated.` : 'The knight fell.';
      else if (modalMode !== 'none') obj = 'Choose with 1 / 2 / 3, or click a card.';
      else if (arena?.run.sealed) obj = `${arena.piece.title}: survive every wave. The exits are sealed.`;
      else if (room?.blueprint.areaId && roomCleared) obj = 'Open doors are walked. Cyan curtains want a dash. Green walls want a climb. Gold rings want the hook (F).';
      else if (room.blueprint.kind === 'sanctuary') obj = 'Walk up to the campfire and altar to claim a blessing.';
      else if (room.blueprint.kind === 'well' && !room.ambush) obj = 'Walk into the Moonwell. Drink a pact, or break the seal.';
      else if (room.blueprint.kind === 'puzzle' && !plateDown()) obj = 'Defeat the guards and push the crate east onto the golden plate.';
      else if (room.blueprint.kind === 'boss' && bossName === 'Ash Warden') obj = 'Ash Warden: leave the slam ring. At half health it calls a moth.';
      else if (room.blueprint.kind === 'boss') obj = 'Dodge the lunge. The slam ring is safe up close. Spin deflects fire.';
      else if (compassActive && roomCleared) obj = `Lore Compass: ${loreMarkers.length} unfound page${loreMarkers.length === 1 ? '' : 's'} glowing in this area.`;
      else obj = `${aliveFoes} foes left. ${promptGlyph('riposte')} ripostes when the meter is full.`;
      hud.objective(obj);
    }

    damageNumbers.update(dt);
    damageLayer.render(
      settings.damageNumbers ? damageNumbers.items() : NO_DAMAGE,
      projectToScreen,
      damagePalette,
    );
    revealFog();
    drawMinimap();
    if (fogDirty && elapsed - lastFogSave > 6) {
      lastFogSave = elapsed;
      fogDirty = false;
      saveFog();
    }
    if (autoSave.tick(elapsed)) {
      saveMeta(meta, localStore);
      saveCodex();
      saveExtra();
      saveOpts(opts, localStore);
      saveIndicator.show();
    }

    particles.update(dt, elapsed);
  };

  const openJournal = (): void => {
    if (activeScreen || shop.isOpen() || dialogue.isOpen() || journal.isOpen()) return;
    hud.closeOptions();
    journal.open(journalData());
    audio.setPaused(true);
  };
  const openAchievements = (): void => {
    if (activeScreen || shop.isOpen() || dialogue.isOpen() || journal.isOpen()) return;
    trackScreen(showAchievementsList(save.achievements));
  };
  const openSettingsMenu = (): void => {
    if (settingsMenu.isOpen()) return;
    if (mapOpen) setMapOpen(false);
    if (started && !runOver) {
      paused = true;
      hud.paused(false);
      audio.setPaused(true);
    }
    audio.uiConfirm();
    settingsMenu.open(settings);
  };
  const openMapFromPause = (): void => {
    if (mapOpen) return;
    if (paused) {
      paused = false;
      hud.paused(false);
    }
    setMapOpen(true);
    audio.setPaused(true);
    audio.uiConfirm();
  };

  let lastMs = performance.now();
  const frame = (now: number) => {
    const rawDt = Math.min(0.05, Math.max(0, (now - lastMs) / 1000));
    lastMs = now;
    tickAudio(rawDt);
    dialogue.update(rawDt);

    if (opts.reducedMotion) {
      slowmoT = 0;
      hitstop = 0;
    }
    // Brief slow-mo dip after crits, kills, and perfect dodges. Reduced motion skips it.
    let real = rawDt;
    if (slowmoT > 0) {
      slowmoT = Math.max(0, slowmoT - rawDt);
      real *= 0.42;
    }
    elapsed += real;
    input.aimFresh = Math.max(0, input.aimFresh - rawDt);
    input.gpAimFresh = Math.max(0, input.gpAimFresh - rawDt);

    const edges = input.edges();
    const skipPauseEdge = shopCloseGuard;
    shopCloseGuard = false;
    if (edges.grade) cycleGrade();
    if (edges.quality) cycleQuality();
    if (edges.shake) toggleOption('softShake');
    if (edges.mute) toggleOption('muted');

    if (settingsMenu.isOpen()) {
      if (edges.menuLeft) { settingsMenu.nav(-1, 0); audio.uiMove(); }
      if (edges.menuRight) { settingsMenu.nav(1, 0); audio.uiMove(); }
      if (edges.menuUp) { settingsMenu.nav(0, -1); audio.uiMove(); }
      if (edges.menuDown) { settingsMenu.nav(0, 1); audio.uiMove(); }
      if (edges.menuConfirm || edges.interact || edges.attack) {
        settingsMenu.press();
        audio.uiConfirm();
      }
      if (edges.pause) {
        settingsMenu.back();
        audio.uiBack();
      }
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (activeScreen) {
      if (input.device === 'pad' || edges.startBtn) {
        const results = document.querySelector<HTMLElement>('.pk-ends-results-screen');
        if (results && (edges.menuLeft || edges.menuRight || edges.menuUp || edges.menuDown)) {
          const buttons = results.querySelectorAll<HTMLButtonElement>('.pk-ends-result-actions button');
          if (buttons.length > 0) {
            const focused = document.activeElement;
            const current = Array.from(buttons).indexOf(focused as HTMLButtonElement);
            const direction = edges.menuLeft || edges.menuUp ? -1 : 1;
            const next = current < 0
              ? (direction > 0 ? 0 : buttons.length - 1)
              : (current + direction + buttons.length) % buttons.length;
            buttons[next]!.focus({ preventScroll: true });
          }
        }
        const confirmHeld = edges.menuConfirm || edges.interact || edges.attack || edges.startBtn;
        if (activeScreen.hold) activeScreen.hold(rawDt, confirmHeld);
        else if (confirmHeld) activeScreen.press();
      }
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (journal.isOpen()) {
      if (edges.menuLeft) { journal.nav(-1, 0); audio.uiMove(); }
      if (edges.menuRight) { journal.nav(1, 0); audio.uiMove(); }
      if (edges.menuUp) { journal.nav(0, -1); audio.uiMove(); }
      if (edges.menuDown) { journal.nav(0, 1); audio.uiMove(); }
      if (edges.menuConfirm) { journal.press(); audio.uiConfirm(); }
      if (edges.pause || edges.journal || (edges.spin && input.device === 'pad')) {
        journal.back();
        audio.uiBack();
      }
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (shop.isOpen()) {
      if (edges.menuLeft) { shop.nav(-1, 0); audio.uiMove(); }
      if (edges.menuRight) { shop.nav(1, 0); audio.uiMove(); }
      if (edges.menuUp) { shop.nav(0, -1); audio.uiMove(); }
      if (edges.menuDown) { shop.nav(0, 1); audio.uiMove(); }
      if (edges.menuConfirm || edges.interact || edges.attack) { shop.press(); audio.uiConfirm(); }
      if (edges.pause || edges.startBtn || (edges.spin && input.device === 'pad')) {
        shop.close();
        audio.uiBack();
      }
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (dialogue.isOpen()) {
      if (edges.pause || edges.startBtn) dialogue.skip();
      else if (edges.attack || edges.interact || edges.menuConfirm) dialogue.press();
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (hud.optionsOpen()) {
      if (edges.pause || edges.startBtn) hud.closeOptions();
      else {
        if (edges.menuLeft) hud.padMove(-1, 0);
        if (edges.menuRight) hud.padMove(1, 0);
        if (edges.menuUp) hud.padMove(0, -1);
        if (edges.menuDown) hud.padMove(0, 1);
        if (edges.menuConfirm) hud.padConfirm();
      }
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (edges.journal && !runOver && modalMode === 'none') {
      openJournal();
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    const uiOpen = !started || paused || runOver;
    if (uiOpen && modalMode === 'none') {
      if (edges.menuLeft) { hud.padMove(-1, 0); audio.uiMove(); }
      if (edges.menuRight) { hud.padMove(1, 0); audio.uiMove(); }
      if (edges.menuUp) { hud.padMove(0, -1); audio.uiMove(); }
      if (edges.menuDown) { hud.padMove(0, 1); audio.uiMove(); }
      if (edges.menuConfirm) { hud.padConfirm(); audio.uiConfirm(); }
    }

    if (!started) {
      if (edges.startBtn) startRun(hud.getSeed());
      else if (edges.pick1) setOath('unbound');
      else if (edges.pick2) setOath('glass');
      else if (edges.pick3) setOath('swarm');
      else if (edges.pick4) setOath('greed');
      sync(rawDt);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (edges.map && modalMode === 'none' && !runOver) {
      if (!mapOpen) {
        if (paused) setPaused(false);
        setMapOpen(true);
        audio.setPaused(true);
        audio.uiConfirm();
      } else {
        setMapOpen(false);
        audio.setPaused(paused);
        audio.uiBack();
      }
    }

    if ((edges.pause || edges.startBtn) && !skipPauseEdge) {
      if (mapOpen) {
        setMapOpen(false);
        audio.setPaused(paused);
        audio.uiBack();
      } else if (runOver) {
        hud.hideRecap();
        hud.playing(false);
        hud.title(true, currentSeed, meta, opts);
      } else if (modalMode === 'none') {
        setPaused(!paused);
        if (paused) audio.uiConfirm();
        else audio.uiBack();
      }
    }
    if (mapOpen) {
      if (travelOptions.length > 0) {
        if (edges.menuUp) {
          travelSelected = (travelSelected - 1 + travelOptions.length) % travelOptions.length;
          paintTravelSelection();
          audio.uiMove();
        }
        if (edges.menuDown) {
          travelSelected = (travelSelected + 1) % travelOptions.length;
          paintTravelSelection();
          audio.uiMove();
        }
        if (edges.menuConfirm) {
          const node = travelOptions[travelSelected];
          if (node) travelTo(node);
        }
      }
      if (edges.interact) toggleCustomMarker();
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }
    if (paused) {
      sync(0);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    if (edges.restart && modalMode === 'none') {
      restart();
    }

    // Modal navigation (1/2/3, arrows/gamepad + confirm)
    if (modalMode !== 'none') {
      const maxLen = modalMode === 'relic' ? relicOffers.length : modalMode === 'well' ? 2 : sanctuaryOptions.length;
      if (edges.pick1 && maxLen >= 1) pickModal(0);
      else if (edges.pick2 && maxLen >= 2) pickModal(1);
      else if (edges.pick3 && maxLen >= 3) pickModal(2);
      else if (edges.menuLeft && maxLen > 0) {
        modalSelected = (modalSelected - 1 + maxLen) % maxLen;
        hud.setModalSelection(modalSelected);
      } else if (edges.menuRight && maxLen > 0) {
        modalSelected = (modalSelected + 1) % maxLen;
        hud.setModalSelection(modalSelected);
      } else if (edges.menuConfirm && maxLen > 0) {
        pickModal(modalSelected);
      }
      sync(rawDt);
      post.pipeline.render();
      input.endFrame();
      return;
    }

    const talkedToNpc = player.alive && !runOver && edges.interact ? talkToNpc() : false;
    if (player.alive && !runOver) {
      if (edges.swapWeapon) {
        player.weapon = player.weapon === 'sword' ? 'halberd' : 'sword';
        audio.key();
        floatAt(player.x, 1.7, player.z, WEAPONS[player.weapon].name, 'relic');
      }
      if (edges.attack) {
        buffers.attack = TUNE.buffer;
        noteCoach('strike');
      }
      if (edges.heavy) {
        buffers.heavy = TUNE.buffer;
        noteCoach('strike');
      }
      if (edges.dodge) {
        buffers.dodge = TUNE.buffer;
        noteCoach('dodge');
      }
      if (edges.spin) {
        buffers.spin = TUNE.buffer;
        noteCoach('strike');
      }
      if (edges.javelin && !talkedToNpc) {
        buffers.javelin = TUNE.buffer;
        noteCoach('strike');
      }
      if (edges.riposte) castRiposte();
      if (edges.grapple) castGrapple();
    }

    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - rawDt);
    } else if (!runOver) {
      acc += real;
      const aim = aimPoint();
      let steps = 0;
      while (acc >= TUNE.step && steps < 5) {
        sim(TUNE.step, aim);
        acc -= TUNE.step;
        steps += 1;
      }
    }

    sync(real);
    post.pipeline.render();
    input.endFrame();
  };

  const castGrapple = () => {
    if (!room || !player.alive || !areaId || modalMode !== 'none' || arena?.run.sealed) return;
    if (!verbs.has('grapple')) {
      floatAt(player.x, 1.7, player.z, 'NO HOOK', 'hurt');
      return;
    }
    const gate = room.exits.find((ex) => ex.gate === 'grapple' && Math.hypot(player.x - ex.x, player.z - ex.z) < 1.8);
    if (gate && player.stamina >= 22) {
      const link = areaById(areaId).links.find((item) => item.dir === gate.dir);
      if (link && linkPassable(link, verbs, shortcuts) && (roomCleared || (entryDir !== null && gate.dir === entryDir))) {
        player.stamina -= 22;
        input.rumble(0.35, 0.7, 90, opts.rumble && !opts.reducedMotion);
        particles.emitBurst(player.x, 0.8, player.z, 14, 'spark', 0xffc56a, 4);
        audio.door();
        enterArea(link.to, opposite(link.dir));
        return;
      }
    }
    if (player.stamina < 18) return;
    let best: Enemy | null = null;
    let bestD = 6.5;
    for (const enemy of room.enemies) {
      if (!enemy.alive || (enemy.kind === 'gargoyle' && !enemy.awake)) continue;
      const d = Math.hypot(enemy.x - player.x, enemy.z - player.z);
      const dx = enemy.x - player.x;
      const dz = enemy.z - player.z;
      const facing = dx * player.facingX + dz * player.facingZ;
      if (d < bestD && facing > 0) {
        best = enemy;
        bestD = d;
      }
    }
    if (!best) return;
    player.stamina -= 18;
    const dx = player.x - best.x;
    const dz = player.z - best.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (best.kind !== 'sentinel') {
      best.x += (dx / dist) * Math.min(2.2, bestD - 1.1);
      best.z += (dz / dist) * Math.min(2.2, bestD - 1.1);
    }
    player.hookT = 1.25;
    input.rumble(0.55, 0.25, 120, opts.rumble && !opts.reducedMotion);
    damageEnemy(best, 1, dx / dist, dz / dist, { source: 'melee', pierce: true, knockMult: 0.4 });
    particles.emitBurst(best.x, 0.9, best.z, 12, 'spark', 0xffc56a, 3.6);
    floatAt(best.x, 1.7, best.z, 'HOOK', 'synergy');
    gainFocus(12);
  };

  const castRiposte = () => {
    if (!room || !player.alive || runOver || riposteGauge < FOCUS_MAX) return;
    if (player.state === 'attack' || player.state === 'charge' || player.state === 'spin') {
      player.state = 'idle';
      player.stateT = 0;
      player.attack = null;
      player.queued = null;
    }
    riposteGauge = 0;
    riposteCasts += 1;
    noteCoach('riposte');
    audio.riposte();
    player.iframes = Math.max(player.iframes, 0.26);
    const bonus = buildStats.riposteBonus;
    let killed = false;
    for (const enemy of room.enemies) {
      if (!enemy.alive) continue;
      if (Math.hypot(enemy.x - player.x, enemy.z - player.z) > 2.85 + enemy.r) continue;
      const dx = enemy.x - player.x;
      const dz = enemy.z - player.z;
      const dist = Math.hypot(dx, dz) || 1;
      const hooked = player.hookT > 0;
      const res = strikeEnemy(enemy, 3 + bonus + (hooked ? 2 : 0), dx / dist, dz / dist, 1.4, true, 4);
      if (res === 'no') continue;
      floatAt(enemy.x, 1.6, enemy.z, hooked ? 'HOOK RIPOSTE' : `${3 + bonus}`, 'synergy');
      addComboHit(80);
      if (res === 'kill') {
        handleEnemyDeath(enemy);
        killed = true;
      }
    }
    if (killed && buildStats.riposteRefund) riposteGauge = Math.max(riposteGauge, 30);
    particles.emitBurst(player.x, 0.9, player.z, 28, 'spark', 0xb388ff, 5.4);
    spawn(slashes, player.x, 0.95, player.z, 0.3, 0, 0xd2c2ff, 1.4);
    hitstop = Math.max(hitstop, opts.reducedMotion ? 0 : TUNE.hitstopHeavy);
    addShake(TUNE.shakeHeavy);
  };

  const setPaused = (on: boolean) => {
    if (!started || runOver) return;
    paused = on;
    audio.setPaused(on);
    hud.paused(on);
  };

  const cycleGrade = () => {
    grade = GRADES[(GRADES.indexOf(grade) + 1) % GRADES.length];
    post.apply(grade, quality);
    hud.grade(GRADE_LABEL[grade], grade);
  };

  const cycleQuality = () => {
    const next = QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length];
    applyQuality(next);
  };

  const setQuality = (tier: QualityTier) => {
    if (!QUALITIES.includes(tier)) return;
    applyQuality(tier);
  };

  const setGrade = (next: Grade) => {
    if (!GRADES.includes(next)) return;
    grade = next;
    post.apply(grade, quality);
    hud.grade(GRADE_LABEL[grade], grade);
  };

  const setOath = (id: OathId) => {
    oathId = id;
    saveSetup({ oath: oathId, modifiers }, localStore);
    hud.refreshSetup(oathId, modifiers);
  };

  const toggleModifier = (id: ModifierId) => {
    modifiers = modifiers.includes(id) ? modifiers.filter((m) => m !== id) : [...modifiers, id];
    saveSetup({ oath: oathId, modifiers }, localStore);
    hud.refreshSetup(oathId, modifiers);
  };

  const buyMetaUpgrade = (key: MetaUpgradeKey) => {
    if (buyUpgrade(meta, key, localStore)) {
      audio.relic();
      syncBuild();
      hud.refreshMeta(meta, opts);
    }
  };

  const toggleOption = (key: keyof Pick<AccessibilityOpts, 'softShake' | 'assistMode' | 'highContrastTelegraphs' | 'muted' | 'reducedMotion' | 'hudLarge' | 'touchAlways' | 'rumble'>) => {
    opts[key] = !opts[key];
    saveOpts(opts, localStore);
    if (key === 'muted') audio.setMuted(opts.muted);
    hud.refreshMeta(meta, opts);
  };

  const setDifficulty = (id: DifficultyId): void => {
    save = { ...save, difficulty: id };
    saveCodex();
    hud.story(save.difficulty, save.textSpeed, save.cycle);
  };
  const setTextSpeed = (speed: CodexSave['textSpeed']): void => {
    save = { ...save, textSpeed: speed };
    dialogue.setSpeed(speed);
    saveCodex();
    hud.story(save.difficulty, save.textSpeed, save.cycle);
  };

  const setDeadzone = (deadzone: number) => {
    opts.deadzone = Math.max(0.05, Math.min(0.45, deadzone));
    input.setDeadzone(opts.deadzone);
    saveOpts(opts, localStore);
    hud.refreshMeta(meta, opts);
  };

  const armRebind = (action: Action) => {
    input.armCapture((event) => {
      if (event.kind === 'key') binds = { ...binds, keys: { ...binds.keys, [action]: event.code } };
      else binds = { ...binds, pads: { ...binds.pads, [action]: event.index } };
      saveBinds(binds, localStore);
      input.setBinds(binds);
      hud.refreshBinds(binds, input.device, input.mappingStandard);
    });
  };

  const resetBinds = () => {
    binds = defaultBinds();
    saveBinds(binds, localStore);
    input.setBinds(binds);
    hud.refreshBinds(binds, input.device, input.mappingStandard);
  };

  const closeMap = () => {
    setMapOpen(false);
    audio.setPaused(paused);
  };

  const setVolume = (volume: number) => {
    opts.volume = Math.max(0, Math.min(1, volume));
    saveOpts(opts, localStore);
    audio.setVolume(opts.volume);
    hud.refreshMeta(meta, opts);
  };

  const setMusicVolume = (volume: number) => {
    opts.musicVolume = Math.max(0, Math.min(1, volume));
    saveOpts(opts, localStore);
    audio.setMusicVolume(opts.musicVolume);
    hud.refreshMeta(meta, opts);
  };

  const setSfxVolume = (volume: number) => {
    opts.sfxVolume = Math.max(0, Math.min(1, volume));
    saveOpts(opts, localStore);
    audio.setSfxVolume(opts.sfxVolume);
    hud.refreshMeta(meta, opts);
  };

  const abandon = () => {
    if (shop.isOpen()) shop.close();
    paused = false;
    audio.setPaused(false);
    if (settingsMenu.isOpen()) settingsMenu.close();
    if (mapOpen) setMapOpen(false);
    started = false;
    runOver = false;
    modalMode = 'none';
    hud.paused(false);
    hud.playing(false);
    hud.hideModal();
    hud.hideRecap();
    hud.coach(null);
    hud.title(true, currentSeed, meta, opts);
    hud.story(save.difficulty, save.textSpeed, save.cycle);
    loadRoom(0, 'courtyard', { swarm: false, thickShell: false, ashWarden: false });
  };

  const presentEnding = async (): Promise<void> => {
    if (presentingEnding) return;
    presentingEnding = true;
    const generation = storyGeneration;
    await waitForDialogue();
    if (generation !== storyGeneration) return;
    endingReached = true;
    const ending = trackScreen(showEnding(SCRIPTS.ending.map((line) => line.text), {
      holdToSkip: settings.holdToSkip,
      reducedMotion: settings.reducedMotion,
    }));
    await ending.done;
    if (generation !== storyGeneration) return;
    const credits = trackScreen(showCredits(undefined, {
      holdToSkip: settings.holdToSkip,
      reducedMotion: settings.reducedMotion,
    }));
    await credits.done;
    if (generation !== storyGeneration) return;
    syncRunStats();
    const bestTime = save.bestTime === null ? runStats.time : Math.min(save.bestTime, runStats.time);
    save = { ...save, bestTime: Math.max(0.001, bestTime), finished: save.finished + 1 };
    saveCodex();
    checkAchievements();
    const results = trackScreen(showStats(runStats, {
      completion: completion(codexView(), codexTotals()),
      newAchievements: [...newAchievements],
    }));
    const choice = await results.choice;
    if (generation !== storyGeneration) return;
    if (choice === 'ngplus') {
      save = { ...save, cycle: save.cycle + 1 };
      saveCodex();
      hud.story(save.difficulty, save.textSpeed, save.cycle);
      startRun(currentSeed);
    } else {
      presentingEnding = false;
      abandon();
    }
  };

  if (params.get('e2e') === '1') {
    const currentQuestIndex = (): number => questIndex({ verbs, cleared, visited, won });
    const hook: E2EHook = {
      get skipDialogue(): boolean {
        return e2eSkipDialogue;
      },
      set skipDialogue(value: boolean) {
        e2eSkipDialogue = value;
        if (value && dialogue.isOpen()) dialogue.skip();
      },
      state() {
        const index = currentQuestIndex();
        const gear = [
          ...(meta.gear.dashStrike ? ['dash-strike'] : []),
          ...(meta.gear.charmSlot ? ['charm-slot'] : []),
        ];
        const mode = !started ? 'title'
          : endingReached ? 'ending'
            : activeScreen ? 'screen'
              : dialogue.isOpen() ? 'dialogue'
                : modalMode !== 'none' ? modalMode
                  : paused ? 'paused'
                    : mapOpen ? 'map'
                      : runOver ? 'over' : 'playing';
        return {
          mode,
          area: areaId,
          questIndex: index,
          questId: QUESTS[index]?.id ?? null,
          questsDone: index,
          hp: player.hp,
          maxHp: player.maxHp,
          verbs: [...verbs],
          abilities: [...verbs, ...gear],
          bossesDefeated: [...defeatedBosses],
          ended: endingReached,
          enemiesAlive: room?.enemies.reduce((count, enemy) => count + (enemy.alive ? 1 : 0), 0) ?? 0,
          roomCleared,
          items: [...new Set([...extra.items, ...gear])],
        };
      },
      teleport(where: string, x?: number, z?: number): boolean {
        if (!started || runOver || !ALL_AREA_IDS.has(where as AreaId)) return false;
        if (modalMode !== 'none') pickModal(0);
        if (mapOpen) setMapOpen(false);
        if (paused) setPaused(false);
        const id = where as AreaId;
        enterArea(id, null);
        if (room && typeof x === 'number' && Number.isFinite(x) && typeof z === 'number' && Number.isFinite(z)) {
          player.x = MathUtils.clamp(x, room.bounds.minX, room.bounds.maxX);
          player.z = MathUtils.clamp(z, room.bounds.minZ, room.bounds.maxZ);
          focus.x = player.x;
          focus.z = player.z;
        }
        return areaId === id;
      },
      grant(ability: string): boolean {
        if (!started || runOver) return false;
        if (ability === 'phase' || ability === 'climb' || ability === 'grapple') {
          grantVerb(ability, player.x, player.z);
          return verbs.has(ability);
        }
        if (ability === 'dash-strike' || ability === 'charm-slot') {
          grantWorldGear(ability, player.x, player.z);
          return hasGear(meta.gear, ability);
        }
        return false;
      },
      defeatAll(): void {
        if (!room) return;
        for (const enemy of room.enemies) {
          if (!enemy.alive) continue;
          enemy.invuln = 0;
          if (enemy.kind === 'gargoyle' && !enemy.awake) {
            enemy.awake = true;
            enemy.state = 'idle';
            enemy.stateT = 0;
          }
          const lethalDamage = Math.max(1, enemy.hp * 4 + enemy.maxHp * 4 + 1);
          damageEnemy(enemy, lethalDamage, enemy.facingX, enemy.facingZ, {
            knockMult: 0,
            source: 'melee',
            pierce: true,
          });
        }
      },
      autoStep(): { before: number; after: number } {
        const before = currentQuestIndex();
        const step = QUESTS[before];
        if (!started || runOver || !step) return { before, after: before };
        if (!hook.teleport(step.target)) return { before, after: currentQuestIndex() };
        if (step.done.kind === 'verb') {
          hook.grant(step.done.verb);
        } else if (step.done.kind === 'clear' || step.done.kind === 'boss') {
          player.x = 0;
          player.z = 0;
          focus.x = 0;
          focus.z = 0;
          // A sealed arena starts once the knight is away from the entry point; model walking in from the edge.
          if (room) {
            arenaEntryX = room.bounds.minX + 2.2;
            arenaEntryZ = room.bounds.maxZ - 2.2;
          }
          hook.defeatAll();
        }
        return { before, after: currentQuestIndex() };
      },
    };
    (window as unknown as Record<string, unknown>).__pkE2E = hook;
  }

  // Preview courtyard behind the title. The chosen oath applies once the run starts.
  loadRoom(0, 'courtyard', { swarm: false, thickShell: false, ashWarden: false });
  applyQuality(quality);
  hud.grade(GRADE_LABEL[grade], grade);
  hud.quality(QUALITY_LABEL[quality], quality);
  hud.refreshSetup(oathId, modifiers);
  hud.playing(false);
  hud.ready(reachProblems.length ? `Map audit: ${reachProblems.join('; ')}` : 'Ready · pick an oath, then begin');
  hud.refreshBinds(binds, 'key', true);
  hud.title(true, currentSeed, meta, opts);
  hud.bindAudioSettings(setMusicVolume, setSfxVolume);
  hud.bindStorySettings(setDifficulty, setTextSpeed, openJournal, openAchievements);
  hud.story(save.difficulty, save.textSpeed, save.cycle);
  applySettingsLive();

  document.getElementById('settings-btn')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openSettingsMenu();
  });
  document.getElementById('pause-settings-btn')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openSettingsMenu();
  });
  document.getElementById('pause-journal-btn')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!started || runOver) return;
    paused = false;
    hud.paused(false);
    openJournal();
  });
  document.getElementById('pause-map-btn')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!started || runOver) return;
    openMapFromPause();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (mapOpen) {
      const view = { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
      const hudRects = collectHudRects();
      placeMapTravel(layoutMap(view, hudRects, 0.8));
      minimap.resize(view, hudRects);
    }
  });
  renderer.setAnimationLoop(frame);

  // Diagnostic handle for verification & playtesting inspection
  Object.assign(window, {
    __pk: {
      injectPad: (pad: { buttons: boolean[]; axes: number[] } | null) => input.setInjected(pad),
      audit: () => reachProblems,
      snap: () => ({
        backend,
        isComputeParticles: particles.isCompute,
        grade,
        quality,
        oath: oathId,
        modifiers,
        focus: riposteGauge,
        paused,
        boon,
        curse,
        started,
        runOver,
        won,
        seed: currentSeed,
        isDailyRun,
        roomIndex: room?.blueprint.index ?? 0,
        roomKind: room?.blueprint.kind ?? 'courtyard',
        area: areaId,
        verbs: [...verbs],
        shortcuts: [...shortcuts],
        revives,
        checkpoint,
        device: input.device,
        deadzone: opts.deadzone,
        rumble: opts.rumble,
        mapOpen,
        audit: reachProblems,
        roomCleared,
        roomRewardClaimed,
        modalMode,
        score,
        combo,
        runShards,
        walletShards: extra.wallet.shards,
        side: extra.side,
        clearedArenas: extra.arenas,
        items: extra.items,
        shopOpen: shop.isOpen(),
        arena: arena ? { id: arena.piece.id, state: arena.run.state, sealed: arena.run.sealed, pending: arenaPending.length } : null,
        relics: ownedRelics,
        player: {
          x: player.x,
          z: player.z,
          hp: player.hp,
          maxHp: player.maxHp,
          shield: player.shield,
          weapon: player.weapon,
          state: player.state,
          alive: player.alive,
          route: player.route,
          charge: player.chargeT,
        },
        enemies: (room?.enemies ?? []).map((e) => ({
          kind: e.kind,
          poise: e.poise,
          poiseMax: e.poiseMax,
          broken: e.broken,
          air: e.airT,
          isElite: e.isElite,
          x: e.x,
          z: e.z,
          hp: e.hp,
          maxHp: e.maxHp,
          state: e.state,
          alive: e.alive,
        })),
        exits: (room?.exits ?? []).map((ex) => ({
          side: ex.side,
          x: ex.x,
          z: ex.z,
          nextKind: ex.nextKind,
          nextTitle: ex.nextTitle,
        })),
      }),
      makeRandomSeed,
    },
  });

  return {
    startRun,
    startDaily,
    restart,
    cycleGrade,
    cycleQuality,
    setQuality,
    setGrade,
    buyMetaUpgrade,
    toggleOption,
    setVolume,
    setMusicVolume,
    setSfxVolume,
    setDeadzone,
    armRebind,
    resetBinds,
    closeMap,
    setOath,
    toggleModifier,
    pickModal,
    requestPause: () => setPaused(true),
    resume: () => setPaused(false),
    abandon,
    resetCoach: () => {
      coachStep = 'move';
      saveCoach('move', localStore);
      hud.coach(coachText('move', coachGlyphs()));
    },
    setStick: (x, z) => input.setStick(x, z),
    touchAction: (action) => input.pulse(action),
    backend,
  };
}
