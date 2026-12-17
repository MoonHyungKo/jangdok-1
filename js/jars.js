import * as THREE from 'three';
import { CFG } from './config.js';
import { MAT } from './assets.js';
import { clamp, easeInOut } from './util.js';

const TERRACE_TOP = 0.21;

export class JarSet {
  constructor(scene, assets) {
    this.scene = scene;
    this.list = [];
    this.group = new THREE.Group();
    scene.add(this.group);

    const geo = assets.jar.geo;
    const lidGeo = assets.lid.geo;
    const jarMat = MAT.onggi();
    const lidMat = MAT.stone();

    CFG.jars.forEach((cfg, i) => {
      const g = new THREE.Group();
      g.position.set(cfg.x, TERRACE_TOP, cfg.z);
      this.group.add(g);

      const h = cfg.scale * 1.0;
      const body = new THREE.Mesh(geo, jarMat);
      const s = h / Math.max(0.1, assets.jar.size.y);
      body.scale.setScalar(s);
      body.castShadow = true;
      body.receiveShadow = true;
      body.rotation.y = (i * 1.7) % (Math.PI * 2);
      g.add(body);

      // 장 표면 (뚜껑 열렸을 때 보이는 내용물)
      const inner = new THREE.Mesh(
        new THREE.CircleGeometry(h * 0.19, 20),
        new THREE.MeshStandardMaterial({ color: i % 3 === 2 ? 0x7a2a16 : 0x2f1a12, roughness: 0.72, metalness: 0.02 })
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = h * 0.86;
      g.add(inner);

      // 뚜껑
      const lid = new THREE.Mesh(lidGeo, lidMat);
      const lidD = h * 0.62;
      const ls = lidD / Math.max(0.1, assets.lid.size.x);
      lid.scale.setScalar(ls);
      lid.castShadow = true;
      lid.receiveShadow = true;
      this.scene.add(lid);

      const closedPos = new THREE.Vector3(cfg.x, TERRACE_TOP + h * 0.965, cfg.z);
      const side = i % 2 === 0 ? 1 : -1;
      const openPos = new THREE.Vector3(
        cfg.x + side * (0.60 + h * 0.16),
        TERRACE_TOP + 0.012,
        cfg.z + 0.34
      );
      lid.position.copy(closedPos);

      const jar = {
        id: i,
        name: cfg.name,
        group: g,
        body,
        inner,
        lid,
        lidD,
        closedPos,
        openPos,
        topY: TERRACE_TOP + h * 0.965,
        knobY: TERRACE_TOP + h * 0.965 + lidD * 0.115,
        radius: h * 0.24,
        height: h,
        openAmount: 0,
        state: 'closed',
        carried: false,
        // 뚜껑 집는 지점(월드)
        knobPoint() {
          return new THREE.Vector3(this.lid.position.x, this.lid.position.y + this.lidD * 0.13, this.lid.position.z);
        },
        setOpen(t) {
          this.openAmount = clamp(t, 0, 1);
          if (this.carried) return;
          const k = easeInOut(this.openAmount);
          const p = this.closedPos.clone().lerp(this.openPos, k);
          p.y += Math.sin(k * Math.PI) * 0.16;
          this.lid.position.copy(p);
          this.lid.rotation.y = k * 0.5;
          this.state = this.openAmount > 0.85 ? 'open' : this.openAmount < 0.15 ? 'closed' : 'busy';
        },
      };
      this.list.push(jar);
    });
  }

  /** 레이캐스트로 장독 찾기 */
  pick(raycaster) {
    const meshes = this.list.map((j) => j.body);
    const hits = raycaster.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const m = hits[0].object;
    return this.list.find((j) => j.body === m) || null;
  }
}
