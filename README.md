# War of the Roses: Field of Battle

A browser-based lane-battle game set during the 15th-century Wars of the Roses. Play through five historical battles — St Albans, Towton, Barnet, Tewkesbury, and Bosworth Field — as either the House of Lancaster (red rose) or the House of York (white rose).

## Playing

No build. No server. No dependencies. Open `index.html` in any modern browser, or serve the folder statically:

```bash
python3 -m http.server 8080
# then visit http://localhost:8080
```

## How the game works

- Pick your side on the campaign map. Progress unlocks battle-by-battle.
- Before each battle, choose 3 unit types from the 5 available to your house.
- Deploy units into one of three lanes. Each deploy costs Command Points (CP), which regenerate over time.
- Units march automatically, engage on contact, and attack the enemy stronghold when they break through.
- First stronghold to fall loses.

## The five battles

Each battle has a unique mechanic reflecting its historical circumstances:

| Battle | Year | Mechanic |
|---|---|---|
| St Albans | 1455 | Street fighting — one unit per lane at a time |
| Towton | 1461 | Snowstorm — one side's archers have reduced range; the wind may shift mid-battle |
| Barnet | 1471 | Fog of war — the far half of each lane is obscured |
| Tewkesbury | 1471 | Last stand — a lane that empties locks for 20 seconds |
| Bosworth Field | 1485 | Betrayal — the Stanleys, a neutral force in the centre lane, join whichever side is winning |

## Units

| Unit | Side | CP | Notes |
|---|---|---|---|
| Longbowman | Both | 2 | Ranged. Fragile. |
| Swordsman | Both | 2 | Fast infantry. Counters longbowmen. |
| Poleaxeman | Both | 3 | Heavy armour, slow, brutal. |
| Lancer | Lancaster | 3 | Mounted, fastest, high damage. |
| Mace-bearer | Lancaster | 2 | Crushes heavy units. |
| Billman | York | 2 | Hooked pole — counters lancers. |
| War-hammer | York | 3 | Pierces armour. |

Counter matchups deal 1.5× damage.

## Architecture

Vanilla JavaScript, HTML5 Canvas for the battlefield, DOM for UI. No frameworks, no build tools. All game state lives on a single `gameState` object; each JS module reads and writes to it.

```
index.html          — entry point + all screens
css/                — main + game styles
js/
  units.js          — unit definitions
  battles.js        — battle configs + narratives
  campaign.js       — localStorage progression
  battle.js         — lane engine (spawn, move, combat, mechanics)
  render.js         — canvas drawing
  ai.js             — opponent behaviour
  ui.js             — DOM interactions, HUD
  main.js           — game loop, state machine
```

See `CONTRIBUTING.md` for coding conventions and `war-of-roses-spec.md` for the full design document.
