// Menus, HUD, map, vote and results. Text from other players is only ever set as text, never HTML.
import { HEROES, CLASSES, tune, LEVELS, SECRETS, WITCH } from '../config.js';
import { HERO_COLOR } from './models.js';
import { keyName } from './controls.js';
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
  staff: '<path d="M14.200 9.800L4.500 21.500 2.500 19.700 12.500 8.300z"/><path d="M17 1l1.500 3.500L22 6l-3.500 1.500L17 11l-1.500-3.500L12 6l3.500-1.500z"/><path d="M8 2l.8 1.900 1.900.8-1.900.8L8 7.400l-.8-1.900-1.900-.8 1.900-.8zM20 13l.7 1.600 1.600.7-1.600.7-.7 1.600-.7-1.600-1.600-.7 1.600-.7z"/>',
  bow: '<path d="M7 1.500c8 2 12.500 6 12.500 10.500S15 20.500 7 22.500l.8-2c5.200-1.700 8.700-4.700 8.700-8.500S13 5.200 7.800 3.500z"/><path d="M7.200 3l.9.2v17.600l-.9.2z"/><path d="M1 11h15V8.500l6 3.500-6 3.500V13H1z"/>',
  sun: '<path d="M11.400 11.200l1.500 1.500-8.800 9.300-1.700-1.600z"/><path fill-rule="evenodd" d="M15.500 3.700a5 5 0 110 10 5 5 0 010-10zm0 2.500a2.500 2.500 0 100 5 2.500 2.500 0 000-5z"/><path d="M14.700.5h1.600v2.300h-1.600zM14.700 14.600h1.600v2.300h-1.600zM21.400 7.900h2.300v1.600h-2.300zM7.300 7.900h2.300v1.600H7.300zM19.600 3.500L21.200 2l1.100 1.100-1.600 1.600zM8.700 3.100L9.800 2l1.600 1.500-1.100 1.200zM19.600 13.900l1.100-1.200 1.600 1.600-1.100 1.100z"/>',
  claw: '<path d="M4 2c0 8 1.500 14 5.500 20C3.500 17 1 10 4 2zM11 1c0 8 1.500 15 5.500 22-6-6-8.500-13.500-5.500-22zM18 2c0 6 .8 11 4 16-5-4-7-9.500-4-16z"/>',
  flame: '<path d="M12.500 1c.8 4.500 6 6.500 6 13a6.500 6.500 0 01-13 0c0-3 1.500-5 2.700-6.500.3 1.800 1 2.700 2.100 3.200C10 7 10.500 3.500 12.500 1z"/><path d="M12 13c1.500 1.500 2.500 2.500 2.500 4.500a2.500 2.500 0 01-5 0c0-1.800 1.500-2.500 2.500-4.500z" fill="#fff"/>',
  spin: '<path d="M19.800 11A8 8 0 006 6.500M4.200 13A8 8 0 0018 17.500" fill="none" stroke="currentColor" stroke-width="3"/><path d="M8.500 2v7H1.800zM15.500 22v-7h6.700z"/>',
  pierce: '<path d="M7 10.500h8V6l8 6-8 6v-4.500H7z"/><path d="M1 10.500h4v3H1zM4 6h6v2H4zM4 16h6v2H4z"/>',
  roll: '<path d="M12 3a9 9 0 11-8.700 6.700l2.900.8A6 6 0 1012 6v3.200L6.800 5 12 .8z"/><circle cx="12" cy="12" r="2.600"/>',
  flask: '<path d="M9 1.500h6v2.200h-1V8c3.300 1 5.500 3.700 5.500 7 0 4.300-3.300 7.500-7.500 7.500S4.500 19.300 4.500 15c0-3.300 2.200-6 5.500-7V3.700H9z"/><path d="M7 14.500h10c.2 3.300-2 5.700-5 5.700s-5.200-2.400-5-5.700z" fill="#ff9a2e"/>',
  heart: '<path d="M12 21.500C4.500 16 1.500 12.500 1.500 8.200A5.500 5.500 0 0112 5.800a5.500 5.500 0 0110.500 2.400c0 4.300-3 7.800-10.500 13.300z"/><path d="M10.700 8h2.600v2.700H16v2.600h-2.700V16h-2.600v-2.700H8v-2.600h2.700z" fill="#fff"/>',
  dash: '<path d="M2 5l7 7-7 7h4.500l7-7-7-7zM11 5l7 7-7 7h4.500l7-7-7-7z"/>', hurl: '<path d="M8 2h7l4 3.500-1 5L13.500 13H8L4.500 9.500 5 5z"/><path d="M3 13l4 3h10l4-3v3.500L17.500 20v3h-11v-3L3 16.500z"/>',
  skull: '<path fill-rule="evenodd" d="M12 1.500c5.500 0 9 3.700 9 8.500 0 3.300-1.500 5.500-3.500 7v4.500h-11V17C4.500 15.500 3 13.300 3 10c0-4.800 3.500-8.500 9-8.500zM8.300 9A2.300 2.300 0 108.300 13.600 2.300 2.300 0 008.300 9zm7.400 0a2.300 2.300 0 100 4.600 2.300 2.300 0 000-4.600zM12 13.500l-1.500 3h3z"/>',
  gate: '<path fill-rule="evenodd" d="M12 1.500c5 0 8.500 4.500 8.500 10.500S17 22.500 12 22.500 3.500 18 3.500 12 7 1.500 12 1.500zm0 3C9 4.500 6.500 7.500 6.500 12S9 19.500 12 19.500s5.500-3 5.500-7.500S15 4.500 12 4.500z"/><path d="M12 7c1.800 1.500 2.800 3 2.800 5s-1 3.500-2.800 5c-1.800-1.500-2.800-3-2.800-5s1-3.500 2.800-5z"/>',
  alert: '<path d="M10 2h4l-.8 12h-2.400z"/><circle cx="12" cy="19" r="2.600"/>', tickm: '<path d="M3 12.500l3-3 4 4L18.500 5l3 3L10 19.500z"/>', eye: '<path fill-rule="evenodd" d="M12 5c5 0 9 3.500 11 7-2 3.500-6 7-11 7S3 15.500 1 12c2-3.500 6-7 11-7zm0 2.800a4.200 4.200 0 100 8.400 4.200 4.200 0 000-8.400z"/><circle cx="12" cy="12" r="2.200"/>',
  who: '<circle cx="12" cy="7.500" r="5.500"/><path d="M1.500 24c0-6 4.500-9.500 10.500-9.500S22.500 18 22.500 24z"/>', bot: '<path fill-rule="evenodd" d="M11 1h2v3h5a3 3 0 013 3v9a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h5zM8.500 8.500a2 2 0 100 4 2 2 0 000-4zm7 0a2 2 0 100 4 2 2 0 000-4zM8 14.500V16h8v-1.500z"/><path d="M6 20.500h12V24H6z"/>',
  gem: '<path d="M7 2h10l5 7-10 13L2 9z"/><path d="M8.500 9L12 18l3.500-9zM8.500 4L6 7.500h3zM15.500 4L18 7.500h-3z" fill="#fff"/>',
  summon: '<path d="M7 22v-6L3.500 11.500 5 10l3 2.500V4.500a1.300 1.300 0 012.600 0V10h.7V2.800a1.300 1.300 0 012.600 0V10h.7V4.500a1.300 1.300 0 012.600 0V13l1.800-2 1.500 1.200L17 17v5z"/><path d="M1 21.500h22V24H1z"/>',
  dark: '<path d="M15 1.500A10.500 10.500 0 1022.500 16 9 9 0 0115 1.500z"/><path d="M18.500 4l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  curse: '<path d="M5 2h14l2 5v15H3V7z"/><path d="M8 7l8 9.500M16 7l-8 9.500" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>',
  fake: '<circle cx="4.500" cy="15" r="3.500"/><path d="M9 12.500h9c3 0 5 2 5 5v1.500H9z"/><path d="M12 3h6v1.800l-3.500 3.400H18V10h-6.300V8.200L15.200 4.800H12zM19 1h4v1.300l-2.200 2.200H23V6h-4.200V4.700L21 2.500h-2z"/>',
  ritual: '<path fill-rule="evenodd" d="M12 1.500c5 0 8.500 4.500 8.500 10.500S17 22.500 12 22.500 3.500 18 3.500 12 7 1.500 12 1.500zm0 3.500c-3 0-5 3-5 7s2 7 5 7 5-3 5-7-2-7-5-7z"/><path d="M14 0l-4.500 8 3.500 1.500L9 16l1.800 1.200L9 24l7-9-3-2 3.500-5L13 6l3-6z" fill="#fff"/>',
  snare: '<path d="M12 22c-1-5-6-4-7-9-.6-3 2-5 2-8 2 2 1 5 1.500 7 .8 2.500 2.500 2 2.500-1S9.500 6 12 1.500C14.500 6 13 8 13 11s1.700 3.500 2.500 1c.5-2-.5-5 1.500-7 0 3 2.600 5 2 8-1 5-6 4-7 9z"/>',
  shades: '<path fill-rule="evenodd" d="M12 1.500c4.700 0 7.500 3.500 7.500 8V22l-2.500-2-2.500 2-2.500-2-2.500 2L7 20l-2.500 2V9.500c0-4.500 2.800-8 7.500-8zM9 8a1.800 2.200 0 100 4.400A1.800 2.200 0 009 8zm6 0a1.800 2.200 0 100 4.400A1.800 2.200 0 0015 8z"/>',
  blink: '<path d="M10 3l12 9-12 9v-5.500H7v-7h3z"/><path d="M1 8.500h4V10H1zM0 11.300h5v1.500H0zM1 14h4v1.500H1z"/>',
  nova: '<path d="M12 0l2.300 6.500L20 3l-2.500 6 6.500 3-6.500 3L20 21l-5.700-3.500L12 24l-2.300-6.500L4 21l2.500-6L0 12l6.500-3L4 3l5.700 3.500z"/><circle cx="12" cy="12" r="3" fill="#fff"/>',
  reap: '<path d="M8 22.500L17 5l2 1-9 17.500z"/><path d="M19.500 6.500C14 1 6 1.500 1.500 9 7 5.500 13 6 18 9.500z"/>',
  chat: '<path d="M3 4h18v12H11l-5 5v-5H3z"/>', sound: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 8c2 2 2 6 0 8M18.500 5.500c4 4 4 9 0 13" fill="none" stroke="currentColor" stroke-width="2"/>', mute: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" stroke-width="2"/>', full: '<path d="M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z"/>', menu: '<path d="M3 5h18v3H3zM3 10.500h18v3H3zM3 16h18v3H3z"/>',
};
const ATTACK = { wizard: 'staff', knight: 'sword', warrior: 'warrior', archer: 'bow', healer: 'sun', assassin: 'assassin', brute: 'brute' }, SPECIAL = { wizard: 'flame', knight: 'knight', warrior: 'spin', archer: 'pierce', healer: 'heart', assassin: 'dash', brute: 'hurl' };
export const face = (cls) => { const i = el('img'); i.src = 'faces/' + cls + '.webp'; i.alt = ''; i.draggable = false; return i; };
export const early = CLASSES.map(face); // fetched at once, so no screen waits for them
export function icon(k, ink) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'currentColor'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ink ? P[k].replaceAll('#fff', ink) : P[k]; return s; }
const arm = (atk, sp, c) => { for (const id of ['sp', 'tsp']) { $(id).style.setProperty('--c', c); $(id).replaceChildren(icon(sp, '#1a1d2b')); } for (const id of ['tatk', 'tatk2']) $(id).replaceChildren(icon(atk, atk === 'assassin' ? null : '#1a1d2b')); };

const PLAIN = () => arm('sword', 'knight', '#fff');
export const touchIcons = () => { if (!$('tatk').firstChild) { PLAIN(); $('tjump').replaceChildren(icon('jump')); } }; // the controls can be arranged before any hero is picked

// ---- Loading, and the seconds before the start ----
const TIPS = ['Stay in pairs. The traitor strikes when nobody is looking.', 'Purple traces show where dark magic was used. Read three and you are proven innocent.', 'A fallen friend has 30 seconds. Hold the use button beside them.', 'The Grave King stamps before a shockwave. Jump over it.', 'You can throw out the wrong hero at the vote. Watch who mends the portal.', 'Roll at the very last moment in the boss fight, and your next hit does double.', 'Crawlers are fast but weak. Shades can only be seen in the light.', 'The traitor cannot be hurt by zombies, but will act as if they are.'];
let tipT = 0, cards = [];
export function loading(m, level) {
  cards = m.players.map((p, i) => { const c = el('div', 'lcard'), t = el('div'), s = el('em', '', 'Loading'); c.style.setProperty('--c', HERO_COLOR[p.cls]); c.style.setProperty('--n', i); t.append(el('b', '', p.name), el('small', '', HEROES[p.cls].label), s); c.append(face(p.cls), t); if (i === m.you) c.append(el('i', '', 'You')); return { c, s, name: p.name, you: i === m.you }; });
  $('lcards').replaceChildren(...cards.map((x) => x.c)); $('llevel').textContent = 'Difficulty: ' + level; $('loading').className = ''; $('loading').hidden = false; document.body.classList.add('loading'); wet(); way(); $('lwait').textContent = 'Loading the island'; progress(0);
  let n = Math.floor(Math.random() * TIPS.length); const next = () => { $('ltip').textContent = 'Tip: ' + TIPS[n++ % TIPS.length]; }; next(); clearInterval(tipT); tipT = setInterval(next, 4500);
}
export function progress(k) { $('lbar').firstChild.style.transform = 'scaleX(' + k + ')'; }
export function readied(r) {
  const slow = []; cards.forEach((x, i) => { x.c.classList.toggle('ok', !!r[i]); text(x.s, r[i] ? 'Ready' : 'Loading'); if (!r[i]) slow.push(x); });
  if (cards.length && !slow.some((x) => x.you)) text($('lwait'), slow.length ? 'Waiting for ' + slow.map((x) => x.name).join(' and ') : 'Everyone is ready');
}
export function countdown(n) { const e = $('lcount').lastChild; $('loading').classList.add('go'); e.textContent = n; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; }
export function loaded(first) { // first: straight after the countdown, so it leaves with a word instead of vanishing
  clearInterval(tipT); document.body.classList.remove('loading'); if (!first) { $('loading').hidden = true; return; }
  $('lcount').lastChild.textContent = 'Go!'; $('loading').classList.add('go', 'bye'); setTimeout(() => { if ($('loading').classList.contains('bye')) $('loading').hidden = true; }, 700);
}

export function show(name) { for (const k of ['menu', 'lobby', 'hud']) $(k).hidden = k !== name; if (name !== 'hud') for (const k of ['vote', 'end', 'reveal', 'pause', 'offer']) $(k).hidden = true; }

// Opened as localhost, the page's own address is no use to a friend: use the computer's Wi-Fi address
export const inviteBase = (m) => (m?.lan && location.protocol === 'http:' && /^(localhost|[\d.]+)$/.test(location.hostname) ? m.lan : location.origin);
const sat = [];
export const CAST = CLASSES;
export function lobby(m, pick, level) {
  $('lcode').textContent = m.code; const here = m.code + '|';
  $('picks').replaceChildren(...CLASSES.map((c) => {
    const owner = m.seats.findIndex((s) => s && s.cls === c), b = el('button', 'pick' + (owner === m.you ? ' mine' : ''));
    b.style.setProperty('--c', HERO_COLOR[c]);
    b.setAttribute('aria-label', HEROES[c].label + (owner >= 0 ? ', ' + m.seats[owner].name : '')); b.append(face(c), el('b', '', HEROES[c].label), el('em', '', owner === m.you ? 'You' : owner >= 0 ? m.seats[owner].name : ''));
    b.disabled = owner >= 0 && owner !== m.you;
    b.onclick = () => pick(owner === m.you ? null : c);
    return b;
  }));
  const own = m.seats[m.you]?.cls; $('pickinfo').style.setProperty('--c', own ? HERO_COLOR[own] : ''); $('pickinfo').replaceChildren(...(own ? [el('b', '', HEROES[own].label + '. '), HEROES[own].blurb] : ['Tap a face to pick your hero, or leave it to chance.']));
  $('seats').replaceChildren(...m.seats.map((s, i) => {
    const e = el('div', 'seat' + (s ? '' : ' none') + (s && !s.on ? ' away' : '')), t = el('div'), key = here + (s ? s.name + s.cls : ''); if (s?.cls) e.style.setProperty('--c', HERO_COLOR[s.cls]);
    t.append(el('b', '', s ? s.name : 'Empty seat'), el('small', '', !s ? 'A bot will play' : !s.on ? 'Away' : s.cls ? HEROES[s.cls].label : 'Choosing a hero...')); e.append(s?.cls ? face(s.cls) : icon(s ? 'who' : 'bot'), t);
    if (s && i === m.you) e.append(el('em', '', 'You')); if (s && i === m.host) e.append(el('i', '', 'Host'));
    if (s && sat[i] !== key) e.classList.add('in'); sat[i] = key; return e; // only a face that just arrived pops in
  }));
  $('levelrow').hidden = !m.level; // a server from before this update has no levels
  $('levels').replaceChildren(...Object.entries(LEVELS).map(([k, v]) => { const b = el('button', 'level' + (k === m.level ? ' mine' : ''), v.label); b.disabled = m.host !== m.you && k !== m.level; b.setAttribute('aria-pressed', k === m.level); b.onclick = () => { if (m.host === m.you) level(k); }; return b; }));
  $('levelnote').textContent = (LEVELS[m.level]?.blurb || '') + (m.host === m.you ? '' : ' The host chooses.');
  const boss = m.host === m.you, n = m.seats.filter(Boolean).length;
  $('start').hidden = !boss;
  $('lnote').textContent = (n < 4 ? (m.lan && inviteBase(m) === m.lan ? 'This room only works on your own Wi-Fi. Friends there: open ' + m.lan.slice(7) + ' and type the code. ' : 'Send the code to your friends. ') + 'Bots play the empty seats. ' : 'Everyone is here. ') + (boss ? '' : 'Waiting for ' + (m.seats[m.host]?.name || 'the host') + ' to start.');
}

// A small note: things worth knowing
const NOTE = { good: 'tickm', bad: 'alert', evil: 'eye' };
export function toast(text, cls = '', secs = 3.6) {
  for (const o of [...$('toasts').children]) if (o.textContent === text) o.remove(); // the same news twice is one note
  const t = el('div', 'toast ' + cls); t.append(icon(NOTE[cls] || 'rune', '#10152f'), el('span', '', text)); $('toasts').append(t);
  while ($('toasts').children.length > (innerHeight < 521 ? 2 : 3)) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), secs * 1000);
}
// A big announcement: letters slam in one after another. One at a time; a new one waits a moment for the last to be read
let line = [], shown = 0, hush = 0; const LEAST = 1300;
export function shout(title, sub = '', cls = '', { face: who, icon: ic = 'alert', secs = 2.8 } = {}) {
  line.push({ title, sub, cls, who, ic, secs }); if (line.length > 3) line.shift();
  if (!shown) return next(); const wait = LEAST - (performance.now() - shown); clearTimeout(hush); hush = setTimeout(next, Math.max(0, wait));
}
function next() {
  clearTimeout(hush); const q = line.shift(), e = $('shout'); if (!q) { shown = 0; e.hidden = true; return; }
  const b = el('b'), pic = el('span'), box = el('div'); let n = 0; b.setAttribute('aria-label', q.title);
  q.title.split(' ').forEach((w, i) => { const s = el('span'); s.ariaHidden = 'true'; for (const ch of w) { const c = el('i', '', ch); c.style.setProperty('--n', n++); s.append(c); } b.append(i ? ' ' : '', s); });
  pic.append(q.who ? face(q.who) : icon(q.ic, '#10152f')); box.append(b); if (q.sub) box.append(el('small', '', q.sub));
  const life = line.length ? LEAST / 1000 : q.secs; e.className = q.cls; e.style.setProperty('--life', life + 's'); e.replaceChildren(pic, box); e.hidden = false; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
  shown = performance.now(); hush = setTimeout(next, life * 1000);
}
const quiet = () => { line = []; clearTimeout(hush); shown = 0; $('shout').hidden = $('grand').hidden = true; $('pop').className = ''; clearTimeout(big); };
// The great moments of the duel, in slow wide letters across the whole picture
let big = 0, harmed = 0, harmT = 0;
export function grand(title, sub = '', cls = '', secs = 3.5) {
  line = []; clearTimeout(hush); shown = 0; $('shout').hidden = true; const e = $('grand'); clearTimeout(big); e.className = cls; e.style.setProperty('--life', secs + 's'); e.replaceChildren(el('b', '', title), el('small', '', sub)); e.hidden = false; e.style.animation = 'none'; void e.offsetWidth; e.style.animation = '';
  big = setTimeout(() => { e.hidden = true; }, secs * 1000);
}
export function pop(t, cls = '') { const e = $('pop'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on ' + cls; } // a word beside your hero
export function harm(n) { harmed += n; const e = $('harm'); e.textContent = harmed; e.classList.add('on'); clearTimeout(harmT); harmT = setTimeout(() => { harmed = 0; e.classList.remove('on'); }, 1500); }
export function chatLine(m) {
  for (const id of ['log', 'vlog']) {
    const p = el('p', m.sys ? 'sys' : m.ghost ? 'dead' : '');
    if (!m.sys) { const b = el('b', '', m.name + ': '); b.style.color = m.color || '#fff'; p.append(b); }
    p.append(m.text); $(id).append(p);
    while ($(id).children.length > (id === 'log' ? 6 : 60)) $(id).firstChild.remove();
    $(id).scrollTop = 1e6;
    if (id === 'log') setTimeout(() => p.remove(), 14000);
  }
  const card = m.i >= 0 && !$('vote').hidden && $('vcards').children[m.i]; // at the vote, words come out of the speaker's face
  if (card) { card.querySelector('.bubble')?.remove(); const b = el('span', 'bubble', m.text.length > 60 ? m.text.slice(0, 58) + '...' : m.text); card.append(b); setTimeout(() => b.remove(), 4200); }
}

let rows = [];
const tally = () => { const k = el('em', 'kills'); k.append(icon('skull', '#10152f'), el('b', '', '0')); k.title = 'Kills'; return k; };
const count = (k, n) => { if (!k || k.lastChild.textContent === String(n)) return; k.lastChild.textContent = n; k.style.animation = 'none'; void k.offsetWidth; k.style.animation = ''; };
export function setup(players, you) {
  const cls = players[you].cls, c = HERO_COLOR[cls];
  rows = players.map((p) => { const r = el('div', 'mate'), d = el('div'), n = el('b', '', p.name), k = tally(), top = el('span'), u = el('u'), i = el('i'), t = el('b'); r.style.setProperty('--c', HERO_COLOR[p.cls]); u.append(i, t); top.append(n, k); d.append(top, u); r.append(face(p.cls), d); return { r, i, t, n, k, name: p.name, max: HEROES[p.cls].hp }; });
  $('team').replaceChildren(...rows.filter((_, i) => i !== you).map((x) => x.r));
  { const n = el('b', '', players[you].name), k = tally(); $('mine').replaceChildren(n, k); rows[you].mine = k; } // your own name and kills, over your health
  $('tjump').replaceChildren(icon('jump')); $('duel').replaceChildren(...[0, 1, 2].map(() => { const e = el('u'); e.append(icon('roll')); return e; }), icon('flask'), el('b', '', '0'));
  $('runes').replaceChildren(...[0, 1, 2, 3].map(() => icon('rune')));
  $('bar').querySelector('b').style.left = tune.portal_need + '%';
  arm(ATTACK[cls], SPECIAL[cls], c); quiet();
  $('spname').textContent = keyName('special') + '  ' + HEROES[cls].special.name;
  for (const id of ['log', 'vlog', 'toasts']) $(id).replaceChildren();
  $('evil').hidden = $('offer').hidden = true; $('evil').replaceChildren(); $('evil').dataset.mode = ''; $('task').textContent = ''; $('hud').classList.remove('hunt', 'witch', 'rage', 'duel'); $('boss').classList.remove('open'); $('boss').querySelector('span').textContent = 'The Grave King'; $('vig').style.opacity = 0; $('map').classList.remove('large');
}
const mmss = (s) => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const VERB = { finish: 'finish her', devour: 'devour their soul', revive: 'revive', drink: 'drink and heal', crystal: 'take the dark crystal', place: 'set the rune stone', mend: 'mend the portal', rune: 'pick up the rune stone', search: 'cleanse the shrine', trace: 'read the dark trace', leave: 'leave the rune here (secret)', kneel: 'kneel at the shrine (secret)', scratch: 'scratch a false trace (secret)' };
export const errand = (k, o, players) => SECRETS[k].text.replace('{n}', o >= 0 ? players[o].name : '');
const text = (e, s) => { if (e.textContent !== s) e.textContent = s; };

export function update(s, you, mobile, map) {
  const P0 = s.P[you], me = s.me;
  text($('clock'), mmss(s.left)); $('clock').className = s.left < 60 ? 'late' : '';
  $('bar').firstChild.style.width = s.rep + '%'; $('bar').className = s.runes >= 4 && s.rep >= tune.portal_need ? 'ok' : '';
  [...$('runes').children].forEach((r, i) => r.setAttribute('class', i < s.runes ? 'on' : ''));
  const king = s.E.find((e) => e[1] === 'b'); $('boss').hidden = !king; $('hud').classList.toggle('king', !!king); if (king) $('boss').querySelector('b').style.width = Math.max(0, king[5]) * 100 + '%';
  const W = s.ph === 'hunt' || s.ph === 'end' ? s.W : null, hag = W?.i === you, duel = !!W && !hag && !!me.roll; $('hud').classList.toggle('hunt', !!W); $('hud').classList.toggle('witch', hag); $('hud').classList.toggle('rage', !!W?.rage); $('hud').classList.toggle('duel', duel); $('hud').classList.toggle('edge', duel && !!me.edge); $('hud').classList.toggle('knees', !!W?.knees);
  if (W) {
    $('boss').hidden = false; $('boss').classList.toggle('open', !!W.crit || !!W.knees);
    text($('boss').querySelector('span'), W.knees ? (hag ? 'Press attack to get up!' : 'She is on her knees! Finish her') : W.crit ? (hag ? 'Staggered! You cannot move' : 'STAGGERED! Hit her now!') : W.stun && !W.rage ? (hag ? 'You are waking up' : 'The Witch is waking up') : hag ? 'You are the witch. Kills: ' + (P0[13] || 0) : (W.rage ? 'The Witch Unbound: ' : 'The Witch: ') + rows[W.i].name.replace(' (bot)', ''));
    const full = (W.knees ? W.knees / WITCH.knees.time : W.hp) * 100 + '%'; $('boss').querySelector('b').style.width = full; $('boss').querySelector('s').style.width = full; $('poise').firstChild.style.width = (W.crit || W.knees ? 0 : W.poise * 100) + '%'; text($('spname'), keyName('special') + '  ' + (hag ? 'Dark Hex' : HEROES[map.cls].special.name));
  }
  if (duel) { [...$('duel').querySelectorAll('u')].forEach((e, i) => e.style.setProperty('--f', Math.max(0, Math.min(1, me.roll.puff - i)) * 100 + '%')); text($('duel').lastChild, String(me.flask)); $('duel').classList.toggle('dry', !me.flask); }
  const T = me.task; text($('task'), T && !T.done && s.ph === 'play' ? 'Secret: ' + errand(T.k, T.o, rows) + (T.need > 1 ? '  ' + T.v + ' / ' + T.need + ' s' : '') : '');
  const carrying = P0[6], looking = s.woken - s.runes - s.L.length - s.P.filter((p) => p[6]).length;
  text($('goal'), W ? (W.open ? (hag ? 'They beat you' : 'The portal is open!') : W.knees ? (hag ? 'Get up before they finish you!' : P0[5] === 'up' ? 'Finish her before she gets up!' : 'She is on her knees!') : hag ? (W.dusk ? 'The storm is doing your work' : 'Take every soul') : P0[5] === 'ghost' ? (W.lost === you ? 'You were left behind' : 'You are a ghost now') : P0[5] === 'down' ? 'You are down! A friend can still lift you' : Math.hypot(P0[0], P0[2]) > W.storm ? 'GET OUT OF THE STORM!' : W.dusk ? 'The storm is closing in. Kill her now!' : 'Kill the witch to bring the portal back')
    : P0[5] === 'ghost' ? 'You are a ghost. You still get a vote.'
    : P0[5] === 'down' ? (me.evil ? 'You are playing dead' : 'You are down! Hold on for ' + P0[10])
    : king && !carrying ? 'Dodge the red circles, jump the shockwaves'
    : carrying ? 'Carry the rune stone to the portal' : s.L.length ? 'A rune stone is lying on the ground'
    : looking > 0 ? 'Search the shrines for a rune stone' : s.rep < s.runes * 25 - 0.5 ? 'Mend the portal'
    : s.runes < 4 ? 'Hold on: the next rune stone will wake soon' : 'Defend the portal until the time runs out');
  s.P.forEach((p, i) => { const r = rows[i]; r.i.style.width = (W?.i === i ? W.hp : p[4] / r.max) * 100 + '%'; text(r.t, p[5] === 'up' && W?.i !== i ? String(Math.ceil(p[4])) : ''); count(r.k, p[13] || 0); count(r.mine, p[13] || 0); r.r.className = 'mate ' + p[5] + (s.C?.includes(i) ? ' clear' : ''); text(r.n, (W?.i === i ? 'Witch: ' : p[5] === 'safe' ? 'Safe: ' : p[5] === 'down' ? p[10] + 's ' : p[6] ? 'Rune: ' : '') + r.name); });
  const hp = P0[4]; $('hp').firstChild.style.width = (hp / me.max) * 100 + '%'; $('hp').className = hp < me.max * 0.3 ? 'low' : ''; text($('hp').lastChild, me.evil ? hp + ' (what they see)' : hp + ' / ' + me.max);
  const cd = (me.cd / (me.cdMax || HEROES[map.cls].special.cd)) * 100; for (const id of ['sp', 'tsp']) { const e = $(id); e.style.setProperty('--p', cd); if (me.cd > 0.05) e.dataset.cd = Math.ceil(me.cd); else delete e.dataset.cd; }
  const k = me.act || me.hint; $('prompt').className = k ? 'on' : '';
  if (k) { text($('prompt').firstChild, (mobile ? 'Hold the hand to ' : 'Hold ' + keyName('use') + ' to ') + (k === 'trace' && me.evil ? 'wipe the trace away' : VERB[k])); $('prompt').querySelector('b').style.width = (k === 'mend' ? s.rep : k === 'finish' ? W.kill * 100 : me.prog * 100) + '%'; }
  const hop = duel ? 'roll' : 'jump'; if ($('tjump').dataset.is !== hop) { $('tjump').dataset.is = hop; $('tjump').replaceChildren(icon(hop)); $('tjump').setAttribute('aria-label', duel ? 'Dodge roll' : 'Jump'); }
  $('tuse').classList.toggle('ready', !!k); $('tuse').style.setProperty('--q', k ? (k === 'mend' ? s.rep : me.prog * 100) : 0);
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
// Dark powers: small round buttons with their key, what they do in a word, and the seconds until they are back
const HUNTS = [['snare', 'Root', 'Roots every hero close to you'], ['shades', 'Shades', 'Calls two shades'], ['blink', 'Rush', 'Rushes at the hero you face'], ['nova', 'Burst', 'A burst all around you'], ['reap', 'Scythe', 'Raise it, then press again to strike']];
const POWERS = [['summon', 'Zombies', 'Raises zombies around you'], ['dark', 'Dark', 'Lights out: they lose the map'], ['curse', 'Curse', 'Sends a rune stone back to a shrine'], ['fake', 'Play dead', 'Lie down as if you had fallen'], ['ritual', 'Break', 'Breaks the portal']];
function dial(box, mode, list, use, head) {
  if (box.dataset.mode === mode && !box.hidden && box.children.length) return; box.dataset.mode = mode; box.hidden = false;
  box.replaceChildren(...head, ...list.map(([k, name, what], i) => {
    const b = el('button'); b.dataset.k = k; b.title = what; b.setAttribute('aria-label', name + ': ' + what); const r = el('span'); r.append(icon(k, '#2a0d4a')); b.append(r, el('kbd', '', i + 1), el('em', '', name), el('b'));
    b.onclick = () => { if (b.classList.contains('off')) toast(b.dataset.why || what, 'evil', 2.4); else use(k); }; return b;
  }));
}
const most = {};
function dialled(b, { cd = 0, off = false, hot = false, note = '', why = '' }) { // note: a small mark in the corner
  const k = b.dataset.k; most[k] = cd ? Math.max(most[k] || 0, cd) : 0; b.className = (hot ? 'hot ' : '') + (off || cd ? 'off' : ''); b.dataset.why = cd ? 'Back in ' + cd + (cd === 1 ? ' second.' : ' seconds.') : why;
  b.firstChild.style.setProperty('--p', cd ? (cd / most[k]) * 100 : 0); if (cd) b.firstChild.dataset.cd = cd; else delete b.firstChild.dataset.cd; text(b.lastChild, note);
}
export function powers(e, use) {
  const box = $('evil'); if (box.dataset.mode !== 'hunt') arm('claw', 'eye', '#c77dff'); dial(box, 'hunt', HUNTS, use, []);
  for (const b of box.querySelectorAll('button')) { const up = b.dataset.k === 'reap' && !!e.reap; dialled(b, { cd: up ? 0 : e.cd[b.dataset.k] || 0, off: !up && (!!e.stun || !!e.busy), hot: up, note: up ? '!' : '' }); }
}
export function evil(e, use) {
  const box = $('evil'); if (box.dataset.mode !== 'evil') $('vig').style.setProperty('--v', 'rgba(140,50,220,.5)');
  const c = el('div', 'gems'), r = el('span'); r.append(icon('gem', '#2a0d4a')); c.append(r, el('em', '', 'Crystals')); dial(box, 'evil', POWERS, use, [c]);
  const g = box.firstChild; g.classList.toggle('all', e.n >= e.need); text(g.lastChild, e.n + ' of ' + e.need);
  for (const b of box.querySelectorAll('button')) {
    const k = b.dataset.k, o = { cd: e.cd[k] || 0 };
    if (k === 'curse') { o.off = !e.canCurse; o.note = String(e.uses); o.why = e.uses ? 'There is no rune in the portal to curse yet.' : 'You have no curses left.'; }
    if (k === 'fake' && e.faking) { o.cd = 0; o.hot = true; }
    if (k === 'ritual') { const on = e.ritual >= 0; o.off = e.n < e.need || !e.near; o.hot = !o.off; o.note = on ? 'II' : ''; o.why = e.n < e.need ? 'First take all ' + e.need + ' dark crystals: the purple lights.' : 'Stand at the portal to break it.'; }
    if (e.faking && k !== 'fake') { o.off = true; o.why = 'Get up first.'; }
    dialled(b, o); if (k === 'fake') text(b.children[2], e.faking ? 'Get up' : 'Play dead');
  }
}

// You are hit: a few drops land on your own screen, on the side the blow came from, and dry away
let drops = [], dropN = 0;
export function wet() { // painted while the match loads: doing it at the first hit stopped the game for a second
  if (drops.length) return;
  drops = Array.from({ length: 6 }, (_, i) => {
    const n = i % 3, c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'), q = (k) => { const x = Math.sin((n + 1) * 91.7 + k * 47.3) * 4371; return x - Math.floor(x); }, dot = (x, y, r) => { g.beginPath(); g.arc(100 + x, 100 + y, r, 0, 7); g.fill(); }; g.scale(0.8, 0.8);
    const G = g.createRadialGradient(100, 100, 6, 100, 100, 96); G.addColorStop(0, 'rgba(112,2,8,.95)'); G.addColorStop(0.45, 'rgba(158,8,16,.9)'); G.addColorStop(1, 'rgba(176,14,22,.55)'); g.fillStyle = G;
    for (let k = 0; k < 9; k++) { const a = k * 2.4 + n, d = 6 + q(k) * 15; dot(Math.cos(a) * d, Math.sin(a) * d, 9 + q(k + 20) * 9); }
    for (let k = 0; k < 15; k++) { const a = q(k + 40) * 6.3, d = 36 + q(k + 60) * 55; dot(Math.cos(a) * d, Math.sin(a) * d, 1.5 + q(k + 80) * 5); }
    const e = el('i'); e.append(c); return e;
  });
  $('gore').replaceChildren(...drops);
}
export function splash(side) {
  wet();
  for (let i = 0; i < 2; i++) {
    const e = drops[dropN++ % drops.length], a = side + (Math.random() - 0.5) * 1.1, x = 50 + Math.sin(a) * (43 + Math.random() * 6), y = 50 - Math.cos(a) * (40 + Math.random() * 8);
    e.style.cssText += ';left:' + x + '%;top:' + y + '%;--s:' + (i ? 0.45 + Math.random() * 0.25 : 0.8 + Math.random() * 0.4) + ';--r:' + Math.random() * 360 + 'deg'; const m = e.getAnimations()[0]; if (m) { m.currentTime = 0; m.play(); }
  }
}

export function drawMap(s, world, you, view) {
  const c = $('map'), g = c.getContext('2d'), R = 160, k = R / (s.W && s.ph === 'hunt' ? 30 : 116), me = s.P[you], X = (x) => R + x * k, Z = (z) => R + z * k;
  const blind = !!s.dark && !s.W && !s.me.evil; c.classList.toggle('blind', blind); // lights out: the map smears and forgets the team. The traitor still sees it all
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
    if ((p[5] === 'ghost' && me[5] !== 'ghost') || (blind && i !== you)) return;
    if (p[5] === 'safe') return; if (s.W?.i === i) { g.fillStyle = '#ff4be0'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(X(p[0]), Z(p[2]), 13, 0, 7); g.fill(); g.stroke(); return; }
    const mine = i === you, yaw = mine ? view.yaw : p[3];
    g.save(); g.translate(X(mine ? view.x : p[0]), Z(mine ? view.z : p[2])); g.rotate(-yaw);
    g.fillStyle = p[5] === 'down' ? '#ff4a3c' : mine ? '#fff' : HERO_COLOR[view.players[i].cls]; g.strokeStyle = '#10152f'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
  });
}

// The strip along the top: which way you face, and where things are
const WAY = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }; let faced = 99, faceT = 0, ways = null;
function way() { // every mark drawn once, side by side: writing outlined text each frame is slow on phones
  if (ways) return ways; ways = document.createElement('canvas'); ways.width = 80 * 24; ways.height = 56; const g = ways.getContext('2d'); g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,24,.8)'; g.fillStyle = '#fff'; g.lineWidth = 5;
  for (let i = 0; i < 24; i++) { const big = WAY[i * 15], x = i * 80 + 40; g.font = (big ? '900 27px ' : '700 19px ') + 'system-ui, sans-serif'; g.globalAlpha = big ? 1 : 0.8; g.strokeText(big || i * 15, x, 27); g.fillText(big || i * 15, x, 27); g.fillRect(x - 1, 33, 2, big ? 9 : 5); }
  return ways;
}
export function compass(s, you, view) {
  const now = performance.now(); if (now - faceT < (Math.abs(view.yaw - faced) < 0.004 ? 150 : 30)) return; faced = view.yaw; faceT = now;
  const g = $('compass').getContext('2d'), W = 720, C = W / 2, k = W / 130, head = (-view.yaw * 180) / Math.PI, at = (d) => C + ((((d - head) % 360) + 540) % 360 - 180) * k;
  g.clearRect(0, 0, W, 56); g.textAlign = 'center'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,24,.8)'; g.fillStyle = '#fff';
  for (let d = 0; d < 360; d += 15) { const x = at(d); if (x < -40 || x > W + 40) continue; g.drawImage(way(), (d / 15) * 80, 0, 80, 56, Math.round(x - 40), 0, 80, 56); }
  const mark = (x, z, c, shape) => { const X = Math.max(70, Math.min(W - 70, at((Math.atan2(x - view.x, -(z - view.z)) * 180) / Math.PI))); g.fillStyle = c; g.lineWidth = 4; g.beginPath(); if (shape) { g.moveTo(X, 34); g.lineTo(X + 8, 44); g.lineTo(X, 54); g.lineTo(X - 8, 44); g.closePath(); } else g.arc(X, 44, 8, 0, 7); g.stroke(); g.fill(); };
  mark(0, 0, '#74e0ff'); for (const [, x, z] of s.L) mark(x, z, '#ffc857', 1); for (const e of s.E) if (e[1] === 'b') mark(e[2], e[3], '#ff4a3c');
  s.P.forEach((p, i) => { if (i !== you && (p[5] === 'down' || s.W?.i === i)) mark(p[0], p[2], s.W?.i === i ? '#ff4be0' : '#ff6b5e', 1); });
  g.fillStyle = '#ffc857'; g.beginPath(); g.moveTo(C - 9, 0); g.lineTo(C + 9, 0); g.lineTo(C, 9); g.closePath(); g.fill();
}

export function vote(players, you, send, say, s) {
  const F = s?.F, clear = s?.C || [];
  $('vote').hidden = false; quiet(); $('toasts').replaceChildren(); $('vnone').className = 'ghostbtn';
  const pick = (t, b) => { send(t); for (const o of [...$('vcards').children, $('vnone')]) o.classList.remove('mine'); b.classList.add('mine'); };
  $('vcards').replaceChildren(...players.map((p, i) => { const b = el('button', 'vcard'); b.style.setProperty('--c', HERO_COLOR[p.cls]); b.style.setProperty('--n', i); if (s?.P[i][5] === 'ghost') b.classList.add('gone'); b.append(face(p.cls), el('b', '', i === you ? p.name + ' (you)' : p.name), ...(F ? [el('em', '', 'Mended ' + F[i][0] + '%, ' + F[i][1] + (F[i][1] === 1 ? ' rune' : ' runes')), el('em', F[i][3] >= 90 ? 'odd' : '', 'Alone for ' + mmss(F[i][3]))] : []), el('small', '', 'Deciding...')); if (clear.includes(i)) { b.classList.add('clear'); b.append(el('i', '', 'Innocent')); b.append(b.querySelector('small')); } b.disabled = i === you || clear.includes(i); b.onclick = () => pick(i, b); return b; }));
  const n = players.filter((_, i) => !clear.includes(i) && i !== you).length; $('vhint').textContent = clear.length ? 'Proven innocent: ' + clear.map((i) => (i === you ? 'you' : players[i].name)).join(' and ') + '. That leaves ' + n + ' other' + (n === 1 ? '' : 's') + '.' : 'No trace was read, so nobody is proven innocent.';
  $('vnone').onclick = () => pick(-1, $('vnone'));
  $('quick').replaceChildren(...['It was not me!', 'It was my secret mission!', 'I saw someone at the portal', 'Trust me', 'Who was missing?', ...players.filter((_, i) => i !== you && !clear.includes(i)).map((p) => 'I think it is ' + p.name)].map((t) => { const b = el('button', '', t); b.onclick = () => say(t); return b; }));
}
export function voteTick(s) { const n = Math.ceil(s.left); text($('vtime'), n + 's'); $('vtime').className = n <= 10 ? 'late' : ''; s.V.forEach((v, i) => { const c = $('vcards').children[i]?.querySelector('small'); if (c) { text(c, v ? 'Voted' : 'Deciding...'); c.className = v ? 'done' : ''; } }); }

export function end(r, players, you) {
  $('vote').hidden = $('reveal').hidden = $('pause').hidden = true; $('end').hidden = false; $('end').className = r.winner;
  const evil = r.traitor >= 0 ? players[r.traitor] : null, won = (r.winner === 'heroes') !== (r.traitor === you);
  if (!won) $('end').classList.add('beaten'); $('etitle').textContent = won ? (r.traitor === you ? 'The darkness wins!' : 'You escaped!') : 'You lose';
  const left = r.left >= 0 ? players[r.left].name : '';
  $('ewhy').textContent = { caught: (r.left === you ? 'They caught you and threw you out' : left + ' was the traitor, and the vote threw them out') + ' before the witch could wake. Everyone else walked through the portal.', innocent: left + ' was innocent. The traitor walked through the portal with everyone else.', nobody: 'Nobody was left behind, so the traitor went through the portal with everyone else.', slain: 'The witch is dead. ' + (r.safe || []).map((i) => (i === you ? 'You' : players[i].name)).join(', ').replace(/, ([^,]*)$/, ' and $1') + ' went through the portal and left the island.' + (r.verdict === 'innocent' ? ' ' + left + ', who was innocent, had to stay.' : ''), hunted: 'The witch killed every hero who stood against her.' + (r.verdict === 'innocent' ? ' ' + left + ' was innocent.' : ''), destroyed: 'The portal was destroyed. Nobody leaves the island.', unfinished: 'Time ran out before the portal was ready.', dead: 'Every loyal hero has fallen.' }[r.reason];
  $('ewho').textContent = evil ? 'The traitor was ' + evil.name + ' the ' + HEROES[evil.cls].label + '.' : 'Nobody had turned yet.';
  const head = el('tr'); for (const h of ['Hero', 'Kills', 'Runes', 'Mended', 'Revives', 'Downs', 'Voted for']) head.append(el('th', '', h));
  $('estats').replaceChildren(head, ...players.map((p, i) => { const t = el('tr', i === r.traitor ? 'evil' : ''), q = r.stats[i], x = r.votes[i]; for (const c of [p.name, q.kills, q.runes, q.mend + '%', q.revives, q.down, x === null ? '-' : x < 0 ? 'nobody' : players[x].name]) t.append(el('td', '', String(c))); t.firstChild.prepend(face(p.cls)); return t; }));
  const them = (i) => (i === you ? 'You' : players[i].name);
  $('efacts').replaceChildren(...players.map((p, i) => { const li = el('li'), said = r.said?.[i], b = el('b', said === 1 ? 'yes' : '', said === 1 ? 'said yes to the darkness' : said === 0 ? 'refused the darkness' : 'gave no answer'), e = (r.errands?.[i] || []).map(([k, o, done]) => errand(k, o, players).toLowerCase().replace(o >= 0 ? players[o].name.toLowerCase() : '\0', o >= 0 ? players[o].name : '') + (done ? ' (done)' : ' (not done)')); li.append(them(i) + ' ', b, e.length ? '. Secret missions: ' + e.join('; ') + '.' : '.'); return li; }));
  $('efacts').hidden = !r.said || r.traitor < 0;
  return won;
}
