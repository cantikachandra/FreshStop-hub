import * as THREE from 'three';
import type { BoothStatus } from '../types.ts';
import {
  createBoothBadgeTexture,
  createFreshHubSignTexture,
  createKioskScreenTexture,
  createLockerFrontTexture,
  createScreenAnalyticsTexture,
  createTileTexture,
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
    return { hex: '#10B981', num: 0x10b981, glow: 0x38bdf8 };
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

function buildPottedPlant(scale = 1, mats: { pot: THREE.Material; soil: THREE.Material; leafA: THREE.Material; leafB: THREE.Material }): THREE.Group {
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

  // Layered leaves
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

function buildStylizedPerson(shirtColor: number, pantsColor: number, skinColor = 0xe8be9e): THREE.Group {
  const g = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.72, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.8, metalness: 0.02 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65, metalness: 0.0 });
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

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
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
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.32, metalness: 0.5 });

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
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.05 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.3, metalness: 0.72 });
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
  const tileSidewalk = createTileTexture('#DDE4EC', '#B8C4D4', 4, anisotropy, [8, 8]);
  const tileFloorMain = createTileTexture('#EEF3F8', '#CBD5E1', 4, anisotropy, [6, 5]);
  const tileShowerWall = createTileTexture('#F4F8FB', '#DCE6F0', 4, anisotropy, [2, 2]);
  const woodTex = createWoodTexture(anisotropy, [2, 1]);
  const signTex = createFreshHubSignTexture(anisotropy);
  const lockerTex = createLockerFrontTexture(anisotropy);
  const opsTex = createScreenAnalyticsTexture('ops', anisotropy);
  const menuTex = createScreenAnalyticsTexture('menu', anisotropy);
  const vendTex = createScreenAnalyticsTexture('vending', anisotropy);
  const kioskTex = createKioskScreenTexture(anisotropy);

  disposables.push(
    tileSidewalk,
    tileFloorMain,
    tileShowerWall,
    woodTex,
    signTex,
    lockerTex,
    opsTex,
    menuTex,
    vendTex,
    kioskTex,
  );

  // Materials Library (varied roughness & metalness across adjacent parts)
  const wallWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.72, metalness: 0.04 });
  const wallTileMat = new THREE.MeshStandardMaterial({ map: tileShowerWall, roughness: 0.35, metalness: 0.08 });
  const navyFasciaMat = new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.28, metalness: 0.38 });
  const slateBaseMat = new THREE.MeshStandardMaterial({ color: 0x5c6877, roughness: 0.88, metalness: 0.05 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: tileSidewalk, roughness: 0.82, metalness: 0.03 });
  const floorMainMat = new THREE.MeshStandardMaterial({ map: tileFloorMain, roughness: 0.42, metalness: 0.05 });
  const floorWoodMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.56, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.16, metalness: 0.92 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1a283a, roughness: 0.32, metalness: 0.72 });
  const lockerMat = new THREE.MeshStandardMaterial({ map: lockerTex, roughness: 0.36, metalness: 0.32 });
  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0xd5dfe9, roughness: 0.48, metalness: 0.24 });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8f3ff,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: isSoftwareGl ? 0.3 : 0.34,
    depthWrite: false,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const cyanCoveMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.35,
    roughness: 0.25,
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

  // Soft ground contact shadow beneath the whole isometric plinth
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

  // Interior Main Floor (offset Y >= 0.02 above sidewalk to prevent Z-fighting)
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(20.0, 0.08, 16.0), floorMainMat);
  mainFloor.position.set(0, 0.02, 0);
  mainFloor.receiveShadow = true;
  root.add(mainFloor);

  // Warm wood floor overlay in Brew Bar & Lounge
  const woodFloorBrew = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.03, 15.2), floorWoodMat);
  woodFloorBrew.position.set(6.9, 0.075, 0.1);
  woodFloorBrew.receiveShadow = true;
  root.add(woodFloorBrew);

  // --- 2. CUTAWAY PERIMETER WALLS, NAVY FASCIA & CYAN LED COVE ---
  const wallH = 3.6;
  const wallThick = 0.38;

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(20.38, wallH, wallThick), wallWhiteMat);
  backWall.position.set(0, wallH / 2 + 0.04, -8.0);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  root.add(backWall);

  // Back navy fascia + cyan cove
  const backFascia = new THREE.Mesh(new THREE.BoxGeometry(20.5, 0.68, 0.44), navyFasciaMat);
  backFascia.position.set(0, wallH - 0.18, -8.02);
  root.add(backFascia);

  const backCove = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.09, 0.09), cyanCoveMat);
  backCove.position.set(0, wallH - 0.58, -7.76);
  root.add(backCove);

  // Left wall
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, 16.1), wallWhiteMat);
  leftWall.position.set(-10.0, wallH / 2 + 0.04, 0.0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const leftFascia = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 16.2), navyFasciaMat);
  leftFascia.position.set(-10.02, wallH - 0.18, 0.0);
  root.add(leftFascia);

  const leftCove = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 15.5), cyanCoveMat);
  leftCove.position.set(-9.76, wallH - 0.58, 0.0);
  root.add(leftCove);

  // Right wall (back solid section + front glass curtain)
  const rightWallSolid = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, 9.6), wallWhiteMat);
  rightWallSolid.position.set(10.0, wallH / 2 + 0.04, -3.2);
  rightWallSolid.castShadow = true;
  rightWallSolid.receiveShadow = true;
  root.add(rightWallSolid);

  const rightFascia = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.68, 16.2), navyFasciaMat);
  rightFascia.position.set(10.02, wallH - 0.18, 0.0);
  root.add(rightFascia);

  const rightCove = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 15.4), cyanCoveMat);
  rightCove.position.set(9.76, wallH - 0.58, 0.0);
  root.add(rightCove);

  // Front-right glass lounge curtain wall
  const rightGlass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.8, 6.2), glassMat);
  rightGlass.position.set(10.0, 1.48, 4.7);
  rightGlass.renderOrder = 2;
  root.add(rightGlass);

  // Front facade header fascia + Entrance Signboard ("FreshHub — Refresh. Recharge. Go!")
  const frontFasciaRight = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.92, 0.44), navyFasciaMat);
  frontFasciaRight.position.set(4.8, 3.35, 8.0);
  frontFasciaRight.castShadow = true;
  root.add(frontFasciaRight);

  const frontCoveBottom = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.08, 0.48), cyanCoveMat);
  frontCoveBottom.position.set(4.8, 2.88, 8.0);
  root.add(frontCoveBottom);

  // Signboard panel on front facade
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    emissive: 0x1e6ea8,
    emissiveMap: signTex,
    emissiveIntensity: 0.72,
    roughness: 0.25,
    metalness: 0.2,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.48, 0.22), signMat);
  signBoard.position.set(4.5, 3.45, 8.26);
  signBoard.castShadow = true;
  root.add(signBoard);
  coveMaterials.push(signMat);

  // Glass sliding entrance doors & window corner alcove
  const entranceGlass = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.75, 0.08), glassMat);
  entranceGlass.position.set(3.2, 1.45, 8.0);
  entranceGlass.renderOrder = 2;
  root.add(entranceGlass);

  const loungeFrontGlass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.75, 0.08), glassMat);
  loungeFrontGlass.position.set(7.6, 1.45, 8.0);
  loungeFrontGlass.renderOrder = 2;
  root.add(loungeFrontGlass);

  // Vertical mullions around entrance
  for (const x of [1.25, 3.2, 5.15, 9.92]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.82, 0.16), darkMetalMat);
    mullion.position.set(x, 1.46, 8.0);
    mullion.castShadow = true;
    root.add(mullion);
  }

  // Front-left corner kiosk glass alcove (matching reference image!)
  const alcoveFascia = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.68, 0.42), navyFasciaMat);
  alcoveFascia.position.set(-1.55, 3.12, 8.0);
  root.add(alcoveFascia);
  const alcoveSideFascia = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 3.4), navyFasciaMat);
  alcoveSideFascia.position.set(-4.15, 3.12, 6.4);
  root.add(alcoveSideFascia);
  const alcoveGlassFront = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 0.08), glassMat);
  alcoveGlassFront.position.set(-1.55, 1.48, 8.0);
  root.add(alcoveGlassFront);
  const alcoveLowWall = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.65, 0.24), wallWhiteMat);
  alcoveLowWall.position.set(-1.55, 0.36, 8.0);
  root.add(alcoveLowWall);
  const alcoveCove = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.07, 0.09), cyanCoveMat);
  alcoveCove.position.set(-1.55, 2.75, 8.15);
  root.add(alcoveCove);

  // --- 3. ZONE: 8 SMART SHOWER BOOTHS (Bilik 1–8) ---
  const showerWingGroup = new THREE.Group();
  root.add(showerWingGroup);

  // Outer wing dividing wall from locker area
  const showerLeftDivider = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.9, 8.0), wallWhiteMat);
  showerLeftDivider.position.set(-6.55, 1.49, -3.85);
  showerLeftDivider.castShadow = true;
  showerLeftDivider.receiveShadow = true;
  showerWingGroup.add(showerLeftDivider);

  // Divider wall separating showers from Brew Bar
  const showerRightDivider = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.9, 7.6), wallWhiteMat);
  showerRightDivider.position.set(3.85, 1.49, -4.05);
  showerRightDivider.castShadow = true;
  showerRightDivider.receiveShadow = true;
  showerWingGroup.add(showerRightDivider);

  const buildShowerBooth = (
    id: string,
    label: string,
    centerX: number,
    centerZ: number,
    facingDir: 1 | -1, // 1 = faces +Z, -1 = faces -Z
    wallHeight: number,
  ) => {
    const boothGroup = new THREE.Group();
    boothGroup.position.set(centerX, 0.06, centerZ);
    const w = 2.4;
    const d = 2.4;

    // Divider walls (left & right)
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallHeight, d), wallTileMat);
    sideL.position.set(-w / 2, wallHeight / 2, 0);
    sideL.castShadow = true;
    sideL.receiveShadow = true;
    boothGroup.add(sideL);

    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.14, wallHeight, d), wallTileMat);
    sideR.position.set(w / 2, wallHeight / 2, 0);
    sideR.castShadow = true;
    sideR.receiveShadow = true;
    boothGroup.add(sideR);

    // Booth base tray
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.14, 0.08, d - 0.14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.08 }),
    );
    tray.position.y = 0.04;
    tray.receiveShadow = true;
    boothGroup.add(tray);

    // Status floor glow edge
    const floorGlowMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const floorGlow = new THREE.Mesh(new THREE.BoxGeometry(w - 0.28, 0.05, 0.14), floorGlowMat);
    floorGlow.position.set(0, 0.09, facingDir * (d / 2 - 0.16));
    boothGroup.add(floorGlow);

    // Stainless drain grate
    const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 12), chromeMat);
    drain.position.set(0, 0.09, -facingDir * 0.45);
    boothGroup.add(drain);

    // Showerhead arm & rainfall disc
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.56, 8), chromeMat);
    arm.rotation.x = Math.PI / 2;
    arm.position.set(0, wallHeight - 0.34, -facingDir * (d / 2 - 0.34));
    boothGroup.add(arm);

    const headDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.05, 16), chromeMat);
    headDisc.position.set(0, wallHeight - 0.38, -facingDir * (d / 2 - 0.58));
    headDisc.castShadow = true;
    boothGroup.add(headDisc);

    // Digital smart control pad on wall
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.08), darkMetalMat);
    pad.position.set(0.55, 1.38, -facingDir * (d / 2 - 0.18));
    boothGroup.add(pad);

    // Frosted glass front door
    const door = new THREE.Mesh(new THREE.BoxGeometry(w - 0.36, wallHeight - 0.28, 0.06), glassMat);
    door.position.set(0, (wallHeight - 0.28) / 2 + 0.08, facingDir * (d / 2 - 0.06));
    door.renderOrder = 2;
    boothGroup.add(door);

    // Brushed aluminum door handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.48, 8), chromeMat);
    handle.position.set(-0.62, 1.22, facingDir * (d / 2 + 0.02));
    boothGroup.add(handle);

    // Real-time LED status header bar on top of door
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(w - 0.22, 0.14, 0.16), ledMat);
    ledBar.position.set(0, wallHeight - 0.06, facingDir * (d / 2 - 0.04));
    boothGroup.add(ledBar);

    // Floating crisp status badge sprite
    const badgeTex = createBoothBadgeTexture(label, '#10B981', anisotropy);
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true, depthTest: false });
    const badgeSprite = new THREE.Sprite(badgeMat);
    badgeSprite.scale.set(1.18, 0.7, 1);
    badgeSprite.position.set(0, wallHeight + 0.56, facingDir * (d * 0.25));
    badgeSprite.renderOrder = 10;
    boothGroup.add(badgeSprite);

    // Subtle steam wisps (visible when occupied)
    const steamParticles: THREE.Mesh[] = [];
    const steamGeo = new THREE.SphereGeometry(0.24, 8, 8);
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.22, depthWrite: false });
    for (let s = 0; s < 3; s++) {
      const p = new THREE.Mesh(steamGeo, steamMat);
      p.position.set((s - 1) * 0.42, 0.8 + s * 0.55, 0);
      p.visible = false;
      boothGroup.add(p);
      steamParticles.push(p);
    }

    showerWingGroup.add(boothGroup);
    makeClickableHitbox([w, wallHeight + 0.8, d], [centerX, wallHeight / 2 + 0.2, centerZ], id, showerWingGroup, clickables);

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

  // Row A: Bilik 1–4 against back wall (facing +Z)
  const xs = [-5.0, -2.55, -0.1, 2.35];
  xs.forEach((x, idx) => {
    buildShowerBooth(`bilik-${idx + 1}`, `B${idx + 1}`, x, -6.55, 1, 2.75);
  });

  // Row B: Bilik 5–8 across corridor (facing -Z toward corridor, shorter front glass so all 8 are legible!)
  xs.forEach((x, idx) => {
    buildShowerBooth(`bilik-${idx + 5}`, `B${idx + 5}`, x, -2.1, -1, 2.1);
  });

  // Compact dividing back panel between Row B back and locker hall
  const midShowerScreen = new THREE.Mesh(new THREE.BoxGeometry(10.0, 2.1, 0.16), wallWhiteMat);
  midShowerScreen.position.set(-1.32, 1.1, -0.84);
  midShowerScreen.castShadow = true;
  midShowerScreen.receiveShadow = true;
  showerWingGroup.add(midShowerScreen);

  // Grooming Vanity Mirrors next to shower corridor
  const vanityCounter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.88, 0.58), floorWoodMat);
  vanityCounter.position.set(1.2, 0.48, -0.38);
  vanityCounter.castShadow = true;
  root.add(vanityCounter);
  for (const vx of [0.55, 1.85]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.05, 0.06), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.08, metalness: 0.9 }));
    mirror.position.set(vx, 1.48, -0.71);
    root.add(mirror);
    const mirrorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.07), cyanCoveMat);
    mirrorGlow.position.set(vx, 2.04, -0.69);
    root.add(mirrorGlow);
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.54, 12), floorWoodMat);
    stool.position.set(vx, 0.31, 0.25);
    root.add(stool);
  }

  // --- 4. ZONE: SMART LOCKER DIGITAL (3 Modular Banks + Tech Ops Wall) ---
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

    // Glowing cyan under-plinth strip
    const underGlow = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 4.46), cyanCoveMat);
    underGlow.position.y = 0.05;
    bank.add(underGlow);

    // Main locker body
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.02, 4.4), [
      lockerMat, // +x doors
      lockerMat, // -x doors
      lockerBodyMat,
      lockerBodyMat,
      lockerBodyMat,
      lockerBodyMat,
    ]);
    body.position.y = 1.1;
    body.castShadow = true;
    body.receiveShadow = true;
    bank.add(body);

    // Embedded black touchscreen terminal in center of locker bank
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.62, 0.52), new THREE.MeshStandardMaterial({ map: kioskTex, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.2 }));
    screen.position.y = 1.24;
    bank.add(screen);

    lockerGroup.add(bank);
  });

  // Left-wall AI Operations Wall (matching dual dark screens in reference!)
  for (const sz of [-4.6, -2.0]) {
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.38, 2.2), darkMetalMat);
    screenFrame.position.set(-9.72, 1.98, sz);
    root.add(screenFrame);
    const display = new THREE.Mesh(
      new THREE.PlaneGeometry(2.04, 1.22),
      new THREE.MeshStandardMaterial({ map: opsTex, emissive: 0x0284c7, emissiveMap: opsTex, emissiveIntensity: 0.65, roughness: 0.15 }),
    );
    display.rotation.y = Math.PI / 2;
    display.position.set(-9.63, 1.98, sz);
    root.add(display);
  }
  const opsDesk = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.92, 5.4), wallWhiteMat);
  opsDesk.position.set(-9.25, 0.5, -3.2);
  opsDesk.castShadow = true;
  root.add(opsDesk);

  makeClickableHitbox([6.6, 2.4, 5.2], [-5.2, 1.25, 3.25], 'smart-locker', lockerGroup, clickables);

  // --- 5. ZONE: BREW BAR & VENDING MACHINES ---
  const brewGroup = new THREE.Group();
  root.add(brewGroup);

  // L-shaped Navy & Wood Brew Bar Counter
  const barFront = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.04, 0.82), navyFasciaMat);
  barFront.position.set(6.0, 0.6, -3.8);
  barFront.castShadow = true;
  barFront.receiveShadow = true;
  brewGroup.add(barFront);

  const barSide = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.04, 3.1), navyFasciaMat);
  barSide.position.set(4.5, 0.6, -5.05);
  barSide.castShadow = true;
  brewGroup.add(barSide);

  const barTop = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.1, 0.94), floorWoodMat);
  barTop.position.set(6.0, 1.15, -3.8);
  brewGroup.add(barTop);

  // Back espresso counter & commercial machine
  const backCounter = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.96, 0.92), wallWhiteMat);
  backCounter.position.set(6.3, 0.56, -7.2);
  backCounter.castShadow = true;
  brewGroup.add(backCounter);

  // Commercial espresso machine (multi-part)
  const espressoBody = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.58, 0.56), darkMetalMat);
  espressoBody.position.set(6.8, 1.32, -7.12);
  espressoBody.castShadow = true;
  brewGroup.add(espressoBody);
  const espressoChrome = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.12), chromeMat);
  espressoChrome.position.set(6.8, 1.24, -6.82);
  brewGroup.add(espressoChrome);
  const grinder = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.44, 12), chromeMat);
  grinder.position.set(5.85, 1.25, -7.12);
  brewGroup.add(grinder);

  // Hanging Brew Bar Menu Boards
  for (const mx of [5.3, 7.2]) {
    const menu = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.96, 0.08),
      new THREE.MeshStandardMaterial({ map: menuTex, emissive: 0x0ea5e9, emissiveMap: menuTex, emissiveIntensity: 0.45 }),
    );
    menu.position.set(mx, 2.52, -7.68);
    brewGroup.add(menu);
  }

  // Bar stools & cafe table
  for (const sx of [5.2, 6.2, 7.2]) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.08, 12), floorWoodMat);
    seat.position.set(sx, 0.72, -2.95);
    brewGroup.add(seat);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.68, 8), darkMetalMat);
    leg.position.set(sx, 0.38, -2.95);
    brewGroup.add(leg);
  }

  // 3 Sleek Glowing Vending Machines against Right Wall
  for (let v = 0; v < 3; v++) {
    const vz = -5.6 + v * 1.48;
    const machine = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 2.18, 1.24),
      v === 2 ? darkMetalMat : new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.32, metalness: 0.42 }),
    );
    machine.position.set(9.18, 1.18, vz);
    machine.castShadow = true;
    brewGroup.add(machine);

    const frontGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 1.56),
      new THREE.MeshStandardMaterial({ map: vendTex, emissive: 0xbae6fd, emissiveMap: vendTex, emissiveIntensity: 0.55, roughness: 0.15 }),
    );
    frontGlass.rotation.y = -Math.PI / 2;
    frontGlass.position.set(8.7, 1.28, vz);
    brewGroup.add(frontGlass);
  }

  makeClickableHitbox([5.6, 2.8, 6.2], [7.0, 1.45, -4.4], 'brew-bar', brewGroup, clickables);

  // --- 6. ZONE: LOUNGE, LOBBY & CHECK-IN QR ---
  const lobbyGroup = new THREE.Group();
  root.add(lobbyGroup);

  // Curved Reception Desk (White + Navy + Cyan strip)
  const deskMain = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.06, 0.86), wallWhiteMat);
  deskMain.position.set(3.2, 0.6, 2.7);
  deskMain.castShadow = true;
  deskMain.receiveShadow = true;
  lobbyGroup.add(deskMain);

  const deskFrontNavy = new THREE.Mesh(new THREE.BoxGeometry(2.84, 0.46, 0.1), navyFasciaMat);
  deskFrontNavy.position.set(3.2, 0.34, 3.16);
  lobbyGroup.add(deskFrontNavy);

  const deskGlow = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.08, 0.12), cyanCoveMat);
  deskGlow.position.set(3.2, 0.62, 3.16);
  lobbyGroup.add(deskGlow);

  const deskMonitor = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.06), darkMetalMat);
  deskMonitor.position.set(3.2, 1.38, 2.65);
  lobbyGroup.add(deskMonitor);

  // Cozy Lounge Seating (Armchairs + Round Table)
  const chairMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.84 });
  for (const [cx, cz, ry] of [
    [7.4, 3.1, -Math.PI / 4],
    [8.2, 5.4, -Math.PI * 0.68],
  ]) {
    const chair = new THREE.Group();
    chair.position.set(cx, 0.09, cz);
    chair.rotation.y = ry;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.44, 1.0), chairMat);
    base.position.y = 0.28;
    base.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.68, 0.22), chairMat);
    back.position.set(0, 0.62, -0.4);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.96), chairMat);
    armL.position.set(-0.48, 0.5, 0);
    const armR = armL.clone();
    armR.position.x = 0.48;
    chair.add(base, back, armL, armR);
    lobbyGroup.add(chair);
  }
  const coffeeTable = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.58, 0.44, 18), wallWhiteMat);
  coffeeTable.position.set(6.9, 0.31, 4.4);
  coffeeTable.castShadow = true;
  lobbyGroup.add(coffeeTable);

  // Entrance floor mat
  const matMesh = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.03, 1.35), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 }));
  matMesh.position.set(3.2, 0.08, 6.85);
  lobbyGroup.add(matMesh);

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
      new THREE.MeshStandardMaterial({ map: kioskTex, emissive: 0x38bdf8, emissiveMap: kioskTex, emissiveIntensity: 0.55 }),
    );
    kscreen.position.set(0, 1.08, 0.24);
    kscreen.rotation.x = -0.18;
    kiosk.add(stand, kscreen);
    lobbyGroup.add(kiosk);
  }

  makeClickableHitbox([7.8, 2.2, 6.4], [5.4, 1.15, 4.4], 'lobby-lounge', lobbyGroup, clickables);

  // --- 7. EXTERIOR SIDEWALK PROPS (Scooters, Bike, Bench, Totems, Planters) ---
  // Outdoor wood-and-concrete bench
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

  // 2 Sleek Wayfinding Totems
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
      new THREE.MeshStandardMaterial({ map: kioskTex, emissive: 0x38bdf8, emissiveMap: kioskTex, emissiveIntensity: 0.4 }),
    );
    tscreen.position.set(0, 1.25, 0.1);
    totem.add(body, tscreen);
    root.add(totem);
  }

  // Right sidewalk bike + e-scooters
  const bike = buildBicycle();
  bike.position.set(8.6, -0.02, 9.3);
  bike.rotation.y = Math.PI / 2;
  root.add(bike);

  const scoot1 = buildScooter(0x38bdf8);
  scoot1.position.set(5.4, -0.02, 9.45);
  scoot1.rotation.y = -0.35;
  root.add(scoot1);

  const scoot2 = buildScooter(0x0f294a);
  scoot2.position.set(6.75, -0.02, 9.45);
  scoot2.rotation.y = -0.3;
  root.add(scoot2);

  // Left sidewalk e-scooter
  const scoot3 = buildScooter(0x0284c7);
  scoot3.position.set(-10.95, -0.02, 2.2);
  scoot3.rotation.y = Math.PI / 2;
  root.add(scoot3);

  // Potted plants inside & outside
  const plantCoords: Array<[number, number, number, number]> = [
    [-9.2, 0.06, 0.5, 1.15],
    [-9.2, 0.06, 6.2, 1.1],
    [-3.7, 0.06, 6.8, 0.95],
    [8.8, 0.08, 6.9, 1.2],
    [9.0, 0.08, 1.2, 0.9],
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

  // --- 8. LIVING STYLIZED ACTORS ---
  const runner = buildStylizedPerson(0x0284c7, 0x0f172a);
  runner.position.set(-1.5, 0.06, -4.35);
  runner.rotation.y = Math.PI / 2;
  root.add(runner);
  actors.push({ group: runner, baseX: -1.5, baseZ: -4.35, phase: 0, mode: 'walk_x', amplitude: 1.8, speed: 0.72 });

  const commuter = buildStylizedPerson(0xf8fafc, 0x1e3a8a);
  commuter.position.set(-3.9, 0.06, 5.4);
  root.add(commuter);
  actors.push({ group: commuter, baseX: -3.9, baseZ: 5.4, phase: 1.4, mode: 'walk_z', amplitude: 0.9, speed: 0.55 });

  const staff = buildStylizedPerson(0x0f294a, 0x334155);
  staff.position.set(3.2, 0.06, 1.85);
  root.add(staff);
  actors.push({ group: staff, baseX: 3.2, baseZ: 1.85, phase: 0.5, mode: 'bob', amplitude: 0.03, speed: 1.6 });

  const guest = buildStylizedPerson(0x38bdf8, 0x1e293b);
  guest.position.set(6.4, 0.06, -2.0);
  guest.rotation.y = Math.PI;
  root.add(guest);
  actors.push({ group: guest, baseX: 6.4, baseZ: -2.0, phase: 2.1, mode: 'bob', amplitude: 0.03, speed: 1.4 });

  // --- 9. SELECTION RING INDICATOR ---
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.38, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }),
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.set(0, 0.14, 0);
  selectionRing.visible = false;
  root.add(selectionRing);

  // --- 10. WARM INTERIOR PRACTICAL LIGHTS (for Night Mode richness) ---
  const pLobby = new THREE.PointLight(0xfff1d6, 12, 16, 1.6);
  pLobby.position.set(4.5, 2.8, 3.6);
  root.add(pLobby);
  const pBrew = new THREE.PointLight(0xffdfb0, 14, 14, 1.6);
  pBrew.position.set(7.2, 2.9, -4.6);
  root.add(pBrew);
  const pShower = new THREE.PointLight(0x7dd3fc, 10, 18, 1.6);
  pShower.position.set(-1.5, 2.8, -4.3);
  root.add(pShower);
  const pLocker = new THREE.PointLight(0x38bdf8, 10, 14, 1.6);
  pLocker.position.set(-5.2, 2.6, 3.2);
  root.add(pLocker);
  interiorLights.push(pLobby, pBrew, pShower, pLocker);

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

  // Replace sprite texture cleanly
  const oldMap = handle.badgeSprite.material.map;
  const newTex = createBoothBadgeTexture(handle.badgeLabel, col.hex, anisotropy);
  handle.badgeSprite.material.map = newTex;
  handle.badgeSprite.material.needsUpdate = true;
  if (oldMap) oldMap.dispose();

  handle.steamParticles.forEach((p) => {
    p.visible = status === 'occupied';
  });
}
