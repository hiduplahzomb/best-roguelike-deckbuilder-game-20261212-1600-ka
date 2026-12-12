// Branching room map for one act: 8 rows of rooms climbing to a boss.
// Node types: battle, elite, event, rest, shop, treasure, boss.
export const ROWS = 8; // rows 0..7, boss is row 8

export function generateMap(rng, act) {
  const rows = [];
  let id = 0;
  for (let r = 0; r < ROWS; r++) {
    const cols = r === 0 ? 3 : rng.int(3, 4);
    const row = [];
    for (let c = 0; c < cols; c++) {
      let type;
      if (r === 0) type = 'battle';
      else if (r === ROWS - 1) type = 'rest';
      else if (r === 3 && c === 1) type = 'treasure';
      else type = rng.weighted([
        ['battle', 46], ['event', 16], ['elite', 12],
        ['rest', 10], ['shop', 9], ['treasure', 7],
      ]);
      row.push({ id: id++, row: r, col: c, type, next: [], x: 0, y: 0 });
    }
    rows.push(row);
  }
  // Guarantee one elite and one shop somewhere in the middle rows.
  const mid = rows.slice(2, 7).flat();
  if (!mid.some(n => n.type === 'elite')) rng.pick(mid).type = 'elite';
  if (!mid.some(n => n.type === 'shop')) rng.pick(mid.filter(n => n.type !== 'elite')).type = 'shop';

  const boss = { id: id++, row: ROWS, col: 0, type: 'boss', next: [], x: 0, y: 0 };
  rows.push([boss]);

  // Layout: boss at the top, row 0 at the bottom, inside the map panel.
  const x0 = 300, x1 = 1040, yTop = 172, yBot = 736;
  for (const row of rows) {
    for (const n of row) {
      const t = row.length === 1 ? 0.5 : n.col / (row.length - 1);
      n.x = x0 + t * (x1 - x0) + (n.type === 'boss' ? 0 : rng.int(-14, 14));
      n.y = yBot - (n.row / ROWS) * (yBot - yTop);
    }
  }
  // Edges: each node links to the 1-2 nearest nodes in the next row; then make
  // sure every node above row 0 has at least one incoming edge.
  for (let r = 0; r < ROWS; r++) {
    const cur = rows[r], nxt = rows[r + 1];
    for (const n of cur) {
      const sorted = nxt.slice().sort((a, b) => Math.abs(a.x - n.x) - Math.abs(b.x - n.x));
      n.next.push(sorted[0].id);
      if (sorted[1] && rng.chance(0.55) && Math.abs(sorted[1].x - n.x) < 340) n.next.push(sorted[1].id);
    }
    for (const m of nxt) {
      if (!cur.some(n => n.next.includes(m.id))) {
        const nearest = cur.slice().sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0];
        nearest.next.push(m.id);
      }
    }
  }
  const nodes = rows.flat();
  return { act, rows, nodes, byId: Object.fromEntries(nodes.map(n => [n.id, n])), bossId: boss.id };
}
