// Keyboard and mouse input for EMBERFALL, turned into the flags the world
// step consumes. One-shot actions (craft keys, pause, confirm) are queued
// and handed out once, so holding a key never crafts twice.

import { FIELD } from './config.js';
import { craftBarRects, inventoryRects } from './render.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const CRAFT_KEYS = ['1', '2', '3', '4', '5', '6', '7'];
const UPGRADE_KEYS = ['8', '9'];

export function createInput(canvas) {
  const keys = new Set();
  const actions = { value: 0 };
  let craft = -1;
  let upgrade = -1;
  let eat = null;
  let toggleCraft = false;
  let mouse = { x: 0, y: 0, down: false, clicked: false, clickedX: 0, clickedY: 0 };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const k = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
    keys.add(k);
    if (k === ' ' || k === 'enter') actions.value |= ACTION_CONFIRM;
    if (k === 'p' || k === 'escape') actions.value |= ACTION_PAUSE;
    const ci = CRAFT_KEYS.indexOf(event.key);
    if (ci >= 0) craft = ci;
    const ui = UPGRADE_KEYS.indexOf(event.key);
    if (ui >= 0) upgrade = ui;
    if (k === 'c') toggleCraft = true;
    if (k === 'q') eat = 'berry';
    if (k === 'r') eat = 'roast';
  }

  function onKeyUp(event) {
    keys.delete(event.key.toLowerCase());
  }

  function onMouseDown(event) {
    const p = toLogical(event);
    mouse = { x: p.x, y: p.y, down: true, clicked: true, clickedX: p.x, clickedY: p.y };
  }

  function onMouseUp() {
    mouse.down = false;
  }

  function onMouseMove(event) {
    const p = toLogical(event);
    mouse.x = p.x;
    mouse.y = p.y;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mousemove', onMouseMove);

  function direction() {
    let mx = 0;
    let my = 0;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) my -= 1;
    if (keys.has('s') || keys.has('arrowdown')) my += 1;
    return { mx, my };
  }

  function takeActions() {
    const value = actions.value;
    actions.value = 0;
    return value;
  }

  /** The one-shot step input for this frame, plus click targets for main.js. */
  function takeStepInput() {
    const { mx, my } = direction();
    const out = {
      mx, my,
      interact: keys.has('e') || mouse.down,
      craft, upgrade, eat,
      toggleCraft,
      click: mouse.clicked ? { x: mouse.clickedX, y: mouse.clickedY } : null,
      mouse: { x: mouse.x, y: mouse.y },
    };
    craft = -1;
    upgrade = -1;
    eat = null;
    toggleCraft = false;
    mouse.clicked = false;
    return out;
  }

  /** Which craft button (if any) a logical point hits, or -1. */
  function craftButtonAt(x, y) {
    for (const r of craftBarRects()) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.index;
    }
    return -1;
  }

  /** Which inventory slot (if any) a logical point hits, or null. */
  function inventoryAt(x, y) {
    for (const r of inventoryRects()) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r.kind;
    }
    return null;
  }

  return { takeActions, takeStepInput, craftButtonAt, inventoryAt, direction };
}
