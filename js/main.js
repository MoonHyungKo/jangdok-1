import * as THREE from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { CFG } from './config.js';
import { loadGeometry, prepare, fallbackGeometry, decimate, MAT } from './assets.js';
import { createEnvironment } from './scene.js';
import { createWeather } from './weather.js';
import { JarSet } from './jars.js';
import { Robot } from './robot.js';
import { Hud } from './hud.js';
import { clamp, lerp, smoothstep, easeInOut, hhmm } from './util.js';
import { t, jarLabel, getLang, setLang, applyStatic } from './i18n.js';

/* ---------------- 오류 수집 (검증용) ---------------- */
window.__errors = [];
window.addEventListener('error', (e) => window.__errors.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__errors.push('promise: ' + String(e.reason)));

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.32;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 3000);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 1.0;
controls.maxDistance = 34;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 1.0, -1.9);
controls.enablePan = true;

/* ---------------- 상태 ---------------- */
const sim = {
  hour: CFG.time.start,
  speed: 1,
  mode: 'auto',
  weather: 'clear',
  rain: 0,
  snow: 0,
  humidity: 58,
  lux: 0,
  temp: 2.4,
  cloud: 0,
  day: 1,
  lastStir: -99,
};

const WEATHER = {
  clear: { cloud: 0.0, rain: 0, snow: 0, label: 'wClear' },
  cloud: { cloud: 0.78, rain: 0, snow: 0, label: 'wCloud' },
  rain: { cloud: 0.92, rain: 1, snow: 0, label: 'wRain' },
  snow: { cloud: 0.8, rain: 0, snow: 1, label: 'wSnow' },
};

/** 장독 표기: "02 Soybean paste" — 언어 전환에 따라 바뀐다 */
function jarTag(jar) {
  return `${String(jar.id + 1).padStart(2, '0')} ${jarLabel(jar)}`;
}
/** 로그에는 렌더 시점에 이름을 계산하도록 함수를 넘긴다 */
const jarTagOf = (jar) => () => jarTag(jar);

/* ---------------- 자산 ---------------- */
const assets = {};
const MANIFEST = [
  ['robot', 'robot.glb', 'up', 'assetRobot', 84],
  ['armLink', 'arm-link.glb', 'link', 'assetArm', 40],
  ['gripper', 'gripper.glb', 'tool', 'assetGripper', 44, true],
  ['jar', 'jar.glb', 'up', 'assetJar', 56],
  ['lid', 'lid.glb', 'up', 'assetLid', 40],
  // 널판 홈을 살리려고 감면 격자를 촘촘히(약 20mm 셀) 잡는다.
  ['bench', 'bench.glb', 'up', 'assetBench', 160],
];

function setProgress(p, text) {
  const bar = document.getElementById('loader-bar-fill');
  if (bar) bar.style.width = `${Math.round(p * 100)}%`;
  if (text) document.getElementById('loader-status').textContent = text;
}

async function loadAssets() {
  let done = 0;
  for (const [key, file, mode, label, grid, flip] of MANIFEST) {
    setProgress(done / MANIFEST.length, t('logLoad', { label: t(label) }));
    try {
      let geo = await loadGeometry(CFG.assetBase + file);
      const before = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      geo = decimate(geo, grid || 56);
      const after = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
      assets[key] = prepare(geo, mode, !!flip);
      assets[key].source = 'meshy';
      assets[key].tris = { before, after };
    } catch (err) {
      console.warn('[asset] fallback:', key, err?.message || err);
      assets[key] = fallbackGeometry(key === 'armLink' ? 'armLink' : key === 'gripper' ? 'gripper' : key);
      assets[key].source = 'procedural';
    }
    done++;
    setProgress(done / MANIFEST.length);
  }
  // 물동이(물항아리)는 이번 달 Meshy 무료 다운로드 한도(10/10)를 다 써서 GLB를 받지 못했다.
  // 모델은 워크스페이스에 생성돼 있고(2026-12-18, 69,828 삼각형), 1월 1일 09:00 리셋 후
  // water-jar.glb로 내려받아 MANIFEST에 ['basin', 'water-jar.glb', 'up', '물동이', 64]를 넣으면
  // 아래 배치 코드가 그대로 GLB를 쓴다(지금은 절차 생성 메시).
  if (!assets.basin) {
    assets.basin = fallbackGeometry('basin');
    assets.basin.source = 'procedural';
  }
  setProgress(1, t('logBuilding'));
}

/* ---------------- 씬 ---------------- */
let env, weather, jars, robot, hud;
const props = {};

async function boot() {
  await loadAssets();

  env = createEnvironment(scene, renderer);
  jars = new JarSet(scene, assets);
  robot = new Robot(scene, assets);
  weather = createWeather(scene, jars);

  // 정적 소품
  if (assets.bench) {
    // 널판·다리 모서리를 살리려고 평상은 부드러운 노멀 + 무광 목재로 입힌다.
    const benchMat = new THREE.MeshStandardMaterial({
      color: 0x836247,
      roughness: 0.95,
      metalness: 0.0,
      flatShading: false,
    });
    const bench = new THREE.Mesh(assets.bench.geo, benchMat);
    const bh = CFG.props.bench.height / Math.max(0.1, assets.bench.size.y); // 실제 평상 높이 ≈ 45cm
    bench.scale.setScalar(bh);
    bench.position.set(CFG.props.bench.x, 0.0, CFG.props.bench.z);
    bench.rotation.y = CFG.props.bench.rotY;
    bench.castShadow = true; bench.receiveShadow = true;
    bench.name = 'prop-bench';
    scene.add(bench);
    props.bench = {
      mesh: bench,
      source: assets.bench.source,
      size: { x: assets.bench.size.x * bh, y: assets.bench.size.y * bh, z: assets.bench.size.z * bh },
    };
    // 로봇이 평상을 통과하지 못하도록 회전 사각형 충돌체 등록
    robot.colliders.push({
      name: '평상',
      x: bench.position.x,
      z: bench.position.z,
      rot: bench.rotation.y,
      halfW: (assets.bench.size.x * bh) / 2,
      halfD: (assets.bench.size.z * bh) / 2,
      pad: 0.32,
    });
  }
  if (assets.basin) {
    const basinMat = new THREE.MeshStandardMaterial({ color: 0x5e4534, roughness: 0.9, metalness: 0.03, flatShading: true });
    const basin = new THREE.Mesh(assets.basin.geo, basinMat);
    const s = 0.72 / Math.max(0.1, assets.basin.size.x);
    basin.scale.setScalar(s);
    basin.position.set(CFG.props.waterJar.x, 0.0, CFG.props.waterJar.z);
    const bs = { x: assets.basin.size.x * s, y: assets.basin.size.y * s, z: assets.basin.size.z * s };
    basin.castShadow = true; basin.receiveShadow = true;
    basin.name = 'prop-water-jar';
    scene.add(basin);
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(bs.x * 0.29, 26),
      new THREE.MeshStandardMaterial({ color: 0x445c66, roughness: 0.16, metalness: 0.05 })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(CFG.props.waterJar.x, bs.y * 0.5, CFG.props.waterJar.z);
    scene.add(water);
    props.basin = { mesh: basin, source: assets.basin.source, size: bs };
    robot.colliders.push({
      name: '물동이',
      x: basin.position.x,
      z: basin.position.z,
      rot: 0,
      halfW: bs.x / 2,
      halfD: bs.z / 2,
      pad: 0.3,
    });
  }

  hud = new Hud();
  hud.hour = sim.hour;

  setCameraPreset('hero', true);
  resize();
  window.addEventListener('resize', resize);

  applyWeather('clear', true);
  initControls();
  initInteraction();

  robot.group.updateMatrixWorld(true);
  // 기본 자세: 팔을 접어 그리퍼를 몸 가까이 둔다(벤치를 가리키지 않도록)
  robot.aimAt(new THREE.Vector3(0.35, 0.55, 0.95).applyMatrix4(robot.group.matrixWorld));
  document.getElementById('loader').classList.add('hide');
  applyStatic();
  document.getElementById('lang-btn').textContent = t('langBtn');
  document.getElementById('mode-btn').textContent = sim.mode === 'auto' ? t('modeAuto') : t('modeManual');
  document.getElementById('speed-btn').textContent = t('speedN', { n: sim.speed });
  document.getElementById('hud-min-btn').textContent = t('panelHide');
  hud.addLog('logBoot', {}, 'act');
  hud.addLog('logAllClosed');
  setTimeout(() => document.getElementById('hint')?.classList.add('gone'), 12000);

  animate();
}

/* ---------------- 시간 · 날씨 ---------------- */
function applyWeather(w, silent = false) {
  sim.weather = w;
  const c = WEATHER[w];
  sim.cloud = c.cloud;
  weather.setTargets({ rain: c.rain, snow: c.snow });
  document.querySelectorAll('#weather-btns button').forEach((b) => b.classList.toggle('on', b.dataset.w === w));
  if (!silent) hud.addLog('logWeather', { w: () => t(c.label) });
}

function updateSim(dt) {
  // 시간 진행
  const rate = CFG.time.baseRate; // sim분 / real초
  const dh = (dt * rate * sim.speed) / 60;
  if (sim.speed > 0) {
    sim.hour += dh;
    if (sim.hour >= CFG.time.max) {
      sim.hour = CFG.time.min;
      sim.day++;
      sim.lastStir = -99;
      hud.addLog('logDay', { day: sim.day });
    }
  }

  // 날씨 계측
  const w = WEATHER[sim.weather];
  const rainMM = w.rain * (5.4 + Math.sin(sim.hour * 1.7) * 1.6);
  sim.rain = w.rain > 0 ? Math.max(0, rainMM + (Math.random() - 0.5) * 0.6) : 0;
  sim.snow = w.snow;

  const dayT = smoothstep(6.6, 9.0, sim.hour) * (1 - smoothstep(16.2, 18.4, sim.hour));
  const noon = Math.sin(clamp((sim.hour - 6.5) / 11.5, 0, 1) * Math.PI);
  sim.lux = 74000 * Math.pow(Math.max(0, noon), 0.9) * (1 - sim.cloud * 0.72) * (w.rain ? 0.25 : 1);
  const nightHum = 74 + Math.sin((sim.hour - 3) * 0.4) * 6;
  sim.humidity = clamp(lerp(nightHum, 46, dayT) + sim.cloud * 14 + (w.rain ? 22 : 0) + (w.snow ? 8 : 0), 34, 98);
  const baseT = -7 + 12 * smoothstep(6, 14.5, sim.hour) - 7 * smoothstep(15.5, 21, sim.hour);
  sim.temp = baseT + (w.rain ? -0.8 : 0) + (w.snow ? -1.6 : 0) + (w.cloud ? -0.5 : 0);

  weather.state.wind = 0.3 + sim.cloud * 0.4 + (w.rain ? 0.5 : 0);
  weather.setTargets({ rain: w.rain, snow: w.snow });
  const ws = weather.update(dt);

  env.state.wet = ws.wet;
  env.apply(sim.hour, { cloud: sim.cloud, rain: sim.rain });

  // 슬라이더
  const slider = document.getElementById('time-slider');
  if (slider && document.activeElement !== slider) slider.value = String(sim.hour);
}

/* ---------------- 감독 (자동 운전) ---------------- */
let lastSupervise = 0;
const SUPERVISE_EVERY = 0.55;

function jarOpenCount() {
  return jars.list.filter((j) => j.openAmount > 0.85 || j.carried).length;
}

function supervise(dt, now) {   // 주의: 매개변수 이름 t는 i18n의 t()와 겹친다
  if (sim.mode !== 'auto') return;
  lastSupervise += dt;
  if (lastSupervise < SUPERVISE_EVERY) return;
  lastSupervise = 0;
  if (robot.busy || robot.queue.length) return;

  const raining = sim.rain > 0.2 || sim.snow > 0.2;
  const sunny = sim.rain <= 0.2 && sim.snow < 0.2 && sim.cloud < 0.62;
  const openJars = jars.list.filter((j) => j.openAmount > 0.5 && !j.carried);
  const closedJars = jars.list.filter((j) => j.openAmount < 0.5 && !j.carried);

  // 비/눈 → 열린 뚜껑부터 닫기
  if (raining && openJars.length) {
    const j = openJars[0];
    // 무엇이 감지됐는지는 '그때' 정해진다 — 함수로 두면 눈이 온 뒤 비 로그까지 '눈'으로 다시 그려진다.
    const precipKey = sim.snow > 0.2 ? 'snow' : 'rain';
    hud.addLog('logPrecipClose', { what: () => t(precipKey), jar: jarTagOf(j) }, 'warn');
    queueClose(j);
    return;
  }
  // 해 → 뚜껑 열기 (오전~오후)
  if (sunny && openJars.length < 4 && closedJars.length && sim.hour > 8.0 && sim.hour < 16.4) {
    const j = closedJars[Math.floor(Math.random() * closedJars.length)];
    hud.addLog('logSunOpen', { klx: (sim.lux / 1000).toFixed(0), jar: jarTagOf(j) }, 'act');
    queueOpen(j);
    return;
  }
  // 저녁 → 전부 닫기
  if ((sim.hour > 17.0 || sim.hour < 7.0) && openJars.length) {
    const j = openJars[0];
    hud.addLog('logSunsetClose', { jar: jarTagOf(j) });
    queueClose(j);
    return;
  }
  // 주기적으로 장 젓기
  if (openJars.length && sim.hour - sim.lastStir > 1.15 && sim.hour > 9 && sim.hour < 16.5) {
    const j = openJars[Math.floor(Math.random() * openJars.length)];
    sim.lastStir = sim.hour;
    hud.addLog('logStirDue', { jar: jarTagOf(j) });
    queueStir(j);
  }
}

/* ---------------- 로봇 작업 ---------------- */
function queueOpen(jar) {
  robot.enqueue(async (tok) => {
    const { x, z, yaw } = pose(jar);
    await robot._move(x, z, yaw, tok);
    jar.state = 'busy';
    const knob = jar.knobPoint();
    await robot._reach(knob.clone().add(new THREE.Vector3(0, 0.16, 0)), 0.75, tok);
    robot.grip(true);
    await robot._reach(knob, 0.35, tok);
    await robot.sleep(0.25);
    // 들어올리기
    jar.carried = true;
    robot.holdLid = jar;
    jar.lid.parent = robot.hold;
    jar.lid.position.set(0, -jar.lidD * 0.13, 0);
    jar.lid.rotation.set(0, 0, 0);
    const lift = knob.clone().add(new THREE.Vector3(0, 0.42, 0));
    await robot._reach(lift, 0.65, tok);
    // 옆에 내려놓기
    const rest = jar.openPos.clone().add(new THREE.Vector3(0, jar.lidD * 0.13 + 0.22, 0));
    await robot._reach(rest, 0.85, tok);
    await robot._reach(jar.openPos.clone().add(new THREE.Vector3(0, jar.lidD * 0.13, 0)), 0.4, tok);
    robot.grip(false);
    await robot.sleep(0.15);
    jar.lid.parent = scene;
    jar.lid.position.copy(jar.openPos);
    jar.lid.rotation.set(0, 0, 0);
    jar.carried = false;
    robot.holdLid = null;
    jar.openAmount = 1;
    jar.state = 'open';
    await robot._retract(tok);
    hud.addLog('logLidOpen', { jar: jarTagOf(jar) });
    hud.caption(t('capOpen'), 'open the lid · let the light in');
  }).catch(() => {});
}

function queueClose(jar) {
  robot.enqueue(async (tok) => {
    const { x, z, yaw } = pose(jar);
    await robot._move(x, z, yaw, tok);
    jar.state = 'busy';
    const knob = jar.knobPoint();
    await robot._reach(knob.clone().add(new THREE.Vector3(0, 0.34, 0)), 0.7, tok);
    robot.grip(true);
    await robot._reach(knob, 0.4, tok);
    await robot.sleep(0.22);
    jar.carried = true;
    robot.holdLid = jar;
    jar.lid.parent = robot.hold;
    jar.lid.position.set(0, -jar.lidD * 0.13, 0);
    jar.lid.rotation.set(0, 0, 0);
    const closedKnob = new THREE.Vector3(jar.closedPos.x, jar.closedPos.y + jar.lidD * 0.13, jar.closedPos.z);
    await robot._reach(closedKnob.clone().add(new THREE.Vector3(0, 0.38, 0)), 0.9, tok);
    await robot._reach(closedKnob, 0.45, tok);
    robot.grip(false);
    await robot.sleep(0.15);
    jar.lid.parent = scene;
    jar.lid.position.copy(jar.closedPos);
    jar.lid.rotation.set(0, 0, 0);
    jar.carried = false;
    robot.holdLid = null;
    jar.openAmount = 0;
    jar.state = 'closed';
    await robot._retract(tok);
    hud.addLog('logLidClosed', { jar: jarTagOf(jar) });
    hud.caption(t('capClose'), 'close the lid · keep the rain out');
  }).catch(() => {});
}

function queueStir(jar) {
  robot.enqueue(async (tok) => {
    if (jar.openAmount < 0.6) return;
    const { x, z, yaw } = pose(jar);
    await robot._move(x, z, yaw, tok);
    const mouth = new THREE.Vector3(jar.group.position.x, jar.topY + 0.02, jar.group.position.z);
    await robot._reach(mouth.clone().add(new THREE.Vector3(0, 0.32, 0)), 0.6, tok);
    robot.ladle.visible = true;
    robot.grip(true);
    await robot._reach(mouth.clone().add(new THREE.Vector3(0, -0.08, 0)), 0.55, tok);
    // 원을 그리며 젓기
    const turns = 2;
    const steps = 40;
    for (let i = 0; i < turns * steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const r = jar.height * 0.11;
      const p = new THREE.Vector3(
        mouth.x + Math.cos(ang) * r,
        mouth.y - 0.09 + Math.sin(ang * 2) * 0.012,
        mouth.z + Math.sin(ang) * r
      );
      robot.aimAt(p);
      await robot.sleep(0.035);
    }
    await robot._reach(mouth.clone().add(new THREE.Vector3(0, 0.3, 0)), 0.5, tok);
    robot.ladle.visible = false;
    robot.grip(false);
    await robot._retract(tok);
    hud.addLog('logStirDone', { jar: jarTagOf(jar), n: turns });
    hud.caption(t('capStir'), 'stir the jang · waiting is caring');
  }).catch(() => {});
}

/** 로봇 정지 자세 + 장독을 바라보는 방향 */
function pose(jar) {
  const jx = jar.group.position.x;
  const jz = jar.group.position.z;
  const x = jx;
  const z = jz + CFG.robot.stopDistance;
  // 로봇 로컬 +Z 를 장독 방향(0,0,-1)으로 → yaw = π 근처
  const yaw = Math.atan2(jx - x, jz - z);
  return { x, z, yaw };
}

/* ---------------- 카메라 ---------------- */
const PRESETS = {
  hero: { pos: [5.95, 2.32, 6.45], tgt: [0.05, 0.96, -2.5] },
  jar: { pos: [4.85, 1.95, 2.35], tgt: [1.35, 0.95, -2.65] },
  arm: { pos: [2.7, 1.95, 2.1], tgt: [0.4, 1.0, -1.5], follow: true },
  wide: { pos: [8.1, 4.05, 8.3], tgt: [0.55, 0.82, -2.55] },
};

// 세로 화면(폰)에서는 가로 화각이 좁아 여섯 장독이 한 화면에 들어오지 않는다.
// 하단 시트 위쪽만 보이므로 목표점을 장독 높이에 두고 더 가까이 붙는다.
// 폰(아주 좁은 세로)과 태블릿(세로에 가까운 4:3)은 화각이 달라 목표점을 따로 둔다.
const PORTRAIT = {
  hero: { pos: [4.55, 2.4, 3.9], tgt: [0.75, 0.55, -2.72], mid: { pos: [5.4, 2.55, 5.1], tgt: [0.35, 0.6, -2.75] } },
  jar: { pos: [3.75, 2.15, 1.75], tgt: [0.55, 0.55, -2.8], mid: { pos: [4.4, 2.3, 2.9], tgt: [0.5, 0.6, -2.8] } },
  wide: { pos: [6.6, 2.6, 5.2], tgt: [0.5, 0.55, -2.8], mid: { pos: [7.4, 2.85, 6.4], tgt: [0.35, 0.6, -2.8] } },
};
let camTween = null;
let activeCam = 'hero';

function deviceScale() {
  const a = camera.aspect;
  return a < 0.8 ? 0.66 : a < 1.1 ? 1.0 : a < 1.4 ? 1.08 : 1.0;
}

function setCameraPreset(name, instant = false) {
  activeCam = name;
  const p = PRESETS[name];
  if (!p) return;
  const portrait = camera.aspect < 0.85 && PORTRAIT[name];
  let pos, tgt;
  if (portrait) {
    const variant = camera.aspect >= 0.62 && portrait.mid ? portrait.mid : portrait;
    pos = new THREE.Vector3(...variant.pos);
    tgt = new THREE.Vector3(...variant.tgt);
  } else {
    const k = deviceScale();
    pos = new THREE.Vector3(...p.pos).multiplyScalar(k);
    pos.y = p.pos[1] * (0.9 + k * 0.12);
    tgt = new THREE.Vector3(...p.tgt);
  }
  document.querySelectorAll('#cam-btns button').forEach((b) => b.classList.toggle('on', b.dataset.c === name));
  if (instant) {
    camera.position.copy(pos);
    controls.target.copy(tgt);
    controls.update();
    return;
  }
  camTween = { t: 0, dur: 1.1, from: camera.position.clone(), to: pos, fromT: controls.target.clone(), toT: tgt };
}

function updateCamera(dt) {
  if (camTween) {
    camTween.t += dt / camTween.dur;
    const k = easeInOut(Math.min(1, camTween.t));
    camera.position.lerpVectors(camTween.from, camTween.to, k);
    controls.target.lerpVectors(camTween.fromT, camTween.toT, k);
    if (camTween.t >= 1) camTween = null;
  } else if (activeCam === 'arm' && robot) {
    const rp = robot.group.position;
    const want = new THREE.Vector3(rp.x + 2.25, 1.78, rp.z + 2.35);
    const wantT = new THREE.Vector3(rp.x + 0.1, 1.05, rp.z - 0.85);
    controls.target.lerp(wantT, 1 - Math.exp(-2.2 * dt));
    camera.position.lerp(want, 1 - Math.exp(-1.6 * dt));
  }
  controls.update();
}

/* ---------------- 조작 ---------------- */
function initControls() {
  const slider = document.getElementById('time-slider');
  slider.addEventListener('input', () => {
    sim.hour = Number(slider.value);
    hud.addLog('logTime', { t: hhmm(sim.hour) });
  });

  document.querySelectorAll('#weather-btns button').forEach((b) => {
    b.addEventListener('click', () => {
      applyWeather(b.dataset.w);
    });
  });

  document.getElementById('mode-btn').addEventListener('click', (e) => {
    sim.mode = sim.mode === 'auto' ? 'manual' : 'auto';
    e.currentTarget.textContent = sim.mode === 'auto' ? t('modeAuto') : t('modeManual');
    e.currentTarget.classList.toggle('on', sim.mode === 'auto');
    hud.addLog(sim.mode === 'auto' ? 'logAutoOn' : 'logManualOn', {}, sim.mode === 'auto' ? 'act' : 'warn');
  });

  document.getElementById('stir-btn').addEventListener('click', () => {
    const cand = jars.list.filter((j) => j.openAmount > 0.6);
    const jar = (cand.length ? cand : jars.list)[Math.floor(Math.random() * (cand.length || jars.list.length))];
    if (jar.openAmount < 0.6) queueOpen(jar);
    else queueStir(jar);
    hud.addLog('logManualStir', { jar: jarTagOf(jar) }, 'act');
    sim.lastStir = sim.hour;
  });

  document.getElementById('speed-btn').addEventListener('click', (e) => {
    sim.speed = sim.speed === 1 ? 2 : sim.speed === 2 ? 4 : sim.speed === 4 ? 0 : 1;
    e.currentTarget.textContent = sim.speed === 0 ? t('speedPaused') : t('speedN', { n: sim.speed });
    hud.addLog(sim.speed === 0 ? 'logTimePaused' : 'logTimeSpeed', { n: sim.speed });
  });

  document.getElementById('hud-min-btn').addEventListener('click', (e) => {
    document.body.classList.toggle('hud-min');
    e.currentTarget.textContent = document.body.classList.contains('hud-min') ? t('panelShow') : t('panelHide');
  });

  document.querySelectorAll('#cam-btns button').forEach((b) => {
    b.addEventListener('click', () => setCameraPreset(b.dataset.c));
  });

  document.getElementById('lang-btn').addEventListener('click', () => {
    setLang(getLang() === 'ko' ? 'en' : 'ko');
  });
  document.addEventListener('langchange', () => {
    document.getElementById('lang-btn').textContent = t('langBtn');
    document.getElementById('mode-btn').textContent = sim.mode === 'auto' ? t('modeAuto') : t('modeManual');
    document.getElementById('speed-btn').textContent = sim.speed === 0 ? t('speedPaused') : t('speedN', { n: sim.speed });
    document.getElementById('hud-min-btn').textContent = document.body.classList.contains('hud-min') ? t('panelShow') : t('panelHide');
    document.getElementById('time-readout').textContent = hhmm(sim.hour);
    hud.refresh();
  });
}

function initInteraction() {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;

  canvas.addEventListener('pointerdown', (ev) => { down = { x: ev.clientX, y: ev.clientY }; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!down) return;
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y);
    down = null;
    if (moved > 7) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const jar = jars.pick(ray);
    if (!jar) return;
    if (sim.mode === 'auto') {
      sim.mode = 'manual';
      document.getElementById('mode-btn').textContent = t('modeManual');
      document.getElementById('mode-btn').classList.remove('on');
      hud.addLog('logManualOn', {}, 'warn');
    }
    if (jar.openAmount > 0.5) {
      hud.addLog('logManualClose', { jar: jarTagOf(jar) }, 'act');
      queueClose(jar);
    } else {
      hud.addLog('logManualOpen', { jar: jarTagOf(jar) }, 'act');
      queueOpen(jar);
    }
  });
  // 마우스 커서
  canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    canvas.style.cursor = jars.pick(ray) ? 'pointer' : 'grab';
  });
}

/* ---------------- 리사이즈 ---------------- */
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, w < 760 ? 1.75 : 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.85 ? 56 : w / h < 1.35 ? 46 : 38;
  camera.updateProjectionMatrix();
  if (activeCam) setCameraPreset(activeCam, true);
}

/* ---------------- 루프 ---------------- */
const clock = new THREE.Clock();
let hudAcc = 0;
let fpsAcc = 0, fpsFrames = 0, fps = 60;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.1, clock.getDelta());
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc > 0.5) { fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; }

  updateSim(dt);
  supervise(dt, performance.now() / 1000);
  robot.update(dt);
  updateCamera(dt);

  // 열림 정도에 따른 뚜껑 상태 갱신(로봇이 들고 있지 않을 때)
  jars.list.forEach((j) => { if (!j.carried) j.state = j.openAmount > 0.85 ? 'open' : j.openAmount < 0.15 ? 'closed' : 'busy'; });

  hudAcc += dt;
  if (hudAcc > 0.12) {
    hudAcc = 0;
    hud.update(sim, jars.list, robot.servoReadout());
  }

  renderer.render(scene, camera);
}

/* ---------------- 검증용 노출 ---------------- */
window.__JANGDOK = {
  get sim() { return sim; },
  get scene() { return scene; },
  get jars() { return jars ? jars.list : []; },
  get robot() { return robot; },
  get env() { return env; },
  get fps() { return fps; },
  get assets() { return assets; },
  get props() { return props; },
  get colliders() { return robot ? robot.colliders : []; },
  open: (i) => queueOpen(jars.list[i]),
  close: (i) => queueClose(jars.list[i]),
  stir: (i) => queueStir(jars.list[i]),
  setWeather: (w) => applyWeather(w),
  setHour: (h) => { sim.hour = h; },
  setMode: (m) => { sim.mode = m; },
  cam: (n) => setCameraPreset(n, true),
  still: (i, open) => {
    const jar = jars.list[i];
    jar.carried = false;
    jar.lid.parent = scene;
    jar.lid.position.copy(open ? jar.openPos : jar.closedPos);
    jar.lid.rotation.set(0, 0, 0);
    jar.openAmount = open ? 1 : 0;
    jar.state = open ? 'open' : 'closed';
    const p = pose(jar);
    robot.pos.set(p.x, 0.02, p.z);
    robot.targetPos.copy(robot.pos);
    robot.baseYaw = p.yaw;
    robot.baseTargetYaw = p.yaw;
    robot.group.position.set(p.x, 0.02, p.z);
    robot.group.rotation.y = p.yaw;
    robot.group.updateMatrixWorld(true);
    robot.aimAt(new THREE.Vector3(jar.group.position.x, jar.topY + (open ? 0.5 : 0.28), jar.group.position.z));
    robot.ladle.visible = false;
    robot.grip(false);
  },
  stillStir: (i) => {
    const jar = jars.list[i];
    window.__JANGDOK.still(i, true);
    robot.ladle.visible = true;
    robot.grip(true);
    robot.aimAt(new THREE.Vector3(jar.group.position.x, jar.topY - 0.04, jar.group.position.z));
  },
  renderer,
  camera,
  controls,
};

boot().catch((e) => {
  window.__errors.push('boot: ' + (e?.message || e));
  const s = document.getElementById('loader-status');
  if (s) s.textContent = t('logBootFail') + (e?.message || e);
  console.error(e);
});
