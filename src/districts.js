// The seven districts. Each builder loads what it needs, places it and returns { group, ctx }.
// ctx: colliders (box/circle, cars have .car ref), interact (text prompts), cars, npcs, updaters(t, dt, cam), fx, lights.
import * as THREE from 'three';
import { loadAll, fitted, placeMany, surfaceMat, brickMat, loadTex } from './assets.js';
import { pool, flame, flameUpdate, Effects, poolUpdate } from './vfx.js';
import { Car, Walker } from './player.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { characterGltf } from './characters.js';
import { gfx } from './fx.js';

const M = 'assets/models/';
const ART = 'assets/art/';
export const CAR_YAW = 0; // model forward offset, checked in browser

export const DISTRICTS = [
  { id: 'hub', name: 'Hub Plaza and VFX Park', c: [0, 0], surface: 'stone', amb: {} },
  { id: 'city', name: 'Suburban City', c: [95, 10], surface: 'stone', amb: {} },
  { id: 'forest', name: 'Forest Trail', c: [-95, 0], surface: 'leaves', amb: { forest: 0.6, birds: 0.5 } },
  { id: 'race', name: 'Racing Circuit', c: [0, 150], surface: 'gravel', amb: {} },
  { id: 'gallery', name: 'Gallery of Paintings', c: [95, -95], surface: 'wood', amb: {} },
  { id: 'apartment', name: 'Furnished Apartment', c: [-110, -110], surface: 'wood', amb: {} },
  { id: 'scifi', name: 'Sci-Fi Robot Zone', c: [-20, -190], surface: 'stone', amb: { scifi: 0.55 } },
];

// Surface under a point (drives footstep sounds). Race track band is hard stone, infield is gravel.
export function surfaceOf(D, x, z) {
  if (D.id === 'forest' && Math.hypot(x + 120, z - 25) < 12) return 'mud';
  if (D.id === 'race') {
    const r = Math.hypot((x - 0) / 60, (z - 150) / 35);
    return r > 0.85 && r < 1.15 ? 'stone' : 'gravel';
  }
  return D.surface;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const ctxFor = (D, group) => ({ D, group, colliders: [], interact: [], cars: [], npcs: [], updaters: [], fx: null, lights: [] });
const N_ = (f) => M + f;

// Single placed instance (for items that need a height or a non-ground position).
function put(ctx, gltf, opt, x, y, z, yaw = 0, collide = null, r = 0.6) {
  const root = fitted(gltf, opt);
  root.position.set(x, y, z); root.rotation.y = yaw;
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ctx.group.add(root);
  if (collide === 'circle') ctx.colliders.push({ type: 'circle', x, z, r });
  return root;
}

function wallBox(ctx, x1, z1, x2, z2, h, mat, t = 0.4) {
  const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len + t, h, t), mat);
  m.position.set((x1 + x2) / 2, h / 2, (z1 + z2) / 2);
  m.rotation.y = -Math.atan2(dz, dx);
  m.castShadow = true; m.receiveShadow = true;
  ctx.group.add(m);
  ctx.colliders.push({ type: 'box', min: new THREE.Vector3(Math.min(x1, x2) - t / 2, 0, Math.min(z1, z2) - t / 2), max: new THREE.Vector3(Math.max(x1, x2) + t / 2, h, Math.max(z1, z2) + t / 2) });
}

function plane(g, x, z, w, d, mat, y = 0.02) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  g.add(m); return m;
}

// Parked or drivable car. Collider carries a ref so the car can ignore itself.
function addCar(ctx, gltf, name, x, z, yaw, len) {
  const root = fitted(gltf, { len });
  root.position.set(x, 0, z); root.rotation.y = yaw; root.userData.name = name;
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ctx.group.add(root);
  const car = new Car(root, CAR_YAW);
  car.heading = yaw;
  car.name = name;
  ctx.cars.push(car);
  ctx.colliders.push({ type: 'circle', x, z, r: 1.5, car });
  return car;
}

// Walking/animated character that moves on a circle (or stays put when speed is 0).
function addActor(ctx, gltf, opt, x, z, o = {}) {
  const root = fitted(gltf, opt);
  root.position.set(x, 0, z);
  ctx.group.add(root);
  const w = new Walker(root);
  w.setClips(gltf.animations || []);
  const idle = w.pick(o.idle || ['Idle', 'idle']);
  const walk = w.pick(o.walk || ['Walking_A', 'walk']);
  w.play(idle, 0.1);
  const actor = { w, root, t: Math.random() * 6, cx: x, cz: z, radius: o.radius || 0, speed: o.speed || 0 };
  ctx.npcs.push(actor);
  ctx.updaters.push((t, dt) => {
    w.mixer.update(dt);
    if (actor.radius > 0) {
      actor.t += dt * actor.speed / actor.radius;
      const px = actor.cx + Math.cos(actor.t) * actor.radius, pz = actor.cz + Math.sin(actor.t) * actor.radius;
      root.position.set(px, 0, pz);
      root.rotation.y = Math.atan2(-Math.sin(actor.t), Math.cos(actor.t));
      w.play(walk, 0.2);
    } else if (o.spin) {
      root.rotation.y = Math.sin(t * 0.4) * 0.8 + (o.yaw || 0);
    }
  });
  return actor;
}

// --- Hub plaza and VFX park -------------------------------------------------
export async function buildHub() {
  const ctx = ctxFor(DISTRICTS[0], new THREE.Group()); const g = ctx.group;
  const keys = ['lamp', 'oak', 'pine', 'stone', 'campfire', 'bush', 'grass', 'flower', 'mush', 'cactus', 'pot', 'pickup', 'kart'];
  const path = { lamp: N_('ph/street_lamp_01/street_lamp_01_1k.gltf'), oak: N_('nature/tree_oak.glb'), pine: N_('nature/tree_pineTallA.glb'),
    stone: N_('nature/stone_largeA.glb'), campfire: N_('nature/campfire_logs.glb'), bush: N_('nature/plant_bushLarge.glb'),
    grass: N_('nature/grass_large.glb'), flower: N_('nature/flower_redA.glb'), mush: N_('nature/mushroom_red.glb'),
    cactus: N_('vuena/ap_plant_cactus.glb'), pot: N_('ph/potted_plant_02/potted_plant_02_1k.gltf'),
    pickup: N_('mint/single-cab-pickup-truck.glb'), kart: N_('cars/kart-oobi.glb') };
  const got = await loadAll(keys.map(k => path[k]));
  const A = {}; keys.forEach((k, i) => A[k] = got[i]);

  // marble plaza with a round hole for the pool, so the basin water is actually visible
  {
    const sh = new THREE.Shape(); sh.moveTo(-60, -60); sh.lineTo(60, -60); sh.lineTo(60, 60); sh.lineTo(-60, 60); sh.lineTo(-60, -60);
    sh.holes.push(new THREE.Path().absarc(8, 6, 7.2, 0, Math.PI * 2, true));
    const geo = new THREE.ShapeGeometry(sh, 48);
    const uv = geo.attributes.position; const uvs = new Float32Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) { uvs[i * 2] = (uv.getX(i) + 60) / 120; uvs[i * 2 + 1] = (uv.getY(i) + 60) / 120; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    const plaza = new THREE.Mesh(geo, surfaceMat('marble', [24, 24], 0xf2efe8, 0.6));
    plaza.rotation.x = -Math.PI / 2; plaza.position.y = 0.02; plaza.receiveShadow = true; g.add(plaza);
  }
  const p = pool(g, 8, -6, 7);
  ctx.colliders.push({ type: 'circle', x: 8, z: -6, r: 7.6 });
  ctx.updaters.push((t) => poolUpdate(p, t));
  // planar reflection on the pool (Medium and High only; Low keeps the plain water)
  const poolWater = p.group.children[0];
  const mirror = new Reflector(new THREE.CircleGeometry(6.9, 40), { clipBias: 0.003, textureWidth: 512, textureHeight: 512, color: 0x7fb4c8 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(8, 0.008, -6); g.add(mirror);
  ctx.updaters.push(() => { const on = gfx.quality !== 'low'; mirror.visible = on; poolWater.visible = !on; });
  const rim = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; rim.push({ x: 8 + Math.cos(a) * 7.6, z: -6 + Math.sin(a) * 7.6, yaw: a, collide: 'circle', r: 0.6 }); }
  placeMany(fitted(A.stone, { len: 1.6 }), rim, g, ctx.colliders);

  const lamps = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; lamps.push({ x: Math.cos(a) * 19, z: Math.sin(a) * 19, yaw: -a, collide: 'circle', r: 0.35 }); }
  placeMany(fitted(A.lamp, { height: 6.2 }), lamps, g, ctx.colliders);

  const rg = rng(7);
  const trees = [];
  for (let i = 0; i < 26; i++) { const a = rg() * Math.PI * 2, rr = 42 + rg() * 20; trees.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, yaw: rg() * 6, s: 0.9 + rg() * 0.4, collide: 'circle', r: 0.9 }); }
  placeMany(fitted(A.oak, { height: 9 }), trees.slice(0, 13), g, ctx.colliders);
  placeMany(fitted(A.pine, { height: 10 }), trees.slice(13), g, ctx.colliders);

  const bushes = [];
  for (let i = 0; i < 60; i++) { const a = rg() * 6.28, rr = 26 + rg() * 30; bushes.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, yaw: rg() * 6, s: 0.8 + rg() * 0.5 }); }
  placeMany(fitted(A.bush, { height: 1.2 }), bushes, g, ctx.colliders);
  placeMany(fitted(A.grass, { height: 0.9 }), bushes.slice(0, 30).map(b => ({ ...b, x: b.x + 2 })), g, ctx.colliders);
  placeMany(fitted(A.flower, { height: 0.5 }), bushes.slice(30, 50), g, ctx.colliders);
  placeMany(fitted(A.mush, { height: 0.4 }), bushes.slice(50).map(b => ({ ...b, z: b.z - 1 })), g, ctx.colliders);
  placeMany(fitted(A.cactus, { height: 1.1 }), [{ x: -14, z: 8, yaw: 0.4, collide: 'circle', r: 0.4 }, { x: 16, z: 14, yaw: 1.2, collide: 'circle', r: 0.4 }], g, ctx.colliders);
  placeMany(fitted(A.pot, { height: 1.1 }), [{ x: 12, z: -18, yaw: 0, collide: 'circle', r: 0.5 }, { x: -12, z: -10, yaw: 0.5, collide: 'circle', r: 0.5 }], g, ctx.colliders);

  // VFX park: campfire, fire ring, smoke, explosion
  const PX = -24, PZ = 22;
  placeMany(fitted(A.campfire, { len: 2.4 }), [{ x: PX, z: PZ, yaw: 0, collide: 'circle', r: 1.4 }], g, ctx.colliders);
  const fires = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; fires.push(flame(g, PX + Math.cos(a) * 5, 1.6, PZ + Math.sin(a) * 5, 'fire/fire-a-168x62.png', 2.6, 1)); }
  fires.push(flame(g, PX, 1.1, PZ, 'fire/fire-b-294x77.png', 2.2, 1));
  const fx = new Effects(g);
  fx.setSmokeSource(new THREE.Vector3(PX, 1.8, PZ));
  fx.setExplosionAt(new THREE.Vector3(PX + 9, 0, PZ + 2));
  ctx.fx = fx;
  ctx.updaters.push((t, dt, cam) => { fx.update(dt, cam); for (const f of fires) flameUpdate(f, t); });
  ctx.interact.push({ x: PX, z: PZ, r: 6, text: 'VFX Park: fire, smoke and explosions (they loop)' });

  addCar(ctx, A.pickup, 'Pickup truck', -8, 8, 0.6, 4.8);
  addCar(ctx, A.kart, 'Go-kart', 14, 10, -0.9, 2.8);
  const npc = await characterGltf('adventurer');
  addActor(ctx, npc, { height: npc.height }, 26, 0, { radius: 26, speed: 1.0, idle: ['idle'], walk: ['walk'] });
  return { group: g, ctx };
}

// --- Suburban city ------------------------------------------------------------
export async function buildCity() {
  const ctx = ctxFor(DISTRICTS[1], new THREE.Group()); const g = ctx.group;
  const bn = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'k', 'm', 'o', 'q'];
  const rest = ['tree-large', 'tree-small', 'fence-low', 'planter', 'taxi', 'police', 'sedan', 'suv', 'hatchback-sports', 'firetruck', 'van', 'race'];
  const got = await loadAll([...bn.map(b => N_(`city/building-type-${b}.glb`)), ...rest.map(r => N_((['taxi', 'police', 'sedan', 'suv', 'hatchback-sports', 'firetruck', 'van', 'race'].includes(r) ? 'cars/' : 'city/') + r + '.glb')), N_('ph/street_lamp_01/street_lamp_01_1k.gltf'), N_('mint/red-mountain-bike.glb'), N_('mint/low-poly-auto-rickshaw.glb')]);
  const bld = got.slice(0, 12); const R = {}; rest.forEach((r, i) => R[r] = got[12 + i]);
  const lamp = got[24], bike = got[25], rick = got[26];
  const C = [95, 10];
  plane(g, C[0], C[1], 130, 130, surfaceMat('asphalt', [30, 30], 0xbcbcbc, 0.9), 0.02);
  const rg = rng(11);
  const cells = [];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    if (Math.abs(i) < 1 && Math.abs(j) < 1) continue; // central crossroad
    if (Math.abs(i) === 2 && Math.abs(j) === 2) continue;
    cells.push({ x: C[0] + i * 22, z: C[1] + j * 22, t: Math.floor(rg() * 12), yaw: rg() < 0.5 ? 0 : Math.PI / 2, s: 1 });
  }
  for (let t = 0; t < 12; t++) {
    const pl = cells.filter(c => c.t === t).map(c => ({ x: c.x, z: c.z, yaw: c.yaw, s: c.s, collide: 'box' }));
    if (pl.length) placeMany(fitted(bld[t], { height: 11 }), pl, g, ctx.colliders);
  }
  const trees = [];
  for (let i = -2; i <= 2; i++) for (let k = -3; k <= 3; k++) trees.push({ x: C[0] + i * 22 + 7, z: C[1] + k * 9, yaw: rg() * 6, collide: 'circle', r: 0.6 });
  placeMany(fitted(R['tree-large'], { height: 7 }), trees.slice(0, 18), g, ctx.colliders);
  placeMany(fitted(R['tree-small'], { height: 4 }), trees.slice(18), g, ctx.colliders);
  const lamps = [];
  for (let i = -3; i <= 3; i++) lamps.push({ x: C[0] + i * 16, z: C[1] - 33, yaw: 0, collide: 'circle', r: 0.3 }, { x: C[0] + i * 16, z: C[1] + 33, yaw: 0, collide: 'circle', r: 0.3 });
  placeMany(fitted(lamp, { height: 6.5 }), lamps, g, ctx.colliders);
  placeMany(fitted(R['fence-low'], { len: 3 }), [{ x: C[0] - 40, z: C[1] + 6, yaw: Math.PI / 2, collide: 'box' }, { x: C[0] + 40, z: C[1] - 6, yaw: Math.PI / 2, collide: 'box' }], g, ctx.colliders);
  placeMany(fitted(R.planter, { height: 0.8 }), [{ x: C[0] + 4, z: C[1] + 4, collide: 'box' }, { x: C[0] - 4, z: C[1] - 4, collide: 'box' }], g, ctx.colliders);
  put(ctx, bike, { height: 1.1 }, C[0] + 6, 0, C[1] - 2.5, 1.2, 'circle', 0.5);
  put(ctx, rick, { len: 3.2 }, C[0] - 6, 0, C[1] + 5, 0.3, 'circle', 1.5);
  addCar(ctx, R.taxi, 'Taxi', C[0] + 11, C[1] + 2, 0, 4.4);
  addCar(ctx, R.police, 'Police car', C[0] - 11, C[1] - 2, Math.PI, 4.4);
  addCar(ctx, R.sedan, 'Sedan', C[0] + 2, C[1] + 11, Math.PI / 2, 4.4);
  addCar(ctx, R.suv, 'SUV', C[0] - 2, C[1] - 11, -Math.PI / 2, 4.6);
  addCar(ctx, R['hatchback-sports'], 'Sports hatchback', C[0] + 22, C[1] - 11, 0, 4.2);
  addCar(ctx, R.van, 'Van', C[0] - 22, C[1] + 11, Math.PI, 4.8);
  addCar(ctx, R.firetruck, 'Fire truck', C[0] + 33, C[1] + 11, Math.PI / 2, 7.2);
  addCar(ctx, R.race, 'Race car', C[0] - 33, C[1] - 14, 0.4, 4.4);
  return { group: g, ctx };
}

// --- Forest -------------------------------------------------------------------
export async function buildForest() {
  const ctx = ctxFor(DISTRICTS[2], new THREE.Group()); const g = ctx.group;
  const nat = ['tree_oak', 'tree_pineTallA', 'tree_pineDefaultB', 'tree_fat', 'tree_tall', 'tree_small', 'rock_largeA', 'rock_tallA', 'stone_largeA', 'plant_bushLarge', 'grass_large', 'flower_redA', 'flower_yellowA', 'mushroom_red', 'log_large', 'stump_old', 'campfire_logs', 'path_stone'];
  const ph = ['boulder_01/boulder_01_1k', 'dead_tree_trunk_02/dead_tree_trunk_02_1k', 'fern_02/fern_02_1k', 'shrub_sorrel_01/shrub_sorrel_01_1k', 'grass_medium_01/grass_medium_01_1k', 'rock_moss_set_01/rock_moss_set_01_1k', 'Barrel_01/Barrel_01_1k'];
  const got = await loadAll([...nat.map(n => N_('nature/' + n + '.glb')), ...ph.map(p => N_('ph/' + p + '.gltf'))]);
  const A = {}; nat.forEach((k, i) => A[k] = got[i]);
  const [boulder, dead, fern, sorrel, grassM, rockMoss, barrel] = got.slice(nat.length, nat.length + 7);
  plane(g, -95, 0, 140, 140, surfaceMat('forest', [30, 30], 0xffffff, 1), 0.02);
  plane(g, -120, 25, 24, 24, surfaceMat('forest', [6, 6], 0x7a5a3a, 1), 0.03); // mud patch
  const rg = rng(23);
  const pos = () => { let x, z; do { x = (rg() - 0.5) * 150; z = (rg() - 0.5) * 150; } while (Math.hypot(x, z) < 8 || Math.hypot(x + 120, z - 25) < 14); return [-95 + x, z]; };
  const tk = ['tree_oak', 'tree_pineTallA', 'tree_pineDefaultB', 'tree_fat', 'tree_tall', 'tree_small'];
  tk.forEach((k, i) => {
    const pl = [];
    for (let n = 0; n < 25; n++) { const [x, z] = pos(); pl.push({ x, z, yaw: rg() * 6, s: 0.85 + rg() * 0.4, collide: 'circle', r: 0.7 }); }
    placeMany(fitted(A[k], { height: 8 + (i % 3) * 2 }), pl, g, ctx.colliders);
  });
  const rocks = [];
  for (let i = 0; i < 26; i++) { const [x, z] = pos(); rocks.push({ x, z, yaw: rg() * 6, s: 0.8 + rg() * 0.8, collide: 'circle', r: 0.9 }); }
  placeMany(fitted(A.rock_largeA, { height: 2 }), rocks.slice(0, 10), g, ctx.colliders);
  placeMany(fitted(A.stone_largeA, { height: 1.4 }), rocks.slice(10, 18), g, ctx.colliders);
  placeMany(fitted(boulder, { height: 1.6 }), rocks.slice(18), g, ctx.colliders);
  const dense = [];
  for (let i = 0; i < 140; i++) { const [x, z] = pos(); dense.push({ x, z, yaw: rg() * 6, s: 0.9 + rg() * 0.4 }); }
  placeMany(fitted(A.plant_bushLarge, { height: 1.2 }), dense.slice(0, 40), g, ctx.colliders);
  placeMany(fitted(fern, { height: 1.0 }), dense.slice(40, 70), g, ctx.colliders);
  placeMany(fitted(sorrel, { height: 0.9 }), dense.slice(70, 90), g, ctx.colliders);
  placeMany(fitted(grassM, { height: 0.8 }), dense.slice(90, 120), g, ctx.colliders);
  placeMany(fitted(A.grass_large, { height: 0.6 }), dense.slice(120), g, ctx.colliders);
  const fl = [];
  for (let i = 0; i < 60; i++) { const [x, z] = pos(); fl.push({ x, z, yaw: rg() * 6, s: 1 }); }
  placeMany(fitted(A.flower_redA, { height: 0.5 }), fl.slice(0, 30), g, ctx.colliders);
  placeMany(fitted(A.flower_yellowA, { height: 0.5 }), fl.slice(30), g, ctx.colliders);
  placeMany(fitted(A.mushroom_red, { height: 0.35 }), fl.slice(0, 20), g, ctx.colliders);
  placeMany(fitted(A.log_large, { len: 3 }), [{ x: -80, z: 18, yaw: 0.3, collide: 'box' }, { x: -104, z: -30, yaw: 1.2, collide: 'box' }], g, ctx.colliders);
  placeMany(fitted(A.stump_old, { height: 0.9 }), [{ x: -86, z: -6, collide: 'circle', r: 0.6 }, { x: -100, z: 34, collide: 'circle', r: 0.6 }], g, ctx.colliders);
  placeMany(fitted(dead, { height: 6 }), [{ x: -70, z: 30, yaw: 0.2, collide: 'circle', r: 0.6 }, { x: -122, z: -22, yaw: 2, collide: 'circle', r: 0.6 }], g, ctx.colliders);
  put(ctx, barrel, { height: 0.9 }, -88, 0, -8, 0.6, 'circle', 0.5);
  const tiles = [];
  for (let k = -28; k <= 28; k++) tiles.push({ x: -95, z: k * 2.2, yaw: 0 });
  placeMany(fitted(A.path_stone, { len: 2.2 }), tiles, g, ctx.colliders);
  // campfire with smoke and flames
  const cx = -78, cz = -20;
  placeMany(fitted(A.campfire_logs, { len: 2.2 }), [{ x: cx, z: cz, yaw: 0, collide: 'circle', r: 1.2 }], g, ctx.colliders);
  const fl2 = flame(g, cx, 0.9, cz, 'fire/fire-c-245x67.png', 2.1, 1);
  const fx = new Effects(g); fx.setSmokeSource(new THREE.Vector3(cx, 1.8, cz));
  ctx.fx = fx;
  ctx.updaters.push((t, dt, cam) => { fx.update(dt, cam); flameUpdate(fl2, t); });
  ctx.interact.push({ x: cx, z: cz, r: 5, text: 'Campfire: smoke rises from the logs' });
  const npc = await characterGltf('skater-girl');
  addActor(ctx, npc, { height: npc.height }, -95, 0, { radius: 18, speed: 0.9, idle: ['idle'], walk: ['walk'] });
  return { group: g, ctx };
}

// --- Racing circuit -------------------------------------------------------------
export async function buildRace() {
  const ctx = ctxFor(DISTRICTS[3], new THREE.Group()); const g = ctx.group;
  const keys = ['barrierWhite', 'grandStand', 'pitsGarage', 'overheadLights', 'flagCheckers', 'tent', 'treeLarge', 'radarEquipment'];
  const got = await loadAll([...keys.map(k => N_('racing/' + k + '.gltf')), N_('cars/race.glb'), N_('cars/sedan.glb'), N_('cars/hatchback-sports.glb'), N_('cars/kart-oobi.glb'), N_('cars/taxi.glb')]);
  const [barrier, stand, garage, lights, flag, tent, tree, radar, carRace, carSedan, carHatch, kart, carTaxi] = got;
  const CX = 0, CZ = 150, RX = 60, RZ = 35, N = 240, W = 12;
  plane(g, CX, CZ, 200, 170, surfaceMat('forest', [20, 16], 0xa9c884, 1), 0.01);
  const pts = [];
  for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; pts.push({ x: CX + Math.cos(a) * RX, z: CZ + Math.sin(a) * RZ }); }
  const tan = (i) => { const p = pts[(i + 1) % N], q = pts[(i - 1 + N) % N]; const dx = p.x - q.x, dz = p.z - q.z, l = Math.hypot(dx, dz); return { x: dx / l, z: dz / l }; };
  // ribbon mesh
  const pos = [], uv = [], idx = [];
  let dist = 0;
  const eL = [], eR = [];
  for (let i = 0; i < N; i++) {
    const t = tan(i); const nx = -t.z, nz = t.x; const p = pts[i]; const j = (i + 1) % N;
    pos.push(p.x + nx * W / 2, 0.03, p.z + nz * W / 2, p.x - nx * W / 2, 0.03, p.z - nz * W / 2);
    uv.push(0, dist / 10, 1, dist / 10);
    dist += Math.hypot(pts[j].x - p.x, pts[j].z - p.z);
    idx.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1);
    eL.push(p.x + nx * (W / 2 - 0.4), 0.04, p.z + nz * (W / 2 - 0.4), p.x + nx * (W / 2), 0.04, p.z + nz * (W / 2));
    eR.push(p.x - nx * (W / 2), 0.04, p.z - nz * (W / 2), p.x - nx * (W / 2 - 0.4), 0.04, p.z - nz * (W / 2 - 0.4));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const trackMat = surfaceMat('asphalt', [1, 1], 0x9a9a9a, 0.85); trackMat.side = THREE.DoubleSide;
  const road = new THREE.Mesh(geo, trackMat); road.receiveShadow = true; g.add(road);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2, side: THREE.DoubleSide });
  for (const e of [eL, eR]) {
    const lg = new THREE.BufferGeometry(); const ii = [];
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; ii.push(i * 2, j * 2, i * 2 + 1, i * 2 + 1, j * 2, j * 2 + 1); }
    lg.setAttribute('position', new THREE.Float32BufferAttribute(e, 3)); lg.setIndex(ii);
    g.add(new THREE.Mesh(lg, lineMat));
  }
  // barriers both sides (box colliders, so cars bounce off them)
  const bars = [];
  for (let i = 0; i < N; i += 4) {
    const p = pts[i], t = tan(i); const yaw = Math.atan2(-t.z, t.x); const nx = -t.z, nz = t.x;
    bars.push({ x: p.x + nx * (W / 2 + 1.2), z: p.z + nz * (W / 2 + 1.2), yaw, collide: 'box' });
    bars.push({ x: p.x - nx * (W / 2 + 1.2), z: p.z - nz * (W / 2 + 1.2), yaw, collide: 'box' });
  }
  placeMany(fitted(barrier, { len: 3, alignLong: true }), bars, g, ctx.colliders);
  // start straight and infield
  placeMany(fitted(stand, { len: 22, alignLong: true }), [{ x: 0, z: 97, yaw: 0, collide: 'box' }], g, ctx.colliders);
  placeMany(fitted(garage, { len: 10, alignLong: true }), [{ x: -18, z: 130, yaw: 0, collide: 'box' }, { x: 18, z: 130, yaw: 0, collide: 'box' }], g, ctx.colliders);
  placeMany(fitted(tent, { len: 8, alignLong: true }), [{ x: -40, z: 97, yaw: 0, collide: 'box' }], g, ctx.colliders);
  placeMany(fitted(flag, { height: 6 }), [{ x: -30, z: 96, yaw: 0 }, { x: 30, z: 96, yaw: 0 }], g, ctx.colliders);
  const lp = [];
  for (let i = 0; i < N; i += 30) { const a = i / N * Math.PI * 2; lp.push({ x: CX + Math.cos(a) * 72, z: CZ + Math.sin(a) * 42, yaw: 0, collide: 'circle', r: 0.5 }); }
  placeMany(fitted(lights, { height: 9 }), lp, g, ctx.colliders);
  placeMany(fitted(tree, { height: 8 }), [{ x: -80, z: 150, yaw: 0, collide: 'circle', r: 0.8 }, { x: 80, z: 150, yaw: 1, collide: 'circle', r: 0.8 }], g, ctx.colliders);
  placeMany(fitted(radar, { height: 5 }), [{ x: 90, z: 170, yaw: 0, collide: 'box' }], g, ctx.colliders);
  // cars on the start grid (they face +x along the straight) and a few more
  const grid = [[carRace, 'Race car 1', -6, 112.5], [carRace, 'Race car 2', -6, 118], [carHatch, 'Hatchback', -16, 112.5], [carSedan, 'Sedan', -16, 118], [kart, 'Go-kart', -26, 112.5], [carTaxi, 'Taxi', -30, 118]];
  for (const [gl, nm, x, z] of grid) addCar(ctx, gl, nm, x, z, Math.PI / 2, nm === 'Go-kart' ? 2.8 : 4.4);
  return { group: g, ctx, pts };
}

// --- Gallery -------------------------------------------------------------------
export const PAINTINGS = [
  ['van-gogh-wheat-field-cypresses.jpg', 'Vincent van Gogh - Wheat Field with Cypresses (Met Museum, CC0)'],
  ['van-gogh-sunflowers.jpg', 'Vincent van Gogh - Sunflowers (Met Museum, CC0)'],
  ['van-gogh-self-portrait-straw-hat.jpg', 'Vincent van Gogh - Self-Portrait in a Straw Hat (Met Museum, CC0)'],
  ['hokusai-south-wind-clear-sky.jpg', 'Katsushika Hokusai - South Wind, Clear Sky (Cleveland Museum, CC0)'],
  ['hiroshige-fuji-river-in-snow.jpg', 'Utagawa Hiroshige - Fuji River in Snow (Cleveland Museum, CC0)'],
  ['japanese-print-fuji-from-ushibori.jpg', 'Japanese woodblock print - Fuji from Ushibori (Cleveland Museum, CC0)'],
];

// A framed painting on a wall. (x,z) is on the wall, yaw points the front into the room.
function hang(ctx, f, file, title, x, z, yaw, frameH) {
  const frame = fitted(f, { height: frameH });
  const sz = frame.userData.size;
  const holder = new THREE.Group();
  holder.position.set(x, 1.7, z); holder.rotation.y = yaw;
  frame.position.set(0, -sz.y / 2, 0); // frame centre sits at the holder height
  holder.add(frame);
  const cw = Math.max(0.2, sz.x * 0.72), ch = Math.max(0.2, sz.y * 0.72);
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), new THREE.MeshStandardMaterial({ map: loadTex(ART + file, true), roughness: 0.8 }));
  canvas.position.set(0, 0, sz.z / 2 + 0.01);
  frame.add(canvas);
  ctx.group.add(holder);
  // stand point 2.2 m in front of the painting
  ctx.interact.push({ x: x + Math.sin(yaw) * 2.2, z: z + Math.cos(yaw) * 2.2, r: 2.6, text: title });
}

export async function buildGallery() {
  const ctx = ctxFor(DISTRICTS[4], new THREE.Group()); const g = ctx.group;
  const [f1, f2] = await loadAll([N_('ph/fancy_picture_frame_01/fancy_picture_frame_01_1k.gltf'), N_('ph/fancy_picture_frame_02/fancy_picture_frame_02_1k.gltf')]);
  const X1 = 74, X2 = 116, Z1 = -110, Z2 = -80, H = 5.5;
  plane(g, 95, -95, X2 - X1, Z2 - Z1, surfaceMat('marble', [8, 6], 0xffffff, 0.35), 0.02);
  const wall = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.92 });
  wallBox(ctx, X1, Z1, X1, Z2, H, wall);
  wallBox(ctx, X2, Z1, X2, Z2, H, wall);
  wallBox(ctx, X1, Z1, X2, Z1, H, wall);
  wallBox(ctx, X1, Z2, 92, Z2, H, wall);
  wallBox(ctx, 98, Z2, X2, Z2, H, wall);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(X2 - X1, Z2 - Z1), new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 1 }));
  roof.rotation.x = Math.PI / 2; roof.position.set(95, H, -95); g.add(roof);
  for (const [x, z] of [[85, -100], [105, -90]]) { const pl = new THREE.PointLight(0xfff1dc, 60, 26, 1.6); pl.position.set(x, H - 0.6, z); g.add(pl); ctx.lights.push(pl); }
  const slots = [
    [X1 + 0.1, -104, Math.PI / 2], [X1 + 0.1, -95, Math.PI / 2], [X1 + 0.1, -86, Math.PI / 2],
    [X2 - 0.1, -104, -Math.PI / 2], [X2 - 0.1, -95, -Math.PI / 2], [X2 - 0.1, -86, -Math.PI / 2],
  ];
  PAINTINGS.forEach(([file, title], i) => { const [x, z, yaw] = slots[i]; hang(ctx, i % 2 ? f2 : f1, file, title, x, z, yaw, 2.0); });
  return { group: g, ctx };
}

// --- Apartment -------------------------------------------------------------------
export async function buildApartment() {
  const ctx = ctxFor(DISTRICTS[5], new THREE.Group()); const g = ctx.group;
  const list = ['ph/sofa_02/sofa_02_1k.gltf', 'ph/ArmChair_01/ArmChair_01_1k.gltf', 'ph/GreenChair_01/GreenChair_01_1k.gltf', 'ph/WoodenTable_01/WoodenTable_01_1k.gltf',
    'ph/round_wooden_table_01/round_wooden_table_01_1k.gltf', 'ph/Chandelier_01/Chandelier_01_1k.gltf', 'ph/Television_01/Television_01_1k.gltf',
    'ph/potted_plant_02/potted_plant_02_1k.gltf', 'ph/fern_02/fern_02_1k.gltf', 'ph/modern_ceiling_lamp_01/modern_ceiling_lamp_01_1k.gltf',
    'ph/Lantern_01/Lantern_01_1k.gltf', 'vuena/ap_coffee_table.glb', 'vuena/ap_floor_lamp.glb', 'vuena/ap_plant_cactus.glb',
    'ph/fancy_picture_frame_01/fancy_picture_frame_01_1k.gltf', 'ph/fancy_picture_frame_02/fancy_picture_frame_02_1k.gltf'].map(k => N_(k));
  const [sofa, arm, green, wtable, rtable, chand, tv, pot, fern, ceil, lantern, ctable, flamp, cactus, f1, f2] = await loadAll(list);
  const X1 = -125, X2 = -95, Z1 = -125, Z2 = -97, H = 3.2;
  plane(g, -110, -111, X2 - X1, Z2 - Z1, surfaceMat('marble', [6, 5], 0xc89c74, 0.5), 0.02);
  const wall = new THREE.MeshStandardMaterial({ color: 0xd9d1c3, roughness: 0.95 });
  wallBox(ctx, X1, Z1, X1, Z2, H, wall);
  wallBox(ctx, X2, Z1, X2, -113, H, wall);
  wallBox(ctx, X2, -107, X2, Z2, H, wall); // doorway gap z -113..-107
  wallBox(ctx, X1, Z1, X2, Z1, H, wall);
  wallBox(ctx, X1, Z2, X2, Z2, H, wall);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(X2 - X1, Z2 - Z1), new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 1 }));
  roof.rotation.x = Math.PI / 2; roof.position.set(-110, H + 0.4, -111); g.add(roof);
  for (const [x, z] of [[-115, -115], [-103, -105]]) { const pl = new THREE.PointLight(0xffe2b5, 45, 22, 1.6); pl.position.set(x, 2.6, z); g.add(pl); ctx.lights.push(pl); }
  put(ctx, sofa, { len: 2.3 }, -116, 0, -119, Math.PI / 2, 'circle', 1.2);
  put(ctx, arm, { height: 0.95 }, -121, 0, -106, Math.PI / 2, 'circle', 0.6);
  put(ctx, green, { height: 0.95 }, -104, 0, -122, Math.PI, 'circle', 0.6);
  put(ctx, wtable, { height: 0.75 }, -112, 0, -113, 0, 'circle', 0.7);
  put(ctx, rtable, { height: 0.75 }, -103, 0, -103, 0, 'circle', 0.7);
  put(ctx, tv, { height: 0.9 }, -124, 0, -111, Math.PI / 2, 'circle', 0.6);
  put(ctx, pot, { height: 1.2 }, -97, 0, -101, 0, 'circle', 0.5);
  put(ctx, fern, { height: 1.0 }, -97, 0, -119, 0, 'circle', 0.5);
  put(ctx, ctable, { height: 0.42 }, -112, 0, -113.5, 0, 'circle', 0.6);
  put(ctx, flamp, { height: 1.7 }, -104, 0, -119, 0, 'circle', 0.3);
  put(ctx, cactus, { height: 0.9 }, -98, 0, -122, 0, 'circle', 0.4);
  put(ctx, chand, { height: 0.9 }, -110, 2.4, -111, 0);
  put(ctx, ceil, { height: 0.4 }, -100, 2.8, -118, 0);
  put(ctx, lantern, { height: 0.5 }, -112, 0.85, -113.2, 0);
  hang(ctx, f1, 'hokusai-south-wind-clear-sky.jpg', 'Katsushika Hokusai - South Wind, Clear Sky (Cleveland Museum, CC0)', X1 + 0.1, -118, Math.PI / 2, 1.4);
  hang(ctx, f2, 'hiroshige-fuji-river-in-snow.jpg', 'Utagawa Hiroshige - Fuji River in Snow (Cleveland Museum, CC0)', -110, Z2 - 0.1, Math.PI, 1.4);
  return { group: g, ctx };
}

// --- Sci-fi robot zone ----------------------------------------------------------
export async function buildScifi() {
  const ctx = ctxFor(DISTRICTS[6], new THREE.Group()); const g = ctx.group;
  const [robot, alien, female, radar, bill] = await loadAll([N_('chars/character-robot.glb'), N_('chars/character-alien.glb'), N_('chars/character-female-a.glb'),
    N_('racing/radarEquipment.gltf'), N_('racing/billboard.gltf')]);
  const rogue = await characterGltf('young-man');
  const C = [-20, -190];
  plane(g, C[0], C[1], 90, 90, brickMat([12, 12], 0x4a5878), 0.02);
  const neonMats = [0x31f0ff, 0xff3fd0].map(c => new THREE.MeshStandardMaterial({ color: 0x101820, emissive: c, emissiveIntensity: 2.2, roughness: 0.4, toneMapped: false }));
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2; const x = C[0] + Math.cos(a) * 26, z = C[1] + Math.sin(a) * 26;
    const pm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 1.2), neonMats[i % 2]); pm.position.set(x, 4.5, z); pm.castShadow = true; g.add(pm);
    ctx.colliders.push({ type: 'box', min: new THREE.Vector3(x - 0.6, 0, z - 0.6), max: new THREE.Vector3(x + 0.6, 9, z + 0.6) });
  }
  const neon = new THREE.PointLight(0x31f0ff, 40, 30, 1.5); neon.position.set(C[0], 3, C[1]); g.add(neon); ctx.lights.push(neon);
  placeMany(fitted(radar, { height: 6 }), [{ x: C[0], z: C[1] + 8, yaw: 0, collide: 'box' }, { x: C[0], z: C[1] - 8, yaw: Math.PI, collide: 'box' }], g, ctx.colliders);
  placeMany(fitted(bill, { height: 5 }), [{ x: C[0] + 14, z: C[1], yaw: -Math.PI / 2, collide: 'box' }], g, ctx.colliders);
  addActor(ctx, robot, { height: 1.85 }, C[0], C[1] + 6, { spin: true, idle: ['idle'], walk: ['walk'] });
  addActor(ctx, alien, { height: 1.6 }, C[0] - 5, C[1] - 3, { spin: true, yaw: 1, idle: ['idle'], walk: ['walk'] });
  addActor(ctx, female, { height: 1.7 }, C[0] + 5, C[1] - 3, { spin: true, yaw: -1, idle: ['idle'], walk: ['walk'] });
  addActor(ctx, rogue, { height: rogue.height }, C[0] + 4, C[1], { spin: true, idle: ['idle'], walk: ['walk'] });
  return { group: g, ctx };
}

export const BUILDERS = { hub: buildHub, city: buildCity, forest: buildForest, race: buildRace, gallery: buildGallery, apartment: buildApartment, scifi: buildScifi };
