# War of the Roses: Field of Battle
## Claude Code Implementation Spec — v1.0

---

## Project overview

A browser-based, real-time lane-battle game set during the Wars of the Roses. Two sides — Lancaster and York — deploy historical infantry and cavalry units into three battlefield lanes. Units march automatically, engage enemies on contact, and attack the enemy stronghold when they break through. The player competes against an AI opponent.

The game is structured as a 5-battle historical campaign (chronological order), each with a unique gameplay mechanic reflecting the historical circumstances of that battle. A single-battle polished prototype is built first; campaign shell and remaining battles are added in subsequent phases.

**Target platform:** Browser (Chrome/Safari), deployable to Raspberry Pi home server. No internet connection required during play.

---

## Technical stack

- Vanilla JavaScript (ES6+)
- HTML5 Canvas for battlefield rendering
- HTML/CSS for UI panels (roster selection, HUD, campaign map)
- No frameworks, no build tools, no server required
- Single-folder deployment: all assets self-contained
- Node.js NOT required at runtime (Pi-friendly static file serving)

**File structure:**
```
/war-of-roses/
  index.html          — campaign map / entry point
  game.html           — battle screen
  /js/
    main.js           — game loop, state management
    battle.js         — lane logic, unit movement, combat
    ai.js             — AI opponent behaviour
    units.js          — unit definitions and stats
    battles.js        — battle configs (mechanics, map, narrative)
    render.js         — canvas drawing
    ui.js             — DOM interactions, HUD updates
  /css/
    main.css
    game.css
  /assets/
    /sprites/         — pixel art unit sprites (one per unit type)
    /audio/           — optional: ambient / hit sounds
  CONTRIBUTING.md     — coding standards and conventions
  README.md           — setup and Pi deployment instructions
```

---

## Phase plan

### Phase 1 — Single battle prototype (START HERE)
Build one fully polished battle: **St Albans (1455)**. No campaign shell. Direct entry to battle. Validate all core systems:
- Roster selection screen
- Lane battle engine
- CP system and deployment
- Combat and stronghold damage
- Win/loss screen
- AI behaviour
- St Albans mechanic (narrow lanes, one unit at a time)

### Phase 2 — Campaign shell
- Campaign map / battle select screen (index.html)
- Side selection (Lancaster or York)
- Battle unlock progression (complete battle N to unlock N+1)
- Escape/quit available at all times
- Persistent campaign state via localStorage

### Phase 3 — Remaining battles
Add battles in order, each introducing its unique mechanic:
- Towton (1461)
- Barnet (1471)
- Tewkesbury (1471)
- Bosworth Field (1485)

### Phase 4 — Polish
- Pixel art for all unit types
- Sound effects
- Narrative text per battle (brief historical context)
- Balance tuning

---

## Core systems

### Game loop

Standard `requestAnimationFrame` loop. Target 60fps.

```
update(deltaTime)
  → update CP regeneration
  → update all units (move, attack, die)
  → update AI deployment decisions
  → check win/loss condition
  → apply active battle mechanic modifiers

render()
  → draw background / lane tracks
  → draw units (sprites or placeholder rects)
  → draw strongholds + HP bars
  → draw HUD (CP bar, unit buttons)
```

### State machine

Game states:
- `ROSTER_SELECT` — pre-battle unit selection
- `BATTLE` — active battle
- `PAUSED` — ESC key or pause button
- `VICTORY` / `DEFEAT` — end screen
- `CAMPAIGN_MAP` — between battles (Phase 2+)

### Escape / quit

ESC key (and a visible pause button) available at all times during battle. Pause menu offers:
- Resume
- Restart battle
- Return to campaign map (Phase 2+) / main menu (Phase 1)

No confirmation prompt needed for returning to menu — battle progress is not saved mid-fight.

---

## Command points (CP) system

- Starting CP: 5
- Max CP: 10
- Regen rate: 1 CP per 3 seconds (passive, continuous)
- Unit deploy costs: 2 CP (light units) or 3 CP (heavy/cavalry units)
- CP bar rendered as a segmented visual in the HUD

CP cost per unit:

| Unit | CP cost |
|------|---------|
| Longbowman | 2 |
| Swordsman | 2 |
| Billman | 2 |
| Mace-bearer | 2 |
| Poleaxeman | 3 |
| Lancer (cavalry) | 3 |
| War-hammer | 3 |

---

## Unit definitions

All units share the same data shape. Stats are integers on a 1–100 scale for easy tuning.

```javascript
// units.js
const UNITS = {
  longbowman: {
    name: "Longbowman",
    side: "both",
    cpCost: 2,
    hp: 40,
    speed: 55,        // px per second
    damage: 12,       // per attack
    attackRate: 1.2,  // attacks per second
    range: 180,       // px — fires before contact
    sprite: "longbowman",
    counters: [],
    counteredBy: ["swordsman", "lancer"],
  },
  poleaxeman: {
    name: "Poleaxeman",
    side: "both",
    cpCost: 3,
    hp: 75,
    speed: 30,
    damage: 18,
    attackRate: 0.8,
    range: 10,        // melee
    sprite: "poleaxeman",
    counters: [],
    counteredBy: [],
  },
  swordsman: {
    name: "Swordsman",
    side: "both",
    cpCost: 2,
    hp: 55,
    speed: 55,
    damage: 10,
    attackRate: 1.0,
    range: 10,
    sprite: "swordsman",
    counters: ["longbowman"],
    counteredBy: [],
  },
  // Lancaster only
  lancer: {
    name: "Lancer",
    side: "lancaster",
    cpCost: 3,
    hp: 55,
    speed: 110,       // fastest unit — mounted
    damage: 20,
    attackRate: 0.7,
    range: 10,
    sprite: "lancer",
    counters: [],
    counteredBy: ["billman"],  // billman deals bonus damage vs lancer
  },
  macebearer: {
    name: "Mace-bearer",
    side: "lancaster",
    cpCost: 2,
    hp: 60,
    speed: 38,
    damage: 22,       // armour-crushing — high damage vs heavy units
    attackRate: 0.9,
    range: 10,
    sprite: "macebearer",
    counters: ["poleaxeman", "warhammer"],
    counteredBy: [],
  },
  // Yorkist only
  billman: {
    name: "Billman",
    side: "york",
    cpCost: 2,
    hp: 58,
    speed: 42,
    damage: 14,
    attackRate: 1.0,
    range: 20,        // slight pole reach
    sprite: "billman",
    counters: ["lancer"],   // +50% damage vs lancer
    counteredBy: [],
  },
  warhammer: {
    name: "War-hammer",
    side: "york",
    cpCost: 3,
    hp: 70,
    speed: 30,
    damage: 24,       // armour-piercing — high damage vs heavy units
    attackRate: 0.75,
    range: 10,
    sprite: "warhammer",
    counters: ["poleaxeman"],
    counteredBy: [],
  },
};
```

**Counter mechanic:** When a unit attacks a unit in its `counters` array, deal 1.5× damage. No complex type chart — just the lancer/billman relationship and the armour-crushing/piercing units doing bonus damage to heavies.

---

## Roster selection

- Shown before each battle
- Player picks 3 unit types from their side's 5 available
- Display: unit name, icon/sprite, brief description (1 line), CP cost
- No stats shown — discovery is intentional
- Selected units form the player's deployment pool for the entire battle
- AI selection: randomised from its available units, weighted toward historical flavour per battle

Available by side:

| Lancaster | York |
|-----------|------|
| Longbowman | Longbowman |
| Poleaxeman | Poleaxeman |
| Swordsman | Swordsman |
| Lancer | Billman |
| Mace-bearer | War-hammer |

---

## Lane system

Three horizontal lanes. Each lane is independent.

**Unit behaviour in a lane:**
1. Unit spawns at player's end, begins marching toward enemy end
2. If a ranged unit (longbowman) detects an enemy within range: stop, attack
3. If a melee unit reaches an enemy unit: both stop, exchange attacks
4. When an enemy unit dies, the surviving unit resumes marching
5. If a unit reaches the enemy stronghold end: begins attacking the stronghold

**Multiple units in a lane:**
- Units stack behind the frontmost unit — they do not pass through allies
- If the front unit is a ranged unit engaging at range, melee units behind it wait (they can't pass)
- When front unit dies, the next unit advances

**Lane capacity:** No hard cap on units per lane. Natural stacking via the queue behaviour above.

---

## Stronghold

- Each side has one stronghold, shared across all three lanes
- HP: 100
- Any unit reaching the enemy end attacks the stronghold at that unit's normal damage/rate
- Multiple units attacking simultaneously each deal full damage (no split)
- Stronghold does not fight back
- HP bar always visible in HUD for both sides
- First stronghold to reach 0 HP: that side loses

---

## AI behaviour

The AI is intentionally imperfect — a fun opponent, not optimal play.

```javascript
// ai.js — decision loop, runs every ~1.5 seconds

function aiTick(gameState) {
  if (gameState.cp.ai < 2) return;  // not enough CP, wait

  // Add jitter — AI doesn't react instantly
  const delay = 800 + Math.random() * 1400;  // 0.8–2.2s reaction time

  setTimeout(() => {
    const lane = chooseLane(gameState);
    const unit = chooseUnit(gameState, lane);
    if (unit) deployUnit("ai", unit, lane, gameState);
  }, delay);
}

function chooseLane(gameState) {
  // 60% chance: reinforce the lane AI is winning (most enemy units dying there)
  // 30% chance: attack the weakest player lane (fewest player units)
  // 10% chance: random lane
  // ...
}

function chooseUnit(gameState, lane) {
  // 70% chance: deploy a unit from chosen roster at random
  // 30% chance: check if player has cavalry in that lane, deploy billman as counter
  // Never deploys if would exceed max CP spend threshold
}
```

**AI difficulty knobs (for tuning):**
- `AI_REACTION_MIN` / `AI_REACTION_MAX` — reaction time range in ms
- `AI_COUNTER_CHANCE` — probability of picking a counter unit (0–1)
- `AI_AGGRESSION` — weighting toward attacking vs defending lanes

---

## Battle configurations

Each battle is a config object. The engine reads battle config at start and applies modifiers.

```javascript
// battles.js

const BATTLES = [
  {
    id: "st_albans",
    name: "St Albans",
    year: 1455,
    phase: 1,
    narrative: "The first battle of the Wars of the Roses, fought street by street through the town of St Albans. A short, brutal skirmish — not a pitched battle.",
    mechanic: "narrow_lanes",
    mechanicDescription: "Street fighting: only one unit may be deployed per lane at a time. Lanes are shorter than usual.",
    laneLength: 0.6,      // multiplier on default lane length
    maxUnitsPerLane: 1,   // only one unit active per lane per side at a time
    cpRegen: 1.4,         // slightly faster — quicker tempo
    strongholdHp: 60,     // lower stakes, faster battle
    recommendedSide: null,
  },
  {
    id: "towton",
    name: "Towton",
    year: 1461,
    phase: 3,
    narrative: "The bloodiest battle of the Wars of the Roses, fought in a driving snowstorm. The wind blew directly into Lancastrian faces — their arrows fell short, while Yorkist arrows found their mark.",
    mechanic: "wind",
    mechanicDescription: "Snowstorm: longbowmen on one side have reduced range. A wind shift mid-battle may reverse the advantage.",
    windPenaltySide: "lancaster",   // starts penalising Lancaster archers
    windPenaltyRangeMultiplier: 0.55,
    windShiftAt: 90,    // seconds into battle — wind shifts
    windShiftChance: 0.6,  // 60% chance the wind actually shifts
    laneLength: 1.0,
    strongholdHp: 120,
    recommendedSide: null,
  },
  {
    id: "barnet",
    name: "Barnet",
    year: 1471,
    phase: 3,
    narrative: "Fought in thick fog before dawn. The confusion led to a Yorkist force attacking their own allies — one of the most famous friendly fire incidents in medieval English history.",
    mechanic: "fog",
    mechanicDescription: "Fog of war: the far half of each lane is obscured. Enemy deployments are hidden until they emerge from the fog.",
    fogRevealDistance: 0.5,   // fraction of lane length — units hidden beyond this from player's end
    laneLength: 1.0,
    strongholdHp: 100,
    recommendedSide: null,
  },
  {
    id: "tewkesbury",
    name: "Tewkesbury",
    year: 1471,
    phase: 3,
    narrative: "Lancaster's last real stand, fought with their backs against the River Severn. There was nowhere to retreat.",
    mechanic: "last_stand",
    mechanicDescription: "No retreat: if playing as Lancaster, any lane that loses all its units is locked — no new deployments for 20 seconds.",
    lastStandSide: "lancaster",
    lockedLaneCooldown: 20,   // seconds
    laneLength: 1.0,
    strongholdHp: 100,
    recommendedSide: null,
  },
  {
    id: "bosworth",
    name: "Bosworth Field",
    year: 1485,
    phase: 3,
    narrative: "The decisive final battle. The Stanley family watched from the sidelines with a significant force — and then chose their moment to intervene. Both commanders knew it was coming. Neither knew which way it would go.",
    mechanic: "betrayal",
    mechanicDescription: "The Stanleys: a neutral mercenary force occupies the centre lane. At a random point between 45–90 seconds, they join one side. Both players can see the timer counting down.",
    stanleyLane: 1,           // centre lane (0-indexed)
    stanleyJoinMin: 45,       // earliest join time in seconds
    stanleyJoinMax: 90,       // latest join time in seconds
    stanleyUnits: 4,          // number of units they contribute when joining
    stanleyJoinWeighting: "winning",  // joins the side that's currently winning, 70% weighted
    laneLength: 1.0,
    strongholdHp: 150,        // highest stakes — final battle
    recommendedSide: null,
  },
];
```

---

## Screen designs

### Roster selection screen

```
+--------------------------------------------------+
|  [Battle name]  [Year]                           |
|  [1-line narrative]                              |
|  [Mechanic warning banner]                       |
|                                                  |
|  Choose 3 units                                  |
|                                                  |
|  [ Unit A ] [ Unit B ] [ Unit C ]                |
|  [ Unit D ] [ Unit E ]                           |
|                                                  |
|  Selected: [X] [X] [X]                           |
|                                                  |
|  [ To battle ]         [ < Back ]                |
+--------------------------------------------------+
```

### Battle HUD (during play)

```
+--------------------------------------------------+
| LANCASTER  [====HP====]     [====HP====]  YORK   |  ← stronghold HP
|                                                  |
|  [  LANE 1 battlefield                        ]  |
|  [  LANE 2 battlefield                        ]  |
|  [  LANE 3 battlefield                        ]  |
|                                                  |
| CP: [■■■■■□□□□□]  [Unit A] [Unit B] [Unit C]     |
|                    Lane: [1] [2] [3]    [II] Pause|
+--------------------------------------------------+
```

**Deployment flow:** Player taps a unit button (highlights it), then taps a lane button to deploy. Or tap directly on a lane in the battlefield canvas.

### Pause menu (overlay)

```
+------------------+
|     Paused       |
|                  |
|  [ Resume ]      |
|  [ Restart ]     |
|  [ Main menu ]   |
+------------------+
```

---

## Pixel art sprites

Each unit needs a sprite facing right (York) and left (Lancaster — mirrored or separate). Minimum viable: 16×16px or 24×24px. Placeholder coloured rectangles are acceptable for Phase 1.

Unit sprite list:
- `longbowman` — archer with bow
- `poleaxeman` — heavy soldier with poleaxe
- `swordsman` — soldier with longsword
- `lancer` — mounted soldier with lance (taller than infantry)
- `macebearer` — soldier with mace
- `billman` — soldier with bill (hooked pole weapon)
- `warhammer` — heavy soldier with war-hammer

Stronghold sprites: a castle icon for Lancaster (red rose motif), a castle icon for York (white rose motif).

---

## Raspberry Pi deployment

The game runs as a static site — no build step, no server-side logic.

**Recommended Pi setup:**
```bash
# Serve from Pi using Python (built-in, no install needed)
cd /path/to/war-of-roses
python3 -m http.server 8080

# Or use nginx for a more permanent setup
# Point root to /path/to/war-of-roses
```

**Access from any device on home network:**
```
http://[PI_IP_ADDRESS]:8080
```

**Constraints to keep in mind during development:**
- No ES modules with `import`/`export` unless bundled — use script tags with load order, or a single concatenated JS file for Pi simplicity
- No external CDN dependencies — all assets must be local
- Target Pi 4 or later; Canvas performance is fine at this scale
- localStorage available in browser — safe to use for campaign state

---

## CONTRIBUTING.md (to be created in project root)

The following conventions apply to all code in this project:

- **No frameworks.** Vanilla JS only.
- **No build tools** unless explicitly added for a specific reason — the project must be deployable by dropping the folder onto a Pi.
- **Module pattern:** Each JS file exports a clear set of functions. No global state except the single `gameState` object in `main.js`.
- **gameState is the single source of truth.** All systems read from and write to it. No hidden state in modules.
- **Regression rule:** Before adding a feature, note what existing behaviour it could affect. Test those paths after the change.
- **Naming:** camelCase functions and variables, UPPER_SNAKE_CASE constants.
- **Comments:** Comment the *why*, not the *what*. Complex mechanic logic should have a one-line explanation of the design intent.
- **Balance values** (HP, speed, damage, CP costs, timings) live in `units.js` and `battles.js` — never hardcoded inline. This makes tuning easy without touching logic.

---

## Development order (Phase 1)

1. `index.html` — bare shell, loads scripts in order, placeholder canvas
2. `units.js` — unit definitions (data only, no logic)
3. `battles.js` — St Albans config only
4. `battle.js` — lane engine: unit spawning, movement, melee combat, ranged combat
5. `render.js` — draw lanes, draw units as coloured rects, draw HP bars
6. `ai.js` — basic AI: random lane + unit selection with delay
7. `ui.js` — CP bar, unit buttons, lane selection, pause menu
8. `main.js` — game loop, state machine, win/loss detection
9. Roster selection screen
10. Win/loss screen
11. Apply St Albans mechanic (narrow lanes, maxUnitsPerLane: 1)
12. Replace placeholder rects with pixel art sprites
13. Playtesting + balance pass

---

## Open items (resolve before Phase 2)

- Confirm sprite dimensions with Davin
- Decide on audio: yes/no, and source (generated tones vs recorded)
- Campaign map visual style: illustrated map of England, or simple battle list?
- Should completed battles be replayable from the campaign map?
