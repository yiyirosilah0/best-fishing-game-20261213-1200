// Duskline boot: canvas, input, the frame loop, and posed scenes for
// screenshots (?shot=cast|reel|catch|shop&seed=7).

import { createGame, press, release, openShop, openLog, buySelected, startDay, step } from './state.js';
import { Renderer, W, H } from './render.js';
import { Sound } from './audio.js';
import { DAY_SECONDS, SPECIES } from './data.js';

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 20261214) || 20261214;
const shot = params.get('shot');

const game = createGame(seed);
const renderer = new Renderer(canvas);
const sound = new Sound();
window.__game = game;

let held = false;
let lastPhase = 'dawn';

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = Math.floor(W * scale) + 'px';
  canvas.style.height = Math.floor(H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function primaryDown() {
  sound.ensure();
  if (held) return;
  held = true;
  press(game);
}
function primaryUp() {
  held = false;
  release(game);
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const key = e.key.toLowerCase();
  if (key === ' ' || key === 'enter') {
    e.preventDefault();
    if (game.state === 'shop' && key === 'enter') {
      sound.ensure();
      buySelected(game);
    } else {
      primaryDown();
    }
  } else if (key === 'b') {
    sound.ensure();
    openShop(game);
  } else if (key === 'l') {
    sound.ensure();
    openLog(game);
  } else if (key === 'h') {
    game.showHelp = !game.showHelp;
  } else if (key === 'm') {
    sound.ensure();
    sound.toggleMute();
  } else if (key === 'r') {
    if (game.state !== 'title') startDay(game);
  } else if (key === 'escape') {
    if (game.showHelp) game.showHelp = false;
    else if (game.state === 'shop') openShop(game);
    else if (game.state === 'log') openLog(game);
  } else if (key === 'arrowdown' || key === 's') {
    if (game.state === 'shop') game.shopIndex = (game.shopIndex + 1) % 4;
  } else if (key === 'arrowup' || key === 'w') {
    if (game.state === 'shop') game.shopIndex = (game.shopIndex + 3) % 4;
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === ' ') primaryUp();
});
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (game.state === 'shop') {
    // Click a shop row to select it; click again (or Enter) to buy.
    const rect = canvas.getBoundingClientRect();
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const row = Math.floor((y - 188) / 98);
    if (row >= 0 && row < 4) {
      if (row === game.shopIndex) buySelected(game);
      else game.shopIndex = row;
    }
    sound.ensure();
    return;
  }
  primaryDown();
});
window.addEventListener('pointerup', primaryUp);

// ---- posed screenshot scenes ---------------------------------------------

function poseShot(name) {
  startDay(game);
  game.events.length = 0;
  game.message = '';
  game.messageT = 0;
  const logSome = (entries) => {
    for (const [id, count, bestKg] of entries) {
      game.log[id] = { count, bestKg, totalKg: bestKg * count * 0.7 };
    }
  };
  if (name === 'cast') {
    game.time = DAY_SECONDS * 0.79;
    game.coins = 186;
    game.earned = 214;
    game.caught = 7;
    game.casts = 9;
    game.gear = { rod: 1, line: 1, bait: 1, lantern: 0 };
    logSome([['minnow', 2, 0.31], ['perch', 2, 1.02], ['bream', 1, 1.44], ['pike', 1, 2.6], ['darter', 1, 0.62]]);
    game.state = 'wait';
    game.castDist = 33;
    game.bobberDip = 0.35;
    game.message = 'Something is nosing the bait in the deep…';
    game.messageT = 99;
  } else if (name === 'reel') {
    game.time = DAY_SECONDS * 0.85;
    game.coins = 264;
    game.earned = 318;
    game.caught = 9;
    game.casts = 12;
    game.gear = { rod: 1, line: 1, bait: 2, lantern: 1 };
    logSome([['minnow', 2, 0.31], ['perch', 3, 1.18], ['pike', 2, 3.1], ['catfish', 1, 4.7], ['darter', 1, 0.62]]);
    const sp = SPECIES.find((s) => s.id === 'mackerel');
    game.state = 'reel';
    game.castDist = 44;
    game.fish = {
      sp, kg: 4.1, distance: 12.5, tension: 76, energy: 30,
      mode: 'run', modeT: 1, snapMeter: 0, slackMeter: 0, pull: 1.5, fightT: 9,
    };
    game.message = 'Storm Mackerel — ease off on the surge!';
    game.messageT = 99;
  } else if (name === 'catch') {
    game.time = DAY_SECONDS * 0.93;
    game.coins = 842;
    game.earned = 896;
    game.caught = 11;
    game.casts = 14;
    game.gear = { rod: 2, line: 2, bait: 2, lantern: 1 };
    logSome([['minnow', 2, 0.31], ['perch', 3, 1.18], ['pike', 2, 3.1], ['catfish', 1, 4.7], ['eel', 1, 3.2], ['jelly', 1, 1.6], ['koi', 1, 4.8]]);
    const sp = SPECIES.find((s) => s.id === 'koi');
    game.state = 'catchcard';
    game.cardT = 99;
    game.lastCatch = { sp, kg: 4.8, value: 624, isRecord: true, firstOfKind: true };
  } else if (name === 'shop') {
    game.time = DAY_SECONDS * 0.46;
    game.coins = 268;
    game.earned = 302;
    game.caught = 6;
    game.casts = 8;
    game.gear = { rod: 1, line: 1, bait: 1, lantern: 0 };
    logSome([['minnow', 2, 0.31], ['perch', 2, 1.02], ['bream', 1, 1.44], ['pike', 1, 2.6]]);
    game.state = 'shop';
    game.overlayReturn = 'aim';
    game.shopIndex = 3;
  }
  game.events.length = 0;
}

if (shot) poseShot(shot);

// ---- frame loop ------------------------------------------------------------

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!shot) {
    step(game, dt, held);
    for (const ev of game.events.splice(0)) {
      sound.handle(ev);
      renderer.onEvent(game, ev);
    }
    if (game.state === 'reel' && game.fish) sound.fightTick(dt, held, game.fish.tension);
    const frac = game.time / DAY_SECONDS;
    const phaseId = frac < 0.18 ? 'dawn' : frac < 0.68 ? 'day' : frac < 0.88 ? 'dusk' : 'night';
    if (phaseId !== lastPhase) lastPhase = phaseId;
    sound.ambienceTick(dt, phaseId);
  }
  renderer.draw(game, shot ? 0.016 : dt, nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
