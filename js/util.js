import * as THREE from 'three';

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, l, dt) => lerp(a, b, 1 - Math.exp(-l * dt));
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const rnd = (a, b) => a + Math.random() * (b - a);
export const deg = (r) => (r * 180) / Math.PI;

/** 시간(시) → HH:MM */
export function hhmm(h) {
  const hh = Math.floor(h % 24);
  const mm = Math.floor((h % 1) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** 점토/도자기 표면용 절차적 노이즈 텍스처 */
export function makeGrainTexture(size = 256, strength = 0.55) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  // value noise (격자 + 보간) — 타일 경계에서 이어지도록 mod 처리
  const cell = 8;
  const grid = [];
  const n = size / cell;
  for (let i = 0; i < n * n; i++) grid.push(Math.random());
  const gv = (x, y) => grid[((y + n) % n) * n + ((x + n) % n)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x / cell, fy = y / cell;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = gv(x0, y0), b = gv(x0 + 1, y0), cc = gv(x0, y0 + 1), d = gv(x0 + 1, y0 + 1);
      const v = lerp(lerp(a, b, sx), lerp(cc, d, sx), sy);
      const fine = (Math.random() - 0.5) * 0.18;
      const val = clamp(128 + (v - 0.5) * 255 * strength + fine * 255, 0, 255);
      const p = (y * size + x) * 4;
      img.data[p] = img.data[p + 1] = img.data[p + 2] = val;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** 콘크리트 바닥 텍스처(이끼 포함) — 색은 정점/맵으로만 사용 */
export function makeConcreteTexture(size = 1024) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8b8d86';
  ctx.fillRect(0, 0, size, size);
  // 얼룩
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = Math.random() * 46 + 4;
    const g = 110 + Math.random() * 50;
    ctx.fillStyle = `rgba(${g},${g + 4},${g},${Math.random() * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 이끼
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = Math.random() * 70 + 12;
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(74,92,58,${Math.random() * 0.22})`);
    grd.addColorStop(1, 'rgba(74,92,58,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 균열
  ctx.strokeStyle = 'rgba(40,42,40,0.16)';
  for (let i = 0; i < 7; i++) {
    ctx.lineWidth = Math.random() * 1.4 + 0.4;
    ctx.beginPath();
    let x = Math.random() * size, y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 22; s++) {
      x += (Math.random() - 0.5) * 44;
      y += (Math.random() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2.2);
  tex.anisotropy = 4;
  return tex;
}

/** 비/눈 파티클용 원형 스프라이트 */
export function makeDotTexture(size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}
