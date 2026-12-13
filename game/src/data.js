// Duskline data: the fish of Ember Bay, the pier shop, and the shape of a day.
//
// Times of day are fractions of the day length: dawn 0, noon ~0.42,
// dusk ~0.8, night from 0.88. Each species carries a bite weight per phase
// (dawn, day, dusk, night) and per depth zone (shallow, mid, deep), so where
// and when you cast decides what can find your hook.

export const DAY_SECONDS = 300;
export const COIN_TARGET = 720;

export const PHASES = [
  { id: 'dawn', name: 'Dawn', until: 0.18 },
  { id: 'day', name: 'Day', until: 0.68 },
  { id: 'dusk', name: 'Dusk', until: 0.88 },
  { id: 'night', name: 'Night', until: 1.01 },
];

export function phaseAt(dayFrac) {
  for (const p of PHASES) if (dayFrac < p.until) return p;
  return PHASES[PHASES.length - 1];
}

export const RARITY = {
  junk: { name: 'Junk', color: '#9a8f7a', stars: 0 },
  common: { name: 'Common', color: '#b8c7c9', stars: 1 },
  uncommon: { name: 'Uncommon', color: '#7fd08c', stars: 2 },
  rare: { name: 'Rare', color: '#6db3f2', stars: 3 },
  legendary: { name: 'Legendary', color: '#ffb347', stars: 4 },
};

// strength: how hard it pulls while surging (tension per second at full pull)
// stamina: metres of line it can be reeled through before it tires for good
// surge:   how often and how long it runs
export const SPECIES = [
  {
    id: 'minnow', name: 'Glass Minnow', rarity: 'common',
    kg: [0.08, 0.4], valuePerKg: 16, strength: 0.35, stamina: 0.6, surge: 0.5,
    zones: [3, 1, 0.2], phases: [3, 3, 2, 0.5],
    body: '#cfe8e4', belly: '#f4fbf7', fin: '#8fc7bd', pattern: 'plain',
    blurb: 'See-through and everywhere at first light.',
  },
  {
    id: 'perch', name: 'Copper Perch', rarity: 'common',
    kg: [0.3, 1.3], valuePerKg: 19, strength: 0.55, stamina: 0.9, surge: 0.7,
    zones: [2.5, 2.5, 0.6], phases: [2, 3, 2, 0.4],
    body: '#d98a4b', belly: '#f2d5ae', fin: '#a85a28', pattern: 'stripes',
    blurb: 'Bold stripes, bolder appetite.',
  },
  {
    id: 'bream', name: 'Sunfin Bream', rarity: 'common',
    kg: [0.5, 1.9], valuePerKg: 17, strength: 0.6, stamina: 1.0, surge: 0.6,
    zones: [1.2, 3, 1.2], phases: [1, 3.5, 1.5, 0.2],
    body: '#e8c85a', belly: '#f7ecc4', fin: '#c79a2e', pattern: 'plain',
    blurb: 'A coin of sunlight that swims.',
  },
  {
    id: 'darter', name: 'Silver Darter', rarity: 'uncommon',
    kg: [0.2, 0.8], valuePerKg: 55, strength: 0.8, stamina: 0.7, surge: 1.6,
    zones: [3, 1.5, 0.3], phases: [3.5, 2, 1.5, 0.3],
    body: '#d7dee8', belly: '#ffffff', fin: '#93a7bd', pattern: 'stripe1',
    blurb: 'Small, quick, and gone if you blink.',
  },
  {
    id: 'pike', name: 'Reed Pike', rarity: 'uncommon',
    kg: [1.0, 3.6], valuePerKg: 24, strength: 1.0, stamina: 1.3, surge: 1.0,
    zones: [1.4, 3, 1.4], phases: [2.5, 1.8, 3, 0.8],
    body: '#5d7d4a', belly: '#cfd8ae', fin: '#3e5a30', pattern: 'spots',
    blurb: 'An ambush with teeth, out among the reeds.',
  },
  {
    id: 'catfish', name: 'Mudwhisker Catfish', rarity: 'uncommon',
    kg: [2.0, 6.5], valuePerKg: 21, strength: 1.15, stamina: 1.7, surge: 0.7,
    zones: [0.3, 1.5, 3], phases: [0.6, 0.8, 2.5, 3],
    body: '#6b5a6e', belly: '#c9b8c4', fin: '#4a3d4e', pattern: 'whiskers',
    blurb: 'Heavy, stubborn, and fond of the dark bottom.',
  },
  {
    id: 'mackerel', name: 'Storm Mackerel', rarity: 'rare',
    kg: [2.0, 5.2], valuePerKg: 38, strength: 1.35, stamina: 1.5, surge: 1.4,
    zones: [0.2, 1.2, 3], phases: [1, 2.6, 2.2, 0.6],
    body: '#3f6d8e', belly: '#d9e8f2', fin: '#274b66', pattern: 'stripes',
    blurb: 'Runs like weather. Hold on.',
  },
  {
    id: 'jelly', name: 'Mooncap Jelly', rarity: 'rare',
    kg: [0.6, 2.2], valuePerKg: 48, strength: 0.5, stamina: 0.8, surge: 0.4,
    zones: [2.6, 2, 0.6], phases: [0.3, 0.2, 1.8, 3.2],
    body: '#c9b8f2', belly: '#efe9ff', fin: '#9a7fd0', pattern: 'glow',
    blurb: 'Drifts up glowing when the bay goes dark.',
  },
  {
    id: 'eel', name: 'Lantern Eel', rarity: 'rare',
    kg: [1.5, 4.2], valuePerKg: 55, strength: 1.25, stamina: 1.6, surge: 1.1,
    zones: [0.2, 1.4, 3], phases: [0.2, 0.1, 1.4, 3.4],
    body: '#2e4a4a', belly: '#b8e6c9', fin: '#1d3333', pattern: 'glow',
    blurb: 'Carries its own light into the deep.',
  },
  {
    id: 'koi', name: 'Ember Koi', rarity: 'legendary',
    kg: [3.0, 8.5], valuePerKg: 95, strength: 1.6, stamina: 2.2, surge: 1.25,
    zones: [0.1, 0.8, 3], phases: [0.4, 0.15, 2.2, 3],
    body: '#e85d2a', belly: '#ffe3c2', fin: '#b23c14', pattern: 'ember',
    blurb: 'The bay\u2019s old fire, seen once a season.',
  },
  {
    id: 'boot', name: 'Old Boot', rarity: 'junk',
    kg: [0.9, 1.4], valuePerKg: 1, strength: 0.25, stamina: 0.4, surge: 0.2,
    zones: [2, 2, 1.6], phases: [1, 1, 1, 1],
    body: '#7a6248', belly: '#5d4a36', fin: '#4a3826', pattern: 'plain',
    blurb: 'Someone\u2019s left foot, long retired.',
  },
];

export const SHOP = [
  {
    id: 'rod', name: 'Rod', icon: 'rod',
    tiers: [
      { name: 'Bamboo Rod', price: 0, note: 'Reel speed 5 m/s, modest cast.' },
      { name: 'Willow Rod', price: 120, note: 'Reel speed 7 m/s, longer cast, wider hook window.' },
      { name: 'Emberglass Rod', price: 340, note: 'Reel speed 9 m/s, farthest cast, widest hook window.' },
    ],
  },
  {
    id: 'line', name: 'Line', icon: 'line',
    tiers: [
      { name: 'Twine Line', price: 0, note: 'Honest string. Snaps if you bully it.' },
      { name: 'Braided Line', price: 100, note: 'Tension builds 28% slower.' },
      { name: 'Moonwire', price: 300, note: 'Tension builds 48% slower, near unbreakable.' },
    ],
  },
  {
    id: 'bait', name: 'Bait', icon: 'bait',
    tiers: [
      { name: 'Garden Worms', price: 0, note: 'The classics. Fish approve.' },
      { name: 'Glow Grubs', price: 80, note: 'Bites come faster; rare fish notice you.' },
      { name: 'Royal Roe', price: 230, note: 'Fastest bites; rares and the Ember Koi take interest.' },
    ],
  },
  {
    id: 'lantern', name: 'Lantern', icon: 'lantern',
    tiers: [
      { name: 'No Lantern', price: 0, note: 'The moon does what it can.' },
      { name: 'Pier Lantern', price: 150, note: 'Night bites come much faster; glowing fish gather.' },
    ],
  },
];

// Gear effects by tier, indexed like SHOP tiers.
export const GEAR = {
  rod: [
    { reelSpeed: 5.2, castMax: 40, hookWindow: 0.55 },
    { reelSpeed: 7, castMax: 48, hookWindow: 0.68 },
    { reelSpeed: 9.2, castMax: 56, hookWindow: 0.82 },
  ],
  line: [
    { tensionFactor: 1 },
    { tensionFactor: 0.72 },
    { tensionFactor: 0.52 },
  ],
  bait: [
    { biteSpeed: 1, rareBoost: 1 },
    { biteSpeed: 1.35, rareBoost: 1.9 },
    { biteSpeed: 1.7, rareBoost: 3.2 },
  ],
  lantern: [
    { nightBite: 1, glowBoost: 1 },
    { nightBite: 1.9, glowBoost: 2.4 },
  ],
};

export function zoneOf(distance) {
  if (distance < 22) return 0; // shallow
  if (distance < 37) return 1; // mid
  return 2; // deep
}
export const ZONE_NAMES = ['Shallows', 'Mid-water', 'The Deep'];
