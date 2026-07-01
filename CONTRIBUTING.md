# Contributing

Conventions for anyone working on this project (including future me).

## Ground rules

- **No frameworks.** Vanilla JS only.
- **No build tools.** The project must be deployable by dropping the folder onto a static server (Nginx, Python `http.server`, etc.).
- **No external CDNs.** All assets are local so the game runs offline.

## Code layout

Each JS file exposes a clear set of functions. The single source of truth is `gameState` in `main.js`. All systems read from and write to it — no hidden state in modules.

| File | Responsibility |
|---|---|
| `units.js` | Unit definitions. Data only, no logic. |
| `battles.js` | Battle configs + narrative + aftermath text. Data only. |
| `campaign.js` | localStorage persistence + unlock progression. |
| `battle.js` | Lane engine: spawning, movement, combat, stronghold damage, mechanic ticks. |
| `render.js` | Canvas drawing. Reads `gameState`, mutates nothing. |
| `ai.js` | Opponent decisions. |
| `ui.js` | DOM interactions, HUD updates, screen transitions. |
| `main.js` | Game loop, state machine, screen orchestration. |

## Balance values

HP, speed, damage, CP costs, and timings live in `units.js` and `battles.js`. Never hard-code these inline elsewhere — the point of a config file is that tuning doesn't require touching logic.

## Style

- `camelCase` for functions and variables, `UPPER_SNAKE_CASE` for module constants.
- Comment the *why*, not the *what*. Well-named identifiers document behaviour.
- Complex mechanic logic should have a one-line explanation of the design intent.

## Regression rule

Before adding a feature, note what existing behaviour it could affect. Test those paths after the change. The battles are small enough to playtest in a minute or two — do it.

## Cache-busting

`index.html` loads each script with a `?v=pX-Y` query stamp so the browser doesn't serve stale JS. Bump the version any time you change something a user's browser would otherwise cache aggressively.
