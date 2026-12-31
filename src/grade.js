// Colour grading as the last pass: saturation, contrast, lift and gain tints, vignette and film grain.
// Each district has its own look and the night versions are cooler and darker at the edges.
import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const GRADES = {
  hub: { sat: 1.08, con: 1.05, lift: [0, 0, 0.015], gain: [1.0, 0.97, 0.9], vig: 0.25, grain: 0.02 },
  city: { sat: 1.0, con: 1.04, lift: [0, 0, 0.01], gain: [1.0, 0.98, 0.93], vig: 0.2, grain: 0.02 },
  forest: { sat: 1.12, con: 1.06, lift: [0, 0.02, 0.0], gain: [0.98, 1.02, 0.9], vig: 0.3, grain: 0.025 },
  race: { sat: 1.05, con: 1.08, lift: [0, 0, 0], gain: [1.02, 1.0, 0.95], vig: 0.2, grain: 0.02 },
  gallery: { sat: 0.95, con: 1.03, lift: [0.01, 0.005, 0], gain: [1.0, 0.96, 0.88], vig: 0.3, grain: 0.02 },
  apartment: { sat: 0.95, con: 1.02, lift: [0.01, 0.0, 0], gain: [1.0, 0.94, 0.85], vig: 0.3, grain: 0.02 },
  scifi: { sat: 0.9, con: 1.12, lift: [0, 0.02, 0.04], gain: [0.9, 1.0, 1.08], vig: 0.35, grain: 0.03 },
};

const FRAG = /* glsl */`
uniform sampler2D tDiffuse;
uniform float uSat, uCon, uVig, uGrain, uTime;
uniform vec3 uLift, uGain;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec3 col = c.rgb;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  col = (col - 0.5) * uCon + 0.5;
  col = col + uLift * (1.0 - col);
  col = col * uGain;
  vec2 d = vUv - 0.5;
  col *= 1.0 - uVig * dot(d, d) * 2.0;
  col += (hash(vUv * 1024.0 + uTime) - 0.5) * uGrain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
}`;

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function makeGrade() {
  return new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uSat: { value: 1 }, uCon: { value: 1 }, uVig: { value: 0.2 }, uGrain: { value: 0.02 }, uTime: { value: 0 },
      uLift: { value: new THREE.Vector3() }, uGain: { value: new THREE.Vector3(1, 1, 1) },
    },
    vertexShader: VERT, fragmentShader: FRAG,
  });
}

// Sets the look for a district and time of day. Called when the player changes district.
export function applyGrade(pass, districtId, night) {
  const g = GRADES[districtId] || GRADES.hub;
  const u = pass.uniforms;
  u.uSat.value = night ? g.sat * 0.85 : g.sat;
  u.uCon.value = night ? g.con * 1.05 : g.con;
  u.uVig.value = night ? g.vig + 0.1 : g.vig;
  u.uGrain.value = g.grain;
  u.uLift.value.set(g.lift[0], g.lift[1], g.lift[2] + (night ? 0.03 : 0));
  u.uGain.value.set(g.gain[0], g.gain[1], g.gain[2]);
}

export function setGrainTime(pass, t) { pass.uniforms.uTime.value = t; }
