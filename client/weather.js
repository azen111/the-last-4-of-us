// PROTOTYPE - NOT FOR PRODUCTION
// The time of day and the weather. Both follow from the match clock and its seed, so everybody sees the same sky.
import { tune } from '../config.js';
import { rng } from '../shared/world.js';

const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** 1 in the evening, 0 at night. The sun is gone when the Grave King rises */
export const evening = (t) => { const king = tune.match_len - tune.boss_left; return 1 - smooth(king * 0.56, king * 0.97, t); };

// flakes: how much falls · fall: how fast · wind · rain: 0 snow, 1 sleet · fog: thicker or thinner air · cloud: how covered the sky is · light
const KINDS = {
  clear: { flakes: 0.07, fall: 1, wind: 0.5, rain: 0, fog: 0.72, cloud: 0, light: 1.06 },
  snow: { flakes: 0.42, fall: 1, wind: 0.9, rain: 0, fog: 0.92, cloud: 0.45, light: 1 },
  wind: { flakes: 0.7, fall: 1.3, wind: 6, rain: 0, fog: 1.12, cloud: 0.7, light: 0.94 },
  mist: { flakes: 0.05, fall: 0.8, wind: 0.4, rain: 0, fog: 1.65, cloud: 0.55, light: 0.92 },
  sleet: { flakes: 0.8, fall: 8, wind: 1.6, rain: 1, fog: 1.05, cloud: 1, light: 0.86 },
};
export const DUEL = { flakes: 0.16, fall: 1, wind: 1.2, rain: 0, fog: 0.85, cloud: 0.3, light: 1 }; // nothing gets in the way of the last fight
const plans = new Map();
function plan(seed) { // what comes when: each kind stays a minute and a half or two, never the same twice in a row, and the match opens calm
  if (plans.has(seed)) return plans.get(seed); const r = rng((seed ^ 0x5eed) >>> 0), out = []; let t = 0, last = '';
  while (t < 1300) { const pool = (t ? ['clear', 'snow', 'wind', 'mist', 'sleet', 'clear'] : ['clear', 'snow']).filter((k) => k !== last); last = pool[Math.floor(r() * pool.length)]; out.push([t, last]); t += last === 'clear' || last === 'snow' ? 85 + r() * 50 : 60 + r() * 35; }
  plans.set(seed, out); return out;
}
export const weatherAt = (seed, t) => plan(seed).findLast(([from]) => from <= Math.max(0, t))[1];
export function weather(seed, t) { return KINDS[weatherAt(seed, t)]; }
