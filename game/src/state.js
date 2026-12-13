// Duskline core logic: the day, the cast, the bite and the fight.
// Pure state + step functions (no DOM), so a headless bot can play whole
// days in tests. Rendering reads this state; audio listens to game.events.

import { Rng } from './rng.js';
import { DAY_SECONDS, COIN_TARGET, SPECIES, SHOP, GEAR, phaseAt, zoneOf } from './data.js';

const RARITY_WEIGHT = { junk: 0.35, common: 1, uncommon: 0.55, rare: 0.16, legendary: 0.045 };

export function createGame(seed = 1) {
  return {
    rng: new Rng(seed),
    seed,
    state: 'title', // title aim charge castfly wait bite reel catchcard shop log dayend
    overlayReturn: 'aim',
    showHelp: false,
    time: 0, // seconds into the day
    dayOver: false,
    coins: 20,
    earned: 0,
    casts: 0,
    caught: 0,
    lost: 0,
    gear: { rod: 0, line: 0, bait: 0, lantern: 0 },
    log: {}, // speciesId -> {count, bestKg, totalKg}
    power: 0,
    powerDir: 1,
    castDist: 0,
    flyT: 0,
    bobberDip: 0,
    waitT: 0,
    biteIn: 0,
    nibbleIn: 0,
    hookT: 0,
    fish: null, // the one on the line
    lastCatch: null,
    cardT: 0,
    message: '',
    messageT: 0,
    events: [],
    shopIndex: 0,
  };
}

export function gearOf(game) {
  return {
    rod: GEAR.rod[game.gear.rod],
    line: GEAR.line[game.gear.line],
    bait: GEAR.bait[game.gear.bait],
    lantern: GEAR.lantern[game.gear.lantern],
  };
}

export function dayFrac(game) {
  return Math.min(1, game.time / DAY_SECONDS);
}

function say(game, text, seconds = 2.4) {
  game.message = text;
  game.messageT = seconds;
}

function emit(game, type, data = {}) {
  game.events.push({ type, ...data });
}

export function startDay(game) {
  const seed = game.seed;
  Object.assign(game, createGame(seed));
  game.state = 'aim';
  say(game, 'Dawn on Ember Bay. Earn ' + COIN_TARGET + ' coins before the lanterns go out.', 4);
  emit(game, 'start');
}

// ---- input actions -------------------------------------------------------

export function press(game) {
  switch (game.state) {
    case 'title':
      startDay(game);
      break;
    case 'aim':
      game.state = 'charge';
      game.power = 0;
      game.powerDir = 1;
      break;
    case 'wait':
      // Striking at shadows: usually just scares the fish off.
      if (game.rng.chance(0.6)) {
        game.biteIn += game.rng.range(2.5, 5);
        say(game, 'Too soon — you scared it off.');
        emit(game, 'scare');
      }
      break;
    case 'bite':
      hookFish(game);
      break;
    case 'catchcard':
      dismissCard(game);
      break;
    case 'dayend':
      startDay(game);
      break;
    default:
      break;
  }
}

export function release(game) {
  if (game.state === 'charge') throwCast(game);
}

export function openShop(game) {
  if (['aim', 'wait'].includes(game.state)) {
    game.overlayReturn = game.state;
    game.state = 'shop';
    emit(game, 'open');
  } else if (game.state === 'shop') {
    game.state = game.overlayReturn;
  }
}

export function openLog(game) {
  if (['aim', 'wait', 'shop'].includes(game.state)) {
    if (game.state !== 'shop') game.overlayReturn = game.state;
    game.state = 'log';
    emit(game, 'open');
  } else if (game.state === 'log') {
    game.state = game.overlayReturn;
  }
}

export function buySelected(game) {
  if (game.state !== 'shop') return;
  const item = SHOP[game.shopIndex];
  const tier = game.gear[item.id];
  if (tier >= item.tiers.length - 1) {
    say(game, 'Already the best ' + item.name.toLowerCase() + ' on the pier.');
    emit(game, 'deny');
    return;
  }
  const next = item.tiers[tier + 1];
  if (game.coins < next.price) {
    say(game, 'Not enough coins for the ' + next.name + '.');
    emit(game, 'deny');
    return;
  }
  game.coins -= next.price;
  game.gear[item.id] = tier + 1;
  say(game, next.name + ' equipped. ' + next.note, 3.2);
  emit(game, 'buy', { item: item.id });
}

// ---- the cast ------------------------------------------------------------

function throwCast(game) {
  const gear = gearOf(game);
  const reach = 9 + (game.power / 100) * (gear.rod.castMax - 9);
  game.castDist = Math.round((reach + game.rng.range(-1.2, 1.2)) * 10) / 10;
  game.casts++;
  game.state = 'castfly';
  game.flyT = 0;
  emit(game, 'cast', { power: game.power });
}

function landCast(game) {
  game.state = 'wait';
  const gear = gearOf(game);
  const phase = phaseAt(dayFrac(game)).id;
  let speed = gear.bait.biteSpeed;
  if (phase === 'night') speed *= gear.lantern.nightBite;
  game.biteIn = game.rng.range(4.2, 10.5) / speed;
  game.nibbleIn = game.rng.range(1.2, 3);
  emit(game, 'plop', { dist: game.castDist });
}

function chooseSpecies(game) {
  const gear = gearOf(game);
  const zone = zoneOf(game.castDist);
  const phaseIdx = { dawn: 0, day: 1, dusk: 2, night: 3 }[phaseAt(dayFrac(game)).id];
  const entries = SPECIES.map((sp) => {
    let w = sp.zones[zone] * sp.phases[phaseIdx] * RARITY_WEIGHT[sp.rarity];
    if (sp.rarity === 'rare' || sp.rarity === 'legendary') w *= gear.bait.rareBoost;
    if (sp.pattern === 'glow' && phaseIdx === 3) w *= gear.lantern.glowBoost;
    return { sp, weight: Math.max(0.001, w) };
  });
  return game.rng.weighted(entries).sp;
}

function startBite(game) {
  const sp = chooseSpecies(game);
  const kg = sp.kg[0] + game.rng.bell() * (sp.kg[1] - sp.kg[0]);
  game.fish = {
    sp,
    kg,
    distance: game.castDist,
    tension: 18,
    energy: sp.stamina * (13 + kg * 3.2),
    mode: 'cruise',
    modeT: 0.8,
    snapMeter: 0,
    slackMeter: 0,
    pull: 0,
    fightT: 0,
  };
  game.state = 'bite';
  game.hookT = gearOf(game).rod.hookWindow;
  game.bobberDip = 1;
  emit(game, 'bite', { rarity: sp.rarity });
}

function hookFish(game) {
  game.state = 'reel';
  say(game, 'Hooked! Hold to reel, ease off on the surges.', 2.2);
  emit(game, 'hook', { rarity: game.fish.sp.rarity });
}

function loseFish(game, why) {
  game.lost++;
  game.fish = null;
  game.state = 'aim';
  if (why === 'snap') {
    say(game, 'The line snapped! Ease off when the needle hits red.', 3);
    emit(game, 'snap');
  } else if (why === 'escape') {
    say(game, 'It shook free on the slack line.', 3);
    emit(game, 'escape');
  } else {
    say(game, 'It spat the hook and was gone.', 2.6);
    emit(game, 'miss');
  }
  maybeEndDay(game);
}

function landFish(game) {
  const f = game.fish;
  const value = Math.max(1, Math.round(f.kg * f.sp.valuePerKg * game.rng.range(0.9, 1.2)));
  game.coins += value;
  game.earned += value;
  game.caught++;
  const entry = game.log[f.sp.id] ?? { count: 0, bestKg: 0, totalKg: 0 };
  entry.count++;
  entry.totalKg += f.kg;
  const isRecord = f.kg > entry.bestKg;
  entry.bestKg = Math.max(entry.bestKg, f.kg);
  game.log[f.sp.id] = entry;
  game.lastCatch = { sp: f.sp, kg: f.kg, value, isRecord, firstOfKind: entry.count === 1 };
  game.fish = null;
  game.state = 'catchcard';
  game.cardT = 3.2;
  emit(game, 'catch', { rarity: f.sp.rarity, value });
}

function dismissCard(game) {
  game.state = 'aim';
  maybeEndDay(game);
}

function maybeEndDay(game) {
  if (game.dayOver && ['aim'].includes(game.state)) {
    game.state = 'dayend';
    emit(game, 'dayend');
  }
}

export function dayGrade(game) {
  const ratio = game.earned / COIN_TARGET;
  if (ratio >= 1.6) return 'S';
  if (ratio >= 1) return 'A';
  if (ratio >= 0.65) return 'B';
  if (ratio >= 0.4) return 'C';
  return 'D';
}

export function speciesSeen(game) {
  return Object.keys(game.log).filter((id) => id !== 'boot').length;
}

// ---- the fight -----------------------------------------------------------

function stepFight(game, dt, held) {
  const f = game.fish;
  const gear = gearOf(game);
  f.fightT += dt;

  // Behaviour cycle: runs, cruises and rests, shorter runs as it tires.
  f.modeT -= dt;
  if (f.modeT <= 0) {
    const tired = f.energy < 6;
    const roll = game.rng.float();
    if (f.mode === 'run' || roll < 0.34) {
      f.mode = game.rng.chance(0.55) ? 'rest' : 'cruise';
      f.modeT = game.rng.range(0.9, 2.0) * (tired ? 1.5 : 1);
    } else {
      f.mode = 'run';
      f.modeT = game.rng.range(0.7, 1.6) * f.sp.surge * (tired ? 0.55 : 1);
      f.tension = Math.min(100, f.tension + 5 * f.sp.strength);
      emit(game, 'surge');
    }
  }

  const kgNorm = (f.kg - f.sp.kg[0]) / Math.max(0.01, f.sp.kg[1] - f.sp.kg[0]);
  if (f.fightT > 32) f.energy = 0; // no fish runs forever
  const tiredFactor = f.energy < 6 ? 0.5 + 0.5 * Math.max(0, f.energy / 6) : 1;
  const modeFactor = f.mode === 'run' ? 1 : f.mode === 'cruise' ? 0.45 : 0.12;
  f.pull = f.sp.strength * modeFactor * (0.75 + kgNorm * 0.6) * tiredFactor;
  f.energy = Math.max(0, f.energy - dt * (held ? 1.7 : 0.75) * (f.mode === 'run' ? 1.9 : 1) * (f.tension > 70 ? 1.5 : 1));

  if (held) {
    f.distance -= gear.rod.reelSpeed * (1 - Math.min(0.75, f.pull * 0.38)) * dt;
    f.tension += (16 + f.pull * 44) * gear.line.tensionFactor * dt;
  } else {
    f.tension -= 46 * dt;
    const gain = f.mode === 'run' ? f.pull * 4.2 : 0.35;
    f.distance = Math.min(game.castDist + 7, f.distance + gain * dt);
  }
  f.tension = Math.max(0, Math.min(100, f.tension));

  if (f.tension > 90) f.snapMeter += dt / 0.34;
  else f.snapMeter = Math.max(0, f.snapMeter - dt * 0.9);
  if (f.tension < 5 && f.mode === 'run') f.slackMeter += dt / 1.7;
  else f.slackMeter = Math.max(0, f.slackMeter - dt * 1.2);

  if (f.snapMeter >= 1) return loseFish(game, 'snap');
  if (f.slackMeter >= 1) return loseFish(game, 'escape');
  if (f.distance <= 1.5) return landFish(game);
}

// ---- main step -----------------------------------------------------------

const TIMED_STATES = ['aim', 'charge', 'castfly', 'wait', 'bite', 'reel', 'catchcard'];

export function step(game, dt, held) {
  if (game.messageT > 0) game.messageT -= dt;
  if (TIMED_STATES.includes(game.state) && !game.dayOver) {
    game.time += dt;
    if (game.time >= DAY_SECONDS) {
      game.time = DAY_SECONDS;
      game.dayOver = true;
      say(game, 'The lanterns are going out — land this one!', 3);
      emit(game, 'duskbell');
      if (['aim', 'charge', 'wait', 'castfly'].includes(game.state)) {
        game.state = 'dayend';
        emit(game, 'dayend');
      }
    }
  }

  switch (game.state) {
    case 'charge': {
      game.power += game.powerDir * dt * 95;
      if (game.power >= 100) { game.power = 100; game.powerDir = -1; }
      if (game.power <= 0) { game.power = 0; game.powerDir = 1; }
      break;
    }
    case 'castfly': {
      game.flyT += dt / (0.55 + game.castDist / 55);
      if (game.flyT >= 1) landCast(game);
      break;
    }
    case 'wait': {
      game.bobberDip = Math.max(0, game.bobberDip - dt * 3);
      game.biteIn -= dt;
      game.nibbleIn -= dt;
      if (game.nibbleIn <= 0 && game.biteIn > 0.7) {
        game.nibbleIn = game.rng.range(1.4, 3.4);
        game.bobberDip = 0.45;
        emit(game, 'nibble');
      }
      if (game.biteIn <= 0) startBite(game);
      break;
    }
    case 'bite': {
      game.hookT -= dt;
      game.bobberDip = 1;
      if (game.hookT <= 0) loseFish(game, 'miss');
      break;
    }
    case 'reel':
      stepFight(game, dt, held);
      break;
    case 'catchcard': {
      game.cardT -= dt;
      if (game.cardT <= 0) dismissCard(game);
      break;
    }
    default:
      break;
  }
}
