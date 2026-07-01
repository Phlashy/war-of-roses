// battle.js — lane engine: spawning, movement, combat, stronghold damage.
// Pure logic that mutates gameState. No DOM, no canvas.

const LANE_COUNT = 3;
const LANE_Y = [115, 285, 455];        // canvas y-centres for each lane
const LANE_HALF_HEIGHT = 75;            // for bounding lane click detection
const FIELD_LEFT = 80;                  // default player deploy x at laneLength=1
const FIELD_RIGHT = 880;                // default enemy deploy x at laneLength=1
const STRONGHOLD_OFFSET = 50;           // stronghold sits this far behind deploy line
const UNIT_GAP = 46;                    // minimum spacing between same-side units in a lane
const MAX_CP = 10;
const CP_REGEN_PER_SEC = 1 / 3;         // 1 CP per 3 seconds (multiplied by battle.cpRegen)

let _unitIdCounter = 0;

// Called by main.js when a new battle starts. Initialises any per-battle
// mechanic state on gameState. Re-runnable (safe to call on replays).
function initBattleMechanics(gameState) {
  const b = gameState.battle;

  // Tewkesbury — per-side per-lane lock tracking
  gameState.laneLocks = {
    player: createLaneStates(),
    ai:     createLaneStates(),
  };

  // Bosworth — Stanleys watching from the centre lane
  gameState.stanley = null;
  if (b.mechanic === "betrayal") {
    const span = b.stanleyJoinMax - b.stanleyJoinMin;
    gameState.stanley = {
      joinTime: b.stanleyJoinMin + Math.random() * span,
      joined: false,
      joinedSide: null,
    };
    spawnStanleyUnits(gameState);
  }
}

function createLaneStates() {
  const out = [];
  for (let i = 0; i < LANE_COUNT; i++) out.push({ lockedUntil: null, hadUnits: false });
  return out;
}

// Stanleys spawn neutrally in the middle of the centre lane. They block
// movement (units stop behind them) but do not attack and cannot be attacked
// until they pick a side.
function spawnStanleyUnits(gameState) {
  const b = gameState.battle;
  const lane = b.stanleyLane;
  const playerX = getDeployX("player", b);
  const aiX = getDeployX("ai", b);
  const centre = (playerX + aiX) / 2;
  const count = b.stanleyUnits || 4;
  for (let i = 0; i < count; i++) {
    gameState.units.push({
      id: ++_unitIdCounter,
      side: "neutral",
      type: "swordsman",
      lane,
      x: centre + (i - (count - 1) / 2) * 26,
      hp: UNITS.swordsman.hp * 1.6,
      maxHp: UNITS.swordsman.hp * 1.6,
      attackCooldown: 0,
      alive: true,
      isStanley: true,
    });
  }
}

// Returns the x-coordinate where a side spawns units, accounting for laneLength.
function getDeployX(side, battle) {
  const center = (FIELD_LEFT + FIELD_RIGHT) / 2;
  const halfLength = ((FIELD_RIGHT - FIELD_LEFT) / 2) * (battle.laneLength || 1);
  return side === "player" ? center - halfLength : center + halfLength;
}

// Returns the x-coordinate of a side's stronghold.
function getStrongholdX(side, battle) {
  const deploy = getDeployX(side, battle);
  return side === "player" ? deploy - STRONGHOLD_OFFSET : deploy + STRONGHOLD_OFFSET;
}

// Map a player/ai side to its historical name (lancaster/york), via gameState.
function historicalSide(side, gameState) {
  return side === "player" ? gameState.playerSide : gameState.aiSide;
}

// Try to deploy a unit. Returns true on success, false if blocked (CP, lane cap, etc).
function deployUnit(side, unitType, lane, gameState) {
  if (gameState.outcome) return false;
  const def = UNITS[unitType];
  if (!def) return false;

  // CP check
  if (gameState.cp[side] < def.cpCost) return false;

  // St Albans narrow-lanes mechanic
  const maxPerLane = gameState.battle.maxUnitsPerLane;
  if (maxPerLane) {
    const count = gameState.units.filter(u => u.alive && u.side === side && u.lane === lane).length;
    if (count >= maxPerLane) return false;
  }

  // Tewkesbury last-stand: a previously-empty lane locks for a cooldown after losing all units.
  const lock = gameState.laneLocks && gameState.laneLocks[side] && gameState.laneLocks[side][lane];
  if (lock && lock.lockedUntil !== null && gameState.battleTime < lock.lockedUntil) return false;

  gameState.cp[side] -= def.cpCost;

  gameState.units.push({
    id: ++_unitIdCounter,
    side,
    type: unitType,
    lane,
    x: getDeployX(side, gameState.battle),
    hp: def.hp,
    maxHp: def.hp,
    attackCooldown: 0,
    alive: true,
  });

  // Mark this lane as "has had units" so the last-stand mechanic can later detect emptying.
  if (lock) lock.hadUnits = true;

  return true;
}

function updateBattle(dt, gameState) {
  if (gameState.outcome) return;

  // CP regen
  const regen = CP_REGEN_PER_SEC * (gameState.battle.cpRegen || 1);
  gameState.cp.player = Math.min(MAX_CP, gameState.cp.player + regen * dt);
  gameState.cp.ai = Math.min(MAX_CP, gameState.cp.ai + regen * dt);

  // Update each unit (movement + attacks)
  for (const u of gameState.units) {
    if (u.alive) updateUnit(u, dt, gameState);
  }

  // Sweep dead
  gameState.units = gameState.units.filter(u => u.alive);

  // Tick mechanic state — wind shift, lane locks, Stanley resolution.
  tickMechanics(gameState);

  // Win/loss
  if (gameState.strongholds.player.hp <= 0) gameState.outcome = "defeat";
  else if (gameState.strongholds.ai.hp <= 0) gameState.outcome = "victory";

  gameState.battleTime += dt;
}

function tickMechanics(gameState) {
  const b = gameState.battle;

  // Towton — wind shift roll, once, after windShiftAt seconds.
  if (b.mechanic === "wind" && !gameState.windShifted && gameState.battleTime >= b.windShiftAt) {
    gameState.windShifted = true;
    const prevSide = gameState.windPenaltySide;
    if (Math.random() < b.windShiftChance) {
      gameState.windPenaltySide = gameState.windPenaltySide === "lancaster" ? "york" : "lancaster";
      flashBanner(`The wind shifts — now blowing against ${capitalise(gameState.windPenaltySide)}`);
    } else {
      flashBanner(`The wind holds — ${capitalise(prevSide)} archers still blinded`);
    }
  }

  // Tewkesbury — for the configured last-stand side, lock any lane that emptied,
  // and clear locks that have expired.
  if (b.mechanic === "last_stand") {
    for (const sideKey of ["player", "ai"]) {
      if (historicalSide(sideKey, gameState) !== b.lastStandSide) continue;
      for (let l = 0; l < LANE_COUNT; l++) {
        const state = gameState.laneLocks[sideKey][l];
        const aliveInLane = gameState.units.some(u => u.alive && u.side === sideKey && u.lane === l);
        if (state.hadUnits && !aliveInLane && state.lockedUntil === null) {
          state.lockedUntil = gameState.battleTime + b.lockedLaneCooldown;
        }
        if (state.lockedUntil !== null && gameState.battleTime >= state.lockedUntil) {
          state.lockedUntil = null;
          state.hadUnits = false; // reset so another empty cycle can re-lock
        }
      }
    }
  }

  // Bosworth — Stanleys decide which side to back.
  if (gameState.stanley && !gameState.stanley.joined && gameState.battleTime >= gameState.stanley.joinTime) {
    resolveStanley(gameState);
  }
}

// Stanley join — 70% weighting toward whichever side is currently leading (by
// stronghold HP); 30% flip. With tied HP, pure coin flip.
function resolveStanley(gameState) {
  const playerHp = gameState.strongholds.player.hp;
  const aiHp = gameState.strongholds.ai.hp;
  let leader;
  if (playerHp === aiHp) leader = Math.random() < 0.5 ? "player" : "ai";
  else leader = playerHp > aiHp ? "player" : "ai";

  let chosen;
  if (gameState.battle.stanleyJoinWeighting === "winning") {
    chosen = Math.random() < 0.7 ? leader : (leader === "player" ? "ai" : "player");
  } else {
    chosen = Math.random() < 0.5 ? "player" : "ai";
  }
  gameState.stanley.joined = true;
  gameState.stanley.joinedSide = chosen;
  gameState.stanley.joinedAt = gameState.battleTime; // anchors the post-join glow on each Stanley
  for (const u of gameState.units) {
    if (u.isStanley && u.side === "neutral") u.side = chosen;
  }
  const joinedHouse = historicalSide(chosen, gameState);
  flashBanner(`The Stanleys join ${capitalise(joinedHouse)}!`);
}

function updateUnit(u, dt, gameState) {
  // Neutral units (unactivated Stanleys) just stand in place — no move, no attack.
  if (u.side === "neutral") return;

  const def = UNITS[u.type];
  const dir = u.side === "player" ? 1 : -1;

  u.attackCooldown = Math.max(0, u.attackCooldown - dt);

  // Find frontmost enemy in same lane (in front of me)
  const enemy = findFrontEnemy(u, gameState);
  const range = effectiveRange(u, gameState);

  // Decide target: enemy in range, else stronghold if in range, else move
  let target = null;
  if (enemy) {
    const d = Math.abs(enemy.x - u.x);
    if (d <= range) target = enemy;
  } else {
    const sx = getStrongholdX(u.side === "player" ? "ai" : "player", gameState.battle);
    if (Math.abs(sx - u.x) <= Math.max(range, 18)) target = "stronghold";
  }

  if (target) {
    if (u.attackCooldown === 0) {
      attack(u, target, gameState);
      u.attackCooldown = 1 / def.attackRate;
    }
    return; // engaged units don't move
  }

  // Move forward, but don't overrun an ally ahead of me
  const ally = findAllyAhead(u, gameState);
  let newX = u.x + def.speed * dt * dir;
  if (ally) {
    if (u.side === "player" && newX > ally.x - UNIT_GAP) newX = ally.x - UNIT_GAP;
    if (u.side === "ai" && newX < ally.x + UNIT_GAP) newX = ally.x + UNIT_GAP;
  }
  // Clamp at enemy stronghold
  const enemyStrongholdX = getStrongholdX(u.side === "player" ? "ai" : "player", gameState.battle);
  if (u.side === "player" && newX > enemyStrongholdX) newX = enemyStrongholdX;
  if (u.side === "ai" && newX < enemyStrongholdX) newX = enemyStrongholdX;
  u.x = newX;
}

function effectiveRange(u, gameState) {
  const def = UNITS[u.type];
  let range = def.range;
  // Towton wind: longbowmen on the penalised side have reduced range
  if (gameState.battle.mechanic === "wind" && u.type === "longbowman") {
    const side = historicalSide(u.side, gameState);
    if (side === gameState.windPenaltySide) {
      range *= gameState.battle.windPenaltyRangeMultiplier;
    }
  }
  return range;
}

function findFrontEnemy(u, gameState) {
  let best = null;
  let bestDist = Infinity;
  for (const e of gameState.units) {
    if (!e.alive || e.lane !== u.lane) continue;
    if (e.side === u.side || e.side === "neutral") continue; // Stanleys aren't enemies until they pick a side
    if (u.side === "player" && e.x < u.x) continue;
    if (u.side === "ai" && e.x > u.x) continue;
    const d = Math.abs(e.x - u.x);
    if (d < bestDist) { best = e; bestDist = d; }
  }
  return best;
}

// Block on allies AND on neutral Stanleys — they physically occupy the lane
// even while watching from the sidelines.
function findAllyAhead(u, gameState) {
  let best = null;
  let bestDist = Infinity;
  for (const a of gameState.units) {
    if (!a.alive || a === u || a.lane !== u.lane) continue;
    if (a.side !== u.side && a.side !== "neutral") continue;
    if (u.side === "player" && a.x <= u.x) continue;
    if (u.side === "ai" && a.x >= u.x) continue;
    const d = Math.abs(a.x - u.x);
    if (d < bestDist) { best = a; bestDist = d; }
  }
  return best;
}

function attack(attacker, target, gameState) {
  const def = UNITS[attacker.type];
  let dmg = def.damage;

  if (target === "stronghold") {
    const sh = attacker.side === "player" ? gameState.strongholds.ai : gameState.strongholds.player;
    sh.hp = Math.max(0, sh.hp - dmg);
    return;
  }

  // 1.5× counter bonus
  if (def.counters.includes(target.type)) dmg *= 1.5;
  target.hp -= dmg;
  if (target.hp <= 0) target.alive = false;
}
