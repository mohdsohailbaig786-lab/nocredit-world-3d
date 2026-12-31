// World audit: counts problems in every loaded district and fixes the ones that are safe to fix.
//   sunk      an object whose base is under the ground: moved up to the ground (fixed)
//   raised    an object whose base is above the ground: counted only (signs, lamps and framed pictures are raised on purpose)
//   overlap   two static colliders that sit inside each other: counted only
//   car in    a car spawn point that is inside a static collider: counted only
import * as THREE from 'three';

const EPS = 0.15;

function boxOf(c) { return c.type === 'box' ? c : null; }

function overlapBoxBox(a, b) {
  const dx = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x);
  const dz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z);
  return dx > 0.2 && dz > 0.2;
}
function insideBoxCircle(b, c) {
  const x = Math.min(Math.max(c.x, b.min.x), b.max.x), z = Math.min(Math.max(c.z, b.min.z), b.max.z);
  return Math.hypot(c.x - x, c.z - z) < c.r - 0.2;
}
function overlapCircles(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r - 0.3; }

function countOverlaps(cols) {
  let n = 0;
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
    const a = cols[i], b = cols[j];
    if (a.type === 'box' && b.type === 'box') { if (overlapBoxBox(a, b)) n++; }
    else if (a.type === 'circle' && b.type === 'circle') { if (overlapCircles(a, b)) n++; }
    else if (a.type === 'box' && b.type === 'circle') { if (insideBoxCircle(a, b)) n++; }
    else if (a.type === 'circle' && b.type === 'box') { if (insideBoxCircle(b, a)) n++; }
  }
  return n;
}

function inAnyCollider(cols, x, z) {
  for (const c of cols) {
    if (c.type === 'circle') { if (Math.hypot(x - c.x, z - c.z) < c.r) return true; }
    else if (x > c.min.x && x < c.max.x && z > c.min.z && z < c.max.z) return true;
  }
  return false;
}

// Checks one district. fix = true moves sunk objects up to the ground.
function auditDistrict(r, fix) {
  const res = { objects: 0, sunk: 0, raised: 0, overlaps: 0, carIn: 0, fixed: 0 };
  const statics = r.ctx.colliders.filter(c => !c.car);
  res.overlaps = countOverlaps(statics);
  for (const child of r.group.children) {
    // instanced copies (placeMany): check every instance's base height
    if (child.isInstancedMesh) {
      const geo = child.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
      const gmin = geo.boundingBox.min.y;
      const m = new THREE.Matrix4();
      for (let i = 0; i < child.count; i++) {
        child.getMatrixAt(i, m);
        const e = m.elements;
        const sy = Math.hypot(e[4], e[5], e[6]);
        const base = e[13] + gmin * sy;
        res.objects++;
        if (base < -EPS) { res.sunk++; if (fix) { e[13] -= base; child.setMatrixAt(i, m); res.fixed++; } }
        else if (base > EPS) res.raised++;
      }
      if (fix) child.instanceMatrix.needsUpdate = true;
      continue;
    }
    if (child.isMesh && child.geometry && child.geometry.type === 'PlaneGeometry') continue; // ground and floor planes
    if (child.isLight || child.isPoints) continue;
    res.objects++;
    const bb = new THREE.Box3().setFromObject(child);
    if (bb.isEmpty()) continue;
    if (bb.min.y < -EPS) { res.sunk++; if (fix) { child.position.y -= bb.min.y; child.updateMatrixWorld(true); res.fixed++; } }
    else if (bb.min.y > EPS) res.raised++;
  }
  for (const car of r.ctx.cars) if (inAnyCollider(statics, car.pos.x, car.pos.z)) res.carIn++;
  return res;
}

export function auditAll(world, fix = false) {
  const per = {};
  const total = { districts: 0, objects: 0, sunk: 0, raised: 0, overlaps: 0, carIn: 0, fixed: 0 };
  for (const r of world.ready.values()) {
    const res = auditDistrict(r, fix);
    per[r.D.id] = res;
    total.districts++;
    for (const k of ['objects', 'sunk', 'raised', 'overlaps', 'carIn', 'fixed']) total[k] += res[k];
  }
  return { total, per };
}
