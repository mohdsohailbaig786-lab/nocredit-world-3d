// Young characters for the player and the NPCs.
// All of them are the Kenney Animated Characters 1.2 pack (CC0): one rig shared by four body builds,
// with skin textures and a shared set of idle, walk, run and jump clips.
import * as THREE from 'three';
import { loadAll } from './assets.js';

const ROOT = 'assets/models/kenney-characters/';
const texLoader = new THREE.TextureLoader();

// id, label shown in the picker, body file, skin file, height in metres
export const CHARACTERS = [
  { id: 'skater-boy', label: 'Skater boy (young, stylized)', body: 'character-small.glb', skin: 'skater-masculine.png', height: 1.66 },
  { id: 'skater-girl', label: 'Skater girl (young, stylized)', body: 'character-feminine.glb', skin: 'skater-feminine.png', height: 1.6 },
  { id: 'adventurer', label: 'Young adventurer (stylized)', body: 'character-medium.glb', skin: 'adventurer.png', height: 1.72 },
  { id: 'young-man', label: 'Young man (stylized)', body: 'character-large.glb', skin: 'criminal-masculine.png', height: 1.78 },
];
export const DEFAULT_CHARACTER = 'skater-boy';

let clipsP = null, bodies = {};
const skinCache = {};

// clips are shared: one set for every body, renamed to the names the walker uses
export function loadClips() {
  if (!clipsP) {
    const map = { idle: 'idle', walk: 'walk', run: 'sprint', jump: 'jump' };
    clipsP = loadAll(Object.keys(map).map(k => ROOT + 'anims/' + k + '.glb')).then(gltfs => {
      const out = [];
      gltfs.forEach((g, i) => {
        const key = Object.keys(map)[i];
        const clip = (g.animations || []).find(c => !/Targeting/i.test(c.name));
        if (clip) { const c = clip.clone(); c.name = map[key]; out.push(c); }
      });
      return out;
    });
  }
  return clipsP;
}

function skinTexture(file) {
  if (!skinCache[file]) {
    const t = texLoader.load(ROOT + 'skins/' + file);
    t.flipY = false; // glTF UV convention
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    skinCache[file] = t;
  }
  return skinCache[file];
}

// Returns a gltf-like object { scene, animations } for one character, with its skin applied.
export async function characterGltf(id) {
  const ch = CHARACTERS.find(c => c.id === id) || CHARACTERS.find(c => c.id === DEFAULT_CHARACTER);
  if (!bodies[ch.id]) {
    const [clips, [body]] = await Promise.all([loadClips(), loadAll([ROOT + 'bodies/' + ch.body])]);
    const tex = skinTexture(ch.skin);
    body.scene.traverse(o => {
      if (!o.isMesh) return;
      const m = new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.62, metalness: 0, skinning: true });
      m.name = 'skin';
      o.material = m;
      o.castShadow = true; o.receiveShadow = true;
    });
    bodies[ch.id] = { scene: body.scene, animations: clips, height: ch.height, label: ch.label };
  }
  return bodies[ch.id];
}

export function characterInfo(id) { return CHARACTERS.find(c => c.id === id) || CHARACTERS[0]; }
