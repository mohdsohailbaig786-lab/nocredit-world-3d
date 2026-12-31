// Asset loading, normalising, instancing and textures.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export const cfg = { aniso: 4 };
const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();
const hdrLoader = new RGBELoader();
const gltfCache = new Map();
const texCache = new Map();
const hdrCache = new Map();

// Some flat-colour packs ship pastel palette colours (teal leaves, pink bark). Map them to natural colours.
const FLAT_COLORS = {
  leafsGreen: '#4f8f36', leafsDark: '#3d7330', grass: '#6aa046', woodBark: '#7a5536', woodBarkDark: '#5f3f28',
  woodDark: '#5a3d26', wood: '#86603e', dirt: '#8a6a45', stone: '#8d9399', stoneDark: '#6b7177', woodInner: '#c9a677',
};
function recolorFlat(gltf) {
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m.userData.recolored || !m.name || !(m.name in FLAT_COLORS) || m.map) continue;
      m.color.set(FLAT_COLORS[m.name]);
      m.userData.recolored = true;
    }
  });
}

// Physical materials (clearcoat, transmission, sheen) fail to compile on some GPUs and in software rendering
// (the Poly Haven lanterns and chandelier). Swap them for the standard material with the same maps. Glass
// (transmission) keeps a see-through look by using a low opacity.
function toStandard(gltf) {
  const swap = (m) => {
    if (!m || !m.isMeshPhysicalMaterial) return m;
    const s = new THREE.MeshStandardMaterial({
      name: m.name, color: m.color, roughness: m.roughness, metalness: m.metalness,
      emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, map: m.map, normalMap: m.normalMap,
      normalScale: m.normalScale, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap,
      emissiveMap: m.emissiveMap, aoMap: m.aoMap, aoMapIntensity: m.aoMapIntensity, alphaMap: m.alphaMap,
      alphaTest: m.alphaTest, side: m.side, transparent: m.transparent, opacity: m.opacity,
      envMapIntensity: m.envMapIntensity,
    });
    if (m.transmission > 0) { s.transparent = true; s.opacity = Math.min(s.opacity, 0.4); s.depthWrite = false; }
    s.userData = m.userData;
    return s;
  };
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });
}

export function loadGLTF(url) {
  if (!gltfCache.has(url)) {
    gltfCache.set(url, new Promise((res, rej) => gltfLoader.load(url, (g) => { recolorFlat(g); toStandard(g); res(g); }, undefined, rej)));
  }
  return gltfCache.get(url);
}

// Load many urls, reporting progress as a 0..1 fraction.
let globalProgress = null;
export function setProgress(fn) { globalProgress = fn; }
export async function loadAll(urls, onProgress) {
  const cb = onProgress || globalProgress;
  let done = 0;
  const total = urls.length || 1;
  const out = await Promise.all(urls.map(u => loadGLTF(u).then(g => {
    done++; if (cb) cb(done / total); return g;
  })));
  return out;
}

export function loadTex(url, color = false) {
  const key = url + (color ? '|c' : '');
  if (!texCache.has(key)) {
    const t = texLoader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = cfg.aniso;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  return texCache.get(key);
}

// Texture sets (1K Poly Haven / ambientCG files copied into the project).
const SETS = {
  marble: ['marble_01'],
  asphalt: ['aerial_asphalt_01'],
  forest: ['forest_ground_04'],
  brick: ['red_brick'],
};
export function surfaceMat(set, repeat = [1, 1], tint = 0xffffff, rough = 1) {
  const [name] = SETS[set];
  const map = loadTex(`assets/textures/ph-${name}-color.jpg`, true).clone();
  const nrm = loadTex(`assets/textures/ph-${name}-normal_gl.jpg`).clone();
  const rgh = loadTex(`assets/textures/ph-${name}-roughness.jpg`).clone();
  for (const t of [map, nrm, rgh]) { t.repeat.set(repeat[0], repeat[1]); t.needsUpdate = true; }
  return new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughnessMap: rgh, roughness: rough, color: tint, metalness: 0 });
}
export function brickMat(repeat = [1, 1], tint = 0xffffff) {
  const base = 'assets/textures/acg-bricks030-';
  const map = loadTex(base + 'color.jpg', true).clone();
  const nrm = loadTex(base + 'normal.jpg').clone();
  const rgh = loadTex(base + 'rough.jpg').clone();
  const ao = loadTex(base + 'ao.jpg').clone();
  for (const t of [map, nrm, rgh, ao]) { t.repeat.set(repeat[0], repeat[1]); t.needsUpdate = true; }
  return new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughnessMap: rgh, aoMap: ao, color: tint, metalness: 0 });
}

export function loadHDR(url) {
  if (!hdrCache.has(url)) {
    hdrCache.set(url, new Promise((res, rej) => hdrLoader.load(url, t => {
      t.mapping = THREE.EquirectangularReflectionMapping; res(t);
    }, undefined, rej)));
  }
  return hdrCache.get(url);
}

// Clone a loaded model and normalise it: scale to height or length, align the
// long side to X if asked, and put its base on y=0 centred on the origin.
export function fitted(gltf, { height = null, len = null, alignLong = false } = {}) {
  const obj = SkeletonUtils.clone(gltf.scene);
  const root = new THREE.Group();
  root.add(obj);
  root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root);
  let size = box.getSize(new THREE.Vector3());
  let s = 1;
  if (height) s = height / Math.max(size.y, 1e-6);
  else if (len) s = len / Math.max(size.x, size.z, 1e-6);
  obj.scale.multiplyScalar(s);
  root.updateMatrixWorld(true);
  if (alignLong) {
    box = new THREE.Box3().setFromObject(root);
    size = box.getSize(new THREE.Vector3());
    if (size.x < size.z) obj.rotation.y = Math.PI / 2;
  }
  root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.set(-c.x, -box.min.y, -c.z);
  root.updateMatrixWorld(true);
  root.userData.size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  return root;
}

// Place many copies of a fitted template. Static meshes are merged into one
// InstancedMesh each; anything skinned or multi-material is cloned per copy.
// placements: [{x, y, z, yaw, s, collide: 'box'|'circle', r}]
export function placeMany(template, list, parent, colliders, opts = {}) {
  const n = list.length;
  if (!n) return [];
  template.updateMatrixWorld(true);
  const meshes = [], dyn = [];
  template.traverse(o => {
    if (o.isMesh) (o.isSkinnedMesh || Array.isArray(o.material) ? dyn : meshes).push(o);
  });
  const mats = list.map(pl => new THREE.Matrix4().compose(
    new THREE.Vector3(pl.x, pl.y || 0, pl.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, pl.yaw || 0, 0)),
    new THREE.Vector3().setScalar(pl.s || 1)));
  const out = [];
  if (dyn.length) {
    list.forEach((pl, i) => {
      const o = SkeletonUtils.clone(template);
      o.matrixAutoUpdate = true;
      o.applyMatrix4(mats[i]);
      o.traverse(m => { if (m.isMesh) { m.castShadow = opts.cast !== false; m.receiveShadow = true; } });
      parent.add(o); out.push(o);
    });
  } else {
    const m = new THREE.Matrix4();
    for (const mesh of meshes) {
      const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, n);
      im.castShadow = opts.cast !== false;
      im.receiveShadow = true;
      for (let i = 0; i < n; i++) im.setMatrixAt(i, m.multiplyMatrices(mats[i], mesh.matrixWorld));
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      parent.add(im); out.push(im);
    }
  }
  const tb = new THREE.Box3().setFromObject(template);
  const corners = [];
  for (let i = 0; i < n; i++) {
    const pl = list[i];
    if (!pl.collide) continue;
    if (pl.collide === 'circle') {
      colliders.push({ type: 'circle', x: pl.x, z: pl.z, r: pl.r || 0.5 });
    } else {
      const bb = new THREE.Box3();
      const mn = tb.min, mx = tb.max;
      corners.length = 0;
      for (const x of [mn.x, mx.x]) for (const y of [mn.y, mx.y]) for (const z of [mn.z, mx.z]) corners.push(new THREE.Vector3(x, y, z).applyMatrix4(mats[i]));
      bb.setFromPoints(corners);
      colliders.push({ type: 'box', min: bb.min, max: bb.max });
    }
  }
  return out;
}

// Build a simple collider list check: returns a pushed-out position for a circle of radius r.
export function resolve(colliders, x, z, r) {
  for (const c of colliders) {
    if (c.type === 'circle') {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), min = c.r + r;
      if (d < min && d > 1e-6) { x = c.x + dx / d * min; z = c.z + dz / d * min; }
    } else {
      const cx = Math.min(Math.max(x, c.min.x), c.max.x), cz = Math.min(Math.max(z, c.min.z), c.max.z);
      const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2); x = cx + dx / d * r; z = cz + dz / d * r; }
        else {
          // inside the box: push out along the shortest side
          const ex = Math.min(x - c.min.x, c.max.x - x), ez = Math.min(z - c.min.z, c.max.z - z);
          if (ex < ez) x = (x - c.min.x < c.max.x - x) ? c.min.x - r : c.max.x + r;
          else z = (z - c.min.z < c.max.z - z) ? c.min.z - r : c.max.z + r;
        }
      }
    }
  }
  return [x, z];
}

export function setShadowFlags(root, cast = true, receive = true) {
  root.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
}
