// PROTOTYPE - NOT FOR PRODUCTION
// The three short films: everyone gathers before the vote, the heroes win, the darkness wins. A film
// moves the figures and the camera itself; it never touches the match.
import * as THREE from 'three';
import * as M from './models.js';
import { soft, lerp, clamp, play, poseWitch } from './rig.js';

// Everything is laid out along one line out from the portal, chosen to miss the lanterns
const DIR = 1.2, DX = Math.cos(DIR), DZ = Math.sin(DIR), SX = -DZ, SZ = DX;
const spot = (out, side = 0) => ({ x: DX * out + SX * side, z: DZ * out + SZ * side });
const toward = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const OUTWARD = Math.atan2(-DX, -DZ), INWARD = OUTWARD + Math.PI;
const over = (t, a, b) => soft((t - a) / (b - a));
const LEN = { rally: 8, won: 9.2, lost: 9, turn: 60 }; // turn runs until the server starts the hunt

export class Film {
  /** kind: rally, won or lost. o: { cast, traitor, left, reason, at (seconds already gone) } */
  constructor(view, kind, o) {
    const { at: gone = 0, ...rest } = o; // at() is also a method here
    Object.assign(this, { view, kind, ...rest, t: gone, len: LEN[kind], gloom: 0, done: new Set(), sounds: [], focus: { ...spot(9), y: view.floor(...Object.values(spot(9))) }, eye: new THREE.Vector3(), look: new THREE.Vector3() });
    this.loyal = this.cast.map((_, i) => i).filter((i) => i !== this.traitor && (kind !== 'won' || !this.safe?.length || this.safe.includes(i)) && (kind !== 'turn' || i !== this.left));
    this.poses = {};
  }
  once(k, t, f) { if (this.t >= t && !this.done.has(k)) { this.done.add(k); f(); } }
  hear(...s) { this.onSound?.(...s); }
  end() { for (const o of [this.witch?.root, ...(this.shades || []).map((k) => k.root), ...(this.bats || [])]) if (o) this.view.scene?.remove(o); }
  skip() { if (this.t < this.len) { this.t = Math.max(this.t, this.len); } }
  put(p, at, face, more = {}) { p.x = at.x; p.z = at.z; p.y = this.view.floor(at.x, at.z) + (more.lift || 0); p.face = face; p.yaw = face; delete more.lift; Object.assign(p, { act: '', shield: 0, carry: 0, ritual: 0, hide: 0, light: 0 }, more); }
  pose(p, i, name) { const k = this.poses[i]; if (!k || k.name !== name) this.poses[i] = { name, t: this.t }; p.pose = name; p.poseT = this.t - this.poses[i].t; }

  step(dt, f) {
    this.t += dt * (this.kind === 'won' && this.t > 1.36 && this.t < 1.6 ? 0.28 : 1); // a slow moment as the kick lands
    for (const p of f.players) { delete p.tumble; delete p.pose; delete p.poseT; if (p.st === 'down' || p.st === 'safe') p.st = 'up'; }
    if (this.kind !== 'rally') f.players.forEach((p, i) => { if (i !== this.traitor && !this.loyal.includes(i)) p.hidden = true; });
    this[this.kind](f, this.t, dt);
  }
  shot(eye, look, fov = 44) { this.eye.copy(eye); this.look.copy(look); this.fov = fov; }
  at(out, side, up) { const s = spot(out, side); return new THREE.Vector3(s.x, this.view.floor(s.x, s.z) + up, s.z); }
  camera(cam, shake) {
    const tall = cam.aspect < 1, e = this.eye.clone(); if (tall) e.sub(this.look).multiplyScalar(1.38).add(this.look);
    e.y = Math.max(e.y, this.view.floor(e.x, e.z) + 0.3); if (shake > 0) e.add(new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
    const fov = tall ? this.fov * 1.3 : this.fov; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.position.copy(e); cam.lookAt(this.look);
  }

  // Everyone runs in, turns back to back and draws; the camera flies round them
  rally(f, t) {
    const v = this.view, C = spot(11.4); f.ready = true;
    f.players.forEach((p, i) => {
      const a = DIR + Math.PI / 4 + (i * Math.PI) / 2, out = { x: Math.cos(a), z: Math.sin(a) }, late = i * 0.16, k = clamp((t - late) / 1.7, 0, 1), d = lerp(9.5, 0.98, k < 1 ? k * (1.12 - 0.12 * k) : 1), at = { x: C.x + out.x * d, z: C.z + out.z * d };
      const outFace = Math.atan2(-out.x, -out.z), here = k >= 1;
      this.put(p, at, here ? outFace : outFace + Math.PI);
      if (here && t > 1.95 + late) this.pose(p, i, 'ready');
      this.once('land' + i, 1.75 + late, () => { v.ring(at.x, at.z, 2.4, new THREE.Color(M.HERO_COLOR[p.cls]).getHex(), 0.6); v.burst(at.x, at.y ?? v.floor(at.x, at.z), at.z, 0xdfe9ff, 9, 4, 0.13); this.hear('thump'); });
    });
    this.once('music', 0.15, () => this.hear('rally')); this.once('line1', 2.0, () => this.onText?.('The last 4 of us. Together.')); this.once('line2', 5.4, () => this.onText?.('But one of them is lying.', true));
    this.focus = { ...C, y: v.floor(C.x, C.z) };
    const mid = new THREE.Vector3(C.x, this.focus.y + 1.15, C.z), go = over(t, 0, 2.1), turn = DIR + 0.55 - over(t, 1.7, 7.6) * Math.PI * 2.05 - t * 0.03, r = lerp(9.5, 4.1, go) + over(t, 6.3, 8) * 2.4, up = lerp(4.2, 0.35, go) + over(t, 5.2, 8) * 1.3;
    this.shot(new THREE.Vector3(C.x + Math.cos(turn) * r, mid.y + up - 0.35, C.z + Math.sin(turn) * r), mid.setY(mid.y + 0.18 + over(t, 6.3, 8) * 0.5), 46);
  }

  // One kick, a long flight, and the last look at a portal somebody will not go through
  won(f, t) {
    const v = this.view, T = this.traitor, line = this.loyal, can = line.filter((i) => f.players[i].st !== 'ghost'), kicker = ['brute', 'knight', 'warrior', 'assassin', 'archer', 'wizard'].map((c) => can.find((i) => f.players[i].cls === c)).find((i) => i !== undefined) ?? can[0] ?? line[0], row = [kicker, ...line.filter((i) => i !== kicker)], slots = [0, -1.75, 1.75], HIT = 1.38;
    f.ready = true;
    row.forEach((i, n) => {
      const p = f.players[i], run = n === 0 ? over(t, 0.5, 1.1) * (p.cls === 'brute' ? 0.85 : 1.55) * (1 - over(t, 3.3, 3.4)) : 0;
      this.put(p, spot(7.1 + run - (n && slots.length === 3 ? 0.25 : 0), slots[n] * lerp(1.15, 1, over(t, 4, 5))), OUTWARD);
      if (n === 0) this.once('kick', HIT - 0.24, () => play(v.heroes[i], p.cls === 'brute' ? 'bigpunch' : 'kick'));
      if (t > 4.75 + n * 0.3) { this.pose(p, i, 'win'); this.once('cheer' + i, 5.15 + n * 0.3, () => { const c = new THREE.Color(M.HERO_COLOR[p.cls]).getHex(); v.fountain(p.x, p.y + 2.4, p.z, c); v.ring(p.x, p.z, 2.6, c, 0.7); this.hear('cheer', n); }); }
      else if (t < 1 || n) this.pose(p, i, n === 0 && t > 0.45 ? '' : 'ready');
    });
    const p = f.players[T], from = 9.75, land = 17.6, h = v.heroes[T];
    if (p.st === 'ghost') { p.st = 'up'; }
    if (t < HIT) { this.put(p, spot(from + 0.12 * over(t, 0.7, 1.2)), INWARD); this.pose(p, T, t < 0.3 ? '' : 'fear'); }
    else {
      const a = clamp((t - HIT) / 1.15, 0, 1), b = clamp((t - HIT - 1.15) / 0.36, 0, 1), s = over(t, HIT + 1.5, HIT + 2.3), out = lerp(from, land, a) + b * 1.15 + s * 0.7, at = spot(out);
      const high = a < 1 ? 1.05 + Math.sin(a * Math.PI) * 2.3 - a * 0.8 : 0.25 + Math.sin(b * Math.PI) * 0.45;
      this.put(p, at, INWARD, { tumble: a * (Math.PI * 2 + 1.52), centre: Math.max(0.24, high) }); this.pose(p, T, t < HIT + 1.7 ? 'fly' : 'plead');
      if (t > 3.3) { p.poseT = Math.max(0, t - 3.5); }
      this.once('hit', HIT, () => { const c = spot(from - 0.3); v.burst(c.x, v.floor(c.x, c.z) + 1.2, c.z, 0xffe3a0, 30, 8, 0.075); v.ring(c.x, c.z, 3, 0xffd27a, 0.35); v.onShake?.(0.35); this.hear('kick'); });
      this.once('ground', HIT + 1.15, () => { v.burst(at.x, v.floor(at.x, at.z) + 0.2, at.z, 0xdfe9ff, 30, 6, 0.24); v.puff(at.x, at.z, 1.6); v.onShake?.(0.4); this.hear('thump'); });
      this.once('slide', HIT + 1.5, () => { v.puff(at.x, at.z, 1.2); this.hear('thump'); });
    }
    this.once('music', 4.6, () => this.hear('win')); void h;
    if (t < 3.35) { // from the side, following the flight
      const k = over(t, HIT, HIT + 1.1), out = lerp(8.7, 16.4, k); this.focus = { ...spot(out), y: v.floor(spot(out).x, spot(out).z) };
      this.shot(this.at(lerp(9.6, 14.6, k), lerp(5.4, 7.6, k), lerp(1.25, 1.5, k)), this.at(out, 0, lerp(1.05, 0.95, k)), 46);
    } else if (t < 4.7) { // low in the snow beside the fallen, the bright portal far away
      const k = over(t, 3.35, 4.7); this.focus = { ...spot(17), y: v.floor(spot(17).x, spot(17).z) };
      const big = p.cls === 'brute' ? 1 : 0; this.shot(this.at(22.6 - k * 0.5 + big * 2.2, -1.1 - big * 1.5, 0.75 + big * 0.55), this.at(12, 0.4, 1.5), 40);
    } else { // the heroes, and a slow push in
      const k = over(t, 4.7, 9), sway = Math.sin((t - 4.7) * 0.33) * 0.9; this.focus = { ...spot(8), y: v.floor(spot(8).x, spot(8).z) };
      this.shot(this.at(lerp(14.6, 13.1, k), 1.6 - k * 1.4 + sway, lerp(0.55, 0.95, k)), this.at(7, 0.1, lerp(1.65, 1.3, k)), 46);
      if (Math.floor(t * 2.2) !== Math.floor((t - 0.017) * 2.2) && t < 30) { const s = spot(3 + Math.random() * 3, (Math.random() - 0.5) * 8); v.fountain(s.x, v.floor(s.x, s.z) + 4 + Math.random() * 3, s.z, [0xffd97a, 0x9fe8ff, 0xff9ad5, 0x9dffb8][Math.floor(Math.random() * 4)]); }
    }
  }

  // After the vote: whoever they picked, the traitor laughs and changes, and then the hunt begins
  turn(f, t, dt) {
    const T = this.cast[this.traitor].name, L = this.left >= 0 ? this.cast[this.left].name : '', me = this.traitor === this.you;
    this.once('verdict', 0.1, () => this.onText?.(this.verdict === 'caught' ? (me ? 'They caught you.' : 'You were right. It was ' + T + '.') : this.verdict === 'innocent' ? (this.left === this.you ? 'You were innocent.' : L + ' was innocent.') : 'Nobody was picked.'));
    this.once('mask', 2.5, () => this.onText?.(me ? 'Now show them what you are.' : this.verdict === 'caught' ? 'But it is not over.' : 'It was ' + T + '!', true));
    this.once('run', 5.2, () => this.onText?.(me ? 'HUNT THEM' : 'RUN', true));
    this.lost(f, t, dt);
  }

  // The mask comes off
  lost(f, t, dt) {
    const v = this.view, T = this.traitor, CHANGE = 2.9, W = spot(5.7), floor = v.floor(W.x, W.z); f.ritual = true; f.ready = t > CHANGE;
    this.gloom = over(t, 0.2, 2.6);
    this.loyal.forEach((i, n) => {
      const p = f.players[i], side = [(n - (this.loyal.length - 1) / 2) * 2.3, (n - 1) * 2.3][T < 0 ? 0 : 1], blown = over(t, CHANGE + 0.02, CHANGE + 0.55), at = spot(10.2 - Math.abs(side) * 0.35 + blown * 2.4, side * (1 + blown * 0.25));
      this.put(p, at, toward(at, W)); if (p.st !== 'ghost' || t < CHANGE) this.pose(p, i, t < CHANGE ? 'beaten' : 'down');
      if (t >= CHANGE) p.poseT = (t - CHANGE) * 1.4 + 0.24;
    });
    if (T >= 0) {
      const p = f.players[T], lift = over(t, 1.5, CHANGE) * 1.5; p.st = 'up'; this.put(p, W, OUTWARD, { lift });
      this.pose(p, T, t < 0.35 ? '' : t < 1.5 ? 'gloat' : 'rise_dark'); p.hidden = t >= CHANGE;
    }
    if (t > 0.9 && t < CHANGE && Math.random() < dt * 40) { const a = Math.random() * 7, r = 2.5 + Math.random() * 2; v.drawIn(W.x + Math.cos(a) * r, floor + 0.2 + Math.random() * 3, W.z + Math.sin(a) * r, W.x, floor + 2.3, W.z, Math.random() < 0.5 ? 0x7a1fd1 : 0x1c0a26); }
    this.once('drone', 0.2, () => this.hear('dread')); this.once('laugh', 0.7, () => T >= 0 && this.hear('laugh'));
    this.once('change', CHANGE, () => {
      this.witch = M.witch(); this.witch.root.position.set(W.x, floor, W.z); this.witch.root.rotation.y = OUTWARD; v.scene.add(this.witch.root); this.born = this.t;
      v.ring(W.x, W.z, 15, 0xb45cff, 0.9); v.ring(W.x, W.z, 9, 0xff5cf0, 0.6); v.burst(W.x, floor + 2.4, W.z, 0x9a3cff, 60, 13, 0.18); v.pillar(W.x, W.z, 2.4, 13, 0xb45cff, 0.9); v.onShake?.(0.9); v.bolt = 1.6; this.hear('witch');
      this.shades = [[-6.4, 1.5], [6.2, 0.6], [-4.4, -3.5], [4.8, -3.2], [-8.2, 5], [8, 4.4]].map(([side, out], n) => { const o = M.enemy('s'), at = spot(6.5 + out, side); o.at = at; o.yaw0 = toward(at, spot(13)); o.root.position.set(at.x, v.floor(at.x, at.z), at.z); v.scene.add(o.root); o.wait = 0.5 + n * 0.22; return o; });
      this.bats = Array.from({ length: 16 }, (_, n) => { const o = bat(); o.at = n; v.scene.add(o); return o; });
    });
    if (this.witch) {
      const a = this.t - this.born, grow = soft(a / 1.5); this.witch.root.scale.setScalar(0.45 + grow * 1.95 + Math.sin(Math.min(1, a / 0.5) * Math.PI) * 0.2); poseWitch(this.witch, a, t, soft((a - 0.5) / 1.1));
      if (Math.random() < dt * 14) { const g = Math.random() * 7; v.rise1(W.x + Math.cos(g) * 1.6, floor + 0.3, W.z + Math.sin(g) * 1.6, Math.random() < 0.6 ? 0x7a1fd1 : 0xff5cf0); }
      for (const o of this.shades) { const k = soft((a - o.wait) / 1.2); v.poseEnemy(o, { ...o.at, yaw: o.yaw0 }, dt, t); o.root.position.y -= (1 - k) * 2.6; o.mat.opacity = 0.9 * k; o.eye.opacity = k; o.armL.rotation.x = o.armR.rotation.x = 0.9 + Math.sin(t * 2 + o.wait * 9) * 0.3; }
      this.bats.forEach((o, n) => { const g = t * (0.9 + (n % 4) * 0.16) + n * 2.4, r = 3.4 + (n % 5) * 0.85, y = floor + 3.4 + (n % 6) * 0.75 + Math.sin(t * 1.7 + n) * 0.5; o.position.set(W.x + Math.cos(g) * r, y, W.z + Math.sin(g) * r); o.rotation.set(0, -g, Math.sin(t + n) * 0.3); o.children[0].rotation.z = Math.sin(t * 15 + n * 2) * 0.9; o.children[1].rotation.z = -o.children[0].rotation.z; o.scale.setScalar(soft(a / 0.8)); });
    }
    for (const [i, s] of [4.4, 6.1, 8.3, 11.5, 15.2, 19].entries()) this.once('bolt' + i, s, () => { v.bolt = 1.1; this.hear('thunder'); });
    this.focus = { ...spot(8), y: v.floor(spot(8).x, spot(8).z) };
    const push = over(t, 0, CHANGE), pull = over(t, CHANGE, CHANGE + 1.9), drift = Math.max(0, t - CHANGE), sway = Math.sin(drift * 0.24) * 1.1;
    this.shot(this.at(lerp(14.6, 11.9, push) + pull * 3.9, lerp(2.3, 0.7, push) + pull * 0.9 + sway * pull, lerp(1.9, 1.15, push) - pull * 0.5), this.at(5.7, 0, lerp(1.4, 2.1, push) + pull * 1.35), 45 + pull * 3);
  }
}

let wing;
export function bat() {
  wing ||= (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.12, 0.34, 0.02, -0.16, 0, 0, 0.12, 0.34, 0.02, -0.16, 0.3, 0, 0.12, 0, 0, 0.12, 0.34, 0.02, -0.16, 0.62, 0, 0.06, 0.3, 0, 0.12], 3)); return { g, m: new THREE.MeshBasicMaterial({ color: 0x07040b, side: THREE.DoubleSide, fog: false }) }; })();
  const o = new THREE.Group(), r = new THREE.Mesh(wing.g, wing.m), l = new THREE.Group(), lm = new THREE.Mesh(wing.g, wing.m); lm.scale.x = -1; l.add(lm); o.add(r, l); return o;
}
