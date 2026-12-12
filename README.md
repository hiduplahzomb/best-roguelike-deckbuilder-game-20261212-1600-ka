# Cinder Court: The Ashen Deck

[![make.fun competition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/hiduplahzomb/best-roguelike-deckbuilder-game-20261212-1600-ka/rank.svg)](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/hiduplahzomb/best-roguelike-deckbuilder-game-20261212-1600-ka/rank.svg)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/hiduplahzomb/best-roguelike-deckbuilder-game-20261212-1600-ka/reward.svg)](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/hiduplahzomb/best-roguelike-deckbuilder-game-20261212-1600-ka/reward.svg)

A complete roguelike deckbuilder in a single offline page — canvas 2D, no
libraries, no network requests, all art and sound procedural.

You are **Vespera Quill**, last archivist of the Cinder Court, a volcanic
palace sinking into floodwater and ash. Climb **3 acts** — the Ashen
Galleries, the Sunken Court, and the Throne of Cinders — through branching
room maps of battles, elites, events, rest hearths, shops and sealed caches,
and ring the Last Bell above the Ashen King.

## What's inside

- **40 unique cards** (Attack / Skill / Power, common–rare, cost 0–3):
  multi-hit, AoE, Burn over time, Vulnerable, Weak, Strength, Ward, draw,
  energy, exhaust, and permanent upgrades (+).
- **18 foes**: 12 court horrors, 3 elites, 3 act bosses — every enemy shows
  its **intent** (attack value, ward, buff, hex, burn, summon) above its head.
- **14 relics**, **6 story events**, draft-1-of-3 rewards after every fight,
  a shop that sells cards/relics and removes cards, rest sites to heal or
  upgrade.
- Status effects you can read at a glance: Burn, Ward, Vulnerable (+50%
  damage taken), Weak (−25% damage dealt), Strength.
- Deterministic runs via `?seed=N`; screenshot scenes via
  `?shot=climax|map|draft|victory&seed=N`.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder:
`node serve.ts`, then http://localhost:8080).

- **Mouse:** click a card, then click its target. Non-target cards play
  immediately. Click glowing map nodes to choose your path.
- **Keyboard:** `1`–`5` select a card, `E` / `Space` ends the turn,
  `M` views the map, `Enter` starts, `R` restarts after victory/defeat.
- You have **3 Energy** per turn and draw 5 cards. Read enemy intent before
  you commit — Ward blocks damage, Burn ticks at the start of the owner's
  turn and ignores Ward.
- Win fights to draft new cards; spend gold at the Ember Market; rest to
  heal 30% or upgrade a card. Beat the boss of Act III to ring the bell.

## License

MIT — see [LICENSE](LICENSE).
