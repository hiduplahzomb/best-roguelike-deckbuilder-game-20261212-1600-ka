// Game state and rules. No drawing here; render.js reads this state and
// main.js routes clicks/keys into these functions.
import { Rng } from './random.js';
import { generateMap } from './world.js';
import { CARDS, CARD_BY_ID, STARTER_DECK, ENEMIES, ENEMY_BY_ID, RELICS, RELIC_BY_ID, EVENTS } from './data.js';

export const PLAYER_POS = { x: 250, y: 400 };
let uidSeq = 1;
export const inst = (id, up = false) => ({ uid: uidSeq++, id, up });
export const cardDef = c => CARD_BY_ID[c.id];
export function cardFx(c) {
  const d = cardDef(c);
  return c.up ? { ...d.fx, ...d.up } : { ...d.fx };
}
export function cardCost(c) {
  const d = cardDef(c);
  return c.up && d.up.cost !== undefined ? d.up.cost : d.cost;
}
export const hasRelic = (run, id) => run.relics.includes(id);

export function createGame(seed) {
  return {
    seed, rng: new Rng(seed), screen: 'title', shot: null,
    run: null, combat: null, reward: null, shop: null, event: null,
    treasure: null, restMode: 'choose', peekMap: false,
    hits: [], mouse: { x: -99, y: -99 }, floaters: [], shake: 0,
    message: '', startedAt: 0, frozenTime: null,
  };
}

export function newRun(G) {
  const rng = G.rng;
  G.run = {
    act: 1, floor: 0, roomsCleared: 0,
    hp: 80, maxHp: 80, gold: 99,
    deck: STARTER_DECK.map(id => inst(id)),
    relics: [], kills: 0, damageDealt: 0, cardsCollected: 10,
    map: generateMap(rng, 1), current: null, visited: [],
    available: [], removeCost: 75, victory: false, elapsed: 0,
  };
  G.run.available = G.run.map.rows[0].map(n => n.id);
  G.combat = null; G.reward = null; G.shop = null; G.event = null;
  G.screen = 'map'; G.peekMap = false;
  G.startedAt = performance.now();
  G.message = 'Choose your first room, Archivist.';
}

export function score(run) {
  return run.roomsCleared * 100 + run.kills * 25 + run.damageDealt +
    run.gold + run.deck.length * 10 + run.relics.length * 150 + (run.victory ? 1000 : 0);
}
export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------- map / room flow ----------
export function enterNode(G, node) {
  const run = G.run;
  run.current = node.id;
  G.peekMap = false;
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    startCombat(G, node.type);
  } else if (node.type === 'event') {
    const ev = G.rng.pick(EVENTS);
    G.event = { def: ev, resolved: null };
    G.screen = 'event';
  } else if (node.type === 'rest') {
    G.restMode = 'choose';
    G.screen = 'rest';
  } else if (node.type === 'shop') {
    G.shop = makeShop(G);
    G.screen = 'shop';
  } else if (node.type === 'treasure') {
    const relic = randomRelic(G);
    const gold = G.rng.int(40, 80);
    if (relic) grantRelic(G, relic);
    run.gold += gold;
    G.treasure = { relic, gold };
    G.screen = 'treasure';
  }
}

export function completeNode(G) {
  const run = G.run;
  const node = run.map.byId[run.current];
  run.visited.push(node.id);
  run.roomsCleared++;
  run.floor = run.roomsCleared;
  G.combat = null; G.reward = null; G.shop = null; G.event = null; G.treasure = null;
  if (node.type === 'boss') {
    if (run.act >= 3) {
      run.victory = true;
      run.elapsed = run.elapsed || (performance.now() - G.startedAt) / 1000;
      G.screen = 'victory';
      return;
    }
    run.act++;
    run.map = generateMap(G.rng, run.act);
    run.current = null; run.visited = [];
    run.available = run.map.rows[0].map(n => n.id);
    const heal = Math.floor(run.maxHp * 0.5);
    run.hp = Math.min(run.maxHp, run.hp + heal);
    G.message = `The bell tolls below. Healed ${heal} HP. Choose a room.`;
    G.screen = 'map';
    return;
  }
  run.available = node.next.slice();
  G.message = 'The way upward opens. Choose the next room.';
  G.screen = 'map';
}

// ---------- relics ----------
export function randomRelic(G) {
  const pool = RELICS.filter(r => !G.run.relics.includes(r.id));
  return pool.length ? G.rng.pick(pool).id : null;
}
export function grantRelic(G, id) {
  const run = G.run;
  if (!id || run.relics.includes(id)) return;
  run.relics.push(id);
  if (id === 'gilded-spine') { run.maxHp += 12; run.hp = Math.min(run.maxHp, run.hp + 12); }
}

// ---------- combat ----------
function makeEnemy(G, defId) {
  const d = ENEMY_BY_ID[defId];
  const hp = G.rng.int(d.hp[0], d.hp[1]);
  return {
    defId, name: d.name, art: d.art, hue: d.hue, tier: d.tier,
    hp, maxHp: hp, block: 0, burn: 0, vuln: 0, weak: 0, strength: 0,
    pattern: d.pattern, intentIdx: G.rng.int(0, d.pattern.length - 1),
    x: 0, y: 0, flash: 0,
  };
}
export function enemyIntent(e) { return e.pattern[e.intentIdx % e.pattern.length]; }

function layoutEnemies(combat) {
  const n = combat.enemies.length;
  const spots = n === 1 ? [1120] : n === 2 ? [950, 1280] : [830, 1120, 1400];
  combat.enemies.forEach((e, i) => { e.x = spots[i]; e.y = 400; });
}

export function startCombat(G, nodeType, forcedIds = null) {
  const run = G.run, rng = G.rng;
  let ids = forcedIds;
  if (!ids) {
    if (nodeType === 'boss') {
      ids = [ENEMIES.find(e => e.tier === 'boss' && e.act === run.act).id];
    } else if (nodeType === 'elite') {
      ids = [ENEMIES.find(e => e.tier === 'elite' && e.act === run.act).id];
      if (run.act >= 2) ids.push('cinder-hound-alpha');
    } else {
      const pool = ENEMIES.filter(e => e.tier === 'normal' && e.act === run.act);
      const count = rng.weighted(run.act === 1 ? [[1, 58], [2, 34], [3, 8]] : run.act === 2 ? [[1, 42], [2, 42], [3, 16]] : [[1, 34], [2, 44], [3, 22]]);
      ids = Array.from({ length: count }, () => rng.pick(pool).id);
    }
  }
  const combat = {
    nodeType, turn: 0, energy: 3, maxEnergy: 3,
    enemies: ids.map(id => makeEnemy(G, id)),
    hand: [], draw: rng.shuffle(run.deck.map(c => ({ ...c }))),
    discard: [], exhaust: [],
    block: 0, burn: 0, vuln: 0, weak: 0,
    strength: hasRelic(run, 'quill-of-dawn') ? 1 : 0,
    powers: [], selected: -1, firstAttackUsed: false,
    log: [], over: false,
  };
  G.combat = combat;
  layoutEnemies(combat);
  if (hasRelic(run, 'obsidian-eye')) combat.enemies.forEach(e => e.vuln += 1);
  if (hasRelic(run, 'pyre-censer')) combat.enemies.forEach(e => e.burn += 3);
  G.screen = 'combat';
  startPlayerTurn(G, true);
  log(G, nodeType === 'boss' ? 'The guardian of this floor rises.' :
    nodeType === 'elite' ? 'An elite of the court bars the way!' : 'Ash stirs. The court objects.');
}

function log(G, s) {
  if (!G.combat) return;
  G.combat.log.push(s);
  if (G.combat.log.length > 4) G.combat.log.shift();
}
function floater(G, x, y, text, color) {
  G.floaters.push({ x, y, text, color, t0: performance.now() });
  if (G.floaters.length > 24) G.floaters.shift();
}

function drawCards(G, n) {
  const c = G.combat;
  for (let i = 0; i < n; i++) {
    if (c.hand.length >= 10) return;
    if (!c.draw.length) {
      if (!c.discard.length) return;
      c.draw = G.rng.shuffle(c.discard);
      c.discard = [];
      log(G, 'Discard pile reshuffled into the deck.');
    }
    c.hand.push(c.draw.pop());
  }
}

function startPlayerTurn(G, first = false) {
  const run = G.run, c = G.combat;
  c.turn++;
  c.block = 0;
  if (first && hasRelic(run, 'ember-seal')) c.block += 8;
  if (hasRelic(run, 'wardens-badge')) c.block += 3;
  if (c.powers.includes('ward')) c.block += 4;
  c.energy = c.maxEnergy
    + (c.powers.includes('energy') ? 1 : 0)
    + (first && hasRelic(run, 'furnace-battery') ? 1 : 0);
  if (c.powers.includes('burnAll')) c.enemies.forEach(e => { e.burn += 2; });
  if (c.powers.includes('phoenix')) run.hp = Math.min(run.maxHp, run.hp + 2);
  if (c.burn > 0) {
    run.hp -= c.burn;
    floater(G, PLAYER_POS.x, PLAYER_POS.y - 190, `Burn ${c.burn}`, '#ff7a26');
    log(G, `Burn sears Vespera for ${c.burn}.`);
    c.burn = Math.max(0, c.burn - 1);
    if (checkDefeat(G)) return;
  }
  let draw = 5 + (c.powers.includes('draw') ? 1 : 0) + (hasRelic(run, 'last-page') ? 1 : 0);
  if (first && hasRelic(run, 'tide-lantern')) draw += 1;
  drawCards(G, draw);
  c.selected = -1;
}

function damageEnemy(G, e, raw) {
  const c = G.combat;
  let dmg = Math.max(0, Math.round(raw));
  const blocked = Math.min(e.block, dmg);
  e.block -= blocked;
  dmg -= blocked;
  e.hp -= dmg;
  G.run.damageDealt += blocked + dmg;
  e.flash = performance.now();
  floater(G, e.x, e.y - 215, blocked && !dmg ? `Ward ${blocked}` : `-${dmg + blocked}`, dmg ? '#ffb347' : '#9fb4c0');
  if (e.hp <= 0) {
    G.run.kills++;
    floater(G, e.x, e.y - 260, 'ASHES', '#e8c87a');
    log(G, `${e.name} crumbles to ash.`);
  }
}

function damagePlayer(G, raw, source) {
  const run = G.run, c = G.combat;
  let dmg = Math.max(0, Math.round(raw));
  if (hasRelic(run, 'serpent-scale')) dmg = Math.max(0, dmg - 2);
  const blocked = Math.min(c.block, dmg);
  c.block -= blocked;
  dmg -= blocked;
  run.hp -= dmg;
  G.shake = performance.now();
  floater(G, PLAYER_POS.x, PLAYER_POS.y - 215, dmg ? `-${dmg}` : 'Warded', dmg ? '#ff6a4d' : '#9fb4c0');
  if (dmg) log(G, `${source} hits Vespera for ${dmg}.`);
  return checkDefeat(G);
}

function checkDefeat(G) {
  if (G.run.hp > 0) return false;
  G.run.hp = 0;
  G.run.elapsed = G.run.elapsed || (performance.now() - G.startedAt) / 1000;
  G.screen = 'defeat';
  return true;
}

export function playCard(G, handIdx, targetIdx = -1) {
  const run = G.run, c = G.combat;
  if (!c || c.over) return false;
  const card = c.hand[handIdx];
  if (!card) return false;
  const def = cardDef(card), fx = cardFx(card), cost = cardCost(card);
  if (cost > c.energy) { log(G, 'Not enough Energy.'); return false; }
  let targets = [];
  if (def.target === 'enemy') {
    const t = c.enemies[targetIdx];
    if (!t || t.hp <= 0) return false;
    targets = [t];
  } else if (def.target === 'all') {
    targets = c.enemies.filter(e => e.hp > 0);
  }
  c.energy -= cost;
  c.hand.splice(handIdx, 1);
  c.selected = -1;

  if (fx.dmg) {
    const hits = fx.hits || 1;
    for (const t of targets) {
      for (let h = 0; h < hits && t.hp > 0; h++) {
        let dmg = fx.dmg + c.strength;
        if (!c.firstAttackUsed && hasRelic(run, 'bell-clapper')) dmg += 8;
        if (c.weak > 0) dmg = Math.floor(dmg * 0.75);
        if (t.vuln > 0) dmg = Math.floor(dmg * 1.5);
        damageEnemy(G, t, dmg);
      }
      if (c.powers.includes('crown') && t.hp > 0) t.burn += 1;
    }
    c.firstAttackUsed = true;
  }
  for (const t of targets) {
    if (t.hp <= 0) continue;
    if (fx.burn) { t.burn += fx.burn; floater(G, t.x + 60, t.y - 180, `Burn +${fx.burn}`, '#ff7a26'); }
    if (fx.vuln) t.vuln += fx.vuln;
    if (fx.weak) t.weak += fx.weak;
  }
  if (fx.block) { c.block += fx.block; floater(G, PLAYER_POS.x, PLAYER_POS.y - 180, `Ward +${fx.block}`, '#63d6bd'); }
  if (fx.strength) c.strength += fx.strength;
  if (fx.energy) c.energy += fx.energy;
  if (fx.heal) run.hp = Math.min(run.maxHp, run.hp + fx.heal);
  if (fx.selfBurn) c.burn += fx.selfBurn;
  if (def.power) { c.powers.push(def.power); log(G, `${def.name} takes hold.`); }
  if (fx.draw) drawCards(G, fx.draw);

  if (def.type === 'Power' || fx.exhaust) c.exhaust.push(card);
  else c.discard.push(card);
  log(G, `Played ${def.name}${card.up ? '+' : ''}.`);

  c.enemies = c.enemies.filter(e => e.hp > 0);
  layoutEnemies(c);
  if (!c.enemies.length) winCombat(G);
  return true;
}

export function endTurn(G) {
  const run = G.run, c = G.combat;
  if (!c || c.over) return;
  c.discard.push(...c.hand);
  c.hand = [];
  c.selected = -1;
  if (c.vuln > 0) c.vuln--;
  if (c.weak > 0) c.weak--;

  for (const e of [...c.enemies]) {
    if (e.hp <= 0) continue;
    e.block = 0;
    if (e.burn > 0) {
      const b = e.burn;
      e.hp -= b; run.damageDealt += b;
      floater(G, e.x, e.y - 215, `Burn ${b}`, '#ff7a26');
      e.burn = Math.max(0, e.burn - 1);
      if (e.hp <= 0) { run.kills++; log(G, `${e.name} burns away.`); continue; }
    }
    if (e.vuln > 0) e.vuln--;
    const it = enemyIntent(e);
    e.intentIdx++;
    if (it.kind === 'attack') {
      const hits = it.hits || 1;
      for (let h = 0; h < hits; h++) {
        let dmg = it.value + e.strength;
        if (e.weak > 0) dmg = Math.floor(dmg * 0.75);
        if (c.vuln > 0) dmg = Math.floor(dmg * 1.5);
        if (damagePlayer(G, dmg, e.name)) return;
      }
    } else if (it.kind === 'ward') {
      e.block += it.value;
      log(G, `${e.name} raises ${it.value} Ward.`);
    } else if (it.kind === 'buff') {
      e.strength += it.value;
      log(G, `${e.name} gains ${it.value} Strength.`);
    } else if (it.kind === 'hex') {
      c.weak += it.value; c.vuln += it.value;
      floater(G, PLAYER_POS.x, PLAYER_POS.y - 215, `Hex ${it.value}`, '#9a6fd6');
      log(G, `${e.name} hexes Vespera (Weak + Vulnerable ${it.value}).`);
    } else if (it.kind === 'burn') {
      c.burn += it.value;
      floater(G, PLAYER_POS.x, PLAYER_POS.y - 215, `Burn +${it.value}`, '#ff7a26');
      log(G, `${e.name} sets Vespera alight (${it.value} Burn).`);
    } else if (it.kind === 'summon') {
      if (c.enemies.filter(x => x.hp > 0).length < 3) {
        const minion = makeEnemy(G, run.act === 1 ? 'ash-squire' : 'cinder-hound-alpha');
        c.enemies.push(minion);
        log(G, `${e.name} summons ${minion.name}!`);
      } else {
        e.block += 10;
        log(G, `${e.name} is shielded by its court (+10 Ward).`);
      }
    }
    if (e.weak > 0) e.weak--;
  }
  c.enemies = c.enemies.filter(e => e.hp > 0);
  layoutEnemies(c);
  if (!c.enemies.length) { winCombat(G); return; }
  startPlayerTurn(G);
}

function winCombat(G) {
  const run = G.run, c = G.combat;
  c.over = true;
  let gold = c.nodeType === 'boss' ? G.rng.int(90, 120)
    : c.nodeType === 'elite' ? G.rng.int(55, 80) : G.rng.int(18, 34);
  if (hasRelic(run, 'sunken-coin')) gold = Math.round(gold * 1.25);
  run.gold += gold;
  if (hasRelic(run, 'ashen-heart')) run.hp = Math.min(run.maxHp, run.hp + 6);
  let relic = null;
  if (c.nodeType !== 'battle') { relic = randomRelic(G); if (relic) grantRelic(G, relic); }
  G.reward = { gold, relic, choices: draftChoices(G, c.nodeType), nodeType: c.nodeType };
  G.screen = 'reward';
}

export function draftChoices(G, nodeType) {
  const weights = nodeType === 'boss' ? [['rare', 100]]
    : nodeType === 'elite' ? [['common', 25], ['uncommon', 45], ['rare', 30]]
    : [['common', 52], ['uncommon', 36], ['rare', 12]];
  const out = [];
  let guard = 0;
  while (out.length < 3 && guard++ < 200) {
    const rarity = G.rng.weighted(weights);
    const pool = CARDS.filter(c => c.rarity === rarity && !out.includes(c.id));
    if (pool.length) out.push(G.rng.pick(pool).id);
  }
  return out;
}

export function takeReward(G, cardId) {
  if (cardId) {
    G.run.deck.push(inst(cardId));
    G.run.cardsCollected++;
  }
  completeNode(G);
}

// ---------- shop / rest / event ----------
const PRICE = { common: 50, uncommon: 80, rare: 150 };
export function makeShop(G) {
  const run = G.run;
  const discount = hasRelic(run, 'brass-key') ? 0.8 : 1;
  const cardIds = [];
  let guard = 0;
  while (cardIds.length < 3 && guard++ < 200) {
    const rarity = G.rng.weighted([['common', 45], ['uncommon', 40], ['rare', 15]]);
    const pool = CARDS.filter(c => c.rarity === rarity && !cardIds.includes(c.id));
    if (pool.length) cardIds.push(G.rng.pick(pool).id);
  }
  const relicPool = RELICS.filter(r => !run.relics.includes(r.id));
  const relics = G.rng.shuffle(relicPool).slice(0, 2).map(r => r.id);
  return {
    cards: cardIds.map(id => ({ id, price: Math.round(PRICE[CARD_BY_ID[id].rarity] * discount), sold: false })),
    relics: relics.map(id => ({ id, price: Math.round(160 * discount), sold: false })),
  };
}
export function buyCard(G, i) {
  const s = G.shop.cards[i];
  if (!s || s.sold || G.run.gold < s.price) return false;
  G.run.gold -= s.price; s.sold = true;
  G.run.deck.push(inst(s.id)); G.run.cardsCollected++;
  return true;
}
export function buyRelic(G, i) {
  const s = G.shop.relics[i];
  if (!s || s.sold || G.run.gold < s.price) return false;
  G.run.gold -= s.price; s.sold = true;
  grantRelic(G, s.id);
  return true;
}
export function removeCardAt(G, deckIdx) {
  const run = G.run;
  if (run.gold < run.removeCost || !run.deck[deckIdx]) return false;
  run.gold -= run.removeCost;
  run.removeCost += 25;
  run.deck.splice(deckIdx, 1);
  return true;
}
export function restHeal(G) {
  const heal = Math.floor(G.run.maxHp * 0.35);
  G.run.hp = Math.min(G.run.maxHp, G.run.hp + heal);
  return heal;
}
export function upgradeCardAt(G, deckIdx) {
  const c = G.run.deck[deckIdx];
  if (!c || c.up) return false;
  c.up = true;
  return true;
}

export function resolveEventChoice(G, choiceIdx) {
  const run = G.run;
  const choice = G.event.def.choices[choiceIdx];
  if (!choice || G.event.resolved) return;
  const fx = choice.fx, notes = [];
  if (fx.gold) { run.gold = Math.max(0, run.gold + fx.gold); notes.push(`${fx.gold > 0 ? '+' : ''}${fx.gold} gold`); }
  if (fx.hp) {
    run.hp = Math.min(run.maxHp, run.hp + fx.hp);
    notes.push(`${fx.hp > 0 ? '+' : ''}${fx.hp} HP`);
  }
  if (fx.maxHp) { run.maxHp += fx.maxHp; run.hp += fx.maxHp; notes.push(`+${fx.maxHp} Max HP`); }
  if (fx.relic) {
    const r = randomRelic(G);
    if (r) { grantRelic(G, r); notes.push(`Relic: ${RELIC_BY_ID[r].name}`); }
    else { run.gold += 60; notes.push('+60 gold (no relics remain)'); }
  }
  if (fx.rareCard) {
    const rare = G.rng.pick(CARDS.filter(c => c.rarity === 'rare'));
    run.deck.push(inst(rare.id)); run.cardsCollected++;
    notes.push(`Card added: ${rare.name}`);
  }
  if (fx.upgrade) {
    const pool = run.deck.filter(c => !c.up);
    if (pool.length) { const c = G.rng.pick(pool); c.up = true; notes.push(`Upgraded: ${CARD_BY_ID[c.id].name}+`); }
  }
  if (fx.removeRandom && run.deck.length > 5) {
    const i = G.rng.int(0, run.deck.length - 1);
    notes.push(`Removed: ${CARD_BY_ID[run.deck[i].id].name}`);
    run.deck.splice(i, 1);
  }
  G.event.resolved = notes.join('  ·  ') || 'Nothing happens.';
  if (run.hp <= 0) checkDefeat(G);
}
