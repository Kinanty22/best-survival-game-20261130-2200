// EMBERFALL rules: no drawing, no browser, no sound — just the simulation.
// The world advances in fixed 1/60 s steps and returns event bit flags so the
// renderer and the sound layer can react without knowing the rules.

import {
  FIELD, STEP, DAY_LENGTH, DAWN_END, DAY_END, DUSK_END, NIGHTS_TO_WIN,
  PLAYER, GATHER, WOLF, wolvesForNight, RECIPES, UPGRADES, EAT,
  WALL_HP, CAMPFIRE_LIGHT, BIG_CAMPFIRE_LIGHT, TORCH_LIGHT, SHELTER_RADIUS,
  QUESTS, FEATS,
} from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_HIT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_NIGHT = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_EAT = 128;
export const EVENT_QUEST = 256;
export const EVENT_FEAT = 512;
export const EVENT_BUILD = 1024;

export const PHASE_DAWN = 'dawn';
export const PHASE_DAY = 'day';
export const PHASE_DUSK = 'dusk';
export const PHASE_NIGHT = 'night';

export function phaseOf(clock) {
  if (clock < DAWN_END) return PHASE_DAWN;
  if (clock < DAY_END) return PHASE_DAY;
  if (clock < DUSK_END) return PHASE_DUSK;
  return PHASE_NIGHT;
}

const KIND_TREE = 'tree';
const KIND_ROCK = 'rock';
const KIND_BERRY = 'berry';
const KIND_FIBER = 'fiber';
const KIND_MUSHROOM = 'mushroom';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

export function createWorld(rng) {
  const state = {};
  let events = 0;

  function scatter(count, margin) {
    const out = [];
    for (let i = 0; i < count; i += 1) {
      out.push({
        x: margin + rng.range(0, FIELD.width - margin * 2),
        y: margin + 90 + rng.range(0, FIELD.height - 90 - margin * 2),
      });
    }
    return out;
  }

  function freshState() {
    const tufts = [];
    for (let i = 0; i < 90; i += 1) {
      tufts.push({ x: rng.range(20, FIELD.width - 20), y: rng.range(80, FIELD.height - 20), kind: rng.pick(['grass', 'flower', 'pebble']) });
    }
    const resources = [];
    const kinds = [
      [KIND_TREE, 14], [KIND_ROCK, 9], [KIND_BERRY, 8], [KIND_FIBER, 10], [KIND_MUSHROOM, 6],
    ];
    for (const [kind, count] of kinds) {
      for (const p of scatter(count, 50)) {
        resources.push({ kind, x: p.x, y: p.y, amount: kind === KIND_FIBER ? 2 : kind === KIND_MUSHROOM ? 1 : 3, max: kind === KIND_FIBER ? 2 : kind === KIND_MUSHROOM ? 1 : 3, id: resources.length });
      }
    }
    return {
      player: { x: FIELD.width / 2, y: FIELD.height / 2 + 60, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, facing: 1, hasTorch: false, hasAxe: false, hasSpear: false, moving: false },
      inv: { wood: 0, stone: 0, berry: 0, fiber: 0, mushroom: 0, roast: 0 },
      resources,
      tufts,
      structures: [],
      wolves: [],
      clock: DAWN_END + 5,
      day: 1,
      nightsSurvived: 0,
      gather: { resourceId: -1, progress: 0 },
      placing: -1,
      craftOpen: false,
      quests: QUESTS.map((q) => ({ ...q, progress: 0, done: false })),
      feats: [],
      stats: { wood: 0, stone: 0, berry: 0, fiber: 0, wolves: 0, built: 0, berriesEaten: 0, crafted: 0 },
      over: false,
      win: false,
      message: '',
      messageTime: 0,
      time: 0,
    };
  }

  function reset() {
    Object.assign(state, freshState());
    events = 0;
  }

  function unlockFeat(id) {
    if (state.feats.includes(id)) return;
    state.feats.push(id);
    events |= EVENT_FEAT;
    const feat = FEATS.find((f) => f.id === id);
    if (feat) say(`Feat unlocked: ${feat.name}`);
  }

  function say(text) {
    state.message = text;
    state.messageTime = 3;
  }

  function completeQuest(id, amount = 1) {
    const q = state.quests.find((x) => x.id === id);
    if (!q || q.done) return;
    q.progress = Math.min(q.target, q.progress + amount);
    if (q.progress >= q.target) {
      q.done = true;
      events |= EVENT_QUEST;
      say(`Quest complete: ${q.text}`);
    }
  }

  function nearCampfire(x, y) {
    let best = null;
    for (const s of state.structures) {
      if (s.kind !== 'campfire') continue;
      const d = dist(x, y, s.x, s.y);
      if (best === null || d < best.d) best = { s, d };
    }
    return best;
  }

  function nearShelter(x, y) {
    for (const s of state.structures) {
      if (s.kind === 'shelter' && dist(x, y, s.x, s.y) <= SHELTER_RADIUS) return s;
    }
    return null;
  }

  function campfireLight(s) {
    return s.big ? BIG_CAMPFIRE_LIGHT : CAMPFIRE_LIGHT;
  }

  function inAnyFirelight(x, y) {
    for (const s of state.structures) {
      if (s.kind === 'campfire' && dist(x, y, s.x, s.y) < campfireLight(s)) return true;
    }
    return false;
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([k, v]) => state.inv[k] >= v);
  }

  function pay(cost) {
    for (const [k, v] of Object.entries(cost)) state.inv[k] -= v;
  }

  function nearestResource(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const r of state.resources) {
      if (r.amount <= 0) continue;
      const d = dist(x, y, r.x, r.y);
      if (d < bestD) { best = r; bestD = d; }
    }
    return best;
  }

  function nearestWolf(x, y, maxDist) {
    let best = null;
    let bestD = maxDist;
    for (const w of state.wolves) {
      const d = dist(x, y, w.x, w.y);
      if (d < bestD) { best = w; bestD = d; }
    }
    return best;
  }

  function attackWolf(wolf) {
    const dmg = state.player.hasSpear ? 2 : 1;
    wolf.hp -= dmg;
    wolf.cooldown = Math.max(wolf.cooldown, 0.4);
    if (wolf.hp <= 0) {
      state.wolves = state.wolves.filter((w) => w !== wolf);
      state.stats.wolves += 1;
      events |= EVENT_WOLF_DOWN;
      say('Wolf defeated!');
      unlockFeat('wolf-slayer');
      if (state.stats.wolves >= 5) unlockFeat('wolf-pack');
    }
  }

  function gatherTick(dt) {
    const p = state.player;
    const target = nearestResource(p.x, p.y, PLAYER.interactRadius);
    if (!target) { state.gather = { resourceId: -1, progress: 0 }; return; }
    if (state.gather.resourceId !== target.id) state.gather = { resourceId: target.id, progress: 0 };
    const spec = GATHER[target.kind];
    const time = spec.time * (state.player.hasAxe ? 0.5 : 1);
    state.gather.progress += dt / time;
    if (state.gather.progress < 1) return;
    state.gather = { resourceId: -1, progress: 0 };
    target.amount -= 1;
    if (target.kind === KIND_MUSHROOM) {
      p.health = clamp(p.health + EAT.mushroom, 0, PLAYER.maxHealth);
      events |= EVENT_EAT;
      say(`Ate a mushroom. +${EAT.mushroom} health.`);
      return;
    }
    state.inv[spec.resource] += spec.yield;
    state.stats[spec.resource] = (state.stats[spec.resource] ?? 0) + spec.yield;
    events |= EVENT_GATHER;
    if (spec.resource === 'wood') {
      completeQuest('wood5', spec.yield);
      unlockFeat('first-wood');
    }
    if (spec.resource === 'stone') {
      completeQuest('stone3', spec.yield);
      unlockFeat('first-stone');
    }
    if (spec.resource === 'berry') unlockFeat('first-berry');
    say(`+${spec.yield} ${spec.resource}`);
  }

  function spawnWolves(night) {
    const count = wolvesForNight(night);
    for (let i = 0; i < count; i += 1) {
      const edge = i % 4;
      let x = 0; let y = 0;
      if (edge === 0) { x = rng.range(40, FIELD.width - 40); y = 100; }
      if (edge === 1) { x = rng.range(40, FIELD.width - 40); y = FIELD.height - 40; }
      if (edge === 2) { x = 40; y = rng.range(120, FIELD.height - 40); }
      if (edge === 3) { x = FIELD.width - 40; y = rng.range(120, FIELD.height - 40); }
      state.wolves.push({ x, y, hp: WOLF.hp, cooldown: 0, id: state.time + i });
    }
    events |= EVENT_NIGHT;
    say(`Night ${night}: ${count} wolves prowl the dark...`);
  }

  function stepWolves(dt) {
    const p = state.player;
    for (const w of [...state.wolves]) {
      if (w.cooldown > 0) w.cooldown -= dt;
      const d = dist(w.x, w.y, p.x, p.y);
      // A wolf will not step into campfire light or torch light.
      const fire = nearCampfire(w.x, w.y);
      const inFire = fire && fire.d < campfireLight(fire.s) - 6;
      const inTorch = p.hasTorch && d < TORCH_LIGHT;
      if (inFire || inTorch) {
        // Back off to just outside the light.
        const cx = fire && fire.d < campfireLight(fire.s) ? fire.s.x : p.x;
        const cy = fire && fire.d < campfireLight(fire.s) ? fire.s.y : p.y;
        const r = fire && fire.d < campfireLight(fire.s) ? campfireLight(fire.s) : TORCH_LIGHT;
        const a = Math.atan2(w.y - cy, w.x - cx);
        w.x = cx + Math.cos(a) * (r + 4);
        w.y = cy + Math.sin(a) * (r + 4);
        continue;
      }
      // A wall in the way gets chewed first.
      let blocked = false;
      for (const s of state.structures) {
        if (s.kind !== 'wall') continue;
        if (dist(w.x, w.y, s.x, s.y) < 34 && d > 40) {
          blocked = true;
          if (w.cooldown <= 0) {
            s.hp -= WOLF.wallDamage;
            w.cooldown = WOLF.biteCooldown;
            if (s.hp <= 0) {
              state.structures = state.structures.filter((x) => x !== s);
              say('A wolf broke through a palisade wall!');
            }
          }
          break;
        }
      }
      if (blocked) continue;
      if (d > 26) {
        const vx = (p.x - w.x) / d;
        const vy = (p.y - w.y) / d;
        w.x += vx * WOLF.speed * dt;
        w.y += vy * WOLF.speed * dt;
      } else if (w.cooldown <= 0) {
        p.health = clamp(p.health - WOLF.bite, 0, PLAYER.maxHealth);
        w.cooldown = WOLF.biteCooldown;
        events |= EVENT_HIT;
        say(`Bitten! -${WOLF.bite} health.`);
      }
    }
  }

  function stepClock(dt) {
    const before = phaseOf(state.clock);
    state.clock += dt;
    if (state.clock >= DAY_LENGTH) {
      state.clock -= DAY_LENGTH;
      state.day += 1;
      state.nightsSurvived = state.day - 1;
      for (const r of state.resources) r.amount = r.max;
      if (state.day > NIGHTS_TO_WIN) {
        state.win = true;
        events |= EVENT_WIN;
        unlockFeat('seven-nights');
        return;
      }
      completeQuest('night1', 1);
      unlockFeat('first-night');
      if (state.nightsSurvived >= 3) unlockFeat('night-3');
      if (state.nightsSurvived >= 5) unlockFeat('night-5');
      completeQuest('win', 1);
      say(`Dawn of day ${state.day}. You survived night ${state.nightsSurvived}.`);
    }
    const after = phaseOf(state.clock);
    if (before !== PHASE_DUSK && after === PHASE_DUSK) spawnWolves(state.day);
    if (after === PHASE_NIGHT && state.wolves.length === 0 && state.day <= NIGHTS_TO_WIN) {
      // Safety net: a night should never be wolf-free.
      spawnWolves(state.day);
    }
  }

  function stepNeeds(dt) {
    const p = state.player;
    p.hunger = clamp(p.hunger - PLAYER.hungerDrain * dt, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) p.health = clamp(p.health - PLAYER.starveDamage * dt, 0, PLAYER.maxHealth);
    const phase = phaseOf(state.clock);
    const fire = nearCampfire(p.x, p.y);
    const warm = fire && fire.d < campfireLight(fire.s);
    if (phase === PHASE_NIGHT && !warm) {
      p.health = clamp(p.health - PLAYER.nightColdDamage * dt, 0, PLAYER.maxHealth);
    }
    const shelter = nearShelter(p.x, p.y);
    if (warm) p.health = clamp(p.health + PLAYER.campfireRegen * dt, 0, PLAYER.maxHealth);
    if (shelter) {
      const rate = shelter.reinforced ? PLAYER.reinforcedRegen : PLAYER.shelterRegen;
      p.health = clamp(p.health + rate * dt, 0, PLAYER.maxHealth);
    }
    if (p.hunger >= PLAYER.maxHunger) unlockFeat('well-fed');
    if (p.health <= 0 && !state.over) {
      state.over = true;
      events |= EVENT_OVER;
    }
  }

  /** Craft recipe `index` (0-6). Structures enter placement mode; items land at once. */
  function craft(index) {
    if (state.over || state.win) return false;
    const recipe = RECIPES[index];
    if (!recipe) return false;
    if (recipe.needsFire) {
      const fire = nearCampfire(state.player.x, state.player.y);
      if (!fire || fire.d > CAMPFIRE_LIGHT) { say('Roast meals need a campfire nearby.'); return false; }
    }
    if (!canAfford(recipe.cost)) { say(`Not enough for ${recipe.name}.`); return false; }
    if (recipe.kind === 'item') {
      pay(recipe.cost);
      if (recipe.name === 'Torch') state.player.hasTorch = true;
      if (recipe.name === 'Stone Axe') state.player.hasAxe = true;
      if (recipe.name === 'Spear') state.player.hasSpear = true;
      if (recipe.name === 'Roast Meal') state.inv.roast += 1;
      state.stats.crafted += 1;
      events |= EVENT_CRAFT;
      say(`Crafted ${recipe.name}.`);
      if (recipe.name === 'Torch') completeQuest('torch', 1);
      return true;
    }
    state.placing = index;
    say(`Place the ${recipe.name} — click a spot near you.`);
    return true;
  }

  /** Upgrade the nearest matching structure (keys 8/9). */
  function upgrade(index) {
    const up = UPGRADES[index];
    if (!up) return false;
    const p = state.player;
    let target = null;
    for (const s of state.structures) {
      if (s.kind === up.target && dist(p.x, p.y, s.x, s.y) < 200) { target = s; break; }
    }
    if (!target) { say(`No ${up.target} nearby to upgrade.`); return false; }
    if (up.target === 'campfire' && target.big) { say('That campfire is already big.'); return false; }
    if (up.target === 'shelter' && target.reinforced) { say('That shelter is already reinforced.'); return false; }
    if (!canAfford(up.cost)) { say(`Not enough for ${up.name}.`); return false; }
    pay(up.cost);
    if (up.target === 'campfire') target.big = true;
    if (up.target === 'shelter') target.reinforced = true;
    state.stats.crafted += 1;
    events |= EVENT_CRAFT;
    say(`${up.name} ready.`);
    return true;
  }

  /** Place the structure currently in placement mode at (x, y). */
  function place(x, y) {
    if (state.placing < 0) return false;
    const recipe = RECIPES[state.placing];
    const p = state.player;
    if (dist(x, y, p.x, p.y) > PLAYER.placeRadius) { say('Too far away — place it nearer to you.'); return false; }
    if (y < 100) { say('Not under the HUD — pick a spot lower down.'); return false; }
    if (!canAfford(recipe.cost)) { state.placing = -1; say('Not enough resources.'); return false; }
    for (const s of state.structures) {
      if (dist(x, y, s.x, s.y) < 44) { say('Too close to another structure.'); return false; }
    }
    pay(recipe.cost);
    const built = { kind: recipe.kind, x, y, hp: recipe.kind === 'wall' ? WALL_HP : 0, big: false, reinforced: false };
    state.structures.push(built);
    state.stats.built += 1;
    state.placing = -1;
    events |= EVENT_BUILD;
    say(`Built a ${recipe.name}.`);
    if (recipe.kind === 'campfire') { completeQuest('campfire', 1); unlockFeat('first-fire'); }
    if (recipe.kind === 'shelter') completeQuest('shelter', 1);
    if (state.stats.built >= 3) unlockFeat('master-builder');
    return true;
  }

  /** Eat one berry (Q) or one roast meal (R). */
  function eat(kind) {
    if (state.over || state.win) return false;
    const p = state.player;
    if (kind === 'berry' && state.inv.berry > 0) {
      state.inv.berry -= 1;
      p.hunger = clamp(p.hunger + EAT.berry, 0, PLAYER.maxHunger);
      state.stats.berriesEaten += 1;
      completeQuest('berries3', 1);
      events |= EVENT_EAT;
      say(`Ate a berry. +${EAT.berry} hunger.`);
      return true;
    }
    if (kind === 'roast' && state.inv.roast > 0) {
      state.inv.roast -= 1;
      p.hunger = clamp(p.hunger + EAT.roast, 0, PLAYER.maxHunger);
      events |= EVENT_EAT;
      say(`Ate a roast meal. +${EAT.roast} hunger.`);
      return true;
    }
    return false;
  }

  /**
   * Advance the world one fixed step.
   * input: { mx, my, interact, craft, upgrade, placeX, placeY, eat }
   *   mx/my: movement -1..1; interact: held gather/attack; craft: recipe index or -1;
   *   upgrade: upgrade index or -1; placeX/placeY: click to place (or -1); eat: 'berry'|'roast'|null.
   * Returns the event bit flags for this step.
   */
  function step(dt, input = {}) {
    events = 0;
    if (state.over || state.win) return events;
    state.time += dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    const p = state.player;
    const mx = clamp(input.mx ?? 0, -1, 1);
    const my = clamp(input.my ?? 0, -1, 1);
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my) || 1;
      p.x = clamp(p.x + (mx / len) * PLAYER.speed * dt, 20, FIELD.width - 20);
      p.y = clamp(p.y + (my / len) * PLAYER.speed * dt, 100, FIELD.height - 20);
      p.facing = mx === 0 ? p.facing : Math.sign(mx);
      p.moving = true;
    } else {
      p.moving = false;
    }

    if (input.craft !== undefined && input.craft >= 0) craft(input.craft);
    if (input.upgrade !== undefined && input.upgrade >= 0) upgrade(input.upgrade);
    if (input.placeX !== undefined && input.placeX >= 0) place(input.placeX, input.placeY);
    if (input.eat) eat(input.eat);

    if (input.interact) {
      const wolf = nearestWolf(p.x, p.y, state.player.hasSpear ? PLAYER.spearAttackRadius : PLAYER.attackRadius);
      if (wolf) attackWolf(wolf);
      else gatherTick(dt);
    } else {
      state.gather = { resourceId: -1, progress: 0 };
    }

    stepWolves(dt);
    stepClock(dt);
    stepNeeds(dt);
    return events;
  }

  reset();

  return {
    state,
    reset,
    step,
    craft,
    upgrade,
    place,
    eat,
    phaseOf: () => phaseOf(state.clock),
    nearestResource: (x, y, d) => nearestResource(x, y, d),
    nearestWolf: (x, y, d) => nearestWolf(x, y, d),
    nearCampfire,
    campfireLight,
    canAfford,
  };
}
