// PROTOTYPE - NOT FOR PRODUCTION
// The last step of every picture: glow around bright things, film-like colour, darker corners. The scene is drawn
// into a picture with room for very bright light first, so glow comes from what is really bright.
import * as THREE from 'three';

const FULL = 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const pass = (uniforms, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });

export class Post {
  constructor(r, { samples = 2, steps = 4 } = {}) {
    this.r = r; this.scale = 1; // how sharp the scene is drawn. The menus and text always stay sharp
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    const type = THREE.HalfFloatType;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type, samples });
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
    this.mix = pass({ t: { value: null }, b: { value: null }, time: { value: 0 }, evil: { value: 0 }, fear: { value: 0 }, px: { value: new THREE.Vector2() }, crisp: { value: 0 } }, `varying vec2 v; uniform sampler2D t, b; uniform vec2 px; uniform float time, evil, fear, crisp;
      void main() {
        vec2 c = v - 0.5; float r = dot(c, c);
        vec2 bend = c * r * 0.03 * fear; // when the witch is close the edges of the picture split
        vec3 col = fear > 0.01 ? vec3(texture2D(t, v - bend).r, texture2D(t, v).g, texture2D(t, v + bend).b) : texture2D(t, v).rgb;
        if (crisp > 0.01) { vec3 n = min(texture2D(t, v + vec2(px.x, 0.0)).rgb, 4.0) + min(texture2D(t, v - vec2(px.x, 0.0)).rgb, 4.0) + min(texture2D(t, v + vec2(0.0, px.y)).rgb, 4.0) + min(texture2D(t, v - vec2(0.0, px.y)).rgb, 4.0); vec3 k = min(col, 4.0); col += clamp((k - n * 0.25) * crisp, -0.25 * k, 0.25 * k); } // wins back detail when drawn smaller
        col += texture2D(b, v).rgb * (0.24 + evil * 0.12);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 o = gl_FragColor.rgb; float l = dot(o, vec3(0.299, 0.587, 0.114));
        o = mix(o, o * o * (3.0 - 2.0 * o), 0.30); // a little more contrast
        o = mix(vec3(l), o, 1.12);
        o += mix(vec3(-0.012, 0.0, 0.026), vec3(0.030, 0.012, -0.022), smoothstep(0.15, 0.75, l)) * (1.0 - evil); // cold shadows, warm lights
        o += vec3(0.030, -0.012, 0.012) * evil * (1.0 - l);
        o *= 1.0 - smoothstep(0.10, 0.62, r * (1.0 + 0.25 * fear)) * 0.55;
        o += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(time) * 61.0, vec2(0.06711056, 0.00583715)))) - 0.5) / 160.0; // hides the bands in a dark sky
        gl_FragColor = vec4(o, 1.0); }`, { toneMapped: true });
  }
  resize(w, h) {
    this.full = [w, h]; w = Math.max(4, Math.floor(w * this.scale)); h = Math.max(4, Math.floor(h * this.scale)); if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.main.setSize(w, h); this.chain.forEach((c, i) => c.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  sharp(scale) { this.scale = scale; if (this.full) this.resize(...this.full); }
  go(mat, to) { this.quad.material = mat; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  render(scene, cam, { time = 0, evil = 0, fear = 0 } = {}) {
    const r = this.r, C = this.chain, D = this.down.uniforms, U = this.up.uniforms, X = this.mix.uniforms;
    r.setRenderTarget(this.main); r.render(scene, cam);
    const auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.autoClear = false; r.shadowMap.autoUpdate = false;
    C.forEach((c, i) => { const from = i ? C[i - 1] : this.main; D.t.value = from.texture; D.px.value.set(1 / from.width, 1 / from.height); D.first.value = i ? 0 : 1; this.go(this.down, c); });
    for (let i = C.length - 1; i > 0; i--) { U.t.value = C[i].texture; U.px.value.set(1 / C[i].width, 1 / C[i].height); this.go(this.up, C[i - 1]); }
    X.t.value = this.main.texture; X.b.value = C[0].texture; X.time.value = time; X.evil.value = evil; X.fear.value = fear; X.px.value.set(1 / this.w, 1 / this.h); X.crisp.value = this.scale < 1 ? 0.55 : 0;
    this.go(this.mix, null); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
}
