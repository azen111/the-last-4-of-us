// PROTOTYPE - NOT FOR PRODUCTION
// Draws the island and everyone on it from plain numbers. Knows nothing about the network.
import * as THREE from 'three';
import { height, WALK_R, PLAZA_R } from '../shared/world.js';
import { HEROES, WITCH } from '../config.js';
import { evening, weather, DUEL } from './weather.js';
import * as M from './models.js';
import * as X from './surface.js';
import * as R from './rig.js';
import { Film, bat } from './scenes.js';
import { Post } from './post.js';
import { clone as copyFigure } from 'three/addons/utils/SkeletonUtils.js';

const { lerp, ease } = R;
const clampTo = (v, m) => Math.max(-m, Math.min(m, v));
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const NIGHT = 0x43506b, FOG = 0.0125, SKYLIGHT = 1.0, MOONLIGHT = 2.2, PRINTS = 200, BITS = 420, STAINS = 90, WET = 7, DRY = 3; // stains stay for WET seconds, then fade over DRY
// Heroes bleed red, zombies green, and everything of the dark purple. drops: in the air · mist: the puff at the wound · stain: on the snow
const BLOOD = {
  hero: { drops: [0xb00812, 0x8a0410, 0xc9141c], mist: 0xa00610, stain: 0x7d0209 },
  zombie: { drops: [0x4fc21a, 0x2f8a0e, 0x86e83a], mist: 0x3f9a14, stain: 0x1f6a06 },
  dark: { drops: [0x9a1cff, 0x5c0fc0, 0xc65cff], mist: 0x7a18d8, stain: 0x74087c },
};
const bloodOf = (k) => (k === 'z' || k === 'zombie' ? BLOOD.zombie : BLOOD.dark);
// What each graphics level draws. A phone starts on mid.
const LEVEL = {
  low: { simple: true, shadow: 0, reach: 0, lamps: 1, grass: 0, meadow: 0, ratio: 1.1, mist: 0, flakes: 320, glow: 0 },
  mid: { simple: false, shadow: 1024, reach: 19, lamps: 1, grass: 3000, meadow: 40, ratio: 2, mist: 6, flakes: 650, glow: 4 },
  high: { simple: false, shadow: 1536, reach: 28, lamps: 1, grass: 8500, meadow: 60, ratio: 2, mist: 16, flakes: 1300, glow: 5 },
};

function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// The portal stands on two steps, so feet there are higher than the ground
const lip = (d, edge) => Math.min(1, Math.max(0, (edge - d) / 0.4 + 0.5));
const steps = (x, z) => { const d = Math.hypot(x, z); return d > 8.8 ? 0 : 0.13 * lip(d, 8.4) + 0.2 * lip(d, 6.7); };
// Her scythe: a crooked shaft and a long curved blade, pointing away from the hand that holds it (-z)
function scythe() {
  const g = new THREE.Group(), arm = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x1c1224, roughness: 0.7 }), steel = new THREE.MeshStandardMaterial({ color: 0x2a1238, roughness: 0.3, metalness: 0.6, emissive: 0x8a1cc0, emissiveIntensity: 0.7 });
  const shaft = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0.7], [0.03, 0.05, 0], [-0.03, -0.03, -1], [0, 0.04, -2.1]].map((p) => new THREE.Vector3(...p))), 18, 0.035, 6), wood);
  const s = new THREE.Shape(); s.moveTo(0, 0.12); s.quadraticCurveTo(0.95, 0.3, 1.5, -0.62); s.quadraticCurveTo(0.85, -0.02, 0, -0.14); s.closePath();
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.012, bevelSegments: 1, curveSegments: 12 }).rotateX(Math.PI / 2), steel); edge.position.set(-0.04, 0.05, -2.05); edge.scale.x = 1;
  const knob = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 1), steel); knob.position.set(0, 0.04, -2.08); arm.add(shaft, edge, knob); for (const o of [shaft, edge, knob]) o.castShadow = true; g.add(arm); g.arm = arm; g.steel = steel; return g;
}
function runeCircle() { // the ring of signs under a spell
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff';
  for (const [r, w] of [[122, 3], [98, 2], [52, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.lineWidth = 2; for (const o of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 4; i++) g.lineTo(Math.cos(o + i * 2.0944) * 97, Math.sin(o + i * 2.0944) * 97); g.stroke(); }
  g.lineWidth = 3; for (let i = 0; i < 18; i++) { g.save(); g.rotate(i * 0.349); g.translate(0, -110); g.beginPath(); for (let k = 0; k < 4; k++) g.lineTo(((i * 7 + k * 5) % 9) - 4, ((i * 5 + k * 7) % 13) - 6); g.stroke(); g.restore(); }
  return new THREE.CanvasTexture(c);
}
function splat() { // a stain with drops thrown out of it, drawn once and turned every which way
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), dot = (x, y, r) => { g.beginPath(); g.arc(64 + x, 64 + y, r, 0, 7); g.fill(); }; g.fillStyle = '#fff';
  for (let i = 0; i < 15; i++) { const a = i * 2.4, d = 7 + ((i * 37) % 13); dot(Math.cos(a) * d, Math.sin(a) * d, 9 + ((i * 53) % 7)); }
  for (let i = 0; i < 17; i++) { const a = i * 0.77, d = 31 + ((i * 41) % 27); dot(Math.cos(a) * d, Math.sin(a) * d, 1.6 + ((i * 29) % 5)); if (i % 3 === 0) { g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(64 + Math.cos(a) * 18, 64 + Math.sin(a) * 18); g.lineTo(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); g.stroke(); } }
  return new THREE.CanvasTexture(c);
}
function fadeUp() { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'), d = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const k = (y / 63) ** 1.6 * (0.62 + 0.38 * Math.sin(x * 0.59) * Math.sin(x * 1.37 + 1)), o = (y * 64 + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = 255; d.data[o + 3] = 255 * k; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; }

export class View {
  constructor(canvas, level) {
    this.level = level; this.q = LEVEL[level]; const low = (this.low = level !== 'high');
    X.setSimple(this.q.simple); M.setup(low);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.maxRatio = this.q.ratio;
    this.ratio = Math.min(devicePixelRatio || 1, this.maxRatio);
    this.maxSharp = this.ratio; this.r.setPixelRatio(this.ratio);
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.3;
    this.r.shadowMap.enabled = !!this.q.shadow;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.post = this.q.glow ? new Post(this.r, { steps: this.q.glow }) : null;
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.1, 420);
    this.dot = softDot(); this.circle = runeCircle(); this.fadeUp = fadeUp(); this.splat = splat(); this.film = null;
    this.good = 0;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas); // iPhones report the new size late when turned
  }
  resize() {
    const w = Math.max(1, this.r.domElement.clientWidth), h = Math.max(1, this.r.domElement.clientHeight);
    this.r.setSize(w, h, false); this.post?.resize(w * this.maxSharp, h * this.maxSharp);
    this.cam.aspect = w / h;
    this.fov = this.cam.fov = w < h ? 76 : 62;
    this.cam.updateProjectionMatrix();
  }
  draw(s = this.scene) {
    const sh = this.r.shadowMap; sh.autoUpdate = false; if ((this.odd = !this.odd)) sh.needsUpdate = true; // shadows move every second frame
    if (this.post) this.post.render(s, this.cam, { time: this.clock || 0, evil: this.gloom || 0, fear: this.fear || 0 }); else this.r.render(s, this.cam);
    for (const p of this.r.info.programs) if (!p.kept) { p.kept = true; p.usedTimes++; } // else a spell's shader is thrown away with it and built again next time, which stutters
  }
  // The graphics card prepares its drawing programs side by side, and the page stays alive meanwhile. Asked for one at a time they took ten seconds
  async ready(tell, from = 0, to = 0) {
    const all = [...this.r.info.programs], end = performance.now() + 25000; let left = all.length;
    while ((left = all.filter((p) => !p.isReady()).length) && performance.now() < end) { await new Promise((r) => setTimeout(r, 40)); if (await tell?.(from + (to - from) * (1 - left / all.length), true)) return false; }
    return true;
  }
  /** The slow first part of loading, done while the players are still in the lobby */
  prepare() {
    if (this.env || this.q.simple) return this.skyReady; const p = new THREE.PMREMGenerator(this.r), t = new THREE.Scene(); t.add(X.sky());
    return (this.skyReady ||= (async () => {
      if (p._setSize && p._allocateTargets) { p._setSize(256); const to = p._allocateTargets(), old = this.r.getRenderTarget(); this.r.setRenderTarget(to); for (const m of [p._ggxMaterial, p._blurMaterial]) if (m) this.r.compile(new THREE.Mesh(new THREE.BufferGeometry(), m), this.cam); this.r.compile(t, this.cam); this.r.setRenderTarget(old); await this.ready(); to.dispose(); }
      if (!this.env) this.env = p.fromScene(t, 0.02, 0.1, 500).texture; p.dispose();
    })());
  }
  // Draws one of everything once while the match loads, so nothing has to be prepared in the middle of a fight
  async warm(tell) {
    const g = new THREE.Group(), s = this.scene, box = new THREE.PlaneGeometry(0.1, 0.1), B = (o) => new THREE.Mesh(box, new THREE.MeshBasicMaterial(o)), add = THREE.AdditiveBlending, D = THREE.DoubleSide;
    for (const k of ['z', 'c', 's', 'b']) g.add(this.spawn(k).root);
    g.add(M.witch().root, M.runeStone(), M.trace(this.circle), M.darkCrystal(), this.tag('.', '#fff'));
    for (const map of [undefined, this.dot]) for (const side of [THREE.FrontSide, D]) for (const fog of [true, false]) g.add(B({ map, side, fog, transparent: true }));
    g.add(B({}), B({ side: D }), new THREE.Mesh(box, new THREE.MeshStandardMaterial({ flatShading: true })), new THREE.Mesh(box, new THREE.MeshStandardMaterial({})));
    const bare = new THREE.BufferGeometry(); bare.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], 3)); for (const fog of [true, false]) g.add(new THREE.Mesh(bare, new THREE.MeshBasicMaterial({ fog, side: D, transparent: true, blending: add })));
    g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, blending: add })), new THREE.Line(box, new THREE.LineBasicMaterial({ transparent: true })));
    { const had = {}, faint = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }); // the see-through copies of every kind of body part: ghosts, the hidden Assassin, the trail of a dash
      for (const r of [...this.heroes.map((h) => h.body), ...g.children.slice(0, 4)]) r.traverse((o) => { if (!o.isMesh) return; for (const recv of [true, false]) { const k = (o.geometry.morphAttributes.position?.length || 0) + '|' + !!o.isSkinnedMesh + recv + !!o.geometry.morphAttributes.normal; if (had[k]) continue; const c = (had[k] = o.clone(false)); c.material = faint; c.receiveShadow = recv; c.visible = true; } }); g.add(...Object.values(had)); }
    this.hagReady = M.witch(); const kinds = {}, clear = (o) => (kinds[(o.geometry.morphAttributes.position?.length || 0) + (o.isSkinnedMesh ? 's' : '') + o.receiveShadow] ||= X.seeThrough(X.solidMaterial(), 3, 5.4)); // one for each kind of shape, or each would be set up again every frame
    this.portalBones = M.knit(this.portal.root, 'portal', 14, 3); for (const r of [this.hagReady.root, this.portal.root]) r.traverse((o) => { if (o.material?.vertexColors && !o.material.transparent) o.material = clear(o); }); for (const k in kinds) this.trash.push({ geometry: { dispose() {} }, material: kinds[k] }); // both fade out right in front of the camera g.add(this.hagReady.root);
    { const h = this.hagReady; h.rags = this.rags(); h.bats = Array.from({ length: this.low ? 5 : 9 }, bat); h.shadow = this.onGround(new THREE.RingGeometry(0.86, 1, 40), { color: 0xb45cff });
      h.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xff3ce0, transparent: true, depthWrite: false, blending: add })); h.glow.position.set(0, 0.17, -0.19); h.head.add(h.glow); h.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, transparent: true, depthWrite: false, blending: add, fog: false })); h.halo.position.y = 1.35; h.root.add(h.halo); h.scythe = scythe(); h.root.add(h.scythe); h.danger = this.onGround(new THREE.RingGeometry(0.95, 1, 64), { color: 0xff1a0a }); h.mark = this.onGround(new THREE.RingGeometry(0.78, 1, 40), { color: 0xff5ce6 }); h.lock = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xffffff, transparent: true, depthTest: false, depthWrite: false, fog: false })); g.add(h.root, h.rags, h.shadow, h.danger, h.mark, h.lock, ...h.bats); }
    this.storm.visible = this.gateSeal.visible = true; g.traverse((o) => { o.frustumCulled = false; }); g.position.set(0, 2, -6); s.add(g);
    this.cam.position.set(0, 3, 0); this.cam.lookAt(0, 2, -6); this.cam.updateMatrixWorld(); this.aimMoon({ x: 0, y: 0, z: -6 });
    this.r.setRenderTarget(this.post ? this.post.main : null); this.r.compile(s, this.cam); this.post?.compile(); this.r.setRenderTarget(null);
    if (!await this.ready(tell, 0.72, 0.92)) return false; this.draw(s);
    this.storm.visible = this.gateSeal.visible = false; s.remove(g); { const h = this.hagReady; g.remove(h.root, h.rags, h.shadow, h.danger, h.mark, h.lock, ...h.bats); }
    return true;
  }
  floor(x, z) { return height(x, z) + (this.sunk > 0.5 ? 0 : steps(x, z)); }
  /** Starts one of the short films in scenes.js */
  startFilm(kind, o) { this.film?.end?.(); this.film = new Film(this, kind, o); return this.film; }
  endFilm() { if (!this.film) return; this.film.end?.(); this.film = null; this.resize(); }
  lights(s) {
    this.hemi = new THREE.HemisphereLight(0x8fa6d8, 0x3d475f, SKYLIGHT);
    this.moon = new THREE.DirectionalLight(0xb9ccff, MOONLIGHT);
    if (this.q.shadow) {
      const c = this.q.reach;
      this.moon.castShadow = true;
      this.moon.shadow.mapSize.set(this.q.shadow, this.q.shadow);
      Object.assign(this.moon.shadow.camera, { left: -c, right: c, top: c, bottom: -c, near: 1, far: 120 });
      this.moon.shadow.bias = -0.0008; this.moon.shadow.normalBias = 0.04; this.moon.shadow.radius = 2.5;
    }
    this.pool = Array.from({ length: this.q.lamps }, () => new THREE.PointLight(0xff9d45, 0, 21, 1.5));
    this.mine = new THREE.PointLight(0xffd0a0, 5, 13, 1.4);
    this.flash = new THREE.PointLight(0xff8a3c, 0, 26, 1.2);
    this.boom = 0; // every light costs time on every pixel, so one serves both the portal and explosions
    s.add(this.hemi, this.moon, this.moon.target, this.mine, this.flash, ...this.pool);
  }
  surround(s) { // the night sky, blurred, is what metal and water reflect
    if (this.q.simple) return;
    if (!this.env) { const p = new THREE.PMREMGenerator(this.r), t = new THREE.Scene(); t.add(X.sky()); this.env = p.fromScene(t, 0.02, 0.1, 500).texture; p.dispose(); }
    s.environment = this.env; s.environmentIntensity = 1.6;
  }
  async build(world, players, you, tell = () => {}) { // in pieces, so the loading screen keeps moving. tell() answers true when nobody is waiting for this any more
    this.clear(); this.film = null; this.calm = (this.clock || 0) + 5; this.bolt = 0; this.gloom = 0; this.dying = []; this.resize();
    const s = (this.scene = new THREE.Scene());
    this.world = world; this.you = you;
    s.fog = new THREE.FogExp2(NIGHT, FOG);
    await this.prepare(); if (await tell(0.12) || this.scene !== s) return false;
    this.dome = X.sky(); s.add(this.dome); this.surround(s); this.lights(s);

    if (await tell(0.15)) return false;
    // Ground, with worn paths out to each shrine
    const n = this.low ? 110 : 190, g = new THREE.PlaneGeometry(270, 270, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, c = new THREE.Color();
    const path = (x, z) => { // 1 in the middle of a path, 0 away from it
      let d = Infinity;
      for (const h of world.shrines) {
        const u = Math.min(1, Math.max(0, (x * h.x + z * h.z) / (h.x * h.x + h.z * h.z)));
        d = Math.min(d, Math.hypot(x - h.x * u + Math.sin(z * 0.16) * 1.6, z - h.z * u + Math.sin(x * 0.16) * 1.6), Math.hypot(x - h.x, z - h.z) - 1.6);
      }
      return Math.min(1, Math.max(0, 1 - (d - 0.7) / 2.3));
    };
    const worn = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, height(x, z)); worn[i] = path(x, z); }
    g.setAttribute('path', new THREE.BufferAttribute(worn, 1)); g.computeVertexNormals();
    const ground = new THREE.Mesh(g, X.groundMaterial()); ground.receiveShadow = true; ground.renderOrder = 1; // after what stands on it
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), X.seaMaterial());
    this.sea.position.y = 0.2;
    s.add(ground, this.sea);
    this.trash = [ground, this.sea];
    this.grass = null;
    if (this.q.grass) { const map = X.groundMap(path); this.grass = X.grass(this.q.grass, this.q.meadow, map); s.add(this.grass); this.trash.push(this.grass, { geometry: map }); }

    if (await tell(0.35)) return false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const place = (geo, mat, list, sink = 0, split = false) => {
      if (split) { // one mesh per part of the island, so whatever is out of sight is not drawn
        const cells = new Map(); for (const o of list) { const k = Math.floor((o.x + 105) / 53) * 9 + Math.floor((o.z + 105) / 53); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
        for (const l of cells.values()) place(geo, mat, l, sink);
        this.trash.push({ geometry: geo }); return null;
      }
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((o, i) => im.setMatrixAt(i, m4.compose(v.set(o.x, height(o.x, o.z) - sink, o.z), q.setFromAxisAngle(up, o.yaw || 0), sc.setScalar(o.s || 1))));
      im.castShadow = im.receiveShadow = true;
      s.add(im);
      return im;
    };
    const scenery = X.seeThrough(X.solidMaterial({}, true)); this.trash.push({ geometry: { dispose() {} }, material: scenery });
    for (const k in M.PROPS) if (k !== 'lantern') place(M.PROPS[k](), scenery, world.props.filter((o) => o.kind === k), 0.1, true);
    const posts = world.lanterns.map((l) => ({ ...l, yaw: Math.atan2(l.z, -l.x) }));
    place(M.PROPS.lantern(), scenery, posts);
    this.glass = X.seeThrough(new THREE.MeshBasicMaterial({ color: 0xffc56b }), 4.2, 5.0);
    place(M.lanternGlass(), this.glass, posts).castShadow = false;
    this.lamps = posts.map((l) => new THREE.Vector3(l.x + Math.cos(l.yaw) * 0.72, height(l.x, l.z) + 2.6, l.z - Math.sin(l.yaw) * 0.72));
    this.halos = this.lamps.map((o) => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xffa54a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); h.position.copy(o); h.scale.setScalar(3.4); s.add(h); return h; });

    this.shrines = world.shrines.map((o) => { const h = M.shrine(); h.root.position.set(o.x, height(o.x, o.z), o.z); h.root.rotation.y = o.yaw; s.add(h.root); return h; });
    this.portal = M.portal(); this.portal.root.position.y = height(0, 0); s.add(this.portal.root);

    this.heroes = []; for (const [i, pl] of players.entries()) { if (await tell(0.45 + i * 0.07)) return false; this.heroes.push(this.addHero(pl, i !== you)); }
    this.enemies = new Map(); this.looseMesh = new Map(); this.shots = new Map(); this.taken = new Set(); this.flying = new Map(); this.traces = new Map(); this.crystals = []; this.hag = this.beacon = null;
    this.effects = [];
    this.bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62), new THREE.MeshBasicMaterial({ color: 0xffffff }), BITS);
    this.bits.frustumCulled = false;
    this.bitList = [];
    for (let i = 0; i < BITS; i++) { this.bits.setMatrixAt(i, m4.makeScale(0, 0, 0)); this.bits.setColorAt(i, c.set(0xffffff)); }
    s.add(this.bits);
    // Low mist, slowly sliding over the ground
    this.mist = Array.from({ length: this.q.mist }, (_, i) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0x8b9cc0, transparent: true, opacity: 0.085, depthWrite: false })); o.scale.set(15 + (i % 4) * 4, 3.2 + (i % 3), 1); o.at = [(i * 37.7) % 70, (i * 23.3) % 70]; s.add(o); return o; });
    this.snow = X.snowfall(this.q.flakes); s.add(this.snow); this.trash.push(this.snow);
    // Footprints: the newest replaces the oldest
    this.prints = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a3650, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -60 }), PRINTS);
    this.prints.frustumCulled = false; this.printN = 0; for (let i = 0; i < PRINTS; i++) this.prints.setMatrixAt(i, m4.makeScale(0, 0, 0));
    s.add(this.prints); this.trash.push(this.prints);
    // Blood on the snow: the same way
    this.stains = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.splat, color: 0xffffff, roughness: 0.32, transparent: true, opacity: 0.92, alphaTest: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -80 }), STAINS);
    this.stains.receiveShadow = true; this.stains.frustumCulled = false; this.stainN = 0; for (let i = 0; i < STAINS; i++) { this.stains.setMatrixAt(i, m4.makeScale(0, 0, 0)); this.stains.setColorAt(i, new THREE.Color(BLOOD.hero.stain)); }
    this.stainAge = new Float32Array(STAINS).fill(99); this.stainFade = new THREE.InstancedBufferAttribute(new Float32Array(STAINS), 1); this.stainFade.setUsage(THREE.DynamicDrawUsage); this.stains.geometry.setAttribute('fade', this.stainFade);
    this.stains.material.onBeforeCompile = (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade;'); };
    this.stains.material.customProgramCacheKey = () => 'stain'; s.add(this.stains); this.trash.push(this.stains);
    // A soft patch of shade under everyone, for when real shadows are off
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.dot, color: 0x070b18, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -80 }), 48);
    this.shade.frustumCulled = false; s.add(this.shade); this.trash.push(this.shade);
    // Curse motes drifting over the island
    const mp = []; for (let i = 0; i < (this.low ? 50 : 110); i++) mp.push((Math.random() - 0.5) * 70, Math.random() * 9, (Math.random() - 0.5) * 70);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: this.dot, color: 0xb98bff, size: 0.16, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.motes);
    this.storm = X.storm(); this.storm.visible = false; s.add(this.storm); this.trash.push(this.storm);
    // What the witch shuts the portal with: a turning sign and black thorns across the gate
    this.gateSeal = new THREE.Group(); this.gateSeal.visible = false; this.gateSeal.position.y = height(0, 0) + 4.4;
    for (const z of [0.35, -0.35]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 7.6), new THREE.MeshBasicMaterial({ map: this.circle, color: 0xff2fd0, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); o.position.z = z; this.gateSeal.add(o); }
    for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2, o = new THREE.Mesh(new THREE.ConeGeometry(0.24, 8.4, 6), new THREE.MeshStandardMaterial({ color: 0x1a0626, roughness: 0.5, emissive: 0x3c0a5e })); o.rotation.z = a; o.position.set(Math.sin(a) * 0.6, Math.cos(a) * -0.6, (i % 3 - 1) * 0.3); this.gateSeal.add(o); }
    s.add(this.gateSeal); if (await tell(0.72)) return false; if (!await this.warm(tell) || await tell(0.92)) return false;
    this.cam.position.set(9, 4.2, 11); this.cam.lookAt(0, 2.6, 0); this.cam.updateMatrixWorld(); this.calibrate(); return true;
  }
  clear() {
    if (!this.scene) return;
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); o.skeleton?.dispose(); });
    for (const o of this.trash || []) { o.geometry.dispose(); o.material?.dispose(); }
    this.scene = null;
  }
  tag(name, color) {
    const c = document.createElement('canvas'); c.width = 320; c.height = 64;
    const g = c.getContext('2d');
    g.font = '700 34px "Trebuchet MS", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = 'rgba(8,10,26,.85)'; g.strokeText(name, 160, 32); g.fillStyle = color; g.fillText(name, 160, 32);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
    o.scale.set(2.9, 0.58, 1); o.position.y = 2.95;
    return o;
  }
  addHero(p, tagged) {
    const h = M.hero(p.cls); h.bones = M.knit(h.body, p.cls, 2.8, 1.1);
    h.cls = p.cls; h.slide = { x: 0, z: 0 }; h.swings = 0;
    if (p.cls === 'archer') { h.nock = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.86), new THREE.MeshBasicMaterial({ color: 0xe8dcc0 })); h.nock.visible = false; h.body.add(h.nock); }
    if (tagged) { h.tag = this.tag(p.name, M.HERO_COLOR[p.cls]); h.root.add(h.tag);
      const strip = (color, z) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ color, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); o.renderOrder = z; o.visible = false; h.root.add(o); return o; };
      h.life = [strip(0x05060f, 7), strip(0x39d67c, 8)]; } // health over their head, in the boss fights
    h.rune = M.runeStone(); h.rune.scale.setScalar(0.85); h.rune.position.set(0, 0.34, 0.42); h.rune.visible = false; h.chest.add(h.rune);
    h.dome = new THREE.Mesh(new THREE.SphereGeometry(HEROES.knight.special.cover, 20, 8, Math.PI, Math.PI, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6fb4ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    h.dome.visible = false; h.root.add(h.dome);
    this.scene.add(h.root);
    return h;
  }

  // ---- Short effects ------------------------------------------------------------------------------
  burst(x, y, z, color, n = 10, speed = 5, size = 0.16) {
    for (let i = 0; i < (this.low ? n * 0.6 : n); i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      this.bitList.push({ x, y, z, vx: Math.cos(a) * speed * u, vy: speed * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * speed * u, life: 0.5 + Math.random() * 0.4, size: size * (0.6 + Math.random()), color });
    }
    this.trim();
  }
  trim() { const max = this.low ? 260 : BITS; if (this.bitList.length > max) this.bitList.splice(0, this.bitList.length - max); }
  // Blood flies on from the blow, and stains the snow where it comes down. fx, fz: where the blow came from
  blood(kind, x, y, z, fx, fz, n = 14, force = 1) {
    const l = Math.hypot(x - fx, z - fz), dx = l > 0.05 ? (x - fx) / l : 0, dz = l > 0.05 ? (z - fz) / l : 0; if (this.low) n = Math.ceil(n * 0.6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.3, side = Math.random() * 1.9 * force, on = (1 + Math.random() * 5.2) * force;
      this.bitList.push({ x: x + Math.cos(a) * 0.15, y: y + (Math.random() - 0.5) * 0.5, z: z + Math.sin(a) * 0.15, vx: dx * on + Math.cos(a) * side, vy: (0.8 + Math.random() * 3.6) * force, vz: dz * on + Math.sin(a) * side, life: 1.5, size: 0.08 + Math.random() * Math.random() * 0.2, color: kind.drops[i % 3], kind, wet: i % 4 === 0 ? 1 : 2 });
    }
    for (let i = 0; i < 2; i++) { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: kind.mist, transparent: true, depthWrite: false })); this.add(o, 0.26, (k) => { o.position.set(x + dx * k * (0.6 + i) * force, y + 0.1 - k * 0.3, z + dz * k * (0.6 + i) * force); o.scale.setScalar((0.7 + k * 1.7) * force); o.material.opacity = 0.6 * (1 - k); }, true); } // a mist
    this.stain(kind, x + dx * (0.5 + Math.random()), z + dz * (0.5 + Math.random()), (0.3 + Math.random() * 0.3) * Math.min(1.7, force)); this.trim();
  }
  stain(kind, x, z, r) {
    const e = 0.3, y = this.floor(x, z), m = this.stainM || (this.stainM = { c: new THREE.Color(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(), p: new THREE.Vector3(), s: new THREE.Vector3() });
    if (Math.hypot(x, z) < 9) m.n.set(0, 1, 0); else m.n.set(height(x - e, z) - height(x + e, z), e * 2, height(x, z - e) - height(x, z + e)).normalize();
    m.q.setFromUnitVectors(m.up, m.n).multiply(m.r.setFromAxisAngle(m.up, Math.random() * 6.3));
    this.stainAge[this.stainN % STAINS] = 0; this.stains.setColorAt(this.stainN % STAINS, m.c.set(kind.stain)); this.stains.instanceColor.needsUpdate = true;
    this.stains.setMatrixAt(this.stainN++ % STAINS, m.m.compose(m.p.set(x, y + 0.055, z), m.q, m.s.set(r, 1, r * (0.7 + Math.random() * 0.6)))); this.stains.instanceMatrix.needsUpdate = true;
  }
  rise1(x, y, z, color, up = 2.4) { this.bitList.push({ x, y, z, vx: (Math.random() - 0.5) * 0.8, vy: up * (0.6 + Math.random() * 0.8), vz: (Math.random() - 0.5) * 0.8, g: -1, life: 0.8 + Math.random() * 0.6, size: 0.07 + Math.random() * 0.08, color }); this.trim(); }
  drawIn(x, y, z, tx, ty, tz, color) { const T = 0.55; this.bitList.push({ x, y, z, vx: (tx - x) / T, vy: (ty - y) / T, vz: (tz - z) / T, g: 0, life: T, size: 0.16, color }); this.trim(); }
  fountain(x, y, z, color) { for (let i = 0; i < (this.low ? 14 : 24); i++) { const a = Math.random() * 6.3, u = 1.2 + Math.random() * 2.6; this.bitList.push({ x, y, z, vx: Math.cos(a) * u, vy: 2 + Math.random() * 3.4, vz: Math.sin(a) * u, g: 5, life: 1 + Math.random() * 0.7, size: 0.07 + Math.random() * 0.06, color: i % 3 ? color : 0xffffff }); } this.trim(); }
  puff(x, z, size = 1) { // kicked-up snow
    for (let i = 0; i < 4; i++) { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xc4d0e4, transparent: true, depthWrite: false })), a = i * 1.6 + x; this.add(o, 0.7 + i * 0.08, (k) => { o.position.set(x + Math.cos(a) * k * size, this.floor(x, z) + 0.25 + k * 0.6 * size, z + Math.sin(a) * k * size); o.scale.setScalar(size * (0.7 + k * 1.8)); o.material.opacity = 0.34 * (1 - k); }, true); }
  }
  onGround(geo, more) { // a flat shape that lies on the snow and follows its bumps; solid colour, because glow turns white on snow
    const o = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...more })); o.frustumCulled = false; return o;
  }
  lay(o, x, z, r, turn = 0, lift = 0.09) {
    const p = o.geometry.attributes.position, y = this.floor(x, z), c = Math.cos(turn) * r, s = Math.sin(turn) * r;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i); p.setY(i, this.floor(x + a * c + b * s, z - a * s + b * c) - y + lift); }
    p.needsUpdate = true; o.position.set(x, y, z); o.scale.set(r, 1, r); o.rotation.y = turn;
  }
  sign(x, z, r, color, len, grow = 0.25) { // a spell circle on the ground
    const o = this.onGround(new THREE.PlaneGeometry(2, 2, 14, 14), { map: this.circle, color });
    this.add(o, len, (k) => { this.lay(o, x, z, r * Math.min(1, 0.3 + k / grow), k * 2.2); o.material.opacity = Math.min(1, k * 8) * Math.min(1, (1 - k) * 3); }); return o;
  }
  pillar(x, z, r, tall, color, len) {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.8, 1, 24, 1, true), new THREE.MeshBasicMaterial({ map: this.fadeUp, color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
    this.add(o, len, (k) => { const h = tall * Math.min(1, k * 5 + 0.15); o.scale.set(r * (0.65 + k * 0.5), h, r * (0.65 + k * 0.5)); o.position.set(x, this.floor(x, z) + h / 2, z); o.rotation.y = k * 3; o.material.opacity = 0.7 * (1 - k) ** 1.4; });
  }
  mark(x, z, r, len) { // where a blow is about to land: the disc fills until it does
    const edge = this.onGround(new THREE.RingGeometry(0.93, 1, 48), { color: 0xff1a0a }), fill = this.onGround(new THREE.RingGeometry(0.01, 1, 36, 5), { color: 0xf01808 });
    this.lay(edge, x, z, r, 0, 0.12); this.add(edge, len, (k) => { edge.material.opacity = Math.min(1, k * 8); });
    this.add(fill, len, (k) => { this.lay(fill, x, z, r * Math.max(0.05, k), 0, 0.11); fill.material.opacity = 0.3 + k * 0.35; });
  }
  after(h, color) { // a fading copy, left behind by a dash
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), o = new THREE.Group(), b = copyFigure(h.body); let bones;
    b.traverse((c) => { if (c.isMesh) { bones ||= c.skeleton; c.material = m; c.castShadow = c.receiveShadow = false; } }); o.position.copy(h.root.position); o.rotation.copy(h.root.rotation); o.add(b);
    this.add(o, 0.38, (k) => { m.opacity = (1 - k) * 0.42; }, () => { m.dispose(); bones?.dispose(); });
  }
  skin(h, kind) { // solid, ghost, or a shade while hidden
    if (h.skinned === kind) return; h.skinned = kind;
    const mat = kind === 'solid' ? null : new THREE.MeshBasicMaterial(kind === 'ghost' ? { color: 0x9fd8ff, transparent: true, opacity: 0.28, depthWrite: false } : { color: 0x59606e, transparent: true, opacity: 0.36, depthWrite: false });
    h.body.traverse((m) => { if (!m.isMesh) return; m.userData.own ||= m.material; m.userData.cast ??= m.castShadow; m.material = mat || m.userData.own; m.castShadow = !mat && m.userData.cast; });
  }
  ring(x, z, radius, color, len = 0.5) {
    const o = this.onGround(new THREE.RingGeometry(0.8, 1, 44, 2), { color });
    this.add(o, len, (k) => { this.lay(o, x, z, 0.2 + radius * Math.sqrt(k), 0, 0.14); o.material.opacity = (1 - k) * 0.85; });
  }
  slash(i, yaw, reach, color, way = 1, tilt = 0) {
    const h = this.heroes[i], o = new THREE.Mesh(new THREE.RingGeometry(reach * 0.62, reach, 26, 1, Math.PI * 0.12, Math.PI * 0.76).rotateX(-Math.PI / 2).rotateZ(tilt), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    o.position.copy(h.root.position); o.position.y += 1.15; o.rotation.y = yaw;
    const n = o.geometry.index.count; this.add(o, 0.26, (k) => { o.material.opacity = (1 - k) * 0.65; o.rotation.y = yaw; const a = Math.min(1, k * 2.4), b = Math.max(0, k * 1.9 - 0.7), lo = Math.floor(((way > 0 ? 1 - a : b) * n) / 6) * 6, hi = Math.ceil(((way > 0 ? 1 - b : a) * n) / 6) * 6; o.geometry.setDrawRange(lo, Math.max(0, hi - lo)); }); // the edge sweeps with the blade
  }
  add(o, len, f, end) { this.scene.add(o); this.effects.push({ o, t: 0, len, f, end }); f(0); } // end: how to clean up, or true for a sprite
  blast(x, z, r) {
    const y = height(x, z);
    this.ring(x, z, r, 0xffa24a, 0.55); this.sign(x, z, r, 0xff8a3c, 0.9); this.pillar(x, z, r * 0.62, 7.5, 0xff7a24, 0.65); this.pillar(x, z, r * 0.34, 9.5, 0xffd98a, 0.5);
    for (let i = 0; i < 10; i++) this.rise1(x + (Math.random() - 0.5) * r, y + 0.4, z + (Math.random() - 0.5) * r, 0xffb04a, 4);
    this.burst(x, y + 0.6, z, 0xff8a2c, 26, 10, 0.28); this.burst(x, y + 0.4, z, 0xffe08a, 12, 7, 0.2);
    this.boom = 60; this.flash.position.set(x, y + 2.5, z);
  }
  shot(id, kind, x, z, vx, vz, left) {
    const yaw = Math.atan2(-vx, -vz), orb = kind === 'bolt' || kind === 'spark', o = orb
      ? new THREE.Mesh(new THREE.OctahedronGeometry(kind === 'spark' ? 0.18 : 0.24), new THREE.MeshBasicMaterial({ color: kind === 'spark' ? 0xfff2c4 : 0xcbb2ff }))
      : new THREE.Mesh(new THREE.BoxGeometry(kind === 'pierce' ? 0.14 : 0.07, kind === 'pierce' ? 0.14 : 0.07, kind === 'pierce' ? 2.4 : 1.1), new THREE.MeshBasicMaterial({ color: kind === 'pierce' ? 0x9dffb8 : 0xfff0c9 }));
    o.rotation.y = yaw;
    if (kind !== 'arrow') { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: kind === 'bolt' ? 0x8a5cff : kind === 'spark' ? 0xffc64a : 0x4dff8a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(1.8); o.add(h); }
    this.scene.add(o);
    this.shots.set(id, { o, x, z, vx, vz, left, trail: kind === 'pierce' ? 0x7dffa8 : kind === 'bolt' ? 0xa884ff : kind === 'spark' ? 0xffd97a : 0 });
  }
  shotEnd(id, x, z) {
    const s = this.shots.get(id); if (!s) return;
    this.burst(x, height(x, z) + 1.3, z, 0xe6dcff, 5, 3, 0.1);
    this.scene.remove(s.o); this.shots.delete(id);
  }
  attack(i, yaw, blow) {
    const h = this.heroes[i], a = HEROES[h.cls].attack; h.face = yaw; h.faceT = 0.38; h.aimT = 1.3; h.sinceShot = 0;
    const n = (h.swings = h.lastSwing > this.clock - 1.4 ? h.swings + 1 : 0); h.lastSwing = this.clock;
    const set = { knight: 3, warrior: 2, wizard: 2, healer: 2, assassin: 3, brute: 3 }[h.cls], k = blow ?? n % set; if (set) R.play(h, (h.cls === 'healer' ? 'wizard' : h.cls) + (k + 1));
    if (a.type !== 'melee') return;
    if (h.cls === 'brute') return this.fist(h, yaw, a, k);
    const c = { warrior: 0xffb08a, knight: 0xbfe0ff, assassin: 0xe8ecf6 }[h.cls];
    setTimeout(() => this.scene && this.slash(i, yaw, a.reach, c, k === 1 ? -1 : 1, h.cls === 'warrior' ? (k ? 0.12 : 1.1) : h.cls === 'assassin' ? (k === 2 ? 1.0 : k ? -0.4 : 0.4) : k === 2 ? 0.9 : k ? 0.22 : -0.22), h.cls === 'warrior' ? 110 : 60);
  }
  // ---- Special moves: the wind-up, then the thing itself ----
  cast(i, yaw) {
    const h = this.heroes[i], p = h.root.position, c = { wizard: 0xff8a3c, healer: 0xffd97a, archer: 0x7dffa8, warrior: 0xff7a4a, knight: 0x6fb4ff, assassin: 0x9aa4b8, brute: 0xffa648 }[h.cls], wind = HEROES[h.cls].special.wind;
    R.play(h, 'cast_' + h.cls); h.face = yaw; h.faceT = wind + 0.5; h.aimT = 1.3 + wind;
    if (h.cls === 'wizard' || h.cls === 'healer') this.sign(p.x, p.z, h.cls === 'healer' ? 2.2 : 1.7, c, 1.2);
    if (h.cls === 'assassin') this.puff(p.x, p.z, 1.1);
    for (let k = 0; k < 14 && !['knight', 'assassin', 'brute'].includes(h.cls); k++) { const a = Math.random() * 6.3, d = 1.2 + Math.random() * 1.2; setTimeout(() => this.scene && this.drawIn(p.x + Math.cos(a) * d, p.y + 0.3 + Math.random() * 2, p.z + Math.sin(a) * d, p.x, p.y + (h.cls === 'archer' ? 1.5 : 2.6), p.z, c), k * wind * 40); }
  }
  loose(i, yaw) { const h = this.heroes[i]; h.face = yaw; h.faceT = 0.45; h.sinceShot = 0; const p = h.root.position; this.ring(p.x, p.z, 2.6, 0x7dffa8, 0.35); this.burst(p.x - Math.sin(yaw), p.y + 1.5, p.z - Math.cos(yaw), 0x9dffb8, 12, 5, 0.12); }
  spin(i) {
    const h = this.heroes[i], p = h.root.position, r = HEROES.warrior.special.radius; R.play(h, 'spin'); h.aimT = 0; h.trail = 0.55;
    this.ring(p.x, p.z, r, 0xff7a4a, 0.5);
    for (let k = 0; k < 3; k++) { const o = new THREE.Mesh(new THREE.RingGeometry(r * (0.5 + k * 0.13), r * (0.62 + k * 0.13), 30, 1, 0, Math.PI * 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: [0xffd08a, 0xff8a4a, 0xff4a2a][k], transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); this.add(o, 0.58, (t) => { o.position.set(p.x, p.y + 1.0 + k * 0.16 + Math.sin(t * 3.14) * 0.3, p.z); o.rotation.set(0.1 * k, t * 12.6 + k * 1.9, 0.1); o.material.opacity = Math.sin(Math.min(1, t * 1.2) * Math.PI) * 0.55; }); }
    setTimeout(() => { if (!this.scene) return; this.ring(p.x, p.z, r * 0.8, 0xffc08a, 0.4); this.burst(p.x, p.y + 0.2, p.z, 0xdfe9ff, 20, 7, 0.2); this.puff(p.x, p.z, 1.8); }, 540);
  }
  heal(i, r) {
    const p = this.heroes[i].root.position; this.sign(p.x, p.z, r, 0xffd97a, 1.5, 0.3); this.ring(p.x, p.z, r, 0xffe6a0, 0.8); this.pillar(p.x, p.z, 1.5, 7, 0xffe2a0, 1.1);
    for (let k = 0; k < (this.low ? 26 : 46); k++) { const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * r; this.rise1(p.x + Math.cos(a) * d, p.y + 0.2, p.z + Math.sin(a) * d, k % 3 ? 0xffe08a : 0xffffff, 2.6); }
    this.boom = 12; this.flash.position.set(p.x, p.y + 3, p.z);
  }
  dash(i, yaw, len) {
    const h = this.heroes[i], p = h.root.position; R.play(h, 'dash'); h.face = yaw; h.faceT = 0.6; h.ghosts = 0.24; this.puff(p.x, p.z, 1.3); this.burst(p.x, p.y + 1, p.z, 0x2a2d38, 16, 5, 0.2);
    const o = new THREE.Mesh(new THREE.PlaneGeometry(0.5, len).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.dot, color: 0xdfe6ff, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); o.position.set(p.x - Math.sin(yaw) * len * 0.5, p.y + 1, p.z - Math.cos(yaw) * len * 0.5); o.rotation.y = yaw; this.add(o, 0.35, (k) => { o.material.opacity = 1 - k; o.scale.x = 1.6 - k; });
    setTimeout(() => { if (!this.scene) return; this.slash(i, yaw, 3, 0xffffff, 1, 0.7); this.slash(i, yaw, 3, 0xffffff, -1, -0.7); }, 300);
  }
  // ---- The Brute: stone fists, and whatever is in them ----
  fist(h, yaw, a, k) {
    setTimeout(() => {
      if (!this.scene) return; const p = h.root.position, smash = k === 2, d = smash ? a.smash.ahead : 1.9, x = p.x - Math.sin(yaw) * d, z = p.z - Math.cos(yaw) * d;
      if (smash) { this.ring(x, z, a.smash.radius, 0xffc08a, 0.45); this.burst(x, this.floor(x, z) + 0.2, z, 0xdfe9ff, 22, 7, 0.22); this.puff(x, z, 2); this.onPound?.(x, z, 0.5); return; }
      const o = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.72, 24), new THREE.MeshBasicMaterial({ color: 0xffd2a0, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); o.position.set(x, p.y + 1.75, z); o.rotation.y = yaw; // the air gives way in front of the fist
      this.add(o, 0.24, (t) => { o.scale.setScalar(0.35 + t * 1.5); o.material.opacity = (1 - t) * 0.7; }); this.burst(x, p.y + 1.7, z, 0xffe0b0, 6, 5, 0.1);
    }, k === 2 ? 210 : 170);
  }
  grab(i, id) { // the monster's own model goes into the hands; with none, a lump of ice comes out of the ground
    const h = this.heroes[i], p = h.root.position, yaw = h.face ?? h.yaw ?? 0; this.unload(h); let o = this.enemies.get(id);
    if (id) { this.taken.add(id); this.enemies.delete(id); if (!o) return; }
    else { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), new THREE.MeshStandardMaterial({ color: 0x9cc8e4, roughness: 0.25, flatShading: true })); m.castShadow = true; o = { root: new THREE.Group(), ice: m }; o.root.add(m); const x = p.x - Math.sin(yaw) * 1.5, z = p.z - Math.cos(yaw) * 1.5; o.root.position.set(x, this.floor(x, z) - 0.7, z); this.scene.add(o.root); }
    h.load = { o, id, t: 0, from: o.root.position.clone(), turn: o.root.quaternion.clone(), dug: !!id };
  }
  unload(h) { const l = h.load; if (l) { this.scene.remove(l.o.root); l.o.bones?.dispose(); h.load = null; } return l; }
  letGo(i) { const l = this.unload(this.heroes[i]); if (!l) return; if (l.id) this.taken.delete(l.id); else this.burst(l.o.root.position.x, l.o.root.position.y, l.o.root.position.z, 0xbfe6ff, 12, 4, 0.2); }
  // Lying across `at`, face up and struggling
  carryBody(o, at, turn, time) {
    const k = o.k, c = k === 'c' ? 0.55 : k ? 1.05 : 0; o.root.quaternion.copy(turn); o.root.position.set(0, c, 0).applyQuaternion(turn).multiplyScalar(-1).add(at);
    if (!k) return; const w = (f, a, n = 0) => Math.sin(time * f + n) * a;
    if (o.body) { o.body.rotation.set(0, 0, 0); o.body.position.y = 0; o.body.scale.setScalar(1); }
    if (k === 'c') o.legs.forEach((l, n) => { l.rotation.z = w(23, 0.5, n * 1.9); }); else { o.armL.rotation.x = 1.6 + w(19, 0.8); o.armR.rotation.x = 1.6 + w(17, 0.8, 2); if (o.legL) { o.legL.rotation.x = w(21, 0.6); o.legR.rotation.x = w(21, 0.6, 3); } if (o.mat) { o.mat.opacity = 0.9; o.eye.opacity = 1; } }
  }
  drawLoad(h, dt, time) {
    const l = h.load; if (!l) return; l.t += dt; const v = this.lv || (this.lv = { a: new THREE.Vector3(), b: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ') });
    if (l.t > 3) { this.unload(h); return; } // the news of the throw was lost
    h.root.updateMatrixWorld(true); h.handL.localToWorld(v.a.set(0, -0.16, 0)); h.handR.localToWorld(v.b.set(0, -0.16, 0)); v.a.add(v.b).multiplyScalar(0.5); v.a.y += l.o.k ? 0.2 : 0.3;
    v.q.setFromEuler(v.e.set(l.o.k === 'c' ? Math.PI : 0, h.yaw + (l.o.k === 'c' ? Math.PI / 2 : 0), l.o.k && l.o.k !== 'c' ? Math.PI / 2 : 0));
    const k = Math.min(1, Math.max(0, (l.t - 0.12) / 0.16)); if (k > 0 && !l.dug) { l.dug = true; this.burst(l.from.x, l.from.y + 0.8, l.from.z, 0xdfe9ff, 18, 6, 0.22); this.puff(l.from.x, l.from.z, 1.2); }
    if (k <= 0) return; if (k < 1) { v.e.set(0, 0, 0); v.b.copy(l.from); if (l.o.k) v.b.y += l.o.k === 'c' ? 0.55 : 1.05; v.a.lerpVectors(v.b, v.a, k); v.q.slerpQuaternions(l.turn, v.q.clone(), k); }
    this.carryBody(l.o, v.a, v.q, time); l.at = (l.at || new THREE.Vector3()).copy(v.a); l.q = (l.q || new THREE.Quaternion()).copy(v.q);
  }
  hurled(i, yaw, id, x, z, len) {
    const h = this.heroes[i], l = this.unload(h); R.play(h, 'heave'); h.face = yaw; h.faceT = 0.55; h.aimT = 1.2; if (!l?.at) return;
    const o = l.o, a = l.at.clone(), q = l.q.clone(), r = new THREE.Quaternion(), ax = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), at = new THREE.Vector3(), top = 1.1 + len * 2.2; this.flying.set(id || o, o);
    this.add(o.root, len, (k) => { at.set(lerp(a.x, x, k), lerp(a.y, this.floor(x, z) + 0.6, k) + Math.sin(k * Math.PI) * top * (1 - k * 0.3), lerp(a.z, z, k)); r.setFromAxisAngle(ax, -k * (id ? 7.5 : 5)).multiply(q); this.carryBody(o, at, r, this.clock); if (Math.random() < 0.5) this.rise1(at.x, at.y, at.z, id ? 0xffc890 : 0xbfe6ff, 0.6); }, () => { this.flying.delete(id || o); });
  }
  land(x, z, r, ice) {
    const y = this.floor(x, z); this.ring(x, z, r * 1.15, ice ? 0xbfeaff : 0xffc08a, 0.5); this.burst(x, y + 0.3, z, ice ? 0xbfe6ff : 0xdfe9ff, ice ? 30 : 20, 8, 0.24); this.puff(x, z, 2.2); this.onPound?.(x, z, 0.8);
  }
  flat(secs, ids) { for (const id of ids) { const o = this.enemies.get(id); if (o) { o.flat = secs; o.flatFor = secs; } } }
  revived(a, b) { // the fallen hero climbs up, the friend pulls
    const h = this.heroes[a], q = this.heroes[b], p = h.root.position; R.play(h, 'rise'); if (b !== a) { R.play(q, 'helpup'); q.helpT = 0.95; q.helps = a; }
    this.sign(p.x, p.z, 1.8, 0x8dffb0, 1.1); this.ring(p.x, p.z, 3, 0x8dffb0, 0.7); for (let k = 0; k < 22; k++) this.rise1(p.x + (Math.random() - 0.5) * 1.6, p.y + 0.2, p.z + (Math.random() - 0.5) * 1.6, k % 3 ? 0x8dffb0 : 0xffffff, 2.8);
  }
  // ---- The Grave King ----
  kingDo(id, k, len, hit) { const o = this.enemies.get(id); if (o) o.do = { k, t: 0, len, hit }; return o; }
  orbs(id, at, r, len, gap) { // curses gather in the bone hand, then fly at everyone he can see
    const o = this.kingDo(id, 'orbs', len + 0.9, len), from = new THREE.Vector3();
    at.forEach(([x, z], n) => {
      const T = len + n * gap, m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), new THREE.MeshBasicMaterial({ color: 0x1a0626 })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xa83cff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(3.4); m.add(h); this.mark(x, z, r, T);
      if (o) this.add(m, T, (k) => { const s = k * T, go = len * 0.62 + n * 0.08, t = Math.max(0, (s - go) / (T - go)); if (!t) { o.elbowL.localToWorld(from.set(0, -1.5, -0.35)); from.x += Math.cos(s * 6 + n * 2.1) * 0.7; from.y += Math.sin(s * 6 + n * 2.1) * 0.7; } m.position.set(lerp(from.x, x, t), lerp(from.y, this.floor(x, z), t) + Math.sin(t * Math.PI) * (3 + n), lerp(from.z, z, t)); m.scale.setScalar(Math.min(1, k * 4)); if (Math.random() < 0.6) this.rise1(m.position.x, m.position.y, m.position.z, Math.random() < 0.5 ? 0x7a1fd1 : 0xc77dff, 0.5); });
    });
  }
  wave(x, z, speed, reach) { // a low wall of dark fire, running outward
    const len = (reach - 1) / speed, y = this.floor(x, z), g = new THREE.CylinderGeometry(1, 1, 1, 72, 1, true), w = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.fadeUp, color: 0xb04cff, transparent: true, depthWrite: false, side: THREE.DoubleSide })), p = g.attributes.position, top = Array.from({ length: p.count }, (_, i) => p.getY(i) > 0), edge = this.onGround(new THREE.RingGeometry(0.93, 1, 72), { color: 0x4a0f7a }); w.frustumCulled = false; w.renderOrder = 2;
    this.add(edge, len, (k) => { const r = 1 + speed * k * len; this.lay(edge, x, z, r, 0, 0.12); edge.material.opacity = 0.9 * Math.min(1, (1 - k) * 5); });
    this.add(w, len, (k) => { const r = 1 + speed * k * len; for (let i = 0; i < p.count; i++) p.setY(i, this.floor(x + p.getX(i) * r, z + p.getZ(i) * r) - y + (top[i] ? 1.0 : -0.05)); p.needsUpdate = true; w.position.set(x, y, z); w.scale.set(r, 1, r); w.material.opacity = Math.min(1, (1 - k) * 5); for (let n = 0; n < (this.low ? 1 : 3); n++) { const a = Math.random() * 6.3, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; this.rise1(X, this.floor(X, Z) + 0.3, Z, Math.random() < 0.5 ? 0x7a1fd1 : 0xd9a6ff, 1.6); } });
    this.quake(x, z, 3);
  }
  grip(id, x, z, r, radius, len) { // everything slides toward him, then the ground goes
    this.kingDo(id, 'grip', len + 1.2, len); this.mark(x, z, r, len); this.sign(x, z, radius, 0x8a2be2, len, 0.2);
    for (let n = 0; n < 5; n++) { const o = this.onGround(new THREE.RingGeometry(0.95, 1, 60), { color: 0xa44cff }); this.add(o, len, (k) => { const u = (k * 2.6 + n / 5) % 1; this.lay(o, x, z, radius * (1 - u) + 0.5, 0, 0.13); o.material.opacity = Math.sin(u * Math.PI) * 0.75 * Math.min(1, (1 - k) * 6); }); }
    for (let n = 0; n < (this.low ? 24 : 50); n++) setTimeout(() => { if (!this.scene) return; const a = Math.random() * 6.3, d = 5 + Math.random() * (radius - 5), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, y = this.floor(X, Z) + 0.3 + Math.random(); this.drawIn(X, y, Z, x + Math.cos(a) * d * 0.45, y + 0.5, z + Math.sin(a) * d * 0.45, Math.random() < 0.5 ? 0x7a1fd1 : 0xc77dff); }, Math.random() * len * 850);
  }
  // Long rags that stream out behind her. Each is a chain of points that follows its pin on her robe.
  rags() {
    const N = this.low ? 5 : 8, P = 11, pos = new Float32Array(N * P * 6), col = new Float32Array(N * P * 6), ix = [], dark = new THREE.Color(0x0b0610), tip = new THREE.Color(0x5a1c86);
    for (let n = 0; n < N; n++) for (let i = 0; i < P; i++) { const c = dark.clone().lerp(tip, (i / (P - 1)) ** 2), q = n * P * 2 + i * 2; c.toArray(col, q * 3); c.toArray(col, q * 3 + 3); if (i < P - 1) ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.frustumCulled = false; this.trash.push(m);
    m.chains = Array.from({ length: N }, (_, n) => { const a = Math.PI * (0.06 + (0.88 * n) / (N - 1)); return { pin: n % 3 === 1 ? new THREE.Vector3(Math.cos(a) * 0.2, 1.62, 0.13 * Math.sin(a) + 0.03) : new THREE.Vector3(Math.cos(a) * 0.62, 0.12 + (n % 2) * 0.35, Math.sin(a) * 0.5), long: 0.2 + ((n * 7) % 5) * 0.035, at: null, was: null, n }; });
    return m;
  }
  trailRags(o, dt, time) {
    const g = o.rags.geometry.attributes.position, A = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), P = 11; o.root.updateWorldMatrix(true, true); let q = 0;
    const h = Math.min(dt, 0.05), keep = Math.exp(-2.6 * h), low = this.floor(o.root.position.x, o.root.position.z) + 0.06;
    for (const c of o.rags.chains) {
      (c.pin.y > 1 ? o.body : o.robe).localToWorld(A.copy(c.pin)); const len = c.long * 1.75;
      if (!c.at || c.at[0].distanceTo(A) > 7) { c.at = Array.from({ length: P }, (_, i) => A.clone().add(new THREE.Vector3(0, -i * len * 0.5, 0))); c.was = c.at.map((v) => v.clone()); }
      c.at[0].copy(A);
      for (let i = 1; i < P; i++) {
        const v = c.at[i], w = c.was[i], x = v.x, y = v.y, z = v.z, flap = Math.sin(time * 7 + c.n * 2.1 - i * 0.8) * i * 0.5;
        v.x += (v.x - w.x) * keep + flap * h * h * 5; v.y += (v.y - w.y) * keep - 5.5 * h * h; v.z += (v.z - w.z) * keep + Math.cos(time * 6 + c.n - i * 0.7) * i * 0.5 * h * h * 5; w.set(x, y, z);
        S.subVectors(v, c.at[i - 1]); const d = S.length(); if (d > len) v.copy(c.at[i - 1]).addScaledVector(S, len / d); if (v.y < low) v.y = low;
      }
      for (let i = 0; i < P; i++) {
        const v = c.at[i]; S.subVectors(c.at[Math.min(P - 1, i + 1)], c.at[Math.max(0, i - 1)]); E.subVectors(this.cam.position, v); W.crossVectors(S, E); const l = W.length() || 1; W.multiplyScalar((0.17 * Math.sin(Math.min(1, 0.35 + i / P) * Math.PI) + 0.012) * (c.pin.y > 1 ? 1.25 : 1) / l);
        g.setXYZ(q++, v.x - W.x, v.y - W.y, v.z - W.z); g.setXYZ(q++, v.x + W.x, v.y + W.y, v.z + W.z);
      }
    }
    g.needsUpdate = true;
  }
  // Her bats keep up with her, each a little late, so they string out behind when she rushes
  flock(o, dt, time, gone) {
    const r = o.root.position;
    o.bats.forEach((b, n) => {
      const a = time * (1.5 + (n % 3) * 0.35) * (n % 2 ? 1 : -1) + n * 2.4, d = lerp(1.7 + (n % 4) * 0.55, 0.7, gone), x = r.x + Math.cos(a) * d, y = r.y + 1.6 + (n % 5) * 0.62 + Math.sin(time * 2.3 + n) * 0.35, z = r.z + Math.sin(a) * d, k = ease(5 + (n % 4) * 2.5 + gone * 12, dt);
      if (b.position.distanceToSquared(r) > 400) b.position.set(x, y, z); const px = b.position.x, pz = b.position.z; b.position.x += (x - px) * k; b.position.y += (y - b.position.y) * k; b.position.z += (z - pz) * k;
      if (Math.hypot(b.position.x - px, b.position.z - pz) > 0.004) b.rotation.y = turn(b.rotation.y, Math.atan2(px - b.position.x, pz - b.position.z), ease(10, dt));
      const f = Math.sin(time * (17 + (n % 3) * 3) + n * 2) * 0.95; b.children[0].rotation.z = f; b.children[1].rotation.z = -f; b.scale.setScalar(1.15 + gone * 0.9);
    });
  }
  // ---- The witch, played by the traitor ----
  drawWitch(f, dt, time) {
    const w = f.witch, on = w && !this.film; if (this.hag) { const h = this.hag; h.root.visible = !!on; if (!on) for (const q of [h.rags, h.shadow, h.danger, h.mark, h.lock, ...h.bats]) q.visible = false; } if (this.beacon) this.beacon.visible = !!on; if (!on) return;
    if (!this.hag) {
      const o = (this.hag = this.hagReady); o.root.scale.setScalar(1.75); const t = this.tag('THE WITCH', '#ff9af2'); t.position.y = 2.75; t.scale.multiplyScalar(0.8); o.root.add(t); this.scene.add(o.root, o.rags, o.shadow, o.danger, o.mark, o.lock, ...o.bats); o.tag = t; o.age = 0;
      this.beacon = new THREE.Group(); const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.4, 60, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
      beam.position.y = 30; this.beacon.add(beam); this.beacon.beam = beam; this.scene.add(this.beacon);
    }
    const o = this.hag, p = f.players[w.i], ground = this.floor(p.x, p.z), mine = w.i === this.you, was = o.yaw ?? p.yaw, h = Math.max(dt, 0.001); o.age += dt; o.tag.visible = !mine && Math.hypot(p.x - f.players[this.you].x, p.z - f.players[this.you].z) > 15;
    for (const k of ['laughT', 'clawT', 'screamT', 'smokeT']) o[k] = Math.max(0, (o[k] || 0) - dt);
    o.yaw = turn(was, o.clawT > o.clawLen * 0.35 ? o.clawYaw : p.yaw, ease(mine ? 16 : 10, dt)); o.spin = lerp(o.spin || 0, clampTo(Math.atan2(Math.sin(o.yaw - was), Math.cos(o.yaw - was)) / h, 6), ease(9, dt));
    const jump = Math.hypot(p.x - (o.px ?? p.x), p.z - (o.pz ?? p.z)) > 5, air = Math.max(0, p.y - height(p.x, p.z)), soft = ease(mine ? 14 : 9, dt); // how fast she really goes, smoothed: positions arrive in steps
    if (!jump) { o.vx = lerp(o.vx || 0, (p.x - (o.px ?? p.x)) / h, soft); o.vz = lerp(o.vz || 0, (p.z - (o.pz ?? p.z)) / h, soft); o.vy = lerp(o.vy || 0, (air - (o.air || 0)) / h, soft); } o.px = p.x; o.pz = p.z; o.air = air;
    const s = Math.sin(o.yaw), c = Math.cos(o.yaw), fwd = -o.vx * s - o.vz * c, side = o.vx * c - o.vz * s, fast = Math.hypot(o.vx, o.vz); o.sp = fast;
    if (w.open) { // she is dying: she shrinks, and what she was made of blows away
      o.dieT = (o.dieT || 0) + dt; o.root.scale.setScalar((o.size || 1.75) * Math.max(0.05, 1 - (o.dieT / WITCH.fall) ** 2)); for (let n = 0; n < 4; n++) if (Math.random() < dt * 50) this.rise1(p.x + (Math.random() - 0.5) * 1.8, ground + Math.random() * 3.4, p.z + (Math.random() - 0.5) * 1.8, n % 2 ? 0x1c0a26 : 0xb45cff, 3.4);
    }
    else { o.size = lerp(o.size || 1.75, w.rage ? 2.05 : 1.75, ease(1.4, dt)); o.root.scale.setScalar(o.size); }
    o.slump = lerp(o.slump || 0, (w.stun || w.open || w.knees) && !o.laughT && !o.screamT ? 1 : 0, ease(7, dt)); o.laugh = lerp(o.laugh || 0, o.laughT > 0 ? 1 : 0, ease(8, dt)); o.scream = lerp(o.scream || 0, o.screamT > 0 ? 1 : 0, ease(o.screamT > 0 ? 14 : 5, dt));
    let prey = null, pd = 1e9; f.players.forEach((q, i) => { const d = i === w.i || q.st !== 'up' ? 1e9 : Math.hypot(q.x - p.x, q.z - p.z); if (d < pd) { pd = d; prey = q; } });
    const gaze = prey && pd < 26 ? [Math.atan2(Math.sin(Math.atan2(p.x - prey.x, p.z - prey.z) - o.yaw), Math.cos(Math.atan2(p.x - prey.x, p.z - prey.z) - o.yaw)), -Math.atan2(air + 2.2, Math.max(2, pd))] : null; o.gaze = [0, 1].map((n) => lerp(o.gaze?.[n] || 0, gaze ? gaze[n] : 0, ease(6, dt)));
    o.alt = lerp(o.alt ?? ground, ground, air > 0.2 || jump ? 1 : ease(9, dt)); o.root.position.set(p.x, o.alt + air, p.z); o.root.rotation.y = o.yaw; // she floats over bumps instead of following each one
    R.flyWitch(o, { fwd, side, turn: o.spin, vy: o.vy, air, slump: o.slump, laugh: o.laugh, scream: o.scream, gaze: o.gaze, chase: gaze ? Math.min(1, Math.max(0, (15 - pd) / 8)) : 0, claw: o.reap ? { k: o.reap.cut ? Math.min(1, 0.4 + o.reap.t * 0.7) : Math.min(0.39, o.reap.t), n: 0 } : o.clawT > 0 ? { k: 1 - o.clawT / o.clawLen, n: o.clawN } : null }, dt, time);
    this.wield(o, w, p, dt, time); this.feast(f, o, w, dt); this.aimAt(f, o, time);
    const gone = (o.gone = lerp(o.gone || 0, o.smokeT > 0.04 ? 1 : 0, ease(26, dt))), rage = w.rage; o.body.scale.set(1 - gone * 0.75, 1 - gone * 0.55, 1 + gone * 0.5); o.body.visible = gone < 0.8; // in a rush there is nothing left of her but smoke and bats
    o.glow.material.opacity = (0.5 + rage * 0.35 + Math.sin(time * 7) * 0.08) * (1 - o.slump * 0.75); o.glow.scale.setScalar(0.3 + rage * 0.16 + o.scream * 0.5);
    o.halo.material.color.setHex(rage ? 0xff2f6a : 0xb04cff); o.halo.material.opacity = (mine ? 0.12 : 0.42 + Math.sin(time * 2.6) * 0.06) * (1 - o.slump * 0.6); o.halo.scale.setScalar(4.6); // so that she stands out against the night
    this.trailRags(o, dt, time); this.flock(o, dt, time, gone); o.rags.visible = true; for (const b of o.bats) b.visible = true;
    for (const t of this.world.near(p.x, p.z)) if (t.r < 0.79 && air < 2 && Math.hypot(t.x - p.x, t.z - p.z) < t.r + 0.7 && o.through !== t) { o.through = t; this.burst(t.x, ground + 1.5, t.z, 0x7a1fd1, 14, 4, 0.26); this.burst(t.x, ground + 1.2, t.z, 0x1c0a26, 10, 3, 0.34); } // straight through the tree
    if (gone > 0.3) for (let n = 0; n < 5; n++) this.rise1(p.x + (Math.random() - 0.5) * 1.4, o.root.position.y + 0.5 + Math.random() * 3, p.z + (Math.random() - 0.5) * 1.4, n % 2 ? 0x1c0a26 : 0x7a1fd1, 0.7);
    if (air < 0.6 && fast > 3 && Math.random() < dt * fast * (this.low ? 1.6 : 4)) { const a = Math.random() * 6.3; this.rise1(p.x + Math.cos(a) * 0.9, ground + 0.12, p.z + Math.sin(a) * 0.9, 0xdfe9ff, 0.9); } // the snow she stirs up
    const D = o.shadow; D.visible = air > 0.35; if (D.visible) { const T = o.vy > 0 ? 0.3 : 0.12; this.lay(D, p.x + o.vx * T, p.z + o.vz * T, WITCH.dive.r, time * 1.5, 0.13); D.material.opacity = Math.min(0.85, air * 0.4); }
    if (Math.random() < dt * (this.low ? 12 : 26) * (1 + rage * 0.6)) { const a = Math.random() * 6.3; this.rise1(p.x + Math.cos(a) * 1.2, ground + air + 0.2 + Math.random() * 2.5, p.z + Math.sin(a) * 1.2, Math.random() < 0.6 ? 0x7a1fd1 : 0xff5cf0, 1.4); }
    if (w.knees && (o.pulse = (o.pulse || 0) - dt) <= 0) { o.pulse = 0.75; this.ring(p.x, p.z, WITCH.knees.reach, 0xffd35c, 0.7); }
    if (w.stun && !o.laughT && Math.random() < dt * 14) { const a = time * 5; this.rise1(p.x + Math.cos(a), ground + 4.2, p.z + Math.sin(a), 0xffe08a, 0.3); }
    this.beacon.beam.material.opacity = lerp(this.beacon.beam.material.opacity, w.open ? (0.13 + Math.sin(time * 6) * 0.03) * Math.min(1, Math.max(0.12, (this.cam.position.length() - 5) / 22)) : 0, ease(5, dt)); this.beacon.beam.visible = !!w.open;
  }
  // The closing storm, the shut portal, and whoever is being pulled through it
  drawStorm(f, dt, time) {
    const w = !this.film && f.witch, o = this.storm, S = this.gateSeal; o.visible = !!w; if (!w) { S.visible = false; this.fear = lerp(this.fear || 0, 0, ease(4, dt)); return; }
    this.stormR = Math.abs((this.stormR ?? 0) - w.storm) > 8 ? w.storm : lerp(this.stormR, w.storm, ease(4, dt)); const u = o.material.uniforms;
    o.scale.set(this.stormR, 30, this.stormR); o.position.y = 13.5; u.uR.value = this.stormR; u.uA.value = lerp(u.uA.value, Math.hypot(this.cam.position.x, this.cam.position.z) > this.stormR - 0.3 ? 0.3 : 1, ease(4, dt)); // seen from outside it must not hide the fight
    u.uB.value = this.bolt;
    if (Math.random() < dt * (this.low ? 10 : 24)) { const me = f.players[this.you], a = Math.atan2(me.z, me.x) + (Math.random() - 0.5) * 1.1, r = this.stormR; this.rise1(Math.cos(a) * r, this.floor(Math.cos(a) * r, Math.sin(a) * r) + Math.random(), Math.sin(a) * r, Math.random() < 0.6 ? 0x7a1fd1 : 0xff5cf0, 3.4); }
    const k = (S.k = lerp(S.k || 0, w.open ? 0 : 1, ease(5, dt))); S.position.y = height(0, 0) + 4.4 - this.sunk * 12; S.visible = k > 0.02 && this.sunk < 0.95; S.scale.setScalar(Math.max(0.02, k)); S.children[0].rotation.z = time * 0.9; S.children[1].rotation.z = -time * 0.9;
    const h = f.players[w.i], me = f.players[this.you], d = Math.hypot(h.x - me.x, h.z - me.z); this.fear = lerp(this.fear || 0, w.i !== this.you && me.st === 'up' ? Math.max(0, 1 - d / 17) : 0, ease(4, dt));
  }
  lightning(x, z, r, len) {
    this.mark(x, z, r, len);
    setTimeout(() => {
      if (!this.scene) return; const y = this.floor(x, z);
      for (let n = 0; n < 3; n++) { // a jagged ribbon, brighter in the middle
        const pts = [], w = [0.34, 0.12, 0.1][n]; let a = x + (n ? (Math.random() - 0.5) * 7 : (Math.random() - 0.5) * 4), b = z + (Math.random() - 0.5) * 4; const N = 13, ax = a, bz = b;
        for (let i = 0; i <= N; i++) { const k = i / N, j = i && i < N ? 1.5 * (1 - k * 0.5) : 0; a = lerp(ax, x, k) + (Math.random() - 0.5) * j; b = lerp(bz, z, k) + (Math.random() - 0.5) * j; const h = y + 34 * (1 - k); pts.push(a - w, h, b, a + w, h, b); }
        const g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < N; i++) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(ix);
        const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(n ? 0xb45cff : 0xf0dcff).multiplyScalar(this.post ? 5 : 1), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); o.frustumCulled = false;
        this.add(o, 0.34, (k) => { o.material.opacity = k < 0.2 || (k > 0.35 && k < 0.6) ? 1 : (1 - k) * 0.5; });
      }
      this.bolt = Math.max(this.bolt, 0.75); this.pillar(x, z, r * 0.7, 9, 0xd08bff, 0.45);
    }, len * 1000);
  }
  nova(i, r, len) { // the dark is drawn into her, and then it bursts
    const p = this.heroes[i].root.position, x = p.x, z = p.z, y = this.floor(x, z); this.mark(x, z, r, len); this.sign(x, z, r, 0xff2fd0, len + 0.2, 0.1); if (this.hag) this.hag.screamT = len;
    const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xff3ce0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.add(o, len, (k) => { o.position.set(x, y + 2.6, z); o.scale.setScalar(1 + k * 6); o.material.opacity = 0.15 + k * 0.55; for (let n = 0; n < 2; n++) if (Math.random() < 0.6) { const a = Math.random() * 6.3, d = r * (0.5 + Math.random() * 0.5); this.drawIn(x + Math.cos(a) * d, y + Math.random() * 2, z + Math.sin(a) * d, x, y + 2.6, z, n ? 0x7a1fd1 : 0xff5cf0); } }, true);
    setTimeout(() => { if (!this.scene) return; this.ring(x, z, r * 1.25, 0xff5cf0, 0.5); this.ring(x, z, r * 0.8, 0xb45cff, 0.7); this.pillar(x, z, r * 0.45, 12, 0xd64bff, 0.6); this.burst(x, y + 1.6, z, 0xff5cf0, 40, 15, 0.26); this.bolt = Math.max(this.bolt || 0, 0.9); }, len * 1000);
  }
  roll(i, yaw) { const h = this.heroes[i], p = h.root.position; h.rollT = WITCH.roll.len; h.rollYaw = yaw; this.puff(p.x, p.z, 0.9); }
  dodged(i, best) { const p = this.heroes[i].root.position; this.ring(p.x, p.z, best ? 4 : 2.4, best ? 0x5fe6ff : 0xdff4ff, best ? 0.45 : 0.3); this.heroes[i].ghosts = best ? 0.35 : 0.16; if (best) { this.burst(p.x, p.y + 1.1, p.z, 0x9ff0ff, 18, 6, 0.12); if (i === this.you) this.stop = 0.16; } }
  // The scythe goes up: a red ring moves with her for as long as she holds it. Then a flash, and it falls
  raise(max) { const o = this.hag; if (o) { o.reap = { t: 0, max }; o.clawT = 0; } }
  reap(i, yaw, fall) {
    const o = this.hag; if (!o) return; o.reap = { t: 0, cut: fall, yaw }; const p = o.root.position, f = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xffe9ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.add(f, 0.3, (k) => { f.position.set(p.x, p.y + 4.6, p.z); f.scale.set(9 * (1 - k) + 0.4, 0.5 + 1.6 * (1 - k), 1); f.material.opacity = 1 - k * k; }, true); this.ring(p.x, p.z, WITCH.reap.reach, 0xff3a5c, fall + 0.05);
    setTimeout(() => { if (!this.scene) return; const q = this.heroes[i].root.position, C = [0xffd6fa, 0xff5cf0, 0xb45cff, 0x6a1fc0]; for (let n = 0; n < 4; n++) for (const a of [-0.75, 0.75]) this.rend(q, yaw + a, WITCH.reap.reach - n * 0.3, C[n], 1, 0.05, 0, -1.1 + n * 0.12); this.puff(q.x - Math.sin(yaw) * 3.4, q.z - Math.cos(yaw) * 3.4, 2.2); }, fall * 900);
  }
  crescent(x, z, yaw, speed, reach) { // the cut flies on along the ground
    const N = 24, v = [], ix = [], W = WITCH.reap.crescent.wide; for (let n = 0; n <= N; n++) { const u = (n / N) * 2 - 1, back = u * u * 1.7, w = 0.75 * (1 - u * u) + 0.03; v.push(u * W, 0, back - w, u * W, 0, back + w * 0.6); if (n < N) ix.push(n * 2, n * 2 + 1, n * 2 + 2, n * 2 + 1, n * 2 + 3, n * 2 + 2); }
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    for (const [h, c] of [[1.15, 0xff7af0], [0.5, 0x8a3cff]]) { const o = new THREE.Mesh(g.clone(), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(this.post ? 1.9 : 1), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); o.rotation.y = yaw; o.frustumCulled = false; this.add(o, reach / speed, (k) => { const d = k * reach, X = x + dx * d, Z = z + dz * d; o.position.set(X, this.floor(X, Z) + h, Z); o.material.opacity = Math.min(1, (1 - k) * 4); if (Math.random() < 0.8) this.rise1(X + (Math.random() - 0.5) * W * 1.6, this.floor(X, Z) + 0.2, Z, Math.random() < 0.5 ? 0x7a1fd1 : 0xe8f2ff, 1.6); }); }
  }
  wield(o, w, p, dt, time) {
    const S = o.scythe, r = o.reap; if (r) { r.t += dt; if (r.cut ? r.t > r.cut + 0.5 : r.t > r.max + 0.5) o.reap = null; if (w.stun || w.knees || w.open) o.reap = null; }
    const up = !!o.reap, cut = r?.cut, k = cut ? Math.min(1, Math.max(0, (r.t - cut * 0.72) / (cut * 0.5))) : 0; S.visible = (up || !!w.rage) && !w.open && o.body.visible;
    const T = up ? [cut ? 0.02 : 0.42 + Math.sin(time * 34) * 0.02, cut ? lerp(2.3, -2.3, k * k * (3 - 2 * k)) : 2.3, 0.1, 1.45] : w.knees || w.stun ? [-0.1, -0.7, 0.75, 0.25] : [1.18 + Math.sin(time * 1.7) * 0.05, -0.25, 0.62, 1.15];
    o.wz = (o.wz || T).map((v, i) => lerp(v, T[i], ease(cut ? 60 : 9, dt))); S.rotation.order = 'YXZ'; S.rotation.set(o.wz[0], o.wz[1], 0); S.position.set(o.wz[2], o.wz[3], 0); S.steel.emissiveIntensity = lerp(S.steel.emissiveIntensity, up ? 2.6 : 0.8, ease(8, dt));
    const D = o.danger; D.visible = up && (!cut || r.t < cut); if (D.visible) { this.lay(D, p.x, p.z, WITCH.reap.reach, 0, 0.13); D.material.opacity = cut ? 1 : 0.35 + Math.min(0.45, r.t * 0.4); }
  }
  feast(f, o, w, dt) { // the soul she drinks runs from the fallen hero into her
    const p = o.root.position; if (f.players[w.i].act !== 'devour') return; let q = null, d = 5; f.players.forEach((h) => { const e = Math.hypot(h.x - p.x, h.z - p.z); if (h.st === 'down' && e < d) { d = e; q = h; } }); if (!q) return;
    const y = this.floor(q.x, q.z); for (let n = 0; n < (this.low ? 2 : 4); n++) if (Math.random() < dt * 40) this.drawIn(q.x + (Math.random() - 0.5) * 0.9, y + 0.3 + Math.random() * 0.4, q.z + (Math.random() - 0.5) * 0.9, p.x, p.y + 2.9, p.z, n % 2 ? 0x9ff0ff : 0xe8f8ff);
    if ((o.sip = (o.sip || 0) - dt) <= 0) { o.sip = 0.35; this.ring(q.x, q.z, 2.4, 0xff2fd0, 0.4); }
  }
  aimAt(f, o, time) { // the small light on whoever the picture is locked to
    const L = o.lock, q = f.players[f.lock], hag = f.lock === f.witch.i; L.visible = !!q && f.phase === 'hunt'; o.mark.visible = L.visible && !hag; if (!L.visible) return; if (!hag) { o.mark.position.set(q.x, this.floor(q.x, q.z) + 0.07, q.z); o.mark.scale.setScalar(1.15 + Math.sin(time * 7) * 0.08); o.mark.material.opacity = 0.9; } const p = hag ? o.root.position : q; L.position.set(p.x, p.y + (hag ? 2.7 : 1.25), p.z); L.scale.setScalar((hag ? 0.34 : 0.4) * (1 + Math.sin(time * 6) * 0.12)); L.renderOrder = 9;
  }
  unbound(i) { const p = this.heroes[i].root.position; this.pillar(p.x, p.z, 3, 18, 0xff3cd8, 1.6); this.burst(p.x, p.y + 2, p.z, 0x1c0a26, 40, 14, 0.36); this.ring(p.x, p.z, 16, 0xff3a5c, 0.9); }
  knees(i) { const p = this.hag ? this.hag.root.position : this.heroes[i].root.position; if (this.hag) this.hag.clawT = this.hag.laughT = this.hag.screamT = 0; this.ring(p.x, p.z, 9, 0xffd35c, 0.8); this.pillar(p.x, p.z, 1.6, 14, 0xffd35c, 1.4); this.blood(BLOOD.dark, p.x, p.y + 2, p.z, p.x, p.z, 14, 1.3); this.stop = 0.25; }
  counter() { const p = this.hag.root.position; this.burst(p.x, p.y + 2.4, p.z, 0x9ff0ff, 26, 11, 0.14); this.ring(p.x, p.z, 5, 0x5fe6ff, 0.35); }
  devoured(v) { const p = this.heroes[v].root.position; this.pillar(p.x, p.z, 1.2, 10, 0x9ff0ff, 1.1); this.burst(p.x, p.y + 0.8, p.z, 0xbff4ff, 34, 7, 0.16); if (this.hag) this.hag.laughT = 1.6; }
  drank(i) { const p = this.heroes[i].root.position; this.fountain(p.x, p.y + 1.2, p.z, 0xffa63c); this.ring(p.x, p.z, 2.2, 0xffc857, 0.5); }
  witchDies(i) { const p = this.hag ? this.hag.root.position : this.heroes[i].root.position; this.ring(p.x, p.z, 18, 0x9ff0ff, 1.1); this.ring(p.x, p.z, 10, 0xff5cf0, 0.8); this.pillar(p.x, p.z, 2.6, 22, 0xd8b0ff, 1.8); this.blood(BLOOD.dark, p.x, p.y + 2.3, p.z, p.x, p.z, 24, 1.6); this.pillar(0, 0, 5, 40, 0x9ff0ff, 2.2); this.burst(0, this.floor(0, 0) + 4.4, 0, 0xd8fbff, 60, 12, 0.24); if (this.hag) this.hag.screamT = 1.1; }
  claw(i, yaw, wind, n = 0) {
    const o = this.hag; if (o) { o.clawT = o.clawLen = wind * 2; o.clawYaw = yaw; o.clawN = n; }
    setTimeout(() => { // four claws, four cuts in the air
      if (!this.scene) return; const p = this.heroes[i].root.position, C = [0xffb0f4, 0xff5cf0, 0xb45cff, 0x8a3cff];
      if (n === 2) { for (const s of [-1, 1]) for (let k = 0; k < 3; k++) this.rend(p, yaw, 4.1 - k * 0.16, C[k], 1, Math.PI / 2, s * (0.45 + k * 0.42), 0.4); this.puff(p.x - Math.sin(yaw) * 2.4, p.z - Math.cos(yaw) * 2.4, 1.6); return; }
      const way = n ? -1 : 1; for (let k = 0; k < 4; k++) this.rend(p, yaw, 4.4 - k * 0.14, C[k], way, way * 0.24, 0, 0.75 - k * 0.42);
    }, wind * 900);
  }
  // One claw mark: a thin crescent that is cut from end to end and then fades
  rend(p, yaw, r, color, way, tilt, side, up) {
    const N = 26, v = [], ix = []; for (let i = 0; i <= N; i++) { const a = Math.PI * (0.14 + (0.72 * i) / N), w = 0.17 * Math.sin((i / N) * Math.PI) ** 0.8; for (const q of [r - w, r + w * 0.35]) v.push(Math.cos(a) * q, 0, -Math.sin(a) * q); if (i < N) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.rotateZ(tilt); g.translate(side, 2.5 + up, 0);
    const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(this.post ? (side ? 1.3 : 2.2) : 1), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); o.position.set(p.x, p.y, p.z); o.rotation.y = yaw; o.frustumCulled = false;
    this.add(o, 0.34, (k) => { o.material.opacity = 1 - k * k; const a = Math.min(1, k * 3.2), b = Math.max(0, k * 1.6 - 0.6), lo = Math.floor((way > 0 ? 1 - a : b) * N) * 6, hi = Math.ceil((way > 0 ? 1 - b : a) * N) * 6; g.setDrawRange(lo, Math.max(0, hi - lo)); });
  }
  soar(i) { const p = this.heroes[i].root.position; this.puff(p.x, p.z, 2.2); this.burst(p.x, p.y + 0.4, p.z, 0x7a1fd1, 22, 7, 0.24); }
  dive(x, z, r) { const y = this.floor(x, z); this.ring(x, z, r * 1.2, 0xff5cf0, 0.45); this.ring(x, z, r * 0.8, 0x7a1fd1, 0.6); this.burst(x, y + 0.3, z, 0xe8f2ff, 26, 8, 0.24); this.burst(x, y + 0.5, z, 0x7a1fd1, 22, 9, 0.26); this.puff(x, z, 3); }
  scream(i) { const p = this.heroes[i].root.position, o = this.hag; if (o) { o.screamT = 1.15; o.laughT = 0; } for (let n = 0; n < 3; n++) setTimeout(() => this.scene && this.ring(p.x, p.z, 9 + n * 5, n % 2 ? 0xff5cf0 : 0xb45cff, 0.7), n * 170); this.burst(p.x, p.y + 3, p.z, 0x9a3cff, 44, 12, 0.2); this.bolt = Math.max(this.bolt || 0, 1.2); }
  hex(i, x, z, r, len) {
    const p = this.heroes[i].root.position, a = new THREE.Vector3(p.x, p.y + 3.4, p.z), m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), new THREE.MeshBasicMaterial({ color: 0x1a0626 })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0xff4be0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.scale.setScalar(3.2); m.add(h); this.mark(x, z, r, len); if (this.hag) this.hag.clawT = 0;
    this.add(m, len, (k) => { m.position.set(lerp(a.x, x, k), lerp(a.y, this.floor(x, z), k) + Math.sin(k * Math.PI) * 4, lerp(a.z, z, k)); if (Math.random() < 0.7) this.rise1(m.position.x, m.position.y, m.position.z, Math.random() < 0.5 ? 0x7a1fd1 : 0xff7af0, 0.4); });
  }
  snare(x, z, r, len, caught) {
    this.sign(x, z, r, 0xc23cff, len + 0.4, 0.12); this.ring(x, z, r, 0xff5cf0, 0.5);
    for (const i of caught) { const p = this.heroes[i].root.position.clone(); for (let n = 0; n < 7; n++) { const a = n * 0.9, o = new THREE.Mesh(new THREE.ConeGeometry(0.09, 1.7, 5), new THREE.MeshBasicMaterial({ color: n % 2 ? 0x4a1470 : 0x7a1fd1, transparent: true })); o.rotation.set(Math.cos(a) * -0.55, 0, Math.sin(a) * 0.55); this.add(o, len, (k) => { const u = Math.min(1, k * 8) * Math.min(1, (1 - k) * 6); o.position.set(p.x + Math.sin(a) * 0.62, p.y + u * 1.4 - 0.85, p.z + Math.cos(a) * 0.62); }); } }
  }
  blink(i, yaw, len) { if (this.hag) this.hag.smokeT = WITCH.blink.time + (i === this.you ? 0 : 0.1); const p = this.heroes[i].root.position, y = p.y; for (let n = 0; n < 9; n++) { const d = (n / 8) * len; setTimeout(() => this.scene && this.burst(p.x - Math.sin(yaw) * 0.4, y + 1.6, p.z - Math.cos(yaw) * 0.4, n % 2 ? 0x7a1fd1 : 0x1c0a26, 7, 4, 0.24), d * 22); } this.ring(p.x, p.z, 4, 0xb45cff, 0.4); }
  stagger(i) { const p = this.heroes[i].root.position; this.ring(p.x, p.z, 7, 0xffe08a, 0.6); this.burst(p.x, p.y + 3, p.z, 0xffe08a, 34, 8, 0.16); this.pillar(p.x, p.z, 1.8, 9, 0xffd27a, 0.8); }
  quake(x, z, r) { const y = this.floor(x, z); this.ring(x, z, r * 1.25, 0xb45cff, 0.55); this.burst(x, y + 0.3, z, 0x8a3cd6, 26, 9, 0.3); this.burst(x, y + 0.2, z, 0xe8f2ff, 14, 5, 0.2); this.puff(x, z, 2.6); for (let i = 0; i < 9; i++) { const a = i * 0.7 + x, d = r * (0.35 + (i % 3) * 0.22), o = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.3 + (i % 3) * 0.4, 5), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x3d1f52 : 0xb8ac8c, roughness: 0.6, flatShading: true })); o.position.set(x + Math.cos(a) * d, y, z + Math.sin(a) * d); o.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); this.add(o, 1.5, (k) => { o.position.y = y + 0.35 - Math.max(0, k - 0.55) * 4 - (1 - Math.min(1, k * 14)) * 1.6; }); } }
  kingFalls(id) { const o = this.enemies.get(id); if (!o) return; this.enemies.delete(id); o.do = { k: 'die', t: 0, len: 9 }; this.dying.push(o); const p = o.root.position; this.ring(p.x, p.z, 16, 0xb45cff, 1); this.pillar(p.x, p.z, 2.4, 14, 0xc77dff, 1.2); }
  rise(id, x, z) { this.burst(x, height(x, z) + 0.2, z, 0x4a3a5e, 9, 4, 0.22); this.born = this.born || new Map(); this.born.set(id, 0); }
  die(id, x, z, k, by) {
    const p = by >= 0 ? this.heroes[by].root.position : { x, z }; this.blood(bloodOf(k), x, height(x, z) + 1, z, p.x, p.z, 14, 1.15); this.stain(bloodOf(k), x, z, 0.5 + Math.random() * 0.2);
    this.burst(x, height(x, z) + 1, z, k === 'zombie' ? 0x8fb46b : 0x8a5cd6, 7, 4, 0.17);
    this.drop(id);
  }
  drop(id) { this.taken.delete(id); for (const h of this.heroes) if (h.load?.id === id) this.unload(h); const f = this.flying.get(id); if (f) { this.scene.remove(f.root); f.bones?.dispose(); } const e = this.enemies.get(id); if (e) { this.scene.remove(e.root); e.bones?.dispose(); this.enemies.delete(id); } }
  spawn(k) { const o = M.enemy(k); o.bones = M.knit(o.body, k, k === 'b' ? 6 : 2.4, k === 'b' ? 2.4 : 1.1); return o; }
  hit(id, by) {
    const e = this.enemies.get(id); if (!e) return; e.pop = 0.16; const p = e.root.position, q = this.heroes[by]?.root.position || p, big = e.k === 'b', d = Math.hypot(q.x - p.x, q.z - p.z) || 1, out = big ? 1.3 / d : 0; // the King is wide: he bleeds where he is struck
    this.blood(bloodOf(e.k), p.x + (q.x - p.x) * out, p.y + (big ? 2 : 1.15), p.z + (q.z - p.z) * out, big ? p.x : q.x, big ? p.z : q.z, big ? 8 : 9, 0.95);
  }
  bleed(i, x, z) { const p = this.heroes[i].root.position; this.blood(BLOOD.hero, p.x, p.y + 1.3, p.z, x, z, 5, 0.6); } // only a little: whoever is hit feels it on their own screen
  gash(i, by, crit) { const p = this.hag ? this.hag.root.position : this.heroes[i].root.position, q = this.heroes[by].root.position; this.blood(BLOOD.dark, p.x, p.y + 2.3, p.z, q.x, q.z, crit ? 15 : 8, crit ? 1.4 : 1.05); if (crit) this.burst(p.x, p.y + 2.4, p.z, 0xffe08a, 8, 6, 0.12); }

  // ---- Every frame ---------------------------------------------------------------------------------
  drawHero(h, p, dt, time) {
    if (p.act !== 'revive' && !(h.helpT > 0)) { h.slide.x *= 1 - ease(5, dt); h.slide.z *= 1 - ease(5, dt); }
    h.helpT = Math.max(0, (h.helpT || 0) - dt);
    const x = p.x + h.slide.x, z = p.z + h.slide.z, ground = this.floor(x, z), y = this.film ? p.y : p.y + ground - height(p.x, p.z), q = { ...p, x, y, z };
    if (h.rollT > 0) { h.rollT -= dt; const k = 1 - Math.max(0, h.rollT) / WITCH.roll.len; q.face = h.rollYaw; q.tumble = -k * Math.PI * 2; q.centre = 1 - Math.sin(k * Math.PI) * 0.48; q.tuck = Math.sqrt(Math.sin(k * Math.PI)); }
    R.poseHero(h, q, dt, time, ground);
    h.rune.visible = !!p.carry; h.rune.position.y = 0.34 + Math.sin(time * 3) * 0.05;
    h.dome.visible = !!p.shield; h.dome.rotation.y = 0; h.dome.material.opacity = 0.17 + Math.sin(time * 8) * 0.05; h.dome.scale.setScalar(Math.max(0.05, h.wall || 0));
    if (h.load) this.drawLoad(h, dt, time);
    this.skin(h, p.st === 'ghost' ? 'ghost' : p.hide ? 'shade' : 'solid');
    if (h.struck && p.st === 'up' && y - ground < 0.05 && !(this.film && h.held)) { this.print(x, z, h.yaw, h.struck, h.yaw); if (h.sp > 5.5 && !this.low) this.rise1(x, ground + 0.05, z, 0xdfe9ff, 0.8); }
    if (h.ghosts > 0) { h.ghosts -= dt; if ((h.ghostT = (h.ghostT || 0) - dt) <= 0) { h.ghostT = 0.045; this.after(h, 0x8a96b8); } }
    if (p.act === 'revive' && Math.random() < dt * 16) this.rise1(x - Math.sin(h.yaw) * 0.7 + (Math.random() - 0.5) * 0.6, ground + 0.4, z - Math.cos(h.yaw) * 0.7 + (Math.random() - 0.5) * 0.6, Math.random() < 0.6 ? 0x8dffb0 : 0xeafff0, 1.6);
    if (p.act === 'mend' && Math.random() < dt * 12) this.drawIn(x - Math.sin(h.yaw) * 0.5, ground + 1.5, z - Math.cos(h.yaw) * 0.5, x * 0.35, ground + 3.4, z * 0.1, 0x74e0ff);
  }
  // A rescuer kneels beside the fallen friend's chest, wherever within reach they stood
  tend(f, dt) {
    f.players.forEach((p, i) => {
      const h = this.heroes[i], helping = p.act === 'revive'; if (!helping && !(h.helpT > 0)) return;
      let j = helping ? -1 : h.helps, best = 4; if (helping) f.players.forEach((q, n) => { const d = Math.hypot(q.x - p.x, q.z - p.z); if (n !== i && q.st === 'down' && d < best) { best = d; j = n; } });
      if (j < 0) return; const q = f.players[j], o = this.heroes[j], yaw = o.yaw ?? q.yaw, cx = q.x + Math.sin(yaw) * 1.32, cz = q.z + Math.cos(yaw) * 1.32, px = Math.cos(yaw), pz = -Math.sin(yaw), side = (p.x - cx) * px + (p.z - cz) * pz >= 0 ? 1 : -1;
      if (helping) { q.helped = 1; h.slide.x = lerp(h.slide.x, cx + px * side * 0.66 - p.x, ease(8, dt)); h.slide.z = lerp(h.slide.z, cz + pz * side * 0.66 - p.z, ease(8, dt)); p.face = Math.atan2(-(cx - p.x - h.slide.x), -(cz - p.z - h.slide.z)); }
      else p.face = Math.atan2(-(q.x - p.x - h.slide.x), -(q.z - p.z - h.slide.z));
    });
  }
  print(x, z, yaw, side, way) {
    x += Math.cos(way) * 0.11 * side; z -= Math.sin(way) * 0.11 * side;
    if (Math.hypot(x, z) < 8.8) return; // the portal's steps
    const e = 0.3, m = this.printM || (this.printM = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), r: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), n: new THREE.Vector3(), p: new THREE.Vector3(), s: new THREE.Vector3(0.078, 1, 0.17) });
    m.n.set(height(x - e, z) - height(x + e, z), e * 2, height(x, z - e) - height(x, z + e)).normalize();
    m.q.setFromUnitVectors(m.up, m.n).multiply(m.r.setFromAxisAngle(m.up, way));
    this.prints.setMatrixAt(this.printN++ % PRINTS, m.m.compose(m.p.set(x, height(x, z) + 0.06, z), m.q, m.s)); this.prints.instanceMatrix.needsUpdate = true;
  }
  poseEnemy(o, e, dt, time) {
    if (o.k === 'b') { R.poseKing(o, { ...e, y: this.floor(e.x, e.z) }, dt, time); if (Math.random() < dt * (o.rage ? 34 : 13) * (this.low ? 0.5 : 1)) { const a = Math.random() * 6.3, d = 0.6 + Math.random() * 1.1; this.rise1(e.x + Math.cos(a) * d, this.floor(e.x, e.z) + 0.3 + Math.random() * 3.4, e.z + Math.sin(a) * d, o.rage && Math.random() < 0.5 ? 0xff3c7a : Math.random() < 0.6 ? 0x7a1fd1 : 0x1c0a26, 1.6); } if (o.stomped) { this.puff(e.x, e.z, 1.5); this.onStomp?.(e.x, e.z); } return; }
    const sp = dt > 0 ? Math.min(9, Math.hypot(e.x - (o.px ?? e.x), e.z - (o.pz ?? e.z)) / dt) : 0;
    o.px = e.x; o.pz = e.z;
    o.sp = lerp(o.sp || 0, sp, ease(10, dt)); o.walk = (o.walk || o.root.id) + o.sp * dt * (o.k === 'c' ? 2.6 : 2.1);
    o.age = Math.min(1, (o.age ?? 0) + dt * 1.5);
    o.swing = Math.max(0, (o.swing || 0) - dt); o.pop = Math.max(0, (o.pop || 0) - dt);
    o.root.position.set(e.x, this.floor(e.x, e.z) - (1 - o.age) * 2.2, e.z);
    o.flat = Math.max(0, (o.flat || 0) - dt); const lie = o.flat > 0 ? Math.min(1, (o.flatFor - o.flat) / 0.16, o.flat / 0.35) : 0; // knocked onto its back, then up again
    if (!lie) o.yaw = turn(o.yaw ?? e.yaw, e.yaw, ease(10, dt)); o.root.rotation.y = o.yaw ?? e.yaw;
    o.body.scale.setScalar(1 + (o.pop / 0.16) * 0.14);
    const w = Math.sin(o.walk), k = o.swing > 0 ? Math.sin((1 - o.swing / 0.6) * Math.PI) : 0;
    if (o.k === 'z') {
      o.legL.rotation.x = w * 0.6; o.legR.rotation.x = -w * 0.35;
      o.armL.rotation.x = 1.35 + w * 0.12 + k * 0.9; o.armR.rotation.x = 1.1 - w * 0.15 + k * 1.1;
      o.body.rotation.z = Math.sin(o.walk * 0.5) * 0.09; o.head.rotation.z = Math.sin(time * 1.3 + o.root.id) * 0.18;
    } else if (o.k === 'c') {
      o.legs.forEach((l, i) => { l.rotation.z = Math.sin(o.walk * 1.4 + i * 1.7) * 0.32; });
      o.body.position.y = Math.abs(Math.sin(o.walk * 0.7)) * 0.1; o.body.rotation.x = k * 0.5; o.head.rotation.x = -k * 0.6;
    } else {
      o.body.position.y = 0.15 + Math.sin(time * 1.8 + o.root.id) * 0.14; o.torso.rotation.x = -0.16;
      o.armL.rotation.x = 0.5 + Math.sin(time * 1.5) * 0.15 + k * 1.9; o.armR.rotation.x = 0.5 + Math.cos(time * 1.3) * 0.15 + k * 1.9;
      const near = o.lit ? 1 : 0; // seen only in light, apart from its eyes
      o.vis = lerp(o.vis ?? 0, near, ease(5, dt));
      o.mat.opacity = 0.07 + o.vis * 0.86; o.eye.opacity = 0.35 + o.vis * 0.65;
    }
    if (lie) { if (o.k === 'c') { o.body.rotation.z = lie * Math.PI; o.body.position.y = lie * 0.75; } else { o.body.rotation.x = lie * 1.5; o.body.position.y = lie * 0.2; o.body.rotation.z = 0; } o.lay = true; } else if (o.lay) { o.lay = false; if (o.k !== 'c') o.body.rotation.x = 0; else o.body.rotation.z = 0; if (o.k === 'z') o.body.position.y = 0; }
  }
  frame(f) {
    const { dt, time } = f, s = this.scene; if (!s) return;
    this.clock = time; const film = this.film; if (film) film.step(dt, f);
    const dark = f.dark && !film && !f.witch ? 1 : 0, witch = !film && f.witch;
    this.dim = lerp(this.dim ?? 0, dark, ease(dark ? 7 : 2, dt));
    const me = f.players[this.you], far = me.cls === 'archer' ? 0.72 : 1, eye = film ? film.focus : me; // eye: what the picture is about
    this.gloom = lerp(this.gloom || 0, film ? film.gloom : witch ? (witch.open ? 0 : witch.rage ? 1 : 0.62) : 0, ease(witch ? 1.6 : 6, dt)); this.bolt = Math.max(0, (this.bolt || 0) - dt * 3.2); const crack = this.bolt > 0 ? this.bolt * (0.55 + 0.45 * Math.sin(this.bolt * 34)) : 0, c0 = this.c0 || (this.c0 = new THREE.Color());
    // Evening first, and night by the time the Grave King comes. The weather drifts from one kind to the next
    const day = (this.day = evening(f.t ?? 999)), sky = witch || film ? DUEL : weather(f.seed || 0, f.t || 0), W = (this.air ||= { ...sky }); if (this.airFor !== f.seed) { this.airFor = f.seed; Object.assign(W, sky); }
    for (const k in W) W[k] = lerp(W[k], sky[k], ease(witch ? 1.2 : 0.28, dt)); const gone = this.snow.material.uniforms.uGone.value; gone.x += dt * W.fall; gone.y += dt * W.wind;
    this.snow.geometry.setDrawRange(0, Math.round(this.q.flakes * W.flakes)); this.snow.material.uniforms.uRain.value = W.rain; this.snow.material.uniforms.uTint.value.setRGB(0.55 + day * 0.4, 0.68 + day * 0.08, 0.95 - day * 0.1);
    this.dome.material.uniforms.uDay.value = day; this.dome.material.uniforms.uCloud.value = W.cloud; X.skyTint.value.setRGB(1 + day * 0.85, 1 + day * 0.28, 1 + day * 0.05);
    s.fog.density = lerp(FOG * W.fog, 0.05, this.dim) * far; s.fog.color.setHex(NIGHT).lerp(c0.setHex(0x9c7a86), day).lerp(c0.setHex(0x12061a), this.gloom).multiplyScalar(1 - this.dim * 0.88); // snow is bright: without lanterns it must go properly dark
    this.hemi.intensity = lerp((SKYLIGHT + day * 0.1) * W.light, 0.24, this.dim); this.moon.intensity = lerp((MOONLIGHT + day * 1.3) * W.light * (1 - W.cloud * 0.28), 0.32, this.dim); s.environmentIntensity = lerp(1.6, 0.25, this.dim); this.dome.material.uniforms.uDim.value = this.dim; this.dome.material.uniforms.uEvil.value = this.gloom; this.dome.material.uniforms.uBolt.value = crack;
    this.hemi.groundColor.setHex(0x3d475f).lerp(c0.setHex(0x6b5260), day); this.hemi.color.setHex(0x8fa6d8).lerp(c0.setHex(0xd9a9b4), day).lerp(c0.setHex(0x8a4ac0), this.gloom); this.moon.color.setHex(0xb9ccff).lerp(c0.setHex(0xffa766), day).lerp(c0.setHex(0xff6a7a), this.gloom); this.hemi.intensity = this.hemi.intensity * (1 - this.gloom * 0.35) + crack * 3.4; this.moon.intensity *= 1 - this.gloom * 0.45; X.tick(time); this.snow.material.uniforms.uDim.value = this.dim; this.snow.material.uniforms.uC.value.copy(this.cam.position); this.snow.material.uniforms.uH.value = this.r.domElement.height;

    if (!film) this.tend(f, dt); f.players.forEach((p, i) => this.drawHero(this.heroes[i], p, dt, time));
    this.heroes.forEach((h, i) => {
      const gone = f.players[i].st === 'ghost' && me.st !== 'ghost' && (f.phase === 'play' || f.phase === 'hunt') && !film || (!film && (f.players[i].st === 'safe' || witch?.i === i)); // the dead see each other
      h.root.visible = !gone && !f.players[i].hidden;
      if (h.tag) {
        const p = f.players[i], away = this.cam.position.distanceTo(h.root.position), show = !film && !gone && !p.hide && p.st !== 'ghost' && (!!witch || f.boss), big = show ? Math.min(2.4, Math.max(1, away / 9)) : 1, prey = f.lock === i ? 1.25 : 1, [back, fill] = h.life;
        h.tag.visible = !film && away < (this.dim > 0.5 ? 14 : 60); h.tag.scale.set(2.9 * big, 0.58 * big, 1); h.tag.position.y = 2.72 + 0.3 * big; back.visible = fill.visible = show; h.tag.material.depthTest = !show; h.tag.renderOrder = show ? 9 : 0;
        if (show) {
          const k = Math.min(1, Math.max(0, p.hp)), w = 1.35 * big * prey, t = 0.17 * big * prey, y = 2.66 + 0.04 * big; h.shown = lerp(h.shown ?? k, k, ease(10, dt)); const s1 = Math.max(0.001, h.shown);
          back.scale.set(w + 0.09 * big, t + 0.09 * big, 1); fill.scale.set(w * s1, t, 1); fill.center.x = 0.5 / s1; back.position.y = fill.position.y = y; // it shrinks towards its left end
          fill.material.color.setHex(k > 0.55 ? 0x39d67c : k > 0.28 ? 0xffc23c : 0xff4a3c); back.material.color.setHex(p.st === 'down' && Math.sin(time * 9) > 0 ? 0xb01812 : 0x05060f);
        }
      }
    });

    this.drawWitch(f, dt, time); this.drawStorm(f, dt, time);

    // Enemies
    const seen = new Set();
    for (const e of f.enemies) {
      if (this.taken.has(e.id)) continue; seen.add(e.id); // taken: in the Brute's hands
      let o = this.enemies.get(e.id);
      if (!o) { o = this.spawn(e.k); s.add(o.root); this.enemies.set(e.id, o); }
      if (e.k === 's') {
        o.lit = f.players.some((p) => p.st === 'up' && (p.x - e.x) ** 2 + (p.z - e.z) ** 2 < (p.light ? 14 : p.cls === 'archer' ? 11 : 6) ** 2)
          || (!f.dark && this.world.lanterns.some((l) => (l.x - e.x) ** 2 + (l.z - e.z) ** 2 < 81));
      }
      this.poseEnemy(o, e, dt, time); o.root.visible = !film;
    }
    for (const id of [...this.enemies.keys()]) if (!seen.has(id)) this.drop(id);
    this.dying = this.dying.filter((o) => { const p = o.root.position; R.poseKing(o, { x: p.x, z: p.z, y: this.floor(p.x, p.z), yaw: o.yaw }, dt, time); if (Math.random() < dt * 30) this.burst(p.x, this.floor(p.x, p.z) + Math.random() * 3.5, p.z, Math.random() < 0.5 ? 0x8a3cd6 : 0x4a5a3a, 5, 5, 0.26); if (o.do && o.do.t < 2.6) return true; s.remove(o.root); o.bones?.dispose(); return false; });

    this.prints.visible = this.stains.visible = !film; this.shade.visible = !this.moon.castShadow;
    if (this.shade.visible) {
      let n = 0; const m = this.shadeM || (this.shadeM = new THREE.Matrix4()), put = (x, z, r) => { if (n < 48) this.shade.setMatrixAt(n++, m.makeScale(r, 1, r).setPosition(x, this.floor(x, z) + 0.05, z)); };
      for (const h of this.heroes) if (h.root.visible && h.skinned === 'solid') { const p = h.root.position; put(p.x, p.z, 2.3); }
      for (const o of this.enemies.values()) if (o.root.visible) { const p = o.root.position; put(p.x, p.z, o.k === 'b' ? 7 : o.k === 'c' ? 3 : 2.1); }
      this.shade.count = n; this.shade.instanceMatrix.needsUpdate = true;
    }

    // Runes on the ground, shrines, crystals
    const ids = new Set(f.loose.map((l) => l[0]));
    for (const [id, x, z] of f.loose) {
      let o = this.looseMesh.get(id);
      if (!o) { o = M.runeStone(); o.scale.setScalar(1.3); s.add(o); this.looseMesh.set(id, o); }
      o.position.set(x, this.floor(x, z) + 1 + Math.sin(time * 2) * 0.12, z); o.rotation.y = time;
    }
    for (const [id, o] of this.looseMesh) if (!ids.has(id)) { s.remove(o); this.looseMesh.delete(id); }
    this.shrines.forEach((h, i) => {
      const v = f.shrines[i], open = v < 0;
      h.gem.rotation.y = time * (open ? 0.3 : 1 + v * 9); h.gem.position.y = open ? 1.35 : 2.1 + Math.sin(time * 2 + i) * 0.12 + v * 0.5;
      h.gem.material.color.setHex(open ? 0x3c4160 : 0xb46bff); h.gem.scale.setScalar(open ? 0.6 : 1 + v * 0.4);
    });
    for (const [id, x, z] of f.traces || []) { // where dark magic was used: only the ground remembers
      let o = this.traces.get(id); if (!o) { o = M.trace(this.circle); const t = this.tag('?', '#e2b8ff'); t.scale.set(4.2, 0.84, 1); t.position.y = 1.7; o.add(t); o.position.set(x, this.floor(x, z), z); s.add(o); this.traces.set(id, o); this.pillar(x, z, 1.4, 5, 0xa84dff, 0.9); }
      o.children[0].rotation.y = time * 0.7; o.children.at(-1).position.y = 1.7 + Math.sin(time * 2.2) * 0.12; if (Math.random() < dt * 9) { const a = Math.random() * 6.3, d = Math.random() * 1.1; this.rise1(x + Math.cos(a) * d, o.position.y + 0.1, z + Math.sin(a) * d, Math.random() < 0.6 ? 0x7a1fd1 : 0xc77dff, 1.5); }
    }
    for (const [id, o] of this.traces) if (!(f.traces || []).some((t) => t[0] === id)) { this.burst(o.position.x, o.position.y + 0.5, o.position.z, 0xa84dff, 14, 4, 0.14); s.remove(o); this.traces.delete(id); }
    (f.crystals || []).forEach(([x, z, got], i) => {
      let o = this.crystals[i];
      if (!o) { o = this.crystals[i] = M.darkCrystal(); o.position.set(x, height(x, z), z); s.add(o); }
      o.visible = !got;
    });

    // The portal mends itself block by block. In the duel it lies under the ground
    { const was = this.sunk || 0, k = (this.sunk = film || !witch ? 0 : lerp(was, witch.open ? 0 : 1, ease(witch.open ? 2.2 : 1.9, dt))); this.portal.root.position.y = height(0, 0) - k * 12; this.portal.root.visible = k < 0.97; if (Math.abs(k - was) > 0.002 && !film) { for (let n = 0; n < 3; n++) { const a = Math.random() * 6.3, d = 3 + Math.random() * 5; this.rise1(Math.cos(a) * d, height(0, 0) + 0.2, Math.sin(a) * d, n % 2 ? 0xe8f2ff : 0x7a1fd1, 2.4); } if (Math.random() < dt * 9) this.puff((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, 2); } }
    const P = this.portal, rep = f.repair / 100;
    this.evil = lerp(this.evil ?? 0, f.ritual ? 1 : 0, ease(3, dt));
    P.stones.forEach((q, i) => {
      if (!q.solid) q.k = lerp(q.k, rep * (P.stones.length - 4) > i - 2 + 0.2 ? 1 : 0, ease(3, dt)); else q.k = 1;
      const k = q.k * q.k * (3 - 2 * q.k);
      q.g.position.lerpVectors(q.fallen, q.home, k); q.g.position.y += Math.sin(k * Math.PI) * 1.6;
      q.g.rotation.set(q.tilt.x * (1 - k), q.tilt.y * (1 - k), lerp(q.tilt.z, q.rot, k));
      if (f.ritual && q.k > 0.9) q.g.position.x += Math.sin(time * 40 + i) * 0.05;
    });
    P.sockets.forEach((r, i) => { r.visible = i < f.runes; r.rotation.y = time * 0.8; });
    const need = f.ready ? 1 : rep * 0.6;
    if (witch && !witch.open) this.evil = Math.max(this.evil, 0.55);
    P.mat.uniforms.t.value = time; P.mat.uniforms.power.value = lerp(P.mat.uniforms.power.value, need, ease(2, dt)); P.mat.uniforms.evil.value = this.evil;
    this.gateGlow = (4 + rep * 14 + this.evil * 40) * (this.post ? (witch ? 0.35 : 0.7) : 1); // real glow is added later, so the lamp itself can be weaker

    // Shots, sparks and effects
    for (const [id, o] of this.shots) {
      o.x += o.vx * dt; o.z += o.vz * dt; o.left -= dt; o.o.position.set(o.x, this.floor(o.x, o.z) + 1.35, o.z); if (o.trail && Math.random() < dt * 60) this.bitList.push({ x: o.x, y: this.floor(o.x, o.z) + 1.35, z: o.z, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5, g: 0, life: 0.35, size: 0.1, color: o.trail });
      if (o.left <= -0.1) { s.remove(o.o); this.shots.delete(id); }
    }
    const m4 = this.m4 || (this.m4 = new THREE.Matrix4()), c = this.c || (this.c = new THREE.Color());
    for (let i = 0; i < STAINS; i++) if (this.stainAge[i] < 99) { const a = (this.stainAge[i] += dt), k = Math.max(0, Math.min(1, a * 6, 1 - (a - WET) / DRY)); this.stainFade.array[i] = k; if (a > WET + DRY) this.stainAge[i] = 99; this.stainFade.needsUpdate = true; }
    this.bitList = this.bitList.filter((b) => (b.life -= dt) > 0);
    for (let i = 0; i < BITS; i++) {
      const b = this.bitList[i];
      if (!b) { if (i >= (this.bitN || 0)) break; m4.makeScale(0, 0, 0); this.bits.setMatrixAt(i, m4); continue; }
      b.vy -= (b.g ?? 16) * dt; b.x += b.vx * dt; b.y = Math.max(this.floor(b.x, b.z) + 0.05, b.y + b.vy * dt); b.z += b.vz * dt;
      if (b.wet && b.vy < 0 && b.y < this.floor(b.x, b.z) + 0.07) { if (b.wet === 1) this.stain(b.kind, b.x, b.z, 0.09 + b.size * 1.3); b.wet = 0; b.life = 0.01; }
      const near = (b.x - this.cam.position.x) ** 2 + (b.y - this.cam.position.y) ** 2 + (b.z - this.cam.position.z) ** 2, z = b.size * 0.68 * Math.min(1, b.life * 3) * Math.min(1, near / 14); // none fly into the lens
      m4.makeScale(z, z, z).setPosition(b.x, b.y, b.z);
      this.bits.setMatrixAt(i, m4); this.bits.setColorAt(i, c.set(b.color));
    }
    this.bitN = this.bitList.length; this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true;
    this.effects = this.effects.filter((e) => { e.t += dt; if (e.t >= e.len) { s.remove(e.o); if (typeof e.end === 'function') e.end(); else { if (!e.end) e.o.geometry.dispose(); e.o.material.dispose(); } return false; } e.f(e.t / e.len); return true; });
    this.boom = Math.max(0, this.boom - dt * 110);
    if (this.boom > 0) { this.flash.color.setHex(0xff8a3c); this.flash.intensity = this.boom; } else { this.flash.color.setHex(this.evil > 0.4 ? 0xb03cff : 0x6fdcff); this.flash.position.set(0, 5.5, 2); this.flash.intensity = this.gateGlow * (1 - (this.sunk || 0)); }

    // Lamps: a few real lights move to whichever lanterns are nearest
    const flick = 1 - this.dim;
    this.glass.color.setHex(0xffc56b).multiplyScalar(0.12 + flick * 0.95);
    const order = this.lamps.map((o, i) => [o.distanceToSquared(film ? eye : this.heroes[this.you].root.position), i]).sort((a, b) => a[0] - b[0]);
    this.pool.forEach((l, i) => { const k = order[i][1]; l.position.copy(this.lamps[k]); l.intensity = (14 + Math.sin(time * 9 + k * 5) * 1.3) * flick * Math.min(1, (Math.sqrt(order[this.pool.length]?.[0] ?? 1e4) - Math.sqrt(order[i][0])) / 4); }); // fades out before it moves to another lantern
    this.halos.forEach((h, i) => { h.material.opacity = (0.5 + Math.sin(time * 7 + i * 3) * 0.05) * flick * Math.min(1, Math.max(0, (this.cam.position.distanceTo(h.position) - 3) / 3)); });

    // Camera behind the shoulder
    const { yaw, pitch } = f.cam, mine = witch?.i === this.you, dist = f.cam.dist + (mine ? 4.2 : witch && !film ? 1.6 : 0), cp = Math.cos(pitch), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const big = me.cls === 'brute' ? 1 : 0, side = mine ? 2.7 : 0.6 + big * 0.5, px = me.x + fz * -side, pz = me.z + fx * side, py = me.y + (mine ? 3.7 : 2.0 + big * 0.45 + (witch ? 0.35 : 0)); // room to see past those shoulders
    let near = 1; if (witch && Math.hypot(me.x, me.z) < witch.storm) while (near > 0.62 && Math.hypot(px - fx * cp * dist * near, pz - fz * cp * dist * near) > witch.storm - 0.8) near -= 0.04; // the camera stays inside the ring, closer and higher
    this.close = witch && !film ? lerp(this.close ?? 1, near, near < (this.close ?? 1) ? 1 : ease(5, dt)) : 1; const x = px - fx * cp * dist * this.close, z = pz - fz * cp * dist * this.close;
    this.cam.position.set(x, Math.max(py + Math.sin(pitch) * dist + (1 - this.close) * (mine ? 3 : 1.6), height(x, z) + 0.5), z);
    if (!film && f.shake > 0) this.cam.position.add(new THREE.Vector3((Math.random() - 0.5) * f.shake, (Math.random() - 0.5) * f.shake, 0));
    const wide = (this.fov || 62) + (film ? 0 : witch ? 5 + (this.fear || 0) * 7 + (mine && this.hag ? Math.min(6, Math.max(0, (this.hag.sp || 0) - 4) * 0.7) : 0) : 0); if (Math.abs(this.cam.fov - wide) > 0.05) { this.cam.fov = film ? this.cam.fov : lerp(this.cam.fov, wide, ease(3, dt)); this.cam.updateProjectionMatrix(); } // a wider view feels faster
    if (this.stop > 0 || this.cam.zoom !== 1) { this.stop = Math.max(0, (this.stop || 0) - dt); this.cam.zoom = film ? 1 : 1 + Math.min(0.07, this.stop * 0.45); this.cam.updateProjectionMatrix(); } // a good hit jolts the picture closer
    this.cam.lookAt(px + fx * 6, py - Math.sin(pitch) * 6, pz + fz * 6);
    if (mine && this.hag?.f?.bank && !film) this.cam.rotateZ(this.hag.f.bank * 0.05); // the picture leans with her
    if (film) film.camera(this.cam, f.shake);
    if (film) this.mine.position.set(eye.x + (this.cam.position.x - eye.x) * 0.3, eye.y + 2.6, eye.z + (this.cam.position.z - eye.z) * 0.3); else this.mine.position.set(me.x - fx, me.y + 2.8, me.z - fz);
    this.mine.intensity = film ? 16 * (1 - this.gloom * 0.6) : me.light ? 30 : 6; this.mine.distance = film ? 15 : me.light ? 24 : me.cls === 'archer' ? 19 : 13;
    this.aimMoon(eye);
    if (this.grass) this.grass.centre.set(eye.x, eye.z);
    this.mist.forEach((o, i) => { const wrap = (v, c) => c + ((((v - c) % 70) + 105) % 70) - 35, x = wrap(o.at[0] + time * (0.5 + (i % 3) * 0.2), eye.x), z = wrap(o.at[1] + time * 0.3, eye.z); o.position.set(x, height(x, z) + 0.9, z); o.material.opacity = 0.085 * Math.min(1, Math.max(0, (this.cam.position.distanceTo(o.position) - 5) / 9)) * Math.min(1, (36 - Math.hypot(x - eye.x, z - eye.z)) / 10); });
    this.dome.position.set(this.cam.position.x, 0, this.cam.position.z);
    this.motes.position.set(eye.x, height(eye.x, eye.z) + Math.sin(time * 0.4), eye.z); this.motes.rotation.y = time * 0.03;
    this.sea.position.y = 0.2 + Math.sin(time * 0.6) * 0.08;

    this.pace(dt);
    this.draw(s);
  }
  aimMoon(me) { // moves in whole shadow pixels, so shadow edges do not crawl as you walk
    const t = this.moon.target.position.set(me.x, me.y, me.z);
    if (this.q.shadow) {
      const px = (this.q.reach * 2) / this.q.shadow, side = this.side || (this.side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), X.MOON).normalize()), up = this.up || (this.up = new THREE.Vector3().crossVectors(X.MOON, this.side));
      const a = t.dot(side), b = t.dot(up); t.addScaledVector(side, Math.round(a / px) * px - a).addScaledVector(up, Math.round(b / px) * px - b);
    }
    this.moon.position.copy(t).addScaledVector(X.MOON, 55);
  }
  sharpness(ratio) {
    if (this.post) { this.post.sharp(ratio / this.maxSharp); this.ratio = ratio; } else { this.ratio = ratio; this.r.setPixelRatio(ratio); this.resize(); }
  }
  /** Times the finished picture on this device while the match loads, and starts with as many pixels as it can draw 60 times a second */
  calibrate(goal = 12.5) {
    if (!this.scene || document.hidden) return; const g = this.r.getContext(), px = new Uint8Array(4), now = () => performance.now();
    const run = (n) => { const t = now(); for (let i = 0; i < n; i++) this.draw(); this.r.setRenderTarget(null); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return (now() - t) / n; };
    const time = () => { run(2); return [run(4), run(4), run(4)].sort((x, y) => x - y)[1]; }; // several pictures at once, an even number: shadows are only drawn in every second one
    this.post?.finer(0); this.sharpness(this.maxSharp); for (const t = now(); now() - t < 450;) run(2); // a graphics card at rest runs slowly: wake it up, or the numbers come out twice too high
    const full = time(); this.top = this.maxSharp; this.probe = null; this.good = 0; this.took = [full];
    if (full < 5 && this.post) this.post.finer(4); if (full <= goal) return;
    const low = this.least; this.sharpness(low); const least = time(), k = (low / this.maxSharp) ** 2, per = Math.max(0.01, (full - least) / (1 - k)), rest = full - per; this.took.push(least);
    this.sharpness(Math.min(this.maxSharp, Math.max(least < 20 ? this.maxSharp * 0.8 : low, this.maxSharp * Math.sqrt(Math.max(0, goal - rest) / per)))); // a card that is still waking up looks slower than it is, so only a really slow one starts low if (least > 27) this.onSlow?.();
  }
  get least() { return Math.min(this.maxSharp, this.low ? Math.max(0.6, this.maxSharp * 0.375) : Math.max(0.65, this.maxSharp * 0.4)); }
  // Draws fewer pixels when frames come late, more again when there is room. A screen shows 60 or 30 and nothing between,
  // so a small step down can seem to do nothing: it keeps going down until frames come on time, then climbs back to what holds
  pace(dt) {
    if (dt > 0.2 || this.clock < (this.calm || 0)) return;
    const a = (this.times ||= []); a.push(dt); if (a.length < 60) return; this.times = [];
    const avg = a.reduce((x, y) => x + y, 0) / a.length, late = a.filter((d) => d > 1 / 60 * 1.45).length / a.length, p = this.probe; this.probe = null;
    if (p?.down && avg > p.avg * 0.98 && this.ratio <= this.least * 1.02) { this.sharpness(p.ratio); this.rest = this.clock + 45; if (avg > 1 / 27) this.onSlow?.(); return; } // fewer pixels did not help, or something holds it at 30: put them back
    if (p && !p.down && late > 0.12) { this.sharpness(p.ratio); this.top = p.ratio; this.good = 0; return; } // one step too far
    if (late > 0.15) { this.good = 0; if (this.clock > (this.rest || 0) && this.ratio > this.least * 1.02) { this.top = Math.min(this.top ?? this.maxSharp, this.ratio * 0.95); this.probe = { down: 1, avg: p?.down ? p.avg : avg, ratio: p?.down ? p.ratio : this.ratio }; this.sharpness(Math.max(this.least, this.ratio * 0.84)); } return; }
    if (late < 0.06 && ++this.good >= 4 && this.ratio < (this.top ?? this.maxSharp) * 0.99) { this.good = 0; this.probe = { ratio: this.ratio }; this.sharpness(Math.min(this.top ?? this.maxSharp, this.ratio * 1.1)); }
  }

  // Every figure side by side: ?scene=figures. One hero moving, as a strip of frames: &who=knight&do=run
  // (run, walk, back, side, jump, fight-run, or any name in rig.js CLIPS or HOLD), &turn=1.6 to see it from the side.
  figures() {
    const s = (this.scene = new THREE.Scene()), q = new URLSearchParams(location.search), act = q.get('do'), names = { b: 'The Grave King', w: 'The Witch', z: 'Zombie', c: 'Crawler', s: 'Shade' };
    s.background = new THREE.Color(0x1b2130); this.surround(s); X.tick(0);
    s.add(new THREE.HemisphereLight(0xc4d0ff, 0x3a342e, 1.6));
    const l = new THREE.DirectionalLight(0xfff2e0, 3.2); l.position.set(-6, 9, 9); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -13, right: 13, top: 8, bottom: -6 }); l.shadow.normalBias = 0.03; s.add(l);
    const rim = new THREE.DirectionalLight(0x86a8ff, 2.2); rim.position.set(5, 6, -9); s.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3a3f4a })); floor.receiveShadow = true; s.add(floor);
    const only = (q.get('face') || q.get('who'))?.split(','), all = [...Object.keys(HEROES), 'z', 'c', 's', 'b', 'w'].filter((k) => !only || only.includes(k)), N = act ? Number(q.get('n') || 8) : all.length, gap = Number(q.get('gap') || (act ? 1.9 : 2.1)), face = Math.PI + Number(q.get('turn') || 0.45);
    for (let i = 0; i < N; i++) {
      const k = act ? all[0] : all[i], big = k === 'b' || k === 'w', x = (i - (N - 1) / 2) * gap, o = HEROES[k] ? M.hero(k) : k === 'w' ? M.witch() : M.enemy(k); s.add(o.root);
      if (HEROES[k]) {
        if (k === 'archer') { o.nock = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.86), new THREE.MeshBasicMaterial({ color: 0xe8dcc0 })); o.body.add(o.nock); }
        const walk = { run: [6.5, 0], walk: [2, 0], back: [5, Math.PI], side: [6, -Math.PI / 2], jump: [5, 0], 'fight-run': [6, 0.6] }[act], C = R.CLIPS[act], p = { x: 0, y: 0, z: 0, yaw: face, st: 'up' }, len = C ? Math.min(C.len, Number(q.get('len') || 9)) : Number(q.get('len') || 1.6), dt = 1 / 60;
        const T = walk ? 1.2 + (i / N) * (act === 'walk' ? 1.05 : 0.5) : C ? (i / (N - 1)) * len * 0.98 : R.HOLD[act] ? (i / (N - 1)) * len : 1.5;
        if (C) { for (let t = 0; t < 0.6; t += dt) R.poseHero(o, p, dt, t, 0); R.play(o, act); if (act === 'cast_archer') o.aimT = 9; }
        for (let t = 0; t < T; t += dt) {
          if (walk) { const d = face + walk[1]; p.x -= Math.sin(d) * walk[0] * dt; p.z -= Math.cos(d) * walk[0] * dt; if (act !== 'run' && act !== 'walk' && act !== 'jump') o.aimT = 1; if (act === 'jump') p.y = Math.max(0, 8.4 * (t - 1.2) - 12 * (t - 1.2) ** 2) * (t > 1.2 ? 1 : 0); }
          if (R.HOLD[act]) { p.pose = act; if (act === 'down') p.st = 'down'; }
          R.poseHero(o, p, dt, t, 0);
        }
        o.root.position.x = x; o.root.position.z = 0;
      } else if (k === 'b') { const e = { x: 0, z: 0, y: 0, yaw: face }; o.age = 1; if (act) o.do = { k: act, t: 0, len: 3, hit: 1.15 }; for (let t = 0; t < (act ? (i / N) * 2.2 : 0.1); t += 1 / 60) R.poseKing(o, e, 1 / 60, t); if (!act) R.poseKing(o, e, 1 / 60, 1); o.root.position.x = x; } else if (k === 'w') { R.poseWitch(o, 3, 1.2, 1); o.root.position.x = x; o.root.rotation.y = face; o.root.scale.setScalar(1.5); }
      else { o.root.position.x = x; o.root.rotation.y = face; if (k === 'z') { o.armL.rotation.x = 1.3; o.armR.rotation.x = 1.1; } if (k === 's') o.armL.rotation.x = o.armR.rotation.x = 0.7; }
      if (!act && !q.get('zoom') && !q.get('face')) { const t = this.tag(names[k] || HEROES[k].label, '#ffffff'); t.position.set(x, -0.3, big ? 2.6 : 1.6); t.scale.set(2.4, 0.48, 1); s.add(t); }
    }
    const tall = all.some((k) => k === 'b') ? 5.6 : 2.6; this.cam.fov = 38; this.cam.position.set(0, tall * 0.7, Math.max(tall * 2.2, (N * gap * 1.05) / this.cam.aspect / 0.68)); this.cam.updateProjectionMatrix(); this.cam.lookAt(0, tall * 0.42, 0);
    if (q.get('zoom')) { const y = Number(q.get('zoom')), far = Number(q.get('far') || 5); this.cam.fov = 12; this.cam.position.set(0, y + 0.05, far); this.cam.updateProjectionMatrix(); this.cam.lookAt(0, y, 0); } // close to the faces
    if (q.get('face')) { // a portrait for the lobby and the vote. public/faces holds pictures of these: take them again after changing a face
      const k = q.get('face'), big = k === 'brute', c = document.createElement('canvas'), g = (c.width = c.height = 256, c.getContext('2d')), glow = g.createRadialGradient(128, 118, 10, 128, 128, 180), tint = new THREE.Color(M.HERO_COLOR[k]);
      glow.addColorStop(0, '#' + tint.clone().multiplyScalar(0.62).getHexString()); glow.addColorStop(1, '#' + tint.clone().multiplyScalar(0.1).getHexString()); g.fillStyle = glow; g.fillRect(0, 0, 256, 256); s.background = new THREE.CanvasTexture(c); s.background.colorSpace = THREE.SRGBColorSpace; floor.visible = false; l.position.set(-3, 2.6, 9); l.intensity = 3.3;
      s.traverse((o) => { if (o.userData.weapon) o.visible = false; }); const y = { wizard: 2.02, knight: 2.0, warrior: 1.98, archer: 1.96, healer: 1.96, assassin: 1.95 }[k] ?? 2.46, high = { wizard: 0.74, warrior: 0.78, brute: 0.86 }[k] ?? 0.62;
      this.cam.fov = 12; this.cam.position.set(0, y + 0.06, high / 2 / Math.tan((6 * Math.PI) / 180) + (big ? 0.5 : 0)); this.cam.updateProjectionMatrix(); this.cam.lookAt(0, y, 0);
    }
    this.draw(s);
  }
}
export { WALK_R };
