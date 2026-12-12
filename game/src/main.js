// CINDER COURT: The Ashen Deck — boot, input routing, render loop.
// ?seed=N fixes the whole run. ?shot=climax|map|draft|victory&seed=N stages a
// deterministic mid-run scene and sets window.__shotReady once painted.
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import {
  createGame, newRun, enterNode, completeNode, playCard, endTurn, cardDef,
  takeReward, buyCard, buyRelic, removeCardAt, restHeal, upgradeCardAt,
  resolveEventChoice,
} from './logic.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 900000) + 1000;
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const G = createGame(seed);
const renderer = createRenderer(canvas);

// Tiny procedural WebAudio blips; created on first user gesture.
let audio = null;
function blip(freq, dur = 0.09, type = 'triangle', gain = 0.05) {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + dur);
  } catch { /* sound is optional */ }
}

function announce() {
  const run = G.run;
  status.textContent = run
    ? `Cinder Court. Screen ${G.screen}. Act ${run.act}, ${run.hp} of ${run.maxHp} HP, ${run.gold} gold, deck ${run.deck.length} cards.`
    : 'Cinder Court: The Ashen Deck. Press Begin the Ascent.';
}

function clickCard(i) {
  const c = G.combat;
  if (!c) return;
  const card = c.hand[i];
  if (!card) return;
  if (c.selected === i) { c.selected = -1; blip(320); return; }
  if (cardDef(card).target === 'enemy') {
    c.selected = i;
    blip(660, 0.07);
  } else if (playCard(G, i)) {
    blip(cardDef(card).type === 'Attack' ? 180 : 520, 0.12, 'sawtooth', 0.035);
  } else blip(140, 0.1, 'square', 0.03);
}

function dispatch(action, data) {
  switch (action) {
    case 'begin':
      G.rng.a = (seed | 0) || 1; // same seed, same palace on restart
      newRun(G); blip(523, 0.14); blip(784, 0.18);
      break;
    case 'node': {
      const node = G.run.map.byId[data];
      if (node && G.run.available.includes(data)) { enterNode(G, node); blip(440, 0.1); }
      break;
    }
    case 'card': clickCard(data); break;
    case 'enemy':
      if (G.combat && G.combat.selected >= 0) {
        if (playCard(G, G.combat.selected, data)) blip(170, 0.14, 'sawtooth', 0.04);
        else blip(140, 0.1, 'square', 0.03);
      }
      break;
    case 'endTurn': endTurn(G); blip(262, 0.16); break;
    case 'closeMap': G.peekMap = false; G.screen = 'combat'; break;
    case 'rewardCard': takeReward(G, data); blip(880, 0.14); break;
    case 'rewardSkip': takeReward(G, null); blip(392, 0.1); break;
    case 'buyCard': if (buyCard(G, data)) blip(1046, 0.12); break;
    case 'buyRelic': if (buyRelic(G, data)) blip(1174, 0.16); break;
    case 'removeCard': if (removeCardAt(G, data)) blip(220, 0.14); break;
    case 'leaveRoom': completeNode(G); blip(494, 0.12); break;
    case 'restHeal': restHeal(G); completeNode(G); blip(659, 0.18); break;
    case 'restUpgrade': G.restMode = 'upgrade'; break;
    case 'restBack': G.restMode = 'choose'; break;
    case 'upgradeCard': if (upgradeCardAt(G, data)) { completeNode(G); blip(988, 0.16); } break;
    case 'eventChoice': resolveEventChoice(G, data); blip(587, 0.14); break;
  }
  announce();
}

createInput(canvas, renderer.view, G, {
  click(x, y) {
    // topmost hit wins (last registered)
    for (let i = G.hits.length - 1; i >= 0; i--) {
      const h = G.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        dispatch(h.action, h.data);
        return;
      }
    }
    if (G.screen === 'combat' && G.combat) G.combat.selected = -1;
  },
  key(k) {
    if (G.screen === 'title' && (k === 'enter' || k === ' ')) dispatch('begin');
    else if ((G.screen === 'victory' || G.screen === 'defeat') && (k === 'r' || k === 'enter')) dispatch('begin');
    else if (G.screen === 'combat') {
      if (k >= '1' && k <= '9') clickCard(Number(k) - 1);
      else if (k === 'e' || k === ' ' || k === 'enter') dispatch('endTurn');
      else if (k === 'm') { G.peekMap = true; G.screen = 'map'; }
      else if (k === 'escape' && G.combat) G.combat.selected = -1;
    } else if (G.screen === 'map' && G.peekMap && (k === 'm' || k === 'escape')) dispatch('closeMap');
    else if (G.screen === 'reward' && k >= '1' && k <= '3') {
      const id = G.reward.choices[Number(k) - 1];
      if (id) dispatch('rewardCard', id);
    }
    announce();
  },
});

if (shot) applyShot(G, shot);
announce();

let painted = 0;
function frame() {
  requestAnimationFrame(frame);
  renderer.draw(G);
  painted++;
  if (shot && painted >= 2) window.__shotReady = true;
}
requestAnimationFrame(frame);
