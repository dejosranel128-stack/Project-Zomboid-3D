import * as THREE from 'three';
import { WORLD_H_PX, WORLD_W_PX } from './types';

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export interface ProceduralTexturePack {
  groundAlbedo: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  outerGroundAlbedo: THREE.CanvasTexture;
  decalCanvas: HTMLCanvasElement;
  decalCtx: CanvasRenderingContext2D;
  decalTexture: THREE.CanvasTexture;
  crateAlbedo: THREE.CanvasTexture;
  crateBump: THREE.CanvasTexture;
  sandbagAlbedo: THREE.CanvasTexture;
  concreteAlbedo: THREE.CanvasTexture;
  barrelAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  softGlow: THREE.CanvasTexture;
  clearDecals: () => void;
  stampBlood: (wx: number, wz: number, angle: number, scale?: number, acid?: boolean) => void;
  stampScorch: (wx: number, wz: number, radiusM: number) => void;
  stampCasing: (wx: number, wz: number, angle: number) => void;
  stampSplinters: (wx: number, wz: number) => void;
  dispose: () => void;
}

const DECAL_W = 1024;
const DECAL_H = Math.round((1024 * WORLD_H_PX) / WORLD_W_PX);

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  const groundW = 1920;
  const groundH = 1280;
  const fencePad = 64;

  // 1. Arena Albedo Canvas
  const gCanvas = document.createElement('canvas');
  gCanvas.width = groundW;
  gCanvas.height = groundH;
  const g = gCanvas.getContext('2d')!;

  // Roughness & Bump Canvas (paired with asphalt vs grass contrast!)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 960;
  rCanvas.height = 640;
  const rg = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = 960;
  bCanvas.height = 640;
  const bg = bCanvas.getContext('2d')!;

  // Base overgrown grass field
  g.fillStyle = '#243025';
  g.fillRect(0, 0, groundW, groundH);
  rg.fillStyle = '#e8e8e8'; // very rough grass
  rg.fillRect(0, 0, 960, 640);
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, 960, 640);

  // Subtle grass variation patches
  for (let i = 0; i < 280; i++) {
    const px = rand(0, groundW);
    const py = rand(0, groundH);
    const pr = rand(32, 125);
    g.fillStyle = Math.random() > 0.45 ? 'rgba(52, 68, 46, 0.36)' : 'rgba(20, 29, 20, 0.38)';
    g.beginPath();
    g.arc(px, py, pr, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 4200; i++) {
    const px = rand(0, groundW);
    const py = rand(0, groundH);
    g.fillStyle = Math.random() > 0.4 ? 'rgba(78, 98, 64, 0.38)' : 'rgba(18, 25, 17, 0.45)';
    g.fillRect(px, py, rand(2, 4.5), rand(2, 4.5));
    bg.fillStyle = Math.random() > 0.5 ? 'rgba(220,220,220,0.22)' : 'rgba(40,40,40,0.22)';
    bg.fillRect(px * 0.5, py * 0.5, 2, 2);
  }

  // Crossroads 2-lane avenues
  const roadW = 240;
  const sideW = 48;
  const hY = groundH / 2 - roadW / 2;
  const vX = groundW / 2 - roadW / 2;

  // Sidewalks
  g.fillStyle = '#4c525b';
  g.fillRect(0, hY - sideW, groundW, roadW + sideW * 2);
  g.fillRect(vX - sideW, 0, roadW + sideW * 2, groundH);

  rg.fillStyle = '#c4c4c4';
  rg.fillRect(0, (hY - sideW) * 0.5, 960, (roadW + sideW * 2) * 0.5);
  rg.fillRect((vX - sideW) * 0.5, 0, (roadW + sideW * 2) * 0.5, 640);

  // Sidewalk tile seams
  g.strokeStyle = 'rgba(20, 24, 28, 0.48)';
  g.lineWidth = 2;
  bg.strokeStyle = 'rgba(25, 25, 25, 0.7)';
  bg.lineWidth = 1.5;
  for (let x = 0; x < groundW; x += 64) {
    g.beginPath();
    g.moveTo(x, hY - sideW);
    g.lineTo(x, hY);
    g.moveTo(x, hY + roadW);
    g.lineTo(x, hY + roadW + sideW);
    g.stroke();
    bg.beginPath();
    bg.moveTo(x * 0.5, (hY - sideW) * 0.5);
    bg.lineTo(x * 0.5, hY * 0.5);
    bg.moveTo(x * 0.5, (hY + roadW) * 0.5);
    bg.lineTo(x * 0.5, (hY + roadW + sideW) * 0.5);
    bg.stroke();
  }
  for (let y = 0; y < groundH; y += 64) {
    g.beginPath();
    g.moveTo(vX - sideW, y);
    g.lineTo(vX, y);
    g.moveTo(vX + roadW, y);
    g.lineTo(vX + roadW + sideW, y);
    g.stroke();
    bg.beginPath();
    bg.moveTo((vX - sideW) * 0.5, y * 0.5);
    bg.lineTo(vX * 0.5, y * 0.5);
    bg.moveTo((vX + roadW) * 0.5, y * 0.5);
    bg.lineTo((vX + roadW + sideW) * 0.5, y * 0.5);
    bg.stroke();
  }

  // Damp asphalt surface (lower roughness so warm lamps & police strobes gleam!)
  g.fillStyle = '#262b33';
  g.fillRect(0, hY, groundW, roadW);
  g.fillRect(vX, 0, roadW, groundH);

  rg.fillStyle = '#7c7c7c';
  rg.fillRect(0, hY * 0.5, 960, roadW * 0.5);
  rg.fillRect(vX * 0.5, 0, roadW * 0.5, 640);

  // Subtle wet rain puddles on asphalt (smooth glossy patches reflecting lights!)
  for (let i = 0; i < 22; i++) {
    const horiz = Math.random() > 0.45;
    const px = horiz ? rand(90, groundW - 90) : rand(vX + 24, vX + roadW - 24);
    const py = horiz ? rand(hY + 24, hY + roadW - 24) : rand(90, groundH - 90);
    const rx = rand(28, 72);
    const ry = rand(18, 46);
    const rGrad = rg.createRadialGradient(px * 0.5, py * 0.5, 2, px * 0.5, py * 0.5, rx * 0.5);
    rGrad.addColorStop(0, 'rgba(30, 30, 30, 0.92)');
    rGrad.addColorStop(1, 'rgba(124, 124, 124, 0)');
    rg.fillStyle = rGrad;
    rg.beginPath();
    rg.ellipse(px * 0.5, py * 0.5, rx * 0.5, ry * 0.5, rand(0, Math.PI), 0, Math.PI * 2);
    rg.fill();

    g.fillStyle = 'rgba(15, 20, 28, 0.28)';
    g.beginPath();
    g.ellipse(px, py, rx, ry, rand(0, Math.PI), 0, Math.PI * 2);
    g.fill();
  }

  // Curbs
  g.strokeStyle = '#68707c';
  g.lineWidth = 4;
  g.strokeRect(-10, hY, groundW + 20, roadW);
  g.strokeRect(vX, -10, roadW, groundH + 20);

  // Asphalt micro-aggregate grain
  for (let i = 0; i < 5200; i++) {
    const horiz = Math.random() > 0.45;
    const px = horiz ? rand(0, groundW) : rand(vX, vX + roadW);
    const py = horiz ? rand(hY, hY + roadW) : rand(0, groundH);
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
    g.fillRect(px, py, 2, 2);
    bg.fillStyle = Math.random() > 0.5 ? 'rgba(210,210,210,0.2)' : 'rgba(40,40,40,0.2)';
    bg.fillRect(px * 0.5, py * 0.5, 1.5, 1.5);
  }

  // Corner parking pads
  g.fillStyle = '#363c46';
  g.fillRect(460, 390, 260, 120);
  g.fillRect(1200, 770, 260, 120);
  g.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  g.lineWidth = 2.5;
  g.strokeRect(460, 390, 260, 120);
  g.strokeRect(1200, 770, 260, 120);

  // Central staging pad
  g.fillStyle = '#2d333d';
  g.fillRect(groundW / 2 - 110, groundH / 2 - 110, 220, 220);
  g.strokeStyle = 'rgba(245, 158, 11, 0.26)';
  g.lineWidth = 3;
  g.strokeRect(groundW / 2 - 102, groundH / 2 - 102, 204, 204);

  // Double yellow lane markings
  const drawDoubleYellow = (x1: number, y1: number, x2: number, y2: number, vertical: boolean) => {
    g.strokeStyle = 'rgba(217, 154, 18, 0.72)';
    g.lineWidth = 4;
    const off = 5.5;
    for (const s of [-1, 1]) {
      g.beginPath();
      if (vertical) {
        g.moveTo(x1 + s * off, y1);
        g.lineTo(x2 + s * off, y2);
      } else {
        g.moveTo(x1, y1 + s * off);
        g.lineTo(x2, y2 + s * off);
      }
      g.stroke();
    }
  };
  drawDoubleYellow(0, groundH / 2, vX - 58, groundH / 2, false);
  drawDoubleYellow(vX + roadW + 58, groundH / 2, groundW, groundH / 2, false);
  drawDoubleYellow(groundW / 2, 0, groundW / 2, hY - 58, true);
  drawDoubleYellow(groundW / 2, hY + roadW + 58, groundW / 2, groundH, true);

  // Crosswalk zebra stripes
  g.fillStyle = 'rgba(226, 232, 240, 0.48)';
  for (let i = 0; i < 6; i++) {
    const off = 22 + i * 36;
    g.fillRect(vX - 44, hY + off, 34, 18);
    g.fillRect(vX + roadW + 10, hY + off, 34, 18);
    g.fillRect(vX + off, hY - 44, 18, 34);
    g.fillRect(vX + off, hY + roadW + 10, 18, 34);
  }

  // Asphalt tar cracks
  g.strokeStyle = 'rgba(10, 12, 16, 0.72)';
  g.lineWidth = 2;
  for (let i = 0; i < 38; i++) {
    let cx = rand(120, groundW - 120);
    let cy = rand(120, groundH - 120);
    g.beginPath();
    g.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += rand(-28, 28);
      cy += rand(-28, 28);
      g.lineTo(cx, cy);
    }
    g.stroke();
  }

  // Storm drains
  const drains = [
    [vX + 10, hY + 10],
    [vX + roadW - 30, hY + 10],
    [vX + 10, hY + roadW - 30],
    [vX + roadW - 30, hY + roadW - 30],
  ];
  for (const [dx, dy] of drains) {
    g.fillStyle = '#0e1116';
    g.fillRect(dx, dy, 20, 20);
    g.strokeStyle = '#47505c';
    g.lineWidth = 1.5;
    for (let k = 4; k < 20; k += 5) {
      g.beginPath();
      g.moveTo(dx + 2, dy + k);
      g.lineTo(dx + 18, dy + k);
      g.stroke();
    }
  }

  // Gate caution hazard stripes
  const halfGW = 108;
  const drawHazard = (x: number, y: number, w: number, h: number) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = '#b45309';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#111827';
    g.lineWidth = 8;
    for (let d = -240; d < 260; d += 22) {
      g.beginPath();
      g.moveTo(x + d, y - 10);
      g.lineTo(x + d + 24, y + h + 10);
      g.stroke();
    }
    g.restore();
  };
  drawHazard(groundW / 2 - halfGW + 4, fencePad - 10, halfGW * 2 - 8, 12);
  drawHazard(groundW / 2 - halfGW + 4, groundH - fencePad - 2, halfGW * 2 - 8, 12);
  drawHazard(fencePad - 10, groundH / 2 - halfGW + 4, 12, halfGW * 2 - 8);
  drawHazard(groundW - fencePad - 2, groundH / 2 - halfGW + 4, 12, halfGW * 2 - 8);

  const groundAlbedo = new THREE.CanvasTexture(gCanvas);
  groundAlbedo.colorSpace = THREE.SRGBColorSpace;
  groundAlbedo.anisotropy = maxAnisotropy;

  const groundRoughness = new THREE.CanvasTexture(rCanvas);
  groundRoughness.anisotropy = maxAnisotropy;

  const groundBump = new THREE.CanvasTexture(bCanvas);
  groundBump.anisotropy = maxAnisotropy;

  // 2. Seamless outer terrain texture (grass & woodland floor extending to fog horizon)
  const ogCanvas = document.createElement('canvas');
  ogCanvas.width = 512;
  ogCanvas.height = 512;
  const og = ogCanvas.getContext('2d')!;
  og.fillStyle = '#1a241b';
  og.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 120; i++) {
    og.fillStyle = Math.random() > 0.5 ? 'rgba(38, 52, 34, 0.35)' : 'rgba(13, 19, 14, 0.4)';
    og.beginPath();
    og.arc(rand(0, 512), rand(0, 512), rand(18, 60), 0, Math.PI * 2);
    og.fill();
  }
  for (let i = 0; i < 1800; i++) {
    og.fillStyle = Math.random() > 0.5 ? 'rgba(56, 74, 48, 0.35)' : 'rgba(12, 16, 12, 0.4)';
    og.fillRect(rand(0, 512), rand(0, 512), 2, 2);
  }
  const outerGroundAlbedo = new THREE.CanvasTexture(ogCanvas);
  outerGroundAlbedo.colorSpace = THREE.SRGBColorSpace;
  outerGroundAlbedo.wrapS = THREE.RepeatWrapping;
  outerGroundAlbedo.wrapT = THREE.RepeatWrapping;
  outerGroundAlbedo.repeat.set(14, 14);
  outerGroundAlbedo.anisotropy = maxAnisotropy;

  // 3. Persistent Dynamic Decal Buffer (blood, scorch craters, casings, wood splinters)
  const decalCanvas = document.createElement('canvas');
  decalCanvas.width = DECAL_W;
  decalCanvas.height = DECAL_H;
  const decalCtx = decalCanvas.getContext('2d')!;
  const decalTexture = new THREE.CanvasTexture(decalCanvas);
  decalTexture.colorSpace = THREE.SRGBColorSpace;
  decalTexture.anisotropy = maxAnisotropy;

  const worldToDecal = (wx: number, wz: number) => ({
    x: ((wx + 30) / 60) * DECAL_W,
    y: ((wz + 20) / 40) * DECAL_H,
  });

  const stampBlood = (wx: number, wz: number, angle: number, scale = 1, acid = false) => {
    const p = worldToDecal(wx, wz);
    const d = decalCtx;
    const base = acid ? 'rgba(101, 163, 13, 0.62)' : 'rgba(120, 14, 16, 0.68)';
    const dark = acid ? 'rgba(54, 83, 20, 0.66)' : 'rgba(58, 8, 12, 0.72)';
    const count = Math.ceil(rand(3, 6) * scale);
    for (let i = 0; i < count; i++) {
      const spread = rand(-0.95, 0.95);
      const off = rand(0, 16 * scale);
      const bx = p.x + Math.cos(angle + spread) * off;
      const by = p.y + Math.sin(angle + spread) * off;
      d.fillStyle = Math.random() > 0.35 ? base : dark;
      d.beginPath();
      d.ellipse(bx, by, rand(2, 6.2) * scale, rand(1.4, 4.2) * scale, angle + spread, 0, Math.PI * 2);
      d.fill();
    }
    decalTexture.needsUpdate = true;
  };

  const stampScorch = (wx: number, wz: number, radiusM: number) => {
    const p = worldToDecal(wx, wz);
    const r = (radiusM / 60) * DECAL_W;
    const grad = decalCtx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
    grad.addColorStop(0, 'rgba(8, 7, 6, 0.92)');
    grad.addColorStop(0.5, 'rgba(28, 19, 13, 0.62)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    decalCtx.fillStyle = grad;
    decalCtx.beginPath();
    decalCtx.arc(p.x, p.y, r, 0, Math.PI * 2);
    decalCtx.fill();
    decalTexture.needsUpdate = true;
  };

  const stampCasing = (wx: number, wz: number, angle: number) => {
    const p = worldToDecal(wx, wz);
    decalCtx.save();
    decalCtx.translate(p.x, p.y);
    decalCtx.rotate(angle);
    decalCtx.fillStyle = 'rgba(225, 186, 86, 0.85)';
    decalCtx.fillRect(-1.8, -0.7, 3.6, 1.4);
    decalCtx.restore();
    decalTexture.needsUpdate = true;
  };

  const stampSplinters = (wx: number, wz: number) => {
    const p = worldToDecal(wx, wz);
    for (let i = 0; i < 6; i++) {
      decalCtx.save();
      decalCtx.translate(p.x + rand(-10, 10), p.y + rand(-10, 10));
      decalCtx.rotate(rand(0, Math.PI));
      decalCtx.fillStyle = Math.random() > 0.4 ? 'rgba(130, 82, 42, 0.72)' : 'rgba(86, 52, 26, 0.76)';
      decalCtx.fillRect(-5, -1.4, rand(6, 11), rand(1.6, 2.8));
      decalCtx.restore();
    }
    decalTexture.needsUpdate = true;
  };

  const clearDecals = () => {
    decalCtx.clearRect(0, 0, DECAL_W, DECAL_H);
    decalTexture.needsUpdate = true;
  };

  // 4. Wood Crate Texture
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cg = cCanvas.getContext('2d')!;
  cg.fillStyle = '#8b5a2e';
  cg.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    cg.fillStyle = y % 64 === 0 ? 'rgba(255,220,180,0.06)' : 'rgba(0,0,0,0.08)';
    cg.fillRect(0, y, 256, 30);
    cg.fillStyle = 'rgba(42, 24, 10, 0.65)';
    cg.fillRect(0, y + 30, 256, 2);
  }
  cg.strokeStyle = '#4e2e13';
  cg.lineWidth = 22;
  cg.strokeRect(11, 11, 234, 234);
  cg.lineWidth = 18;
  cg.beginPath();
  cg.moveTo(22, 22);
  cg.lineTo(234, 234);
  cg.stroke();
  // Nail heads
  cg.fillStyle = '#22262c';
  for (const [nx, ny] of [
    [24, 24],
    [232, 24],
    [24, 232],
    [232, 232],
  ]) {
    cg.beginPath();
    cg.arc(nx, ny, 4, 0, Math.PI * 2);
    cg.fill();
  }
  const crateAlbedo = new THREE.CanvasTexture(cCanvas);
  crateAlbedo.colorSpace = THREE.SRGBColorSpace;
  crateAlbedo.anisotropy = maxAnisotropy;

  const cbCanvas = document.createElement('canvas');
  cbCanvas.width = 128;
  cbCanvas.height = 128;
  const cbg = cbCanvas.getContext('2d')!;
  cbg.fillStyle = '#7a7a7a';
  cbg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 400; i++) {
    cbg.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.16)';
    cbg.fillRect(rand(0, 128), rand(0, 128), rand(8, 28), 1.5);
  }
  const crateBump = new THREE.CanvasTexture(cbCanvas);

  // 5. Sandbag Burlap Weave
  const sbCanvas = document.createElement('canvas');
  sbCanvas.width = 128;
  sbCanvas.height = 128;
  const sbg = sbCanvas.getContext('2d')!;
  sbg.fillStyle = '#927f5e';
  sbg.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 4) {
    sbg.fillStyle = i % 8 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,245,220,0.05)';
    sbg.fillRect(0, i, 128, 2);
    sbg.fillRect(i, 0, 2, 128);
  }
  const sandbagAlbedo = new THREE.CanvasTexture(sbCanvas);
  sandbagAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 6. Concrete Jersey Barrier Texture
  const coCanvas = document.createElement('canvas');
  coCanvas.width = 256;
  coCanvas.height = 128;
  const cog = coCanvas.getContext('2d')!;
  cog.fillStyle = '#6c7785';
  cog.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) {
    cog.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.12)';
    cog.fillRect(rand(0, 256), rand(0, 128), 3, 3);
  }
  // Hazard tips
  cog.fillStyle = '#d97706';
  cog.fillRect(0, 0, 32, 128);
  cog.fillRect(224, 0, 32, 128);
  const concreteAlbedo = new THREE.CanvasTexture(coCanvas);
  concreteAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 7. Fuel Barrel Label Texture
  const brCanvas = document.createElement('canvas');
  brCanvas.width = 256;
  brCanvas.height = 256;
  const brg = brCanvas.getContext('2d')!;
  brg.fillStyle = '#b91c1c';
  brg.fillRect(0, 0, 256, 256);
  brg.fillStyle = '#fbbf24';
  brg.fillRect(0, 96, 256, 62);
  brg.fillStyle = '#111827';
  brg.fillRect(0, 92, 256, 6);
  brg.fillRect(0, 156, 256, 6);
  brg.font = 'bold 34px sans-serif';
  brg.textAlign = 'center';
  brg.textBaseline = 'middle';
  brg.fillText('FLAMMABLE', 128, 128);
  for (let i = 0; i < 300; i++) {
    brg.fillStyle = 'rgba(0,0,0,0.14)';
    brg.fillRect(rand(0, 256), rand(0, 256), rand(2, 6), rand(2, 6));
  }
  const barrelAlbedo = new THREE.CanvasTexture(brCanvas);
  barrelAlbedo.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft Radial Contact Shadow Texture
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csg = csCanvas.getContext('2d')!;
  const csGrad = csg.createRadialGradient(64, 64, 6, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
  csGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  csGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csg.fillStyle = csGrad;
  csg.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);

  // 9. Soft Additive Glow Sprite
  const sgCanvas = document.createElement('canvas');
  sgCanvas.width = 128;
  sgCanvas.height = 128;
  const sgg = sgCanvas.getContext('2d')!;
  const sgGrad = sgg.createRadialGradient(64, 64, 2, 64, 64, 62);
  sgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  sgGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0.42)');
  sgGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  sgg.fillStyle = sgGrad;
  sgg.fillRect(0, 0, 128, 128);
  const softGlow = new THREE.CanvasTexture(sgCanvas);
  softGlow.colorSpace = THREE.SRGBColorSpace;

  const allTextures = [
    groundAlbedo,
    groundRoughness,
    groundBump,
    outerGroundAlbedo,
    decalTexture,
    crateAlbedo,
    crateBump,
    sandbagAlbedo,
    concreteAlbedo,
    barrelAlbedo,
    contactShadow,
    softGlow,
  ];

  return {
    groundAlbedo,
    groundRoughness,
    groundBump,
    outerGroundAlbedo,
    decalCanvas,
    decalCtx,
    decalTexture,
    crateAlbedo,
    crateBump,
    sandbagAlbedo,
    concreteAlbedo,
    barrelAlbedo,
    contactShadow,
    softGlow,
    clearDecals,
    stampBlood,
    stampScorch,
    stampCasing,
    stampSplinters,
    dispose: () => {
      for (const t of allTextures) t.dispose();
    },
  };
}
