import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { makeGrainTexture } from './util.js';

const loader = new GLTFLoader();
let grain = null;
function grainTex() {
  if (!grain) grain = makeGrainTexture(256, 0.6);
  return grain;
}

/* ---------------- materials ---------------- */
export function clay(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: opts.roughness ?? 0.87,
    metalness: opts.metalness ?? 0.02,
    flatShading: opts.flatShading ?? true,
    bumpMap: opts.bump === false ? null : grainTex(),
    bumpScale: opts.bumpScale ?? 0.45,
    side: opts.side ?? THREE.FrontSide,
    ...opts.extra,
  });
}

export const MAT = {
  celadon: () => clay(0xa8bfae, { bumpScale: 0.28 }),
  celadonDark: () => clay(0x7f9a8b),
  terra: () => clay(0xbb7f5f, { bumpScale: 0.55 }),
  onggi: () => clay(0x7b4f36, { roughness: 0.94, bumpScale: 0.32 }),
  stone: () => clay(0x6c6862, { roughness: 0.95, bumpScale: 0.3 }),
  wood: () => clay(0x8a6746, { roughness: 0.9, bumpScale: 0.35 }),
  woodDark: () => clay(0x5e4530),
  metal: () => new THREE.MeshStandardMaterial({ color: 0x8d9490, roughness: 0.42, metalness: 0.72 }),
};

/* ---------------- loading ---------------- */
function mergeToGeometry(root) {
  root.updateMatrixWorld(true);
  const list = [];
  let best = null;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    list.push(g);
    if (!best || g.attributes.position.count > best.attributes.position.count) best = g;
  });
  if (!list.length) throw new Error('no mesh in glb');
  // 6 Lite 결과물은 보통 단일 메시. 여러 개면 가장 큰 메시를 사용한다.
  return best;
}

export async function loadGeometry(url) {
  const gltf = await loader.loadAsync(url);
  return mergeToGeometry(gltf.scene);
}

/**
 * 버텍스 클러스터링 감면 — 6 Lite 결과물(수십만 삼각형)을 웹 예산에 맞춘다.
 * 격자 셀 안의 정점을 평균내 하나로 합치고, 퇴화 삼각형을 버린다.
 */
export function decimate(geo, gridN = 64) {
  const pos = geo.attributes.position;
  if (!pos) return geo;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const cell = Math.max(size.x, size.y, size.z) / gridN || 1;
  const count = pos.count;
  const remap = new Int32Array(count);
  const sums = [];
  const counts = [];
  const keyOf = (x, y, z) =>
    `${Math.round((x - bb.min.x) / cell)}|${Math.round((y - bb.min.y) / cell)}|${Math.round((z - bb.min.z) / cell)}`;
  const map = new Map();
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = keyOf(x, y, z);
    let id = map.get(k);
    if (id === undefined) {
      id = sums.length / 3;
      map.set(k, id);
      sums.push(x, y, z);
      counts.push(1);
    } else {
      sums[id * 3] += x; sums[id * 3 + 1] += y; sums[id * 3 + 2] += z;
      counts[id] += 1;
    }
    remap[i] = id;
  }
  const nv = counts.length;
  const verts = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    verts[i * 3] = sums[i * 3] / counts[i];
    verts[i * 3 + 1] = sums[i * 3 + 1] / counts[i];
    verts[i * 3 + 2] = sums[i * 3 + 2] / counts[i];
  }
  const idxAttr = geo.index;
  const tris = [];
  const push = (a, b, c) => {
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  };
  if (idxAttr) {
    for (let i = 0; i < idxAttr.count; i += 3) {
      push(remap[idxAttr.getX(i)], remap[idxAttr.getX(i + 1)], remap[idxAttr.getX(i + 2)]);
    }
  } else {
    for (let i = 0; i + 2 < count; i += 3) push(remap[i], remap[i + 1], remap[i + 2]);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  out.setIndex(tris);
  out.computeVertexNormals();
  out.computeBoundingBox();
  return out;
}

/** 가장 긴 축을 지정 축으로 회전 정렬 */
function alignLongestTo(geo, axis) {
  geo.computeBoundingBox();
  const s = new THREE.Vector3();
  geo.boundingBox.getSize(s);
  const dims = [['x', s.x], ['y', s.y], ['z', s.z]].sort((a, b) => b[1] - a[1]);
  const from = dims[0][0];
  if (from === axis) return;
  const m = new THREE.Matrix4();
  if (from === 'y' && axis === 'x') m.makeRotationZ(-Math.PI / 2);
  else if (from === 'z' && axis === 'x') m.makeRotationY(Math.PI / 2);
  else if (from === 'x' && axis === 'y') m.makeRotationZ(Math.PI / 2);
  else if (from === 'z' && axis === 'y') m.makeRotationX(-Math.PI / 2);
  else if (from === 'x' && axis === 'z') m.makeRotationY(-Math.PI / 2);
  else if (from === 'y' && axis === 'z') m.makeRotationX(Math.PI / 2);
  geo.applyMatrix4(m);
}

/**
 * 기하 정규화
 *  mode 'up'   : Y축이 위. XZ 중심 정렬, 바닥 y=0
 *  mode 'link' : 가장 긴 축을 +X로. 원점 x=0, y/z 중심 (본 길이 1)
 *  mode 'tool' : 가장 긴 축을 +X로. 원점 x=0, y/z 중심 (그리퍼)
 */
export function prepare(geo, mode = 'up', flip = false) {
  if (mode === 'link' || mode === 'tool') {
    alignLongestTo(geo, 'x');
    if (flip) geo.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI));
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    const len = Math.max(1e-6, b.max.x - b.min.x);
    geo.translate(-b.min.x, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
    geo.scale(1 / len, 1 / len, 1 / len);
    geo.computeBoundingBox();
    geo.computeVertexNormals();
    return { geo, length: 1, radius: 0.5 * Math.max(b.max.y - b.min.y, b.max.z - b.min.z) / len };
  }
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  geo.computeBoundingBox();
  geo.computeVertexNormals();
  const size = new THREE.Vector3();
  geo.boundingBox.getSize(size);
  return { geo, size };
}

/* ---------------- 단순 병합 ---------------- */
export function mergeAll(geos) {
  const positions = [];
  const indices = [];
  let offset = 0;
  for (const g of geos) {
    const p = g.attributes.position;
    const idx = g.index;
    for (let i = 0; i < p.count; i++) positions.push(p.getX(i), p.getY(i), p.getZ(i));
    if (idx) for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
    else for (let i = 0; i < p.count; i++) indices.push(i + offset);
    offset += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  out.setIndex(indices);
  out.computeVertexNormals();
  return out;
}

/* ---------------- fallbacks (GLB 없을 때) ---------------- */
function lathe(points, seg = 32) {
  return new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(p[0], p[1])), seg);
}

export function fallbackGeometry(name) {
  switch (name) {
    case 'robot': {
      const g = new THREE.CylinderGeometry(0.36, 0.3, 0.85, 10, 1);
      g.translate(0, 0.72, 0);
      return prepare(g, 'up');
    }
    case 'armLink': {
      const g = new THREE.CylinderGeometry(0.09, 0.07, 1, 8, 1);
      g.rotateZ(-Math.PI / 2);
      g.translate(0.5, 0, 0);
      return { geo: g, length: 1, radius: 0.09 };
    }
    case 'gripper': {
      const g = new THREE.ConeGeometry(0.11, 0.3, 6, 1);
      g.rotateZ(-Math.PI / 2);
      g.translate(0.15, 0, 0);
      return { geo: g, length: 0.3, radius: 0.11 };
    }
    case 'jar':
      return prepare(lathe([
        [0.0, 0], [0.3, 0.02], [0.44, 0.22], [0.48, 0.45], [0.45, 0.66],
        [0.34, 0.82], [0.26, 0.9], [0.28, 0.96], [0.24, 0.96], [0.22, 0.86], [0.2, 0.8],
      ]), 'up');
    case 'lid': {
      const g = new THREE.CylinderGeometry(0.3, 0.3, 0.04, 28, 1);
      const k = new THREE.CylinderGeometry(0.045, 0.045, 0.07, 10, 1);
      k.translate(0, 0.055, 0);
      g.translate(0, 0.02, 0);
      return prepare(g, 'up');
    }
    case 'bench': {
      const parts = [];
      const add = (w, h, d, x, y, z) => {
        const b = new THREE.BoxGeometry(w, h, d);
        b.translate(x, y, z);
        parts.push(b);
      };
      // 상판 널
      for (let i = 0; i < 7; i++) add(2.24, 0.055, 0.115, 0, 0.47, -0.42 + i * 0.14);
      // 테두리
      add(2.3, 0.09, 0.08, 0, 0.44, 0.5);
      add(2.3, 0.09, 0.08, 0, 0.44, -0.5);
      add(0.08, 0.09, 1.08, 1.12, 0.44, 0);
      add(0.08, 0.09, 1.08, -1.12, 0.44, 0);
      // 다리
      for (const sx of [-0.98, 0.98]) for (const sz of [-0.4, 0.4]) add(0.11, 0.42, 0.11, sx, 0.21, sz);
      // 가로대
      add(2.0, 0.07, 0.09, 0, 0.16, 0);
      const merged = mergeAll(parts);
      return prepare(merged, 'up');
    }
    case 'basin':
      return prepare(lathe([
        [0.0, 0], [0.26, 0.0], [0.34, 0.06], [0.4, 0.16], [0.42, 0.215],
        [0.36, 0.225], [0.33, 0.18], [0.25, 0.09], [0.0, 0.07],
      ], 40), 'up');
    default:
      return prepare(new THREE.BoxGeometry(0.4, 0.4, 0.4), 'up');
  }
}
