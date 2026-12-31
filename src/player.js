// Third-person walker, drivable cars, camera and input.
import * as THREE from 'three';
import { resolve } from './assets.js';

export const input = {
  keys: {}, stick: { x: 0, y: 0 }, jumpQ: false, actQ: false, sprint: false, lookX: 0, lookY: 0,
};
const V3 = THREE.Vector3;

export class Walker {
  constructor(model) {
    this.root = model;
    this.pos = new V3(0, 0, 0);
    this.vy = 0; this.air = false;
    this.heading = 0;
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    this.cur = null;
    this.stepAcc = 0;
    this.visible = true;
    this.radius = 0.4;
    this.lastMove = 0;
  }
  setClips(clips) {
    for (const c of clips) this.actions[c.name] = this.mixer.clipAction(c);
  }
  pick(names) {
    for (const n of names) if (this.actions[n]) return n;
    return Object.keys(this.actions)[0];
  }
  play(name, fade = 0.2, speed = 1) {
    const a = this.actions[name]; if (!a || this.cur === a) return;
    a.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(fade).play();
    if (this.cur) this.cur.fadeOut(fade);
    this.cur = a;
  }
  update(dt, inp, camYaw, colliders, surfaceAt, onStep) {
    const k = inp.keys;
    let mx = inp.stick.x, my = inp.stick.y;
    if (k['KeyW'] || k['ArrowUp']) my += 1;
    if (k['KeyS'] || k['ArrowDown']) my -= 1;
    if (k['KeyD'] || k['ArrowRight']) mx += 1;
    if (k['KeyA'] || k['ArrowLeft']) mx -= 1;
    mx = THREE.MathUtils.clamp(mx, -1, 1); my = THREE.MathUtils.clamp(my, -1, 1);
    const len = Math.hypot(mx, my);
    const sprint = inp.sprint || k['ShiftLeft'] || k['ShiftRight'];
    const speed = (sprint ? 7.2 : 4.0) * Math.min(1, len);
    // Camera-relative directions: forward = (-sin, -cos), right = (cos, -sin).
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw), rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    const dx = fx * my + rx * mx, dz = fz * my + rz * mx;
    const dl = Math.hypot(dx, dz);
    const moving = len > 0.08 && dl > 0.001;
    if (moving) {
      const nx = dx / dl, nz = dz / dl;
      const sp = speed * dt;
      let [x, z] = [this.pos.x + nx * sp, this.pos.z + nz * sp];
      [x, z] = resolve(colliders, x, z, this.radius);
      this.pos.x = x; this.pos.z = z;
      const target = Math.atan2(nx, nz);
      this.heading = lerpAngle(this.heading, target, Math.min(1, dt * 12));
      this.stepAcc += sp;
      const stride = sprint ? 0.9 : 0.62;
      if (this.stepAcc > stride && !this.air) { this.stepAcc = 0; onStep && onStep(surfaceAt(this.pos.x, this.pos.z), sprint); }
    }
    // Jump
    if (inp.jumpQ && !this.air) { this.vy = 6.2; this.air = true; inp.jumpQ = false; this.play('jump', 0.1); }
    if (this.air) {
      this.vy -= 18 * dt;
      this.root.position.y = Math.max(0, this.root.position.y + this.vy * dt);
      if (this.root.position.y <= 0 && this.vy < 0) { this.air = false; this.vy = 0; this.root.position.y = 0; onStep && onStep(surfaceAt(this.pos.x, this.pos.z), false); }
    }
    this.root.position.x = this.pos.x; this.root.position.z = this.pos.z;
    this.root.rotation.y = lerpAngle(this.root.rotation.y, this.heading, Math.min(1, dt * 14));
    if (!this.air) {
      if (moving) this.play(sprint ? 'sprint' : 'walk', 0.2, sprint ? 1.0 : 1.0);
      else this.play('idle', 0.25);
    }
    this.mixer.update(dt);
  }
}

export class Car {
  constructor(model, yawOffset = 0) {
    this.root = model;
    this.pos = new V3(model.position.x, 0, model.position.z);
    this.heading = model.rotation.y;
    this.speed = 0;
    this.yawOffset = yawOffset;
    this.driving = false;
    this.radius = 1.5;
    this.name = model.userData.name || 'car';
    this.root.rotation.y = this.heading + yawOffset;
  }
  update(dt, inp, colliders) {
    const k = inp.keys;
    let th = inp.stick.y, st = inp.stick.x;
    if (k['KeyW'] || k['ArrowUp']) th += 1;
    if (k['KeyS'] || k['ArrowDown']) th -= 1;
    if (k['KeyD'] || k['ArrowRight']) st += 1;
    if (k['KeyA'] || k['ArrowLeft']) st -= 1;
    th = THREE.MathUtils.clamp(th, -1, 1); st = THREE.MathUtils.clamp(st, -1, 1);
    const brake = !!k['Space'];
    if (th > 0) this.speed += 13 * th * dt;
    else if (th < 0) this.speed -= 12 * (-th) * dt;
    else this.speed *= Math.max(0, 1 - 1.2 * dt);
    if (brake) this.speed *= Math.max(0, 1 - 6 * dt);
    this.speed = THREE.MathUtils.clamp(this.speed, -8, 26);
    const turn = st * Math.min(1, Math.abs(this.speed) / 6) * 1.9 * Math.sign(this.speed || 1);
    this.heading -= turn * dt;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    let x = this.pos.x + fx * this.speed * dt, z = this.pos.z + fz * this.speed * dt;
    const [rx, rz] = resolve(colliders, x, z, this.radius);
    if (Math.abs(rx - x) + Math.abs(rz - z) > 0.001) { this.speed *= 0.4; }
    this.pos.set(rx, 0, rz);
    this.root.position.set(rx, 0, rz);
    this.root.rotation.y = this.heading + this.yawOffset;
    return Math.abs(this.speed);
  }
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// Smooth third-person camera. yaw/pitch are for walking; in a car the camera sits behind the car.
export class Cam {
  constructor(camera) {
    this.cam = camera; this.yaw = 0; this.pitch = 0.42; this.dist = 6.5;
    this.look = new V3(); this.init = false;
  }
  update(dt, target, inCarHeading) {
    let yaw = this.yaw, dist = this.dist;
    if (inCarHeading !== null && inCarHeading !== undefined) { yaw = inCarHeading + Math.PI; dist = 9; }
    const ty = target.y + 1.5;
    const off = new V3(Math.sin(yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(yaw) * Math.cos(this.pitch)).multiplyScalar(dist);
    const want = new V3(target.x, ty, target.z).add(off);
    if (!this.init) { this.cam.position.copy(want); this.look.set(target.x, ty, target.z); this.init = true; }
    const k = 1 - Math.exp(-dt * 7);
    this.cam.position.lerp(want, k);
    this.look.lerp(new V3(target.x, ty, target.z), k);
    this.cam.lookAt(this.look);
  }
}
