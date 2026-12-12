// All drawing: procedural palace silhouettes, ash particles, figures, cards.
// Reads game state, registers clickable hit-boxes into G.hits each frame.
import { W, H, COL, FONT_DISPLAY, FONT_UI, ACT_NAMES, ACT_SHORT } from './config.js';
import { CARD_BY_ID, RELIC_BY_ID } from './data.js';
import { cardDef, cardCost, enemyIntent, score, fmtTime, PLAYER_POS } from './logic.js';

const RARITY_COL = { common: '#b09a7d', uncommon: '#63d6bd', rare: '#e8c87a' };
const TYPE_COL = { Attack: '#c63b2e', Skill: '#3fa08f', Power: '#9a6fd6' };
const NODE_LABEL = { battle: 'Battle', elite: 'ELITE', event: 'Event', rest: 'Rest', shop: 'Shop', treasure: 'Treasure', boss: 'BOSS' };
const NODE_COL = { battle: '#ff7a26', elite: '#ff4d1c', event: '#9a6fd6', rest: '#63d6bd', shop: '#e8c87a', treasure: '#ffb347', boss: '#c63b2e' };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / W, canvas.height / H);
    view.x = (canvas.width - W * view.scale) / 2;
    view.y = (canvas.height - H * view.scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);
  return { draw: G => draw(ctx, view, canvas, G), view };
}

// ---------- small helpers ----------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function txt(ctx, s, x, y, size, color, align = 'center', font = FONT_UI, weight = 700) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, maxW, size, font = FONT_UI, weight = 600) {
  ctx.font = `${weight} ${size}px ${font}`;
  const words = s.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; }
    else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function panel(ctx, x, y, w, h, edge = COL.panelEdge) {
  ctx.fillStyle = COL.panel;
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
}
function hit(G, x, y, w, h, action, data) { G.hits.push({ x, y, w, h, action, data }); }
function hovered(G, x, y, w, h) {
  return G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
}
function button(ctx, G, x, y, w, h, label, action, data, opts = {}) {
  const hov = hovered(G, x, y, w, h);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, hov ? '#8a4a22' : '#5d3418');
  grad.addColorStop(1, hov ? '#6b3413' : '#3d2110');
  ctx.fillStyle = opts.disabled ? '#2a211c' : grad;
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = opts.disabled ? COL.faint : (hov ? COL.emberHot : COL.goldDim);
  ctx.lineWidth = hov ? 3 : 2;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  txt(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 26, opts.disabled ? COL.faint : COL.parchment, 'center', FONT_DISPLAY, 700);
  if (!opts.disabled) hit(G, x, y, w, h, action, data);
}
function hpBar(ctx, x, y, w, h, hp, maxHp, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  const frac = Math.max(0, Math.min(1, hp / maxHp));
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, frac > 0.35 ? '#c63b2e' : '#ff4d1c');
  grad.addColorStop(1, frac > 0.35 ? '#e86a3a' : '#ffb347');
  ctx.fillStyle = grad;
  if (frac > 0) { rr(ctx, x + 2, y + 2, Math.max(h - 4, (w - 4) * frac), h - 4, (h - 4) / 2); ctx.fill(); }
  ctx.strokeStyle = 'rgba(232,200,122,0.55)'; ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
  txt(ctx, label, x + w / 2, y + h / 2 + 1, h - 6, '#fff3da');
}
function statusChips(ctx, x, y, list, alignCenter = true) {
  // list: [[label, value, color], ...] only positive values shown
  const items = list.filter(([, v]) => v > 0);
  if (!items.length) return;
  ctx.font = `700 16px ${FONT_UI}`;
  const widths = items.map(([l, v]) => ctx.measureText(`${l} ${v}`).width + 20);
  const total = widths.reduce((a, b) => a + b + 6, -6);
  let cx = alignCenter ? x - total / 2 : x;
  items.forEach(([l, v, color], i) => {
    ctx.fillStyle = 'rgba(10,7,6,0.85)';
    rr(ctx, cx, y, widths[i], 26, 13); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    rr(ctx, cx, y, widths[i], 26, 13); ctx.stroke();
    txt(ctx, `${l} ${v}`, cx + widths[i] / 2, y + 14, 16, color);
    cx += widths[i] + 6;
  });
}

// ---------- background: sunken volcanic palace ----------
function background(ctx, t, act = 1, dim = 0) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  if (act === 2) { sky.addColorStop(0, '#0a1518'); sky.addColorStop(0.55, '#12262a'); sky.addColorStop(1, '#1c1410'); }
  else if (act === 3) { sky.addColorStop(0, '#160b08'); sky.addColorStop(0.55, '#2a130c'); sky.addColorStop(1, '#1c0f0a'); }
  else { sky.addColorStop(0, '#120d0c'); sky.addColorStop(0.55, '#201612'); sky.addColorStop(1, '#180f0b'); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // ember moon / furnace glow
  const glow = ctx.createRadialGradient(1240, 150, 10, 1240, 150, 420);
  glow.addColorStop(0, 'rgba(255,150,60,0.5)');
  glow.addColorStop(0.25, 'rgba(255,110,40,0.22)');
  glow.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(700, 0, 900, 620);
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.arc(1240, 150, 46, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(198,80,30,0.55)';
  ctx.beginPath(); ctx.arc(1222, 138, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1258, 166, 6, 0, Math.PI * 2); ctx.fill();

  palaceLayer(ctx, 560, 'rgba(38,52,54,0.75)', 1, t);   // far teal silhouettes
  palaceLayer(ctx, 640, 'rgba(22,15,13,0.92)', 1.35, t); // near charcoal

  // floor with lava cracks
  const floor = ctx.createLinearGradient(0, 640, 0, H);
  floor.addColorStop(0, 'rgba(30,20,16,0.9)');
  floor.addColorStop(1, '#0d0908');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 640, W, H - 640);
  ctx.strokeStyle = 'rgba(255,110,40,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = 672 + i * 27;
    ctx.beginPath();
    let x = (i * 173) % 300 - 60;
    ctx.moveTo(x, y);
    while (x < W + 60) { x += 90 + ((i * 37 + x) % 70); ctx.lineTo(x, y + ((x * 7 + i * 13) % 11) - 5); }
    ctx.globalAlpha = 0.16 + 0.1 * Math.sin(t * 1.4 + i);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (act === 2) { // waterline sheen
    ctx.fillStyle = 'rgba(63,160,143,0.13)';
    ctx.fillRect(0, 618, W, 26);
    ctx.fillStyle = 'rgba(99,214,189,0.35)';
    ctx.fillRect(0, 618, W, 2);
  }

  // drifting ash
  for (let i = 0; i < 90; i++) {
    const speed = 12 + (i % 7) * 5;
    const x = ((i * 197.3 + t * speed * 0.6) % (W + 40)) - 20;
    const y = ((i * 131.7 + t * speed) % (H + 20)) - 10;
    const s = 1 + (i % 3);
    ctx.fillStyle = i % 5 === 0 ? 'rgba(255,160,80,0.8)' : 'rgba(216,201,168,0.45)';
    ctx.beginPath(); ctx.arc(x + Math.sin(t + i) * 8, y, s, 0, Math.PI * 2); ctx.fill();
  }

  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 1080);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  if (dim) { ctx.fillStyle = `rgba(5,3,2,${dim})`; ctx.fillRect(0, 0, W, H); }
}

function palaceLayer(ctx, baseY, color, scale, t) {
  ctx.fillStyle = color;
  // towers + domes skyline (deterministic shapes)
  const towers = [
    [60, 300, 90], [210, 420, 70], [360, 260, 120], [560, 470, 80],
    [720, 330, 130], [930, 440, 76], [1080, 280, 110], [1290, 480, 84], [1450, 350, 120],
  ];
  for (const [x, hgt, w] of towers) {
    const h = hgt * scale * 0.82;
    ctx.fillRect(x, baseY - h, w, h + 260);
    // dome
    ctx.beginPath();
    ctx.arc(x + w / 2, baseY - h, w * 0.62, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x + w / 2 - 3, baseY - h - w * 0.62 - 34, 6, 38); // spire
    // arched glowing windows
    for (let wy = baseY - h + 46; wy < baseY + 120; wy += 64) {
      for (let wx = x + 16; wx < x + w - 14; wx += 34) {
        const lit = ((wx * 7 + wy * 13) % 5) !== 0;
        ctx.fillStyle = lit ? 'rgba(255,150,60,0.75)' : 'rgba(0,0,0,0.5)';
        ctx.beginPath();
        ctx.moveTo(wx, wy + 26);
        ctx.lineTo(wx, wy + 8);
        ctx.arc(wx + 7, wy + 8, 7, Math.PI, 0);
        ctx.lineTo(wx + 14, wy + 26);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = color;
      }
    }
  }
  // grand arch bridge
  ctx.fillRect(0, baseY + 118, W, 16);
  for (let x = 40; x < W; x += 190) {
    ctx.beginPath();
    ctx.arc(x + 70, baseY + 196, 62, Math.PI, 0);
    ctx.lineTo(x + 132, baseY + 260);
    ctx.lineTo(x + 8, baseY + 260);
    ctx.closePath();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 0.0; // keep silhouette solid; arch suggested by rim below
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(255,140,60,0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x + 70, baseY + 196, 62, Math.PI, 0); ctx.stroke();
  }
}

// ---------- figures ----------
function figure(ctx, art, x, y, s, hue, t, flash) {
  // y = ground line; s = scale (1 ≈ 280px tall)
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const body = flash ? '#e8d8c8' : '#1d1512';
  const rim = hue;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(0, 6, 86, 16, 0, 0, Math.PI * 2); ctx.fill();
  const bob = Math.sin(t * 2 + x * 0.01) * 3;
  ctx.translate(0, bob);
  ctx.lineWidth = 3;

  const robe = (wTop, wBot, hgt, col = body) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-wTop, -hgt);
    ctx.lineTo(wTop, -hgt);
    ctx.lineTo(wBot, 0);
    ctx.lineTo(-wBot, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rim; ctx.stroke();
  };
  const head = (cy, r, hood = true) => {
    if (hood) {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.arc(0, cy, r + 9, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(r + 4, cy + r + 16); ctx.lineTo(-r - 4, cy + r + 16); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rim; ctx.stroke();
    }
    ctx.fillStyle = flash ? '#fff' : '#0a0706';
    ctx.beginPath(); ctx.arc(0, cy, r, 0, Math.PI * 2); ctx.fill();
    // ember eyes
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(-r * 0.36, cy - 1, 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.36, cy - 1, 3.2, 0, Math.PI * 2); ctx.fill();
  };
  const crown = (cy, w, col = COL.gold) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(-w, cy); ctx.lineTo(-w, cy - 26); ctx.lineTo(-w * 0.45, cy - 10);
    ctx.lineTo(0, cy - 38); ctx.lineTo(w * 0.45, cy - 10); ctx.lineTo(w, cy - 26); ctx.lineTo(w, cy);
    ctx.closePath(); ctx.fill();
  };
  const sword = (x0, y0, len, ang, col = COL.steel) => {
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(ang);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(0, -len); ctx.lineTo(4, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = COL.gold; ctx.fillRect(-14, 0, 28, 6);
    ctx.fillRect(-3, 6, 6, 20);
    ctx.restore();
  };
  const staff = (x0, orbCol) => {
    ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0, -215); ctx.stroke();
    const g = ctx.createRadialGradient(x0, -228, 2, x0, -228, 30);
    g.addColorStop(0, orbCol); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x0, -228, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = orbCol;
    ctx.beginPath(); ctx.arc(x0, -228, 10, 0, Math.PI * 2); ctx.fill();
  };
  const cracks = () => {
    ctx.strokeStyle = 'rgba(255,122,38,0.85)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-18, -150); ctx.lineTo(-6, -112); ctx.lineTo(-20, -78);
    ctx.moveTo(22, -168); ctx.lineTo(12, -128); ctx.lineTo(26, -96);
    ctx.moveTo(0, -60); ctx.lineTo(-10, -28);
    ctx.stroke();
  };

  switch (art) {
    case 'vespera': {
      robe(34, 62, 205, '#123330');
      ctx.strokeStyle = COL.tealBright; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-34, -205); ctx.lineTo(0, -120); ctx.lineTo(34, -205); ctx.stroke();
      head(-232, 24);
      crown(-252, 26, COL.gold);
      // ledger book + quill
      ctx.fillStyle = '#5d3418'; ctx.fillRect(-58, -138, 52, 66);
      ctx.fillStyle = COL.parchment; ctx.fillRect(-53, -133, 42, 56);
      ctx.strokeStyle = COL.faint; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-48, -120 + i * 12); ctx.lineTo(-16, -120 + i * 12); ctx.stroke(); }
      ctx.fillStyle = COL.parchment;
      ctx.beginPath(); ctx.moveTo(38, -150); ctx.quadraticCurveTo(84, -196, 78, -238); ctx.quadraticCurveTo(48, -206, 34, -162); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = COL.gold; ctx.stroke();
      break;
    }
    case 'hound': {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(0, -78, 88, 44, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rim; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(84, -116, 36, 26, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // snout + ears + tail + legs
      ctx.beginPath(); ctx.moveTo(108, -108); ctx.lineTo(146, -96); ctx.lineTo(108, -86); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(58, -138); ctx.lineTo(48, -178); ctx.lineTo(80, -146); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = body; ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(-84, -96); ctx.quadraticCurveTo(-132, -130, -126, -176); ctx.stroke();
      ctx.lineWidth = 15;
      for (const lx of [-58, -30, 44, 70]) { ctx.beginPath(); ctx.moveTo(lx, -48); ctx.lineTo(lx + (lx < 0 ? -6 : 8), 0); ctx.stroke(); }
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(92, -122, 4, 0, Math.PI * 2); ctx.fill();
      // flame mane
      ctx.fillStyle = 'rgba(255,110,40,0.9)';
      for (let i = 0; i < 5; i++) {
        const fx = 30 - i * 26;
        ctx.beginPath(); ctx.moveTo(fx, -116); ctx.quadraticCurveTo(fx - 8, -158 - (i % 2) * 18, fx + 12, -120); ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'golem': case 'sentinel': {
      ctx.fillStyle = body;
      rr(ctx, -72, -218, 144, 150, 18); ctx.fill();
      ctx.strokeStyle = rim; ctx.lineWidth = 4; rr(ctx, -72, -218, 144, 150, 18); ctx.stroke();
      rr(ctx, -34, -272, 68, 58, 10); ctx.fillStyle = body; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(-22, -248, 14, 6); ctx.fillRect(8, -248, 14, 6);
      ctx.fillStyle = body;
      rr(ctx, -118, -210, 42, 150, 16); ctx.fill(); ctx.stroke();
      rr(ctx, 76, -210, 42, 150, 16); ctx.fill(); ctx.stroke();
      rr(ctx, -62, -72, 48, 72, 10); ctx.fill(); ctx.stroke();
      rr(ctx, 14, -72, 48, 72, 10); ctx.fill(); ctx.stroke();
      // furnace core
      const g = ctx.createRadialGradient(0, -150, 4, 0, -150, 52);
      g.addColorStop(0, '#ffd98a'); g.addColorStop(0.5, '#ff7a26'); g.addColorStop(1, 'rgba(255,77,28,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, -150, 52, 0, Math.PI * 2); ctx.fill();
      cracks();
      break;
    }
    case 'wraith': {
      ctx.fillStyle = flash ? '#e8d8c8' : 'rgba(24,30,40,0.92)';
      ctx.beginPath();
      ctx.moveTo(-52, -60);
      ctx.quadraticCurveTo(-66, -200, 0, -238);
      ctx.quadraticCurveTo(66, -200, 52, -60);
      for (let i = 0; i < 5; i++) ctx.lineTo(40 - i * 20, -34 - (i % 2) * 26);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();
      head(-206, 24, false);
      ctx.strokeStyle = rim; ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(-48, -150); ctx.quadraticCurveTo(-96, -120, -104, -76); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(48, -150); ctx.quadraticCurveTo(96, -120, 104, -76); ctx.stroke();
      break;
    }
    case 'serpent': {
      ctx.strokeStyle = body; ctx.lineWidth = 44; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-96, -18); ctx.quadraticCurveTo(90, -6, 60, -70); ctx.stroke();
      ctx.lineWidth = 36;
      ctx.beginPath(); ctx.moveTo(60, -70); ctx.quadraticCurveTo(-40, -110, 6, -168); ctx.stroke();
      ctx.lineWidth = 28;
      ctx.beginPath(); ctx.moveTo(6, -168); ctx.quadraticCurveTo(40, -216, 78, -224); ctx.stroke();
      ctx.strokeStyle = rim; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-96, -38); ctx.quadraticCurveTo(90, -26, 60, -88); ctx.stroke();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.ellipse(96, -228, 34, 22, 0.25, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rim; ctx.stroke();
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(104, -236, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COL.flame; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(126, -220); ctx.lineTo(152, -214); ctx.moveTo(152, -214); ctx.lineTo(164, -222); ctx.moveTo(152, -214); ctx.lineTo(164, -206); ctx.stroke();
      cracks();
      break;
    }
    case 'priest': case 'curator': {
      robe(36, 70, 212);
      head(-238, 25);
      if (art === 'curator') crown(-262, 34);
      staff(74, hue === '#5f7a72' ? '#63d6bd' : '#ff9a3c');
      cracks();
      break;
    }
    case 'queen': {
      robe(38, 84, 226, '#0f2c2c');
      head(-254, 26);
      crown(-278, 36, COL.tealBright);
      staff(-82, '#63d6bd');
      ctx.strokeStyle = 'rgba(99,214,189,0.6)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-84, -8); ctx.quadraticCurveTo(0, 12, 84, -8); ctx.stroke();
      break;
    }
    case 'king': {
      robe(46, 92, 248, '#241109');
      // great cape
      ctx.fillStyle = 'rgba(120,30,16,0.85)';
      ctx.beginPath(); ctx.moveTo(-46, -248); ctx.lineTo(-128, 0); ctx.lineTo(-52, 0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(46, -248); ctx.lineTo(128, 0); ctx.lineTo(52, 0); ctx.closePath(); ctx.fill();
      head(-276, 28);
      crown(-304, 44, COL.emberHot);
      sword(86, -150, 190, 0.5, '#ffb347');
      cracks();
      break;
    }
    case 'executioner': {
      robe(42, 68, 216);
      head(-242, 26);
      // great axe
      ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(78, -40); ctx.lineTo(104, -262); ctx.stroke();
      ctx.fillStyle = COL.gold;
      ctx.beginPath(); ctx.moveTo(104, -262); ctx.quadraticCurveTo(176, -238, 168, -176); ctx.quadraticCurveTo(128, -196, 100, -196); ctx.closePath(); ctx.fill();
      cracks();
      break;
    }
    case 'admiral': case 'chancellor': case 'duelist': case 'knight': default: {
      robe(38, 64, 208);
      head(-234, 25);
      if (art === 'knight') {
        ctx.fillStyle = hue;
        ctx.beginPath(); ctx.arc(0, -240, 34, Math.PI, 0); ctx.fill();
        ctx.fillRect(-34, -242, 68, 10);
        ctx.fillStyle = COL.flame;
        ctx.beginPath(); ctx.moveTo(0, -274); ctx.quadraticCurveTo(30, -300, 44, -282); ctx.quadraticCurveTo(18, -268, 0, -262); ctx.closePath(); ctx.fill();
        // shield
        ctx.fillStyle = '#2c2018';
        ctx.beginPath(); ctx.moveTo(-96, -196); ctx.lineTo(-34, -196); ctx.lineTo(-34, -118); ctx.quadraticCurveTo(-65, -82, -96, -118); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = COL.gold; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = COL.ember;
        ctx.beginPath(); ctx.arc(-65, -150, 13, 0, Math.PI * 2); ctx.fill();
      }
      if (art === 'admiral') { crown(-258, 32, COL.tealBright); }
      if (art === 'chancellor') { crown(-258, 30, COL.gold); }
      if (art === 'duelist') {
        ctx.fillStyle = hue;
        ctx.beginPath(); ctx.ellipse(0, -258, 52, 10, -0.12, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(-26, -292, 52, 36);
      }
      sword(72, -140, art === 'duelist' ? 168 : 138, 0.42);
      cracks();
      break;
    }
  }
  ctx.restore();
}

// ---------- card art motifs ----------
function motif(ctx, art, cx, cy, s, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  const flame = (x, y, h) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x - h * 0.42, y - h * 0.45, x, y - h);
    ctx.quadraticCurveTo(x + h * 0.42, y - h * 0.45, x, y);
    ctx.fill();
  };
  const shield = () => {
    ctx.beginPath();
    ctx.moveTo(-30, -36); ctx.lineTo(30, -36); ctx.lineTo(30, 6);
    ctx.quadraticCurveTo(30, 34, 0, 46);
    ctx.quadraticCurveTo(-30, 34, -30, 6);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -36); ctx.lineTo(0, 40); ctx.moveTo(-30, -8); ctx.lineTo(30, -8); ctx.stroke();
  };
  const bell = () => {
    ctx.beginPath();
    ctx.moveTo(-30, 30); ctx.quadraticCurveTo(-30, -28, 0, -34);
    ctx.quadraticCurveTo(30, -28, 30, 30);
    ctx.lineTo(38, 40); ctx.lineTo(-38, 40); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 52, 8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -48); ctx.stroke();
  };
  const quill = () => {
    ctx.beginPath();
    ctx.moveTo(-26, 40); ctx.quadraticCurveTo(30, 6, 34, -46);
    ctx.quadraticCurveTo(-6, -22, -20, 26); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-26, 40); ctx.lineTo(26, -34); ctx.stroke();
  };
  const crownM = () => {
    ctx.beginPath();
    ctx.moveTo(-38, 30); ctx.lineTo(-38, -22); ctx.lineTo(-14, 2); ctx.lineTo(0, -36);
    ctx.lineTo(14, 2); ctx.lineTo(38, -22); ctx.lineTo(38, 30); ctx.closePath(); ctx.stroke();
  };
  const eye = () => {
    ctx.beginPath(); ctx.ellipse(0, 0, 42, 24, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
  };
  const book = () => {
    ctx.strokeRect(-32, -40, 64, 80);
    ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, 40); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.moveTo(-24, -22 + i * 16); ctx.lineTo(-7, -22 + i * 16); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -22 + i * 16); ctx.lineTo(24, -22 + i * 16); ctx.stroke();
    }
  };
  switch (art) {
    case 'ward': case 'aegis': case 'wall': case 'veil': shield(); break;
    case 'bell': case 'lastbell': bell(); break;
    case 'quill': case 'flense': case 'draft': case 'note': quill(); break;
    case 'crown': case 'coronation': case 'throne': crownM(); break;
    case 'heart': case 'phoenix':
      ctx.beginPath();
      ctx.moveTo(0, 42);
      ctx.bezierCurveTo(-52, 6, -34, -40, 0, -16);
      ctx.bezierCurveTo(34, -40, 52, 6, 0, 42);
      ctx.stroke(); flame(0, 14, 44); break;
    case 'spear': case 'rapier': case 'duel': case 'riposte': case 'guillotine': case 'shard':
      ctx.beginPath(); ctx.moveTo(-30, 42); ctx.lineTo(26, -42); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, -46); ctx.lineTo(34, -30); ctx.lineTo(18, -16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-38, 30); ctx.lineTo(-16, 50); ctx.stroke(); break;
    case 'index': case 'catalogue': case 'archive': case 'ledger': book(); break;
    case 'seal': case 'brand': case 'verdict':
      ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
      flame(0, 16, 36); break;
    case 'choir': case 'psalm': case 'breath': case 'smoke':
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 28, 40);
        ctx.quadraticCurveTo(i * 28 - 16, 0, i * 28, -40);
        ctx.stroke();
      } break;
    case 'ink': case 'oil':
      ctx.beginPath(); ctx.moveTo(0, -46); ctx.quadraticCurveTo(34, 6, 26, 30);
      ctx.quadraticCurveTo(14, 48, 0, 48); ctx.quadraticCurveTo(-14, 48, -26, 30);
      ctx.quadraticCurveTo(-34, 6, 0, -46); ctx.stroke(); break;
    case 'eye': eye(); break;
    default: // flames for attacks & fire
      flame(0, 42, 88);
      ctx.fillStyle = 'rgba(255,220,150,0.9)';
      flame(0, 40, 50);
      break;
  }
  ctx.restore();
}

function drawCard(ctx, x, y, w, h, card, opts = {}) {
  const def = cardDef(card);
  const k = w / 188;
  const hov = opts.hover;
  ctx.save();
  if (opts.dim) ctx.globalAlpha = 0.55;
  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  rr(ctx, x + 5, y + 8, w, h, 14 * k); ctx.fill();
  // body
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, '#2e211a');
  grad.addColorStop(0.5, '#1e1511');
  grad.addColorStop(1, '#150e0b');
  ctx.fillStyle = grad;
  rr(ctx, x, y, w, h, 14 * k); ctx.fill();
  ctx.strokeStyle = opts.selected ? COL.emberHot : RARITY_COL[def.rarity];
  ctx.lineWidth = opts.selected ? 4 : 2.5;
  rr(ctx, x, y, w, h, 14 * k); ctx.stroke();
  // art window
  const ax = x + 10 * k, ay = y + 44 * k, aw = w - 20 * k, ah = 92 * k;
  const ag = ctx.createRadialGradient(x + w / 2, ay + ah / 2, 6, x + w / 2, ay + ah / 2, aw * 0.75);
  ag.addColorStop(0, def.type === 'Attack' ? '#5a2413' : def.type === 'Skill' ? '#123c36' : '#33204d');
  ag.addColorStop(1, '#120c0a');
  ctx.fillStyle = ag;
  rr(ctx, ax, ay, aw, ah, 9 * k); ctx.fill();
  ctx.strokeStyle = 'rgba(232,200,122,0.4)'; ctx.lineWidth = 1.5;
  rr(ctx, ax, ay, aw, ah, 9 * k); ctx.stroke();
  // mini palace in art window
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(ax + 8 * k, ay + ah - 26 * k, 20 * k, 26 * k);
  ctx.fillRect(ax + aw - 28 * k, ay + ah - 34 * k, 20 * k, 34 * k);
  ctx.beginPath(); ctx.arc(ax + 18 * k, ay + ah - 26 * k, 12 * k, Math.PI, 0); ctx.fill();
  ctx.beginPath(); ctx.arc(ax + aw - 18 * k, ay + ah - 34 * k, 12 * k, Math.PI, 0); ctx.fill();
  motif(ctx, def.art, x + w / 2, ay + ah / 2 + 4 * k, 0.78 * k,
    def.type === 'Attack' ? '#ffb347' : def.type === 'Skill' ? '#63d6bd' : '#c9a6ff');
  // name
  const name = def.name + (card.up ? '+' : '');
  let nameSize = 21 * k;
  ctx.font = `700 ${nameSize}px ${FONT_DISPLAY}`;
  while (ctx.measureText(name).width > w - 62 * k && nameSize > 12 * k) {
    nameSize -= 1;
    ctx.font = `700 ${nameSize}px ${FONT_DISPLAY}`;
  }
  txt(ctx, name, x + 52 * k + (w - 60 * k) / 2, y + 23 * k, nameSize, card.up ? COL.emberHot : COL.parchment, 'center', FONT_DISPLAY);
  // cost orb
  const cost = cardCost(card);
  const cg = ctx.createRadialGradient(x + 22 * k, y + 20 * k, 2, x + 24 * k, y + 24 * k, 24 * k);
  cg.addColorStop(0, '#ffd98a'); cg.addColorStop(0.55, '#ff7a26'); cg.addColorStop(1, '#a83c10');
  ctx.fillStyle = opts.unaffordable ? '#5a4a42' : cg;
  ctx.beginPath(); ctx.arc(x + 24 * k, y + 24 * k, 21 * k, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = COL.parchment; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x + 24 * k, y + 24 * k, 21 * k, 0, Math.PI * 2); ctx.stroke();
  txt(ctx, String(cost), x + 24 * k, y + 25 * k, 27 * k, opts.unaffordable ? '#c9b8a8' : '#2a1408');
  // type strip
  ctx.fillStyle = TYPE_COL[def.type];
  rr(ctx, x + 10 * k, y + 142 * k, w - 20 * k, 24 * k, 6 * k); ctx.fill();
  txt(ctx, `${def.type} · ${def.rarity.toUpperCase()}`, x + w / 2, y + 155 * k, 15.5 * k, '#fff3da');
  // rules text
  const body = card.up ? def.upText : def.text;
  const lines = wrap(ctx, body, w - 28 * k, 17.5 * k);
  lines.slice(0, 4).forEach((ln, i) => {
    txt(ctx, ln, x + w / 2, y + 188 * k + i * 22 * k, 17.5 * k, COL.bone, 'center', FONT_UI, 600);
  });
  if (opts.keyLabel) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    rr(ctx, x + w - 34 * k, y + h - 32 * k, 26 * k, 24 * k, 6 * k); ctx.fill();
    txt(ctx, opts.keyLabel, x + w - 21 * k, y + h - 19 * k, 16 * k, COL.gold);
  }
  ctx.restore();
  return { x, y, w, h };
}

// ---------- HUD ----------
function topBar(ctx, G) {
  const run = G.run;
  ctx.fillStyle = 'rgba(10,7,6,0.88)';
  ctx.fillRect(0, 0, W, 58);
  ctx.fillStyle = COL.goldDim;
  ctx.fillRect(0, 58, W, 2);
  txt(ctx, ACT_NAMES[run.act - 1], 26, 30, 25, COL.gold, 'left', FONT_DISPLAY);
  txt(ctx, `Floor ${run.roomsCleared + 1}  ·  Rooms cleared ${run.roomsCleared}`, 430, 30, 20, COL.bone, 'left');
  // HP
  txt(ctx, 'VESPERA', 838, 30, 17, COL.muted, 'right');
  hpBar(ctx, 850, 15, 230, 30, run.hp, run.maxHp, `${run.hp} / ${run.maxHp} HP`);
  txt(ctx, `◉ ${run.gold} gold`, 1110, 30, 23, COL.emberHot, 'left');
  txt(ctx, `▦ ${run.deck.length} cards`, 1286, 30, 23, COL.parchment, 'left');
  txt(ctx, `Seed ${G.seed}`, 1568, 30, 17, COL.faint, 'right');
}
function relicRow(ctx, G, x, y, maxW) {
  const run = G.run;
  if (!run.relics.length) {
    txt(ctx, 'No relics yet', x, y + 16, 16, COL.faint, 'left', FONT_UI, 600);
    return;
  }
  let cx = x;
  for (const id of run.relics) {
    const r = RELIC_BY_ID[id];
    ctx.font = `700 15px ${FONT_UI}`;
    const w = ctx.measureText(r.name).width + 44;
    if (cx + w > x + maxW) { txt(ctx, `+${run.relics.length} relics`, cx + 4, y + 16, 15, COL.gold, 'left'); break; }
    ctx.fillStyle = 'rgba(16,11,9,0.88)';
    rr(ctx, cx, y, w, 32, 16); ctx.fill();
    ctx.strokeStyle = COL.goldDim; ctx.lineWidth = 1.5;
    rr(ctx, cx, y, w, 32, 16); ctx.stroke();
    motif(ctx, r.icon === 'coin' ? 'seal' : r.icon, cx + 17, y + 16, 0.3, COL.gold);
    txt(ctx, r.name, cx + 34, y + 17, 15, COL.parchment, 'left');
    cx += w + 8;
  }
}

// ---------- screens ----------
function drawTitle(ctx, G, t) {
  background(ctx, t, 1);
  figure(ctx, 'vespera', 245, 760, 1.55, COL.teal, t, false);
  figure(ctx, 'king', 1375, 780, 1.5, COL.ember, t, false);
  txt(ctx, 'THE SUNKEN PALACE AWAITS', W / 2, 108, 24, COL.tealBright, 'center', FONT_UI, 700);
  ctx.save();
  ctx.shadowColor = 'rgba(255,110,40,0.65)'; ctx.shadowBlur = 34;
  txt(ctx, 'CINDER COURT', W / 2, 196, 118, COL.parchment, 'center', FONT_DISPLAY, 900);
  ctx.restore();
  txt(ctx, '— The Ashen Deck —', W / 2, 272, 44, COL.emberHot, 'center', FONT_DISPLAY, 700);
  const lines = wrap(ctx,
    'Vespera Quill, last archivist of the volcanic palace, climbs 3 acts of ash and floodwater to ring the Last Bell. Build a deck. Burn the court down, politely.',
    880, 23);
  lines.forEach((ln, i) => txt(ctx, ln, W / 2, 330 + i * 32, 23, COL.bone, 'center', FONT_UI, 600));
  button(ctx, G, W / 2 - 230, 452, 460, 84, 'Begin the Ascent', 'begin', null, { size: 36 });
  // stat chips
  const stats = [['40', 'unique cards'], ['18', 'foes · 3 bosses'], ['3', 'acts · 27 rooms'], ['14', 'relics']];
  stats.forEach(([n, l], i) => {
    const x = W / 2 - 440 + i * 226;
    panel(ctx, x, 578, 206, 96);
    txt(ctx, n, x + 103, 612, 44, COL.emberHot, 'center', FONT_DISPLAY, 900);
    txt(ctx, l, x + 103, 652, 18, COL.muted);
  });
  panel(ctx, W / 2 - 470, 706, 940, 128);
  txt(ctx, 'HOW TO PLAY', W / 2, 734, 19, COL.gold);
  txt(ctx, 'Click a card, then click its target.  Keys 1–5 select · E / Space ends turn · M views map', W / 2, 770, 21, COL.parchment, 'center', FONT_UI, 600);
  txt(ctx, 'Read enemy intent above their heads. Burn ticks each turn · Ward blocks · Vulnerable +50% · Weak −25%', W / 2, 804, 19, COL.muted, 'center', FONT_UI, 600);
  txt(ctx, `Seed ${G.seed} — add ?seed=123 to the address for a different palace`, W / 2, 872, 16, COL.faint, 'center', FONT_UI, 600);
}

function drawMap(ctx, G, t) {
  const run = G.run;
  background(ctx, t, run.act, 0.25);
  topBar(ctx, G);
  txt(ctx, ACT_NAMES[run.act - 1].toUpperCase(), 670, 96, 34, COL.parchment, 'center', FONT_DISPLAY, 900);
  const map = run.map;
  // edges
  for (const n of map.nodes) {
    for (const nid of n.next) {
      const m = map.byId[nid];
      const walked = run.visited.includes(n.id) && (run.visited.includes(m.id) || run.current === m.id);
      const open = run.current === n.id && run.available.includes(m.id);
      ctx.strokeStyle = walked ? COL.emberHot : open ? 'rgba(255,179,71,0.9)' : 'rgba(176,154,125,0.35)';
      ctx.lineWidth = walked || open ? 4 : 2;
      ctx.setLineDash(walked || open ? [] : [6, 7]);
      ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // nodes
  for (const n of map.nodes) {
    const isBoss = n.type === 'boss';
    const r = isBoss ? 38 : 24;
    const visited = run.visited.includes(n.id);
    const current = run.current === n.id;
    const available = !G.peekMap && run.available.includes(n.id);
    const pulse = available ? 1 + Math.sin(t * 4) * 0.08 : 1;
    if (available) {
      ctx.fillStyle = 'rgba(255,150,60,0.25)';
      ctx.beginPath(); ctx.arc(n.x, n.y, r * 1.55 * pulse, 0, Math.PI * 2); ctx.fill();
    }
    const grad = ctx.createRadialGradient(n.x - 8, n.y - 10, 4, n.x, n.y, r);
    grad.addColorStop(0, visited ? '#7a4a22' : '#33241b');
    grad.addColorStop(1, '#17100d');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(n.x, n.y, r * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = current ? '#fff3da' : available ? COL.emberHot : visited ? COL.ember : NODE_COL[n.type];
    ctx.lineWidth = current || available ? 4 : 2.5;
    ctx.beginPath(); ctx.arc(n.x, n.y, r * pulse, 0, Math.PI * 2); ctx.stroke();
    nodeIcon(ctx, n.type, n.x, n.y, isBoss ? 1.25 : 0.9, visited ? COL.emberHot : NODE_COL[n.type]);
    if (visited) txt(ctx, '✓', n.x - r - 2, n.y - r + 2, 20, COL.tealBright);
    if (current) {
      ctx.strokeStyle = COL.emberHot; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 7, 0, Math.PI * 2); ctx.stroke();
      txt(ctx, '▼ VESPERA', n.x, n.y + r + 11, 14, COL.emberHot);
    } else {
      const label = isBoss && run.act === 3 ? 'FINAL BOSS' : NODE_LABEL[n.type];
      txt(ctx, label, n.x, n.y + r + 13, isBoss ? 19 : 14.5,
        available ? COL.parchment : isBoss && run.act === 3 ? COL.emberHot : COL.muted);
    }
    if (available) hit(G, n.x - r - 8, n.y - r - 8, (r + 8) * 2, (r + 8) * 2, 'node', n.id);
  }
  // side panel
  panel(ctx, 1130, 120, 420, 560);
  txt(ctx, 'THE ASCENT', 1340, 156, 26, COL.gold, 'center', FONT_DISPLAY, 900);
  const rows = [
    ['Act', `${run.act} of 3 — ${ACT_SHORT[run.act - 1]}`],
    ['Rooms cleared', String(run.roomsCleared)],
    ['Health', `${run.hp} / ${run.maxHp} HP`],
    ['Gold', `${run.gold}`],
    ['Deck', `${run.deck.length} cards`],
    ['Relics', `${run.relics.length}`],
    ['Foes felled', `${run.kills}`],
    ['Score so far', `${score(run)}`],
  ];
  rows.forEach(([l, v], i) => {
    const y = 200 + i * 40;
    txt(ctx, l, 1162, y, 19, COL.muted, 'left', FONT_UI, 600);
    txt(ctx, v, 1518, y, 20, COL.parchment, 'right');
  });
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(1162, 528); ctx.lineTo(1518, 528); ctx.stroke();
  txt(ctx, 'LEGEND', 1340, 556, 18, COL.gold);
  const legend = ['battle', 'elite', 'event', 'rest', 'shop', 'treasure', '', 'boss'];
  legend.forEach((type, i) => {
    if (!type) return;
    const x = 1178 + (i % 4) * 100, y = 596 + Math.floor(i / 4) * 52;
    nodeIcon(ctx, type, x, y, 0.62, NODE_COL[type]);
    txt(ctx, NODE_LABEL[type], x + 22, y + 1, 15, COL.bone, 'left', FONT_UI, 600);
  });
  relicRow(ctx, G, 40, 812, 1020);
  if (G.peekMap) {
    button(ctx, G, 1130, 706, 420, 64, 'Back to Battle  (M)', 'closeMap', null, { size: 26 });
  } else {
    txt(ctx, G.message || 'Choose the next room.', 670, 868, 22, COL.emberHot, 'center', FONT_DISPLAY, 700);
  }
}

function nodeIcon(ctx, type, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  if (type === 'battle') {
    ctx.beginPath(); ctx.moveTo(-14, 14); ctx.lineTo(12, -14); ctx.moveTo(14, 14); ctx.lineTo(-12, -14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-18, 6); ctx.lineTo(-8, 16); ctx.moveTo(18, 6); ctx.lineTo(8, 16); ctx.stroke();
  } else if (type === 'elite') {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 4 / 5);
      const px = Math.cos(a) * 17, py = Math.sin(a) * 17;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
  } else if (type === 'event') {
    txt(ctx, '?', 0, 2, 34, color, 'center', FONT_DISPLAY, 900);
  } else if (type === 'rest') {
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.quadraticCurveTo(-16, 2, -6, -12);
    ctx.quadraticCurveTo(-2, -4, 2, -20);
    ctx.quadraticCurveTo(14, -4, 8, 8);
    ctx.quadraticCurveTo(5, 16, 0, 16);
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(16, 20); ctx.stroke();
  } else if (type === 'shop') {
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    txt(ctx, '◉', 0, 1, 20, color);
  } else if (type === 'treasure') {
    ctx.strokeRect(-17, -8, 34, 24);
    ctx.beginPath(); ctx.arc(0, -8, 17, Math.PI, 0); ctx.stroke();
    ctx.fillRect(-3, -2, 6, 10);
  } else if (type === 'boss') {
    ctx.beginPath();
    ctx.moveTo(-22, 16); ctx.lineTo(-22, -12); ctx.lineTo(-8, 2); ctx.lineTo(0, -22);
    ctx.lineTo(8, 2); ctx.lineTo(22, -12); ctx.lineTo(22, 16); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function intentLabel(it, e) {
  switch (it.kind) {
    case 'attack': {
      const v = it.value + e.strength;
      return { text: it.hits ? `ATK ${v}×${it.hits}` : `ATK ${v}`, color: '#ff8a5c', icon: 'sword' };
    }
    case 'ward': return { text: `WARD ${it.value}`, color: '#63d6bd', icon: 'shield' };
    case 'buff': return { text: `STR +${it.value}`, color: '#e8c87a', icon: 'up' };
    case 'hex': return { text: `HEX ${it.value}`, color: '#c9a6ff', icon: 'hex' };
    case 'burn': return { text: `BURN ${it.value}`, color: '#ffb347', icon: 'flame' };
    case 'summon': return { text: 'SUMMON', color: '#ff6a9a', icon: 'plus' };
    default: return { text: it.kind.toUpperCase(), color: COL.bone, icon: 'hex' };
  }
}

function drawCombat(ctx, G, t) {
  const run = G.run, c = G.combat;
  background(ctx, t, run.act);
  topBar(ctx, G);
  relicRow(ctx, G, 26, 68, 900);
  txt(ctx, `Turn ${c.turn}`, 1546, 84, 21, COL.gold, 'right', FONT_DISPLAY, 900);
  const lastLog = c.log[c.log.length - 1];
  if (lastLog) txt(ctx, lastLog, 26, 124, 20, COL.bone, 'left', FONT_UI, 600);

  // player
  figure(ctx, 'vespera', PLAYER_POS.x, PLAYER_POS.y + 118, 1.02, COL.teal, t, false);
  txt(ctx, 'VESPERA QUILL', PLAYER_POS.x, PLAYER_POS.y + 136, 21, COL.parchment, 'center', FONT_DISPLAY, 900);
  hpBar(ctx, PLAYER_POS.x - 130, PLAYER_POS.y + 150, 260, 30, run.hp, run.maxHp, `${run.hp} / ${run.maxHp} HP`);
  statusChips(ctx, PLAYER_POS.x, PLAYER_POS.y + 182, [
    ['WARD', c.block, COL.tealBright], ['BURN', c.burn, COL.ember],
    ['VULN', c.vuln, COL.violet], ['WEAK', c.weak, COL.steel], ['STR', c.strength, COL.gold],
  ]);
  if (c.powers.length) {
    txt(ctx, `Powers: ${c.powers.map(p => ({energy:'Furnace Heart',ward:'Ashen Aegis',burnAll:'Kindling Rite',phoenix:'Phoenix Ledger',crown:'Crown of Cinders',draw:'Eternal Archive'})[p] || p).join(' · ')}`, PLAYER_POS.x, PLAYER_POS.y + 248, 16, COL.violet, 'center', FONT_UI, 600);
  }

  // enemies
  for (const [i, e] of c.enemies.entries()) {
    const s = e.tier === 'boss' ? 1.22 : e.tier === 'elite' ? 1.12 : 0.98;
    const flash = performance.now() - e.flash < 160;
    figure(ctx, e.art, e.x, e.y + 118, s, e.hue, t + i, flash);
    // intent bubble
    const it = intentLabel(enemyIntent(e), e);
    ctx.font = `800 23px ${FONT_UI}`;
    const iw = ctx.measureText(it.text).width + 58;
    const ix = e.x - iw / 2, iy = e.y - 252 * s;
    ctx.fillStyle = 'rgba(10,7,6,0.9)';
    rr(ctx, ix, iy, iw, 42, 21); ctx.fill();
    ctx.strokeStyle = it.color; ctx.lineWidth = 2.5;
    rr(ctx, ix, iy, iw, 42, 21); ctx.stroke();
    motif(ctx, it.icon === 'sword' ? 'spear' : it.icon === 'shield' ? 'ward' : it.icon === 'flame' ? 'blast' : 'seal',
      ix + 26, iy + 21, 0.34, it.color);
    txt(ctx, it.text, ix + iw / 2 + 14, iy + 22, 23, it.color);
    // name + hp
    txt(ctx, e.name.toUpperCase(), e.x, e.y + 136, e.tier === 'normal' ? 20 : 23,
      e.tier === 'boss' ? COL.emberHot : COL.parchment, 'center', FONT_DISPLAY, 900);
    hpBar(ctx, e.x - 130, e.y + 150, 260, 30, e.hp, e.maxHp, `${e.hp} / ${e.maxHp} HP`);
    statusChips(ctx, e.x, e.y + 182, [
      ['WARD', e.block, COL.tealBright], ['BURN', e.burn, COL.ember],
      ['VULN', e.vuln, COL.violet], ['WEAK', e.weak, COL.steel], ['STR', e.strength, COL.gold],
    ]);
    if (c.selected >= 0) {
      ctx.strokeStyle = `rgba(255,179,71,${0.65 + Math.sin(t * 6) * 0.3})`;
      ctx.lineWidth = 3;
      rr(ctx, e.x - 120, e.y - 190, 240, 330, 18); ctx.stroke();
      txt(ctx, 'TARGET', e.x, e.y - 206, 16, COL.emberHot);
    }
    hit(G, e.x - 120, e.y - 220, 240, 360, 'enemy', i);
  }

  // energy orb
  const ex = 150, ey = 718;
  const eg = ctx.createRadialGradient(ex - 16, ey - 18, 6, ex, ey, 66);
  eg.addColorStop(0, '#ffe2a8'); eg.addColorStop(0.5, '#ff8a2e'); eg.addColorStop(1, '#8a2e0c');
  ctx.fillStyle = eg;
  ctx.beginPath(); ctx.arc(ex, ey, 62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = COL.parchment; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(ex, ey, 62, 0, Math.PI * 2); ctx.stroke();
  txt(ctx, `${c.energy}/${c.maxEnergy}`, ex, ey - 6, 46, '#2a1408', 'center', FONT_DISPLAY, 900);
  txt(ctx, 'ENERGY', ex, ey + 30, 16, '#2a1408');
  // piles
  pileChip(ctx, 56, 796, 'DRAW', c.draw.length, COL.tealBright);
  pileChip(ctx, 1372, 796, 'DISCARD', c.discard.length, COL.bone);
  pileChip(ctx, 1372, 734, 'EXHAUST', c.exhaust.length, COL.violet);

  // hand
  const cw = 182, ch = 246, gap = 8;
  const totalW = c.hand.length * cw + (c.hand.length - 1) * gap;
  const x0 = 800 - totalW / 2 + 70;
  c.hand.forEach((card, i) => {
    const x = x0 + i * (cw + gap);
    const selected = c.selected === i;
    const hov = hovered(G, x, 610, cw, ch);
    const y = 610 - (selected ? 30 : hov ? 14 : 0);
    const unaffordable = cardCost(card) > c.energy;
    drawCard(ctx, x, y, cw, ch, card, { selected, hover: hov, dim: unaffordable, unaffordable, keyLabel: String(i + 1) });
    hit(G, x, y, cw, ch, 'card', i);
  });

  button(ctx, G, 1352, 646, 216, 74, 'End Turn ⏎', 'endTurn', null, { size: 29 });
  // footer strip
  ctx.fillStyle = 'rgba(8,5,4,0.92)';
  ctx.fillRect(0, 862, W, 38);
  ctx.fillStyle = COL.goldDim; ctx.fillRect(0, 862, W, 2);
  txt(ctx, c.selected >= 0 ? 'Choose a target — click an enemy, or press the number again to cancel'
    : 'Click card → click target · 1–5 select · E / Space end turn · M map',
    26, 882, 17, COL.muted, 'left', FONT_UI, 600);
  txt(ctx, `${ACT_SHORT[run.act - 1]} · Floor ${run.roomsCleared + 1} · ${run.gold} gold · Deck ${run.deck.length} · Kills ${run.kills}`,
    1574, 882, 17, COL.bone, 'right', FONT_UI, 600);
}
function pileChip(ctx, x, y, label, n, color) {
  ctx.fillStyle = 'rgba(14,10,8,0.92)';
  rr(ctx, x, y, 172, 50, 10); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  rr(ctx, x, y, 172, 50, 10); ctx.stroke();
  txt(ctx, label, x + 16, y + 26, 17, color, 'left');
  txt(ctx, String(n), x + 156, y + 26, 28, COL.parchment, 'right', FONT_DISPLAY, 900);
}

function drawReward(ctx, G, t) {
  const run = G.run, r = G.reward;
  background(ctx, t, run.act, 0.3);
  topBar(ctx, G);
  txt(ctx, r.nodeType === 'boss' ? 'THE FLOOR IS YOURS' : r.nodeType === 'elite' ? 'ELITE FELLED' : 'VICTORY IN THE ASHES',
    W / 2, 118, 52, COL.parchment, 'center', FONT_DISPLAY, 900);
  let spoils = `Spoils: +${r.gold} gold  ·  You hold ${run.gold} gold  ·  Deck ${run.deck.length} cards  ·  ${run.hp}/${run.maxHp} HP`;
  if (r.relic) spoils += `  ·  Relic gained: ${RELIC_BY_ID[r.relic].name}`;
  txt(ctx, spoils, W / 2, 168, 22, COL.emberHot, 'center', FONT_UI, 700);
  txt(ctx, 'Choose 1 card to add to your deck', W / 2, 208, 24, COL.bone, 'center', FONT_DISPLAY, 700);
  const cw = 264, ch = 368, gap = 44;
  const x0 = W / 2 - (cw * 3 + gap * 2) / 2;
  r.choices.forEach((id, i) => {
    const x = x0 + i * (cw + gap);
    const hov = hovered(G, x, 238, cw, ch);
    drawCard(ctx, x, 238 - (hov ? 12 : 0), cw, ch, { id, up: false }, { hover: hov });
    hit(G, x, 238, cw, ch, 'rewardCard', id);
  });
  button(ctx, G, W / 2 - 170, 648, 340, 68, 'Skip — take nothing', 'rewardSkip', null, { size: 25 });
  relicRow(ctx, G, 40, 812, 1100);
}

function drawShop(ctx, G, t) {
  const run = G.run, s = G.shop;
  background(ctx, t, run.act, 0.35);
  topBar(ctx, G);
  txt(ctx, 'THE EMBER MARKET', W / 2, 104, 46, COL.parchment, 'center', FONT_DISPLAY, 900);
  txt(ctx, `You hold ${run.gold} gold · Deck ${run.deck.length} cards · Card removal ${run.removeCost} gold`,
    W / 2, 146, 21, COL.emberHot);
  const cw = 196, ch = 274, gap = 36;
  const x0 = 120;
  s.cards.forEach((item, i) => {
    const x = x0 + i * (cw + gap);
    drawCard(ctx, x, 172, cw, ch, { id: item.id, up: false }, { dim: item.sold });
    if (item.sold) txt(ctx, 'SOLD', x + cw / 2, 172 + ch / 2, 40, COL.emberHot, 'center', FONT_DISPLAY, 900);
    else {
      button(ctx, G, x + 18, 456, cw - 36, 48, `Buy · ${item.price}g`, 'buyCard', i,
        { size: 21, disabled: run.gold < item.price });
    }
  });
  // relics for sale
  s.relics.forEach((item, i) => {
    const x = 880 + i * 330, y = 172;
    panel(ctx, x, y, 310, 274, COL.goldDim);
    const r = RELIC_BY_ID[item.id];
    motif(ctx, r.icon, x + 155, y + 74, 1.05, COL.gold);
    txt(ctx, r.name, x + 155, y + 140, 25, COL.parchment, 'center', FONT_DISPLAY, 900);
    wrap(ctx, r.text, 266, 19).forEach((ln, j) => txt(ctx, ln, x + 155, y + 178 + j * 26, 19, COL.bone, 'center', FONT_UI, 600));
    if (item.sold) txt(ctx, 'SOLD', x + 155, y + 232, 30, COL.emberHot, 'center', FONT_DISPLAY, 900);
    else button(ctx, G, x + 55, y + 208, 200, 48, `Buy · ${item.price}g`, 'buyRelic', i,
      { size: 21, disabled: run.gold < item.price });
  });
  // remove a card
  txt(ctx, `REMOVE A CARD FROM YOUR DECK — ${run.removeCost} gold (click a card)`, 120, 548, 20, COL.gold, 'left');
  const cols = 6, chipW = 218, chipH = 36;
  run.deck.forEach((card, i) => {
    const x = 120 + (i % cols) * (chipW + 12);
    const y = 574 + Math.floor(i / cols) * (chipH + 8);
    if (y > 800) return;
    const hov = hovered(G, x, y, chipW, chipH);
    ctx.fillStyle = hov ? 'rgba(90,36,19,0.95)' : 'rgba(20,14,11,0.92)';
    rr(ctx, x, y, chipW, chipH, 9); ctx.fill();
    ctx.strokeStyle = RARITY_COL[cardDef(card).rarity]; ctx.lineWidth = 1.5;
    rr(ctx, x, y, chipW, chipH, 9); ctx.stroke();
    txt(ctx, `${cardCost(card)} · ${cardDef(card).name}${card.up ? '+' : ''}`, x + chipW / 2, y + chipH / 2 + 1, 16.5, COL.parchment);
    if (run.gold >= run.removeCost) hit(G, x, y, chipW, chipH, 'removeCard', i);
  });
  button(ctx, G, 1270, 788, 260, 66, 'Leave Shop', 'leaveRoom', null, { size: 26 });
}

function deckGrid(ctx, G, action, filterUp = false) {
  const run = G.run;
  const cols = 5, chipW = 264, chipH = 46;
  const x0 = W / 2 - (cols * chipW + (cols - 1) * 14) / 2;
  run.deck.forEach((card, i) => {
    const x = x0 + (i % cols) * (chipW + 14);
    const y = 330 + Math.floor(i / cols) * (chipH + 12);
    if (y > 800) return;
    const dis = filterUp && card.up;
    const hov = !dis && hovered(G, x, y, chipW, chipH);
    ctx.fillStyle = hov ? 'rgba(90,58,22,0.95)' : 'rgba(20,14,11,0.92)';
    rr(ctx, x, y, chipW, chipH, 10); ctx.fill();
    ctx.strokeStyle = dis ? COL.faint : RARITY_COL[cardDef(card).rarity]; ctx.lineWidth = 1.8;
    rr(ctx, x, y, chipW, chipH, 10); ctx.stroke();
    txt(ctx, `${cardCost(card)} · ${cardDef(card).name}${card.up ? '+' : ''} · ${cardDef(card).type}`,
      x + chipW / 2, y + chipH / 2 + 1, 17, dis ? COL.faint : COL.parchment);
    if (!dis) hit(G, x, y, chipW, chipH, action, i);
  });
}

function drawRest(ctx, G, t) {
  const run = G.run;
  background(ctx, t, run.act, 0.3);
  topBar(ctx, G);
  figure(ctx, 'vespera', 800, 330, 0.72, COL.teal, t, false);
  txt(ctx, 'A QUIET HEARTH', W / 2, 118, 50, COL.parchment, 'center', FONT_DISPLAY, 900);
  if (G.restMode === 'choose') {
    const heal = Math.floor(run.maxHp * 0.35);
    txt(ctx, `Vespera rests among warm stones. ${run.hp}/${run.maxHp} HP · Deck ${run.deck.length} cards`,
      W / 2, 168, 22, COL.bone, 'center', FONT_UI, 600);
    // two option panels
    const opts = [
      { x: 330, title: 'REST', big: `Heal ${heal} HP`, sub: `Recover to ${Math.min(run.maxHp, run.hp + heal)} / ${run.maxHp} HP`, action: 'restHeal', icon: 'heart', col: COL.tealBright },
      { x: 870, title: 'STUDY', big: 'Upgrade a card', sub: 'Sharpen one card forever (+)', action: 'restUpgrade', icon: 'quill', col: COL.emberHot },
    ];
    for (const o of opts) {
      const hov = hovered(G, o.x, 420, 400, 300);
      panel(ctx, o.x, 420, 400, 300, hov ? COL.emberHot : COL.panelEdge);
      motif(ctx, o.icon, o.x + 200, 512, 1.15, o.col);
      txt(ctx, o.title, o.x + 200, 592, 30, COL.gold, 'center', FONT_DISPLAY, 900);
      txt(ctx, o.big, o.x + 200, 640, 34, COL.parchment, 'center', FONT_DISPLAY, 900);
      txt(ctx, o.sub, o.x + 200, 682, 19, COL.muted, 'center', FONT_UI, 600);
      hit(G, o.x, 420, 400, 300, o.action, null);
    }
  } else {
    txt(ctx, 'Choose a card to upgrade (+)', W / 2, 212, 30, COL.emberHot, 'center', FONT_DISPLAY, 900);
    txt(ctx, 'Upgraded cards deal more, ward more, or cost less — forever.', W / 2, 252, 20, COL.bone, 'center', FONT_UI, 600);
    deckGrid(ctx, G, 'upgradeCard', true);
    button(ctx, G, W / 2 - 130, 796, 260, 60, 'Back', 'restBack', null, { size: 24 });
  }
}

function drawEvent(ctx, G, t) {
  const run = G.run, ev = G.event.def;
  background(ctx, t, run.act, 0.35);
  topBar(ctx, G);
  panel(ctx, 240, 130, 1120, 660);
  motif(ctx, ev.art === 'vault' ? 'seal' : ev.art === 'library' ? 'archive' : ev.art === 'foundry' ? 'bell'
    : ev.art === 'mirror' ? 'eye' : ev.art === 'feast' ? 'crown' : 'heart', 800, 252, 1.5, COL.gold);
  txt(ctx, ev.title.toUpperCase(), W / 2, 356, 44, COL.parchment, 'center', FONT_DISPLAY, 900);
  wrap(ctx, ev.text, 980, 23).forEach((ln, i) =>
    txt(ctx, ln, W / 2, 408 + i * 32, 23, COL.bone, 'center', FONT_UI, 600));
  if (!G.event.resolved) {
    ev.choices.forEach((ch, i) => {
      const y = 540 + i * 76;
      const hov = hovered(G, 330, y, 940, 64);
      ctx.fillStyle = hov ? 'rgba(90,58,22,0.95)' : 'rgba(24,17,14,0.95)';
      rr(ctx, 330, y, 940, 64, 12); ctx.fill();
      ctx.strokeStyle = hov ? COL.emberHot : COL.panelEdge; ctx.lineWidth = 2;
      rr(ctx, 330, y, 940, 64, 12); ctx.stroke();
      txt(ctx, ch.label, 362, y + 33, 24, COL.parchment, 'left', FONT_DISPLAY, 700);
      txt(ctx, ch.detail, 1238, y + 33, 19, COL.emberHot, 'right', FONT_UI, 600);
      hit(G, 330, y, 940, 64, 'eventChoice', i);
    });
  } else {
    txt(ctx, G.event.resolved, W / 2, 586, 27, COL.tealBright, 'center', FONT_DISPLAY, 700);
    button(ctx, G, W / 2 - 180, 646, 360, 70, 'Continue the Climb', 'leaveRoom', null, { size: 26 });
  }
}

function drawTreasure(ctx, G, t) {
  const run = G.run;
  background(ctx, t, run.act, 0.3);
  topBar(ctx, G);
  txt(ctx, 'A SEALED CACHE', W / 2, 150, 52, COL.parchment, 'center', FONT_DISPLAY, 900);
  const r = G.treasure.relic ? RELIC_BY_ID[G.treasure.relic] : null;
  if (r) {
    panel(ctx, W / 2 - 300, 230, 600, 330, COL.goldDim);
    motif(ctx, r.icon, W / 2, 336, 1.6, COL.gold);
    txt(ctx, r.name, W / 2, 446, 38, COL.parchment, 'center', FONT_DISPLAY, 900);
    wrap(ctx, r.text, 500, 22).forEach((ln, i) => txt(ctx, ln, W / 2, 492 + i * 30, 22, COL.bone, 'center', FONT_UI, 600));
  }
  txt(ctx, `Also found: +${G.treasure.gold} gold  ·  You hold ${run.gold} gold`, W / 2, 612, 24, COL.emberHot);
  button(ctx, G, W / 2 - 180, 664, 360, 72, 'Claim & Climb', 'leaveRoom', null, { size: 28 });
}

function ledgerRows(run) {
  return [
    ['Floors climbed', `${run.roomsCleared} rooms · 3 acts`],
    ['Cards in the Ashen Deck', `${run.deck.length} (${run.cardsCollected} collected)`],
    ['Relics recovered', `${run.relics.length}`],
    ['Foes returned to ash', `${run.kills}`],
    ['Damage dealt', `${run.damageDealt}`],
    ['Gold remaining', `${run.gold}`],
    ['Health remaining', `${run.hp} / ${run.maxHp} HP`],
    ['Time in the palace', fmtTime(run.elapsed || 0)],
  ];
}

function drawVictory(ctx, G, t) {
  const run = G.run;
  background(ctx, t, 3, 0.15);
  // the Last Bell, huge and ringing
  const bx = W / 2, by = 196;
  const rays = ctx.createRadialGradient(bx, by, 10, bx, by, 460);
  rays.addColorStop(0, 'rgba(255,200,110,0.5)');
  rays.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = rays;
  ctx.fillRect(bx - 480, 0, 960, 620);
  motif(ctx, 'bell', bx, by, 2.5, COL.gold);
  txt(ctx, 'THE LAST BELL RINGS', W / 2, 372, 76, COL.parchment, 'center', FONT_DISPLAY, 900);
  txt(ctx, 'Vespera Quill closes the ledger of the Cinder Court. The ash, at last, is only ash.',
    W / 2, 428, 23, COL.bone, 'center', FONT_UI, 600);
  panel(ctx, W / 2 - 430, 470, 860, 330, COL.goldDim);
  ledgerRows(run).forEach(([l, v], i) => {
    const y = 508 + i * 37;
    txt(ctx, l, W / 2 - 392, y, 21, COL.muted, 'left', FONT_UI, 600);
    txt(ctx, v, W / 2 + 392, y, 22, COL.parchment, 'right');
  });
  txt(ctx, `FINAL SCORE  ${score(run)}`, W / 2, 852, 40, COL.emberHot, 'center', FONT_DISPLAY, 900);
}

function drawDefeat(ctx, G, t) {
  const run = G.run;
  background(ctx, t, run.act, 0.45);
  figure(ctx, 'vespera', W / 2, 400, 1.05, COL.faint, t, false);
  txt(ctx, 'THE LEDGER CLOSES', W / 2, 478, 64, COL.parchment, 'center', FONT_DISPLAY, 900);
  txt(ctx, `Vespera falls in ${ACT_SHORT[run.act - 1]}, after ${run.roomsCleared} rooms and ${run.kills} foes felled.`,
    W / 2, 532, 23, COL.bone, 'center', FONT_UI, 600);
  txt(ctx, `Deck ${run.deck.length} cards · Relics ${run.relics.length} · Damage dealt ${run.damageDealt} · Score ${score(run)}`,
    W / 2, 574, 22, COL.emberHot);
  button(ctx, G, W / 2 - 220, 640, 440, 76, 'Begin a New Ascent', 'begin', null, { size: 30 });
}

function drawFloaters(ctx, G) {
  const now = G.frozenTime ?? performance.now();
  G.floaters = G.floaters.filter(f => now - f.t0 < 1300);
  for (const f of G.floaters) {
    const age = (now - f.t0) / 1300;
    ctx.globalAlpha = 1 - age * age;
    txt(ctx, f.text, f.x, f.y - age * 64, 30, f.color, 'center', FONT_DISPLAY, 900);
    ctx.globalAlpha = 1;
  }
}

function draw(ctx, view, canvas, G) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = COL.ink;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  let dx = 0, dy = 0;
  const now = G.frozenTime ?? performance.now();
  if (now - G.shake < 260) {
    const k = (260 - (now - G.shake)) / 260;
    dx = Math.sin(now * 0.09) * 7 * k;
    dy = Math.cos(now * 0.11) * 5 * k;
  }
  ctx.setTransform(view.scale, 0, 0, view.scale, view.x + dx * view.scale, view.y + dy * view.scale);
  G.hits = [];
  const t = now / 1000;
  switch (G.screen) {
    case 'title': drawTitle(ctx, G, t); break;
    case 'map': drawMap(ctx, G, t); break;
    case 'combat': drawCombat(ctx, G, t); break;
    case 'reward': drawReward(ctx, G, t); break;
    case 'shop': drawShop(ctx, G, t); break;
    case 'rest': drawRest(ctx, G, t); break;
    case 'event': drawEvent(ctx, G, t); break;
    case 'treasure': drawTreasure(ctx, G, t); break;
    case 'victory': drawVictory(ctx, G, t); break;
    case 'defeat': drawDefeat(ctx, G, t); break;
    default: drawTitle(ctx, G, t);
  }
  drawFloaters(ctx, G);
}
