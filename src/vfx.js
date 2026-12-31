// Visual effects: rain, flames, explosions, smoke puffs, pool water and caustics.
import * as THREE from 'three';
import { loadTex } from './assets.js';

const V = 'assets/vfx/';
const additive = (map, extra = {}) => new THREE.SpriteMaterial({ map, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...extra });

export class Rain {
  constructor(scene) {
    const n = 1400, pos = new Float32Array(n * 6);
    this.n = n; this.pos = pos;
    for (let i = 0; i < n; i++) this.reset(i, true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbcd6ff, transparent: true, opacity: 0.32, depthWrite: false }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.center = new THREE.Vector3();
  }
  reset(i, initial = false) {
    const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60;
    const p = this.pos, o = i * 6;
    p[o] = x; p[o + 1] = y; p[o + 2] = z;
    p[o + 3] = x - 0.12; p[o + 4] = y + 0.7; p[o + 5] = z;
    if (!initial) this.mesh.geometry.attributes.position.needsUpdate = true;
  }
  update(dt, camPos, on) {
    this.mesh.visible = on;
    if (!on) return;
    this.mesh.position.set(Math.round(camPos.x / 60) * 60, camPos.y - 10, Math.round(camPos.z / 60) * 60);
    const p = this.pos;
    for (let i = 0; i < this.n; i++) {
      const o = i * 6, s = 14 * dt;
      p[o + 1] -= s; p[o + 4] -= s;
      if (p[o + 1] < 0) { this.reset(i); }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
  }
}

// Flame strip, billboard with flicker.
export function flame(scene, x, y, z, file, w, scale = 1) {
  const map = loadTex(V + file, true);
  const sp = new THREE.Sprite(additive(map));
  const ar = (map.image && map.image.height) ? map.image.height / map.image.width : 0.4;
  sp.scale.set(w * scale, w * scale * ar, 1);
  sp.position.set(x, y, z);
  sp.userData.base = w * scale;
  sp.userData.ar = ar;
  sp.userData.phase = Math.random() * 10;
  scene.add(sp);
  return sp;
}
export function flameUpdate(sp, t) {
  const k = 1 + Math.sin(t * 13 + sp.userData.phase) * 0.08 + Math.sin(t * 5.3 + sp.userData.phase) * 0.06;
  sp.scale.set(sp.userData.base * k, sp.userData.base * sp.userData.ar * k * 1.1, 1);
  sp.material.opacity = 0.85 + Math.sin(t * 9 + sp.userData.phase) * 0.12;
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.t = 0;
    this.items = [];
    this.puffs = [];
    this.explo = null;
    this.explTimer = 5;
    this.explPos = null;
    this.puffMats = ['whitePuff00', 'whitePuff05', 'whitePuff10', 'whitePuff15'].map(n => loadTex(`${V}smoke/${n}.png`, true));
    this.puffTimer = 0;
    this.puffFrom = null;
    this.flames = [];
  }
  setSmokeSource(p) { this.puffFrom = p.clone(); }
  setExplosionAt(p) { this.explPos = p.clone(); }
  update(dt, camera) {
    this.t += dt;
    for (const f of this.flames) flameUpdate(f, this.t);
    // Smoke puffs rise and fade.
    if (this.puffFrom) {
      this.puffTimer -= dt;
      if (this.puffTimer <= 0) {
        this.puffTimer = 0.28;
        const map = this.puffMats[Math.floor(Math.random() * this.puffMats.length)];
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0.5, color: 0x9a9a9a }));
        sp.position.copy(this.puffFrom).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4));
        sp.userData = { life: 0, max: 4 + Math.random() * 2, vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3 };
        this.scene.add(sp); this.puffs.push(sp);
      }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i], u = p.userData;
      u.life += dt;
      const k = u.life / u.max;
      p.position.y += dt * 0.9; p.position.x += u.vx * dt; p.position.z += u.vz * dt;
      p.scale.setScalar(1 + k * 4);
      p.material.opacity = 0.5 * (1 - k);
      if (k >= 1) { this.scene.remove(p); p.material.dispose(); this.puffs.splice(i, 1); }
    }
    // Explosion: sprite grows and fades, every few seconds.
    if (this.explPos) {
      this.explTimer -= dt;
      if (!this.explo && this.explTimer <= 0) {
        const map = loadTex(V + 'explosion/explosion_96.png', true);
        this.explo = new THREE.Sprite(additive(map));
        this.explo.position.copy(this.explPos).add(new THREE.Vector3(0, 2.2, 0));
        this.explo.userData.life = 0;
        this.scene.add(this.explo);
      }
      if (this.explo) {
        const e = this.explo, u = e.userData;
        u.life += dt;
        const k = u.life / 1.4;
        e.scale.setScalar(0.5 + k * 5);
        e.material.opacity = Math.max(0, 1 - k);
        if (k >= 1) { this.scene.remove(e); e.material.map = null; e.material.dispose(); this.explo = null; this.explTimer = 6 + Math.random() * 3; }
      }
    }
  }
}

// Pool: water surface plus a caustics overlay that scrolls.
export function pool(scene, x, z, r) {
  const g = new THREE.Group();
  const water = new THREE.Mesh(new THREE.CircleGeometry(r, 48),
    new THREE.MeshStandardMaterial({ color: 0x2a86a8, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.8 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.008;
  const cmap = loadTex(V + 'caustics.png', true);
  cmap.wrapS = cmap.wrapT = THREE.RepeatWrapping;
  const caus = new THREE.Mesh(new THREE.CircleGeometry(r, 48),
    new THREE.MeshBasicMaterial({ map: cmap, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  caus.rotation.x = -Math.PI / 2; caus.position.y = 0.012;
  g.add(water, caus);
  g.position.set(x, 0, z);
  scene.add(g);
  return { group: g, caus };
}
export function poolUpdate(p, t) {
  p.caus.material.map.offset.set(Math.sin(t * 0.05) * 0.2 + t * 0.01, t * 0.02);
}
