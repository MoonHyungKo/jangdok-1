import * as THREE from 'three';
import { makeConcreteTexture, clamp, lerp, smoothstep } from './util.js';
import { MAT } from './assets.js';

/* ---------- 하늘 셰이더 ---------- */
const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;
const skyFrag = /* glsl */ `
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec3 uSunColor;
uniform float uSunI; uniform float uCloud;
varying vec3 vDir;
void main(){
  float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
  float g = pow(h, 0.62);
  vec3 col = mix(uHorizon, uTop, g);
  // 지평선 근처 안개 띠
  col = mix(col, uHorizon * 1.04, pow(1.0 - abs(vDir.y), 20.0) * 0.45);
  // 태양
  float d = max(dot(normalize(vDir), normalize(uSun)), 0.0);
  col += uSunColor * pow(d, 900.0) * 3.2 * uSunI;
  col += uSunColor * pow(d, 8.0) * 0.45 * uSunI * (1.0 - uCloud * 0.7);
  // 구름: 위쪽을 회색으로
  col = mix(col, mix(col, vec3(0.62,0.65,0.68), 0.55), uCloud * smoothstep(0.02, 0.6, vDir.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SKY_KEYS = [
  { h: 0.0, top: '#05080f', hor: '#0d1420' },
  { h: 5.0, top: '#071019', hor: '#1b2231' },
  { h: 6.4, top: '#1d2b3d', hor: '#5d5c68' },
  { h: 7.3, top: '#3a5069', hor: '#c98a63' },
  { h: 9.0, top: '#4f7098', hor: '#a8bccd' },
  { h: 12.5, top: '#4470a6', hor: '#a9c2d8' },
  { h: 15.2, top: '#4c688f', hor: '#c0a789' },
  { h: 16.9, top: '#37486e', hor: '#c97a52' },
  { h: 18.2, top: '#1a2336', hor: '#3c3651' },
  { h: 19.6, top: '#0b1220', hor: '#16202e' },
  { h: 22.0, top: '#05080f', hor: '#0e1420' },
];

function skyAt(hour) {
  let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (hour >= SKY_KEYS[i].h && hour <= SKY_KEYS[i + 1].h) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
  }
  const t = clamp((hour - a.h) / Math.max(1e-5, b.h - a.h), 0, 1);
  const pa = new THREE.Color(a.top), pb = new THREE.Color(b.top);
  const ha = new THREE.Color(a.hor), hb = new THREE.Color(b.hor);
  return { top: pa.lerp(pb, t), hor: ha.lerp(hb, t) };
}

/* ---------- 기와 지붕 ---------- */
function giwaSlope(w, slopeLen, radius = 0.062) {
  const g = new THREE.Group();
  const pitch = 0.196;
  const cols = Math.max(3, Math.floor(w / pitch));
  const tileGeo = new THREE.CylinderGeometry(radius, radius, slopeLen, 7, 1, false);
  const tileMat = MAT.stone();
  tileMat.color.setHex(0x6f6c64);
  tileMat.flatShading = false;
  const inst = new THREE.InstancedMesh(tileGeo, tileMat, cols);
  inst.castShadow = true;
  inst.receiveShadow = true;
  const m = new THREE.Matrix4();
  for (let c = 0; c < cols; c++) {
    m.makeTranslation(-w / 2 + pitch / 2 + c * pitch, 0, 0);
    inst.setMatrixAt(c, m);
  }
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);

  const boardMat = MAT.stone();
  boardMat.color.setHex(0x4a4842);
  const board = new THREE.Mesh(new THREE.BoxGeometry(w, slopeLen, 0.06), boardMat);
  board.position.set(0, 0, -radius * 0.92);
  board.receiveShadow = true;
  g.add(board);
  return g;
}

function roofHouse() {
  const g = new THREE.Group();
  const w = 4.2, d = 3.4, wallH = 1.9;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), MAT.stone());
  wall.material.color.setHex(0x9a9184);
  wall.position.y = wallH / 2;
  wall.castShadow = true; wall.receiveShadow = true;
  g.add(wall);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.66, 0.06), MAT.stone());
  frame.material.color.setHex(0x6a645b);
  frame.position.set(-w * 0.22, 0.83, d / 2 + 0.01);
  g.add(frame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.52, 0.05), MAT.woodDark());
  door.position.set(-w * 0.22, 0.76, d / 2 + 0.035);
  g.add(door);

  const win = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.52, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x243038, roughness: 0.3, metalness: 0.45 })
  );
  win.position.set(w * 0.24, 1.28, d / 2 + 0.02);
  g.add(win);

  // 지붕 (맞배)
  const rise = 0.72;
  const halfD = d / 2 + 0.45;
  const slopeLen = Math.hypot(halfD, rise);
  const theta = Math.atan2(rise, halfD);
  for (const sgn of [1, -1]) {
    const slope = giwaSlope(w + 0.55, slopeLen);
    slope.rotation.x = sgn > 0 ? Math.PI / 2 + theta : -(Math.PI / 2 + theta);
    slope.position.set(
      0,
      wallH + rise - (Math.sin(theta) * slopeLen) / 2,
      (sgn * Math.cos(theta) * slopeLen) / 2
    );
    slope.castShadow = true;
    g.add(slope);
  }
  // 용마루
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, w + 0.62, 8), MAT.stone());
  ridge.material.color.setHex(0x5d5a53);
  ridge.rotation.z = Math.PI / 2;
  ridge.position.set(0, wallH + rise + 0.03, 0);
  ridge.castShadow = true;
  g.add(ridge);
  // 박공면
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-d / 2, 0);
  gableShape.lineTo(d / 2, 0);
  gableShape.lineTo(0, rise);
  gableShape.lineTo(-d / 2, 0);
  const gableMat = MAT.stone();
  gableMat.color.setHex(0x8f887c);
  for (const sx of [-1, 1]) {
    const gm = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), gableMat);
    gm.rotation.y = sx * Math.PI / 2;
    gm.rotation.z = 0;
    gm.position.set((sx * w) / 2, wallH, 0);
    g.add(gm);
  }
  return g;
}

/* ---------- 도시 스카이라인 ---------- */
let skylineMat = null;
function skyline() {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c333b, roughness: 1, metalness: 0 });
  skylineMat = mat;
  const inst = new THREE.InstancedMesh(geo, mat, 120);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let i = 0;
  for (let k = 0; k < 120; k++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 330 + Math.random() * 210;
    p.set(Math.cos(ang) * rad, 0, Math.sin(ang) * rad);
    const hgt = 16 + Math.pow(Math.random(), 2.0) * 42;
    s.set(14 + Math.random() * 26, hgt, 14 + Math.random() * 26);
    p.y = hgt / 2 - 8;
    m.compose(p, q, s);
    inst.setMatrixAt(i++, m);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.frustumCulled = false;
  g.add(inst);
  return g;
}

/* ---------- 환경 ---------- */
export function createEnvironment(scene, renderer) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 20),
    new THREE.ShaderMaterial({
      vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#4f7fb4') },
        uHorizon: { value: new THREE.Color('#cbdeee') },
        uSun: { value: new THREE.Vector3(0.4, 0.5, -0.3) },
        uSunColor: { value: new THREE.Color('#ffd9a8') },
        uSunI: { value: 1 },
        uCloud: { value: 0 },
      },
    })
  );
  sky.frustumCulled = false;
  scene.add(sky);

  scene.fog = new THREE.FogExp2(0xb9c8d2, 0.0040);

  const hemi = new THREE.HemisphereLight(0xbcd2e6, 0x4a4640, 0.55);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe6c2, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 60;
  const S = 13;
  sun.shadow.camera.left = -S; sun.shadow.camera.right = S;
  sun.shadow.camera.top = S; sun.shadow.camera.bottom = -S;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0x9fb8d0, 0.35);
  fill.position.set(-6, 5, 7);
  scene.add(fill);

  const moon = new THREE.DirectionalLight(0x8fa8cf, 0.0);
  moon.position.set(5, 9, 6);
  scene.add(moon);

  /* ----- 바닥 ----- */
  const concrete = makeConcreteTexture(1024);
  const floorMat = new THREE.MeshStandardMaterial({
    map: concrete, color: 0xd2d6cd, roughness: 0.95, metalness: 0.02,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 물웅덩이 (비 올 때)
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x2a3239, roughness: 0.08, metalness: 0.75, transparent: true, opacity: 0,
  });
  const puddles = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const r = 0.25 + Math.random() * 0.7;
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 22), puddleMat);
    p.rotation.x = -Math.PI / 2;
    p.position.set(-8 + Math.random() * 16, 0.006, -5 + Math.random() * 9);
    p.scale.set(1, 1 + Math.random() * 0.7, 1);
    puddles.add(p);
  }
  scene.add(puddles);

  /* ----- 장독대 석축 ----- */
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.18, 2.9), MAT.stone());
  terrace.material.color.setHex(0x9a938a);
  terrace.position.set(0, 0.09, -3.0);
  terrace.receiveShadow = true; terrace.castShadow = true;
  scene.add(terrace);
  const terraceTop = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.04, 3.05), MAT.stone());
  terraceTop.material.color.setHex(0x7f7a72);
  terraceTop.position.set(0, 0.19, -3.0);
  terraceTop.receiveShadow = true;
  scene.add(terraceTop);

  /* ----- 난간(파라펫) ----- */
  const parapetMat = MAT.stone();
  parapetMat.color.setHex(0x9b9285);
  const capMat = MAT.stone(); capMat.color.setHex(0x6a6459);
  const addWall = (w, d, x, z) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 0.92, d), parapetMat);
    wall.position.set(x, 0.46, z);
    wall.castShadow = true; wall.receiveShadow = true;
    scene.add(wall);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.07, d + 0.08), capMat);
    cap.position.set(x, 0.955, z);
    cap.castShadow = true;
    scene.add(cap);
  };
  addWall(20, 0.18, 0, -7);
  addWall(20, 0.18, 0, 7);
  addWall(0.18, 14, -10, 0);
  addWall(0.18, 14, 10, 0);

  /* ----- 옥탑 계단실 ----- */
  const house = roofHouse();
  house.position.set(-7.4, 0, -3.6);
  house.rotation.y = 0.18;
  scene.add(house);

  /* ----- 물탱크 ----- */
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.5, 14), MAT.metal());
  tank.material.color.setHex(0x9aa39c);
  tank.material.roughness = 0.55;
  tank.position.set(-8.9, 0.75, 0.6);
  tank.castShadow = true; tank.receiveShadow = true;
  scene.add(tank);

  /* ----- 도시 ----- */
  const cityGround = new THREE.Mesh(
    new THREE.CircleGeometry(420, 40),
    new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 1, metalness: 0 })
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.y = -9;
  scene.add(cityGround);
  scene.add(skyline());

  /* ----- 조명 상태 ----- */
  const state = { hour: 8.2, rain: 0, cloud: 0, wet: 0 };

  function sunDir(hour) {
    const t = clamp((hour - 7.1) / 10.4, 0, 1);
    const elev = Math.sin(t * Math.PI) * 0.60; // 최대 34°
    const x = Math.cos(t * Math.PI) * 1.0;
    const y = Math.sin(elev) * 1.0 + 0.02;
    const z = -0.42;
    return new THREE.Vector3(x, y, z).normalize();
  }

  function apply(hour, weather) {
    state.hour = hour;
    const { top, hor } = skyAt(hour);
    const dir = sunDir(hour);
    const elevT = clamp(dir.y, 0, 1);
    const dayness = smoothstep(0.0, 0.22, elevT);
    const warm = 1 - smoothstep(0.05, 0.4, elevT);

    // 구름/비에 따른 채도 저하
    const cloud = weather.cloud ?? 0;
    const darken = 1 - cloud * 0.28;

    const u = sky.material.uniforms;
    u.uTop.value.copy(top).multiplyScalar(darken);
    u.uHorizon.value.copy(hor).multiplyScalar(darken * (1 + cloud * 0.05));
    u.uSun.value.copy(dir);
    u.uSunColor.value.setHSL(0.09 + (1 - warm) * 0.02, 0.55, 0.62);
    u.uSunI.value = smoothstep(-0.02, 0.14, dir.y) * (1 - cloud * 0.75);
    u.uCloud.value = cloud;

    scene.fog.color.copy(u.uHorizon.value).multiplyScalar(0.97);
    scene.fog.density = 0.0040 + cloud * 0.011 + (weather.rain > 0.2 ? 0.010 : 0);

    sun.position.copy(dir).multiplyScalar(24);
    sun.target.position.set(0, 0.6, -2);
    sun.intensity = 3.7 * dayness * (1 - cloud * 0.6);
    sun.color.setHSL(0.085 + 0.03 * (1 - warm), 0.5 + 0.25 * warm, 0.55 + 0.12 * (1 - warm));

    hemi.intensity = 0.38 + 0.72 * dayness + cloud * 0.12;
    hemi.color.copy(u.uTop.value).lerp(new THREE.Color(0xffffff), 0.35);
    hemi.groundColor.setHex(0x4a4640);

    fill.intensity = 0.18 + 0.3 * dayness;
    moon.intensity = 0.45 * (1 - dayness);
    if (skylineMat) {
      const base = new THREE.Color(0x2c333b);
      skylineMat.color.copy(base).multiplyScalar(0.25 + dayness * 0.95);
    }

    // 젖은 바닥
    const wet = clamp(state.wet, 0, 1);
    floorMat.color.setHex(0xd2d6cd).multiplyScalar(1 - wet * 0.34);
    floorMat.roughness = lerp(0.95, 0.38, wet);
    floorMat.metalness = lerp(0.02, 0.30, wet);
    puddleMat.opacity = wet * 0.72;
    puddleMat.roughness = lerp(0.35, 0.05, wet);
  }

  // 시작값
  apply(8.2, { cloud: 0, rain: 0 });

  return { apply, sun, hemi, fill, moon, sky, floorMat, state, sunDir, puddles };
}
