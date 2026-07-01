// campaign.js — persistent campaign state via localStorage.
// Tracks chosen side, which battles are unlocked, and which are completed.

const CAMPAIGN_STORAGE_KEY = "war-of-roses-campaign-v1";

function defaultCampaignState() {
  return {
    side: null,                       // "lancaster" | "york" | null
    unlocked: [BATTLES[0].id],        // first battle starts unlocked
    completed: [],                    // ids of completed battles
  };
}

function loadCampaign() {
  try {
    const raw = localStorage.getItem(CAMPAIGN_STORAGE_KEY);
    if (!raw) return defaultCampaignState();
    const parsed = JSON.parse(raw);
    // Light validation — fall back if shape looks wrong, so a bad save can't brick the game
    if (!parsed || !Array.isArray(parsed.unlocked) || !Array.isArray(parsed.completed)) {
      return defaultCampaignState();
    }
    // Always keep the first battle unlocked
    if (!parsed.unlocked.includes(BATTLES[0].id)) parsed.unlocked.push(BATTLES[0].id);
    return parsed;
  } catch (e) {
    return defaultCampaignState();
  }
}

function saveCampaign(state) {
  try {
    localStorage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // localStorage might be disabled — campaign just won't persist between sessions
  }
}

function resetCampaign() {
  try { localStorage.removeItem(CAMPAIGN_STORAGE_KEY); } catch (e) {}
}

// Mark a battle complete and unlock the next one in BATTLES order.
function markBattleComplete(campaign, battleId) {
  if (!campaign.completed.includes(battleId)) campaign.completed.push(battleId);
  const idx = BATTLES.findIndex(b => b.id === battleId);
  if (idx >= 0 && idx + 1 < BATTLES.length) {
    const nextId = BATTLES[idx + 1].id;
    if (!campaign.unlocked.includes(nextId)) campaign.unlocked.push(nextId);
  }
  saveCampaign(campaign);
}

function isBattleUnlocked(campaign, battleId) {
  return campaign.unlocked.includes(battleId);
}

function isBattleComplete(campaign, battleId) {
  return campaign.completed.includes(battleId);
}

function nextBattleAfter(battleId) {
  const idx = BATTLES.findIndex(b => b.id === battleId);
  if (idx < 0 || idx + 1 >= BATTLES.length) return null;
  return BATTLES[idx + 1];
}
