// The Last 4 of Us: serves the game page and runs every room. PORT and HOST come from the environment.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { CLASSES, LEVELS, tune } from '../config.js';
import { Match } from './sim.js';
import { lanAddresses } from './lan.js';

// TUNE='{"match_len":90}' changes tuning values for one run, for testing
for (const [k, x] of Object.entries(JSON.parse(process.argv.find((a) => a.startsWith('--tune='))?.slice(7) || process.env.TUNE || '{}'))) if (globalThis.CONFIG[k]) globalThis.CONFIG[k].value = x;

// A copy left running from before an update would serve the new page with the old rules, and then counters stay empty and
// fights go wrong. So it notes what the game's files looked like when it started, and says so when they have changed.
const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['config.js', 'public/bundle.js', ...['server', 'shared'].flatMap((d) => fs.readdirSync(path.join(HOME, d)).filter((f) => f.endsWith('.js')).map((f) => d + '/' + f))];
const print = () => { const h = crypto.createHash('sha1'); for (const f of FILES) try { h.update(fs.readFileSync(path.join(HOME, f))); } catch { h.update('-'); } return h.digest('hex'); };
const BORN = print(); let sameAt = 0, same = true;
const fresh = () => { if (Date.now() - sameAt > 3000) { sameAt = Date.now(); same = print() === BORN; } return same ? 1 : 0; };

const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const cache = new Map();
const server = http.createServer((req, res) => {
  let name;
  try { name = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (name === '/healthz') { res.writeHead(200).end('ok'); return; }
  if (name === '/') name = '/index.html';
  const file = path.normalize(path.join(PUB, name));
  const type = TYPES[path.extname(file)];
  if (!file.startsWith(PUB + path.sep) || !type) { res.writeHead(404).end('Not found'); return; }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('Not found'); return; }
    let c = cache.get(file);
    if (!c || c.m !== st.mtimeMs) { const raw = fs.readFileSync(file); c = { m: st.mtimeMs, raw, gz: zlib.gzipSync(raw) }; cache.set(file, c); }
    const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, { 'content-type': type, 'cache-control': type === 'image/webp' ? 'public, max-age=3600' : 'no-cache', 'x-content-type-options': 'nosniff', ...(gz && { 'content-encoding': 'gzip' }) });
    res.end(gz ? c.gz : c.raw);
  });
});

// A phone drops its connection while its owner is in a chat app sending the code, so a waiting room must outlast that.
const SEAT_HELD = 120000, ROOM_HELD = 600000;
const rooms = new Map();
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, which look like 1 and 0
const BOT_NAMES = ['Bram', 'Isolde', 'Corvin', 'Wren', 'Oswin', 'Maeve', 'Torben', 'Lyra'];
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, n);
const send = (ws, o) => { if (ws && ws.readyState === 1 && ws.bufferedAmount < 400000) ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };

class Room {
  constructor() {
    do this.code = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (rooms.has(this.code));
    this.seats = [null, null, null, null]; // { name, cls, token, ws }
    this.match = null;
    this.level = 'normal'; // how hard it is; only the host changes it
    this.emptySince = 0;
    rooms.set(this.code, this);
  }
  get host() { return this.seats.findIndex((s) => s && s.ws); }
  all(o, skip) { const m = JSON.stringify(o); for (const s of this.seats) if (s && s.ws && s !== skip) send(s.ws, m); }
  lobby() {
    this.seats.forEach((s, i) => s && send(s.ws, {
      k: 'room', lan: lanUrl(), code: this.code, you: i, host: this.host, level: this.level, playing: !!this.match,
      seats: this.seats.map((q) => q && { name: q.name, cls: q.cls, on: !!q.ws }),
    }));
  }
  sit(ws, name, token) {
    let i = token ? this.seats.findIndex((s) => s && s.token === token) : -1;
    if (i >= 0) { // the same person coming back after a dropped connection
      const old = this.seats[i].ws;
      if (old && old !== ws) { old.room = null; old.close(4000, 'opened elsewhere'); }
      this.seats[i].ws = ws;
      if (this.match) this.match.players[i].bot = false;
    } else {
      if (this.match) return 'That game has already started. Ask your friends for a rematch.';
      i = this.seats.findIndex((s) => !s);
      if (i < 0) return 'That room is full.';
      this.seats[i] = { name, cls: null, token: crypto.randomUUID(), ws };
    }
    ws.room = this; ws.seat = this.seats[i];
    send(ws, { k: 'joined', code: this.code, token: ws.seat.token, fresh: this.match ? 1 : fresh() });
    this.lobby();
    if (this.match) this.sendStart(i);
    return null;
  }
  leave(ws, forGood) {
    const i = this.seats.indexOf(ws.seat);
    ws.room = ws.seat = null;
    if (i < 0 || this.seats[i].ws !== ws) return;
    this.seats[i].ws = null;
    if (this.match) { // a bot plays on for them until they return
      this.match.players[i].bot = true;
      this.all({ k: 'chat', sys: 1, text: this.seats[i].name + ' lost connection. A bot is playing for them.' });
      if (forGood) this.seats[i].token = null;
    } else if (forGood) this.seats[i] = null;
    else this.seats[i].goneAt = Date.now();
    this.lobby();
  }
  start() {
    const free = CLASSES.filter((c) => !this.seats.some((s) => s && s.cls === c)).sort(() => Math.random() - 0.5);
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    this.cast = this.seats.map((s) => ({ name: s ? s.name : names.pop() + ' (bot)', cls: (s && s.cls) || free.pop(), bot: !s || !s.ws }));
    this.match = new Match({ seed: crypto.randomInt(1, 1e9), players: this.cast, level: this.level });
    this.n = 0;
    this.last = performance.now();
    this.acc = 0;
    this.gate = { ready: [false, false, false, false], until: this.last + tune.load_wait * 1000, go: 0 }; // nothing moves until everyone's island has loaded
    this.seats.forEach((_, i) => this.sendStart(i));
    this.lobby();
  }
  ready(i) { // this player's island is built
    if (!this.gate || this.gate.ready[i]) return; this.gate.ready[i] = true;
    this.all({ k: 'ready', r: this.readyList() });
  }
  readyList() { return this.seats.map((s, i) => (!s || !s.ws || this.gate.ready[i] ? 1 : 0)); }
  snap() { const m = this.match, c = JSON.stringify(m.common()).slice(0, -1); this.seats.forEach((s, i) => { if (s && s.ws && s.ws.bufferedAmount < 24000) send(s.ws, c + ',"k":"s","me":' + JSON.stringify(m.selfView(i)) + '}'); }); } // on a clogged line an old picture is worth nothing: skip it
  hold(now) { // true while the match waits for its players, then through the countdown
    const g = this.gate; if (!g) return false;
    if (!g.go) { if (now < g.until && this.readyList().includes(0)) return true; g.go = now + tune.countdown * 1000; this.all({ k: 'count', n: tune.countdown }); this.snap(); }
    if (now < g.go) return true;
    this.gate = null; this.last = now; this.acc = 0; this.all({ k: 'go' }); return false;
  }
  sendStart(i) {
    const s = this.seats[i];
    if (s) send(s.ws, { k: 'start', seed: this.match.seed, level: this.match.level, you: i, players: this.cast.map((p) => ({ name: p.name, cls: p.cls, bot: p.bot })), turned: this.match.traitor >= 0 ? 1 : 0, result: this.match.result, ...(this.gate && { wait: 1, r: this.readyList(), ...(this.gate.go && { n: Math.max(0, (this.gate.go - performance.now()) / 1000) }) }) });
  }
  step(now) {
    const m = this.match;
    if (!m || m.phase === 'end' || this.hold(now)) return;
    this.acc = Math.min(0.25, this.acc + (now - this.last) / 1000);
    this.last = now;
    while (this.acc >= 1 / 30) {
      this.acc -= 1 / 30;
      m.tick();
      this.n++;
      if (m.events.length) {
        const ev = m.events; m.events = [];
        this.seats.forEach((s, i) => {
          if (!s || !s.ws) return;
          const mine = ev.filter((e) => e.to === undefined || e.to === i).map((e) => e.e);
          if (mine.length) send(s.ws, { k: 'ev', e: mine });
        });
      }
      if (this.n % 2 === 0) this.snap();
    }
  }
}

const num = (x, lo, hi) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : 0);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('error', () => {}); // the web server's own errors are handled at the bottom
wss.on('connection', (ws) => {
  ws.alive = true;
  ws.allow = 60; ws.chatAllow = 5; ws.tries = 0;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => ws.room && ws.room.leave(ws, false));
  ws.on('message', (data) => {
    if (--ws.allow < -200) { ws.close(4008, 'too many messages'); return; }
    if (ws.allow < 0) return;
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const room = ws.room;
    if (m.k === 'create' || m.k === 'join') {
      if (room) return;
      const name = clean(m.name, 14) || 'Hero';
      if (m.k === 'create') {
        if (rooms.size >= 500) { send(ws, { k: 'err', text: 'The server is full right now.' }); return; }
        new Room().sit(ws, name);
        return;
      }
      if (++ws.tries > 15) { ws.close(4008, 'too many tries'); return; } // no guessing codes
      const r = rooms.get(clean(m.code, 4).toUpperCase());
      const bad = r ? r.sit(ws, name, typeof m.token === 'string' ? m.token : null) : 'No room with that code. Check it with your friend.';
      if (bad) send(ws, { k: 'err', text: bad });
      return;
    }
    if (!room) return;
    const i = room.seats.indexOf(ws.seat), g = room.match;
    if (i < 0) return;
    if (m.k === 'ready' && g) { room.ready(i); if (room.gate?.go) send(ws, JSON.stringify(g.common()).slice(0, -1) + ',"k":"s","me":' + JSON.stringify(g.selfView(i)) + '}'); }
    else if (room.gate && ['in', 'pow', 'vote', 'answer'].includes(m.k)) return; // too early
    else if (m.k === 'in' && g) {
      g.input(i, { seq: num(m.s, 0, 1e9), mx: num(m.x, -1, 1), mz: num(m.z, -1, 1), yaw: num(m.w, -1e4, 1e4), b: num(m.b, 0, 15) | 0 });
    } else if (m.k === 'pow' && g) g.power(i, ['summon', 'dark', 'curse', 'fake', 'ritual', 'snare', 'shades', 'blink', 'nova', 'reap'].includes(m.p) ? m.p : '');
    else if (m.k === 'vote' && g) g.vote(i, m.t);
    else if (m.k === 'answer' && g) g.answer(i, m.v === 1);
    else if (m.k === 'pick' && !g) {
      const cls = CLASSES.includes(m.c) ? m.c : null;
      if (cls && room.seats.some((s) => s && s !== ws.seat && s.cls === cls)) return;
      ws.seat.cls = cls;
      room.lobby();
    } else if (m.k === 'level' && !g) {
      if (room.host !== i || !Object.hasOwn(LEVELS, m.v)) return;
      room.level = m.v; room.lobby();
    } else if (m.k === 'start' && !g && room.host === i) room.start();
    else if (m.k === 'again' && g && g.phase === 'end') { room.match = null; room.seats = room.seats.map((s) => (s && s.ws ? s : null)); room.lobby(); }
    else if (m.k === 'leave') room.leave(ws, true);
    else if (m.k === 'chat') {
      const text = clean(m.t, 120);
      if (!text || --ws.chatAllow < 0) return;
      const ghost = g && g.phase === 'play' && g.players[i].st === 'ghost'; // the dead talk only to the dead
      const out = { k: 'chat', i, name: ws.seat.name, text, ghost: ghost ? 1 : 0 };
      if (!ghost) room.all(out);
      else room.seats.forEach((s, j) => s && s.ws && g.players[j].st === 'ghost' && send(s.ws, out));
    } else if (m.k === 'ping') send(ws, { k: 'pong', t: m.t });
  });
});

setInterval(() => { const now = performance.now(); for (const r of rooms.values()) r.step(now); }, 1000 / 60);
setInterval(() => { for (const ws of wss.clients) { ws.allow = Math.min(120, ws.allow + 60); ws.chatAllow = Math.min(5, ws.chatAllow + 0.7); } }, 1000);
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); }
  const now = Date.now();
  for (const r of rooms.values()) {
    if (!r.match) r.seats.forEach((s, i) => { if (s && !s.ws && now - s.goneAt > SEAT_HELD) { r.seats[i] = null; r.lobby(); } });
    if (r.seats.some((s) => s && s.ws)) r.emptySince = 0;
    else if (!r.emptySince) r.emptySince = now;
    else if (now - r.emptySince > (r.match ? 90000 : ROOM_HELD)) rooms.delete(r.code);
  }
}, 10000);

let PORT = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) || process.env.PORT) || 3000, HOST = process.argv.includes('--local') ? '127.0.0.1' : process.env.HOST || '0.0.0.0';
server.on('error', (e) => { // that number is busy, probably by another copy of the game: take the next one
  if (e.code !== 'EADDRINUSE' || PORT > 65000) throw e;
  console.log('Port ' + PORT + ' is taken, probably by an older copy of the game that is still running. Close it if you do not need it.');
  server.listen(++PORT, HOST);
});
const lanUrl = () => { const a = HOST === '0.0.0.0' && lanAddresses(os.networkInterfaces())[0]; return a ? 'http://' + a + ':' + PORT : null; };
server.on('listening', () => {
  console.log('The Last 4 of Us is running.');
  console.log('  On this computer:  http://localhost:' + PORT);
  if (HOST !== '0.0.0.0') return;
  if (lanUrl()) console.log('  On phones and other computers on the same Wi-Fi:  ' + lanUrl());
  else console.log('  No Wi-Fi or network found, so other devices cannot join.');
});
server.listen(PORT, HOST);
