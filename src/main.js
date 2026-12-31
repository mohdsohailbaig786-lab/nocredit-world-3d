import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { loadAll, loadHDR, setProgress, surfaceMat, fitted } from './assets.js';
import { audio, unlock, setMuted, setVolume, setRain, setAmbience, step, listen, update as audioUpdate } from './audio.js';
import { input, Walker, Car, Cam } from './player.js';
import { Rain } from './vfx.js';
import { DISTRICTS, BUILDERS, surfaceOf, CAR_YAW } from './districts.js';
import { CHARACTERS, DEFAULT_CHARACTER, characterGltf, characterInfo } from './characters.js';
import { Motes, gfx } from './fx.js';
import { makeGrade, applyGrade, setGrainTime } from './grade.js';
import { auditAll } from './audit.js';

// fog density per district (day value; night is denser)
const FOG = { hub: 0.0035, city: 0.0042, forest: 0.0075, race: 0.0025, gallery: 0.0038, apartment: 0.0055, scifi: 0.0065 };

const $ = (id) => document.getElementById(id);
const PLAYER_YAW = 0; // model forward offset for the character, checked in browser
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const QUALITY = {
  low: { pr: 0.75, shadow: 1024, bloom: false, label: 'Low' },
  medium: { pr: 1.0, shadow: 2048, bloom: false, label: 'Medium' },
  high: { pr: 1.5, shadow: 2048, bloom: true, label: 'High' },
};
const QORDER = ['low', 'medium', 'high'];
let qual = isTouch ? 'low' : 'high';
try { const saved = localStorage.getItem('nc-quality'); if (saved && QUALITY[saved]) qual = saved; } catch (e) { /* private mode */ }
let lastDistrictId = null;
let autoDone = false;

function showError(msg) { const t = $('loadText'); if (t) t.textContent = msg; console.error(msg); }
window.addEventListener('error', (e) => showError('Something went wrong while starting. Please reload the page.'));
window.addEventListener('unhandledrejection', (e) => showError('Something went wrong while loading. Please reload the page.'));

// ---- renderer, scene, camera ------------------------------------------------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbcd0e0, 0.0045);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 900);
const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
sun.castShadow = true;
sun.shadow.camera.left = -55; sun.shadow.camera.right = 55; sun.shadow.camera.top = 55; sun.shadow.camera.bottom = -55;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 240;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xdfeeff, 0x3a4a30, 0.35);
scene.add(hemi);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.12, 0.4, 1.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grade = makeGrade();
composer.addPass(grade);
applyGrade(grade, 'hub', false);
const motes = new Motes(scene);

const pmrem = new THREE.PMREMGenerator(renderer);
const env = { day: null, night: null };
let night = false;
function applyTime() {
  const e = night ? env.night : env.day;
  if (!e) return;
  scene.environment = e.env;
  scene.background = e.bg;
  scene.fog.color.set(night ? 0x0b1020 : 0xbcd0e0);
  sun.intensity = night ? 0.25 : 2.4;
  sun.color.set(night ? 0x9fb6ff : 0xfff4e0);
  hemi.intensity = night ? 0.15 : 0.35;
  renderer.toneMappingExposure = night ? 0.9 : 1.0;
  if (lastDistrictId) applyGrade(grade, lastDistrictId, night);
  $('btnTime').textContent = night ? 'Night' : 'Day';
}

// ---- player and world state ---------------------------------------------------
const world = { ready: new Map(), loading: new Set(), groupOf: {}, cars: [], solid: [], carCols: [], current: null };
const player = { walker: null, car: null, cam: new Cam(camera), inCarHeading: null, focus: new THREE.Vector3(0, 0, 0) };
const rain = new Rain(scene);
let rainOn = false;

function rebuildSolid() {
  const all = [];
  const carCols = [];
  for (const r of world.ready.values()) for (const c of r.ctx.colliders) { all.push(c); if (c.car) carCols.push(c); }
  world.solid = all; world.carCols = carCols;
  world.cars = [];
  for (const r of world.ready.values()) world.cars.push(...r.ctx.cars);
}

async function loadDistrict(D) {
  if (world.ready.has(D.id) || world.loading.has(D.id)) return;
  world.loading.add(D.id);
  try {
    const { group, ctx } = await BUILDERS[D.id]();
    scene.add(group);
    world.ready.set(D.id, { D, group, ctx });
    rebuildSolid();
  } catch (err) {
    console.error('district ' + D.id + ' failed: ' + (err && (err.message || err.target && err.target.src) || err));
  } finally {
    world.loading.delete(D.id);
  }
}
function unloadDistrict(id) {
  const r = world.ready.get(id); if (!r) return;
  scene.remove(r.group); world.ready.delete(id); rebuildSolid();
}

function nearestDistrict(x, z) {
  let best = null, bd = Infinity;
  for (const r of world.ready.values()) { const d = Math.hypot(x - r.D.c[0], z - r.D.c[1]); if (d < bd) { bd = d; best = r; } }
  return best;
}
const surfaceAt = (x, z) => { const r = nearestDistrict(x, z); return r ? surfaceOf(r.D, x, z) : 'stone'; };

// ---- input --------------------------------------------------------------------
addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'INPUT') return;
  input.keys[e.code] = true;
  if (e.code === 'KeyE') input.actQ = true;
  if (e.code === 'Space') { e.preventDefault(); input.jumpQ = true; }
});
addEventListener('keyup', (e) => { input.keys[e.code] = false; });
addEventListener('blur', () => { for (const k in input.keys) input.keys[k] = false; });

let drag = null;
canvas.addEventListener('pointerdown', (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  input.lookX += (e.clientX - drag.x) * 0.006;
  input.lookY += (e.clientY - drag.y) * 0.004;
  drag.x = e.clientX; drag.y = e.clientY;
});
addEventListener('pointerup', (e) => { if (drag && drag.id === e.pointerId) drag = null; });
canvas.addEventListener('wheel', (e) => { player.cam.dist = Math.min(14, Math.max(3, player.cam.dist + e.deltaY * 0.01)); }, { passive: true });

// touch joystick
const joy = $('joy'), knob = $('knob');
let joyId = null, joyC = null;
function joyMove(e) {
  const r = joy.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = e.clientX - cx, dy = e.clientY - cy;
  const max = r.width / 2 * 0.8, l = Math.hypot(dx, dy);
  if (l > max) { dx *= max / l; dy *= max / l; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  input.stick.x = dx / max; input.stick.y = -dy / max;
}
function joyEnd() { joyId = null; input.stick.x = 0; input.stick.y = 0; knob.style.transform = ''; }
if (joy) {
  joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
  joy.addEventListener('pointerup', (e) => { if (e.pointerId === joyId) joyEnd(); });
  joy.addEventListener('pointercancel', joyEnd);
}
for (const [id, fn] of [['tJump', () => { input.jumpQ = true; }], ['tAct', () => { input.actQ = true; }]]) {
  const b = $(id); if (b) b.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
}
const sprintBtn = $('tSprint');
if (sprintBtn) {
  sprintBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); input.sprint = true; });
  sprintBtn.addEventListener('pointerup', () => { input.sprint = false; });
  sprintBtn.addEventListener('pointercancel', () => { input.sprint = false; });
}

// ---- HUD buttons ------------------------------------------------------------
function toast(text) { const t = $('toast'); if (!t) return; t.textContent = text; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); }
let musicOn = true;
on('btnMusic', () => { musicOn = !musicOn; setMuted(!musicOn); $('btnMusic').textContent = musicOn ? 'Music' : 'Music off'; });
on('btnRain', () => { rainOn = !rainOn; setRain(rainOn); $('btnRain').textContent = rainOn ? 'Rain on' : 'Rain'; });
on('btnTime', () => { night = !night; applyTime(); });
on('btnQuality', () => { qual = QORDER[(QORDER.indexOf(qual) + 1) % 3]; applyQuality(); try { localStorage.setItem('nc-quality', qual); } catch (e) { /* ignore */ } toast(`Quality: ${QUALITY[qual].label}`); });
on('btnHelp', () => togglePanel('help'));
on('btnCredits', () => togglePanel('credits'));
document.querySelectorAll('.panel .close').forEach(b => b.addEventListener('click', () => { const p = b.closest('.panel'); if (p) p.hidden = true; }));
const vol = $('vol');
if (vol) vol.addEventListener('input', () => setVolume(parseFloat(vol.value)));
function on(id, fn) { const b = $(id); if (b) b.addEventListener('click', fn); }
function togglePanel(id) { const p = $(id); if (p) p.hidden = !p.hidden; }

function applyQuality() {
  const q = QUALITY[qual];
  const dpr = devicePixelRatio || 1;
  renderer.setPixelRatio(Math.min(dpr, q.pr === 0.75 ? 0.75 : q.pr === 1 ? 1 : 1.5 * dpr > 2 ? 2 : 1.5 * dpr));
  composer.setPixelRatio(renderer.getPixelRatio());
  sun.shadow.mapSize.set(q.shadow, q.shadow);
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  $('btnQuality').textContent = `Quality: ${q.label}`;
  gfx.quality = qual; motes.setQuality(qual);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  bloom.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

// ---- credits ----------------------------------------------------------------------
async function buildCredits() {
  try {
    const m = await fetch('assets/manifest.json').then(r => r.json());
    const packs = new Map();
    for (const f of m.files) { const p = packs.get(f.pack) || { n: 0, bytes: 0 }; p.n++; p.bytes += f.bytes || 0; packs.set(f.pack, p); }
    const totalMB = (m.files.reduce((s, f) => s + (f.bytes || 0), 0) / 1048576).toFixed(1);
    const stats = $('creditStats');
    if (stats) stats.textContent = `${packs.size} packs, ${m.files.length} files used, ${totalMB} MB of assets. All CC0 / public domain except three.js (MIT).`;
    const list = $('creditList');
    if (list) {
      const ul = document.createElement('ul');
      for (const [name, p] of [...packs.entries()].sort()) { const li = document.createElement('li'); li.textContent = `${name}: ${p.n} files`; ul.appendChild(li); }
      const li = document.createElement('li'); li.textContent = 'three.js and its add-ons: MIT licence (see vendor/three/LICENSE)'; ul.appendChild(li);
      list.appendChild(ul);
    }
  } catch (err) { console.error(err); }
}

// ---- minimap -----------------------------------------------------------------------
const mm = $('minimap'); const mctx = mm ? mm.getContext('2d') : null;
const MM = { x0: -135, z0: -205, s: 200 / 385 };
function drawMinimap() {
  if (!mctx) return;
  mctx.clearRect(0, 0, 200, 200);
  mctx.fillStyle = 'rgba(10,14,20,0.7)'; mctx.fillRect(0, 0, 200, 200);
  const P = (x, z) => [(x - MM.x0) * MM.s, (z - MM.z0) * MM.s];
  for (const D of DISTRICTS) {
    const [px, py] = P(D.c[0], D.c[1]);
    mctx.fillStyle = world.ready.has(D.id) ? '#8fd1ff' : '#4a5a6a';
    mctx.beginPath(); mctx.arc(px, py, 4, 0, 6.283); mctx.fill();
  }
  mctx.fillStyle = '#ffd34d';
  for (const c of world.cars) { const [px, py] = P(c.pos.x, c.pos.z); mctx.fillRect(px - 1.5, py - 1.5, 3, 3); }
  const w = player.walker; if (w) {
    const [px, py] = P(player.focus.x, player.focus.z);
    const h = player.car ? player.car.heading : w.heading;
    mctx.fillStyle = '#ff5a5a'; mctx.beginPath();
    mctx.moveTo(px + Math.sin(h) * 7, py + Math.cos(h) * 7);
    mctx.lineTo(px + Math.sin(h + 2.5) * 4.5, py + Math.cos(h + 2.5) * 4.5);
    mctx.lineTo(px + Math.sin(h - 2.5) * 4.5, py + Math.cos(h - 2.5) * 4.5);
    mctx.fill();
  }
}

// ---- main loop ---------------------------------------------------------------------
const clock = new THREE.Clock();
let fpsFrames = 0, fpsT0 = performance.now(), fpsShown = 0, probeT = 0, probeFrames = 0, started = false;
let lastMinimap = 0, lastStepDist = 0;
const tmpV = new THREE.Vector3();

function updateDistricts() {
  const f = player.focus;
  for (const D of DISTRICTS) {
    const d = Math.hypot(f.x - D.c[0], f.z - D.c[1]);
    if (d < 110 && !world.ready.has(D.id) && !world.loading.has(D.id) && world.loading.size < 1) loadDistrict(D);
    if (d > 220 && world.ready.has(D.id)) unloadDistrict(D.id);
  }
  // only the district the player is in keeps its point lights (fewer lights = fewer shader variants, faster on phones)
  const near = nearestDistrict(f.x, f.z);
  for (const r of world.ready.values()) for (const l of r.ctx.lights) l.visible = (r === near);
}

function updateInteractions() {
  let text = '';
  if (player.car) text = 'E or Enter/Exit: get out of the car';
  else {
    const near = nearestCar();
    if (near) text = `E or Enter/Exit: drive the ${near.name}`;
    else {
      outer: for (const r of world.ready.values()) for (const it of r.ctx.interact) {
        if (Math.hypot(player.walker.pos.x - it.x, player.walker.pos.z - it.z) < it.r) { text = it.text; break outer; }
      }
    }
  }
  const p = $('prompt'); if (p) p.textContent = text;
  return text;
}
function nearestCar() {
  let best = null, bd = 3.5;
  for (const c of world.cars) { const d = Math.hypot(c.pos.x - player.walker.pos.x, c.pos.z - player.walker.pos.z); if (d < bd) { bd = d; best = c; } }
  return best;
}

function toggleCar() {
  if (player.car) {
    const c = player.car; const h = c.heading;
    c.driving = false; c.speed = 0; player.car = null;
    const rx = Math.cos(h), rz = -Math.sin(h);
    player.walker.pos.set(c.pos.x + rx * 2.2, 0, c.pos.z + rz * 2.2);
    player.walker.root.position.set(player.walker.pos.x, 0, player.walker.pos.z);
    player.walker.root.visible = true;
    player.inCarHeading = null;
  } else {
    const c = nearestCar(); if (!c) return;
    player.car = c; c.driving = true;
    player.walker.root.visible = false;
    player.inCarHeading = null;
  }
}

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;

  if (started) {
    // FPS readout and quality probe
    const now = performance.now();
    fpsFrames++;
    if (now - fpsT0 >= 500) { fpsShown = fpsFrames * 1000 / (now - fpsT0); fpsFrames = 0; fpsT0 = now; const b = $('fpsBox'); if (b) b.textContent = `${Math.round(fpsShown)} fps | ${QUALITY[qual].label}`; }
    if (!autoDone) {
      probeT += dt; probeFrames++;
      if (probeT > 3) {
        autoDone = true;
        const avg = probeFrames / probeT;
        if (avg < 35 && qual !== 'low') { qual = QORDER[QORDER.indexOf(qual) - 1]; applyQuality(); }
      }
    }

    const w = player.walker;
    if (player.car) {
      const c = player.car;
      const others = world.solid.filter(cl => cl.car !== c);
      c.update(dt, input, others);
      player.focus.set(c.pos.x, 0, c.pos.z);
      player.inCarHeading = c.heading;
      if (input.actQ) { input.actQ = false; toggleCar(); }
    } else {
      w.update(dt, input, player.cam.yaw, world.solid, surfaceAt, (surf, sprint) => { step(surf, w.pos, sprint ? 0.8 : 0.6); });
      player.focus.set(w.pos.x, 0, w.pos.z);
      if (input.actQ) { input.actQ = false; toggleCar(); }
      if (input.jumpQ) input.jumpQ = false;
    }
    // camera look from the touch and mouse drags
    player.cam.yaw -= input.lookX; player.cam.pitch = Math.min(1.1, Math.max(0.05, player.cam.pitch + input.lookY));
    input.lookX = 0; input.lookY = 0;

    // car physics collider positions follow the cars
    for (const cl of world.carCols) { cl.x = cl.car.pos.x; cl.z = cl.car.pos.z; }

    updateDistricts();
    for (const r of world.ready.values()) for (const u of r.ctx.updaters) u(t, dt, camera);
    const target = player.car ? player.car.pos : w.pos;
    player.cam.update(dt, target, player.inCarHeading);
    if (rainOn) rain.update(dt, camera.position, true); else rain.update(dt, camera.position, false);

    // sun and shadow camera follow the focus
    sun.position.set(player.focus.x - 40, 70, player.focus.z + 30);
    sun.target.position.copy(player.focus); sun.target.updateMatrixWorld();

    // district name, toast and ambience when the player moves between districts
    const near = nearestDistrict(player.focus.x, player.focus.z);
    const id = near ? near.D.id : null;
    // fog eases toward the district value, night is denser
    const fogTarget = (FOG[id] || 0.004) * (night ? 1.8 : 1);
    scene.fog.density += (fogTarget - scene.fog.density) * Math.min(1, dt * 2);
    motes.setScene(id, night);
    motes.update(t, player.focus);
    if (id !== lastDistrictId && near) {
      lastDistrictId = id;
      applyGrade(grade, id, night);
      const nm = $('districtName'); if (nm) nm.textContent = near.D.name;
      toast(`Entering ${near.D.name}`);
      setAmbience(near.D.amb);
    }
    if (t - lastMinimap > 0.1) { drawMinimap(); lastMinimap = t; }
    updateInteractions();
    listen(camera);
    audioUpdate(dt);
  }
  renderFrame();
}

function renderFrame() {
  if (qual === 'low') { renderer.render(scene, camera); return; }
  // Medium and High: HDR render, bloom only on High, then colour grading
  bloom.enabled = QUALITY[qual].bloom;
  setGrainTime(grade, clock.elapsedTime);
  composer.render();
}

// ---- character picker ----------------------------------------------------------------
let charId = DEFAULT_CHARACTER;
try { const saved = localStorage.getItem('nc-char'); if (saved && CHARACTERS.some(c => c.id === saved)) charId = saved; } catch (e) { /* private mode */ }
let charBusy = false;
async function setCharacter(id) {
  if (charBusy) return;
  charBusy = true;
  try {
    const g = await characterGltf(id);
    const body = fitted(g, { height: g.height }); body.rotation.y = PLAYER_YAW;
    body.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const wrap = player.wrap, old = player.walker;
    while (wrap.children.length) wrap.remove(wrap.children[0]);
    wrap.add(body);
    const w = new Walker(wrap);
    w.setClips(g.animations || []);
    if (old) { w.pos.copy(old.pos); w.heading = old.heading; old.mixer.stopAllAction(); }
    else { w.heading = Math.PI; wrap.rotation.y = Math.PI; } // face away from the camera (the camera starts on the +z side)
    w.play(w.pick(['idle']), 0.1);
    player.walker = w;
    charId = id;
    try { localStorage.setItem('nc-char', id); } catch (e) { /* ignore */ }
    markCharButtons();
    if (started) toast(`Character: ${characterInfo(id).label}`);
  } catch (err) { console.error(err); toast('That character could not load. Try another one.'); }
  finally { charBusy = false; }
}
function buildCharList() {
  const cl = $('charList'); if (!cl) return;
  cl.innerHTML = '';
  for (const c of CHARACTERS) {
    const b = document.createElement('button');
    b.dataset.id = c.id; b.textContent = c.label;
    b.addEventListener('click', () => { setCharacter(c.id); });
    cl.appendChild(b);
  }
  markCharButtons();
}
function markCharButtons() { document.querySelectorAll('#charList button').forEach(b => b.classList.toggle('on', b.dataset.id === charId)); }
on('btnChar', () => togglePanel('chars'));

// ---- boot------------------------------------------------------------------------
async function boot() {
  resize();
  applyQuality();
  setProgress((f) => { const b = $('loadBar'); if (b) b.style.width = `${Math.round(f * 100)}%`; const n = $('loadNum'); if (n) n.textContent = `${Math.round(f * 100)}%`; });
  // sky and light: PMREM for environment, equirect for background
  const [dayH, nightH] = await Promise.all([loadHDR('assets/hdri/day.hdr'), loadHDR('assets/hdri/night.hdr')]);
  env.day = { env: pmrem.fromEquirectangular(dayH).texture, bg: dayH };
  env.night = { env: pmrem.fromEquirectangular(nightH).texture, bg: nightH };
  applyTime();
  // ground under the whole world
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), surfaceMat('forest', [100, 100], 0xffffff, 1));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; ground.receiveShadow = true; scene.add(ground);
  // the character: the saved choice, or the default young skater
  player.wrap = new THREE.Group(); scene.add(player.wrap);
  await setCharacter(charId);
  buildCharList();
  // hub first, then the loading screen waits for a tap
  await loadDistrict(DISTRICTS[0]);
  const lt = $('loadText'); if (lt) lt.textContent = 'Ready. Tap to start.';
  const bar = $('loadBar'); if (bar) bar.style.width = '100%';
  const sb = $('startBtn'); if (sb) { sb.hidden = false; sb.addEventListener('click', start, { once: true }); }
  buildCredits();
  renderer.setAnimationLoop(null);
  requestAnimationFrame(frame);
}

async function start() {
  const ld = $('loading'); if (ld) ld.hidden = true;
  const hud = $('hud'); if (hud) hud.hidden = false;
  if (isTouch) { const tb = $('touch'); if (tb) tb.hidden = false; }
  started = true;
  unlock().catch((err) => console.error(err));
  // the rest of the districts load on demand while walking
  const nm = $('districtName'); if (nm) nm.textContent = DISTRICTS[0].name;
  lastDistrictId = 'hub';
  setAmbience(DISTRICTS[0].amb);
}

// Test hook: lets the browser test move the player and read state (no effect on play).
window.__world = {
  teleport(x, z) { if (!player.walker) return; player.walker.pos.set(x, 0, z); player.walker.root.position.set(x, 0, z); },
  get pos() { return player.walker ? { x: player.walker.pos.x, z: player.walker.pos.z } : null; },
  get loaded() { return [...world.ready.keys()]; },
  get cars() { return world.cars.map(c => ({ name: c.name, driving: c.driving, x: c.pos.x, z: c.pos.z })); },
  enterNearestCar() { input.actQ = true; },
  get quality() { return qual; },
  get audioReady() { return audio.ready; },
  setQuality(q) { if (QUALITY[q]) { qual = q; applyQuality(); } },
  setCharacter(id) { return setCharacter(id); },
  get character() { return charId; },
  audit(fix = false) { return auditAll(world, fix); },
  get fog() { return scene.fog.density; },
};
boot().catch((err) => { console.error(err); showError('Could not load the world. Please reload the page.'); });
