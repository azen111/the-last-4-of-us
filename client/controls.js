// PROTOTYPE - NOT FOR PRODUCTION
// Your own controls: on a phone every thumb button can be dragged and resized, on a computer every key can be changed.
// Both are remembered on this device.
import { $, el, icon, touchIcons } from './hud.js';
import { play } from './audio.js';

const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };

// ---- Keys ------------------------------------------------------------------------------------------
const ACTIONS = { fwd: ['Walk forward', 'KeyW'], back: ['Walk back', 'KeyS'], left: ['Walk left', 'KeyA'], right: ['Walk right', 'KeyD'], jump: ['Jump and dodge roll', 'Space'], attack: ['Attack (also left click)', 'KeyF'], special: ['Special (also right click)', 'KeyQ'], use: ['Use, revive, heal', 'KeyE'], map: ['Big map', 'KeyM'], lock: ['Lock-on in the boss fight', 'KeyR'] };
const FIXED = ['Escape', 'Enter', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight'];
export const keyOf = {};
const usual = () => { for (const a in ACTIONS) keyOf[a] = ACTIONS[a][1]; };
usual(); { const mine = read('l4keys', {}); for (const a in ACTIONS) if (typeof mine[a] === 'string' && !FIXED.includes(mine[a])) keyOf[a] = mine[a]; if (new Set(Object.values(keyOf)).size < Object.keys(ACTIONS).length) usual(); }
/** How a key is called on screen: "E", "Space", "Left Shift" */
export const keyName = (a) => (keyOf[a] || a).replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Numpad ').replace(/^(Shift|Control|Alt)(Left|Right)$/, '$2 $1').replace('Control', 'Ctrl').replace('Backquote', '`').replace('Minus', '-').replace('Equal', '=').replace('BracketLeft', '[').replace('BracketRight', ']').replace('Semicolon', ';').replace('Quote', "'").replace('Comma', ',').replace('Period', '.').replace('Slash', '/').replace('Backslash', '\\');
export function keyHelp() {
  const walk = ['fwd', 'left', 'back', 'right'].map(keyName), list = [[walk.every((k) => k.length === 1) ? walk.join('') : walk.join(' '), 'move'], ['Mouse', 'look'], ['Click', 'attack'], [keyName('special'), 'special'], [keyName('use'), 'hold to use'], [keyName('jump'), 'jump'], ['Enter', 'chat'], [keyName('map'), 'map']];
  for (const p of document.querySelectorAll('.how.desk')) p.replaceChildren(...list.flatMap(([k, t], i) => [...(i ? [' · '] : []), el('b', '', k), ' ' + t]));
}
let asking = null; // the action waiting for its new key
function drawKeys() {
  $('keylist').replaceChildren(...Object.entries(ACTIONS).map(([a, [label]]) => {
    const row = el('div', 'krow'), b = el('button', asking === a ? 'mine' : '', asking === a ? 'Press a key' : keyName(a)); b.setAttribute('aria-label', label + ': ' + keyName(a));
    b.onclick = () => { asking = asking === a ? null : a; $('keynote').textContent = ''; drawKeys(); }; row.append(el('span', '', label), b); return row;
  }));
}
addEventListener('keydown', (e) => {
  if ($('keys').hidden) return; e.stopImmediatePropagation();
  if (!asking) { if (e.code === 'Escape') closeKeys(); return; }
  e.preventDefault(); if (e.repeat) return;
  if (e.code === 'Escape') asking = null;
  else if (FIXED.includes(e.code) || !e.code) $('keynote').textContent = 'That key already has a job. Pick another one.';
  else {
    const other = Object.keys(keyOf).find((a) => keyOf[a] === e.code && a !== asking);
    if (other) { keyOf[other] = keyOf[asking]; $('keynote').textContent = ACTIONS[other][0].replace(/ \(.*/, '') + ' is now on ' + keyName(other) + '.'; }
    keyOf[asking] = e.code; asking = null; write('l4keys', keyOf); keyHelp(); play.click();
  }
  drawKeys();
}, true);
const closeKeys = () => { asking = null; $('keys').hidden = true; done?.(); };

// ---- Thumb buttons -----------------------------------------------------------------------------------
const PADS = { stick: 'Move', tatk: 'Attack', tatk2: 'Left attack', tsp: 'Special', tuse: 'Use', tjump: 'Jump and roll' };
let pads = read('l4pads', {}), base = {}, picked = null, done = null; // pads.wide and pads.tall: how it lies when the phone is held sideways or upright
const way = () => (innerWidth >= innerHeight ? 'wide' : 'tall');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const editing = () => !$('edit').hidden || !$('keys').hidden;
/** Puts every button where this player wants it. Places are kept as a distance from the nearest edges, so they suit any screen */
export function applyPads() {
  const mine = pads[way()] || {}; $('touch').style.setProperty('--see', clamp(+pads.see || 1, 0.3, 1.15));
  for (const id in PADS) {
    const e = $(id), q = mine[id]; for (const k of ['left', 'right', 'top', 'bottom', 'width', 'height']) e.style[k] = ''; e.style.removeProperty('--k');
    if (!q || ![q.x, q.y, q.k].every(Number.isFinite)) continue;
    const size = (base[id] ||= parseFloat(getComputedStyle(e).width) || 64) * clamp(q.k, 0.6, 1.7), x = clamp(q.r ? innerWidth - q.x : q.x, size / 2, innerWidth - size / 2), y = clamp(q.b ? innerHeight - q.y : q.y, size / 2, innerHeight - size / 2);
    Object.assign(e.style, { left: x - size / 2 + 'px', top: y - size / 2 + 'px', right: 'auto', bottom: 'auto', width: size + 'px', height: size + 'px' }); e.style.setProperty('--k', clamp(q.k, 0.6, 1.7));
  }
}
const lies = (id) => { const r = $(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, k: pads[way()]?.[id]?.k || 1 }; };
function put(id, x, y, k) {
  x = clamp(x, 20, innerWidth - 20); y = clamp(y, 20, innerHeight - 20); const r = x > innerWidth / 2, b = y > innerHeight / 2;
  (pads[way()] ||= {})[id] = { x: Math.round(r ? innerWidth - x : x), y: Math.round(b ? innerHeight - y : y), ...(r && { r: 1 }), ...(b && { b: 1 }), k }; applyPads();
}
function pick(id) {
  picked = id; for (const k in PADS) $(k).classList.toggle('picked', k === id);
  $('ename').textContent = id ? PADS[id] : 'Tap a button'; $('esize').disabled = !id; $('esize').value = id ? lies(id).k : 1;
}
/** May a finger that lands here steer? Around the stick, on its side of the screen */
export function steers(x, y) {
  const r = $('stick').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; if (Math.hypot(x - cx, y - cy) < r.width * 0.8) return true;
  return (cx < innerWidth / 2 ? x < innerWidth * 0.42 : x > innerWidth * 0.58) && y > innerHeight * 0.35;
}
export function openControls(touch, after) {
  done = after; if (!touch) { $('keynote').textContent = ''; drawKeys(); $('keys').hidden = false; return; }
  touchIcons(); $('epads').append($('touch')); $('edit').hidden = false; $('esee').value = pads.see || 1; applyPads(); pick(null);
}
export function start() {
  $('edone').onclick = () => { write('l4pads', pads); pick(null); $('hud').append($('touch')); $('edit').hidden = true; applyPads(); done?.(); };
  $('ereset').onclick = () => { delete pads[way()]; delete pads.see; $('esee').value = 1; applyPads(); pick(null); };
  $('esize').oninput = () => { if (picked) { const p = lies(picked); put(picked, p.x, p.y, Number($('esize').value)); } };
  $('esee').oninput = () => { pads.see = Number($('esee').value); applyPads(); };
  $('kdone').onclick = closeKeys; $('kreset').onclick = () => { usual(); asking = null; write('l4keys', keyOf); $('keynote').textContent = ''; keyHelp(); drawKeys(); };
  { let hold = null; const pane = $('epads');
    pane.addEventListener('pointerdown', (e) => { const t = Object.keys(PADS).find((id) => $(id).contains(e.target)); if (!t) return; e.preventDefault(); pick(t); const p = lies(t); hold = { id: e.pointerId, t, dx: p.x - e.clientX, dy: p.y - e.clientY, k: p.k }; try { pane.setPointerCapture(e.pointerId); } catch { /* the finger has already gone */ } });
    pane.addEventListener('pointermove', (e) => { if (hold?.id === e.pointerId) put(hold.t, e.clientX + hold.dx, e.clientY + hold.dy, hold.k); });
    for (const n of ['pointerup', 'pointercancel']) pane.addEventListener(n, (e) => { if (hold?.id === e.pointerId) hold = null; });
  }
  addEventListener('resize', () => { applyPads(); if (!$('edit').hidden) pick(picked); });
  keyHelp(); applyPads();
}
