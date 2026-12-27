// PROTOTYPE - NOT FOR PRODUCTION
// Question: Is a mid-game secret traitor tense and fun when you play it with friends?
// Every tuning value lives here with value, min, max and step. Server and browser both read it
// through tune.<name>. Seconds, metres and hit points unless the comment says otherwise.
const v = (value, min, max, step) => ({ value, min, max, step });

globalThis.CONFIG = {
  volume: v(0.5, 0, 1, 0.05),

  // The clock
  countdown: v(5, 0, 15, 1), // shown to everyone once every player's island has loaded
  load_wait: v(30, 5, 90, 5), // the longest the others wait for somebody's slow device
  match_len: v(600, 60, 1200, 10), // when the portal must be ready and the vote starts
  traitor_at: v(300, 10, 900, 10), // when one hero secretly turns
  vote_len: v(50, 10, 120, 5),

  // The Offer: at traitor_at the island stops and everyone answers in secret
  offer_len: v(12, 1, 30, 1),
  offer_bot: v(0.3, 0, 1, 0.05), // how often a bot says yes

  // Secret errands, two for each hero. SECRETS below has the list
  secret1_at: v(315, 0, 900, 5),
  secret2_at: v(430, 0, 900, 5),
  secret_quick: v(0.75, 0.3, 1, 0.05), // each one done: the special comes back this much sooner

  // The Witch Hunt, when the vote let the traitor stay. WITCH below has her attacks
  change_len: v(7.5, 1, 15, 0.5), // the short scene where the traitor changes
  hunt_len: v(150, 10, 400, 5), // no clock ends the fight, but from here on the storm closes in over everyone
  hunt_from: v(16, 10, 22, 1), // where the heroes start, in metres from the middle of the arena
  hunt_bot: v(0.5, 0, 1, 0.05), // how often a bot hero rolls away from her claws in time
  hunt_revive: v(2, 0.5, 5, 0.5),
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

  // Clues: dark magic leaves a trace where it was used. Reading traces proves heroes innocent, two at most
  trace_delay: v(35, 0, 120, 5), // about how long after the magic the trace shows, so nobody is caught standing on it
  trace_life: v(80, 10, 300, 10),
  trace_time: v(2.5, 0.5, 10, 0.5), // reading one. The traitor can wipe it away instead
  trace_need: v(3, 1, 10, 1), // the first hero to read this many is proven innocent. Nobody else ever is

  // The Grave King
  boss_left: v(120, 5, 600, 5), // comes with this many seconds to go
  boss_gnaw: v(2, 0, 15, 0.5), // percent the portal loses for each of its blows
  boss_gift: v(15, 0, 50, 5), // percent mended when it falls
};

export const ENEMIES = {
  zombie: { hp: 42, speed: 3.5, dmg: 15, reach: 1.9, windup: 0.45, cd: 1.3, r: 0.55 },
  crawler: { hp: 22, speed: 6.8, dmg: 10, reach: 1.6, windup: 0.22, cd: 0.9, r: 0.5 },
  shade: { hp: 58, speed: 4.8, dmg: 24, reach: 2.2, windup: 0.6, cd: 1.7, r: 0.55 },
  // slam: how wide its fists hit. The rest is dark magic, each used again after `every` seconds:
  //   orbs: a curse at up to `count` heroes at once, `gap` seconds apart · wave: a ring along the ground, to be jumped over
  //   grip: drags everyone within `radius` in at `pull` metres a second, then smashes the ground `r` metres round itself
  //   rage: below this share of its health it moves `speed` times as fast and rests `quick` times as long
  boss: {
    hp: 2300, speed: 3.3, dmg: 40, reach: 5.2, windup: 1.05, cd: 1.3, r: 1.6, slam: 4.6, push: 15,
    orbs: { every: 9, windup: 1.4, gap: 0.3, r: 2.8, dmg: 28, min: 6, max: 42, count: 3 },
    wave: { every: 13, windup: 1, speed: 11, reach: 24, dmg: 26, near: 20, clear: 0.5 },
    grip: { every: 18, windup: 1.7, radius: 15, pull: 4.2, r: 6, dmg: 48 },
    rage: { below: 0.4, speed: 1.3, quick: 0.65 },
  },
};

// Errands that make an honest hero look guilty. need: seconds of it, or how many times. time: seconds holding the button
export const SECRETS = {
  alone: { need: 35, text: 'Stay far away from everyone' },
  stalk: { need: 20, text: 'Follow {n} closely' },
  lurk: { need: 12, text: 'Be the only one at the portal' },
  kneel: { need: 1, time: 5, text: 'Kneel at a shrine that is already open' },
  scratch: { need: 1, time: 3, text: 'Scratch a false trace in the snow, far from the portal' },
  leave: { need: 1, text: 'Drop a rune stone in the wild' },
};

// The witch, played by the traitor, and the duel for the portal.
//   life: her health, in seconds of the whole team fighting without a pause, against three heroes or two. A knob for how often she wins
//   wrath: her blows against three heroes, or two, are this many times as hard. The other knob
//   poise: seconds of the same that stagger her for `stagger` seconds (every hit then counts `crit` times), and nothing does for `immune` more
//   mend: share of her poise that comes back each second · dazed: how long she stands still at the start · fall: her last seconds
export const WITCH = {
  life: { three: 42, two: 33 }, wrath: { three: 1.03, two: 0.8 }, poise: 6, stagger: 2.6, crit: 1.6, immune: 9, mend: 0.04, dazed: 2.6, fall: 3.4,
  speed: 6.9,
  worth: { wizard: 1.13, knight: 0.88, warrior: 0.47, archer: 1.35, healer: 2, assassin: 0.33, brute: 0.72 }, // how much of its damage each hero gets to deal in this fight, so every team has the same odds
  fear: { len: 0.8, speed: 1.2 }, // whoever she claws runs faster for a moment
  // Flying. gain: how quickly she picks up speed · brake: how quickly she stops · air: the same, off the ground
  // run: how much faster she gets by holding a straight line for `build` seconds; a sharp turn loses it
  // leap, up, down: the jump and how fast it falls · again: seconds between leaps · slip: she passes through things thinner than this
  fly: { gain: 6, brake: 3.4, air: 2.6, run: 0.14, build: 1.6, leap: 10.5, up: 16, down: 36, soar: 1.25, again: 6, slip: 0.79 },
  // A person cannot aim like a computer can, so a witch played by one gets help. cone: how far off she may be looking · lunge, arc: extra reach and width of a claw
  // follow: how fast a claw turns after its prey while it is raised, up to `let` seconds before it lands · lead: how much of a hero's running the hex allows for
  help: { cone: 2.4, lunge: 1.6, arc: 0.25, follow: 4, let: 0.14, hex: 1.1, lead: 0.6, reap: 1.7, rush: 1.1 },
  dive: { r: 3.6, dmg: 26, push: 11 }, // landing from a leap
  // Right hand, left hand, then both: the third is slower to come and hits `both` times as hard. rest: she must breathe after it. forget: a pause this long starts again
  claw: { reach: 4.4, arc: 1.05, dmg: 27, both: 1.45, windup: 0.42, slow: 0.62, cd: 0.95, rest: 2.1, forget: 2.6, push: 9, lunge: 3.4 },
  hex: { range: 28, r: 3.2, dmg: 30, windup: 0.95, cd: 5 },
  snare: { radius: 8, len: 1.3, cd: 14, windup: 0.75 }, // roots whoever is still inside when it closes
  shades: { count: 2, most: 4, cd: 22 },
  blink: { len: 12, time: 0.3, cd: 6 },
  nova: { r: 8.5, dmg: 46, windup: 1.35, cd: 16 }, // she gathers the dark round herself, and it bursts. In her second form a shockwave follows: roll through it
  // The scythe, hers to time: it is raised for at least `min` seconds and falls when she lets it, or by itself after `max`. fall: from the flash to the cut
  // crescent: in her second form the cut flies on. wide: half its width
  reap: { min: 0.55, max: 1.7, fall: 0.24, reach: 6.2, arc: 2.1, dmg: 42, push: 16, rest: 1.3, slow: 0.5, cd: 8, crescent: { speed: 19, reach: 20, wide: 2.4, dmg: 26 } },
  devour: { reach: 3.2, time: 1.9, heal: 0.05, loss: 0.22 }, // over a fallen hero: they are gone for good, and she heals. loss: how much of it one hit undoes
  // At nothing she only falls to her knees. Somebody must finish her, or she gets up again with `rise` of her health
  // finish: seconds of holding · hit: what a blow from close by is worth, in those seconds · mash: seconds each press of her attack button saves her, `most` together
  knees: { time: 8, reach: 3.8, finish: 1.4, hit: 0.3, rise: 0.2, mash: 0.12, most: 3 },
  rage: { below: 0.5, scream: 2.4, push: 16, speed: 1.08, quick: 1.25 }, // her second form, at half her health: faster, with new moves, and her powers come back sooner
  storm: { from: 24, rage: 21, speed: 1.6, close: 0.7, dmg: 8 }, // the wall of the arena. close: how fast it closes in at the end. dmg: health a second inside it
  bolts: { every: 1.9, reach: 19, r: 2.6, dmg: 18, windup: 1.15 }, // lightning, once she rages
  last: { speed: 1.08, quick: 1.7 }, // the last hero standing runs faster, and their special comes back faster
  // What the heroes have for this fight only. body: how close to her they can stand.  roll: seconds, metres a second, the seconds nothing can hurt them, how many in a row, seconds until one comes back
  // perfect: a blow this soon after the roll began was dodged perfectly, and for `edge` seconds the next hit does `dmg` times the harm and `poise` times to her poise
  roll: { len: 0.42, speed: 14, safe: 0.36, max: 3, back: 2.1, body: 1.6, perfect: 0.2, edge: 2.5, dmg: 2, poise: 2.5 },
  flask: { count: 2, heal: 0.55, time: 1.1, slow: 0.4 }, // heal: share of full health · slow: how fast they walk while drinking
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
  brute: {
    label: 'Brute', hp: 190, speed: 5.4, color: 0xd0a070,
    // every third blow is a two-fisted smash: everything in `radius` round the fists is hit and knocked down for `floor` seconds
    attack: { type: 'melee', dmg: 26, cd: 0.9, reach: 3.1, arc: 1.15, push: 8, smash: { every: 3, dmg: 40, radius: 3.4, ahead: 1.9, push: 9, floor: 0.9 } },
    // grabs the nearest monster within `grab`, or rips ice from the ground; it lands `throw` metres ahead, or on whoever is aimed at within `range`
    special: { name: 'Monster Throw', cd: 9, dmg: 50, radius: 3.6, grab: 4.2, range: 16, throw: 10, push: 7, floor: 1.7, speed: 24, wind: 0.75 },
    blurb: 'Slow, huge and hard to stop. Monster Throw hurls a monster into the others and knocks them down.',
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
