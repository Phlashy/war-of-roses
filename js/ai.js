// ai.js — opponent decisions. Intentionally imperfect; tunable via the constants below.

const AI_TICK_MIN = 1.8;        // seconds between decisions (low end)
const AI_TICK_MAX = 3.2;        // seconds between decisions (high end)
const AI_REACTION_MIN = 350;    // ms — added jitter before the deploy actually fires
const AI_REACTION_MAX = 1200;
const AI_COUNTER_CHANCE = 0.35; // probability of picking a counter when one is sensible
const AI_SKIP_CHANCE = 0.18;    // % of ticks where AI deliberately holds CP — humans don't deploy every tick

function aiUpdate(dt, gameState) {
  if (gameState.outcome) return;
  if (!gameState.ai) return;

  gameState.ai.tickTimer -= dt;
  if (gameState.ai.tickTimer > 0) return;
  gameState.ai.tickTimer = AI_TICK_MIN + Math.random() * (AI_TICK_MAX - AI_TICK_MIN);

  // Sometimes the AI holds its CP — humans don't perfectly pipeline deploys,
  // so the AI shouldn't either. Without this it spends CP the instant it's
  // available and out-paces the player in unit count.
  if (Math.random() < AI_SKIP_CHANCE) return;

  if (gameState.cp.ai < 2) return;

  const affordable = gameState.aiRoster.filter(t => UNITS[t].cpCost <= gameState.cp.ai);
  if (affordable.length === 0) return;

  const lane = chooseAiLane(gameState);
  const unitType = chooseAiUnit(gameState, lane, affordable);

  // Reaction delay so the AI feels human, not instant.
  const delay = AI_REACTION_MIN + Math.random() * (AI_REACTION_MAX - AI_REACTION_MIN);
  setTimeout(() => {
    if (!gameState.outcome && !gameState.paused) {
      deployUnit("ai", unitType, lane, gameState);
    }
  }, delay);
}

function chooseAiLane(gameState) {
  // Filter to lanes the AI can actually deploy into. With St Albans'
  // maxUnitsPerLane: 1, a full lane should be skipped or the AI burns whole
  // decision cycles trying to deploy where it can't.
  const maxPerLane = gameState.battle.maxUnitsPerLane;
  const openLanes = [];
  for (let l = 0; l < LANE_COUNT; l++) {
    if (!maxPerLane || countUnits(gameState, "ai", l) < maxPerLane) openLanes.push(l);
  }
  if (openLanes.length === 0) return Math.floor(Math.random() * LANE_COUNT);

  // None of the heuristics below count the AI's own units as a *reason to keep
  // sending more there* — that's the bug we're avoiding. The old "reinforce
  // winning lane" rule was self-amplifying: once 1 unit landed in a lane it
  // became the "winning" lane and reinforcements piled in until the player
  // collapsed the other two.

  const r = Math.random();
  if (r < 0.45) {
    // Engage the player — where their pressure is. Random tie-break so an
    // empty board (or a player evenly spread across lanes) doesn't bias.
    return pickLaneByScore(openLanes, l => countUnits(gameState, "player", l), "max");
  }
  if (r < 0.8) {
    // Anti-pile — pick the AI's own least-stacked lane. Prevents runaway
    // concentration and keeps the front spread across all three lanes.
    return pickLaneByScore(openLanes, l => countUnits(gameState, "ai", l), "min");
  }
  return openLanes[Math.floor(Math.random() * openLanes.length)];
}

function pickLaneByScore(lanes, scoreFn, mode) {
  let bestScore = mode === "max" ? -Infinity : Infinity;
  let candidates = [];
  for (const l of lanes) {
    const s = scoreFn(l);
    if (mode === "max" ? s > bestScore : s < bestScore) {
      bestScore = s; candidates = [l];
    } else if (s === bestScore) {
      candidates.push(l);
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function chooseAiUnit(gameState, lane, affordable) {
  // Counter pick: if the player has cavalry in this lane and we have billman, sometimes pick it.
  const playerCavInLane = gameState.units.some(u =>
    u.alive && u.side === "player" && u.lane === lane && u.type === "lancer"
  );
  if (playerCavInLane && Math.random() < AI_COUNTER_CHANCE && affordable.includes("billman")) {
    return "billman";
  }

  // Counter pick: if the player has heavies (poleaxe/warhammer) and we have macebearer/warhammer, sometimes pick.
  const playerHasHeavy = gameState.units.some(u =>
    u.alive && u.side === "player" && u.lane === lane && (u.type === "poleaxeman" || u.type === "warhammer")
  );
  if (playerHasHeavy && Math.random() < AI_COUNTER_CHANCE) {
    if (affordable.includes("warhammer")) return "warhammer";
    if (affordable.includes("macebearer")) return "macebearer";
  }

  return affordable[Math.floor(Math.random() * affordable.length)];
}

function countUnits(gameState, side, lane) {
  return gameState.units.filter(u => u.alive && u.side === side && u.lane === lane).length;
}

function pickAiRoster(side) {
  const available = unitsAvailableForSide(side);
  // Shuffle and take 3
  const shuffled = available.slice().sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
}
