// render.js — canvas drawing. Reads gameState, mutates nothing.

const SIDE_COLOURS = {
  lancaster: { primary: "#b22222", trim: "#fff8e0" },
  york:      { primary: "#f4f0e0", trim: "#222222" },
};

const UNIT_TINT = {
  longbowman: "#d6c87a",
  poleaxeman: "#888a90",
  swordsman:  "#b0b0b6",
  lancer:     "#b07840",
  macebearer: "#9a6a6a",
  billman:    "#6aa05c",
  warhammer:  "#7a4a30",
};

function drawBattle(ctx, gameState) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;

  // Battlefield ground
  drawGround(ctx, W, H);
  drawLaneSeparators(ctx, W, H);

  // Stronghold zones
  drawStronghold(ctx, gameState, "player");
  drawStronghold(ctx, gameState, "ai");

  // Battle lines (deploy markers)
  const playerDeploy = getDeployX("player", gameState.battle);
  const enemyDeploy = getDeployX("ai", gameState.battle);
  ctx.strokeStyle = "rgba(255, 248, 200, 0.18)";
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(playerDeploy, 20); ctx.lineTo(playerDeploy, H - 20);
  ctx.moveTo(enemyDeploy, 20);  ctx.lineTo(enemyDeploy, H - 20);
  ctx.stroke();
  ctx.setLineDash([]);

  // Locked-lane overlays (Tewkesbury). Render before units so units still draw on top.
  drawLockedLanes(ctx, gameState);

  // Compute fog reveal x for Barnet — used to hide enemy units past the line.
  let fogStart = null;
  if (gameState.battle.mechanic === "fog") {
    const reveal = gameState.battle.fogRevealDistance;
    fogStart = playerDeploy + (enemyDeploy - playerDeploy) * reveal;
  }

  // Units (sorted by lane y so HP bars don't fight)
  const sorted = gameState.units.slice().sort((a, b) => a.lane - b.lane || a.x - b.x);
  for (const u of sorted) {
    if (!u.alive) continue;
    // Barnet — hide enemy units that are still past the fog line (from player POV).
    if (fogStart !== null && u.side === "ai" && u.x > fogStart) continue;
    drawUnit(ctx, u, gameState);
  }

  // Fog overlay drawn LAST so it occludes anything we might still have drawn near the boundary.
  if (fogStart !== null) {
    const grad = ctx.createLinearGradient(fogStart - 40, 0, enemyDeploy + 80, 0);
    grad.addColorStop(0, "rgba(220,225,235,0.0)");
    grad.addColorStop(0.35, "rgba(220,225,235,0.6)");
    grad.addColorStop(1, "rgba(220,225,235,0.92)");
    ctx.fillStyle = grad;
    ctx.fillRect(fogStart - 40, 0, W - fogStart + 40, H);
  }
}

// Tewkesbury locked-lane overlay — diagonal hatching with a red tint on the
// affected side's half of the lane.
function drawLockedLanes(ctx, gameState) {
  if (!gameState.laneLocks || gameState.battle.mechanic !== "last_stand") return;
  const W = ctx.canvas.width;
  const playerStrongholdX = getStrongholdX("player", gameState.battle);
  const enemyStrongholdX = getStrongholdX("ai", gameState.battle);

  for (const sideKey of ["player", "ai"]) {
    for (let l = 0; l < LANE_COUNT; l++) {
      const state = gameState.laneLocks[sideKey][l];
      if (!state || state.lockedUntil === null) continue;
      const y = LANE_Y[l];
      const top = y - LANE_HALF_HEIGHT + 6;
      const bottom = y + LANE_HALF_HEIGHT - 6;
      // Cover that side's half of the lane (their deploy zone)
      const x1 = sideKey === "player" ? 0 : (W / 2);
      const x2 = sideKey === "player" ? (W / 2) : W;
      ctx.save();
      ctx.fillStyle = "rgba(180, 40, 40, 0.18)";
      ctx.fillRect(x1, top, x2 - x1, bottom - top);
      // Hatching
      ctx.strokeStyle = "rgba(180, 40, 40, 0.35)";
      ctx.lineWidth = 1;
      const step = 14;
      for (let hx = x1 - (bottom - top); hx < x2; hx += step) {
        ctx.beginPath();
        ctx.moveTo(hx, top);
        ctx.lineTo(hx + (bottom - top), bottom);
        ctx.stroke();
      }
      // "LOCKED" label + remaining time
      const remain = Math.ceil(state.lockedUntil - gameState.battleTime);
      ctx.font = "bold 14px Georgia, serif";
      ctx.fillStyle = "#fdd";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const labelX = sideKey === "player" ? (playerStrongholdX + 80) : (enemyStrongholdX - 80);
      ctx.fillText(`LOCKED ${remain}s`, labelX, y);
      ctx.restore();
    }
  }
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

function drawGround(ctx, W, H) {
  // Outer (off-field) backdrop — darker earth tone so the playing surface stands out
  ctx.fillStyle = "#2a3a22";
  ctx.fillRect(0, 0, W, H);

  // Each lane gets its own band, alternating shades so they read distinctly
  const laneShades = ["#4a6a40", "#3f5e36", "#4a6a40"];
  for (let i = 0; i < LANE_COUNT; i++) {
    const top = LANE_Y[i] - LANE_HALF_HEIGHT;
    const bottom = LANE_Y[i] + LANE_HALF_HEIGHT;
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, shade(laneShades[i], 1.08));
    grad.addColorStop(0.5, laneShades[i]);
    grad.addColorStop(1, shade(laneShades[i], 0.88));
    ctx.fillStyle = grad;
    ctx.fillRect(0, top, W, bottom - top);
  }

  // Faint dirt-track running down the centre of each lane — implies a marching path
  ctx.fillStyle = "rgba(120, 90, 50, 0.18)";
  for (let i = 0; i < LANE_COUNT; i++) {
    ctx.fillRect(0, LANE_Y[i] - 4, W, 8);
  }

  // Subtle grass speckle for texture
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < 80; i++) {
    const x = (i * 97) % W;
    const y = (i * 53) % H;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawLaneSeparators(ctx, W, H) {
  // Heavy hedgerow-style dividers between lanes
  for (let i = 1; i < LANE_COUNT; i++) {
    const y = (LANE_Y[i - 1] + LANE_Y[i]) / 2;
    // Dark band
    ctx.fillStyle = "#1f2a18";
    ctx.fillRect(0, y - 4, W, 8);
    // Highlight on top edge
    ctx.fillStyle = "rgba(120, 150, 90, 0.25)";
    ctx.fillRect(0, y - 4, W, 1);
    // Shadow on bottom edge
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(0, y + 3, W, 1);
  }

  // Lane number badges down the left edge — orient the player
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < LANE_COUNT; i++) {
    const y = LANE_Y[i];
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.beginPath();
    ctx.arc(20, y, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(200, 160, 80, 0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#c8a050";
    ctx.fillText(String(i + 1), 20, y + 1);
  }
  ctx.textAlign = "start";
  ctx.textBaseline = "alphabetic";
}

// Adjust a hex colour by a multiplier (>1 lightens, <1 darkens). Quick helper for lane shading.
function shade(hex, mult) {
  const n = parseInt(hex.slice(1), 16);
  let r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 0xff) * mult)));
  let g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 0xff) * mult)));
  let b = Math.min(255, Math.max(0, Math.round((n & 0xff) * mult)));
  return `rgb(${r},${g},${b})`;
}

function drawStronghold(ctx, gameState, side) {
  const x = getStrongholdX(side, gameState.battle);
  const sideName = historicalSide(side, gameState);
  const colours = SIDE_COLOURS[sideName];
  const sh = side === "player" ? gameState.strongholds.player : gameState.strongholds.ai;
  const hpFrac = sh.maxHp > 0 ? Math.max(0, sh.hp / sh.maxHp) : 1;
  const t = gameState.battleTime || 0;

  // Stone palette — Lancaster gets warmer sandstone, York cooler ashlar.
  const isLan = sideName === "lancaster";
  const stone = {
    face:      isLan ? "#a89070" : "#a8a8b0",
    shadow:    isLan ? "#5a4030" : "#504858",
    highlight: isLan ? "#c8b090" : "#c8c8d0",
    mortar:    "#2a1f14",
  };

  const keepW = 40;
  const keepTop = 60;
  const keepBottom = ctx.canvas.height - 60;
  const turretW = 16;
  const turretTop = 96;
  const turretX = keepW / 2 + turretW / 2 - 3;

  // Ground shadow / mound
  ctx.fillStyle = "rgba(20, 14, 8, 0.45)";
  ctx.beginPath();
  ctx.ellipse(x, keepBottom + 6, 52, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Flanking turrets (drawn first so keep overlaps slightly for depth)
  drawCastleTurret(ctx, x - turretX, turretTop, keepBottom, turretW, stone, hpFrac);
  drawCastleTurret(ctx, x + turretX, turretTop, keepBottom, turretW, stone, hpFrac);

  // Central keep
  const gateDir = side === "player" ? 1 : -1;
  drawCastleKeep(ctx, x, keepTop, keepBottom, keepW, stone, sideName, gateDir, hpFrac);

  // Banner above the keep — cloth flutters toward the battlefield
  drawHouseBanner(ctx, x, keepTop - 30, gateDir, sideName, colours, hpFrac, t);

  // Smoke from damage
  if (hpFrac < 0.6) drawCastleSmoke(ctx, x - 10, keepTop + 50, t,       hpFrac);
  if (hpFrac < 0.3) drawCastleSmoke(ctx, x + 12, keepTop + 80, t + 1.7, hpFrac);
}

function drawCastleTurret(ctx, cx, top, bottom, w, stone, hpFrac) {
  // Stone body
  ctx.fillStyle = stone.face;
  ctx.fillRect(cx - w/2, top, w, bottom - top);
  // Right-side shadow strip
  ctx.fillStyle = stone.shadow;
  ctx.fillRect(cx + w/2 - 3, top, 3, bottom - top);
  // Left-side highlight
  ctx.fillStyle = stone.highlight;
  ctx.fillRect(cx - w/2, top, 2, bottom - top);

  // Horizontal mortar courses (stone block rows)
  ctx.fillStyle = stone.mortar;
  for (let y = top + 14; y < bottom; y += 22) {
    ctx.fillRect(cx - w/2, y, w, 1);
  }
  // Staggered vertical mortar joints
  for (let y = top + 4, row = 0; y < bottom - 8; y += 22, row++) {
    const offset = (row % 2 === 0) ? w/2 : 0;
    ctx.fillRect(cx - w/2 + offset, y, 1, 8);
    if (row % 2 === 0) {
      ctx.fillRect(cx + w/2 - 4, y, 1, 8);
      ctx.fillRect(cx - w/2 + 4, y, 1, 8);
    }
  }

  // Crenellations (alternating teeth, with damage gaps below ~70% HP)
  drawCrenellations(ctx, cx, top, w, stone, hpFrac);

  // Arrow slits
  ctx.fillStyle = "#1a0f08";
  for (let y = top + 30; y < bottom - 60; y += 60) {
    ctx.fillRect(cx - 1, y, 2, 9);
  }
}

function drawCastleKeep(ctx, cx, top, bottom, w, stone, sideName, gateDir, hpFrac) {
  // Body
  ctx.fillStyle = stone.face;
  ctx.fillRect(cx - w/2, top, w, bottom - top);
  ctx.fillStyle = stone.shadow;
  ctx.fillRect(cx + w/2 - 4, top, 4, bottom - top);
  ctx.fillStyle = stone.highlight;
  ctx.fillRect(cx - w/2, top, 3, bottom - top);

  // Mortar courses
  ctx.fillStyle = stone.mortar;
  for (let y = top + 16; y < bottom; y += 26) {
    ctx.fillRect(cx - w/2, y, w, 1);
  }
  // Staggered vertical joints
  for (let y = top + 4, row = 0; y < bottom - 8; y += 26, row++) {
    const offset = (row % 2 === 0) ? w/3 : (2*w/3);
    ctx.fillRect(cx - w/2 + offset, y, 1, 12);
    ctx.fillRect(cx - w/2 + (w - offset), y, 1, 12);
  }

  // Crenellations
  drawCrenellations(ctx, cx, top, w, stone, hpFrac);

  // Rose emblem high on the keep face (house colour, prominent)
  drawCastleRose(ctx, cx, top + 140, sideName, false);

  // Arrow slits flanking the rose
  ctx.fillStyle = "#1a0f08";
  for (let y = top + 60; y < top + 220; y += 36) {
    if (Math.abs(y - (top + 140)) < 18) continue; // skip near rose
    ctx.fillRect(cx - w/2 + 7, y, 2, 9);
    ctx.fillRect(cx + w/2 - 9, y, 2, 9);
  }

  // Gate (portcullis), facing the battlefield
  drawCastleGate(ctx, cx, bottom - 56, gateDir);

  // Cracks from damage
  if (hpFrac < 0.7) drawCastleCracks(ctx, cx, top, bottom, w, hpFrac);
}

function drawCrenellations(ctx, cx, top, w, stone, hpFrac) {
  // Solid parapet base
  ctx.fillStyle = stone.face;
  ctx.fillRect(cx - w/2, top - 8, w, 8);
  ctx.fillStyle = stone.shadow;
  ctx.fillRect(cx - w/2, top - 8, w, 1);
  ctx.fillStyle = stone.highlight;
  ctx.fillRect(cx - w/2, top - 8, w, 1.4);
  ctx.fillStyle = stone.shadow;
  ctx.fillRect(cx - w/2, top - 1, w, 1);

  // Tooth count scales with wall width (one tooth ≈ 5px including gap)
  const toothW = 4;
  const gapW = 2;
  const cycle = toothW + gapW;
  const startX = cx - w/2;
  const teeth = Math.floor(w / cycle);

  // Damage knocks out some teeth — pseudo-stable per (cx, hpBucket)
  const seed = Math.floor(cx) ^ Math.floor((1 - hpFrac) * 10);
  for (let i = 0; i < teeth; i++) {
    const tx = startX + i * cycle;
    // Stable knockout selection
    const broken = hpFrac < 0.7 && ((seed + i * 7) % 10) < Math.floor((1 - hpFrac) * 6);
    if (broken) continue;
    ctx.fillStyle = stone.face;
    ctx.fillRect(tx, top - 14, toothW, 6);
    ctx.fillStyle = stone.highlight;
    ctx.fillRect(tx, top - 14, toothW, 1.2);
    ctx.fillStyle = stone.shadow;
    ctx.fillRect(tx + toothW - 1, top - 14, 1, 6);
  }
}

function drawCastleGate(ctx, cx, y, dir) {
  const gw = 18;
  const gh = 32;
  // Arch (rounded top)
  ctx.fillStyle = "#1a1008";
  ctx.beginPath();
  ctx.moveTo(cx - gw/2, y + gh);
  ctx.lineTo(cx - gw/2, y + 8);
  ctx.quadraticCurveTo(cx - gw/2, y, cx, y);
  ctx.quadraticCurveTo(cx + gw/2, y, cx + gw/2, y + 8);
  ctx.lineTo(cx + gw/2, y + gh);
  ctx.closePath();
  ctx.fill();

  // Portcullis bars
  ctx.fillStyle = "#604030";
  for (let i = 1; i < 5; i++) {
    const bx = cx - gw/2 + i * (gw/5);
    ctx.fillRect(bx - 0.6, y + 5, 1.2, gh - 5);
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(cx - gw/2 + 1, y + 6 + i * 6, gw - 2, 1);
  }
  // Stone arch keystone
  ctx.fillStyle = "#7a6048";
  ctx.beginPath();
  ctx.moveTo(cx - 2, y + 1);
  ctx.lineTo(cx + 2, y + 1);
  ctx.lineTo(cx + 1.4, y - 1.5);
  ctx.lineTo(cx - 1.4, y - 1.5);
  ctx.closePath();
  ctx.fill();
}

// 5-petal heraldic rose. sideName picks the colour, `forBanner` flips it
// to opposite-house colour for banner contrast.
function drawCastleRose(ctx, cx, cy, sideName, forBanner) {
  const r = forBanner ? 5 : 9;
  const useLan = forBanner ? sideName !== "lancaster" : sideName === "lancaster";
  const petalOuter = useLan ? "#c8302a" : "#f4f0e0";
  const petalInner = useLan ? "#8a1810" : "#c8c0a8";
  const centerCol = "#e0b860";
  const centerDot = "#6a3a18";

  // Outer petal halo (slightly darker)
  ctx.fillStyle = petalInner;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 1.3, 0, Math.PI * 2);
  ctx.fill();

  // 5 petals at pentagon vertices (top petal up)
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI / 5) - Math.PI / 2;
    const px = cx + Math.cos(a) * (r * 0.55);
    const py = cy + Math.sin(a) * (r * 0.55);
    ctx.fillStyle = petalOuter;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  // Center disc + dot
  ctx.fillStyle = centerCol;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = centerDot;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
}

// Banner cloth on a pole, flag flutters in `dir` direction (+1 right, -1 left).
function drawHouseBanner(ctx, x, y, dir, sideName, colours, hpFrac, t) {
  // Pole
  ctx.fillStyle = "#3a2818";
  ctx.fillRect(x - 1, y, 2, 34);
  // Pole tip ornament
  ctx.fillStyle = "#e0b860";
  ctx.beginPath();
  ctx.arc(x, y - 1, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#6a3a18";
  ctx.lineWidth = 0.6;
  ctx.stroke();

  // Cloth — torn when stronghold is hurt
  const torn = hpFrac < 0.3;
  const wave = Math.sin(t * 2.2) * 1.4;
  const w = torn ? 18 : 26;
  const h = 18;

  ctx.fillStyle = colours.primary;
  ctx.beginPath();
  ctx.moveTo(x, y + 2);
  if (torn) {
    ctx.lineTo(x + dir * w,            y + 3 + wave);
    ctx.lineTo(x + dir * (w - 4),      y + 7);
    ctx.lineTo(x + dir * (w + 1),      y + 11 - wave);
    ctx.lineTo(x + dir * (w - 6),      y + 14);
    ctx.lineTo(x + dir * (w - 1),      y + 18);
  } else {
    ctx.lineTo(x + dir * w,            y + 3 + wave);
    ctx.lineTo(x + dir * (w - 4),      y + h/2);
    ctx.lineTo(x + dir * w,            y + h - 1 - wave);
  }
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();

  // Top trim band
  ctx.fillStyle = colours.trim;
  const trimX = dir > 0 ? x : x + dir * w * 0.85;
  ctx.fillRect(trimX, y + 2, Math.abs(w * 0.85), 1.6);

  // Rose on banner (high contrast)
  if (!torn) {
    drawCastleRose(ctx, x + dir * (w * 0.5), y + h/2 + 1, sideName, true);
  }
}

function drawCastleSmoke(ctx, x, y, t, hpFrac) {
  const intensity = 1 - hpFrac;
  for (let i = 0; i < 3; i++) {
    const offset = ((t * 12) + i * 16) % 48;
    const py = y - offset;
    const r = 5 + i * 1.5 + Math.sin(t * 2 + i) * 0.6;
    const alpha = Math.max(0, (0.45 - i * 0.12) * intensity);
    ctx.fillStyle = `rgba(60, 50, 50, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x + Math.sin(t * 1.5 + i * 1.7) * 2.5, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ember glow at the base when heavily damaged
  if (hpFrac < 0.25) {
    const pulse = 0.5 + Math.sin(t * 4) * 0.3;
    ctx.fillStyle = `rgba(220, 100, 30, ${pulse * intensity})`;
    ctx.fillRect(x - 5, y + 4, 10, 3.5);
  }
}

function drawCastleCracks(ctx, cx, top, bottom, w, hpFrac) {
  const count = hpFrac < 0.3 ? 4 : hpFrac < 0.5 ? 3 : 2;
  ctx.strokeStyle = "rgba(20, 10, 5, 0.65)";
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    const seed = (i * 41 + Math.floor(cx)) & 0xff;
    const startY = top + 50 + (seed % 180);
    const startX = cx - w/2 + 6 + (seed % (w - 12));
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + ((seed % 6) - 3), startY + 14);
    ctx.lineTo(startX + (((seed * 7) % 6) - 3), startY + 28);
    ctx.lineTo(startX + (((seed * 3) % 4) - 2), startY + 40);
    ctx.stroke();
  }
}

// === Formation-based unit rendering ==================================
// Each unit type is drawn as a small formation of individual figures. Each
// figure carries the appropriate weapon and is tinted by the unit's house
// (Lancaster red / York white). As HP drops, figures at the end of the
// formation array become "fallen" silhouettes. When a unit attacks, the
// figures briefly switch to an attack pose (bow drawn, sword raised,
// lance lowered, etc).
//
// Figure offsets are given relative to the unit's anchor (u.x, lane Y),
// with +dx pointing toward the enemy (rendered facing direction).

const FORMATION_WIDTH = 72;
const FORMATION_HEIGHT = 56;

// Order in `figures` is also the fall order — the LAST entry is the first
// to drop to a casualty. Front-line index 0 is therefore the unit's "leader"
// and survives the longest.
const FORMATIONS = {
  longbowman: {
    weapon: "bow",
    figures: [
      { dx:  17, dy: -12 }, { dx:  17, dy:  0 }, { dx:  17, dy:  12 },
      { dx:  -4, dy:  -6 }, { dx:  -4, dy:  6 },
    ],
  },
  swordsman: {
    weapon: "sword",
    figures: [
      { dx:  15, dy: -14 }, { dx:  15, dy:  0 }, { dx:  15, dy:  14 },
      { dx:  -4, dy:  -7 }, { dx:  -4, dy:  7 },
    ],
  },
  billman: {
    weapon: "bill",
    figures: [
      { dx:  16, dy: -14 }, { dx:  16, dy:  0 }, { dx:  16, dy:  14 },
      { dx:  -3, dy:  -7 }, { dx:  -3, dy:  7 },
    ],
  },
  macebearer: {
    weapon: "mace",
    figures: [
      { dx:  15, dy: -12 }, { dx:  15, dy:  12 },
      { dx:  -4, dy:  -7 }, { dx:  -4, dy:  7 },
    ],
  },
  poleaxeman: {
    weapon: "poleaxe",
    figures: [
      { dx:  17, dy: -15 }, { dx:  17, dy:  0 }, { dx:  17, dy:  15 },
    ],
  },
  warhammer: {
    weapon: "hammer",
    figures: [
      { dx:  17, dy: -15 }, { dx:  17, dy:  0 }, { dx:  17, dy:  15 },
    ],
  },
  lancer: {
    weapon: "lance",
    mounted: true,
    figures: [
      { dx:  17, dy: -16 }, { dx:  17, dy:  0 }, { dx:  17, dy:  16 },
    ],
  },
};

function drawUnit(ctx, u, gameState) {
  const def = UNITS[u.type];
  const cy = LANE_Y[u.lane];
  const cx = u.x;
  const isNeutral = u.side === "neutral";
  const sideName = isNeutral ? null : historicalSide(u.side, gameState);
  const dir = isNeutral ? 0 : (u.side === "player" ? 1 : -1);

  // Attack pose: 0..1, climbs to 1 right after firing, decays to 0 over 0.3s
  const cooldownTotal = 1 / def.attackRate;
  const timeSinceAttack = cooldownTotal - u.attackCooldown;
  let attackPose = 0;
  if (timeSinceAttack >= 0 && timeSinceAttack < 0.3 && u.attackCooldown > 0) {
    attackPose = 1 - (timeSinceAttack / 0.3);
  }

  const hpFrac = isNeutral ? 1 : u.hp / u.maxHp;

  // Range indicator for archers actively engaging
  if (def.range > 60 && u.attackCooldown > 0 && !isNeutral) {
    const range = effectiveRange(u, gameState);
    ctx.strokeStyle = "rgba(255, 240, 180, 0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + range * dir, cy);
    ctx.stroke();
  }

  drawFormationAt(ctx, cx, cy, {
    type: u.type,
    sideName,
    isNeutral,
    dir,
    attackPose,
    hpFrac,
  });

  // Stanley standard — a banner above the formation that persists before AND
  // after they pick a side, so the player can always see "those are the
  // Stanleys, and right now they're with X."
  if (u.isStanley) {
    drawStanleyStandard(ctx, cx, cy, isNeutral ? null : sideName, gameState.battleTime || 0);

    // Brief halo on each Stanley for ~2.5s after they pick a side, so the
    // colour transition is impossible to miss even with the flash banner up.
    const joinedAt = gameState.stanley && gameState.stanley.joinedAt;
    if (joinedAt != null && !isNeutral) {
      const elapsed = (gameState.battleTime || 0) - joinedAt;
      if (elapsed >= 0 && elapsed < 2.5) {
        const fade = 1 - (elapsed / 2.5);
        const pulse = 0.5 + Math.sin(elapsed * 12) * 0.4;
        const ringR = 28 + elapsed * 14;
        ctx.strokeStyle = `rgba(248, 216, 120, ${fade * pulse})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Neutral "?" badge above the formation (Stanleys pre-join)
  if (isNeutral) {
    // Pulsing yellow disc with "?"
    const t = (gameState.battleTime || 0) * 2;
    const pulse = 1 + Math.sin(t) * 0.15;
    const badgeY = cy - FORMATION_HEIGHT/2 - 22;
    ctx.fillStyle = "rgba(40, 20, 8, 0.85)";
    ctx.beginPath();
    ctx.arc(cx, badgeY, 11 * pulse, 0, Math.PI*2);
    ctx.fill();
    ctx.strokeStyle = "#f8d878";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#fff0c0";
    ctx.font = "bold 16px Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("?", cx, badgeY + 1);
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
    return;
  }

  // Small HP bar — only when wounded, so the visible casualties carry most of the feedback.
  if (hpFrac < 1.0) {
    const barW = FORMATION_WIDTH - 8;
    const barX = cx - barW / 2;
    const barY = cy - FORMATION_HEIGHT / 2 - 4;
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(barX, barY, barW, 3);
    ctx.fillStyle = hpFrac > 0.5 ? "#5cd05c" : hpFrac > 0.25 ? "#d8c050" : "#d04040";
    ctx.fillRect(barX, barY, barW * Math.max(0, hpFrac), 3);
  }
}

// Reusable formation renderer — used by drawUnit on the live battlefield AND
// by the roster/HUD preview canvases so the previews always match what the
// player will see deployed.
function drawFormationAt(ctx, cx, cy, opts) {
  const type = opts.type;
  const dir = opts.dir == null ? 1 : opts.dir;
  const sideName = opts.sideName;
  const isNeutral = !!opts.isNeutral;
  const attackPose = opts.attackPose || 0;
  const hpFrac = opts.hpFrac == null ? 1 : opts.hpFrac;

  const tunic = isNeutral ? "#6c6c74" : (sideName ? SIDE_COLOURS[sideName].primary : "#888");
  const accent = isNeutral ? "#3a3a40" : (UNIT_TINT[type] || "#9a8060");
  const helm = isNeutral ? "#454552" : "#3a3a44";

  const formation = FORMATIONS[type] || FORMATIONS.swordsman;
  const figures = formation.figures;
  const figureCount = figures.length;
  const standing = isNeutral ? figureCount : Math.max(1, Math.ceil(hpFrac * figureCount));
  const drawDir = dir || 1;

  // Draw fallen first so standing overlap them
  for (let i = standing; i < figureCount; i++) {
    const f = figures[i];
    drawFallenFigure(ctx, cx + f.dx * drawDir, cy + f.dy, tunic);
  }
  for (let i = 0; i < standing; i++) {
    const f = figures[i];
    const fx = cx + f.dx * drawDir;
    const fy = cy + f.dy;
    if (formation.mounted) {
      drawMountedFigure(ctx, fx, fy, drawDir, tunic, accent, helm, attackPose);
    } else {
      drawSoldierFigure(ctx, fx, fy, drawDir, tunic, accent, helm, formation.weapon, attackPose);
    }
  }
}

// Hi-DPI canvas factory for unit previews. Used by the roster and battle HUD
// so what you see when choosing matches what you see on the field.
function createUnitPreviewCanvas(type, sideName, options) {
  options = options || {};
  const width = options.width || 90;
  const height = options.height || 56;
  const dpr = window.devicePixelRatio || 1;

  const c = document.createElement("canvas");
  c.width = width * dpr;
  c.height = height * dpr;
  c.style.width = width + "px";
  c.style.height = height + "px";
  const ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = false;

  drawFormationAt(ctx, width / 2, height / 2 + 4, {
    type, sideName,
    dir: options.dir == null ? 1 : options.dir,
    attackPose: 0,
    hpFrac: 1,
  });
  return c;
}

// === Individual figures ==============================================

// A standing foot soldier. cy is approximately the soldier's chest line.
function drawSoldierFigure(ctx, cx, cy, dir, tunic, accent, helm, weapon, attackPose) {
  const d = dir || 1;

  // Legs (dark hose)
  ctx.fillStyle = "#2a1a0c";
  ctx.fillRect(cx - 3, cy + 6, 2.4, 7);
  ctx.fillRect(cx + 0.6, cy + 6, 2.4, 7);

  // Boots
  ctx.fillStyle = "#1a0e08";
  ctx.fillRect(cx - 3.6, cy + 12.5, 3, 2);
  ctx.fillRect(cx + 0.6, cy + 12.5, 3, 2);

  // Tunic body (house colour)
  ctx.fillStyle = tunic;
  ctx.fillRect(cx - 4, cy - 4, 8, 12);
  // Tunic highlight stripe
  ctx.fillStyle = lighten(tunic, 1.2);
  ctx.fillRect(cx - 4, cy - 4, 8, 1.4);
  // V-neck shadow
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.beginPath();
  ctx.moveTo(cx - 1.4, cy - 4);
  ctx.lineTo(cx, cy - 1.5);
  ctx.lineTo(cx + 1.4, cy - 4);
  ctx.closePath();
  ctx.fill();

  // Belt + accent (unit colour) — the per-unit identifier band
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 4, cy + 4.5, 8, 1.8);
  // Belt buckle
  ctx.fillStyle = "#3a2814";
  ctx.fillRect(cx - 0.8, cy + 4.7, 1.6, 1.4);

  // Arms (sleeves)
  ctx.fillStyle = tunic;
  ctx.fillRect(cx - 5.6, cy - 3, 1.8, 7);
  ctx.fillRect(cx + 3.8, cy - 3, 1.8, 7);
  // Sleeve cuffs
  ctx.fillStyle = darken(tunic, 0.7);
  ctx.fillRect(cx - 5.6, cy + 3, 1.8, 1);
  ctx.fillRect(cx + 3.8, cy + 3, 1.8, 1);

  // Head (skin)
  ctx.fillStyle = "#d2b088";
  ctx.beginPath();
  ctx.arc(cx, cy - 8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  // Chin shadow
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.fillRect(cx - 2.6, cy - 5.5, 5.2, 1);

  // Helm — kettle helmet, larger for heavies
  const isHeavy = weapon === "poleaxe" || weapon === "hammer";
  ctx.fillStyle = helm;
  ctx.fillRect(cx - 3.6, cy - 11.5, 7.2, 3.2);
  // Brim
  if (isHeavy) {
    ctx.fillRect(cx - 4.2, cy - 8.6, 8.4, 1.2);
  } else {
    ctx.fillRect(cx - 3.9, cy - 8.6, 7.8, 1);
  }
  // Helm highlight
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(cx - 3, cy - 11, 6, 0.9);
  // Helm shadow on right (depth)
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  ctx.fillRect(cx + 2.4, cy - 11.5, 1.2, 3.2);

  // Weapon
  drawWeapon(ctx, cx, cy, d, weapon, attackPose);
}

// Mounted figure: horse + rider with lance. cy is approximately the horse's back.
function drawMountedFigure(ctx, cx, cy, dir, tunic, accent, helm, attackPose) {
  const d = dir || 1;

  // Horse body — torso ellipse
  ctx.fillStyle = "#4a3020";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 13, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Underbelly shadow
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.fillRect(cx - 11, cy + 8, 22, 1.6);

  // Horse legs
  ctx.fillStyle = "#3a2418";
  ctx.fillRect(cx - 9, cy + 7.5, 2.2, 7.5);
  ctx.fillRect(cx - 3, cy + 7.5, 2.2, 7.5);
  ctx.fillRect(cx + 3, cy + 7.5, 2.2, 7.5);
  ctx.fillRect(cx + 8, cy + 7.5, 2.2, 7.5);
  // Hooves
  ctx.fillStyle = "#1a0e08";
  ctx.fillRect(cx - 9.4, cy + 14, 3, 1.4);
  ctx.fillRect(cx - 3.4, cy + 14, 3, 1.4);
  ctx.fillRect(cx + 2.6, cy + 14, 3, 1.4);
  ctx.fillRect(cx + 7.6, cy + 14, 3, 1.4);

  // Horse head + neck (faces dir)
  const headX = cx + d * 12;
  const headY = cy - 3;
  ctx.fillStyle = "#4a3020";
  ctx.beginPath();
  ctx.moveTo(cx + d * 7, cy);
  ctx.lineTo(headX - d * 1.5, headY);
  ctx.lineTo(headX + d * 5, headY);
  ctx.lineTo(headX + d * 6, headY + 3);
  ctx.lineTo(cx + d * 9, cy + 3);
  ctx.closePath();
  ctx.fill();
  // Mane
  ctx.fillStyle = "#2a180c";
  ctx.fillRect(cx + d * 4, cy - 4.5, d * 4.5, 3);
  // Eye
  ctx.fillStyle = "#fff";
  ctx.fillRect(headX + d * 2, headY + 0.5, 1, 1);
  ctx.fillStyle = "#000";
  ctx.fillRect(headX + d * 2.3, headY + 0.7, 0.5, 0.6);
  // Nostril
  ctx.fillStyle = "#1a0a04";
  ctx.fillRect(headX + d * 4.5, headY + 1.5, 0.8, 0.8);

  // Caparison (house-coloured horse cloth)
  ctx.fillStyle = tunic;
  ctx.fillRect(cx - 10, cy + 1.5, 20, 4.5);
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 10, cy + 1.5, 20, 1.2);
  // Caparison fringe
  ctx.fillStyle = darken(tunic, 0.7);
  for (let i = -4; i <= 4; i++) {
    ctx.fillRect(cx + i * 2.4, cy + 5.7, 1.6, 1);
  }

  // Rider — torso
  ctx.fillStyle = tunic;
  ctx.fillRect(cx - 3.6, cy - 10, 7.2, 8.5);
  ctx.fillStyle = lighten(tunic, 1.2);
  ctx.fillRect(cx - 3.6, cy - 10, 7.2, 1.2);
  // Rider belt
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 3.6, cy - 3.5, 7.2, 1.4);
  // Rider arm (visible side)
  ctx.fillStyle = tunic;
  ctx.fillRect(cx + d * 2.5, cy - 8, 1.8, 7);
  // Rider head
  ctx.fillStyle = "#d2b088";
  ctx.beginPath();
  ctx.arc(cx, cy - 13, 3, 0, Math.PI * 2);
  ctx.fill();
  // Rider helm — closed great helm
  ctx.fillStyle = helm;
  ctx.fillRect(cx - 3.4, cy - 16.4, 6.8, 3);
  ctx.fillRect(cx - 3.6, cy - 13.4, 7.2, 1);
  // Visor slit
  ctx.fillStyle = "#000";
  ctx.fillRect(cx - 2.4, cy - 14.8, 4.8, 0.6);
  // Crest plume on helm
  ctx.fillStyle = accent;
  ctx.fillRect(cx - 0.6, cy - 18.5, 1.2, 2.5);

  // Lance — horizontal when attacking, raised diagonal when idle
  ctx.strokeStyle = "#8a6030";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (attackPose > 0.3) {
    // Lowered, horizontal, thrust forward
    ctx.moveTo(cx - d * 6, cy - 5);
    ctx.lineTo(cx + d * 28, cy - 3);
  } else {
    // Raised at an angle, butt down behind rider
    ctx.moveTo(cx - d * 7, cy + 1);
    ctx.lineTo(cx + d * 7, cy - 18);
  }
  ctx.stroke();
  // Lance tip
  ctx.fillStyle = "#c8c8d0";
  if (attackPose > 0.3) {
    ctx.beginPath();
    ctx.moveTo(cx + d * 28, cy - 3);
    ctx.lineTo(cx + d * 24, cy - 5.5);
    ctx.lineTo(cx + d * 24, cy - 0.5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(cx + d * 7, cy - 18);
    ctx.lineTo(cx + d * 5, cy - 15);
    ctx.lineTo(cx + d * 9, cy - 15);
    ctx.closePath();
    ctx.fill();
  }
  // Pennant on lance (house colour) — only when raised
  if (attackPose <= 0.3) {
    ctx.fillStyle = tunic;
    ctx.beginPath();
    ctx.moveTo(cx + d * 7, cy - 15);
    ctx.lineTo(cx + d * 13, cy - 13.5);
    ctx.lineTo(cx + d * 7, cy - 11);
    ctx.closePath();
    ctx.fill();
    // Pennant trim
    ctx.fillStyle = accent;
    ctx.fillRect(cx + d * 7, cy - 15, d * 6, 0.8);
  }
}

// Stanley standard — a banner on a pole, planted above the centre of the
// formation. Cloth is grey while undecided, tinted to the joined side's
// house colour once they pick. Always shows a stag (Stanley arms emblem)
// so the player can find them anywhere on the field.
function drawStanleyStandard(ctx, cx, cy, sideName, battleTime) {
  const poleX = cx;
  const poleTop = cy - FORMATION_HEIGHT/2 - 10;
  const poleBottom = cy - FORMATION_HEIGHT/2 + 4;

  // Pole
  ctx.strokeStyle = "#3a2818";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(poleX, poleBottom);
  ctx.lineTo(poleX, poleTop);
  ctx.stroke();

  // Pole tip ornament
  ctx.fillStyle = "#c8a050";
  ctx.beginPath();
  ctx.arc(poleX, poleTop, 2.2, 0, Math.PI*2);
  ctx.fill();

  // Cloth — bigger when joined (visible "wave"); subtle when neutral
  const clothCol = sideName ? SIDE_COLOURS[sideName].primary : "#7c7c84";
  const trimCol = sideName ? SIDE_COLOURS[sideName].trim : "#a0a0a8";
  // Gentle wave so it reads as a banner
  const wave = Math.sin((battleTime || 0) * 3) * 1.2;

  ctx.fillStyle = clothCol;
  ctx.beginPath();
  ctx.moveTo(poleX, poleTop + 2);
  ctx.lineTo(poleX + 16, poleTop + 3 + wave);
  ctx.lineTo(poleX + 13, poleTop + 8);
  ctx.lineTo(poleX + 16, poleTop + 13 - wave);
  ctx.lineTo(poleX, poleTop + 13);
  ctx.closePath();
  ctx.fill();

  // Top/bottom trim
  ctx.fillStyle = trimCol;
  ctx.fillRect(poleX, poleTop + 2, 13, 1);
  ctx.fillRect(poleX, poleTop + 12, 13, 1);

  // Stag emblem (Stanley arms) — silhouette, tinted opposite to cloth
  ctx.fillStyle = trimCol;
  // Body
  ctx.fillRect(poleX + 4, poleTop + 7, 5, 2);
  // Head
  ctx.fillRect(poleX + 8.5, poleTop + 5.5, 1.6, 2.5);
  // Antlers (two prongs)
  ctx.fillRect(poleX + 9, poleTop + 4, 0.8, 1.8);
  ctx.fillRect(poleX + 10.4, poleTop + 4, 0.8, 1.8);
  // Legs
  ctx.fillRect(poleX + 4.5, poleTop + 9, 0.8, 1.8);
  ctx.fillRect(poleX + 7.5, poleTop + 9, 0.8, 1.8);
}

// A casualty silhouette — body laid out on the ground, with a small splash.
function drawFallenFigure(ctx, cx, cy, tunic) {
  // Blood pool first (under the body)
  ctx.fillStyle = "rgba(120, 30, 30, 0.55)";
  ctx.beginPath();
  ctx.ellipse(cx, cy + 13, 8, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body lying down
  ctx.fillStyle = darken(tunic, 0.6);
  ctx.fillRect(cx - 9, cy + 9, 17, 4);
  // Belt visible on the side
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(cx - 9, cy + 11, 17, 0.8);
  // Head
  ctx.fillStyle = "#8a6850";
  ctx.beginPath();
  ctx.arc(cx - 9, cy + 10.8, 2.4, 0, Math.PI * 2);
  ctx.fill();
  // Discarded helm
  ctx.fillStyle = "#2a2a30";
  ctx.fillRect(cx + 6, cy + 12, 4, 1.6);
}

// === Weapons =========================================================

function drawWeapon(ctx, cx, cy, dir, kind, attackPose) {
  switch (kind) {
    case "bow":     return drawBow(ctx, cx, cy, dir, attackPose);
    case "sword":   return drawSword(ctx, cx, cy, dir, attackPose);
    case "bill":    return drawBill(ctx, cx, cy, dir, attackPose);
    case "mace":    return drawMace(ctx, cx, cy, dir, attackPose);
    case "poleaxe": return drawPoleaxe(ctx, cx, cy, dir, attackPose);
    case "hammer":  return drawHammer(ctx, cx, cy, dir, attackPose);
  }
}

function drawBow(ctx, cx, cy, dir, attackPose) {
  const handX = cx + dir * 4.6;
  const handY = cy - 1;
  ctx.strokeStyle = "#6a3a18";
  ctx.lineWidth = 1.8;
  // Bow arc (D-shape opening away from archer)
  ctx.beginPath();
  if (dir > 0) {
    ctx.arc(handX, handY, 7.5, -Math.PI/2 + 0.4, Math.PI/2 - 0.4);
  } else {
    ctx.arc(handX, handY, 7.5, Math.PI/2 + 0.4, -Math.PI/2 - 0.4, true);
  }
  ctx.stroke();
  // Bow tips (slightly darker)
  ctx.fillStyle = "#3a1a08";
  ctx.beginPath();
  ctx.arc(handX, handY - 7.5, 0.8, 0, Math.PI*2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(handX, handY + 7.5, 0.8, 0, Math.PI*2);
  ctx.fill();

  // Bowstring + arrow
  ctx.strokeStyle = "#e8e0c8";
  ctx.lineWidth = 0.8;
  if (attackPose > 0.3) {
    // Drawn: string pulled back toward archer; arrow nocked
    ctx.beginPath();
    ctx.moveTo(handX, handY - 7.5);
    ctx.lineTo(handX - dir * 3.6, handY);
    ctx.lineTo(handX, handY + 7.5);
    ctx.stroke();
    // Arrow shaft
    ctx.strokeStyle = "#aa8a4a";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(handX - dir * 3.6, handY);
    ctx.lineTo(handX + dir * 10, handY);
    ctx.stroke();
    // Arrowhead
    ctx.fillStyle = "#d8d8d0";
    ctx.beginPath();
    ctx.moveTo(handX + dir * 10, handY);
    ctx.lineTo(handX + dir * 7.5, handY - 1.6);
    ctx.lineTo(handX + dir * 7.5, handY + 1.6);
    ctx.closePath();
    ctx.fill();
    // Fletching
    ctx.fillStyle = "#aa3030";
    ctx.fillRect(handX - dir * 4, handY - 1.2, dir * 1.5, 0.6);
    ctx.fillRect(handX - dir * 4, handY + 0.6, dir * 1.5, 0.6);
  } else {
    // Idle: string straight along bow back
    ctx.beginPath();
    ctx.moveTo(handX, handY - 7.5);
    ctx.lineTo(handX, handY + 7.5);
    ctx.stroke();
  }
}

function drawSword(ctx, cx, cy, dir, attackPose) {
  const handX = cx + dir * 4.6;
  const handY = cy - 1;
  ctx.strokeStyle = "#d8d8e0";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (attackPose > 0.3) {
    // Swung forward — horizontal slash
    ctx.moveTo(handX, handY);
    ctx.lineTo(handX + dir * 13, handY - 3);
  } else {
    // Raised vertical
    ctx.moveTo(handX, handY + 1.5);
    ctx.lineTo(handX, handY - 14);
  }
  ctx.stroke();
  // Blade highlight
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(handX + dir * 2, handY - 0.4);
    ctx.lineTo(handX + dir * 12, handY - 3);
  } else {
    ctx.moveTo(handX - 0.5, handY);
    ctx.lineTo(handX - 0.5, handY - 13);
  }
  ctx.stroke();
  // Crossguard
  ctx.strokeStyle = "#5a4020";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(handX - 1.4, handY - 2);
    ctx.lineTo(handX + 1.4, handY + 2);
  } else {
    ctx.moveTo(handX - 2.4, handY + 1.5);
    ctx.lineTo(handX + 2.4, handY + 1.5);
  }
  ctx.stroke();
  // Pommel
  ctx.fillStyle = "#c8a050";
  ctx.beginPath();
  ctx.arc(handX, handY + (attackPose > 0.3 ? 2 : 3.5), 1.1, 0, Math.PI*2);
  ctx.fill();
  // Pommel highlight
  ctx.fillStyle = "#f0d080";
  ctx.beginPath();
  ctx.arc(handX - 0.3, handY + (attackPose > 0.3 ? 1.7 : 3.2), 0.4, 0, Math.PI*2);
  ctx.fill();
}

function drawBill(ctx, cx, cy, dir, attackPose) {
  // Long polearm with a hooked blade on top
  const baseX = cx + dir * 3.5;
  const baseY = cy + 4;
  const tipX = attackPose > 0.3 ? baseX + dir * 20 : baseX + dir * 4;
  const tipY = attackPose > 0.3 ? baseY - 7 : baseY - 22;
  // Shaft
  ctx.strokeStyle = "#5a3818";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  // Shaft wrap (handle grip)
  ctx.strokeStyle = "#3a2010";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(baseX + (tipX - baseX) * 0.2, baseY + (tipY - baseY) * 0.2);
  ctx.stroke();
  // Bill blade — broad spear point + hook
  ctx.fillStyle = "#c8c8d0";
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - dir * 3, tipY - 3);
    ctx.lineTo(tipX - dir * 5, tipY + 1.5);
    ctx.lineTo(tipX - dir * 2, tipY + 1);
  } else {
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + dir * 2.5, tipY + 1.5);
    ctx.lineTo(tipX - 1.5, tipY + 4.5);
    ctx.lineTo(tipX - 1, tipY + 1.5);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#6a6a70";
  ctx.lineWidth = 0.5;
  ctx.stroke();
  // Hook — curved, anti-cavalry
  ctx.strokeStyle = "#a8a8b0";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(tipX - dir * 1, tipY + 1);
    ctx.quadraticCurveTo(tipX - dir * 5, tipY + 2, tipX - dir * 5, tipY + 5);
  } else {
    ctx.moveTo(tipX + 1, tipY + 3);
    ctx.quadraticCurveTo(tipX + 3, tipY + 5, tipX + 1, tipY + 7);
  }
  ctx.stroke();
}

function drawMace(ctx, cx, cy, dir, attackPose) {
  const handX = cx + dir * 4.6;
  const handY = cy - 1;
  const tipX = attackPose > 0.3 ? handX + dir * 11 : handX;
  const tipY = attackPose > 0.3 ? handY - 3 : handY - 14;
  // Haft
  ctx.strokeStyle = "#5a3818";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  // Mace head — studded ball, larger
  ctx.fillStyle = "#3a2a1c";
  ctx.beginPath();
  ctx.arc(tipX, tipY, 3.4, 0, Math.PI * 2);
  ctx.fill();
  // Studs — 6 around plus centre
  ctx.fillStyle = "#a89070";
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(tipX + Math.cos(ang) * 3, tipY + Math.sin(ang) * 3, 1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Mace head highlight
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.beginPath();
  ctx.arc(tipX - 1, tipY - 1, 1.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawPoleaxe(ctx, cx, cy, dir, attackPose) {
  // Long polearm with a broad axe head + spike on top
  const baseX = cx + dir * 3.5;
  const baseY = cy + 4;
  const tipX = attackPose > 0.3 ? baseX + dir * 18 : baseX + dir * 3;
  const tipY = attackPose > 0.3 ? baseY - 6 : baseY - 22;
  ctx.strokeStyle = "#5a3818";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  // Shaft binding (mid-haft)
  ctx.strokeStyle = "#3a2010";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(baseX + (tipX-baseX)*0.4, baseY + (tipY-baseY)*0.4);
  ctx.lineTo(baseX + (tipX-baseX)*0.55, baseY + (tipY-baseY)*0.55);
  ctx.stroke();
  // Axe head (broad crescent)
  ctx.fillStyle = "#c8c8d0";
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - dir * 5, tipY - 4);
    ctx.lineTo(tipX - dir * 6, tipY + 1);
    ctx.lineTo(tipX - dir * 2, tipY + 3);
  } else {
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - 5, tipY + 2);
    ctx.lineTo(tipX - 3, tipY + 5);
    ctx.lineTo(tipX + 1, tipY + 4);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#6a6a70";
  ctx.lineWidth = 0.6;
  ctx.stroke();
  // Axe edge highlight
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(tipX - dir * 4, tipY - 3);
    ctx.lineTo(tipX - dir * 5.5, tipY + 0.5);
  } else {
    ctx.moveTo(tipX - 4, tipY + 2.5);
    ctx.lineTo(tipX - 2.5, tipY + 4.5);
  }
  ctx.stroke();
  // Top spike
  ctx.fillStyle = "#9a9aa0";
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + dir * 5, tipY - 1);
    ctx.lineTo(tipX + dir * 2, tipY - 2.5);
  } else {
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX, tipY - 5);
    ctx.lineTo(tipX + 1.5, tipY - 2);
  }
  ctx.closePath();
  ctx.fill();
}

function drawHammer(ctx, cx, cy, dir, attackPose) {
  const baseX = cx + dir * 3.5;
  const baseY = cy + 4;
  const tipX = attackPose > 0.3 ? baseX + dir * 18 : baseX + dir * 3;
  const tipY = attackPose > 0.3 ? baseY - 6 : baseY - 22;
  ctx.strokeStyle = "#5a3818";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  // Shaft binding
  ctx.strokeStyle = "#3a2010";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(baseX + (tipX-baseX)*0.4, baseY + (tipY-baseY)*0.4);
  ctx.lineTo(baseX + (tipX-baseX)*0.55, baseY + (tipY-baseY)*0.55);
  ctx.stroke();
  // Hammer head — heavy iron block
  ctx.fillStyle = "#3a3a40";
  if (attackPose > 0.3) {
    ctx.fillRect(tipX - 1.5, tipY - 3.5, 8, 7);
    // Banding
    ctx.fillStyle = "#1a1a20";
    ctx.fillRect(tipX - 1.5, tipY - 0.4, 8, 0.8);
    // Highlight
    ctx.fillStyle = "#9a9aa0";
    ctx.fillRect(tipX - 1.5, tipY - 3.5, 8, 1.2);
  } else {
    ctx.fillRect(tipX - 3.5, tipY - 1.5, 7, 6.5);
    ctx.fillStyle = "#1a1a20";
    ctx.fillRect(tipX - 0.4, tipY - 1.5, 0.8, 6.5);
    ctx.fillStyle = "#9a9aa0";
    ctx.fillRect(tipX - 3.5, tipY - 1.5, 7, 1.2);
  }
  // Back spike (anti-armour)
  ctx.fillStyle = "#9a9aa0";
  ctx.beginPath();
  if (attackPose > 0.3) {
    ctx.moveTo(tipX - 1.5, tipY);
    ctx.lineTo(tipX - 5, tipY - 1.5);
    ctx.lineTo(tipX - 5, tipY + 1.5);
  } else {
    ctx.moveTo(tipX, tipY - 1.5);
    ctx.lineTo(tipX - 1.5, tipY - 5);
    ctx.lineTo(tipX + 1.5, tipY - 5);
  }
  ctx.closePath();
  ctx.fill();
}

// Small colour helpers — accept either "#rrggbb" or "rgb(r,g,b)".
function parseColour(c) {
  if (c.startsWith("#")) {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  }
  const m = c.match(/(\d+)/g);
  return m ? m.slice(0, 3).map(Number) : [128, 128, 128];
}
function lighten(c, m) {
  const [r, g, b] = parseColour(c);
  return `rgb(${Math.min(255, r*m|0)},${Math.min(255, g*m|0)},${Math.min(255, b*m|0)})`;
}
function darken(c, m) { return lighten(c, m); }

// Map a player/ai click on the canvas to a lane index.
function laneFromCanvasY(y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < LANE_COUNT; i++) {
    const d = Math.abs(LANE_Y[i] - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}
