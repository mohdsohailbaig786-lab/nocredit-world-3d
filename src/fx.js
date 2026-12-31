// Ambient particles: dust motes in the air, leaves in the forest, fireflies at night.
// Each layer is one THREE.Points object that is moved on the CPU around the player, so it is cheap.
import * as THREE from 'three';

// shared settings read by the districts (planar mirror on/off) and by main
export const gfx = { quality: 'high' };

const COUNTS = {
  low: { dust: 0, leaves: 0, flies: 0 },
  medium: { dust: 120, leaves: 50, flies: 50 },
  high: { dust: 260, leaves: 120, flies: 120 },
};
const BOX = 60; // particles live in a 60 m box around the player

function layer(n, color, size, additive = false) {
  const base = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) base[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const mat = new THREE.PointsMaterial({
    color, size, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.visible = false;
  return { pts, base, n, geo };
}

const wrapv = (v, m) => ((v % m) + m) % m;

export class Motes {
  constructor(scene) {
    this.dust = layer(COUNTS.high.dust, 0xfff1d6, 0.07, false);
    this.leaves = layer(COUNTS.high.leaves, 0xb88a3c, 0.22, false);
    this.flies = layer(COUNTS.high.flies, 0xf4ff9a, 0.2, true);
    for (const l of [this.dust, this.leaves, this.flies]) scene.add(l.pts);
    this.quality = 'high';
    this.district = 'hub';
    this.night = false;
  }

  setQuality(q) { this.quality = q; gfx.quality = q; }
  setScene(district, night) { this.district = district; this.night = night; }

  update(t, focus) {
    const c = COUNTS[this.quality] || COUNTS.high;
    const wantDust = c.dust > 0;
    const wantLeaves = c.leaves > 0 && this.district === 'forest';
    const wantFlies = c.flies > 0 && this.night && (this.district === 'hub' || this.district === 'forest' || this.district === 'city');
    this.dust.pts.visible = wantDust; this.leaves.pts.visible = wantLeaves; this.flies.pts.visible = wantFlies;
    if (wantDust) this.place(this.dust, c.dust, focus, (b, i) => {
      const y = 0.4 + b[1] * 9 + Math.sin(t * 0.3 + i) * 0.3;
      return [b[0] * BOX, y, b[2] * BOX];
    }, t * 0.2, 0);
    if (wantLeaves) this.place(this.leaves, c.leaves, focus, (b, i) => {
      const y = wrapv(b[1] * 12 - t * 0.9 - i * 0.01, 12);
      return [b[0] * BOX + Math.sin(t * 0.7 + i) * 0.8, y, b[2] * BOX + Math.cos(t * 0.5 + i) * 0.8];
    }, 0, 0);
    if (wantFlies) this.place(this.flies, c.flies, focus, (b, i) => {
      const y = 0.6 + b[1] * 3.5 + Math.sin(t * 1.3 + i * 2.1) * 0.4;
      return [b[0] * 40 + Math.sin(t * 0.4 + i) * 2, y, b[2] * 40 + Math.cos(t * 0.35 + i * 1.7) * 2];
    }, 0, 0);
  }

  place(l, count, focus, fn, dx, dz) {
    const arr = l.geo.attributes.position.array;
    const range = Math.min(count, l.n);
    const box = l.pts.material === this.flies.pts.material ? 40 : BOX;
    for (let i = 0; i < range; i++) {
      const b = [l.base[i * 3], l.base[i * 3 + 1], l.base[i * 3 + 2]];
      let [x, y, z] = fn(b, i);
      // wrap x and z around the focus so the cloud follows the player
      x = focus.x - box / 2 + wrapv(x - focus.x + box / 2, box);
      z = focus.z - box / 2 + wrapv(z - focus.z + box / 2, box);
      arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
    }
    l.geo.setDrawRange(0, range);
    l.geo.attributes.position.needsUpdate = true;
  }
}
