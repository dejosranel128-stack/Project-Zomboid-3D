import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  PlayerRig,
  ZombieRig,
  buildBarrelMesh,
  buildCrateMesh,
  buildObstacleMesh,
  buildPerimeterAndHorizon,
  buildPickupMesh,
  buildPlayerRig,
  buildStreetlampMesh,
  buildZombieRig,
  updatePlayerWeaponMesh,
} from './models';
import { ProceduralTexturePack, createProceduralTextures } from './textures';
import {
  BEST_KEY,
  CameraMode,
  FENCE_PAD,
  GATES,
  GamePhase,
  HALF_H,
  HALF_W,
  HudBuff,
  HudSnapshot,
  OBSTACLES,
  ObstacleDef,
  POWERUP_TYPES,
  PowerupKind,
  STREETLAMPS,
  WEAPONS,
  WORLD_H,
  WORLD_W,
  ZOMBIE_CFG,
  ZombieType,
  readStore,
  writeStore,
} from './types';

// =============================================================================
// MATH HELPERS & ZERO-GC SCRATCH OBJECTS
// =============================================================================
const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
const distSq2D = (x1: number, z1: number, x2: number, z2: number) => (x2 - x1) * (x2 - x1) + (z2 - z1) * (z2 - z1);
const dist2D = (x1: number, z1: number, x2: number, z2: number) => Math.hypot(x2 - x1, z2 - z1);
const normAngle = (a: number) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

function circleRectResolve(cx: number, cz: number, r: number, rect: ObstacleDef): { x: number; z: number } | null {
  const nearestX = clamp(cx, rect.minX, rect.maxX);
  const nearestZ = clamp(cz, rect.minZ, rect.maxZ);
  const dx = cx - nearestX;
  const dz = cz - nearestZ;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 0.00001) {
    const d = Math.sqrt(d2);
    const push = r - d;
    return { x: cx + (dx / d) * push, z: cz + (dz / d) * push };
  }
  const left = cx - rect.minX;
  const right = rect.maxX - cx;
  const top = cz - rect.minZ;
  const bottom = rect.maxZ - cz;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: rect.minX - r, z: cz };
  if (m === right) return { x: rect.maxX + r, z: cz };
  if (m === top) return { x: cx, z: rect.minZ - r };
  return { x: cx, z: rect.maxZ + r };
}

function pointInRect(px: number, pz: number, rect: ObstacleDef, pad = 0): boolean {
  return px >= rect.minX - pad && px <= rect.maxX + pad && pz >= rect.minZ - pad && pz <= rect.maxZ + pad;
}

const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.1);
const _raycaster = new THREE.Raycaster();

// =============================================================================
// INTERNAL ENTITY TYPES
// =============================================================================
interface ZombieEntity {
  type: ZombieType;
  rig: ZombieRig;
  x: number;
  z: number;
  vx: number;
  vz: number;
  kbX: number;
  kbZ: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  score: number;
  baseSkin: number;
  baseShirt: number;
  stride: number;
  hitFlash: number;
  stunTimer: number;
  atkCd: number;
  beepTimer: number;
  spitCd: number;
  telegraph: number;
  chargeTimer: number;
  chargeCd: number;
  chargeDirX: number;
  chargeDirZ: number;
}

interface BulletEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number;
  vz: number;
  damage: number;
  knock: number;
  pierce: number;
  hitSet: Set<ZombieEntity>;
  life: number;
}

interface AcidGlobEntity {
  mesh: THREE.Mesh;
  sx: number;
  sz: number;
  tx: number;
  tz: number;
  t: number;
  dur: number;
}

interface AcidPoolEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  r: number;
  life: number;
  tick: number;
}

interface BarrelEntity {
  mesh: THREE.Group;
  x: number;
  z: number;
  radius: number;
  hp: number;
  flash: number;
}

interface CrateEntity {
  mesh: THREE.Group;
  x: number;
  z: number;
  half: number;
  hp: number;
  flash: number;
}

interface PickupEntity {
  mesh: THREE.Group;
  kind: PowerupKind;
  x: number;
  z: number;
  life: number;
  bob: number;
}

interface ParticleEntity {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
}

interface ShockwaveEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxR: number;
}

interface PopupEntity {
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface LightPulseEntity {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
  peakIntensity: number;
}

interface AfterimageEntity {
  mesh: THREE.Mesh;
  life: number;
}

interface PendingExplosion {
  x: number;
  z: number;
  r: number;
  dmg: number;
  delay: number;
}

const MAX_PARTICLES = 320;
const RAIN_COUNT = 260;

// =============================================================================
// ENGINE CLASS
// =============================================================================
export class ProjectZomboidEngine {
  private container: HTMLElement;
  private overlayCanvas: HTMLCanvasElement;
  private octx: CanvasRenderingContext2D;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private sfx: SoundEngine;

  // Lighting
  private fog: THREE.FogExp2;
  private hemiLight: THREE.HemisphereLight;
  private moonLight: THREE.DirectionalLight;
  private policeLight: THREE.PointLight;
  private policeRedMat?: THREE.MeshStandardMaterial;
  private policeBlueMat?: THREE.MeshStandardMaterial;
  private lightPulses: LightPulseEntity[] = [];

  // Shared Geometries & Pools
  private particleMesh: THREE.InstancedMesh;
  private particles: ParticleEntity[] = [];
  private bulletGeo: THREE.CylinderGeometry;
  private acidGlobGeo: THREE.SphereGeometry;
  private acidPoolGeo: THREE.CircleGeometry;
  private shockwaveGeo: THREE.RingGeometry;
  private afterimageGeo: THREE.CapsuleGeometry;
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainDrops: { x: number; y: number; z: number; spd: number }[] = [];

  // Actors & World Entities
  private playerRig: PlayerRig;
  private zombies: ZombieEntity[] = [];
  private attractZombies: { rig: ZombieRig; x: number; z: number; angle: number; speed: number; turnTimer: number; stride: number }[] = [];
  private bullets: BulletEntity[] = [];
  private acidGlobs: AcidGlobEntity[] = [];
  private acidPools: AcidPoolEntity[] = [];
  private barrels: BarrelEntity[] = [];
  private crates: CrateEntity[] = [];
  private pickups: PickupEntity[] = [];
  private shockwaves: ShockwaveEntity[] = [];
  private popups: PopupEntity[] = [];
  private afterimages: AfterimageEntity[] = [];
  private pendingExplosions: PendingExplosion[] = [];

  // State
  private phase: GamePhase = 'MENU';
  private camMode: CameraMode = 'ISO';
  private time = 0;
  private lastNow = 0;
  private frameId = 0;
  private disposed = false;
  private hudAccum = 0;
  private hitStop = 0;
  private gameOverLock = 0;

  private bestScore: number;
  private isNewRecord = false;
  private score = 0;
  private kills = 0;
  private combo = 0;
  private comboTimer = 0;
  private comboMax = 1;
  private wave = 1;
  private waveBreak = 0;
  private spawnQueue: ZombieType[] = [];
  private spawnTimer = 0;

  private lightningFlash = 0;
  private damageFlash = 0;
  private flareFlash = 0;
  private bannerTitle = '';
  private bannerSub = '';
  private bannerTimer = 0;

  private camX = 0;
  private camZ = 0;
  private camShake = 0;
  private camShakeX = 0;
  private camShakeZ = 0;
  private camRoll = 0;

  private player = {
    x: 0,
    z: 0,
    vx: 0,
    vz: 0,
    angle: Math.PI, // facing -Z initially
    radius: 0.5,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    dashTimer: 0,
    dashDirX: 0,
    dashDirZ: 0,
    invuln: 0,
    meleeCd: 0,
    meleeAnim: 0,
    meleeAngle: 0,
    fireCd: 0,
    recoil: 0,
    stride: 0,
    weaponIdx: 0,
    weapons: WEAPONS.map((w) => ({ ammo: w.mag, reserve: w.reserveInit, unlocked: w.unlockedAtWave === 1 })),
    reloading: false,
    reloadTime: 0,
    reloadDur: 1,
    reloadBoost: 0,
    activeReloadUsed: false,
    muzzleFlash: 0,
    buffs: { overdrive: 0, cryo: 0, double: 0 },
    footTimer: 0,
    damageThisWave: 0,
  };

  // Inputs
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, down: false, active: false };
  private touchMode = false;
  private moveStick = { id: null as number | null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dz: 0 };
  private aimStick = { id: null as number | null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dz: 0, firing: false };
  private viewW = window.innerWidth;
  private viewH = window.innerHeight;

  // Bound event listeners for clean teardown
  private boundResize = () => this.resize();
  private boundKeyDown = (e: KeyboardEvent) => this.onKeyDown(e);
  private boundKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private boundBlur = () => this.onBlur();
  private boundVis = () => {
    if (document.hidden && this.phase === 'PLAYING') this.setPhase('PAUSED');
  };
  private boundMouseMove = (e: MouseEvent) => this.onMouseMove(e);
  private boundMouseDown = (e: MouseEvent) => this.onMouseDown(e);
  private boundMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouse.down = false;
  };
  private boundContext = (e: MouseEvent) => e.preventDefault();
  private boundWheel = (e: WheelEvent) => this.onWheel(e);
  private boundTouchStart = (e: TouchEvent) => this.onTouchStart(e);
  private boundTouchMove = (e: TouchEvent) => this.onTouchMove(e);
  private boundTouchEnd = (e: TouchEvent) => this.onTouchEnd(e);

  constructor(container: HTMLElement, overlayCanvas: HTMLCanvasElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.overlayCanvas = overlayCanvas;
    this.octx = overlayCanvas.getContext('2d')!;
    this.onHudUpdate = onHudUpdate;
    this.sfx = new SoundEngine();
    this.bestScore = parseInt(readStore(BEST_KEY, '0'), 10) || 0;

    // Software WebGL guard (matches Three.js skill requirements)
    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.cursor = 'crosshair';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c131d);
    this.fog = new THREE.FogExp2(0x0c131d, 0.017);
    this.scene.fog = this.fog;

    // Mandatory Studio PBR RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.5, 160);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    // Lighting Rig: Cool moonlight key + cool/warm hemisphere fill + sodium lamps + police strobe
    this.hemiLight = new THREE.HemisphereLight(0x7290be, 0x2a3128, 0.92);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xc8dcf8, 1.35);
    this.moonLight.position.set(18, 30, 14);
    this.moonLight.castShadow = !this.isSoftwareGl;
    this.moonLight.shadow.mapSize.width = 2048;
    this.moonLight.shadow.mapSize.height = 2048;
    this.moonLight.shadow.camera.near = 5;
    this.moonLight.shadow.camera.far = 75;
    this.moonLight.shadow.camera.left = -24;
    this.moonLight.shadow.camera.right = 24;
    this.moonLight.shadow.camera.top = 24;
    this.moonLight.shadow.camera.bottom = -24;
    this.moonLight.shadow.bias = -0.0005;
    this.moonLight.shadow.normalBias = 0.03;
    this.scene.add(this.moonLight, this.moonLight.target);

    // Outer ground extending to horizon fog
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 150),
      new THREE.MeshStandardMaterial({
        map: this.textures.outerGroundAlbedo,
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.04;
    outerGround.receiveShadow = true;
    this.scene.add(outerGround);

    // Playable crossroads arena ground
    const arenaGround = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_W, WORLD_H),
      new THREE.MeshStandardMaterial({
        map: this.textures.groundAlbedo,
        roughnessMap: this.textures.groundRoughness,
        bumpMap: this.textures.groundBump,
        bumpScale: 0.08,
        roughness: 0.92,
        metalness: 0.08,
      })
    );
    arenaGround.rotation.x = -Math.PI / 2;
    arenaGround.receiveShadow = true;
    this.scene.add(arenaGround);

    // Persistent decal layer (blood, acid stains, scorch craters, casings, wood splinters)
    const decalPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_W, WORLD_H),
      new THREE.MeshBasicMaterial({
        map: this.textures.decalTexture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    decalPlane.rotation.x = -Math.PI / 2;
    decalPlane.position.y = 0.025;
    this.scene.add(decalPlane);

    // Build static obstacles (vehicles, sandbags, Jersey barriers)
    const cast = !this.isSoftwareGl;
    for (const o of OBSTACLES) {
      const built = buildObstacleMesh(o, this.textures, cast);
      this.scene.add(built.group);
      if (built.policeRed && built.policeBlue) {
        this.policeRedMat = built.policeRed;
        this.policeBlueMat = built.policeBlue;
      }
    }

    // Police cruiser strobe PointLight
    const cop = OBSTACLES[0];
    this.policeLight = new THREE.PointLight(0x3b82f6, 16, 15, 1.5);
    this.policeLight.position.set(cop.x, 2.25, cop.z);
    this.scene.add(this.policeLight);

    // Streetlamps
    for (const l of STREETLAMPS) {
      const lamp = buildStreetlampMesh(l.color, l.radius, l.hasLight, cast);
      lamp.position.set(l.x, 0, l.z);
      if (l.z > 0) lamp.rotation.y = Math.PI;
      this.scene.add(lamp);
    }

    // Quarantine fence, bollards, pine tree grove & distant Knox County skyline
    buildPerimeterAndHorizon(this.scene, HALF_W, HALF_H, FENCE_PAD);

    // Shared geometries
    this.bulletGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6);
    this.bulletGeo.rotateX(Math.PI / 2);
    this.acidGlobGeo = new THREE.SphereGeometry(0.24, 10, 8);
    this.acidPoolGeo = new THREE.CircleGeometry(1, 20);
    this.acidPoolGeo.rotateX(-Math.PI / 2);
    this.shockwaveGeo = new THREE.RingGeometry(0.84, 1.0, 32);
    this.shockwaveGeo.rotateX(-Math.PI / 2);
    this.afterimageGeo = new THREE.CapsuleGeometry(0.32, 0.9, 4, 8);

    // Instanced particle pool (zero GC!)
    const pGeo = new THREE.BoxGeometry(1, 1, 1);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0,
        life: 0,
        maxLife: 1,
        gravity: 16,
        r: 1,
        g: 1,
        b: 1,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setRGB(1, 1, 1));
    }
    this.scene.add(this.particleMesh);

    // Dynamic light pulse pool (for explosions & bright events)
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffa94d, 0, 18, 1.5);
      l.position.set(0, -10, 0);
      this.scene.add(l);
      this.lightPulses.push({ light: l, life: 0, maxLife: 0.1, peakIntensity: 1 });
    }

    // 3D Rain streaks
    this.rainPositions = new Float32Array(RAIN_COUNT * 2 * 3);
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xcbe3ff,
      transparent: true,
      opacity: 0.28,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainDrops.push({
        x: rand(-26, 26),
        y: rand(0, 22),
        z: rand(-24, 24),
        spd: rand(19, 27),
      });
    }

    // Build Player Rig
    this.playerRig = buildPlayerRig(this.textures, cast);
    this.scene.add(this.playerRig.root);

    // Initialize Menu Attract Zombies
    this.initAttractZombies();

    // Attach listeners
    this.resize();
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundVis);
    const dom = this.renderer.domElement;
    dom.addEventListener('mousemove', this.boundMouseMove);
    dom.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    dom.addEventListener('contextmenu', this.boundContext);
    dom.addEventListener('wheel', this.boundWheel, { passive: true });
    dom.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    dom.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    dom.addEventListener('touchend', this.boundTouchEnd, { passive: false });
    dom.addEventListener('touchcancel', this.boundTouchEnd, { passive: false });

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHud(true);
    this.lastNow = performance.now();
    this.tick();
  }

  // ===========================================================================
  // PUBLIC CONTROLS FOR REACT HUD
  // ===========================================================================
  public startNewGame(): void {
    this.sfx.unlock();
    this.clearEntities();
    this.textures.clearDecals();

    this.score = 0;
    this.kills = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.comboMax = 1;
    this.wave = 1;
    this.waveBreak = 0;
    this.isNewRecord = false;
    this.damageFlash = 0;
    this.flareFlash = 0;
    this.lightningFlash = 0;
    this.hitStop = 0;

    this.player.x = 0;
    this.player.z = 0;
    this.player.vx = 0;
    this.player.vz = 0;
    this.player.angle = Math.PI;
    this.player.hp = 100;
    this.player.maxHp = 100;
    this.player.stamina = 100;
    this.player.dashTimer = 0;
    this.player.invuln = 0.85;
    this.player.meleeCd = 0;
    this.player.meleeAnim = 0;
    this.player.fireCd = 0;
    this.player.recoil = 0;
    this.player.reloading = false;
    this.player.reloadBoost = 0;
    this.player.weaponIdx = 0;
    this.player.buffs = { overdrive: 0, cryo: 0, double: 0 };
    this.player.damageThisWave = 0;
    this.player.weapons = WEAPONS.map((w) => ({
      ammo: w.mag,
      reserve: w.reserveInit,
      unlocked: w.unlockedAtWave === 1,
    }));
    updatePlayerWeaponMesh(this.playerRig, 'pistol');
    this.playerRig.root.visible = true;

    this.camX = 0;
    this.camZ = 0;
    this.camShake = 0;

    this.setPhase('PLAYING');
    this.startWave(1);
    this.pushHud(true);
  }

  public setPhase(next: GamePhase): void {
    this.phase = next;
    if (next === 'MENU') {
      this.mouse.down = false;
      this.clearEntities();
      this.initAttractZombies();
      this.playerRig.root.visible = false;
    } else if (next === 'PAUSED') {
      this.mouse.down = false;
      this.moveStick.id = null;
      this.aimStick.id = null;
    }
    this.pushHud(true);
  }

  public toggleMute(): void {
    this.sfx.unlock();
    this.sfx.setMuted(!this.sfx.muted);
    this.pushHud(true);
  }

  public cycleCamera(): void {
    this.camMode = this.camMode === 'ISO' ? 'CLOSE' : this.camMode === 'CLOSE' ? 'HIGH' : 'ISO';
    this.pushHud(true);
  }

  public selectWeapon(idx: number): void {
    if (idx < 0 || idx >= WEAPONS.length) return;
    if (!this.player.weapons[idx].unlocked) return;
    if (idx === this.player.weaponIdx) return;
    this.player.weaponIdx = idx;
    this.player.reloading = false;
    this.player.fireCd = 0.08;
    updatePlayerWeaponMesh(this.playerRig, WEAPONS[idx].id);
    this.pushHud(true);
  }

  public triggerReload(): void {
    this.sfx.unlock();
    if (this.phase === 'PLAYING') this.handleReloadPress();
  }

  public triggerShove(): void {
    this.sfx.unlock();
    if (this.phase === 'PLAYING') this.tryMelee();
  }

  public triggerDash(): void {
    this.sfx.unlock();
    if (this.phase === 'PLAYING') this.tryDash();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundVis);
    const dom = this.renderer.domElement;
    dom.removeEventListener('mousemove', this.boundMouseMove);
    dom.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    dom.removeEventListener('contextmenu', this.boundContext);
    dom.removeEventListener('wheel', this.boundWheel);
    dom.removeEventListener('touchstart', this.boundTouchStart);
    dom.removeEventListener('touchmove', this.boundTouchMove);
    dom.removeEventListener('touchend', this.boundTouchEnd);
    dom.removeEventListener('touchcancel', this.boundTouchEnd);

    this.clearEntities();
    this.textures.dispose();
    this.sfx.dispose();
    this.bulletGeo.dispose();
    this.acidGlobGeo.dispose();
    this.acidPoolGeo.dispose();
    this.shockwaveGeo.dispose();
    this.afterimageGeo.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }

  // ===========================================================================
  // EVENT HANDLERS
  // ===========================================================================
  private resize(): void {
    const w = Math.max(320, Math.floor(window.innerWidth));
    const h = Math.max(240, Math.floor(window.innerHeight));
    this.viewW = w;
    this.viewH = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.overlayCanvas.width = Math.floor(w * dpr);
    this.overlayCanvas.height = Math.floor(h * dpr);
    this.overlayCanvas.style.width = `${w}px`;
    this.overlayCanvas.style.height = `${h}px`;
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.sfx.unlock();

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (code === 'KeyC') {
      this.cycleCamera();
      return;
    }

    if (this.phase === 'PLAYING') {
      if (code === 'KeyP' || code === 'Escape') {
        this.setPhase('PAUSED');
        return;
      }
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') this.tryDash();
      if (code === 'KeyE' || code === 'KeyF') this.tryMelee();
      if (code === 'KeyR') this.handleReloadPress();
      if (code === 'Digit1') this.selectWeapon(0);
      if (code === 'Digit2') this.selectWeapon(1);
      if (code === 'Digit3') this.selectWeapon(2);
      if (code === 'Digit4') this.selectWeapon(3);
    } else if (this.phase === 'PAUSED') {
      if (code === 'KeyP' || code === 'Escape') this.setPhase('PLAYING');
    } else if (this.phase === 'GAMEOVER' && this.gameOverLock <= 0) {
      if (code === 'Enter' || code === 'Space') this.startNewGame();
    } else if (this.phase === 'MENU') {
      if (code === 'Enter' || code === 'Space') this.startNewGame();
    }
    this.keys.add(code);
  }

  private onBlur(): void {
    this.keys.clear();
    this.mouse.down = false;
    this.moveStick.id = null;
    this.aimStick.id = null;
    if (this.phase === 'PLAYING') this.setPhase('PAUSED');
  }

  private onMouseMove(e: MouseEvent): void {
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.active = true;
  }

  private onMouseDown(e: MouseEvent): void {
    this.sfx.unlock();
    if (this.phase !== 'PLAYING') return;
    this.mouse.x = e.clientX;
    this.mouse.y = e.clientY;
    this.mouse.active = true;
    if (e.button === 0) this.mouse.down = true;
    if (e.button === 2) this.tryMelee();
  }

  private onWheel(e: WheelEvent): void {
    if (this.phase !== 'PLAYING') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    let idx = this.player.weaponIdx;
    for (let i = 0; i < WEAPONS.length; i++) {
      idx = (idx + dir + WEAPONS.length) % WEAPONS.length;
      if (this.player.weapons[idx].unlocked) {
        this.selectWeapon(idx);
        break;
      }
    }
  }

  private onTouchStart(e: TouchEvent): void {
    e.preventDefault();
    this.sfx.unlock();
    if (!this.touchMode) {
      this.touchMode = true;
      this.pushHud(true);
    }
    if (this.phase !== 'PLAYING') return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.clientX < this.viewW * 0.5 && this.moveStick.id === null) {
        this.moveStick = { id: t.identifier, ox: t.clientX, oy: t.clientY, cx: t.clientX, cy: t.clientY, dx: 0, dz: 0 };
      } else if (t.clientX >= this.viewW * 0.5 && this.aimStick.id === null) {
        this.aimStick = { id: t.identifier, ox: t.clientX, oy: t.clientY, cx: t.clientX, cy: t.clientY, dx: 0, dz: 0, firing: true };
      }
    }
  }

  private onTouchMove(e: TouchEvent): void {
    e.preventDefault();
    const maxR = 54;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.moveStick.id) {
        let dx = t.clientX - this.moveStick.ox;
        let dy = t.clientY - this.moveStick.oy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        this.moveStick.cx = this.moveStick.ox + dx;
        this.moveStick.cy = this.moveStick.oy + dy;
        this.moveStick.dx = dx / maxR;
        this.moveStick.dz = dy / maxR;
      } else if (t.identifier === this.aimStick.id) {
        let dx = t.clientX - this.aimStick.ox;
        let dy = t.clientY - this.aimStick.oy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        this.aimStick.cx = this.aimStick.ox + dx;
        this.aimStick.cy = this.aimStick.oy + dy;
        this.aimStick.dx = dx / maxR;
        this.aimStick.dz = dy / maxR;
        if (d > 10) {
          this.player.angle = Math.atan2(dx, dy);
        }
      }
    }
  }

  private onTouchEnd(e: TouchEvent): void {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.moveStick.id) {
        this.moveStick.id = null;
        this.moveStick.dx = 0;
        this.moveStick.dz = 0;
      }
      if (t.identifier === this.aimStick.id) {
        this.aimStick.id = null;
        this.aimStick.dx = 0;
        this.aimStick.dz = 0;
        this.aimStick.firing = false;
      }
    }
  }

  // ===========================================================================
  // SPAWNING & CLEANUP
  // ===========================================================================
  private clearEntities(): void {
    for (const z of this.zombies) this.scene.remove(z.rig.root);
    this.zombies = [];
    for (const az of this.attractZombies) this.scene.remove(az.rig.root);
    this.attractZombies = [];
    for (const b of this.bullets) this.scene.remove(b.mesh);
    this.bullets = [];
    for (const g of this.acidGlobs) this.scene.remove(g.mesh);
    this.acidGlobs = [];
    for (const ap of this.acidPools) this.scene.remove(ap.mesh);
    this.acidPools = [];
    for (const br of this.barrels) this.scene.remove(br.mesh);
    this.barrels = [];
    for (const c of this.crates) this.scene.remove(c.mesh);
    this.crates = [];
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.pickups = [];
    for (const sw of this.shockwaves) this.scene.remove(sw.mesh);
    this.shockwaves = [];
    for (const ai of this.afterimages) this.scene.remove(ai.mesh);
    this.afterimages = [];
    this.popups = [];
    this.pendingExplosions = [];
    for (const pt of this.particles) {
      pt.active = false;
      pt.y = -50;
    }
  }

  private initAttractZombies(): void {
    this.playerRig.root.visible = false;
    for (let i = 0; i < 11; i++) {
      const types: ZombieType[] = ['walker', 'walker', 'walker', 'sprinter', 'exploder', 'spitter'];
      const rig = buildZombieRig(types[i % types.length], this.textures, !this.isSoftwareGl);
      const x = rand(-11, 11);
      const z = rand(-8, 8);
      rig.root.position.set(x, 0, z);
      this.scene.add(rig.root);
      this.attractZombies.push({
        rig,
        x,
        z,
        angle: rand(0, Math.PI * 2),
        speed: rand(0.9, 1.8),
        turnTimer: rand(1.2, 3.8),
        stride: rand(0, Math.PI * 2),
      });
    }
  }

  private findSafeSpot(radius: number, minPlayerDist = 5.5): { x: number; z: number } {
    for (let tries = 0; tries < 60; tries++) {
      const x = rand(-HALF_W + FENCE_PAD + 3, HALF_W - FENCE_PAD - 3);
      const z = rand(-HALF_H + FENCE_PAD + 3, HALF_H - FENCE_PAD - 3);
      if (dist2D(x, z, this.player.x, this.player.z) < minPlayerDist) continue;
      let blocked = false;
      for (const o of OBSTACLES) {
        if (pointInRect(x, z, o, radius + 0.9)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      for (const b of this.barrels) {
        if (dist2D(x, z, b.x, b.z) < radius + b.radius + 1.2) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      for (const c of this.crates) {
        if (dist2D(x, z, c.x, c.z) < radius + 1.3) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return { x, z };
    }
    return { x: rand(-6, 6), z: rand(-5, 5) };
  }

  private spawnPropsForWave(): void {
    const cast = !this.isSoftwareGl;
    while (this.barrels.length < 5) {
      const p = this.findSafeSpot(0.55, 5.2);
      const mesh = buildBarrelMesh(this.textures, cast);
      mesh.position.set(p.x, 0, p.z);
      this.scene.add(mesh);
      this.barrels.push({ mesh, x: p.x, z: p.z, radius: 0.48, hp: 38, flash: 0 });
    }
    while (this.crates.length < 4) {
      const p = this.findSafeSpot(0.62, 4.0);
      const mesh = buildCrateMesh(this.textures, cast);
      mesh.position.set(p.x, 0, p.z);
      this.scene.add(mesh);
      this.crates.push({ mesh, x: p.x, z: p.z, half: 0.52, hp: 40, flash: 0 });
    }
  }

  private startWave(num: number): void {
    this.wave = num;
    this.player.damageThisWave = 0;

    let unlockedMsg = '';
    for (let i = 0; i < WEAPONS.length; i++) {
      if (WEAPONS[i].unlockedAtWave === this.wave && !this.player.weapons[i].unlocked) {
        this.player.weapons[i].unlocked = true;
        this.player.weapons[i].ammo = WEAPONS[i].mag;
        this.player.weapons[i].reserve = WEAPONS[i].reserveInit;
        unlockedMsg = `${WEAPONS[i].name} UNLOCKED · KEY ${WEAPONS[i].key}`;
        this.selectWeapon(i);
      }
    }

    this.spawnQueue = [];
    const baseCount = 8 + this.wave * 5;
    for (let i = 0; i < baseCount; i++) {
      const r = Math.random();
      if (this.wave >= 5 && r < 0.09 + Math.min(0.08, (this.wave - 5) * 0.015)) {
        this.spawnQueue.push('brute');
      } else if (this.wave >= 4 && r < 0.24) {
        this.spawnQueue.push('spitter');
      } else if (this.wave >= 3 && r < 0.37) {
        this.spawnQueue.push('exploder');
      } else if (this.wave >= 2 && r < 0.54) {
        this.spawnQueue.push('sprinter');
      } else {
        this.spawnQueue.push('walker');
      }
    }
    if (this.wave === 2) this.spawnQueue.splice(2, 0, 'sprinter', 'sprinter');
    if (this.wave === 3) this.spawnQueue.splice(2, 0, 'exploder', 'exploder');
    if (this.wave === 4) this.spawnQueue.splice(2, 0, 'spitter', 'spitter');
    if (this.wave === 5) this.spawnQueue.splice(3, 0, 'brute');

    this.spawnTimer = 0.5;
    this.spawnPropsForWave();

    let sub = unlockedMsg;
    if (!sub) {
      if (this.wave === 1) sub = 'SURVIVE THE OUTBREAK';
      else if (this.wave === 2) sub = 'SPRINTERS DETECTED';
      else if (this.wave === 3) sub = 'VOLATILE EXPLODERS INBOUND';
      else if (this.wave === 4) sub = 'TOXIC SPITTERS INBOUND';
      else if (this.wave === 5) sub = 'ARMORED BRUTE & STORM';
      else sub = `${this.spawnQueue.length} HOSTILES INBOUND`;
    }
    this.showBanner(`WAVE ${String(this.wave).padStart(2, '0')}`, sub, 3.0);
    this.sfx.playWave();
  }

  private spawnZombie(type: ZombieType): void {
    const cfg = ZOMBIE_CFG[type];
    const gate = GATES[randInt(0, GATES.length - 1)];
    let x = gate.x;
    let z = gate.z;
    if (gate.side === 'N' || gate.side === 'S') {
      x = gate.x + rand(-gate.w * 0.42, gate.w * 0.42);
      z = gate.side === 'N' ? -HALF_H + 0.4 : HALF_H - 0.4;
    } else {
      x = gate.side === 'W' ? -HALF_W + 0.4 : HALF_W - 0.4;
      z = gate.z + rand(-gate.w * 0.42, gate.w * 0.42);
    }

    const hpScale = 1 + (this.wave - 1) * 0.08;
    const spdScale = 1 + Math.min(0.42, (this.wave - 1) * 0.035);
    const rig = buildZombieRig(type, this.textures, !this.isSoftwareGl);
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    this.zombies.push({
      type,
      rig,
      x,
      z,
      vx: 0,
      vz: 0,
      kbX: 0,
      kbZ: 0,
      angle: Math.atan2(this.player.x - x, this.player.z - z),
      radius: cfg.radius,
      hp: Math.round(cfg.hp * hpScale),
      maxHp: Math.round(cfg.hp * hpScale),
      speed: cfg.speed * spdScale * rand(0.92, 1.09),
      dmg: cfg.dmg,
      score: cfg.score,
      baseSkin: rig.skinMat.color.getHex(),
      baseShirt: rig.shirtMat.color.getHex(),
      stride: rand(0, Math.PI * 2),
      hitFlash: 0,
      stunTimer: 0,
      atkCd: 0,
      beepTimer: 0.4,
      spitCd: rand(1.4, 2.8),
      telegraph: 0,
      chargeTimer: 0,
      chargeCd: rand(3.5, 5.5),
      chargeDirX: 0,
      chargeDirZ: 0,
    });
  }

  // ===========================================================================
  // COMBAT ACTIONS
  // ===========================================================================
  private handleReloadPress(): void {
    const w = WEAPONS[this.player.weaponIdx];
    const st = this.player.weapons[this.player.weaponIdx];
    if (!st.unlocked) return;

    if (this.player.reloading) {
      if (!this.player.activeReloadUsed) {
        const p = this.player.reloadTime / this.player.reloadDur;
        if (p >= 0.42 && p <= 0.72) {
          this.finishReload(true);
        } else {
          this.player.activeReloadUsed = true;
          this.addPopup(this.player.x, 2.4, this.player.z, 'JAM', '#94a3b8', 11);
        }
      }
      return;
    }

    if (st.ammo >= w.mag || st.reserve <= 0) return;
    this.startReload();
  }

  private startReload(): void {
    const w = WEAPONS[this.player.weaponIdx];
    const st = this.player.weapons[this.player.weaponIdx];
    if (st.reserve <= 0 || st.ammo >= w.mag) return;
    this.player.reloading = true;
    this.player.reloadTime = 0;
    this.player.reloadDur = w.reload;
    this.player.activeReloadUsed = false;
    this.sfx.playReloadStart();
  }

  private finishReload(perfect: boolean): void {
    const w = WEAPONS[this.player.weaponIdx];
    const st = this.player.weapons[this.player.weaponIdx];
    const need = w.mag - st.ammo;
    if (st.reserve === Infinity) {
      st.ammo = w.mag;
    } else {
      const take = Math.min(need, st.reserve);
      st.ammo += take;
      st.reserve -= take;
    }
    this.player.reloading = false;
    if (perfect) {
      this.player.reloadBoost = 3.5;
      this.addPopup(this.player.x, 2.6, this.player.z, 'PERFECT RELOAD', '#fbbf24', 13);
      this.pulseLight(this.player.x, 1.5, this.player.z, 0xfbbf24, 14, 0.24);
    }
    this.sfx.playReloadDone(perfect);
    this.pushHud(true);
  }

  private tryDash(): void {
    if (this.player.dashTimer > 0 || this.player.stamina < 38) return;
    let dx = 0;
    let dz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;
    if (this.moveStick.id !== null && Math.hypot(this.moveStick.dx, this.moveStick.dz) > 0.15) {
      dx = this.moveStick.dx;
      dz = this.moveStick.dz;
    }
    if (dx === 0 && dz === 0) {
      dx = Math.sin(this.player.angle);
      dz = Math.cos(this.player.angle);
    } else {
      const d = Math.hypot(dx, dz);
      dx /= d;
      dz /= d;
    }
    this.player.dashDirX = dx;
    this.player.dashDirZ = dz;
    this.player.dashTimer = 0.19;
    this.player.invuln = Math.max(this.player.invuln, 0.25);
    this.player.stamina -= 38;
    this.sfx.playDash();
    this.spawnBurst(this.player.x, 0.4, this.player.z, 10, 0xcbd5e1, 4.5, 0.35, 0.12);
  }

  private tryMelee(): void {
    if (this.player.meleeCd > 0) return;
    this.player.meleeCd = 0.42;
    this.player.meleeAnim = 0.22;
    this.player.meleeAngle = this.player.angle;
    this.playerRig.meleeArc.rotation.y = this.player.angle;
    this.playerRig.meleeArc.visible = true;
    this.sfx.playMelee();
    this.addShake(0.16);

    const reach = 2.65;
    const halfArc = 1.05;
    let hits = 0;

    const zSnap = this.zombies.slice();
    for (const z of zSnap) {
      if (z.hp <= 0) continue;
      const d = dist2D(this.player.x, this.player.z, z.x, z.z);
      if (d > reach + z.radius) continue;
      const a = Math.atan2(z.x - this.player.x, z.z - this.player.z);
      if (Math.abs(normAngle(a - this.player.meleeAngle)) > halfArc) continue;

      hits++;
      const isExec = z.stunTimer > 0 && z.hp <= 60;
      const dmg = isExec ? 999 : this.player.reloadBoost > 0 ? 52 : 38;
      const knock = z.type === 'brute' ? 5.6 : 12.2;
      z.kbX += Math.sin(a) * knock;
      z.kbZ += Math.cos(a) * knock;
      z.stunTimer = Math.max(z.stunTimer, 0.62);
      z.telegraph = 0;
      z.chargeTimer = 0;
      this.damageZombie(z, dmg, a, true, isExec ? 'EXECUTE' : undefined);
    }

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      const d = dist2D(this.player.x, this.player.z, c.x, c.z);
      if (d > reach + 0.65) continue;
      const a = Math.atan2(c.x - this.player.x, c.z - this.player.z);
      if (Math.abs(normAngle(a - this.player.meleeAngle)) <= halfArc) {
        this.damageCrate(i, 50);
        hits++;
      }
    }

    if (hits > 0) {
      this.hitStop = Math.max(this.hitStop, 0.032);
      this.sfx.playHit(true);
    }
  }

  private tryShoot(): void {
    if (this.player.fireCd > 0 || this.player.reloading) return;
    const w = WEAPONS[this.player.weaponIdx];
    const st = this.player.weapons[this.player.weaponIdx];
    const overdrive = this.player.buffs.overdrive > 0;

    if (!overdrive && st.ammo <= 0) {
      if (st.reserve > 0) {
        this.startReload();
      } else {
        this.sfx.playEmpty();
        this.player.fireCd = 0.25;
        this.selectWeapon(0);
        this.addPopup(this.player.x, 2.3, this.player.z, 'NO AMMO', '#94a3b8', 11);
      }
      return;
    }

    if (!overdrive) st.ammo--;
    const rateMult = overdrive ? 2.0 : 1.0;
    this.player.fireCd = 1 / (w.fireRate * rateMult);
    this.player.recoil = 0.22;
    this.player.muzzleFlash = 0.06;

    const fwdX = Math.sin(this.player.angle);
    const fwdZ = Math.cos(this.player.angle);
    const rightX = Math.cos(this.player.angle);
    const rightZ = -Math.sin(this.player.angle);
    const muzzleDist = w.len + 0.48;
    const mx = this.player.x + fwdX * muzzleDist + rightX * 0.16;
    const mz = this.player.z + fwdZ * muzzleDist + rightZ * 0.16;
    const dmgBoost = (this.player.reloadBoost > 0 ? 1.35 : 1.0) * (overdrive ? 1.15 : 1.0);

    for (let i = 0; i < w.pellets; i++) {
      const sp = rand(-w.spread, w.spread) * (this.player.dashTimer > 0 ? 0.8 : 1);
      const a = this.player.angle + sp;
      const mat = new THREE.MeshBasicMaterial({ color: w.color });
      const mesh = new THREE.Mesh(this.bulletGeo, mat);
      mesh.position.set(mx, 1.28, mz);
      mesh.rotation.y = a;
      if (w.id === 'rifle') mesh.scale.set(1.3, 1.3, 1.65);
      else if (w.id === 'shotgun') mesh.scale.set(0.95, 0.95, 0.85);
      this.scene.add(mesh);

      this.bullets.push({
        mesh,
        x: mx,
        z: mz,
        prevX: mx,
        prevZ: mz,
        vx: Math.sin(a) * w.speed,
        vz: Math.cos(a) * w.speed,
        damage: w.damage * dmgBoost,
        knock: w.knock,
        pierce: w.pierce,
        hitSet: new Set(),
        life: w.range / w.speed,
      });
    }

    // Stamp brass casing onto ground decal layer
    const ejX = this.player.x + rightX * rand(0.45, 0.95) - fwdX * rand(0.05, 0.35);
    const ejZ = this.player.z + rightZ * rand(0.45, 0.95) - fwdZ * rand(0.05, 0.35);
    this.textures.stampCasing(ejX, ejZ, rand(0, Math.PI));

    // Muzzle spark burst & light
    this.spawnBurst(mx, 1.28, mz, w.id === 'shotgun' ? 8 : 3, 0xfde68a, 8, 0.16, 0.08);
    this.playerRig.muzzleLight.intensity = w.id === 'shotgun' ? 28 : 16;
    this.addShake(w.shake);
    this.sfx.playShoot(w.id);

    if (!overdrive && st.ammo <= 0 && st.reserve > 0) this.startReload();
    this.pushHud(true);
  }

  private damageZombie(z: ZombieEntity, dmg: number, hitAngle: number, fromMelee = false, forcedTag?: string): void {
    if (z.hp <= 0) return;
    z.hp -= dmg;
    z.hitFlash = 0.12;
    const isAcid = z.type === 'spitter';
    this.spawnBurst(z.x, 1.1, z.z, isAcid ? 6 : 5, isAcid ? 0xa3e635 : 0xdc2626, 5.5, 0.34, 0.12);
    this.textures.stampBlood(z.x, z.z, Math.atan2(Math.cos(hitAngle), Math.sin(hitAngle)), z.type === 'brute' ? 1.3 : 0.85, isAcid);

    if (z.hp <= 0) {
      this.killZombie(z, hitAngle, forcedTag);
    } else if (!fromMelee) {
      this.sfx.playHit(z.type === 'brute');
    }
  }

  private killZombie(z: ZombieEntity, hitAngle: number, forcedTag?: string): void {
    const idx = this.zombies.indexOf(z);
    if (idx !== -1) this.zombies.splice(idx, 1);
    this.scene.remove(z.rig.root);

    this.kills++;
    this.combo++;
    this.comboTimer = 3.2;
    const mult = this.getComboMultiplier();
    if (mult > this.comboMax) this.comboMax = mult;
    if ([4, 9, 15, 24].includes(this.combo)) {
      this.sfx.playCombo(Math.min(5, Math.floor(this.combo / 4)));
    }

    const dbl = this.player.buffs.double > 0 ? 2 : 1;
    const bonus = forcedTag === 'EXECUTE' ? 1.5 : 1;
    const pts = Math.round(z.score * mult * dbl * bonus);
    this.score += pts;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewRecord = true;
      writeStore(BEST_KEY, this.bestScore);
    }

    const isAcid = z.type === 'spitter';
    this.textures.stampBlood(z.x, z.z, Math.atan2(Math.cos(hitAngle), Math.sin(hitAngle)), z.type === 'brute' ? 2.0 : 1.35, isAcid);
    this.spawnBurst(
      z.x,
      1.0,
      z.z,
      z.type === 'brute' ? 22 : 12,
      isAcid ? 0xbef264 : z.type === 'exploder' ? 0xfb923c : 0xdc2626,
      7.5,
      0.46,
      0.16
    );

    if (forcedTag) {
      this.addPopup(z.x, 2.2, z.z, `${forcedTag} +${pts}`, '#fbbf24', 14);
    } else {
      this.addPopup(z.x, 2.0, z.z, `+${pts}`, mult >= 4 ? '#fbbf24' : '#f8fafc', mult >= 4 ? 14 : 12);
    }

    if (z.type === 'brute') {
      this.hitStop = Math.max(this.hitStop, 0.055);
      this.addShake(0.55);
      this.dropLoot(z.x, z.z, true);
    } else if (z.type === 'exploder') {
      this.pendingExplosions.push({ x: z.x, z: z.z, r: 4.5, dmg: 180, delay: 0 });
    } else if (Math.random() < 0.24) {
      this.dropLoot(z.x, z.z, false);
    }

    this.sfx.playKill(z.type);
  }

  private dropLoot(x: number, z: number, guaranteedPowerup: boolean): void {
    let kind: PowerupKind;
    if (!guaranteedPowerup && Math.random() < 0.56) {
      kind = 'ammo';
    } else {
      const r = Math.random();
      if (this.player.hp < 55 && r < 0.36) kind = 'medkit';
      else if (r < 0.24) kind = 'medkit';
      else if (r < 0.46) kind = 'overdrive';
      else if (r < 0.66) kind = 'cryo';
      else if (r < 0.86) kind = 'double';
      else kind = 'flare';
    }
    const mesh = buildPickupMesh(kind, this.textures);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    this.pickups.push({ mesh, kind, x, z, life: 18, bob: rand(0, Math.PI * 2) });
  }

  private damageCrate(idx: number, dmg: number): void {
    const c = this.crates[idx];
    if (!c) return;
    c.hp -= dmg;
    c.flash = 0.12;
    this.spawnBurst(c.x, 0.6, c.z, 5, 0xb45309, 4.5, 0.32, 0.14);
    if (c.hp <= 0) {
      this.scene.remove(c.mesh);
      this.crates.splice(idx, 1);
      this.textures.stampSplinters(c.x, c.z);
      this.spawnBurst(c.x, 0.6, c.z, 14, 0xd97706, 6.8, 0.48, 0.16);
      this.sfx.playHit(true);
      this.dropLoot(c.x, c.z, Math.random() < 0.65);
    }
  }

  private triggerExplosion(x: number, z: number, radius: number, damage: number): void {
    this.sfx.playExplosion();
    this.hitStop = Math.max(this.hitStop, 0.052);
    this.addShake(0.9);
    this.camRoll += (Math.random() - 0.5) * 0.06;
    this.pulseLight(x, 2.2, z, 0xff9a3c, 55, 0.46);
    this.textures.stampScorch(x, z, radius * 0.72);

    this.spawnBurst(x, 0.7, z, 28, 0xfb923c, 11.5, 0.52, 0.26);
    this.spawnBurst(x, 0.9, z, 14, 0xfef08a, 7.5, 0.32, 0.2);
    this.spawnBurst(x, 1.1, z, 16, 0x334155, 4.5, 0.85, 0.34, 2);

    this.spawnShockwave(x, z, radius * 1.18, 0xfbbf24, 0.36);

    const zSnap = this.zombies.slice();
    for (const zm of zSnap) {
      if (zm.hp <= 0) continue;
      const d = dist2D(x, z, zm.x, zm.z);
      if (d <= radius + zm.radius) {
        const a = Math.atan2(zm.x - x, zm.z - z);
        const falloff = 1 - (d / (radius + zm.radius)) * 0.45;
        zm.kbX += Math.sin(a) * 14 * falloff;
        zm.kbZ += Math.cos(a) * 14 * falloff;
        this.damageZombie(zm, damage * falloff, a, false, 'BLAST');
      }
    }

    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      if (dist2D(x, z, b.x, b.z) <= radius) {
        this.scene.remove(b.mesh);
        this.barrels.splice(i, 1);
        this.pendingExplosions.push({ x: b.x, z: b.z, r: 5.2, dmg: 230, delay: 0.09 });
      }
    }

    for (let i = this.crates.length - 1; i >= 0; i--) {
      if (dist2D(x, z, this.crates[i].x, this.crates[i].z) <= radius) {
        this.damageCrate(i, 999);
      }
    }

    if (this.player.invuln <= 0) {
      const d = dist2D(x, z, this.player.x, this.player.z);
      if (d <= radius * 0.72) {
        this.damagePlayer(Math.round(24 * (1 - d / radius)));
      }
    }
  }

  private triggerFlareNuke(): void {
    this.flareFlash = 0.85;
    this.addShake(1.0);
    this.sfx.playExplosion();
    this.hitStop = Math.max(this.hitStop, 0.06);
    this.showBanner('AIRSTRIKE', 'SECTOR CLEARED', 1.7);

    const cx = this.player.x;
    const cz = this.player.z;
    this.spawnShockwave(cx, cz, 22, 0xef4444, 0.6);
    this.pulseLight(cx, 6, cz, 0xfde047, 70, 0.55);

    const zSnap = this.zombies.slice();
    for (const z of zSnap) {
      if (z.hp <= 0) continue;
      if (dist2D(cx, cz, z.x, z.z) <= 21) {
        const a = Math.atan2(z.x - cx, z.z - cz);
        this.damageZombie(z, 999, a, false, 'PURGED');
      }
    }
  }

  private damagePlayer(amount: number): void {
    if (this.player.invuln > 0 || this.phase !== 'PLAYING') return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invuln = 0.65;
    this.player.damageThisWave += amount;
    this.damageFlash = 0.58;
    this.addShake(0.58);
    this.camRoll += (Math.random() - 0.5) * 0.05;
    this.sfx.playPlayerHurt();
    this.addPopup(this.player.x, 2.3, this.player.z, `-${amount}`, '#f87171', 15);
    this.spawnBurst(this.player.x, 1.1, this.player.z, 10, 0xef4444, 5.5, 0.35, 0.14);

    if (this.player.hp <= 0) {
      this.gameOverLock = 0.55;
      this.sfx.playGameOver();
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        this.isNewRecord = true;
        writeStore(BEST_KEY, this.bestScore);
      }
      this.setPhase('GAMEOVER');
    }
    this.pushHud(true);
  }

  private collectPickup(p: PickupEntity): void {
    const cfg = POWERUP_TYPES[p.kind];
    this.sfx.playPickup(p.kind);
    this.pulseLight(p.x, 1.2, p.z, cfg.hex, 16, 0.25);

    if (p.kind === 'medkit') {
      const heal = Math.min(35, this.player.maxHp - this.player.hp);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35);
      this.addPopup(p.x, 1.9, p.z, heal > 0 ? `+${Math.round(heal)} HP` : 'FULL HP', '#34d399', 14);
    } else if (p.kind === 'ammo') {
      for (let i = 1; i < WEAPONS.length; i++) {
        if (this.player.weapons[i].unlocked) {
          const w = WEAPONS[i];
          const add = Math.round(w.mag * (i === 2 ? 1.5 : 2));
          this.player.weapons[i].reserve = Math.min(w.reserveMax, this.player.weapons[i].reserve + add);
        }
      }
      this.addPopup(p.x, 1.9, p.z, '+AMMO', '#e2e8f0', 13);
    } else if (p.kind === 'flare') {
      this.triggerFlareNuke();
    } else {
      this.player.buffs[p.kind] = cfg.duration;
      this.addPopup(p.x, 2.0, p.z, cfg.text, cfg.color, 15);
    }
    this.pushHud(true);
  }

  // ===========================================================================
  // FX HELPERS
  // ===========================================================================
  private addShake(amt: number): void {
    this.camShake = Math.min(1, this.camShake + amt);
  }

  private pulseLight(x: number, y: number, z: number, color: number, intensity: number, life: number): void {
    let slot = this.lightPulses.find((p) => p.life <= 0);
    if (!slot) slot = this.lightPulses[0];
    slot.light.position.set(x, y, z);
    slot.light.color.setHex(color);
    slot.light.intensity = intensity;
    slot.peakIntensity = intensity;
    slot.life = life;
    slot.maxLife = life;
  }

  private spawnShockwave(x: number, z: number, maxR: number, color: number, life: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
    mesh.position.set(x, 0.14, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life, maxLife: life, maxR });
  }

  private addPopup(x: number, y: number, z: number, text: string, color: string, size = 12): void {
    this.popups.push({ x, y, z, vy: 2.1, text, color, size, life: 0.82, maxLife: 0.82 });
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    hex: number,
    speed: number,
    life: number,
    size: number,
    gravity = 16
  ): void {
    _color.setHex(hex);
    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const a = rand(0, Math.PI * 2);
      const s = speed * rand(0.28, 1.12);
      p.vx = Math.cos(a) * s;
      p.vz = Math.sin(a) * s;
      p.vy = rand(1.4, speed * 0.72);
      p.size = size * rand(0.6, 1.35);
      p.life = life * rand(0.55, 1.25);
      p.maxLife = p.life;
      p.gravity = gravity;
      p.r = _color.r;
      p.g = _color.g;
      p.b = _color.b;
      spawned++;
    }
  }

  private showBanner(title: string, sub: string, dur: number): void {
    this.bannerTitle = title;
    this.bannerSub = sub;
    this.bannerTimer = dur;
    this.pushHud(true);
  }

  private getComboMultiplier(): number {
    if (this.combo >= 24) return 12;
    if (this.combo >= 15) return 8;
    if (this.combo >= 9) return 4;
    if (this.combo >= 4) return 2;
    return 1;
  }

  // ===========================================================================
  // MAIN SIMULATION LOOP
  // ===========================================================================
  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.update(dt);
    this.render();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (st === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.time += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.pushHud(true);
    }
    if (this.gameOverLock > 0) this.gameOverLock -= dt;

    // Police cruiser red/blue strobe animation
    const blueOn = Math.floor(this.time * 5.2) % 2 === 0;
    if (this.policeRedMat && this.policeBlueMat) {
      this.policeRedMat.emissiveIntensity = blueOn ? 0.25 : 2.8;
      this.policeBlueMat.emissiveIntensity = blueOn ? 2.8 : 0.25;
      this.policeLight.color.setHex(blueOn ? 0x3b82f6 : 0xef4444);
    }

    // Rain animation around active camera target
    const rainAmt = this.wave >= 5 ? 1 : this.wave >= 3 ? 0.55 : 0.24;
    this.sfx.updateAmbience(this.phase === 'PLAYING', Math.min(1, this.wave / 8), rainAmt, this.player.hp < 30);
    const posArr = this.rainPositions;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const d = this.rainDrops[i];
      d.y -= d.spd * dt;
      d.x -= d.spd * 0.16 * dt;
      if (d.y < 0) {
        d.y = rand(18, 25);
        d.x = this.camX + rand(-26, 26);
        d.z = this.camZ + rand(-20, 20);
      }
      const bi = i * 6;
      posArr[bi] = d.x;
      posArr[bi + 1] = d.y;
      posArr[bi + 2] = d.z;
      posArr[bi + 3] = d.x + 0.18;
      posArr[bi + 4] = d.y + 1.15;
      posArr[bi + 5] = d.z;
    }
    (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.rainLines.material as THREE.LineBasicMaterial).opacity = this.wave >= 5 ? 0.38 : 0.22;

    // Storm lightning + distant thunder
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.2);
    } else if (this.wave >= 5 && this.phase === 'PLAYING' && Math.random() < dt * 0.085) {
      this.lightningFlash = 0.8;
      this.sfx.playThunder();
    }

    // Atmosphere shifts subtly across waves
    this.hemiLight.intensity = 0.92 + this.lightningFlash * 1.4;
    this.moonLight.intensity = 1.35 + this.lightningFlash * 2.2;
    this.fog.density = this.wave >= 5 ? 0.021 : 0.017;

    // Menu live-world orbit camera & wandering infected
    if (this.phase === 'MENU') {
      for (const az of this.attractZombies) {
        az.turnTimer -= dt;
        if (az.turnTimer <= 0) {
          az.angle += rand(-1.3, 1.3);
          az.turnTimer = rand(1.4, 3.8);
        }
        az.x += Math.sin(az.angle) * az.speed * dt;
        az.z += Math.cos(az.angle) * az.speed * dt;
        if (Math.abs(az.x) > 16 || Math.abs(az.z) > 11) {
          az.angle = Math.atan2(-az.x, -az.z);
        }
        az.stride += az.speed * dt * 4.5;
        az.rig.root.position.set(az.x, 0, az.z);
        az.rig.root.rotation.y = az.angle;
        const sw = Math.sin(az.stride) * 0.45;
        az.rig.legL.rotation.x = sw;
        az.rig.legR.rotation.x = -sw;
        az.rig.armL.rotation.x = -0.3 + sw * 0.25;
        az.rig.armR.rotation.x = -0.3 - sw * 0.25;
      }

      const oa = this.time * 0.12;
      this.camera.position.set(Math.sin(oa) * 23, 16.5 + Math.sin(this.time * 0.25) * 1.5, Math.cos(oa) * 23);
      this.camera.lookAt(0, 0.8, 0);
      return;
    }

    if (this.phase !== 'PLAYING') {
      if (this.phase === 'GAMEOVER') {
        const oa = this.time * 0.18;
        this.camera.position.set(
          this.player.x + Math.sin(oa) * 18,
          14.5,
          this.player.z + Math.cos(oa) * 18
        );
        this.camera.lookAt(this.player.x, 0.6, this.player.z);
        this.updateParticles(dt * 0.35);
      }
      return;
    }

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }

    // Decaying timers & flashes
    if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 1.8);
    if (this.flareFlash > 0) this.flareFlash = Math.max(0, this.flareFlash - dt * 1.4);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.player.invuln > 0) this.player.invuln -= dt;
    if (this.player.meleeCd > 0) this.player.meleeCd -= dt;
    if (this.player.meleeAnim > 0) {
      this.player.meleeAnim -= dt;
      const a = Math.max(0, this.player.meleeAnim / 0.22);
      (this.playerRig.meleeArc.material as THREE.MeshBasicMaterial).opacity = a * 0.85;
      if (this.player.meleeAnim <= 0) this.playerRig.meleeArc.visible = false;
    }
    if (this.player.fireCd > 0) this.player.fireCd -= dt;
    if (this.player.recoil > 0) this.player.recoil = Math.max(0, this.player.recoil - dt * 1.3);
    if (this.player.muzzleFlash > 0) {
      this.player.muzzleFlash -= dt;
      this.playerRig.muzzleFlash.visible = this.player.muzzleFlash > 0;
      if (this.player.muzzleFlash <= 0) this.playerRig.muzzleLight.intensity = 0;
    } else {
      this.playerRig.muzzleFlash.visible = false;
      this.playerRig.muzzleLight.intensity *= Math.exp(-24 * dt);
    }

    if (this.player.reloadBoost > 0) this.player.reloadBoost = Math.max(0, this.player.reloadBoost - dt);
    if (this.player.buffs.overdrive > 0) this.player.buffs.overdrive = Math.max(0, this.player.buffs.overdrive - dt);
    if (this.player.buffs.cryo > 0) this.player.buffs.cryo = Math.max(0, this.player.buffs.cryo - dt);
    if (this.player.buffs.double > 0) this.player.buffs.double = Math.max(0, this.player.buffs.double - dt);

    if (this.player.reloading) {
      this.player.reloadTime += dt;
      if (this.player.reloadTime >= this.player.reloadDur) this.finishReload(false);
    }

    // Player Movement
    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.moveStick.id !== null) {
      ix = this.moveStick.dx;
      iz = this.moveStick.dz;
    }
    const im = Math.hypot(ix, iz);
    if (im > 1) {
      ix /= im;
      iz /= im;
    }

    if (this.player.dashTimer > 0) {
      this.player.dashTimer -= dt;
      this.player.vx = this.player.dashDirX * 21;
      this.player.vz = this.player.dashDirZ * 21;
      const aiMesh = new THREE.Mesh(
        this.afterimageGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, depthWrite: false })
      );
      aiMesh.position.set(this.player.x, 0.95, this.player.z);
      this.scene.add(aiMesh);
      this.afterimages.push({ mesh: aiMesh, life: 0.18 });
    } else {
      const maxSpd = this.player.buffs.overdrive > 0 ? 8.8 : 7.6;
      const blend = 1 - Math.exp(-16 * dt);
      this.player.vx = lerp(this.player.vx, ix * maxSpd, blend);
      this.player.vz = lerp(this.player.vz, iz * maxSpd, blend);
      this.player.stamina = Math.min(100, this.player.stamina + 29 * dt);
    }

    this.player.x += this.player.vx * dt;
    this.player.z += this.player.vz * dt;
    this.resolveEntityWorld(this.player);

    // Mouse raycast to aiming plane
    if ((!this.touchMode || this.mouse.down) && this.aimStick.id === null && this.mouse.active) {
      _ndc.x = (this.mouse.x / this.viewW) * 2 - 1;
      _ndc.y = -(this.mouse.y / this.viewH) * 2 + 1;
      _raycaster.setFromCamera(_ndc, this.camera);
      if (_raycaster.ray.intersectPlane(_aimPlane, _vec3)) {
        this.player.angle = Math.atan2(_vec3.x - this.player.x, _vec3.z - this.player.z);
      }
    }

    // Update Player 3D Rig & Stride Animation
    this.playerRig.root.position.set(this.player.x, 0, this.player.z);
    this.playerRig.body.rotation.y = this.player.angle;
    const invBlink = this.player.invuln > 0 && this.player.dashTimer <= 0 && Math.floor(this.time * 18) % 2 === 0;
    this.playerRig.body.visible = !invBlink;

    const spd = Math.hypot(this.player.vx, this.player.vz);
    if (spd > 0.6) {
      this.player.stride += spd * dt * 2.1;
      const sw = Math.sin(this.player.stride) * 0.58;
      this.playerRig.legL.rotation.x = sw;
      this.playerRig.legR.rotation.x = -sw;
      this.playerRig.body.position.y = Math.abs(Math.sin(this.player.stride)) * 0.06;
      this.player.footTimer -= dt;
      if (this.player.footTimer <= 0 && this.player.dashTimer <= 0) {
        this.player.footTimer = 0.25;
        this.spawnBurst(this.player.x, 0.06, this.player.z, 2, 0x94a3b8, 1.2, 0.22, 0.07, 4);
      }
    } else {
      this.playerRig.legL.rotation.x = lerp(this.playerRig.legL.rotation.x, 0, 12 * dt);
      this.playerRig.legR.rotation.x = lerp(this.playerRig.legR.rotation.x, 0, 12 * dt);
      this.playerRig.body.position.y = Math.sin(this.time * 3) * 0.02;
    }
    this.playerRig.weaponPivot.position.z = 0.42 - this.player.recoil;
    this.playerRig.laserLine.visible = !this.player.reloading;
    (this.playerRig.laserLine.material as THREE.LineBasicMaterial).color.setHex(
      this.player.reloadBoost > 0 ? 0xfbbf24 : 0xef4444
    );

    // Firing
    if (this.mouse.down || this.aimStick.firing) this.tryShoot();

    // Update Dash Afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const ai = this.afterimages[i];
      ai.life -= dt;
      if (ai.life <= 0) {
        this.scene.remove(ai.mesh);
        this.afterimages.splice(i, 1);
      } else {
        (ai.mesh.material as THREE.MeshBasicMaterial).opacity = (ai.life / 0.18) * 0.34;
      }
    }

    // Damped Tactical 3D Camera + Aim Look-Ahead + Shake
    const lookAmt = this.touchMode ? 1.8 : 2.8;
    const tCamX = clamp(this.player.x + Math.sin(this.player.angle) * lookAmt, -HALF_W + 7, HALF_W - 7);
    const tCamZ = clamp(this.player.z + Math.cos(this.player.angle) * lookAmt, -HALF_H + 5, HALF_H - 5);
    const cBlend = 1 - Math.exp(-7.5 * dt);
    this.camX = lerp(this.camX, tCamX, cBlend);
    this.camZ = lerp(this.camZ, tCamZ, cBlend);

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 2.8);
      const amt = this.camShake * this.camShake * 0.95;
      this.camShakeX = rand(-amt, amt);
      this.camShakeZ = rand(-amt, amt);
    } else {
      this.camShakeX = 0;
      this.camShakeZ = 0;
    }
    this.camRoll *= Math.exp(-10 * dt);

    const camH = this.camMode === 'CLOSE' ? 12.2 : this.camMode === 'HIGH' ? 27.5 : 20.5;
    const camBack = this.camMode === 'CLOSE' ? 13.5 : this.camMode === 'HIGH' ? 19.5 : 17.5;
    const targetFov = this.camMode === 'CLOSE' ? 46 : 42;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, targetFov, 1 - Math.exp(-8 * dt));
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(this.camX + this.camShakeX, camH, this.camZ + camBack + this.camShakeZ);
    this.camera.lookAt(this.camX + this.camShakeX * 0.4, 0.5, this.camZ + this.camShakeZ * 0.4);
    this.camera.rotation.z += this.camRoll;

    // Follow player with directional moonlight shadow frustum
    this.moonLight.position.set(this.camX + 18, 30, this.camZ + 14);
    this.moonLight.target.position.set(this.camX, 0, this.camZ);
    this.moonLight.target.updateMatrixWorld();

    // Wave Spawning
    if (this.waveBreak > 0) {
      this.waveBreak -= dt;
      if (this.waveBreak <= 0) this.startWave(this.wave + 1);
    } else {
      if (this.spawnQueue.length > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0 && this.zombies.length < 42) {
          this.spawnZombie(this.spawnQueue.shift()!);
          this.spawnTimer = Math.max(0.28, 1.02 - this.wave * 0.065) * rand(0.75, 1.25);
        }
      } else if (this.zombies.length === 0) {
        this.waveBreak = 3.2;
        const cleanBonus = this.player.damageThisWave === 0 ? 500 : 0;
        if (cleanBonus > 0) {
          this.score += cleanBonus;
          this.addPopup(this.player.x, 2.8, this.player.z, 'UNSCATHED +500', '#34d399', 15);
        }
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 15);
        this.showBanner(
          `WAVE ${String(this.wave).padStart(2, '0')} CLEARED`,
          cleanBonus ? 'FLAWLESS +500 · +15 HP' : '+15 HP · BREATHER',
          2.4
        );
        this.sfx.playPickup('medkit');
      }
    }

    // Update Bullets (swept segment-circle check prevents tunneling!)
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.prevX = b.x;
      b.prevZ = b.z;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.life -= dt;
      b.mesh.position.set(b.x, 1.28, b.z);

      if (b.life <= 0 || Math.abs(b.x) > HALF_W - FENCE_PAD || Math.abs(b.z) > HALF_H - FENCE_PAD) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      let hitWall = false;
      for (const o of OBSTACLES) {
        if (pointInRect(b.x, b.z, o, 0)) {
          hitWall = true;
          this.spawnBurst(b.x, 1.15, b.z, 4, 0xfde68a, 5.2, 0.18, 0.08);
          break;
        }
      }
      if (hitWall) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      let hitProp = false;
      for (let j = this.barrels.length - 1; j >= 0; j--) {
        const br = this.barrels[j];
        if (dist2D(b.x, b.z, br.x, br.z) <= br.radius + 0.12) {
          br.hp -= b.damage;
          br.flash = 0.12;
          this.spawnBurst(b.x, 0.9, b.z, 5, 0xfbbf24, 6, 0.22, 0.09);
          if (br.hp <= 0) {
            this.scene.remove(br.mesh);
            this.barrels.splice(j, 1);
            this.pendingExplosions.push({ x: br.x, z: br.z, r: 5.3, dmg: 245, delay: 0 });
          }
          hitProp = true;
          break;
        }
      }
      if (hitProp) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      for (let j = this.crates.length - 1; j >= 0; j--) {
        const c = this.crates[j];
        if (Math.abs(b.x - c.x) <= c.half + 0.1 && Math.abs(b.z - c.z) <= c.half + 0.1) {
          this.damageCrate(j, b.damage);
          hitProp = true;
          break;
        }
      }
      if (hitProp) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      const segX = b.x - b.prevX;
      const segZ = b.z - b.prevZ;
      const segLenSq = segX * segX + segZ * segZ || 1;
      for (let j = this.zombies.length - 1; j >= 0; j--) {
        const z = this.zombies[j];
        if (b.hitSet.has(z)) continue;
        const t = clamp(((z.x - b.prevX) * segX + (z.z - b.prevZ) * segZ) / segLenSq, 0, 1);
        const nx = b.prevX + segX * t;
        const nz = b.prevZ + segZ * t;
        const hr = z.radius + 0.18;
        if (distSq2D(nx, nz, z.x, z.z) <= hr * hr) {
          b.hitSet.add(z);
          const a = Math.atan2(b.vx, b.vz);
          const kMul = z.type === 'brute' ? 0.28 : 1;
          z.kbX += Math.sin(a) * b.knock * kMul;
          z.kbZ += Math.cos(a) * b.knock * kMul;
          this.damageZombie(z, b.damage, a);
          b.pierce--;
          if (b.pierce <= 0) {
            this.scene.remove(b.mesh);
            this.bullets.splice(i, 1);
            break;
          }
        }
      }
    }

    // Update Zombies
    const slowMult = this.player.buffs.cryo > 0 ? 0.35 : 1.0;
    const frozen = this.player.buffs.cryo > 0;
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];
      if (!z || z.hp <= 0) continue;
      if (z.hitFlash > 0) z.hitFlash -= dt;
      if (z.atkCd > 0) z.atkCd -= dt;
      if (z.stunTimer > 0) z.stunTimer -= dt;

      const dx = this.player.x - z.x;
      const dz = this.player.z - z.z;
      const d = Math.hypot(dx, dz) || 1;
      const toPlayerAngle = Math.atan2(dx, dz);

      if (z.stunTimer <= 0) {
        if (z.type === 'spitter') {
          z.angle = toPlayerAngle;
          if (z.telegraph > 0) {
            z.telegraph -= dt;
            z.vx *= 0.85;
            z.vz *= 0.85;
            if (z.telegraph <= 0) {
              const flight = clamp(d / 10.5, 0.45, 0.95);
              const mesh = new THREE.Mesh(
                this.acidGlobGeo,
                new THREE.MeshBasicMaterial({ color: 0xbef264 })
              );
              mesh.position.set(z.x, 1.4, z.z);
              this.scene.add(mesh);
              this.acidGlobs.push({
                mesh,
                sx: z.x,
                sz: z.z,
                tx: this.player.x + this.player.vx * 0.25,
                tz: this.player.z + this.player.vz * 0.25,
                t: 0,
                dur: flight,
              });
              z.spitCd = rand(2.6, 3.8);
            }
          } else {
            z.spitCd -= dt * slowMult;
            if (d < 11 && d > 3.8 && z.spitCd <= 0) {
              z.telegraph = 0.65;
            } else {
              const desired = d < 5.6 ? -0.5 : d > 8.2 ? 1 : 0;
              z.vx = Math.sin(toPlayerAngle) * z.speed * desired * slowMult;
              z.vz = Math.cos(toPlayerAngle) * z.speed * desired * slowMult;
            }
          }
        } else if (z.type === 'brute') {
          if (z.chargeTimer > 0) {
            z.chargeTimer -= dt;
            z.vx = z.chargeDirX * 8.4 * slowMult;
            z.vz = z.chargeDirZ * 8.4 * slowMult;
            if (Math.random() < 0.4) this.spawnBurst(z.x, 0.2, z.z, 1, 0x94a3b8, 2, 0.25, 0.12);
          } else if (z.telegraph > 0) {
            z.telegraph -= dt;
            z.vx *= 0.8;
            z.vz *= 0.8;
            z.angle = toPlayerAngle;
            if (z.telegraph <= 0) {
              z.chargeDirX = Math.sin(toPlayerAngle);
              z.chargeDirZ = Math.cos(toPlayerAngle);
              z.chargeTimer = 0.72;
              z.chargeCd = rand(4.2, 6.2);
              this.addShake(0.2);
            }
          } else {
            z.chargeCd -= dt * slowMult;
            z.angle = toPlayerAngle;
            z.vx = Math.sin(toPlayerAngle) * z.speed * slowMult;
            z.vz = Math.cos(toPlayerAngle) * z.speed * slowMult;
            if (d < 9.2 && d > 3.0 && z.chargeCd <= 0) z.telegraph = 0.55;
          }
        } else {
          z.angle = toPlayerAngle;
          z.vx = Math.sin(toPlayerAngle) * z.speed * slowMult;
          z.vz = Math.cos(toPlayerAngle) * z.speed * slowMult;
          if (z.type === 'exploder' && d < 5.6) {
            z.beepTimer -= dt;
            if (z.beepTimer <= 0) {
              z.beepTimer = clamp(d / 10, 0.12, 0.45);
              this.sfx.playBeep(700 + (1 - d / 5.6) * 520);
            }
            if (d < 1.48) {
              this.killZombie(z, toPlayerAngle);
              continue;
            }
          }
        }
      } else {
        z.vx *= 0.84;
        z.vz *= 0.84;
      }

      // Separation force
      let sepX = 0;
      let sepZ = 0;
      for (let j = 0; j < this.zombies.length; j++) {
        if (i === j) continue;
        const o = this.zombies[j];
        const sdx = z.x - o.x;
        const sdz = z.z - o.z;
        const minSep = z.radius + o.radius + 0.12;
        const sd2 = sdx * sdx + sdz * sdz;
        if (sd2 > 0.0001 && sd2 < minSep * minSep) {
          const sd = Math.sqrt(sd2);
          const push = (minSep - sd) / minSep;
          sepX += (sdx / sd) * push * 4.2;
          sepZ += (sdz / sd) * push * 4.2;
        }
      }

      z.x += (z.vx + z.kbX + sepX) * dt;
      z.z += (z.vz + z.kbZ + sepZ) * dt;
      const kbDecay = Math.pow(0.002, dt);
      z.kbX *= kbDecay;
      z.kbZ *= kbDecay;
      this.resolveZombieWorld(z);

      // Update Zombie 3D Rig
      z.stride += Math.hypot(z.vx, z.vz) * dt * 2.4;
      const sw = Math.sin(z.stride) * 0.55;
      z.rig.root.position.set(z.x, 0, z.z);
      z.rig.body.rotation.y = z.angle;
      z.rig.legL.rotation.x = sw;
      z.rig.legR.rotation.x = -sw;
      z.rig.armL.rotation.x = -0.35 + sw * 0.28;
      z.rig.armR.rotation.x = -0.35 - sw * 0.28;

      if (z.hitFlash > 0) {
        z.rig.skinMat.color.setHex(0xffffff);
        z.rig.shirtMat.color.setHex(0xffffff);
      } else if (frozen) {
        z.rig.skinMat.color.setHex(0x7dd3fc);
        z.rig.shirtMat.color.setHex(0x0284c7);
      } else {
        z.rig.skinMat.color.setHex(z.baseSkin);
        z.rig.shirtMat.color.setHex(z.baseShirt);
      }

      if (z.rig.coreMat && z.type === 'exploder') {
        z.rig.coreMat.emissiveIntensity = 1.0 + Math.sin(this.time * 14) * 0.85;
      }

      if (z.telegraph > 0) {
        z.rig.telegraphRing.visible = true;
        const sc = 1 + Math.sin(this.time * 24) * 0.14;
        z.rig.telegraphRing.scale.setScalar(sc);
      } else {
        z.rig.telegraphRing.visible = false;
      }

      if (z.hp < z.maxHp) {
        z.rig.hpBarBg.visible = true;
        z.rig.hpBarBg.quaternion.copy(this.camera.quaternion);
        const pct = clamp(z.hp / z.maxHp, 0.001, 1);
        z.rig.hpBarFill.scale.x = pct;
        z.rig.hpBarFill.position.x = -(1 - pct) * (z.type === 'brute' ? 0.65 : 0.385);
      } else {
        z.rig.hpBarBg.visible = false;
      }

      // Player contact damage
      if (d <= z.radius + this.player.radius + 0.14 && z.atkCd <= 0 && z.stunTimer <= 0) {
        this.damagePlayer(z.dmg);
        z.atkCd = 0.72;
        z.kbX -= Math.sin(toPlayerAngle) * 4.5;
        z.kbZ -= Math.cos(toPlayerAngle) * 4.5;
      }
    }

    // Queued chain explosions
    for (let i = this.pendingExplosions.length - 1; i >= 0; i--) {
      const pe = this.pendingExplosions[i];
      pe.delay -= dt;
      if (pe.delay <= 0) {
        this.pendingExplosions.splice(i, 1);
        this.triggerExplosion(pe.x, pe.z, pe.r, pe.dmg);
      }
    }

    // Acid Globs
    for (let i = this.acidGlobs.length - 1; i >= 0; i--) {
      const g = this.acidGlobs[i];
      g.t += dt;
      const p = clamp(g.t / g.dur, 0, 1);
      g.mesh.position.set(lerp(g.sx, g.tx, p), 1.0 + Math.sin(p * Math.PI) * 3.2, lerp(g.sz, g.tz, p));
      if (p >= 1) {
        this.scene.remove(g.mesh);
        this.acidGlobs.splice(i, 1);
        const poolMesh = new THREE.Mesh(
          this.acidPoolGeo,
          new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.56, depthWrite: false })
        );
        poolMesh.position.set(g.tx, 0.055, g.tz);
        poolMesh.scale.setScalar(1.42);
        this.scene.add(poolMesh);
        this.acidPools.push({ mesh: poolMesh, x: g.tx, z: g.tz, r: 1.42, life: 4.5, tick: 0 });
        this.textures.stampBlood(g.tx, g.tz, 0, 1.35, true);
        this.spawnBurst(g.tx, 0.25, g.tz, 10, 0xa3e635, 4.5, 0.36, 0.12);
        this.sfx.playKill('spitter');
      }
    }

    // Acid Pools
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      const ap = this.acidPools[i];
      ap.life -= dt;
      ap.tick -= dt;
      if (ap.life <= 0) {
        this.scene.remove(ap.mesh);
        this.acidPools.splice(i, 1);
        continue;
      }
      (ap.mesh.material as THREE.MeshBasicMaterial).opacity = clamp(ap.life / 1.2, 0, 1) * 0.56;
      if (dist2D(this.player.x, this.player.z, ap.x, ap.z) <= ap.r + 0.2 && ap.tick <= 0) {
        this.damagePlayer(7);
        ap.tick = 0.45;
      }
    }

    // Barrels & Crates flash decay
    for (const br of this.barrels) {
      if (br.flash > 0) {
        br.flash -= dt;
        br.mesh.scale.setScalar(1 + br.flash * 0.65);
      } else {
        br.mesh.scale.setScalar(1);
      }
    }
    for (const c of this.crates) {
      if (c.flash > 0) {
        c.flash -= dt;
        c.mesh.scale.setScalar(1 + c.flash * 0.55);
      } else {
        c.mesh.scale.setScalar(1);
      }
    }

    // Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      p.bob += dt * 3.8;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        continue;
      }
      const d = dist2D(this.player.x, this.player.z, p.x, p.z);
      if (d < 2.8 && d > 0.05) {
        p.x += ((this.player.x - p.x) / d) * 6.8 * dt;
        p.z += ((this.player.z - p.z) / d) * 6.8 * dt;
      }
      p.mesh.position.set(p.x, 0, p.z);
      const icon = p.mesh.getObjectByName('icon');
      if (icon) {
        icon.position.y = 0.72 + Math.sin(p.bob) * 0.14;
        icon.rotation.y += dt * 2.2;
      }
      p.mesh.visible = p.life > 4 || Math.floor(this.time * 10) % 2 === 0;
      if (d < this.player.radius + 0.68) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
        this.collectPickup(p);
      }
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      } else {
        const p = 1 - sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(lerp(0.5, sw.maxR, p));
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
      }
    }

    // Light pulses
    for (const lp of this.lightPulses) {
      if (lp.life > 0) {
        lp.life -= dt;
        lp.light.intensity = Math.max(0, (lp.life / lp.maxLife) * lp.peakIntensity);
      } else {
        lp.light.intensity = 0;
      }
    }

    // Popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y += pop.vy * dt;
      pop.vy *= 0.94;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }

    this.updateParticles(dt);

    // Throttled HUD updates (~15Hz keeps React idle!)
    this.hudAccum += dt;
    if (this.hudAccum >= 0.066) {
      this.hudAccum = 0;
      this.pushHud(false);
    }
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.35;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      const s = p.size * (0.25 + 0.75 * (p.life / p.maxLife));
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _color.setRGB(p.r, p.g, p.b));
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private resolveEntityWorld(e: { x: number; z: number; radius: number }): void {
    e.x = clamp(e.x, -HALF_W + FENCE_PAD + e.radius, HALF_W - FENCE_PAD - e.radius);
    e.z = clamp(e.z, -HALF_H + FENCE_PAD + e.radius, HALF_H - FENCE_PAD - e.radius);
    for (const o of OBSTACLES) {
      const r = circleRectResolve(e.x, e.z, e.radius, o);
      if (r) {
        e.x = r.x;
        e.z = r.z;
      }
    }
    for (const b of this.barrels) {
      const dx = e.x - b.x;
      const dz = e.z - b.z;
      const min = e.radius + b.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < min * min) {
        const d = Math.sqrt(d2);
        e.x = b.x + (dx / d) * min;
        e.z = b.z + (dz / d) * min;
      }
    }
  }

  private resolveZombieWorld(z: ZombieEntity): void {
    const inGateX = Math.abs(z.z) < 3.0;
    const inGateZ = Math.abs(z.x) < 3.0;
    if (!inGateX) z.x = clamp(z.x, -HALF_W + FENCE_PAD + z.radius, HALF_W - FENCE_PAD - z.radius);
    else z.x = clamp(z.x, -HALF_W + 0.3, HALF_W - 0.3);
    if (!inGateZ) z.z = clamp(z.z, -HALF_H + FENCE_PAD + z.radius, HALF_H - FENCE_PAD - z.radius);
    else z.z = clamp(z.z, -HALF_H + 0.3, HALF_H - 0.3);

    for (const o of OBSTACLES) {
      const r = circleRectResolve(z.x, z.z, z.radius, o);
      if (r) {
        z.x = r.x;
        z.z = r.z;
      }
    }
  }

  // ===========================================================================
  // RENDERING (3D WEBGL + CRISP 2D OVERLAY)
  // ===========================================================================
  private render(): void {
    this.renderer.render(this.scene, this.camera);

    const g = this.octx;
    const w = this.viewW;
    const h = this.viewH;
    g.clearRect(0, 0, w, h);

    // Subtle damage vignette
    if (this.damageFlash > 0) {
      const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.24, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(185, 28, 28, 0)');
      grad.addColorStop(1, `rgba(185, 28, 28, ${this.damageFlash * 0.62})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }

    // Cryo frost rim
    if (this.player.buffs.cryo > 0 && this.phase === 'PLAYING') {
      const grad = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }

    // Flare whiteout & lightning flash
    if (this.flareFlash > 0) {
      g.fillStyle = `rgba(255, 247, 237, ${this.flareFlash * 0.48})`;
      g.fillRect(0, 0, w, h);
    }
    if (this.lightningFlash > 0) {
      g.fillStyle = `rgba(224, 242, 254, ${this.lightningFlash * 0.22})`;
      g.fillRect(0, 0, w, h);
    }

    // Active Reload Bar projected cleanly above player
    if (this.phase === 'PLAYING' && this.player.reloading) {
      _vec3b.set(this.player.x, 2.35, this.player.z).project(this.camera);
      if (_vec3b.z < 1) {
        const sx = ((_vec3b.x + 1) / 2) * w;
        const sy = ((-_vec3b.y + 1) / 2) * h;
        const bw = 58;
        const bh = 7;
        const p = clamp(this.player.reloadTime / this.player.reloadDur, 0, 1);
        g.fillStyle = 'rgba(12, 16, 21, 0.88)';
        g.fillRect(sx - bw / 2, sy - bh / 2, bw, bh);
        g.fillStyle = 'rgba(245, 158, 11, 0.78)';
        g.fillRect(sx - bw / 2 + bw * 0.42, sy - bh / 2, bw * 0.3, bh);
        g.fillStyle = '#ffffff';
        g.fillRect(sx - bw / 2 + bw * p - 1.5, sy - bh / 2 - 2, 3, bh + 4);
      }
    }

    // Floating 3D-projected popups
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const pop of this.popups) {
      _vec3b.set(pop.x, pop.y, pop.z).project(this.camera);
      if (_vec3b.z > 1) continue;
      const sx = ((_vec3b.x + 1) / 2) * w;
      const sy = ((-_vec3b.y + 1) / 2) * h;
      const alpha = clamp(pop.life / pop.maxLife, 0, 1);
      g.save();
      g.globalAlpha = alpha;
      g.font = `800 ${pop.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      g.strokeStyle = 'rgba(0,0,0,0.9)';
      g.lineWidth = 3.5;
      g.strokeText(pop.text, sx, sy);
      g.fillStyle = pop.color;
      g.fillText(pop.text, sx, sy);
      g.restore();
    }

    // Mobile twin-sticks feedback
    if (this.touchMode && this.phase === 'PLAYING') {
      this.drawStick(this.moveStick, 'rgba(226, 232, 240, 0.45)');
      this.drawStick(this.aimStick, 'rgba(245, 158, 11, 0.65)');
    }
  }

  private drawStick(st: { id: number | null; ox: number; oy: number; cx: number; cy: number }, color: string): void {
    if (st.id === null) return;
    const g = this.octx;
    g.save();
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(st.ox, st.oy, 50, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = color;
    g.beginPath();
    g.arc(st.cx, st.cy, 22, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  private pushHud(force: boolean): void {
    void force;
    const buffs: HudBuff[] = [];
    if (this.player.buffs.overdrive > 0) {
      buffs.push({ id: 'overdrive', label: '2X FIRE', color: '#fbbf24', border: 'rgba(245,158,11,0.5)', time: this.player.buffs.overdrive });
    }
    if (this.player.buffs.cryo > 0) {
      buffs.push({ id: 'cryo', label: 'CRYO', color: '#38bdf8', border: 'rgba(56,189,248,0.5)', time: this.player.buffs.cryo });
    }
    if (this.player.buffs.double > 0) {
      buffs.push({ id: 'double', label: 'x2 PTS', color: '#fde047', border: 'rgba(250,204,21,0.5)', time: this.player.buffs.double });
    }
    if (this.player.reloadBoost > 0) {
      buffs.push({ id: 'hotmag', label: 'HOT MAG', color: '#fb923c', border: 'rgba(251,146,60,0.5)', time: this.player.reloadBoost });
    }

    this.onHudUpdate({
      phase: this.phase,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      stamina: this.player.stamina,
      wave: this.wave,
      remaining: this.spawnQueue.length + this.zombies.length,
      waveBreak: this.waveBreak,
      score: this.score,
      bestScore: this.bestScore,
      isNewRecord: this.isNewRecord,
      kills: this.kills,
      comboMult: this.getComboMultiplier(),
      comboMax: this.comboMax,
      comboTimer: this.comboTimer,
      weaponIdx: this.player.weaponIdx,
      weapons: WEAPONS.map((w, i) => ({
        id: w.id,
        key: w.key,
        name: w.name,
        ammo: this.player.weapons[i].ammo,
        reserve: this.player.weapons[i].reserve,
        unlocked: this.player.weapons[i].unlocked,
        unlockedAtWave: w.unlockedAtWave,
      })),
      buffs,
      muted: this.sfx.muted,
      camMode: this.camMode,
      banner: { title: this.bannerTitle, sub: this.bannerSub, visible: this.bannerTimer > 0 },
      touchMode: this.touchMode,
    });
  }
}
