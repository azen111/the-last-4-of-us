// Menus, HUD, map, vote and results. Text from other players is only ever set as text, never HTML.
import { HEROES, CLASSES, tune, LEVELS, SECRETS, WITCH } from '../config.js';
import { HERO_COLOR } from './models.js';
export const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

const P = {
  wizard: '<path d="M12 2l5 13H7z"/><path d="M3 17c4-2.4 14-2.4 18 0-4 3-14 3-18 0z"/><path d="M12 6l1 2.200 2 .3-1.500 1.500.4 2.200L12 11.200" fill="#fff"/>',
  knight: '<path d="M12 2l8 3v6c0 5.500-3.500 9-8 11-4.500-2-8-5.500-8-11V5z"/><path d="M11 6h2v4h4v2h-4v6h-2v-6H7v-2h4z" fill="#fff"/>',
  warrior: '<path d="M11 3h2v19h-2z"/><path d="M13 4c5-2 8 1 8 5s-3 7-8 5zM11 4C6 2 3 5 3 9s3 7 8 5z"/>',
  archer: '<path d="M6 2c9 1 13 8 13 10S15 21 6 22l1-2c6-1.500 9-5 9-8S13 5.500 7 4z"/><path d="M2 11h13V8l6 4-6 4v-3H2z" fill="#fff"/>',
  healer: '<path d="M12 2a5 5 0 015 5 5 5 0 01-3.500 4.800V22h-3V11.800A5 5 0 017 7a5 5 0 015-5zm0 2.800a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400z"/><path d="M17.500 13h2v2.500H22v2h-2.500V20h-2v-2.500H15v-2h2.500z" fill="#fff"/>',
  assassin: '<path d="M3 3l2.500.5L15 14l-1.500 1.500L4 6z"/><path d="M21 3l-2.500.5L9 14l1.500 1.500L20 6z"/><path d="M5.500 14.500l4 4L8 20l-1.500-.5L4.500 21 3 19.500l1.500-2L4 16zM18.500 14.500l-4 4L16 20l1.500-.5 2 1.500 1.500-1.500-1.500-2 .5-1.500z" fill="#fff"/>',
  brute: '<path d="M3.500 9.500a2 2 0 014-.5V5.500a2.100 2.100 0 014.200 0 2.100 2.100 0 014.200 0V7a2 2 0 014 .5V13c0 3.500-1.800 5.500-4.400 6.200V22H7.500v-2.800C5 18.300 3.500 16.500 3.500 14z"/><path d="M7.200 9.500h1v3h-1zM11.300 9h1v3.500h-1zM15.500 9.500h1v3h-1zM6 14.500h8.500v1.600H6z" fill="#fff"/>',
  rune: '<path d="M5 2h14l2 5v15H3V7z"/><path d="M11 6h2v5l4-2v2l-4 2v5h-2v-4l-4 2v-2l4-2z" fill="#10152f"/>',
  hand: '<path d="M7 11V5a1.500 1.500 0 013 0v5h.6V3.500a1.500 1.500 0 013 0V10h.6V5a1.500 1.500 0 013 0v8l1.300-2.300a1.500 1.500 0 012.600 1.500L18 19c-1 2-3 3-6 3-4 0-6-3-6-6z"/>',
  sword: '<path d="M20 2l2 2-11 11-3-3zM6 12l6 6-2 2-2-2-4 4-2-2 4-4-2-2z"/>', jump: '<path d="M12 3l8 9h-5v4H9v-4H4zM5 19h14v2H5z"/>',
  chat: '<path d="M3 4h18v12H11l-5 5v-5H3z"/>', sound: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 8c2 2 2 6 0 8M18.500 5.500c4 4 4 9 0 13" fill="none" stroke="currentColor" stroke-width="2"/>', mute: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2"/>', full: '<path d="M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z"/>', menu: '<path d="M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z"/>',
};
export function icon(k) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'currentColor'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = P[k]; return s; }

export function show(name) { for (const k of ['menu', 'lobby', 'hud']) $(k).hidden = k !== name; if (name !== 'hud') for (const k of ['vote', 'end', 'reveal', 'pause', 'offer']) $(k).hidden = true; }

// Opened as localhost, the page's own address is no use to a friend: use the computer's Wi-Fi address
export const inviteBase = (m) => (m?.lan && location.protocol === 'http:' && /^(localhost|[\d.]+)$/.test(location.hostname) ? m.lan : location.origin);
export function lobby(m, pick, level) {
  $('lcode').textContent = m.code;
  $('picks').replaceChildren(...CLASSES.map((c) => {
    const owner = m.seats.findIndex((s) => s && s.cls === c), b = el('button', 'pick' + (owner === m.you ? ' mine' : ''));
    b.style.setProperty('--c', HERO_COLOR[c]);
    b.append(icon(c), el('b', '', HEROES[c].label), el('span', '', HEROES[c].blurb), el('em', '', owner === m.you ? 'You' : owner >= 0 ? m.seats[owner].name : ''));
    b.disabled = owner >= 0 && owner !== m.you;
    b.onclick = () => pick(owner === m.you ? null : c);
    return b;
  }));
  const own = m.seats[m.you]?.cls; $('pickinfo').textContent = own ? HEROES[own].label + ': ' + HEROES[own].blurb : 'Pick your hero, or leave it to chance.';
  $('seats').replaceChildren(...m.seats.map((s, i) => el('div', 'seat' + (s ? '' : ' none'), s ? s.name + (i === m.host ? ' (host)' : '') + (s.on ? '' : ' (away)') : 'Bot')));
  $('levelrow').hidden = !m.level; // a server from before this update has no levels
  $('levels').replaceChildren(...Object.entries(LEVELS).map(([k, v]) => { const b = el('button', 'level' + (k === m.level ? ' mine' : ''), v.label); b.disabled = m.host !== m.you && k !== m.level; b.setAttribute('aria-pressed', k === m.level); b.onclick = () => { if (m.host === m.you) level(k); }; return b; }));
  $('levelnote').textContent = (LEVELS[m.level]?.blurb || '') + (m.host === m.you ? '' : ' The host chooses.');
  const boss = m.host === m.you, n = m.seats.filter(Boolean).length;
  $('start').hidden = !boss;
  $('lnote').textContent = (n < 4 ? (m.lan && inviteBase(m) === m.lan ? 'Friends on your Wi-Fi: open ' + m.lan.slice(7) + ' and type the code. ' : 'Send the code to your friends. ') + 'Bots play the empty seats. ' : 'Everyone is here. ') + (boss ? '' : 'Waiting for ' + (m.seats[m.host]?.name || 'the host') + ' to start.');
}

export function toast(text, cls = '', secs = 3.6) {
  const t = el('div', 'toast ' + cls, text); $('toasts').append(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), secs * 1000);
}
export function chatLine(m) {
  for (const id of ['log', 'vlog']) {
    const p = el('p', m.sys ? 'sys' : m.ghost ? 'dead' : '');
    if (!m.sys) { const b = el('b', '', m.name + ': '); b.style.color = m.color || '#fff'; p.append(b); }
    p.append(m.text); $(id).append(p);
    while ($(id).children.length > (id === 'log' ? 6 : 60)) $(id).firstChild.remove();
    $(id).scrollTop = 1e6;
    if (id === 'log') setTimeout(() => p.remove(), 14000);
  }
}

let rows = [];
export function setup(players, you) {
  const cls = players[you].cls, c = HERO_COLOR[cls];
  rows = players.map((p) => { const r = el('div', 'mate'), d = el('div'), n = el('span', '', p.name), u = el('u'), i = el('i'); r.style.setProperty('--c', HERO_COLOR[p.cls]); u.append(i); d.append(n, u); r.append(icon(p.cls), d); return { r, i, n, name: p.name, max: HEROES[p.cls].hp }; });
  $('team').replaceChildren(...rows.filter((_, i) => i !== you).map((x) => x.r));
  $('runes').replaceChildren(...[0, 1, 2, 3].map(() => icon('rune')));
  $('bar').querySelector('b').style.left = tune.portal_need + '%';
  for (const id of ['sp', 'tsp']) { $(id).style.setProperty('--c', c); $(id).replaceChildren(icon(cls)); }
  $('spname').textContent = 'Q  ' + HEROES[cls].special.name;
  for (const id of ['log', 'vlog', 'toasts']) $(id).replaceChildren();
  $('evil').hidden = $('offer').hidden = true; $('evil').replaceChildren(); $('task').textContent = ''; $('hud').classList.remove('hunt', 'witch'); $('boss').querySelector('span').textContent = 'The Grave King'; $('vig').style.opacity = 0; $('map').classList.remove('large');
}
const mmss = (s) => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const VERB = { revive: 'revive', crystal: 'take the dark crystal', place: 'set the rune stone', mend: 'mend the portal', rune: 'pick up the rune stone', search: 'cleanse the shrine', trace: 'read the dark trace', leave: 'leave the rune here (secret)', kneel: 'kneel at the shrine (secret)', scratch: 'scratch a false trace (secret)' };
export const errand = (k, o, players) => SECRETS[k].text.replace('{n}', o >= 0 ? players[o].name : '');
const text = (e, s) => { if (e.textContent !== s) e.textContent = s; };

export function update(s, you, mobile, map) {
  const P0 = s.P[you], me = s.me;
  text($('clock'), mmss(s.left)); $('clock').className = s.left < 60 ? 'late' : '';
  $('bar').firstChild.style.width = s.rep + '%'; $('bar').className = s.runes >= 4 && s.rep >= tune.portal_need ? 'ok' : '';
  [...$('runes').children].forEach((r, i) => r.setAttribute('class', i < s.runes ? 'on' : ''));
  const king = s.E.find((e) => e[1] === 'b'); $('boss').hidden = !king; $('hud').classList.toggle('king', !!king); if (king) $('boss').querySelector('b').style.width = Math.max(0, king[5]) * 100 + '%';
  const W = s.ph === 'hunt' || s.ph === 'end' ? s.W : null, hag = W?.i === you; $('hud').classList.toggle('hunt', !!W); $('hud').classList.toggle('witch', hag); if (W) { $('boss').hidden = false; text($('boss').querySelector('span'), W.stun ? (hag ? 'You cannot move yet' : 'The witch cannot move!') : 'The Witch: ' + rows[W.i].name); $('boss').querySelector('b').style.width = (W.stun ? 0 : W.poise * 100) + '%'; text($('spname'), hag ? 'Q  Dark Hex' : 'Q  ' + HEROES[map.cls].special.name); }
  const T = me.task; text($('task'), T && !T.done && s.ph === 'play' ? 'Secret: ' + errand(T.k, T.o, rows) + (T.need > 1 ? '  ' + T.v + ' / ' + T.need + ' s' : '') : '');
  const carrying = P0[6], looking = s.woken - s.runes - s.L.length - s.P.filter((p) => p[6]).length;
  text($('goal'), W ? (hag ? (W.open ? (W.shut > 0 ? 'The portal is shut for ' + Math.ceil(W.shut) : 'Stop them! Claw them out of the light') : 'Catch them! The portal opens in ' + Math.ceil(W.opens)) : P0[5] === 'safe' ? 'You are safe. Through: ' + W.safe + ' of ' + W.need : P0[5] === 'ghost' ? 'You were left behind' : P0[5] === 'down' ? 'You are down! A friend can still lift you' : Math.hypot(P0[0], P0[2]) > W.storm ? 'GET OUT OF THE STORM!' : W.shut > 0 ? 'She shut the portal! Hit her, or wait ' + Math.ceil(W.shut) : W.open ? 'RUN TO THE PORTAL! Through: ' + W.safe + ' of ' + W.need : 'Survive! The portal opens in ' + Math.ceil(W.opens))
    : P0[5] === 'ghost' ? 'You are a ghost. You still get a vote.'
    : P0[5] === 'down' ? (me.evil ? 'You are playing dead' : 'You are down! Hold on for ' + P0[10])
    : king && !carrying ? 'Dodge the red circles, jump the shockwaves'
    : carrying ? 'Carry the rune stone to the portal' : s.L.length ? 'A rune stone is lying on the ground'
    : looking > 0 ? 'Search the shrines for a rune stone' : s.rep < s.runes * 25 - 0.5 ? 'Mend the portal'
    : s.runes < 4 ? 'Hold on: the next rune stone will wake soon' : 'Defend the portal until the time runs out');
  s.P.forEach((p, i) => { const r = rows[i]; r.i.style.width = (p[4] / r.max) * 100 + '%'; r.r.className = 'mate ' + p[5] + (s.C?.includes(i) ? ' clear' : ''); text(r.n, (W?.i === i ? 'Witch: ' : p[5] === 'safe' ? 'Safe: ' : p[5] === 'down' ? p[10] + 's ' : p[6] ? 'Rune: ' : '') + r.name); });
  const hp = P0[4]; $('hp').firstChild.style.width = (hp / me.max) * 100 + '%'; $('hp').className = hp < me.max * 0.3 ? 'low' : ''; text($('hp').lastChild, me.evil ? hp + ' (what they see)' : hp + ' / ' + me.max);
  const cd = (me.cd / (me.cdMax || HEROES[map.cls].special.cd)) * 100; $('sp').style.setProperty('--p', cd); $('tsp').style.setProperty('--p', cd);
  const k = me.act || me.hint; const slip = W && P0[5] === 'up' && W.slip[you] > 0; $('prompt').className = k || slip ? 'on' : '';
  if (slip) { text($('prompt').firstChild, 'Hold on! The portal is pulling you in'); $('prompt').querySelector('b').style.width = W.slip[you] * 100 + '%'; }
  else if (k) { text($('prompt').firstChild, (mobile ? 'Hold the hand to ' : 'Hold E to ') + (k === 'trace' && me.evil ? 'wipe the trace away' : VERB[k])); $('prompt').querySelector('b').style.width = (k === 'mend' ? s.rep : me.prog * 100) + '%'; }
  $('tuse').classList.toggle('ready', !!k);
}

export function offer(on, answer) {
  $('offer').hidden = !on; if (!on) return;
  $('oyes').disabled = $('ono').disabled = false; $('oyes').className = $('ono').className = '';
  const say = (v, b) => { answer(v); $('oyes').disabled = $('ono').disabled = true; b.className = 'mine'; };
  $('oyes').onclick = () => say(1, $('oyes')); $('ono').onclick = () => say(0, $('ono'));
}
export function offerTick(s) {
  const said = s.me.said, n = Math.ceil(s.O); $('obtns').hidden = said === 2; if (said >= 0) $('oyes').disabled = $('ono').disabled = true;
  text($('osaid'), said === 2 ? 'The darkness has no use for a ghost.' : said >= 0 ? 'Nobody can see what you chose. Keep a straight face.' : 'Answer within ' + n + (n === 1 ? ' second' : ' seconds') + '. Silence means no.');
}
export function chosen(forced) { $('revwhy').textContent = forced ? 'Nobody said yes, so the darkness took you' : 'You said yes, and the darkness chose you'; }
const HUNTS = [['snare', 'Root them'], ['shades', 'Call shades'], ['blink', 'Rush ahead'], ['seal', 'Shut portal']];
export function powers(e, use) {
  const box = $('evil');
  if (box.dataset.mode !== 'hunt' || box.hidden || !box.children.length) { box.dataset.mode = 'hunt'; box.hidden = false; for (const id of ['sp', 'tsp']) { $(id).style.setProperty('--c', '#8a2be2'); $(id).replaceChildren(icon('hand')); } box.replaceChildren(el('p', '', 'Attack: claw. Q: hex'), ...HUNTS.map(([k, name], i) => { const b = el('button'); b.dataset.k = k; b.append(el('span', '', i + 1 + '  ' + name), el('span')); b.onclick = () => use(k); return b; })); }
  for (const b of box.querySelectorAll('button')) { const cd = e.cd[b.dataset.k] || 0; b.disabled = !!cd || !!e.stun; text(b.lastChild, cd ? String(cd) : ''); }
}

const POWERS = [['summon', 'Summon zombies'], ['dark', 'Put out lanterns'], ['curse', 'Curse a rune'], ['fake', 'Play dead'], ['ritual', 'Break the portal']];
export function evil(e, use) {
  const box = $('evil');
  if (box.hidden) {
    box.hidden = false; box.dataset.mode = 'evil';
    box.append(el('p', '', ''), ...POWERS.map(([k, name], i) => { const b = el('button'); b.dataset.k = k; b.append(el('span', '', i + 1 + '  ' + name), el('span')); b.onclick = () => use(k); return b; }));
    $('vig').style.setProperty('--v', 'rgba(140,50,220,.5)');
  }
  text(box.firstChild, e.n < e.need ? 'Dark crystals: ' + e.n + ' of ' + e.need : 'Go to the portal and break it');
  for (const b of box.querySelectorAll('button')) {
    const k = b.dataset.k, cd = e.cd[k] || 0; let ok = !cd, note = cd ? String(cd) : '';
    if (k === 'curse') { ok = ok && !!e.canCurse; if (!cd) note = e.uses + ' left'; }
    if (k === 'fake' && e.faking) { ok = true; note = 'get up'; }
    if (k === 'ritual') { ok = e.n >= e.need && !!e.near; note = e.ritual >= 0 ? 'stop' : e.n < e.need ? e.n + '/' + e.need : ''; b.className = ok ? 'hot' : ''; }
    if (e.faking && k !== 'fake') ok = false;
    b.disabled = !ok; text(b.lastChild, note);
  }
}

export function drawMap(s, world, you, view) {
  const c = $('map'), g = c.getContext('2d'), R = 160, k = R / 116, me = s.P[you], X = (x) => R + x * k, Z = (z) => R + z * k;
  g.clearRect(0, 0, 320, 320);
  g.fillStyle = 'rgba(120,140,172,.78)'; g.beginPath(); g.arc(R, R, 108 * k, 0, 7); g.fill();
  g.strokeStyle = s.runes >= 4 && s.rep >= tune.portal_need ? '#63e08f' : '#74e0ff'; g.lineWidth = 6; g.beginPath(); g.arc(R, R, 12, 0, 7); g.stroke();
  world.shrines.forEach((h, i) => { const open = s.S[i] < 0; g.beginPath(); g.moveTo(X(h.x), Z(h.z) - 11); g.lineTo(X(h.x) + 8, Z(h.z)); g.lineTo(X(h.x), Z(h.z) + 11); g.lineTo(X(h.x) - 8, Z(h.z)); g.closePath(); if (open) { g.strokeStyle = 'rgba(200,205,235,.6)'; g.lineWidth = 2; g.stroke(); } else { g.fillStyle = '#d9a5ff'; g.fill(); } });
  for (const [, x, z] of s.L) { g.fillStyle = '#ffc857'; g.fillRect(X(x) - 7, Z(z) - 8, 14, 16); }
  if (s.me.evil) for (const [x, z, got] of s.me.evil.cr) if (!got) { g.fillStyle = '#a02cff'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(X(x), Z(z), 8, 0, 7); g.fill(); g.stroke(); }
  if (s.W && s.ph === 'hunt') { g.fillStyle = 'rgba(74,14,120,.72)'; g.beginPath(); g.arc(R, R, 108 * k, 0, Math.PI * 2); g.moveTo(R + Math.min(108, s.W.storm) * k, R); g.arc(R, R, Math.min(108, s.W.storm) * k, 0, Math.PI * 2, true); g.fill(); g.strokeStyle = '#ff7af0'; g.lineWidth = 4; g.beginPath(); g.arc(R, R, Math.min(108, s.W.storm) * k, 0, 7); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 26px system-ui, sans-serif';
  for (const [, x, z] of s.T || []) if (s.me.evil || Math.hypot(x - view.x, z - view.z) < 45) { g.fillStyle = '#6a1fc0'; g.strokeStyle = '#e2b8ff'; g.lineWidth = 3; g.beginPath(); g.arc(X(x), Z(z), 15, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText('?', X(x), Z(z) + 1); }
  for (const e of s.E) if (e[1] === 'b') { g.fillStyle = '#ff4a3c'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(X(e[2]), Z(e[3]), 13, 0, 7); g.fill(); g.stroke(); }
  s.P.forEach((p, i) => {
    if (p[5] === 'ghost' && me[5] !== 'ghost') return;
    if (p[5] === 'safe') return; if (s.W?.i === i) { g.fillStyle = '#ff4be0'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(X(p[0]), Z(p[2]), 13, 0, 7); g.fill(); g.stroke(); return; }
    const mine = i === you, yaw = mine ? view.yaw : p[3];
    g.save(); g.translate(X(mine ? view.x : p[0]), Z(mine ? view.z : p[2])); g.rotate(-yaw);
    g.fillStyle = p[5] === 'down' ? '#ff4a3c' : mine ? '#fff' : HERO_COLOR[view.players[i].cls]; g.strokeStyle = '#10152f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
  });
}

export function vote(players, you, send, say, s) {
  const F = s?.F, clear = s?.C || [];
  $('vote').hidden = false; $('vnone').className = 'ghostbtn';
  const pick = (t, b) => { send(t); for (const o of [...$('vcards').children, $('vnone')]) o.classList.remove('mine'); b.classList.add('mine'); };
  $('vcards').replaceChildren(...players.map((p, i) => { const b = el('button', 'vcard'); b.style.setProperty('--c', HERO_COLOR[p.cls]); b.append(icon(p.cls), el('b', '', i === you ? p.name + ' (you)' : p.name), ...(F ? [el('em', '', 'Mended ' + F[i][0] + '%, ' + F[i][1] + (F[i][1] === 1 ? ' rune' : ' runes')), el('em', F[i][3] >= 90 ? 'odd' : '', 'Alone for ' + mmss(F[i][3]))] : []), el('small', '', 'Deciding...')); if (clear.includes(i)) { b.classList.add('clear'); b.append(el('i', '', 'Innocent')); b.append(b.querySelector('small')); } b.disabled = i === you || clear.includes(i); b.onclick = () => pick(i, b); return b; }));
  const n = players.filter((_, i) => !clear.includes(i) && i !== you).length; $('vhint').textContent = clear.length ? 'Proven innocent: ' + clear.map((i) => (i === you ? 'you' : players[i].name)).join(' and ') + '. That leaves ' + n + ' other' + (n === 1 ? '' : 's') + '.' : 'No trace was read, so nobody is proven innocent.';
  $('vnone').onclick = () => pick(-1, $('vnone'));
  $('quick').replaceChildren(...['It was not me!', 'It was my secret mission!', 'I saw someone at the portal', 'Trust me', 'Who was missing?', ...players.filter((_, i) => i !== you && !clear.includes(i)).map((p) => 'I think it is ' + p.name)].map((t) => { const b = el('button', '', t); b.onclick = () => say(t); return b; }));
}
export function voteTick(s) { text($('vtime'), Math.ceil(s.left) + 's'); s.V.forEach((v, i) => { const c = $('vcards').children[i]; if (c) text(c.lastChild, v ? 'Voted' : 'Deciding...'); }); }

export function end(r, players, you) {
  $('vote').hidden = $('reveal').hidden = $('pause').hidden = true; $('end').hidden = false; $('end').className = r.winner;
  const evil = r.traitor >= 0 ? players[r.traitor] : null, won = (r.winner === 'heroes') !== (r.traitor === you);
  $('etitle').textContent = won ? (r.traitor === you ? 'The darkness wins!' : 'You escaped!') : 'You lose';
  const left = r.left >= 0 ? players[r.left].name : '';
  $('ewhy').textContent = { caught: left + ' was left behind on the island. The others got away.', innocent: left + ' was innocent. The traitor walked through the portal with everyone else.', nobody: 'Nobody was left behind, so the traitor went through the portal with everyone else.', escaped: (r.safe || []).map((i) => (i === you ? 'You' : players[i].name)).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' escaped the witch and left the island.' + (r.verdict === 'innocent' ? ' ' + left + ', who was innocent, had to stay.' : ''), hunted: 'The witch caught the heroes before ' + (r.verdict === 'innocent' ? 'one' : 'two') + ' could get through.' + (r.verdict === 'innocent' ? ' ' + left + ' was innocent.' : ''), destroyed: 'The portal was destroyed. Nobody leaves the island.', unfinished: 'Time ran out before the portal was ready.', dead: 'Every loyal hero has fallen.' }[r.reason];
  $('ewho').textContent = evil ? 'The traitor was ' + evil.name + ' the ' + HEROES[evil.cls].label + '.' : 'Nobody had turned yet.';
  const head = el('tr'); for (const h of ['Hero', 'Kills', 'Runes', 'Mended', 'Revives', 'Downs', 'Voted for']) head.append(el('th', '', h));
  $('estats').replaceChildren(head, ...players.map((p, i) => { const t = el('tr', i === r.traitor ? 'evil' : ''), q = r.stats[i], x = r.votes[i]; for (const c of [p.name, q.kills, q.runes, q.mend + '%', q.revives, q.down, x === null ? '-' : x < 0 ? 'nobody' : players[x].name]) t.append(el('td', '', String(c))); return t; }));
  const them = (i) => (i === you ? 'You' : players[i].name);
  $('efacts').replaceChildren(...players.map((p, i) => { const li = el('li'), said = r.said?.[i], b = el('b', said === 1 ? 'yes' : '', said === 1 ? 'said yes to the darkness' : said === 0 ? 'refused the darkness' : 'gave no answer'), e = (r.errands?.[i] || []).map(([k, o, done]) => errand(k, o, players).toLowerCase().replace(o >= 0 ? players[o].name.toLowerCase() : '\0', o >= 0 ? players[o].name : '') + (done ? ' (done)' : ' (not done)')); li.append(them(i) + ' ', b, e.length ? '. Secret missions: ' + e.join('; ') + '.' : '.'); return li; }));
  $('efacts').hidden = !r.said || r.traitor < 0;
  return won;
}
