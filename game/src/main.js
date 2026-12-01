// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and victory.
//
// ?seed=N fixes the island. ?shot=start|day|night|craft (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__emberfall exposes the live
// world for the local play-test probe (debug only).

import { BEST_KEY, STEP, NIGHTS_TO_WIN } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_GATHER, EVENT_CRAFT, EVENT_HIT, EVENT_NIGHT,
  EVENT_OVER, EVENT_WIN, EVENT_BUILD, EVENT_WOLF_DOWN,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { sounds } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

// The play-test probe: the world and its state, live.
window.__emberfall = { world, get state() { return world.state; } };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive 7 nights on Ashen Isle.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.nightsSurvived > best) {
      best = world.state.nightsSurvived;
      saveBest(best);
    }
    announce(`Game over. You survived ${world.state.nightsSurvived} nights. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    if (NIGHTS_TO_WIN > best) {
      best = NIGHTS_TO_WIN;
      saveBest(best);
    }
    announce('You survived all 7 nights. Victory!');
  }

  function playSounds(events) {
    if (events & EVENT_GATHER) sounds.pickup();
    if (events & EVENT_CRAFT) sounds.craft();
    if (events & EVENT_BUILD) sounds.build();
    if (events & EVENT_HIT) sounds.hurt();
    if (events & EVENT_NIGHT) { sounds.bell(); sounds.growl(); }
    if (events & EVENT_WOLF_DOWN) sounds.chop();
    if (events & EVENT_WIN) sounds.fanfare();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, interact: false });
      return;
    }
    const stepInput = input.takeStepInput();
    // Clicks on the HUD do UI work, not world work.
    if (stepInput.click) {
      const { x, y } = stepInput.click;
      const button = input.craftButtonAt(x, y);
      if (button >= 0) {
        world.craft(button);
      } else {
        const slot = input.inventoryAt(x, y);
        if (slot === 'berry') world.eat('berry');
        else if (slot === 'roast') world.eat('roast');
        else if (world.state.placing >= 0) {
          stepInput.placeX = x;
          stepInput.placeY = y;
        }
      }
      // A click on a title/over/win screen starts a new game.
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
    }
    if (stepInput.toggleCraft) world.state.craftOpen = !world.state.craftOpen;
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, stepInput);
    playSounds(events);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_WIN) winGame();
    else if (events & EVENT_HIT) announce(`Bitten. Health ${Math.ceil(world.state.player.health)}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('EMBERFALL. Press Space or click to start. Survive 7 nights.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
