// PROTOTYPE - NOT FOR PRODUCTION
// Every figure and prop, shaped in code. Each part is merged into one mesh, so a zombie is
// a handful of draw calls and a crowd of them still runs on a phone. Forward is -z.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { solidMaterial } from './surface.js';

export let solid = null;
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
let low = false;
const made = new Map();
/** Call once, before anything is built. */
export function setup(isLow) { low = isLow; solid = solidMaterial(); made.clear(); }

const col = new THREE.Color();
/** A surface: colour, roughness, metal, grain */
const S = (c, r = 0.85, m = 0, g = 0.35) => ({ c, r, m, g });
const STONE = S(0x7b7f86, 0.85, 0, 1), STONE2 = S(0x62666e, 0.88, 0, 1), IRON = S(0x34343a, 0.5, 0.8, 0.4), STEEL = S(0xb4bcc8, 0.3, 0.92, 0.22), DARKSTEEL = S(0x6a7484, 0.38, 0.9, 0.3), GOLD = S(0xd6a243, 0.32, 0.95, 0.25);
const LEATHER = S(0x5a3820, 0.68, 0, 0.6), WOOD = S(0x5d4129, 0.8, 0, 0.7), BONE = S(0xcfc3a2, 0.6, 0, 0.5), BARK = S(0x4a392c, 0.95, 0, 0.9), DEADWOOD = S(0x57504c, 0.95, 0, 0.9), HAIR = S(0x2a1c14, 0.9, 0, 0.8);

const jit = (n) => ((Math.sin(n * 127.1 + 3.7) * 43758.5453) % 1 + 1) % 1;
const lump = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * 0.5 + Math.sin(y * 4.3 - z * 2.9) * 0.3 + Math.sin(z * 5.1 + x * 4.7) * 0.2;
function smoothen(g) { g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); g.computeVertexNormals(); return g; }
const seg = (n) => (low ? Math.max(6, Math.round(n * 0.7)) : n);

// spec: [shape, size, position, surface, rotation?]
function shape([kind, s, p = [0, 0, 0], c = 0xffffff, r]) {
  let g;
  if (kind === 'box') g = new THREE.BoxGeometry(...s);
  if (kind === 'round') g = new RoundedBoxGeometry(s[0], s[1], s[2], 2, s[3] ?? 0.07);
  if (kind === 'cone') g = new THREE.ConeGeometry(s[0], s[1], s[2] ?? 12);
  if (kind === 'cyl') { g = new THREE.CylinderGeometry(s[0], s[1], s[2], s[3] ?? seg(14)); if (s[4]) g.applyMatrix4(new THREE.Matrix4().makeScale(1, 1, s[4])); }
  if (kind === 'arc') g = new THREE.CylinderGeometry(s[0], s[1], s[2], seg(12), 1, true, s[3], s[4]); // a curved sheet; angle 0 is the back
  if (kind === 'drape') g = new THREE.CylinderGeometry(s[0], s[1], s[2], seg(12), 7, true, s[3], s[4]);
  if (kind === 'cap') g = new THREE.CapsuleGeometry(s[0], s[1], 4, seg(12));
  if (kind === 'ell') { g = new THREE.SphereGeometry(1, seg(s[3] ?? 16), seg(12)); g.applyMatrix4(new THREE.Matrix4().makeScale(s[0], s[1], s[2])); }
  if (kind === 'shell') { g = new THREE.SphereGeometry(1, seg(18), seg(12), Math.PI * 1.5 + s[3], Math.PI * 2 - s[3] * 2, 0, s[4] ?? Math.PI); g.applyMatrix4(new THREE.Matrix4().makeScale(s[0], s[1], s[2])); } // open at the front
  if (kind === 'tube') g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s[0].map((q) => new THREE.Vector3(...q))), s[2] ?? seg(14), s[1], s[2] ? 5 : 6);
  if (kind === 'gem') { g = new THREE.OctahedronGeometry(s[0]); g.applyMatrix4(new THREE.Matrix4().makeScale(1, s[1] ?? 1, 1)); }
  if (kind === 'ring') g = new THREE.TorusGeometry(s[0], s[1], 8, s[2] ?? 20, s[3] ?? Math.PI * 2);
  if (kind === 'boulder') { // a rounded, broken lump
    g = new THREE.IcosahedronGeometry(s[0], low ? 2 : 3); const q = g.attributes.position, k = s[1] ?? 1;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), f = 1 + lump(x * 1.3 / s[0] + k, y * 1.3 / s[0], z * 1.3 / s[0] + k * 2) * 0.3; q.setXYZ(i, x * f, Math.max(y * f * (s[2] ?? 0.8), -s[0] * 0.5), z * f); }
    g = smoothen(g);
  }
  if (kind === 'robe') { // hanging cloth: [top, bottom, height, folds, raggedness]
    g = new THREE.CylinderGeometry(s[0], s[1], s[2], seg(30), 5, true); const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), a = Math.atan2(z, x), t = 0.5 - y / s[2], f = 1 + Math.sin(a * s[3]) * 0.1 * t; q.setXYZ(i, x * f, y - (t > 0.95 ? (s[4] || 0) * jit(Math.round(a * 9)) : 0), z * f); }
    g = smoothen(g);
  }
  if (g.index) g = g.toNonIndexed();
  if (r) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)));
  g.translate(...p);
  return paint(g, c);
}
function paint(g, c, each) { // the colour and surface go into every corner
  if (g.attributes.uv) g.deleteAttribute('uv');
  const o = typeof c === 'number' ? S(c) : c, n = g.attributes.position.count, a = new Float32Array(n * 3), f = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col.set(o.c); if (each) each(col, i); a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; f[i * 3] = o.r; f[i * 3 + 1] = o.m; f[i * 3 + 2] = o.g; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('surf', new THREE.BufferAttribute(f, 3));
  return g;
}
export const merged = (list) => mergeGeometries(list.map((x) => (x.isBufferGeometry ? x : shape(x))));
export function part(list, lights) {
  const o = new THREE.Group();
  if (list?.length) { const m = new THREE.Mesh(merged(list), solid); m.castShadow = m.receiveShadow = true; o.add(m); }
  if (lights?.length) o.add(new THREE.Mesh(merged(lights), glow));
  return o;
}
/** Cloth that can move: `kind` 'skirt' follows each knee, 'cape' streams out behind. Hangs from y = 0. */
function cloth(list, kind) {
  if (!list.length) return new THREE.Group();
  const g = merged(list), q = g.attributes.position, n = q.count; g.computeBoundingBox();
  const top = g.boundingBox.max.y, tall = top - g.boundingBox.min.y, morph = (f) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = q.getX(i), z = q.getZ(i), t = (top - q.getY(i)) / tall, d = f(x, z, t); a[i * 3] = d[0]; a[i * 3 + 1] = d[1]; a[i * 3 + 2] = d[2]; } return new THREE.BufferAttribute(a, 3); };
  const on = (x, s) => Math.min(1, Math.max(0, 0.5 + s * x * 4)), t2 = (t) => Math.min(1, t * 1.35) ** 1.3;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = kind === 'skirt'
    ? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([side, way]) => morph((x, z, t) => { const k = on(x, side) * Math.min(1, Math.max(0, way * z * 5 + 0.35)) * t2(t); return [0, k * 0.12, way * k * 0.5]; }))
    : [morph((x, z, t) => [0, t * t * 0.3, t * t * 0.5]), morph((x, z, t) => [Math.sin(t * 5) * 0.07 * t, 0, Math.sin(x * 9 + t * 7) * 0.1 * t])];
  const m = new THREE.Mesh(g, solid); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  const o = new THREE.Group(); o.add(m); return o;
}
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const copy = (o) => o.clone(); // shares geometry
const once = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k); };

// ---- People ---------------------------------------------------------------------------------------
export const HIP = 1.06, NECK = 0.9, WAIST = 0.12, SHOULDER = 0.63; // the last three measured up from the hips
export const HERO_COLOR = { wizard: '#a48bff', knight: '#62a8ff', warrior: '#ff7a5c', archer: '#5fe08f', healer: '#ffd97a', assassin: '#c9ced8', brute: '#c98d62' };
const FLAT = [0, 0, Math.PI / 2]; // lays a capsule on its side
const LOOK = {
  wizard: { skin: S(0xd9a47c, 0.55, 0, 0.2), top: S(0x3d2c94, 0.92, 0, 0.55), leg: S(0x221a4d, 0.95, 0, 0.5), boot: LEATHER, hair: S(0xd8d6da, 0.9, 0, 0.8), eye: 0x5a7fc0 },
  knight: { skin: S(0xdba783, 0.55, 0, 0.2), top: DARKSTEEL, leg: DARKSTEEL, boot: STEEL, hair: S(0x5a3d22, 0.9, 0, 0.8), eye: 0x4a6a92 },
  warrior: { skin: S(0xb07a55, 0.5, 0, 0.3), top: S(0x6e2e20, 0.9, 0, 0.7), leg: S(0x46352a, 0.95, 0, 0.6), boot: S(0x3a261a, 0.8, 0, 0.7), hair: S(0xa8481c, 0.85, 0, 0.9), eye: 0x5c7a4a },
  archer: { skin: S(0x7d4e34, 0.5, 0, 0.2), top: S(0x2c5a38, 0.92, 0, 0.6), leg: S(0x4a3c2a, 0.95, 0, 0.6), boot: LEATHER, hair: HAIR, eye: 0x6a4a28 },
  healer: { skin: S(0xc98f68, 0.5, 0, 0.2), top: S(0xcfc6b4, 0.93, 0, 0.55), leg: S(0x8f8674, 0.95, 0, 0.5), boot: S(0x7a5a3a, 0.7, 0, 0.6), hair: S(0x6b2f16, 0.85, 0, 0.8), eye: 0x4c8a5a },
  assassin: { skin: S(0xb98a6a, 0.55, 0, 0.2), top: S(0x24262e, 0.75, 0, 0.6), leg: S(0x1b1c22, 0.92, 0, 0.6), boot: S(0x17140f, 0.6, 0, 0.5), hair: HAIR, eye: 0x8fb4c8 },
  brute: { skin: S(0xa67c5e, 0.6, 0, 0.35), top: S(0xa67c5e, 0.6, 0, 0.35), leg: S(0x3c2f26, 0.95, 0, 0.7), boot: S(0x2c221b, 0.85, 0, 0.8), hair: S(0x2a1f18, 0.95, 0, 0.9), eye: 0xd08a34 },
};
function person(L) {
  const { skin, top, leg, boot, hair, eye } = L, brow = S(new THREE.Color(hair.c).multiplyScalar(0.6).getHex(), 0.9, 0, 0.5);
  const hips = [['ell', [0.215, 0.17, 0.155], [0, 0.03, 0], leg]];
  const torso = [['cyl', [0.22, 0.2, 0.32, 16, 0.7], [0, 0.22, 0], top], ['ell', [0.275, 0.27, 0.185], [0, 0.46, 0], top], ['cap', [0.105, 0.42], [0, 0.62, 0.01], top, FLAT], ['cyl', [0.075, 0.1, 0.2], [0, 0.78, 0], skin]];
  const head = [['ell', [0.162, 0.2, 0.185], [0, 0.16, 0], skin], ['ell', [0.12, 0.115, 0.13], [0, 0.045, -0.045], skin], ['ell', [0.024, 0.045, 0.034], [0, 0.115, -0.186], skin], ['ell', [0.02, 0.045, 0.03], [-0.16, 0.13, 0.01], skin], ['ell', [0.02, 0.045, 0.03], [0.16, 0.13, 0.01], skin], ['ell', [0.048, 0.013, 0.02], [0, 0.03, -0.165], S(0x7a3b35, 0.6, 0, 0.2)]];
  for (const x of [-0.062, 0.062]) head.push(['ell', [0.032, 0.021, 0.02], [x, 0.168, -0.158], S(0xe8e6e0, 0.25, 0, 0)], ['ell', [0.014, 0.015, 0.01], [x, 0.168, -0.175], S(eye, 0.2, 0, 0)], ['round', [0.075, 0.018, 0.03, 0.008], [x, 0.208, -0.168], brow, [0, 0, x > 0 ? -0.1 : 0.1]]);
  const upper = [['ell', [0.104, 0.11, 0.108], [0, -0.02, 0], top], ['cyl', [0.092, 0.075, 0.34], [0, -0.19, 0], top]];
  const fore = [['ell', [0.075, 0.075, 0.075], [0, 0, 0], top], ['cyl', [0.074, 0.058, 0.32], [0, -0.16, 0], top], ['ell', [0.05, 0.075, 0.062], [0, -0.37, 0], skin], ['cap', [0.017, 0.05], [0.0, -0.36, -0.06], skin, [0.5, 0, 0]]];
  const thigh = [['cyl', [0.128, 0.098, 0.5], [0, -0.23, 0], leg]];
  const shin = [['ell', [0.098, 0.1, 0.1], [0, 0, 0], leg], ['cyl', [0.092, 0.07, 0.4], [0, -0.2, 0], leg], ['cyl', [0.1, 0.082, 0.3], [0, -0.36, 0], boot], ['ell', [0.084, 0.06, 0.084], [0, -0.47, 0], boot]];
  const foot = [['ell', [0.08, 0.068, 0.165], [0, -0.025, -0.06], boot], ['round', [0.145, 0.04, 0.31, 0.015], [0, -0.07, -0.055], S(0x1c1512, 0.9, 0, 0.5)]];
  return { hips, skirt: [], cape: [], foot, torso, head, upper, fore, thigh, shin };
}
const belt = (y, c = LEATHER) => [['cyl', [0.225, 0.228, 0.075, 18, 0.74], [0, y, 0], c], ['round', [0.085, 0.085, 0.03, 0.015], [0, y, -0.172], GOLD]];

function heroParts(cls) {
  return once('h' + cls, () => {
    const L = LOOK[cls], b = person(L), weapR = [], weapL = [], left = [], shine = [], H = -0.37; // H: the hand, below the elbow
    if (cls === 'wizard') {
      const deep = S(0x251a5e, 0.92, 0, 0.6);
      b.head.push(['cyl', [0.44, 0.47, 0.025, 26], [0, 0.29, 0], L.top, [0.05, 0, 0.03]], ['cyl', [0.13, 0.215, 0.32, 18], [0, 0.44, 0.01], L.top], ['cyl', [0.055, 0.13, 0.26, 14], [0.02, 0.69, 0.05], L.top, [0.3, 0, -0.18]], ['cone', [0.057, 0.24, 12], [0.075, 0.87, 0.14], L.top, [0.75, 0, -0.5]], ['cyl', [0.212, 0.222, 0.06, 18], [0, 0.325, 0.005], GOLD],
        ['ell', [0.115, 0.2, 0.075], [0, -0.09, -0.15], L.hair], ['cone', [0.085, 0.3, 10], [0, -0.32, -0.16], L.hair, [Math.PI - 0.05, 0, 0]], ['cap', [0.022, 0.09], [-0.045, 0.058, -0.185], L.hair, [0, 0, 1.15]], ['cap', [0.022, 0.09], [0.045, 0.058, -0.185], L.hair, [0, 0, -1.15]], ['shell', [0.172, 0.21, 0.195, 1.15, 2.2], [0, 0.15, 0.012], L.hair]);
      b.torso.push(['robe', [0.3, 0.42, 0.42, 7, 0.02], [0, 0.5, 0.01], deep]); b.hips.push(...belt(0.12));
      b.skirt.push(['robe', [0.235, 0.41, 0.98, 9, 0.03], [0, -0.4, 0], L.top], ['drape', [0.247, 0.432, 0.96, Math.PI - 0.11, 0.22], [0, -0.4, 0], GOLD]);
      b.fore.push(['robe', [0.078, 0.14, 0.26, 5, 0.02], [0, -0.2, 0], L.top]);
      weapR.push(['tube', [[[0, 0.95, 0], [0.02, 0.4, 0.015], [-0.015, -0.2, 0], [0, -0.72, 0]].map(([x, y, z]) => [x, y + H, z - 0.07]), 0.026], [0, 0, 0], WOOD], ['tube', [[[0, 0.9, 0], [0.13, 1.02, 0], [0.13, 1.2, 0], [0, 1.28, 0], [-0.1, 1.2, 0]].map(([x, y, z]) => [x, y + H, z - 0.07]), 0.021], [0, 0, 0], WOOD]);
      shine.push(['gem', [0.075, 1.5], [0.01, H + 1.1, -0.07], 0xd9c8ff]);
    }
    if (cls === 'knight') {
      const cloth = S(0x1f4f9e, 0.9, 0, 0.55);
      b.head.push(['ell', [0.195, 0.225, 0.215], [0, 0.175, 0.012], STEEL], ['shell', [0.205, 0.235, 0.225, 0.62, 2.3], [0, 0.16, 0.012], STEEL], ['round', [0.3, 0.03, 0.06, 0.01], [0, 0.17, -0.19], S(0x08080a, 0.9, 0, 0)], ['cyl', [0.19, 0.15, 0.2, 18, 1.1], [0, 0.04, -0.01], DARKSTEEL], ['round', [0.022, 0.26, 0.04, 0.008], [0, 0.12, -0.212], GOLD], ['ell', [0.03, 0.16, 0.2], [0, 0.42, 0.09], S(0x2a66c8, 0.95, 0, 0.9)], ['ell', [0.025, 0.1, 0.13], [0, 0.35, 0.24], S(0x2a66c8, 0.95, 0, 0.9)]);
      b.torso.push(['ell', [0.29, 0.25, 0.215], [0, 0.45, -0.012], STEEL], ['round', [0.05, 0.22, 0.02, 0.008], [0, 0.46, -0.228], GOLD], ['round', [0.15, 0.05, 0.02, 0.008], [0, 0.5, -0.228], GOLD]);
      b.hips.push(['cyl', [0.3, 0.33, 0.13, 18, 0.72], [0, 0.0, 0], STEEL], ...belt(0.12)); b.skirt.push(['drape', [0.225, 0.29, 0.5, Math.PI - 0.62, 1.24], [0, -0.17, 0.035], cloth]); b.cape.push(['drape', [0.27, 0.45, 1.25, -0.95, 1.9], [0, 0.02, 0.0], cloth]);
      b.upper.push(['ell', [0.165, 0.13, 0.16], [0, 0.02, 0], STEEL], ['ell', [0.145, 0.09, 0.14], [0, -0.07, 0], DARKSTEEL]);
      b.fore.push(['cyl', [0.09, 0.072, 0.26], [0, -0.2, 0], STEEL], ['ell', [0.07, 0.085, 0.08], [0, H, 0], DARKSTEEL], ['ell', [0.09, 0.09, 0.09], [0, 0, 0.015], STEEL]);
      b.shin.push(['ell', [0.108, 0.11, 0.105], [0, 0.0, -0.025], STEEL], ['cyl', [0.105, 0.085, 0.38], [0, -0.22, -0.008], STEEL]);
      weapR.push(['cyl', [0.034, 0.012, 0.98, 4, 0.28], [0, H, -0.78], S(0xd3dbe6, 0.18, 1, 0.12), [Math.PI / 2, 0, 0]], ['round', [0.26, 0.04, 0.045, 0.015], [0, H, -0.25], GOLD], ['cyl', [0.018, 0.018, 0.22], [0, H, -0.13], LEATHER, [Math.PI / 2, 0, 0]], ['ell', [0.03, 0.03, 0.03], [0, H, 0.01], GOLD]);
      left.push(['ell', [0.045, 0.42, 0.29, 20], [-0.12, -0.22, -0.03], STEEL], ['ell', [0.047, 0.385, 0.26, 20], [-0.127, -0.22, -0.03], cloth], ['ell', [0.05, 0.075, 0.075], [-0.155, -0.22, -0.03], GOLD], ['round', [0.02, 0.6, 0.045, 0.008], [-0.166, -0.22, -0.03], STEEL], ['round', [0.02, 0.045, 0.4, 0.008], [-0.166, -0.16, -0.03], STEEL]);
    }
    if (cls === 'warrior') {
      const fur = S(0x5b4633, 1, 0, 1 * 0.94), skin = L.skin;
      b.torso.splice(0, 3, ['cyl', [0.225, 0.2, 0.32, 16, 0.72], [0, 0.22, 0], skin], ['ell', [0.295, 0.27, 0.195], [0, 0.46, 0], skin], ['ell', [0.135, 0.09, 0.05], [-0.115, 0.52, -0.14], skin], ['ell', [0.135, 0.09, 0.05], [0.115, 0.52, -0.14], skin], ...[0, 1, 2].flatMap((i) => [-1, 1].map((s) => ['ell', [0.05, 0.036, 0.02], [s * 0.055, 0.35 - i * 0.075, -0.158 + i * 0.006], skin])), ['cap', [0.12, 0.46], [0, 0.63, 0.01], skin, FLAT]);
      for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475; b.torso.push(['ell', [0.13, 0.1, 0.11], [Math.sin(a) * 0.31, 0.66 + jit(i) * 0.03, Math.cos(a) * 0.16 + 0.03], fur, [0, a, 0.3]]); }
      b.torso.push(['round', [0.07, 0.82, 0.03, 0.01], [0, 0.36, -0.195], LEATHER, [0.03, 0, 0.72]], ['round', [0.07, 0.8, 0.03, 0.01], [0, 0.36, 0.19], LEATHER, [0, 0, 0.72]], ['ell', [0.05, 0.05, 0.02], [0, 0.4, -0.215], GOLD]);
      b.hips.push(...belt(0.1)); b.skirt.push(['robe', [0.235, 0.32, 0.4, 8, 0.07], [0, -0.13, 0], L.top]);
      b.head.push(['shell', [0.187, 0.195, 0.21, 1.2, 1.9], [0, 0.19, 0.005], IRON], ['shell', [0.187, 0.196, 0.21, 0, 1.3], [0, 0.19, 0.005], IRON], ['cyl', [0.19, 0.195, 0.045, 20, 1.08], [0, 0.25, 0.003], DARKSTEEL], ['round', [0.03, 0.13, 0.03, 0.01], [0, 0.18, -0.205], DARKSTEEL], ['ell', [0.13, 0.13, 0.085], [0, -0.01, -0.125], L.hair], ['cone', [0.1, 0.26, 10], [0, -0.17, -0.14], L.hair, [Math.PI, 0, 0]], ['cap', [0.024, 0.1], [-0.055, 0.052, -0.182], L.hair, [0, 0, 1.1]], ['cap', [0.024, 0.1], [0.055, 0.052, -0.182], L.hair, [0, 0, -1.1]]);
      for (const s of [-1, 1]) b.head.push(['cone', [0.05, 0.17, 10], [s * 0.225, 0.3, 0], BONE, [0, 0, -s * 1.2]], ['cone', [0.04, 0.2, 10], [s * 0.315, 0.41, 0], BONE, [0, 0, -s * 0.3]]);
      b.upper.splice(0, 2, ['ell', [0.135, 0.13, 0.13], [0, -0.02, 0], skin], ['ell', [0.105, 0.19, 0.105], [0, -0.18, 0], skin]);
      b.fore.splice(0, 2, ['ell', [0.082, 0.08, 0.082], [0, 0, 0], skin], ['cyl', [0.09, 0.062, 0.32], [0, -0.16, 0], skin], ['cyl', [0.09, 0.072, 0.17], [0, -0.22, 0], LEATHER]);
      b.shin.push(['ell', [0.115, 0.07, 0.115], [0, -0.22, 0], fur]);
      weapR.push(['cyl', [0.022, 0.026, 1.25], [0, H, -0.42], WOOD, [Math.PI / 2, 0, 0]], ['ell', [0.02, 0.27, 0.13], [0, H - 0.13, -0.93], STEEL], ['ell', [0.02, 0.27, 0.13], [0, H + 0.13, -0.93], STEEL], ['ell', [0.05, 0.08, 0.1], [0, H, -0.93], IRON], ['cone', [0.03, 0.16, 8], [0, H, -1.1], STEEL, [-Math.PI / 2, 0, 0]]);
    }
    if (cls === 'archer') {
      const cloak = S(0x1d3f28, 0.95, 0, 0.6);
      b.head.push(['shell', [0.215, 0.25, 0.235, 1.12], [0, 0.15, 0.03], cloak], ['shell', [0.216, 0.252, 0.24, 0, 0.95], [0, 0.15, 0.022], cloak], ['cone', [0.13, 0.24, 14], [0, 0.3, 0.17], cloak, [1.15, 0, 0]], ['shell', [0.172, 0.21, 0.195, 1.0, 1.5], [0, 0.155, 0.01], L.hair], ['shell', [0.205, 0.075, 0.2, 0.0], [0, -0.03, -0.01], cloak]);
      b.cape.push(['drape', [0.24, 0.4, 1.12, -1.0, 2.0], [0, 0.1, 0.03], cloak]); b.skirt.push(['robe', [0.232, 0.3, 0.34, 6, 0.02], [0, -0.1, 0], L.top]); b.hips.push(...belt(0.1));
      b.torso.push(['ell', [0.285, 0.24, 0.2], [0, 0.42, 0], LEATHER], ['round', [0.055, 0.8, 0.03, 0.01], [0, 0.38, -0.198], S(0x8a6236, 0.6, 0, 0.5), [0.02, 0, -0.7]],
        ['cyl', [0.075, 0.06, 0.56], [0.13, 0.5, 0.29], S(0x6d4526, 0.65, 0, 0.7), [0, 0, -0.3]], ['cyl', [0.08, 0.08, 0.04], [0.21, 0.76, 0.29], GOLD, [0, 0, -0.3]]);
      for (let i = 0; i < 5; i++) { const x = 0.2 + jit(i) * 0.08, z = 0.26 + jit(i + 5) * 0.06; b.torso.push(['cyl', [0.007, 0.007, 0.3, 5], [x + 0.03, 0.86, z], WOOD, [0, 0, -0.3]], ['box', [0.045, 0.11, 0.006], [x + 0.062, 0.97, z], S(0xe6dfd0, 0.9, 0, 0.3), [0, i, -0.3]]); }
      b.fore.push(['cyl', [0.08, 0.066, 0.2], [0, -0.2, 0], LEATHER]);
      const bow = [], limb = (z) => H + z * z * 0.52; for (let i = -5; i <= 5; i++) bow.push([0, limb(i * 0.15) + (Math.abs(i) === 5 ? -0.03 : 0), i * 0.15]);
      weapL.push(['tube', [bow, 0.02], [0, 0, 0], S(0x7a4a22, 0.5, 0, 0.6)], ['cyl', [0.028, 0.028, 0.16], [0, H, 0], LEATHER, [Math.PI / 2, 0, 0]], ['box', [0.006, 0.006, 1.46], [0, limb(0.75) - 0.02, 0], S(0xe8e2d0, 0.8, 0, 0)]);
    }
    if (cls === 'healer') {
      const gold = S(0xd9a94a, 0.35, 0.9, 0.3), sash = S(0xb8862f, 0.92, 0, 0.55), sun = [0, H + 1.2, 0];
      b.head.push(['shell', [0.18, 0.222, 0.205, 0.95, 2.0], [0, 0.17, 0.008], L.hair], ['shell', [0.182, 0.224, 0.208, 0, 0.85], [0, 0.17, 0.006], L.hair], ['ell', [0.1, 0.095, 0.09], [0, 0.31, 0.15], L.hair], ['cyl', [0.177, 0.183, 0.025, 22, 1.1], [0, 0.265, 0.002], gold], ['ell', [0.022, 0.028, 0.012], [0, 0.265, -0.2], S(0x3fbf8a, 0.15, 0, 0)],
        ['tube', [[[-0.15, 0.1, 0.05], [-0.2, -0.05, 0.02], [-0.19, -0.22, -0.06], [-0.17, -0.36, -0.1]], 0.036], [0, 0, 0], L.hair], ['tube', [[[0.15, 0.1, 0.05], [0.2, -0.05, 0.02], [0.19, -0.22, -0.06], [0.17, -0.36, -0.1]], 0.036], [0, 0, 0], L.hair]);
      b.torso.push(['robe', [0.24, 0.4, 0.3, 8, 0.02], [0, 0.55, 0.01], sash], ['cyl', [0.402, 0.402, 0.018, 26, 1], [0, 0.41, 0.01], gold], ['ell', [0.06, 0.06, 0.02], [0, 0.44, -0.3], gold]);
      b.hips.push(...belt(0.12, sash)); b.skirt.push(['robe', [0.232, 0.45, 1.0, 11, 0.01], [0, -0.41, 0], L.top], ['drape', [0.246, 0.45, 0.84, Math.PI - 0.24, 0.48], [0, -0.33, 0], sash], ['robe', [0.446, 0.456, 0.05, 11, 0], [0, -0.87, 0], gold]);
      b.fore.push(['robe', [0.078, 0.16, 0.28, 5, 0.01], [0, -0.2, 0], L.top], ['cyl', [0.162, 0.162, 0.018, 16], [0, -0.33, 0], gold]);
      weapR.push(['cyl', [0.018, 0.022, 1.8], [0, H + 0.12, 0], S(0xc9b79a, 0.6, 0, 0.6)], ['ring', [0.15, 0.018, 24], sun, gold], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['cone', [0.022, 0.1, 6], [Math.cos(i * 0.785) * 0.215, sun[1] + Math.sin(i * 0.785) * 0.215, 0], gold, [0, 0, i * 0.785 - Math.PI / 2]]), ['cyl', [0.035, 0.025, 0.08], [0, H + 1.03, 0], gold]);
      shine.push(['ell', [0.07, 0.07, 0.07], sun, 0xfff0b8]);
    }
    if (cls === 'assassin') {
      const cloak = S(0x15161c, 0.95, 0, 0.6), red = S(0x8f1a22, 0.92, 0, 0.6), dagger = (z) => [['cyl', [0.026, 0.006, 0.44, 4, 0.3], [0, H, -0.33 * z], S(0xcfd6e0, 0.16, 1, 0.1), [z * Math.PI / 2, 0, 0]], ['round', [0.12, 0.028, 0.03, 0.01], [0, H, -0.1 * z], IRON], ['cyl', [0.016, 0.018, 0.13], [0, H, 0], LEATHER, [Math.PI / 2, 0, 0]]];
      b.head.push(['shell', [0.21, 0.245, 0.23, 1.0], [0, 0.15, 0.03], cloak], ['shell', [0.212, 0.247, 0.236, 0, 1.02], [0, 0.15, 0.02], cloak], ['cone', [0.12, 0.2, 14], [0, 0.31, 0.16], cloak, [1.1, 0, 0]], ['ell', [0.15, 0.115, 0.165], [0, 0.06, -0.028], red], ['shell', [0.2, 0.08, 0.195, 0], [0, -0.03, -0.005], red]);
      b.torso.push(['ell', [0.282, 0.25, 0.198], [0, 0.44, 0], S(0x2f2a28, 0.6, 0, 0.6)], ...[-0.62, 0.62].map((a) => ['round', [0.05, 0.8, 0.028, 0.01], [0, 0.38, -0.196], LEATHER, [0.02, 0, a]]), ...[0, 1, 2].map((i) => ['cyl', [0.011, 0.005, 0.13, 4], [-0.09 + i * 0.055, 0.42 - i * 0.045, -0.222], STEEL, [0, 0, 0.62]]));
      b.cape.push(['drape', [0.2, 0.33, 0.85, -0.85, 1.7], [0, 0.235, 0.035], cloak], ...[-0.085, 0.06].map((x, i) => ['drape', [0.216, 0.36, 1.05 + i * 0.2, x - 0.13 + i * 0.14, 0.24], [0, 0.2 - i * 0.1, 0.045], red]));
      b.hips.push(...belt(0.1), ['round', [0.09, 0.13, 0.07, 0.02], [0.2, 0.02, -0.06], LEATHER], ['round', [0.08, 0.11, 0.06, 0.02], [-0.2, 0.03, -0.05], LEATHER]); b.skirt.push(['robe', [0.226, 0.29, 0.34, 5, 0.1], [0, -0.11, 0], S(0x20222a, 0.9, 0, 0.6)]);
      b.upper.push(['ell', [0.125, 0.09, 0.125], [0, 0.03, 0], S(0x2f2a28, 0.6, 0, 0.6)]); b.fore.push(['cyl', [0.082, 0.067, 0.22], [0, -0.19, 0], LEATHER], ['ell', [0.054, 0.066, 0.064], [0, H, 0], cloak]);
      weapR.push(...dagger(1)); weapL.push(...dagger(1));
    }
    if (cls === 'brute') { // no weapon: two fists wrapped in stone and chain
      const fur = S(0x5c4a3d, 1, 0, 0.74), dark = S(0x3f322a, 1, 0, 0.76), stone = S(0x737a84, 0.85, 0, 0.8), slab = S(0x5a6068, 0.85, 0, 0.8), skin = L.skin, link = (p, r) => ['ring', [0.042, 0.014, 9], p, IRON, r];
      b.hips.splice(0, 1, ['ell', [0.3, 0.21, 0.23], [0, 0.03, 0.01], L.leg]);
      b.torso.splice(0, 4, ['cyl', [0.32, 0.27, 0.36, 18, 0.82], [0, 0.2, 0], skin], ['ell', [0.27, 0.2, 0.12], [0, 0.22, -0.14], skin], ['ell', [0.41, 0.33, 0.29], [0, 0.47, 0.03], skin], ['cap', [0.175, 0.58], [0, 0.6, 0.04], skin, FLAT], ...[-1, 1].map((s) => ['ell', [0.2, 0.14, 0.09], [s * 0.155, 0.52, -0.2], skin, [0, 0, s * 0.12]]), ['ell', [0.23, 0.17, 0.2], [0, 0.72, -0.04], skin], ['ell', [0.37, 0.3, 0.24], [0, 0.57, 0.18], dark], ['ell', [0.23, 0.26, 0.13], [0, 0.32, 0.2], dark]);
      for (let i = 0; i < 13; i++) { const a = -1.95 + i * 0.325; b.torso.push(['ell', [0.15, 0.13, 0.13], [Math.sin(a) * 0.45, 0.71 + jit(i) * 0.05, Math.cos(a) * 0.2 + 0.07], i % 2 ? fur : dark, [0, a, 0.35]]); }
      for (let i = 0; i < 12; i++) { const t = i / 11, x = -0.31 + t * 0.6, y = 0.68 - t * 0.56, z = -0.075 - 0.225 * Math.sqrt(Math.max(0, 1 - (x / 0.4) ** 2)); b.torso.push(link([x, y, z], [0, i % 2 ? 1.35 : x * 1.4, 0.75])); }
      b.hips.push(['cyl', [0.315, 0.32, 0.1, 20, 0.82], [0, 0.1, 0], LEATHER], ['cyl', [0.1, 0.1, 0.035, 8], [0, 0.1, -0.265], IRON, [Math.PI / 2, 0, 0]], ['ell', [0.05, 0.05, 0.025], [0, 0.1, -0.29], GOLD]);
      for (let i = 0; i < 5; i++) b.hips.push(link([0.2 - i * 0.004, 0.02 - i * 0.055, -0.235], [0, i % 2 ? 1.4 : 0, 0]));
      b.skirt.push(['robe', [0.33, 0.52, 0.46, 9, 0.1], [0, -0.13, 0], fur]);
      b.head.push(['ell', [0.145, 0.095, 0.13], [0, 0.015, -0.065], skin], ['round', [0.21, 0.042, 0.06, 0.018], [0, 0.222, -0.155], skin, [0.15, 0, 0]], ['ell', [0.142, 0.085, 0.1], [0, -0.025, -0.095], L.hair], ['cone', [0.075, 0.17, 9], [0, -0.13, -0.125], L.hair, [Math.PI - 0.1, 0, 0]], ['cyl', [0.03, 0.03, 0.04, 10], [0, -0.17, -0.12], GOLD], ['cap', [0.026, 0.09], [-0.055, 0.055, -0.182], L.hair, [0, 0, 1.0]], ['cap', [0.026, 0.09], [0.055, 0.055, -0.182], L.hair, [0, 0, -1.0]],
        ['ell', [0.085, 0.05, 0.085], [0, 0.35, 0.05], L.hair], ['cyl', [0.036, 0.04, 0.05, 10], [0, 0.395, 0.07], GOLD, [0.5, 0, 0]], ['cone', [0.06, 0.28, 9], [0, 0.42, 0.2], L.hair, [2.0, 0, 0]], ['ring', [0.025, 0.007, 12], [0.175, 0.075, 0.01], GOLD, [0, 1.2, 0]], ['round', [0.016, 0.15, 0.012, 0.005], [-0.075, 0.18, -0.176], S(0xd7a48a, 0.5, 0, 0.1), [0, 0, 0.25]]);
      b.upper.splice(0, 2, ['ell', [0.175, 0.165, 0.165], [0, -0.01, 0], skin], ['ell', [0.135, 0.2, 0.14], [0, -0.17, 0], skin], ['ell', [0.19, 0.11, 0.18], [0, 0.075, 0], fur], ['cyl', [0.152, 0.142, 0.05], [0, -0.17, 0], IRON]);
      b.fore.splice(0, 4, ['ell', [0.112, 0.11, 0.112], [0, 0, 0], skin], ['cyl', [0.13, 0.1, 0.26], [0, -0.13, 0], skin], ['cyl', [0.128, 0.118, 0.13], [0, -0.2, 0], LEATHER], ['round', [0.27, 0.2, 0.26, 0.05], [0, H + 0.01, -0.01], stone, [0.06, 0.1, 0]], ['round', [0.21, 0.1, 0.29, 0.03], [0.01, H + 0.07, 0], slab, [0, -0.2, 0.07]], ...[-0.095, -0.032, 0.032, 0.095].map((x, i) => ['round', [0.06, 0.09, 0.085, 0.022], [x, H - 0.075 - (i % 3 ? 0.012 : 0), -0.085], slab, [0.3, 0, 0]]), ['round', [0.08, 0.13, 0.1, 0.03], [0, H, 0.12], slab, [0.2, 0, 0.1]]);
      for (let i = 0; i < 9; i++) { const a = i * 0.698; b.fore.push(link([Math.sin(a) * 0.136, -0.225 + Math.sin(a * 2) * 0.02, Math.cos(a) * 0.136], [i % 2 ? 1.3 : 0, a, 0.2])); }
      b.glow = [['round', [0.012, 0.11, 0.02, 0.004], [-0.03, H + 0.03, -0.142], 0xffa648, [0, 0, 0.35]], ['round', [0.012, 0.08, 0.02, 0.004], [0.045, H + 0.02, -0.142], 0xffa648, [0, 0, -0.5]], ...[-1, 1].map((s) => ['round', [0.02, 0.11, 0.012, 0.004], [s * 0.136, H + 0.02, 0.01], 0xffa648, [0.45, 0, 0]])];
      b.thigh.splice(0, 1, ['cyl', [0.158, 0.128, 0.5], [0, -0.23, 0], L.leg]); b.shin.push(['ell', [0.128, 0.12, 0.125], [0, -0.01, -0.01], LEATHER], ['cyl', [0.13, 0.12, 0.3], [0, -0.32, 0], dark], ['ell', [0.15, 0.075, 0.15], [0, -0.18, 0], fur], ['cyl', [0.128, 0.126, 0.03], [0, -0.33, 0], LEATHER]);
      b.foot.push(['ell', [0.112, 0.085, 0.19], [0, -0.02, -0.065], L.boot], ['round', [0.17, 0.05, 0.12, 0.02], [0, -0.03, -0.2], IRON]);
    }
    const lift = (o, y) => { const g = new THREE.Group(); o.position.y = y; g.add(o); return g; }; // so that it turns around its joint
    return { hips: part(b.hips), skirt: cloth(b.skirt, 'skirt'), torso: lift(part(b.torso), -WAIST), cape: lift(cloth(b.cape, 'cape'), -SHOULDER), head: part(b.head), upper: part(b.upper), fore: part(b.fore, b.glow), foreL: part([...b.fore, ...left], b.glow), weapR: lift(part(weapR, shine), -H), weapL: lift(part(weapL), -H), thigh: part(b.thigh), shin: part(b.shin), foot: part(b.foot) };
  });
}
/** A hero as a real skeleton: hips carry the legs, the chest carries the head and arms, hands hold the
 *  weapons. rig.js moves it. BUILD changes the skeleton itself: overall size, arm length, and how far out
 *  the shoulders, legs and head sit. */
const BUILD = { brute: { size: 1.3, arm: 1.2, shoulder: 0.5, drop: 0.03, leg: 0.175, headY: -0.05, headZ: -0.15, head: 0.95 } }, USUAL = { size: 1, arm: 1, shoulder: 0.36, drop: 0, leg: 0.125, headY: 0, headZ: 0, head: 1 };
export function hero(cls) {
  const B = BUILD[cls] || USUAL, q = heroParts(cls), root = new THREE.Group(), body = new THREE.Group(), j = (x, y, z, ...kids) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(...kids); return g; };
  const o = { root, body, cls, size: B.size };
  o.handL = j(0, HAND, 0, copy(q.weapL)); o.handR = j(0, HAND, 0, copy(q.weapR));
  o.elbowL = j(0, -0.36, 0, copy(q.foreL), o.handL); o.elbowR = j(0, -0.36, 0, copy(q.fore), o.handR);
  o.armL = j(-B.shoulder, SHOULDER - WAIST - B.drop, 0, copy(q.upper), o.elbowL); o.armR = j(B.shoulder, SHOULDER - WAIST - B.drop, 0, copy(q.upper), o.elbowR);
  o.armL.scale.setScalar(B.arm); o.armR.scale.setScalar(B.arm); body.scale.setScalar(B.size);
  o.head = j(0, NECK - WAIST + B.headY, B.headZ, copy(q.head)); o.head.scale.setScalar(B.head); o.cape = j(0, SHOULDER - WAIST, 0, copy(q.cape)); o.torso = copy(q.torso);
  o.chest = j(0, WAIST, 0, o.torso, o.head, o.cape, o.armL, o.armR);
  o.footL = j(0, -SHIN, 0, copy(q.foot)); o.footR = j(0, -SHIN, 0, copy(q.foot));
  o.kneeL = j(0, -THIGH, 0, copy(q.shin), o.footL); o.kneeR = j(0, -THIGH, 0, copy(q.shin), o.footR);
  o.legL = j(-B.leg, 0, 0, copy(q.thigh), o.kneeL); o.legR = j(B.leg, 0, 0, copy(q.thigh), o.kneeR);
  o.skirt = copy(q.skirt); o.hips = j(0, HIP, 0, copy(q.hips), o.skirt, o.legL, o.legR, o.chest);
  o.skirtMorph = o.skirt.children[0]?.morphTargetInfluences; o.capeMorph = o.cape.children[0].children[0].children[0]?.morphTargetInfluences;
  body.rotation.order = 'YXZ'; o.legL.rotation.order = o.legR.rotation.order = 'ZYX'; o.hips.rotation.order = o.chest.rotation.order = o.head.rotation.order = 'YXZ';
  body.add(o.hips); root.add(body);
  return o;
}
export const HAND = -0.37, THIGH = 0.5, SHIN = 0.47, SOLE = 0.09;

// ---- Monsters ----------------------------------------------------------------------------------------
function enemyParts(k) {
  return once('e' + k, () => {
    if (k === 'z') { // rotting, hunched, one shoulder low
      const F = S(0x6f7d56, 0.6, 0, 0.9), W = S(0x5a2620, 0.35, 0, 0.8), C = S(0x3e3a40, 0.95, 0, 0.93), T = S(0x2c2a2a, 0.95, 0, 0.9), B = BONE;
      const ribs = []; for (let i = 0; i < 4; i++) ribs.push(['tube', [[[0.02, 0.36 + i * 0.075, -0.185], [0.12, 0.375 + i * 0.075, -0.18], [0.21, 0.4 + i * 0.075, -0.09]], 0.013], [0, 0, 0], B]);
      return {
        torso: part([['ell', [0.2, 0.16, 0.15], [0, 0.0, 0], T], ['cyl', [0.2, 0.18, 0.34, 14, 0.72], [0, 0.18, 0], F], ['ell', [0.26, 0.26, 0.18], [0, 0.44, 0], C, [0, 0, 0.1]], ['ell', [0.13, 0.16, 0.05], [0.12, 0.46, -0.145], W], ...ribs, ['cap', [0.095, 0.4], [0, 0.6, 0.02], C, [0, 0, Math.PI / 2 - 0.16]], ['robe', [0.21, 0.27, 0.36, 6, 0.16], [0, 0.0, 0], C], ['cyl', [0.065, 0.09, 0.2], [0, 0.73, -0.05], F, [-0.35, 0, 0]]]),
        head: part([['ell', [0.155, 0.19, 0.18], [0, 0.17, 0], F], ['ell', [0.1, 0.07, 0.11], [0.012, -0.015, -0.06], F, [0.3, 0, 0.1]], ['ell', [0.07, 0.045, 0.06], [0, 0.045, -0.13], S(0x1a0a0a, 0.7, 0, 0)], ['round', [0.09, 0.022, 0.02, 0.006], [0, 0.072, -0.175], B], ['round', [0.08, 0.02, 0.02, 0.006], [0.01, 0.012, -0.16], B], ['ell', [0.045, 0.035, 0.03], [-0.06, 0.18, -0.15], S(0x14100e, 0.9, 0, 0)], ['ell', [0.045, 0.035, 0.03], [0.06, 0.175, -0.15], S(0x14100e, 0.9, 0, 0)], ['ell', [0.07, 0.06, 0.05], [0.1, 0.27, -0.08], W], ['shell', [0.163, 0.2, 0.19, 1.6, 1.3], [-0.01, 0.175, 0.01], HAIR]], [['ell', [0.019, 0.016, 0.012], [-0.06, 0.18, -0.176], 0xffe9a0], ['ell', [0.013, 0.011, 0.012], [0.06, 0.175, -0.176], 0xffd060]]),
        armL: part([['ell', [0.1, 0.1, 0.1], [0, -0.02, 0], C], ['robe', [0.09, 0.11, 0.24, 5, 0.09], [0, -0.12, 0], C], ['cyl', [0.062, 0.05, 0.36], [0, -0.22, 0], F], ['ell', [0.055, 0.055, 0.055], [0, -0.41, 0], F], ['cyl', [0.052, 0.04, 0.34], [0, -0.58, 0], F], ['ell', [0.045, 0.06, 0.05], [0, -0.78, 0], F], ...[-0.03, -0.01, 0.012, 0.032].map((x, i) => ['cap', [0.01, 0.09], [x, -0.87, -0.01 * i], F, [0.3, 0, x * 4]])]),
        armR: part([['ell', [0.1, 0.1, 0.1], [0, -0.02, 0], C], ['robe', [0.09, 0.12, 0.34, 5, 0.12], [0, -0.17, 0], C], ['cyl', [0.062, 0.05, 0.38], [0, -0.22, 0], F], ['ell', [0.058, 0.055, 0.058], [0, -0.42, 0], W], ['cyl', [0.022, 0.018, 0.3], [0, -0.56, 0.012], B], ['cyl', [0.016, 0.014, 0.28], [0, -0.55, -0.025], B], ['ell', [0.035, 0.05, 0.04], [0, -0.73, 0], B], ...[-0.022, 0, 0.022].map((x) => ['cap', [0.008, 0.09], [x, -0.81, 0], B, [0.35, 0, x * 5]])]),
        leg: part([['cyl', [0.115, 0.085, 0.5], [0, -0.22, 0], T], ['ell', [0.085, 0.09, 0.09], [0, -0.47, -0.02], T], ['robe', [0.085, 0.1, 0.34, 5, 0.12], [0, -0.62, 0], T], ['cyl', [0.06, 0.045, 0.42], [0, -0.7, 0.01], F], ['ell', [0.065, 0.045, 0.14], [0, -0.93, -0.05], F]]),
      };
    }
    if (k === 'c') { // low, wet, all legs and spines
      const M = S(0x5e1f26, 0.32, 0, 0.9), D = S(0x2c1014, 0.4, 0, 0.9);
      const body = [['ell', [0.27, 0.2, 0.42], [0, 0.04, -0.12], M], ['ell', [0.23, 0.19, 0.4], [0, 0.05, 0.4], D], ['ell', [0.13, 0.12, 0.26], [0, 0.03, 0.85], M]];
      for (let i = 0; i < 7; i++) body.push(['cone', [0.035, 0.3 - Math.abs(i - 2.5) * 0.035, 7], [0, 0.27 - Math.abs(i - 2) * 0.014, -0.4 + i * 0.19], BONE, [0.5, 0, 0]], ['ell', [0.06, 0.05, 0.07], [0, 0.2, -0.4 + i * 0.19], D]);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) body.push(['tube', [[[0, 0.2, -0.32 + i * 0.16], [s * 0.2, 0.15, -0.34 + i * 0.16], [s * 0.27, 0, -0.36 + i * 0.16]], 0.018], [0, 0, 0], D]);
      return {
        torso: part(body),
        head: part([['ell', [0.17, 0.14, 0.24], [0, 0.08, -0.18], S(0xa8987c, 0.5, 0, 0.9)], ['ell', [0.12, 0.09, 0.2], [0, 0.04, -0.34], S(0xa8987c, 0.5, 0, 0.9)], ['ell', [0.1, 0.035, 0.24], [0, -0.09, -0.3], D, [0.3, 0, 0]], ...[-0.09, -0.055, -0.02, 0.02, 0.055, 0.09].flatMap((x, i) => [['cone', [0.012, 0.09 + (i % 2) * 0.04, 6], [x, -0.03, -0.5 + Math.abs(x) * 1.4], BONE, [Math.PI, 0, 0]], ['cone', [0.011, 0.07, 6], [x * 0.9, -0.07, -0.46 + Math.abs(x) * 1.2], BONE]]), ['ell', [0.05, 0.045, 0.05], [-0.1, 0.11, -0.33], S(0x120608, 0.9, 0, 0)], ['ell', [0.05, 0.045, 0.05], [0.1, 0.11, -0.33], S(0x120608, 0.9, 0, 0)]], [['ell', [0.022, 0.022, 0.018], [-0.108, 0.115, -0.368], 0xff6a3c], ['ell', [0.022, 0.022, 0.018], [0.108, 0.115, -0.368], 0xff6a3c]]),
        leg: part([['tube', [[[0, 0.05, 0], [0.24, 0.3, 0], [0.42, 0.34, 0]], 0.058], [0, 0, 0], M], ['ell', [0.075, 0.075, 0.075], [0.43, 0.33, 0], D], ['tube', [[[0.43, 0.33, 0], [0.58, 0.0, 0], [0.62, -0.38, 0]], 0.036], [0, 0, 0], D], ['cone', [0.04, 0.24, 7], [0.63, -0.46, 0], BONE, [Math.PI, 0, 0.05]]]),
      };
    }
    const C = S(0x17131f, 1, 0, 0.8), D = S(0x0b0910, 1, 0, 0.7), N = S(0x8d8696, 0.4, 0, 0.6); // shade: no legs, torn cloak, long claws
    return {
      torso: part([['robe', [0.2, 0.62, 1.75, 9, 0.5], [0, 0.98, 0], C], ['robe', [0.16, 0.46, 1.5, 7, 0.55], [0, 0.95, 0], D], ['robe', [0.13, 0.5, 0.62, 8, 0.24], [0, 1.72, 0], D], ['ell', [0.34, 0.18, 0.2], [0, 1.72, 0.02], C]]),
      head: part([['shell', [0.23, 0.31, 0.27, 0.8], [0, 0.16, 0.02], C], ['cone', [0.15, 0.36, 12], [0, 0.42, 0.17], C, [0.95, 0, 0]], ['ell', [0.17, 0.23, 0.17], [0, 0.13, 0.03], S(0x020103, 1, 0, 0)]], [['ell', [0.036, 0.012, 0.012], [-0.062, 0.17, -0.142], 0xd9a6ff, [0, 0, -0.35]], ['ell', [0.036, 0.012, 0.012], [0.062, 0.17, -0.142], 0xd9a6ff, [0, 0, 0.35]]]),
      arm: part([['robe', [0.08, 0.2, 0.85, 6, 0.3], [0, -0.38, 0], C], ['cyl', [0.032, 0.022, 0.9], [0, -0.5, 0], N], ['ell', [0.045, 0.07, 0.03], [0, -0.96, 0], N], ...[-0.05, -0.017, 0.017, 0.05].flatMap((x) => [['cyl', [0.011, 0.009, 0.2, 6], [x * 1.2, -1.09, 0], N, [0, 0, x * 2]], ['cone', [0.011, 0.24, 6], [x * 1.6, -1.29, -0.03], N, [Math.PI + 0.25, 0, x * 2]]])]),
    };
  });
}
export function enemy(k) {
  if (k === 'b') return graveKing();
  const q = enemyParts(k), root = new THREE.Group(), body = new THREE.Group(), o = { root, body, k };
  root.add(body);
  if (k === 'z') {
    o.torso = at(copy(q.torso), 0, 0.95, 0.04); o.torso.rotation.x = -0.24; o.head = at(copy(q.head), 0.02, 1.69, -0.2); o.armL = at(copy(q.armL), -0.32, 1.52, -0.1); o.armR = at(copy(q.armR), 0.32, 1.44, -0.1); o.legL = at(copy(q.leg), -0.12, 0.96, 0.03); o.legR = at(copy(q.leg), 0.12, 0.96, 0.03);
    body.add(o.torso, o.head, o.armL, o.armR, o.legL, o.legR);
  } else if (k === 'c') {
    o.torso = at(copy(q.torso), 0, 0.55, 0); o.head = at(copy(q.head), 0, 0.58, -0.45);
    o.legs = [[1, -0.3], [-1, -0.3], [1, 0.35], [-1, 0.35]].map(([s, z]) => { const l = at(copy(q.leg), s * 0.16, 0.56, z); if (s < 0) l.rotation.y = Math.PI; return l; });
    body.add(o.torso, o.head, ...o.legs);
  } else {
    o.torso = at(copy(q.torso), 0, 0.35, 0); o.head = at(copy(q.head), 0, 2.16, -0.04); o.armL = at(copy(q.arm), -0.34, 2.05, -0.03); o.armR = at(copy(q.arm), 0.34, 2.05, -0.03);
    body.add(o.torso, o.head, o.armL, o.armR);
    o.mat = solidMaterial({ transparent: true }); o.eye = glow.clone(); o.eye.transparent = true;
    root.traverse((m) => { if (m.isMesh) { m.material = m.material === solid ? o.mat : o.eye; m.castShadow = false; } });
  }
  return o;
}

// ---- The Grave King and the Witch --------------------------------------------------------------------------
export const BOSS = { hip: 2.05, thigh: 0.95, shin: 0.9, sole: 0.2, shoulder: 1.75 };
/** The Grave King: a giant dead warlord, too heavy for his own legs. The right arm is a club of swollen flesh
 *  and iron; the left is bare bone, and that is the one that does the magic. */
export function graveKing() {
  const q = once('boss', () => {
    const F = S(0x515d47, 0.6, 0, 0.86), F2 = S(0x39423a, 0.62, 0, 0.9), W = S(0x5c1f1e, 0.35, 0, 0.8), C = S(0x1c1822, 0.95, 0, 0.8), P = S(0x2e1838, 0.92, 0, 0.65), RUST = S(0x5b3b28, 0.72, 0.55, 0.85), B = BONE, Mg = 0xb04cff, Mb = 0xe0b0ff, link = (p, r, k = 1) => ['ring', [0.13 * k, 0.04 * k, 10], p, IRON, r];
    const torso = [['ell', [1.08, 0.78, 0.9], [0, 0.34, -0.16], F], ['ell', [0.86, 0.5, 0.6], [0.06, 0.12, -0.42], F2], ['ell', [0.3, 0.2, 0.1], [0.42, 0.42, -0.86], W, [0.1, -0.4, 0.3]], ['ell', [1.05, 0.82, 0.72], [0, 1.2, 0.05], F], ['cap', [0.46, 1.35], [0, 1.68, 0.1], F, FLAT], ['ell', [0.72, 0.52, 0.5], [0, 1.72, 0.42], F2], ['ell', [0.5, 0.36, 0.3], [0.5, 1.36, -0.5], F], ['ell', [0.42, 0.52, 0.2], [-0.4, 1.16, -0.55], W], ['ell', [0.3, 0.4, 0.14], [-0.4, 1.16, -0.68], S(0x120610, 0.9, 0, 0)]];
    for (let i = 0; i < 5; i++) torso.push(['tube', [[[-0.02, 0.76 + i * 0.2, -0.72 - (i === 2 ? 0.06 : 0)], [-0.36, 0.8 + i * 0.2, -0.86], [-0.74, 0.88 + i * 0.2, -0.56], [-0.92, 0.95 + i * 0.2, -0.1]], 0.05], [0, 0, 0], B]); // the ribs stand open over what burns inside
    for (let i = 0; i < 8; i++) torso.push(['cone', [0.11, 0.62 - Math.abs(i - 5) * 0.06, 7], [jit(i) * 0.1 - 0.05, 0.35 + i * 0.23, 0.72 + Math.sin(i * 0.45) * 0.2], B, [1.0 - i * 0.1, 0, (jit(i + 3) - 0.5) * 0.5]]);
    for (let i = 0; i < 10; i++) torso.push(link([0.72 - i * 0.15, 1.75 - i * 0.145, -0.42 - Math.sin(i * 0.33) * 0.36], [0, i % 2 ? 1.4 : 0.2, 0.75]));
    torso.push(['drape', [1.0, 1.4, 1.75, -1.45, 2.9], [0, 0.98, 0.12], C], ['drape', [1.04, 1.3, 1.2, -1.2, 2.4], [0, 1.2, 0.14], P], ['shell', [0.98, 0.34, 0.8, 1.0, 1.6], [0, 1.78, 0.2], P], ['ell', [0.56, 0.36, 0.52], [1.08, 1.84, 0.05], RUST], ['cyl', [0.54, 0.6, 0.12, 14], [1.1, 1.72, 0.05], IRON, [0, 0, -0.25]], ...[0, 1, 2, 3].map((i) => ['cone', [0.09, 0.5, 7], [0.85 + i * 0.19, 2.18 - i * 0.1, 0.05 + (i % 2) * 0.16], IRON, [0, 0, -0.2 - i * 0.28]]));
    const crown = []; for (let i = 0; i < 9; i++) { const a = -2.5 + i * 0.625, k = i % 2; crown.push(['cone', [0.065, (k ? 0.34 : 0.56) + jit(i) * 0.12, 5], [Math.sin(a) * 0.4, 0.86 + (k ? 0 : 0.1), -Math.cos(a) * 0.42 + 0.03], i === 6 ? B : RUST, [-Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2]]); }
    const claw = (x, y, l, z = -0.06) => [['cap', [0.05, l * 0.45], [x, y - l * 0.3, z], B, [0.2, 0, x * 0.8]], ['cone', [0.05, l * 0.6, 6], [x * 1.35, y - l * 0.95, z - 0.1], B, [Math.PI + 0.4, 0, x * 0.7]]];
    return {
      torso: part(torso, [['ell', [0.24, 0.32, 0.12], [-0.42, 1.18, -0.7], Mg], ['ell', [0.13, 0.19, 0.08], [-0.42, 1.2, -0.79], Mb], ...[0, 1, 2, 3].map((i) => ['box', [0.03, 0.34 - i * 0.04, 0.04], [0.16 + i * 0.13, 0.95 - i * 0.2, -0.79 + i * 0.035], Mg, [0, 0, 0.5 - i * 0.35]])]),
      waist: part([['robe', [0.92, 1.12, 1.0, 10, 0.5], [0, -0.42, 0], C], ['robe', [0.94, 1.0, 0.65, 7, 0.4], [0, -0.3, 0], P], ['cyl', [0.95, 0.97, 0.2, 22, 0.98], [0, -0.06, 0], RUST], ['ell', [0.2, 0.24, 0.12], [0, -0.08, -0.98], B], ['ell', [0.055, 0.06, 0.03], [-0.07, -0.05, -1.09], C], ['ell', [0.055, 0.06, 0.03], [0.07, -0.05, -1.09], C], ...[0, 1, 2, 3].map((i) => link([0.6, -0.2 - i * 0.18, -0.84], [0, i % 2 ? 1.4 : 0.3, 0], 0.9))]),
      head: part([['ell', [0.4, 0.47, 0.44], [0, 0.42, 0], F], ['ell', [0.34, 0.3, 0.3], [-0.08, 0.52, -0.14], B], ['round', [0.6, 0.12, 0.2, 0.05], [0, 0.58, -0.34], F2, [0.2, 0, -0.06]], ['ell', [0.13, 0.1, 0.08], [-0.17, 0.44, -0.37], C], ['ell', [0.13, 0.1, 0.08], [0.17, 0.44, -0.37], C], ['cone', [0.07, 0.15, 5], [0, 0.3, -0.42], C], ['ell', [0.27, 0.2, 0.2], [0, 0.14, -0.28], S(0x14060c, 0.8, 0, 0)], ['ell', [0.29, 0.13, 0.29], [0.03, -0.1, -0.2], F2, [0.3, 0, 0.08]], ...[-0.18, -0.09, 0, 0.09, 0.18].flatMap((x, i) => [['cone', [0.035, 0.16 + (i % 2) * 0.06, 6], [x, 0.17, -0.45 + Math.abs(x) * 0.5], B, [Math.PI, 0, 0]], ['cone', [0.035, 0.18 - (i % 2) * 0.05, 6], [x, 0.02, -0.45 + Math.abs(x) * 0.5], B]]), ['cyl', [0.43, 0.42, 0.14, 18, 1.06], [0, 0.72, 0.02], RUST], ...crown, ['cyl', [0.28, 0.4, 0.5], [0, -0.08, 0.2], F, [-0.5, 0, 0]]],
        [['ell', [0.075, 0.05, 0.03], [-0.17, 0.44, -0.44], 0xc05cff, [0, 0, -0.35]], ['ell', [0.075, 0.05, 0.03], [0.17, 0.44, -0.44], 0xc05cff, [0, 0, 0.35]], ['ell', [0.15, 0.07, 0.05], [0, 0.11, -0.4], 0x7a1fd1], ['gem', [0.07, 1.5], [0, 0.8, -0.44], Mb]]),
      upperR: part([['ell', [0.5, 0.48, 0.48], [0, -0.02, 0], F], ['ell', [0.4, 0.66, 0.4], [0, -0.48, 0], F], ['ell', [0.2, 0.26, 0.16], [0.24, -0.5, -0.2], W], ['cyl', [0.41, 0.4, 0.14, 14], [0, -0.78, 0], IRON]]),
      foreR: part([['ell', [0.38, 0.36, 0.38], [0, 0, 0], F2], ['cyl', [0.36, 0.46, 0.85, 14], [0, -0.42, 0], F], ['cyl', [0.47, 0.52, 0.42, 12], [0, -0.62, 0], RUST], ['boulder', [0.6, 4, 0.92], [0, -1.18, 0], F2], ...[0, 1, 2, 3].map((i) => ['ell', [0.15, 0.2, 0.2], [-0.33 + i * 0.22, -1.44, -0.3], F]), ...[0, 1, 2, 3, 4, 5].map((i) => { const a = i * 1.05; return ['cone', [0.09, 0.42, 6], [Math.sin(a) * 0.54, -0.62, Math.cos(a) * 0.54], IRON, [Math.cos(a) * 1.5, 0, -Math.sin(a) * 1.5]]; }), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => link([Math.sin(i * 0.7) * 0.56, -1.05 + Math.sin(i * 1.4) * 0.05, Math.cos(i * 0.7) * 0.56], [i % 2 ? 1.3 : 0, i * 0.7, 0.3]))]),
      upperL: part([['ell', [0.4, 0.36, 0.38], [0, 0, 0], F2], ['robe', [0.34, 0.5, 0.7, 8, 0.4], [0, -0.26, 0], C], ['cyl', [0.13, 0.11, 0.9], [0, -0.52, 0], B], ['ell', [0.17, 0.16, 0.16], [0, -0.98, 0], B]]),
      foreL: part([['ell', [0.16, 0.16, 0.16], [0, 0, 0], B], ['cyl', [0.085, 0.07, 0.95], [-0.07, -0.5, 0], B, [0, 0, 0.05]], ['cyl', [0.065, 0.06, 0.92], [0.08, -0.5, 0.03], B, [0, 0, -0.06]], ['cyl', [0.19, 0.17, 0.22, 12], [0, -0.78, 0], RUST], ['ell', [0.17, 0.17, 0.1], [0, -1.05, 0], B], ...claw(-0.15, -1.12, 0.42), ...claw(-0.05, -1.16, 0.5), ...claw(0.06, -1.16, 0.48), ...claw(0.16, -1.1, 0.4), ['cone', [0.05, 0.34, 6], [0.22, -1.08, -0.14], B, [Math.PI + 1.0, 0, 0.9]]], [['gem', [0.12, 1.5], [0, -1.3, -0.3], Mb], ['gem', [0.07, 2.2], [0.11, -1.12, -0.34], Mg, [0, 0, 0.3]], ['gem', [0.07, 2.2], [-0.12, -1.14, -0.3], Mg, [0, 0, -0.4]], ['box', [0.03, 0.5, 0.03], [0, -0.45, -0.1], Mg]]),
      thigh: part([['cyl', [0.44, 0.34, 0.98, 14], [0, -0.45, 0], F2], ['ell', [0.46, 0.36, 0.44], [0, -0.04, 0], C]]), shin: part([['ell', [0.36, 0.34, 0.36], [0, 0, 0], F], ['ell', [0.24, 0.24, 0.14], [0, 0.02, -0.28], RUST], ['cyl', [0.33, 0.36, 0.85, 14], [0, -0.45, 0], F], ['robe', [0.36, 0.44, 0.5, 6, 0.3], [0, -0.62, 0], C]]), foot: part([['ell', [0.4, 0.24, 0.52], [0, 0, -0.14], F2], ...[-0.22, -0.07, 0.08, 0.22].map((x) => ['cone', [0.07, 0.26, 6], [x, -0.08, -0.64], B, [-Math.PI / 2, 0, 0]])]),
    };
  });
  const j = (x, y, z, ...kids) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(...kids); return g; }, B = BOSS, o = { k: 'b', root: new THREE.Group(), body: new THREE.Group() };
  o.elbowL = j(0, -1, 0, copy(q.foreL)); o.elbowR = j(0, -1, 0, copy(q.foreR)); o.armL = j(-1.16, B.shoulder - 0.05, 0, copy(q.upperL), o.elbowL); o.armR = j(1.24, B.shoulder - 0.1, 0, copy(q.upperR), o.elbowR);
  o.head = j(0, 2.1, -0.32, copy(q.head)); o.chest = j(0, 0, 0, copy(q.torso), o.head, o.armL, o.armR);
  o.footL = j(0, -B.shin, 0, copy(q.foot)); o.footR = j(0, -B.shin, 0, copy(q.foot)); o.kneeL = j(0, -B.thigh, 0, copy(q.shin), o.footL); o.kneeR = j(0, -B.thigh, 0, copy(q.shin), o.footR);
  o.legL = j(-0.5, 0, 0, copy(q.thigh), o.kneeL); o.legR = j(0.5, 0, 0, copy(q.thigh), o.kneeR); o.legL.rotation.order = o.legR.rotation.order = 'ZYX'; o.chest.rotation.order = 'YXZ';
  o.hips = j(0, B.hip, 0, copy(q.waist), o.legL, o.legR, o.chest); o.body.add(o.hips); o.root.add(o.body);
  return o;
}
/** What the traitor becomes when the darkness wins. */
export function witch() {
  const C = S(0x120d18, 0.95, 0, 0.6), D = S(0x07050a, 1, 0, 0.5), P = S(0x35103f, 0.9, 0, 0.6), K = S(0x9aa58e, 0.5, 0, 0.6), G = S(0x7a5a2a, 0.35, 0.9, 0.4), feather = [], hair = [];
  for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2); feather.push(['cone', [0.075, 0.5 + k * 0.03, 5], [s * (0.2 + k * 0.045), 1.78 + 0.1 - k * 0.035, 0.12 - (k % 3) * 0.07], D, [0.35, 0, -s * (0.65 + k * 0.11)]]); }
  for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.34; hair.push(['tube', [[[Math.sin(a) * 0.13, 0.25, Math.cos(a) * 0.13], [Math.sin(a) * 0.22, 0.02, Math.cos(a) * 0.2 + 0.02], [Math.sin(a) * 0.3, -0.35, Math.cos(a) * 0.25 + 0.06], [Math.sin(a) * 0.36, -0.75 - jit(i) * 0.3, Math.cos(a) * 0.32 + 0.1]], 0.032], [0, 0, 0], S(0x1a1420, 0.6, 0, 0.8)]); }
  const arm = () => part([['robe', [0.085, 0.27, 0.62, 7, 0.22], [0, -0.28, 0], C], ['cyl', [0.042, 0.034, 0.46], [0, -0.24, 0], K]]), fore = () => part([['robe', [0.1, 0.34, 0.5, 7, 0.34], [0, -0.16, 0.04], P], ['cyl', [0.034, 0.026, 0.48], [0, -0.24, 0], K], ['ell', [0.045, 0.07, 0.03], [0, -0.52, 0], K], ...[-0.05, -0.018, 0.018, 0.05].flatMap((x) => [['cyl', [0.011, 0.009, 0.18, 6], [x * 1.2, -0.65, 0], K, [0, 0, x * 3]], ['cone', [0.012, 0.17, 6], [x * 1.9, -0.81, -0.02], D, [Math.PI + 0.25, 0, x * 3]]])]);
  const o = { root: new THREE.Group(), body: new THREE.Group() }, j = (x, y, z, ...kids) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(...kids); return g; };
  o.robe = cloth([['robe', [0.2, 0.85, 1.5, 11, 0.42], [0, 0.55, 0], C], ['robe', [0.18, 0.66, 1.4, 9, 0.5], [0, 0.55, 0], D], ['robe', [0.21, 0.6, 0.9, 6, 0.3], [0, 0.82, 0.02], P]], 'skirt');
  o.elbowL = j(0, -0.46, 0, fore()); o.elbowR = j(0, -0.46, 0, fore()); o.armL = j(-0.27, 1.74, 0, arm(), o.elbowL); o.armR = j(0.27, 1.74, 0, arm(), o.elbowR);
  o.head = j(0, 1.92, -0.02, part([['ell', [0.125, 0.17, 0.145], [0, 0.13, 0], K], ['cone', [0.075, 0.16, 9], [0, -0.03, -0.07], K, [Math.PI - 0.25, 0, 0]], ['cone', [0.024, 0.13, 7], [0, 0.1, -0.17], K, [-1.9, 0, 0]], ['ell', [0.036, 0.03, 0.02], [-0.05, 0.16, -0.125], D], ['ell', [0.036, 0.03, 0.02], [0.05, 0.16, -0.125], D], ['ell', [0.06, 0.014, 0.02], [0, 0.03, -0.13], D], ...hair,
    ['cyl', [0.46, 0.5, 0.025, 26], [0, 0.265, 0], C, [0.07, 0, 0.04]], ['cyl', [0.12, 0.2, 0.3, 16], [0, 0.41, 0.01], C], ['cyl', [0.055, 0.12, 0.28, 12], [0.02, 0.67, 0.05], C, [0.3, 0, -0.15]], ['cone', [0.056, 0.34, 10], [0.09, 0.92, 0.17], C, [0.9, 0, -0.55]], ['cyl', [0.196, 0.205, 0.06, 18], [0, 0.305, 0], P], ['round', [0.09, 0.08, 0.02, 0.01], [0, 0.31, -0.21], G],
    ...[-1, 1].map((s) => ['tube', [[[s * 0.13, 0.32, -0.02], [s * 0.34, 0.42, -0.02], [s * 0.46, 0.62, 0.02], [s * 0.4, 0.86, 0.08]], 0.03], [0, 0, 0], BONE])], [['ell', [0.021, 0.014, 0.012], [-0.05, 0.16, -0.143], 0xff5cf0, [0, 0, -0.35]], ['ell', [0.021, 0.014, 0.012], [0.05, 0.16, -0.143], 0xff5cf0, [0, 0, 0.35]]]));
  o.chest = part([['cyl', [0.17, 0.145, 0.34, 16, 0.72], [0, 1.4, 0], P], ['ell', [0.24, 0.22, 0.16], [0, 1.62, 0], C], ['cap', [0.075, 0.36], [0, 1.74, 0], C, FLAT], ['cyl', [0.05, 0.065, 0.2], [0, 1.86, 0], K], ['ell', [0.05, 0.06, 0.04], [0, 1.55, -0.17], BONE], ['cyl', [0.165, 0.17, 0.06, 18, 0.8], [0, 1.25, 0], G], ...feather], [['gem', [0.045, 1.4], [0, 1.68, -0.165], 0xd05cff]]);
  o.body.add(o.robe, o.chest, o.head, o.armL, o.armR); o.root.add(o.body); o.robeMorph = o.robe.children[0].morphTargetInfluences;
  return o;
}

// ---- Scenery ----------------------------------------------------------------------------------
function pine() { // layers of drooping branches, dark inside and lighter at the tips
  const pos = [], tone = [], nor = [], layers = low ? 6 : 10, n = low ? 9 : 13;
  const push = (v, t) => { pos.push(...v); tone.push(t); const l = Math.hypot(v[0], v[2]) || 1; const u = 0.12 + t * 0.66, k = Math.sqrt(1 - u * u); nor.push((v[0] / l) * k, u, (v[2] / l) * k); };
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1), y = 1.0 + t * 3.75, R = 1.5 * (1 - t) ** 0.85 + 0.16, h = 0.75 - t * 0.2;
    for (let j = 0; j < n; j++) {
      const a = ((j + jit(i * 31) + jit(i * 17 + j) * 0.5) / n) * Math.PI * 2, w = (Math.PI / n) * 1.25, r = R * (0.75 + jit(i * 7 + j * 3) * 0.45), drop = 0.3 + r * 0.2;
      const top = [0, y + h, 0], p = (k, b, dy) => [Math.cos(a + b) * k, y + dy, Math.sin(a + b) * k];
      const L = p(r * 0.62, -w, h * 0.2 - drop * 0.45), M = p(r * 0.6, 0, h * 0.42), Q = p(r * 0.62, w, h * 0.2 - drop * 0.45), tip = p(r, 0, -drop);
      for (const [v, k] of [[top, 0.2], [M, 0.55], [L, 0.75], [top, 0.2], [Q, 0.75], [M, 0.55], [M, 0.55], [tip, 1], [L, 0.75], [M, 0.55], [Q, 0.75], [tip, 1]]) push(v, k);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const inner = new THREE.Color(0x0c1a12), tip = new THREE.Color(0x375c44);
  return merged([['cyl', [0.09, 0.24, 2.6, 9], [0, 0.95, 0], BARK], ['cyl', [0.24, 0.42, 0.3, 9], [0, 0.0, 0], BARK], paint(g, S(0xffffff, 0.95, 0, 0.93), (c, i) => c.copy(inner).lerp(tip, tone[i] * tone[i]))]);
}
function dead() { // a bare tree, grown branch by branch
  const list = [['cyl', [0.3, 0.5, 0.3, 9], [0, 0.0, 0], DEADWOOD]]; let id = 0;
  const grow = (p, d, len, r, depth) => {
    const mid = p.clone().addScaledVector(d, len * 0.5).add(new THREE.Vector3(jit(id) - 0.5, 0, jit(id + 1) - 0.5).multiplyScalar(len * 0.22)), end = p.clone().addScaledVector(d, len);
    list.push(['tube', [[p.toArray(), mid.toArray(), end.toArray()], r, depth > 1 ? 4 : 2], [0, 0, 0], DEADWOOD]); id += 2;
    if (depth === 0) return;
    for (let i = 0, n = depth > 1 ? 3 : 2; i < n; i++) { const a = i * (6.28 / n) + jit(id) * 2, s = 0.55 + jit(id + 3) * 0.45; grow(depth > 1 && i ? mid.clone().lerp(end, 0.4 + 0.3 * i) : end.clone().addScaledVector(d, -0.04), d.clone().add(new THREE.Vector3(Math.cos(a) * s, 0.1, Math.sin(a) * s)).normalize(), len * (0.5 + jit(id) * 0.18), r * 0.55, depth - 1); }
  };
  grow(new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.08, 1, 0.03).normalize(), 2.3, 0.21, low ? 2 : 3);
  return merged(list);
}
const column = (r, h, p, rot) => [['cyl', [r * 0.93, r, h, 18], p, STONE, rot]];
export const PROPS = {
  pine, dead,
  rock: () => merged([['boulder', [1.0, 1], [0, 0.25, 0], STONE2], ['boulder', [0.55, 4], [0.85, 0.12, 0.35], STONE2], ['boulder', [0.34, 7], [-0.7, 0.08, 0.7], STONE]]),
  ruin: () => merged([['round', [1.6, 0.34, 1.6, 0.05], [0, 0.1, 0], STONE2], ['round', [1.35, 0.2, 1.35, 0.04], [0, 0.35, 0], STONE], ...column(0.5, 1.3, [0, 1.08, 0]), ...column(0.47, 1.0, [0.04, 2.22, 0.01], [0, 0.4, 0.035]), ['boulder', [0.45, 3, 0.7], [0.07, 2.8, 0.02], STONE], ...column(0.47, 1.2, [1.65, 0.4, 0.8], [1.5, 0.3, 0.5]), ['boulder', [0.3, 5], [-1.0, 0.1, 0.9], STONE2], ['boulder', [0.22, 9], [0.7, 0.08, -1.1], STONE]]),
  grave: () => merged([['round', [0.74, 0.8, 0.17, 0.035], [0, 0.4, 0], STONE, [-0.1, 0, 0.08]], ['cyl', [0.37, 0.37, 0.17, 20], [-0.063, 0.79, 0.078], STONE, [Math.PI / 2 - 0.1, 0, 0.08]], ['round', [0.36, 0.06, 0.03, 0.01], [-0.05, 0.76, -0.015], STONE2, [-0.1, 0, 0.08]], ['round', [0.06, 0.4, 0.03, 0.01], [-0.045, 0.68, -0.02], STONE2, [-0.1, 0, 0.08]], ['ell', [0.46, 0.15, 0.95], [0, 0.03, -0.95], S(0x2e2620, 1, 0, 1)]]),
  lantern: () => merged([['cyl', [0.2, 0.26, 0.3, 10], [0, 0.1, 0], STONE2], ['cyl', [0.05, 0.075, 3.0, 10], [0, 1.55, 0], IRON], ['ell', [0.09, 0.06, 0.09], [0, 0.45, 0], IRON], ['tube', [[[0, 2.75, 0], [0.12, 3.06, 0], [0.45, 3.14, 0], [0.72, 3.02, 0]], 0.032], [0, 0, 0], IRON], ['cone', [0.27, 0.17, 6], [0.72, 2.97, 0], IRON], ['cyl', [0.2, 0.2, 0.04, 6], [0.72, 2.87, 0], IRON], ['cyl', [0.17, 0.13, 0.05, 6], [0.72, 2.32, 0], IRON], ...[0, 1, 2, 3, 4, 5].map((i) => ['cyl', [0.011, 0.011, 0.54, 5], [0.72 + Math.cos(i * 1.047) * 0.16, 2.6, Math.sin(i * 1.047) * 0.16], IRON])]),
};
export const lanternGlass = () => merged([['cyl', [0.13, 0.11, 0.48, 6], [0.72, 2.6, 0], 0xffffff]]);

export function shrine() {
  const o = { root: part([['round', [3.2, 0.5, 3.2, 0.06], [0, 0.02, 0], STONE2], ['round', [2.5, 0.4, 2.5, 0.05], [0, 0.42, 0], STONE], ['cyl', [0.62, 0.8, 0.55, 8], [0, 0.85, 0], STONE2], ['cyl', [0.78, 0.7, 0.14, 8], [0, 1.18, 0], STONE],
    ...[[-1.3, -1.3, 2.5], [1.3, -1.3, 1.4], [-1.3, 1.3, 1.9], [1.3, 1.3, 2.7]].flatMap(([x, z, h], i) => [['round', [0.56, 0.3, 0.56, 0.04], [x, 0.35, z], STONE2], ['cyl', [0.19, 0.22, h, 14], [x, h / 2 + 0.2, z], STONE], h > 2 ? ['round', [0.54, 0.2, 0.54, 0.04], [x, h + 0.26, z], STONE2] : ['boulder', [0.21, i + 2], [x, h + 0.2, z], STONE]])]) };
  o.gem = new THREE.Mesh(merged([['gem', [0.3, 1.9], [0, 0, 0], 0xffffff]]), new THREE.MeshBasicMaterial({ color: 0xb46bff }));
  o.gem.position.y = 2.1;
  o.root.add(o.gem);
  return o;
}
export const runeStone = () => part([['boulder', [0.36, 2, 1.15], [0, 0, 0], S(0x7a6a48, 0.8, 0, 0.94)]].map((s) => { const g = shape(s); g.scale(1, 1, 0.42); g.computeVertexNormals(); return g; }), [['box', [0.045, 0.42, 0.36], [0, 0, 0], 0xffd98a], ['box', [0.2, 0.04, 0.36], [0.06, 0.1, 0], 0xffd98a, [0, 0, 0.6]], ['box', [0.18, 0.04, 0.36], [-0.05, -0.08, 0], 0xffd98a, [0, 0, -0.6]]]);
export function trace(circle) { // what dark magic leaves on the ground
  const o = new THREE.Group(), g = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: circle, color: 0x9a35ff, transparent: true, depthWrite: false, side: THREE.DoubleSide })); g.position.y = 0.16; g.renderOrder = 1;
  const s = new THREE.Group(); s.add(g); o.add(s, part([], [0, 1, 2, 3, 4].map((i) => ['gem', [0.07, 2.4], [Math.cos(i * 1.257) * 0.75, 0.22 + (i % 2) * 0.14, Math.sin(i * 1.257) * 0.75], 0xb45cff, [Math.sin(i * 1.257) * 0.5, 0, -Math.cos(i * 1.257) * 0.5]])));
  return o;
}
export function darkCrystal() {
  const o = part([['boulder', [0.5, 3, 0.5], [0, 0.1, 0], S(0x1a1420, 0.7, 0, 0.94)]], [['gem', [0.22, 3.4], [0, 0.95, 0], 0x7a1fd1], ['gem', [0.13, 3], [0.32, 0.55, 0.1], 0xa84dff, [0, 0, -0.4]], ['gem', [0.12, 3], [-0.3, 0.5, -0.1], 0xa84dff, [0, 0, 0.5]]]);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.5, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xa84dff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  beam.position.y = 13;
  o.add(beam);
  return o;
}

// The portal's ring lies in pieces and rises back into place as it is mended.
export function portal() {
  const root = new THREE.Group(), stones = [], R = 4.2, N = 13;
  root.add(part([['cyl', [8.2, 8.7, 0.5, 40], [0, -0.12, 0], STONE2], ['cyl', [6.6, 6.9, 0.3, 40], [0, 0.18, 0], STONE], ['round', [2.2, 2.0, 2.0, 0.07], [-4.2, 0.9, 0], STONE], ['round', [2.2, 2.0, 2.0, 0.07], [4.2, 0.9, 0], STONE], ['round', [2.5, 0.35, 2.3, 0.05], [-4.2, 0.4, 0], STONE2], ['round', [2.5, 0.35, 2.3, 0.05], [4.2, 0.4, 0], STONE2]]));
  for (let i = 0; i < N; i++) {
    const a = -0.25 + (i / (N - 1)) * (Math.PI + 0.5);
    const g = part([['round', [1.28, 1.2, 1.3, 0.07], [0, 0, 0], i % 2 ? STONE : STONE2], ['round', [1.4, 0.24, 1.42, 0.05], [0, -0.5, 0], STONE2]], [['box', [0.07, 0.62, 1.32], [0, 0.1, 0], 0x74e0ff], ['box', [0.34, 0.06, 1.32], [0, 0.22, 0], 0x74e0ff, [0, 0, i % 2 ? 0.6 : -0.6]]]);
    const home = new THREE.Vector3(Math.cos(a) * R, 4.4 + Math.sin(a) * R, 0), k = i * 2.4;
    const fallen = new THREE.Vector3(Math.cos(k) * (5.4 + (i % 3)), 0.75, Math.sin(k) * (4.2 + (i % 4) * 0.6));
    if (i < 2 || i > N - 3) fallen.copy(home);
    stones.push({ g, home, fallen, rot: a - Math.PI / 2, tilt: new THREE.Euler(k, k * 0.7, k * 1.3), solid: fallen.equals(home), k: 0 });
    root.add(g);
  }
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, power: { value: 0 }, evil: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 v; uniform float t, power, evil;
      void main(){ float r = length(v), a = atan(v.y, v.x) + (1.0 - r) * 2.5;
        float s = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - t * 2.4) * sin(a * 5.0 - r * 6.0 + t * 1.7); s = mix(s, 0.5 + 0.5 * sin(a * 9.0 + r * 17.0 - t * 3.1), 0.3);
        vec3 good = mix(vec3(0.02, 0.2, 0.55), vec3(0.6, 0.95, 1.0), s * s), bad = mix(vec3(0.1, 0.0, 0.2), vec3(0.85, 0.2, 1.0), s * s);
        float edge = smoothstep(1.0, 0.86, r) * (0.55 + 0.45 * smoothstep(1.0 - power, 1.15 - power, 1.0 - r + 0.12));
        vec3 c = mix(good, bad, evil) * (0.7 + r * 0.7); gl_FragColor = vec4(c * c * 2.3 + c * 0.12, edge * max(power, evil) * 0.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(3.7, 48), mat);
  disc.position.y = 4.4;
  root.add(disc);
  const sockets = [-2.4, -0.8, 0.8, 2.4].map((x) => {
    const g = part([['cyl', [0.42, 0.52, 0.8, 8], [0, 0.38, 0], STONE2], ['cyl', [0.5, 0.46, 0.12, 8], [0, 0.84, 0], STONE]]);
    const rune = runeStone(); rune.position.y = 1.35; rune.visible = false; g.add(rune);
    g.position.set(x * 1.35, 0.3, 5.4 - Math.abs(x) * 0.35);
    root.add(g);
    return rune;
  });
  return { root, stones, disc, mat, sockets };
}
