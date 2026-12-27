// The island. Built the same way from the same seed on the server and in every browser.
export const WALK_R = 104;
export const STEP = 1 / 30;
export const PLAZA_R = 15;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function height(x, z) {
  const d = Math.hypot(x, z);
  const n = Math.sin(x * 0.055 + 1.3) * Math.cos(z * 0.048 - 0.7) + 0.55 * Math.sin(x * 0.1 + z * 0.085) + 0.35 * Math.cos(z * 0.13 - x * 0.04);
  const hills = (n + 1.9) * 1.5 * smooth(16, 40, d) * (1 - smooth(84, 104, d));
  return 1.4 + hills - 4.4 * smooth(100, 122, d);
}

export function buildWorld(seed) {
  const r = rng(seed);
  const colliders = [];
  const shrines = [];
  for (let i = 0; i < 10; i++) {
    const inner = i < 5;
    const a = ((i % 5) / 5) * Math.PI * 2 + (inner ? 0 : Math.PI / 5) + (r() - 0.5) * 0.45;
    const d = inner ? 44 + r() * 8 : 76 + r() * 12;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    shrines.push({ x, z, yaw: Math.atan2(x, z) });
    colliders.push({ x, z, r: 1.3 });
  }
  const lanterns = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    lanterns.push({ x: Math.cos(a) * 14, z: Math.sin(a) * 14 });
  }
  for (const s of shrines) {
    const a = r() * Math.PI * 2;
    lanterns.push({ x: s.x + Math.cos(a) * 4.5, z: s.z + Math.sin(a) * 4.5 });
  }
  for (const l of lanterns) colliders.push({ x: l.x, z: l.z, r: 0.35 });
  // The portal's two stone feet
  colliders.push({ x: -4.2, z: 0, r: 1.2, gate: true }, { x: 4.2, z: 0, r: 1.2, gate: true });

  const props = [];
  const free = (x, z, gap) => {
    if (Math.hypot(x, z) < PLAZA_R + 5) return false;
    for (const s of shrines) if (Math.hypot(x - s.x, z - s.z) < 7.5) return false;
    for (const p of props) if (Math.hypot(x - p.x, z - p.z) < gap + p.r) return false;
    return true;
  };
  const scatter = (kind, count, gap, rad) => {
    for (let i = 0, tries = 0; i < count && tries < count * 20; tries++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (WALK_R - 5);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (!free(x, z, gap)) continue;
      const s = 0.8 + r() * 0.7;
      props.push({ kind, x, z, s, yaw: r() * Math.PI * 2, r: rad * s });
      i++;
    }
  };
  scatter('ruin', 22, 6, 0.9);
  scatter('rock', 42, 4, 1.0);
  scatter('pine', 130, 3.2, 0.5);
  scatter('dead', 60, 3.2, 0.42);
  scatter('grave', 40, 2.5, 0.45);
  for (const p of props) colliders.push({ x: p.x, z: p.z, r: p.r });

  // Grid so a collision check looks at a few neighbours only
  const CELL = 8, grid = new Map();
  const key = (cx, cz) => cx * 1000 + cz;
  for (const c of colliders) {
    for (let cx = Math.floor((c.x - c.r - 1) / CELL); cx <= Math.floor((c.x + c.r + 1) / CELL); cx++)
      for (let cz = Math.floor((c.z - c.r - 1) / CELL); cz <= Math.floor((c.z + c.r + 1) / CELL); cz++) {
        const k = key(cx, cz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(c);
      }
  }
  const near = (x, z) => grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) || [];
  return { seed, shrines, lanterns, props, colliders, near };
}

// Pushes a round body out of anything solid and keeps it on the island.
export function collide(o, rad, world) {
  for (const c of world.near(o.x, o.z)) {
    if (c.gate && world.arena) continue; // the witch has pulled the portal under the ground
    const dx = o.x - c.x, dz = o.z - c.z, m = c.r + rad, d2 = dx * dx + dz * dz;
    if (d2 < m * m) {
      const d = Math.sqrt(d2) || 0.001;
      o.x = c.x + (dx / d) * m;
      o.z = c.z + (dz / d) * m;
    }
  }
  const d = Math.hypot(o.x, o.z);
  if (d > WALK_R) { o.x *= WALK_R / d; o.z *= WALK_R / d; }
}
export const blocked = (x, z, world) => world.near(x, z).some((c) => c.r > 0.4 && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r);


// One movement step. The browser runs this ahead of the server for the player's own hero, so
// both must run exactly the same code. yaw 0 looks toward -z.
export function stepBody(p, inp, speed, world, ghost) {
  let mx = inp.mx, mz = inp.mz;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const s = Math.sin(inp.yaw), c = Math.cos(inp.yaw);
  const vx = (mx * c - mz * s) * speed + p.kx;
  const vz = (-mx * s - mz * c) * speed + p.kz;
  p.x += vx * STEP;
  p.z += vz * STEP;
  p.kx *= 0.82; p.kz *= 0.82;
  if (Math.abs(p.kx) + Math.abs(p.kz) < 0.05) p.kx = p.kz = 0;
  if (ghost) {
    const d = Math.hypot(p.x, p.z);
    if (d > WALK_R) { p.x *= WALK_R / d; p.z *= WALK_R / d; }
  } else collide(p, 0.5, world);
  const g = height(p.x, p.z);
  if (inp.jump && p.ground && !ghost) { p.vy = 8.4; p.ground = false; }
  if (p.ground) p.y = g;
  else {
    p.vy -= 24 * STEP;
    p.y += p.vy * STEP;
    if (p.y <= g) { p.y = g; p.vy = 0; p.ground = true; }
  }
}

// A hero in the duel with the witch: the jump becomes a roll. rt: seconds of it left · rx, rz: its speed · puff: how many
// rolls are left · jh: the button is still held from the last one. K is WITCH.roll. The server decides what a roll saves them from.
export const legs = () => ({ rt: 0, rx: 0, rz: 0, puff: 3, jh: 0 });
export function duelBody(p, inp, speed, world, K, foe) {
  p.puff = Math.min(K.max, p.puff + STEP / K.back);
  if (p.rt > 0) p.rt -= STEP;
  else if (inp.jump && !p.jh && p.puff >= 1 && speed > 0) {
    const go = Math.hypot(inp.mx, inp.mz), mx = go < 0.1 ? 0 : inp.mx / go, mz = go < 0.1 ? -1 : inp.mz / go, s = Math.sin(inp.yaw), c = Math.cos(inp.yaw); // standing still, they roll backwards
    p.rx = (mx * c - mz * s) * K.speed; p.rz = (-mx * s - mz * c) * K.speed; p.rt = K.len; p.puff -= 1;
  }
  p.jh = inp.jump ? 1 : 0;
  if (p.rt > 0) { p.x += p.rx * STEP; p.z += p.rz * STEP; stepBody(p, { mx: 0, mz: 0, yaw: inp.yaw, jump: false }, 0, world, false); }
  else {
    stepBody(p, { mx: inp.mx, mz: inp.mz, yaw: inp.yaw, jump: false }, speed, world, false);
    const dx = p.x - foe.x, dz = p.z - foe.z, d = Math.hypot(dx, dz) || 0.01; if (d < K.body && foe.y - p.y < 2) { p.x = foe.x + (dx / d) * K.body; p.z = foe.z + (dz / d) * K.body; } // she is solid: only a roll goes through her
  }
}

// She may not leave her own ring, where nobody could follow her
export function ringed(p, r) { const d = Math.hypot(p.x, p.z); if (d > r) { p.x *= r / d; p.z *= r / d; if (p.ground) p.y = height(p.x, p.z); } }

// The witch flies. She gathers speed and leans into turns instead of stopping dead, slips through trees and gravestones,
// and can leap up and dive. fx, fz: her speed · run: how long she has held her line, 0 to 1 · dash, dx, dz: a rush, in
// seconds left and its speed · soar: seconds until the next leap. F is WITCH.fly.
export const wings = () => ({ fx: 0, fz: 0, run: 0, dash: 0, dx: 0, dz: 0, soar: 0 });
export function flyBody(p, inp, speed, world, F) {
  let mx = inp.mx, mz = inp.mz;
  const len = Math.hypot(mx, mz);
  if (len > 1) { mx /= len; mz /= len; }
  const s = Math.sin(inp.yaw), c = Math.cos(inp.yaw), wx = mx * c - mz * s, wz = -mx * s - mz * c, go = Math.hypot(wx, wz), v = Math.hypot(p.fx, p.fz);
  p.soar = Math.max(0, p.soar - STEP);
  if (p.dash > 0.001) {
    p.dash -= STEP; p.fx = p.dx; p.fz = p.dz;
  } else {
    const along = go < 0.1 ? 0 : v < 0.5 ? 1 : (p.fx * wx + p.fz * wz) / (v * go);
    p.run = Math.min(1, Math.max(0, p.run + STEP * (along > 0.8 ? 1 / F.build : -2.5)));
    const top = speed * (1 + F.run * p.run) * (p.ground ? 1 : F.soar), k = 1 - Math.exp(-STEP * (!p.ground ? F.air : go < 0.1 ? F.brake : F.gain));
    p.fx += (wx * top - p.fx) * k; p.fz += (wz * top - p.fz) * k;
  }
  p.x += (p.fx + p.kx) * STEP; p.z += (p.fz + p.kz) * STEP;
  p.kx *= 0.82; p.kz *= 0.82;
  if (Math.abs(p.kx) + Math.abs(p.kz) < 0.05) p.kx = p.kz = 0;
  if (p.dash <= 0.001 && p.dash !== 0) { p.dash = 0; const d = Math.hypot(p.fx, p.fz) || 1, keep = Math.min(1, speed / d); p.fx *= keep; p.fz *= keep; } // out of a rush at full flight
  const low = p.y - height(p.x, p.z) < 2, x = p.x, z = p.z;
  collide(p, 0.5, low ? { arena: world.arena, near: (a, b) => world.near(a, b).filter((o) => o.r > F.slip) } : OPEN);
  const px = p.x - x, pz = p.z - z, push = Math.hypot(px, pz); // she slides along a rock instead of pressing into it
  if (push > 0.001) { const into = (p.fx * px + p.fz * pz) / push; if (into < 0) { p.fx -= (into * px) / push; p.fz -= (into * pz) / push; } }
  const g = height(p.x, p.z);
  if (inp.jump && p.ground && p.soar <= 0) { p.vy = F.leap; p.ground = false; p.soar = F.again; }
  if (p.ground) p.y = g;
  else {
    p.vy -= (p.vy > 0 ? F.up : F.down) * STEP;
    p.y += p.vy * STEP;
    if (p.y <= g) { p.y = g; p.vy = 0; p.ground = true; }
  }
}
const OPEN = { near: () => [] };
