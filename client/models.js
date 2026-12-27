// PROTOTYPE - NOT FOR PRODUCTION
// Every figure and prop, shaped in code. Each part is merged into one mesh, so a zombie is
// a handful of draw calls and a crowd of them still runs on a phone. Forward is -z.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { solidMaterial } from './surface.js';
import { headShape, features, form, hand, tuft, bump, scale, times, muscle, CHEST, UPPER, FORE, THIGH_ROWS, SHIN_ROWS } from './faces.js';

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
  if (kind === 'lock') { // a strand that tapers: [points, thick, thin, segments, flatness]
    const c = new THREE.CatmullRomCurve3(s[0].map((q) => new THREE.Vector3(...q))), n = low ? Math.max(3, Math.round((s[3] ?? 10) * 0.6)) : s[3] ?? 10, ring = low ? 5 : 7; g = new THREE.TubeGeometry(c, n, 1, ring); const q = g.attributes.position, P = new THREE.Vector3();
    for (let i = 0; i <= n; i++) { const t = i / n; c.getPointAt(t, P); const k = (s[1] + (s[2] - s[1]) * t ** 1.3) * (i === 0 || i === n ? 0.35 : 1); for (let j = 0; j <= ring; j++) { const o = i * (ring + 1) + j; q.setXYZ(o, P.x + (q.getX(o) - P.x) * k, P.y + (q.getY(o) - P.y) * k, P.z + (q.getZ(o) - P.z) * k * (s[4] ?? 1)); } }
    g.deleteAttribute('uv'); g.computeVertexNormals(); const N = g.attributes.normal; // smooth across the seam by hand: merging corners is slow, and there are hundreds of strands
    for (let i = 0; i <= n; i++) { const a = i * (ring + 1), b = a + ring, v = P.set(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  }
  if (kind === 'lid') g = new THREE.SphereGeometry(s[0], s[2] ?? 16, 6, 0, Math.PI * 2, 0, s[1]);
  if (kind === 'plate') { g = new THREE.SphereGeometry(1, seg(16), seg(8), Math.PI * 1.5 - s[3], s[3] * 2, s[4], s[5] - s[4]); g.applyMatrix4(new THREE.Matrix4().makeScale(s[0], s[1], s[2])); } // a curved piece of armour over the front
  if (kind === 'lathe') { g = new THREE.LatheGeometry(s[0].map((q) => new THREE.Vector2(...q)), seg(30)); if (s[1]) { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i); q.setY(i, q.getY(i) + (x * x - z * z) * s[1] + Math.sin(Math.atan2(z, x) * 3 + 1) * (x * x + z * z) * s[1] * 0.35); } } g = smoothen(g); }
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
/** Scenery that never moves, as one shape: every piece already stands in its place. `spot` keeps where, and size (hundredths) + turn / 7. */
export function bake(list) {
  const n = list.reduce((a, o) => a + o.g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Int16Array(n * 4), col = new Uint16Array(n * 4), surf = new Uint8Array(n * 4), spot = new Float32Array(n * 4); let k = 0;
  for (const { g, x, y, z, yaw, s } of list) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, F = g.attributes.surf.array, c = Math.cos(yaw), i = Math.sin(yaw), w = Math.round(s * 100) + ((yaw % 6.2831853 + 6.2831853) % 6.2831853) / 7;
    for (let v = 0; v < P.length; v += 3, k++) {
      const a = k * 4, px = P[v] * s, pz = P[v + 2] * s; pos[k * 3] = x + px * c + pz * i; pos[k * 3 + 1] = y + P[v + 1] * s; pos[k * 3 + 2] = z - px * i + pz * c;
      nor[a] = (N[v] * c + N[v + 2] * i) * 32767; nor[a + 1] = N[v + 1] * 32767; nor[a + 2] = (N[v + 2] * c - N[v] * i) * 32767;
      for (let q = 0; q < 3; q++) { col[a + q] = Math.min(1, C[v + q]) * 65535; surf[a + q] = Math.min(1, F[v + q]) * 255 + 0.5; } col[a + 3] = 65535;
      spot[a] = x; spot[a + 1] = y; spot[a + 2] = z; spot[a + 3] = w;
    }
  }
  const g = new THREE.BufferGeometry(), set = (name, array, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(array, size, norm));
  set('position', pos, 3); set('normal', nor, 4, true); set('color', col, 4, true); set('surf', surf, 4, true); set('spot', spot, 4); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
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
  const m = new THREE.Mesh(g, once('mat' + kind, solidMaterial)); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthFor(kind); m.frustumCulled = false; // a material of its own: one shared by moving cloth and stiff parts is set up again for every part, every frame
  const o = new THREE.Group(); o.add(m); return o;
}
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
const copy = (o) => o.clone(); // shares geometry
const depthFor = (kind) => once('shade' + kind, () => new THREE.MeshDepthMaterial()); // the shadow of each kind of shape has a material of its own too, for the same reason
const once = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k); };

/** Joins the stiff parts of a figure into one mesh with a bone for each part, so it is drawn in one go instead of
 *  twenty. The parts' own groups stay and move as before. `name` says which figures share a shape; `size` is how far
 *  it reaches from its middle, `up`. Returns the skeleton, which must be disposed of with the figure. */
export function knit(root, name, size = 2.4, up = 1) {
  const sets = new Map(), bones = [], look = (o) => {
    if (!o.visible) return; // what comes and goes stays apart
    for (const c of [...o.children]) look(c);
    if (!o.isMesh || !o.material.vertexColors || o.geometry.morphAttributes.position || o.children.length) return;
    let n = bones.indexOf(o.parent); if (n < 0) n = bones.push(o.parent) - 1;
    if (!sets.has(o.material)) sets.set(o.material, []); sets.get(o.material).push([o, n]);
  };
  look(root); if (!bones.length) return null;
  const skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())); let i = 0;
  for (const [mat, list] of sets) {
    const geo = once('knit' + name + i++, () => mergeGeometries(list.map(([m, n]) => {
      const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()), c = g.attributes.position.count, at = new Uint8Array(c * 4), w = new Uint8Array(c * 4); for (let k = 0; k < c; k++) { at[k * 4] = n; w[k * 4] = 255; }
      for (const a in g.attributes) if (!['position', 'normal', 'color', 'surf'].includes(a)) g.deleteAttribute(a);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(at, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4, true)); return g;
    })));
    const s = new THREE.SkinnedMesh(geo, mat === solid ? once('matskin', solidMaterial) : mat === glow ? once('matglow', () => glow.clone()) : mat);
    s.castShadow = list[0][0].castShadow; s.customDepthMaterial = depthFor('bones'); s.receiveShadow = list[0][0].receiveShadow; s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, up, 0), size);
    for (const [m] of list) m.removeFromParent(); s.bind(skeleton, new THREE.Matrix4()); root.add(s);
  }
  return skeleton;
}

// ---- People ---------------------------------------------------------------------------------------
export const HIP = 1.13, NECK = 0.9, WAIST = 0.12, SHOULDER = 0.63; // the last three measured up from the hips
export const HERO_COLOR = { wizard: '#a48bff', knight: '#62a8ff', warrior: '#ff7a5c', archer: '#5fe08f', healer: '#ffd97a', assassin: '#c9ced8', brute: '#c98d62' };
const FLAT = [0, 0, Math.PI / 2]; // lays a capsule on its side
const flesh = (c) => S(c, 0.52, 0, 0.1);
const LOOK = {
  wizard: { skin: flesh(0xd3a07c), top: S(0x3d2c94, 0.92, 0, 0.55), leg: S(0x221a4d, 0.95, 0, 0.5), boot: LEATHER, hair: S(0xd6d4da, 0.85, 0, 0.72), eye: 0x5f95dd, lip: 0xa0605a, face: { gaunt: 1, jaw: 0.34, nose: 1.22, brow: 1.35, lips: 0.7, blush: 0.9, eyes: { open: 0.36, low: 0.42, slant: -0.1, brow: [0.2, 0.214, 0.19], thick: 0.0125, lash: 0.6 }, hair: { front: 0.3, side: 0.13, nape: -0.02, vol: 0.013 } } },
  knight: { skin: flesh(0xe0ab86), top: DARKSTEEL, leg: DARKSTEEL, boot: STEEL, hair: S(0x5a3d22, 0.85, 0, 0.72), eye: 0x4f86c6, face: { jaw: 0.2, chin: 1.35, brow: 1.15, stubble: 0.55, lips: 0.8, eyes: { open: 0.38, brow: [0.19, 0.204, 0.194], thick: 0.0088, lash: 0.7 }, hair: { front: 0.27, side: 0.11, nape: 0, vol: 0.012 } } },
  warrior: { skin: flesh(0xbd8058), top: S(0x6e2e20, 0.9, 0, 0.7), leg: S(0x46352a, 0.95, 0, 0.6), boot: S(0x3a261a, 0.8, 0, 0.7), hair: S(0xa8461a, 0.85, 0, 0.74), eye: 0x5f9a58, face: { wide: 1.05, jaw: 0.15, nose: 1.12, tip: 1.2, brow: 1.7, cheek: 1.3, stubble: 0.9, lips: 0.8, blush: 0.7, eyes: { open: 0.31, low: 0.44, brow: [0.184, 0.201, 0.2], thick: 0.0115, lash: 0.6 }, hair: { front: 0.27, side: 0.1, nape: -0.02, vol: 0.014 },
    paint: (x, y, c, m, t) => { c.lerp(t.set(0x1c3f7a), 0.88 * m * Math.max(...[0.062, 0.086].map((h) => bump(x, y, h, 0.108, 0.0065, 0.026)), bump(x, y, 0.074, 0.118, 0.024, 0.004)) ** 0.6); c.lerp(t.set(0xe2ac92), 0.8 * m * bump(x + (y - 0.16) * 0.25, y, -0.066, 0.165, 0.0035, 0.062)); } } },
  archer: { skin: flesh(0x8a573a), lip: 0x9a3030, top: S(0x2c5a38, 0.92, 0, 0.6), leg: S(0x4a3c2a, 0.95, 0, 0.6), boot: LEATHER, hair: S(0x1d130e, 0.8, 0, 0.7), eye: 0x9a6a30, face: { wide: 0.96, jaw: 0.36, nose: 0.88, tip: 1.1, brow: 0.6, cheek: 1.4, lips: 1.35, chin: 0.85, blush: 0.4, eyes: { open: 0.4, low: 0.44, slant: 0.17, brow: [0.196, 0.212, 0.203], thick: 0.006, lash: 1.5, shade: 0.8 }, hair: { front: 0.275, side: 0.1, nape: 0, vol: 0.013, part: 0.03 },
    paint: (x, y, c, m, t) => { c.lerp(t.set(0xd9d2b0), 0.85 * m * Math.max(...[0.052, 0.068, 0.084].map((h) => bump(Math.abs(x), y, h, 0.112, 0.0035, 0.0042))) ** 0.5); } } },
  healer: { skin: flesh(0xd79c74), lip: 0xc23a3e, top: S(0xcfc6b4, 0.93, 0, 0.55), leg: S(0x8f8674, 0.95, 0, 0.5), boot: S(0x7a5a3a, 0.7, 0, 0.6), hair: S(0x7a3216, 0.8, 0, 0.72), eye: 0x4fa56a, face: { wide: 0.95, jaw: 0.38, nose: 0.78, tip: 0.92, brow: 0.45, cheek: 1.2, lips: 1.3, chin: 0.8, blush: 1.1, smile: 0.9, eyes: { open: 0.39, low: 0.46, slant: 0.1, brow: [0.2, 0.216, 0.203], thick: 0.0056, lash: 1.5 }, hair: { front: 0.285, side: 0.1, nape: -0.02, vol: 0.018, part: 0.0 },
    paint: (x, y, c, m, t) => { let k = 0; for (let i = 0; i < 16; i++) k = Math.max(k, bump(x, y, (jit(i) - 0.5) * 0.17, 0.097 + jit(i + 40) * 0.032, 0.0036, 0.0036)); c.lerp(t.set(0xa05a38), 0.5 * m * k); } } },
  assassin: { skin: flesh(0xc89573), top: S(0x24262e, 0.75, 0, 0.6), leg: S(0x1b1c22, 0.92, 0, 0.6), boot: S(0x17140f, 0.6, 0, 0.5), hair: S(0x16130f, 0.75, 0, 0.7), eye: 0x9fd4ea, face: { wide: 0.96, jaw: 0.34, nose: 0.9, brow: 1.05, cheek: 1.2, mask: S(0x9c1c26, 0.92, 0, 0.55), eyes: { open: 0.3, low: 0.42, slant: 0.2, brow: [0.183, 0.201, 0.203], thick: 0.0074, lash: 1.7, shade: 0.55 }, hair: { front: 0.27, side: 0.1, nape: 0, vol: 0.012 },
    paint: (x, y, c, m, t) => { c.lerp(t.set(0x17110f), 0.62 * m * bump(Math.abs(x), y, 0.062, 0.16, 0.036, 0.019)); c.lerp(t.set(0xefc2a8), 0.85 * m * bump(x - (y - 0.17) * 0.3, y, 0.075, 0.17, 0.0034, 0.05)); } } },
  brute: { skin: flesh(0xb0805f), top: flesh(0xb0805f), leg: S(0x3c2f26, 0.95, 0, 0.7), boot: S(0x2c221b, 0.85, 0, 0.8), hair: S(0x2a1f18, 0.9, 0, 0.76), eye: 0xeb9a35, face: { wide: 1.13, jaw: 0.04, nose: 1.15, tip: 1.55, brow: 2.5, cheek: 1.5, chin: 1.8, lips: 0.85, stubble: 1, blush: 0.8, smile: -0.5, eyes: { open: 0.24, low: 0.38, slant: 0.04, brow: [0.183, 0.2, 0.202], thick: 0.0135, lash: 0.6 },
    paint: (x, y, c, m, t) => { c.lerp(t.set(0xd9782a), 0.85 * m * Math.max(bump(x, y, 0, 0.27, 0.011, 0.055), bump(Math.abs(x), y, 0.034, 0.275, 0.006, 0.035), bump(Math.abs(x), y, 0.09, 0.1, 0.0065, 0.028)) ** 0.6); c.lerp(t.set(0xe0ae92), 0.85 * m * bump(x - (y - 0.17) * 0.35, y, 0.066, 0.17, 0.004, 0.058)); } } },
};
// The body everybody shares, one smooth surface for each part. grip: how the hands close; glove: what covers them
const BODY = { wizard: { grip: 'y', slim: 0.95 }, knight: { glove: S(0x3a3f4a, 0.5, 0.6, 0.3), slim: 1.04 }, warrior: { slim: 1.08, arm: 1.16, bare: 1.6 }, archer: { slim: 0.94, arm: 0.92, glove: S(0x4a2e1a, 0.68, 0, 0.6) }, healer: { grip: 'y', slim: 0.9, arm: 0.88 }, assassin: { slim: 0.95, arm: 0.94, glove: S(0x15161c, 0.8, 0, 0.6) }, brute: { slim: 1.42, arm: 1.5, bare: 2, leg: 1.24 } };
function person(L, cls) {
  const { skin, top, leg, boot } = L, F = L.face, Q = { slim: 1, arm: 1, leg: 1, grip: 'z', ...BODY[cls] }, H = -0.37, bare = Q.bare, neck = bare ? null : (x, y) => (y > 0.715 ? skin : null);
  const hips = [form(times([[-0.16, 0.03, 0.03], [-0.13, 0.13, 0.11], [-0.05, 0.205, 0.158], [0.04, 0.212, 0.155], [0.12, 0.2, 0.146], [0.16, 0.05, 0.05]], cls === 'brute' ? 1.38 : 1), leg, low, { nv: 12 })];
  const torso = [form(scale(CHEST, Q.slim, Q.slim * (bare ? 1.04 : 1)), bare ? skin : top, low, { swell: muscle(bare || 0.45), look: neck, nu: low ? 40 : bare ? 60 : 36, nv: bare ? 44 : 30 })];
  const head = [headShape(L, F, low), ...features(L, F, low, S)];
  const arm = bare ? skin : top, upper = [form(times(UPPER, Q.arm), arm, low, { swell: (x, y, f) => (bare ? 0.013 : 0.004) * (bump(y, 0, -0.2, 0, 0.07, 1) * Math.max(0, f) + 0.8 * bump(y, 0, -0.17, 0, 0.09, 1) * Math.max(0, -f) - 0.5 * bump(y, 0, -0.11, 0, 0.015, 1)), nu: 18, nv: 14 })];
  const fore = [form(times(FORE, bare ? Q.arm : 1), arm, low, { nu: 16, nv: 12 }), ...hand(H, Q.grip, Q.glove || skin, cls === 'healer' ? 0 : -0.07)];
  const thigh = [form(times(THIGH_ROWS, Q.leg), leg, low, { nu: 16, nv: 10 })];
  const shin = [form(times(SHIN_ROWS, Q.leg), leg, low, { nu: 16, nv: 10 }), form([[-0.18, 0.03, 0.03], [-0.17, 0.103, 0.11, 0.01], [-0.19, 0.107, 0.114, 0.01], [-0.22, 0.099, 0.106, 0.008], [-0.36, 0.084, 0.088], [-0.46, 0.086, 0.095, -0.005], [-0.51, 0.08, 0.095, -0.01]].map(([y, a, b, c]) => [y, a * Q.leg, b * Q.leg, c || 0]), boot, low, { nu: 16, nv: 12 })];
  const foot = [['ell', [0.078, 0.07, 0.16], [0, -0.02, -0.05], boot], ['ell', [0.07, 0.05, 0.085], [0, -0.035, -0.155], boot], ['round', [0.145, 0.035, 0.2, 0.015], [0, -0.072, -0.11], S(0x1c1512, 0.9, 0, 0.5)], ['round', [0.12, 0.045, 0.1, 0.015], [0, -0.068, 0.055], S(0x1c1512, 0.9, 0, 0.5)]];
  return { hips, skirt: [], cape: [], foot, torso, head, upper, fore, thigh, shin };
}
const belt = (y, c = LEATHER) => [['cyl', [0.225, 0.228, 0.075, 18, 0.74], [0, y, 0], c], ['round', [0.085, 0.085, 0.03, 0.015], [0, y, -0.172], GOLD]];

// A cloth hood: open in front, with a thick folded edge and a tail behind. gap is how wide it opens
const mantle = (c, k, trim) => { const rows = [[0.735, 0.1, 0.1], [0.71, 0.19, 0.145], [0.665, 0.31, 0.2], [0.59, 0.385, 0.245], [0.47, 0.415, 0.275], [0.37, 0.43, 0.292]], fold = (x, y) => 0.013 * Math.sin(Math.asin(Math.max(-1, Math.min(1, x / 0.43))) * 9) * Math.max(0, (0.62 - y) * 4), at = (r) => r.map(([y, a, b]) => [y, a * k, b * k, 0.008]);
  return [form(at(rows), c, low, { swell: fold, nu: 44, nv: 16 }), ...(trim ? [form(at([[0.385, 0.436, 0.298], [0.372, 0.44, 0.302], [0.352, 0.436, 0.298]]), trim, low, { swell: fold, nu: 44, nv: 3 })] : [])]; }; // a short cape over both shoulders
const vest = (c, k) => form(times(CHEST.filter(([y]) => y > 0.1 && y < 0.6).map(([y, a, b]) => [y, a, b, 0]), k), c, low, { swell: muscle(0.45), nu: 36, nv: 20 });
const hood = (c, trim, gap) => [['shell', [0.205, 0.245, 0.228, gap], [0, 0.15, 0.022], c], ['shell', [0.206, 0.246, 0.229, 0, 0.82], [0, 0.15, 0.022], c], ['lock', [[[0, 0.3, 0.09], [0, 0.26, 0.15], [0, 0.17, 0.2], [0, 0.05, 0.22]], 0.12, 0.04, 9], [0, 0, 0], c], ...[-1, 1].map((s) => ['lock', [[[0, 0.335, -0.155], [s * 0.075, 0.318, -0.158], [s * 0.148, 0.245, -0.13], [s * 0.176, 0.13, -0.11], [s * 0.15, 0.01, -0.118], [s * 0.08, -0.06, -0.14]], 0.02, 0.022, 16], [0, 0, 0], trim])];
function heroParts(cls) {
  return once('h' + cls, () => {
    const L = LOOK[cls], b = person(L, cls), weapR = [], weapL = [], left = [], shine = [], H = -0.37; // H: the hand, below the elbow
    if (cls === 'wizard') {
      const deep = S(0x251a5e, 0.92, 0, 0.6);
      const P = Math.PI;
      b.head.push(['lathe', [[[0.15, 0.3], [0.24, 0.284], [0.36, 0.272], [0.455, 0.29], [0.47, 0.3], [0.452, 0.302], [0.36, 0.287], [0.24, 0.3], [0.17, 0.33]], 0.16], [0, 0, 0], L.top], ['lock', [[[0, 0.27, 0.0], [0, 0.42, 0.005], [0.015, 0.58, 0.03], [0.05, 0.72, 0.09], [0.12, 0.8, 0.19], [0.2, 0.77, 0.28]], 0.215, 0.018, 16], [0, 0, 0], L.top], ['cyl', [0.196, 0.209, 0.055, 24], [0, 0.345, 0.002], GOLD], ['round', [0.075, 0.07, 0.02, 0.012], [0, 0.345, -0.206], S(0xf0c661, 0.25, 0.95, 0.1)], ['gem', [0.022, 1.2], [0, 0.345, -0.218], S(0x8a5cff, 0.1, 0, 0)],
        ...[[0.1, 0.45, -0.15], [-0.09, 0.52, -0.115], [0.03, 0.6, -0.085]].map(([x, y, z], i) => ['gem', [0.024 - i * 0.003, 1.35], [x, y, z], GOLD, [0.35, 0, i]]), ['ell', [0.022, 0.022, 0.022, 8], [0.21, 0.755, 0.29], GOLD],
        ...tuft(13, (t) => [t * 0.128, 0.052 - Math.abs(t) ** 2 * -0.055, -0.158 + t * t * 0.075], (t, i) => [t * 0.115 * (i % 2 ? 0.7 : 1), -0.3 + Math.abs(t) * 0.2, -0.2 + t * t * 0.05], 0.029, 0.007, L.hair, 3), ...tuft(8, (t) => [t * 0.085, 0.015, -0.168 + t * t * 0.02], (t) => [t * 0.05, -0.42 + Math.abs(t) * 0.1, -0.2], 0.036, 0.008, L.hair, 21, 0.03), // the beard, two layers
        ...[-1, 1].flatMap((s) => [['lock', [[[s * 0.004, 0.072, -0.198], [s * 0.04, 0.066, -0.19], [s * 0.078, 0.036, -0.168], [s * 0.104, -0.03, -0.158]], 0.019, 0.006, 10], [0, 0, 0], L.hair], ['lock', [[[s * 0.008, 0.065, -0.196], [s * 0.035, 0.054, -0.196], [s * 0.066, 0.012, -0.186], [s * 0.074, -0.05, -0.182]], 0.016, 0.005, 9], [0, 0, 0], L.hair]]),
        ...[-1, 1].flatMap((s) => tuft(5, (t) => [s * 0.15, 0.2, 0.03 + t * 0.075], (t) => [s * (0.17 + t * 0.012), -0.17 - t * 0.04, 0.03 + t * 0.08], 0.03, 0.009, L.hair, 40 + s * 5, 0.035)), ...tuft(5, (t) => [t * 0.11, 0.18, 0.15], (t) => [t * 0.13, -0.22, 0.13], 0.04, 0.01, L.hair, 60, 0.03));
      b.torso.push(['lathe', [[[0.105, 0.735], [0.135, 0.78], [0.15, 0.83], [0.142, 0.832], [0.125, 0.785], [0.09, 0.735]]], [0, 0, 0.012], L.top], ['cyl', [0.03, 0.03, 0.014, 14], [0, 0.6, -0.246], GOLD, [P / 2, 0, 0]], ['gem', [0.02, 1], [0, 0.6, -0.256], S(0x8a5cff, 0.1, 0, 0)]);
      b.torso.push(...mantle(deep, 0.96, GOLD)); b.hips.push(...belt(0.12));
      b.skirt.push(['robe', [0.235, 0.41, 0.98, 9, 0.03], [0, -0.4, 0], L.top], ['drape', [0.247, 0.432, 0.96, Math.PI - 0.11, 0.22], [0, -0.4, 0], GOLD], ['robe', [0.408, 0.418, 0.045, 9, 0], [0, -0.855, 0], GOLD]); b.hips.push(['round', [0.1, 0.13, 0.05, 0.015], [-0.2, 0.0, -0.08], S(0x6b2130, 0.6, 0, 0.5), [0, 0.5, 0]], ['round', [0.09, 0.115, 0.054, 0.01], [-0.2, 0.0, -0.08], S(0xe6dcc0, 0.9, 0, 0.3), [0, 0.5, 0]], ['cyl', [0.02, 0.028, 0.08, 10], [0.19, 0.03, -0.11], S(0x3fae9a, 0.1, 0.1, 0)], ['cyl', [0.011, 0.011, 0.03, 8], [0.19, 0.08, -0.11], WOOD]);
      b.fore.push(['robe', [0.086, 0.15, 0.27, 5, 0.02], [0, -0.19, 0], L.top], ['robe', [0.146, 0.152, 0.03, 5, 0], [0, -0.315, 0], GOLD]);
      weapR.push(['tube', [[[0, 0.95, 0], [0.02, 0.4, 0.015], [-0.015, -0.2, 0], [0, -0.72, 0]].map(([x, y, z]) => [x, y + H, z - 0.07]), 0.026], [0, 0, 0], WOOD], ['tube', [[[0, 0.9, 0], [0.13, 1.02, 0], [0.13, 1.2, 0], [0, 1.28, 0], [-0.1, 1.2, 0]].map(([x, y, z]) => [x, y + H, z - 0.07]), 0.021], [0, 0, 0], WOOD]);
      shine.push(['gem', [0.075, 1.5], [0.01, H + 1.1, -0.07], 0xd9c8ff]);
    }
    if (cls === 'knight') {
      const cloth = S(0x1f4f9e, 0.9, 0, 0.55);
      const edge = [-1, 1].map((s) => ['tube', [Array.from({ length: 7 }, (_, i) => { const th = 1.18 + i * 0.185, a = 0.82 - 0.1 * (i / 6) ** 2; return [s * Math.sin(th) * Math.sin(a) * 0.199, 0.175 + Math.cos(th) * 0.232, 0.01 - Math.sin(th) * Math.cos(a) * 0.224]; }), 0.0095, 14], [0, 0, 0], GOLD]);
      b.head.push(['shell', [0.194, 0.228, 0.217, 0, 1.2], [0, 0.175, 0.012], STEEL], ['shell', [0.194, 0.228, 0.217, 0.8, 2.3], [0, 0.175, 0.012], STEEL], ...edge, ['tube', [Array.from({ length: 9 }, (_, i) => { const a = -0.82 + i * 0.205; return [Math.sin(a) * 0.186, 0.2625, 0.01 - Math.cos(a) * 0.209]; }), 0.011, 18], [0, 0, 0], GOLD],
        ['plate', [0.214, 0.25, 0.24, 0.98, 1.28, 1.82], [0, 0.185, 0.02], STEEL, [1.02, 0, 0]], ['plate', [0.218, 0.254, 0.244, 0.85, 1.46, 1.53], [0, 0.185, 0.02], S(0x08080a, 0.9, 0, 0), [1.02, 0, 0]], ...[-1, 1].map((s) => ['cyl', [0.034, 0.034, 0.026, 14], [s * 0.203, 0.2, 0.012], GOLD, [0, 0, Math.PI / 2]]),
        ...Array.from({ length: 11 }, (_, i) => { const t = i / 10, x = (jit(i) - 0.5) * 0.035; return ['lock', [[[x, 0.4, -0.06 + t * 0.15], [x * 1.4, 0.5 - t * 0.02, -0.05 + t * 0.2], [x * 1.8, 0.5 - t * 0.1, 0.1 + t * 0.2], [x * 2, 0.4 - t * 0.27, 0.24 + t * 0.13]], 0.026, 0.007, 10], [0, 0, 0], S(i % 3 ? 0x2f74dc : 0x5b98f0, 0.88, 0, 0.7)]; }), ['round', [0.03, 0.03, 0.26, 0.012], [0, 0.402, 0.02], GOLD, [-0.12, 0, 0]],
        ...tuft(6, (t) => [t * 0.1, 0.285 - t * t * 0.02, -0.17 + t * t * 0.03], (t) => [t * 0.115 + 0.018, 0.222 - t * t * 0.02, -0.193 + t * t * 0.045], 0.019, 0.005, L.hair, 11, 0.012));
      b.torso.push(['lathe', [[[0.098, 0.7], [0.125, 0.74], [0.128, 0.8], [0.118, 0.8], [0.112, 0.745], [0.09, 0.71]]], [0, 0, 0.0], STEEL], ['ring', [0.123, 0.008, 24], [0, 0.8, 0], GOLD, [Math.PI / 2, 0, 0]]);
      b.torso.push(['ell', [0.29, 0.25, 0.215], [0, 0.45, -0.012], STEEL], ['round', [0.05, 0.22, 0.02, 0.008], [0, 0.46, -0.228], GOLD], ['round', [0.15, 0.05, 0.02, 0.008], [0, 0.5, -0.228], GOLD]);
      b.hips.push(['cyl', [0.3, 0.33, 0.13, 18, 0.72], [0, 0.0, 0], STEEL], ...belt(0.12)); b.skirt.push(['drape', [0.225, 0.29, 0.5, Math.PI - 0.62, 1.24], [0, -0.17, 0.035], cloth]); b.cape.push(['drape', [0.27, 0.45, 1.25, -0.95, 1.9], [0, 0.02, 0.0], cloth]);
      b.upper.push(['shell', [0.168, 0.135, 0.165, 0, 1.75], [0, 0.01, 0], STEEL], ['cyl', [0.167, 0.169, 0.016, 26, 0.98], [0, -0.012, 0], GOLD], ['cyl', [0.15, 0.138, 0.07, 22], [0, -0.055, 0], DARKSTEEL], ['cyl', [0.139, 0.141, 0.012, 22], [0, -0.092, 0], GOLD], ['cyl', [0.128, 0.112, 0.07, 22], [0, -0.125, 0], STEEL]);
      b.fore.push(['cyl', [0.09, 0.072, 0.26], [0, -0.2, 0], STEEL], ['cyl', [0.082, 0.094, 0.07, 16], [0, -0.315, 0], STEEL], ['cyl', [0.095, 0.095, 0.012, 16], [0, -0.348, 0], GOLD], ['ell', [0.09, 0.09, 0.09], [0, 0, 0.015], STEEL]);
      b.shin.push(['ell', [0.108, 0.11, 0.105], [0, 0.0, -0.025], STEEL], ['cyl', [0.105, 0.085, 0.38], [0, -0.22, -0.008], STEEL]);
      weapR.push(['cyl', [0.034, 0.012, 0.98, 4, 0.28], [0, H, -0.78], S(0xd3dbe6, 0.18, 1, 0.12), [Math.PI / 2, 0, 0]], ['round', [0.26, 0.04, 0.045, 0.015], [0, H, -0.25], GOLD], ['cyl', [0.018, 0.018, 0.22], [0, H, -0.13], LEATHER, [Math.PI / 2, 0, 0]], ['ell', [0.03, 0.03, 0.03], [0, H, 0.01], GOLD]);
      left.push(['ell', [0.045, 0.42, 0.29, 20], [-0.12, -0.22, -0.03], STEEL], ['ell', [0.047, 0.385, 0.26, 20], [-0.127, -0.22, -0.03], cloth], ['ell', [0.05, 0.075, 0.075], [-0.155, -0.22, -0.03], GOLD], ['round', [0.02, 0.6, 0.045, 0.008], [-0.166, -0.22, -0.03], STEEL], ['round', [0.02, 0.045, 0.4, 0.008], [-0.166, -0.16, -0.03], STEEL]);
    }
    if (cls === 'warrior') {
      const fur = S(0x5b4633, 1, 0, 1 * 0.94), skin = L.skin;
      for (let i = 0; i < 9; i++) { const a = -1.9 + i * 0.475; b.torso.push(['ell', [0.13, 0.1, 0.11], [Math.sin(a) * 0.31, 0.66 + jit(i) * 0.03, Math.cos(a) * 0.16 + 0.03], fur, [0, a, 0.3]]); }
      b.torso.push(['round', [0.07, 0.82, 0.03, 0.01], [0, 0.36, -0.195], LEATHER, [0.03, 0, 0.72]], ['round', [0.07, 0.8, 0.03, 0.01], [0, 0.36, 0.19], LEATHER, [0, 0, 0.72]], ['ell', [0.05, 0.05, 0.02], [0, 0.4, -0.215], GOLD]);
      b.hips.push(...belt(0.1)); b.skirt.push(['robe', [0.25, 0.355, 0.4, 8, 0.07], [0, -0.13, 0], L.top]);
      b.head.push(['shell', [0.19, 0.2, 0.213, 0, 1.36], [0, 0.19, 0.008], IRON], ['shell', [0.19, 0.2, 0.213, 1.35, 1.95], [0, 0.19, 0.008], IRON], ['cyl', [0.19, 0.194, 0.044, 26, 1.12], [0, 0.24, 0.008], DARKSTEEL], ...Array.from({ length: 9 }, (_, i) => { const a = -1.5 + i * 0.375; return ['ell', [0.009, 0.009, 0.009, 6], [Math.sin(a) * 0.194, 0.24, 0.008 - Math.cos(a) * 0.217], GOLD]; }), ['tube', [[[0, 0.262, -0.206], [0, 0.33, -0.172], [0, 0.385, -0.08], [0, 0.392, 0.03], [0, 0.35, 0.15], [0, 0.26, 0.215]], 0.013, 18], [0, 0, 0], DARKSTEEL], ['lock', [[[0, 0.262, -0.212], [0, 0.21, -0.206], [0, 0.155, -0.212]], 0.02, 0.011, 6, 0.6], [0, 0, 0], DARKSTEEL],
        ...[-1, 1].flatMap((s) => [['lock', [[[s * 0.17, 0.27, 0.01], [s * 0.27, 0.275, 0.0], [s * 0.345, 0.34, -0.03], [s * 0.35, 0.45, -0.07], [s * 0.31, 0.54, -0.1]], 0.05, 0.006, 16], [0, 0, 0], BONE], ['ring', [0.047, 0.011, 16], [s * 0.196, 0.271, 0.008], GOLD, [0, Math.PI / 2, 0]], ['ring', [0.036, 0.007, 14], [s * 0.292, 0.29, -0.006], IRON, [0, Math.PI / 2, s * 0.6]]]),
        ...tuft(15, (t) => [t * 0.138, 0.03 + t * t * 0.075, -0.16 + t * t * 0.085], (t, i) => [t * 0.1 * (i % 2 ? 0.75 : 1), -0.13 + Math.abs(t) * 0.09, -0.205 + t * t * 0.07], 0.03, 0.008, L.hair, 5), ...tuft(7, (t) => [t * 0.075, -0.012, -0.165], (t) => [t * 0.045, -0.2 + Math.abs(t) * 0.05, -0.2], 0.034, 0.01, L.hair, 25),
        ...[-1, 1].flatMap((s) => [['lock', [[[s * 0.004, 0.074, -0.2], [s * 0.04, 0.07, -0.196], [s * 0.078, 0.036, -0.176], [s * 0.1, -0.05, -0.172]], 0.021, 0.007, 10], [0, 0, 0], L.hair], ...[0, 1, 2, 3].map((i) => ['ell', [0.021 - i * 0.002, 0.024, 0.02 - i * 0.002, 8], [s * (0.052 + (i % 2) * 0.004), -0.17 - i * 0.037, -0.2], L.hair, [0, 0, (i % 2 ? 1 : -1) * 0.5]]), ['cyl', [0.02, 0.02, 0.022, 10], [s * 0.054, -0.155, -0.2], GOLD], ['cyl', [0.017, 0.017, 0.02, 10], [s * 0.054, -0.31, -0.2], GOLD], ['lock', [[[s * 0.054, -0.31, -0.2], [s * 0.056, -0.34, -0.2], [s * 0.054, -0.37, -0.198]], 0.016, 0.004, 5], [0, 0, 0], L.hair]]), // two plaits
        ...tuft(9, (t) => [t * 0.16, 0.12, 0.11 - t * t * 0.1], (t) => [t * 0.2, -0.17, 0.13 - t * t * 0.08], 0.036, 0.009, L.hair, 44, 0.04));
      for (const s of [-1, 1]) b.head.push(['cone', [0.05, 0.17, 10], [s * 0.225, 0.3, 0], BONE, [0, 0, -s * 1.2]], ['cone', [0.04, 0.2, 10], [s * 0.315, 0.41, 0], BONE, [0, 0, -s * 0.3]]);
      b.upper.push(['cyl', [0.108, 0.106, 0.035, 18], [0, -0.235, 0], LEATHER], ['cyl', [0.111, 0.111, 0.01, 18], [0, -0.235, 0], GOLD]);
      b.fore.push(['cyl', [0.093, 0.071, 0.19, 16], [0, -0.215, 0], LEATHER], ['cyl', [0.0945, 0.092, 0.018, 16], [0, -0.13, 0], IRON], ['cyl', [0.076, 0.074, 0.018, 16], [0, -0.3, 0], IRON], ...[-0.05, 0, 0.05].map((x) => ['cone', [0.012, 0.035, 6], [x * 0.8, -0.2, -0.085 + Math.abs(x) * 0.3], IRON, [-Math.PI / 2, 0, 0]]));
      b.shin.push(['ell', [0.115, 0.07, 0.115], [0, -0.22, 0], fur]);
      weapR.push(['cyl', [0.022, 0.026, 1.25], [0, H, -0.42], WOOD, [Math.PI / 2, 0, 0]], ['ell', [0.02, 0.27, 0.13], [0, H - 0.13, -0.93], STEEL], ['ell', [0.02, 0.27, 0.13], [0, H + 0.13, -0.93], STEEL], ['ell', [0.05, 0.08, 0.1], [0, H, -0.93], IRON], ['cone', [0.03, 0.16, 8], [0, H, -1.1], STEEL, [-Math.PI / 2, 0, 0]]);
    }
    if (cls === 'archer') {
      const cloak = S(0x1d3f28, 0.95, 0, 0.6);
      b.head.push(...hood(cloak, S(0x2f6a42, 0.92, 0, 0.6), 0.94), ['lathe', [[[0.11, -0.105], [0.17, -0.1], [0.205, -0.07], [0.2, -0.035], [0.165, -0.015], [0.12, -0.03]], 0.25], [0, 0, 0.0], cloak], ['lathe', [[[0.12, -0.15], [0.21, -0.15], [0.245, -0.12], [0.225, -0.09], [0.16, -0.08]], 0.3], [0, 0, 0.005], S(0x26523a, 0.93, 0, 0.6)],
        ...tuft(7, (t) => [0.03 + t * 0.06, 0.292 - Math.abs(t) * 0.01, -0.165], (t) => [t < 0 ? -0.115 - t * 0.03 : 0.1 + t * 0.03, 0.205 - Math.abs(t) * 0.04, -0.165 + Math.abs(t) * 0.02], 0.02, 0.006, L.hair, 9, 0.014),
        ...Array.from({ length: 9 }, (_, i) => ['ell', [0.026 - i * 0.0014, 0.028, 0.025 - i * 0.0012, 8], [0.135 + (i % 2 ? 0.007 : -0.007) + i * 0.004, 0.06 - i * 0.04, -0.125 - i * 0.011], L.hair, [0, 0, (i % 2 ? 1 : -1) * 0.55]]), ['cyl', [0.017, 0.017, 0.022, 10], [0.17, -0.29, -0.222], GOLD], ['lock', [[[0.17, -0.3, -0.222], [0.172, -0.33, -0.224], [0.17, -0.37, -0.222]], 0.018, 0.004, 5], [0, 0, 0], L.hair], ['ring', [0.012, 0.0032, 10], [-0.147, 0.09, 0.0], GOLD, [0, 1.3, 0]]);
      b.cape.push(['drape', [0.24, 0.4, 1.12, -1.0, 2.0], [0, 0.1, 0.03], cloak]); b.skirt.push(['robe', [0.25, 0.345, 0.34, 6, 0.02], [0, -0.1, 0], L.top]); b.hips.push(...belt(0.1));
      b.torso.push(vest(LEATHER, 0.985), ['round', [0.055, 0.8, 0.03, 0.01], [0, 0.38, -0.198], S(0x8a6236, 0.6, 0, 0.5), [0.02, 0, -0.7]],
        ['cyl', [0.075, 0.06, 0.56], [0.13, 0.5, 0.29], S(0x6d4526, 0.65, 0, 0.7), [0, 0, -0.3]], ['cyl', [0.08, 0.08, 0.04], [0.21, 0.76, 0.29], GOLD, [0, 0, -0.3]]);
      for (let i = 0; i < 5; i++) { const x = 0.2 + jit(i) * 0.08, z = 0.26 + jit(i + 5) * 0.06; b.torso.push(['cyl', [0.007, 0.007, 0.3, 5], [x + 0.03, 0.86, z], WOOD, [0, 0, -0.3]], ['box', [0.045, 0.11, 0.006], [x + 0.062, 0.97, z], S(0xe6dfd0, 0.9, 0, 0.3), [0, i, -0.3]]); }
      b.fore.push(['cyl', [0.08, 0.066, 0.2], [0, -0.2, 0], LEATHER]);
      const bow = [], limb = (z) => H + z * z * 0.52; for (let i = -5; i <= 5; i++) bow.push([0, limb(i * 0.15) + (Math.abs(i) === 5 ? -0.03 : 0), i * 0.15]);
      weapL.push(['tube', [bow, 0.02], [0, 0, 0], S(0x7a4a22, 0.5, 0, 0.6)], ['cyl', [0.028, 0.028, 0.16], [0, H, 0], LEATHER, [Math.PI / 2, 0, 0]], ['box', [0.006, 0.006, 1.46], [0, limb(0.75) - 0.02, 0], S(0xe8e2d0, 0.8, 0, 0)]);
    }
    if (cls === 'healer') {
      const gold = S(0xd9a94a, 0.35, 0.9, 0.3), sash = S(0xb8862f, 0.92, 0, 0.55), sun = [0, H + 1.2, 0];
      b.head.push(['tube', [Array.from({ length: 17 }, (_, i) => { const a = -Math.PI + i * Math.PI / 8; return [Math.sin(a) * 0.166, 0.252 - Math.cos(a) * 0.012, 0.002 - Math.cos(a) * 0.196]; }), 0.0078, 30], [0, 0, 0], gold], ['gem', [0.021, 1.35], [0, 0.236, -0.201], S(0x3fd09a, 0.06, 0, 0)], ...[-1, 1].map((s) => ['gem', [0.011, 1.2], [s * 0.05, 0.243, -0.19], S(0xfff2c8, 0.1, 0.2, 0)]),
        ...[-1, 1].flatMap((s) => [...tuft(4, (t) => [s * (0.045 + t * 0.03), 0.34 - Math.abs(t) * 0.01, -0.07 - t * 0.03], (t) => [s * (0.152 + t * 0.008), 0.1 - t * 0.02, -0.085 + t * 0.05], 0.03, 0.017, L.hair, 13 + s, 0.012), ...tuft(4, (t) => [s * (0.152 + t * 0.006), 0.14, -0.07 + t * 0.045], (t) => [s * (0.135 + t * 0.028), -0.33 - t * 0.03, -0.17 + t * 0.03], 0.031, 0.007, L.hair, 31 + s, 0.045), ['ell', [0.008, 0.014, 0.008, 8], [s * 0.146, 0.085, -0.012], gold]]),
        ...tuft(9, (t) => [t * 0.13, 0.22, 0.125 - t * t * 0.06], (t) => [t * 0.17, -0.36 + t * t * 0.06, 0.14 - t * t * 0.03], 0.044, 0.01, L.hair, 50, 0.05), ...[0, 1, 2, 3, 4].map((i) => ['ell', [0.014, 0.006, 0.014, 7], [-0.148 + Math.cos(i * 1.257) * 0.017, 0.215 + Math.sin(i * 1.257) * 0.017, -0.115], S(0xf3efe2, 0.8, 0, 0.1), [0.6, 0, 1.2]]), ['ell', [0.009, 0.009, 0.009, 7], [-0.155, 0.215, -0.119], gold]); // a white flower
      b.torso.push(...mantle(sash, 0.91, gold), ['ell', [0.036, 0.036, 0.014], [0, 0.64, -0.205], gold], ['gem', [0.018, 1.2], [0, 0.64, -0.218], S(0x3fd09a, 0.06, 0, 0)]);
      b.hips.push(...belt(0.12, sash)); b.skirt.push(['robe', [0.232, 0.45, 1.0, 11, 0.01], [0, -0.41, 0], L.top], ['drape', [0.246, 0.45, 0.84, Math.PI - 0.24, 0.48], [0, -0.33, 0], sash], ['robe', [0.446, 0.456, 0.05, 11, 0], [0, -0.87, 0], gold]);
      b.fore.push(['robe', [0.078, 0.16, 0.28, 5, 0.01], [0, -0.2, 0], L.top], ['cyl', [0.162, 0.162, 0.018, 16], [0, -0.33, 0], gold]);
      weapR.push(['cyl', [0.018, 0.022, 1.8], [0, H + 0.12, 0], S(0xc9b79a, 0.6, 0, 0.6)], ['ring', [0.15, 0.018, 24], sun, gold], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ['cone', [0.022, 0.1, 6], [Math.cos(i * 0.785) * 0.215, sun[1] + Math.sin(i * 0.785) * 0.215, 0], gold, [0, 0, i * 0.785 - Math.PI / 2]]), ['cyl', [0.035, 0.025, 0.08], [0, H + 1.03, 0], gold]);
      shine.push(['ell', [0.07, 0.07, 0.07], sun, 0xfff0b8]);
    }
    if (cls === 'assassin') {
      const cloak = S(0x15161c, 0.95, 0, 0.6), red = S(0x8f1a22, 0.92, 0, 0.6), dagger = (z) => [['cyl', [0.026, 0.006, 0.44, 4, 0.3], [0, H, -0.33 * z], S(0xcfd6e0, 0.16, 1, 0.1), [z * Math.PI / 2, 0, 0]], ['round', [0.12, 0.028, 0.03, 0.01], [0, H, -0.1 * z], IRON], ['cyl', [0.016, 0.018, 0.13], [0, H, 0], LEATHER, [Math.PI / 2, 0, 0]]];
      b.head.push(...hood(cloak, S(0x22242c, 0.9, 0, 0.6), 0.9), ['lathe', [[[0.11, -0.1], [0.175, -0.1], [0.208, -0.068], [0.198, -0.03], [0.16, -0.01], [0.12, -0.03]], 0.35], [0, 0, 0], red], ['lathe', [[[0.13, -0.145], [0.2, -0.145], [0.225, -0.115], [0.205, -0.085], [0.16, -0.08]], -0.3], [0, 0, 0.004], S(0x78141c, 0.93, 0, 0.6)],
        ...tuft(8, (t) => [t * 0.1, 0.296 - t * t * 0.02, -0.16 + t * t * 0.03], (t, i) => [t * 0.115 + 0.022, 0.2 - (i % 3) * 0.012, -0.186 + t * t * 0.045], 0.02, 0.0045, L.hair, 17, 0.016));
      b.torso.push(vest(S(0x2f2a28, 0.6, 0, 0.6), 0.99), ...[-0.62, 0.62].map((a) => ['round', [0.05, 0.8, 0.028, 0.01], [0, 0.38, -0.196], LEATHER, [0.02, 0, a]]), ...[0, 1, 2].map((i) => ['cyl', [0.011, 0.005, 0.13, 4], [-0.09 + i * 0.055, 0.42 - i * 0.045, -0.222], STEEL, [0, 0, 0.62]]));
      b.cape.push(['drape', [0.2, 0.33, 0.85, -0.85, 1.7], [0, 0.235, 0.035], cloak], ...[-0.085, 0.06].map((x, i) => ['drape', [0.216, 0.42, 1.35 + i * 0.25, x - 0.17 + i * 0.14, 0.34], [0, 0.05 - i * 0.12, 0.045], red]));
      b.hips.push(...belt(0.1), ['round', [0.09, 0.13, 0.07, 0.02], [0.2, 0.02, -0.06], LEATHER], ['round', [0.08, 0.11, 0.06, 0.02], [-0.2, 0.03, -0.05], LEATHER]); b.skirt.push(['robe', [0.24, 0.41, 0.56, 8, 0.15], [0, -0.2, 0], S(0x1b1c24, 0.92, 0, 0.6)]);
      b.upper.push(['ell', [0.116, 0.075, 0.116], [0, 0.035, 0], S(0x26242a, 0.7, 0, 0.6)]); b.fore.push(['cyl', [0.082, 0.067, 0.22], [0, -0.19, 0], LEATHER], ['ell', [0.054, 0.066, 0.064], [0, H, 0], cloak]);
      weapR.push(...dagger(1)); weapL.push(...dagger(1));
    }
    if (cls === 'brute') { // no weapon: two fists wrapped in stone and chain
      const fur = S(0x5c4a3d, 1, 0, 0.74), dark = S(0x3f322a, 1, 0, 0.76), stone = S(0x737a84, 0.85, 0, 0.8), slab = S(0x5a6068, 0.85, 0, 0.8), skin = L.skin, link = (p, r) => ['ring', [0.042, 0.014, 9], p, IRON, r];
      b.torso.push(['lock', [[[-0.4, 0.66, 0.05], [-0.2, 0.755, 0.03], [0, 0.8, 0.02], [0.2, 0.755, 0.03], [0.4, 0.66, 0.05]], 0.1, 0.1, 16], [0, 0, 0], skin], ['ell', [0.37, 0.3, 0.2], [0, 0.57, 0.16], dark], ['ell', [0.23, 0.26, 0.13], [0, 0.32, 0.17], dark]);
      for (let i = 0; i < 13; i++) { const a = -1.95 + i * 0.325; b.torso.push(['ell', [0.15, 0.13, 0.13], [Math.sin(a) * 0.45, 0.71 + jit(i) * 0.05, Math.cos(a) * 0.2 + 0.07], i % 2 ? fur : dark, [0, a, 0.35]]); }
      for (let i = 0; i < 12; i++) { const t = i / 11, x = -0.31 + t * 0.6, y = 0.68 - t * 0.56, z = -0.075 - 0.225 * Math.sqrt(Math.max(0, 1 - (x / 0.4) ** 2)); b.torso.push(link([x, y, z], [0, i % 2 ? 1.35 : x * 1.4, 0.75])); }
      b.hips.push(['cyl', [0.315, 0.32, 0.1, 20, 0.82], [0, 0.1, 0], LEATHER], ['cyl', [0.1, 0.1, 0.035, 8], [0, 0.1, -0.265], IRON, [Math.PI / 2, 0, 0]], ['ell', [0.05, 0.05, 0.025], [0, 0.1, -0.29], GOLD]);
      for (let i = 0; i < 5; i++) b.hips.push(link([0.2 - i * 0.004, 0.02 - i * 0.055, -0.235], [0, i % 2 ? 1.4 : 0, 0]));
      b.skirt.push(['robe', [0.33, 0.52, 0.46, 9, 0.1], [0, -0.13, 0], fur]);
      b.head.push(...tuft(13, (t) => [t * 0.15, 0.0 + t * t * 0.09, -0.155 + t * t * 0.08], (t, i) => [t * 0.105 * (i % 2 ? 0.75 : 1), -0.12 + Math.abs(t) * 0.09, -0.2 + t * t * 0.07], 0.034, 0.009, L.hair, 6), ...tuft(5, (t) => [t * 0.05, -0.03, -0.17], (t) => [t * 0.02, -0.2, -0.2], 0.034, 0.012, L.hair, 26), ['cyl', [0.03, 0.03, 0.04, 12], [0, -0.17, -0.2], GOLD], ['lock', [[[0, -0.18, -0.2], [0.004, -0.23, -0.202], [0, -0.28, -0.198]], 0.03, 0.005, 6], [0, 0, 0], L.hair],
        ...[-1, 1].map((s) => ['lock', [[[s * 0.006, 0.074, -0.204], [s * 0.045, 0.07, -0.198], [s * 0.088, 0.03, -0.176], [s * 0.106, -0.05, -0.17]], 0.023, 0.007, 10], [0, 0, 0], L.hair]),
        ['shell', [0.1, 0.1, 0.15, 0, 1.5], [0, 0.272, 0.035], L.hair], ['cyl', [0.034, 0.042, 0.05, 12], [0, 0.4, 0.07], GOLD, [0.5, 0, 0]], ...tuft(6, (t) => [t * 0.018, 0.41, 0.08], (t) => [t * 0.06, 0.13 + Math.abs(t) * 0.04, 0.27], 0.03, 0.007, L.hair, 36, 0.06), ['ring', [0.024, 0.006, 14], [0.172, 0.092, 0.004], GOLD, [0, 1.2, 0]], ['ring', [0.024, 0.006, 14], [-0.172, 0.092, 0.004], GOLD, [0, 1.2, 0]], ['ring', [0.012, 0.0036, 12], [0, 0.082, -0.222], GOLD, [0, 0, 0]]);
      b.upper.push(['ell', [0.19, 0.11, 0.18], [0, 0.075, 0], fur], ['cyl', [0.16, 0.152, 0.05, 22], [0, -0.17, 0], IRON], ['cyl', [0.163, 0.163, 0.012, 22], [0, -0.17, 0], GOLD]);
      b.fore.splice(1, 99, ['cyl', [0.128, 0.118, 0.13], [0, -0.2, 0], LEATHER], ['round', [0.27, 0.2, 0.26, 0.05], [0, H + 0.01, -0.01], stone, [0.06, 0.1, 0]], ['round', [0.21, 0.1, 0.29, 0.03], [0.01, H + 0.07, 0], slab, [0, -0.2, 0.07]], ...[-0.095, -0.032, 0.032, 0.095].map((x, i) => ['round', [0.06, 0.09, 0.085, 0.022], [x, H - 0.075 - (i % 3 ? 0.012 : 0), -0.085], slab, [0.3, 0, 0]]), ['round', [0.08, 0.13, 0.1, 0.03], [0, H, 0.12], slab, [0.2, 0, 0.1]]);
      for (let i = 0; i < 9; i++) { const a = i * 0.698; b.fore.push(link([Math.sin(a) * 0.136, -0.225 + Math.sin(a * 2) * 0.02, Math.cos(a) * 0.136], [i % 2 ? 1.3 : 0, a, 0.2])); }
      b.glow = [['round', [0.012, 0.11, 0.02, 0.004], [-0.03, H + 0.03, -0.142], 0xffa648, [0, 0, 0.35]], ['round', [0.012, 0.08, 0.02, 0.004], [0.045, H + 0.02, -0.142], 0xffa648, [0, 0, -0.5]], ...[-1, 1].map((s) => ['round', [0.02, 0.11, 0.012, 0.004], [s * 0.136, H + 0.02, 0.01], 0xffa648, [0.45, 0, 0]])];
      b.shin.push(['ell', [0.128, 0.12, 0.125], [0, -0.01, -0.01], LEATHER], ['cyl', [0.13, 0.12, 0.3], [0, -0.32, 0], dark], ['ell', [0.15, 0.075, 0.15], [0, -0.18, 0], fur], ['cyl', [0.128, 0.126, 0.03], [0, -0.33, 0], LEATHER]);
      b.foot.push(['ell', [0.112, 0.085, 0.19], [0, -0.02, -0.065], L.boot], ['round', [0.17, 0.05, 0.12, 0.02], [0, -0.03, -0.2], IRON]);
    }
    const lift = (o, y) => { const g = new THREE.Group(); o.position.y = y; g.add(o); return g; }; // so that it turns around its joint
    return { hips: part(b.hips), skirt: cloth(b.skirt, 'skirt'), torso: lift(part(b.torso), -WAIST), cape: lift(cloth(b.cape, 'cape'), -SHOULDER), head: part(b.head), upper: part(b.upper), fore: part(b.fore, b.glow), foreL: part([...b.fore, ...left], b.glow), weapR: lift(part(weapR, shine), -H), weapL: lift(part(weapL), -H), thigh: part(b.thigh), shin: part(b.shin), foot: part(b.foot) };
  });
}
/** A hero as a real skeleton: hips carry the legs, the chest carries the head and arms, hands hold the
 *  weapons. rig.js moves it. BUILD changes the skeleton itself: overall size, arm length, and how far out
 *  the shoulders, legs and head sit. */
// Grown-up proportions: a figure is about seven heads tall, half of it legs. `thin`: how slender body and limbs are, against the shapes above
const slim = (shoulder, thin = 0.88) => ({ size: 1, arm: 1.03, shoulder, drop: 0.015, leg: 0.108, headY: -0.08, headZ: 0.005, head: 0.79, thin });
const BUILD = { wizard: slim(0.295), archer: slim(0.292), healer: slim(0.28, 0.86), assassin: slim(0.292, 0.87), knight: slim(0.318, 0.91), warrior: slim(0.335, 0.95), brute: { size: 1.3, arm: 1.16, shoulder: 0.47, drop: 0.03, leg: 0.165, headY: -0.05, headZ: -0.13, head: 0.82, thin: 0.95 } };
export function hero(cls) {
  const B = BUILD[cls], K = B.thin, q = heroParts(cls), root = new THREE.Group(), body = new THREE.Group(), fit = (g, y = 1, k = K) => { const o = copy(g); o.scale.set(k, y, k); return o; }, j = (x, y, z, ...kids) => { const g = new THREE.Group(); g.position.set(x, y, z); g.add(...kids); return g; };
  const o = { root, body, cls, size: B.size };
  o.handL = j(0, HAND, 0, copy(q.weapL)); o.handR = j(0, HAND, 0, copy(q.weapR)); o.handL.children[0].userData.weapon = o.handR.children[0].userData.weapon = true;
  o.elbowL = j(0, -0.36, 0, fit(q.foreL), o.handL); o.elbowR = j(0, -0.36, 0, fit(q.fore), o.handR);
  o.armL = j(-B.shoulder, SHOULDER - WAIST - B.drop, 0, fit(q.upper), o.elbowL); o.armR = j(B.shoulder, SHOULDER - WAIST - B.drop, 0, fit(q.upper), o.elbowR);
  o.armL.scale.setScalar(B.arm); o.armR.scale.setScalar(B.arm); body.scale.setScalar(B.size);
  o.head = j(0, NECK - WAIST + B.headY, B.headZ, copy(q.head)); o.head.scale.setScalar(B.head); o.cape = j(0, SHOULDER - WAIST, 0, fit(q.cape)); o.torso = fit(q.torso);
  o.chest = j(0, WAIST, 0, o.torso, o.head, o.cape, o.armL, o.armR);
  o.footL = j(0, -SHIN, 0, fit(q.foot, 1, 0.92)); o.footR = j(0, -SHIN, 0, fit(q.foot, 1, 0.92));
  o.kneeL = j(0, -THIGH, 0, fit(q.shin, 1.064), o.footL); o.kneeR = j(0, -THIGH, 0, fit(q.shin, 1.064), o.footR);
  o.legL = j(-B.leg, 0, 0, fit(q.thigh, 1.08), o.kneeL); o.legR = j(B.leg, 0, 0, fit(q.thigh, 1.08), o.kneeR);
  o.skirt = fit(q.skirt, 1.05); o.hips = j(0, HIP, 0, fit(q.hips), o.skirt, o.legL, o.legR, o.chest);
  o.skirtMorph = o.skirt.children[0]?.morphTargetInfluences; o.capeMorph = o.cape.children[0].children[0].children[0]?.morphTargetInfluences;
  body.rotation.order = 'YXZ'; o.legL.rotation.order = o.legR.rotation.order = 'ZYX'; o.hips.rotation.order = o.chest.rotation.order = o.head.rotation.order = 'YXZ';
  body.add(o.hips); root.add(body);
  return o;
}
export const HAND = -0.37, THIGH = 0.54, SHIN = 0.5, SOLE = 0.09; // hips to sole: thigh + shin + sole = HIP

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
    o.torso = at(copy(q.torso), 0, 0.95, 0.04); o.torso.rotation.x = -0.24; o.head = at(copy(q.head), 0.02, 1.7, -0.2); o.head.scale.setScalar(0.86); o.armL = at(copy(q.armL), -0.32, 1.52, -0.1); o.armR = at(copy(q.armR), 0.32, 1.44, -0.1); o.legL = at(copy(q.leg), -0.12, 0.96, 0.03); o.legR = at(copy(q.leg), 0.12, 0.96, 0.03);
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
  o.robe.position.y = -1.25; o.skirt = j(0, 1.25, 0, o.robe);
  o.body.add(o.skirt, o.chest, o.head, o.armL, o.armR); o.root.add(o.body); o.robeMorph = o.robe.children[0].morphTargetInfluences;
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
/** Snowy hills and broken towers beyond the water: one mesh, only ever seen as pale shapes in the haze */
export function horizon() {
  const list = [], N = 96, dark = S(0x37303f), hill = S(0x8d8495), wall = (a, r, w, h, d, y = 0, off = 0, lean = 0) => { const x = Math.cos(a) * r - Math.sin(a) * off, z = Math.sin(a) * r + Math.cos(a) * off; const g = shape(['box', [d, h, w], [0, h / 2, 0], dark, [lean, 0, 0]]); g.applyMatrix4(new THREE.Matrix4().makeRotationY(-a)); g.translate(x, y, z); list.push(g); };
  for (const [R, low2, up, k] of [[172, 3, 8, 1], [215, 7, 15, 2.3]]) { const v = [], at2 = (i) => { const a = (i / N) * Math.PI * 2, h = low2 + up * Math.max(0, 0.5 + Math.sin(a * 5 * k + k) * 0.28 + Math.sin(a * 11 + k * 2) * 0.17 + Math.sin(a * 23 * k) * 0.07); return [Math.cos(a) * R, h, Math.sin(a) * R]; };
    for (let i = 0; i < N; i++) { const a = at2(i), b = at2(i + 1), f = 0.82; v.push(a[0], a[1], a[2], b[0], b[1], b[2], a[0] * f, -3, a[2] * f, b[0], b[1], b[2], b[0] * f, -3, b[2] * f, a[0] * f, -3, a[2] * f); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); list.push(paint(g, hill)); }
  for (let i = 0; i < 9; i++) { // each a cluster: a tower or two with bitten tops, a stretch of wall, sometimes an arch
    const a = i * 0.698 + jit(i) * 0.3, r = 150 + jit(i + 5) * 14, big = 0.75 + jit(i + 9) * 0.6, y = -1; wall(a, r, 7 * big, 21 * big, 6, y, 0); wall(a, r, 2.4 * big, 4 * big, 5, y + 21 * big, -2 * big); wall(a, r, 1.6 * big, 2.2 * big, 5, y + 21 * big, 2.4 * big);
    wall(a, r, 13 * big, 8 * big, 4, y, 9 * big); wall(a, r, 5 * big, 3 * big, 4, y + 8 * big, 7 * big); wall(a, r, 4.5 * big, 13 * big, 5, y, -11 * big, 0.03); wall(a, r, 1.6 * big, 2 * big, 4, y + 13 * big, -12 * big);
    if (i % 2 === 0) { wall(a, r, 2.6 * big, 15 * big, 4, y, 17 * big); for (let n = 0; n < 7; n++) { const t = (n / 6) * Math.PI; wall(a, r, 2.3 * big, 2.2 * big, 4, y + 14 * big + Math.sin(t) * 4.6 * big, 21.6 * big - Math.cos(t) * 4.6 * big); } wall(a, r, 2.8 * big, 17 * big, 4, y, 26.5 * big); } else { wall(a, r, 3 * big, 6 * big, 4, y, 20 * big, -0.05); wall(a, r, 2 * big, 10 * big, 4, y, 24 * big); }
  }
  const o = new THREE.Mesh(merged(list), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); o.frustumCulled = false; o.matrixAutoUpdate = false; return o;
}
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
