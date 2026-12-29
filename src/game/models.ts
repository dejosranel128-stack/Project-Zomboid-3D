import * as THREE from 'three';
import { ObstacleDef, POWERUP_TYPES, PowerupKind, WEAPONS, WeaponId, ZOMBIE_CFG, ZombieType } from './types';
import { ProceduralTexturePack } from './textures';

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  weaponPivot: THREE.Group;
  weaponMeshes: Record<WeaponId, THREE.Group>;
  muzzleFlash: THREE.Group;
  muzzleLight: THREE.PointLight;
  flashlight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  beamCone: THREE.Mesh;
  laserLine: THREE.Line;
  meleeArc: THREE.Mesh;
  capMat: THREE.MeshStandardMaterial;
  jacketMat: THREE.MeshStandardMaterial;
}

export interface ZombieRig {
  root: THREE.Group;
  body: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  skinMat: THREE.MeshStandardMaterial;
  shirtMat: THREE.MeshStandardMaterial;
  coreMat?: THREE.MeshStandardMaterial;
  telegraphRing: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
}

const SHADOW_GEO = new THREE.PlaneGeometry(1, 1);

function makeContactShadow(tex: THREE.CanvasTexture, w: number, d: number, opacity = 0.52): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity,
  });
  const m = new THREE.Mesh(SHADOW_GEO, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.04;
  m.scale.set(w, d, 1);
  return m;
}

export function buildPlayerRig(textures: ProceduralTexturePack, castShadow: boolean): PlayerRig {
  const root = new THREE.Group();
  root.add(makeContactShadow(textures.contactShadow, 1.55, 1.55, 0.55));

  const body = new THREE.Group();
  root.add(body);

  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e1d1c, roughness: 0.9, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.85, metalness: 0.02 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x36495c, roughness: 0.62, metalness: 0.08 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x242c33, roughness: 0.48, metalness: 0.25 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe0b088, roughness: 0.72, metalness: 0.0 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x4b5842, roughness: 0.9, metalness: 0.02 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x293026, roughness: 0.75, metalness: 0.1 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78, metalness: 0.05 });
  const brimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.18 });
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.28, metalness: 0.88 });
  const gunTrim = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.34, metalness: 0.82 });
  const woodStock = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.78, metalness: 0.05 });

  // Legs (pivot near hip for stride animation)
  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.26);
  legGeo.translate(0, -0.36, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.16, 0.74, 0);
  const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.34), bootMat);
  bootL.position.set(0, -0.66, 0.04);
  legL.add(bootL);
  legL.castShadow = castShadow;
  body.add(legL);

  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0.16, 0.74, 0);
  const bootR = bootL.clone();
  legR.add(bootR);
  legR.castShadow = castShadow;
  body.add(legR);

  // Torso jacket + tactical rig
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.76, 0.38), jacketMat);
  torso.position.set(0, 1.12, 0);
  torso.castShadow = castShadow;
  torso.receiveShadow = true;
  body.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.44), vestMat);
  vest.position.set(0, 1.14, 0);
  body.add(vest);

  // Backpack with rolled sleeping mat
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.28), packMat);
  pack.position.set(0, 1.16, -0.32);
  pack.castShadow = castShadow;
  body.add(pack);

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 10), strapMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 1.52, -0.33);
  body.add(bedroll);

  // Head + tactical cap + brim + glowing visor rim
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
  head.position.set(0, 1.72, 0.02);
  head.castShadow = castShadow;
  body.add(head);

  const capDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    capMat
  );
  capDome.position.set(0, 1.74, 0.01);
  body.add(capDome);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.22), brimMat);
  brim.position.set(0, 1.75, 0.24);
  body.add(brim);

  // Arms aiming forward (+Z is player forward!)
  const armGeo = new THREE.BoxGeometry(0.18, 0.18, 0.56);
  armGeo.translate(0, 0, 0.24);
  const armL = new THREE.Mesh(armGeo, jacketMat);
  armL.position.set(-0.38, 1.32, 0.04);
  armL.rotation.y = 0.28;
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), skinMat);
  handL.position.set(0, 0, 0.52);
  armL.add(handL);
  body.add(armL);

  const armR = new THREE.Mesh(armGeo, jacketMat);
  armR.position.set(0.36, 1.32, 0.04);
  armR.rotation.y = -0.14;
  const handR = handL.clone();
  armR.add(handR);
  body.add(armR);

  // Weapon pivot & 4 composite 3D firearms
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.16, 1.28, 0.42);
  body.add(weaponPivot);

  const weaponMeshes: Record<WeaponId, THREE.Group> = {
    pistol: new THREE.Group(),
    shotgun: new THREE.Group(),
    smg: new THREE.Group(),
    rifle: new THREE.Group(),
  };

  // M9 Pistol
  {
    const g = weaponMeshes.pistol;
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.46), gunMetal);
    slide.position.set(0, 0.04, 0.2);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.11), vestMat);
    grip.position.set(0, -0.07, 0.03);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 8), gunTrim);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, 0.46);
    g.add(slide, grip, barrel);
  }
  // M870 Shotgun
  {
    const g = weaponMeshes.shotgun;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.34), woodStock);
    stock.position.set(0, 0.0, -0.04);
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.36), gunMetal);
    rec.position.set(0, 0.04, 0.26);
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.62, 10), gunMetal);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.07, 0.62);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.48, 8), gunTrim);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.01, 0.56);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.24), woodStock);
    pump.position.set(0, 0.01, 0.54);
    g.add(stock, rec, bbl, tube, pump);
  }
  // MP5 SMG
  {
    const g = weaponMeshes.smg;
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.54), gunMetal);
    rec.position.set(0, 0.04, 0.22);
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.32, 8), gunTrim);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.05, 0.6);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.1), vestMat);
    mag.rotation.x = 0.22;
    mag.position.set(0, -0.1, 0.34);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.28), gunTrim);
    stock.position.set(0, 0.04, -0.12);
    g.add(rec, bbl, mag, stock);
  }
  // M14 DMR
  {
    const g = weaponMeshes.rifle;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.13, 0.62), woodStock);
    stock.position.set(0, 0.02, 0.18);
    const rec = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.42), gunMetal);
    rec.position.set(0, 0.07, 0.32);
    const bbl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.68, 10), gunMetal);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.07, 0.8);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.32, 10), gunTrim);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.18, 0.32);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.12), vestMat);
    mag.position.set(0, -0.08, 0.34);
    g.add(stock, rec, bbl, scope, mag);
  }

  (Object.keys(weaponMeshes) as WeaponId[]).forEach((id) => {
    weaponMeshes[id].visible = id === 'pistol';
    weaponPivot.add(weaponMeshes[id]);
  });

  // Muzzle flash star + light
  const muzzleFlash = new THREE.Group();
  muzzleFlash.visible = false;
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mf1 = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 6), flashMat);
  mf1.rotation.x = Math.PI / 2;
  mf1.position.z = 0.22;
  const mf2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), flashMat);
  muzzleFlash.add(mf1, mf2);
  weaponPivot.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffcf78, 0, 12, 1.8);
  muzzleLight.position.set(0, 0.1, 0.95);
  weaponPivot.add(muzzleLight);

  // Tactical shoulder flashlight + volumetric cone + laser sight
  const flashlight = new THREE.SpotLight(0xfff1d0, 26, 28, Math.PI / 5.2, 0.55, 1.35);
  flashlight.position.set(-0.22, 1.42, 0.32);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0, 0.2, 12);
  body.add(flashlight, flashlightTarget);
  flashlight.target = flashlightTarget;

  const beamGeo = new THREE.ConeGeometry(4.2, 14, 24, 1, true);
  beamGeo.translate(0, -7, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe8b8,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beamCone = new THREE.Mesh(beamGeo, beamMat);
  beamCone.position.set(-0.18, 1.32, 0.36);
  beamCone.rotation.x = 0.06;
  body.add(beamCone);

  const laserPts = [new THREE.Vector3(0.16, 1.28, 0.8), new THREE.Vector3(0.16, 1.18, 6.2)];
  const laserGeo = new THREE.BufferGeometry().setFromPoints(laserPts);
  const laserMat = new THREE.LineBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.36,
  });
  const laserLine = new THREE.Line(laserGeo, laserMat);
  body.add(laserLine);

  // Melee cleave arc mesh (centered along +Z forward)
  const arcGeo = new THREE.RingGeometry(1.15, 2.25, 24, 1, -1.0, 2.0);
  arcGeo.rotateX(-Math.PI / 2);
  arcGeo.rotateY(-Math.PI / 2);
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const meleeArc = new THREE.Mesh(arcGeo, arcMat);
  meleeArc.position.y = 1.05;
  meleeArc.visible = false;
  root.add(meleeArc);

  return {
    root,
    body,
    legL,
    legR,
    armL,
    armR,
    weaponPivot,
    weaponMeshes,
    muzzleFlash,
    muzzleLight,
    flashlight,
    flashlightTarget,
    beamCone,
    laserLine,
    meleeArc,
    capMat,
    jacketMat,
  };
}

export function updatePlayerWeaponMesh(rig: PlayerRig, id: WeaponId): void {
  const def = WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
  (Object.keys(rig.weaponMeshes) as WeaponId[]).forEach((k) => {
    rig.weaponMeshes[k].visible = k === id;
  });
  rig.muzzleFlash.position.set(0, 0.06, def.len + 0.16);
}

const ZOMBIE_SHIRTS = [0x6b2d2d, 0x2b476b, 0x4d5d40, 0x5a5248, 0x7d5c30, 0x3d4047];

export function buildZombieRig(
  type: ZombieType,
  textures: ProceduralTexturePack,
  castShadow: boolean
): ZombieRig {
  const cfg = ZOMBIE_CFG[type];
  const s = cfg.scale;
  const root = new THREE.Group();
  root.add(makeContactShadow(textures.contactShadow, 1.35 * s, 1.35 * s, 0.5));

  const body = new THREE.Group();
  body.scale.setScalar(s);
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skin,
    roughness: 0.82,
    metalness: 0.02,
  });
  const shirtColor =
    type === 'brute'
      ? 0xb45309
      : type === 'spitter'
        ? 0x3f6212
        : type === 'exploder'
          ? 0x7c2d12
          : ZOMBIE_SHIRTS[Math.floor(Math.random() * ZOMBIE_SHIRTS.length)];
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: 0.9,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x272a30, roughness: 0.92, metalness: 0.0 });

  // Legs
  const legGeo = new THREE.BoxGeometry(0.22, 0.68, 0.22);
  legGeo.translate(0, -0.34, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.15, 0.68, 0);
  legL.castShadow = castShadow;
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0.15, 0.68, 0);
  legR.castShadow = castShadow;
  body.add(legL, legR);

  // Torso (slightly hunched forward)
  const torsoW = type === 'brute' ? 0.82 : type === 'exploder' ? 0.72 : type === 'sprinter' ? 0.52 : 0.62;
  const torsoD = type === 'exploder' ? 0.54 : type === 'brute' ? 0.48 : 0.34;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.72, torsoD), shirtMat);
  torso.position.set(0, 1.06, 0.04);
  torso.rotation.x = type === 'sprinter' ? 0.35 : 0.16;
  torso.castShadow = castShadow;
  body.add(torso);

  // Archetype secondary/accent silhouettes
  let coreMat: THREE.MeshStandardMaterial | undefined;
  if (type === 'exploder') {
    coreMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      roughness: 0.28,
      metalness: 0.1,
    });
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), coreMat);
    sac.position.set(0, 1.08, 0.18);
    body.add(sac);
    const vestStrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.12, 0.58),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 })
    );
    vestStrap.position.set(0, 1.24, 0.06);
    body.add(vestStrap);
  } else if (type === 'spitter') {
    coreMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    });
    const sacL = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), coreMat);
    sacL.position.set(-0.28, 1.44, -0.02);
    const sacR = sacL.clone();
    sacR.position.x = 0.28;
    body.add(sacL, sacR);
  }

  // Arms reaching forward
  const armLen = type === 'brute' ? 0.72 : type === 'sprinter' ? 0.68 : 0.62;
  const armThick = type === 'brute' ? 0.22 : 0.16;
  const armGeo = new THREE.BoxGeometry(armThick, armThick, armLen);
  armGeo.translate(0, 0, armLen * 0.42);
  const armL = new THREE.Mesh(armGeo, skinMat);
  armL.position.set(-torsoW * 0.56, 1.28, 0.08);
  const armR = new THREE.Mesh(armGeo, skinMat);
  armR.position.set(torsoW * 0.56, 1.28, 0.08);
  body.add(armL, armR);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), skinMat);
  head.position.set(0, 1.62, type === 'sprinter' ? 0.22 : 0.12);
  head.castShadow = castShadow;
  body.add(head);

  if (type === 'brute') {
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.22 });
    const hat = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hatMat
    );
    hat.position.set(0, 1.66, 0.12);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 12), hatMat);
    brim.position.set(0, 1.64, 0.14);
    body.add(hat, brim);
  }

  // Glowing infected eyes (high readability in dark!)
  const eyeColor =
    type === 'sprinter'
      ? 0xef4444
      : type === 'spitter'
        ? 0xd9f99d
        : type === 'exploder'
          ? 0xfef08a
          : type === 'brute'
            ? 0xfbbf24
            : 0xf87171;
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });
  const eyeGeo = new THREE.SphereGeometry(0.042, 6, 6);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.08, 1.63, type === 'sprinter' ? 0.42 : 0.31);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.08, 1.63, type === 'sprinter' ? 0.42 : 0.31);
  body.add(eyeL, eyeR);

  // Telegraph ring for Brute charge & Spitter acid lob
  const teleGeo = new THREE.RingGeometry(0.65 * s, 0.9 * s, 24);
  teleGeo.rotateX(-Math.PI / 2);
  const teleMat = new THREE.MeshBasicMaterial({
    color: type === 'spitter' ? 0xa3e635 : 0xef4444,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphRing = new THREE.Mesh(teleGeo, teleMat);
  telegraphRing.position.y = 0.08;
  telegraphRing.visible = false;
  root.add(telegraphRing);

  // Floating micro HP bar above damaged zombies
  const barW = type === 'brute' ? 1.35 : 0.82;
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, 0.11),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
  );
  hpBarBg.position.y = 2.15 * s;
  hpBarBg.visible = false;
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(barW - 0.05, 0.07),
    new THREE.MeshBasicMaterial({ color: type === 'brute' ? 0xf59e0b : 0xef4444, side: THREE.DoubleSide })
  );
  hpBarFill.position.z = 0.01;
  hpBarBg.add(hpBarFill);
  root.add(hpBarBg);

  return {
    root,
    body,
    armL,
    armR,
    legL,
    legR,
    skinMat,
    shirtMat,
    coreMat,
    telegraphRing,
    hpBarBg,
    hpBarFill,
  };
}

export function buildObstacleMesh(
  o: ObstacleDef,
  textures: ProceduralTexturePack,
  castShadow: boolean
): { group: THREE.Group; policeRed?: THREE.MeshStandardMaterial; policeBlue?: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.position.set(o.x, 0, o.z);
  group.add(makeContactShadow(textures.contactShadow, o.w * 1.18, o.d * 1.24, 0.56));

  if (o.kind === 'car' || o.kind === 'van') {
    const horiz = o.w > o.d;
    const len = horiz ? o.w : o.d;
    const wid = horiz ? o.d : o.w;
    const bodyH = o.kind === 'van' ? 1.55 : 0.78;
    const cabH = o.kind === 'van' ? 0.55 : 0.62;

    const carGroup = new THREE.Group();
    if (!horiz) carGroup.rotation.y = Math.PI / 2;
    group.add(carGroup);

    const paintMat = new THREE.MeshPhysicalMaterial({
      color: o.color ?? 0x4b5563,
      roughness: 0.36,
      metalness: 0.48,
      clearcoat: 0.65,
      clearcoatRoughness: 0.25,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: o.police ? 0xdbe2ea : (o.roof ?? 0x64748b),
      roughness: 0.42,
      metalness: 0.38,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f1924,
      roughness: 0.12,
      metalness: 0.85,
    });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.94, metalness: 0.05 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.9 });
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.55, metalness: 0.65 });

    // Lower chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(len, bodyH, wid), paintMat);
    chassis.position.y = 0.28 + bodyH / 2;
    chassis.castShadow = castShadow;
    chassis.receiveShadow = true;
    carGroup.add(chassis);

    // Cabin / greenhouse
    const cabLen = o.kind === 'van' ? len * 0.86 : len * 0.54;
    const cabOffset = o.kind === 'van' ? -0.1 * (o.dir ?? 1) : -0.12 * (o.dir ?? 1);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(cabLen, cabH, wid * 0.88), glassMat);
    cabin.position.set(cabOffset, 0.28 + bodyH + cabH / 2, 0);
    cabin.castShadow = castShadow;
    carGroup.add(cabin);

    // Roof cap
    const roof = new THREE.Mesh(new THREE.BoxGeometry(cabLen * 0.92, 0.12, wid * 0.84), roofMat);
    roof.position.set(cabOffset, 0.28 + bodyH + cabH + 0.04, 0);
    carGroup.add(roof);

    // Bumpers
    const bGeo = new THREE.BoxGeometry(0.18, 0.24, wid * 1.02);
    const bf = new THREE.Mesh(bGeo, bumperMat);
    bf.position.set(len / 2 + 0.04, 0.34, 0);
    const bb = bf.clone();
    bb.position.x = -len / 2 - 0.04;
    carGroup.add(bf, bb);

    // Wheels + rims
    const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
    wGeo.rotateX(Math.PI / 2);
    const rGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.28, 10);
    rGeo.rotateX(Math.PI / 2);
    for (const wx of [-len * 0.32, len * 0.32]) {
      for (const wz of [-wid * 0.48, wid * 0.48]) {
        const wheel = new THREE.Mesh(wGeo, tireMat);
        wheel.position.set(wx, 0.36, wz);
        const rim = new THREE.Mesh(rGeo, rimMat);
        wheel.add(rim);
        carGroup.add(wheel);
      }
    }

    // Headlight & taillight lenses
    const hx = (o.dir ?? 1) > 0 ? len / 2 + 0.01 : -len / 2 - 0.01;
    const tx = -hx;
    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const tlMat = new THREE.MeshBasicMaterial({ color: 0x991b1b });
    for (const hz of [-wid * 0.32, wid * 0.32]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.3), hlMat);
      hl.position.set(hx, 0.62, hz);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.26), tlMat);
      tl.position.set(tx, 0.62, hz);
      carGroup.add(hl, tl);
    }

    // Police lightbar
    if (o.police) {
      const barBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, wid * 0.68), bumperMat);
      barBase.position.set(cabOffset, 0.28 + bodyH + cabH + 0.14, 0);
      const policeRed = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      });
      const policeBlue = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.3,
        roughness: 0.2,
      });
      const redBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, wid * 0.28), policeRed);
      redBox.position.set(cabOffset, 0.28 + bodyH + cabH + 0.22, -wid * 0.17);
      const blueBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, wid * 0.28), policeBlue);
      blueBox.position.set(cabOffset, 0.28 + bodyH + cabH + 0.22, wid * 0.17);
      carGroup.add(barBase, redBox, blueBox);
      return { group, policeRed, policeBlue };
    }
    return { group };
  }

  if (o.kind === 'sandbag') {
    const mat = new THREE.MeshStandardMaterial({
      map: textures.sandbagAlbedo,
      roughness: 0.94,
      metalness: 0.0,
    });
    const bagCount = 4;
    const step = o.w / bagCount;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < bagCount; i++) {
        const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, step * 0.45, 5, 10), mat);
        bag.rotation.z = Math.PI / 2;
        bag.scale.set(0.85, 1.0, 1.25);
        bag.position.set(-o.w / 2 + step * (i + 0.5) + (row === 1 ? 0.08 : 0), 0.2 + row * 0.32, (row % 2 === 0 ? -0.05 : 0.05));
        bag.castShadow = castShadow;
        bag.receiveShadow = true;
        group.add(bag);
      }
    }
    return { group };
  }

  // Concrete Jersey barrier
  const horiz = o.w > o.d;
  const len = horiz ? o.w : o.d;
  const wid = horiz ? o.d : o.w;
  const shape = new THREE.Shape();
  shape.moveTo(-wid * 0.5, 0);
  shape.lineTo(wid * 0.5, 0);
  shape.lineTo(wid * 0.42, 0.32);
  shape.lineTo(wid * 0.22, 0.96);
  shape.lineTo(-wid * 0.22, 0.96);
  shape.lineTo(-wid * 0.42, 0.32);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 });
  extrude.translate(0, 0, -len / 2);
  if (horiz) extrude.rotateY(Math.PI / 2);

  const concMat = new THREE.MeshStandardMaterial({
    map: textures.concreteAlbedo,
    roughness: 0.88,
    metalness: 0.05,
  });
  const barrier = new THREE.Mesh(extrude, concMat);
  barrier.castShadow = castShadow;
  barrier.receiveShadow = true;
  group.add(barrier);
  return { group };
}

export function buildBarrelMesh(textures: ProceduralTexturePack, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  g.add(makeContactShadow(textures.contactShadow, 1.35, 1.35, 0.52));

  const bodyMat = new THREE.MeshStandardMaterial({
    map: textures.barrelAlbedo,
    roughness: 0.48,
    metalness: 0.62,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.85 });

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.18, 16), bodyMat);
  drum.position.y = 0.59;
  drum.castShadow = castShadow;
  drum.receiveShadow = true;
  g.add(drum);

  for (const ry of [0.06, 0.38, 0.82, 1.14]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.025, 6, 18), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = ry;
    g.add(rim);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), rimMat);
  cap.position.set(0.18, 1.2, -0.1);
  g.add(cap);
  return g;
}

export function buildCrateMesh(textures: ProceduralTexturePack, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  g.add(makeContactShadow(textures.contactShadow, 1.45, 1.45, 0.5));

  const mat = new THREE.MeshStandardMaterial({
    map: textures.crateAlbedo,
    bumpMap: textures.crateBump,
    bumpScale: 0.04,
    roughness: 0.85,
    metalness: 0.04,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.92, 0.96), mat);
  box.position.y = 0.46;
  box.castShadow = castShadow;
  box.receiveShadow = true;
  g.add(box);
  return g;
}

export function buildPickupMesh(kind: PowerupKind, textures: ProceduralTexturePack): THREE.Group {
  const cfg = POWERUP_TYPES[kind];
  const g = new THREE.Group();

  const ringGeo = new THREE.RingGeometry(0.46, 0.62, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: cfg.hex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.06;
  g.add(ring);

  const glowSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softGlow,
      color: cfg.hex,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glowSprite.scale.set(1.6, 1.6, 1);
  glowSprite.position.y = 0.65;
  g.add(glowSprite);

  const icon = new THREE.Group();
  icon.name = 'icon';
  icon.position.y = 0.68;
  g.add(icon);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: cfg.hex,
    emissive: cfg.hex,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.4,
  });

  if (kind === 'medkit') {
    const caseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.46, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.1 })
    );
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.28), primaryMat);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.28), primaryMat);
    icon.add(caseMesh, c1, c2);
  } else if (kind === 'ammo') {
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 0.42, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.5, metalness: 0.6 })
    );
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.46), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.4 }));
    icon.add(crate, band);
  } else if (kind === 'cryo') {
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), primaryMat);
    crystal.scale.set(0.85, 1.3, 0.85);
    icon.add(crystal);
  } else if (kind === 'flare') {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 12), primaryMat);
    cyl.rotation.z = 0.45;
    icon.add(cyl);
  } else if (kind === 'overdrive') {
    const bolt = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), primaryMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 18), primaryMat);
    icon.add(bolt, halo);
  } else {
    // double score coin
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 18), primaryMat);
    coin.rotation.x = Math.PI / 2;
    icon.add(coin);
  }

  return g;
}

export function buildStreetlampMesh(color: number, radius: number, hasLight: boolean, castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.42, metalness: 0.78 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.45, 8), poleMat);
  base.position.y = 0.22;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.9, 8), poleMat);
  pole.position.y = 2.65;
  pole.castShadow = castShadow;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.12), poleMat);
  arm.position.set(0.42, 5.05, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 0.32), poleMat);
  head.position.set(0.84, 4.98, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.08, 0.22),
    new THREE.MeshBasicMaterial({ color })
  );
  bulb.position.set(0.84, 4.91, 0);

  // Volumetric cone under lamp
  const coneGeo = new THREE.ConeGeometry(3.8, 5.0, 20, 1, true);
  coneGeo.translate(0, -2.5, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.07,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.set(0.84, 4.9, 0);

  g.add(base, pole, arm, head, bulb, cone);

  if (hasLight) {
    const pt = new THREE.PointLight(color, 18, radius * 1.4, 1.35);
    pt.position.set(0.84, 4.65, 0);
    g.add(pt);
  }
  return g;
}

export function buildPerimeterAndHorizon(scene: THREE.Scene, halfW: number, halfH: number, fencePad: number): void {
  const postMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.78 });
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.55,
    metalness: 0.65,
    transparent: true,
    opacity: 0.38,
    side: THREE.DoubleSide,
  });

  const fenceX = halfW - fencePad + 0.35;
  const fenceZ = halfH - fencePad + 0.35;
  const gateHalf = 3.45;

  const postPositions: [number, number][] = [];
  const addRailSegment = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    // Translucent mesh panel
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.2), wireMat);
    panel.position.set((x1 + x2) / 2, 1.15, (z1 + z2) / 2);
    panel.rotation.y = angle + Math.PI / 2;
    scene.add(panel);

    // Top & bottom rails
    const railGeo = new THREE.BoxGeometry(0.1, 0.1, len);
    const topRail = new THREE.Mesh(railGeo, postMat);
    topRail.position.set((x1 + x2) / 2, 2.25, (z1 + z2) / 2);
    topRail.rotation.y = angle;
    const midRail = new THREE.Mesh(railGeo, postMat);
    midRail.position.set((x1 + x2) / 2, 1.15, (z1 + z2) / 2);
    midRail.rotation.y = angle;
    scene.add(topRail, midRail);

    const steps = Math.max(2, Math.round(len / 4));
    for (let i = 0; i <= steps; i++) {
      postPositions.push([x1 + (dx * i) / steps, z1 + (dz * i) / steps]);
    }
  };

  addRailSegment(-fenceX, -fenceZ, -gateHalf, -fenceZ);
  addRailSegment(gateHalf, -fenceZ, fenceX, -fenceZ);
  addRailSegment(-fenceX, fenceZ, -gateHalf, fenceZ);
  addRailSegment(gateHalf, fenceZ, fenceX, fenceZ);
  addRailSegment(-fenceX, -fenceZ, -fenceX, -gateHalf);
  addRailSegment(-fenceX, gateHalf, -fenceX, fenceZ);
  addRailSegment(fenceX, -fenceZ, fenceX, -gateHalf);
  addRailSegment(fenceX, gateHalf, fenceX, fenceZ);

  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.55, 8);
  const posts = new THREE.InstancedMesh(postGeo, postMat, postPositions.length);
  const dummy = new THREE.Object3D();
  postPositions.forEach(([x, z], idx) => {
    dummy.position.set(x, 1.25, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(idx, dummy.matrix);
  });
  posts.computeBoundingSphere();
  scene.add(posts);

  // Caution bollards flanking all 4 breach gates
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.2 });
  const bollardCap = new THREE.MeshBasicMaterial({ color: 0x111827 });
  const gateBollards: [number, number][] = [
    [-gateHalf, -fenceZ],
    [gateHalf, -fenceZ],
    [-gateHalf, fenceZ],
    [gateHalf, fenceZ],
    [-fenceX, -gateHalf],
    [-fenceX, gateHalf],
    [fenceX, -gateHalf],
    [fenceX, gateHalf],
  ];
  for (const [bx, bz] of gateBollards) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.25, 10), bollardMat);
    b.position.set(bx, 0.62, bz);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.2, 10), bollardCap);
    c.position.set(bx, 1.05, bz);
    scene.add(b, c);
  }

  // Outer pine tree grove via InstancedMesh (two layers: trunks + tiered cones)
  const treeCoords: [number, number, number][] = [];
  for (let i = 0; i < 86; i++) {
    const side = i % 4;
    let tx = 0;
    let tz = 0;
    if (side === 0) {
      tx = -52 + Math.random() * 104;
      tz = -22.5 - Math.random() * 24;
    } else if (side === 1) {
      tx = -52 + Math.random() * 104;
      tz = 22.5 + Math.random() * 24;
    } else if (side === 2) {
      tx = -32.5 - Math.random() * 24;
      tz = -36 + Math.random() * 72;
    } else {
      tx = 32.5 + Math.random() * 24;
      tz = -36 + Math.random() * 72;
    }
    // Keep outer road avenues clear
    if (Math.abs(tx) < 6.2 || Math.abs(tz) < 6.2) continue;
    treeCoords.push([tx, tz, 0.85 + Math.random() * 0.45]);
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.94 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x203526, roughness: 0.88 });
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.8, 7);
  const cone1Geo = new THREE.ConeGeometry(1.9, 3.8, 8);
  const cone2Geo = new THREE.ConeGeometry(1.4, 3.0, 8);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const cones1 = new THREE.InstancedMesh(cone1Geo, leafMat, treeCoords.length);
  const cones2 = new THREE.InstancedMesh(cone2Geo, leafMat, treeCoords.length);
  const tint = new THREE.Color();

  treeCoords.forEach(([x, z, sc], i) => {
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.setScalar(sc);
    dummy.position.set(x, 1.4 * sc, z);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 3.7 * sc, z);
    dummy.updateMatrix();
    cones1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 5.5 * sc, z);
    dummy.updateMatrix();
    cones2.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.32 + (Math.random() - 0.5) * 0.04, 0.25, 0.16 + Math.random() * 0.08);
    cones1.setColorAt(i, tint);
    cones2.setColorAt(i, tint);
  });
  trunks.computeBoundingSphere();
  cones1.computeBoundingSphere();
  cones2.computeBoundingSphere();
  if (cones1.instanceColor) cones1.instanceColor.needsUpdate = true;
  if (cones2.instanceColor) cones2.instanceColor.needsUpdate = true;
  scene.add(trunks, cones1, cones2);

  // Distant Knox County town building silhouettes framing horizon fog
  const bMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.92, metalness: 0.1 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const buildings: [number, number, number, number, number][] = [
    [-26, -34, 14, 10, 9],
    [24, -36, 18, 13, 10],
    [-44, -18, 10, 9, 14],
    [45, 16, 11, 11, 16],
    [-22, 34, 16, 9, 9],
    [22, 35, 14, 11, 9],
  ];
  for (const [bx, bz, bw, bh, bd] of buildings) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
    b.position.set(bx, bh / 2, bz);
    scene.add(b);
    // Occasional dim warm survivor window
    if (Math.random() > 0.35) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.4), winMat);
      w.position.set(bx + (Math.random() - 0.5) * bw * 0.4, bh * 0.55, bz + (bz < 0 ? bd / 2 + 0.05 : -bd / 2 - 0.05));
      if (bz > 0) w.rotation.y = Math.PI;
      scene.add(w);
    }
  }
}
