// PROTOTYPE - NOT FOR PRODUCTION
// What things are made of: cloth, skin, steel, bark, old stone, snow, ice and sky. Everything
// comes from one small noise picture made in code, so there is nothing to download.
import * as THREE from 'three';
import { height, PLAZA_R } from '../shared/world.js';

export const MOON = new THREE.Vector3(-22, 34, -30).normalize();
// Without this, three.js draws every see-through two-sided shape twice and looks its shader up again each time
Object.defineProperty(THREE.Material.prototype, 'forceSinglePass', { get: () => true, set() {} });
// Mist lies low and thick, thins out higher up, and glows a little toward the moon
const C = THREE.ShaderChunk, md = MOON.toArray().map((n) => n.toFixed(4)).join(', ');
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vFogW = mvPosition.xyz * mat3(viewMatrix);\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogW; uniform float fogDensity;\n#endif';
C.fog_fragment = `#ifdef USE_FOG
  float fogL = length(vFogW), fogD = fogDensity * fogL * (0.74 + 0.62 * exp(-max(cameraPosition.y + vFogW.y, 0.0) * 0.24));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * (0.94 + 0.8 * pow(max(dot(vFogW / max(fogL, 0.01), vec3(${md})), 0.0), 5.0)), 1.0 - exp(-fogD * fogD));
#endif`;
const time = { value: 0 };
export const tick = (t) => { time.value = t; };

let noiseTex;
/** A tiling picture: red is soft blotches, green is fine grain, blue is a second set of blotches. */
export function noise() {
  if (noiseTex) return noiseTex;
  const N = 512, data = new Uint8Array(N * N * 4).fill(255);
  let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  [[4, 8, 16, 32, 64, 128], [32, 64, 128, 256], [6, 12, 24, 48, 96]].forEach((cells, ch) => {
    const sum = new Float32Array(N * N); let amp = 1;
    for (const c of cells) {
      const grid = Float32Array.from({ length: c * c }, rnd);
      for (let y = 0; y < N; y++) {
        const fy = (y / N) * c, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % c) * c, r1 = ((y0 + 1) % c) * c;
        for (let x = 0; x < N; x++) {
          const fx = (x / N) * c, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), a = x0 % c, b = (x0 + 1) % c;
          sum[y * N + x] += amp * ((grid[r0 + a] * (1 - sx) + grid[r0 + b] * sx) * (1 - sy) + (grid[r1 + a] * (1 - sx) + grid[r1 + b] * sx) * sy);
        }
      }
      amp *= 0.55;
    }
    let lo = Infinity, hi = -Infinity; for (const v of sum) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < sum.length; i++) data[i * 4 + ch] = ((sum[i] - lo) / (hi - lo)) * 255;
  });
  noiseTex = new THREE.DataTexture(data, N, N);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

const BUMP = `
uniform sampler2D tN; varying vec3 vP;
vec3 bumpy(vec3 p, vec3 n, float h, float k) {
  vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1);
  vec3 g = k * (dFdx(h) * r1 + dFdy(h) * r2) / (sign(det) * max(abs(det), 1e-9));
  return normalize(n - g / sqrt(1.0 + 2.2 * dot(g, g))); // steep steps are eased, or they show as little blocks
}`;
// The night sky's glow never changes, so on rough things four numbers stand in for looking it up in a picture. Only what shines looks it up
export const skyTint = { value: new THREE.Color(1, 1, 1) }; // warmer in the evening
const SKYLIT = `#if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
  vec3 skN = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
  iblIrradiance += PI * envMapIntensity * (vec3(0.0492, 0.0692, 0.1237) - skN.x * vec3(0.0034, 0.0030, 0.0027) - skN.y * vec3(0.0076, 0.0151, 0.0275) - skN.z * vec3(0.0049, 0.0025, 0.0041));
  if (material.roughness > 0.55) { vec3 skR = transformNormalByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    radiance += envMapIntensity * (vec3(0.0492, 0.0692, 0.1237) - skR.x * vec3(0.0041, 0.0036, 0.0033) - skR.y * vec3(0.0090, 0.0180, 0.0328) - skR.z * vec3(0.0059, 0.0030, 0.0049)); }
  else radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness);
  iblIrradiance *= uSky; radiance *= uSky;
#endif`;
let simple = false; // plain lighting for slow devices
export const setSimple = (on) => { simple = on; };
const base = (o) => (simple ? new THREE.MeshLambertMaterial(o) : new THREE.MeshStandardMaterial(o));
function patch(m, key, vertex, fragment, uniforms = {}) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tN: { value: noise() }, uT: time }, uniforms);
    for (const [k, v] of Object.entries(vertex)) s.vertexShader = s.vertexShader.replace(k, v);
    for (const [k, v] of Object.entries(fragment)) s.fragmentShader = s.fragmentShader.replace(k, v);
    if (m.isMeshStandardMaterial) { s.uniforms.uSky = skyTint; s.fragmentShader = 'uniform vec3 uSky;\n' + s.fragmentShader.replace('#include <lights_fragment_maps>', SKYLIT); }
  };
  m.customProgramCacheKey = () => key + simple;
  return m;
}

/** Makes a scenery material melt away right in front of the camera, so a tree or lantern never hides your hero. */
export function seeThrough(m, gone = 2.8, whole = 4.6) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <project_vertex>', '#include <project_vertex>\nvNear = -mvPosition.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
if (smoothstep(${gone.toFixed(1)}, ${whole.toFixed(1)}, vNear) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;`);
  };
  m.customProgramCacheKey = () => 'near' + gone + key;
  return m;
}
/** Figures and props. Each vertex carries its colour and `surf`: roughness, metal, grain. Grain of 1 is
 *  old stone, which always catches snow. With `snowy`, everything facing the sky does. */
export const solidMaterial = (more = {}, snowy = false) => patch(base({ vertexColors: true, side: THREE.DoubleSide, ...more }), 'solid' + snowy, {
  '#include <common>': '#include <common>\nattribute vec3 surf; varying vec3 vP, vS, vO, vW;' + (snowy ? 'uniform float uT;' : ''),
  '#include <begin_vertex>': `#include <begin_vertex>
    ${snowy ? `#ifdef USE_INSTANCING // the wind leans on tall trees
      float gust = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.09; transformed.xz += vec2(sin(uT * 1.1 + gust) + 0.4 * sin(uT * 2.7 + gust * 3.0), 0.6 * cos(uT * 0.9 + gust)) * position.y * position.y * 0.0022;
    #endif` : ''}
    vP = position; vS = surf; vO = normal; vW = normal;
    #ifdef USE_INSTANCING
      vP += instanceMatrix[3].xyz * 0.37; vW = mat3(instanceMatrix) * vW;
    #endif
    #ifdef USE_SKINNING
      vW = mat3(skinMatrix) * vW;
    #endif
    vW = normalize(mat3(modelMatrix) * vW);`,
}, {
  '#include <common>': '#include <common>\nvarying vec3 vS, vO, vW;' + BUMP,
  '#include <color_fragment>': `#include <color_fragment>
    vec3 an = abs(vO); vec2 q = an.y > max(an.x, an.z) ? vP.xz : (an.x > an.z ? vP.zy : vP.xy);
    vec4 n1 = texture2D(tN, q * 0.42), n2 = texture2D(tN, q * 1.7);
    float grain = n1.r * 0.55 + n2.g * 0.45, stone = step(0.95, vS.z);
    ${snowy ? '' : `// cloth is woven: threads over and under, fading out before they get too small to draw
    float cloth = step(0.89, vS.x) * step(vS.z, 0.7); vec2 th = q * 620.0;
    float weave = sin(th.x * 0.5) * sin(th.y * 0.5) > 0.0 ? abs(sin(th.x)) : abs(sin(th.y));
    grain += cloth * (weave - 0.62) * 0.4 * (1.0 - smoothstep(0.5, 1.7, fwidth(th.x) + fwidth(th.y)));
    grain += step(0.5, vS.y) * (texture2D(tN, q * vec2(5.0, 0.55)).g - 0.5) * 0.9; // hammered, scratched metal`}
    diffuseColor.rgb *= 1.0 + (grain - 0.5) * 1.35 * vS.z;
    diffuseColor.rgb *= 1.0 - stone * 0.45 * smoothstep(0.58, 0.8, texture2D(tN, q * 0.9 + 0.37).b); // stains and cracks
    float snow = ${snowy ? '1.0' : 'stone'} * smoothstep(0.40, 0.66, vW.y + (n1.b - 0.5) * 0.6 + (n2.r - 0.5) * 0.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.57, 0.68) * (0.82 + 0.36 * n2.g), snow);`,
  '#include <roughnessmap_fragment>': 'float roughnessFactor = mix(clamp(vS.x + (n2.r - 0.5) * 0.35 + (grain - 0.5) * 0.25 * vS.y, 0.08, 1.0), 0.72, snow);',
  '#include <metalnessmap_fragment>': 'float metalnessFactor = vS.y * (1.0 - snow);',
  '#include <normal_fragment_maps>': 'normal = bumpy(-vViewPosition, normal, grain * (1.0 - snow * 0.7) + snow * 0.9, mix(0.075 * vS.z * vS.z * vS.z, 0.05, snow) / (1.0 + vViewPosition.z * 0.05));',
  '#include <emissivemap_fragment>': snowy ? '' : 'totalEmissiveRadiance += vec3(0.32, 0.42, 0.66) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * 0.16;', // moonlight catches the outline, so figures stand out at night
});

/** Snow with frozen earth showing through, trodden paths, an icy shore and the paved circle. */
export const groundMaterial = () => patch(base({ color: 0xffffff }), 'ground', {
  '#include <common>': '#include <common>\nattribute float path; varying vec3 vP; varying float vW;',
  '#include <begin_vertex>': '#include <begin_vertex>\nvP = position; vW = path;',
}, {
  '#include <common>': '#include <common>\nvarying float vW;' + BUMP,
  '#include <color_fragment>': `
    vec2 p = vP.xz; float d = length(p);
    vec4 a = texture2D(tN, p * 0.017), b = texture2D(tN, p * 0.11), c = texture2D(tN, p * 0.61), e = texture2D(tN, p * 2.3);
    vec3 snow = mix(vec3(0.27, 0.33, 0.45), vec3(0.45, 0.51, 0.61), clamp(a.r * 0.6 + b.r * 0.7 - 0.15, 0.0, 1.0)) * (0.88 + 0.24 * c.g);
    vec3 earth = mix(vec3(0.05, 0.045, 0.035), vec3(0.15, 0.125, 0.085), b.g * 0.5 + c.r * 0.5) * (0.6 + 0.8 * e.g);
    float thin = smoothstep(0.60, 0.80, a.b + (c.g - 0.5) * 0.35) * 0.7, trod = smoothstep(0.30, 0.66, vW + (b.b - 0.5) * 0.6);
    float bare = max(thin, trod * (0.45 + 0.5 * smoothstep(0.35, 0.65, c.r * 0.6 + e.g * 0.4)));
    vec3 col = mix(snow, earth, bare);
    float shore = smoothstep(95.0, 102.0, d + (b.r - 0.5) * 9.0), wet = smoothstep(104.5, 108.5, d + (b.g - 0.5) * 2.0);
    col = mix(col, mix(vec3(0.10, 0.13, 0.17), vec3(0.34, 0.45, 0.55), b.b), shore * 0.8) * (1.0 - 0.5 * wet);
    float paved = 1.0 - smoothstep(13.4, 15.8, d + (b.r - 0.5) * 4.0);
    float ring = d / 1.6, ri = floor(ring), cells = floor(ri * 3.6 + 5.0), turn = atan(p.y, p.x) / 6.2831853 * cells + ri * 0.5;
    vec2 f = vec2(fract(ring), fract(turn)); f = min(f, 1.0 - f) * vec2(1.6, 6.2831853 * d / cells);
    float slab = smoothstep(0.02, 0.11, min(f.x, f.y) + (c.g - 0.5) * 0.07), id = fract(sin(ri * 12.9898 + floor(turn) * 78.233) * 43758.5453);
    vec3 stone = mix(vec3(0.075, 0.08, 0.095), vec3(0.17, 0.172, 0.18), id * 0.55 + b.r * 0.45) * (0.6 + 0.5 * c.r + 0.35 * e.g);
    float drift = max(1.0 - slab, smoothstep(0.50, 0.66, b.b * 0.7 + a.g * 0.12 + c.r * 0.3 + d * 0.008));
    float ice = paved * (1.0 - drift) * smoothstep(0.50, 0.62, texture2D(tN, p * 0.05 + 0.4).r);
    stone = mix(stone, vec3(0.07, 0.10, 0.14), ice * 0.7);
    col = mix(col, mix(stone, snow, drift), paved);
    float deep = mix(1.0 - bare, drift, paved) * (1.0 - shore); // how much of this spot is snow
    float ripple = sin((p.x * 0.8 + p.y * 0.55) * 3.0 + b.r * 9.0) * 0.5 + 0.5;
    float bumps = mix(c.g * 0.5 + c.r * 0.6 + e.g * 0.25, slab * 0.5 + c.r * 0.35 * (1.0 - ice) + drift * 0.5, paved) + deep * (0.55 + ripple * 0.22);
    diffuseColor.rgb = col;`,
  '#include <roughnessmap_fragment>': 'float roughnessFactor = mix(mix(mix(0.95, 0.66, deep), 0.3, max(wet, shore * 0.5)), 0.1, ice);',
  '#include <normal_fragment_maps>': 'normal = bumpy(-vViewPosition, normal, bumps, 0.13 / (1.0 + vViewPosition.z * 0.06));',
  '#include <emissivemap_fragment>': `
    vec2 gc = floor(p * 34.0); float gh = fract(sin(dot(gc, vec2(127.1, 311.7))) * 43758.5453); // moonlight glinting on single flakes as you move
    totalEmissiveRadiance += vec3(0.8, 0.9, 1.0) * step(0.985, gh) * pow(max(0.0, sin(gh * 5000.0 + dot(vViewPosition, vec3(1.7, 2.3, 1.1)))), 14.0) * deep * (1.0 - smoothstep(5.0, 17.0, vViewPosition.z)) * smoothstep(0.5, 0.1, length(fract(p * 34.0) - 0.5));`,
});

/** How high the ground is and where grass may grow, as a picture the grass can read. */
export function groundMap(path) {
  const N = 256, half = THREE.DataUtils.toHalfFloat, data = new Uint16Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = ((i + 0.5) / N) * 270 - 135, z = ((j + 0.5) / N) * 270 - 135, d = Math.hypot(x, z), o = (j * N + i) * 4;
    data[o] = half(height(x, z)); data[o + 1] = half(d < PLAZA_R + 0.5 || d > 97 ? 0 : 1 - Math.min(1, path(x, z) * 1.5));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}
/** A patch of dry winter grass that follows the player; each tuft keeps its place on the island. */
export function grass(count, size, map) {
  const blade = [], r = (n) => ((Math.sin(n * 127.1) * 43758.5453) % 1 + 1) % 1;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r(i), x = Math.cos(a) * 0.13 * r(i + 9), z = Math.sin(a) * 0.13 * r(i + 9), w = 0.022, h = 0.6 + r(i + 20) * 0.4, l = 0.16 + r(i + 30) * 0.16, sx = -Math.sin(a) * w, sz = Math.cos(a) * w;
    blade.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + Math.cos(a) * l, h, z + Math.sin(a) * l);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(blade, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(blade.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const off = new Float32Array(count * 3); for (let i = 0; i < count; i++) { off[i * 3] = r(i + 0.31) * size; off[i * 3 + 1] = r(i * 1.7 + 0.77) * size; off[i * 3 + 2] = r(i * 2.3 + 0.13); }
  g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3)); g.instanceCount = count;
  const centre = { value: new THREE.Vector2() };
  const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'grass', {
    '#include <common>': '#include <common>\nattribute vec3 off; uniform vec2 uC; uniform float uS, uT; uniform sampler2D tH, tN; varying vec3 vG;',
    '#include <begin_vertex>': `
      vec2 w = uC + mod(off.xy - uC + uS * 0.5, uS) - uS * 0.5; vec4 H = texture2D(tH, (w + 135.0) / 270.0);
      float patchy = texture2D(tN, w * 0.017).b, k = H.g * (1.0 - smoothstep(uS * 0.36, uS * 0.5, length(w - uC))) * (0.3 + 0.7 * smoothstep(0.42, 0.62, patchy)) * (0.5 + off.z * 0.7);
      float an = off.z * 40.0, cs = cos(an), sn = sin(an); vec3 v = position; v.xz = mat2(cs, sn, -sn, cs) * v.xz;
      v.xz *= 1.0 + off.z; v.y *= 0.62; float hy = position.y * position.y;
      v.x += (sin(uT * 1.5 + w.x * 0.4 + w.y * 0.23) * 0.1 + sin(uT * 3.7 + w.y * 1.3) * 0.03) * hy;
      vec2 away = w - uC; float push = 1.0 - smoothstep(0.2, 0.9, length(away)); v.xz += normalize(away + 0.001) * push * 0.35 * hy; v.y *= 1.0 - push * 0.5;
      vec3 transformed = vec3(w.x, H.r - 0.03, w.y) + v * k; vG = vec3(position.y, off.z, texture2D(tN, w * 0.017).r);`,
  }, {
    '#include <common>': '#include <common>\nvarying vec3 vG;',
    '#include <color_fragment>': 'diffuseColor.rgb = mix(vec3(0.09, 0.085, 0.06), mix(vec3(0.17, 0.14, 0.075), vec3(0.26, 0.23, 0.15), vG.y), vG.x); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.5, 0.6), smoothstep(0.35, 1.0, vG.x + (vG.y - 0.5) * 0.5) * 0.8);' /* dry stems with frosted tips */,
    '#include <normal_fragment_maps>': 'normal = normalize(vNormal);',
  }, { uC: centre, uS: { value: size }, tH: { value: map } });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.centre = centre.value;
  return mesh;
}

/** Black winter water with drifting plates of ice. */
export const seaMaterial = () => patch(base({ color: 0x05131f, transparent: true, opacity: 0.96, ...(simple ? {} : { roughness: 0.14, metalness: 0 }) }), 'sea', {
  '#include <common>': '#include <common>\nvarying vec3 vP;',
  '#include <begin_vertex>': '#include <begin_vertex>\nvP = position;',
}, {
  '#include <common>': '#include <common>\nuniform float uT;' + BUMP,
  '#include <color_fragment>': `
    vec2 p = vP.xz; float d = length(p);
    float waves = texture2D(tN, p * 0.021 + uT * 0.006).r + texture2D(tN, p * 0.06 - uT * 0.011).b * 0.6 + texture2D(tN, p * 0.19 + uT * 0.02).r * 0.25;
    vec2 fl = p + uT * vec2(0.09, 0.05); float plate = texture2D(tN, fl * 0.022).r * 0.75 + texture2D(tN, fl * 0.075).b * 0.35 - 0.05;
    float ice = smoothstep(0.55, 0.575, plate - smoothstep(118.0, 185.0, d) * 0.22 + (1.0 - smoothstep(106.0, 113.0, d)) * 0.2);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.16, 0.24, 0.32), vec3(0.42, 0.5, 0.6), smoothstep(0.56, 0.64, plate + texture2D(tN, fl * 0.4).g * 0.05)), ice);`,
  '#include <roughnessmap_fragment>': 'float roughnessFactor = mix(roughness, 0.7, ice);',
  '#include <normal_fragment_maps>': 'normal = bumpy(-vViewPosition, normal, mix(waves, 1.4 + texture2D(tN, fl * 0.3).g * 0.05, ice), 1.4);',
});

/** Snowflakes in a box that stays around the camera, so a few hundred look like a whole sky of them. */
export function snowfall(count) {
  const at = new Float32Array(count * 3); for (let i = 0; i < at.length; i++) at[i] = Math.random();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uT: time, uC: { value: new THREE.Vector3() }, uH: { value: 700 }, uDim: { value: 0 }, uGone: { value: new THREE.Vector2() }, uRain: { value: 0 }, uTint: { value: new THREE.Color(0.55, 0.68, 0.95) } }, // uGone: how far it has fallen and blown so far
    vertexShader: `uniform float uT, uH, uRain; uniform vec3 uC; uniform vec2 uGone; varying float vA;
      void main() { vec3 box = vec3(30.0, 16.0, 30.0), p = position * box; float r = fract(position.x * 57.0 + position.z * 31.0);
        p.y -= uGone.x * (1.3 + r * 1.3); p.x += uGone.y * (0.8 + r * 0.4) + sin(uT * 0.7 + r * 40.0) * 0.7 * (1.0 - uRain); p.z += uGone.y * 0.4 + cos(uT * 0.6 + r * 70.0) * 0.6 * (1.0 - uRain);
        p = uC + mod(p - uC, box) - box * 0.5; vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp((0.03 + r * 0.035) * uH / max(-v.z, 0.1), 1.5, uH * 0.008) * (1.0 + uRain * 4.0);
        vA = smoothstep(1.6, 4.0, -v.z) * (1.0 - smoothstep(9.0, 15.0, -v.z)); }`,
    fragmentShader: `uniform float uDim, uRain; uniform vec3 uTint; varying float vA;
      void main() { vec2 q = gl_PointCoord - 0.5; float a = mix(smoothstep(0.5, 0.12, length(q)) * 0.75, smoothstep(0.07, 0.02, abs(q.x + q.y * 0.12)) * smoothstep(0.5, 0.1, abs(q.y)) * 0.42, uRain) * vA; gl_FragColor = vec4(uTint * (1.0 - uDim * 0.65), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 5;
  return o;
}

export function sky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { tN: { value: noise() }, uT: time, uM: { value: MOON }, uDim: { value: 0 }, uEvil: { value: 0 }, uBolt: { value: 0 }, uDay: { value: 0 }, uCloud: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D tN; uniform float uT, uDim, uEvil, uBolt, uDay, uCloud; uniform vec3 uM; varying vec3 vD;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vD); float y = max(d.y, 0.0), md = dot(d, uM), near = max(md, 0.0);
        vec3 c = mix(vec3(0.056, 0.080, 0.147), vec3(0.018, 0.028, 0.066), smoothstep(0.0, 0.3, y)); c = mix(c, vec3(0.004, 0.006, 0.018), smoothstep(0.2, 0.95, y));
        // Evening: the sun goes down where the moon will stand later. Gold and rose round it, violet above
        vec3 sunD = normalize(vec3(uM.x, mix(-0.16, 0.085, uDay), uM.z)); float sd = max(dot(d, sunD), 0.0), west = pow(max(dot(normalize(d.xz + 1e-4), normalize(uM.xz)) * 0.5 + 0.5, 0.0), 3.0);
        vec3 ev = mix(mix(vec3(0.33, 0.195, 0.235), vec3(1.15, 0.47, 0.17), west * 0.85), mix(vec3(0.15, 0.115, 0.25), vec3(0.50, 0.20, 0.21), west * 0.7), smoothstep(0.0, 0.2, y)); ev = mix(ev, vec3(0.045, 0.055, 0.15), smoothstep(0.12, 0.7, y));
        ev += vec3(1.6, 0.75, 0.25) * (pow(sd, 260.0) * 1.1 + pow(sd, 30.0) * 0.3) + vec3(9.0, 5.2, 2.4) * smoothstep(0.99925, 0.9995, sd);
        c = mix(c, ev, uDay); float dark = 1.0 - smoothstep(0.0, 0.75, uDay);
        vec3 s = d * 170.0, cell = floor(s); float h = hash(cell);
        float star = step(0.9965, h) * smoothstep(0.45, 0.05, length(fract(s) - 0.5)) * (0.7 + 0.3 * sin(uT * 2.0 + h * 900.0));
        vec3 side = normalize(cross(uM, vec3(0.0, 1.0, 0.0))), up = cross(side, uM); vec2 mp = vec2(dot(d, side), dot(d, up)) / 0.062;
        float disc = md > 0.0 ? 1.0 - smoothstep(0.96, 1.0, length(mp)) : 0.0;
        vec3 face = vec3(0.95, 0.96, 0.9) * (0.62 + 0.5 * smoothstep(0.25, 0.7, texture2D(tN, mp * 0.14 + 0.3).r)) * (1.15 - 0.35 * dot(mp, mp));
        vec2 q = d.xz / (d.y + 0.16) * 0.085; float n = texture2D(tN, q + uT * 0.0012).r * 0.62 + texture2D(tN, q * 2.9 - uT * 0.0017).b * 0.38;
        float cloud = smoothstep(0.46 - uCloud * 0.24, 0.76 - uCloud * 0.16, n) * smoothstep(0.0, 0.2, d.y);
        c += dark * star * (1.0 - cloud) * vec3(0.8, 0.87, 1.0) * smoothstep(0.03, 0.2, d.y) * (1.0 - disc);
        // Northern lights: two slow curtains of green that turn violet higher up
        vec2 ap = d.xz / (d.y + 0.22); float au = ap.y * 0.8 + sin(ap.x * 0.9 + uT * 0.045) * 0.5 + (texture2D(tN, ap * 0.05 + uT * 0.0035).r - 0.5) * 2.6;
        float curtain = exp(-pow(au - 0.9, 2.0) * 5.0) + 0.75 * exp(-pow(au + 0.8, 2.0) * 7.0), rays = 0.35 + 0.9 * texture2D(tN, vec2(ap.x * 0.16 + uT * 0.006, 0.31)).r;
        c += mix(vec3(0.03, 0.36, 0.19), vec3(0.22, 0.08, 0.42), smoothstep(0.18, 0.7, d.y)) * dark * curtain * rays * rays * smoothstep(0.03, 0.22, d.y) * (1.0 - 0.75 * cloud) * (1.0 - uDim) * (1.0 - uEvil) * (1.0 - disc) * 0.8;
        c = mix(c, face * 2.2, disc * dark);
        c += dark * vec3(0.42, 0.5, 0.68) * (pow(near, 220.0) * 0.55 + pow(near, 24.0) * 0.12 + pow(near, 5.0) * 0.03);
        vec3 lit = mix(vec3(0.028, 0.038, 0.068), vec3(0.32, 0.37, 0.47), pow(near, 14.0) * (1.1 - smoothstep(0.5, 0.95, n)) + 0.09 * (1.0 - n));
        lit = mix(lit, mix(vec3(0.21, 0.135, 0.22), vec3(1.05, 0.42, 0.22), west * smoothstep(0.9, 0.35, n + y * 0.5)), uDay);
        c = mix(c, lit, cloud * (0.88 - 0.45 * disc * dark));
        // When the darkness wins: a blood moon behind churning violet cloud, lit from inside by lightning
        float churn = texture2D(tN, q * 0.8 + vec2(uT * 0.012, sin(uT * 0.1) * 0.03)).r * 0.6 + texture2D(tN, q * 2.1 - uT * 0.02).b * 0.5, veil = smoothstep(0.35, 0.8, churn);
        vec3 bM = normalize(vec3(-0.12, 0.44, -1.0)); // it hangs behind the portal, over the witch's shoulder
        float bd = dot(d, bM), bn = max(bd, 0.0); vec3 bs = normalize(cross(bM, vec3(0.0, 1.0, 0.0))); vec2 bp = vec2(dot(d, bs), dot(d, cross(bs, bM))) / 0.2; float orb = bd > 0.0 ? 1.0 - smoothstep(0.97, 1.0, length(bp)) : 0.0;
        vec3 bface = vec3(0.62, 0.045, 0.03) * (0.35 + 1.0 * smoothstep(0.25, 0.75, texture2D(tN, bp * 0.16 + 0.1).r)) * (1.2 - 0.6 * dot(bp, bp));
        vec3 bad = mix(vec3(0.003, 0.0015, 0.006), vec3(0.030, 0.007, 0.042), veil) + vec3(0.30, 0.02, 0.03) * pow(bn, 9.0) * 0.32 + vec3(0.055, 0.008, 0.03) * (1.0 - smoothstep(0.0, 0.24, y));
        bad = mix(bad, bface, orb * (1.0 - veil * 0.55)); bad += vec3(0.75, 0.6, 1.0) * uBolt * (0.25 + veil * veil * 1.3);
        c = mix(c, bad, uEvil);
        gl_FragColor = vec4(c * (1.0 - 0.86 * uDim), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), m); o.frustumCulled = false; o.renderOrder = 2; // after everything solid, so hidden sky costs nothing
  return o;
}

/** The storm that closes in during the Witch Hunt: a wall of churning violet cloud with light inside it. */
export function storm() {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { tN: { value: noise() }, uT: time, uR: { value: 80 }, uA: { value: 0 }, uB: { value: 0 } },
    vertexShader: 'varying float vA, vH, vZ; void main() { vA = uv.x; vH = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vZ = -p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform sampler2D tN; uniform float uT, uR, uA, uB; varying float vA, vH, vZ;
      void main() { float a = vA, w = 10.0; vec2 p = vec2(a * w - uT * 0.05, vH * 1.1 - uT * 0.05);
        float n = texture2D(tN, p * vec2(1.0, 0.55)).r * 0.6 + texture2D(tN, p * vec2(3.0, 1.6) + uT * 0.03).b * 0.4, up = pow(clamp(1.0 - vH, 0.0, 1.0), 1.3);
        float body = smoothstep(0.30, 0.72, n * 0.75 + up * 0.55), vein = pow(clamp(1.0 - abs(texture2D(tN, p * vec2(2.0, 0.7) - uT * 0.04).r - 0.5) * 2.0, 0.0, 1.0), 26.0);
        vec3 c = mix(vec3(0.012, 0.004, 0.022), vec3(0.16, 0.03, 0.30), n * n * 1.5) + vec3(0.95, 0.25, 1.5) * vein * (0.35 + 0.5 * sin(uT * 7.0 + a * 60.0)) * body + vec3(1.2, 0.25, 1.8) * pow(max(0.0, 1.0 - vH * 13.0), 2.0) + vec3(0.7, 0.5, 1.0) * uB * n;
        gl_FragColor = vec4(c, body * uA * (0.35 + 0.6 * up) * smoothstep(1.0, 0.7, vH) * smoothstep(0.5, 4.0, vZ));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const o = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), m); o.frustumCulled = false; o.renderOrder = 4; return o;
}
