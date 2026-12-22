// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, countdown + race, paused, results.
//
// ?seed=N fixes the race (item rolls, rival skill). ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createWorld, EVENT_BOOST, EVENT_COUNT, EVENT_FINISH, EVENT_LAP, EVENT_PICKUP, EVENT_SHELL_HIT, PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE } from './world.js';
import { ACTION_CONFIRM, ACTION_ITEM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = createTrack(random);
const world = createWorld(random, track);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, track);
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
  let lastCount = 4;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    lastCount = 4;
    screen = SCREEN_PLAY;
    announce('Race starting. Three laps, eight karts.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.engineOff();
    audio.finish();
    const p = world.state.player;
    if (p.finishTime > 0 && (best === 0 || p.finishTime < best)) {
      best = p.finishTime;
      saveBest(best);
    }
    announce(`Finished ${p.place === 1 ? 'first' : `in place ${p.place}`}. Time ${p.finishTime.toFixed(2)} seconds.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function react(events) {
    if (events & EVENT_COUNT) audio.count(true);
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_SHELL_HIT) audio.shell();
    if (events & EVENT_LAP) audio.lap();
    if (events & EVENT_FINISH) endRace();
  }

  function step(useItem) {
    const phase = world.state.phase;
    if (phase === PHASE_COUNTDOWN) {
      const n = Math.ceil(world.state.countdown);
      if (n !== lastCount && n > 0) {
        lastCount = n;
        audio.count(false);
      }
      const events = world.step(STEP, input.drive(), false);
      react(events);
      return;
    }
    if (phase !== PHASE_RACE) return;
    const events = world.step(STEP, input.drive(), useItem);
    audio.engine(world.state.player.speed, world.state.player.topSpeed);
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY && world.state.phase !== PHASE_DONE) {
        step(!!(actions & ACTION_ITEM));
        accumulator -= STEP;
      }
      if (world.state.phase === PHASE_DONE) accumulator = 0;
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, track);
  }

  // Leaving the tab pauses a running race rather than letting karts race unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    }
  });

  announce('Turbo Kart GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
