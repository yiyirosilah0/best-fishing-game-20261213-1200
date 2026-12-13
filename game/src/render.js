// Duskline rendering: a procedural canvas painting of Ember Bay that runs
// dawn to night — sky, water, pier, fisher, fish — plus HUD and panels.
// No images; every shape is drawn here.

import { COIN_TARGET, DAY_SECONDS, RARITY, SHOP, SPECIES, ZONE_NAMES, phaseAt, zoneOf } from './data.js';
import { dayFrac, dayGrade, gearOf, speciesSeen } from './state.js';

export const W = 1280;
export const H = 720;
const HORIZON = 302;
const PIER_Y = 468;
const FISHER_X = 252;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return `rgb(${ca.map((v, i) => Math.round(v + (cb[i] - v) * t)).join(',')})`;
}

// Sky/water palettes keyed by day fraction.
const SKY_KEYS = [
  { at: 0.0, top: '#3a4a7a', mid: '#c96f4a', low: '#f2b880', water: '#2e5a6e', deep: '#1d3d4e', sun: '#ffd9a0' },
  { at: 0.16, top: '#5f9fd8', mid: '#a8d4ee', low: '#e8f4f8', water: '#2f7d9b', deep: '#1e5875', sun: '#fff3c4' },
  { at: 0.45, top: '#4a90d9', mid: '#9fd0f0', low: '#eaf7fb', water: '#2b7f9e', deep: '#1b5a78', sun: '#fff8d8' },
  { at: 0.68, top: '#5a7fc0', mid: '#e8a86b', low: '#f7cf9a', water: '#33657e', deep: '#21465c', sun: '#ffcf8a' },
  { at: 0.82, top: '#2e3468', mid: '#b5503c', low: '#f08a4b', water: '#274b63', deep: '#18334a', sun: '#ff9a52' },
  { at: 0.92, top: '#0d1533', mid: '#1d2c52', low: '#33456e', water: '#16324a', deep: '#0d2236', sun: '#e8ecf7' },
  { at: 1.0, top: '#0a1128', mid: '#182747', low: '#2a3c60', water: '#122c42', deep: '#0a1e30', sun: '#e8ecf7' },
];

function palette(frac) {
  let a = SKY_KEYS[0];
  let b = SKY_KEYS[SKY_KEYS.length - 1];
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    if (frac >= SKY_KEYS[i].at && frac <= SKY_KEYS[i + 1].at) {
      a = SKY_KEYS[i];
      b = SKY_KEYS[i + 1];
      break;
    }
  }
  const t = b.at === a.at ? 0 : (frac - a.at) / (b.at - a.at);
  const out = {};
  for (const k of ['top', 'mid', 'low', 'water', 'deep', 'sun']) out[k] = mix(a[k], b[k], t);
  return out;
}

export function bobberPos(dist) {
  return { x: 470 + dist * 12.4, y: 648 - dist * 4.35 };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.ripples = [];
    this.floaters = [];
    this.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: (i * 197) % W, y: 36 + (i * 53) % 130, s: 0.7 + (i % 3) * 0.35, v: 4 + (i % 4) * 2,
    }));
    this.stars = Array.from({ length: 130 }, (_, i) => ({
      x: (i * 379) % W, y: (i * 167) % 280, r: 0.6 + (i % 3) * 0.5, tw: i * 0.7,
    }));
    this.ambientFish = Array.from({ length: 6 }, (_, i) => ({
      x: 480 + i * 130, y: 520 + (i % 3) * 55, dir: i % 2 ? 1 : -1, v: 14 + i * 3, ph: i * 1.7,
    }));
    this.birds = [];
    this.shake = 0;
  }

  splash(x, y, n = 16, color = 'rgba(220,242,250,0.9)') {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const sp = 60 + Math.random() * 170;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.55 + Math.random() * 0.4, t: 0, color, r: 1.4 + Math.random() * 2.4,
      });
    }
    this.ripples.push({ x, y, r: 4, t: 0 });
  }

  floater(x, y, text, color = '#ffd76b') {
    this.floaters.push({ x, y, text, color, t: 0 });
  }

  onEvent(game, ev) {
    const bp = bobberPos(game.castDist || 20);
    if (ev.type === 'plop' || ev.type === 'nibble') this.ripples.push({ x: bp.x, y: bp.y, r: 3, t: 0 });
    if (ev.type === 'bite' || ev.type === 'hook') this.splash(bp.x, bp.y, 22);
    if (ev.type === 'snap' || ev.type === 'escape') {
      this.splash(bp.x, bp.y, 26);
      this.shake = 6;
    }
    if (ev.type === 'catch') {
      this.splash(430, PIER_Y + 30, 30);
      this.floater(430, PIER_Y - 120, '+' + ev.value + ' coins');
    }
  }

  draw(game, dt, now) {
    const ctx = this.ctx;
    const frac = game.state === 'title' ? 0.06 : dayFrac(game);
    const pal = palette(frac);
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake = Math.max(0, this.shake - dt * 22);
    }
    this.drawSky(game, pal, frac, now, dt);
    this.drawWater(game, pal, frac, now);
    this.drawPierAndFisher(game, pal, frac, now);
    this.drawLineAndBobber(game, now);
    this.drawFx(dt);
    ctx.restore();
    this.drawHud(game, frac);
    if (game.state === 'title') this.drawTitle(game, now);
    if (game.state === 'shop') this.drawShop(game);
    if (game.state === 'log') this.drawLog(game);
    if (game.state === 'catchcard') this.drawCatchCard(game, now);
    if (game.state === 'dayend') this.drawDayEnd(game);
    if (game.showHelp) this.drawHelp();
  }

  drawSky(game, pal, frac, now, dt) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(0.62, pal.mid);
    grad.addColorStop(1, pal.low);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, HORIZON + 30);

    const night = Math.max(0, Math.min(1, (frac - 0.84) / 0.1));
    if (night > 0) {
      for (const s of this.stars) {
        ctx.globalAlpha = night * (0.45 + 0.55 * Math.abs(Math.sin(now * 0.8 + s.tw)));
        ctx.fillStyle = '#eef2ff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Sun arc, then moon.
    const sunA = Math.PI * (0.08 + frac * 0.92);
    const sunX = 120 + frac * 1020;
    const sunY = HORIZON - Math.sin(sunA) * 235 + 26;
    if (frac < 0.9) {
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
      glow.addColorStop(0, pal.sun);
      glow.addColorStop(0.25, pal.sun + '');
      glow.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.sun;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const mx = 1010;
      const my = 92;
      ctx.fillStyle = '#e9edf7';
      ctx.beginPath();
      ctx.arc(mx, my, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.top;
      ctx.beginPath();
      ctx.arc(mx + 12, my - 6, 22, 0, Math.PI * 2);
      ctx.fill();
    }
    this.sunX = sunX;

    // Clouds.
    ctx.fillStyle = frac > 0.85 ? 'rgba(40,52,86,0.85)' : 'rgba(255,252,248,0.82)';
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > W + 160) c.x = -160;
      this.cloud(c.x, c.y, c.s);
    }

    // Distant hills + lighthouse point.
    ctx.fillStyle = mix('#33506b', '#101c33', Math.max(0, (frac - 0.6) / 0.4));
    ctx.beginPath();
    ctx.moveTo(0, HORIZON);
    ctx.quadraticCurveTo(180, HORIZON - 74, 420, HORIZON - 34);
    ctx.quadraticCurveTo(640, HORIZON - 6, 860, HORIZON - 46);
    ctx.quadraticCurveTo(1080, HORIZON - 84, W, HORIZON - 30);
    ctx.lineTo(W, HORIZON);
    ctx.closePath();
    ctx.fill();

    const lx = 1152;
    const ly = HORIZON - 38;
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath();
    ctx.moveTo(lx - 13, ly);
    ctx.lineTo(lx - 8, ly - 74);
    ctx.lineTo(lx + 8, ly - 74);
    ctx.lineTo(lx + 13, ly);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c24b3a';
    ctx.fillRect(lx - 10.5, ly - 52, 21, 13);
    ctx.fillRect(lx - 9, ly - 26, 18, 13);
    ctx.fillStyle = '#2c3444';
    ctx.fillRect(lx - 9, ly - 88, 18, 15);
    ctx.beginPath();
    ctx.moveTo(lx - 12, ly - 88);
    ctx.lineTo(lx, ly - 102);
    ctx.lineTo(lx + 12, ly - 88);
    ctx.closePath();
    ctx.fill();
    if (frac > 0.72) {
      const beamA = Math.sin(now * 0.45) * 0.5 + 2.75;
      const beam = ctx.createRadialGradient(lx, ly - 80, 2, lx, ly - 80, 330);
      beam.addColorStop(0, 'rgba(255,236,170,0.5)');
      beam.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 80);
      ctx.arc(lx, ly - 80, 330, beamA - 0.09, beamA + 0.09);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(lx, ly - 80, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gulls by day.
    if (frac < 0.8 && Math.random() < dt * 0.14) {
      this.birds.push({ x: -30, y: 70 + Math.random() * 90, v: 55 + Math.random() * 40, ph: Math.random() * 6 });
    }
    ctx.strokeStyle = 'rgba(30,42,58,0.75)';
    ctx.lineWidth = 2;
    this.birds = this.birds.filter((b) => b.x < W + 40);
    for (const b of this.birds) {
      b.x += b.v * dt;
      const flap = Math.sin(now * 7 + b.ph) * 5;
      ctx.beginPath();
      ctx.moveTo(b.x - 11, b.y + flap);
      ctx.quadraticCurveTo(b.x - 4, b.y - 3, b.x, b.y);
      ctx.quadraticCurveTo(b.x + 4, b.y - 3, b.x + 11, b.y + flap);
      ctx.stroke();
    }
  }

  cloud(x, y, s) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.ellipse(x, y, 58 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 34 * s, y + 5 * s, 36 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 38 * s, y + 4 * s, 40 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 2 * s, y - 11 * s, 34 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawWater(game, pal, frac, now) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, HORIZON, 0, H);
    grad.addColorStop(0, pal.water);
    grad.addColorStop(1, pal.deep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, HORIZON, W, H - HORIZON);

    // Sun/moon glitter path.
    const gx = frac > 0.9 ? 1010 : this.sunX;
    ctx.fillStyle = frac > 0.9 ? 'rgba(200,214,240,0.20)' : 'rgba(255,214,140,0.30)';
    for (let i = 0; i < 46; i++) {
      const y = HORIZON + 8 + i * 8.6;
      const spread = 14 + i * 3.4;
      const wob = Math.sin(now * 1.7 + i * 1.93) * spread * 0.45;
      const len = 12 + ((i * 37) % 30) + i * 0.7;
      ctx.globalAlpha = Math.max(0.05, 0.5 - i * 0.009);
      ctx.fillRect(gx + wob - len / 2, y, len, 2.4);
    }
    ctx.globalAlpha = 1;

    // Wave strokes.
    ctx.strokeStyle = 'rgba(230,246,252,0.16)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 9; row++) {
      const y = HORIZON + 26 + row * 44;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 32) {
        const yy = y + Math.sin(now * 1.15 + x * 0.018 + row * 1.7) * 3.2;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }

    // Zone markers while aiming.
    if (['aim', 'charge'].includes(game.state)) {
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const zones = [[15, ZONE_NAMES[0]], [29, ZONE_NAMES[1]], [46, ZONE_NAMES[2]]];
      for (const [dist, name] of zones) {
        const p = bobberPos(dist);
        ctx.fillStyle = 'rgba(255,255,255,0.10)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 8, 78, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(240,250,255,0.55)';
        ctx.fillText(name, p.x, p.y + 30);
      }
    }

    // Ambient fish shadows.
    for (const f of this.ambientFish) {
      f.x += f.dir * f.v * 0.016;
      if (f.x > 1240) f.dir = -1;
      if (f.x < 430) f.dir = 1;
      const y = f.y + Math.sin(now * 0.9 + f.ph) * 9;
      ctx.save();
      ctx.translate(f.x, y);
      ctx.scale(f.dir, 1);
      ctx.fillStyle = 'rgba(10,30,44,0.35)';
      this.fishShape(46, Math.sin(now * 6 + f.ph) * 0.24);
      ctx.fill();
      ctx.restore();
    }

    // Reeds at the edges.
    this.reeds(18, H - 6, now, 9);
    this.reeds(W - 30, H - 4, now, 7);
  }

  reeds(x, baseY, now, count) {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(38,74,52,0.9)';
    ctx.lineWidth = 3.4;
    for (let i = 0; i < count; i++) {
      const rx = x + i * 13;
      const h = 74 + ((i * 41) % 56);
      const sway = Math.sin(now * 1.2 + i * 0.9) * 5;
      ctx.beginPath();
      ctx.moveTo(rx, baseY);
      ctx.quadraticCurveTo(rx + sway * 0.4, baseY - h * 0.6, rx + sway, baseY - h);
      ctx.stroke();
      if (i % 3 === 0) {
        ctx.fillStyle = '#6d4c2f';
        ctx.beginPath();
        ctx.ellipse(rx + sway, baseY - h - 7, 4.5, 13, sway * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Fish silhouette path centred on origin, facing +x, `len` long.
  fishShape(len, wag = 0) {
    const ctx = this.ctx;
    const h = len * 0.34;
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.18, -h * 0.62, -len * 0.22, -h * 0.3);
    ctx.lineTo(-len * 0.52, -h * 0.62 + wag * len * 0.16);
    ctx.lineTo(-len * 0.4, wag * len * 0.1);
    ctx.lineTo(-len * 0.52, h * 0.62 + wag * len * 0.16);
    ctx.lineTo(-len * 0.22, h * 0.3);
    ctx.quadraticCurveTo(len * 0.18, h * 0.62, len * 0.5, 0);
    ctx.closePath();
  }

  drawFish(sp, x, y, len, { flip = false, wag = 0, alpha = 1, glow = false } = {}) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    if (glow || sp.pattern === 'glow') {
      ctx.shadowColor = sp.belly;
      ctx.shadowBlur = 26;
    }
    if (sp.id === 'jelly') {
      ctx.fillStyle = sp.body;
      ctx.beginPath();
      ctx.arc(0, 0, len * 0.34, Math.PI, 0);
      ctx.quadraticCurveTo(len * 0.2, len * 0.12, 0, len * 0.06);
      ctx.quadraticCurveTo(-len * 0.2, len * 0.12, -len * 0.34, 0);
      ctx.fill();
      ctx.strokeStyle = sp.fin;
      ctx.lineWidth = 3;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * len * 0.12, len * 0.08);
        ctx.quadraticCurveTo(i * len * 0.12 + wag * 14, len * 0.3, i * len * 0.1 - wag * 10, len * 0.48);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    if (sp.id === 'boot') {
      ctx.fillStyle = sp.body;
      ctx.beginPath();
      ctx.moveTo(-len * 0.16, -len * 0.42);
      ctx.lineTo(len * 0.1, -len * 0.42);
      ctx.lineTo(len * 0.1, len * 0.12);
      ctx.quadraticCurveTo(len * 0.48, len * 0.16, len * 0.48, len * 0.34);
      ctx.lineTo(-len * 0.16, len * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = sp.belly;
      ctx.fillRect(-len * 0.16, len * 0.34, len * 0.64, len * 0.09);
      ctx.restore();
      return;
    }
    const grad = ctx.createLinearGradient(0, -len * 0.2, 0, len * 0.2);
    grad.addColorStop(0, sp.body);
    grad.addColorStop(0.72, sp.body);
    grad.addColorStop(1, sp.belly);
    ctx.fillStyle = grad;
    this.fishShape(len, wag);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Patterns, clipped to the body.
    ctx.save();
    this.fishShape(len, wag);
    ctx.clip();
    if (sp.pattern === 'stripes' || sp.pattern === 'stripe1') {
      ctx.fillStyle = sp.fin;
      ctx.globalAlpha = alpha * 0.75;
      const n = sp.pattern === 'stripes' ? 4 : 1;
      for (let i = 0; i < n; i++) {
        const sx = len * (0.22 - i * 0.17);
        ctx.save();
        ctx.translate(sx, 0);
        ctx.rotate(0.32);
        ctx.fillRect(-len * 0.045, -len * 0.3, len * 0.09, len * 0.6);
        ctx.restore();
      }
      ctx.globalAlpha = alpha;
    } else if (sp.pattern === 'spots' || sp.pattern === 'ember') {
      ctx.fillStyle = sp.pattern === 'ember' ? '#fff1d6' : sp.fin;
      ctx.globalAlpha = alpha * (sp.pattern === 'ember' ? 0.55 : 0.8);
      for (let i = 0; i < 9; i++) {
        const sx = len * (0.3 - (i % 3) * 0.24) + ((i * 17) % 9 - 4);
        const sy = len * (-0.1 + Math.floor(i / 3) * 0.1) + ((i * 29) % 7 - 3);
        ctx.beginPath();
        ctx.arc(sx, sy, len * (sp.pattern === 'ember' ? 0.034 : 0.04), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = alpha;
    } else if (sp.pattern === 'glow') {
      ctx.fillStyle = sp.belly;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(len * (0.26 - i * 0.15), len * 0.02, len * 0.032, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    // Dorsal + pectoral fins.
    ctx.fillStyle = sp.fin;
    ctx.beginPath();
    ctx.moveTo(len * 0.05, -len * 0.17);
    ctx.quadraticCurveTo(-len * 0.08, -len * 0.34, -len * 0.24, -len * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(len * 0.16, len * 0.08);
    ctx.quadraticCurveTo(len * 0.02, len * 0.26 + wag * 8, -len * 0.08, len * 0.12);
    ctx.closePath();
    ctx.fill();
    // Eye + gill.
    ctx.fillStyle = '#14202c';
    ctx.beginPath();
    ctx.arc(len * 0.34, -len * 0.05, Math.min(7, Math.max(2, len * 0.035)), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,32,44,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(len * 0.26, 0, len * 0.13, -1.1, 1.1);
    ctx.stroke();
    if (sp.pattern === 'whiskers') {
      ctx.strokeStyle = sp.fin;
      ctx.lineWidth = 2.4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(len * 0.46, s * len * 0.04);
        ctx.quadraticCurveTo(len * 0.62, s * len * 0.1, len * 0.7, s * len * 0.2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  rodTip(game, now) {
    const bend = game.state === 'reel' && game.fish ? game.fish.tension / 100 : 0;
    const chargePull = game.state === 'charge' ? game.power / 100 : 0;
    const idle = Math.sin(now * 1.3) * 3;
    return {
      x: FISHER_X + 196 - bend * 66 - chargePull * 58,
      y: PIER_Y - 196 + bend * 74 - chargePull * 34 + idle,
      bend,
      chargePull,
    };
  }

  drawPierAndFisher(game, pal, frac, now) {
    const ctx = this.ctx;
    // Posts.
    ctx.fillStyle = '#4c3826';
    for (const px of [36, 150, 268, 352]) {
      ctx.fillRect(px, PIER_Y, 17, 190);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(px, PIER_Y + 66 + Math.sin(now * 1.4 + px) * 3, 17, 4);
      ctx.fillStyle = '#4c3826';
    }
    // Deck planks.
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = i % 2 ? '#7d5a38' : '#8a653f';
      ctx.fillRect(i * 44, PIER_Y - 13, 42, 14);
    }
    ctx.fillStyle = '#5d422a';
    ctx.fillRect(0, PIER_Y + 1, 398, 9);
    // Tackle box + bucket.
    ctx.fillStyle = '#b5503c';
    ctx.fillRect(120, PIER_Y - 42, 56, 29);
    ctx.fillStyle = '#8f3c2c';
    ctx.fillRect(120, PIER_Y - 42, 56, 8);
    ctx.fillStyle = '#3f6d8e';
    ctx.beginPath();
    ctx.moveTo(196, PIER_Y - 34);
    ctx.lineTo(232, PIER_Y - 34);
    ctx.lineTo(227, PIER_Y - 12);
    ctx.lineTo(201, PIER_Y - 12);
    ctx.closePath();
    ctx.fill();
    if (game.caught > 0) {
      this.drawFish(SPECIES[1], 214, PIER_Y - 36, 34, { wag: Math.sin(now * 9) * 0.4 });
    }
    // Lantern post (lit once bought, or faint moon post before).
    const hasLantern = game.gear.lantern > 0;
    ctx.fillStyle = '#4c3826';
    ctx.fillRect(372, PIER_Y - 128, 9, 128);
    ctx.fillRect(372, PIER_Y - 128, 34, 8);
    const lampX = 402;
    const lampY = PIER_Y - 104;
    if (hasLantern && frac > 0.55) {
      const glow = ctx.createRadialGradient(lampX, lampY, 3, lampX, lampY, 190);
      glow.addColorStop(0, 'rgba(255,196,96,0.55)');
      glow.addColorStop(1, 'rgba(255,196,96,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lampX - 190, lampY - 190, 380, 380);
    }
    ctx.fillStyle = '#2c3444';
    ctx.fillRect(lampX - 10, lampY - 16, 20, 30);
    ctx.fillStyle = hasLantern ? '#ffcf7a' : '#5a6a7d';
    ctx.fillRect(lampX - 6, lampY - 11, 12, 20);

    // Fisher: warm silhouette with cap, jacket and boots.
    const fx = FISHER_X;
    const fy = PIER_Y - 13;
    const bob = Math.sin(now * 1.6) * 1.6;
    const tip = this.rodTip(game, now);
    ctx.strokeStyle = '#31435c';
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath(); // legs
    ctx.moveTo(fx - 4, fy - 62 + bob);
    ctx.lineTo(fx - 13, fy);
    ctx.moveTo(fx + 8, fy - 62 + bob);
    ctx.lineTo(fx + 17, fy);
    ctx.stroke();
    ctx.strokeStyle = '#22303f';
    ctx.lineWidth = 9;
    ctx.beginPath(); // boots
    ctx.moveTo(fx - 16, fy - 2);
    ctx.lineTo(fx - 4, fy - 2);
    ctx.moveTo(fx + 14, fy - 2);
    ctx.lineTo(fx + 27, fy - 2);
    ctx.stroke();
    // Torso (jacket).
    ctx.fillStyle = '#c25e3a';
    ctx.beginPath();
    ctx.moveTo(fx - 17, fy - 58 + bob);
    ctx.quadraticCurveTo(fx - 20, fy - 108 + bob, fx - 6, fy - 122 + bob);
    ctx.lineTo(fx + 15, fy - 120 + bob);
    ctx.quadraticCurveTo(fx + 24, fy - 88 + bob, fx + 17, fy - 58 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a34a2c';
    ctx.fillRect(fx - 17, fy - 66 + bob, 35, 8);
    // Head + cap.
    ctx.fillStyle = '#e0aa7e';
    ctx.beginPath();
    ctx.arc(fx + 5, fy - 136 + bob, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.arc(fx + 5, fy - 141 + bob, 15.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(fx + 12, fy - 143 + bob, 21, 5);
    // Arms to the rod grip.
    const grip = { x: fx + 42, y: fy - 96 + bob };
    ctx.strokeStyle = '#c25e3a';
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(fx + 12, fy - 112 + bob);
    ctx.quadraticCurveTo(fx + 34, fy - 104 + bob, grip.x, grip.y);
    ctx.stroke();
    ctx.strokeStyle = '#a34a2c';
    ctx.beginPath();
    ctx.moveTo(fx + 8, fy - 104 + bob);
    ctx.quadraticCurveTo(fx + 26, fy - 88 + bob, grip.x - 12, grip.y + 9);
    ctx.stroke();
    ctx.fillStyle = '#e0aa7e';
    ctx.beginPath();
    ctx.arc(grip.x, grip.y, 6, 0, Math.PI * 2);
    ctx.fill();
    // Rod, bent by charge/tension.
    ctx.strokeStyle = game.gear.rod === 2 ? '#7a4a8e' : game.gear.rod === 1 ? '#8a653f' : '#6d8a4a';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(grip.x - 26, grip.y + 13);
    ctx.quadraticCurveTo(
      grip.x + (tip.x - grip.x) * 0.55,
      grip.y + (tip.y - grip.y) * 0.72 - 26,
      tip.x, tip.y,
    );
    ctx.stroke();
    // Reel spool.
    ctx.fillStyle = '#2c3444';
    ctx.beginPath();
    ctx.arc(grip.x + 8, grip.y + 13, 8, 0, Math.PI * 2);
    ctx.fill();
    this.tip = tip;
    this.grip = grip;
  }

  drawLineAndBobber(game, now) {
    const ctx = this.ctx;
    const tip = this.tip ?? { x: FISHER_X + 196, y: PIER_Y - 196 };
    ctx.strokeStyle = 'rgba(240,248,252,0.85)';
    ctx.lineWidth = 1.6;

    if (game.state === 'castfly') {
      const end = bobberPos(game.castDist);
      const t = Math.min(1, game.flyT);
      const x = tip.x + (end.x - tip.x) * t;
      const y = tip.y + (end.y - tip.y) * t - Math.sin(t * Math.PI) * 150;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + x) / 2, Math.min(tip.y, y) - 40, x, y);
      ctx.stroke();
      this.bobber(x, y, 0);
      return;
    }

    if (['wait', 'bite'].includes(game.state)) {
      const p = bobberPos(game.castDist);
      const dip = game.bobberDip * 9;
      const bobY = p.y + Math.sin(now * 2.1) * 2.6 + dip;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + p.x) / 2, Math.min(tip.y, bobY) + 66, p.x, bobY - 6);
      ctx.stroke();
      // Ripples around the bobber.
      ctx.strokeStyle = 'rgba(235,248,252,0.5)';
      for (let i = 0; i < 3; i++) {
        const r = 12 + ((now * 16 + i * 15) % 44);
        ctx.globalAlpha = Math.max(0, 0.55 - r / 90);
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 5, r, r * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      this.bobber(p.x, bobY, game.bobberDip);
      if (game.state === 'bite') {
        const pulse = 1 + Math.sin(now * 16) * 0.14;
        ctx.save();
        ctx.translate(p.x, bobY - 58);
        ctx.scale(pulse, pulse);
        ctx.font = '900 54px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 8;
        ctx.strokeStyle = 'rgba(90,30,10,0.85)';
        ctx.strokeText('!', 0, 0);
        ctx.fillStyle = '#ffd76b';
        ctx.fillText('!', 0, 0);
        ctx.restore();
        // Shrinking hook window ring.
        const fracLeft = Math.max(0, game.hookT / gearOf(game).rod.hookWindow);
        ctx.strokeStyle = '#ffd76b';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(p.x, bobY - 6, 30, -Math.PI / 2, -Math.PI / 2 + fracLeft * Math.PI * 2);
        ctx.stroke();
      }
      return;
    }

    if (game.state === 'reel' && game.fish) {
      const f = game.fish;
      const p = bobberPos(Math.max(2, f.distance));
      const nearSurface = f.distance < 16;
      const fy = p.y + (nearSurface ? Math.sin(now * 7) * 7 - 4 : 34 + Math.sin(now * 2.4) * 8);
      const wag = Math.sin(now * (f.mode === 'run' ? 13 : 7)) * 0.5;
      // Taut line to the fish's mouth.
      ctx.strokeStyle = f.tension > 82 ? 'rgba(255,120,90,0.95)' : 'rgba(240,248,252,0.9)';
      ctx.lineWidth = f.tension > 82 ? 2.4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo((tip.x + p.x) / 2, (tip.y + fy) / 2 + 26 - f.tension * 0.22, p.x - 30, fy);
      ctx.stroke();
      const len = 74 + Math.min(120, f.kg * 17);
      this.drawFish(f.sp, p.x, fy, len, { flip: true, wag, alpha: nearSurface ? 1 : 0.82 });
      if (nearSurface && Math.random() < 0.5) this.splash(p.x - 20, p.y + 4, 3);
      if (f.mode === 'run') {
        ctx.font = '800 21px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb0a0';
        ctx.fillText('SURGE!', p.x, fy - len * 0.42 - 16);
      }
      this.drawTensionGauge(game);
      return;
    }

    if (['aim', 'charge'].includes(game.state)) {
      // Idle line with the lure dangling.
      const sway = Math.sin(now * 1.8) * 7;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.quadraticCurveTo(tip.x + 16 + sway, tip.y + 74, tip.x + 8 + sway, tip.y + 128);
      ctx.stroke();
      this.bobber(tip.x + 8 + sway, tip.y + 134, 0);
      if (game.state === 'charge') this.drawPowerMeter(game);
    }
  }

  bobber(x, y, dip) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(dip * 0.5);
    ctx.fillStyle = '#e8e2d4';
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d94f3d';
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c3444';
    ctx.fillRect(-1.6, -17, 3.2, 10);
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath();
    ctx.arc(0, -18, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawPowerMeter(game) {
    const ctx = this.ctx;
    const x = FISHER_X + 96;
    const y = PIER_Y - 250;
    const h = 168;
    this.panel(x - 17, y - 34, 52, h + 62, 0.72);
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf3f8';
    ctx.fillText('CAST', x + 9, y - 16);
    const grad = ctx.createLinearGradient(0, y + h, 0, y);
    grad.addColorStop(0, '#7fd08c');
    grad.addColorStop(0.65, '#ffd76b');
    grad.addColorStop(1, '#ff7a5c');
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, 18, h);
    ctx.fillStyle = grad;
    const fill = (game.power / 100) * h;
    ctx.fillRect(x, y + h - fill, 18, fill);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.strokeRect(x, y, 18, h);
    const dist = Math.round(9 + (game.power / 100) * (gearOf(game).rod.castMax - 9));
    ctx.fillStyle = '#fff';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(dist + 'm', x + 9, y + h + 22);
  }

  drawTensionGauge(game) {
    const ctx = this.ctx;
    const f = game.fish;
    const x = W - 92;
    const y = 170;
    const h = 330;
    this.panel(x - 34, y - 52, 96, h + 104, 0.74);
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf3f8';
    ctx.fillText('TENSION', x + 14, y - 32);
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText(Math.max(0, f.distance).toFixed(0) + ' m', x + 14, y - 10);
    // Zones: slack (bottom), safe, danger (top).
    const zones = [
      [0, 0.08, '#5a7d9e'], [0.08, 0.68, '#57b06a'], [0.68, 0.88, '#e8b84b'], [0.88, 1, '#d94f3d'],
    ];
    for (const [a, b, color] of zones) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(x, y + h - b * h, 28, (b - a) * h);
    }
    ctx.globalAlpha = 1;
    const ny = y + h - (f.tension / 100) * h;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(x - 8, ny);
    ctx.lineTo(x - 20, ny - 8);
    ctx.lineTo(x - 20, ny + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 2, ny - 2, 32, 4);
    // Snap / slack warning meters.
    ctx.font = '700 11px system-ui, sans-serif';
    if (f.snapMeter > 0.04) {
      ctx.fillStyle = '#ff8a70';
      ctx.fillText('LINE STRAINING!', x + 14, y + h + 24);
      ctx.fillRect(x - 16, y + h + 32, 60 * f.snapMeter, 7);
    } else if (f.slackMeter > 0.04) {
      ctx.fillStyle = '#9fc6e8';
      ctx.fillText('TOO SLACK!', x + 14, y + h + 24);
      ctx.fillRect(x - 16, y + h + 32, 60 * f.slackMeter, 7);
    } else {
      ctx.fillStyle = 'rgba(234,243,248,0.75)';
      ctx.fillText(f.mode === 'run' ? 'ease off…' : 'reel it in!', x + 14, y + h + 24);
    }
  }

  panel(x, y, w, h, alpha = 0.86) {
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(16,30,44,${alpha})`;
    ctx.strokeStyle = 'rgba(255,214,150,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();
  }

  drawFx(dt) {
    const ctx = this.ctx;
    this.ripples = this.ripples.filter((r) => r.t < 1.1);
    for (const r of this.ripples) {
      r.t += dt;
      r.r += dt * 46;
      ctx.strokeStyle = 'rgba(235,248,252,0.55)';
      ctx.globalAlpha = Math.max(0, 0.6 - r.t * 0.55);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter((p) => p.t < p.life);
    for (const p of this.particles) {
      p.t += dt;
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.floaters = this.floaters.filter((f) => f.t < 1.8);
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      f.t += dt;
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.8);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(60,36,8,0.8)';
      const y = f.y - f.t * 46;
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, y);
    }
    ctx.globalAlpha = 1;
  }

  drawHud(game, frac) {
    if (game.state === 'title') return;
    const ctx = this.ctx;
    // Top-left: coins + catch count.
    this.panel(16, 14, 252, 74, 0.78);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath();
    ctx.arc(44, 40, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b8860b';
    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('c', 44, 45);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = '800 25px system-ui, sans-serif';
    ctx.fillText(String(game.coins), 66, 49);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(234,243,248,0.85)';
    ctx.fillText(`Caught ${game.caught}  ·  Species ${speciesSeen(game)}/10`, 28, 76);

    // Top-centre: day progress with phase.
    const bw = 430;
    const bx = (W - bw) / 2;
    this.panel(bx - 14, 14, bw + 28, 74, 0.78);
    const phase = phaseAt(frac);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 17px system-ui, sans-serif';
    const mins = Math.max(0, Math.ceil(DAY_SECONDS - game.time));
    ctx.fillText(`${phase.name}  ·  ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')} left`, W / 2, 40);
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#f2a65a');
    grad.addColorStop(0.4, '#7ec8e8');
    grad.addColorStop(0.8, '#e8703c');
    grad.addColorStop(1, '#2a3c60');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(bx, 54, bw, 13, 7);
    ctx.fill();
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, 54, Math.max(13, bw * frac), 13, 7);
    ctx.fill();
    ctx.fillStyle = frac > 0.88 ? '#e9edf7' : '#ffd76b';
    ctx.beginPath();
    ctx.arc(bx + bw * frac, 60.5, 10, 0, Math.PI * 2);
    ctx.fill();

    // Top-right: target.
    this.panel(W - 268, 14, 252, 74, 0.78);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = '800 19px system-ui, sans-serif';
    ctx.fillText(`Target ${COIN_TARGET} coins`, W - 32, 42);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = game.earned >= COIN_TARGET ? '#7fd08c' : 'rgba(234,243,248,0.85)';
    ctx.fillText(`Earned today ${game.earned}`, W - 32, 68);

    // Message toast.
    if (game.messageT > 0 && game.message) {
      ctx.font = '700 19px system-ui, sans-serif';
      const tw = ctx.measureText(game.message).width + 44;
      this.panel((W - tw) / 2, 104, tw, 42, 0.8);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fdf6e3';
      ctx.fillText(game.message, W / 2, 132);
    }

    // Context hint, bottom centre.
    const hints = {
      aim: 'Hold SPACE to charge a cast  ·  B shop  ·  L day log  ·  H help',
      charge: 'Release SPACE to cast — farther is deeper',
      wait: 'Wait for the plunge… then SPACE to strike',
      bite: 'SPACE! Set the hook!',
      reel: 'Hold SPACE to reel · release to ease the tension',
      catchcard: 'SPACE to keep fishing',
    };
    const hint = hints[game.state];
    if (hint) {
      ctx.font = '600 16px system-ui, sans-serif';
      const tw = ctx.measureText(hint).width + 40;
      this.panel((W - tw) / 2, H - 52, tw, 38, 0.68);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(240,248,252,0.94)';
      ctx.fillText(hint, W / 2, H - 27);
    }
  }

  drawTitle(game, now) {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.font = '900 96px Georgia, serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(20,34,52,0.75)';
    ctx.strokeText('DUSKLINE', W / 2, 168);
    const grad = ctx.createLinearGradient(0, 90, 0, 180);
    grad.addColorStop(0, '#ffe9b8');
    grad.addColorStop(1, '#f08a4b');
    ctx.fillStyle = grad;
    ctx.fillText('DUSKLINE', W / 2, 168);
    ctx.font = 'italic 600 27px Georgia, serif';
    ctx.fillStyle = '#fdf6e3';
    ctx.fillText('Fishing the Ember Bay', W / 2, 210);

    this.panel(W / 2 - 330, 244, 660, 196, 0.82);
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillStyle = '#eaf3f8';
    const lines = [
      'One day on the pier, dawn to lantern-light.',
      'Cast far for deep water, strike when the bobber plunges,',
      'then ride the tension — too hard snaps the line,',
      'too slack and the fish shakes free.',
      `Earn ${COIN_TARGET} coins, fill the day log, and mind`,
      'what only bites after dark…',
    ];
    lines.forEach((line, i) => ctx.fillText(line, W / 2, 282 + i * 27));

    const pulse = 0.72 + Math.sin(now * 3.2) * 0.28;
    ctx.globalAlpha = pulse;
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76b';
    ctx.fillText('Press SPACE to start the day', W / 2, 512);
    ctx.globalAlpha = 1;
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(240,248,252,0.85)';
    ctx.fillText('Mouse or Space to cast & reel · B shop · L log · H help · M mute', W / 2, 546);
  }

  drawCatchCard(game, now) {
    const c = game.lastCatch;
    if (!c) return;
    const ctx = this.ctx;
    const w = 560;
    const h = 330;
    const x = (W - w) / 2;
    const y = 150;
    const rarity = RARITY[c.sp.rarity];
    this.panel(x, y, w, h, 0.92);
    ctx.strokeStyle = rarity.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillStyle = rarity.color;
    ctx.fillText('★'.repeat(rarity.stars) + '  ' + rarity.name.toUpperCase() + '  ' + '★'.repeat(rarity.stars), W / 2, y + 40);
    const len = 210 + Math.min(150, c.kg * 26);
    this.drawFish(c.sp, W / 2, y + 138, len, { wag: Math.sin(now * 6) * 0.35, glow: c.sp.rarity === 'legendary' });
    ctx.font = '900 40px Georgia, serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(c.sp.name, W / 2, y + 238);
    ctx.font = '700 21px system-ui, sans-serif';
    ctx.fillStyle = '#eaf3f8';
    ctx.fillText(`${c.kg.toFixed(2)} kg   ·   +${c.value} coins   ·   catch #${game.caught}`, W / 2, y + 272);
    const badges = [];
    if (c.firstOfKind) badges.push('New species for the log!');
    if (c.isRecord && !c.firstOfKind) badges.push('Personal best!');
    ctx.font = 'italic 600 17px Georgia, serif';
    ctx.fillStyle = '#ffd76b';
    ctx.fillText(badges[0] ?? c.sp.blurb, W / 2, y + 304);
  }

  drawShop(game) {
    const ctx = this.ctx;
    const w = 780;
    const h = 520;
    const x = (W - w) / 2;
    const y = 96;
    this.panel(x, y, w, h, 0.94);
    ctx.textAlign = 'left';
    ctx.font = '900 34px Georgia, serif';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText('Pier Shop', x + 36, y + 54);
    ctx.textAlign = 'right';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76b';
    ctx.fillText(game.coins + ' coins', x + w - 36, y + 54);
    ctx.textAlign = 'left';
    SHOP.forEach((item, i) => {
      const ry = y + 92 + i * 98;
      const tier = game.gear[item.id];
      const current = item.tiers[tier];
      const next = item.tiers[tier + 1];
      const selected = i === game.shopIndex;
      ctx.fillStyle = selected ? 'rgba(255,214,150,0.16)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.roundRect(x + 24, ry, w - 48, 86, 12);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#ffd76b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.font = '800 21px system-ui, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(item.name + ': ' + current.name, x + 48, ry + 34);
      // Tier pips.
      item.tiers.forEach((_, t) => {
        ctx.fillStyle = t <= tier ? '#ffd76b' : 'rgba(255,255,255,0.25)';
        ctx.beginPath();
        ctx.arc(x + 52 + t * 22, ry + 58, 6, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(234,243,248,0.85)';
      ctx.fillText(next ? next.note : current.note, x + 130, ry + 63);
      ctx.textAlign = 'right';
      if (next) {
        ctx.font = '800 21px system-ui, sans-serif';
        ctx.fillStyle = game.coins >= next.price ? '#7fd08c' : '#ff8a70';
        ctx.fillText(next.name, x + w - 48, ry + 34);
        ctx.font = '700 17px system-ui, sans-serif';
        ctx.fillText(next.price + ' coins', x + w - 48, ry + 60);
      } else {
        ctx.font = '800 19px system-ui, sans-serif';
        ctx.fillStyle = '#ffd76b';
        ctx.fillText('BEST ON PIER', x + w - 48, ry + 44);
      }
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(240,248,252,0.9)';
    ctx.fillText('↑ ↓ choose · ENTER buy · B or ESC back to the water', W / 2, y + h - 22);
  }

  drawLog(game) {
    const ctx = this.ctx;
    const w = 860;
    const h = 540;
    const x = (W - w) / 2;
    const y = 88;
    this.panel(x, y, w, h, 0.94);
    ctx.textAlign = 'left';
    ctx.font = '900 34px Georgia, serif';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText('Day Log', x + 36, y + 54);
    ctx.textAlign = 'right';
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.fillStyle = '#eaf3f8';
    ctx.fillText(`${speciesSeen(game)} of 10 species · ${game.caught} caught`, x + w - 36, y + 52);
    const fish = SPECIES.filter((s) => s.id !== 'boot');
    fish.forEach((sp, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = x + 36 + col * 412;
      const cy = y + 84 + row * 82;
      const entry = game.log[sp.id];
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.roundRect(cx, cy, 392, 70, 10);
      ctx.fill();
      if (entry) {
        this.drawFish(sp, cx + 66, cy + 36, 104, {});
        ctx.textAlign = 'left';
        ctx.font = '800 19px system-ui, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.fillText(sp.name, cx + 132, cy + 30);
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.fillStyle = RARITY[sp.rarity].color;
        ctx.fillText('★'.repeat(RARITY[sp.rarity].stars) + ' ' + RARITY[sp.rarity].name, cx + 132, cy + 54);
        ctx.textAlign = 'right';
        ctx.font = '800 20px system-ui, sans-serif';
        ctx.fillStyle = '#ffd76b';
        ctx.fillText('×' + entry.count, cx + 376, cy + 30);
        ctx.font = '600 14px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(234,243,248,0.85)';
        ctx.fillText('best ' + entry.bestKg.toFixed(2) + ' kg', cx + 376, cy + 54);
      } else {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.translate(cx + 66, cy + 36);
        ctx.fillStyle = '#0e1c2a';
        this.fishShape(104, 0);
        ctx.fill();
        ctx.restore();
        ctx.textAlign = 'left';
        ctx.font = '800 19px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(234,243,248,0.55)';
        ctx.fillText('???', cx + 132, cy + 30);
        ctx.font = 'italic 600 14px Georgia, serif';
        ctx.fillText(sp.blurb, cx + 132, cy + 54);
      }
    });
    const boot = game.log.boot;
    ctx.textAlign = 'center';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(240,248,252,0.85)';
    ctx.fillText(
      (boot ? `Old boots landed: ${boot.count} · ` : '') + 'L or ESC back to the water',
      W / 2, y + h - 20,
    );
  }

  drawDayEnd(game) {
    const ctx = this.ctx;
    const w = 640;
    const h = 470;
    const x = (W - w) / 2;
    const y = 118;
    this.panel(x, y, w, h, 0.94);
    const won = game.earned >= COIN_TARGET;
    ctx.textAlign = 'center';
    ctx.font = '900 42px Georgia, serif';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(won ? 'A Fine Day\u2019s Fishing' : 'The Lanterns Go Out', W / 2, y + 66);
    ctx.font = 'italic 600 19px Georgia, serif';
    ctx.fillStyle = '#eaf3f8';
    ctx.fillText(
      won ? 'Target beaten — the bay provides.' : `Short of the ${COIN_TARGET}-coin target. The fish keep their secrets.`,
      W / 2, y + 100,
    );
    // Grade medallion.
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath();
    ctx.arc(W / 2, y + 188, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b8860b';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.font = '900 62px Georgia, serif';
    ctx.fillStyle = '#5d422a';
    ctx.fillText(dayGrade(game), W / 2, y + 210);

    const best = Object.entries(game.log)
      .filter(([id]) => id !== 'boot')
      .sort((a, b) => b[1].bestKg - a[1].bestKg)[0];
    const bestName = best ? SPECIES.find((s) => s.id === best[0]).name : '—';
    const rows = [
      ['Coins earned', String(game.earned) + ' / ' + COIN_TARGET],
      ['Fish landed', String(game.caught) + ' of ' + game.casts + ' casts'],
      ['Species in the log', speciesSeen(game) + ' of 10'],
      ['Heaviest catch', best ? `${bestName}, ${best[1].bestKg.toFixed(2)} kg` : '—'],
      ['Got away', String(game.lost)],
    ];
    ctx.font = '600 19px system-ui, sans-serif';
    rows.forEach(([label, value], i) => {
      const ry = y + 286 + i * 32;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(234,243,248,0.8)';
      ctx.fillText(label, x + 110, ry);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.fillText(value, x + w - 110, ry);
      ctx.font = '600 19px system-ui, sans-serif';
    });
    ctx.textAlign = 'center';
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillStyle = '#ffd76b';
    ctx.fillText('Press SPACE for a new day', W / 2, y + h - 26);
  }

  drawHelp() {
    const ctx = this.ctx;
    const w = 700;
    const h = 480;
    const x = (W - w) / 2;
    const y = 116;
    this.panel(x, y, w, h, 0.96);
    ctx.textAlign = 'left';
    ctx.font = '900 32px Georgia, serif';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText('How to fish Ember Bay', x + 38, y + 56);
    const lines = [
      ['Cast', 'Hold SPACE (or mouse) to charge, release to throw.'],
      ['', 'Farther casts land in deeper water with bigger fish.'],
      ['Hook', 'Nibbles tease; the real bite plunges the bobber'],
      ['', 'with a ! — strike with SPACE before the ring closes.'],
      ['Reel', 'Hold to reel in, release to ease off. Surges spike'],
      ['', 'the tension: red snaps the line, slack lets it escape.'],
      ['Hours', 'Dawn shallows, midday mid-water, dusk the reeds,'],
      ['', 'and after dark the deep glows. Rare fish keep hours.'],
      ['Shop', 'B opens the pier shop: rod, line, bait, lantern.'],
      ['Log', 'L shows the day log. H help · M mute · R new day.'],
      ['Goal', `Earn ${COIN_TARGET} coins before the day runs out.`],
    ];
    ctx.font = '600 18px system-ui, sans-serif';
    lines.forEach(([head, text], i) => {
      const ly = y + 104 + i * 33;
      ctx.fillStyle = '#ffd76b';
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.fillText(head, x + 38, ly);
      ctx.fillStyle = '#eaf3f8';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillText(text, x + 128, ly);
    });
  }
}
