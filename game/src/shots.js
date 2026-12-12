// Screenshot scenes (?shot=climax|map|draft|victory&seed=n). Each scene is a
// real game state built through the same logic the player uses, then set to a
// rich mid-run moment with internally consistent numbers.
import { generateMap } from './world.js';
import { newRun, startCombat, inst } from './logic.js';

const deckOf = ids => ids.map(x => Array.isArray(x) ? inst(x[0], x[1]) : inst(x));

function midRun(G, patch) {
  newRun(G);
  Object.assign(G.run, patch);
  return G.run;
}

function shotClimax(G) {
  const deckIds = [
    ['vesperas-verdict', true], ['ledger-ward', true], 'ember-cascade', 'iron-index', 'second-draft',
    'quill-slash', 'quill-slash', 'ash-spear', 'soot-blast', 'pyre-oil', 'smoke-step', 'dust-veil',
    'courtly-duel', 'gilded-riposte', 'wax-seal', 'marginalia', 'ember-dart', 'flensing-quill',
    'obsidian-wall', 'magma-font', 'inkwell', 'brand-of-vespera',
  ]; // 22 cards = hand 5 + draw 9 + discard 6 + exhaust 2
  const run = midRun(G, {
    act: 2, roomsCleared: 11, floor: 11, hp: 47, maxHp: 80, gold: 213,
    deck: deckOf(deckIds), cardsCollected: 24, kills: 14, damageDealt: 932,
    relics: ['ember-seal', 'quill-of-dawn', 'pyre-censer', 'tide-lantern', 'wardens-badge'],
    map: generateMap(G.rng, 2),
  });
  startCombat(G, 'elite', ['elite-admiral', 'tide-priestess']);
  const c = G.combat;
  const all = deckOf(deckIds);
  c.hand = all.slice(0, 5);
  c.draw = all.slice(5, 14);
  c.discard = all.slice(14, 20);
  c.exhaust = all.slice(20, 22);
  c.turn = 4;
  c.energy = 2;
  c.maxEnergy = 3;
  c.block = 11;
  c.strength = 2;
  c.weak = 1;
  c.powers = ['ward'];
  c.selected = -1;
  const [admiral, priestess] = c.enemies;
  Object.assign(admiral, { hp: 86, maxHp: 118, block: 0, burn: 4, vuln: 2, weak: 0, strength: 2, intentIdx: 0 });
  Object.assign(priestess, { hp: 38, maxHp: 47, block: 9, burn: 3, vuln: 0, weak: 1, strength: 0, intentIdx: 0 });
  c.log = ['Admiral of the Sunken Court gains 2 Strength.'];
  G.screen = 'combat';
}

function shotMap(G) {
  // Act III, near the end of the run: 18 rooms cleared in Acts I-II plus the
  // first 3 rooms of the Throne of Cinders = 21, with the final boss node
  // crowning the map as the end of the run.
  const run = midRun(G, {
    act: 3, roomsCleared: 21, floor: 21, hp: 61, maxHp: 92, gold: 164,
    deck: deckOf([
      ['quill-slash', true], 'quill-slash', ['ledger-ward', true], 'ledger-ward', 'ember-dart',
      'ash-spear', 'soot-blast', 'pyre-oil', ['courtly-duel', true], 'gilded-riposte', 'second-draft',
      'dust-veil', 'flensing-quill', 'iron-index', 'magma-font', 'brand-of-vespera', 'vesperas-verdict',
      'crown-of-cinders', 'obsidian-wall', 'sundered-psalm', 'ember-cascade', 'eternal-archive',
      'gilt-guillotine',
    ]), // 23 cards
    cardsCollected: 26, kills: 29, damageDealt: 1684,
    relics: ['ember-seal', 'quill-of-dawn', 'sunken-coin', 'ashen-heart',
      'tide-lantern', 'pyre-censer', 'gilded-spine'],
    map: generateMap(G.rng, 3),
  });
  // Walk a real path up the first three rows of this act; Vespera stands on
  // the next room, with the room above it open and pulsing.
  const map = run.map;
  let node = map.rows[0][1] || map.rows[0][0];
  run.visited = [];
  for (let step = 0; step < 3; step++) {
    run.visited.push(node.id);
    const nexts = node.next.map(id => map.byId[id]);
    node = nexts.find(n => n.type === 'elite') || nexts[nexts.length - 1];
  }
  run.current = node.id;
  run.available = node.next.slice();
  G.message = 'Act III — the final boss, THE ASHEN KING, waits above. Choose the next room.';
  G.screen = 'map';
}

function shotDraft(G) {
  const run = midRun(G, {
    act: 2, roomsCleared: 12, floor: 12, hp: 51, maxHp: 80, gold: 250,
    deck: deckOf([
      'quill-slash', 'quill-slash', ['ledger-ward', true], 'ledger-ward', 'ember-dart', 'marginalia',
      'ash-spear', 'soot-blast', 'pyre-oil', 'courtly-duel', 'gilded-riposte', 'second-draft',
      'dust-veil', 'flensing-quill', 'iron-index', 'magma-font', 'smoke-step', 'brand-of-vespera',
    ]),
    cardsCollected: 20, kills: 16, damageDealt: 1047,
    relics: ['ember-seal', 'quill-of-dawn', 'pyre-censer', 'tide-lantern', 'bell-clapper'],
    map: generateMap(G.rng, 2),
  });
  G.reward = {
    gold: 64, relic: 'bell-clapper', nodeType: 'elite',
    choices: ['last-bell', 'thronebreaker', 'crown-of-cinders'],
  };
  G.screen = 'reward';
}

function shotVictory(G) {
  midRun(G, {
    act: 3, roomsCleared: 27, floor: 27, hp: 34, maxHp: 92, gold: 137,
    deck: deckOf([
      ['quill-slash', true], 'quill-slash', ['ledger-ward', true], 'ledger-ward', 'ember-dart',
      'ash-spear', 'soot-blast', 'pyre-oil', ['courtly-duel', true], 'gilded-riposte', 'second-draft',
      'dust-veil', 'flensing-quill', 'iron-index', 'magma-font', 'brand-of-vespera', 'vesperas-verdict',
      'crown-of-cinders', 'obsidian-wall', 'sundered-psalm', 'ember-cascade', 'eternal-archive',
      'gilt-guillotine', 'ashen-coronation',
    ]),
    cardsCollected: 29, kills: 38, damageDealt: 2146, victory: true, elapsed: 2304,
    relics: ['ember-seal', 'quill-of-dawn', 'sunken-coin', 'ashen-heart',
      'tide-lantern', 'pyre-censer', 'bell-clapper', 'gilded-spine'],
  });
  G.screen = 'victory';
}

export function applyShot(G, name) {
  G.shot = name;
  G.frozenTime = 42000; // stable particles / pulse phase for screenshots
  if (name === 'climax') shotClimax(G);
  else if (name === 'map') shotMap(G);
  else if (name === 'draft') shotDraft(G);
  else if (name === 'victory') shotVictory(G);
  else { G.shot = null; G.frozenTime = null; }
}
