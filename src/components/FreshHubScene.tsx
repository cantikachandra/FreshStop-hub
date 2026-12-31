import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { HubZone } from '../types.ts';
import {
  buildFreshHubScene,
  updateBoothStatusVisual,
  type FreshHubSceneRefs,
} from '../three/sceneBuilder.ts';

export type CameraPresetKey =
  | 'overview'
  | 'shower'
  | 'locker'
  | 'vending'
  | 'lounge'
  | 'waiting'
  | 'reset';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [-19, 18.5, 22], target: [0.2, 0.2, 0.6] },
  shower: { pos: [-1.4, 12.8, 6.2], target: [-1.4, 1.0, -4.4] },
  locker: { pos: [-15.5, 9.8, 12.2], target: [-5.2, 1.0, 3.2] },
  vending: { pos: [14.5, 9.2, 4.4], target: [7.1, 1.2, -4.3] },
  lounge: { pos: [14.2, 9.5, 11.4], target: [7.4, 0.9, 4.2] },
  waiting: { pos: [1.5, 9.5, 14.2], target: [2.2, 0.9, 4.2] },
  reset: { pos: [-19, 18.5, 22], target: [0.2, 0.2, 0.6] },
};

const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _pointer = new THREE.Vector2();
const _bgDay = new THREE.Color(0xcbeae9);
const _bgNight = new THREE.Color(0x04262e);
const _skyDay = new THREE.Color(0xdffaf9);
const _skyNight = new THREE.Color(0x0d7c87);
const _groundDay = new THREE.Color(0x7cb7b5);
const _groundNight = new THREE.Color(0x031a20);

interface FreshHubSceneProps {
  zones: HubZone[];
  selectedZoneId: string | null;
  cameraPreset: { key: CameraPresetKey; nonce: number };
  nightMode: boolean;
  onSelectZone: (zoneId: string | null) => void;
}

export function FreshHubScene({
  zones,
  selectedZoneId,
  cameraPreset,
  nightMode,
  onSelectZone,
}: FreshHubSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const refsRef = useRef<FreshHubSceneRefs | null>(null);
  const zonesRef = useRef<HubZone[]>(zones);
  const selectedRef = useRef<string | null>(selectedZoneId);
  const nightRef = useRef<boolean>(nightMode);
  const onSelectRef = useRef(onSelectZone);
  const transitionRef = useRef<{ active: boolean; key: CameraPresetKey }>({
    active: false,
    key: 'overview',
  });
  const [contextLost, setContextLost] = useState(false);

  zonesRef.current = zones;
  selectedRef.current = selectedZoneId;
  nightRef.current = nightMode;
  onSelectRef.current = onSelectZone;

  useEffect(() => {
    transitionRef.current = { active: true, key: cameraPreset.key };
  }, [cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.background = _bgDay.clone();
    scene.fog = new THREE.Fog(0xcbeae9, 44, 92);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      34,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      140,
    );
    camera.position.set(...CAMERA_PRESETS.overview.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minPolarAngle = 0.25;
    controls.minDistance = 8;
    controls.maxDistance = 48;
    controls.update();

    controls.addEventListener('start', () => {
      transitionRef.current.active = false;
    });

    // Studio 3-point lighting rig balanced for gradient tosca depth
    const hemi = new THREE.HemisphereLight(0xdffaf9, 0x7cb7b5, 0.88);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.68);
    keyLight.position.set(-16, 26, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 6;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x00f5eb, 0.62);
    rimLight.position.set(18, 12, -16);
    scene.add(rimLight);

    const anisotropy = renderer.capabilities.getMaxAnisotropy();
    const hubRefs = buildFreshHubScene(anisotropy, isSoftwareGl);
    scene.add(hubRefs.root);
    refsRef.current = hubRefs;

    // Initial booth status sync
    zonesRef.current.forEach((z) => {
      const handle = hubRefs.booths.get(z.id);
      if (handle) updateBoothStatusVisual(handle, z.status, anisotropy);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting interaction (drag-safe click + throttled hover)
    const raycaster = new THREE.Raycaster();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverTs = 0;

    const getHitZoneId = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(hubRefs.clickables, false);
      if (hits.length === 0) return null;
      return String(hits[0].object.userData.zoneId ?? '') || null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (dist > 6) return;
      const hitId = getHitZoneId(e.clientX, e.clientY);
      onSelectRef.current(hitId);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverTs < 65) return;
      lastHoverTs = now;
      const hitId = getHitZoneId(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Frame pacing loop (software-WebGL safe)
    let disposed = false;
    let frameId = 0;
    let prevTime = performance.now();
    let elapsed = 0;
    let nightLerp = nightRef.current ? 1 : 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += dt;

      // Sync real-time zone status colors & badges
      zonesRef.current.forEach((z) => {
        const handle = hubRefs.booths.get(z.id);
        if (handle) {
          updateBoothStatusVisual(handle, z.status, anisotropy);
          if (z.status === 'occupied') {
            handle.steamParticles.forEach((p, idx) => {
              p.position.y = 0.8 + ((elapsed * 0.45 + idx * 0.45) % 1.6);
              p.scale.setScalar(0.85 + Math.sin(elapsed * 2 + idx) * 0.2);
            });
          }
        }
      });

      // Update selection ring position
      const selId = selectedRef.current;
      if (selId) {
        const hitMesh = hubRefs.clickables.find((c) => c.userData.zoneId === selId);
        if (hitMesh) {
          hubRefs.selectionRing.visible = true;
          hubRefs.selectionRing.position.set(hitMesh.position.x, 0.14, hitMesh.position.z);
          const isLarge =
            selId === 'smart-locker' ||
            selId === 'vending-station' ||
            selId === 'recharge-lounge' ||
            selId === 'waiting-area';
          const baseScale = isLarge ? 2.4 : 1.05;
          hubRefs.selectionRing.scale.setScalar(baseScale + Math.sin(elapsed * 3) * 0.04);
        }
      } else {
        hubRefs.selectionRing.visible = false;
      }

      // Smooth living actors
      hubRefs.actors.forEach((actor) => {
        const t = elapsed * actor.speed + actor.phase;
        if (actor.mode === 'walk_x') {
          actor.group.position.x = actor.baseX + Math.sin(t) * actor.amplitude;
          actor.group.rotation.y = Math.cos(t) >= 0 ? Math.PI / 2 : -Math.PI / 2;
        } else if (actor.mode === 'walk_z') {
          actor.group.position.z = actor.baseZ + Math.sin(t) * actor.amplitude;
          actor.group.rotation.y = Math.cos(t) >= 0 ? 0 : Math.PI;
        } else {
          actor.group.position.y = 0.06 + Math.abs(Math.sin(t)) * actor.amplitude;
        }
      });

      // Smooth day/night lighting interpolation
      const targetNight = nightRef.current ? 1 : 0;
      nightLerp = THREE.MathUtils.damp(nightLerp, targetNight, 4.5, dt);
      (scene.background as THREE.Color).lerpColors(_bgDay, _bgNight, nightLerp);
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      hemi.color.lerpColors(_skyDay, _skyNight, nightLerp);
      hemi.groundColor.lerpColors(_groundDay, _groundNight, nightLerp);
      hemi.intensity = THREE.MathUtils.lerp(0.88, 0.32, nightLerp);
      keyLight.intensity = THREE.MathUtils.lerp(1.68, 0.36, nightLerp);
      rimLight.intensity = THREE.MathUtils.lerp(0.62, 1.05, nightLerp);
      renderer.toneMappingExposure = THREE.MathUtils.lerp(1.06, 0.96, nightLerp);

      hubRefs.interiorLights.forEach((pt, idx) => {
        const dayVal = idx < 2 ? 2.5 : 1.8;
        const nightVal = idx < 2 ? 28 : 22;
        pt.intensity = THREE.MathUtils.lerp(dayVal, nightVal, nightLerp);
      });
      hubRefs.coveMaterials.forEach((mat) => {
        mat.emissiveIntensity = THREE.MathUtils.lerp(1.35, 2.3, nightLerp);
      });

      // Smooth camera preset damping
      if (transitionRef.current.active) {
        const preset = CAMERA_PRESETS[transitionRef.current.key];
        _targetPos.set(...preset.pos);
        _targetLook.set(...preset.target);
        const k = isSoftwareGl ? 10 : 5.2;
        const alpha = 1 - Math.exp(-k * dt);
        camera.position.lerp(_targetPos, alpha);
        controls.target.lerp(_targetLook, alpha);
        if (camera.position.distanceTo(_targetPos) < 0.08 && controls.target.distanceTo(_targetLook) < 0.08) {
          transitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envTarget.dispose();
      hubRefs.disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#DCFAF9] dark:bg-[#083B47] p-6 text-center">
        <div className="hud-glass max-w-md rounded-2xl p-6">
          <img
            src="/assets/aistudio/Gemini_Generated_Image_c2cd0a6bfd115240_7a95b2d4.jpeg"
            alt="FreshHub 3D Preview"
            className="mb-4 w-full rounded-xl object-cover"
            referrerPolicy="no-referrer"
          />
          <p className="text-sm font-medium text-[#007E8A] dark:text-cyan-100">
            Konteks WebGL sedang dipulihkan. Gunakan pratinjau di atas sambil menunggu tampilan 3D aktif kembali.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="h-full w-full touch-none select-none overflow-hidden"
      aria-label="Model 3D Interaktif FreshHub Digital Twin"
    />
  );
}
