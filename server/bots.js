// Stand-in players for empty seats. They play through the same inputs as a person, and a loyal
// bot never knows who the traitor is: it only remembers what it was close enough to see.
import { tune, ENEMIES, WITCH } from '../config.js';
import { STEP } from '../shared/world.js';

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const PORTAL = { x: 0, z: 0 };
const ATTACK = 2, SPECIAL = 4, INTERACT = 8;

function near(list, p, max = Infinity) {
  let best = null, bd = max;
  for (const o of list) { const d = dist(o, p); if (d < bd) { bd = d; best = o; } }
  return best;
}
// Turns "go that way, look over there" into the same stick-and-camera input a person sends.
function steer(p, goal, stop, face, b = 0) {
  const a = p.ai;
  let wx = 0, wz = 0;
  const d = goal ? dist(p, goal) : 0;
  if (goal && d > stop) {
    wx = (goal.x - p.x) / d; wz = (goal.z - p.z) / d;
    a.moveT = (a.moveT || 0) + STEP;
    if (a.moveT > 0.6) {
      if (a.last && dist(a.last, p) < 0.9) { a.dodge = 0.8; a.side = -(a.side || 1); }
      a.last = { x: p.x, z: p.z }; a.moveT = 0;
    }
    if (a.dodge > 0) { a.dodge -= STEP; const t = wx; wx = wx * 0.3 - wz * a.side; wz = wz * 0.3 + t * a.side; }
  } else { a.last = null; a.moveT = 0; }
  const look = face || (wx || wz ? { x: p.x + wx, z: p.z + wz } : null);
  const yaw = look ? Math.atan2(-(look.x - p.x), -(look.z - p.z)) : p.yaw;
  const s = Math.sin(yaw), c = Math.cos(yaw);
  return { mx: c * wx - s * wz, mz: -s * wx - c * wz, yaw, b };
}

function watch(m, p) { // what a loyal bot notices
  const seen = p.ai.seen || (p.ai.seen = {});
  for (const q of m.players) {
    if (q === p) continue;
    const st = m.shownSt(q), close = dist(p, q) < 26;
    if (close && q.ritual >= 0) p.sus[q.i] += 3;
    if (close && seen[q.i] === 'down' && st === 'up' && !(q.revivedAt > m.t - 1)) p.sus[q.i] += 2; // got up alone
    seen[q.i] = st;
  }
}

const hurtNear = (m, p) => p.spCd <= 0 && m.players.some((q) => q.st !== 'ghost' && dist(p, q) < 7 && m.shownHp(q) < q.max * 0.6);
function fight(m, p, foe) {
  const size = foe.k ? ENEMIES[foe.k].r - 0.5 : 0, d = dist(p, foe) - size, melee = p.h.attack.type === 'melee', reach = melee ? p.h.attack.reach : 20;
  let b = d < reach + 0.4 ? ATTACK : 0;
  const crowd = m.enemies.filter((e) => dist(p, e) < 6).length;
  if (p.cls === 'healer') { if (hurtNear(m, p)) b |= SPECIAL; }
  else if (p.cls === 'brute') { if (p.spCd <= 0 && d < 14 && (foe.k === 'boss' || m.enemies.filter((e) => dist(foe, e) < 4).length >= 2 || (p.hp < p.max * 0.5 && crowd))) b |= SPECIAL; }
  else if (p.spCd <= 0 && (crowd >= 2 || (foe.k === 'boss' && d < (melee ? 4 : 16)) || (p.hp < p.max * 0.5 && crowd))) b |= SPECIAL;
  if (!melee && d < 7) return steer(p, { x: p.x * 2 - foe.x, z: p.z * 2 - foe.z }, 0, foe, b); // step back and shoot
  return steer(p, foe, (melee ? reach * 0.7 : 14) + size, foe, b);
}

function choose(m, p) {
  const others = m.players.filter((q) => q !== p && m.shownSt(q) === 'up');
  const downs = m.players.filter((q) => q !== p && m.shownSt(q) === 'down');
  const down = near(downs, p, 75);
  if (down && !others.some((q) => q.bot && dist(q, down) < dist(p, down))) return { k: 'revive', o: down };
  const errand = p.task && !p.task.done && sly(m, p);
  if (p.carry && errand?.k === 'leave') return errand;
  if (p.carry) return { k: 'portal', o: PORTAL };
  const rune = near(m.loose, p);
  if (rune && !others.some((q) => q.bot && !q.carry && dist(q, rune) < dist(p, rune))) return { k: 'rune', o: rune };
  const mending = others.filter((q) => q.act === 'mend').length;
  if (m.boss && (m.repair > Math.min(m.runes * 25, tune.portal_need + 6) - 1 || mending || p.i !== others.concat(p).filter((q) => q.bot).map((q) => q.i).sort()[0])) return { k: 'boss', o: m.boss };
  if (m.repair < m.runes * 25 - 1 && mending < (m.runes === 4 ? 3 : 1) && Math.hypot(p.x, p.z) < 40) return { k: 'portal', o: PORTAL };
  const trace = !m.cleared.length && near(m.traces.filter((o) => o.t > 4), p, 32);
  if (trace && !others.some((q) => q.bot && dist(q, trace) < dist(p, trace))) return { k: 'trace', o: trace };
  if (errand && errand.k !== 'leave') return errand;
  const missing = m.woken - m.runes - m.loose.length - m.players.filter((q) => q.carry).length;
  if (missing > 0) {
    let best = null, score = Infinity;
    for (const s of m.shrines) {
      if (s.open) continue;
      let d = dist(p, s) + Math.hypot(s.x, s.z) * 0.3;
      for (const q of others) if (q.ai.goal?.o === s || dist(q, s) < 9) d += 45;
      if (d < score) { score = d; best = s; }
    }
    if (best) return { k: 'search', o: best };
  }
  return { k: 'guard', o: { x: Math.cos(p.i * 1.6 + m.t * 0.05) * 7, z: Math.sin(p.i * 1.6 + m.t * 0.05) * 7 } };
}

// Some bots run their secret errand, for a while, so an honest one can look guilty too
function sly(m, p) {
  const a = p.ai, t = p.task;
  if (a.errand !== t) { a.errand = t; a.slyFrom = m.t + 4 + m.rand() * 25; a.slyTo = m.rand() < 0.65 ? a.slyFrom + 60 : 0; const w = m.rand() * 6.28; a.spot = { x: Math.cos(w) * 62, z: Math.sin(w) * 62 }; }
  if (m.t < a.slyFrom || m.t > a.slyTo) return null;
  if (t.k === 'leave') return p.carry && Math.hypot(p.x, p.z) > 26 ? { k: 'leave', o: p } : null;
  if (t.k === 'stalk') return { k: 'slip', o: m.players[t.o], by: 4 };
  if (t.k === 'lurk') return { k: 'slip', o: PORTAL, by: 8 };
  if (t.k === 'kneel') { const s = near(m.shrines.filter((q) => q.open), p); return s && { k: 'kneel', o: s }; }
  return { k: t.k === 'scratch' ? 'scratch' : 'slip', o: a.spot, by: 3 };
}

function evil(m, p) {
  const a = p.ai, since = m.t - tune.traitor_at;
  if (p.ritual >= 0) return { mx: 0, mz: 0, yaw: p.yaw, b: 0 };
  if (p.faking) { if (m.rand() < STEP / 7) m.power(p.i, 'fake'); return null; }
  if (since < 18) return null; // carry on as before for a while
  if (p.fake < p.max * 0.16 && m.rand() < STEP / 2) m.power(p.i, 'fake');
  if (m.rand() < STEP / 14) m.power(p.i, m.rand() < 0.6 ? 'summon' : 'dark');
  if (m.runes >= 2 && m.rand() < STEP / 45) m.power(p.i, 'curse');
  if (p.crystals !== a.had) { if (a.had !== undefined) a.nextCrystal = m.t + 25; a.had = p.crystals; } // stay seen between trips
  const left = m.crystals.filter((c) => !c.got);
  if (left.length && m.t > (a.nextCrystal || 0)) {
    const c = near(left, p);
    if (dist(p, c) < 2) return steer(p, null, 0, c, INTERACT);
    return steer(p, c, 1.6, null);
  }
  if (!left.length) {
    const guards = m.players.filter((q) => q !== p && m.shownSt(q) === 'up' && Math.hypot(q.x, q.z) < 13).length;
    if (Math.hypot(p.x, p.z) > 6.5) return steer(p, PORTAL, 5.5, null);
    if ((guards === 0 || tune.match_len - m.t < 30) && m.t > (a.retry || 0)) { a.retry = m.t + 20; m.power(p.i, 'ritual'); }
  }
  return null;
}

export function botThink(m, p) {
  const a = p.ai;
  a.t = (a.t || 0) - STEP;
  const isEvil = m.traitor === p.i;
  if (isEvil) { const e = evil(m, p); if (e) return e; }
  if (m.shownSt(p) !== 'up') return { mx: 0, mz: 0, yaw: p.yaw, b: 0 };
  if (m.waves.some((w) => { const d = dist(p, w) - w.d; return d > 0 && d < 2.6; }) && (p.i + Math.floor(m.t / 4)) % 3) return { ...steer(p, null, 0, m.boss), b: 1 }; // jump the wave, two times in three
  const blow = [m.boss?.move, ...m.blows].filter((b) => b?.r && dist(p, b) < b.r + 0.6).sort((x, y) => x.t - y.t)[0]; // step out of the marked circle, most of the time
  if (blow && dist(p, blow) < blow.r + 0.6 && blow.t < 0.9 && (p.i + Math.floor(m.t / 5)) % 4) return steer(p, { x: p.x * 2 - blow.x + 0.01, z: p.z * 2 - blow.z }, 0, null);
  if (a.t <= 0) { a.t = 0.5 + m.rand() * 0.4; watch(m, p); a.goal = choose(m, p); }
  if (!isEvil) {
    const caster = m.players.find((q) => q !== p && q.ritual >= 0 && dist(p, q) < 30);
    if (caster) return fight(m, p, caster);
  }
  if (p.cls === 'healer' && hurtNear(m, p)) return steer(p, null, 0, null, SPECIAL);
  const g = a.goal, foe = near(m.enemies, p, p.h.attack.type === 'melee' ? 7 : 17);
  if (g.k === 'boss') return m.boss ? fight(m, p, foe && dist(p, foe) < 4 ? foe : m.boss) : steer(p, null, 0, foe);
  const atWork = dist(p, g.o) < (g.k === 'portal' ? 6.8 : g.k === 'search' || g.k === 'kneel' ? 3.6 : 2.4);
  if (foe) {
    const d = dist(p, foe), urgent = g.k === 'revive' || p.carry;
    if (d < (atWork ? 5 : urgent ? 4 : 17)) return fight(m, p, foe);
  }
  if (g.k === 'leave') return steer(p, null, 0, null, INTERACT);
  if (g.k === 'slip') return steer(p, g.o, g.by, foe);
  if (g.k === 'guard') return steer(p, g.o, 1.5, foe);
  if (atWork) return steer(p, null, 0, g.o, INTERACT);
  return steer(p, g.o, g.k === 'portal' ? 6 : g.k === 'search' || g.k === 'kneel' ? 2.8 : 1.6, null);
}

const LINES = {
  saw: ['I saw {n} doing something to the portal.', 'It was {n}. I was right there.', '{n} was glowing purple at the portal!'],
  hunch: ['I have a bad feeling about {n}.', '{n} was gone for a long time.', 'Not sure... maybe {n}?', 'Where was {n} when the lanterns went out?'],
};
export function botVote(m, p) {
  const others = m.players.filter((q) => q !== p && !m.cleared.includes(q.i));
  let pick, sure = false;
  if (m.traitor === p.i) pick = others[Math.floor(m.rand() * others.length)];
  else {
    const s = (q) => p.sus[q.i] + q.stat.alone / 150 + (a[q.i] ??= m.rand());
    const a = {};
    pick = [...others].sort((x, y) => s(y) - s(x))[0];
    sure = p.sus[pick.i] >= 2;
  }
  const lines = sure ? LINES.saw : LINES.hunch;
  m.emit('say', p.i, lines[Math.floor(m.rand() * lines.length)].replace('{n}', pick.name));
  return pick.i;
}

// ---- The Witch Hunt ----------------------------------------------------------------------------------------
// Walks round something in the way instead of into it
function around(p, goal, o, wide) {
  const gx = goal.x - p.x, gz = goal.z - p.z, d = Math.hypot(gx, gz) || 1, ox = o.x - p.x, oz = o.z - p.z, along = (ox * gx + oz * gz) / d, off = (ox * gz - oz * gx) / d;
  if (along < 0 || along > d || Math.abs(off) > wide) return goal;
  const s = off > 0 ? 1 : -1, push = wide - Math.abs(off) + 3; // away from the side it stands on
  return { x: o.x - (gz / d) * s * push, z: o.z + (gx / d) * s * push };
}
export function botHunt(m, p) {
  const h = m.hunt, w = h.w, a = p.ai, left = m.huntEnds - m.t, up = m.runners.filter((q) => q.st === 'up');
  if (p === w) {
    if (h.stun > 0 || !up.length) return steer(p, null, 0, up[0]);
    a.t = (a.t || 0) - STEP;
    if (a.t <= 0 || a.prey?.st !== 'up') { a.t = 1.2; const late = left < tune.hunt_open + 3; a.prey = [...up].sort((x, y) => (dist(x, w) + (late ? Math.hypot(x.x, x.z) : x.hp * 0.1)) - (dist(y, w) + (late ? Math.hypot(y.x, y.z) : y.hp * 0.1)))[0]; }
    const q = a.prey, d = dist(p, q), facing = Math.abs(Math.atan2(Math.sin(p.yaw - Math.atan2(-(q.x - p.x), -(q.z - p.z))), Math.cos(p.yaw - Math.atan2(-(q.x - p.x), -(q.z - p.z))))) < 0.3;
    if (d < 11 && m.rand() < STEP * 1.5) m.power(p.i, 'snare');
    if (d < 25 && m.rand() < STEP) m.power(p.i, 'shades');
    if (h.open && h.shut <= 0 && up.some((q) => q.slip > WITCH.hold * 0.45 && dist(p, q) > 3.5) && m.rand() < STEP * 5) m.power(p.i, 'seal');
    if (d > 7 && d < 15 && facing && m.rand() < STEP * 2) m.power(p.i, 'blink');
    const vx = (q.x - (a.sx ?? q.x)) / STEP, vz = (q.z - (a.sz ?? q.z)) / STEP, ahead = a.who === q.i && Math.hypot(vx, vz) < 14 ? Math.min(0.7, d / 16) : 0; a.sx = q.x; a.sz = q.z; a.who = q.i;
    a.vx = (a.vx || 0) + (vx * (ahead > 0) - (a.vx || 0)) * 0.15; a.vz = (a.vz || 0) + (vz * (ahead > 0) - (a.vz || 0)) * 0.15; // cut them off instead of trailing behind
    let to = { x: q.x + a.vx * ahead, z: q.z + a.vz * ahead }; const rock = m.world.near(p.x, p.z).find((o) => o.r > WITCH.fly.slip && dist(o, p) < o.r + 4); if (rock && d > 4) to = around(p, to, rock, rock.r + 1.2);
    const leap = p.soar <= 0 && d > 5 && d < 11 && facing && m.rand() < STEP * 1.2 ? 1 : 0;
    return steer(p, to, d < 3 ? 2.4 : 0.5, q, leap | (d < WITCH.claw.reach + 0.8 ? ATTACK : d < 24 && d > 6 && m.rand() < 0.1 ? SPECIAL : 0));
  }
  if (p.st !== 'up') return { mx: 0, mz: 0, yaw: p.yaw, b: 0 };
  const d = dist(p, w), awake = h.stun < 0.5, blow = m.blows.find((b) => dist(p, b) < b.r + 0.6 && b.t < 0.7);
  if (blow && (p.i + Math.floor(m.t / 5)) % 3) return steer(p, { x: p.x * 2 - blow.x + 0.01, z: p.z * 2 - blow.z }, 0, null);
  const go = left < tune.hunt_open + Math.hypot(p.x, p.z) / p.h.speed - 1.5 || Math.hypot(p.x, p.z) > h.storm - 4;
  const down = near(m.runners.filter((q) => q.st === 'down'), p, 26);
  if (down && (dist(down, w) > 12 || !awake) && left > 9) return dist(p, down) < 2.4 ? steer(p, null, 0, down, INTERACT) : steer(p, down, 1.6, null);
  const foe = near(m.enemies, p, 5);
  if (foe && d > 9) return fight(m, p, foe);
  if (!awake && d < 22 && !go) return fight(m, p, w);
  if (go) { // into the light, and once there, stand and fight her off together
    const home = Math.hypot(p.x, p.z), b = d < 7 && p.spCd <= 0 ? SPECIAL : d < (p.h.attack.type === 'shot' ? 20 : p.h.attack.reach + 0.6) ? ATTACK : 0, wait = h.open || home > 26 ? 0 : 1;
    if (home < 4) return steer(p, null, 0, b ? w : null, b);
    if (wait && d < 12 && awake) return steer(p, { x: p.x + (p.x - w.x), z: p.z + (p.z - w.z) }, 0, b ? w : null, b); // not open yet: keep off her
    return steer(p, awake && d > 5 ? around(p, PORTAL, w, 9) : PORTAL, 0.5, b ? w : null, b);
  }
  if (d < 10) { // run, sideways as much as away, and never into the sea
    const s = p.i % 2 ? 1 : -1, dx = (p.x - w.x) / d, dz = (p.z - w.z) / d, out = Math.hypot(p.x, p.z) > 80 ? 0.9 : 0;
    const at = { x: p.x + (dx - dz * s * 0.6 - (p.x / 100) * out * 2) * 10, z: p.z + (dz + dx * s * 0.6 - (p.z / 100) * out * 2) * 10 };
    return steer(p, at, 0, p.spCd <= 0 ? w : null, p.spCd <= 0 ? SPECIAL : 0);
  }
  return d < 26 && p.h.attack.type === 'shot' ? steer(p, null, 0, w, ATTACK) : d < 18 ? fight(m, p, w) : steer(p, up.find((q) => q !== p), 6, w);
}
