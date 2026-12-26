// PROTOTYPE - NOT FOR PRODUCTION
// Draws the island and everyone on it from plain numbers. Knows nothing about the network.
import * as THREE from 'three';
import { height, WALK_R, PLAZA_R } from '../shared/world.js';
import { HEROES } from '../config.js';
import * as M from './models.js';
import * as X from './surface.js';
import * as R from './rig.js';
import { Film } from './scenes.js';

const { lerp, ease } = R;
const turn = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const NIGHT = 0x43506b, FOG = 0.0145, SKYLIGHT = 1.0, MOONLIGHT = 2.2, PRINTS = 200;
// What each graphics level draws. A phone starts on mid.
const LEVEL = {
  low: { simple: true, shadow: 0, reach: 0, lamps: 1, grass: 0, meadow: 0, ratio: 1.1, mist: 0, flakes: 350 },
  mid: { simple: false, shadow: 1024, reach: 19, lamps: 1, grass: 3000, meadow: 40, ratio: 1.5, mist: 6, flakes: 750 },
  high: { simple: false, shadow: 2048, reach: 32, lamps: 2, grass: 8500, meadow: 60, ratio: 1.5, mist: 16, flakes: 1900 },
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
function runeCircle() { // the ring of signs under a spell
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#fff';
  for (const [r, w] of [[122, 3], [98, 2], [52, 2]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.lineWidth = 2; for (const o of [0, Math.PI / 3]) { g.beginPath(); for (let i = 0; i < 4; i++) g.lineTo(Math.cos(o + i * 2.0944) * 97, Math.sin(o + i * 2.0944) * 97); g.stroke(); }
  g.lineWidth = 3; for (let i = 0; i < 18; i++) { g.save(); g.rotate(i * 0.349); g.translate(0, -110); g.beginPath(); for (let k = 0; k < 4; k++) g.lineTo(((i * 7 + k * 5) % 9) - 4, ((i * 5 + k * 7) % 13) - 6); g.stroke(); g.restore(); }
  return new THREE.CanvasTexture(c);
}
function fadeUp() { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'), d = g.createImageData(64, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const k = (y / 63) ** 1.6 * (0.62 + 0.38 * Math.sin(x * 0.59) * Math.sin(x * 1.37 + 1)), o = (y * 64 + x) * 4; d.data[o] = d.data[o + 1] = d.data[o + 2] = 255; d.data[o + 3] = 255 * k; } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t; }

export class View {
  constructor(canvas, level) {
    this.level = level; this.q = LEVEL[level]; const low = (this.low = level !== 'high');
    X.setSimple(this.q.simple); M.setup(low);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: level !== 'low', powerPreference: 'high-performance' });
    this.maxRatio = this.q.ratio;
    this.ratio = Math.min(devicePixelRatio || 1, this.maxRatio);
    this.r.setPixelRatio(this.ratio);
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.3;
    this.r.shadowMap.enabled = !!this.q.shadow;
    this.r.shadowMap.type = THREE.PCFShadowMap;
    this.cam = new THREE.PerspectiveCamera(62, 1, 0.1, 420);
    this.dot = softDot(); this.circle = runeCircle(); this.fadeUp = fadeUp(); this.film = null;
    this.slow = 0;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas); // iPhones report the new size late when turned
  }
  resize() {
    const w = Math.max(1, this.r.domElement.clientWidth), h = Math.max(1, this.r.domElement.clientHeight);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.fov = w < h ? 76 : 62;
    this.cam.updateProjectionMatrix();
  }
  floor(x, z) { return height(x, z) + steps(x, z); }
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
  build(world, players, you) {
    this.clear(); this.film = null; this.bolt = 0; this.gloom = 0; this.dying = []; this.resize();
    const s = (this.scene = new THREE.Scene());
    this.world = world; this.you = you;
    s.fog = new THREE.FogExp2(NIGHT, FOG);
    this.dome = X.sky(); s.add(this.dome); this.surround(s); this.lights(s);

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
    const ground = new THREE.Mesh(g, X.groundMaterial()); ground.receiveShadow = true;
    this.sea = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2), X.seaMaterial());
    this.sea.position.y = 0.2;
    s.add(ground, this.sea);
    this.trash = [ground, this.sea];
    this.grass = null;
    if (this.q.grass) { const map = X.groundMap(path); this.grass = X.grass(this.q.grass, this.q.meadow, map); s.add(this.grass); this.trash.push(this.grass, { geometry: map }); }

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

    this.heroes = players.map((pl, i) => this.addHero(pl, i !== you));
    this.enemies = new Map(); this.looseMesh = new Map(); this.shots = new Map(); this.crystals = [];
    this.effects = [];
    this.bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62), new THREE.MeshBasicMaterial({ color: 0xffffff }), 260);
    this.bits.frustumCulled = false;
    this.bitList = [];
    for (let i = 0; i < 260; i++) { this.bits.setMatrixAt(i, m4.makeScale(0, 0, 0)); this.bits.setColorAt(i, c.set(0xffffff)); }
    s.add(this.bits);
    // Low mist, slowly sliding over the ground
    this.mist = Array.from({ length: this.q.mist }, (_, i) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.dot, color: 0x8b9cc0, transparent: true, opacity: 0.085, depthWrite: false })); o.scale.set(15 + (i % 4) * 4, 3.2 + (i % 3), 1); o.at = [(i * 37.7) % 70, (i * 23.3) % 70]; s.add(o); return o; });
    this.snow = X.snowfall(this.q.flakes); s.add(this.snow); this.trash.push(this.snow);
    // Footprints: the newest replaces the oldest
    this.prints = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a3650, transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -60 }), PRINTS);
    this.prints.frustumCulled = false; this.printN = 0; for (let i = 0; i < PRINTS; i++) this.prints.setMatrixAt(i, m4.makeScale(0, 0, 0));
    s.add(this.prints); this.trash.push(this.prints);
    // A soft patch of shade under everyone, for when real shadows are off
    this.shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.dot, color: 0x070b18, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -80 }), 48);
    this.shade.frustumCulled = false; s.add(this.shade); this.trash.push(this.shade);
    // Curse motes drifting over the island
    const mp = []; for (let i = 0; i < (this.low ? 50 : 110); i++) mp.push((Math.random() - 0.5) * 70, Math.random() * 9, (Math.random() - 0.5) * 70);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
    this.motes = new THREE.Points(mg, new THREE.PointsMaterial({ map: this.dot, color: 0xb98bff, size: 0.16, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.add(this.motes);
  }
  clear() {
    if (!this.scene) return;
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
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
    const h = M.hero(p.cls);
    h.cls = p.cls; h.slide = { x: 0, z: 0 }; h.swings = 0;
    if (p.cls === 'archer') { h.nock = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.86), new THREE.MeshBasicMaterial({ color: 0xe8dcc0 })); h.nock.visible = false; h.body.add(h.nock); }
    if (tagged) { h.tag = this.tag(p.name, M.HERO_COLOR[p.cls]); h.root.add(h.tag); }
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
  trim() { if (this.bitList.length > 260) this.bitList.splice(0, this.bitList.length - 260); }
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
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), o = new THREE.Group(), b = h.body.clone();
    b.traverse((c) => { if (c.isMesh) { c.material = m; c.castShadow = c.receiveShadow = false; } }); o.position.copy(h.root.position); o.rotation.copy(h.root.rotation); o.add(b);
    this.add(o, 0.38, (k) => { m.opacity = (1 - k) * 0.42; }, () => m.dispose());
  }
  skin(h, kind) { // solid, ghost, or a shade while hidden
    if (h.skinned === kind) return; h.skinned = kind;
    const mat = kind === 'solid' ? null : new THREE.MeshBasicMaterial(kind === 'ghost' ? { color: 0x9fd8ff, transparent: true, opacity: 0.28, depthWrite: false } : { color: 0x59606e, transparent: true, opacity: 0.36, depthWrite: false });
    h.body.traverse((m) => { if (!m.isMesh) return; m.userData.own ||= m.material; m.material = mat || m.userData.own; m.castShadow = !mat; });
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
  attack(i, yaw) {
    const h = this.heroes[i], a = HEROES[h.cls].attack; h.face = yaw; h.faceT = 0.38; h.aimT = 1.3; h.sinceShot = 0;
    const n = (h.swings = h.lastSwing > this.clock - 1.4 ? h.swings + 1 : 0); h.lastSwing = this.clock;
    const set = { knight: 3, warrior: 2, wizard: 2, healer: 2, assassin: 3 }[h.cls]; if (set) R.play(h, (h.cls === 'healer' ? 'wizard' : h.cls) + ((n % set) + 1));
    if (a.type !== 'melee') return;
    const c = { warrior: 0xffb08a, knight: 0xbfe0ff, assassin: 0xe8ecf6 }[h.cls], k = n % set;
    setTimeout(() => this.scene && this.slash(i, yaw, a.reach, c, k === 1 ? -1 : 1, h.cls === 'warrior' ? (k ? 0.12 : 1.1) : h.cls === 'assassin' ? (k === 2 ? 1.0 : k ? -0.4 : 0.4) : k === 2 ? 0.9 : k ? 0.22 : -0.22), h.cls === 'warrior' ? 110 : 60);
  }
  // ---- Special moves: the wind-up, then the thing itself ----
  cast(i, yaw) {
    const h = this.heroes[i], p = h.root.position, c = { wizard: 0xff8a3c, healer: 0xffd97a, archer: 0x7dffa8, warrior: 0xff7a4a, knight: 0x6fb4ff, assassin: 0x9aa4b8 }[h.cls], wind = HEROES[h.cls].special.wind;
    R.play(h, 'cast_' + h.cls); h.face = yaw; h.faceT = wind + 0.5; h.aimT = 1.3 + wind;
    if (h.cls === 'wizard' || h.cls === 'healer') this.sign(p.x, p.z, h.cls === 'healer' ? 2.2 : 1.7, c, 1.2);
    if (h.cls === 'assassin') this.puff(p.x, p.z, 1.1);
    for (let k = 0; k < 14 && h.cls !== 'knight' && h.cls !== 'assassin'; k++) { const a = Math.random() * 6.3, d = 1.2 + Math.random() * 1.2; setTimeout(() => this.scene && this.drawIn(p.x + Math.cos(a) * d, p.y + 0.3 + Math.random() * 2, p.z + Math.sin(a) * d, p.x, p.y + (h.cls === 'archer' ? 1.5 : 2.6), p.z, c), k * wind * 40); }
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
  revived(a, b) { // the fallen hero climbs up, the friend pulls
    const h = this.heroes[a], q = this.heroes[b], p = h.root.position; R.play(h, 'rise'); if (b !== a) { R.play(q, 'helpup'); q.helpT = 0.95; q.helps = a; }
    this.sign(p.x, p.z, 1.8, 0x8dffb0, 1.1); this.ring(p.x, p.z, 3, 0x8dffb0, 0.7); for (let k = 0; k < 22; k++) this.rise1(p.x + (Math.random() - 0.5) * 1.6, p.y + 0.2, p.z + (Math.random() - 0.5) * 1.6, k % 3 ? 0x8dffb0 : 0xffffff, 2.8);
  }
  // ---- The Frost King ----
  kingDo(id, k, len, hit) { const o = this.enemies.get(id); if (o) o.do = { k, t: 0, len, hit }; return o; }
  hurl(id, x, z, r, len) {
    const o = this.kingDo(id, 'hurl', 1.7); this.mark(x, z, r, len); if (!o) return;
    const g = new THREE.IcosahedronGeometry(0.75, 1), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9cc8e4, roughness: 0.25, flatShading: true })), from = new THREE.Vector3(); m.castShadow = true;
    this.add(m, len, (k) => { const t = Math.max(0, (k - 0.52) / 0.48); if (!t) o.elbowR.localToWorld(from.set(0, -1.75, -0.1)); m.position.set(lerp(from.x, x, t), lerp(from.y, this.floor(x, z), t) + Math.sin(t * Math.PI) * 4.5, lerp(from.z, z, t)); m.scale.setScalar(Math.min(1, k * 5)); m.rotation.set(k * 9, k * 7, 0); });
  }
  quake(x, z, r) { const y = this.floor(x, z); this.ring(x, z, r * 1.25, 0xbfeaff, 0.55); this.burst(x, y + 0.3, z, 0xbfe6ff, 26, 9, 0.3); this.burst(x, y + 0.2, z, 0xe8f2ff, 14, 5, 0.2); this.puff(x, z, 2.6); for (let i = 0; i < 9; i++) { const a = i * 0.7 + x, d = r * (0.35 + (i % 3) * 0.22), o = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.3 + (i % 3) * 0.4, 5), new THREE.MeshStandardMaterial({ color: 0x9fd0ee, roughness: 0.2, flatShading: true })); o.position.set(x + Math.cos(a) * d, y, z + Math.sin(a) * d); o.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); this.add(o, 1.5, (k) => { o.position.y = y + 0.35 - Math.max(0, k - 0.55) * 4 - (1 - Math.min(1, k * 14)) * 1.6; }); } }
  kingFalls(id) { const o = this.enemies.get(id); if (!o) return; this.enemies.delete(id); o.do = { k: 'die', t: 0, len: 9 }; this.dying.push(o); const p = o.root.position; this.ring(p.x, p.z, 16, 0xbfeaff, 1); this.pillar(p.x, p.z, 2.4, 14, 0x9fe8ff, 1.2); }
  rise(id, x, z) { this.burst(x, height(x, z) + 0.2, z, 0x4a3a5e, 9, 4, 0.22); this.born = this.born || new Map(); this.born.set(id, 0); }
  die(id, x, z, k) {
    this.burst(x, height(x, z) + 1, z, k === 'zombie' ? 0x8fb46b : k === 'crawler' ? 0xb0475c : 0x8a5cd6, 14, 5, 0.2);
    this.drop(id);
  }
  drop(id) { const e = this.enemies.get(id); if (e) { this.scene.remove(e.root); this.enemies.delete(id); } }
  hit(id) { const e = this.enemies.get(id); if (e) { e.pop = 0.16; this.burst(e.root.position.x, e.root.position.y + 1.1, e.root.position.z, 0xffffff, 3, 3, 0.09); } }

  // ---- Every frame ---------------------------------------------------------------------------------
  drawHero(h, p, dt, time) {
    if (p.act !== 'revive' && !(h.helpT > 0)) { h.slide.x *= 1 - ease(5, dt); h.slide.z *= 1 - ease(5, dt); }
    h.helpT = Math.max(0, (h.helpT || 0) - dt);
    const x = p.x + h.slide.x, z = p.z + h.slide.z, ground = this.floor(x, z), y = this.film ? p.y : p.y + ground - height(p.x, p.z), q = { ...p, x, y, z };
    R.poseHero(h, q, dt, time, ground);
    h.rune.visible = !!p.carry; h.rune.position.y = 0.34 + Math.sin(time * 3) * 0.05;
    h.dome.visible = !!p.shield; h.dome.rotation.y = 0; h.dome.material.opacity = 0.17 + Math.sin(time * 8) * 0.05; h.dome.scale.setScalar(Math.max(0.05, h.wall || 0));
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
    if (o.k === 'b') { R.poseKing(o, { ...e, y: this.floor(e.x, e.z) }, dt, time); if (o.stomped) { this.puff(e.x, e.z, 1.5); this.onStomp?.(e.x, e.z); } return; }
    const sp = dt > 0 ? Math.min(9, Math.hypot(e.x - (o.px ?? e.x), e.z - (o.pz ?? e.z)) / dt) : 0;
    o.px = e.x; o.pz = e.z;
    o.sp = lerp(o.sp || 0, sp, ease(10, dt)); o.walk = (o.walk || o.root.id) + o.sp * dt * (o.k === 'c' ? 2.6 : 2.1);
    o.age = Math.min(1, (o.age ?? 0) + dt * 1.5);
    o.swing = Math.max(0, (o.swing || 0) - dt); o.pop = Math.max(0, (o.pop || 0) - dt);
    o.root.position.set(e.x, this.floor(e.x, e.z) - (1 - o.age) * 2.2, e.z);
    o.root.rotation.y = o.yaw = turn(o.yaw ?? e.yaw, e.yaw, ease(10, dt));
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
  }
  frame(f) {
    const { dt, time } = f, s = this.scene; if (!s) return;
    this.clock = time; const film = this.film; if (film) film.step(dt, f);
    const dark = f.dark && !film ? 1 : 0;
    this.dim = lerp(this.dim ?? 0, dark, ease(dark ? 7 : 2, dt));
    const me = f.players[this.you], far = me.cls === 'archer' ? 0.72 : 1, eye = film ? film.focus : me; // eye: what the picture is about
    this.gloom = lerp(this.gloom || 0, film ? film.gloom : 0, ease(6, dt)); this.bolt = Math.max(0, (this.bolt || 0) - dt * 3.2); const crack = this.bolt > 0 ? this.bolt * (0.55 + 0.45 * Math.sin(this.bolt * 34)) : 0, c0 = this.c0 || (this.c0 = new THREE.Color());
    s.fog.density = lerp(FOG, 0.05, this.dim) * far; s.fog.color.setHex(NIGHT).lerp(c0.setHex(0x12061a), this.gloom).multiplyScalar(1 - this.dim * 0.88); // snow is bright: without lanterns it must go properly dark
    this.hemi.intensity = lerp(SKYLIGHT, 0.24, this.dim); this.moon.intensity = lerp(MOONLIGHT, 0.32, this.dim); s.environmentIntensity = lerp(1.6, 0.25, this.dim); this.dome.material.uniforms.uDim.value = this.dim; this.dome.material.uniforms.uEvil.value = this.gloom; this.dome.material.uniforms.uBolt.value = crack;
    this.hemi.color.setHex(0x8fa6d8).lerp(c0.setHex(0x8a4ac0), this.gloom); this.moon.color.setHex(0xb9ccff).lerp(c0.setHex(0xff6a7a), this.gloom); this.hemi.intensity = this.hemi.intensity * (1 - this.gloom * 0.35) + crack * 3.4; this.moon.intensity *= 1 - this.gloom * 0.45; X.tick(time); this.snow.material.uniforms.uDim.value = this.dim; this.snow.material.uniforms.uC.value.copy(this.cam.position); this.snow.material.uniforms.uH.value = this.r.domElement.height;

    if (!film) this.tend(f, dt); f.players.forEach((p, i) => this.drawHero(this.heroes[i], p, dt, time));
    this.heroes.forEach((h, i) => {
      const gone = f.players[i].st === 'ghost' && me.st !== 'ghost' && f.phase === 'play' && !film; // the dead see each other
      h.root.visible = !gone && !f.players[i].hidden;
      if (h.tag) h.tag.visible = !film &&  this.cam.position.distanceTo(h.root.position) < (this.dim > 0.5 ? 14 : 60);
    });

    // Enemies
    const seen = new Set();
    for (const e of f.enemies) {
      seen.add(e.id);
      let o = this.enemies.get(e.id);
      if (!o) { o = M.enemy(e.k); s.add(o.root); this.enemies.set(e.id, o); }
      if (e.k === 's') {
        o.lit = f.players.some((p) => p.st === 'up' && (p.x - e.x) ** 2 + (p.z - e.z) ** 2 < (p.light ? 14 : p.cls === 'archer' ? 11 : 6) ** 2)
          || (!f.dark && this.world.lanterns.some((l) => (l.x - e.x) ** 2 + (l.z - e.z) ** 2 < 81));
      }
      this.poseEnemy(o, e, dt, time); o.root.visible = !film;
    }
    for (const id of [...this.enemies.keys()]) if (!seen.has(id)) this.drop(id);
    this.dying = this.dying.filter((o) => { const p = o.root.position; R.poseKing(o, { x: p.x, z: p.z, y: this.floor(p.x, p.z), yaw: o.yaw }, dt, time); if (Math.random() < dt * 30) this.burst(p.x, this.floor(p.x, p.z) + Math.random() * 3.5, p.z, 0xbfe6ff, 5, 5, 0.26); if (o.do && o.do.t < 2.6) return true; s.remove(o.root); return false; });

    this.prints.visible = !film; this.shade.visible = !this.moon.castShadow;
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
    (f.crystals || []).forEach(([x, z, got], i) => {
      let o = this.crystals[i];
      if (!o) { o = this.crystals[i] = M.darkCrystal(); o.position.set(x, height(x, z), z); s.add(o); }
      o.visible = !got;
    });

    // The portal mends itself block by block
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
    P.mat.uniforms.t.value = time; P.mat.uniforms.power.value = lerp(P.mat.uniforms.power.value, need, ease(2, dt)); P.mat.uniforms.evil.value = this.evil;
    this.gateGlow = 4 + rep * 14 + this.evil * 40;

    // Shots, sparks and effects
    for (const [id, o] of this.shots) {
      o.x += o.vx * dt; o.z += o.vz * dt; o.left -= dt; o.o.position.set(o.x, this.floor(o.x, o.z) + 1.35, o.z); if (o.trail && Math.random() < dt * 60) this.bitList.push({ x: o.x, y: this.floor(o.x, o.z) + 1.35, z: o.z, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5, g: 0, life: 0.35, size: 0.1, color: o.trail });
      if (o.left <= -0.1) { s.remove(o.o); this.shots.delete(id); }
    }
    const m4 = this.m4 || (this.m4 = new THREE.Matrix4()), c = this.c || (this.c = new THREE.Color());
    this.bitList = this.bitList.filter((b) => (b.life -= dt) > 0);
    for (let i = 0; i < 260; i++) {
      const b = this.bitList[i];
      if (!b) { if (i >= (this.bitN || 0)) break; m4.makeScale(0, 0, 0); this.bits.setMatrixAt(i, m4); continue; }
      b.vy -= (b.g ?? 16) * dt; b.x += b.vx * dt; b.y = Math.max(this.floor(b.x, b.z) + 0.05, b.y + b.vy * dt); b.z += b.vz * dt;
      const z = b.size * 0.68 * Math.min(1, b.life * 3); m4.makeScale(z, z, z).setPosition(b.x, b.y, b.z);
      this.bits.setMatrixAt(i, m4); this.bits.setColorAt(i, c.set(b.color));
    }
    this.bitN = this.bitList.length; this.bits.instanceMatrix.needsUpdate = true; this.bits.instanceColor.needsUpdate = true;
    this.effects = this.effects.filter((e) => { e.t += dt; if (e.t >= e.len) { s.remove(e.o); if (typeof e.end === 'function') e.end(); else { if (!e.end) e.o.geometry.dispose(); e.o.material.dispose(); } return false; } e.f(e.t / e.len); return true; });
    this.boom = Math.max(0, this.boom - dt * 110);
    if (this.boom > 0) { this.flash.color.setHex(0xff8a3c); this.flash.intensity = this.boom; } else { this.flash.color.setHex(this.evil > 0.4 ? 0xb03cff : 0x6fdcff); this.flash.position.set(0, 5.5, 2); this.flash.intensity = this.gateGlow; }

    // Lamps: a few real lights move to whichever lanterns are nearest
    const flick = 1 - this.dim;
    this.glass.color.setHex(0xffc56b).multiplyScalar(0.12 + flick * 0.95);
    const order = this.lamps.map((o, i) => [o.distanceToSquared(film ? eye : this.heroes[this.you].root.position), i]).sort((a, b) => a[0] - b[0]);
    this.pool.forEach((l, i) => { const k = order[i][1]; l.position.copy(this.lamps[k]); l.intensity = (14 + Math.sin(time * 9 + k * 5) * 1.3) * flick * Math.min(1, (Math.sqrt(order[this.pool.length]?.[0] ?? 1e4) - Math.sqrt(order[i][0])) / 4); }); // fades out before it moves to another lantern
    this.halos.forEach((h, i) => { h.material.opacity = (0.5 + Math.sin(time * 7 + i * 3) * 0.05) * flick * Math.min(1, Math.max(0, (this.cam.position.distanceTo(h.position) - 3) / 3)); });

    // Camera behind the shoulder
    const { yaw, pitch } = f.cam, dist = f.cam.dist, cp = Math.cos(pitch), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const px = me.x + fz * -0.6, pz = me.z + fx * 0.6, py = me.y + 2.0;
    const x = px - fx * cp * dist, z = pz - fz * cp * dist;
    this.cam.position.set(x, Math.max(py + Math.sin(pitch) * dist, height(x, z) + 0.5), z);
    if (!film && f.shake > 0) this.cam.position.add(new THREE.Vector3((Math.random() - 0.5) * f.shake, (Math.random() - 0.5) * f.shake, 0));
    this.cam.lookAt(px + fx * 6, py - Math.sin(pitch) * 6, pz + fz * 6);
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
    this.r.render(s, this.cam);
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
    this.ratio = ratio; this.r.setPixelRatio(ratio); this.resize(); this.slow = 0;
    this.moon.castShadow = !!this.q.shadow && ratio >= 1;
  }
  pace(dt) { // draw fewer pixels when the device cannot keep up
    if (dt > 0.2) return;
    this.avg = lerp(this.avg ?? 1 / 60, dt, 0.03);
    this.slow = this.avg > 1 / 38 ? this.slow + dt : 0;
    if (this.capped || this.slow < 2.5) return;
    if (this.tried && this.avg > this.tried.avg * 0.93) { // fewer pixels did not help: put them back
      this.capped = true; this.sharpness(this.tried.ratio);
      if (this.avg > 1 / 27) this.onSlow?.(); // battery savers hold a phone at 30, which is fine; slower than that starts lower next time
    } else if (this.ratio > 0.7) { this.tried = { avg: this.avg, ratio: this.ratio }; this.sharpness(Math.max(0.7, this.ratio * 0.75)); }
    else { this.capped = true; this.onSlow?.(); }
  }

  // Every figure side by side: ?scene=figures. One hero moving, as a strip of frames: &who=knight&do=run
  // (run, walk, back, side, jump, fight-run, or any name in rig.js CLIPS or HOLD), &turn=1.6 to see it from the side.
  figures() {
    const s = (this.scene = new THREE.Scene()), q = new URLSearchParams(location.search), act = q.get('do'), names = { b: 'The Frost King', w: 'The Witch', z: 'Zombie', c: 'Crawler', s: 'Shade' };
    s.background = new THREE.Color(0x1b2130); this.surround(s); X.tick(0);
    s.add(new THREE.HemisphereLight(0xc4d0ff, 0x3a342e, 1.6));
    const l = new THREE.DirectionalLight(0xfff2e0, 3.2); l.position.set(-6, 9, 9); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); Object.assign(l.shadow.camera, { left: -13, right: 13, top: 8, bottom: -6 }); l.shadow.normalBias = 0.03; s.add(l);
    const rim = new THREE.DirectionalLight(0x86a8ff, 2.2); rim.position.set(5, 6, -9); s.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 40).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x3a3f4a })); floor.receiveShadow = true; s.add(floor);
    const only = q.get('who')?.split(','), all = [...Object.keys(HEROES), 'z', 'c', 's', 'b', 'w'].filter((k) => !only || only.includes(k)), N = act ? Number(q.get('n') || 8) : all.length, gap = Number(q.get('gap') || (act ? 1.9 : 2.1)), face = Math.PI + Number(q.get('turn') || 0.45);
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
      if (!act) { const t = this.tag(names[k] || HEROES[k].label, '#ffffff'); t.position.set(x, -0.3, big ? 2.6 : 1.6); t.scale.set(2.4, 0.48, 1); s.add(t); }
    }
    const tall = all.some((k) => k === 'b') ? 5.6 : 2.6; this.cam.fov = 38; this.cam.position.set(0, tall * 0.7, Math.max(tall * 2.2, (N * gap * 1.05) / this.cam.aspect / 0.68)); this.cam.updateProjectionMatrix(); this.cam.lookAt(0, tall * 0.42, 0);
    this.r.render(s, this.cam);
  }
}
export { WALK_R };
