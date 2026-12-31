// Music, ambience, positional footsteps, synthesised rain and UI clicks.
import * as THREE from 'three';

const A = 'assets/audio/';
export const audio = {
  ready: false, muted: false, volume: 0.5,
  ctx: null, master: null, bufs: {}, rainGain: null, rainOn: false,
  music: [], musicIdx: 0, musicEl: null, amb: {}, ambTarget: { birds: 0, forest: 0, scifi: 0 },
};
const STEPS = ['wood', 'stone', 'mud', 'leaves', 'gravel'];
const STEP_FILE = { wood: 'steps/wood01.ogg', stone: 'steps/stone01.ogg', mud: 'steps/mud02.ogg', leaves: 'steps/leaves01.ogg', gravel: 'steps/gravel.ogg' };

async function decode(url) {
  const r = await fetch(url);
  return audio.ctx.decodeAudioData(await r.arrayBuffer());
}

// Must be called from a user tap.
export async function unlock() {
  if (audio.ready) return;
  audio.ready = true;
  const AC = window.AudioContext || window.webkitAudioContext;
  audio.ctx = new AC();
  audio.master = audio.ctx.createGain();
  audio.master.gain.value = 1;
  audio.master.connect(audio.ctx.destination);
  await audio.ctx.resume();

  // Rain: filtered noise loop, starts silent.
  const len = audio.ctx.sampleRate * 2;
  const nb = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const d = nb.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = last * 0.9; }
  const rs = audio.ctx.createBufferSource();
  rs.buffer = nb; rs.loop = true;
  const bp = audio.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2500; bp.Q.value = 0.4;
  audio.rainGain = audio.ctx.createGain(); audio.rainGain.gain.value = 0;
  rs.connect(bp); bp.connect(audio.rainGain); audio.rainGain.connect(audio.master);
  rs.start();

  // Footstep and UI buffers.
  const entries = STEPS.map(k => [k, A + STEP_FILE[k]]).concat([['click', A + 'ui/click.wav'], ['confirm', A + 'ui/confirm.wav']]);
  await Promise.all(entries.map(async ([k, u]) => { try { audio.bufs[k] = await decode(u); } catch (e) { /* skip */ } }));

  // Ambience loops (always running, volume ramped in update()).
  for (const [k, f] of [['birds', 'amb/birds.ogg'], ['forest', 'amb/forest.mp3'], ['scifi', 'amb/scifi.ogg']]) {
    const el = new Audio(A + f); el.loop = true; el.volume = 0; el.play().catch(() => {});
    audio.amb[k] = el; audio.ambTarget[k] = 0;
  }

  // Music playlist, shuffled.
  audio.music = [1, 2, 3, 4, 5].map(i => A + `music/track${i}.ogg`).sort(() => Math.random() - 0.5);
  playMusic(0);
  audio.ready = true;
}

function playMusic(i) {
  if (audio.musicEl) { audio.musicEl.pause(); }
  audio.musicIdx = i % audio.music.length;
  const el = new Audio(audio.music[audio.musicIdx]);
  el.volume = musicVol();
  el.onended = () => playMusic(audio.musicIdx + 1);
  el.play().catch(() => {});
  audio.musicEl = el;
}
function musicVol() { return audio.muted ? 0 : audio.volume * 0.5; }

export function setMuted(m) { audio.muted = m; if (audio.musicEl) audio.musicEl.volume = musicVol(); if (audio.master) audio.master.gain.value = m ? 0 : 1; }
export function setVolume(v) { audio.volume = v; if (audio.musicEl) audio.musicEl.volume = musicVol(); }
export function setRain(on) {
  audio.rainOn = on;
}
export function setAmbience(wanted) {
  for (const k of Object.keys(audio.ambTarget)) audio.ambTarget[k] = wanted[k] ? (wanted[k]) : 0;
}

export function click(kind = 'click') {
  if (!audio.ready || !audio.bufs[kind]) return;
  const s = audio.ctx.createBufferSource(); s.buffer = audio.bufs[kind];
  const g = audio.ctx.createGain(); g.gain.value = 0.5;
  s.connect(g); g.connect(audio.master); s.start();
}

// Positional footstep; pos is a THREE.Vector3.
export function step(kind, pos, gain = 0.6) {
  if (!audio.ready || !audio.bufs[kind]) return;
  const ctx = audio.ctx;
  const s = ctx.createBufferSource(); s.buffer = audio.bufs[kind];
  s.playbackRate.value = 0.92 + Math.random() * 0.16;
  const p = ctx.createPanner();
  p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = 2; p.rolloffFactor = 1.2;
  p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
  const g = ctx.createGain(); g.gain.value = gain;
  s.connect(p); p.connect(g); g.connect(audio.master); s.start();
}

// Keep the audio listener at the camera.
export function listen(cam) {
  if (!audio.ready) return;
  const l = audio.ctx.listener;
  const p = cam.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
  if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; }
}

// Called every frame: smooth ambience and rain volume.
export function update(dt) {
  if (!audio.ready) return;
  const k = Math.min(1, dt * 1.5);
  for (const key of Object.keys(audio.amb)) {
    const el = audio.amb[key];
    const target = (audio.muted ? 0 : audio.volume) * (audio.ambTarget[key] || 0);
    el.volume = Math.min(1, Math.max(0, el.volume + (target - el.volume) * k));
  }
  if (audio.rainGain) {
    const t = audio.rainOn ? (audio.muted ? 0 : 0.35 * audio.volume * 2) : 0;
    audio.rainGain.gain.value += (t - audio.rainGain.gain.value) * k;
  }
}
