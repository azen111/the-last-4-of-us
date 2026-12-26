// PROTOTYPE - NOT FOR PRODUCTION
// The Offer (who joins the darkness, and who only wanted to) and the secret errands that make honest
// heroes look guilty. Mixed into Match. A hero is only ever told about their own answer and errand.
import { tune, SECRETS } from '../config.js';
import { STEP } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const Secrets = {
  // ---- The Offer: the island holds its breath while everyone answers -------------------------------
  askAll() {
    this.phase = 'offer';
    this.offer = { from: this.clock, ends: this.clock + tune.offer_len, said: this.players.map(() => null) };
    this.emit('offer', tune.offer_len);
  },
  answer(i, yes) {
    const p = this.players[i];
    if (this.phase !== 'offer' || this.offer.said[i] !== null || p.st === 'ghost') return false;
    this.offer.said[i] = yes ? 1 : 0;
    return true;
  },
  tickOffer() {
    const o = this.offer, people = this.players.filter((p) => !p.bot && p.st !== 'ghost');
    if (people.length && people.every((p) => o.said[p.i] !== null)) o.ends = Math.min(o.ends, Math.max(this.clock + 0.8, o.from + 3));
    if (this.clock < o.ends) return;
    for (const p of this.players) if (p.bot) this.answer(p.i, this.rand() < tune.offer_bot);
    this.phase = 'play';
    const yes = this.players.filter((p) => o.said[p.i] === 1), eager = yes.filter((p) => !p.bot);
    this.turnTraitor(eager.length ? eager : yes); // a person who wants it comes before a bot
    for (const p of yes) if (!this.isTraitor(p)) this.tell(p.i, 'passed');
  },

  // ---- Secret errands -----------------------------------------------------------------------------------
  giveErrand(p) {
    const had = p.tasks.map((t) => t.k), left = this.woken - this.runes, others = this.players.filter((q) => q !== p && q.st !== 'ghost');
    const pool = Object.keys(SECRETS).filter((k) => !had.includes(k) && (k !== 'leave' || left > 0) && (k !== 'stalk' || others.length) && (k !== 'kneel' || this.shrines.some((s) => s.open)));
    const k = pool[Math.floor(this.rand() * pool.length)];
    p.task = { k, v: 0, need: SECRETS[k].need, o: k === 'stalk' ? others[Math.floor(this.rand() * others.length)].i : -1, done: false };
    p.tasks.push(p.task);
    this.tell(p.i, 'errand', k, p.task.o);
  },
  tickErrands() {
    if (this.traitor < 0) return;
    const due = this.t >= tune.secret2_at ? 2 : this.t >= tune.secret1_at ? 1 : 0, up = this.players.filter((p) => this.shownSt(p) === 'up');
    for (const p of this.players) {
      if (p.st === 'ghost') { p.task = null; continue; }
      if (p.tasks.length < due) this.giveErrand(p);
      const t = p.task; if (!t || t.done || this.shownSt(p) !== 'up') continue;
      const others = up.filter((q) => q !== p);
      if (t.k === 'stalk' && this.players[t.o].st === 'ghost' && others.length) t.o = others[0].i; // they died: follow somebody else
      if ((t.k === 'alone' && !others.some((q) => dist(p, q) < 22))
        || (t.k === 'lurk' && Math.hypot(p.x, p.z) < 11 && !others.some((q) => Math.hypot(q.x, q.z) < 16))
        || (t.k === 'stalk' && this.shownSt(this.players[t.o]) === 'up' && dist(p, this.players[t.o]) < 6)) this.errandDone(p, STEP);
    }
  },
  errandDone(p, add) {
    const t = p.task; t.v += add; if (t.v < t.need) return;
    t.v = t.need; t.done = true;
    p.quick *= tune.secret_quick; p.hp = p.max; p.fake = p.max;
    this.tell(p.i, 'kept', t.k);
  },
  // What the use button does for an errand, when nothing more useful is in reach
  errandHere(p) {
    const t = p.task; if (!t || t.done) return null;
    if (t.k === 'leave' && p.carry && Math.hypot(p.x, p.z) > 25) return { k: 'leave', time: 1, key: 'e' };
    if (t.k === 'kneel') for (const s of this.shrines) if (s.open && dist(p, s) < 4) return { k: 'kneel', time: SECRETS.kneel.time, key: 'e' };
    if (t.k === 'scratch' && Math.hypot(p.x, p.z) > 35) return { k: 'scratch', time: SECRETS.scratch.time, key: 'e' };
    return null;
  },
  errandUse(p, k) {
    if (k === 'leave') { p.carry = false; p.letGo = true; this.drop(p.x - Math.sin(p.yaw), p.z - Math.cos(p.yaw)); this.emit('dropped', p.i); }
    if (k === 'scratch') this.traces.push({ id: this.nextId++, x: p.x, z: p.z, t: -tune.trace_delay, by: p.i });
    this.errandDone(p, 1);
  },
};
