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
      ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(15,41,74,${-shade / 400})`;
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

export function createFreshHubSignTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Deep navy glossy panel
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, '#0B1F3A');
  grad.addColorStop(0.5, '#0F294A');
  grad.addColorStop(1, '#0B2444');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle glowing cyan border
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1004, 236);

  // Main title
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 108px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(56, 189, 248, 0.7)';
  ctx.shadowBlur = 18;
  ctx.fillText('FreshHub', 512, 102);

  // Tagline
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#BAE6FD';
  ctx.font = '500 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Refresh. Recharge. Go!', 512, 188);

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

      // Small cyan / dark status latch
      ctx.fillStyle = (c * 3 + r) % 5 === 0 ? '#0F294A' : '#38BDF8';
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

  // Rounded badge pill inside 3D sprite
  ctx.fillStyle = 'rgba(15, 41, 74, 0.92)';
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
    ctx.fillStyle = '#0A1E38';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 152);
    // Bars
    const bars = [48, 72, 60, 94, 80, 108, 92, 114];
    bars.forEach((h, i) => {
      ctx.fillStyle = i % 2 === 0 ? '#38BDF8' : '#0EA5E9';
      ctx.fillRect(24 + i * 26, 134 - h * 0.72, 16, h * 0.72);
    });
    ctx.fillStyle = '#E0F2FE';
    ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('AI Orchestrator Live', 20, 28);
  } else if (variant === 'menu') {
    ctx.fillStyle = '#10243D';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('BREW BAR MENU', 20, 30);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(20, 42, 120, 3);
    ctx.font = '500 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText('Es Kopi Susu · 22k', 20, 72);
    ctx.fillText('Iced Americano · 22k', 20, 98);
    ctx.fillText('Matcha Latte · 22k', 20, 124);
    ctx.fillText('Fresh & Brew · 65k', 20, 148);
  } else {
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, 0, 256, 384);
    const colors = ['#38BDF8', '#F59E0B', '#10B981', '#0F294A', '#EF4444', '#60A5FA'];
    for (let r = 0; r < 5; r++) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(14, 70 + r * 68, 228, 6);
      for (let c = 0; c < 5; c++) {
        ctx.fillStyle = colors[(r * 3 + c) % colors.length];
        ctx.fillRect(24 + c * 42, 24 + r * 68, 26, 44);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.fillRect(28 + c * 42, 28 + r * 68, 6, 34);
      }
    }
  }
  return finalizeTexture(canvas, anisotropy, true);
}

export function createKioskScreenTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0F294A';
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(16, 18, 96, 26);
  ctx.fillStyle = '#0F294A';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CHECK-IN QR', 64, 36);
  // Stylized QR box
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(30, 62, 68, 68);
  ctx.fillStyle = '#0F294A';
  ctx.fillRect(38, 70, 18, 18);
  ctx.fillRect(72, 70, 18, 18);
  ctx.fillRect(38, 104, 18, 18);
  ctx.fillRect(62, 92, 12, 12);
  ctx.fillRect(76, 108, 12, 12);
  ctx.fillStyle = '#BAE6FD';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan & Go!', 64, 160);
  return finalizeTexture(canvas, anisotropy, true);
}
