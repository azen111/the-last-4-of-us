// PROTOTYPE - NOT FOR PRODUCTION
// The last step of every picture: glow around bright things, film-like colour, darker corners. The scene is drawn
// into a picture with room for very bright light first, so glow comes from what is really bright. How far away each
// point is stands in that picture's fourth channel (see fog_fragment in surface.js), and gives thin dark outlines and, on fast computers, soft shadow where things meet.
import * as THREE from 'three';

const FULL = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });

export class Post {
  constructor(r, { samples = 0, steps = 4, shade = 0 } = {}) {
    this.r = r; this.scale = 1; // how sharp the scene is drawn. The menus and text always stay sharp
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const type = THREE.HalfFloatType;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type, samples });
    // Drawn between the solid and the see-through things: from there on nothing touches the distances any more
    const dot = new THREE.BufferGeometry(); dot.setAttribute('position', new THREE.Float32BufferAttribute(9, 3)); this.gate = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); this.gate.frustumCulled = false; this.gate.renderOrder = -1e6; const gl = r.getContext(); this.gate.onAfterRender = () => gl.colorMask(true, true, true, false);
    this.rich = false; // soft shadow is only worth it where there is time to spare
    this.shade = shade ? new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }) : null;
    this.chain = Array.from({ length: steps }, () => new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false }));
    this.down = pass({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 g(vec2 o) { vec3 c = min(texture2D(t, v + o * px).rgb, vec3(24.0)); return first > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b))) : c; } // one tiny bright dot must not flicker
      void main() {
        vec3 c = g(vec2(0.0)) * 0.25 + (g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0))) * 0.125 + (g(vec2(-2.0, 0.0)) + g(vec2(2.0, 0.0)) + g(vec2(0.0, -2.0)) + g(vec2(0.0, 2.0))) * 0.0625;
        if (first > 0.5) { c /= max(0.05, 1.0 - max(c.r, max(c.g, c.b))); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.55, 1.5, l); }
        gl_FragColor = vec4(c, 1.0); }`);
    this.up = pass({ t: { value: null }, px: { value: new THREE.Vector2() } }, `varying vec2 v; uniform sampler2D t; uniform vec2 px;
      void main() { vec3 c = texture2D(t, v).rgb * 0.25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, i % 2 == 0 ? -1.0 : 1.0); c += texture2D(t, v + o * px).rgb * 0.0625 + texture2D(t, v + vec2(o.x * float(i % 3 == 0), o.y * float(i % 3 != 0)) * px).rgb * 0.125; }
        gl_FragColor = vec4(c, 1.0); }`, { blending: THREE.AdditiveBlending, transparent: true });
    // How closed in each point is, drawn at a third of the size: looks round it for things that stand in front, near by
    this.dusk = shade && pass({ z: { value: null }, px: { value: new THREE.Vector2() }, k: { value: new THREE.Vector2() } }, `varying vec2 v; uniform sampler2D z; uniform vec2 px; uniform vec2 k;
      vec3 at(vec2 u) { float d = 1.0 / max(texture2D(z, u).a, 0.001); return vec3((u * 2.0 - 1.0) * k, 1.0) * d; }
      void main() {
        vec3 p = at(v); if (p.z > 60.0) { gl_FragColor = vec4(1.0); return; }
        vec3 l = at(v - vec2(px.x, 0.0)), r = at(v + vec2(px.x, 0.0)), b = at(v - vec2(0.0, px.y)), t = at(v + vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(l.z - p.z) < abs(r.z - p.z) ? p - l : r - p, abs(b.z - p.z) < abs(t.z - p.z) ? p - b : t - p)); if (dot(n, p) > 0.0) n = -n;
        float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832, o = 0.0; vec2 R = min(0.55 / p.z, 0.16) / k; // about a metre round it
        for (int i = 0; i < ${shade}; i++) { float f = (float(i) + 0.5) / ${shade}.0; vec3 e = at(v + vec2(cos(a), sin(a)) * R * f) - p; a += 2.399963; float q = dot(e, e); o += max(0.0, dot(e, n) / sqrt(q + 1e-4) - 0.12) * smoothstep(1.9, 0.5, sqrt(q)); }
        gl_FragColor = vec4(mix(clamp(1.0 - o / ${shade}.0 * 2.1, 0.0, 1.0), 1.0, smoothstep(35.0, 60.0, p.z))); }`);
    this.mix = pass({ s: { value: null }, line: { value: 1 }, round: { value: 0 }, t: { value: null }, b: { value: null }, time: { value: 0 }, evil: { value: 0 }, fear: { value: 0 }, px: { value: new THREE.Vector2() }, crisp: { value: 0 }, soft: { value: samples ? 0 : 1 }, small: { value: 0 } }, `varying vec2 v; uniform sampler2D t, b, s; uniform vec2 px; uniform float line, round, time, evil, fear, crisp, soft, small;
      const vec3 W = vec3(0.3, 0.6, 0.1); vec3 tone(vec2 u) { vec3 c = texture2D(t, u).rgb; return c / (1.0 + c); } float lum(vec2 o) { return dot(tone(v + o * px), W); }
      vec3 keen(vec2 u) { // enlarges a smaller picture without going soft: weighs the sixteen pixels round each point, in five looks
        vec2 s = u / px, c = floor(s - 0.5) + 0.5, f = s - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2, m = (c + w2 / w) * px, a = (c - 1.0) * px, b = (c + 2.0) * px;
        vec4 r = vec4(tone(vec2(m.x, a.y)), 1.0) * w.x * w0.y + vec4(tone(vec2(a.x, m.y)), 1.0) * w0.x * w.y + vec4(tone(m), 1.0) * w.x * w.y + vec4(tone(vec2(b.x, m.y)), 1.0) * w3.x * w.y + vec4(tone(vec2(m.x, b.y)), 1.0) * w.x * w3.y;
        vec3 k = clamp(r.rgb / r.a, 0.0, 0.985); return k / (1.0 - k); }
      void main() {
        vec2 c = v - 0.5; float r = dot(c, c);
        vec2 bend = c * r * 0.03 * fear; // when the witch is close the edges of the picture split
        vec3 col = fear > 0.01 ? vec3(texture2D(t, v - bend).r, texture2D(t, v).g, texture2D(t, v + bend).b) : small > 0.5 ? keen(v) : texture2D(t, v).rgb; float edge = 0.0;
        if (soft > 0.5) { // smooths jagged edges: finds which way an edge runs and blends along it
          float a = lum(vec2(-0.5, -0.5)), b1 = lum(vec2(0.5, -0.5)), d = lum(vec2(-0.5, 0.5)), e = lum(vec2(0.5, 0.5)), m = dot(col / (1.0 + col), W), lo = min(m, min(min(a, b1), min(d, e))), hi = max(m, max(max(a, b1), max(d, e)));
          if (hi - lo > max(0.03, hi * 0.17)) { edge = smoothstep(0.17, 0.5, (hi - lo) / hi);
            vec2 dir = vec2(-((a + b1) - (d + e)), (a + d) - (b1 + e)); dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b1 + d + e) * 0.03, 0.004)), -8.0, 8.0) * px;
            vec3 p = (tone(v - dir / 6.0) + tone(v + dir / 6.0)) * 0.5, q = p * 0.5 + (tone(v - dir * 0.5) + tone(v + dir * 0.5)) * 0.25; float l = dot(q, W); if (l < lo || l > hi) q = p;
            col = q / max(vec3(0.02), 1.0 - q);
          }
        }
        vec4 mid = texture2D(t, v), e1 = texture2D(t, v + vec2(px.x, 0.0)), e2 = texture2D(t, v - vec2(px.x, 0.0)), e3 = texture2D(t, v + vec2(0.0, px.y)), e4 = texture2D(t, v - vec2(0.0, px.y)); // the neighbours, looked up once for both steps below
        { vec3 n = min(e1.rgb, 4.0) + min(e2.rgb, 4.0) + min(e3.rgb, 4.0) + min(e4.rgb, 4.0); vec3 k = min(col, 4.0); col += clamp((k - n * 0.25) * crisp * (1.0 - 0.75 * edge), -0.22 * k, 0.22 * k); } // wins back detail when drawn smaller
        { // a flat face has no bend in it, so only edges and folds darken. Bright and far things stay clean
          float d = mid.a, u = (4.0 * d - e1.a - e2.a - e3.a - e4.a) / max(d, 0.001);
          float shine = 1.0 - smoothstep(0.35, 1.1, dot(col, W)), clear = smoothstep(0.022, 0.060, d) * smoothstep(0.235, 0.19, d) * shine; // and what melts away in front of the camera
          col *= 1.0 - line * clear * (smoothstep(0.05, 0.4, -u) * 0.55 + smoothstep(0.03, 0.2, u) * 0.25);
          ${shade ? 'if (round > 0.5) col *= mix(vec3(1.0), mix(vec3(0.24, 0.19, 0.30), vec3(1.0), texture2D(s, v).r), 0.85 * shine);' : ''} }
        col += texture2D(b, v).rgb * (0.27 + evil * 0.10);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 o = gl_FragColor.rgb; float l = dot(o, vec3(0.299, 0.587, 0.114));
        o = mix(o, o * o * (3.0 - 2.0 * o), 0.26); // a little more contrast
        o = mix(vec3(l), o, 1.02);
        o += mix(vec3(0.010, -0.002, 0.026), vec3(0.034, 0.010, -0.020), smoothstep(0.15, 0.75, l)) * (1.0 - evil); // mauve shadows, warm lights
        o += vec3(0.030, -0.012, 0.012) * evil * (1.0 - l);
        o *= 1.0 - smoothstep(0.10, 0.62, r * (1.0 + 0.25 * fear)) * 0.55;
        o += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(time) * 61.0, vec2(0.06711056, 0.00583715)))) - 0.5) / 160.0; // hides the bands in a dark sky
        gl_FragColor = vec4(o, 1.0); }`, { toneMapped: true });
  }
  resize(w, h) {
    this.full = [w, h]; w = Math.max(4, Math.floor(w * this.scale)); h = Math.max(4, Math.floor(h * this.scale)); if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.main.setSize(w, h); this.shade?.setSize(Math.ceil(w / 3), Math.ceil(h / 3)); this.chain.forEach((c, i) => c.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  finer(samples) { if (samples === this.main.samples) return; this.main.dispose(); this.main.samples = samples; this.mix.uniforms.soft.value = samples ? 0 : 1; } // real edge smoothing, for fast computers
  sharp(scale) { this.scale = scale; if (this.full) this.resize(...this.full); }
  compile() { for (const [m, to] of [[this.down, this.chain[0]], [this.up, this.chain[0]], [this.mix, null], ...(this.shade ? [[this.dusk, this.shade]] : [])]) { this.quad.material = m; this.r.setRenderTarget(to); this.r.compile(this.scene, this.cam); } }
  go(mat, to) { this.quad.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam, { time = 0, evil = 0, fear = 0 } = {}) {
    const r = this.r, C = this.chain, D = this.down.uniforms, U = this.up.uniforms, X = this.mix.uniforms;
    if (this.gate.parent !== scene) scene.add(this.gate); r.setRenderTarget(this.main); r.render(scene, cam); r.getContext().colorMask(true, true, true, true);
    const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    C.forEach((c, i) => { const from = i ? C[i - 1] : this.main; D.t.value = from.texture; D.px.value.set(1 / from.width, 1 / from.height); D.first.value = i ? 0 : 1; this.go(this.down, c); });
    for (let i = C.length - 1; i > 0; i--) { U.t.value = C[i].texture; U.px.value.set(1 / C[i].width, 1 / C[i].height); this.go(this.up, C[i - 1]); }
    X.round.value = this.shade && this.rich ? 1 : 0; if (X.round.value) { const K = this.dusk.uniforms, y = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom; K.z.value = this.main.texture; K.px.value.set(1 / this.w, 1 / this.h); K.k.value.set(y * cam.aspect, y); this.go(this.dusk, this.shade); X.s.value = this.shade.texture; }
    X.t.value = this.main.texture; X.b.value = C[0].texture; X.time.value = time; X.evil.value = evil; X.fear.value = fear; X.px.value.set(1 / this.w, 1 / this.h); X.crisp.value = this.scale < 0.98 ? 0.62 : 0.42; X.small.value = this.scale < 0.98 ? 1 : 0;
    this.go(this.mix, null); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
}
