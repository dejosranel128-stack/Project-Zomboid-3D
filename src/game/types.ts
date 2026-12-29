export const PX_TO_M = 1 / 32;
export const WORLD_W_PX = 1920;
export const WORLD_H_PX = 1280;
export const WORLD_W = WORLD_W_PX * PX_TO_M; // 60m (-30..30)
export const WORLD_H = WORLD_H_PX * PX_TO_M; // 40m (-20..20)
export const HALF_W = WORLD_W / 2; // 30
export const HALF_H = WORLD_H / 2; // 20
export const FENCE_PAD = 64 * PX_TO_M; // 2.0m

export const BEST_KEY = 'pz_eldejos_best_v1';
export const MUTE_KEY = 'pz_eldejos_mute_v1';

export type GamePhase = 'MENU' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';
export type CameraMode = 'ISO' | 'CLOSE' | 'HIGH';
export type WeaponId = 'pistol' | 'shotgun' | 'smg' | 'rifle';
export type ZombieType = 'walker' | 'sprinter' | 'exploder' | 'spitter' | 'brute';
export type PowerupKind = 'medkit' | 'overdrive' | 'cryo' | 'double' | 'flare' | 'ammo';

export interface WeaponDef {
  id: WeaponId;
  key: string;
  name: string;
  mag: number;
  reserveInit: number;
  reserveMax: number;
  fireRate: number;
  damage: number;
  pellets: number;
  spread: number;
  speed: number; // m/s
  reload: number;
  shake: number;
  knock: number; // m/s impulse
  pierce: number;
  range: number; // m
  len: number; // m
  color: number;
  unlockedAtWave: number;
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'pistol',
    key: '1',
    name: 'M9',
    mag: 15,
    reserveInit: Infinity,
    reserveMax: Infinity,
    fireRate: 5.0,
    damage: 28,
    pellets: 1,
    spread: 0.04,
    speed: 38,
    reload: 0.98,
    shake: 0.14,
    knock: 4.5,
    pierce: 1,
    range: 25,
    len: 0.72,
    color: 0xfef08a,
    unlockedAtWave: 1,
  },
  {
    id: 'shotgun',
    key: '2',
    name: 'M870',
    mag: 6,
    reserveInit: 30,
    reserveMax: 60,
    fireRate: 1.32,
    damage: 23,
    pellets: 7,
    spread: 0.24,
    speed: 34,
    reload: 1.4,
    shake: 0.44,
    knock: 9.2,
    pierce: 1,
    range: 15.5,
    len: 1.02,
    color: 0xfdba74,
    unlockedAtWave: 1,
  },
  {
    id: 'smg',
    key: '3',
    name: 'MP5',
    mag: 32,
    reserveInit: 128,
    reserveMax: 256,
    fireRate: 13.5,
    damage: 19,
    pellets: 1,
    spread: 0.095,
    speed: 36,
    reload: 1.2,
    shake: 0.11,
    knock: 3.1,
    pierce: 1,
    range: 21,
    len: 0.85,
    color: 0xfde047,
    unlockedAtWave: 2,
  },
  {
    id: 'rifle',
    key: '4',
    name: 'M14',
    mag: 12,
    reserveInit: 48,
    reserveMax: 96,
    fireRate: 3.25,
    damage: 66,
    pellets: 1,
    spread: 0.016,
    speed: 52,
    reload: 1.45,
    shake: 0.3,
    knock: 7.0,
    pierce: 3,
    range: 32,
    len: 1.24,
    color: 0xfff7ed,
    unlockedAtWave: 3,
  },
];

export const POWERUP_TYPES: Record<
  PowerupKind,
  { label: string; color: string; hex: number; duration: number; text: string }
> = {
  medkit: { label: '+35 HP', color: '#10b981', hex: 0x10b981, duration: 0, text: 'MEDKIT' },
  overdrive: { label: '2X FIRE', color: '#f59e0b', hex: 0xf59e0b, duration: 8, text: 'OVERDRIVE' },
  cryo: { label: 'SLOW', color: '#38bdf8', hex: 0x38bdf8, duration: 7, text: 'CRYO' },
  double: { label: 'x2 SCORE', color: '#fbbf24', hex: 0xfbbf24, duration: 10, text: 'x2 SCORE' },
  flare: { label: 'AIRSTRIKE', color: '#ef4444', hex: 0xef4444, duration: 0, text: 'FLARE' },
  ammo: { label: '+AMMO', color: '#cbd5e1', hex: 0xcbd5e1, duration: 0, text: 'AMMO' },
};

export const ZOMBIE_CFG: Record<
  ZombieType,
  { hp: number; speed: number; radius: number; dmg: number; score: number; skin: number; scale: number }
> = {
  walker: { hp: 52, speed: 2.5, radius: 0.48, dmg: 12, score: 50, skin: 0x6f8368, scale: 1.0 },
  sprinter: { hp: 36, speed: 5.3, radius: 0.42, dmg: 10, score: 85, skin: 0x825b5b, scale: 0.94 },
  exploder: { hp: 64, speed: 3.25, radius: 0.56, dmg: 28, score: 130, skin: 0x9c5221, scale: 1.12 },
  spitter: { hp: 58, speed: 2.7, radius: 0.48, dmg: 10, score: 120, skin: 0x5c7c40, scale: 1.02 },
  brute: { hp: 295, speed: 2.05, radius: 0.78, dmg: 24, score: 300, skin: 0x5b6351, scale: 1.48 },
};

export interface ObstacleDef {
  x: number; // world center x
  z: number; // world center z
  w: number; // x width
  d: number; // z depth
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  kind: 'car' | 'van' | 'sandbag' | 'barrier';
  color?: number;
  roof?: number;
  dir?: number;
  police?: boolean;
}

function makeObstacle(
  px: number,
  py: number,
  pw: number,
  ph: number,
  kind: ObstacleDef['kind'],
  extra: Partial<ObstacleDef> = {}
): ObstacleDef {
  const minX = px * PX_TO_M - HALF_W;
  const maxX = (px + pw) * PX_TO_M - HALF_W;
  const minZ = py * PX_TO_M - HALF_H;
  const maxZ = (py + ph) * PX_TO_M - HALF_H;
  return {
    x: (minX + maxX) / 2,
    z: (minZ + maxZ) / 2,
    w: maxX - minX,
    d: maxZ - minZ,
    minX,
    maxX,
    minZ,
    maxZ,
    kind,
    ...extra,
  };
}

export const OBSTACLES: ObstacleDef[] = [
  makeObstacle(520, 440, 132, 62, 'car', { color: 0x2c3948, roof: 0x3f5063, dir: 1, police: true }),
  makeObstacle(1265, 745, 148, 68, 'car', { color: 0x6b2f2f, roof: 0x823e3e, dir: -1 }),
  makeObstacle(1090, 310, 66, 142, 'van', { color: 0xc2c8cf, roof: 0xd9dfe5, dir: 1 }),
  makeObstacle(755, 865, 66, 132, 'car', { color: 0x385947, roof: 0x4b735d, dir: -1 }),
  makeObstacle(320, 810, 128, 60, 'car', { color: 0x8c6d39, roof: 0xa68348, dir: 1 }),

  // Sandbag barricades framing central crossroads
  makeObstacle(740, 488, 96, 24, 'sandbag'),
  makeObstacle(1084, 488, 96, 24, 'sandbag'),
  makeObstacle(740, 768, 96, 24, 'sandbag'),
  makeObstacle(1084, 768, 96, 24, 'sandbag'),

  // Concrete Jersey barriers on outer flanks
  makeObstacle(640, 230, 86, 22, 'barrier'),
  makeObstacle(1194, 1028, 86, 22, 'barrier'),
  makeObstacle(1520, 470, 22, 84, 'barrier'),
  makeObstacle(365, 690, 22, 84, 'barrier'),
];

export interface LampDef {
  x: number;
  z: number;
  color: number;
  radius: number;
  hasLight: boolean;
}

export const STREETLAMPS: LampDef[] = [
  { x: 800 * PX_TO_M - HALF_W, z: 472 * PX_TO_M - HALF_H, color: 0xffc978, radius: 13, hasLight: true },
  { x: 1120 * PX_TO_M - HALF_W, z: 472 * PX_TO_M - HALF_H, color: 0xffc978, radius: 13, hasLight: true },
  { x: 800 * PX_TO_M - HALF_W, z: 808 * PX_TO_M - HALF_H, color: 0xffd18c, radius: 13, hasLight: true },
  { x: 1120 * PX_TO_M - HALF_W, z: 808 * PX_TO_M - HALF_H, color: 0xffc978, radius: 13, hasLight: true },
  { x: 390 * PX_TO_M - HALF_W, z: 495 * PX_TO_M - HALF_H, color: 0xf5b971, radius: 10, hasLight: false },
  { x: 1530 * PX_TO_M - HALF_W, z: 785 * PX_TO_M - HALF_H, color: 0xf5b971, radius: 10, hasLight: false },
];

export interface GateDef {
  x: number;
  z: number;
  side: 'N' | 'S' | 'W' | 'E';
  w: number;
}

export const GATES: GateDef[] = [
  { x: 0, z: -HALF_H + 0.6, side: 'N', w: 210 * PX_TO_M },
  { x: 0, z: HALF_H - 0.6, side: 'S', w: 210 * PX_TO_M },
  { x: -HALF_W + 0.6, z: 0, side: 'W', w: 190 * PX_TO_M },
  { x: HALF_W - 0.6, z: 0, side: 'E', w: 190 * PX_TO_M },
];

export interface WeaponHudState {
  id: WeaponId;
  key: string;
  name: string;
  ammo: number;
  reserve: number;
  unlocked: boolean;
  unlockedAtWave: number;
}

export interface HudBuff {
  id: string;
  label: string;
  color: string;
  border: string;
  time: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  hp: number;
  maxHp: number;
  stamina: number;
  wave: number;
  remaining: number;
  waveBreak: number;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  kills: number;
  comboMult: number;
  comboMax: number;
  comboTimer: number;
  weaponIdx: number;
  weapons: WeaponHudState[];
  buffs: HudBuff[];
  muted: boolean;
  camMode: CameraMode;
  banner: { title: string; sub: string; visible: boolean };
  touchMode: boolean;
}

export function readStore(key: string, fallback: string): string {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

export function writeStore(key: string, val: string | number): void {
  try {
    localStorage.setItem(key, String(val));
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function formatScore(n: number): string {
  return Math.floor(n).toString().padStart(6, '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
