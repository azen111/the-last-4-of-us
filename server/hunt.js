// PROTOTYPE - NOT FOR PRODUCTION
// The Witch Hunt. After the vote the traitor becomes the witch, played by that same person, and throws the
// heroes across the island. A storm closes in. The portal opens late, its safe light goes out, and two heroes must
// stand in it long enough to be pulled through while she tries to stop them. Mixed into Match.
import { tune, WITCH } from '../config.js';
import { STEP, collide, height, ward } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const r2 = (n) => Math.round(n * 100) / 100;

export const Hunt = {
  startChange(verdict) {
    this.phase = 'change'; this.verdict = verdict;
    this.changeEnds = this.t + tune.change_len;
    this.emit('doom', this.traitor, this.left, verdict);
  },
  startHunt() {
    this.phase = 'hunt';
    this.huntEnds = this.t + tune.hunt_len;
    const w = this.players[this.traitor], a = this.rand() * Math.PI * 2, stand = (p, ang, d) => {
      p.x = Math.cos(ang) * d; p.z = Math.sin(ang) * d; collide(p, 0.6, this.world);
      p.y = height(p.x, p.z); p.vy = p.kx = p.kz = 0; p.ground = true; p.yaw = Math.atan2(p.x, p.z);
    };
    const run = (this.runners = this.players.filter((p) => p !== w && p.i !== this.left));
    this.hunt = { w, open: false, need: Math.min(tune.hunt_need, run.length - 1), poise: 0, full: WITCH.poise * (run.length < 3 ? WITCH.alone : 1), stun: this.verdict === 'caught' ? WITCH.dazed.caught : WITCH.dazed.other, immune: 0, claw: null, storm: WITCH.storm.from, shut: 0, bolt: 0, last: null, speed: WITCH.speed[this.verdict] };
    this.hunt.poise = this.hunt.full;
    run.forEach((p, n) => { stand(p, a + (n - (run.length - 1) / 2) * 0.17, tune.hunt_from); p.st = 'up'; p.hp = p.max * Math.max(0.75, p.hp / p.max); }); // the portal's light brings the dead back for one last run
    if (this.left >= 0 && this.left !== this.traitor) { const p = this.players[this.left]; stand(p, a + 0.8, 24); p.st = 'ghost'; p.hp = 0; }
    stand(w, a, 22); w.yaw += Math.PI; w.st = 'up'; w.hp = w.fake = w.max;
    for (const p of this.players) { p.atkCd = p.spCd = p.cast = p.rise = p.hide = p.shield = p.root = p.slip = p.fear = 0; p.act = null; p.prog = 0; p.inp = { mx: 0, mz: 0, yaw: p.yaw, b: 0 }; p.ai = {}; }
    w.cd = { snare: 9, shades: 6, blink: 5, seal: tune.hunt_len - tune.hunt_open + 4 }; w.spCd = 5;
    this.emit('hunt', this.traitor, this.hunt.need, r2(this.hunt.stun));
  },
  tickHunt() {
    const h = this.hunt, w = h.w;
    for (const p of this.players) { p.budget = Math.min(10, p.budget + 1); p.root = Math.max(0, (p.root || 0) - STEP); p.fear = Math.max(0, (p.fear || 0) - STEP); }
    this.botsAct();
    for (const p of this.runners) this.tickPlayer(p);
    this.tickWitch(w, h);
    this.tickEnemies(); this.tickShots(); this.tickLobs(); this.tickMagic();
    const left = this.huntEnds - this.t, O = WITCH.storm, B = WITCH.bolts;
    if (!h.open && left <= tune.hunt_open) { h.open = true; this.emit('gateopen'); }
    h.storm = h.open ? O.end + (O.open - O.end) * Math.max(0, left / tune.hunt_open) : O.open + (O.from - O.open) * Math.min(1, (left - tune.hunt_open) / (tune.hunt_len - tune.hunt_open));
    h.shut = Math.max(0, h.shut - STEP);
    for (const p of this.runners) {
      if (p.st !== 'up') { p.slip = 0; continue; }
      if (Math.hypot(p.x, p.z) > h.storm && (p.wet = (p.wet || 0) + STEP) >= 0.5) { p.wet = 0; this.hurt(p, O.dmg * 0.5, { x: p.x * 2, z: p.z * 2 }); if (p.st !== 'up') continue; }
      if (!h.open || Math.hypot(p.x, p.z) > 4.6) { p.slip = Math.max(0, (p.slip || 0) - STEP * 2); continue; }
      if (h.shut > 0) continue;
      if ((p.slip = (p.slip || 0) + STEP) >= WITCH.hold) { p.st = 'safe'; p.act = null; p.shield = 0; this.emit('through', p.i); }
    }
    if (h.open && (h.bolt -= STEP) <= 0) {
      const a = this.rand() * 6.28, d = 6 + this.rand() * (B.reach - 6), x = Math.cos(a) * d, z = Math.sin(a) * d; h.bolt = B.every * (0.6 + this.rand() * 0.8);
      this.blows.push({ t: B.windup, x, z, r: B.r, dmg: B.dmg / Math.sqrt(this.lv.dmg) }); this.emit('bolt', r2(x), r2(z), B.r, B.windup);
    }
    const alive = this.runners.filter((p) => p.st === 'up');
    if (!h.last && alive.length === 1 && this.runners.filter((p) => p.st === 'safe').length < h.need) { h.last = alive[0]; this.emit('last', h.last.i); }
    if (h.last && alive.length > 1) h.last = null; // somebody was lifted up again
    if (h.last) h.last.spCd -= STEP * (WITCH.last.quick - 1);
    if (left > 0 && this.runners.some((p) => p.st === 'up')) return;
    const n = this.runners.filter((p) => p.st === 'safe').length;
    this.finish(n >= h.need ? 'heroes' : 'darkness', n >= h.need ? 'escaped' : 'hunted');
  },
  isWitch(p) { return !!this.hunt && p === this.hunt.w; },

  // ---- The witch's own moves ---------------------------------------------------------------------------
  tickWitch(w, h) {
    const fast = STEP * (h.open ? WITCH.rage.quick : 1); w.atkCd -= fast; w.spCd -= fast; h.immune -= STEP;
    for (const k in w.cd) w.cd[k] = Math.max(0, w.cd[k] - (k === 'seal' ? STEP : fast));
    if (h.stun > 0) { h.stun -= STEP; h.claw = null; return; }
    if (h.poise < h.full) h.poise = Math.min(h.full, h.poise + WITCH.mend * STEP);
    const c = h.claw, up = this.runners.filter((p) => p.st === 'up');
    if (c) {
      if ((c.t -= STEP) > 0) return;
      h.claw = null;
      for (const p of up) if (dist(w, p) < WITCH.claw.reach && Math.abs(angDiff(yawTo(w, p), c.yaw)) < WITCH.claw.arc) {
        const d = dist(w, p) || 1, safe = p.rise > 0;
        this.hurt(p, WITCH.claw.dmg * Math.sqrt(this.lv.dmg), w);
        if (p.st === 'down') { h.stun = WITCH.gloat; this.emit('gloat', w.i, WITCH.gloat); }
        if (!safe && p.shield <= 0) { p.slip = 0; p.fear = WITCH.fear.len; p.kx += ((p.x - w.x) / d) * WITCH.claw.push; p.kz += ((p.z - w.z) / d) * WITCH.claw.push; }
      }
      return;
    }
    const b = w.inp.b, aim = (range, cone) => up.filter((p) => dist(w, p) < range && Math.abs(angDiff(yawTo(w, p), w.yaw)) < cone).sort((x, y) => Math.abs(angDiff(yawTo(w, x), w.yaw)) - Math.abs(angDiff(yawTo(w, y), w.yaw)))[0];
    if ((b & 2) && w.atkCd <= 0) {
      const t = aim(WITCH.claw.reach + 1.5, 1.1);
      w.atkCd = WITCH.claw.cd; h.claw = { t: WITCH.claw.windup, yaw: t ? yawTo(w, t) : w.yaw };
      this.emit('claw', w.i, r2(h.claw.yaw), WITCH.claw.windup);
    } else if ((b & 4) && w.spCd <= 0) {
      const H = WITCH.hex, t = aim(H.range, 0.5), o = t ? { x: t.x, z: t.z } : { x: w.x - Math.sin(w.yaw) * 14, z: w.z - Math.cos(w.yaw) * 14 };
      w.spCd = H.cd;
      this.blows.push({ t: H.windup, x: o.x, z: o.z, r: H.r, dmg: H.dmg / Math.sqrt(this.lv.dmg) });
      this.emit('hex', w.i, r2(o.x), r2(o.z), H.r, H.windup);
    }
  },
  witchPower(w, name) {
    const h = this.hunt, k = WITCH[name];
    if (name === 'seal' && !h.open) return false;
    if (h.stun > 0 || w.cd[name] === undefined || w.cd[name] > 0) return false;
    w.cd[name] = k.cd;
    if (name === 'snare') {
      this.emit('snare', r2(w.x), r2(w.z), k.radius, k.len);
      for (const p of this.runners) if (p.st === 'up' && p.shield <= 0 && dist(w, p) < k.radius) p.root = k.len;
    }
    if (name === 'seal') { h.shut = k.len; this.emit('seal', k.len); }
    if (name === 'shades') for (let i = 0; i < k.count; i++) { const a = this.rand() * 6.28; this.addEnemy('shade', w.x + Math.cos(a) * 5, w.z + Math.sin(a) * 5); }
    if (name === 'blink') {
      w.kx = (-Math.sin(w.yaw) * k.len * 0.18) / STEP; w.kz = (-Math.cos(w.yaw) * k.len * 0.18) / STEP;
      this.emit('blink', w.i, r2(w.yaw), k.len);
    }
    return true;
  },
  // She cannot be killed. Enough hits in a row stagger her, and then she shrugs them off for a while.
  hitWitch(by, dmg) {
    const h = this.hunt; if (by === h.w) return;
    this.emit('whit', Math.round(dmg));
    if (h.stun > 0 || h.immune > 0) return;
    if ((h.poise -= dmg) > 0) return;
    h.poise = h.full; h.stun = WITCH.stagger; h.immune = WITCH.stagger + WITCH.immune; h.claw = null; if (h.shut > 0) { h.shut = 0; this.emit('unseal'); }
    by.stat.kills++;
    this.emit('stagger', by.i, WITCH.stagger);
  },
  wardOff(p) { if (this.isWitch(p) && !this.hunt.open) ward(p); }, // the light goes out when the portal opens
};
