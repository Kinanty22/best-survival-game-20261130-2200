// EMBERFALL drawing: terrain, entities, lighting, HUD, panels and screens.
// It reads the world state and paints it; it never changes the rules.

import {
  FIELD, PLAYER, GATHER, RECIPES, UPGRADES, FEATS, COLORS,
  CAMPFIRE_LIGHT, BIG_CAMPFIRE_LIGHT, TORCH_LIGHT, SHELTER_RADIUS, WALL_HP,
} from './config.js';
import { PHASE_DAWN, PHASE_DAY, PHASE_DUSK, PHASE_NIGHT } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const HUD_H = 64;
const CRAFT_H = 64;
const BAR_W = 150;
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** The 7 craft buttons' logical rects (bottom bar), for click handling. */
export function craftBarRects() {
  const rects = [];
  const bw = 158;
  const gap = 8;
  const total = RECIPES.length * bw + (RECIPES.length - 1) * gap;
  let x = (FIELD.width - total) / 2;
  for (let i = 0; i < RECIPES.length; i += 1) {
    rects.push({ x, y: FIELD.height - CRAFT_H + 8, w: bw, h: 48, index: i });
    x += bw + gap;
  }
  return rects;
}

/** The inventory slots' logical rects (top bar), for click-to-eat. */
export function inventoryRects() {
  const rects = [];
  const kinds = ['wood', 'stone', 'berry', 'fiber', 'mushroom', 'roast'];
  let x = 330;
  for (let i = 0; i < kinds.length; i += 1) {
    rects.push({ x, y: 8, w: 46, h: 48, kind: kinds[i] });
    x += 50;
  }
  return rects;
}

const INV_GLYPH = { wood: '🪵', stone: '🪨', berry: '🫐', fiber: '🌿', mushroom: '🍄', roast: '🍖' };
const INV_LABEL = { wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber', mushroom: 'Shroom', roast: 'Roast' };

function costText(recipe) {
  return Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = FIELD.width;
  light.height = FIELD.height;
  const lctx = light.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = Math.round(FIELD.width * scale * dpr);
    canvas.height = Math.round(FIELD.height * scale * dpr);
    canvas.style.width = `${Math.round(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.round(FIELD.height * scale)}px`;
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  function circle(x, y, r, fill) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function text(str, x, y, size, color, align = 'left', weight = 'normal') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawTerrain(state) {
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Soft darker patches for texture.
    for (let i = 0; i < 26; i += 1) {
      const px = ((i * 397) % 1240) + 20;
      const py = 90 + ((i * 251) % 600);
      ctx.fillStyle = i % 2 ? COLORS.grassDark : COLORS.grassLight;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(px, py, 70 + (i % 5) * 18, 34 + (i % 3) * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // A pond in the south-west corner.
    ctx.fillStyle = COLORS.water;
    ctx.beginPath();
    ctx.ellipse(120, 640, 150, 70, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.sand;
    ctx.beginPath();
    ctx.ellipse(120, 640, 162, 80, -0.2, 0, Math.PI * 2);
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.water;
    ctx.beginPath();
    ctx.ellipse(120, 640, 146, 66, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Decorative tufts, flowers and pebbles (seeded at reset, so they never move).
    for (const t of state.tufts) {
      if (t.kind === 'grass') {
        ctx.strokeStyle = COLORS.grassLight;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(t.x - 4, t.y);
        ctx.lineTo(t.x - 6, t.y - 9);
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(t.x, t.y - 11);
        ctx.moveTo(t.x + 4, t.y);
        ctx.lineTo(t.x + 6, t.y - 9);
        ctx.stroke();
      } else if (t.kind === 'flower') {
        circle(t.x, t.y, 3, '#e8a0b4');
        circle(t.x, t.y, 1.5, '#ffd23e');
      } else {
        circle(t.x, t.y, 3, '#7d7d84');
      }
    }
  }

  function drawResource(r) {
    if (r.amount <= 0) return;
    if (r.kind === 'tree') {
      ctx.fillStyle = COLORS.treeTrunk;
      ctx.fillRect(r.x - 4, r.y - 4, 8, 18);
      circle(r.x, r.y - 16, 20, COLORS.treeLeaf);
      circle(r.x - 10, r.y - 8, 13, COLORS.treeLeafDark);
      circle(r.x + 10, r.y - 8, 13, COLORS.treeLeaf);
    } else if (r.kind === 'rock') {
      ctx.fillStyle = COLORS.rock;
      ctx.beginPath();
      ctx.moveTo(r.x - 18, r.y + 10);
      ctx.lineTo(r.x - 10, r.y - 12);
      ctx.lineTo(r.x + 8, r.y - 14);
      ctx.lineTo(r.x + 18, r.y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.rockDark;
      ctx.beginPath();
      ctx.moveTo(r.x + 8, r.y - 14);
      ctx.lineTo(r.x + 18, r.y + 10);
      ctx.lineTo(r.x - 2, r.y + 10);
      ctx.closePath();
      ctx.fill();
    } else if (r.kind === 'berry') {
      circle(r.x, r.y, 17, COLORS.berryBush);
      circle(r.x - 7, r.y - 4, 4, COLORS.berry);
      circle(r.x + 6, r.y - 7, 4, COLORS.berry);
      circle(r.x + 2, r.y + 5, 4, COLORS.berry);
    } else if (r.kind === 'fiber') {
      ctx.strokeStyle = COLORS.fiber;
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(r.x + i * 5, r.y + 8);
        ctx.quadraticCurveTo(r.x + i * 7, r.y - 8, r.x + i * 9, r.y - 16);
        ctx.stroke();
      }
    } else if (r.kind === 'mushroom') {
      ctx.fillStyle = COLORS.mushroomStem;
      ctx.fillRect(r.x - 3, r.y - 2, 6, 10);
      ctx.fillStyle = COLORS.mushroomCap;
      ctx.beginPath();
      ctx.arc(r.x, r.y - 2, 11, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fff';
      circle(r.x - 5, r.y - 7, 2, '#fff');
      circle(r.x + 4, r.y - 9, 2, '#fff');
    }
    // Depleted resources show a stump / faint mark.
    if (r.amount < r.max) {
      text(`${r.amount}/${r.max}`, r.x, r.y + 30, 11, COLORS.textDim, 'center');
    }
  }

  function drawStructure(s) {
    if (s.kind === 'campfire') {
      const r = s.big ? BIG_CAMPFIRE_LIGHT : CAMPFIRE_LIGHT;
      const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, r);
      glow.addColorStop(0, 'rgba(255, 180, 60, 0.35)');
      glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        circle(s.x + Math.cos(a) * 16, s.y + Math.sin(a) * 12, 4, COLORS.rockDark);
      }
      ctx.fillStyle = COLORS.fire;
      ctx.beginPath();
      ctx.moveTo(s.x - 10, s.y + 6);
      ctx.quadraticCurveTo(s.x - 4, s.y - 18, s.x, s.y - 8);
      ctx.quadraticCurveTo(s.x + 5, s.y - 20, s.x + 10, s.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.fireCore;
      ctx.beginPath();
      ctx.moveTo(s.x - 5, s.y + 6);
      ctx.quadraticCurveTo(s.x, s.y - 10, s.x + 5, s.y + 6);
      ctx.closePath();
      ctx.fill();
      if (s.big) text('BIG FIRE', s.x, s.y - 26, 11, COLORS.fireCore, 'center', 'bold');
    } else if (s.kind === 'shelter') {
      ctx.fillStyle = COLORS.shelter;
      ctx.beginPath();
      ctx.moveTo(s.x - 34, s.y + 16);
      ctx.lineTo(s.x, s.y - 26);
      ctx.lineTo(s.x + 34, s.y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.moveTo(s.x - 12, s.y + 16);
      ctx.lineTo(s.x, s.y - 6);
      ctx.lineTo(s.x + 12, s.y + 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = COLORS.dirt;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x - 34, s.y + 16);
      ctx.lineTo(s.x + 34, s.y + 16);
      ctx.stroke();
      if (s.reinforced) text('REINFORCED', s.x, s.y - 32, 11, COLORS.text, 'center', 'bold');
    } else if (s.kind === 'wall') {
      ctx.fillStyle = COLORS.wall;
      ctx.fillRect(s.x - 26, s.y - 12, 52, 22);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      for (let i = -2; i <= 2; i += 1) ctx.fillRect(s.x + i * 10 - 1, s.y - 12, 2, 22);
      const hpFrac = s.hp / WALL_HP;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - 26, s.y - 20, 52, 5);
      ctx.fillStyle = hpFrac > 0.5 ? '#7fc24a' : '#d43d3d';
      ctx.fillRect(s.x - 26, s.y - 20, 52 * hpFrac, 5);
    }
  }

  function drawWolf(w, time) {
    const bob = Math.sin(time * 6 + w.x) * 1.5;
    ctx.fillStyle = COLORS.wolf;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + bob, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    circle(w.x - 16, w.y - 6 + bob, 8, COLORS.wolf);
    // Ears.
    ctx.fillStyle = COLORS.wolfDark;
    ctx.beginPath();
    ctx.moveTo(w.x - 20, w.y - 12 + bob);
    ctx.lineTo(w.x - 16, w.y - 20 + bob);
    ctx.lineTo(w.x - 12, w.y - 12 + bob);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = COLORS.wolfDark;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(w.x + 17, w.y + bob);
    ctx.quadraticCurveTo(w.x + 26, w.y - 6 + bob, w.x + 24, w.y - 12 + bob);
    ctx.stroke();
    // Eyes glow red at night.
    circle(w.x - 18, w.y - 8 + bob, 2, '#ff3b30');
    circle(w.x - 14, w.y - 8 + bob, 2, '#ff3b30');
    if (w.hp < 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(w.x - 16, w.y - 26, 32, 4);
      ctx.fillStyle = '#d43d3d';
      ctx.fillRect(w.x - 16, w.y - 26, 32 * (w.hp / 3), 4);
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const bob = p.moving ? Math.sin(state.time * 12) * 2 : 0;
    // Torch glow.
    if (p.hasTorch) {
      const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, TORCH_LIGHT);
      glow.addColorStop(0, 'rgba(255, 180, 60, 0.30)');
      glow.addColorStop(1, 'rgba(255, 180, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, TORCH_LIGHT, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    circle(p.x, p.y + bob, 15, COLORS.playerShirt);
    circle(p.x, p.y - 12 + bob, 10, COLORS.player);
    // Eyes look the way the player faces.
    circle(p.x + p.facing * 4, p.y - 13 + bob, 2, '#222');
    circle(p.x + p.facing * 4, p.y - 9 + bob, 1.5, '#222');
    // Tool in hand.
    if (p.hasAxe) {
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + p.facing * 12, p.y + 4 + bob);
      ctx.lineTo(p.x + p.facing * 20, p.y - 10 + bob);
      ctx.stroke();
      ctx.fillStyle = '#9aa0a8';
      ctx.fillRect(p.x + p.facing * 18 - 4, p.y - 16 + bob, 8, 8);
    } else if (p.hasSpear) {
      ctx.strokeStyle = '#6b4a2f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x + p.facing * 10, p.y + 10 + bob);
      ctx.lineTo(p.x + p.facing * 22, p.y - 14 + bob);
      ctx.stroke();
    }
    if (p.hasTorch) {
      circle(p.x - p.facing * 16, p.y - 4 + bob, 4, COLORS.fire);
      circle(p.x - p.facing * 16, p.y - 4 + bob, 2, COLORS.fireCore);
    }
  }

  function drawGatherRing(state) {
    const g = state.gather;
    if (g.resourceId < 0) return;
    const r = state.resources.find((x) => x.id === g.resourceId);
    if (!r) return;
    ctx.strokeStyle = COLORS.fireCore;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g.progress);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 26, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawPlacementGhost(state) {
    if (state.placing < 0) return;
    const recipe = RECIPES[state.placing];
    const p = state.player;
    const gx = p.x + p.facing * 70;
    const gy = p.y - 10;
    ctx.globalAlpha = 0.55;
    ctx.strokeStyle = '#fff';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    text(`Placing ${recipe.name} — click a spot`, gx, gy - 34, 13, COLORS.text, 'center', 'bold');
  }

  function drawLighting(state) {
    const phase = phaseOfClock(state);
    let alpha = 0;
    if (phase === PHASE_NIGHT) alpha = 0.72;
    else if (phase === PHASE_DUSK) alpha = 0.30;
    else if (phase === PHASE_DAWN) alpha = 0.10;
    if (alpha <= 0) return;
    lctx.clearRect(0, 0, FIELD.width, FIELD.height);
    lctx.fillStyle = `rgba(8, 10, 26, ${alpha})`;
    lctx.fillRect(0, 0, FIELD.width, FIELD.height);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const g = lctx.createRadialGradient(x, y, 10, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, Math.PI * 2);
      lctx.fill();
    };
    const p = state.player;
    hole(p.x, p.y, state.player.hasTorch ? TORCH_LIGHT + 40 : 110);
    for (const s of state.structures) {
      if (s.kind === 'campfire') hole(s.x, s.y, (s.big ? BIG_CAMPFIRE_LIGHT : CAMPFIRE_LIGHT) + 30);
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
  }

  function phaseOfClock(state) {
    const c = state.clock;
    if (c < 10) return PHASE_DAWN;
    if (c < 55) return PHASE_DAY;
    if (c < 65) return PHASE_DUSK;
    return PHASE_NIGHT;
  }

  function phaseLabel(state) {
    const phase = phaseOfClock(state);
    if (phase === PHASE_DAWN) return '🌅 Dawn';
    if (phase === PHASE_DAY) return '☀️ Day';
    if (phase === PHASE_DUSK) return '🌇 Dusk';
    return '🌙 Night';
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
    text(label, x + w / 2, y + h - 4, 11, '#fff', 'center', 'bold');
  }

  function drawHUD(state, best) {
    ctx.fillStyle = COLORS.hud;
    ctx.fillRect(0, 0, FIELD.width, HUD_H);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.beginPath();
    ctx.moveTo(0, HUD_H + 0.5);
    ctx.lineTo(FIELD.width, HUD_H + 0.5);
    ctx.stroke();
    // Day + phase + progress arc.
    text(`Day ${state.day} / ${7}`, 16, 26, 20, COLORS.text, 'left', 'bold');
    text(phaseLabel(state), 16, 48, 14, COLORS.textDim);
    const frac = state.clock / 90;
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(150, 32, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = COLORS.fireCore;
    ctx.beginPath();
    ctx.arc(150, 32, 18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.stroke();
    // Health + hunger.
    bar(190, 12, BAR_W, 16, state.player.health / 100, COLORS.health, `♥ ${Math.ceil(state.player.health)}`);
    bar(190, 34, BAR_W, 16, state.player.hunger / 100, COLORS.hunger, `🍖 ${Math.ceil(state.player.hunger)}`);
    // Inventory slots.
    for (const r of inventoryRects()) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = COLORS.hudBorder;
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
      text(INV_GLYPH[r.kind], r.x + r.w / 2, r.y + 22, 18, '#fff', 'center');
      text(String(state.inv[r.kind]), r.x + r.w / 2, r.y + 40, 13, COLORS.text, 'center', 'bold');
    }
    // Quest tracker.
    const current = state.quests.find((q) => !q.done) ?? state.quests[state.quests.length - 1];
    text('QUEST', 700, 22, 11, COLORS.textDim, 'left', 'bold');
    text(`${current.done ? '✓ ' : ''}${current.text}  ${current.progress}/${current.target}`, 700, 42, 14, COLORS.text, 'left');
    // Feats + best.
    text(`🏅 Feats ${state.feats.length}/12`, 1060, 26, 14, COLORS.text, 'left', 'bold');
    text(`Best: ${best} night${best === 1 ? '' : 's'}`, 1060, 48, 13, COLORS.textDim, 'left');
  }

  function drawCraftBar(state) {
    ctx.fillStyle = COLORS.hud;
    ctx.fillRect(0, FIELD.height - CRAFT_H, FIELD.width, CRAFT_H);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.height - CRAFT_H + 0.5);
    ctx.lineTo(FIELD.width, FIELD.height - CRAFT_H + 0.5);
    ctx.stroke();
    text('CRAFT', 14, FIELD.height - 26, 12, COLORS.textDim, 'left', 'bold');
    for (const r of craftBarRects()) {
      const recipe = RECIPES[r.index];
      const afford = Object.entries(recipe.cost).every(([k, v]) => state.inv[k] >= v);
      const placing = state.placing === r.index;
      ctx.fillStyle = placing ? 'rgba(255, 210, 62, 0.35)' : afford ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = placing ? COLORS.fireCore : COLORS.hudBorder;
      ctx.lineWidth = placing ? 2 : 1;
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w, r.h);
      ctx.lineWidth = 1;
      text(`${recipe.key} · ${recipe.name}`, r.x + 8, r.y + 18, 13, afford ? COLORS.text : COLORS.textDim, 'left', 'bold');
      text(costText(recipe), r.x + 8, r.y + 36, 11, afford ? COLORS.textDim : 'rgba(201,191,168,0.55)', 'left');
    }
  }

  function drawCraftPanel(state) {
    if (!state.craftOpen) return;
    const panelW = 520;
    const panelH = 460;
    // Left of centre, so the camp on the right stays visible behind the panel.
    const x = 60;
    const y = 90;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.94)';
    ctx.fillRect(x, y, panelW, panelH);
    ctx.strokeStyle = COLORS.fireCore;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, panelW - 2, panelH - 2);
    ctx.lineWidth = 1;
    text('🔨 CRAFTING  —  press C to close', x + 20, y + 32, 18, COLORS.text, 'left', 'bold');
    let cy = y + 62;
    for (let i = 0; i < RECIPES.length; i += 1) {
      const recipe = RECIPES[i];
      const afford = Object.entries(recipe.cost).every(([k, v]) => state.inv[k] >= v);
      text(`${recipe.key}. ${recipe.name}`, x + 20, cy, 15, afford ? COLORS.text : COLORS.textDim, 'left', 'bold');
      text(costText(recipe), x + 200, cy, 13, afford ? COLORS.fireCore : COLORS.textDim, 'left');
      text(recipe.desc, x + 20, cy + 18, 12, COLORS.textDim, 'left');
      cy += 36;
    }
    cy += 6;
    text('UPGRADES', x + 20, cy, 13, COLORS.fireCore, 'left', 'bold');
    cy += 22;
    for (const up of UPGRADES) {
      const afford = Object.entries(up.cost).every(([k, v]) => state.inv[k] >= v);
      text(`${up.key}. ${up.name}`, x + 20, cy, 15, afford ? COLORS.text : COLORS.textDim, 'left', 'bold');
      text(costText(up), x + 220, cy, 13, afford ? COLORS.fireCore : COLORS.textDim, 'left');
      text(up.desc, x + 20, cy + 18, 12, COLORS.textDim, 'left');
      cy += 36;
    }
    text('E to gather / attack  ·  Q eat berry  ·  R eat roast meal', x + 20, y + panelH - 16, 12, COLORS.textDim, 'left');
  }

  function panel(title, lines, accent) {
    const w = 560;
    const h = 120 + lines.length * 26;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.88)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.lineWidth = 1;
    text(title, FIELD.width / 2, y + 52, 40, accent, 'center', 'bold');
    let ly = y + 88;
    for (const line of lines) {
      text(line, FIELD.width / 2, ly, 16, COLORS.text, 'center');
      ly += 26;
    }
    return { x, y, w, h };
  }

  function drawToast(state) {
    if (state.messageTime <= 0 || !state.message) return;
    const w = ctx.measureText(state.message).width + 32;
    ctx.font = `bold 15px ${FONT}`;
    const mw = ctx.measureText(state.message).width + 32;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.85)';
    ctx.fillRect((FIELD.width - mw) / 2, HUD_H + 10, mw, 30);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.strokeRect((FIELD.width - mw) / 2 + 0.5, HUD_H + 10.5, mw, 30);
    text(state.message, FIELD.width / 2, HUD_H + 30, 15, COLORS.text, 'center', 'bold');
    void w;
  }

  function drawWorld(state) {
    drawTerrain(state);
    for (const s of state.structures) {
      if (s.kind === 'shelter') {
        ctx.fillStyle = 'rgba(255, 210, 62, 0.10)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, SHELTER_RADIUS, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const r of state.resources) drawResource(r);
    for (const s of state.structures) drawStructure(s);
    for (const w of state.wolves) drawWolf(w, state.time);
    drawPlayer(state);
    drawGatherRing(state);
    drawPlacementGhost(state);
    drawLighting(state);
  }

  function draw(state, screen, best) {
    fit();
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    if (screen === SCREEN_TITLE) {
      drawWorld(state);
      ctx.fillStyle = 'rgba(8, 10, 26, 0.45)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel('EMBERFALL', [
        'Survive 7 nights on Ashen Isle',
        '5 resources to gather · 7 things to craft · 3 upgrades',
        '8 quests · 12 feats · wolves at night',
        '',
        'WASD / arrows — move    E or click — gather / attack',
        '1–7 craft    C crafting panel    Q eat berry    R eat roast',
        'P pause    Space — start',
        '',
        best > 0 ? `Best run: ${best} night${best === 1 ? '' : 's'} survived` : 'Your first night awaits. Keep the fire burning.',
      ], COLORS.fireCore);
      return;
    }
    drawWorld(state);
    drawHUD(state, best);
    drawCraftBar(state);
    drawCraftPanel(state);
    drawToast(state);
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 10, 26, 0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel('PAUSED', ['Take a breath. The wolves wait.', '', 'P or Esc — resume'], COLORS.text);
    } else if (screen === SCREEN_OVER) {
      ctx.fillStyle = 'rgba(8, 10, 26, 0.60)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel('THE ISLE CLAIMS YOU', [
        `You survived ${state.nightsSurvived} night${state.nightsSurvived === 1 ? '' : 's'} on Ashen Isle.`,
        `Gathered ${state.stats.wood} wood · ${state.stats.stone} stone · ${state.stats.berry} berries`,
        `Wolves defeated: ${state.stats.wolves} · Structures built: ${state.stats.built}`,
        `Feats unlocked: ${state.feats.length} / 12`,
        '',
        'Space or click — try again',
      ], '#d43d3d');
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = 'rgba(8, 10, 26, 0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel('☀️ YOU SURVIVED!', [
        'Seven nights on Ashen Isle — and dawn breaks on day 8.',
        `Gathered ${state.stats.wood} wood · ${state.stats.stone} stone · ${state.stats.berry} berries`,
        `Wolves defeated: ${state.stats.wolves} · Structures built: ${state.stats.built}`,
        `Feats unlocked: ${state.feats.length} / 12`,
        '',
        'Space or click — play again',
      ], COLORS.fireCore);
    }
  }

  return { draw, fit };
}
