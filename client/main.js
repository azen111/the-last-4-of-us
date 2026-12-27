import '../config.js';
import { HEROES, WITCH, LEVELS as HARD } from '../config.js';
import { buildWorld, stepBody, duelBody, flyBody, ringed, STEP } from '../shared/world.js';
import { View } from './view.js';
import { HERO_COLOR } from './models.js';
import * as H from './hud.js';
import * as A from './audio.js';
import * as C from './controls.js';
const { $ } = H;

const query = new URLSearchParams(location.search);
// Many Android phones also claim to have a mouse, so what the device says is only a first guess:
// a finger on the glass always brings up the touch controls.
const forced = query.has('touch');
const handheld = forced || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && matchMedia('(pointer: coarse)').matches);
let mobile = false;
const setMobile = (on) => { mobile = on; document.body.classList.toggle('mobile', on); };
setMobile(handheld);
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !mobile) setMobile(true); else if (e.pointerType === 'mouse' && mobile && !handheld) setMobile(false); }, true);
const iphone = /iPhone|iPod/.test(navigator.userAgent), app = !!navigator.standalone; // app: opened from an iPhone's Home Screen
// An iPhone may close a Home Screen app in the background, so there the seat must outlive the page
const store = (() => { try { const s = app ? localStorage : sessionStorage; s.setItem('x', '1'); return s; } catch { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: (k) => { delete m[k]; } }; } })();
const saved = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
// Graphics: 'auto' starts from the device and remembers if that turned out too slow
const LEVELS = ['low', 'mid', 'high'], gfx = saved('l4gfx', 'auto');
const auto = Math.min(handheld ? 1 : 2, Number(saved('l4level', 2)));
const view = new View($('view'), LEVELS.includes(gfx) ? gfx : LEVELS[auto]);
view.onSlow = () => { if (gfx === 'auto' && auto > 0) save('l4level', auto - 1); };

const G = { ws: null, code: '', room: null, on: false, players: [], you: 0, world: null, snaps: [], last: null, body: null, pend: [], seq: 0, acc: 0, err: { x: 0, y: 0, z: 0 }, offset: null, shake: 0, over: false, time: 0, begun: 0, held: false, lag: 0.12, late: [], play: null };
const cam = { yaw: 0, pitch: 0.13, dist: handheld ? 6.5 : 6.2 };
const keys = {}, pad = { x: 0, z: 0, attack: false, special: false, use: false, jump: false, tap: { attack: 0, special: 0, jump: 0 } };
let sens = Number(saved('l4sens', 1)) || 1, muted = saved('l4mute', '0') === '1';
window.game = { get scene() { return query.get('scene') === 'figures' ? 'figures' : G.on ? 'play' : 'menu'; }, get state() { return G.last; }, G, cam, view };

// ---- Connection -----------------------------------------------------------------------------------
const send = (o) => { if (G.ws && G.ws.readyState === 1) G.ws.send(JSON.stringify(o)); };
let retry = 0, returning = false; // returning: going back in by itself, so a room that is gone is no error
function connect(hello) {
  const ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
  G.ws = ws;
  ws.onopen = () => { retry = 0; $('net').hidden = true; send(hello); };
  ws.onmessage = (e) => { if (G.ws === ws) handle(JSON.parse(e.data)); };
  ws.onclose = (e) => {
    if (G.ws !== ws) return;
    G.ws = null;
    if (!G.room) { if (!$('err').textContent) $('err').textContent = 'Could not reach the server. Try again.'; return; }
    if (e.code === 4000) { goHome('This game was opened in another tab.'); return; }
    if (retry++ > 12) { goHome('Lost the connection to the server.'); return; }
    $('net').hidden = false;
    setTimeout(() => { if (!G.ws && G.room) connect({ k: 'join', code: G.code, name: name(), token: store.getItem('tok' + G.code) }); }, Math.min(4000, 500 * retry));
  };
}
const name = () => $('name').value.trim() || 'Hero';
function goHome(msg = '') {
  const ws = G.ws; G.ws = null; G.room = null; G.on = false; G.begun++; G.built = null; H.loaded(); closeFilm(); if (ws) ws.close();
  A.music(0); $('net').hidden = true; H.show('menu'); $('err').textContent = msg; if (document.pointerLockElement) document.exitPointerLock();
}
function handle(m) {
  if (m.k === 's') return snapshot(m);
  if (m.k === 'ev') { for (const e of m.e) event(...e); return; }
  if (m.k === 'joined' && m.fresh !== 1) { goHome(/^(localhost|[\d.]+)$/.test(location.hostname) ? 'This is an old copy of the game that is still running. Close its window, start the game again, and open the new address.' : 'The game is being updated right now. Wait a minute, then reload this page.'); return; }
  if (m.k === 'joined') { returning = false; G.code = m.code; store.setItem('tok' + m.code, m.token); store.setItem('room', m.code); history.replaceState(null, '', '?' + new URLSearchParams({ ...(query.has('touch') && { touch: 1 }), room: m.code })); }
  if (m.k === 'room') { G.room = m; if (!m.playing) { G.on = false; G.begun++; G.built = null; H.loaded(); closeFilm(); setTimeout(() => view.prepare(), 400); H.lobby(m, (c) => send({ k: 'pick', c }), (v) => send({ k: 'level', v })); H.show('lobby'); turnScreen(); if (document.pointerLockElement) document.exitPointerLock(); } }
  if (m.k === 'start') begin(m);
  if (m.k === 'ready') H.readied(m.r);
  if (m.k === 'count') { G.count = performance.now() / 1000 + m.n; counting(); }
  if (m.k === 'go') begun();
  if (m.k === 'chat') H.chatLine({ ...m, color: G.players[m.i] && HERO_COLOR[G.players[m.i].cls] });
  if (m.k === 'err') { if (returning) { returning = false; store.removeItem('room'); goHome(); } else if (G.room) goHome(m.text); else { $('err').textContent = m.text; const w = G.ws; G.ws = null; w?.close(); } }
}
const painted = () => document.hidden ? Promise.resolve() : new Promise((r) => { let done = 0; const f = () => { if (!done++) setTimeout(r, 0); }; requestAnimationFrame(f); setTimeout(f, 120); }); // lets the screen show something before the next heavy piece of work
async function begin(m) {
  const mine = ++G.begun, key = m.seed + '|' + m.you + JSON.stringify(m.players.map((p) => p.cls)), again = G.built === key && view.scene; // back after a short drop: the island is still there
  G.on = false; G.count = 0; G.went = !m.wait; if (m.n !== undefined) G.count = performance.now() / 1000 + m.n; closeFilm();
  if (!again) {
    G.built = null; H.loading(m, HARD[m.level]?.label || 'Normal'); H.readied(m.r || [1, 1, 1, 1]); const tell = async (k, quick) => { H.progress(k); if (!quick) await painted(); return mine !== G.begun; };
    if (await tell(0.05)) return; if (await view.build(buildWorld(m.seed), m.players, m.you, tell) === false || await tell(1)) return; G.built = key;
  }
  Object.assign(G, { seed: m.seed, play: null, late: [], lag: 0.12, held: !G.went, players: m.players, you: m.you, world: again ? G.world : view.world, snaps: [], last: null, body: null, pend: [], seq: 0, offset: null, over: false, on: true, voting: false, asking: false, hunting: false, told: {}, evil: false, result: null, was: null });
  H.setup(m.players, m.you); H.show('hud'); turnScreen();
  $('plevel').textContent = 'Difficulty: ' + (HARD[m.level]?.label || 'Normal') + '. The match keeps going while this is open.';
  if (m.result) { G.over = true; H.end(m.result, G.players, G.you); } // came back after it ended: straight to the results
  G.fresh = !again && !m.result && !m.turned; send({ k: 'ready' });
  if (!G.held) begun(); else if (G.count) counting();
}
// Everyone is ready: the island shows, and the seconds run down
function counting() {
  if (!G.on || !G.held) return; const n = Math.ceil(G.count - performance.now() / 1000 - 0.02); clearTimeout(G.tock);
  if (n > 0) { H.countdown(n); A.play.count(n); G.tock = setTimeout(counting, Math.max(40, (G.count - performance.now() / 1000 - n + 1) * 1000)); }
}
function begun() {
  G.went = true; clearTimeout(G.tock); if (!G.on) return; // still loading: in as soon as it is done
  const first = G.held; G.held = false; G.offset = G.play = null; G.snaps = G.last ? [G.last] : []; H.loaded(first);
  if (first) { A.play.count(0); lock(); } if (G.fresh) { G.fresh = false; H.shout('Find the 4 rune stones', 'They are hidden in the shrines: the purple marks on your map', 'gold', { icon: 'rune', secs: 5 }); }
}

const live = (s) => s.ph === 'play' || s.ph === 'hunt'; // when a hero can move
// ---- What the server says ---------------------------------------------------------------------------
const FAR = { x: 999, y: 0, z: 999 }, walk = (b, i, s) => { if (s.W?.i === G.you && s.me.fly) { flyBody(b, i, s.me.sp, G.world, WITCH.fly); if (!s.W.dusk) ringed(b, s.W.storm - 0.5); return; } if (s.me.roll && s.P[G.you][5] === 'up') { duelBody(b, i, s.me.sp, G.world, WITCH.roll, s.W.open ? FAR : { x: s.P[s.W.i][0], y: s.P[s.W.i][1], z: s.P[s.W.i][2] }); return; } stepBody(b, i, s.me.sp, G.world, s.P[G.you][5] === 'ghost'); };
function snapshot(s) {
  if (!G.on) return;
  const now = performance.now() / 1000, off = now - s.t;
  // Track the fastest arrivals, drifting slowly, so one late packet does not jerk everybody
  G.offset = G.offset === null ? off : off < G.offset ? off : G.offset + (off - G.offset) * 0.02;
  // Everyone else is drawn a little in the past, so a late packet leaves no hole. How far depends on this connection: enough for 19 packets in 20
  G.late.push(off - G.offset); if (G.late.length > 75) G.late.shift();
  { const l = [...G.late].sort((a, b) => a - b), want = Math.min(0.4, Math.max(0.1, 0.085 + l[Math.floor(l.length * 0.95)])); G.lag += (want - G.lag) * (want > G.lag ? 0.2 : 0.015); }
  G.snaps.push(s); if (G.snaps.length > 30) G.snaps.shift();
  const first = !G.last; G.last = s; G.world.arena = !!s.W;
  const me = s.me, old = G.body && { ...G.body };
  const b = (G.body = { x: me.x, y: me.y, z: me.z, vy: me.vy, kx: me.kx, kz: me.kz, ground: !!me.g, ...me.fly, ...me.roll });
  G.pend = G.pend.filter((i) => i.seq > me.seq);
  if (live(s) && !me.still) for (const i of G.pend) walk(b, i, s); else G.pend = [];
  if (old) { G.err.x += old.x - b.x; G.err.y += old.y - b.y; G.err.z += old.z - b.z; if (Math.hypot(G.err.x, G.err.z) > 5) G.err = { x: 0, y: 0, z: 0 }; }
  if (first) cam.yaw = s.P[G.you][3];
  H.update(s, G.you, mobile, { cls: G.players[G.you].cls });
  if (me.evil) { H.evil(me.evil, power); $('vig').style.opacity = 0.5; }
  if (me.hunt) { H.claws(); $('vig').style.opacity = 0.25; }
  if ((s.ph === 'offer') !== G.asking) { G.asking = s.ph === 'offer'; H.offer(G.asking, (v) => { send({ k: 'answer', v }); lock(true); }); if (G.asking) { closeChat(); $('pause').hidden = true; if (document.pointerLockElement) document.exitPointerLock(); } }
  if (G.asking) H.offerTick(s);
  if (s.ph === 'rally' && !view.film && !G.over) film('rally', { at: Math.max(0, globalThis.CONFIG.rally_len.value - s.left) });
  if (s.ph === 'change' && !view.film && !G.over) film('turn', { at: Math.max(0, globalThis.CONFIG.change_len.value - s.left), traitor: G.doom?.[0] ?? -1, left: G.doom?.[1] ?? -1, verdict: G.doom?.[2] });
  if (s.ph === 'hunt' && !G.hunting) { G.hunting = true; G.voting = false; $('vote').hidden = true; closeFilm(); cam.yaw = s.P[G.you][3]; cam.pitch = 0.16; G.pend = []; G.aim = -1; }
  if (s.ph === 'vote') { if (!G.voting) openVote(); H.voteTick(s); }
}
const power = (p) => send({ k: 'pow', p });
function openVote() {
  closeFilm(); G.voting = true; $('reveal').hidden = $('pause').hidden = true; if (document.pointerLockElement) document.exitPointerLock();
  G.pend = []; closeChat();
  H.vote(G.players, G.you, (t) => send({ k: 'vote', t }), (t) => send({ k: 'chat', t }), G.last);
  cam.yaw = G.last.P[G.you][3]; cam.pitch = 0.2;
}
function finish(r) {
  if (G.over) return; G.over = true; A.music(0); if (document.pointerLockElement) document.exitPointerLock();
  $('vote').hidden = $('reveal').hidden = $('pause').hidden = true; G.result = r;
  const roll = () => { if (G.over && G.on && G.result === r) film(r.winner === 'heroes' ? 'won' : 'lost', { traitor: r.traitor, left: r.left, reason: r.reason, safe: r.safe, at: r.reason === 'hunted' ? 2.8 : 0 }); };
  if (r.reason === 'destroyed') { view.blast(0, 0, 14); view.burst(0, 5, 0, 0xb45cff, 80, 14, 0.5); G.shake = 1.2; A.play.blast(1); setTimeout(roll, 1500); } else setTimeout(roll, 250);
}
// ---- The short films -----------------------------------------------------------------------------------
function film(kind, o) {
  if (document.pointerLockElement) document.exitPointerLock();
  closeChat(); $('reveal').hidden = $('pause').hidden = true; for (const e of view.effects) e.t = e.len; // no spell marks left over from the fight
  const f = view.startFilm(kind, { cast: G.players, you: G.you, ...o });
  f.onSound = (s, ...a) => A.play[s]?.(...a); f.onText = (t, evil) => { const e = $('filmtext'); e.textContent = t; e.className = evil ? 'evil' : ''; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; };
  $('filmtext').textContent = ''; $('film').hidden = false; $('skip').hidden = kind === 'rally' || kind === 'turn'; document.body.classList.add('film');
}
function closeFilm() { view.endFilm(); $('film').hidden = true; document.body.classList.remove('film'); }
function showResult() { // the film plays on behind the results
  const r = G.result; if (!r) return; G.result = null; $('film').hidden = true;
  const won = H.end(r, G.players, G.you); if (r.winner !== 'heroes' || !won) A.play[won ? 'win' : 'lose']();
}
view.onShake = (k) => { G.shake = Math.max(G.shake, k); };
view.onPound = (x, z, k) => { const n = near(x, z); if (k < 0.6) A.play.stomp(n); G.shake = Math.max(G.shake, 0.32 * k * n); };
view.onStomp = (x, z) => { const k = near(x, z); A.play.stomp(k); if (k > 0.5) G.shake = Math.max(G.shake, 0.1 * k); };
const who = (i) => (i === G.you ? 'You' : G.players[i].name);
const near = (x, z) => { const p = G.body; return p ? Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / 45) ** 1.5 : 0; };
const nearHero = (i) => { const p = G.last?.P[i]; return i === G.you ? 1 : p ? near(p[0], p[2]) : 0; };
const cls = (i) => G.players[i].cls, caps = (i) => G.players[i].name.replace(' (bot)', '').toUpperCase();
const once = (key, text) => { if (!(G.told ||= {})[key]) { G.told[key] = 1; H.toast(text, 'bad', 4); } };
function event(k, a, b, c, d, e, f, g) {
  if (!G.on) return;
  const S = A.play;
  if (k === 'atk' && a === G.you && (G.shown = (G.shown || []).filter((t) => G.time - t < 1.2)).length) { G.shown.shift(); const h = view.heroes[a]; h.face = b; if (c !== undefined) G.blow = c; } // already shown when the button was pressed
  else if (k === 'atk') { if (a === G.you) { G.hitAt = G.time; G.blow = c; } view.attack(a, b, c); const h = HEROES[G.players[a].cls]; if (h.attack.type === 'melee') S.swing(nearHero(a)); }
  else if (k === 'shot') { view.shot(a, b, c, d, e, f, g); S[b === 'bolt' ? 'bolt' : b === 'pierce' ? 'pierce' : 'arrow'](near(c, d)); }
  else if (k === 'shotend') view.shotEnd(a, b, c);
  else if (k === 'hit') { view.hit(a, c); const o = view.enemies.get(a); if (o) { const n = near(o.root.position.x, o.root.position.z); S.hit(n); S.gore(n); } }
  else if (k === 'die') { view.die(a, b, c, d, e); S.die(near(b, c)); S.gore(near(b, c) * 1.4); }
  else if (k === 'fade') view.drop(a);
  else if (k === 'rise') view.rise(a, c, d);
  else if (k === 'swing') { const o = view.enemies.get(a); if (o) o.swing = 0.6; }
  else if (k === 'blast') { view.blast(b, c, d); S.blast(near(b, c)); if (near(b, c) > 0.7) G.shake = Math.max(G.shake, 0.25); }
  else if (k === 'cast') { if (a === G.you) G.castT = G.time + HEROES[G.players[a].cls].special.wind; view.cast(a, G.last ? (a === G.you ? cam.yaw : G.last.P[a][3]) : 0); S.charge(nearHero(a), HEROES[G.players[a].cls].special.wind); }
  else if (k === 'loose') view.loose(a, b);
  else if (k === 'heal') { view.heal(a, b); S.heal(nearHero(a)); }
  else if (k === 'dash') { view.dash(a, b, c); S.dash(nearHero(a)); }
  else if (k === 'boss') { S.roar(1); view.ring(b, c, 12, 0xb45cff, 1.2); view.pillar(b, c, 3, 14, 0xa84dff, 1.4); view.burst(b, view.floor(b, c) + 0.5, c, 0x7a1fd1, 50, 12, 0.4); G.shake = 0.7; H.shout('The Grave King rises', 'Stop him before he breaks the portal!', 'evil', { icon: 'skull', secs: 3.6 }); }
  else if (k === 'slam') { const o = view.kingDo(a, 'slam', e + 1.2, e); if (o) S.heave(near(b, c)); view.mark(b, c, d, e); }
  else if (k === 'orbs') { view.orbs(a, b, c, d, e); S.curse(1, d); }
  else if (k === 'stomp') { view.kingDo(a, 'stomp', d + 0.9, d); S.heave(near(b, c)); once('wave', 'He is about to stamp. Jump over the shockwave!'); }
  else if (k === 'wave') { view.wave(a, b, c, d); S.quake(near(a, b)); G.shake = Math.max(G.shake, near(a, b) * 0.6); }
  else if (k === 'grip') { view.grip(a, b, c, d, e, f); S.pull(near(b, c), f); once('grip', 'He is dragging you in. Run!'); }
  else if (k === 'rage') { const o = view.kingDo(a, 'roar', 1.4); if (o) o.rage = 1; S.roar(1); G.shake = 0.6; H.shout('He is furious!', 'The Grave King is faster now', 'bad', { icon: 'skull' }); }
  else if (k === 'trace') { S.pick(); H.toast(who(a) + ' read a dark trace. ' + b + ' more and they are proven innocent.', 'good', 5); }
  else if (k === 'clear') { S.good(); H.shout((a === G.you ? 'You are' : caps(a) + ' is') + ' innocent', 'Read the last trace first. Nobody else can be proven now', 'good', { face: cls(a), secs: 5 }); }
  else if (k === 'quake') { view.quake(a, b, c); const n = near(a, b); S.quake(n); G.shake = Math.max(G.shake, n * 0.5); if (mobile && n > 0.7) navigator.vibrate?.(60); }
  else if (k === 'roar') { view.kingDo(a, 'roar', 1.8); S.roar(1); G.shake = 0.4; H.toast('The Grave King calls the dead!', 'bad'); }
  else if (k === 'bossdead') { view.kingFalls(a); S.roar(0.7); S.good(); G.shake = 0.8; H.shout('The King has fallen!', 'His power mends the portal', 'good', { icon: 'skull', secs: 3.6 }); }
  else if (k === 'grab') { view.grab(a, b); S.heave(nearHero(a)); }
  else if (k === 'letgo') view.letGo(a);
  else if (k === 'throw') { view.hurled(a, b, c, d, e, f); S.toss(nearHero(a)); }
  else if (k === 'land') { view.land(a, b, c, d); S.crash(near(a, b), d); if (mobile && near(a, b) > 0.8) navigator.vibrate?.(35); }
  else if (k === 'flat') view.flat(a, b);
  else if (k === 'spin') { view.spin(a); S.spin(nearHero(a)); }
  else if (k === 'shield') S.shield(nearHero(a));
  else if (k === 'block') { S.block(nearHero(a)); const h = view.heroes[a].root.position; view.burst(h.x, h.y + 1.5, h.z, 0x9fd0ff, 5, 4, 0.12); }
  else if (k === 'hurt') { view.bleed(a, b, c); S.gore(nearHero(a)); if (a === G.you) { S.hurt(); G.shake = Math.max(G.shake, 0.18); G.red = 1; G.body && H.splash(cam.yaw - Math.atan2(-(b - G.body.x), -(c - G.body.z))); if (mobile) navigator.vibrate?.(35); } }
  else if (k === 'down') { S.down(nearHero(a)); const mine = G.last?.W?.i === G.you; H.shout(a === G.you ? 'You are down!' : caps(a) + ' is down!', mine ? 'Do not let anyone lift them' : a === G.you ? 'Call for help' : 'Go and help', mine ? 'evil' : 'bad', { face: cls(a), secs: 2.4 }); }
  else if (k === 'ghost' && a === G.you && G.last?.W) H.grand('You have fallen', 'Your friends fight on without you', 'bad', 4);
  else if (k === 'ghost') H.shout(a === G.you ? 'You died' : caps(a) + ' has died', a === G.you ? 'You are a ghost now, but you still get a vote' : 'They are a ghost now', 'bad', { icon: 'skull', secs: 3.6 });
  else if (k === 'revived') { S.pick(); view.revived(a, b); H.toast(who(b) + ' revived ' + (a === G.you ? 'you' : G.players[a].name) + '.', 'good'); }
  else if (k === 'found') { S.good(); H.shout('Rune stone found!', a === G.you ? 'Take it to the portal' : G.players[a].name + ' has it. Keep them safe', 'gold', { face: cls(a) }); }
  else if (k === 'empty') { S.empty(); if (a === G.you) H.toast('No rune here, but its blessing heals you.'); }
  else if (k === 'pickup') S.pick();
  else if (k === 'dropped') H.toast(who(a) + ' dropped a rune stone.', 'bad');
  else if (k === 'placed') { S.good(); H.shout('Rune ' + b + ' of 4', who(a) + ' set it. Mend the portal!', 'gold', { face: cls(a) }); view.ring(0, 0, 11, 0x74e0ff, 0.9); }
  else if (k === 'woke') { S.good(); H.toast('Rune stone ' + a + ' has woken in one of the shrines.', 'good', 5); }
  else if (k === 'gnaw') H.toast('The portal is under attack!', 'bad');
  else if (k === 'dark') { S.dark(); H.shout('Lights out', G.last?.me.evil ? 'They cannot see you on their map' : 'Your map cannot show your team', 'evil', { icon: 'eye', secs: 2.4 }); }
  else if (k === 'cursed') { S.dark(); H.shout('Rune cursed!', 'It went back to a shrine', 'evil', { icon: 'rune', secs: 3.2 }); }
  else if (k === 'ritual') { S.ritual(); H.shout('Portal under attack!', 'Someone is breaking it. Get there and hit them!', 'bad', { icon: 'gate', secs: 4 }); }
  else if (k === 'ritualstop') { if (a >= 0) { S.good(); H.shout('Portal saved!', who(a) + ' stopped it. It is safe, for now', 'good', { face: cls(a) }); } }
  else if (k === 'turned') { S.turned(); H.shout('One of you has turned', 'Trust nobody', 'evil', { icon: 'eye', secs: 4 }); H.toast('Their magic leaves purple traces, but only much later. The first of you to read three is proven innocent.', 'evil', 11); G.shake = 0.5; }
  else if (k === 'youturned') { H.chosen(a); $('reveal').hidden = false; setTimeout(() => { $('reveal').hidden = true; }, 9000); } // never stops them moving: standing still would give them away
  else if (k === 'crystal') { S.pick(); if (a >= G.last.me.evil?.need) H.shout('Every crystal is yours', 'Go and break the portal', 'evil', { icon: 'gate', secs: 3.6 }); else H.toast('Dark crystal ' + a + ' taken.', 'evil'); }
  else if (k === 'offer') { S.whisper(); G.shake = 0.3; }
  else if (k === 'passed') H.toast('The darkness heard your yes, but it chose somebody else.', 'evil', 7);
  else if (k === 'errand') { S.pick(); H.shout('Secret mission', H.errand(a, b, G.players), 'evil', { icon: 'eye', secs: 5 }); H.toast('Only you know. Finish it for full health and a faster special.', 'evil', 8); }
  else if (k === 'kept') { S.good(); H.shout('Mission done!', 'Your special comes back faster now', 'good', { icon: 'tickm' }); }
  else if (k === 'dud') { S.empty(); H.toast(who(a) + ' read a trace, but it was only scratched there. Somebody is playing tricks.', 'evil', 6); }
  else if (k === 'doom') { G.doom = [a, b, c]; $('vote').hidden = true; }
  else if (k === 'hunt') {
    S.witch(); S.chase(); A.music(1); const i = a === G.you, left = !i && G.doom?.[1] === G.you && G.doom[0] !== G.you, R = mobile ? 'the jump button' : C.keyName('jump');
    H.grand(i ? 'You are the witch' : 'The Witch', i ? 'Take all ' + b + ' of their souls' : left ? 'You were left behind. Watch, and hope' : caps(a) + ', who walked among you', 'evil', 3.4);
    setTimeout(() => { if (!G.last?.W || G.over) return; if (i) { H.toast('Hold ' + (mobile ? 'the claw button' : 'the left mouse button') + ' and you fly at the hero with the ring and strike.', 'evil', 7); H.toast((mobile ? 'The scythe button' : C.keyName('special')) + ' is your big hit, every 7 seconds. ' + (mobile ? 'Swipe' : 'Flick the mouse') + ' sideways to change target.', 'evil', 9); }
    else if (!left) { H.toast('Only her death brings the portal back, and nobody can be revived here. Dodge with ' + R + ' at the last moment, and your next hit does double.', 'good', 7); H.toast((mobile ? 'Hold the hand' : 'Hold ' + C.keyName('use')) + ' to drink and heal.' + (mobile ? '' : ' ' + C.keyName('lock') + ' turns lock-on off.'), 'good', 9); } }, 3600);
  }
  else if (k === 'claw') { view.claw(a, b, c, d); setTimeout(() => S.rend(nearHero(a)), c * 800); }
  else if (k === 'soar') { view.soar(a); S.soar(nearHero(a)); }
  else if (k === 'dive') { view.dive(a, b, c); const n = near(a, b); S.crash(n); G.shake = Math.max(G.shake, n * 0.45); }
  else if (k === 'scream') { view.scream(a); S.scream(0.4 + nearHero(a) * 0.6); G.shake = Math.max(G.shake, 0.2 + nearHero(a) * 0.4); }
  else if (k === 'roll') { if (a !== G.you) { view.roll(a, b); S.roll(nearHero(a)); } }
  else if (k === 'dodge') { view.dodged(a, b); S.swing(nearHero(a)); if (b && a === G.you) { S.perfect(); H.pop('Perfect! Strike back'); } }
  else if (k === 'drink') { view.drank(a); S.heal(nearHero(a)); if (a === G.you) H.toast(b ? 'Healed. ' + b + ' flask left.' : 'Healed. That was your last flask.', b ? 'good' : 'bad'); }
  else if (k === 'fury') { view.scream(a); view.unbound(a); S.scream(1); S.roar(0.8); A.music(2); G.shake = 1; H.grand(a === G.you ? 'Your true form' : 'The Witch Unbound', a === G.you ? 'Your scythe\'s cut flies on now, and lightning falls' : 'Her scythe\'s cut flies on now. Roll through it', 'evil', 3.8); }
  else if (k === 'raise') { view.raise(b); S.raise(nearHero(a)); if (a !== G.you) once('scythe', 'She raises her scythe! Wait for the flash, then roll.'); }
  else if (k === 'scythe') { view.scythe(a, b, c); S.glint(nearHero(a)); setTimeout(() => { S.reap(nearHero(a)); G.shake = Math.max(G.shake, nearHero(a) * 0.35); }, c * 1000); }
  else if (k === 'crescent') { view.crescent(a, b, c, d, e); S.pierce(near(a, b)); }
  else if (k === 'slain') { view.slain(a); S.down(nearHero(a)); S.dark(); G.shake = Math.max(G.shake, 0.4); const n = G.last?.P.filter((p, n) => n !== a && n !== G.last.W?.i && p[5] === 'up').length; if (a === G.you) H.grand('You are dead', n ? 'Your friends fight on without you' : 'Nobody is left', 'bad', 4); else H.shout(caps(a) + ' is dead', G.last?.W?.i === G.you ? (n ? n + ' left' : 'That was the last one') : 'Nobody comes back from this', G.last?.W?.i === G.you ? 'evil' : 'bad', { face: cls(a), secs: 2.4 }); }
  else if (k === 'knees') { view.knees(a); S.kneel(); A.music(3); G.shake = 0.6; H.grand(a === G.you ? 'Get up!' : 'Finish her!', a === G.you ? 'Press attack as fast as you can' : (mobile ? 'Hold the hand' : 'Hold ' + C.keyName('use')) + ' beside her, before she rises again', a === G.you ? 'bad' : 'gold', 3); }
  else if (k === 'risen') { view.scream(a); S.scream(1); A.music(2); G.shake = 0.8; H.grand(a === G.you ? 'You rise again' : 'She rises again', a === G.you ? 'Make them pay' : 'Next time, finish her', 'evil', 3); }
  else if (k === 'ward') { if (a === G.you && !(G.wardAt > G.time - 1)) { G.wardAt = G.time; S.block(0.6); H.pop('Nothing can hurt her now', 'dim'); } }
  else if (k === 'dusk') { S.thunder(); H.shout('The storm closes in', G.last?.W?.i === G.you ? 'It will not hurt you' : 'Bring her down before it reaches the middle', 'evil', { icon: 'skull', secs: 3.2 }); }
  else if (k === 'witchdead') { view.witchDies(a); S.scream(1); S.gate(); S.good(); A.music(0); G.shake = 1; H.grand(a === G.you ? 'You have fallen' : 'The Witch is dead', a === G.you ? caps(b) + ' finished you' : 'Finished by ' + caps(b) + '. The portal is open', a === G.you ? 'bad' : 'gold', 4.6); }
  else if (k === 'whit') { const o = view.hag; H.harm(a); if (o) { const p = o.root.position, n = near(p.x, p.z); view.gash(G.last.W.i, b, c); if (c === 2) view.counter(); if (b === G.you) view.stop = c === 2 ? 0.13 : 0.05; S.hit(n); S.gore(n * (c ? 1.6 : 1)); if (c === 2) S.crit(n); } }
  else if (k === 'stagger') { const w = G.last?.W?.i; if (w >= 0) view.stagger(w); S.good(); H.shout(w === G.you ? 'Staggered!' : 'Witch staggered!', w === G.you ? who(a) + ' broke your guard' : 'Hit her now! Every blow counts more', w === G.you ? 'bad' : 'good', { face: cls(a), secs: 2 }); }
  else if (k === 'gloat') { if (view.hag) view.hag.laughT = b; S.laugh(); }
  else if (k === 'bolt') { view.lightning(a, b, c, d); setTimeout(() => S.strike(0.35 + near(a, b) * 0.65), d * 1000); }
  else if (k === 'last') { S.chase(); H.shout(a === G.you ? 'You are the last one' : caps(a) + ' is the last one', a === G.you ? 'RUN!' : G.last?.W?.i === G.you ? 'Finish it' : 'Everything depends on them', a === G.you ? 'bad' : 'evil', { face: cls(a), secs: 3.2 }); }
  else if (k === 'vote') S.bell();
  else if (k === 'voted') S.click();
  else if (k === 'say') H.chatLine({ i: a, name: G.players[a].name, text: b, color: HERO_COLOR[G.players[a].cls] });
  else if (k === 'end') finish(a);
}

// ---- Keyboard, mouse and touch --------------------------------------------------------------------------
const typing = () => /INPUT/.test(document.activeElement?.tagName || '') && document.activeElement.type !== 'range';
const busy = () => !G.on || G.held || C.editing() || G.over || G.voting || G.asking || !!view.film || !$('pause').hidden;
const openChat = () => { $('chat').hidden = false; $('hud').classList.add('typing'); $('chatin').focus(); if (document.pointerLockElement) document.exitPointerLock(); };
const closeChat = () => { $('chat').hidden = true; $('hud').classList.remove('typing'); $('chatin').blur(); };
const lock = (soon) => { if (!mobile && (soon || !busy()) && !document.pointerLockElement) { try { $('view').requestPointerLock()?.catch?.(() => {}); } catch { /* drag to look instead */ } } };
addEventListener('keydown', (e) => {
  if (typing()) { if (e.key === 'Escape') closeChat(); return; }
  if (C.editing()) return;
  if (!G.on) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  if (G.asking && (e.code === 'KeyY' || e.code === 'KeyN')) $(e.code === 'KeyY' ? 'oyes' : 'ono').click();
  if (busy()) return;
  if (e.code === 'Enter') { e.preventDefault(); openChat(); }
  if (e.code === C.keyOf.map) $('map').classList.toggle('large');
  if (e.code === 'Escape') $('pause').hidden = false;
  if (e.code === C.keyOf.lock && G.last?.W) { G.noLock = !G.noLock; H.toast(G.noLock ? 'Lock-on is off. Press ' + C.keyName('lock') + ' to turn it on.' : 'Lock-on is on.', '', 2); }
  if (/^Digit[1-5]$/.test(e.code) && G.last?.me.evil) power(['summon', 'dark', 'curse', 'fake', 'ritual'][Number(e.code[5]) - 1]);
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; pad.attack = pad.special = false; });
const look = (dx, dy, k = 0.0026) => {
  if (G.aim >= 0 && G.last?.W?.i === G.you) { G.flick = (G.flick || 0) + dx * k; dx *= 0.25; dy *= 0.5; } // the witch holds on to her prey: a flick to the side picks the next one
  else G.free = Math.min(0.7, (G.free || 0) + Math.abs(dx) * k * 2.5);
  cam.yaw -= dx * k * sens; cam.pitch = Math.min(1.15, Math.max(-0.35, cam.pitch + dy * k * sens)); };
{ // a mouse; phones also send made-up mouse events after a tap, which must not count
  let drag = false;
  $('view').addEventListener('mousedown', (e) => { if (mobile) return; A.wake(); if (busy()) return; closeChat(); if (!document.pointerLockElement) lock(); drag = true; if (e.button === 0) pad.attack = true; if (e.button === 2) pad.special = true; });
  addEventListener('mouseup', (e) => { drag = false; if (e.button === 0) pad.attack = false; if (e.button === 2) pad.special = false; });
  addEventListener('mousemove', (e) => { if (!mobile && !busy() && (document.pointerLockElement || drag)) look(e.movementX, e.movementY); });
  addEventListener('contextmenu', (e) => { if (G.on) e.preventDefault(); });
  let had = false;
  document.addEventListener('pointerlockchange', () => { if (had && !document.pointerLockElement && !busy() && $('chat').hidden) $('pause').hidden = false; had = !!document.pointerLockElement; pad.attack = false; });
}
{ // fingers
  let stick = null; const eyes = new Map(), at = { x: 0, y: 0, r: 60, dx: 0, dy: 0 }; // eyes: every finger that turns the camera · at: where the stick stands. Its place is measured once, when the thumb lands
  const place = () => { $('stick').style.transform = `translate3d(${at.dx}px, ${at.dy}px, 0)`; };
  const move = (t) => {
    let x = (t.clientX - at.x) / at.r, y = (t.clientY - at.y) / at.r; const d = Math.hypot(x, y), far = d - 1.3;
    if (far > 0) { const mx = (x / d) * far * at.r, my = (y / d) * far * at.r; at.x += mx; at.y += my; at.dx += mx; at.dy += my; place(); } // a thumb that slides far pulls the stick along, so turning back answers at once
    if (d > 1) { x /= d; y /= d; }
    const D = Math.min(1, d), k = D < 0.09 ? 0 : Math.min(1, ((D - 0.09) / 0.69) ** 1.15) / D; pad.x = x * k; pad.z = -y * k;
    $('stick').firstChild.style.transform = `translate3d(${x * at.r * 0.6}px, ${y * at.r * 0.6}px, 0)`;
  };
  // The stick jumps to wherever the thumb lands
  const plant = (t) => { const s = $('stick'); s.style.transform = ''; const r = s.getBoundingClientRect(), hw = r.width / 2; at.r = hw; at.x = Math.min(innerWidth - hw - 6, Math.max(hw + 6, t.clientX)); at.y = Math.min(innerHeight - hw - 6, t.clientY); at.dx = at.x - r.left - hw; at.dy = at.y - r.top - hw; place(); s.classList.add('on'); };
  // A slow drag aims finely, a quick swipe turns further
  const swipe = (o, t, now) => {
    let dx = t.clientX - o.x, dy = t.clientY - o.y; if (!o.moved) { o.moved = true; dx = Math.max(-5, Math.min(5, dx)); dy = Math.max(-5, Math.min(5, dy)); } // phones hold back the first bit of a drag and then send it all at once
    const v = Math.hypot(dx, dy) / Math.min(50, Math.max(6, now - o.t)); o.v += (v - o.v) * 0.45; o.x = t.clientX; o.y = t.clientY; o.t = now;
    look(dx, dy, 0.0058 * Math.min(1.6, 0.88 + o.v * 0.42)); G.eyeT = 1.1;
  };
  addEventListener('touchstart', (e) => {
    A.wake(); if (busy()) return;
    for (const t of e.changedTouches) {
      const b = t.target.closest?.('button, form, input');
      if (b && !['tatk', 'tatk2', 'tsp', 'tuse', 'tjump'].includes(b.id)) continue; // a thumb on a fighting button can also turn the camera
      if (!b && stick === null && C.steers(t.clientX, t.clientY)) { stick = t.identifier; plant(t); move(t); }
      else eyes.set(t.identifier, { x: t.clientX, y: t.clientY, t: e.timeStamp, v: 0, moved: false });
    }
  }, { passive: true });
  addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (t.identifier === stick) move(t); else if (eyes.has(t.identifier) && !busy()) swipe(eyes.get(t.identifier), t, e.timeStamp); } if (G.on && !busy() && e.cancelable) e.preventDefault(); }, { passive: false });
  const up = (e) => { for (const t of e.changedTouches) { if (t.identifier === stick) { stick = null; pad.x = pad.z = 0; $('stick').classList.remove('on'); $('stick').firstChild.style.transform = $('stick').style.transform = ''; } eyes.delete(t.identifier); } if (!e.touches.length) eyes.clear(); };
  addEventListener('touchend', (e) => { up(e); if (G.on) goFull(); }); addEventListener('touchcancel', up);
  for (const [id, k, ic] of [['tatk', 'attack', null], ['tatk2', 'attack', null], ['tsp', 'special', null], ['tuse', 'use', 'hand'], ['tjump', 'jump', null]]) {
    const b = $(id); if (ic) b.append(H.icon(ic));
    const set = (on) => (e) => { if (C.editing()) return; e.preventDefault(); pad[k] = on; if (on && k !== 'use') pad.tap[k] = 2; /* the quickest tap still counts */ b.classList.toggle('held', on); };
    b.addEventListener('pointerdown', set(true)); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, set(false));
  }
}
// What the player wants right now. `peek`: only looking ahead for the picture, nothing is used up
function input(peek) {
  const off = busy() || typing(), K = C.keyOf, on = (...c) => !off && c.some((k) => keys[k]);
  let yaw = cam.yaw, mx = off ? 0 : pad.x + (on(K.right) ? 1 : 0) - (on(K.left) ? 1 : 0), mz = off ? 0 : pad.z + (on(K.fwd, 'ArrowUp') ? 1 : 0) - (on(K.back, 'ArrowDown') ? 1 : 0);
  const T = pad.tap, jump = on(K.jump) || (!off && (pad.jump || pad.hop > 0 || T.jump > 0)); if (pad.hop > 0 && !peek) pad.hop--;
  const hit = on(K.attack) || (!off && (pad.attack || T.attack > 0)), cast = on(K.special) || (!off && (pad.special || T.special > 0)), prey = hit && G.last?.W?.i === G.you && G.aim >= 0 && G.body ? G.last.P[G.aim] : null, far = prey ? Math.hypot(prey[0] - G.body.x, prey[2] - G.body.z) : 0;
  if (prey && !mx && !mz && far > 2.6) { mz = 1; yaw = Math.atan2(G.body.x - prey[0], G.body.z - prey[2]); } // the witch only has to hold attack: she flies at her prey by herself
  // Legs take a moment to get going, to stop and to change direction. The top speed stays the same, and a roll goes exactly where you point
  const l = Math.max(1, Math.hypot(mx, mz)), was = (G.go ||= { x: 0, z: 0 }), go = peek ? { ...was } : was, k = jump || prey ? 1 : 1 - Math.exp(-(mx || mz ? 26 : 30) * STEP); mx /= l; mz /= l; if (!peek) for (const n in T) if (T[n] > 0) T[n]--;
  go.x += (mx - go.x) * k; go.z += (mz - go.z) * k; if (Math.abs(go.x - mx) + Math.abs(go.z - mz) < 0.03) { go.x = mx; go.z = mz; }
  return { mx: go.x, mz: go.z, yaw, jump, b: (jump ? 1 : 0) | (hit ? 2 : 0) | (cast ? 4 : 0) | (on(K.use) || (!off && pad.use) ? 8 : 0) };
}

// ---- Full screen on phones ---------------------------------------------------------------------------------
const root = document.documentElement, askFull = !iphone && (document.fullscreenEnabled || document.webkitFullscreenEnabled) ? root.requestFullscreen || root.webkitRequestFullscreen : null;
const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
let wantFull = true; // until the player turns it off with the button
function turnScreen() { // sideways while playing, free in the menus
  try { if (mobile && isFull()) { if (G.on) screen.orientation?.lock?.('landscape')?.catch?.(() => {}); else screen.orientation?.unlock?.(); } } catch { /* not on this device */ }
}
function goFull() { // browsers only allow this straight after a tap
  if (!mobile || !wantFull || !askFull || isFull()) return;
  try { Promise.resolve(askFull.call(root, { navigationUI: 'hide' })).then(turnScreen, () => {}); } catch { /* stays in the page */ }
}
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { document.body.classList.toggle('full', isFull()); view.resize(); });

// ---- The loop ----------------------------------------------------------------------------------------------
const mix = (a, b, t) => a + (b - a) * t, spin = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
let prev = performance.now();
// Where you will be at the end of this step if you keep going like this. Your hero is drawn on the way there, so it answers the thumb at once
const ahead = (i, s) => { const b = { ...G.body }; walk(b, i, s); return b; };
const round = (i) => { i.mx = +i.mx.toFixed(2); i.mz = +i.mz.toFixed(2); i.yaw = +i.yaw.toFixed(3); return i; };
// Your own blow shows the moment you press, without waiting for the server's answer. What it hits is still the server's to say
function strike(i, s) {
  const p = s.P[G.you], at = HEROES[G.players[G.you].cls].attack, b = G.body, e = s.me.evil; if (!(i.b & 2) || s.W?.i === G.you || p[5] !== 'up' || p[8] || s.me.act || (i.b & 8 && s.me.hint) || (i.b & 4 && s.me.cd <= 0) || b.rt > 0 || e?.ritual >= 0 || G.time < (G.castT || 0)) return;
  if (G.time < (G.hitAt ?? -9) + at.cd || s.me.atk - G.pend.length * STEP > 0) return;
  const melee = at.type === 'melee', range = melee ? at.reach + 1.5 : at.range, near = s.E.map((q) => [q[2], q[3]]); if (s.W) near.push([s.P[s.W.i][0], s.P[s.W.i][2]]);
  let yaw = i.yaw, best = melee ? 1 : 0.26; for (const [x, z] of near) { const d = Math.hypot(x - b.x, z - b.z); if (d > range) continue; const w = Math.atan2(b.x - x, b.z - z), a = Math.abs(Math.atan2(Math.sin(w - i.yaw), Math.cos(w - i.yaw))) + (d / range) * 0.12; if (a < best) { best = a; yaw = w; } }
  const n = at.smash ? (G.blow = G.time - (G.hitAt ?? -9) < at.cd + 0.7 ? ((G.blow || 0) + 1) % at.smash.every : 0) : undefined; G.hitAt = G.time; (G.shown ||= []).push(G.time);
  view.attack(G.you, yaw, n); if (melee) A.play.swing(1);
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, (now - prev) / 1000); prev = now; G.time += dt;
  if (!G.on || !G.last || !G.body) return;
  const s = G.last;
  if (keys.ArrowLeft && !busy()) cam.yaw += dt * 2.2; if (keys.ArrowRight && !busy()) cam.yaw -= dt * 2.2;
  const free = live(s) && !s.me.still && !G.held, slip = (G.slip ||= { x: 0, y: 0, z: 0 });
  if (free && G.peek && G.acc > 0) { const i = round(input(true)), o = ahead(G.peek, s), n = ahead(i, s), u = Math.min(1, G.acc / STEP); slip.x += (o.x - n.x) * u; slip.y += (o.y - n.y) * u; slip.z += (o.z - n.z) * u; } // a change of mind in the middle of a step bends the way instead of breaking it
  G.acc = Math.min(0.2, G.acc + dt); G.eyeT = Math.max(0, (G.eyeT || 0) - dt);
  { const go = G.go, free = mobile && go && live(s) && !s.W && !s.me.still && !G.eyeT && !busy() && !pad.attack && !pad.special && !pad.use; G.pan = mix(G.pan || 0, free ? go.x * (0.55 + 0.45 * Math.max(0, go.z)) : 0, 1 - Math.exp(-3 * dt)); if (Math.abs(G.pan) > 0.01) cam.yaw -= G.pan * 0.75 * dt; }
  while (G.acc >= STEP) {
    G.acc -= STEP;
    if (!live(s) || G.held) continue;
    const i = input(); i.seq = ++G.seq;
    send({ k: 'in', s: i.seq, x: +i.mx.toFixed(2), z: +i.mz.toFixed(2), w: +i.yaw.toFixed(3), b: i.b });
    round(i); if (!s.me.still) strike(i, s);
    G.pend.push(i); if (G.pend.length > 60) G.pend.shift();
    G.was = { ...G.body };
    if (!s.me.still) walk(G.body, i, s);
    if (s.me.roll && G.body.rt > 0 && !(G.was.rt > 0)) { view.roll(G.you, Math.atan2(-G.body.rx, -G.body.rz)); A.play.roll(1); } // at once, without waiting for the server
  }
  const fade = Math.exp(-10 * dt); G.err.x *= fade; G.err.y *= fade; G.err.z *= fade; { const f = Math.exp(-28 * dt); slip.x *= f; slip.y *= f; slip.z *= f; } G.peek = free ? round(input(true)) : null;

  // Everyone else is drawn a moment in the past, between two known positions
  const aimAt = now / 1000 - G.offset - G.lag, gap = G.play === null ? 9 : aimAt - G.play - dt;
  const t = (G.play = Math.abs(gap) > 0.5 ? aimAt : G.play + dt + Math.max(-0.3 * dt, Math.min(0.3 * dt, gap * Math.min(1, dt * 4)))); // speeds up or slows down a little, never jumps
  let a = G.snaps[0], b = a;
  for (const q of G.snaps) { if (q.t <= t) a = q; if (q.t > t) { b = q; break; } b = q; }
  if (a === b && G.snaps.length > 1 && t > b.t) a = G.snaps[G.snaps.length - 2]; // the next packet is late: carry on the way they were going, for a moment
  const k = b.t > a.t ? Math.min(1 + 0.2 / (b.t - a.t), Math.max(0, (t - a.t) / (b.t - a.t))) : 1;
  const back = G.late1 && k <= 1; G.late1 = k > 1; const ease = Math.exp(-9 * dt), glide = (id, o) => { const g = (G.gl ||= new Map()).get(id) || { ox: 0, oz: 0 }; if (back && g.x !== undefined) { g.ox = g.x - o.x; g.oz = g.z - o.z; if (Math.hypot(g.ox, g.oz) > 3) g.ox = g.oz = 0; } g.ox *= ease; g.oz *= ease; o.x += g.ox; o.z += g.oz; g.x = o.x; g.z = o.z; G.gl.set(id, g); return o; }; // news came late and somebody went another way than guessed: they glide over, no jump
  const players = b.P.map((p, i) => {
    const o = a.P[i], jumpy = Math.hypot(p[0] - o[0], p[2] - o[2]) > 6 ? 1 : p[5] === 'up' ? k : Math.min(1, k), live = s.P[i];
    return glide('p' + i, { x: mix(o[0], p[0], jumpy), y: mix(o[1], p[1], jumpy), z: mix(o[2], p[2], jumpy), yaw: spin(o[3], p[3], jumpy), st: live[5], carry: live[6], act: live[7], shield: live[8], light: live[9], ritual: live[11] > 0 ? 1 : 0, hide: live[12], hp: live[4] / HEROES[G.players[i].cls].hp, cls: G.players[i].cls });
  });
  const me = players[G.you], w = G.body, to = G.peek ? ahead(G.peek, s) : w, lead = Math.min(1, G.acc / STEP);
  me.x = mix(w.x, to.x, lead) + G.err.x + slip.x; me.y = mix(w.y, to.y, lead) + G.err.y + slip.y; me.z = mix(w.z, to.z, lead) + G.err.z + slip.z;
  me.yaw = live(s) && !s.me.still ? cam.yaw : s.P[G.you][3];
  const lockOn = aimLock(s, players, dt);
  const before = new Map(a.E.map((e) => [e[0], e]));
  const enemies = b.E.map((e) => { const o = before.get(e[0]) || e; return glide(e[0], { id: e[0], k: e[1], x: mix(o[2], e[2], k), z: mix(o[3], e[3], k), yaw: spin(o[4], e[4], k) }); }); if (G.gl.size > enemies.length + 60) for (const id of [...G.gl.keys()]) if (typeof id === 'number' && !b.E.some((e) => e[0] === id)) G.gl.delete(id);
  const f = view.fear || 0; if (s.ph === 'hunt' && f > 0.02 && (G.beat = (G.beat || 0) - dt) <= 0) { G.beat = 1.05 - f * 0.65; A.play.beat(0.3 + f * 0.7); G.red = Math.max(G.red || 0, f * 0.55); } // her footsteps are your heartbeat
  G.shake = Math.max(0, G.shake - dt * 0.9);
  G.red = Math.max(0, (G.red || 0) - dt * 2.2);
  if (!['rally', 'turn'].includes(view.film?.kind) && view.film?.t >= view.film?.len) showResult();
  if (!s.me.evil && !s.me.hunt) $('vig').style.opacity = Math.max(G.red * 0.6, s.P[G.you][5] === 'down' ? 0.7 : 0);
  G.fly = G.held ? 1 : (G.fly || 0) * Math.exp(-3.2 * dt); // before the start the camera hangs high over the portal, then drops in behind you
  const from = G.fly > 0.002 ? { yaw: cam.yaw + G.fly * 0.5, pitch: mix(cam.pitch, 0.5, G.fly), dist: cam.dist + G.fly * 9 } : { ...cam };
  if (mobile) { const e = (G.eye ||= { yaw: from.yaw, pitch: from.pitch }), k = 1 - Math.exp(-42 * dt); e.yaw = spin(e.yaw, from.yaw, k); e.pitch = mix(e.pitch, from.pitch, k); from.yaw = e.yaw; from.pitch = e.pitch; }
  { const q = s.W?.i === G.you && lockOn >= 0 ? players[lockOn] : null, d = q ? Math.hypot(q.x - me.x, q.z - me.z) : 0; G.swing = mix(G.swing || 0, q ? Math.asin(Math.min(0.74, 2.9 / Math.max(d, 1))) : 0, 1 - Math.exp(-6 * dt)); from.yaw += G.swing; } // the witch's camera stands to the side, so that she does not hide her prey. What she aims at does not change
  if (s.ph === 'play' || s.ph === 'offer') G.day = globalThis.CONFIG.match_len.value - s.left; else if (s.ph !== 'rally') G.day = 9999; // after the match time is up it is night
  view.frame({ dt, time: G.time, t: G.day ?? 0, seed: G.seed, cam: from, players, enemies, runes: s.runes, repair: s.rep, ready: s.W ? !!s.W.open : s.runes >= 4 && s.rep >= globalThis.CONFIG.portal_need.value, witch: s.W || null, dark: s.dark, shrines: s.S, loose: s.L, crystals: s.me.evil?.cr, traces: s.T, lock: lockOn, boss: s.E.some((e) => e[1] === 'b'), ritual: s.P.some((p) => p[11] > 0), phase: s.ph, shake: G.shake });
  H.compass(s, G.you, { x: me.x, z: me.z, yaw: cam.yaw });
  if ((G.mapT = (G.mapT || 0) - dt) <= 0) { G.mapT = 0.08; H.drawMap(s, G.world, G.you, { x: me.x, z: me.z, yaw: cam.yaw, players: G.players }); }
}

// Lock-on: in the duel the picture turns to the witch by itself, or to whichever hero she is facing. Looking around by hand always wins
function aimLock(s, P, dt) {
  G.free = Math.max(0, (G.free || 0) - dt); const W = s.W, me = P[G.you]; if (!W || s.ph !== 'hunt' || W.open || G.noLock || me.st !== 'up') return (G.aim = -1);
  if (W.i !== G.you) G.aim = W.i;
  else {
    // She keeps the same prey until it falls, hides, is far off while somebody else stands beside her, or the player flicks to another
    const off = (q) => { const a = Math.atan2(me.x - q.x, me.z - q.z) - cam.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); }, away = (q) => Math.hypot(q.x - me.x, q.z - me.z), can = (q, i) => i !== G.you && q.st === 'up' && !q.hide && away(q) < 40;
    const pick = (score, ok = () => true) => { let best = -1, low = Infinity; P.forEach((q, i) => { if (can(q, i) && ok(q, i) && score(q) < low) { low = score(q); best = i; } }); return best; }, near = pick(away);
    G.swap = Math.max(0, (G.swap || 0) - dt); G.flick = (G.flick || 0) * Math.exp(-5 * dt);
    if (!(G.aim >= 0) || !P[G.aim] || !can(P[G.aim], G.aim)) { G.aim = pick((q) => Math.abs(off(q)) * 6 + away(q) * 0.5); G.flick = 0; }
    else if (Math.abs(G.flick) > 0.2 && G.swap <= 0) { const side = -Math.sign(G.flick), next = pick((q) => Math.abs(off(q)), (q, i) => i !== G.aim && Math.sign(off(q)) === side); if (next >= 0) { G.aim = next; A.play.click(); } G.flick = 0; G.swap = 0.3; }
    G.behind = near >= 0 && near !== G.aim && away(P[near]) < 5 && away(P[G.aim]) > 13 ? (G.behind || 0) + dt : 0; if (G.behind > 0.7) { G.aim = near; G.behind = 0; }
  }
  const q = P[G.aim]; if (!q) return -1; const d = Math.hypot(q.x - me.x, q.z - me.z); if (busy() || d < 1.1 || d > 32) return G.aim;
  if (G.free <= 0) { const k = 1 - Math.exp((W.i === G.you ? -8 : -7) * dt), want = Math.atan2(me.x - q.x, me.z - q.z); cam.yaw = spin(cam.yaw, want, k); cam.pitch = mix(cam.pitch, W.i === G.you ? (d < 7 ? 0.36 : 0.24) : d < 6 ? 0.1 : 0.17, k * 0.35); }
  return G.aim;
}

C.start();
// ---- Buttons --------------------------------------------------------------------------------------------------
for (const c of H.CAST) { const i = H.face(c); i.style.setProperty('--c', HERO_COLOR[c]); $('cast').append(i); }
$('name').value = saved('l4name', '');
$('code').value = (query.get('room') || '').slice(0, 4).toUpperCase();
if ($('code').value.length === 4) { // came through an invite link: joining is the big button, so nobody starts a room of their own by mistake
  $('menu').classList.add('invited'); $('create').before($('joinform')); $('joinform').after($('or'));
  $('join').textContent = 'Join your friend'; $('join').className = 'big'; $('create').className = 'ghostbtn'; $('or').firstChild.textContent = 'or start your own';
}
const go = (hello) => { A.wake(); $('err').textContent = ''; save('l4name', $('name').value.trim()); if (G.ws) { const w = G.ws; G.ws = null; w.close(); } connect(hello); };
$('create').onclick = () => { goFull(); go({ k: 'create', name: name() }); };
$('joinform').onsubmit = (e) => { e.preventDefault(); const c = $('code').value.trim().toUpperCase(); if (c.length !== 4) { $('err').textContent = 'A room code has 4 letters.'; return; } goFull(); go({ k: 'join', code: c, name: name(), token: store.getItem('tok' + c) }); };
$('start').onclick = () => { goFull(); send({ k: 'start' }); };
$('leave').onclick = $('quit').onclick = () => { send({ k: 'leave' }); store.removeItem('tok' + G.code); goHome(); };
$('copy').onclick = async () => {
  const url = H.inviteBase(G.room) + '/?room=' + G.code;
  try { await navigator.clipboard.writeText(url); $('copy').textContent = 'Copied'; }
  catch { $('lnote').textContent = 'Invite link: ' + url; }
  setTimeout(() => { $('copy').textContent = 'Copy invite link'; }, 1600);
};
$('skip').onclick = () => view.film?.skip();
$('again').onclick = () => send({ k: 'again' });
$('revok').onclick = () => { $('reveal').hidden = true; lock(); };
$('resume').onclick = () => { $('pause').hidden = true; lock(); };
for (const id of ['ctl1', 'ctl2']) $(id).onclick = () => { for (const k of ['menu', 'pause']) $(k).inert = true; pad.attack = pad.special = pad.use = pad.jump = false; C.openControls(mobile, () => { for (const k of ['menu', 'pause']) $(k).inert = false; }); };
$('sens').value = sens; $('sens').oninput = () => { sens = Number($('sens').value); save('l4sens', sens); };
$('chat').onsubmit = (e) => { e.preventDefault(); const t = $('chatin').value.trim(); if (t) send({ k: 'chat', t }); $('chatin').value = ''; closeChat(); lock(); };
$('vchat').onsubmit = (e) => { e.preventDefault(); const t = $('vin').value.trim(); if (t) send({ k: 'chat', t }); $('vin').value = ''; };
$('bchat').append(H.icon('chat')); $('bchat').onclick = () => ($('chat').hidden ? openChat() : closeChat());
const drawMute = () => $('bmute').replaceChildren(H.icon(muted ? 'mute' : 'sound'));
$('bmute').onclick = () => { muted = !muted; save('l4mute', muted ? '1' : '0'); A.mute(muted); drawMute(); };
A.mute(muted); drawMute();
$('bfull').append(H.icon('full')); $('bfull').hidden = !askFull && (!iphone || app);
$('bfull').onclick = () => { if (!askFull) { $('iosguide').hidden = false; return; } wantFull = !isFull(); if (wantFull) { if (mobile) goFull(); else askFull.call(root); } else (document.exitFullscreen || document.webkitExitFullscreen).call(document); };
$('ios').hidden = !iphone || app; $('ios').onclick = () => { $('iosguide').hidden = false; }; $('iosok').onclick = () => { $('iosguide').hidden = true; };
for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (e) => e.preventDefault()); // iPhones ignore the no-zoom setting
$('gfx').value = LEVELS.includes(gfx) ? gfx : 'auto';
$('gfx').onchange = () => { save('l4gfx', $('gfx').value); save('l4level', 2); location.reload(); }; // a reload goes straight back into the match
$('bmenu').append(H.icon('menu')); $('bmenu').onclick = () => { $('pause').hidden = false; };

if (query.get('scene') === 'figures') { $('menu').hidden = true; view.figures(); addEventListener('resize', () => view.figures()); }
else {
  requestAnimationFrame(loop);
  const c = store.getItem('room'); // a refresh in the middle of a game goes straight back in
  if (c && (app || c === query.get('room')) && store.getItem('tok' + c)) { returning = true; G.code = c; go({ k: 'join', code: c, name: name(), token: store.getItem('tok' + c) }); }
}

