// PROTOTYPE - NOT FOR PRODUCTION
// The Witch Hunt: a duel. It only comes when the vote let the traitor stay. The traitor becomes the witch, played by
// that same person, and seals the portal with her own life: the heroes must bring her down to get through.
// Every blow of hers can be seen coming and rolled through, and nothing cancels a blow she has begun. Mixed into Match.
import { HEROES, LEVELS, tune, WITCH } from '../config.js';
import { STEP, collide, height, wings, legs, flyBody, sealed } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const r2 = (n) => Math.round(n * 100) / 100;
// What a hero deals in a second of fighting. Her health is measured in it, so no team is a bad team
export const might = (cls) => { const { attack: a, special: s } = HEROES[cls]; return ((a.smash ? (a.dmg * (a.smash.every - 1) + a.smash.dmg) / a.smash.every : a.dmg) / a.cd + (s.dmg || 0) / s.cd) * WITCH.worth[cls]; };

export const Hunt = {
  startChange(verdict) {
    this.phase = 'change'; this.verdict = verdict;
    this.changeEnds = this.t + tune.change_len;
    this.emit('doom', this.traitor, this.left, verdict);
  },
  startHunt() {
    this.phase = 'hunt'; this.lv = LEVELS.normal; // the duel is the same on every difficulty
    this.huntEnds = this.t + tune.hunt_len;
    const w = this.players[this.traitor], a = this.rand() * Math.PI * 2, stand = (p, ang, d) => {
      p.x = Math.cos(ang) * d; p.z = Math.sin(ang) * d; collide(p, 0.6, this.world);
      p.y = height(p.x, p.z); p.vy = p.kx = p.kz = 0; p.ground = true; p.yaw = Math.atan2(p.x, p.z);
    };
    const run = (this.runners = this.players.filter((p) => p !== w && p.i !== this.left)), pair = run.length < 3, team = run.reduce((n, p) => n + might(p.cls), 0);
    this.hunt = { w, wrath: pair ? WITCH.wrath.two : WITCH.wrath.three, open: false, rage: false, fell: 0, hp: 0, max: team * (pair ? WITCH.life.two : WITCH.life.three), full: team * WITCH.poise, poise: 0, stun: WITCH.dazed, crit: false, immune: 0, claw: null, swipe: 0, swungAt: -9, nova: null, traps: [], woke: false, storm: WITCH.storm.from, bolt: 2, last: null };
    const h = this.hunt; h.hp = h.max; h.poise = h.full;
    run.forEach((p, n) => { stand(p, a + (n - (run.length - 1) / 2) * 0.24, tune.hunt_from); p.st = 'up'; p.hp = p.max; p.flask = WITCH.flask.count; Object.assign(p, legs()); }); // the portal's light brings the dead back for one last fight
    if (this.left >= 0) { const p = this.players[this.left]; stand(p, a + 0.8, 30); p.st = 'ghost'; p.hp = 0; }
    stand(w, a, 12.5); w.yaw += Math.PI; w.st = 'up'; w.hp = w.fake = w.max;
    for (const p of this.players) { p.atkCd = p.spCd = p.cast = p.rise = p.hide = p.shield = p.root = p.fear = p.safeT = 0; p.act = null; p.prog = 0; p.inp = { mx: 0, mz: 0, yaw: p.yaw, b: 0 }; p.ai = {}; }
    Object.assign(w, wings()); w.cd = { snare: 9, shades: 14, blink: 4, nova: 11 }; w.spCd = 3; w.want = 0;
    this.emit('hunt', this.traitor, run.length, WITCH.dazed);
  },
  tickHunt() {
    const h = this.hunt, w = h.w;
    for (const p of this.players) { p.budget = Math.min(10, p.budget + 1); p.root = Math.max(0, (p.root || 0) - STEP); p.fear = Math.max(0, (p.fear || 0) - STEP); p.safeT = Math.max(0, (p.safeT || 0) - STEP); }
    if (h.fell > 0) { // she is dying: the portal bursts open and nothing can hurt anyone now
      if ((h.fell -= STEP) <= 0) this.finish('heroes', 'slain');
      return;
    }
    this.botsAct();
    for (const p of this.runners) { this.tickPlayer(p); if (h.fell > 0) return; }
    this.tickWitch(w, h);
    this.tickEnemies(); this.tickShots(); this.tickLobs(); this.tickMagic(); this.tickTraps(h);
    if (h.fell > 0) return;
    const left = this.huntEnds - this.t, O = WITCH.storm, B = WITCH.bolts;
    const ring = left < O.late ? O.last : h.rage ? O.rage : O.from; h.storm += Math.max(-O.speed * STEP, Math.min(O.speed * STEP, ring - h.storm));
    for (const p of this.runners) if (p.st === 'up' && Math.hypot(p.x, p.z) > h.storm && (p.wet = (p.wet || 0) + STEP) >= 0.5) { p.wet = 0; this.hurt(p, O.dmg * 0.5, { x: p.x * 2, z: p.z * 2 }, true); }
    if (h.rage && (h.bolt -= STEP) <= 0) {
      const a = this.rand() * 6.28, d = this.rand() * B.reach, x = Math.cos(a) * d, z = Math.sin(a) * d; h.bolt = B.every * (0.6 + this.rand() * 0.8);
      this.curse(B.windup, x, z, B.r, B.dmg); this.emit('bolt', r2(x), r2(z), B.r, B.windup);
    }
    const alive = this.runners.filter((p) => p.st === 'up');
    if (!h.last && alive.length === 1) { h.last = alive[0]; this.emit('last', h.last.i); }
    if (h.last && alive.length > 1) h.last = null; // somebody was lifted up again
    if (h.last) h.last.spCd -= STEP * (WITCH.last.quick - 1);
    if (left <= 0 || !alive.length) this.finish('darkness', left <= 0 ? 'toolate' : 'hunted');
  },
  isWitch(p) { return !!this.hunt && p === this.hunt.w; },
  // A blow on the ground after `t` seconds
  curse(t, x, z, r, dmg) { this.blows.push({ t, x, z, r, dmg: (dmg * this.hunt.wrath) / this.lv.dmg }); },

  // ---- The witch's own moves ---------------------------------------------------------------------------
  fly(w, m) {
    const up = w.ground;
    flyBody(w, m, this.speedOf(w), this.world, WITCH.fly); sealed(w);
    if (up && !w.ground) this.emit('soar', w.i);
    if (!up && w.ground) this.dive(w);
  },
  dive(w) {
    const D = WITCH.dive; this.emit('dive', r2(w.x), r2(w.z), D.r);
    if (this.hunt.fell <= 0) for (const p of this.runners) if (p.st === 'up' && dist(w, p) < D.r) this.strike(w, p, D.dmg, D.push);
  },
  strike(w, p, dmg, push) { // a blow from her own body, claw or dive: it knocks a hero away
    if (!this.hurt(p, dmg * this.hunt.wrath, w)) return;
    const d = dist(w, p) || 1; p.fear = WITCH.fear.len; p.kx += ((p.x - w.x) / d) * push; p.kz += ((p.z - w.z) / d) * push;
    if (p.st === 'down') this.emit('gloat', w.i, 1.6); // only a laugh: it no longer stops her
  },
  tickWitch(w, h) {
    const fast = STEP * (h.rage ? WITCH.rage.quick : 1); w.atkCd -= fast; w.spCd -= fast; h.immune -= STEP;
    for (const k in w.cd) w.cd[k] = Math.max(0, w.cd[k] - fast);
    w.hexed = w.inp.b & 4 ? 0.8 : Math.max(0, (w.hexed || 0) - STEP);
    w.want = w.inp.b & 2 ? 0.4 : Math.max(0, w.want - STEP); // a click a moment too early still counts
    if (h.stun > 0) {
      h.stun -= STEP; w.fx = w.fz = w.dash = w.run = 0; if (!w.ground) flyBody(w, { mx: 0, mz: 0, yaw: w.yaw }, 0, this.world, WITCH.fly);
      if (h.stun <= 0) { h.crit = false; if (!h.woke) { h.woke = true; this.emit('scream', w.i); } }
      return;
    }
    const c = h.claw, up = this.runners.filter((p) => p.st === 'up'), C = WITCH.claw;
    if (c) {
      if ((c.t -= STEP) > 0) return;
      h.claw = null;
      for (const p of up) if (dist(w, p) < C.reach && Math.abs(angDiff(yawTo(w, p), c.yaw)) < C.arc) this.strike(w, p, C.dmg * (c.n === 2 ? C.both : 1), C.push * (c.n === 2 ? 1.5 : 1));
    } else if (h.nova) { if ((h.nova.left -= STEP) <= 0) h.nova = null; }
    if (h.claw || h.nova) return;
    if (h.poise <= 0) return this.stagger(h); // it had to wait for the blow she had begun
    h.poise = Math.min(h.full, h.poise + h.full * WITCH.mend * STEP);
    if (!h.rage && h.hp < h.max * WITCH.rage.below) return this.enrage(w, h);
    if (h.next) { const n = h.next; h.next = null; if (this.t < n.until && this.witchPower(w, n.name) && h.nova) return; }
    const aim = (range, cone) => up.filter((p) => dist(w, p) < range && Math.abs(angDiff(yawTo(w, p), w.yaw)) < cone).sort((x, y) => Math.abs(angDiff(yawTo(w, x), w.yaw)) - Math.abs(angDiff(yawTo(w, y), w.yaw)))[0];
    if (w.want > 0 && w.atkCd <= 0) {
      const t = aim(C.reach + C.lunge, 1.3), far = t ? Math.min(C.lunge, dist(w, t) - 2.2) : 0, n = this.t - h.swungAt > C.forget ? 0 : (h.swipe + 1) % 3;
      w.want = 0; h.swipe = n; h.swungAt = this.t; w.atkCd = n === 2 ? C.rest : C.cd; // right hand, left hand, then both, and then she must breathe
      h.claw = { t: n === 2 ? C.slow : C.windup, yaw: t ? yawTo(w, t) : w.yaw, n };
      if (far > 0.4) { w.dash = h.claw.t; w.dx = (-Math.sin(h.claw.yaw) * far) / w.dash; w.dz = (-Math.cos(h.claw.yaw) * far) / w.dash; }
      this.emit('claw', w.i, r2(h.claw.yaw), h.claw.t, n);
    } else if (w.hexed > 0 && w.spCd <= 0) {
      w.hexed = 0;
      const H = WITCH.hex, t = aim(H.range, 0.5), o = t ? { x: t.x, z: t.z } : { x: w.x - Math.sin(w.yaw) * 14, z: w.z - Math.cos(w.yaw) * 14 };
      w.spCd = H.cd; this.curse(H.windup, o.x, o.z, H.r, H.dmg);
      this.emit('hex', w.i, r2(o.x), r2(o.z), H.r, H.windup);
    }
  },
  enrage(w, h) { // half her health is gone: she throws everyone back, and now the lightning comes
    h.rage = true; h.stun = WITCH.rage.scream; h.immune = WITCH.rage.scream + WITCH.immune; h.poise = h.full; w.cd.nova = Math.min(w.cd.nova, 3);
    this.emit('fury', w.i);
    for (const p of this.runners) { const d = dist(p, w) || 1; if (p.st === 'up' && d < WITCH.rage.push) { p.kx += ((p.x - w.x) / d) * 17; p.kz += ((p.z - w.z) / d) * 17; } }
  },
  witchPower(w, name) {
    const h = this.hunt, k = WITCH[name];
    if ((h.claw || h.nova) && !(h.stun > 0) && !(h.fell > 0) && w.cd[name] <= 0) { h.next = { name, until: this.t + 1.5 }; return true; } // pressed during a blow: it comes straight after
    if (h.stun > 0 || h.fell > 0 || w.cd[name] === undefined || w.cd[name] > 0) return false;
    if (name === 'shades' && this.enemies.length >= k.most) return false;
    w.cd[name] = k.cd;
    if (name === 'snare') { h.traps.push({ t: k.windup, x: w.x, z: w.z }); this.emit('trap', r2(w.x), r2(w.z), k.radius, k.windup); }
    if (name === 'nova') { h.nova = { left: k.windup }; w.fx = w.fz = w.dash = w.run = 0; this.curse(k.windup, w.x, w.z, k.r, k.dmg); this.emit('nova', w.i, k.r, k.windup); }
    if (name === 'shades') for (let i = 0; i < k.count; i++) { const a = this.rand() * 6.28; this.addEnemy('shade', w.x + Math.cos(a) * 5, w.z + Math.sin(a) * 5); }
    if (name === 'blink') {
      w.dash = k.time; w.dx = (-Math.sin(w.yaw) * k.len) / k.time; w.dz = (-Math.cos(w.yaw) * k.len) / k.time;
      this.emit('blink', w.i, r2(w.yaw), k.len);
    }
    return true;
  },
  tickTraps(h) {
    const k = WITCH.snare;
    for (const o of [...h.traps]) {
      if ((o.t -= STEP) > 0) continue;
      h.traps.splice(h.traps.indexOf(o), 1);
      const hit = this.runners.filter((p) => p.st === 'up' && p.shield <= 0 && p.safeT <= 0 && dist(o, p) < k.radius); for (const p of hit) p.root = k.len;
      this.emit('snare', r2(o.x), r2(o.z), k.radius, k.len, hit.map((p) => p.i));
    }
  },
  hitWitch(by, dmg) {
    const h = this.hunt; if (by === h.w || h.fell > 0) return;
    const crit = h.stun > 0 && h.crit, n = dmg * (crit ? WITCH.crit : 1);
    h.hp -= n; by.stat.harm = (by.stat.harm || 0) + n;
    this.emit('whit', Math.round(n), by.i, crit ? 1 : 0);
    if (h.hp <= 0) return this.witchFalls(by, h);
    if (h.stun > 0 || h.immune > 0) return;
    h.poise -= dmg; h.by = by;
  },
  stagger(h) {
    h.poise = h.full; h.stun = WITCH.stagger; h.crit = true; h.immune = WITCH.stagger + WITCH.immune;
    this.emit('stagger', h.by.i, WITCH.stagger);
  },
  witchFalls(by, h) {
    h.hp = 0; h.fell = WITCH.fall; h.open = true; h.stun = 0; h.claw = h.nova = null; h.traps = []; this.blows = []; this.shots = []; this.lobs = [];
    by.stat.kills++; this.emit('witchdead', this.traitor, by.i);
    for (const e of this.enemies) this.emit('die', e.id, r2(e.x), r2(e.z), e.k);
    this.enemies = [];
    for (const p of this.runners) if (p.st === 'down') { p.st = 'up'; p.hp = p.max * 0.3; } // whoever still breathes is carried through
    this.saved = this.runners.filter((p) => p.st === 'up').map((p) => p.i);
  },
};
