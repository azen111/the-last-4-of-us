// PROTOTYPE - NOT FOR PRODUCTION
// Moves a hero's skeleton. Each frame starts from walking, running, jumping or standing, worked out from
// how the hero really moves so that feet stay planted, then lays the current action over it.
//
// A pose is a list of plain numbers. Angles are radians, lengths metres:
//   up, hy, hf, hs   whole body up · hips up, forward, sideways
//   bx, by, bz       whole body pitched, spun, rolled (pivot: the ground)
//   hx, hw, hz       hips pitch, turn, roll      cx, cy, cz  chest (minus leans forward, plus turns left)
//   nx, ny, nz       head                        cape        extra swing of the cape
//   Rx, Ry, Rz, Re   right arm: raise forward, twist, out to the side, elbow bend (L: left arm, out is minus)
//   Hx, Hy, Hz       the weapon in the right hand (hx.. are hips) · Gx, Gy, Gz in the left
//   a.., b..         left and right foot: x sideways, y up, z forward, p toe up
//   iR, RX, RY, RZ   put the right hand at this point in front of the body, iR = how much (iL, LX.. left)
//   two              1: the left hand holds the right hand's weapon shaft
import * as THREE from 'three';
import { HIP, WAIST, SHOULDER, HAND, THIGH, SHIN, SOLE } from './models.js';

const PI = Math.PI, TAU = PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const { sin, cos, hypot, max, min, abs, atan2, acos } = Math;

const ZERO = { up: 0, hy: 0, hf: 0, hs: 0, bx: 0, by: 0, bz: 0, hx: 0, hw: 0, hz: 0, cx: 0, cy: 0, cz: 0, nx: 0, ny: 0, nz: 0, cape: 0, Rx: 0, Ry: 0, Rz: 0, Re: 0, Lx: 0, Ly: 0, Lz: 0, Le: 0, Hx: 0, Hy: 0, Hz: 0, Gx: 0, Gy: 0, Gz: 0, ax: 0, ay: 0, az: 0, ap: 0, bX: 0, bY: 0, bZ: 0, bp: 0, iR: 0, RX: 0.2, RY: 1.2, RZ: 0.3, iL: 0, LX: -0.2, LY: 1.2, LZ: 0.3, two: 0 };

// How each hero stands. `staff` keeps the weapon upright whatever the arm does.
const STAND = {
  wizard: { Rx: 0.42, Rz: 0.2, Re: 0.75, Hx: -0.08, Lx: -0.05, Lz: -0.14, Le: 0.35, ax: -0.02, az: 0.1, bZ: -0.1 },
  healer: { Rx: 0.45, Rz: 0.16, Re: 0.8, Hx: -0.05, Lx: 0.1, Lz: -0.1, Le: 0.55, az: 0.06, bZ: -0.05 },
  knight: { Rx: 0.0, Rz: 0.2, Re: 0.45, Hx: -0.85, Lx: 0.15, Lz: -0.18, Le: 0.95, ax: -0.05, bX: 0.05, az: 0.12, bZ: -0.12, cy: -0.12, hw: -0.1 },
  warrior: { Rx: 0.05, Rz: 0.3, Re: 0.95, Hx: -0.55, Hy: 0.95, two: 1, ax: -0.08, bX: 0.08, az: 0.14, bZ: -0.14, cy: -0.1, hy: -0.05 },
  archer: { Rx: -0.05, Rz: 0.14, Re: 0.4, Lx: 0.12, Lz: -0.2, Le: 0.45, Gx: -0.25, ax: -0.02, az: 0.1, bZ: -0.08, cy: 0.08 },
  assassin: { Rx: 0.1, Rz: 0.22, Re: 0.95, Hx: -0.7, Lx: 0.1, Lz: -0.22, Le: 0.95, Gx: -0.7, ax: -0.05, bX: 0.06, az: 0.17, bZ: -0.16, cx: -0.14, hy: -0.09, nx: 0.08 },
  brute: { Rx: 0.2, Rz: 0.26, Re: 0.5, Lx: 0.2, Lz: -0.26, Le: 0.5, ax: -0.07, bX: 0.07, az: 0.08, bZ: -0.08, cx: -0.24, hy: -0.08, nx: 0.04 },
};
const STAFF = { wizard: 1, healer: 1 };

// ---- Actions ----------------------------------------------------------------------------------------
// clip(length, fade in, fade out, [[time, { numbers }], ...]). A number not named keeps doing what the legs or stance say.
function clip(len, fin, fout, keys, more = {}) {
  const tracks = {};
  for (const [t, p] of keys) for (const k in p) (tracks[k] ||= []).push([t, p[k]]);
  return { len, fin, fout, tracks, ...more };
}
const LAND = { ax: -0.1, az: 0.2, bX: 0.12, bZ: -0.28 };
export const CLIPS = {
  // Sword: across, back across, then a lunge
  knight1: clip(0.5, 0.04, 0.2, [[0, { cy: -0.7, cx: 0.02, Rx: 1.35, Rz: 1.15, Re: 1.5, Hx: -0.5, hw: -0.2 }], [0.07, { cy: -0.75, Rz: 1.2, Re: 1.3, Hx: -0.6 }], [0.2, { cy: 0.8, cx: -0.24, Rx: 1.3, Rz: -0.45, Re: 0.12, Hx: -1.45, hw: 0.25, hf: 0.08 }], [0.32, { cy: 0.86, Rz: -0.65, Re: 0.35, Hx: -1.4 }]]),
  knight2: clip(0.5, 0.04, 0.2, [[0, { cy: 0.75, cx: -0.05, Rx: 1.5, Rz: -0.8, Re: 1.7, Hx: -0.9 }], [0.07, { cy: 0.8, Re: 1.6 }], [0.2, { cy: -0.6, cx: -0.18, Rx: 1.35, Rz: 0.85, Re: 0.08, Hx: -1.45, hf: 0.06 }], [0.32, { cy: -0.7, Rz: 1.05, Re: 0.3 }]]),
  knight3: clip(0.55, 0.04, 0.2, [[0, { cy: -0.9, cx: 0.05, Rx: 0.5, Rz: 0.4, Re: 2.0, Hx: -2.2, hf: -0.05 }], [0.09, { cy: -0.95, Re: 2.1, Hx: -2.3 }], [0.2, { cy: 0.55, cx: -0.34, Rx: 1.5, Rz: 0.05, Re: 0.0, Hx: -1.57, hf: 0.2, hy: -0.12 }], [0.32, { cy: 0.5, Hx: -1.57, hf: 0.18 }]]),
  // Axe, two hands: a chop from over the head, then a wide sweep
  warrior1: clip(0.72, 0.05, 0.25, [[0, { cx: 0.22, cy: -0.35, Rx: 2.6, Rz: 0.1, Re: 1.1, Hx: -0.4, Hy: 0.1, two: 1, hy: 0.03 }], [0.1, { cx: 0.32, Rx: 2.8, Re: 1.3, hy: 0.04 }], [0.25, { cx: -0.62, cy: 0.25, Rx: 1.0, Rz: -0.1, Re: 0.2, Hx: -1.15, Hy: 0.05, two: 1, hy: -0.2, hf: 0.1 }], [0.42, { cx: -0.66, Rx: 0.85, hy: -0.22 }]]),
  warrior2: clip(0.72, 0.05, 0.25, [[0, { cy: -1.05, cx: -0.1, hw: -0.35, Rx: 1.1, Rz: 0.9, Re: 0.7, Hx: -1.3, Hy: 0, two: 0.7 }], [0.09, { cy: -1.2, Rz: 1.05 }], [0.27, { cy: 1.05, cx: -0.28, hw: 0.4, Rx: 1.25, Rz: -0.35, Re: 0.15, Hx: -1.45, two: 0.8, hy: -0.12 }], [0.42, { cy: 1.2, Rz: -0.6 }]]),
  // Staff: a jab, and a flick from above
  wizard1: clip(0.5, 0.04, 0.22, [[0, { cy: -0.55, cx: 0.06, Rx: 0.4, Rz: 0.3, Re: 1.8, Hx: 0.35 }], [0.08, { cy: -0.6 }], [0.18, { cy: 0.5, cx: -0.2, Rx: 1.45, Rz: 0.02, Re: 0.1, Hx: -0.95, Lx: -0.5, Lz: -0.5, hf: 0.1 }], [0.3, { cy: 0.45, Rx: 1.4, Hx: -0.85 }]]),
  wizard2: clip(0.5, 0.04, 0.22, [[0, { cy: -0.3, cx: 0.16, Rx: 2.4, Rz: 0.3, Re: 1.2, Hx: 0.7 }], [0.08, { cx: 0.2 }], [0.2, { cy: 0.35, cx: -0.3, Rx: 1.3, Rz: 0, Re: 0.25, Hx: -1.15, Lx: -0.4, Lz: -0.45, hy: -0.06 }], [0.3, { Hx: -1.1 }]]),
  // Daggers: right, left, both
  assassin1: clip(0.34, 0.03, 0.14, [[0, { cy: -0.7, Rx: 1.3, Rz: 1.0, Re: 1.5, Hx: -0.9 }], [0.12, { cy: 0.75, cx: -0.28, Rx: 1.35, Rz: -0.6, Re: 0.25, Hx: -1.4, Lx: -0.3, Lz: -0.5, hf: 0.1 }], [0.2, { cy: 0.8, Rz: -0.75 }]]),
  assassin2: clip(0.34, 0.03, 0.14, [[0, { cy: 0.7, Lx: 1.3, Lz: -1.0, Le: 1.5, Gx: -0.9 }], [0.12, { cy: -0.75, cx: -0.28, Lx: 1.35, Lz: 0.6, Le: 0.25, Gx: -1.4, Rx: -0.3, Rz: 0.5, hf: 0.1 }], [0.2, { cy: -0.8, Lz: 0.75 }]]),
  assassin3: clip(0.4, 0.03, 0.16, [[0, { cx: 0.15, Rx: 2.3, Rz: 0.5, Re: 1.0, Hx: -0.9, Lx: 2.3, Lz: -0.5, Le: 1.0, Gx: -0.9 }], [0.14, { cx: -0.45, Rx: 0.8, Rz: -0.5, Re: 0.2, Hx: -1.3, Lx: 0.8, Lz: 0.5, Le: 0.2, Gx: -1.3, hy: -0.16 }]]),
  // Fists: right, left, then both from over the head into the ground
  brute1: clip(0.66, 0.05, 0.25, [[0, { cy: -0.85, cx: -0.12, hw: -0.25, hf: -0.06, Rx: 0.7, Rz: 0.75, Re: 1.9, Lx: 0.9, Lz: -0.35, Le: 1.3 }], [0.09, { cy: -0.98, Rx: 0.75, Re: 2.0 }], [0.21, { cy: 0.85, cx: -0.4, hw: 0.3, hf: 0.2, hy: -0.13, Rx: 1.62, Rz: -0.22, Re: 0.05, Lx: -0.35, Lz: -0.55, Le: 1.0 }], [0.38, { cy: 0.92, Rx: 1.55, Re: 0.12, hf: 0.18 }]]),
  brute2: clip(0.66, 0.05, 0.25, [[0, { cy: 0.85, cx: -0.12, hw: 0.25, hf: -0.02, Lx: 0.7, Lz: -0.75, Le: 1.9, Rx: 0.9, Rz: 0.35, Re: 1.3 }], [0.09, { cy: 0.98, Lx: 0.75, Le: 2.0 }], [0.21, { cy: -0.85, cx: -0.4, hw: -0.3, hf: 0.2, hy: -0.13, Lx: 1.62, Lz: 0.22, Le: 0.05, Rx: -0.35, Rz: 0.55, Re: 1.0 }], [0.38, { cy: -0.92, Lx: 1.55, Le: 0.12, hf: 0.18 }]]),
  brute3: clip(0.88, 0.05, 0.3, [[0, { cy: 0, cx: 0.12, up: 0, Rx: 2.75, Rz: 0.12, Re: 0.45, Lx: 2.75, Lz: -0.12, Le: 0.45 }], [0.12, { cx: 0.34, nx: 0.1, up: 0.16, hy: 0.02, Rx: 2.95, Lx: 2.95, Re: 0.7, Le: 0.7 }], [0.24, { cx: -0.88, nx: 0.45, up: 0, hy: -0.4, hf: 0.1, Rx: 1.05, Rz: -0.08, Re: 0.08, Lx: 1.05, Lz: 0.08, Le: 0.08, ...LAND, az: 0.3 }], [0.5, { cx: -0.84, hy: -0.38 }]], { still: 1 }),
  // Specials. The first part is the wind-up, which lasts as long as `wind` in config.js
  cast_wizard: clip(1.25, 0.08, 0.35, [[0, { cx: 0.0, hy: -0.12, up: 0 }], [0.4, { cx: 0.3, nx: 0.3, cy: 0, Rx: 2.85, Rz: 0.0, Re: 0.25, Hx: 0.1, two: 1, up: 0.42, hy: 0, ay: 0.12, ap: -0.7, bY: 0.3, bp: -0.9, bZ: -0.25, cape: -0.6 }], [0.56, { cx: -0.5, nx: 0.1, Rx: 1.35, Re: 0.1, Hx: -1.25, two: 0.4, up: 0, hy: -0.26, ay: 0, ap: 0, bY: 0, bp: 0, ...LAND }], [0.85, { cx: -0.45, hy: -0.24 }]], { still: 1 }),
  cast_healer: clip(1.5, 0.1, 0.4, [[0, { up: 0, hy: -0.08 }], [0.4, { cx: -0.2, nx: -0.35, Rx: 0.9, Rz: -0.2, Re: 1.5, Hx: 0, Lx: 0.9, Lz: 0.2, Le: 1.6, up: 0.1 }], [0.6, { cx: 0.26, nx: 0.4, Rx: 1.9, Rz: 1.0, Re: 0.25, Hx: 0.05, Lx: 1.9, Lz: -1.0, Le: 0.25, up: 0.5, hy: 0, ax: 0.06, ay: 0.1, ap: -0.9, bX: -0.02, bY: 0.24, bp: -1.0, bZ: -0.2 }], [1.05, { cx: 0.24, up: 0.45, ay: 0.1, bY: 0.24 }], [1.35, { up: 0, ay: 0, bY: 0, ap: 0, bp: 0 }]], { still: 1 }),
  cast_archer: clip(1.0, 0.08, 0.3, [[0, { hy: -0.05 }], [0.42, { hy: -0.3, hf: -0.08, cx: 0.16, ...LAND, bZ: -0.42 }], [0.5, { hy: -0.3 }], [0.58, { hy: -0.16, hf: 0.05, cx: -0.05 }]], { draw: 0.5 }),
  cast_warrior: clip(0.34, 0.08, 0.04, [[0, { cy: -0.4, hy: -0.1 }], [0.28, { cy: -1.3, hw: -0.4, cx: -0.3, hy: -0.32, Rx: 1.0, Rz: 1.0, Re: 0.4, Hx: -1.4, Hy: 0, two: 0.8, ...LAND }]], { still: 1 }),
  spin: clip(1.0, 0.03, 0.25, [[0, { by: -0.9, up: 0, cy: 0.3, cx: -0.1, Rx: 1.45, Rz: 0.75, Re: 0.05, Hx: -1.57, Hy: 0, Lx: 1.3, Lz: -1.2, Le: 0.15, two: 0, hy: -0.1 }], [0.28, { up: 0.5, cx: 0.05, hy: 0, ay: 0.2, bY: 0.32, ap: -0.7, bp: -0.8 }], [0.55, { by: TAU * 2, up: 0, cx: -0.55, hy: -0.34, ay: 0, bY: 0, ap: 0, bp: 0, Rx: 0.95, Rz: 0.1, Re: 0.1, Hx: -1.2, ...LAND }], [0.75, { by: TAU * 2, cx: -0.5, hy: -0.3 }]], { still: 1, turns: 1 }),
  cast_knight: clip(0.3, 0.05, 0.12, [[0, { cy: -0.2 }], [0.13, { hy: -0.1, Lx: 1.6, Lz: 0.3, Le: 1.2, cx: 0.1 }]]),
  shield: clip(1e9, 0.14, 0.2, [[0, { hy: -0.24, hf: -0.02, cx: -0.2, cy: -0.55, ny: 0.4, iL: 1, LX: -0.1, LY: 1.22, LZ: 0.5, Rx: -0.6, Rz: 0.55, Re: 1.5, Hx: -0.9, ax: -0.06, az: 0.3, bX: 0.12, bZ: -0.36, bp: -0.35 }]]),
  // Down for the monster, up over the head, and away
  cast_brute: clip(1.25, 0.06, 0.3, [[0, { cx: -0.3, cy: 0 }], [0.2, { hy: -0.42, cx: -0.86, nx: 0.45, Rx: 1.25, Rz: 0.02, Re: 0.15, Lx: 1.25, Lz: -0.02, Le: 0.15, ...LAND }], [0.3, { hy: -0.4, cx: -0.8 }], [0.55, { hy: 0, cx: 0.2, nx: 0.25, Rx: 2.75, Rz: 0.12, Re: 0.45, Lx: 2.75, Lz: -0.12, Le: 0.45, az: 0.12, bZ: -0.16 }], [0.75, { cx: 0.3, Rx: 2.85, Lx: 2.85 }]], { still: 1 }),
  heave: clip(0.62, 0.02, 0.28, [[0, { cy: 0, cx: 0.36, hf: -0.06, Rx: 2.75, Rz: 0.12, Re: 0.45, Lx: 2.75, Lz: -0.12, Le: 0.45 }], [0.13, { cx: -0.6, nx: 0.3, hf: 0.22, hy: -0.18, Rx: 1.45, Rz: 0.02, Re: 0.05, Lx: 1.45, Lz: -0.02, Le: 0.05, ...LAND }], [0.32, { cx: -0.62, Rx: 1.1, Lx: 1.1 }]], { still: 1 }),
  cast_assassin: clip(0.14, 0.03, 0.02, [[0, { hy: -0.1 }], [0.1, { hy: -0.4, cx: -0.6, nx: 0.5, Rx: -0.7, Lx: -0.7 }]]),
  dash: clip(0.62, 0.02, 0.24, [[0, { hy: -0.32, cx: -0.85, nx: 0.7, hf: 0.1, Rx: -1.1, Rz: 0.5, Re: 0.2, Hx: -1.3, Lx: -1.1, Lz: -0.5, Le: 0.2, Gx: -1.3, az: 0.5, bZ: -0.6, bY: 0.1, bp: -1.0, cape: -0.9 }], [0.24, { hy: -0.32, cx: -0.8, az: 0.5, bZ: -0.62 }], [0.34, { cx: -0.35, nx: 0.3, Rx: 1.3, Rz: 0.95, Re: 0.1, Hx: -1.4, Lx: 1.3, Lz: -0.95, Le: 0.1, Gx: -1.4, hy: -0.3 }]], { still: 1 }),
  // Reviving: the hand up, from both sides
  rise: clip(1.12, 0, 0.16, [[0, { bx: 1.5, up: 0.17, hy: 0, cx: 0, nx: -0.1, Lx: 0.1, Lz: -0.9, Rx: 0.3, Rz: 0.5, Re: 0.4, two: 0 }], [0.22, { bx: 1.12, up: 0.1, hy: -0.2, cx: -0.45, nx: -0.3, Rx: 1.6, Rz: 0.0, Re: 0.25, Lx: -0.7, Lz: -0.5, Le: 0.1, az: 0.3, bZ: 0.1 }], [0.6, { bx: 0.36, up: 0, hy: -0.48, cx: -0.6, nx: 0.3, Rx: 1.75, Re: 0.15, Lx: -0.3, az: 0.24, bZ: -0.14 }], [0.95, { bx: 0, hy: -0.08, cx: -0.12, nx: 0, Rx: 0.9, Re: 0.6, Lz: -0.3, Lx: 0, ...LAND }]], { still: 1, free: 1 }),
  helpup: clip(1.05, 0.08, 0.25, [[0, { hy: -0.5, cx: -0.6, Rx: 1.1, Re: 0.1, Rz: 0, two: 0, az: 0.34, bZ: -0.42, bp: -0.9 }], [0.25, { hy: -0.42, cx: -0.62, Rx: 1.05, Re: 0.05 }], [0.65, { hy: -0.12, cx: 0.12, Rx: 1.35, Re: 0.75, hf: -0.08, cy: -0.3, bp: -0.3 }], [0.9, { hy: 0, cx: 0, Re: 0.5, bp: 0 }]], { still: 1 }),
  // For the closing scenes
  bigpunch: clip(0.95, 0.05, 0.3, [[0, { cy: -0.9, cx: -0.15, hw: -0.4, hy: -0.16, hf: -0.1, Rx: 0.3, Rz: 0.95, Re: 1.7, Lx: 1.2, Lz: -0.3, Le: 0.6, ...LAND }], [0.13, { cy: -1.25, Rx: 0.2, Re: 1.9 }], [0.23, { cy: 1.1, cx: -0.32, hw: 0.4, hy: -0.12, hf: 0.3, Rx: 1.85, Rz: -0.15, Re: 0.05, Lx: -0.6, Lz: -0.6, Le: 0.8, bZ: -0.5, bp: -0.6 }], [0.55, { cy: 1.2, Rx: 2.0, hf: 0.28 }]], { still: 1 }),
  kick: clip(0.75, 0.05, 0.25, [[0, { hy: -0.08, cx: -0.1, bY: 0.2, bZ: -0.3, Rz: 0.5, Lz: -0.5, two: 0 }], [0.12, { cx: 0.12, bY: 0.72, bZ: 0.12, bp: 0.3, Rx: -0.4, Lx: 0.7 }], [0.22, { hy: -0.03, hf: 0.16, cx: 0.5, nx: -0.25, bY: 0.98, bZ: 0.88, bp: 0.75, Rx: -0.9, Rz: 0.9, Lx: 1.0, Lz: -0.9, Re: 0.4 }], [0.42, { bY: 0.95, bZ: 0.82, cx: 0.46 }], [0.62, { bY: 0, bZ: 0.2, bp: 0, cx: -0.1 }]], { still: 1 }),
};
// Poses that are held for as long as they are asked for: (t since it began, pose, hero)
const wave = (t, f, a, o = 0) => sin(t * f + o) * a;
export const HOLD = {
  work: (t, P, c) => { set(P, { hy: -0.06, cx: -0.16 + wave(t, 2, 0.03), nx: -0.1, two: 0, iL: 1, LX: -0.24 + wave(t, 3.1, 0.07), LY: 1.42 + wave(t, 4.3, 0.09), LZ: 0.5, Hx: STAFF[c] ? -0.35 : -0.6, Rx: 1.25 + wave(t, 4.3, 0.12, 1.5), Rz: 0.2, Re: 0.55 }); },
  search: (t, P, c) => { set(P, { hy: -0.36, cx: -0.52 + wave(t, 1.7, 0.05), cy: wave(t, 2.1, 0.2), nx: -0.1, two: 0, ...LAND, bp: -0.6, bZ: -0.34, iL: 1, LX: -0.2 + wave(t, 5, 0.13), LY: 0.72 + wave(t, 7, 0.07), LZ: 0.62, Rx: 0.9, Rz: 0.35, Re: 0.5, Hx: STAFF[c] ? 0.1 : -0.4 }); },
  channel: (t, P, c) => { set(P, { cx: 0.16, nx: 0.35, two: 0, Rx: 2.2 + wave(t, 2.3, 0.1), Rz: 0.55, Re: 0.35, Lx: 2.2 + wave(t, 2.3, 0.1, 1), Lz: -0.55, Le: 0.35, Hx: STAFF[c] ? 0.1 : -0.4, up: 0.12 + wave(t, 1.9, 0.06), ap: -0.5, bp: -0.5 }); },
  // On one knee, both hands pressing light into the fallen friend
  mendfriend: (t, P) => { const k = max(0, sin(t * 6.2)); set(P, { hy: -0.5, hf: 0.02, cx: -0.62 - k * 0.09, nx: 0.05, two: 0, ax: -0.05, az: 0.36, bX: 0.04, bZ: -0.44, bY: 0.05, bp: -1.15, iL: 1, LX: -0.1, LY: 0.52 - k * 0.07, LZ: 0.62, iR: 1, RX: 0.1, RY: 0.5 - k * 0.07, RZ: 0.6, Hx: -1.2, Gx: -1.2 }); },
  down: (t, P, c, k) => { // knees give way, then over onto the back; `k` is how far along a rescue is
    const f = soft((t - 0.22) / 0.4), g = soft(t / 0.26) * (1 - f), b = 1 - abs(((t - 0.62) * 7) - 1), heave = k * max(0, sin(t * 6.2)) * 0.12;
    set(P, { bx: f * 1.5 + (b > 0 && t > 0.62 ? -b * 0.05 : 0), up: f * 0.17, hy: -g * 0.42 - f * 0.04, cx: -g * 0.5 + f * 0.06 + heave, nx: g * 0.2 - f * 0.12, ny: f * (0.45 + wave(t, 0.9, 0.12)), two: 0, Rx: f * 0.25 + g * 0.6, Rz: 0.25 + f * 0.95, Re: 0.4, Lx: f * 0.75, Lz: -0.2 - f * 0.25, Le: 0.3 + f * 1.45 + wave(t, 1.4, 0.05), Hx: -0.6, az: 0.05 + f * 0.1, ay: f * 0.02, bZ: -f * 0.05, bY: f * 0.26, ax: -f * 0.1, bX: f * 0.08, ap: -f * 0.5, bp: -f * 0.6, cape: 0.1 });
  },
  ghost: (t, P, c) => { set(P, { up: 0.35 + wave(t, 1.6, 0.13), cx: 0.02, nx: 0.05, ay: 0.12, az: -0.12, ap: -1.0, bY: 0.24, bZ: -0.34, bp: -1.1, Rx: 0.25 + wave(t, 1.3, 0.08), Lx: 0.2 + wave(t, 1.3, 0.08, 2), Rz: 0.4, Lz: -0.4 }); },
  fly: (t, P) => { set(P, { two: 0, cx: -0.3, hx: 0, Rx: 1.6 + wave(t, 17, 0.5), Rz: 0.7, Re: 0.4, Lx: 1.6 + wave(t, 15, 0.5, 2), Lz: -0.7, Le: 0.4, az: 0.45 + wave(t, 14, 0.2), ay: 0.35, bZ: 0.25 + wave(t, 13, 0.2, 2), bY: 0.45, nx: -0.4 }); },
  plead: (t, P) => { const k = soft(t / 1.1); HOLD.down(9, P, '', 0); set(P, { cx: -0.62 * k, nx: -0.5 * k, ny: 0.45 * (1 - k), Rx: lerp(0.25, 1.75, k) + wave(t, 5, 0.05), Rz: lerp(1.2, 0.1, k), Re: lerp(0.4, 0.05, k), Hx: -1.2, Lx: -0.6 * k, Lz: -0.5, Le: 0.2 }); },
  beaten: (t, P, c) => { set(P, { hy: -0.52, cx: -0.5 + wave(t, 1.9, 0.05), nx: -0.15 + wave(t, 1.9, 0.05), two: 0, ax: -0.05, az: 0.32, bX: 0.05, bZ: -0.42, bY: 0.05, bp: -1.15, Lx: 0.5, Lz: 0.25, Le: 1.0, Rx: 0.5, Rz: 0.3, Re: 0.3, Hx: STAFF[c] ? 0.1 : -1.1 }); },
  fear: (t, P) => { const k = soft(t / 0.4); set(P, { two: 0, cx: 0.16 * k, nx: -0.1, hy: -0.12 * k, Rx: 1.35 * k, Rz: 0.3, Re: 1.1 + wave(t, 9, 0.08), Lx: 1.35 * k, Lz: -0.3, Le: 1.1 + wave(t, 9, 0.08, 1), Hx: -0.6, az: 0.2 * k, bZ: -0.26 * k }); },
  gloat: (t, P) => { const k = soft(t / 0.9), laugh = max(0, sin(t * 11)) * 0.06 * k; set(P, { two: 0, cx: 0.32 * k + laugh, nx: 0.42 * k + laugh, Rx: 1.1 * k, Rz: 0.2 + 1.05 * k, Re: 0.6, Lx: 1.1 * k, Lz: -0.2 - 1.05 * k, Le: 0.6, Hx: -0.4, ap: 0, bp: 0 }); },
  rise_dark: (t, P) => { HOLD.gloat(9 + t, P); const k = soft(t / 1.2); set(P, { cx: 0.5 * k + wave(t, 31, 0.03), ay: 0.1 * k, bY: 0.22 * k, bZ: -0.2 * k, ap: -1.0 * k, bp: -1.0 * k, Rx: 1.1 + 0.4 * k + wave(t, 27, 0.05), Lx: 1.1 + 0.4 * k + wave(t, 29, 0.05) }); },
  // Weapons out, for the moment everyone comes together
  ready: (t, P, c) => {
    set(P, { hy: -0.13 + wave(t, 2.2, 0.012), ...LAND });
    set(P, { wizard: { Rx: 1.25, Rz: 0.5, Re: 0.5, Hx: -0.3, Lx: 1.2, Lz: -0.55, Le: 0.5, cy: 0.1, cx: -0.08 }, healer: { Rx: 0.9, Rz: 0.5, Re: 0.9, Hx: 0, Lx: 1.5, Lz: -0.35, Le: 0.45, cx: 0.02 }, knight: { cy: -0.45, ny: 0.35, iL: 1, LX: -0.14, LY: 1.2, LZ: 0.46, Rx: 0.9, Rz: 0.95, Re: 1.5, Hx: -0.7, cx: -0.12 }, warrior: { Rx: 0.55, Rz: 0.45, Re: 1.25, Hx: -0.35, Hy: 0.75, two: 1, cx: -0.18, hy: -0.18 }, archer: { aimbow: 1 }, assassin: { hy: -0.28, cx: -0.4, nx: 0.35, Rx: 0.9, Rz: 0.75, Re: 1.2, Hx: -1.1, Lx: 1.25, Lz: 0.25, Le: 1.4, Gx: -1.5 }, brute: { hy: -0.24 + wave(t, 2.2, 0.02), cx: -0.5 + wave(t, 2.2, 0.03), nx: 0.42, Rx: 0.75, Rz: 0.55, Re: 0.85, Lx: 0.75, Lz: -0.55, Le: 0.85, ax: -0.16, bX: 0.16 } }[c]);
  },
  // Each hero celebrates in their own way
  win: (t, P, c) => {
    const k = soft(t / 0.55), u = max(0, 1 - abs(t - 0.45) * 3.4), b = wave(t, 2.1, 0.02), pump = max(0, sin(t * 5.2));
    if (c === 'wizard') set(P, { up: u * 0.35, cx: 0.2 * k + b, nx: 0.28 * k, cy: 0.25 * k, Rx: 2.95 * k, Rz: 0.12, Re: 0.08, Hx: wave(t, 3, 0.16), Lx: 0.5 * k, Lz: -0.95 * k, Le: 1.4 * k, az: 0.16, bZ: -0.14 });
    if (c === 'knight') set(P, { cx: 0.12 * k + b, nx: 0.25 * k, cy: 0.35 * k, Rx: 2.85 * k, Rz: 0.2, Re: 0.06, Hx: -1.5 * k - 0.1, Lx: 0.5 * k, Lz: -0.3, Le: 1.4 * k, az: 0.26, bZ: -0.18, ax: -0.08, bX: 0.1 });
    if (c === 'warrior') set(P, { hy: -0.12 * k, cx: 0.16 * k + pump * 0.08 + b, nx: 0.4 * k, two: 0, Rx: 2.3 * k + pump * 0.45, Rz: 0.75 * k, Re: 0.55 - pump * 0.3, Hx: -0.6, Hy: 0, Lx: 1.35 * k, Lz: -1.0 * k, Le: 1.95 * k + pump * 0.15, ax: -0.18, bX: 0.18 });
    if (c === 'archer') set(P, { cy: -0.45 * k, ny: 0.5 * k, cz: -0.05, Lx: 0.3 * k, Lz: -0.42, Le: 0.4, Gx: -1.35 * k, iR: k, RX: 0.16 + soft((t - 1.3) / 0.25) * soft((1.9 - t) / 0.3) * 0.3, RY: 1.93, RZ: 0.2 + soft((t - 1.3) / 0.25) * soft((1.9 - t) / 0.3) * 0.35, hs: 0.05 * k, hz: 0.07 * k, az: 0.14, ax: 0.1 * k, bZ: -0.02, ap: -0.1 }); // a salute from the brow
    if (c === 'healer') set(P, { up: 0.14 * k + wave(t, 1.6, 0.05) * k, cx: 0.16 * k + b, nx: 0.3 * k, Rx: 1.7 * k, Rz: 0.75 * k, Re: 0.35, Hx: 0.05, Lx: 1.75 * k + wave(t, 1.8, 0.08), Lz: -0.75 * k, Le: 0.35, ap: -0.7 * k, bp: -0.8 * k, bY: 0.1 * k, bZ: -0.1 });
    if (c === 'brute') { // beats its chest, then roars with both fists in the air
      const u = t % 3.6, roar = soft((u - 2.0) / 0.3) * soft((3.4 - u) / 0.3), beat = (o) => 0.36 + max(0, sin(u * 11 + o)) * 0.24;
      set(P, { two: 0, hy: -0.12 * k, cx: lerp(0.04, 0.3, roar) * k, nx: lerp(0.12, 0.4, roar) * k, cy: sin(u * 11) * 0.09 * (1 - roar) * k, ax: -0.16, bX: 0.16, iR: k * (1 - roar), RX: 0.17, RY: 1.5, RZ: beat(0), iL: k * (1 - roar), LX: -0.17, LY: 1.5, LZ: beat(PI), Rx: 1.9 + wave(t, 19, 0.05), Rz: 0.95, Re: 0.75, Lx: 1.9 + wave(t, 17, 0.05), Lz: -0.95, Le: 0.75 });
    }
    if (c === 'assassin') { const f = soft(t / 0.62); set(P, { by: 0, bx: t < 0.62 ? f * TAU : 0, up: t < 0.62 ? sin(f * PI) * 1.1 + (1 - cos(f * TAU)) * 0.8 : 0, hy: -0.46 * soft((t - 0.5) / 0.2), cx: -0.5, nx: 0.55, ax: -0.05, az: 0.36, bX: 0.32, bZ: -0.3, bp: -0.8, Rx: -0.9, Rz: 0.75, Re: 0.25, Hx: -1.3, iL: t > 0.6 ? 1 : 0, LX: -0.12, LY: 0.2, LZ: 0.5, Lx: 1.3, Le: 0.2, Gx: 0 }); } // a flip into a three-point landing
  },
};
function set(P, o) { for (const k in o) P[k] = o[k]; }

export function play(h, name, speed = 1) { const c = CLIPS[name]; if (c) h.clip = { c, t: 0, speed, name }; }
export function stop(h, name) { if (h.clip && (!name || h.clip.name === name)) h.clip = null; }
function sample(tr, t) {
  if (t <= tr[0][0]) return tr[0][1];
  for (let i = 1; i < tr.length; i++) if (t < tr[i][0]) return lerp(tr[i - 1][1], tr[i][1], soft((t - tr[i - 1][0]) / (tr[i][0] - tr[i - 1][0])));
  return tr[tr.length - 1][1];
}

// ---- Legs -------------------------------------------------------------------------------------------
// Where a foot is at step phase u: on the ground it slides back exactly as fast as the hero moves forward.
function step(u, reach, duty, lift, run, o) {
  u -= Math.floor(u);
  const heel = lerp(0.05, 0.12, run);
  if (u < duty) { const s = u / duty, off = max(0, (s - 0.55) / 0.45) ** 2; o.d = reach * (1 - 2 * s); o.y = off * heel; o.p = 0.3 * max(0, 1 - s * 5) - off * lerp(0.45, 0.85, run); }
  else { const s = (u - duty) / (1 - duty); o.d = -reach * cos(PI * s) * (1 + 0.12 * sin(PI * s)); o.y = heel * (1 - s) + lift * sin(PI * s ** 0.72); o.p = lerp(-0.85 * run - 0.25, 0.3, soft(s * 1.1)); }
  return o;
}
function leg(hip, knee, foot, x, y, z, pitch, tilt) {
  const D = clamp(hypot(x, y, z), 0.24, THIGH + SHIN - 0.006), a = atan2(z, hypot(x, y)), up = acos(clamp((THIGH * THIGH + D * D - SHIN * SHIN) / (2 * THIGH * D), -1, 1)), bend = acos(clamp((THIGH * THIGH + SHIN * SHIN - D * D) / (2 * THIGH * SHIN), -1, 1)) - PI;
  hip.rotation.set(a + up - tilt, 0, atan2(x, -y)); knee.rotation.x = bend; foot.rotation.x = pitch - (a + up) - bend;
}
// ---- Arms -------------------------------------------------------------------------------------------
const UP = 0.36, LOW = -HAND + 0.02, V = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0);
function reach(arm, elbow, target, side, k) { // target in chest space; the elbow points down, back and out
  V.copy(target).sub(arm.position); const D = clamp(V.length() / arm.scale.x, 0.16, UP + LOW - 0.004); V.normalize();
  Y.copy(V).negate(); Z.set(side * 0.55, -0.75, 0.6); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z);
  const lift = acos(clamp((UP * UP + D * D - LOW * LOW) / (2 * UP * D), -1, 1)), bend = PI - acos(clamp((UP * UP + LOW * LOW - D * D) / (2 * UP * LOW), -1, 1));
  Q.setFromRotationMatrix(M.makeBasis(X, Y, Z)).multiply(Q2.setFromAxisAngle(AX, -lift));
  arm.quaternion.slerp(Q, k); elbow.rotation.x = lerp(elbow.rotation.x, bend, k);
}

const FA = {}, FB = {}, T = new THREE.Vector3(), P = {};
/** One frame of one hero. `p`: x, y (feet), z, yaw (where they aim), st, act, shield, and for the scenes
 *  face, pose, poseT, tumble. `ground` is the height of the floor here. */
export function poseHero(h, p, dt, time, ground) {
  // How it really moves
  let dx = p.x - (h.px ?? p.x), dz = p.z - (h.pz ?? p.z); if (hypot(dx, dz) > 2.5) { dx = dz = 0; h.yaw = p.face ?? p.yaw; h.vx = h.vz = h.spinV = 0; }
  h.px = p.x; h.pz = p.z;
  if (dt > 0) { const k = ease(15, dt); h.vx = lerp(h.vx || 0, dx / dt, k); h.vz = lerp(h.vz || 0, dz / dt, k); }
  const sp = (h.sp = min(11, hypot(h.vx || 0, h.vz || 0))), moving = soft((sp - 0.25) / 1.1), run = soft((sp - 2.2) / 2.8), way = atan2(-h.vx, -h.vz);

  // Which way the body faces: where it runs, or at the enemy while fighting
  h.aimT = max(0, (h.aimT || 0) - dt); h.faceT = max(0, (h.faceT || 0) - dt);
  const fight = h.aimT > 0 || p.shield, was = h.yaw ?? p.yaw, floats = p.st === 'ghost', busy = p.act || p.pose;
  const want = p.face !== undefined ? p.face : h.faceT > 0 ? h.face : fight || p.act ? p.yaw : sp > 0.7 ? way : was;
  // Standing still, the feet follow once the head has looked far enough to one side for a moment
  const over = p.st === 'up' && !busy && p.face === undefined && !fight && sp < 0.5 ? abs(wrap(p.yaw - was)) : 0; h.lookT = over > 1.15 ? (h.lookT || 0) + dt : 0; if (h.lookT > 0.35) h.pivot = 1; if (over < 0.12) h.pivot = 0;
  // The body turns like something with weight: it starts to turn, swings round and settles, instead of snapping
  const aimed = h.pivot ? p.yaw : want, w = fight || h.faceT > 0 ? 24 : h.pivot ? 7 : p.face !== undefined ? 14 : 17, most = fight || h.faceT > 0 ? 30 : h.pivot ? 4.2 : 15, left = min(dt, 0.1), n = Math.ceil(left / 0.012) || 1, gap = wrap(aimed - was);
  let y = -gap, v = h.spinV || 0; for (let i = 0; i < n; i++) { const d = left / n; v += (-w * w * y - 2 * w * v) * d; v = clamp(v, -most, most); y += v * d; }
  h.spinV = v; h.yaw = wrap(aimed + y); h.turnV = lerp(h.turnV || 0, dt > 0 ? wrap(h.yaw - was) / dt : 0, ease(10, dt)); const ahead = clamp(wrap(aimed - h.yaw), -0.9, 0.9);
  h.root.position.set(p.x, p.y, p.z); h.root.rotation.y = h.yaw;

  // Running sideways or backwards while aiming: the hips turn toward the run, the chest stays on target
  let off = sp > 0.3 ? wrap(way - h.yaw) : 0; h.back = abs(off) > (h.back ? 1.45 : 1.95); if (h.back) off = wrap(off + PI);
  h.hw = lerp(h.hw || 0, clamp(off, -0.95, 0.95) * moving, ease(11, dt)); const rest = off - h.hw, dir = h.back ? -1 : 1;

  set(P, ZERO); P.aimbow = 0; const S = STAND[h.cls]; set(P, S);
  const stride = 0.9 + 0.36 * sp, duty = lerp(0.62, 0.31, run), A = (stride * duty) / 2;
  const last = h.u ?? 0; h.u = last + (dir * sp * dt) / (stride * h.size); h.struck = 0;
  if (moving > 0.6) { const n = Math.floor(h.u * 2), o = Math.floor(last * 2); if (n !== o) h.struck = n & 1 ? 1 : -1; } // a foot just came down: 1 right, -1 left
  step(h.u, A, duty, lerp(0.09, 0.3, run), run, FA); step(h.u + 0.5, A, duty, lerp(0.09, 0.3, run), run, FB);
  const swing = clamp((FA.d - FB.d) / (2 * A || 1), -1, 1) * dir * moving, under = -0.05 * run, idle = 1 - moving, breath = sin(time * 1.7 + h.root.id);
  for (const [f, x, y, z, t] of [[FA, 'ax', 'ay', 'az', 'ap'], [FB, 'bX', 'bY', 'bZ', 'bp']]) { P[x] = P[x] * idle - sin(rest) * f.d * moving; P[y] = f.y * moving; P[z] = P[z] * idle + (cos(rest) * f.d + under) * moving; P[t] = f.p * moving * (h.back ? 0.5 : 1); }
  P.hy = P.hy * idle - 0.035 - run * 0.05 * moving - lerp(-0.018, 0.05, run) * cos(4 * PI * (h.u - duty / 2)) * moving;
  P.hs = idle * sin(time * 0.55 + h.root.id) * 0.022 + swing * 0.02; P.hz = -swing * 0.05 + idle * sin(time * 0.55 + h.root.id) * 0.025;
  // Turning on the spot: the feet lift and step round one after the other
  { const t = (h.pace = lerp(h.pace || 0, (1 - moving) * soft((abs(h.turnV) - 0.5) / 1.6) * (p.st === 'up' && !p.pose ? 1 : 0), ease(12, dt))); if (t > 0.01) { h.pacer = (h.pacer || 0) + dt * (1.5 + abs(h.turnV) * 0.22); for (const [side, x, y, z, q] of [[0, 'ax', 'ay', 'az', 'ap'], [0.5, 'bX', 'bY', 'bZ', 'bp']]) { const u = (h.pacer + side) % 1, up = u < 0.5 ? sin(u * 2 * PI) : 0, s = Math.sign(h.turnV); P[y] += up * 0.1 * t; P[q] -= up * 0.35 * t; P[z] += cos(u * 2 * PI) * 0.07 * t * (side ? -s : s); P[x] += up * 0.02 * t * (side ? 1 : -1); } P.hy -= 0.03 * t; } }
  P.hw = P.hw * idle + h.hw - swing * 0.17; P.hx = -run * 0.06 * dir;
  const lean = (h.lean = lerp(h.lean || 0, clamp((sp - (h.was || 0)) / (dt || 1), -30, 30) * 0.01, ease(5, dt))); h.was = sp;
  P.cx += -lerp(0.03, 0.25, run) * moving * dir - lean + breath * 0.014 * idle + run * 0.03 * cos(4 * PI * h.u); P.cy = P.cy * idle - h.hw - (fight ? 0 : 0) + swing * (0.17 + 0.22 * run); P.cz = -P.hz * 0.8;
  if (h.cls === 'brute') { P.hy -= 0.045 * moving * (1 + cos(4 * PI * (h.u - duty / 2))); P.hz -= swing * 0.07; P.hs += swing * 0.035; P.cz = -P.hz * 0.8 + swing * 0.05; } // all its weight goes into every step
  P.bz = clamp(h.turnV * sp * 0.013, -0.24, 0.24) * (fight ? 0.3 : 1); if (!fight) P.cy += ahead * 0.38;
  // Arms swing against the legs, bent more the faster it goes, and less with a heavy weapon
  const heavy = h.cls === 'knight' || h.cls === 'assassin' ? 0.6 : h.cls === 'warrior' ? 0.25 : STAFF[h.cls] ? 0.5 : 1, amp = lerp(0.42, 0.85, run) * moving;
  P.Rx = lerp(P.Rx, heavy < 1 ? P.Rx : 0.05, run) + swing * amp * heavy; P.Re = lerp(P.Re, h.cls === 'warrior' ? 1.25 : STAFF[h.cls] ? 1.0 : 1.35, run * moving) + swing * 0.25 * run * heavy;
  P.Lx = lerp(P.Lx, 0.05, run) - swing * amp * (h.cls === 'warrior' ? 0 : 1); P.Le = lerp(P.Le, h.cls === 'knight' ? 1.3 : 1.4, run * moving) - swing * 0.25 * run;
  P.Rz += run * 0.06; P.Lz -= run * 0.06;
  if (STAFF[h.cls]) P.Hx += run * 0.5 * moving; else if (h.cls === 'knight' || h.cls === 'assassin') P.Hx = lerp(P.Hx, -1.7, run * moving); if (h.cls === 'assassin') P.Gx = lerp(P.Gx, -1.7, run * moving);
  // The head looks where the camera looks, as far as a neck can
  h.look = lerp(h.look || 0, p.face !== undefined || p.st !== 'up' ? 0 : clamp(wrap(p.yaw - h.yaw), -1.05, 1.05) * (abs(wrap(p.yaw - h.yaw)) > 2.4 ? 0 : 1), ease(6, dt));
  P.nx += -P.cx * 0.65; P.ny += h.look - (P.cy + P.hw) * 0.85 + idle * sin(time * 0.37 + h.root.id * 2) * 0.12;

  // In the air
  const high = p.y - ground > 0.12 && p.st === 'up' && !p.pose; if (h.air && !high) h.land = 1; h.air = high;
  h.fly = lerp(h.fly || 0, high ? 1 : 0, ease(high ? 16 : 12, dt)); h.land = max(0, (h.land || 0) - dt * 3.6);
  if (h.fly > 0.01) { const k = h.fly; for (const [n, v] of [['ay', 0.34], ['az', 0.26], ['ap', -0.2], ['bY', 0.2], ['bZ', -0.34], ['bp', -1.0], ['cx', -0.16], ['Lz', -0.95], ['Lx', 0.5], ['Rz', 0.7]]) P[n] = lerp(P[n], v, k); }
  if (h.land > 0) { const k = sin(min(1, (1 - h.land) * 1.6 + 0.25) * PI) * h.land; P.hy -= k * 0.26; P.cx -= k * 0.22; }

  // Archers keep the bow up between shots and pull the next arrow back
  h.sinceShot = (h.sinceShot ?? 9) + dt;
  const drawn = h.clip?.c.draw ? (h.clip.t < h.clip.c.draw ? soft(h.clip.t / h.clip.c.draw) * 1.15 : 0) : soft((h.sinceShot - 0.12) / 0.38);

  // The current action, then anything held
  if (h.clip) {
    const q = h.clip, c = q.c; q.t += dt * q.speed;
    if (q.t >= c.len) h.clip = null;
    else {
      const w = min(1, c.fin ? q.t / c.fin : 1, (c.len - q.t) / c.fout), legs = c.still ? 1 : 1 - moving;
      for (const n in c.tracks) P[n] = lerp(P[n], sample(c.tracks[n], q.t), n === 'by' ? 1 : /^(a|b)[xyzpXYZ]$/.test(n) && n !== 'bx' && n !== 'by' && n !== 'bz' ? w * (c.free ? 1 : legs) : w);
      if (c.turns && w < 1 && q.t > c.len / 2) P.by = 0;
    }
  }
  const hold = p.pose || (p.st === 'down' ? 'down' : floats ? 'ghost' : p.ritual ? 'channel' : p.act === 'revive' ? 'mendfriend' : p.act === 'search' || p.act === 'rune' || p.act === 'place' ? 'search' : p.act ? 'work' : '');
  if (hold !== h.held) { h.keep = h.held === undefined ? null : { ...h.prev }; h.held = hold; h.heldT = 0; }
  h.heldT += dt;
  if (hold) HOLD[hold]?.(p.poseT ?? h.heldT, P, h.cls, p.helped ? 1 : 0);
  if (p.shield) { h.wall = min(1, (h.wall || 0) + dt * 8); } else h.wall = max(0, (h.wall || 0) - dt * 5);
  if (h.wall > 0) for (const n in CLIPS.shield.tracks) { const foot = /^(ax|az|bX|bZ|bp)$/.test(n); P[n] = lerp(P[n], CLIPS.shield.tracks[n][0][1], h.wall * (foot ? 1 - moving : 1)); }
  if (h.keep && h.heldT < 0.22 && hold !== 'fly') { const k = soft(h.heldT / 0.22); for (const n in ZERO) if (n !== 'by') P[n] = lerp(h.keep[n] ?? P[n], P[n], k); } // no snapping between poses
  const bow = h.cls === 'archer' && (P.aimbow || ((h.aimT > 0 || h.clip?.c.draw) && !hold));
  h.bow = lerp(h.bow || 0, bow ? 1 : 0, ease(18, dt)); if (h.bow > 0.02) aim(P, h.bow, P.aimbow ? 1 : drawn);
  h.prev = Object.assign(h.prev || {}, P);
  apply(h, p, P, dt, time, { sp, run, moving, drawn: h.bow > 0.6 ? (P.aimbow ? 1 : drawn) : 0 });
}
function aim(P, k, d) {
  for (const [n, v] of [['cy', P.cy - 0.95], ['ny', P.ny + 0.85], ['nz', -0.06], ['iL', 1], ['LX', -0.05], ['LY', 1.52], ['LZ', 0.74], ['iR', 1], ['RX', lerp(0.0, 0.17, d)], ['RY', lerp(1.46, 1.55, d)], ['RZ', lerp(0.52, -0.02, d)], ['Gx', 0]]) P[n] = lerp(P[n], v, k);
}
function apply(h, p, P, dt, time, s) {
  const b = h.body;
  if (p.tuck) { // curled up for a roll
    const k = p.tuck; for (const [n, v] of [['cx', -1.15], ['hx', -0.35], ['nx', -0.7], ['cy', 0], ['cz', 0], ['ax', -0.14], ['bX', 0.14], ['ay', 0.62], ['bY', 0.56], ['az', -0.42], ['bZ', -0.34], ['ap', 0], ['bp', 0], ['Lx', 0.7], ['Rx', 0.7], ['Lz', -0.2], ['Rz', 0.2], ['Le', 1.7], ['Re', 1.7], ['iL', 0], ['iR', 0], ['two', 0], ['up', 0]]) P[n] = lerp(P[n], v, k);
  }
  b.rotation.set(P.bx, P.by, P.bz); b.position.set(0, P.up * h.size, 0);
  if (p.tumble !== undefined) { b.rotation.x = p.tumble; b.position.set(0, p.centre + (h.size - 1) * 0.35 - h.size * cos(p.tumble), -h.size * sin(p.tumble)); } // thrown through the air, turning about the middle
  h.hips.position.set(P.hs, HIP + P.hy, -P.hf); h.hips.rotation.set(P.hx, P.hw, P.hz);
  h.chest.rotation.set(P.cx, P.cy, P.cz); h.head.rotation.set(clamp(P.nx, -0.8, 0.8), clamp(P.ny, -1.2, 1.2), P.nz);
  const hip = HIP + P.hy;
  leg(h.legL, h.kneeL, h.footL, P.ax, SOLE + P.ay - hip, P.az - P.hf, P.ap, P.hx); leg(h.legR, h.kneeR, h.footR, P.bX, SOLE + P.bY - hip, P.bZ - P.hf, P.bp, P.hx);
  h.armL.rotation.set(P.Lx, P.Ly, P.Lz); h.armR.rotation.set(P.Rx, P.Ry, P.Rz); h.elbowL.rotation.x = P.Le; h.elbowR.rotation.x = P.Re;
  if (P.iL > 0.01 || P.iR > 0.01 || P.two > 0.01) {
    h.root.updateMatrixWorld(true);
    if (P.iR > 0.01) reach(h.armR, h.elbowR, h.chest.worldToLocal(b.localToWorld(T.set(P.RX, P.RY, -P.RZ))), 1, P.iR);
    if (P.iL > 0.01) reach(h.armL, h.elbowL, h.chest.worldToLocal(b.localToWorld(T.set(P.LX, P.LY, -P.LZ))), -1, P.iL);
  }
  h.handR.rotation.set(STAFF[h.cls] ? P.Hx - (P.cx + P.Rx + P.Re) : P.Hx, P.Hy, P.Hz); h.handL.rotation.set(P.Gx, P.Gy, P.Gz);
  if (h.bow > 0.02) { // the bow stands upright, square to the arrow
    h.handL.parent.updateWorldMatrix(true, false); Y.set(sin(h.root.rotation.y), 0, cos(h.root.rotation.y)); Z.set(0, 1, 0); X.crossVectors(Y, Z);
    Q.setFromRotationMatrix(M.makeBasis(X, Y, Z)); h.handL.parent.getWorldQuaternion(Q2).invert(); h.handL.quaternion.slerp(Q2.multiply(Q), h.bow);
  }
  const free = h.held === 'mendfriend' || h.held === 'fly' || h.held === 'plead' || h.clip?.name === 'helpup' || (h.clip?.name === 'rise' && h.clip.t < 0.8); for (const o of [h.handR, h.handL]) o.children[0].scale.setScalar(free ? 1e-4 : 1); // hands free for a friend
  if (P.two > 0.01) { h.armR.updateWorldMatrix(true, true); reach(h.armL, h.elbowL, h.chest.worldToLocal(h.handR.localToWorld(STAFF[h.cls] ? T.set(0, 0.24, 0) : T.set(0, 0, -0.42))), -1, P.two); }
  // Cloth: the skirt gives way to each knee, the cape swings behind like a weight on a string
  const m = h.skirtMorph; if (m) { const l = [h.legL.rotation.x + P.hx, h.legR.rotation.x + P.hx], f = [P.az - P.hf, P.bZ - P.hf]; for (let i = 0; i < 2; i++) { m[i] = STAFF[h.cls] || h.cls === 'assassin' ? clamp(l[i] * 1.2, 0, 1.6) : clamp(l[i] * 0.85 - 0.1, 0, 1.25); m[i + 2] = clamp(-f[i] * 1.5 - 0.1 + s.run * 0.3, 0, 1.2); } }
  const aimAt = -0.05 - s.sp * 0.075 + P.cape - max(0, P.bx) * 0.05; h.capeV = ((h.capeV || 0) + (aimAt - (h.capeA || 0)) * 70 * min(dt, 0.04)) * Math.exp(-7 * min(dt, 0.04)); h.capeA = clamp((h.capeA || 0) + h.capeV * min(dt, 0.04), -1.5, 0.12);
  h.cape.rotation.x = min(0.1, h.capeA - P.cx * 0.6); if (h.capeMorph) { h.capeMorph[0] = clamp(-h.capeA * 0.8, 0, 1); h.capeMorph[1] = sin(time * (3 + s.run * 6)) * (0.35 + s.run * 0.9); }
  if (h.nock) { h.nock.visible = s.drawn > 0.25; h.nock.position.set(0.06, lerp(1.46, 1.55, s.drawn), -lerp(0.5, 0.02, s.drawn) - 0.42); }
}

// ---- The Grave King -----------------------------------------------------------------------------------
import { BOSS } from './models.js';
export function poseKing(o, e, dt, time) {
  const sp = dt > 0 ? min(6, hypot(e.x - (o.px ?? e.x), e.z - (o.pz ?? e.z)) / dt) : 0; o.px = e.x; o.pz = e.z;
  o.sp = lerp(o.sp || 0, sp, ease(6, dt)); o.u = (o.u || 0) + (o.sp * dt) / 4.6; o.age = min(1, (o.age ?? 0) + dt / 1.8); o.pop = max(0, (o.pop || 0) - dt);
  const mv = soft(o.sp / 1.5), sL = sin(o.u * TAU), cL = cos(o.u * TAU), k = o.do, t = k ? (k.t += dt) : 0; if (k && t > k.len) o.do = null;
  let hy = -0.12 - abs(sL) * 0.1 * mv + sin(time * 1.3) * 0.03, cx = -0.2, cy = sL * 0.16 * mv, L = 0.25 - sL * 0.5 * mv, R = 0.25 + sL * 0.5 * mv, eL = 0.55, eR = 0.55, out = 0.28 + sin(time * 1.3) * 0.02, nx = 0.12;
  if (k?.k === 'slam') { const up = soft(t / (k.hit * 0.72)), hit = soft((t - k.hit * 0.82) / (k.hit * 0.18)), back = soft((t - k.hit - 0.45) / 0.6), w = up * (1 - back); cx = lerp(cx, lerp(0.42, -0.85, hit), w); L = R = lerp(L, lerp(2.9, 0.75, hit), w); eL = eR = lerp(eL, lerp(0.9, 0.1, hit), w); out = lerp(out, 0.05, w); hy -= hit * 0.5 * (1 - back); nx = lerp(nx, lerp(-0.2, 0.45, hit), w); }
  let lift = 0, tilt = sL * 0.07 * mv + sin(time * 0.9) * 0.02; R -= 0.12; eR = 0.3; // the club drags, and he rolls from foot to foot
  if (k?.k === 'orbs') { const up = soft(t / 0.6), hit = soft((t - k.hit * 0.62) / 0.2), back = soft((t - k.hit * 0.62 - 0.5) / 0.5), w = up * (1 - back); cy = lerp(cy, lerp(0.75, -0.6, hit), w); cx = lerp(cx, lerp(0.3, -0.5, hit), w); L = lerp(L, lerp(2.9, 1.35, hit), w); eL = lerp(eL, lerp(0.7, 0.05, hit), w); nx = lerp(nx, lerp(0.35, 0.3, hit), w); }
  if (k?.k === 'stomp') { const up = soft(t / (k.hit * 0.75)), hit = soft((t - k.hit * 0.86) / (k.hit * 0.14)), back = soft((t - k.hit - 0.4) / 0.5), w = up * (1 - back); lift = up * (1 - hit) * 1.05; tilt += lift * 0.16; cx = lerp(cx, lerp(0.3, -0.7, hit), w); out = lerp(out, lerp(1.35, 0.7, hit), w); L = R = lerp(L, lerp(0.5, 0.2, hit), w); hy -= hit * 0.38 * (1 - back); nx = lerp(nx, lerp(0.4, 0.5, hit), w); }
  if (k?.k === 'grip') { const h = k.hit, reach = soft(t / 0.35), up = soft((t - h * 0.62) / (h * 0.22)), hit = soft((t - h * 0.88) / (h * 0.12)), back = soft((t - h - 0.5) / 0.6), w = reach * (1 - back), sh = sin(t * 37) * 0.04 * (1 - up); cx = lerp(cx, lerp(lerp(0.22, 0.45, up), -0.9, hit), w); L = lerp(L, lerp(lerp(1.5 + sh, 2.9, up), 0.75, hit), w); R = lerp(R, lerp(lerp(1.4 - sh, 2.9, up), 0.75, hit), w); eL = eR = lerp(eL, lerp(lerp(0.25, 0.9, up), 0.1, hit), w); out = lerp(out, lerp(0.85, 0.05, up), w); hy -= hit * 0.55 * (1 - back) + reach * (1 - up) * 0.2; nx = lerp(nx, lerp(0.35, 0.45, hit), w); }
  if (k?.k === 'roar') { const w = soft(t / 0.35) * soft((k.len - t) / 0.4); cx = lerp(cx, 0.5, w) + sin(t * 42) * 0.02 * w; out = lerp(out, 1.25, w); L = R = lerp(L, 0.6, w); nx = lerp(nx, 0.6, w); hy -= 0.15 * w; }
  const fall = k?.k === 'die' ? t : 0; if (fall) { const a = soft(fall / 0.8); hy -= a * 0.85; cx = lerp(cx, -0.75, a); L = R = 0.2; out = 0.5; nx = -0.5; }
  o.root.position.set(e.x, e.y - (1 - soft(o.age)) * 5.6 - (fall > 1.1 ? (fall - 1.1) ** 2 * 3.5 : 0), e.z);
  o.yaw = (o.yaw ?? e.yaw) + wrap(e.yaw - (o.yaw ?? e.yaw)) * ease(4, dt); o.root.rotation.y = o.yaw;
  o.hips.position.y = BOSS.hip + hy; o.hips.position.x = -cL * 0.12 * mv; o.chest.rotation.set(cx, cy, cL * 0.06 * mv + tilt); o.head.rotation.x = nx; o.chest.scale.setScalar(1 + o.pop * 0.25);
  o.armL.rotation.set(L, 0, -out); o.armR.rotation.set(R, 0, out); o.elbowL.rotation.x = eL; o.elbowR.rotation.x = eR;
  for (const [hip, knee, foot, s, c] of [[o.legL, o.kneeL, o.footL, sL, cL], [o.legR, o.kneeR, o.footR, -sL, -cL]]) {
    const y = -(BOSS.hip + hy) + BOSS.sole + max(0, c) * 0.42 * mv + (hip === o.legR ? lift : 0), z = s * 0.72 * mv + (hip === o.legR ? lift * 0.35 : 0), D = min(hypot(y, z), BOSS.thigh + BOSS.shin - 0.01), a = atan2(z, -y), up = acos(clamp((BOSS.thigh ** 2 + D * D - BOSS.shin ** 2) / (2 * BOSS.thigh * D), -1, 1)), bend = acos(clamp((BOSS.thigh ** 2 + BOSS.shin ** 2 - D * D) / (2 * BOSS.thigh * BOSS.shin), -1, 1)) - PI;
    hip.rotation.set(a + up, 0, 0); knee.rotation.x = bend; foot.rotation.x = -(a + up) - bend;
  }
  const n = Math.floor(o.u * 2); o.stomped = o.n !== undefined && n !== o.n && mv > 0.5; o.n = n;
}
// Something loose on a spring: it lags, overshoots a little and settles
function sway(f, key, to, stiff, damp, dt) {
  const v = key + 'V'; f[key] ??= to; f[v] ??= 0;
  for (let left = min(dt, 0.1); left > 0; left -= 1 / 60) { const h = min(left, 1 / 60); f[v] += ((to - f[key]) * stiff - f[v] * damp) * h; f[key] += f[v] * h; }
  return f[key];
}
const CLAW = [[1, 1, 0], [-1, 0, 1], [0, 1, 1]]; // which way she twists, and which arms strike
/** The witch in flight. s: fwd and side speed, turn rate, vy, air (metres up), slump and laugh 0 to 1, scream 0 to 1,
 *  claw { k, n } or null, chase 0 to 1 (how close her prey is), gaze (where it is, from her own point of view). */
export function flyWitch(o, s, dt, time) {
  const f = (o.f ||= {}), free = 1 - s.slump, awake = free * (1 - s.laugh), up = s.air > 0.25 ? clamp(s.vy * 0.06, -1, 0.75) : 0, wild = max(s.laugh, s.scream);
  const lean = sway(f, 'lean', (clamp(s.fwd * 0.062, -0.28, 0.62) - up * 0.75) * awake * (1 - s.scream * 1.3) + s.slump * 0.55 - s.laugh * 0.2, 90, 13, dt);
  const bank = sway(f, 'bank', (clamp(s.turn * 0.1, -0.5, 0.5) - clamp(s.side * 0.055, -0.4, 0.4)) * awake, 70, 11, dt);
  const trail = sway(f, 'trail', clamp(s.fwd * 0.07, -0.35, 0.72) - up * 0.45 - s.slump * 0.3, 42, 7, dt), swing = sway(f, 'swing', clamp(s.turn * -0.12 - s.side * 0.05, -0.6, 0.6), 34, 5.5, dt);
  const hover = sway(f, 'hover', 0.42 + min(0.22, Math.abs(s.fwd) * 0.03) - s.slump * 0.42 + s.laugh * 0.2 + s.scream * 0.3, 40, 9, dt) + sin(time * 1.9) * 0.07 * free;
  let twist = 0, dip = 0, hitA = 0, windA = 0, side = 0, R0 = 0, L0 = 0;
  if (s.claw) { const k = s.claw.k; [side, R0, L0] = CLAW[s.claw.n] || CLAW[0]; const back = 1 - soft((k - 0.66) / 0.34); windA = soft(k / 0.4) * back; hitA = soft((k - 0.42) / 0.13) * back; twist = side * (-0.65 * windA + 1.5 * hitA); dip = (side ? 0.1 : 0.42) * windA - (side ? 0.2 : 0.75) * hitA; }
  const a = -lean - (side ? 0.18 : 0.4) * hitA + (side ? 0 : 0.25) * windA * (1 - hitA), H = 1.2;
  o.body.rotation.set(a, twist, bank + sin(time * 0.9) * 0.03 * free); o.body.position.set(H * sin(bank), hover + dip + H * (1 - cos(a)), -H * sin(a)); // she turns about her hips, not her hem
  o.skirt.rotation.set(-trail - hitA * 0.2, swing * 0.5 - twist * 0.5, swing);
  for (let i = 0; i < 4; i++) o.robeMorph[i] = clamp(0.3 + 0.32 * sin(time * (2.2 + min(7, Math.abs(s.fwd)) * 0.45) + i * 1.7) + (i > 1 ? trail * 0.5 : -trail * 0.2), 0, 1.1);
  const shake = wild * sin(time * 26) * 0.05;
  o.head.rotation.set(-a * 0.82 + (s.gaze ? clamp(s.gaze[1], -0.5, 0.5) : 0) * awake + s.slump * -0.75 + wild * 0.42 + shake, (s.gaze ? clamp(s.gaze[0], -1.1, 1.1) * awake : 0) - twist * 0.7, -bank * 0.7 + sin(time * 1.1) * 0.07 + s.slump * 0.25); f.gx = 0;
  o.chest.rotation.set(shake * 0.6 + wild * 0.12, 0, 0);
  const near = sway(f, 'near', s.chase * awake * (1 - wild), 26, 9, dt), go = clamp(s.fwd / 7, 0, 1) * awake * (1 - wild);
  for (const [arm, elbow, d, w, on] of [[o.armL, o.elbowL, -1, 0, L0], [o.armR, o.elbowR, 1, 1.7, R0]]) {
    const beat = sin(time * 2.1 + w), reach = lerp(0.5 + beat * 0.13 - go * 0.75, 1.25 - a * 0.75 + beat * 0.2, near); // swept back like wings, or stretched out for whoever she is after
    let x = lerp(reach, 0.12 + sin(time * 1.4 + w) * 0.05, s.slump), z = d * lerp(lerp(0.38 + go * 0.5, 0.22 + beat * 0.08, near), 0.08, s.slump), e = lerp(lerp(1.05 - go * 0.55, 0.45 - beat * 0.25, near), 0.25, s.slump);
    x = lerp(x, 1.75, wild); z = lerp(z, d * 1.25, wild); e = lerp(e, 0.85, wild);
    if (on) { x = lerp(x, 2.75, windA); z = lerp(z, d * (side ? 0.95 : 0.55), windA); e = lerp(e, 1.0, windA); x = lerp(x, 0.95, hitA); z = lerp(z, d * (side ? -0.75 : -0.12), hitA); e = lerp(e, 0.18, hitA); }
    arm.rotation.set(x, 0, z); elbow.rotation.x = e;
  }
}
export function poseWitch(o, t, time, spread) {
  o.body.position.y = 0.35 + sin(time * 1.3) * 0.1; const laugh = max(0, sin(time * 9)) * 0.05;
  o.head.rotation.set(0.12 + laugh * 1.6, sin(time * 0.7) * 0.25, sin(time * 0.9) * 0.08); o.chest.rotation.x = laugh * 0.5; o.body.rotation.z = sin(time * 0.8) * 0.03;
  o.armL.rotation.set(0.5 + spread * 1.15 + sin(time * 1.7) * 0.12, 0, -0.35 - spread * 0.85); o.armR.rotation.set(0.5 + spread * 1.15 + sin(time * 1.5 + 1) * 0.12, 0, 0.35 + spread * 0.85); o.elbowL.rotation.x = 1.1 - spread * 0.5 + sin(time * 2) * 0.1; o.elbowR.rotation.x = 1.1 - spread * 0.5 + sin(time * 2.2 + 2) * 0.1;
  for (let i = 0; i < 4; i++) o.robeMorph[i] = 0.35 + 0.35 * sin(time * 1.6 + i * 1.7); void t;
}
