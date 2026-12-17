import * as THREE from 'three';
import { CFG } from './config.js';
import { clamp, damp, lerp, easeInOut, deg } from './util.js';
import { MAT } from './assets.js';

const CANCEL = Symbol('cancel');

export class Robot {
  constructor(scene, assets) {
    this.scene = scene;
    this.assets = assets;
    this.group = new THREE.Group();
    this.group.position.set(-2.45, 0.02, 0.92);
    scene.add(this.group);

    this.baseYaw = 0;
    this.baseTargetYaw = 0;
    this.pos = this.group.position.clone();
    this.targetPos = this.pos.clone();

    // 관절 각도
    this.a = { yaw: 0, s: 0.4, e: -1.6, w: 1.0, grip: 0 };
    this.t = { yaw: 0, s: 0.4, e: -1.6, w: 1.0, grip: 0 };

    this.busy = false;
    this.queue = [];
    this.timers = [];
    this.token = { cancelled: false };
    this.holdLid = null;
    this.state = 'idle';
    this.drivePhase = 0;
    this.colliders = [];   // { name, x, z, rot, halfW, halfD, pad } 회전 사각형
    this.collisionHits = 0;

    this._build();
  }

  _build() {
    const A = this.assets;
    const bodyScale = 1.16 / Math.max(0.4, (A.robot?.size?.y || 1.9));
    const body = new THREE.Mesh(A.robot.geo, MAT.celadon());
    body.castShadow = true; body.receiveShadow = true;
    body.scale.setScalar(bodyScale);
    body.position.y = 0.0;
    this.body = body;
    this.group.add(body);

    // 어깨 (몸체 기준 로컬)
    const sh = CFG.robot.shoulder;
    this.armRoot = new THREE.Group();
    this.armRoot.position.set(sh[0], sh[1], sh[2]);
    this.group.add(this.armRoot);

    // 어깨 마운트 링
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 18), MAT.terra());
    ring.rotation.y = Math.PI / 2;
    ring.castShadow = true;
    this.armRoot.add(ring);

    // 1축 요
    this.yawBone = new THREE.Group();
    this.armRoot.add(this.yawBone);

    // 2축 어깨 피치
    this.shoulderBone = new THREE.Group();
    this.yawBone.add(this.shoulderBone);

    const linkGeo = A.armLink.geo;
    const mkLink = (len, mat) => {
      const m = new THREE.Mesh(linkGeo, mat);
      m.scale.set(len, 0.62, 0.62);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    };

    this.upper = mkLink(CFG.robot.upperLen, MAT.celadon());
    this.shoulderBone.add(this.upper);

    // 3축 팔꿈치
    this.elbowBone = new THREE.Group();
    this.elbowBone.position.x = CFG.robot.upperLen;
    this.shoulderBone.add(this.elbowBone);
    const elbowJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.14, 12), MAT.terra());
    elbowJoint.rotation.x = Math.PI / 2;
    elbowJoint.castShadow = true;
    this.elbowBone.add(elbowJoint);

    this.fore = mkLink(CFG.robot.foreLen, MAT.celadon());
    this.elbowBone.add(this.fore);

    // 4축 손목
    this.wristBone = new THREE.Group();
    this.wristBone.position.x = CFG.robot.foreLen;
    this.elbowBone.add(this.wristBone);
    const wristJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.11, 12), MAT.terra());
    wristJoint.rotation.x = Math.PI / 2;
    wristJoint.castShadow = true;
    this.wristBone.add(wristJoint);

    // 그리퍼
    const tool = new THREE.Mesh(A.gripper.geo, MAT.terra());
    const toolLen = CFG.robot.wristLen;
    tool.scale.setScalar(toolLen);
    tool.castShadow = true;
    this.wristBone.add(tool);

    // 자석 그립 표시 (보이지 않는 그립 중심)
    this.hold = new THREE.Object3D();
    this.hold.position.set(toolLen * 0.62, 0, 0);
    this.wristBone.add(this.hold);

    const gripRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.008, 6, 16),
      new THREE.MeshStandardMaterial({ color: 0x9fd8e8, emissive: 0x2b6f8a, emissiveIntensity: 1.4, roughness: 0.4, metalness: 0.2 })
    );
    gripRing.rotation.y = Math.PI / 2;
    gripRing.visible = false;
    this.hold.add(gripRing);
    this.gripRing = gripRing;

    // 국자 (젓기용)
    const ladle = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.34, 7), MAT.woodDark());
    handle.rotation.z = Math.PI / 2;
    handle.position.x = 0.15;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), MAT.wood());
    bowl.position.x = 0.33;
    bowl.rotation.z = -Math.PI / 2;
    ladle.add(handle, bowl);
    ladle.visible = false;
    this.hold.add(ladle);
    this.ladle = ladle;

    // 바퀴 (표시용 회전은 생략, 서스펜션만)
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.16, depthWrite: false })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.012;
    this.group.add(this.shadow);

    this._apply();
  }

  /* ---------- 각도 적용 ---------- */
  _apply() {
    this.yawBone.rotation.y = this.a.yaw;
    this.shoulderBone.rotation.z = this.a.s;
    this.elbowBone.rotation.z = this.a.e;
    this.wristBone.rotation.z = this.a.w;
  }

  get shoulderWorld() {
    return this.armRoot.getWorldPosition(new THREE.Vector3());
  }

  /** 그립 중심 목표(월드) → 관절 목표각 (로봇 로컬 좌표계로 변환해 계산) */
  aimAt(worldPoint) {
    this.group.updateMatrixWorld(true);
    const p = this.group.worldToLocal(worldPoint.clone());
    const sh = new THREE.Vector3(...CFG.robot.shoulder);
    const d = p.sub(sh);
    const yaw = Math.atan2(-d.z, d.x);
    const dx = Math.hypot(d.x, d.z);
    const dy = d.y;
    const L1 = CFG.robot.upperLen, L2 = CFG.robot.foreLen;
    const wristLift = 0.16;
    const tgtY = dy + wristLift;
    const hor = dx;
    const dist = clamp(Math.hypot(hor, tgtY), 0.25, L1 + L2 - 0.01);
    const aAng = Math.atan2(tgtY, hor);
    const cosA = clamp((dist * dist + L1 * L1 - L2 * L2) / (2 * dist * L1), -1, 1);
    const alpha = Math.acos(cosA);
    const sPitch = aAng + alpha;
    const cosB = clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
    const beta = Math.acos(cosB);
    const ePitch = -(Math.PI - beta);
    const wPitch = -Math.PI / 2 - sPitch - ePitch;
    this.t.yaw = yaw;
    this.t.s = sPitch;
    this.t.e = ePitch;
    this.t.w = wPitch;
    return { yaw, s: sPitch, e: ePitch, w: wPitch, dist };
  }

  grip(on) { this.t.grip = on ? 1 : 0; }

  /* ---------- 시간/스케줄 ---------- */
  sleep(sec) {
    return new Promise((res) => this.timers.push({ t: sec, res }));
  }

  update(dt, speedK = 1) {
    // 타이머
    if (this.timers.length) {
      const done = [];
      for (const tm of this.timers) {
        tm.t -= dt;
        if (tm.t <= 0) done.push(tm);
      }
      if (done.length) {
        this.timers = this.timers.filter((x) => !done.includes(x));
        done.forEach((x) => x.res());
      }
    }

    // 위치 이동
    const toT = this.targetPos.clone().sub(this.pos);
    const dist = toT.length();
    if (dist > 0.002) {
      const step = Math.min(dist, dt * CFG.robot.maxSpeed * 1.15);
      this.pos.add(toT.normalize().multiplyScalar(step));
      this.drivePhase += step * 6.2;
      const bob = Math.sin(this.drivePhase) * 0.006;
      this.group.position.set(this.pos.x, 0.02 + Math.abs(bob), this.pos.z);

      // 소품 충돌체 밖으로 밀어낸다(평상·물동이)
      for (const c of this.colliders) {
        const dx = this.pos.x - c.x;
        const dz = this.pos.z - c.z;
        const cos = Math.cos(c.rot), sin = Math.sin(c.rot);
        let lx = dx * cos - dz * sin;   // 소품 로컬 좌표
        let lz = dx * sin + dz * cos;
        const hw = c.halfW + (c.pad || 0);
        const hd = c.halfD + (c.pad || 0);
        if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
          // 가장 가까운 면 쪽으로 밀어낸다
          if (hw - Math.abs(lx) < hd - Math.abs(lz)) lx = (lx < 0 ? -1 : 1) * hw;
          else lz = (lz < 0 ? -1 : 1) * hd;
          this.pos.x = c.x + (lx * cos + lz * sin);
          this.pos.z = c.z + (-lx * sin + lz * cos);
          this.group.position.set(this.pos.x, 0.02 + Math.abs(bob), this.pos.z);
          this.collisionHits++;
        }
      }
    }

    // 요 회전
    let dyaw = this.baseTargetYaw - this.baseYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.baseYaw += dyaw * Math.min(1, dt * 4.2);
    this.group.rotation.y = this.baseYaw;

    // 관절 댐핑
    const k = 7.5;
    this.a.yaw = damp(this.a.yaw, this.t.yaw, k, dt);
    this.a.s = damp(this.a.s, this.t.s, k, dt);
    this.a.e = damp(this.a.e, this.t.e, k, dt);
    this.a.w = damp(this.a.w, this.t.w, k * 1.2, dt);
    this.a.grip = damp(this.a.grip, this.t.grip, 12, dt);
    this._apply();

    this.gripRing.visible = this.a.grip > 0.35;
    if (this.gripRing.visible) {
      this.gripRing.scale.setScalar(1 + Math.sin(performance.now() * 0.004) * 0.06);
      this.gripRing.material.emissiveIntensity = 0.8 + this.a.grip * 1.6;
    }
    this.shadow.position.set(0, 0.012, 0);
  }

  servoReadout() {
    return [
      { name: 'S1', label: '베이스', v: deg(this.baseYaw), range: 180 },
      { name: 'S2', label: '어깨', v: deg(this.a.s), range: 160 },
      { name: 'S3', label: '팔꿈치', v: deg(this.a.e), range: 160 },
      { name: 'S4', label: '손목', v: deg(this.a.w), range: 180 },
      { name: 'S5', label: '그립', v: this.a.grip * 100, range: 100 },
    ];
  }

  /* ---------- 작업 ---------- */
  enqueue(fn) {
    const p = new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
    });
    this._pump();
    return p;
  }

  async _pump() {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    this.token = { cancelled: false };
    try {
      const r = await job.fn(this.token);
      job.resolve(r);
    } catch (err) {
      if (err === CANCEL) job.reject(err);
      else { console.warn('robot task error', err); job.reject(err); }
    } finally {
      this.busy = false;
      this.state = 'idle';
      if (this.queue.length) this._pump();
    }
  }

  _check(tok) { if (tok.cancelled) throw CANCEL; }

  async _move(x, z, yaw, tok, speed = 1) {
    this.targetPos.set(x, 0.02, z);
    this.baseTargetYaw = yaw;
    const d = this.pos.distanceTo(this.targetPos);
    const t = d / (CFG.robot.maxSpeed * speed);
    let el = 0;
    while (el < t) {
      this._check(tok);
      await this.sleep(0.05);
      el += 0.05;
    }
    this.targetPos.set(x, 0.02, z);
  }

  /** 목표 그립 지점까지 팔 뻗기 (초) */
  async _reach(worldPoint, sec, tok) {
    const start = this.hold.getWorldPosition(new THREE.Vector3());
    const p0 = start.clone();
    const steps = Math.max(3, Math.round(sec / 0.05));
    for (let i = 1; i <= steps; i++) {
      this._check(tok);
      const k = easeInOut(i / steps);
      const p = p0.clone().lerp(worldPoint, k);
      p.y += Math.sin(k * Math.PI) * 0.06; // 살짝 아치
      this.aimAt(p);
      await this.sleep(sec / steps);
    }
  }

  async _retract(tok) {
    this.ladle.visible = false;
    this.grip(false);
    const rest = new THREE.Vector3(0.55, 1.15, 0.42).applyMatrix4(this.group.matrixWorld);
    await this._reach(rest, 0.8, tok);
  }
}
