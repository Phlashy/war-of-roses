// ui.js — DOM interactions, HUD updates, screen transitions.

function hideAllScreens() {
  ["screen-campaign", "screen-roster", "screen-battle", "screen-end", "screen-pause"]
    .forEach(id => document.getElementById(id).classList.add("hidden"));
}

// --- Campaign map ---------------------------------------------------------

function showCampaignScreen(gameState) {
  hideAllScreens();
  document.getElementById("screen-campaign").classList.remove("hidden");

  // Side buttons
  document.querySelectorAll(".campaign-side-btn").forEach(btn => {
    btn.classList.toggle("selected", btn.dataset.side === gameState.campaign.side);
    btn.onclick = () => {
      gameState.campaign.side = btn.dataset.side;
      saveCampaign(gameState.campaign);
      renderCampaignScreen(gameState);
    };
  });

  // Reset button
  document.getElementById("campaign-reset").onclick = () => {
    if (confirm("Reset all campaign progress? Side, unlocks, and completed battles will be cleared.")) {
      resetCampaign();
      gameState.campaign = defaultCampaignState();
      renderCampaignScreen(gameState);
    }
  };

  renderCampaignScreen(gameState);
}

function renderCampaignScreen(gameState) {
  const campaign = gameState.campaign;
  const hasSide = !!campaign.side;

  document.querySelectorAll(".campaign-side-btn").forEach(btn =>
    btn.classList.toggle("selected", btn.dataset.side === campaign.side)
  );
  document.getElementById("campaign-side-hint").style.display = hasSide ? "none" : "block";

  const container = document.getElementById("campaign-battles");
  container.innerHTML = "";

  BATTLES.forEach((battle, idx) => {
    const unlocked = isBattleUnlocked(campaign, battle.id);
    const completed = isBattleComplete(campaign, battle.id);

    const row = document.createElement("div");
    row.className = "battle-row";
    if (!unlocked) row.classList.add("locked");
    if (completed) row.classList.add("completed");

    const statusBadge = completed ? '<span class="badge done">Completed</span>'
                      : unlocked  ? '<span class="badge open">Available</span>'
                      : '<span class="badge locked">Locked</span>';

    row.innerHTML = `
      <div class="battle-number">${idx + 1}</div>
      <div class="battle-year">${battle.year}</div>
      <div class="battle-info">
        <div class="battle-name-row">
          <span class="battle-name">${battle.name}</span>
          ${statusBadge}
        </div>
        <div class="battle-narr">${battle.narrative}</div>
        <div class="battle-mechanic"><strong>Mechanic:</strong> ${battle.mechanicDescription}</div>
      </div>
      <button class="battle-play"${(!unlocked || !hasSide) ? " disabled" : ""}>
        ${completed ? "Replay" : "Play"}
      </button>
    `;

    const btn = row.querySelector(".battle-play");
    btn.onclick = () => {
      if (!unlocked || !hasSide) return;
      startBattleFromCampaign(gameState, battle);
    };
    container.appendChild(row);
  });
}

// --- Roster select --------------------------------------------------------

function showRosterScreen(gameState) {
  hideAllScreens();
  document.getElementById("screen-roster").classList.remove("hidden");

  const battle = gameState.battle;
  document.getElementById("roster-battle-name").textContent = battle.name;
  document.getElementById("roster-battle-year").textContent = battle.year;
  document.getElementById("roster-narrative").textContent = battle.narrative;
  document.getElementById("roster-mechanic").textContent = battle.mechanicDescription;

  // Side is set on the campaign map — show it here as info, not a choice
  const sideName = gameState.playerSide === "lancaster" ? "Lancaster (red rose)" : "York (white rose)";
  document.getElementById("roster-side-info").textContent = "Fighting for: " + sideName;

  // Back button to campaign map
  document.getElementById("roster-back").onclick = () => {
    gameState.state = "CAMPAIGN_MAP";
    showCampaignScreen(gameState);
  };

  renderRosterUnits(gameState);
}

function renderRosterUnits(gameState) {
  const grid = document.getElementById("roster-units");
  grid.innerHTML = "";
  const selected = [];
  const available = unitsAvailableForSide(gameState.playerSide);

  for (const t of available) {
    const def = UNITS[t];
    const card = document.createElement("button");
    card.className = "unit-card";
    card.dataset.type = t;
    card.innerHTML = `
      <div class="unit-card-preview"></div>
      <div class="unit-card-name">${def.name}</div>
      <div class="unit-card-cost">${def.cpCost} CP</div>
      <div class="unit-card-desc">${def.description}</div>
    `;
    // Inject a live formation preview into the card
    const previewSlot = card.querySelector(".unit-card-preview");
    previewSlot.appendChild(createUnitPreviewCanvas(t, gameState.playerSide, { width: 110, height: 64 }));
    card.addEventListener("click", () => {
      const idx = selected.indexOf(t);
      if (idx >= 0) {
        selected.splice(idx, 1);
        card.classList.remove("selected");
      } else if (selected.length < 3) {
        selected.push(t);
        card.classList.add("selected");
      }
      updateSelectedDisplay(selected);
    });
    grid.appendChild(card);
  }

  const confirm = document.getElementById("roster-confirm");
  confirm.disabled = true;
  confirm.onclick = () => {
    if (selected.length !== 3) return;
    gameState.playerRoster = selected.slice();
    beginBattle(gameState);
  };

  function updateSelectedDisplay(s) {
    const slots = ["[ ]", "[ ]", "[ ]"];
    for (let i = 0; i < s.length; i++) slots[i] = `[${UNITS[s[i]].name}]`;
    document.getElementById("roster-selected-display").textContent = slots.join("  ");
    confirm.disabled = s.length !== 3;
  }
}

// --- Battle HUD -----------------------------------------------------------

function setupBattleHUD(gameState) {
  hideAllScreens();
  document.getElementById("screen-battle").classList.remove("hidden");

  document.getElementById("hp-label-left").textContent = gameState.playerSide.toUpperCase();
  document.getElementById("hp-label-right").textContent = gameState.aiSide.toUpperCase();

  const buttons = document.getElementById("unit-buttons");
  buttons.innerHTML = "";
  for (const t of gameState.playerRoster) {
    const def = UNITS[t];
    const btn = document.createElement("button");
    btn.className = "unit-btn";
    btn.dataset.type = t;
    btn.innerHTML = `
      <div class="ub-preview"></div>
      <div class="ub-text">
        <div class="ub-name">${def.name}</div>
        <div class="ub-cost">${def.cpCost} CP</div>
      </div>
    `;
    btn.querySelector(".ub-preview").appendChild(
      createUnitPreviewCanvas(t, gameState.playerSide, { width: 78, height: 50 })
    );
    btn.addEventListener("click", () => {
      gameState.selectedUnit = (gameState.selectedUnit === t) ? null : t;
      updateUnitButtons(gameState);
    });
    buttons.appendChild(btn);
  }

  document.querySelectorAll(".lane-btn").forEach(b => {
    b.onclick = () => tryDeploySelected(gameState, parseInt(b.dataset.lane, 10));
  });

  const canvas = document.getElementById("battlefield");
  canvas.onclick = (e) => {
    const rect = canvas.getBoundingClientRect();
    const cy = (e.clientY - rect.top) * (canvas.height / rect.height);
    tryDeploySelected(gameState, laneFromCanvasY(cy));
  };

  document.getElementById("pause-btn").onclick = () => togglePause(gameState);

  // Refresh mechanic-specific banner immediately so we don't show stale text
  // from a previous battle (e.g. "Stanleys joined Lancaster" lingering when
  // the player replays Bosworth).
  updateBattleInfo(gameState);

  // Also wipe the centre flash-banner overlay. CSS animations on a hidden
  // .screen can re-fire when it un-hides, which is what made the previous
  // battle's "Stanleys join X!" reappear at the top of a new fight.
  const flashEl = document.getElementById("battle-flash");
  if (flashEl) {
    flashEl.classList.remove("show");
    flashEl.textContent = "";
  }
}

function tryDeploySelected(gameState, lane) {
  if (!gameState.selectedUnit || gameState.paused || gameState.outcome) return;
  deployUnit("player", gameState.selectedUnit, lane, gameState);
  updateUnitButtons(gameState);
}

function updateUnitButtons(gameState) {
  document.querySelectorAll(".unit-btn").forEach(btn => {
    const t = btn.dataset.type;
    const def = UNITS[t];
    btn.classList.toggle("selected", gameState.selectedUnit === t);
    btn.classList.toggle("disabled", gameState.cp.player < def.cpCost);
  });
  // When a unit is selected, lane buttons pulse to invite the next click.
  const armed = !!gameState.selectedUnit;
  document.querySelectorAll(".lane-btn").forEach(b => {
    const lane = parseInt(b.dataset.lane, 10);
    const locks = gameState.laneLocks && gameState.laneLocks.player;
    const lock = locks && locks[lane];
    const locked = lock && lock.lockedUntil !== null && gameState.battleTime < lock.lockedUntil;
    b.classList.toggle("locked", !!locked);
    b.classList.toggle("armed", armed && !locked);
    if (locked) {
      const remain = Math.ceil(lock.lockedUntil - gameState.battleTime);
      b.title = `Lane locked — ${remain}s`;
    } else {
      b.title = "";
    }
  });
}

// Battle-info banner — shows mechanic-specific status (wind direction,
// fog warning, Stanley countdown). Centred in the top HUD.
function updateBattleInfo(gameState) {
  const el = document.getElementById("battle-info");
  if (!el) return;
  const b = gameState.battle;
  let html = "";

  if (b.mechanic === "wind") {
    const penaltyHouse = gameState.windPenaltySide;
    const otherHouse = penaltyHouse === "lancaster" ? "york" : "lancaster";
    const left = Math.max(0, b.windShiftAt - gameState.battleTime);
    const shiftLine = !gameState.windShifted
      ? `wind may shift in ${Math.ceil(left)}s`
      : (gameState.windPenaltySide === b.windPenaltySide ? "wind held its course" : "wind has shifted");
    html = `❄ Snowstorm — <strong>${capitalise(penaltyHouse)}</strong> archers blinded · <em>${shiftLine}</em>`;
  } else if (b.mechanic === "fog") {
    html = "🌫 Heavy fog — enemy movements obscured";
  } else if (b.mechanic === "last_stand") {
    html = `⚓ Last stand — ${capitalise(b.lastStandSide)} lanes lock for ${b.lockedLaneCooldown}s if emptied`;
  } else if (b.mechanic === "betrayal" && gameState.stanley) {
    if (!gameState.stanley.joined) {
      const remain = Math.max(0, gameState.stanley.joinTime - gameState.battleTime);
      html = `⚔ Stanleys watching — joining in <strong>${Math.ceil(remain)}s</strong>`;
    } else {
      const joinedHouse = historicalSide(gameState.stanley.joinedSide, gameState);
      const cls = joinedHouse === gameState.playerSide ? "good" : "bad";
      html = `⚔ Stanleys joined <strong class="${cls}">${capitalise(joinedHouse)}</strong>!`;
    }
  } else if (b.mechanic === "narrow_lanes") {
    html = "🏠 Street fighting — one unit per lane at a time";
  }

  el.innerHTML = html;
}

function updateBattlePrompt(gameState) {
  const el = document.getElementById("battle-prompt");
  if (!el) return;
  if (gameState.selectedUnit) {
    const name = UNITS[gameState.selectedUnit].name;
    el.textContent = `${name} ready — now click a lane (1, 2, or 3) or click anywhere in a lane on the battlefield.`;
    el.classList.add("prompt-armed");
  } else {
    el.textContent = "Step 1: click a unit below to select it.   Step 2: click a lane (button 1/2/3, or anywhere in a lane on the battlefield).";
    el.classList.remove("prompt-armed");
  }
}

function updateHUD(gameState) {
  updateBattlePrompt(gameState);
  updateBattleInfo(gameState);

  const cpBar = document.getElementById("cp-bar");
  const cpInt = Math.floor(gameState.cp.player);
  if (cpBar.children.length !== 10) {
    cpBar.innerHTML = "";
    for (let i = 0; i < 10; i++) {
      const seg = document.createElement("div");
      seg.className = "cp-seg";
      cpBar.appendChild(seg);
    }
  }
  for (let i = 0; i < 10; i++) {
    cpBar.children[i].classList.toggle("full", i < cpInt);
  }

  const playerPct = (gameState.strongholds.player.hp / gameState.strongholds.player.maxHp) * 100;
  const aiPct = (gameState.strongholds.ai.hp / gameState.strongholds.ai.maxHp) * 100;
  document.getElementById("hp-player").style.width = Math.max(0, playerPct) + "%";
  document.getElementById("hp-ai").style.width = Math.max(0, aiPct) + "%";

  updateUnitButtons(gameState);
}

// --- Pause / End ----------------------------------------------------------

function togglePause(gameState) {
  if (gameState.outcome) return;
  gameState.paused = !gameState.paused;
  document.getElementById("screen-pause").classList.toggle("hidden", !gameState.paused);
}

function setupPauseMenu(gameState) {
  document.getElementById("pause-resume").onclick = () => togglePause(gameState);
  document.getElementById("pause-restart").onclick = () => {
    document.getElementById("screen-pause").classList.add("hidden");
    startBattleFromCampaign(gameState, gameState.battle);
  };
  document.getElementById("pause-menu").onclick = () => returnToCampaignMap(gameState);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && gameState.state === "BATTLE") togglePause(gameState);
  });
}

function showEndScreen(gameState) {
  document.getElementById("screen-end").classList.remove("hidden");
  const won = gameState.outcome === "victory";
  document.getElementById("end-title").textContent = won ? "Victory" : "Defeat";

  const aiCap = capitalise(gameState.aiSide);
  document.getElementById("end-message").textContent = won
    ? `Your stronghold stands. ${aiCap} has been broken at ${gameState.battle.name}.`
    : `Your banner falls. ${aiCap} carries the day at ${gameState.battle.name}.`;

  if (won) markBattleComplete(gameState.campaign, gameState.battle.id);

  // Aftermath narrative — only on victory; gives historical context bridging to the next battle.
  const aftermathEl = document.getElementById("end-aftermath");
  if (won && gameState.battle.aftermath) {
    aftermathEl.textContent = gameState.battle.aftermath;
    aftermathEl.classList.remove("hidden");
  } else {
    aftermathEl.classList.add("hidden");
  }

  const endButtons = document.getElementById("end-buttons");
  endButtons.innerHTML = "";

  if (won) {
    const next = nextBattleAfter(gameState.battle.id);
    if (next) {
      addEndButton(endButtons, `Next: ${next.name} (${next.year})`, () => {
        document.getElementById("screen-end").classList.add("hidden");
        startBattleFromCampaign(gameState, next);
      });
    } else {
      addEndButton(endButtons, "Campaign complete!", () => {
        document.getElementById("screen-end").classList.add("hidden");
        returnToCampaignMap(gameState);
      });
    }
  }

  addEndButton(endButtons, won ? "Replay battle" : "Try again", () => {
    document.getElementById("screen-end").classList.add("hidden");
    startBattleFromCampaign(gameState, gameState.battle);
  });

  addEndButton(endButtons, "Campaign map", () => {
    document.getElementById("screen-end").classList.add("hidden");
    returnToCampaignMap(gameState);
  });
}

function addEndButton(container, label, onClick) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = onClick;
  container.appendChild(b);
}

function capitalise(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// Briefly overlay a banner on the battlefield. Used for mid-battle events
// the player would otherwise miss — wind shifts, the Stanleys joining a side.
function flashBanner(text) {
  const el = document.getElementById("battle-flash");
  if (!el) return;
  el.textContent = text;
  el.classList.remove("show");
  void el.offsetWidth; // restart CSS animation
  el.classList.add("show");
}
