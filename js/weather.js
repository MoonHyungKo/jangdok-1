import * as THREE from 'three';
import { makeDotTexture, rnd, clamp } from './util.js';

/* ---------- 비 ---------- */
function rainField(count = 1400, area = 22) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 2 * 3);
  const vel = new Float32Array(count);
  const len = new Float32Array(count);
  const base = [];
  for (let i = 0; i < count; i++) {
    const x = rnd(-area / 2, area / 2);
    const y = rnd(0, 14);
    const z = rnd(-8, 7);
    const l = rnd(0.18, 0.55);
    base.push({ x, y, z });
    vel[i] = rnd(9, 15);
    len[i] = l;
    pos.set([x, y, z, x, y - l, z], i * 6);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xc8dbe8, transparent: true, opacity: 0.0, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.userData = { base, vel, len, count, area, intensity: 0 };
  return lines;
}

/* ---------- 눈 ---------- */
function snowField(count = 900, area = 20) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  const speed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = rnd(-area / 2, area / 2);
    pos[i * 3 + 1] = rnd(0, 12);
    pos[i * 3 + 2] = rnd(-8, 7);
    phase[i] = Math.random() * Math.PI * 2;
    speed[i] = rnd(0.35, 0.95);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.075, map: makeDotTexture(64), transparent: true, opacity: 0,
    depthWrite: false, color: 0xf2f7fb, sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData = { phase, speed, count, area, intensity: 0 };
  return pts;
}

/* ---------- 김이/입김 (열린 장독) ---------- */
function steamField(count = 150) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const org = new Float32Array(count * 2); // jar index, seed
  for (let i = 0; i < count; i++) {
    pos[i * 3] = 0; pos[i * 3 + 1] = -999; pos[i * 3 + 2] = 0;
    life[i] = Math.random();
    org[i * 2] = i % 6;
    org[i * 2 + 1] = Math.random() * Math.PI * 2;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.13, map: makeDotTexture(64), transparent: true, opacity: 0,
    depthWrite: false, color: 0xcfd8d6, blending: THREE.NormalBlending, sizeAttenuation: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData = { life, org, count, src: [] };
  return pts;
}

export function createWeather(scene, jars) {
  const rain = rainField(1500);
  const snow = snowField(900);
  const steam = steamField(240);
  scene.add(rain, snow, steam);

  const state = { target: 0, rain: 0, snow: 0, wet: 0, steam: 0, wind: 0.35 };
  const tmp = new THREE.Vector3();

  function setTargets({ rain: r = 0, snow: s = 0 }) {
    state.target = r;
    if (s > 0) state.target = s;
    state.rainT = r; state.snowT = s;
  }

  function update(dt, timeScale = 1) {
    const wantRain = clamp(state.rainT ?? 0, 0, 1);
    const wantSnow = clamp(state.snowT ?? 0, 0, 1);
    state.rain = THREE.MathUtils.damp(state.rain, wantRain, 2.2, dt);
    state.snow = THREE.MathUtils.damp(state.snow, wantSnow, 2.0, dt);
    state.wet = THREE.MathUtils.damp(state.wet, Math.max(wantRain * 0.9, state.wet * 0.98), 0.9, dt);

    /* 비 */
    const rp = rain.geometry.attributes.position;
    const arr = rp.array;
    const { base, vel, len, count } = rain.userData;
    const speedK = 1 + state.rain * 0.15;
    for (let i = 0; i < count; i++) {
      const b = base[i];
      b.y -= vel[i] * dt * speedK;
      b.x += state.wind * dt * 1.2;
      if (b.y < -0.2) { b.y = rnd(11, 14); b.x = rnd(-11, 11); b.z = rnd(-8, 7); }
      if (b.x > 11) b.x -= 22;
      const o = i * 6;
      arr[o] = b.x; arr[o + 1] = b.y; arr[o + 2] = b.z;
      arr[o + 3] = b.x - state.wind * 0.12; arr[o + 4] = b.y - len[i] * (0.6 + state.rain * 0.9); arr[o + 5] = b.z;
    }
    rp.needsUpdate = true;
    rain.material.opacity = state.rain * 0.65;

    /* 눈 */
    const sp = snow.geometry.attributes.position;
    const sa = sp.array;
    const sd = snow.userData;
    for (let i = 0; i < sd.count; i++) {
      const o = i * 3;
      sa[o + 1] -= sd.speed[i] * dt * 1.6;
      sa[o] += Math.sin(performance.now() * 0.0006 + sd.phase[i]) * dt * 0.25;
      if (sa[o + 1] < 0) { sa[o + 1] = rnd(9, 12); sa[o] = rnd(-10, 10); sa[o + 2] = rnd(-8, 7); }
    }
    sp.needsUpdate = true;
    snow.material.opacity = state.snow * 0.9;

    /* 김: 열린 장독 위로 */
    const up = steam.geometry.attributes.position;
    const ua = up.array;
    const st = steam.userData;
    if (!st.src.length && jars) st.src = jars.list;
    let anyOpen = 0;
    for (let i = 0; i < st.count; i++) {
      const o = i * 3;
      const jarIdx = st.org[i * 2] | 0;
      const jar = st.src[jarIdx];
      if (!jar) continue;
      st.life[i] += dt * 0.22;
      if (st.life[i] > 1) {
        st.life[i] -= 1;
        tmp.set(0, 0, 0);
      }
      const l = st.life[i];
      const spread = 0.05 + l * 0.26;
      const ang = st.org[i * 2 + 1] + l * 2.2;
      const srcY = jar.openAmount > 0.3 ? jar.topY + 0.06 : -999;
      if (srcY > -900) anyOpen++;
      ua[o] = jar.group.position.x + Math.cos(ang) * spread;
      ua[o + 1] = srcY + l * 0.75;
      ua[o + 2] = jar.group.position.z + Math.sin(ang) * spread;
    }
    up.needsUpdate = true;
    steam.material.opacity = (anyOpen > 0 ? 0.11 : 0) * (1 - clamp(state.snow, 0, 1) * 0.2);

    return state;
  }

  return { state, update, setTargets, rain, snow, steam };
}
