// PROTOTYPE - NOT FOR PRODUCTION
// Heads and bodies shaped as one smooth surface each, so a face has cheekbones, eyelids and lips instead of being
// balls stuck together. models.js dresses them. Forward is -z; a head's origin is the top of the neck.
import * as THREE from 'three';

const { sin, cos, abs, min, max, exp, PI, hypot } = Math;
const step = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
export const bump = (x, y, cx, cy, sx, sy) => exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
const both = (x, ...a) => bump(abs(x), ...a);
const jit = (n) => (((sin(n * 127.1 + 3.7) * 43758.5453) % 1) + 1) % 1;

// A closed skin over a grid. at(u, v) gives { p: [x, y, z], c: colour, s: surface }
function skin(nu, nv, at) {
  const pos = [], col = [], srf = [], ix = [], c = new THREE.Color();
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const q = at(i / nu, j / nv, c); pos.push(...q.p); col.push(c.r, c.g, c.b); srf.push(q.s.r, q.s.m, q.s.g); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + ((i + 1) % nu), d = a + nu, e = b + nu; ix.push(a, b, d, b, e, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('surf', new THREE.Float32BufferAttribute(srf, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g.toNonIndexed();
}

/** F: wide, jaw (how much it narrows), nose, tip (how wide the nose is), cheek, gaunt, lips, chin, brow, stubble, blush,
 *  hair { front, side, nape, vol } or none, mask (a surface over the lower face), paint(x, y, colour). */
export function headShape(L, F, low) {
  const K = { wide: 1, jaw: 0.3, nose: 1, tip: 1, cheek: 1, gaunt: 0, lips: 1, chin: 1, brow: 1, stubble: 0, blush: 0.5, smile: 0.4, ...F }, H = K.hair;
  const flesh = new THREE.Color(L.skin.c), lip = new THREE.Color(L.lip ?? 0x9c4a42).lerp(flesh, 0.12), hair = new THREE.Color(L.hair.c), red = new THREE.Color(0xb5402e), t0 = new THREE.Color();
  return skin(low ? 36 : 64, low ? 28 : 50, (u, v, c) => {
    const w = u - 0.5, phi = 2 * PI * (w - (0.66 / (2 * PI)) * sin(2 * PI * w)), th = PI * (v - (0.55 / (2 * PI)) * (sin(2 * PI * (v - 0.6)) - sin(-2 * PI * 0.6))); // points crowd together on the face
    const dy = cos(th), r = max(0, sin(th)) ** (dy < 0 ? 0.7 : 0.9), f = max(0, r * cos(phi)), m = step(0.25, 0.62, f);
    let y = 0.155 + 0.207 * dy, x = r * sin(phi) * 0.151 * K.wide, z = -r * cos(phi) * 0.18;
    const q = min(1, max(0, (0.135 - y) / 0.185));
    x *= 1 - K.jaw * q * q; x *= 1 - 0.05 * step(0.24, 0.34, y); if (z > 0) z *= 1 - 0.5 * q; else z *= 1 - 0.1 * q + 0.03 * bump(y, 0, 0.24, 0, 0.07, 1);
    z += 0.012 * m * f ** 5; // flatter in front than an egg
    let out = 0; const Y = y, X = x, S = K.smile * abs(x) * 0.12; // the corners of the mouth
    if (m > 0) {
      const t = min(1, max(0, (0.178 - Y) / 0.08)), high = Y > 0.178 ? 0.01 * exp(-(((Y - 0.178) / 0.03) ** 2)) : Y > 0.098 ? 0.01 + 0.036 * t ** 1.25 : 0.046 * exp(-(((0.098 - Y) / 0.0125) ** 2));
      out += K.nose * high * exp(-((X / ((0.0125 + 0.0105 * t) * K.tip)) ** 2)) + 0.013 * K.nose * both(X, Y, 0.0205 * K.tip, 0.0965, 0.0095, 0.0105);
      out -= 0.021 * both(X, Y, 0.06, 0.16, 0.032, 0.023) + 0.007 * K.gaunt * both(X, Y, 0.082, 0.06, 0.03, 0.032);
      out += 0.0095 * K.brow * both(X, Y, 0.055, 0.2, 0.046, 0.016) + 0.0085 * K.cheek * both(X, Y, 0.086, 0.112, 0.032, 0.024) + 0.006 * both(X, Y, 0.045, 0.05, 0.03, 0.03) * (1 - K.gaunt);
      out += K.lips * (0.0095 * bump(X, Y - S, 0, 0.0525, 0.03, 0.007) + 0.0115 * bump(X, Y - S, 0, 0.0345, 0.025, 0.0082)) - 0.0065 * bump(X, Y - S, 0, 0.0438, 0.036, 0.003) - 0.005 * bump(X, Y, 0, 0.016, 0.03, 0.007) - 0.003 * bump(X, Y, 0, 0.07, 0.006, 0.01);
      out += 0.015 * K.chin * bump(X, Y, 0, -0.012, 0.034, 0.024); out *= m;
    }
    c.copy(flesh); let s = L.skin;
    c.multiplyScalar(1.06 - 0.2 * both(X, Y, 0.06, 0.168, 0.034, 0.02) * m - 0.13 * q - 0.35 * both(X, Y, 0.0105, 0.0875, 0.0065, 0.0045) * m);
    c.lerp(red, m * K.blush * (0.3 * both(X, Y, 0.082, 0.1, 0.03, 0.026) + 0.22 * bump(X, Y, 0, 0.1, 0.02, 0.014)));
    if (K.stubble) c.lerp(hair, m * K.stubble * 0.5 * step(0.075, 0.055, Y) * (1 - 0.6 * bump(X, Y, 0, 0.044, 0.03, 0.014)) + K.stubble * 0.3 * step(0.08, 0.05, Y) * (1 - m) * step(0.02, -0.02, z));
    const rim = min(1, max(bump(X, Y - S, 0, 0.0525, 0.029, 0.0062), bump(X, Y - S, 0, 0.0345, 0.0245, 0.0085)) * 1.25) * m; c.lerp(lip, rim * min(1, K.lips)); c.lerp(t0.set(0x2a0d0c), 0.75 * m * bump(X, Y - S, 0, 0.0438, 0.034, 0.0026));
    K.paint?.(X, Y, c, m, t0);
    if (K.mask) { const top = 0.112 + 0.02 * step(0.25, 0.7, abs(phi) / PI) - 0.012 * bump(X, 0, 0.055, 0, 0.03, 1), k = step(top - 0.004, top + 0.004, Y); if (k < 0.5) { c.set(K.mask.c).multiplyScalar(0.86 + 0.2 * sin(Y * 210 + X * 26)); s = K.mask; out = out * 0.55 + 0.011 + 0.0025 * sin(Y * 210 + X * 26); } }
    if (H) {
      const a = abs(phi) / PI, line = a < 0.3 ? H.front - 0.03 * step(0.1, 0.3, a) * (H.temple ?? 1) : a < 0.44 ? mix(H.front - 0.03 * (H.temple ?? 1), H.side, step(0.3, 0.4, a)) : mix(H.side, H.nape, step(0.5, 0.62, a)), k = step(line - 0.007, line + 0.009, Y + 0.004 * sin(phi * 31));
      if (k > 0) { const strand = sin(phi * 38 + Y * 30) * 0.5 + sin(phi * 71 - Y * 55) * 0.5; if (k > 0.5) s = L.hair; c.lerp(t0.copy(hair).multiplyScalar(0.82 + 0.26 * strand), k); out = mix(out, H.vol + 0.0028 * strand - (H.part ? 0.01 * bump(X, 0, H.part, 0, 0.007, 1) * step(0.2, 0.3, Y) * step(0.1, -0.02, z) : 0), k); }
    }
    const l = hypot(x * 0.8, (y - 0.15) * 0.45, z) || 1, side = m; // on the face everything pushes forward, elsewhere outward
    return { p: [x + (x * 0.8 / l) * out * (1 - side), y + ((y - 0.15) * 0.45 / l) * out * (1 - side), z + (z / l) * out * (1 - side) - out * side], s };
  });
}

/** Eyes, brows and ears for that head, as a list for models.js to merge. E: open, low (lower lid), slant, brow [inner, middle, outer] heights, thick, lash */
export function features(L, F, low, S) {
  const E = { open: 0.36, low: 0.5, slant: 0.06, brow: [0.196, 0.207, 0.194], thick: 0.0075, lash: 1, ...F.eyes }, out = [], wide = F.wide ?? 1, n = low ? 8 : 16, lid = S(new THREE.Color(L.skin.c).multiplyScalar(E.shade ?? 0.86).getHex(), 0.5, 0, 0.1), line = S(0x120b0a, 0.6, 0, 0), brow = L.brow || S(new THREE.Color(L.hair.c).multiplyScalar(0.7).getHex(), 0.9, 0, 0.6);
  for (const s of [-1, 1]) {
    const x = s * 0.0595 * wide, y = 0.158, z = -0.1255, R = 0.0245;
    out.push(['ell', [R, R, R, n], [x, y, z], S(0xe9e6e1, 0.16, 0, 0)], ['ell', [0.0134, 0.0134, 0.005, n], [x - s * 0.001, y, z - 0.0208], S(new THREE.Color(L.eye).multiplyScalar(0.4).getHex(), 0.12, 0, 0)], ['ell', [0.0118, 0.0118, 0.005, n], [x - s * 0.001, y, z - 0.0214], S(L.eye, 0.1, 0, 0)], ['ell', [0.0052, 0.0052, 0.004, 10], [x - s * 0.001, y, z - 0.0233], S(0x050506, 0.08, 0, 0)], ['ell', [0.0026, 0.0026, 0.002, 6], [x - s * 0.001 + 0.0042, y + 0.0046, z - 0.0262], S(0xffffff, 0.05, 0, 0)]);
    const tilt = s * E.slant;
    out.push(['lid', [R * 1.075, PI / 2 - 0.1 - E.open, n], [x, y, z], lid, [-0.14, 0, tilt]], ['lid', [R * 1.05, PI / 2 - 0.1 - E.open + 0.075 * E.lash, n], [x, y, z], line, [-0.14, 0, tilt]], ['lid', [R * 1.06, PI / 2 - 0.1 - E.low, n], [x, y, z], lid, [PI + 0.1, 0, tilt]]);
    const B = E.brow; out.push(['lock', [[[s * 0.024 * wide, B[0], -0.172], [s * 0.056 * wide, B[1], -0.171], [s * 0.09 * wide, B[2], -0.147], [s * 0.107 * wide, B[2] - 0.012, -0.124]], E.thick, 0.0022, 8, 0.55], [0, 0, 0], brow]);
    out.push(['ell', [0.012, 0.036, 0.024, n], [s * 0.149 * wide, 0.14, 0.012], L.skin, [0.15, s * 0.35, 0]], ['ring', [0.024, 0.0062, 14, PI * 1.5], [s * 0.159 * wide, 0.147, 0.013], L.skin, [0, PI / 2 + s * 0.35, 0.6]], ['ell', [0.011, 0.013, 0.012, 8], [s * 0.15 * wide, 0.112, 0.003], L.skin]);
  }
  return out;
}

/** A body part that is round in every slice. rows: [y, half width, half depth, how far back] from top to bottom or the
 *  other way. swell(x, y, front) pushes the surface out; look(x, y, front) may give another surface for that spot. */
export function form(rows, surf, low, { swell, look, nu = 28, nv = 22 } = {}) {
  const N = rows.length - 1, up = rows[0][0] < rows[N][0], at = (t, k) => { const f = t * N, i = min(N - 1, Math.floor(f)), u = f - i, a = rows[max(0, i - 1)][k] ?? 0, b = rows[i][k] ?? 0, c = rows[i + 1][k] ?? 0, d = rows[min(N, i + 2)][k] ?? 0; return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))); };
  if (low) { nu = Math.round(nu * 0.62); nv = Math.round(nv * 0.62); }
  return skin(nu, nv, (u, v, c) => {
    const t = up ? 1 - v : v, y = at(t, 0), a = (u - 0.5) * 2 * PI, rx = max(0.001, at(t, 1)), rz = max(0.001, at(t, 2)), zo = at(t, 3), sx = sin(a), cz = -cos(a), d = swell ? swell(sx * rx, y, cos(a)) : 0, k = 1 + d / max(rx, rz), s = look?.(sx * rx, y, cos(a)) || surf;
    c.set(s.c); return { p: [sx * rx * k, y, cz * rz * (1 + d / rz) + zo], s };
  });
}

// ---- Shared bodies -----------------------------------------------------------------------------------------
export const CHEST = [[0.0, 0.2, 0.146], [0.12, 0.192, 0.136], [0.26, 0.222, 0.15], [0.4, 0.268, 0.172], [0.51, 0.292, 0.174], [0.59, 0.318, 0.146], [0.645, 0.262, 0.13], [0.69, 0.158, 0.112], [0.74, 0.092, 0.09, -0.002], [0.81, 0.076, 0.08, -0.008], [0.9, 0.076, 0.082, -0.012], [0.97, 0.07, 0.075, -0.012]];
export const scale = (rows, x, z = x) => rows.map(([y, a, b, c]) => [y, y > 0.7 ? a * mix(1, x, 0.6) : a * x, y > 0.7 ? b * mix(1, z, 0.6) : b * z, c || 0]);
/** Chest, stomach and back muscles; k is how strong */
export const muscle = (k) => (x, y, f) => {
  const a = abs(x); if (f > 0) { const g = step(0, 0.4, f); return k * g * (0.03 * bump(a, y, 0.115, 0.505, 0.085, 0.052) - 0.011 * bump(a, y, 0.1, 0.43, 0.08, 0.012) - 0.012 * bump(x, y, 0, 0.45, 0.014, 0.16) + [0.375, 0.305, 0.235].reduce((s, h) => s + 0.012 * bump(a, y, 0.047, h, 0.032, 0.026), 0) + 0.008 * bump(a, y, 0.13, 0.2, 0.03, 0.06) + 0.007 * bump(a, y, 0.1, 0.64, 0.07, 0.011) - 0.008 * bump(a, y, 0.045, 0.665, 0.03, 0.016)); }
  const g = step(0, 0.4, -f); return k * g * (0.018 * bump(a, y, 0.13, 0.52, 0.07, 0.07) + 0.012 * bump(a, y, 0.06, 0.25, 0.03, 0.12) - 0.014 * bump(x, y, 0, 0.4, 0.016, 0.24));
};
export const UPPER = [[0.108, 0.02, 0.02], [0.09, 0.066, 0.066], [0.03, 0.106, 0.104], [-0.045, 0.112, 0.108], [-0.12, 0.096, 0.095], [-0.22, 0.085, 0.09], [-0.31, 0.074, 0.076], [-0.4, 0.066, 0.068], [-0.42, 0.02, 0.02]];
export const FORE = [[0.07, 0.02, 0.02], [0.05, 0.058, 0.06], [0, 0.074, 0.076], [-0.07, 0.081, 0.078], [-0.16, 0.071, 0.067], [-0.26, 0.055, 0.052], [-0.33, 0.048, 0.044], [-0.35, 0.02, 0.02]];
export const THIGH_ROWS = [[0.09, 0.03, 0.03], [0.06, 0.1, 0.105], [-0.02, 0.128, 0.132], [-0.16, 0.122, 0.128], [-0.32, 0.104, 0.108], [-0.45, 0.094, 0.096], [-0.52, 0.088, 0.09], [-0.55, 0.03, 0.03]];
export const SHIN_ROWS = [[0.09, 0.03, 0.03], [0.06, 0.082, 0.086], [0, 0.094, 0.098], [-0.1, 0.092, 0.1, 0.012], [-0.2, 0.086, 0.094, 0.014], [-0.32, 0.072, 0.075, 0.004], [-0.45, 0.066, 0.068], [-0.48, 0.03, 0.03]];
export const times = (rows, k) => rows.map(([y, a, b, c]) => [y, a * k, b * k, c || 0]);
/** A hand closed round something: along 'z' for a sword or bow, along 'y' for a staff. glove: another surface for it */
export function hand(H, way, s, zz = -0.07) {
  const out = [];
  if (way === 'y') { // the staff stands in front of the palm
    out.push(['ell', [0.036, 0.052, 0.04, 12], [0, H, zz + 0.052], s], ['ell', [0.036, 0.045, 0.04, 10], [0, H + 0.045, zz + 0.075], s]);
    for (let i = 0; i < 4; i++) { const y = H + 0.036 - i * 0.0245; out.push(['lock', [[[0.036, y, zz + 0.045], [0.043, y, zz - 0.004], [0.012, y, zz - 0.036], [-0.026, y - 0.002, zz - 0.026]], 0.0135, 0.0105, 7], [0, 0, 0], s]); }
    out.push(['lock', [[[-0.03, H - 0.01, zz + 0.05], [-0.044, H + 0.024, zz + 0.012], [-0.022, H + 0.05, zz - 0.026]], 0.016, 0.0115, 6], [0, 0, 0], s]);
  } else {
    out.push(['ell', [0.04, 0.044, 0.054, 12], [0, H + 0.03, 0], s], ['ell', [0.036, 0.04, 0.042, 10], [0, H + 0.055, 0.006], s]);
    for (let i = 0; i < 4; i++) { const z = -0.038 + i * 0.0255; out.push(['lock', [[[0.034, H + 0.03, z], [0.042, H - 0.008, z], [0.014, H - 0.038, z], [-0.024, H - 0.03, z]], 0.0138, 0.0105, 7], [0, 0, 0], s]); }
    out.push(['lock', [[[-0.03, H + 0.035, -0.012], [-0.044, H + 0.006, -0.034], [-0.024, H - 0.02, -0.06]], 0.016, 0.0115, 6], [0, 0, 0], s]);
  }
  return out;
}
/** Tufts of hair or beard: n locks that start along `from(t)` and end along `to(t)`, t from -1 to 1 */
export const tuft = (n, from, to, r0, r1, s, seed = 0, sag = 0.02) => Array.from({ length: n }, (_, i) => {
  const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1, a = from(t, i), b = to(t, i), k = jit(i + seed), w = (jit(i * 3 + seed) - 0.5) * sag;
  return ['lock', [[a, [mix(a[0], b[0], 0.35) + w, mix(a[1], b[1], 0.3), mix(a[2], b[2], 0.4) - sag * 0.6], [mix(a[0], b[0], 0.75) - w, mix(a[1], b[1], 0.7), mix(a[2], b[2], 0.8) - sag * 0.4], [b[0], b[1] + (k - 0.5) * sag * 1.6, b[2]]], r0 * (0.85 + k * 0.3), r1, 8], [0, 0, 0], s];
});
