// EMBERFALL — every tuning number and colour in one place.
// A top-down survival game: survive 7 nights on Ashen Isle.

export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const BEST_KEY = 'emberfall-best-nights';

// One day lasts 90 s: dawn 10 s, day 45 s, dusk 10 s, night 25 s.
export const DAY_LENGTH = 90;
export const DAWN_END = 10;
export const DAY_END = 55;
export const DUSK_END = 65;
export const NIGHTS_TO_WIN = 7;

export const PLAYER = {
  speed: 200,
  radius: 16,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains about 0.67/s: a full belly lasts ~2.5 minutes.
  hungerDrain: 0.67,
  starveDamage: 2,
  nightColdDamage: 1,
  campfireRegen: 1,
  shelterRegen: 2,
  reinforcedRegen: 4,
  interactRadius: 90,
  attackRadius: 90,
  spearAttackRadius: 110,
  placeRadius: 260,
};

export const GATHER = {
  tree: { time: 1.2, yield: 3, resource: 'wood' },
  rock: { time: 1.5, yield: 3, resource: 'stone' },
  berry: { time: 0.5, yield: 3, resource: 'berry' },
  fiber: { time: 0.5, yield: 2, resource: 'fiber' },
  mushroom: { time: 0.5, yield: 1, resource: 'mushroom' },
};

export const WOLF = {
  speed: 120,
  hp: 3,
  bite: 12,
  biteCooldown: 1,
  // A wolf keeps this far from a lit fire; it never steps inside the light.
  fireAvoid: 0,
  wallDamage: 10,
};

// Wolves at dusk: 1 + night number (night 1: 2 wolves, night 7: 8).
export const wolvesForNight = (night) => 1 + night;

// Crafting recipes, in the order the craft bar shows them (keys 1-7).
// kind: 'campfire' | 'shelter' | 'wall' | 'item' (goes straight to inventory / the player).
export const RECIPES = [
  { key: '1', name: 'Campfire', kind: 'campfire', cost: { wood: 5, stone: 3 }, desc: 'Light 170px. Scares wolves, cooks meals, warms you.' },
  { key: '2', name: 'Shelter', kind: 'shelter', cost: { wood: 8, fiber: 4 }, desc: 'Regen zone 120px. Sleep safe-ish.' },
  { key: '3', name: 'Palisade Wall', kind: 'wall', cost: { wood: 4 }, desc: 'Blocks wolves. 30 HP.' },
  { key: '4', name: 'Torch', kind: 'item', cost: { wood: 2, fiber: 1 }, desc: 'Carried light 110px. Wolves keep their distance.' },
  { key: '5', name: 'Stone Axe', kind: 'item', cost: { wood: 3, stone: 2 }, desc: 'Gather twice as fast.' },
  { key: '6', name: 'Spear', kind: 'item', cost: { wood: 4, stone: 2 }, desc: 'Melee damage 2, range 110px.' },
  { key: '7', name: 'Roast Meal', kind: 'item', cost: { berry: 2 }, needsFire: true, desc: '+40 hunger. Only near a campfire.' },
];

// Upgrades, crafted with keys 8 and 9 near the matching structure.
export const UPGRADES = [
  { key: '8', name: 'Big Campfire', target: 'campfire', cost: { wood: 4 }, desc: 'Campfire light grows to 240px.' },
  { key: '9', name: 'Reinforced Shelter', target: 'shelter', cost: { wood: 4, fiber: 2 }, desc: 'Shelter regen grows to +4/s.' },
];

export const EAT = { berry: 20, roast: 40, mushroom: 15 };
export const WALL_HP = 30;
export const CAMPFIRE_LIGHT = 170;
export const BIG_CAMPFIRE_LIGHT = 240;
export const TORCH_LIGHT = 110;
export const SHELTER_RADIUS = 120;

// Quests, in order. Each tracks its own progress in the world state.
export const QUESTS = [
  { id: 'wood5', text: 'Gather 5 wood', target: 5 },
  { id: 'stone3', text: 'Gather 3 stone', target: 3 },
  { id: 'campfire', text: 'Build a campfire', target: 1 },
  { id: 'torch', text: 'Craft a torch', target: 1 },
  { id: 'berries3', text: 'Eat 3 berries', target: 3 },
  { id: 'night1', text: 'Survive your first night', target: 1 },
  { id: 'shelter', text: 'Build a shelter', target: 1 },
  { id: 'win', text: 'Survive 7 nights', target: 7 },
];

// Feats: 12 achievements, unlocked by play.
export const FEATS = [
  { id: 'first-wood', name: 'First Wood' },
  { id: 'first-stone', name: 'First Stone' },
  { id: 'first-berry', name: 'First Berry' },
  { id: 'first-fire', name: 'First Fire' },
  { id: 'first-night', name: 'First Night' },
  { id: 'night-3', name: 'Night 3' },
  { id: 'night-5', name: 'Night 5' },
  { id: 'wolf-slayer', name: 'Wolf Slayer' },
  { id: 'wolf-pack', name: 'Wolf Pack' },
  { id: 'master-builder', name: 'Master Builder' },
  { id: 'well-fed', name: 'Well Fed' },
  { id: 'seven-nights', name: 'Seven Nights' },
];

// The island's palette: ash, ember and pine.
export const COLORS = {
  grass: '#4a7c3a',
  grassDark: '#3f6d31',
  grassLight: '#558a44',
  dirt: '#8a6b45',
  sand: '#c2a878',
  water: '#2e6f8e',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2a',
  treeLeafDark: '#245423',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berryBush: '#2e5d2a',
  berry: '#d43d4f',
  fiber: '#b8c95a',
  mushroomCap: '#c0392b',
  mushroomStem: '#efe6d0',
  player: '#e8b04b',
  playerShirt: '#3f6fb5',
  wolf: '#7a7a82',
  wolfDark: '#5a5a62',
  fire: '#ff9d2e',
  fireCore: '#ffd23e',
  shelter: '#a67c52',
  wall: '#7a5230',
  hud: 'rgba(12, 16, 22, 0.82)',
  hudBorder: 'rgba(255, 255, 255, 0.18)',
  text: '#f2ead8',
  textDim: '#c9bfa8',
  health: '#d43d3d',
  hunger: '#e8912d',
  night: 'rgba(8, 10, 26, 0.72)',
  dusk: 'rgba(40, 16, 40, 0.30)',
  dawn: 'rgba(255, 170, 90, 0.10)',
};
