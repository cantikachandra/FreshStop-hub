import * as THREE from 'three';
import type { BoothStatus } from '../types.ts';
import {
  createBoothBadgeTexture,
  createDoorwayPortalTexture,
  createFreshHubSignTexture,
  createKioskScreenTexture,
  createLockerFrontTexture,
  createPowerOutletTexture,
  createQrScannerTerminalTexture,
  createScreenAnalyticsTexture,
  createSolidDoorTexture,
  createTileTexture,
  createToscaGradientTexture,
  createWaterHeaterScreenTexture,
  createWingSignTexture,
  createWoodTexture,
} from './textures.ts';

export interface BoothVisualHandle {
  id: string;
  ledMat: THREE.MeshStandardMaterial;
  floorGlowMat: THREE.MeshStandardMaterial;
  badgeSprite: THREE.Sprite;
  badgeLabel: string;
  lastStatus: BoothStatus | null;
  steamParticles: THREE.Mesh[];
}

export interface AnimatedActor {
  group: THREE.Group;
  baseX: number;
  baseZ: number;
  phase: number;
  mode: 'bob' | 'walk_x' | 'walk_z';
  amplitude: number;
  speed: number;
}

export interface FreshHubSceneRefs {
  root: THREE.Group;
  clickables: THREE.Object3D[];
  booths: Map<string, BoothVisualHandle>;
  selectionRing: THREE.Mesh;
  actors: AnimatedActor[];
  coveMaterials: THREE.MeshStandardMaterial[];
  interiorLights: THREE.PointLight[];
  disposables: Array<{ dispose: () => void }>;
  anisotropy: number;
}

export function getStatusColor(status: BoothStatus): { hex: string; num: number; glow: number } {
  if (status === 'available') {
    return { hex: '#00E6B8', num: 0x00e6b8, glow: 0x00fff0 };
  }
  if (status === 'cleaning') {
    return { hex: '#F59E0B', num: 0xf59e0b, glow: 0xfbbf24 };
  }
  return { hex: '#EF4444', num: 0xef4444, glow: 0x1e3a8a };
}

function makeClickableHitbox(
  size: [number, number, number],
  pos: [number, number, number],
  zoneId: string,
  parent: THREE.Object3D,
  clickables: THREE.Object3D[],
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.userData = { zoneId };
  parent.add(mesh);
  clickables.push(mesh);
  return mesh;
}

function buildPottedPlant(
  scale = 1,
  mats: {
    pot: THREE.Material;
    soil: THREE.Material;
    leafA: THREE.Material;
    leafB: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();
  const potGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.46, 12);
  const pot = new THREE.Mesh(potGeo, mats.pot);
  pot.position.y = 0.23;
  pot.castShadow = true;
  pot.receiveShadow = true;
  g.add(pot);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 10), mats.soil);
  soil.position.y = 0.44;
  g.add(soil);

  const leafGeo = new THREE.ConeGeometry(0.18, 0.72, 5);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? mats.leafA : mats.leafB);
    leaf.position.set(Math.cos(angle) * 0.14, 0.76, Math.sin(angle) * 0.14);
    leaf.rotation.z = Math.cos(angle) * 0.55;
    leaf.rotation.x = Math.sin(angle) * 0.55;
    leaf.castShadow = true;
    g.add(leaf);
  }
  const topLeaf = new THREE.Mesh(leafGeo, mats.leafA);
  topLeaf.position.y = 0.92;
  topLeaf.scale.set(0.85, 1.1, 0.85);
  g.add(topLeaf);

  g.scale.setScalar(scale);
  return g;
}

function buildStylizedPerson(
  shirtColor: number,
  pantsColor: number,
  skinColor = 0xe8be9e,
): THREE.Group {
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: 0.72,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsColor,
    roughness: 0.8,
    metalness: 0.02,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.65,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  const leftLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 4, 8), pantsMat);
  leftLeg.position.set(-0.1, 0.34, 0);
  leftLeg.castShadow = true;
  g.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.46, 4, 8), pantsMat);
  rightLeg.position.set(0.1, 0.34, 0);
  rightLeg.castShadow = true;
  g.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 6, 10), shirtMat);
  torso.position.y = 0.94;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), skinMat);
  head.position.y = 1.44;
  head.castShadow = true;
  g.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.y = 1.47;
  g.add(hair);

  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 4, 8), shirtMat);
  leftArm.position.set(-0.24, 0.95, 0);
  leftArm.rotation.z = 0.14;
  g.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 4, 8), shirtMat);
  rightArm.position.set(0.24, 0.95, 0);
  rightArm.rotation.z = -0.14;
  g.add(rightArm);

  return g;
}

function buildScooter(accentColor: number): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.32,
    metalness: 0.5,
  });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.9), darkMat);
  deck.position.y = 0.14;
  deck.castShadow = true;
  g.add(deck);

  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.06, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const w1 = new THREE.Mesh(wheelGeo, darkMat);
  w1.position.set(0, 0.11, -0.36);
  const w2 = new THREE.Mesh(wheelGeo, darkMat);
  w2.position.set(0, 0.11, 0.36);
  g.add(w1, w2);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.0, 8), accentMat);
  stem.position.set(0, 0.62, 0.32);
  stem.rotation.x = -0.14;
  stem.castShadow = true;
  g.add(stem);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 8), darkMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.1, 0.24);
  g.add(bar);

  return g;
}

function buildBicycle(): THREE.Group {
  const g = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.85,
    metalness: 0.05,
  });
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x00b4c4,
    roughness: 0.3,
    metalness: 0.72,
  });
  const rimGeo = new THREE.TorusGeometry(0.32, 0.038, 8, 18);

  const front = new THREE.Mesh(rimGeo, tireMat);
  front.rotation.y = Math.PI / 2;
  front.position.set(0, 0.34, 0.52);
  front.castShadow = true;

  const rear = new THREE.Mesh(rimGeo, tireMat);
  rear.rotation.y = Math.PI / 2;
  rear.position.set(0, 0.34, -0.52);
  rear.castShadow = true;

  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.72, 8), frameMat);
  topTube.rotation.x = Math.PI / 2;
  topTube.position.set(0, 0.72, 0);

  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 8), frameMat);
  seatTube.position.set(0, 0.58, -0.26);
  seatTube.rotation.x = -0.2;

  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.65, 8), frameMat);
  fork.position.set(0, 0.64, 0.44);
  fork.rotation.x = 0.22;

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8), tireMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.96, 0.38);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.26), tireMat);
  seat.position.set(0, 0.87, -0.32);

  g.add(front, rear, topTube, seatTube, fork, handlebar, seat);
  return g;
}

function buildWaterHeaterUnit(
  tempLabel: string,
  anisotropy: number,
  mats: { body: THREE.Material; chrome: THREE.Material; copper: THREE.Material; dark: THREE.Material },
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();

  // Main insulated cylindrical storage tank
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.35, 18), mats.body);
  tank.position.y = 0.95;
  tank.castShadow = true;
  g.add(tank);

  // Domed top & bottom caps
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats.body);
  capTop.position.y = 1.62;
  g.add(capTop);

  const capBot = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    mats.dark,
  );
  capBot.position.y = 0.28;
  g.add(capBot);

  // Digital temperature display panel
  const screenTex = createWaterHeaterScreenTexture(tempLabel, anisotropy);
  disposables.push(screenTex);
  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.34),
    new THREE.MeshStandardMaterial({
      map: screenTex,
      emissive: 0x00f0ea,
      emissiveMap: screenTex,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    }),
  );
  display.position.set(0, 1.05, 0.43);
  g.add(display);

  // Hot (copper) & Cold (chrome) insulated pipes anchored cleanly down to floor (y = 0.06)
  const hotPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.38, 10), mats.copper);
  hotPipe.position.set(-0.18, -0.3, 0);
  const coldPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.38, 10), mats.chrome);
  coldPipe.position.set(0.18, -0.3, 0);
  const mountBracketTop = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.14), mats.dark);
  mountBracketTop.position.set(0, 1.32, -0.38);
  const mountBracketBot = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 0.14), mats.dark);
  mountBracketBot.position.set(0, 0.56, -0.38);
  g.add(hotPipe, coldPipe, mountBracketTop, mountBracketBot);

  return g;
}

function buildToiletFixture(
  ceramicMat: THREE.Material,
  darkMat: THREE.Material,
  chromeMat: THREE.Material,
): THREE.Group {
  const wc = new THREE.Group();

  // Cistern / flush tank flush against back booth wall
  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.2), ceramicMat);
  tank.position.set(0, 0.62, -0.34);
  tank.castShadow = true;
  wc.add(tank);

  // Dual-flush chrome button on top of cistern
  const flushBtn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.07), chromeMat);
  flushBtn.position.set(0, 0.855, -0.34);
  wc.add(flushBtn);

  // Pedestal base
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 12), ceramicMat);
  pedestal.position.set(0, 0.22, -0.08);
  pedestal.castShadow = true;
  wc.add(pedestal);

  // Contoured bowl + seat rim
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.18, 16), ceramicMat);
  bowl.scale.set(0.95, 1, 1.2);
  bowl.position.set(0, 0.38, 0.02);
  bowl.castShadow = true;
  wc.add(bowl);

  const innerWater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.12, 0.02, 14),
    darkMat,
  );
  innerWater.scale.set(0.9, 1, 1.15);
  innerWater.position.set(0, 0.475, 0.03);
  wc.add(innerWater);

  // Compact wall-mounted toilet roll holder
  const holderBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 8), chromeMat);
  holderBar.rotation.z = Math.PI / 2;
  holderBar.position.set(0.32, 0.62, -0.08);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 10), ceramicMat);
  roll.rotation.z = Math.PI / 2;
  roll.position.set(0.32, 0.62, -0.08);
  wc.add(holderBar, roll);

  return wc;
}

function buildGroomingBay(
  accentMat: THREE.Material,
  mats: {
    wood: THREE.Material;
    dark: THREE.Material;
    chrome: THREE.Material;
    mirror: THREE.Material;
    outlet: THREE.Material;
  },
): THREE.Group {
  const bay = new THREE.Group();

  // Vanity counter mounted along inner wall (local -Z is wall face, +Z faces room/camera)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.5), mats.wood);
  counter.position.set(0, 0.84, 0.25);
  counter.castShadow = true;
  counter.receiveShadow = true;
  bay.add(counter);

  // Under-counter steel brackets
  for (const bx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.8, 0.42), mats.dark);
    leg.position.set(bx, 0.42, 0.22);
    bay.add(leg);
  }

  // Large illuminated vanity mirror (kaca besar)
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.24, 0.06), mats.dark);
  mirrorFrame.position.set(0, 1.68, 0.04);
  bay.add(mirrorFrame);

  const mirrorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.12, 0.04), mats.mirror);
  mirrorGlass.position.set(0, 1.68, 0.07);
  bay.add(mirrorGlass);

  // Glowing top + bottom accent strips framing the large mirror
  const glowTop = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.07, 0.09), accentMat);
  glowTop.position.set(0, 2.31, 0.06);
  const glowBot = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.06, 0.09), accentMat);
  glowBot.position.set(0, 1.05, 0.06);
  bay.add(glowTop, glowBot);

  // 2 Wall-Mounted Power Outlets (STOP KONTAK) right beside/under the mirror
  for (const ox of [-0.54, 0.54]) {
    const socketBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.06), mats.dark);
    socketBox.position.set(ox, 0.96, 0.04);
    bay.add(socketBox);

    const socketFace = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), mats.outlet);
    socketFace.position.set(ox, 0.96, 0.075);
    bay.add(socketFace);
  }

  // Hairdryer resting on counter
  const dryerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.24, 8), mats.dark);
  dryerBody.rotation.z = Math.PI / 2;
  dryerBody.position.set(0.0, 0.94, 0.34);
  const dryerNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), mats.chrome);
  dryerNozzle.position.set(-0.06, 0.87, 0.34);
  bay.add(dryerBody, dryerNozzle);

  return bay;
}

function buildQrConfirmTerminal(
  screenTex: THREE.Texture,
  signTex: THREE.Texture,
  mats: {
    body: THREE.Material;
    dark: THREE.Material;
    chrome: THREE.Material;
    glow: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();

  // Grounded circular/beveled base with glowing cyan ring
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 0.92), mats.dark);
  basePlate.position.y = 0.06;
  basePlate.castShadow = true;
  basePlate.receiveShadow = true;
  g.add(basePlate);

  const baseGlow = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.96), mats.glow);
  baseGlow.position.y = 0.13;
  g.add(baseGlow);

  // Main sleek terminal cabinet
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.88, 0.56), mats.body);
  chassis.position.set(0, 1.08, -0.04);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  // Glowing vertical neon rails on both sides so machine is instantly recognizable
  for (const sx of [-0.45, 0.45]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.78, 0.08), mats.glow);
    rail.position.set(sx, 1.08, 0.24);
    g.add(rail);
  }

  // Prominent backlit QR confirmation touchscreen
  const screenMat = new THREE.MeshStandardMaterial({
    map: screenTex,
    emissive: 0xffffff,
    emissiveMap: screenTex,
    emissiveIntensity: 0.42,
    roughness: 0.2,
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.06), screenMat);
  screen.position.set(0, 1.38, 0.255);
  g.add(screen);

  // Recessed barcode/QR optical scanner shelf at waist height
  const scannerShelf = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.34), mats.dark);
  scannerShelf.position.set(0, 0.72, 0.34);
  scannerShelf.castShadow = true;
  g.add(scannerShelf);

  const scannerWindow = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.04, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0x00fff0,
      emissive: 0x00fff0,
      emissiveIntensity: 1.4,
      roughness: 0.1,
    }),
  );
  scannerWindow.position.set(0, 0.79, 0.35);
  g.add(scannerWindow);

  // Side NFC tap pad
  const nfcPad = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14), mats.chrome);
  nfcPad.position.set(0.24, 0.79, 0.32);
  g.add(nfcPad);

  // Elevated top header sign ("SCAN QR · BUKA AKSES")
  const signPostL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), mats.dark);
  signPostL.position.set(-0.34, 2.22, -0.04);
  const signPostR = signPostL.clone();
  signPostR.position.x = 0.34;
  g.add(signPostL, signPostR);

  const topSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 0.36, 0.1),
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xffffff,
      emissiveMap: signTex,
      emissiveIntensity: 0.34,
      roughness: 0.32,
    }),
  );
  topSign.position.set(0, 2.52, -0.04);
  g.add(topSign);

  return g;
}

function buildWaitingChairRow(
  count: number,
  mats: { seat: THREE.Material; frame: THREE.Material; arm: THREE.Material },
): THREE.Group {
  const row = new THREE.Group();
  const spacing = 0.66;
  const totalWidth = (count - 1) * spacing + 0.56;

  // Linked horizontal beam under seats
  const beam = new THREE.Mesh(new THREE.BoxGeometry(totalWidth, 0.08, 0.14), mats.frame);
  beam.position.set(0, 0.34, 0);
  row.add(beam);

  // Two side legs
  for (const lx of [-totalWidth / 2 + 0.22, totalWidth / 2 - 0.22]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.52), mats.frame);
    leg.position.set(lx, 0.18, 0);
    leg.castShadow = true;
    row.add(leg);
  }

  for (let i = 0; i < count; i++) {
    const cx = (i - (count - 1) / 2) * spacing;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.5), mats.seat);
    seat.position.set(cx, 0.42, 0.04);
    seat.castShadow = true;
    row.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.09), mats.seat);
    back.position.set(cx, 0.68, 0.26);
    back.rotation.x = 0.12;
    back.castShadow = true;
    row.add(back);

    if (i === 0 || i === count - 1) {
      const armOffset = i === 0 ? -0.29 : 0.29;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.4), mats.arm);
      arm.position.set(cx + armOffset, 0.62, 0.04);
      row.add(arm);
    }
  }
  return row;
}

export function buildFreshHubScene(
  anisotropy: number,
  isSoftwareGl: boolean,
): FreshHubSceneRefs {
  const root = new THREE.Group();
  const clickables: THREE.Object3D[] = [];
  const booths = new Map<string, BoothVisualHandle>();
  const actors: AnimatedActor[] = [];
  const coveMaterials: THREE.MeshStandardMaterial[] = [];
  const interiorLights: THREE.PointLight[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  // Shared Procedural Textures
  const tileSidewalk = createTileTexture('#CFE0E3', '#9AB4BA', 4, anisotropy, [8, 8]);
  const tileFloorMain = createTileTexture('#E7F4F4', '#B5D2D4', 4, anisotropy, [6, 5]);
  const tileShowerWall = createTileTexture('#F1FAFA', '#CAE1E3', 4, anisotropy, [2, 2]);
  const toscaGradientTex = createToscaGradientTexture(anisotropy);
  const woodTex = createWoodTexture(anisotropy, [2, 1]);
  const signTex = createFreshHubSignTexture(anisotropy);
  const lockerTex = createLockerFrontTexture(anisotropy);
  const opsTex = createScreenAnalyticsTexture('ops', anisotropy);
  const menuTex = createScreenAnalyticsTexture('menu', anisotropy);
  const vendTex = createScreenAnalyticsTexture('vending', anisotropy);
  const kioskTex = createKioskScreenTexture(anisotropy);
  const signWomen = createWingSignTexture('WANITA · P1–P4', 'P1–P2 Booking · P3–P4 Walk-in', '#EC4899', anisotropy);
  const signMen = createWingSignTexture('PRIA · L1–L4', 'L1–L2 Booking · L3–L4 Walk-in', '#00EFEA', anisotropy);
  const signLounge = createWingSignTexture('RECHARGE LOUNGE', 'Sofa · USB-C · Vending Plaza', '#55FFF5', anisotropy);
  const signVending = createWingSignTexture('VENDING & INSTAN', '7 Mesin Otomatis · 24 Jam', '#55FFF5', anisotropy);
  const signWaiting = createWingSignTexture('KURSI TUNGGU', 'Layar Antrean & Check-in QR', '#55FFF5', anisotropy);
  const qrTerminalTex = createQrScannerTerminalTexture(anisotropy);
  const outletTex = createPowerOutletTexture(anisotropy);
  const qrTopSignTex = createDoorwayPortalTexture('SCAN QR · BUKA AKSES', '#00FFF0', '#032A32', '#007C87', anisotropy);
  const womenPortalTex = createDoorwayPortalTexture('MASUK WANITA →', '#F472B6', '#500724', '#BE185D', anisotropy);
  const menPortalTex = createDoorwayPortalTexture('MASUK PRIA →', '#00FFF0', '#032A32', '#007C87', anisotropy);

  disposables.push(
    tileSidewalk,
    tileFloorMain,
    tileShowerWall,
    toscaGradientTex,
    woodTex,
    signTex,
    lockerTex,
    opsTex,
    menuTex,
    vendTex,
    kioskTex,
    signWomen,
    signMen,
    signLounge,
    signVending,
    signWaiting,
    qrTerminalTex,
    outletTex,
    qrTopSignTex,
    womenPortalTex,
    menPortalTex,
  );

  // Materials Library — balanced deep-to-bright tosca contrast for strong 3D depth
  const wallWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf2fafa, roughness: 0.72, metalness: 0.04 });
  const wallTileMat = new THREE.MeshStandardMaterial({ map: tileShowerWall, roughness: 0.36, metalness: 0.06 });
  const navyFasciaMat = new THREE.MeshStandardMaterial({
    map: toscaGradientTex,
    color: 0xffffff,
    emissive: 0x008a90,
    emissiveMap: toscaGradientTex,
    emissiveIntensity: 0.14,
    roughness: 0.28,
    metalness: 0.32,
  });
  const fasciaTopCapMat = new THREE.MeshStandardMaterial({
    color: 0x009ea8,
    roughness: 0.36,
    metalness: 0.28,
  });
  const fasciaBottomMat = new THREE.MeshStandardMaterial({
    color: 0x04323b,
    roughness: 0.55,
    metalness: 0.22,
  });
  const fasciaBoxMats = [
    navyFasciaMat,
    navyFasciaMat,
    fasciaTopCapMat,
    fasciaBottomMat,
    navyFasciaMat,
    navyFasciaMat,
  ];
  const slateBaseMat = new THREE.MeshStandardMaterial({ color: 0x1c3a40, roughness: 0.82, metalness: 0.12 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: tileSidewalk, roughness: 0.82, metalness: 0.03 });
  const floorMainMat = new THREE.MeshStandardMaterial({ map: tileFloorMain, roughness: 0.42, metalness: 0.05 });
  const floorWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6f6f7, roughness: 0.15, metalness: 0.9 });
  const copperMat = new THREE.MeshStandardMaterial({ color: 0xc2784a, roughness: 0.28, metalness: 0.82 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x08424c, roughness: 0.28, metalness: 0.62 });
  const lockerMat = new THREE.MeshStandardMaterial({ map: lockerTex, roughness: 0.36, metalness: 0.32 });
  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0xcfe0e6, roughness: 0.48, metalness: 0.24 });
  const heaterBodyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.22 });
  const roseTrimMat = new THREE.MeshStandardMaterial({ color: 0xbe185d, roughness: 0.45, metalness: 0.1 });

  // Curtain exterior glass ONLY (shower doors are strictly SOLID & OPAQUE!)
  const exteriorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8f4f7,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.26 : 0.3,
    depthWrite: false,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const cyanCoveMat = new THREE.MeshStandardMaterial({
    color: 0x00fff0,
    emissive: 0x00fff0,
    emissiveIntensity: 1.5,
    roughness: 0.22,
    metalness: 0.1,
  });
  coveMaterials.push(cyanCoveMat);

  const plantMats = {
    pot: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6, metalness: 0.05 }),
    soil: new THREE.MeshStandardMaterial({ color: 0x4b3828, roughness: 0.95 }),
    leafA: new THREE.MeshStandardMaterial({ color: 0x2f7d4a, roughness: 0.72 }),
    leafB: new THREE.MeshStandardMaterial({ color: 0x46995b, roughness: 0.68 }),
  };

  // --- 1. FOUNDATION PLINTH & SIDEWALKS ---
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(24.6, 0.96, 20.6), slateBaseMat);
  plinth.position.set(0.2, -0.58, 0.4);
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  root.add(plinth);

  const sidewalkSlab = new THREE.Mesh(new THREE.BoxGeometry(24.5, 0.14, 20.5), sidewalkMat);
  sidewalkSlab.position.set(0.2, -0.09, 0.4);
  sidewalkSlab.receiveShadow = true;
  root.add(sidewalkSlab);

  const contactCanvas = document.createElement('canvas');
  contactCanvas.width = 256;
  contactCanvas.height = 256;
  const cctx = contactCanvas.getContext('2d')!;
  const cg = cctx.createRadialGradient(128, 128, 40, 128, 128, 126);
  cg.addColorStop(0, 'rgba(15, 41, 74, 0.34)');
  cg.addColorStop(0.7, 'rgba(15, 41, 74, 0.12)');
  cg.addColorStop(1, 'rgba(15, 41, 74, 0)');
  cctx.fillStyle = cg;
  cctx.fillRect(0, 0, 256, 256);
  const contactTex = new THREE.CanvasTexture(contactCanvas);
  const contactPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(32, 27),
    new THREE.MeshBasicMaterial({ map: contactTex, transparent: true, depthWrite: false, opacity: 0.72 }),
  );
  contactPlane.rotation.x = -Math.PI / 2;
  contactPlane.position.set(0.2, -1.08, 0.5);
  root.add(contactPlane);

  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.08, 16.0), floorMainMat);
  mainFloor.position.set(0, 0.02, 0);
  mainFloor.receiveShadow = true;
  root.add(mainFloor);

  // Subtle floor zone overlays: Vending Plaza & Recharge Lounge warm oak deck
  const vendingFloor = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.03, 7.6), floorWoodMat);
  vendingFloor.position.set(6.95, 0.075, -4.1);
  vendingFloor.receiveShadow = true;
  root.add(vendingFloor);

  const loungeFloor = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.032, 6.2), floorWoodMat);
  loungeFloor.position.set(7.45, 0.076, 4.6);
  loungeFloor.receiveShadow = true;
  root.add(loungeFloor);

  // --- 2. CUTAWAY PERIMETER WALLS, NAVY FASCIA & CYAN LED COVE ---
  const wallH = 3.6;
  const wallThick = 0.38;

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(20.38, wallH, wallThick), wallWhiteMat);
  backWall.position.set(0, wallH / 2 + 0.04, -8.0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  root.add(backWall);

  // Clean non-overlapping perimeter fascia beams (exact flush joints, zero Z-fighting!)
  const backFascia = new THREE.Mesh(new THREE.BoxGeometry(20.48, 0.68, 0.46), fasciaBoxMats);
  backFascia.position.set(0, wallH - 0.18, -8.02);
  root.add(backFascia);

  const backCove = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.09, 0.09), cyanCoveMat);
  backCove.position.set(0, wallH - 0.58, -7.76);
  root.add(backCove);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, 15.8), wallWhiteMat);
  leftWall.position.set(-10.0, wallH / 2 + 0.04, 0.1);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  root.add(leftWall);

  // Flush between backFascia (z = -7.79) and frontFasciaLeft (z = +7.79)
  const leftFascia = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 15.58), fasciaBoxMats);
  leftFascia.position.set(-10.02, wallH - 0.18, 0.0);
  root.add(leftFascia);

  const leftCove = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 15.4), cyanCoveMat);
  leftCove.position.set(-9.76, wallH - 0.58, 0.0);
  root.add(leftCove);

  const rightWallSolid = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, 11.4), wallWhiteMat);
  rightWallSolid.position.set(10.0, wallH / 2 + 0.04, -2.3);
  rightWallSolid.castShadow = true;
  rightWallSolid.receiveShadow = true;
  root.add(rightWallSolid);

  // Flush between backFascia (z = -7.79) and frontFasciaRight (z = +7.78)
  const rightFascia = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 15.57), fasciaBoxMats);
  rightFascia.position.set(10.02, wallH - 0.18, -0.005);
  root.add(rightFascia);

  const rightCove = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 15.2), cyanCoveMat);
  rightCove.position.set(9.76, wallH - 0.58, 0.0);
  root.add(rightCove);

  const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.8, 4.4), exteriorGlassMat);
  rightGlass.position.set(10.0, 1.48, 5.6);
  rightGlass.renderOrder = 2;
  root.add(rightGlass);

  // Front facade header (spans x = 1.25 .. 10.24 cleanly, zero overlap with alcoveFascia!)
  const frontFasciaRight = new THREE.Mesh(new THREE.BoxGeometry(8.99, 0.86, 0.48), fasciaBoxMats);
  frontFasciaRight.position.set(5.745, 3.42, 8.02);
  frontFasciaRight.castShadow = true;
  root.add(frontFasciaRight);

  const frontCoveBottom = new THREE.Mesh(new THREE.BoxGeometry(8.99, 0.08, 0.5), cyanCoveMat);
  frontCoveBottom.position.set(5.745, 2.95, 8.02);
  root.add(frontCoveBottom);

  const signFrameMat = new THREE.MeshStandardMaterial({
    color: 0x042d35,
    roughness: 0.35,
    metalness: 0.45,
  });
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(6.95, 1.56, 0.22), signFrameMat);
  signFrame.position.set(5.35, 3.45, 8.38);
  signFrame.castShadow = true;
  root.add(signFrame);

  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.3,
    roughness: 0.42,
    metalness: 0.05,
  });
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(6.72, 1.44), signMat);
  signFace.position.set(5.35, 3.45, 8.5);
  root.add(signFace);

  const entranceGlass = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.75, 0.08), exteriorGlassMat);
  entranceGlass.position.set(3.2, 1.45, 8.0);
  entranceGlass.renderOrder = 2;
  root.add(entranceGlass);

  const frontRightGlass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.75, 0.08), exteriorGlassMat);
  frontRightGlass.position.set(7.6, 1.45, 8.0);
  frontRightGlass.renderOrder = 2;
  root.add(frontRightGlass);

  for (const x of [1.25, 3.2, 5.15, 9.92]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.82, 0.16), darkMetalMat);
    mullion.position.set(x, 1.46, 8.0);
    mullion.castShadow = true;
    root.add(mullion);
  }

  // Front-left perimeter fascia connects STRAIGHT across to leftFascia corner (x = -10.24 .. +1.25) — no inward bend!
  const alcoveFascia = new THREE.Mesh(new THREE.BoxGeometry(11.49, 0.68, 0.46), fasciaBoxMats);
  alcoveFascia.position.set(-4.495, wallH - 0.18, 8.02);
  alcoveFascia.castShadow = true;
  root.add(alcoveFascia);
  const alcoveCove = new THREE.Mesh(new THREE.BoxGeometry(11.05, 0.08, 0.09), cyanCoveMat);
  alcoveCove.position.set(-4.275, wallH - 0.56, 8.18);
  root.add(alcoveCove);
  // Subtle left-front corner column supporting the open Smart Locker cutaway view
  const frontLeftCornerCol = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.04, 0.24), darkMetalMat);
  frontLeftCornerCol.position.set(-10.02, 1.56, 8.02);
  frontLeftCornerCol.castShadow = true;
  root.add(frontLeftCornerCol);
  const alcoveGlassFront = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 0.08), exteriorGlassMat);
  alcoveGlassFront.position.set(-1.55, 1.48, 8.0);
  root.add(alcoveGlassFront);
  const alcoveLowWall = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.65, 0.24), wallWhiteMat);
  alcoveLowWall.position.set(-1.55, 0.36, 8.0);
  root.add(alcoveLowWall);

  // --- 3. SEPARATED SMART SHOWERS + WC (WANITA P1–P4 & PRIA L1–L4) + OPEN ACCESS + KACA & 2 STOP KONTAK ---
  const showerWingGroup = new THREE.Group();
  root.add(showerWingGroup);

  const ceramicWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.06 });
  const mirrorGlassMat = new THREE.MeshStandardMaterial({ color: 0xe6fbff, roughness: 0.06, metalness: 0.92 });
  const outletMat = new THREE.MeshStandardMaterial({ map: outletTex, roughness: 0.35, metalness: 0.08 });
  const roseGlowMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 1.25,
    roughness: 0.22,
  });
  const roseWallPanelMat = new THREE.MeshStandardMaterial({
    color: 0xbe185d,
    roughness: 0.48,
    metalness: 0.14,
  });
  const menWallPanelMat = new THREE.MeshStandardMaterial({
    color: 0x007c87,
    roughness: 0.45,
    metalness: 0.18,
  });
  coveMaterials.push(roseGlowMat);

  // Outer wing walls — right wall has an OPEN doorway gap (z = -5.75..-4.65) for Women's wing access!
  const showerLeftDivider = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.95, 6.2), wallWhiteMat);
  showerLeftDivider.position.set(-6.55, 1.51, -4.85);
  showerLeftDivider.castShadow = true;
  showerLeftDivider.receiveShadow = true;
  showerWingGroup.add(showerLeftDivider);

  // Right outer wall split cleanly around the Women's open entrance doorway (z = -5.85 .. -4.55 OPEN!)
  const showerRightWallRear = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.9, 2.15), wallWhiteMat);
  showerRightWallRear.position.set(4.12, 1.51, -6.88);
  showerRightWallRear.castShadow = true;
  showerRightWallRear.receiveShadow = true;
  showerWingGroup.add(showerRightWallRear);

  const showerRightWallFront = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.45, 2.85), wallWhiteMat);
  showerRightWallFront.position.set(4.12, 1.28, -3.12);
  showerRightWallFront.castShadow = true;
  showerRightWallFront.receiveShadow = true;
  showerWingGroup.add(showerRightWallFront);

  // Overhead rose-lit portal header for Women's open entrance doorway
  const womenPortalLintel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 1.52), roseWallPanelMat);
  womenPortalLintel.position.set(4.12, 2.68, -5.2);
  showerWingGroup.add(womenPortalLintel);

  const womenPortalSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48, 0.38),
    new THREE.MeshStandardMaterial({
      map: womenPortalTex,
      emissive: 0xffffff,
      emissiveMap: womenPortalTex,
      emissiveIntensity: 0.35,
    }),
  );
  womenPortalSign.rotation.y = Math.PI / 2;
  womenPortalSign.position.set(4.29, 2.68, -5.2);
  showerWingGroup.add(womenPortalSign);

  // Men's entrance sign cleanly mounted on the front end face of the right wing wall (wide open front entry!)
  const menPortalSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.38, 0.1),
    new THREE.MeshStandardMaterial({
      map: menPortalTex,
      emissive: 0xffffff,
      emissiveMap: menPortalTex,
      emissiveIntensity: 0.34,
    }),
  );
  menPortalSign.position.set(3.25, 2.42, -1.72);
  showerWingGroup.add(menPortalSign);

  // BOLD, TALL, DUAL-TONE GENDER DIVIDER WALL clearly separating Women (rear, Rose) from Men (front, Tosca-Cyan)
  const genderDividerCore = new THREE.Mesh(new THREE.BoxGeometry(10.65, 2.86, 0.18), wallWhiteMat);
  genderDividerCore.position.set(-1.22, 1.49, -4.52);
  genderDividerCore.castShadow = true;
  genderDividerCore.receiveShadow = true;
  showerWingGroup.add(genderDividerCore);

  // Women-side (-Z) full rose-magenta architectural cladding + glowing header strip
  const womenDividerFace = new THREE.Mesh(new THREE.BoxGeometry(10.62, 2.74, 0.08), roseWallPanelMat);
  womenDividerFace.position.set(-1.22, 1.46, -4.64);
  showerWingGroup.add(womenDividerFace);
  const womenStrip = new THREE.Mesh(new THREE.BoxGeometry(10.64, 0.12, 0.14), roseGlowMat);
  womenStrip.position.set(-1.22, 2.91, -4.6);
  showerWingGroup.add(womenStrip);

  // Men-side (+Z) full cyan-tosca architectural cladding + glowing neon cyan header strip
  const menDividerFace = new THREE.Mesh(new THREE.BoxGeometry(10.62, 2.74, 0.08), menWallPanelMat);
  menDividerFace.position.set(-1.22, 1.46, -4.4);
  showerWingGroup.add(menDividerFace);
  const menStrip = new THREE.Mesh(new THREE.BoxGeometry(10.64, 0.12, 0.14), cyanCoveMat);
  menStrip.position.set(-1.22, 2.91, -4.44);
  showerWingGroup.add(menStrip);

  // Elevated wing signs clearly labeling WANITA & PRIA sections
  const womenSignBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.35, 0.6, 0.1),
    new THREE.MeshStandardMaterial({ map: signWomen, emissive: 0xbe185d, emissiveMap: signWomen, emissiveIntensity: 0.36 }),
  );
  womenSignBoard.position.set(-4.3, 3.44, -7.68);
  showerWingGroup.add(womenSignBoard);

  const menSignBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 0.62, 0.1),
    new THREE.MeshStandardMaterial({ map: signMen, emissive: 0x008c96, emissiveMap: signMen, emissiveIntensity: 0.4 }),
  );
  menSignBoard.position.set(-1.2, 3.12, -4.32);
  showerWingGroup.add(menSignBoard);

  // Dedicated floor walkway guide strips (so NEITHER wing looks like a dead end!)
  const roseFloorGuideMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  const cyanFloorGuideMat = new THREE.MeshStandardMaterial({
    color: 0x00efeA,
    emissive: 0x00d8d4,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });

  // Cyan guide strip: QR Confirmation Machine -> Men's open front corridor (L1-L4)
  const menGuideMain = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 3.8), cyanFloorGuideMat);
  menGuideMain.position.set(-1.15, 0.075, 0.4);
  const menGuideCorridor = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.025, 0.28), cyanFloorGuideMat);
  menGuideCorridor.position.set(-1.1, 0.075, -1.45);
  root.add(menGuideMain, menGuideCorridor);

  // Rose guide strip: QR Confirmation Machine -> Front Aisle -> Right Walkway -> Women's Open Doorway (P1-P4)
  const womenGuideFront = new THREE.Mesh(new THREE.BoxGeometry(5.65, 0.025, 0.28), roseFloorGuideMat);
  womenGuideFront.position.set(1.75, 0.075, -0.45);
  const womenGuideSide = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 4.95), roseFloorGuideMat);
  womenGuideSide.position.set(4.52, 0.075, -2.85);
  const womenGuideEntry = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.025, 0.28), roseFloorGuideMat);
  womenGuideEntry.position.set(0.0, 0.075, -5.22);
  root.add(womenGuideFront, womenGuideSide, womenGuideEntry);

  // Utility plinth + 2 Water Heaters cleanly mounted flush on outer face of left shower wall
  const heaterPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 3.1), slateBaseMat);
  heaterPlinth.position.set(-7.1, 0.13, -5.3);
  heaterPlinth.receiveShadow = true;
  showerWingGroup.add(heaterPlinth);

  const heaterWomen = buildWaterHeaterUnit(
    '39°C',
    anisotropy,
    { body: heaterBodyMat, chrome: chromeMat, copper: copperMat, dark: darkMetalMat },
    disposables,
  );
  heaterWomen.position.set(-7.02, 0.9, -6.05);
  heaterWomen.rotation.y = -Math.PI / 2;
  heaterWomen.scale.setScalar(0.84);
  showerWingGroup.add(heaterWomen);

  const heaterMen = buildWaterHeaterUnit(
    '40°C',
    anisotropy,
    { body: heaterBodyMat, chrome: chromeMat, copper: copperMat, dark: darkMetalMat },
    disposables,
  );
  heaterMen.position.set(-7.02, 0.9, -4.55);
  heaterMen.rotation.y = -Math.PI / 2;
  heaterMen.scale.setScalar(0.84);
  showerWingGroup.add(heaterMen);

  const buildShowerBooth = (
    id: string,
    label: string,
    doorCodeText: string,
    gender: 'female' | 'male',
    centerX: number,
    centerZ: number,
    wallHeight: number,
  ) => {
    const boothGroup = new THREE.Group();
    boothGroup.position.set(centerX, 0.06, centerZ);
    const w = 2.14;
    const d = 2.02;

    // Divider walls (left & right)
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallHeight, d), wallTileMat);
    sideL.position.set(-w / 2, wallHeight / 2, 0);
    sideL.castShadow = true;
    sideL.receiveShadow = true;
    boothGroup.add(sideL);

    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.12, wallHeight, d), wallTileMat);
    sideR.position.set(w / 2, wallHeight / 2, 0);
    sideR.castShadow = true;
    sideR.receiveShadow = true;
    boothGroup.add(sideR);

    // Non-slip shower + WC floor tray
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.12, 0.08, d - 0.12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.06 }),
    );
    tray.position.y = 0.04;
    tray.receiveShadow = true;
    boothGroup.add(tray);

    // Status floor glow threshold strip
    const floorGlowMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const floorGlow = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.05, 0.14), floorGlowMat);
    floorGlow.position.set(0, 0.09, d / 2 - 0.08);
    boothGroup.add(floorGlow);

    // LEFT SIDE INSIDE BOOTH: Shower zone (drain, riser pipe, rain shower head, soap dispenser)
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12), chromeMat);
    drain.position.set(-0.48, 0.09, -0.35);
    boothGroup.add(drain);

    const riserPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, wallHeight - 0.6, 8), chromeMat);
    riserPipe.position.set(-0.48, (wallHeight - 0.4) / 2, -d / 2 + 0.14);
    boothGroup.add(riserPipe);

    const headDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.17, 0.05, 14), chromeMat);
    headDisc.position.set(-0.48, wallHeight - 0.34, -0.58);
    boothGroup.add(headDisc);

    // Free soap & shampoo dispenser bottle inside booth
    const soapDispenser = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.24, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.3 }),
    );
    soapDispenser.position.set(-0.76, 1.22, -d / 2 + 0.13);
    boothGroup.add(soapDispenser);

    // RIGHT SIDE INSIDE BOOTH: Ceramic WC / Toilet (cistern, dual flush, bowl, toilet roll)
    const wcFixture = buildToiletFixture(ceramicWhiteMat, darkMetalMat, chromeMat);
    wcFixture.position.set(0.46, 0.06, -0.36);
    boothGroup.add(wcFixture);

    // Subtle low splash curb separating wet shower area from WC area
    const splashCurb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 1.1), chromeMat);
    splashCurb.position.set(-0.02, 0.12, -0.32);
    boothGroup.add(splashCurb);

    // Neat architectural door frame jambs + lintel (surrounding opaque solid door)
    const jambMat = darkMetalMat;
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.08, wallHeight - 0.1, 0.14), jambMat);
    jambL.position.set(-(w / 2 - 0.11), wallHeight / 2, d / 2 - 0.06);
    const jambR = jambL.clone();
    jambR.position.x = w / 2 - 0.11;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w - 0.12, 0.14, 0.16), jambMat);
    lintel.position.set(0, wallHeight - 0.07, d / 2 - 0.06);
    boothGroup.add(jambL, jambR, lintel);

    // STRICTLY OPAQUE SOLID PRIVACY DOOR (non-transparent!)
    const doorBaseHex = gender === 'female' ? '#F0E4EC' : '#DCEBEE';
    const doorTrimHex = gender === 'female' ? '#C02673' : '#007C87';
    const doorTex = createSolidDoorTexture(doorBaseHex, doorTrimHex, doorCodeText, anisotropy);
    disposables.push(doorTex);

    const solidDoorMat = new THREE.MeshStandardMaterial({
      map: doorTex,
      roughness: 0.46,
      metalness: 0.08,
      transparent: false,
      opacity: 1.0,
    });
    const door = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, wallHeight - 0.24, 0.08), solidDoorMat);
    door.position.set(0, (wallHeight - 0.22) / 2 + 0.08, d / 2 - 0.06);
    door.castShadow = true;
    door.receiveShadow = true;
    boothGroup.add(door);

    // Clean vertical aluminum door handle + QR smart lock indicator
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.42, 8), chromeMat);
    handle.position.set(w / 2 - 0.3, 1.08, d / 2 + 0.02);
    boothGroup.add(handle);

    const smartLock = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.22, 0.05), darkMetalMat);
    smartLock.position.set(w / 2 - 0.3, 1.36, d / 2 + 0.01);
    boothGroup.add(smartLock);

    // LED occupancy status bar across top lintel
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 0.11, 0.18), ledMat);
    ledBar.position.set(0, wallHeight + 0.03, d / 2 - 0.04);
    boothGroup.add(ledBar);

    // Crisp status badge sprite
    const badgeTex = createBoothBadgeTexture(label, '#10B981', anisotropy);
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false });
    const badgeSprite = new THREE.Sprite(badgeMat);
    badgeSprite.scale.set(1.22, 0.68, 1);
    badgeSprite.position.set(0, wallHeight + 0.52, 0.25);
    badgeSprite.renderOrder = 10;
    boothGroup.add(badgeSprite);

    // Steam wisps emerging only above top when occupied
    const steamParticles: THREE.Mesh[] = [];
    const steamGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    for (let s = 0; s < 3; s++) {
      const p = new THREE.Mesh(steamGeo, steamMat);
      p.position.set((s - 1) * 0.36 - 0.3, wallHeight + 0.25 + s * 0.32, -0.2);
      p.visible = false;
      boothGroup.add(p);
      steamParticles.push(p);
    }

    showerWingGroup.add(boothGroup);
    makeClickableHitbox(
      [w, wallHeight + 0.8, d],
      [centerX, wallHeight / 2 + 0.2, centerZ],
      id,
      showerWingGroup,
      clickables,
    );

    booths.set(id, {
      id,
      ledMat,
      floorGlowMat,
      badgeSprite,
      badgeLabel: label,
      lastStatus: null,
      steamParticles,
    });
  };

  // Women's Wing (Row A rear): P1–P2 Booking (B), P3–P4 Walk-in (W)
  const xs = [-5.28, -3.08, -0.88, 1.32];
  const womenBadges = ['P1·B', 'P2·B', 'P3·W', 'P4·W'];
  const womenDoorCodes = ['P1 · BOOK', 'P2 · BOOK', 'P3 · WALK', 'P4 · WALK'];
  xs.forEach((x, idx) => {
    buildShowerBooth(
      `bilik-${idx + 1}`,
      womenBadges[idx],
      womenDoorCodes[idx],
      'female',
      x,
      -6.82,
      2.72,
    );
  });

  // Men's Wing (Row B front): L1–L2 Booking (B), L3–L4 Walk-in (W)
  const menBadges = ['L1·B', 'L2·B', 'L3·W', 'L4·W'];
  const menDoorCodes = ['L1 · BOOK', 'L2 · BOOK', 'L3 · WALK', 'L4 · WALK'];
  xs.forEach((x, idx) => {
    buildShowerBooth(
      `bilik-${idx + 5}`,
      menBadges[idx],
      menDoorCodes[idx],
      'male',
      x,
      -3.2,
      2.08,
    );
  });

  // DEDICATED GROOMING BAY (KACA BESAR + 2 STOP KONTAK + HAIRDRYER) INSIDE EACH GENDER WING!
  // Both mount flush on the inner face of the right outer wall facing -X straight toward the hero camera!
  const womenGroomingBay = buildGroomingBay(roseGlowMat, {
    wood: floorWoodMat,
    dark: darkMetalMat,
    chrome: chromeMat,
    mirror: mirrorGlassMat,
    outlet: outletMat,
  });
  womenGroomingBay.rotation.y = -Math.PI / 2;
  womenGroomingBay.position.set(3.98, 0.06, -6.82);
  showerWingGroup.add(womenGroomingBay);

  const menGroomingBay = buildGroomingBay(cyanCoveMat, {
    wood: floorWoodMat,
    dark: darkMetalMat,
    chrome: chromeMat,
    mirror: mirrorGlassMat,
    outlet: outletMat,
  });
  menGroomingBay.rotation.y = -Math.PI / 2;
  menGroomingBay.position.set(3.98, 0.06, -3.12);
  showerWingGroup.add(menGroomingBay);

  // --- 4. ZONE: SMART LOCKER DIGITAL + MESIN KONFIRMASI QR/BARCODE ---
  const lockerGroup = new THREE.Group();
  root.add(lockerGroup);

  const bankPositions: Array<[number, number]> = [
    [-7.55, 3.0],
    [-5.15, 3.25],
    [-2.75, 3.5],
  ];

  bankPositions.forEach(([bx, bz]) => {
    const bank = new THREE.Group();
    bank.position.set(bx, 0.06, bz);

    const underGlow = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 4.46), cyanCoveMat);
    underGlow.position.y = 0.05;
    bank.add(underGlow);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.02, 4.4), [
      lockerMat,
      lockerMat,
      lockerBodyMat,
      lockerBodyMat,
      lockerBodyMat,
      lockerBodyMat,
    ]);
    body.position.y = 1.1;
    body.castShadow = true;
    body.receiveShadow = true;
    bank.add(body);

    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.62, 0.52),
      new THREE.MeshStandardMaterial({
        map: kioskTex,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      }),
    );
    screen.position.y = 1.24;
    bank.add(screen);

    lockerGroup.add(bank);
  });

  // Left-wall AI Ops screens
  for (const sz of [-4.6, -2.0]) {
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 2.2), darkMetalMat);
    screenFrame.position.set(-9.72, 1.98, sz);
    root.add(screenFrame);
    const display = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.22),
      new THREE.MeshStandardMaterial({
        map: opsTex,
        emissive: 0x0d9488,
        emissiveMap: opsTex,
        emissiveIntensity: 0.65,
        roughness: 0.15,
      }),
    );
    display.rotation.y = Math.PI / 2;
    display.position.set(-9.63, 1.98, sz);
    root.add(display);
  }
  const opsDesk = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.92, 5.4), wallWhiteMat);
  opsDesk.position.set(-9.25, 0.5, -3.2);
  opsDesk.castShadow = true;
  root.add(opsDesk);

  // Dedicated QR / Barcode Digital Confirmation Terminal right next to Smart Locker banks!
  const qrConfirmTerminal = buildQrConfirmTerminal(qrTerminalTex, qrTopSignTex, {
    body: navyFasciaMat,
    dark: darkMetalMat,
    chrome: chromeMat,
    glow: cyanCoveMat,
  });
  qrConfirmTerminal.position.set(-1.15, 0.06, 2.55);
  qrConfirmTerminal.rotation.y = 0.28;
  lockerGroup.add(qrConfirmTerminal);

  // Glowing floor connector strip linking the QR confirmation terminal straight to the Smart Lockers
  const lockerUnlockStrip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.025, 0.22), cyanFloorGuideMat);
  lockerUnlockStrip.position.set(-1.95, 0.075, 2.95);
  lockerUnlockStrip.rotation.y = -0.35;
  lockerGroup.add(lockerUnlockStrip);

  makeClickableHitbox([7.8, 2.6, 5.4], [-4.6, 1.3, 3.1], 'smart-locker', lockerGroup, clickables);

  // --- 5. ZONE: VENDING MACHINE & AREA INSTAN (NO CAFE / NO BARISTA) ---
  const vendingGroup = new THREE.Group();
  root.add(vendingGroup);

  // Self-service hot water dispenser & instant prep counter along back wall
  const instantCounter = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.94, 0.86), wallWhiteMat);
  instantCounter.position.set(6.5, 0.54, -7.25);
  instantCounter.castShadow = true;
  vendingGroup.add(instantCounter);

  const instantTop = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.08, 0.92), darkMetalMat);
  instantTop.position.set(6.5, 1.03, -7.25);
  vendingGroup.add(instantTop);

  // Twin automated hot-water / instant drink dispensers
  for (const dx of [5.4, 6.7]) {
    const dispenser = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.82, 0.54), darkMetalMat);
    dispenser.position.set(dx, 1.48, -7.28);
    dispenser.castShadow = true;
    vendingGroup.add(dispenser);
    const spout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.24, 0.08), chromeMat);
    spout.position.set(dx, 1.28, -6.99);
    vendingGroup.add(spout);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), cyanCoveMat);
    led.position.set(dx, 1.76, -6.99);
    vendingGroup.add(led);
  }

  // Hanging Vending & Instan menu board & header sign
  const vendMenu = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 1.15, 0.09),
    new THREE.MeshStandardMaterial({
      map: menuTex,
      emissive: 0x14b8a6,
      emissiveMap: menuTex,
      emissiveIntensity: 0.48,
    }),
  );
  vendMenu.position.set(6.5, 2.58, -7.68);
  vendingGroup.add(vendMenu);

  const vendSign = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.72, 0.1),
    new THREE.MeshStandardMaterial({
      map: signVending,
      emissive: 0x0d9488,
      emissiveMap: signVending,
      emissiveIntensity: 0.36,
    }),
  );
  vendSign.position.set(9.72, 3.0, -4.1);
  vendSign.rotation.y = -Math.PI / 2;
  vendingGroup.add(vendSign);

  // 4 Sleek Automated Vending Machines against right wall (drinks, coffee, cup noodle, amenity kits)
  for (let v = 0; v < 4; v++) {
    const vz = -6.0 + v * 1.42;
    const machine = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 2.22, 1.24),
      v % 2 === 1
        ? darkMetalMat
        : new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.42 }),
    );
    machine.position.set(9.18, 1.2, vz);
    machine.castShadow = true;
    vendingGroup.add(machine);

    const frontGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 1.62),
      new THREE.MeshStandardMaterial({
        map: vendTex,
        emissive: 0x99f6e4,
        emissiveMap: vendTex,
        emissiveIntensity: 0.52,
        roughness: 0.15,
      }),
    );
    frontGlass.rotation.y = -Math.PI / 2;
    frontGlass.position.set(8.7, 1.3, vz);
    vendingGroup.add(frontGlass);
  }

  // Compact self-serve standing table & recycle bin (no cafe stools)
  const standTable = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 18), floorWoodMat);
  standTable.position.set(6.0, 1.04, -3.55);
  standTable.castShadow = true;
  vendingGroup.add(standTable);
  const standPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.98, 10), darkMetalMat);
  standPost.position.set(6.0, 0.55, -3.55);
  vendingGroup.add(standPost);

  const recycleBin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.82, 0.45), navyFasciaMat);
  recycleBin.position.set(5.25, 0.47, -6.55);
  recycleBin.castShadow = true;
  vendingGroup.add(recycleBin);

  makeClickableHitbox([5.6, 2.8, 7.2], [7.0, 1.45, -4.1], 'vending-station', vendingGroup, clickables);

  // --- 6. ZONE: RECHARGE LOUNGE & EXTRA VENDING MACHINES (Replaces Musholla) ---
  const loungeGroup = new THREE.Group();
  root.add(loungeGroup);

  // Left partition wall kept solid so Waiting Queue Display & Sign mount flush on outer face
  const loungeWallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.35, 3.8), wallWhiteMat);
  loungeWallLeft.position.set(5.1, 1.24, 5.65);
  loungeWallLeft.castShadow = true;
  loungeWallLeft.receiveShadow = true;
  loungeGroup.add(loungeWallLeft);

  // Low modern divider counter / USB-C charging bar separating Vending Plaza and Lounge
  const chargeBar = new THREE.Mesh(new THREE.BoxGeometry(3.55, 1.02, 0.62), wallWhiteMat);
  chargeBar.position.set(6.85, 0.56, 1.45);
  chargeBar.castShadow = true;
  chargeBar.receiveShadow = true;
  loungeGroup.add(chargeBar);

  const chargeBarTop = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.08, 0.72), darkMetalMat);
  chargeBarTop.position.set(6.85, 1.09, 1.45);
  loungeGroup.add(chargeBarTop);

  // Glowing cyan USB-C power strip along the charging bar
  const usbStrip = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.05, 0.08), cyanCoveMat);
  usbStrip.position.set(6.85, 1.15, 1.45);
  loungeGroup.add(usbStrip);

  // 2 Compact Barstools tucked neatly on the lounge side of the charging bar
  for (const bx of [6.1, 7.55]) {
    const stoolTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.24, 0.07, 16),
      new THREE.MeshStandardMaterial({ color: 0x008b94, roughness: 0.56 }),
    );
    stoolTop.position.set(bx, 0.76, 2.02);
    stoolTop.castShadow = true;
    loungeGroup.add(stoolTop);
    const stoolLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.68, 10), chromeMat);
    stoolLeg.position.set(bx, 0.4, 2.02);
    loungeGroup.add(stoolLeg);
  }

  // Elevated Lounge Sign supported by sleek steel posts from the charging bar
  for (const px of [5.85, 7.85]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.12, 0.07), darkMetalMat);
    post.position.set(px, 1.66, 1.45);
    loungeGroup.add(post);
  }
  const loungeSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 0.6, 0.1),
    new THREE.MeshStandardMaterial({
      map: signLounge,
      emissive: 0x0d9488,
      emissiveMap: signLounge,
      emissiveIntensity: 0.42,
    }),
  );
  loungeSign.position.set(6.85, 2.28, 1.45);
  loungeGroup.add(loungeSign);

  // 3 EXTRA Automated Vending Machines along the right outer wall (7 total vending units!)
  for (let v = 0; v < 3; v++) {
    const vz = 1.65 + v * 1.45;
    const machine = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 2.22, 1.24),
      v % 2 === 0
        ? new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.42 })
        : darkMetalMat,
    );
    machine.position.set(9.18, 1.2, vz);
    machine.castShadow = true;
    loungeGroup.add(machine);

    const frontGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 1.62),
      new THREE.MeshStandardMaterial({
        map: vendTex,
        emissive: 0x99f6e4,
        emissiveMap: vendTex,
        emissiveIntensity: 0.56,
        roughness: 0.15,
      }),
    );
    frontGlass.rotation.y = -Math.PI / 2;
    frontGlass.position.set(8.7, 1.3, vz);
    loungeGroup.add(frontGlass);
  }

  // Soft woven area rug anchoring the cozy lounge seating zone
  const loungeRug = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 0.03, 3.6),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.92, metalness: 0.02 }),
  );
  loungeRug.position.set(6.75, 0.105, 4.55);
  loungeRug.receiveShadow = true;
  loungeGroup.add(loungeRug);

  // Two plush modern minimalist sofas facing each other across a low coffee table
  const sofaFabricMat = new THREE.MeshStandardMaterial({ color: 0x076772, roughness: 0.78 });
  const cushionAccentMat = new THREE.MeshStandardMaterial({ color: 0x26e8e2, emissive: 0x00b8b5, emissiveIntensity: 0.06, roughness: 0.74 });

  const buildSofa = (sx: number, sz: number, faceDir: number) => {
    const sofa = new THREE.Group();
    sofa.position.set(sx, 0.12, sz);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.16, 0.82), floorWoodMat);
    base.position.y = 0.08;
    base.castShadow = true;
    sofa.add(base);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.76), sofaFabricMat);
    seat.position.y = 0.28;
    seat.castShadow = true;
    sofa.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.48, 0.18), sofaFabricMat);
    back.position.set(0, 0.54, faceDir * -0.29);
    back.castShadow = true;
    sofa.add(back);
    for (const px of [-0.62, 0.62]) {
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.12), cushionAccentMat);
      pillow.position.set(px, 0.5, faceDir * -0.14);
      pillow.rotation.x = faceDir * 0.2;
      sofa.add(pillow);
    }
    return sofa;
  };

  loungeGroup.add(buildSofa(6.72, 3.25, 1));
  loungeGroup.add(buildSofa(6.72, 5.85, -1));

  // Low oak coffee table with warm ambient desk lantern
  const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.74), floorWoodMat);
  coffeeTable.position.set(6.72, 0.48, 4.55);
  coffeeTable.castShadow = true;
  loungeGroup.add(coffeeTable);
  for (const lx of [6.18, 7.26]) {
    for (const lz of [4.28, 4.82]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8), darkMetalMat);
      leg.position.set(lx, 0.28, lz);
      loungeGroup.add(leg);
    }
  }
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.22, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    }),
  );
  lantern.position.set(6.72, 0.63, 4.55);
  loungeGroup.add(lantern);

  // Corner indoor potted plant near entrance side of lounge
  const loungePot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.22, 0.52, 14),
    wallWhiteMat,
  );
  loungePot.position.set(9.1, 0.36, 6.25);
  loungePot.castShadow = true;
  loungeGroup.add(loungePot);
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.78 });
  for (const [fx, fy, fz, fr] of [
    [9.1, 0.92, 6.25, 0.36],
    [8.94, 1.12, 6.18, 0.24],
    [9.25, 1.06, 6.32, 0.22],
  ]) {
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(fr, 0), foliageMat);
    leaf.position.set(fx, fy, fz);
    leaf.castShadow = true;
    loungeGroup.add(leaf);
  }

  makeClickableHitbox([4.7, 2.6, 6.2], [7.45, 1.3, 4.5], 'recharge-lounge', loungeGroup, clickables);

  // --- 7. ZONE: KURSI TUNGGU, RESEPSIONIS & CHECK-IN QR ---
  const waitingGroup = new THREE.Group();
  root.add(waitingGroup);

  // Reception Desk tucked cleanly behind waiting area
  const deskMain = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.02, 0.82), wallWhiteMat);
  deskMain.position.set(2.1, 0.57, 1.85);
  deskMain.castShadow = true;
  deskMain.receiveShadow = true;
  waitingGroup.add(deskMain);

  const deskFrontNavy = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.44, 0.1), navyFasciaMat);
  deskFrontNavy.position.set(2.1, 0.32, 2.28);
  waitingGroup.add(deskFrontNavy);

  const deskGlow = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.08, 0.12), cyanCoveMat);
  deskGlow.position.set(2.1, 0.59, 2.28);
  waitingGroup.add(deskGlow);

  const deskMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.06), darkMetalMat);
  deskMonitor.position.set(2.1, 1.32, 1.8);
  waitingGroup.add(deskMonitor);

  // 2 Neat Rows of Ergonomic Linked Waiting Chairs (8 seats inside + 4 outdoor seats)
  const chairMats = {
    seat: new THREE.MeshStandardMaterial({ color: 0x096b75, roughness: 0.64 }),
    frame: darkMetalMat,
    arm: chromeMat,
  };
  const row1 = buildWaitingChairRow(4, chairMats);
  row1.position.set(1.6, 0.06, 4.0);
  waitingGroup.add(row1);

  const row2 = buildWaitingChairRow(4, chairMats);
  row2.position.set(1.6, 0.06, 5.25);
  waitingGroup.add(row2);

  // Live Queue Display & Waiting Area Signage mounted flush onto Lounge outer wall
  const queueScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.88, 1.75),
    new THREE.MeshStandardMaterial({
      map: opsTex,
      emissive: 0x14b8a6,
      emissiveMap: opsTex,
      emissiveIntensity: 0.52,
    }),
  );
  queueScreen.position.set(4.93, 1.48, 5.2);
  waitingGroup.add(queueScreen);

  const waitingSign = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.48, 2.0),
    new THREE.MeshStandardMaterial({
      map: signWaiting,
      emissive: 0x0d9488,
      emissiveMap: signWaiting,
      emissiveIntensity: 0.36,
    }),
  );
  waitingSign.position.set(4.94, 2.18, 5.2);
  waitingGroup.add(waitingSign);

  // Entrance floor mat
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.03, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 }),
  );
  matMesh.position.set(3.45, 0.08, 6.95);
  waitingGroup.add(matMesh);

  // 3 Self Check-In QR Kiosks in Front-Left Glass Alcove
  for (let k = 0; k < 3; k++) {
    const kx = -3.0 + k * 1.42;
    const kiosk = new THREE.Group();
    kiosk.position.set(kx, 0.06, 6.75);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.66, 1.48, 0.46), wallWhiteMat);
    stand.position.y = 0.74;
    stand.castShadow = true;
    const kscreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.84),
      new THREE.MeshStandardMaterial({
        map: kioskTex,
        emissive: 0x2dd4bf,
        emissiveMap: kioskTex,
        emissiveIntensity: 0.55,
      }),
    );
    kscreen.position.set(0, 1.08, 0.24);
    kscreen.rotation.x = -0.18;
    kiosk.add(stand, kscreen);
    waitingGroup.add(kiosk);
  }

  makeClickableHitbox([5.4, 2.3, 5.2], [2.0, 1.15, 4.3], 'waiting-area', waitingGroup, clickables);

  // --- 8. EXTERIOR SIDEWALK PROPS ---
  const bench = new THREE.Group();
  bench.position.set(-6.0, -0.02, 8.95);
  const bSeat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.72), floorWoodMat);
  bSeat.position.y = 0.5;
  bSeat.castShadow = true;
  const bLeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.64), slateBaseMat);
  bLeg1.position.set(-0.92, 0.24, 0);
  const bLeg2 = bLeg1.clone();
  bLeg2.position.x = 0.92;
  bench.add(bSeat, bLeg1, bLeg2);
  root.add(bench);

  for (const [tx, tz, ry] of [
    [-8.6, 8.9, 0],
    [0.6, 9.2, -0.3],
  ]) {
    const totem = new THREE.Group();
    totem.position.set(tx, -0.02, tz);
    totem.rotation.y = ry;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.2, 0.18), darkMetalMat);
    body.position.y = 1.1;
    body.castShadow = true;
    const tscreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.64, 1.4),
      new THREE.MeshStandardMaterial({
        map: kioskTex,
        emissive: 0x2dd4bf,
        emissiveMap: kioskTex,
        emissiveIntensity: 0.4,
      }),
    );
    tscreen.position.set(0, 1.25, 0.1);
    totem.add(body, tscreen);
    root.add(totem);
  }

  const bike = buildBicycle();
  bike.position.set(8.6, -0.02, 9.3);
  bike.rotation.y = Math.PI / 2;
  root.add(bike);

  const scoot1 = buildScooter(0x00e5df);
  scoot1.position.set(5.4, -0.02, 9.45);
  scoot1.rotation.y = -0.35;
  root.add(scoot1);

  const scoot2 = buildScooter(0x087580);
  scoot2.position.set(6.75, -0.02, 9.45);
  scoot2.rotation.y = -0.3;
  root.add(scoot2);

  const scoot3 = buildScooter(0x00b8c4);
  scoot3.position.set(-10.95, -0.02, 2.2);
  scoot3.rotation.y = Math.PI / 2;
  root.add(scoot3);

  const plantCoords: Array<[number, number, number, number]> = [
    [-9.2, 0.06, 0.5, 1.15],
    [-9.2, 0.06, 6.2, 1.1],
    [-3.7, 0.06, 6.8, 0.95],
    [9.1, 0.08, 6.9, 1.1],
    [5.8, 0.08, 0.3, 0.92],
    [-10.9, -0.02, -4.5, 1.1],
    [-10.9, -0.02, -2.5, 0.95],
    [-4.3, -0.02, 9.3, 0.9],
    [10.9, -0.02, 2.4, 1.0],
    [10.9, -0.02, 4.6, 0.92],
  ];
  plantCoords.forEach(([px, py, pz, s]) => {
    const p = buildPottedPlant(s, plantMats);
    p.position.set(px, py, pz);
    root.add(p);
  });

  // --- 9. LIVING STYLIZED ACTORS ---
  const runner = buildStylizedPerson(0x008c96, 0x0f172a);
  runner.position.set(-3.6, 0.06, -1.0);
  runner.rotation.y = Math.PI / 2;
  root.add(runner);
  actors.push({ group: runner, baseX: -3.6, baseZ: -1.0, phase: 0, mode: 'walk_x', amplitude: 1.5, speed: 0.68 });

  const commuter = buildStylizedPerson(0xf0fcfc, 0x085f6b);
  commuter.position.set(-1.3, 0.06, 5.8);
  root.add(commuter);
  actors.push({ group: commuter, baseX: -1.3, baseZ: 5.8, phase: 1.4, mode: 'walk_z', amplitude: 0.55, speed: 0.5 });

  const staff = buildStylizedPerson(0x065c66, 0x1e293b);
  staff.position.set(2.1, 0.06, 1.05);
  root.add(staff);
  actors.push({ group: staff, baseX: 2.1, baseZ: 1.05, phase: 0.5, mode: 'bob', amplitude: 0.03, speed: 1.6 });

  const guest = buildStylizedPerson(0x00cfc9, 0x1e293b);
  guest.position.set(7.4, 0.06, -3.5);
  guest.rotation.y = Math.PI / 2;
  root.add(guest);
  actors.push({ group: guest, baseX: 7.4, baseZ: -3.5, phase: 2.1, mode: 'bob', amplitude: 0.03, speed: 1.4 });

  // --- 10. SELECTION RING ---
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.38, 32),
    new THREE.MeshBasicMaterial({
      color: 0x00fff0,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
    }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.set(0, 0.14, 0);
  selectionRing.visible = false;
  root.add(selectionRing);

  // --- 11. INTERIOR PRACTICAL LIGHTS ---
  const pLobby = new THREE.PointLight(0xfff1d6, 12, 16, 1.6);
  pLobby.position.set(2.5, 2.8, 4.2);
  root.add(pLobby);
  const pVending = new THREE.PointLight(0xdff6ff, 14, 14, 1.6);
  pVending.position.set(7.2, 2.9, -4.6);
  root.add(pVending);
  const pShower = new THREE.PointLight(0x7dd3fc, 10, 18, 1.6);
  pShower.position.set(-1.5, 2.8, -4.3);
  root.add(pShower);
  const pLounge = new THREE.PointLight(0xffedd5, 12, 14, 1.6);
  pLounge.position.set(7.2, 2.6, 4.4);
  root.add(pLounge);
  interiorLights.push(pLobby, pVending, pShower, pLounge);

  return {
    root,
    clickables,
    booths,
    selectionRing,
    actors,
    coveMaterials,
    interiorLights,
    disposables,
    anisotropy,
  };
}

export function updateBoothStatusVisual(
  handle: BoothVisualHandle,
  status: BoothStatus,
  anisotropy: number,
): void {
  if (handle.lastStatus === status) return;
  handle.lastStatus = status;
  const col = getStatusColor(status);
  handle.ledMat.color.setHex(col.num);
  handle.ledMat.emissive.setHex(col.num);
  handle.floorGlowMat.color.setHex(col.num);
  handle.floorGlowMat.emissive.setHex(col.num);

  const oldMap = handle.badgeSprite.material.map;
  const newTex = createBoothBadgeTexture(handle.badgeLabel, col.hex, anisotropy);
  handle.badgeSprite.material.map = newTex;
  handle.badgeSprite.material.needsUpdate = true;
  if (oldMap) oldMap.dispose();

  handle.steamParticles.forEach((p) => {
    p.visible = status === 'occupied';
  });
}
