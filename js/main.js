// main.js — game loop, gameState, screen orchestration.
// gameState is the single source of truth. All systems read/write it.

let gameState;
let _ctx;
let _lastTime = 0;

function init() {
  const campaign = loadCampaign();

  gameState = {
    state: "CAMPAIGN_MAP",
    campaign,
    battle: null,
    playerSide: null,
    aiSide: null,
    playerRoster: [],
    aiRoster: [],
    selectedUnit: null,
    units: [],
    cp: { player: 5, ai: 5 },
    strongholds: {
      player: { hp: 0, maxHp: 0 },
      ai:     { hp: 0, maxHp: 0 },
    },
    battleTime: 0,
    paused: false,
    outcome: null,
    ai: { tickTimer: 1.5 },
    windPenaltySide: null,
    windShifted: false,
  };

  setupPauseMenu(gameState);
  _ctx = document.getElementById("battlefield").getContext("2d");
  showCampaignScreen(gameState);

  _lastTime = performance.now();
  requestAnimationFrame(gameLoop);
}

// Single global loop. Drives the battle simulation only when state is BATTLE;
// other screens are static DOM and ignore the loop entirely.
function gameLoop(now) {
  const dt = Math.min(0.1, (now - _lastTime) / 1000); // clamp big gaps (tab switch)
  _lastTime = now;

  if (gameState.state === "BATTLE") {
    if (!gameState.paused && !gameState.outcome) {
      updateBattle(dt, gameState);
      aiUpdate(dt, gameState);
    }
    drawBattle(_ctx, gameState);
    updateHUD(gameState);

    if (gameState.outcome) {
      gameState.state = "ENDED";
      showEndScreen(gameState);
    }
  } else if (gameState.state === "ENDED") {
    // Keep the final frame on screen behind the end dialog
    drawBattle(_ctx, gameState);
  }

  requestAnimationFrame(gameLoop);
}

// Reset per-battle state and show the roster screen for the chosen battle.
function startBattleFromCampaign(gameState, battle) {
  gameState.battle = battle;
  gameState.playerSide = gameState.campaign.side;
  gameState.aiSide = gameState.playerSide === "lancaster" ? "york" : "lancaster";
  gameState.playerRoster = [];
  gameState.aiRoster = [];
  gameState.selectedUnit = null;
  gameState.units = [];
  gameState.cp = { player: 5, ai: 5 };
  gameState.strongholds = {
    player: { hp: battle.strongholdHp, maxHp: battle.strongholdHp },
    ai:     { hp: battle.strongholdHp, maxHp: battle.strongholdHp },
  };
  gameState.battleTime = 0;
  gameState.paused = false;
  gameState.outcome = null;
  gameState.ai = { tickTimer: 1.5 };
  gameState.windPenaltySide = battle.windPenaltySide || null;
  gameState.windShifted = false;
  gameState.state = "ROSTER_SELECT";

  initBattleMechanics(gameState);

  showRosterScreen(gameState);
}

// Called by the roster screen once the player has confirmed 3 units.
function beginBattle(gameState) {
  gameState.aiRoster = pickAiRoster(gameState.aiSide);
  gameState.state = "BATTLE";
  setupBattleHUD(gameState);
  _lastTime = performance.now(); // avoid a huge first-frame dt if the player lingered
}

function returnToCampaignMap(gameState) {
  gameState.paused = false;
  gameState.state = "CAMPAIGN_MAP";
  document.getElementById("screen-pause").classList.add("hidden");
  showCampaignScreen(gameState);
}

window.addEventListener("DOMContentLoaded", init);
