// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a mid-game secret traitor tense and fun when you play it with friends?
// Every tuning value lives here with value, min, max and step. Server and browser both read it
// through tune.<name>. Seconds, metres and hit points unless the comment says otherwise.
const v = (value, min, max, step) => ({ value, min, max, step });

globalThis.CONFIG = {
  volume: v(0.5, 0, 1, 0.05),

  // The clock
  match_len: v(600, 60, 1200, 10), // when the portal must be ready and the vote starts
  traitor_at: v(300, 10, 900, 10), // when one hero secretly turns
  vote_len: v(50, 10, 120, 5),
  rally_len: v(8, 1, 15, 0.5), // the heroes gather before the vote

  // Runes and portal
  rune3_at: v(150, 0, 600, 10), // two runes can be found from the start; the others wake later
  rune4_at: v(320, 0, 600, 10),
  search_time: v(7, 1, 20, 0.5), // cleansing a shrine
  place_time: v(1.5, 0.5, 5, 0.5),
  mend_rate: v(0.4, 0.1, 3, 0.05), // percent a second, for each hero mending
  portal_need: v(80, 50, 100, 5), // percent needed at the end
  portal_gnaw: v(0.7, 0, 3, 0.1), // percent lost for each enemy hit on the portal
  carry_slow: v(0.86, 0.5, 1, 0.02),
  shrine_heal: v(0.4, 0, 1, 0.05), // share of max health from an empty shrine

  // Going down
  bleed_time: v(30, 5, 90, 5),
  revive_time: v(4, 1, 10, 0.5),
  rise_time: v(1.1, 0, 3, 0.1), // getting back on your feet: you cannot move, and nothing can hurt you
  regen_delay: v(6, 0, 20, 1),
  regen_rate: v(2.5, 0, 10, 0.5),

  // Traitor
  crystals: v(3, 1, 6, 1),
  crystal_time: v(1.5, 0.5, 5, 0.5),
  ritual_time: v(8, 2, 20, 1),
  summon_cd: v(45, 5, 120, 5),
  summon_count: v(4, 1, 10, 1),
  dark_cd: v(60, 5, 120, 5),
  dark_len: v(15, 5, 40, 1),
  curse_cd: v(70, 5, 180, 5),
  curse_uses: v(2, 0, 5, 1),
  curse_stop: v(100, 0, 300, 10), // no curse this close to the end: there must be time to fetch the rune
  curse_damage: v(15, 0, 50, 5), // percent taken off the repair as well
  fake_cd: v(25, 5, 120, 5),

  // Enemy numbers over time
  horde_start: v(6, 0, 30, 1),
  horde_end: v(34, 4, 50, 1),
  spawn_every: v(1.5, 0.3, 5, 0.1), // seconds between arrivals at the start
  spawn_every_end: v(0.55, 0.2, 5, 0.05),
  crawler_at: v(110, 0, 600, 10),
  shade_at: v(230, 0, 600, 10),

  // The Frost King
  boss_left: v(120, 5, 600, 5), // comes with this many seconds to go
  boss_gnaw: v(2, 0, 15, 0.5), // percent the portal loses for each of its blows
  boss_gift: v(15, 0, 50, 5), // percent mended when it falls
};

export const ENEMIES = {
  zombie: { hp: 42, speed: 3.5, dmg: 15, reach: 1.9, windup: 0.45, cd: 1.3, r: 0.55 },
  crawler: { hp: 22, speed: 6.8, dmg: 10, reach: 1.6, windup: 0.22, cd: 0.9, r: 0.5 },
  shade: { hp: 58, speed: 4.8, dmg: 24, reach: 2.2, windup: 0.6, cd: 1.7, r: 0.55 },
  // slam: how wide its fists hit. hurl: a boulder thrown at somebody `min` to `max` metres away
  boss: { hp: 2000, speed: 3.1, dmg: 36, reach: 5.2, windup: 1.15, cd: 1.5, r: 1.6, slam: 4.4, push: 15, hurl: { every: 8, windup: 1.5, r: 3, dmg: 26, min: 8, max: 42 } },
};

// The host picks one in the room. Numbers multiply the values above, except where it says otherwise.
//   horde: how many at once · gap: time between arrivals · dmg, hp, speed: each monster
//   later: when crawlers and shades first come · dig: how many rise when a shrine opens (a count)
//   bleed: time to be rescued · regen: healing between fights · mend: repair speed
export const LEVELS = {
  easy: { label: 'Easy', blurb: 'Few, slow monsters. Good for a first game.', horde: 0.35, gap: 2.2, dmg: 0.45, hp: 0.65, speed: 0.8, later: 1.6, dig: 1, bleed: 1.7, regen: 2.4, mend: 1.3 },
  normal: { label: 'Normal', blurb: 'A fair fight if you stay together.', horde: 0.5, gap: 1.7, dmg: 0.6, hp: 0.8, speed: 0.9, later: 1.35, dig: 2, bleed: 1.4, regen: 1.8, mend: 1.15 },
  hard: { label: 'Hard', blurb: 'Big hordes. Watch each other\'s backs.', horde: 0.7, gap: 1.35, dmg: 0.8, hp: 0.9, speed: 0.96, later: 1.15, dig: 2, bleed: 1.2, regen: 1.4, mend: 1.05 },
  nightmare: { label: 'Nightmare', blurb: 'Endless and brutal. For experts.', horde: 1, gap: 1, dmg: 1, hp: 1, speed: 1, later: 1, dig: 3, bleed: 1, regen: 1, mend: 1 },
};

// wind: the wind-up everyone can see before a special goes off
export const HEROES = {
  wizard: {
    label: 'Wizard', hp: 85, speed: 6.6, color: 0x7b5cff,
    attack: { type: 'shot', kind: 'bolt', dmg: 17, cd: 0.55, speed: 30, range: 28, splash: 1.8 },
    special: { name: 'Fire Blast', cd: 9, dmg: 48, radius: 5.5, throw: 11, light: 14, lightLen: 8, wind: 0.45 },
    blurb: 'Magic bolts. Fire Blast burns a wide area and its light reveals shades.',
  },
  knight: {
    label: 'Knight', hp: 150, speed: 6.1, color: 0x3f8cff,
    attack: { type: 'melee', dmg: 21, cd: 0.6, reach: 3.2, arc: 1.15, push: 4 },
    special: { name: 'Shield Wall', cd: 10, len: 4.5, cover: 5, wind: 0.15 },
    blurb: 'Tough. Shield Wall blocks every hit from the front for you and allies behind you.',
  },
  warrior: {
    label: 'Warrior', hp: 120, speed: 6.4, color: 0xff5a3c,
    attack: { type: 'melee', dmg: 30, cd: 0.85, reach: 3.5, arc: 1.3, push: 7 },
    special: { name: 'Axe Spin', cd: 8, dmg: 38, radius: 5.2, push: 13, wind: 0.3 },
    blurb: 'Heavy axe. Axe Spin hits everything around you and throws it back.',
  },
  archer: {
    label: 'Archer', hp: 95, speed: 7.2, color: 0x3ccf6e,
    attack: { type: 'shot', kind: 'arrow', dmg: 20, cd: 0.6, speed: 46, range: 42, splash: 0 },
    special: { name: 'Piercing Arrow', cd: 7, dmg: 55, speed: 60, range: 55, wind: 0.5 },
    blurb: 'Fast, long range, sees further in the dark. Piercing Arrow goes through everyone in line.',
  },
  healer: {
    label: 'Healer', hp: 90, speed: 6.5, color: 0xffd97a,
    attack: { type: 'shot', kind: 'spark', dmg: 15, cd: 0.55, speed: 32, range: 28, splash: 0 },
    special: { name: 'Healing Light', cd: 14, heal: 45, radius: 8, dmg: 20, wind: 0.45 },
    blurb: 'Healing Light heals everyone near you, burns monsters and helps the fallen up faster.',
  },
  assassin: {
    label: 'Assassin', hp: 90, speed: 7.4, color: 0xc9ced8,
    attack: { type: 'melee', dmg: 14, cd: 0.36, reach: 2.9, arc: 1.1, push: 2 },
    special: { name: 'Shadow Dash', cd: 8, dmg: 50, len: 8.5, width: 1.9, hide: 2.5, wind: 0.12 },
    blurb: 'Two quick daggers. Shadow Dash cuts through a crowd, then monsters lose sight of you.',
  },
};
export const CLASSES = Object.keys(HEROES);

export const tune = new Proxy({}, {
  get: (_, k) => {
    const c = globalThis.CONFIG[k];
    if (c === undefined) throw new Error('No tuning value named ' + String(k));
    return typeof c === 'object' ? c.value : c;
  },
});
