import * as THREE from 'three';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createTileTexture(
  baseHex: string,
  groutHex: string,
  cells: number,
  anisotropy: number,
  repeat: [number, number] = [4, 4],
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const step = size / cells;
  // Subtle per-tile tonal variation for architectural realism
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const shade = ((x * 7 + y * 13) % 5) * 3 - 6;
      ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(11,79,90,${-shade / 380})`;
      ctx.fillRect(x * step + 1, y * step + 1, step - 2, step - 2);
    }
  }

  ctx.strokeStyle = groutHex;
  ctx.lineWidth = 2;
  for (let i = 0; i <= cells; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  return finalizeTexture(canvas, anisotropy, true, repeat);
}

export function createWoodTexture(anisotropy: number, repeat: [number, number] = [2, 2]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#C9A882';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.08) * 10;
    const alpha = 0.05 + ((y * 17) % 10) * 0.012;
    ctx.fillStyle = y % 6 === 0 ? `rgba(110, 74, 42, ${alpha})` : `rgba(235, 210, 178, ${alpha * 0.8})`;
    ctx.fillRect(0, y, 256, 2 + (wave > 6 ? 1 : 0));
  }
  ctx.strokeStyle = 'rgba(92, 58, 30, 0.22)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  return finalizeTexture(canvas, anisotropy, true, repeat);
}

export function createToscaGradientTexture(
  anisotropy: number,
  topHex = '#00DDD6',
  midHex = '#008C96',
  bottomHex = '#053A44',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Purely vertical tosca gradient so every perimeter roof fascia beam joins seamlessly at corners
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.18, '#00B8BC');
  grad.addColorStop(0.55, midHex);
  grad.addColorStop(1, bottomHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Subtle architectural top & bottom bevel lines
  ctx.fillStyle = 'rgba(124, 255, 247, 0.35)';
  ctx.fillRect(0, 0, 512, 10);

  ctx.fillStyle = 'rgba(2, 26, 32, 0.45)';
  ctx.fillRect(0, 244, 512, 12);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createFreshHubSignTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich dark-tosca gradient background so pure white lettering is razor-sharp and unmistakable
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#032A32');
  grad.addColorStop(0.5, '#074C58');
  grad.addColorStop(1, '#04323C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle dark center band directly behind text for maximum white-on-dark contrast
  const centerGrad = ctx.createRadialGradient(512, 128, 40, 512, 128, 460);
  centerGrad.addColorStop(0, 'rgba(2, 26, 32, 0.72)');
  centerGrad.addColorStop(0.7, 'rgba(3, 38, 46, 0.42)');
  centerGrad.addColorStop(1, 'rgba(0, 180, 184, 0.16)');
  ctx.fillStyle = centerGrad;
  ctx.fillRect(0, 0, 1024, 256);

  // Crisp glowing cyan-tosca outer edge accent + border
  ctx.strokeStyle = '#00CFCB';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, 1006, 238);
  ctx.strokeStyle = '#00FFF0';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, 984, 216);

  // Main title — crisp pure white with subtle dark shadow for high legibility
  ctx.font = '800 112px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 18, 24, 0.9)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('FreshHub', 512, 104);

  // Tagline
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#7CFFF7';
  ctx.font = '600 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Refresh. Recharge. Go!', 512, 186);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createLockerFrontTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#DCE4EE';
  ctx.fillRect(0, 0, 512, 256);

  const cols = 6;
  const rows = 3;
  const cw = 512 / cols;
  const ch = 256 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + 4;
      const y = r * ch + 4;
      const w = cw - 8;
      const h = ch - 8;

      ctx.fillStyle = (c + r) % 4 === 0 ? '#CBD5E1' : '#E8EEF5';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      // Deep-to-bright tosca status latch
      ctx.fillStyle = (c * 3 + r) % 5 === 0 ? '#007C87' : '#00D8D4';
      ctx.fillRect(x + w - 16, y + h / 2 - 10, 6, 20);

      // Tiny handle groove
      ctx.fillStyle = '#64748B';
      ctx.fillRect(x + 10, y + 10, 14, 4);
    }
  }
  return finalizeTexture(canvas, anisotropy, true);
}

export function createBoothBadgeTexture(label: string, statusHex: string, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 160, 96);

  // Deep-tosca gradient badge pill so booth code stays ultra-readable in bright daylight
  const grad = ctx.createLinearGradient(12, 12, 148, 84);
  grad.addColorStop(0, 'rgba(4, 58, 68, 0.96)');
  grad.addColorStop(1, 'rgba(0, 134, 143, 0.95)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(12, 12, 136, 72, 22);
  ctx.fill();

  ctx.strokeStyle = statusHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 80, 49);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createScreenAnalyticsTexture(variant: 'ops' | 'menu' | 'vending', anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = variant === 'vending' ? 384 : 160;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'ops') {
    const grad = ctx.createLinearGradient(0, 0, 256, 160);
    grad.addColorStop(0, '#04333C');
    grad.addColorStop(1, '#086975');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#00FFF0';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 152);
    // Bars
    const bars = [48, 72, 60, 94, 80, 108, 92, 114];
    bars.forEach((h, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#00FFF0' : '#45E2FF';
      ctx.fillRect(24 + i * 26, 134 - h * 0.72, 16, h * 0.72);
    });
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('AI Orchestrator Live', 20, 28);
  } else if (variant === 'menu') {
    const grad = ctx.createLinearGradient(0, 0, 256, 160);
    grad.addColorStop(0, '#053944');
    grad.addColorStop(1, '#007E8A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('VENDING & INSTAN', 16, 28);
    ctx.fillStyle = '#00FFF0';
    ctx.fillRect(16, 39, 146, 3);
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#E6FFFD';
    ctx.fillText('Kopi Instan Panas · 15k', 16, 67);
    ctx.fillText('Cup Noodle · 15k', 16, 91);
    ctx.fillText('Elektrolit Dingin · 15k', 16, 115);
    ctx.fillText('Handuk / Odol · 7-10k', 16, 139);
  } else {
    ctx.fillStyle = '#E2F8F7';
    ctx.fillRect(0, 0, 256, 384);
    const colors = ['#008E98', '#00CFCB', '#065560', '#00A8B5', '#F59E0B', '#00E5DF'];
    for (let r = 0; r < 5; r++) {
      ctx.fillStyle = '#094E59';
      ctx.fillRect(14, 70 + r * 68, 228, 6);
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = colors[(r * 3 + c) % colors.length];
        ctx.fillRect(24 + c * 42, 24 + r * 68, 26, 44);
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.fillRect(28 + c * 42, 28 + r * 68, 6, 34);
      }
    }
    const barGrad = ctx.createLinearGradient(16, 346, 240, 346);
    barGrad.addColorStop(0, '#043B45');
    barGrad.addColorStop(1, '#009BA3');
    ctx.fillStyle = barGrad;
    ctx.fillRect(16, 346, 224, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OTOMATIS · QR INSTAN', 128, 365);
    ctx.textAlign = 'left';
  }
  return finalizeTexture(canvas, anisotropy, true);
}

export function createKioskScreenTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 128, 192);
  grad.addColorStop(0, '#043640');
  grad.addColorStop(1, '#008A94');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#00FFF0';
  ctx.fillRect(16, 18, 96, 26);
  ctx.fillStyle = '#033338';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHECK-IN QR', 64, 36);
  // Stylized QR box
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(30, 62, 68, 68);
  ctx.fillStyle = '#05444F';
  ctx.fillRect(38, 70, 18, 18);
  ctx.fillRect(72, 70, 18, 18);
  ctx.fillRect(38, 104, 18, 18);
  ctx.fillRect(62, 92, 12, 12);
  ctx.fillRect(76, 108, 12, 12);
  ctx.fillStyle = '#DCFFFD';
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan & Go!', 64, 160);
  return finalizeTexture(canvas, anisotropy, true);
}

export function createSolidDoorTexture(
  baseHex: string,
  trimHex: string,
  codeText: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Solid opaque architectural door finish
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle recessed architectural grooves (privacy solid door)
  ctx.strokeStyle = 'rgba(11, 79, 90, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 22, 216, 468);
  ctx.strokeStyle = 'rgba(11, 79, 90, 0.11)';
  ctx.lineWidth = 2;
  for (const x of [68, 128, 188]) {
    ctx.beginPath();
    ctx.moveTo(x, 38);
    ctx.lineTo(x, 474);
    ctx.stroke();
  }

  // Color-coded horizontal privacy band
  ctx.fillStyle = trimHex;
  ctx.fillRect(20, 128, 216, 36);

  // Crisp booth code label on the opaque door
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(codeText, 128, 146);

  // Bottom ventilation louver slits (classic neat shower door detail)
  ctx.fillStyle = 'rgba(11, 79, 90, 0.25)';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(58, 424 + i * 11, 140, 5);
  }

  return finalizeTexture(canvas, anisotropy, true);
}

export function createWingSignTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 128);
  grad.addColorStop(0, '#043842');
  grad.addColorStop(0.55, '#007E88');
  grad.addColorStop(1, '#00C4BF');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 7;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = accentHex;
  ctx.fillRect(20, 22, 12, 84);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 52, 48);

  ctx.fillStyle = '#E6FFFD';
  ctx.font = '600 21px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, 52, 88);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createPrayerRugTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Serene deep emerald/teal Musholla carpet
  ctx.fillStyle = '#0D5C54';
  ctx.fillRect(0, 0, 512, 512);

  // Outer gold-cream border
  ctx.strokeStyle = '#D9C598';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 476);

  // 3 saf rows x 2 sajadah arch columns
  const cols = 3;
  const rows = 2;
  const cw = (512 - 56) / cols;
  const ch = (512 - 56) / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = 28 + c * cw + 8;
      const y = 28 + r * ch + 10;
      const w = cw - 16;
      const h = ch - 20;

      ctx.fillStyle = '#0F766E';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#E6D8B5';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);

      // Mihrab arch motif pointing toward kiblat (-Z top)
      ctx.beginPath();
      ctx.moveTo(x + w * 0.22, y + h * 0.55);
      ctx.lineTo(x + w * 0.22, y + h * 0.26);
      ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.08, x + w * 0.78, y + h * 0.26);
      ctx.lineTo(x + w * 0.78, y + h * 0.55);
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, anisotropy, true);
}

export function createWaterHeaterScreenTexture(
  tempLabel: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 160, 128);
  grad.addColorStop(0, '#04333D');
  grad.addColorStop(1, '#086C78');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 128);
  ctx.strokeStyle = '#00FFF0';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 152, 120);

  ctx.fillStyle = '#00FFF0';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WATER HEATER', 80, 30);

  ctx.fillStyle = '#F59E0B';
  ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(tempLabel, 80, 78);

  ctx.fillStyle = '#10B981';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ECO READY', 80, 108);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createQrScannerTerminalTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 384);
  grad.addColorStop(0, '#032A32');
  grad.addColorStop(0.55, '#065763');
  grad.addColorStop(1, '#008C96');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 384);

  // Neon cyan frame
  ctx.strokeStyle = '#00FFF0';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 368);

  // Header band
  ctx.fillStyle = '#00EFEA';
  ctx.fillRect(20, 22, 216, 46);
  ctx.fillStyle = '#033338';
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('KONFIRMASI DIGITAL', 128, 46);
  ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SCAN QR / BARCODE', 128, 62);

  // Center QR scanner target frame
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(54, 92, 148, 148);

  // Corner scan brackets
  ctx.strokeStyle = '#00A8B5';
  ctx.lineWidth = 6;
  const drawCorner = (x: number, y: number, dx: number, dy: number) => {
    ctx.beginPath();
    ctx.moveTo(x + dx * 22, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * 22);
    ctx.stroke();
  };
  drawCorner(46, 84, 1, 1);
  drawCorner(210, 84, -1, 1);
  drawCorner(46, 248, 1, -1);
  drawCorner(210, 248, -1, -1);

  // Stylized QR grid
  ctx.fillStyle = '#043842';
  ctx.fillRect(68, 106, 34, 34);
  ctx.fillRect(154, 106, 34, 34);
  ctx.fillRect(68, 192, 34, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(76, 114, 18, 18);
  ctx.fillRect(162, 114, 18, 18);
  ctx.fillRect(76, 200, 18, 18);
  ctx.fillStyle = '#043842';
  ctx.fillRect(81, 119, 8, 8);
  ctx.fillRect(167, 119, 8, 8);
  ctx.fillRect(81, 205, 8, 8);
  ctx.fillRect(114, 128, 28, 12);
  ctx.fillRect(116, 154, 22, 22);
  ctx.fillRect(152, 156, 32, 14);
  ctx.fillRect(118, 194, 16, 28);
  ctx.fillRect(148, 190, 34, 24);

  // Glowing horizontal scan laser line
  ctx.fillStyle = '#00EFEA';
  ctx.fillRect(42, 164, 172, 5);

  // Status instruction footer
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Buka Loker & Bilik', 128, 284);
  ctx.fillStyle = '#C8FFFC';
  ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Otomatis terbuka setelah', 128, 306);
  ctx.fillText('konfirmasi QR valid', 128, 324);

  // Green ready pill
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.roundRect(54, 336, 148, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('AUTO-UNLOCK READY', 128, 353);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createPowerOutletTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // White faceplate with crisp teal rim
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#008C96';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);

  // Recessed round EU socket
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.arc(64, 64, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Twin plug pin holes
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(48, 64, 7, 0, Math.PI * 2);
  ctx.arc(80, 64, 7, 0, Math.PI * 2);
  ctx.fill();

  // Grounding clips top/bottom
  ctx.fillStyle = '#475569';
  ctx.fillRect(58, 32, 12, 8);
  ctx.fillRect(58, 88, 12, 8);

  return finalizeTexture(canvas, anisotropy, true);
}

export function createDoorwayPortalTexture(
  title: string,
  accentHex: string,
  bgStartHex: string,
  bgEndHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 384, 96);
  grad.addColorStop(0, bgStartHex);
  grad.addColorStop(1, bgEndHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 384, 96);

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 376, 88);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 192, 49);

  return finalizeTexture(canvas, anisotropy, true);
}

