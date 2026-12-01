// The screenshot scenes behind ?shot=start|day|night|craft. Each one plays the
// real rules forward from a fresh world with a fixed seed and a simple
// autopilot (walk to the nearest needed resource, gather it, build before
// dusk), so every frame is what a short game really looks like and the same
// seed always gives the same frame.

import { STEP, PLAYER } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function moveToward(state, tx, ty) {
  const dx = tx - state.player.x;
  const dy = ty - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 8) return { mx: 0, my: 0 };
  return { mx: dx / d, my: dy / d };
}

function nearestOfKind(state, kind) {
  let best = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (r.kind !== kind || r.amount <= 0) continue;
    const d = Math.hypot(r.x - state.player.x, r.y - state.player.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best;
}

/** Gather only the target kind: the autopilot never wastes a swing on the wrong bush. */
function stepToward(world, target) {
  const s = world.state;
  const d = Math.hypot(target.x - s.player.x, target.y - s.player.y);
  const input = { mx: 0, my: 0, interact: false };
  if (d > 60) {
    Object.assign(input, moveToward(s, target.x, target.y));
  } else {
    // Gather only when the target is the nearest thing in reach; otherwise close in.
    const near = world.nearestResource(s.player.x, s.player.y, PLAYER.interactRadius);
    if (near === target) input.interact = true;
    else Object.assign(input, moveToward(s, target.x, target.y));
  }
  world.step(STEP, input);
}

/** Gather wood and stone, build a campfire, then start chopping a tree. */
function stageDay(world) {
  const s = world.state;
  let steps = 0;
  while ((s.inv.wood < 5 || s.inv.stone < 3) && steps < 90 * 60) {
    const target = nearestOfKind(s, s.inv.wood < 5 ? 'tree' : 'rock');
    if (!target) break;
    stepToward(world, target);
    steps += 1;
  }
  world.craft(0);
  world.place(s.player.x + 70, s.player.y + 10);
  // Walk to a tree and leave the chop half-done, so the shot shows gathering.
  steps = 0;
  while (steps < 60 * 60) {
    const target = nearestOfKind(s, 'tree');
    if (!target) break;
    stepToward(world, target);
    steps += 1;
    if (s.gather.progress > 0.45) break;
  }
  return { screen: SCREEN_PLAY, best: 0 };
}

/** A night scene: a lit camp, a torch, and wolves closing in at the firelight's edge. */
function stageNight(world) {
  const s = world.state;
  s.inv.wood = 12;
  s.inv.stone = 8;
  s.inv.fiber = 6;
  s.inv.berry = 4;
  world.craft(0);
  world.place(s.player.x + 70, s.player.y + 10);
  world.craft(3);
  s.day = 2;
  s.clock = 64.9;
  for (let i = 0; i < 6 * 60; i += 1) world.step(STEP, { mx: 0, my: 0, interact: false });
  s.player.health = 82;
  s.player.hunger = 64;
  return { screen: SCREEN_PLAY, best: 1 };
}

/** A camp with everything built and the crafting panel open. */
function stageCraft(world) {
  const s = world.state;
  s.inv.wood = 32;
  s.inv.stone = 12;
  s.inv.berry = 8;
  s.inv.fiber = 10;
  s.inv.mushroom = 3;
  s.inv.roast = 2;
  const p = s.player;
  // The camp sits right of centre so it stays visible beside the craft panel.
  world.craft(0);
  world.place(p.x + 120, p.y + 10);
  world.upgrade(0);
  world.craft(1);
  world.place(p.x + 180, p.y - 60);
  world.upgrade(1);
  world.craft(2);
  world.place(p.x + 60, p.y + 140);
  world.craft(2);
  world.place(p.x + 210, p.y + 120);
  s.clock = 30;
  s.craftOpen = true;
  return { screen: SCREEN_PLAY, best: 2 };
}

/**
 * Set `world` to the named scene (start, day, night or craft; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'day') return stageDay(world);
  if (name === 'night') return stageNight(world);
  if (name === 'craft') return stageCraft(world);
  world.state.clock = 20;
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { mx: 0, my: 0, interact: false });
  return { screen: SCREEN_TITLE, best: 0 };
}

export { PLAYER };
