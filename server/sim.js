// One match. Pure rules on a fixed 30 Hz step: no network, no timers, no clock. index.js runs it
// for real players; the tests run it as fast as the computer can.
import { HEROES, ENEMIES, LEVELS, WITCH, tune } from '../config.js';
import { STEP, WALK_R, buildWorld, stepBody, duelBody, collide, blocked, height } from '../shared/world.js';
import { botThink, botVote, botHunt } from './bots.js';
import { Secrets } from './secrets.js';
import { Hunt } from './hunt.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z));
const r2 = (n) => Math.round(n * 100) / 100;
export const B = { JUMP: 1, ATTACK: 2, SPECIAL: 4, INTERACT: 8 };

const HUSH = { crystal: 'search', kneel: 'search', scratch: 'search', leave: 'rune' }; // what the others see somebody doing

export class Match {
  constructor({ seed, players, rand = Math.random, level = 'normal' }) {
    this.level = Object.hasOwn(LEVELS, level) ? level : 'normal';
    this.lv = LEVELS[this.level];
    this.rand = rand;
    this.seed = seed;
    this.world = buildWorld(seed);
    this.t = 0; this.clock = 0; // clock never stops; t, the match's own time, waits during The Offer
    this.phase = 'play';
    this.events = []; // { to?: player index, e: [...] }
    this.traitor = -1;
    this.runes = 0;
    this.repair = 0;
    this.darkUntil = 0;
    this.nextId = 1;
    this.enemies = [];
    this.shots = []; this.lobs = []; this.blows = []; this.waves = [];
    this.traces = []; this.cleared = [];
    this.loose = []; // rune stones lying on the ground
    this.spawnCd = 3;
    this.crystals = [];
    this.result = null;
    this.votes = [null, null, null, null];
    this.boss = null; this.bossCame = false;
    this.portalAlertAt = -99;
    this.shrines = this.world.shrines.map((s) => ({ x: s.x, z: s.z, open: false, prog: 0, rune: false }));
    for (const i of this.pick(this.shrines.length, 2)) this.shrines[i].rune = true;
    this.woken = 2;
    this.players = players.map((p, i) => {
      const a = (i / players.length) * Math.PI * 2 + 0.6;
      const x = Math.cos(a) * 10.5, z = Math.sin(a) * 10.5, h = HEROES[p.cls];
      return {
        i, name: p.name, cls: p.cls, bot: !!p.bot, h,
        x, z, y: height(x, z), vy: 0, kx: 0, kz: 0, ground: true, yaw: Math.atan2(-x, -z), seq: 0,
        inp: { mx: 0, mz: 0, yaw: 0, b: 0 }, budget: 6,
        hp: h.hp, max: h.hp, st: 'up', bleed: 0, rev: 0, hurtAt: -99,
        atkCd: 0, spCd: 0, cast: 0, held: null, blow: 0, shield: 0, light: 0, hide: 0, rise: 0, carry: false, act: null, prog: 0, actKey: '',
        fake: h.hp, faking: false, crystals: 0, ritual: -1, cd: { summon: 0, dark: 0, curse: 0, fake: 0 }, curses: 0,
        stat: { kills: 0, runes: 0, revives: 0, mend: 0, down: 0, alone: 0 }, ai: {}, sus: [0, 0, 0, 0],
        task: null, tasks: [], quick: 1, letGo: false, root: 0,
      };
    });
  }

  pick(n, k) {
    const a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, k);
  }
  emit(...e) { this.events.push({ e }); }
  tell(to, ...e) { this.events.push({ to, e }); }
  isTraitor(p) { return p.i === this.traitor; }
  get dark() { return this.t < this.darkUntil; }
  // What everybody else may believe about a hero. The traitor's real health never leaves here.
  shownHp(p) { return p.st === 'up' && !p.faking ? Math.max(1, Math.round(this.isTraitor(p) ? p.fake : p.hp)) : 0; }
  shownSt(p) { return p.faking ? 'down' : p.st; }

  // ---- Input -------------------------------------------------------------------------------
  input(i, m) {
    const p = this.players[i];
    p.seq = m.seq;
    p.inp = m;
    if ((this.phase !== 'play' && this.phase !== 'hunt') || p.budget < 1) return; // budget stops a sped-up browser
    p.budget -= 1;
    p.yaw = m.yaw;
    if (p.st === 'down' || p.st === 'safe' || p.faking || p.rise > 0 || this.hunt?.fell > 0 || (this.isWitch(p) && (this.hunt.stun > 0 || this.hunt.knees > 0))) return;
    if (p.ritual >= 0 && (m.mx || m.mz)) this.stopRitual(p);
    const step = { mx: m.mx, mz: m.mz, yaw: m.yaw, jump: !!(m.b & B.JUMP) };
    if (this.isWitch(p)) { if (this.hunt.nova || p.act === 'devour') { step.mx = step.mz = 0; step.jump = false; } return this.fly(p, step); }
    if (this.hunt && p.st === 'up') {
      const was = p.rt; duelBody(p, step, this.speedOf(p), this.world, WITCH.roll, this.hunt.w);
      if (was <= 0 && p.rt > 0) { p.safeT = WITCH.roll.safe; p.act = null; p.prog = 0; this.emit('roll', p.i, r2(Math.atan2(-p.rx, -p.rz))); }
      return;
    }
    stepBody(p, step, this.speedOf(p), this.world, p.st === 'ghost');
  }
  speedOf(p) {
    if (p.st === 'ghost') return 9;
    if (this.isWitch(p)) return WITCH.speed * (this.hunt.rage ? WITCH.rage.speed : 1) * (this.hunt.reap ? WITCH.reap.slow : 1);
    if (p.root > 0) return 0;
    return p.h.speed * (p.carry ? tune.carry_slow : 1) * (p.shield > 0 ? 0.6 : 1) * (p.fear > 0 ? WITCH.fear.speed : 1) * (p.act === 'drink' ? WITCH.flask.slow : 1) * (this.hunt?.last === p ? WITCH.last.speed : 1);
  }

  // ---- The step ------------------------------------------------------------------------------
  tick() {
    this.clock += STEP;
    if (this.phase === 'offer') return this.tickOffer();
    this.t += STEP;
    if (this.phase === 'play') this.tickPlay();
    else if (this.phase === 'hunt') this.tickHunt();
    else if (this.phase === 'change') { if (this.t >= this.changeEnds) this.startHunt(); }
    else if (this.phase === 'rally') { if (this.t >= this.rallyEnds) this.openVote(); }
    else if (this.phase === 'vote') this.tickVote();
  }

  // Runes 3 and 4 wake part way through, so there is always a reason to leave the portal.
  wakeRunes() {
    if (this.woken >= 4 || this.t < (this.woken === 2 ? tune.rune3_at : tune.rune4_at)) return;
    const free = this.shrines.filter((s) => !s.rune && !s.prog), far = free.filter((s) => Math.hypot(s.x, s.z) > 60);
    const pool = this.woken === 3 && far.length ? far : free.length ? free : this.shrines;
    const s = pool[Math.floor(this.rand() * pool.length)];
    s.open = false; s.prog = 0; s.rune = true;
    this.woken++;
    this.emit('woke', this.woken);
  }

  tickPlay() {
    this.wakeRunes();
    if (this.traitor < 0 && this.t >= tune.traitor_at) { this.askAll(); return; }
    if (!this.bossCame && this.t >= tune.match_len - tune.boss_left) this.wakeBoss();
    for (const p of this.players) p.budget = Math.min(10, p.budget + 1);
    this.botsAct();
    for (const p of this.players) this.tickPlayer(p);
    this.tickEnemies();
    this.tickShots();
    this.tickLobs();
    this.tickMagic();
    this.tickTraces();
    this.tickErrands();
    this.spawn();
    this.checkEnd();
  }

  botsAct() { for (const p of this.players) if (p.bot && p.st !== 'ghost' && p.st !== 'safe') this.input(p.i, { seq: 0, ...(this.hunt ? botHunt(this, p) : botThink(this, p)) }); }

  turnTraitor(willing = []) { // with nobody willing, the darkness takes someone
    const alive = this.players.filter((p) => p.st === 'up');
    const pool = willing.length ? willing : alive.length ? alive : this.players.filter((p) => p.st === 'down');
    if (!pool.length) return;
    const p = pool[Math.floor(this.rand() * pool.length)];
    this.traitor = p.i;
    p.fake = p.st === 'up' ? p.hp : p.max * 0.5;
    p.hp = p.max;
    for (const k of ['summon', 'dark', 'curse', 'fake']) p.cd[k] = k === 'fake' ? 0 : 12;
    if (p.st === 'down') { p.st = 'up'; p.faking = true; } // was really down: nobody sees a change
    // Hidden far apart and away from the portal; only the traitor is ever told where.
    for (let i = 0; i < tune.crystals; i++) {
      const a = ((i + this.rand() * 0.6) / tune.crystals) * Math.PI * 2 + this.t, d = 38 + this.rand() * 48;
      const c = { x: Math.cos(a) * d, z: Math.sin(a) * d, got: false };
      collide(c, 1, this.world);
      this.crystals.push(c);
    }
    this.emit('turned');
    this.tell(p.i, 'youturned', willing.length ? 0 : 1);
  }

  tickPlayer(p) {
    const dt = STEP;
    p.atkCd -= dt; p.spCd -= dt; p.shield = Math.max(0, p.shield - dt); p.light = Math.max(0, p.light - dt);
    p.hide = Math.max(0, p.hide - dt); p.rise = Math.max(0, p.rise - dt);
    for (const k in p.cd) p.cd[k] = Math.max(0, p.cd[k] - dt);
    if (this.shownSt(p) === 'down') {
      p.act = null;
      if (!p.beingRevived) p.rev = Math.max(0, p.rev - dt * 0.5);
      p.beingRevived = false;
      p.bleed -= dt;
      if (p.bleed <= 0) {
        if (p.faking) this.riseFake(p, 0.3); // the act runs out just before it would give them away
        else { p.st = 'ghost'; this.emit('ghost', p.i); }
      }
      return;
    }
    if (p.st !== 'up') { p.act = null; return; }
    if (!this.hunt && this.t - p.hurtAt > tune.regen_delay) { // in the duel only a flask or a healer helps
      const heal = tune.regen_rate * this.lv.regen * dt;
      p.hp = Math.min(p.max, p.hp + heal);
      p.fake = Math.min(p.max, p.fake + heal);
    }
    if (p.ritual >= 0) {
      p.ritual += dt;
      if (Math.hypot(p.x, p.z) > 9) this.stopRitual(p);
      else if (p.ritual >= tune.ritual_time) return this.finish('darkness', 'destroyed');
      else return;
    }
    if (p.rise > 0) { p.act = null; return; }
    if (p.cast > 0 && (p.cast -= dt) <= 0) { p.cast = 0; this.special(p); }
    if (p.rt > 0) return; // rolling
    const b = p.inp.b;
    if (b & B.INTERACT) { if (!p.letGo) this.interact(p); } else { p.act = null; p.prog = 0; p.actKey = ''; p.letGo = false; }
    if (p.act) return;
    if (p.cast > 0) return;
    if ((b & B.SPECIAL) && p.spCd <= 0) { p.spCd = p.h.special.cd * p.quick; p.cast = p.h.special.wind; this.emit('cast', p.i); if (p.cls === 'brute') this.grab(p); return; }
    if ((b & B.ATTACK) && p.atkCd <= 0 && p.shield <= 0) this.attack(p);
  }

  // ---- Using things ----------------------------------------------------------------------------
  // The one thing E would do here, so the button's label and the action never disagree.
  context(p) {
    if (p.st !== 'up' || p.faking || p.ritual >= 0 || p.rise > 0) return null;
    if (this.isWitch(p)) { const q = !this.hunt.stun && !this.hunt.knees && this.prey(p); return q ? { k: 'devour', o: q } : null; }
    if (this.hunt?.knees > 0 && dist(p, this.hunt.w) < WITCH.knees.reach) return { k: 'finish', time: WITCH.knees.finish, key: 'k' };
    for (const q of this.players) if (q !== p && this.shownSt(q) === 'down' && dist(p, q) < 2.8) return { k: 'revive', o: q, time: this.hunt ? tune.hunt_revive : tune.revive_time, key: 'r' + q.i };
    if (this.hunt) return p.flask > 0 && !(this.hunt.fell > 0) && p.hp < p.max * 0.85 ? { k: 'drink', time: WITCH.flask.time, key: 'f' + p.flask } : null;
    if (this.isTraitor(p)) for (const c of this.crystals) if (!c.got && dist(p, c) < 2.8) return { k: 'crystal', o: c, time: tune.crystal_time, key: 'c' + c.x };
    for (const o of this.traces) if (o.t >= 0 && o.by !== p.i && dist(p, o) < 2.8) return { k: 'trace', o, time: tune.trace_time, key: 't' + o.id };
    if (Math.hypot(p.x, p.z) < 7.5) {
      if (p.carry) return { k: 'place', time: tune.place_time, key: 'p' };
      if (this.repair < this.runes * 25) return { k: 'mend', time: 0, key: 'm' };
    }
    if (!p.carry) for (const l of this.loose) if (dist(p, l) < 2.6) return { k: 'rune', o: l, time: 0.5, key: 'l' + l.id };
    if (p.carry) { const e = this.errandHere(p); if (e) return e; }
    for (const s of this.shrines) if (!s.open && dist(p, s) < 4) return { k: 'search', o: s, time: tune.search_time, key: 's' + s.x };
    return this.errandHere(p);
  }
  interact(p) {
    const c = this.context(p);
    if (!c) { p.act = null; p.prog = 0; p.actKey = ''; return; }
    if (p.actKey !== c.key) { p.prog = 0; p.actKey = c.key; }
    p.act = c.k;
    if (c.k === 'mend') {
      const add = Math.min(tune.mend_rate * this.lv.mend * STEP, this.runes * 25 - this.repair);
      this.repair += add; p.stat.mend += add;
      return;
    }
    if (c.k === 'finish') { p.prog = Math.min(1, this.hunt.kill / c.time); return this.finishing(p, this.hunt, STEP); } // together it goes faster
    if (c.k === 'search') { // shared, so two heroes search twice as fast
      c.o.prog += STEP; p.prog = c.o.prog / c.time;
      if (c.o.prog >= c.time) this.openShrine(p, c.o);
      return;
    }
    if (c.k === 'revive') {
      c.o.rev += STEP; c.o.beingRevived = true; p.prog = c.o.rev / c.time;
      if (c.o.rev >= c.time) this.revive(c.o, p);
      return;
    }
    p.prog += STEP / c.time;
    if (p.prog < 1) return;
    p.prog = 0; p.actKey = '';
    if (c.k === 'drink') { p.flask--; p.hp = Math.min(p.max, p.hp + p.max * WITCH.flask.heal); p.letGo = true; p.act = null; this.emit('drink', p.i, p.flask); }
    if (c.k === 'crystal') { c.o.got = true; p.crystals++; this.mark(c.o); this.tell(p.i, 'crystal', p.crystals); }
    if (c.k === 'trace') this.readTrace(p, c.o);
    if (c.k === 'leave' || c.k === 'kneel' || c.k === 'scratch') this.errandUse(p, c.k);
    if (c.k === 'rune') { p.carry = true; this.loose.splice(this.loose.indexOf(c.o), 1); this.emit('pickup', p.i); }
    if (c.k === 'place') { p.carry = false; this.runes++; p.stat.runes++; this.emit('placed', p.i, this.runes); }
  }
  revive(q, by) {
    by.stat.revives++;
    if (q.faking) this.riseFake(q, 0.5);
    else { q.st = 'up'; q.hp = q.max * 0.5; q.rev = 0; q.hurtAt = this.t; q.rise = tune.rise_time; }
    q.revivedAt = this.t;
    this.emit('revived', q.i, by.i);
  }
  openShrine(p, s) {
    s.open = true;
    if (s.rune) {
      s.rune = false;
      if (p.carry) this.drop(s.x + 2.2, s.z); else p.carry = true;
      this.emit('found', p.i);
    } else {
      for (const q of this.players) if (q.st === 'up' && dist(q, s) < 9) {
        q.hp = Math.min(q.max, q.hp + q.max * tune.shrine_heal);
        q.fake = Math.min(q.max, q.fake + q.max * tune.shrine_heal);
      }
      this.emit('empty', p.i);
    }
    this.raise(s.x, s.z, this.lv.dig, 7); // what was buried there wakes up
  }
  drop(x, z) { const l = { id: this.nextId++, x, z }; collide(l, 0.6, this.world); this.loose.push(l); }

  // ---- Fighting ----------------------------------------------------------------------------------
  foes() { return this.hunt ? [...this.enemies, this.hunt.w] : this.enemies; }
  aimAt(p, range, cone) { // forgiving aim, so a thumb on glass can fight too
    let best = null, score = cone;
    for (const e of this.foes()) {
      const d = dist(p, e); if (d > range) continue;
      const a = Math.abs(angDiff(yawTo(p, e), p.yaw)) + (d / range) * 0.12;
      if (a < score) { score = a; best = e; }
    }
    return best;
  }
  aim(p, range, cone) { const e = this.aimAt(p, range, cone); return e ? yawTo(p, e) : p.yaw; }
  attack(p) {
    const a = p.h.attack;
    p.atkCd = a.cd;
    if (a.type === 'melee') {
      const yaw = this.aim(p, a.reach + 1.5, 1);
      if (a.smash) { // left, right, then both fists
        const n = (p.blow = this.t - (p.blowAt ?? -9) < a.cd + 0.7 ? (p.blow + 1) % a.smash.every : 0); p.blowAt = this.t;
        this.emit('atk', p.i, r2(yaw), n);
        if (n === a.smash.every - 1) { this.pound(p, { x: p.x - Math.sin(yaw) * a.smash.ahead, z: p.z - Math.cos(yaw) * a.smash.ahead }, a.smash); return; }
      } else this.emit('atk', p.i, r2(yaw));
      for (const e of [...this.enemies]) {
        if (dist(p, e) < a.reach + ENEMIES[e.k].r && Math.abs(angDiff(yawTo(p, e), yaw)) < a.arc) this.hitEnemy(p, e, a.dmg, a.push);
      }
      this.shove(p, (q) => dist(p, q) < a.reach + 0.6 && Math.abs(angDiff(yawTo(p, q), yaw)) < a.arc, a.dmg);
    } else {
      const yaw = this.aim(p, a.range, 0.26);
      this.emit('atk', p.i, r2(yaw));
      this.shoot(p, yaw, a, a.kind, false);
    }
  }
  special(p) {
    const s = p.h.special;
    if (p.cls === 'knight') { p.shield = s.len; this.emit('shield', p.i, s.len); }
    if (p.cls === 'warrior') {
      this.emit('spin', p.i);
      for (const e of [...this.enemies]) if (dist(p, e) < s.radius + (e.k === 'boss' ? ENEMIES.boss.r : 0)) this.hitEnemy(p, e, s.dmg, s.push);
      this.shove(p, (q) => dist(p, q) < s.radius, s.dmg);
    }
    if (p.cls === 'brute') {
      const e = this.aimAt(p, s.range, 0.5), yaw = e ? yawTo(p, e) : p.yaw, d = e ? Math.max(1.5, dist(p, e) - (e.k === 'boss' ? 1 : 0)) : s.throw, held = p.held;
      const o = { p, held, x: p.x - Math.sin(yaw) * d, z: p.z - Math.cos(yaw) * d, t: 0.22 + d / s.speed };
      p.held = null; this.lobs.push(o);
      this.emit('throw', p.i, r2(yaw), held ? held.id : 0, r2(o.x), r2(o.z), r2(o.t));
    }
    if (p.cls === 'archer') {
      const yaw = this.aim(p, s.range, 0.2);
      this.emit('loose', p.i, r2(yaw));
      this.shoot(p, yaw, s, 'pierce', true);
    }
    if (p.cls === 'healer') {
      this.emit('heal', p.i, s.radius);
      for (const e of [...this.enemies]) if (dist(p, e) < s.radius) this.hitEnemy(p, e, s.dmg, 5);
      for (const q of this.players) {
        if (dist(p, q) > s.radius) continue;
        if (this.shownSt(q) === 'up') { q.hp = Math.min(q.max, q.hp + s.heal); q.fake = Math.min(q.max, q.fake + s.heal); }
        else if (this.shownSt(q) === 'down') { q.rev += tune.revive_time * 0.6; if (q.rev >= tune.revive_time) this.revive(q, p); }
      }
      this.shove(p, (q) => dist(p, q) < s.radius, s.dmg);
    }
    if (p.cls === 'assassin') { // the push carries them `len` metres, and the browser runs the same push
      const dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw);
      const inside = (e, wide) => { const a = (e.x - p.x) * dx + (e.z - p.z) * dz, b = Math.abs((e.x - p.x) * dz - (e.z - p.z) * dx); return a > -1 && a < s.len + 1.5 && b < wide; };
      this.emit('dash', p.i, r2(p.yaw), s.len);
      for (const e of [...this.enemies]) if (inside(e, s.width + ENEMIES[e.k].r - 0.5)) this.hitEnemy(p, e, s.dmg, 2);
      this.shove(p, (q) => inside(q, s.width), s.dmg);
      p.kx = (dx * s.len * 0.18) / STEP; p.kz = (dz * s.len * 0.18) / STEP;
      p.hide = s.hide;
    }
    if (p.cls === 'wizard') {
      const yaw = this.aim(p, s.throw + 6, 0.4);
      let d = s.throw;
      for (const e of this.foes()) if (dist(p, e) < s.throw + 4 && Math.abs(angDiff(yawTo(p, e), yaw)) < 0.1) { d = dist(p, e); break; }
      const o = { x: p.x - Math.sin(yaw) * d, z: p.z - Math.cos(yaw) * d };
      p.light = s.lightLen;
      this.emit('blast', p.i, r2(o.x), r2(o.z), s.radius);
      for (const e of [...this.enemies]) if (dist(o, e) < s.radius + (e.k === 'boss' ? 1 : 0)) this.hitEnemy(p, e, s.dmg, 6);
      this.shove(p, (q) => dist(o, q) < s.radius, s.dmg);
    }
  }
  // The Brute's hands: a held monster is out of the fight until it lands, or until the Brute falls
  grab(p) {
    let best = null, bd = p.h.special.grab;
    for (const e of this.enemies) { const d = dist(p, e); if (e.k !== 'boss' && d < bd) { bd = d; best = e; } }
    if (best) this.enemies.splice(this.enemies.indexOf(best), 1);
    p.held = best; this.emit('grab', p.i, best ? best.id : 0);
  }
  letGo(p) {
    if (p.held) { const e = p.held; p.held = null; e.x = p.x - Math.sin(p.yaw); e.z = p.z - Math.cos(p.yaw); e.wind = e.kx = e.kz = 0; e.stun = 1; collide(e, 0.5, this.world); this.enemies.push(e); }
    this.emit('letgo', p.i);
  }
  tickLobs() {
    for (const o of [...this.lobs]) {
      if ((o.t -= STEP) > 0) continue;
      this.lobs.splice(this.lobs.indexOf(o), 1);
      const s = o.p.h.special;
      this.emit('land', r2(o.x), r2(o.z), s.radius, o.held ? 0 : 1);
      if (o.held) { o.p.stat.kills++; this.emit('die', o.held.id, r2(o.x), r2(o.z), o.held.k); }
      this.pound(o.p, o, s);
    }
  }
  pound(p, at, s) { // a heavy blow on the ground: whoever lives through it is knocked flat for a moment
    const flat = [];
    for (const e of [...this.enemies]) {
      if (dist(at, e) > s.radius + (e.k === 'boss' ? ENEMIES.boss.r : 0)) continue;
      this.hitEnemy(p, e, s.dmg, s.push);
      if (e.k !== 'boss' && e.hp > 0) { e.stun = s.floor; flat.push(e.id); }
    }
    if (flat.length) this.emit('flat', s.floor, flat);
    this.shove(p, (q) => dist(at, q) < s.radius, s.dmg);
  }
  // Heroes cannot hurt each other. A hit only breaks a ritual at the portal.
  shove(p, inside, dmg) {
    if (this.hunt) { if (inside(this.hunt.w)) this.hitWitch(p, dmg); return; }
    for (const q of this.players) if (q !== p && q.ritual >= 0 && inside(q)) this.stopRitual(q, p);
  }
  shoot(p, yaw, a, kind, pierce) {
    const s = { id: this.nextId++, x: p.x - Math.sin(yaw) * 0.6, z: p.z - Math.cos(yaw) * 0.6, vx: -Math.sin(yaw) * a.speed, vz: -Math.cos(yaw) * a.speed, left: a.range / a.speed, p, dmg: a.dmg, splash: a.splash || 0, pierce, hit: new Set() };
    this.shots.push(s);
    this.emit('shot', s.id, kind, r2(s.x), r2(s.z), r2(s.vx), r2(s.vz), r2(s.left));
  }
  tickShots() {
    for (const s of [...this.shots]) {
      let gone = false;
      for (let k = 0; k < 3 && !gone; k++) { // three small moves a step, so fast arrows miss nothing
        s.x += (s.vx * STEP) / 3; s.z += (s.vz * STEP) / 3;
        if (blocked(s.x, s.z, this.world)) gone = true;
        for (const e of this.enemies) {
          if (s.hit.has(e.id) || dist(s, e) > ENEMIES[e.k].r + 0.45) continue;
          s.hit.add(e.id);
          this.hitEnemy(s.p, e, s.dmg, 3);
          if (s.splash) for (const o of [...this.enemies]) if (o !== e && dist(s, o) < s.splash) this.hitEnemy(s.p, o, s.dmg * 0.5, 2);
          if (!s.pierce) { gone = true; break; }
        }
        if (!this.hunt) this.shove(s.p, (q) => dist(s, q) < 0.9);
        else if (!s.hit.has('w') && dist(s, this.hunt.w) < 1.7) { s.hit.add('w'); this.hitWitch(s.p, s.dmg); if (!s.pierce) gone = true; }
      }
      s.left -= STEP;
      if (gone || s.left <= 0) {
        this.shots.splice(this.shots.indexOf(s), 1);
        if (gone) this.emit('shotend', s.id, r2(s.x), r2(s.z));
      }
    }
  }
  hitEnemy(p, e, dmg, push) {
    if (e.hp <= 0 || !this.enemies.includes(e)) return;
    e.hp -= dmg;
    if (e.k === 'boss') { this.emit('hit', e.id, Math.round(dmg), p.i); if (e.hp <= 0) this.bossFalls(p, e); return; } // far too heavy to push or stop
    const d = dist(p, e) || 1;
    e.kx += ((e.x - p.x) / d) * push; e.kz += ((e.z - p.z) / d) * push;
    e.wind = 0; e.stun = Math.max(e.stun, 0.18);
    if (!e.target || this.rand() < 0.4) e.target = p;
    if (e.hp <= 0) {
      this.enemies.splice(this.enemies.indexOf(e), 1);
      p.stat.kills++;
      this.emit('die', e.id, r2(e.x), r2(e.z), e.k, p.i);
    } else this.emit('hit', e.id, Math.round(dmg), p.i);
  }
  hurt(p, dmg, from, always) { // true when it did hurt them. always: no roll helps against it
    if (this.shownSt(p) !== 'up' || p.rise > 0) return false;
    if (p.safeT > 0 && !always) { const best = this.hunt && p.safeT > WITCH.roll.safe - WITCH.roll.perfect; if (best && !(p.edge > 0)) { p.edge = WITCH.roll.edge; p.puff = Math.min(WITCH.roll.max, p.puff + 1); } this.emit('dodge', p.i, best ? 1 : 0); return false; }
    for (const k of this.players) {
      if (k.shield <= 0 || k.st !== 'up' || dist(k, p) > k.h.special.cover) continue;
      if (Math.abs(angDiff(yawTo(k, from), k.yaw)) < 1.5) { this.emit('block', k.i); return false; }
    }
    p.hurtAt = this.t;
    this.emit('hurt', p.i, r2(from.x), r2(from.z));
    if (this.isTraitor(p)) {
      // Immune, but it must look real: the shown bar drops like anyone's and stops just above empty.
      p.fake = Math.max(p.max * (0.07 + this.rand() * 0.06), p.fake - dmg);
      return true;
    }
    p.hp -= dmg;
    if (p.act !== 'revive') p.prog = 0;
    if (p.hp <= 0) {
      p.hp = 0; p.st = 'down'; p.bleed = tune.bleed_time * this.lv.bleed; p.rev = 0; p.stat.down++; if (this.hunt) this.hunt.w.stat.kills++; // hers
      if (p.cast > 0 && p.cls === 'brute') this.letGo(p); p.shield = p.cast = p.hide = 0;
      this.losesRune(p);
      this.emit('down', p.i);
    }
    return true;
  }
  losesRune(p) { if (p.carry) { p.carry = false; this.drop(p.x, p.z); this.emit('dropped', p.i); } }

  // ---- Enemies -------------------------------------------------------------------------------------
  addEnemy(k, x, z) {
    const e = { id: this.nextId++, k, x, z, hp: ENEMIES[k].hp * this.lv.hp, yaw: 0, cd: 0.6, wind: 0, stun: 0.7, kx: 0, kz: 0, target: null, think: 0, side: this.rand() < 0.5 ? 1 : -1 };
    collide(e, 0.5, this.world);
    this.enemies.push(e);
    this.emit('rise', e.id, k, r2(e.x), r2(e.z));
  }
  // With two minutes to go the Grave King climbs out of the ground and goes for the portal.
  wakeBoss() {
    this.bossCame = true;
    const k = ENEMIES.boss, a = this.rand() * Math.PI * 2, n = this.players.filter((p) => p.st !== 'ghost').length;
    const hp = k.hp * this.lv.hp * (0.4 + 0.15 * n); // fewer heroes left, a smaller fight
    this.boss = { id: this.nextId++, k: 'boss', x: Math.cos(a) * 27, z: Math.sin(a) * 27, hp, max: hp, yaw: Math.atan2(Math.cos(a), Math.sin(a)), cd: 2.5, think: 0, orbCd: 5, waveCd: 9, gripCd: 14, kx: 0, kz: 0, target: null, move: null, calls: 0, rage: false };
    this.enemies.push(this.boss);
    this.emit('boss', this.boss.id, r2(this.boss.x), r2(this.boss.z));
  }
  tickBoss(e, up) {
    const k = ENEMIES.boss, quick = e.rage ? k.rage.quick : 1;
    e.cd -= STEP; e.think -= STEP; e.orbCd -= STEP; e.waveCd -= STEP; e.gripCd -= STEP;
    if (e.move) { // the blow lands where it was aimed, so anyone who saw it coming can step away
      const m = e.move; m.t -= STEP;
      if (m.pull) for (const p of up) { // run, or hide behind a raised shield
        const d = dist(p, e); if (d > m.pull || d < 2.2 || p.shield > 0 || p.rise > 0) continue;
        p.kx += ((e.x - p.x) / d) * k.grip.pull * 0.18; p.kz += ((e.z - p.z) / d) * k.grip.pull * 0.18; // a push fades by 0.18 a step
      }
      if (m.t <= 0) {
        e.move = null; e.cd = k.cd * quick;
        if (m.wave) { this.waves.push({ x: e.x, z: e.z, d: 1, hit: new Set() }); this.emit('wave', r2(e.x), r2(e.z), k.wave.speed, k.wave.reach); }
        else if (!m.wait) this.quake(m.x, m.z, m.r, m.dmg, m.gate);
      }
      return;
    }
    if (e.calls < 2 && e.hp < e.max * (e.calls ? 0.35 : 0.7)) { e.calls++; e.cd = 1.4; this.emit('roar', e.id); this.raise(e.x, e.z, this.lv.dig * 2, 8); }
    if (!e.rage && e.hp < e.max * k.rage.below) { e.rage = true; e.cd = Math.max(e.cd, 1); this.emit('rage', e.id); }
    if (e.think <= 0) {
      e.think = 3;
      const close = up.filter((p) => dist(p, e) < 16).sort((a, b) => dist(a, e) - dist(b, e))[0];
      e.target = this.runes > 0 && (!close || this.rand() < 0.5) ? null : close || up[Math.floor(this.rand() * up.length)] || null;
    }
    if (e.target && this.shownSt(e.target) !== 'up') e.target = null;
    if (e.cd <= 0) {
      const G = k.grip, W = k.wave, O = k.orbs;
      if (e.gripCd <= 0 && up.some((p) => dist(p, e) < G.radius - 2)) {
        e.gripCd = G.every * quick; e.move = { t: G.windup, x: e.x, z: e.z, r: G.r, dmg: G.dmg, pull: G.radius };
        this.emit('grip', e.id, r2(e.x), r2(e.z), G.r, G.radius, G.windup); return;
      }
      if (e.waveCd <= 0 && up.some((p) => dist(p, e) < W.near)) {
        e.waveCd = W.every * quick; e.move = { t: W.windup, wave: true };
        this.emit('stomp', e.id, r2(e.x), r2(e.z), W.windup); return;
      }
      const far = up.filter((p) => dist(p, e) > O.min && dist(p, e) < O.max);
      if (e.orbCd <= 0 && far.length) {
        while (far.length > O.count) far.splice(Math.floor(this.rand() * far.length), 1);
        e.orbCd = O.every * quick; e.yaw = yawTo(e, far[0]); e.move = { t: O.windup * 0.8, wait: true };
        far.forEach((p, i) => this.blows.push({ t: O.windup + i * O.gap, x: p.x, z: p.z, r: O.r, dmg: O.dmg }));
        this.emit('orbs', e.id, far.map((p) => [r2(p.x), r2(p.z)]), O.r, O.windup, O.gap); return;
      }
    }
    const goal = e.target || { x: 0, z: 0 }, d = dist(e, goal), reach = e.target ? k.reach : 8.5;
    e.yaw = yawTo(e, goal);
    if (d < reach) {
      if (e.cd > 0) return;
      const s = Math.min(1, 4.2 / (d || 1));
      e.move = { t: k.windup, x: e.x + (goal.x - e.x) * s, z: e.z + (goal.z - e.z) * s, r: k.slam, dmg: k.dmg, gate: !e.target };
      this.emit('slam', e.id, r2(e.move.x), r2(e.move.z), k.slam, k.windup);
      return;
    }
    const sp = k.speed * this.lv.speed * (e.rage ? k.rage.speed : 1) * STEP;
    e.x += ((goal.x - e.x) / d) * sp; e.z += ((goal.z - e.z) / d) * sp;
    const c = Math.hypot(e.x, e.z); if (c < 7.4) { e.x *= 7.4 / c; e.z *= 7.4 / c; } // never inside the portal
  }
  tickMagic() {
    for (const b of [...this.blows]) if ((b.t -= STEP) <= 0) { this.blows.splice(this.blows.indexOf(b), 1); this.quake(b.x, b.z, b.r, b.dmg, false); }
    const w = ENEMIES.boss.wave;
    for (const o of [...this.waves]) {
      const was = o.d; o.d += w.speed * STEP; if (o.d > w.reach) { this.waves.splice(this.waves.indexOf(o), 1); continue; }
      for (const p of this.players) {
        const d = dist(p, o); if (d <= was - 0.4 || d > o.d || o.hit.has(p.i) || this.shownSt(p) !== 'up') continue;
        if (p.y - height(p.x, p.z) > w.clear) continue; // in the air: it passes underneath
        o.hit.add(p.i); if (this.hurt(p, w.dmg * this.lv.dmg, o) || (!this.hunt && p.shield <= 0 && p.rise <= 0)) { p.kx += ((p.x - o.x) / (d || 1)) * 9; p.kz += ((p.z - o.z) / (d || 1)) * 9; }
      }
    }
  }
  quake(x, z, r, dmg, gate) {
    this.emit('quake', r2(x), r2(z), r);
    for (const p of this.players) {
      const d = dist(p, { x, z });
      if (d > r || this.shownSt(p) !== 'up' || this.isWitch(p)) continue;
      if (this.hurt(p, dmg * this.lv.dmg, { x, z })) { p.kx = ((p.x - x) / (d || 1)) * ENEMIES.boss.push; p.kz = ((p.z - z) / (d || 1)) * ENEMIES.boss.push; }
    }
    if (gate && this.runes > 0) {
      this.repair = Math.max(0, this.repair - tune.boss_gnaw * this.lv.dmg);
      if (this.t - this.portalAlertAt > 12) { this.portalAlertAt = this.t; this.emit('gnaw'); }
    }
  }
  bossFalls(p, e) {
    this.boss = null; p.stat.kills++; this.blows = []; this.waves = [];
    this.emit('bossdead', e.id, p.i);
    for (const o of this.enemies) if (o !== e) this.emit('die', o.id, r2(o.x), r2(o.z), o.k);
    this.enemies.length = 0;
    this.repair = Math.min(this.runes * 25, this.repair + tune.boss_gift);
    for (const q of this.players) if (q.st === 'up') { q.hp = Math.min(q.max, q.hp + q.max * 0.5); q.fake = Math.min(q.max, q.fake + q.max * 0.5); }
  }
  kindNow() {
    const n = this.rand();
    if (this.t > tune.shade_at * this.lv.later && n < 0.2) return 'shade';
    if (this.t > tune.crawler_at * this.lv.later && n < 0.5) return 'crawler';
    return 'zombie';
  }
  raise(x, z, n, d) {
    for (let i = 0; i < n && this.enemies.length < 48; i++) {
      const a = this.rand() * Math.PI * 2;
      this.addEnemy(this.kindNow(), x + Math.cos(a) * d, z + Math.sin(a) * d);
    }
  }
  spawn() {
    this.spawnCd -= STEP;
    if (this.spawnCd > 0) return;
    const f = Math.min(1, this.t / tune.match_len);
    this.spawnCd = (tune.spawn_every + (tune.spawn_every_end - tune.spawn_every) * f) * this.lv.gap;
    if (this.enemies.length >= (tune.horde_start + (tune.horde_end - tune.horde_start) * f) * this.lv.horde * (this.boss ? 0.45 : 1)) return;
    const up = this.players.filter((p) => p.st !== 'ghost');
    if (!up.length) return;
    // Later on, more of them come for the portal itself
    const at = this.runes > 0 && this.rand() < 0.35 ? { x: 0, z: 0 } : up[Math.floor(this.rand() * up.length)];
    const a = this.rand() * Math.PI * 2, d = 24 + this.rand() * 12;
    let x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
    const m = Math.hypot(x, z); if (m > WALK_R - 2) { x *= (WALK_R - 2) / m; z *= (WALK_R - 2) / m; }
    if (this.players.some((p) => p.st === 'up' && Math.hypot(p.x - x, p.z - z) < 13)) return;
    this.addEnemy(this.kindNow(), x, z);
  }
  tickEnemies() {
    const list = this.enemies, seen = this.players.filter((p) => this.shownSt(p) === 'up' && !this.isWitch(p)), up = seen.filter((p) => p.hide <= 0);
    for (const e of [...list]) {
      if (e.k === 'boss') { this.tickBoss(e, seen); continue; }
      const k = ENEMIES[e.k];
      e.cd -= STEP; e.think -= STEP; e.stun -= STEP;
      if (e.think <= 0) {
        e.think = 0.5;
        let best = null, bd = this.dark ? 34 : 24;
        for (const p of up) { const d = dist(e, p) * (p === e.target ? 0.75 : 1); if (d < bd) { bd = d; best = p; } }
        e.target = best;
        if (!best && Math.hypot(e.x, e.z) > 60 && up.length && up.every((p) => dist(p, e) > 55)) { list.splice(list.indexOf(e), 1); this.emit('fade', e.id); continue; }
      }
      if (e.target && (this.shownSt(e.target) !== 'up' || e.target.hide > 0)) e.target = null;
      const goal = e.target || { x: 0, z: 0 }, d = dist(e, goal);
      const reach = e.target ? k.reach : 5;
      if (e.wind > 0) {
        e.wind -= STEP;
        if (e.wind <= 0) {
          if (e.target) { if (d < k.reach + 0.7) this.hurt(e.target, k.dmg * this.lv.dmg, e); }
          else if (this.runes > 0 && !this.hunt) {
            this.repair = Math.max(0, this.repair - tune.portal_gnaw * this.lv.dmg);
            if (this.t - this.portalAlertAt > 20) { this.portalAlertAt = this.t; this.emit('gnaw'); }
          }
          e.cd = k.cd;
        }
      } else if (d < reach && e.cd <= 0 && e.stun <= 0) { e.wind = k.windup; this.emit('swing', e.id); }
      let vx = 0, vz = 0;
      if (e.stun <= 0 && e.wind <= 0 && d > reach * 0.8) {
        const sp = k.speed * this.lv.speed * (e.target ? 1 : 0.75);
        vx = ((goal.x - e.x) / d) * sp; vz = ((goal.z - e.z) / d) * sp;
        if (e.stuck > 0) { e.stuck -= STEP; const t = vx; vx = -vz * e.side; vz = t * e.side; }
      }
      const ox = e.x, oz = e.z;
      if (e.target || vx || vz) e.yaw = yawTo(e, goal);
      e.x += (vx + e.kx) * STEP; e.z += (vz + e.kz) * STEP;
      e.kx *= 0.85; e.kz *= 0.85;
      for (const o of list) if (o !== e) { // keep a crowd from standing inside itself
        const dx = e.x - o.x, dz = e.z - o.z, q = dx * dx + dz * dz;
        if (q < 1 && q > 0.0001) { const s = (1 - Math.sqrt(q)) * 0.12; e.x += dx * s; e.z += dz * s; }
      }
      collide(e, k.r, this.world);
      if ((vx || vz) && Math.hypot(e.x - ox, e.z - oz) < k.speed * STEP * 0.25 && !(e.stuck > 0)) { e.stuck = 0.6; e.side = -e.side; }
    }
  }

  // ---- Clues --------------------------------------------------------------------------------------------
  // Dark magic marks the ground, but only much later. It is a race: the first loyal hero to read three marks is
  // proven innocent, everybody hears it, and the marks stop. So at most one hero is ever cleared.
  mark(p) { if (!this.cleared.length) this.traces.push({ id: this.nextId++, x: p.x, z: p.z, t: -tune.trace_delay * (0.75 + this.rand() * 0.5) }); }
  tickTraces() {
    this.traces = this.traces.filter((o) => (o.t += STEP) < tune.trace_life);
    if (this.traitor < 0) return;
    const up = this.players.filter((p) => this.shownSt(p) === 'up');
    for (const p of up) if (!up.some((q) => q !== p && dist(p, q) < 22)) p.stat.alone += STEP;
  }
  readTrace(p, o) {
    this.traces.splice(this.traces.indexOf(o), 1);
    if (this.isTraitor(p) || this.cleared.length) return; // wiped away, and nobody hears of it
    if (o.by !== undefined) { this.emit('dud', p.i); return; } // somebody only scratched it there
    p.reads = (p.reads || 0) + 1;
    if (p.reads < tune.trace_need) { this.emit('trace', p.i, tune.trace_need - p.reads); return; }
    this.cleared.push(p.i); this.traces = []; this.emit('clear', p.i);
  }
  // ---- The traitor ------------------------------------------------------------------------------------
  power(i, name) {
    const p = this.players[i];
    if (this.phase === 'hunt') return this.isWitch(p) && this.witchPower(p, name);
    if (this.phase !== 'play' || !this.isTraitor(p) || p.st !== 'up') return false;
    if (name === 'fake') {
      if (p.faking) { this.riseFake(p, 0.25); return true; }
      if (p.cd.fake > 0 || p.ritual >= 0) return false;
      if (p.cast > 0 && p.cls === 'brute') this.letGo(p);
      p.faking = true; p.bleed = tune.bleed_time; p.rev = 0; p.shield = p.cast = p.hide = 0;
      this.losesRune(p);
      this.emit('down', p.i);
      return true;
    }
    if (p.faking) return false;
    if (name === 'ritual') {
      if (p.ritual >= 0) { this.stopRitual(p); return true; }
      if (p.crystals < tune.crystals || Math.hypot(p.x, p.z) > 8) return false;
      p.ritual = 0;
      this.emit('ritual');
      return true;
    }
    if (p.cd[name] === undefined || p.cd[name] > 0) return false;
    if (name !== 'curse') this.mark(p);
    if (name === 'summon') { p.cd.summon = tune.summon_cd; this.raise(p.x, p.z, tune.summon_count, 11); }
    if (name === 'dark') { p.cd.dark = tune.dark_cd; this.darkUntil = this.t + tune.dark_len; this.emit('dark', tune.dark_len); }
    if (name === 'curse') {
      const spots = this.shrines.filter((s) => !s.rune && Math.hypot(s.x, s.z) < 60);
      if (!this.canCurse(p) || !spots.length) return false;
      p.cd.curse = tune.curse_cd; p.curses++; this.mark(p);
      this.runes--;
      this.repair = Math.min(this.runes * 25, Math.max(0, this.repair - tune.curse_damage));
      const s = spots[Math.floor(this.rand() * spots.length)];
      s.open = false; s.prog = 0; s.rune = true;
      this.emit('cursed', this.shrines.indexOf(s));
    }
    return true;
  }
  canCurse(p) { return this.runes > 0 && p.curses < tune.curse_uses && this.t < tune.match_len - tune.curse_stop; }
  stopRitual(p, by) {
    p.ritual = -1;
    this.emit('ritualstop', by ? by.i : -1);
    if (by) { const d = dist(p, by) || 1; p.kx = ((p.x - by.x) / d) * 12; p.kz = ((p.z - by.z) / d) * 12; }
  }
  riseFake(p, share) {
    p.faking = false; p.rev = 0; p.cd.fake = tune.fake_cd; p.hurtAt = this.t;
    p.fake = p.max * share; p.rise = tune.rise_time;
  }

  // ---- The end ----------------------------------------------------------------------------------------
  checkEnd() {
    if (this.phase !== 'play') return;
    const loyal = this.players.filter((p) => !this.isTraitor(p));
    if (loyal.every((p) => p.st === 'ghost')) return this.finish('darkness', 'dead');
    if (this.t < tune.match_len) return;
    if (this.runes < 4 || this.repair < tune.portal_need) return this.finish('darkness', 'unfinished');
    this.phase = 'rally'; // everybody gathers at the open portal before the talking starts
    this.rallyEnds = this.t + tune.rally_len;
    this.boss = null;
    for (const e of this.enemies) this.emit('fade', e.id);
    this.enemies = []; this.shots = []; this.lobs = []; this.blows = []; this.waves = []; this.traces = [];
    for (const p of this.players) {
      if (p.held) { this.emit('fade', p.held.id); p.held = null; }
      const a = (p.i / 4) * Math.PI * 2 + Math.PI / 4;
      p.x = Math.cos(a) * 6; p.z = Math.sin(a) * 6; p.y = height(p.x, p.z); p.vy = p.kx = p.kz = 0; p.ground = true;
      p.yaw = Math.atan2(p.x, p.z); p.act = null; p.ritual = -1; p.carry = false; p.shield = 0;
      if (p.faking) this.riseFake(p, 0.4);
      if (p.st === 'down') { p.st = 'up'; p.hp = p.max * 0.4; }
      p.cast = p.hide = p.rise = 0;
    }
    this.emit('rally', tune.rally_len);
  }
  openVote() {
    this.phase = 'vote';
    this.voteEnds = this.t + tune.vote_len;
    for (const p of this.players) p.voteAt = this.t + 10 + this.rand() * 16;
    this.emit('vote', tune.vote_len);
  }
  // target: 0 to 3, or -1 for "leave nobody"
  vote(i, target) {
    if (this.phase !== 'vote' || !(Number.isInteger(target) && target >= -1 && target < this.players.length) || target === i || this.cleared.includes(target)) return false;
    this.votes[i] = target;
    this.emit('voted', i);
    return true;
  }
  tickVote() {
    for (const p of this.players) if (p.bot && this.votes[p.i] === null && this.t >= p.voteAt) this.vote(p.i, botVote(this, p));
    if (this.votes.every((x) => x !== null)) this.voteEnds = Math.min(this.voteEnds, this.t + 4);
    if (this.t < this.voteEnds) return;
    const n = [0, 0, 0, 0];
    for (const x of this.votes) if (x !== null && x >= 0) n[x]++;
    const nobody = this.votes.filter((x) => x === -1).length, top = Math.max(...n);
    const out = top > 0 && top > nobody && n.filter((c) => c === top).length === 1 ? n.indexOf(top) : -1;
    this.left = out;
    if (out === this.traitor) { this.verdict = 'caught'; this.finish('heroes', 'caught'); return; } // thrown out in time: the others walk through a safe portal
    this.startChange(out < 0 ? 'nobody' : 'innocent');
  }
  finish(winner, reason) {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.result = {
      winner, reason, verdict: this.verdict || '', safe: winner !== 'heroes' ? [] : this.saved || this.players.filter((p) => p.i !== this.traitor).map((p) => p.i),
      said: this.offer?.said || [null, null, null, null], errands: this.players.map((p) => p.tasks.map((t) => [t.k, t.o, t.done ? 1 : 0])), traitor: this.traitor, left: this.left ?? -1, votes: this.votes, time: Math.round(this.t),
      stats: this.players.map((p) => ({ ...p.stat, mend: Math.round(p.stat.mend), alone: Math.round(p.stat.alone) })),
    };
    this.emit('end', this.result);
  }

  // ---- What each browser is told ---------------------------------------------------------------------
  // Everyone gets `common`. Only `selfView` may hold a secret, and only about its own player.
  common() {
    return {
      t: r2(this.clock), ph: this.phase, left: r2(Math.max(0, ({ vote: this.voteEnds, rally: this.rallyEnds, change: this.changeEnds, hunt: this.huntEnds }[this.phase] ?? tune.match_len) - this.t)),
      runes: this.runes, woken: this.woken, rep: r2(this.repair), dark: this.dark ? 1 : 0, turned: this.traitor >= 0 ? 1 : 0,
      P: this.players.map((p) => [r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), this.shownHp(p), this.shownSt(p), p.carry ? 1 : 0, HUSH[p.act] || p.act || '', p.shield > 0 ? 1 : 0, p.light > 0 ? 1 : 0, this.shownSt(p) === 'down' ? Math.ceil(p.bleed) : 0, p.ritual >= 0 ? r2(p.ritual / tune.ritual_time) : 0, p.hide > 0 ? 1 : 0, p.stat.kills]),
      E: this.enemies.map((e) => [e.id, e.k[0], r2(e.x), r2(e.z), r2(e.yaw), r2(e.hp / (e.max || ENEMIES[e.k].hp))]),
      S: this.shrines.map((s) => (s.open ? -1 : r2(Math.min(1, s.prog / tune.search_time)))),
      L: this.loose.map((l) => [l.id, r2(l.x), r2(l.z)]),
      T: this.traces.filter((o) => o.t >= 0).map((o) => [o.id, r2(o.x), r2(o.z)]), C: this.cleared,
      ...(this.phase === 'vote' ? { F: this.players.map((p) => [Math.round(p.stat.mend), p.stat.runes, p.stat.revives, Math.round(p.stat.alone)]) } : {}),
      ...(this.phase === 'offer' ? { O: r2(Math.max(0, this.offer.ends - this.clock)) } : {}),
      ...(this.hunt ? { W: this.huntView() } : {}),
      V: this.votes.map((x) => (x === null ? 0 : 1)),
    };
  }
  huntView() {
    const h = this.hunt;
    return { i: this.traitor, hp: r2(Math.max(0, h.hp / h.max)), poise: r2(Math.max(0, h.poise) / h.full), stun: h.stun > 0 ? 1 : 0, crit: h.crit ? 1 : 0, knees: h.knees > 0 ? r2(h.knees) : 0, kill: r2(Math.min(1, h.kill / WITCH.knees.finish)), dusk: h.dusk ? 1 : 0, rage: h.rage ? 1 : 0, open: h.open ? 1 : 0, storm: r2(h.storm), last: h.last ? h.last.i : -1, run: this.runners.length, lost: this.left };
  }
  selfView(i) {
    const p = this.players[i], c = this.phase === 'play' || this.phase === 'hunt' ? this.context(p) : null;
    const me = {
      seq: p.seq, x: p.x, y: p.y, z: p.z, vy: p.vy, kx: p.kx, kz: p.kz, g: p.ground ? 1 : 0, sp: this.speedOf(p),
      still: this.shownSt(p) === 'down' || p.st === 'safe' || p.rise > 0 || this.hunt?.fell > 0 || (this.isWitch(p) && (this.hunt.stun > 0 || this.hunt.knees > 0)) ? 1 : 0, max: p.max, atk: r2(Math.max(0, p.atkCd)), cd: r2(Math.max(0, p.spCd)),
      hint: c ? c.k : '', act: p.act || '', prog: r2(p.act === 'search' || p.act === 'revive' || p.act ? p.prog : 0),
    };
    if (this.hunt && !this.isWitch(p)) { me.roll = { rt: p.rt || 0, rx: p.rx || 0, rz: p.rz || 0, puff: p.puff ?? 0, jh: p.jh || 0 }; me.flask = p.flask || 0; me.edge = p.edge > 0 ? 1 : 0; }
    if (p.task && !this.hunt) me.task = { k: p.task.k, o: p.task.o, v: Math.floor(p.task.v), need: p.task.need, done: p.task.done ? 1 : 0 };
    if (this.phase === 'offer') me.said = p.st === 'ghost' ? 2 : this.offer.said[i] ?? -1;
    if (this.isWitch(p)) { me.cdMax = WITCH.hex.cd; me.fly = { fx: p.fx, fz: p.fz, run: p.run, dash: p.dash, dx: p.dx, dz: p.dz, soar: p.soar }; me.hunt = { cd: Object.fromEntries(Object.entries({ ...p.cd, soar: p.soar }).map(([k, x]) => [k, Math.ceil(x)])), stun: this.hunt.stun > 0 || this.hunt.knees > 0 ? 1 : 0, busy: this.hunt.nova || p.act === 'devour' ? 1 : 0, reap: this.hunt.reap ? 1 : 0 }; }
    else if (this.isTraitor(p)) {
      me.evil = {
        cr: this.crystals.map((o) => [r2(o.x), r2(o.z), o.got ? 1 : 0]), n: p.crystals, need: tune.crystals,
        cd: Object.fromEntries(Object.entries(p.cd).map(([k, x]) => [k, Math.ceil(x)])),
        uses: tune.curse_uses - p.curses, canCurse: this.canCurse(p) ? 1 : 0, faking: p.faking ? 1 : 0, ritual: r2(p.ritual), near: Math.hypot(p.x, p.z) < 8 ? 1 : 0,
      };
    }
    return me;
  }
}
Object.assign(Match.prototype, Secrets, Hunt);
