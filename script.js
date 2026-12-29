const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mainMenu = document.getElementById("mainMenu");
const instructionsPanel = document.getElementById("instructionsPanel");
const startGameBtn = document.getElementById("startGameBtn");
const instructionsBtn = document.getElementById("instructionsBtn");
const backToMenuBtn = document.getElementById("backToMenuBtn");
const hudStatus = document.getElementById("hudStatus");
const hudHeading = document.getElementById("hudHeading");
const hudLevel = document.getElementById("hudLevel");
const hudScore = document.getElementById("hudScore");
const hudTimer = document.getElementById("hudTimer");
const hudBattery = document.getElementById("hudBattery");
const soundToggleBtn = document.getElementById("soundToggleBtn");
const instantRestartBtn = document.getElementById("instantRestartBtn");
const winOverlay = document.getElementById("winOverlay");
const loseOverlay = document.getElementById("loseOverlay");
const winHeading = document.getElementById("winHeading");
const winSummary = document.getElementById("winSummary");
const loseSummary = document.getElementById("loseSummary");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const winRestartBtn = document.getElementById("winRestartBtn");
const retryLevelBtn = document.getElementById("retryLevelBtn");
const loseRestartBtn = document.getElementById("loseRestartBtn");

let gameStarted = false;
let soundEnabled = true;
let audioCtx = null;
let oceanGain = null;

function initAudio() {
  if (audioCtx) return;
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  audioCtx = new AudioContext();

  // Synthesize gentle ocean waves using filtered noise + slow LFO
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const output = noiseBuffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    output[i] = (lastOut + 0.02 * white) / 1.02;
    lastOut = output[i];
    output[i] *= 2.5;
  }

  const noise = audioCtx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 340;

  oceanGain = audioCtx.createGain();
  oceanGain.gain.value = soundEnabled ? 0.12 : 0;

  noise.connect(filter);
  filter.connect(oceanGain);
  oceanGain.connect(audioCtx.destination);
  noise.start();
}

function playCompassTick() {
  if (!soundEnabled || !audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(620, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.04, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.05);
}

soundToggleBtn.addEventListener("click", () => {
  initAudio();
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? "Sound: On" : "Sound: Off";
  soundToggleBtn.setAttribute("aria-pressed", String(soundEnabled));
  if (oceanGain && audioCtx) {
    oceanGain.gain.setTargetAtTime(soundEnabled ? 0.12 : 0, audioCtx.currentTime, 0.15);
  }
});

const keys = new Set();

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "q", "e", "z", "c", "shift", " ", "r"].includes(key)) {
    if (gameStarted) e.preventDefault();
    keys.add(key);
  }
  if (key === "r" && gameOver) {
    resetGame();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

const playerShip = {
  x: 480,
  y: 440,
  vx: 0,
  vy: 0,
  angle: -Math.PI / 2,
  accel: 0.28,
  friction: 0.92,
  maxSpeed: 4.2
};

let azimuthDeg = 45;
let mirrorDeg = 120;
let mirrorAligned = false;

const shoals = [
  { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
  { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
  { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
];
let shoalWarning = false;
let shoalHitTimer = 0;

let score = 0;
let currentLevel = 1;
let levelCrossings = 0;
let hull = 3;
let gameOver = false;
let levelWon = false;
let rewardTimer = 0;
let startTimeMs = null;
let elapsedSeconds = 0;
let battery1 = 100;
let battery2 = 100;
let isDashing = false;
const storms = [
  { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
  { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
];
let inStorm = false;
const seaLane = {
  startX: 90,
  endX: 870,
  y: 455,
  targetSide: "right"
};
const splitLanes = [
  { startX: 90, endX: 870, y: 405, targetSide: "right" },
  { startX: 90, endX: 870, y: 495, targetSide: "right" }
];

startGameBtn.addEventListener("click", () => {
  initAudio();
  gameStarted = true;
  mainMenu.classList.add("hidden");
  instructionsPanel.classList.add("hidden");
  hudStatus.textContent = "Sailing";
});

instructionsBtn.addEventListener("click", () => {
  mainMenu.classList.add("hidden");
  instructionsPanel.classList.remove("hidden");
  hudStatus.textContent = "Instructions";
});

backToMenuBtn.addEventListener("click", () => {
  instructionsPanel.classList.add("hidden");
  mainMenu.classList.remove("hidden");
  hudStatus.textContent = "Main Menu";
});

const stars = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 197) % 940) + 10,
  y: ((i * 89) % 270) + 12,
  r: (i % 3) * 0.6 + 0.7,
  alpha: 0.35 + (i % 5) * 0.12
}));

const islands = [
  { x: 165, y: 365, rx: 88, ry: 22, peak: 42, name: "Coral Atoll" },
  { x: 745, y: 382, rx: 112, ry: 26, peak: 54, name: "Beacon Isle" }
];

function drawOceanScene(time = 0) {
  const { width, height } = canvas;
  const horizonY = height * 0.62;
  const t = time * 0.0012;

  // Twilight sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, "#04111f");
  skyGrad.addColorStop(0.6, "#0b2844");
  skyGrad.addColorStop(1, "#144966");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY);

  // Stars
  for (const star of stars) {
    ctx.fillStyle = `rgba(244, 234, 210, ${star.alpha})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Moon glow
  const moonX = width * 0.78;
  const moonY = height * 0.22;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 72);
  moonGlow.addColorStop(0, "rgba(244, 234, 210, 0.95)");
  moonGlow.addColorStop(0.25, "rgba(94, 234, 212, 0.28)");
  moonGlow.addColorStop(1, "rgba(94, 234, 212, 0)");
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 72, 0, Math.PI * 2);
  ctx.fill();

  // Deep ocean gradient
  const seaGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  seaGrad.addColorStop(0, "#0f3d56");
  seaGrad.addColorStop(0.45, "#082538");
  seaGrad.addColorStop(1, "#04111f");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Sea chart grid & rhumb lines
  drawSeaChartOverlay(width, height, horizonY);

  // Moonlit water shimmer
  drawWaterShimmer(moonX, horizonY, height, t);

  // Islands
  for (const island of islands) {
    drawIsland(island, t);
  }

  // Animated wave layers (calmer in Level 1)
  const waveScale = currentLevel === 1 ? 0.65 : 1;
  drawWaveLayer(horizonY + 18, 6 * waveScale, 0.018, t, "rgba(94, 234, 212, 0.16)");
  drawWaveLayer(horizonY + 46, 9 * waveScale, 0.014, -t * 0.8, "rgba(20, 92, 122, 0.35)");
  drawWaveLayer(horizonY + 84, 12 * waveScale, 0.011, t * 0.6, "rgba(7, 29, 46, 0.55)");

  // Horizon line
  ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width, horizonY);
  ctx.stroke();

  if (gameStarted) {
    if (!startTimeMs) startTimeMs = time;
    if (!gameOver && !levelWon) {
      elapsedSeconds = Math.floor((time - startTimeMs) / 1000);
      updatePlayerShip(width, height, horizonY);
      updateAzimuthCompass();
      updateHorizonMirror();
      updateShoals(width, height, horizonY);
      if (currentLevel > 1) {
        updateStorms(width, height, horizonY, t);
      }
      updateSeaLane();
      updateHUD();
    }
    drawSeaLane(t);
    drawShoals(t);
    if (currentLevel > 1) {
      drawStorms(t);
    }
    drawPlayerShip(playerShip, t);
    drawCompassMotif(width / 2, horizonY - 56, (azimuthDeg * Math.PI) / 180);
    drawHorizonMirror(width - 130, horizonY - 72, horizonY);
    drawScoreBadge();
    drawDualBatteryGauge();
    drawLevelBadge(width);
    if (!gameOver && !levelWon) {
      if (shoalWarning || shoalHitTimer > 0) {
        drawShoalWarningBanner(width);
      } else if (rewardTimer > 0) {
        drawRewardBanner(width);
      }
    }
  }

  requestAnimationFrame(drawOceanScene);
}

function updatePlayerShip(width, height, horizonY) {
  let ax = 0;
  let ay = 0;

  if (keys.has("arrowleft") || keys.has("a")) ax -= 1;
  if (keys.has("arrowright") || keys.has("d")) ax += 1;
  if (keys.has("arrowup") || keys.has("w")) ay -= 1;
  if (keys.has("arrowdown") || keys.has("s")) ay += 1;

  const moving = ax !== 0 || ay !== 0;
  const wantsDash = keys.has(" ");
  const hasEnergy = battery1 > 0 || battery2 > 0;
  isDashing = moving && wantsDash && hasEnergy;

  if (isDashing) {
    const drain = currentLevel >= 2 ? 1.15 : 0.75;
    if (battery2 > 0) {
      battery2 = Math.max(0, battery2 - drain);
    } else {
      battery1 = Math.max(0, battery1 - drain);
    }
  } else {
    const recharge = currentLevel >= 2 ? 0.14 : 0.22;
    if (battery1 < 100) {
      battery1 = Math.min(100, battery1 + recharge);
    } else if (battery2 < 100) {
      battery2 = Math.min(100, battery2 + recharge);
    }
  }

  const activeAccel = isDashing ? playerShip.accel * 1.85 : playerShip.accel;
  const activeMaxSpeed = isDashing ? playerShip.maxSpeed * 1.75 : playerShip.maxSpeed;

  if (moving) {
    const len = Math.hypot(ax, ay);
    playerShip.vx += (ax / len) * activeAccel;
    playerShip.vy += (ay / len) * activeAccel;
  }

  playerShip.vx *= playerShip.friction;
  playerShip.vy *= playerShip.friction;

  const speed = Math.hypot(playerShip.vx, playerShip.vy);
  if (speed > activeMaxSpeed) {
    playerShip.vx = (playerShip.vx / speed) * activeMaxSpeed;
    playerShip.vy = (playerShip.vy / speed) * activeMaxSpeed;
  }

  playerShip.x = Math.max(28, Math.min(width - 28, playerShip.x + playerShip.vx));
  playerShip.y = Math.max(horizonY + 22, Math.min(height - 24, playerShip.y + playerShip.vy));

  if (speed > 0.15) {
    const targetAngle = Math.atan2(playerShip.vy, playerShip.vx);
    let diff = targetAngle - playerShip.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    playerShip.angle += diff * 0.14;

    const deg = Math.round(((playerShip.angle * 180) / Math.PI + 450) % 360);
    const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const cardinal = dirs[Math.round(deg / 45) % 8];
    hudHeading.textContent = `${String(deg).padStart(3, "0")}° ${cardinal}`;
  }
}

function drawPlayerShip(ship, t) {
  ctx.save();
  ctx.translate(ship.x, ship.y + Math.sin(t * 2.5) * 2.2);
  ctx.rotate(ship.angle + Math.sin(t * 2) * 0.035);

  // Water wake
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 0.2) {
    ctx.strokeStyle = isDashing ? "rgba(94, 234, 212, 0.85)" : "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = isDashing ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(-16, -5);
    ctx.lineTo(-28 - speed * 3, -10 - Math.sin(t * 6) * 2);
    ctx.moveTo(-16, 5);
    ctx.lineTo(-28 - speed * 3, 10 + Math.sin(t * 6) * 2);
    ctx.stroke();
  }

  // Wooden hull
  ctx.fillStyle = "#8b5a2b";
  ctx.strokeStyle = "#d4af37";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.quadraticCurveTo(8, 10, -16, 7);
  ctx.lineTo(-18, -7);
  ctx.quadraticCurveTo(8, -10, 20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Main sail
  ctx.fillStyle = "#f4ead2";
  ctx.beginPath();
  ctx.moveTo(2, -12);
  ctx.quadraticCurveTo(9, 0, 2, 12);
  ctx.lineTo(-2, 10);
  ctx.quadraticCurveTo(3, 0, -2, -10);
  ctx.closePath();
  ctx.fill();

  // Mast
  ctx.fillStyle = "#5c3a1b";
  ctx.beginPath();
  ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function updateShoals(width, height, horizonY) {
  shoalWarning = false;
  if (shoalHitTimer > 0) shoalHitTimer -= 1;

  for (const s of shoals) {
    s.x += s.vx;
    s.y += s.vy;

    if (s.x < s.rx + 20 || s.x > width - s.rx - 20) s.vx *= -1;
    if (s.y < horizonY + 36 || s.y > height - s.ry - 16) s.vy *= -1;

    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const normDist = (dx / (s.rx + 14)) ** 2 + (dy / (s.ry + 10)) ** 2;
    const warnDist = (dx / (s.rx + 48)) ** 2 + (dy / (s.ry + 36)) ** 2;

    if (normDist <= 1 && shoalHitTimer === 0) {
      shoalHitTimer = 35;
      hull = Math.max(0, hull - 1);
      const dist = Math.hypot(dx, dy) || 1;
      playerShip.vx = (dx / dist) * 3.4;
      playerShip.vy = (dy / dist) * 3.4;
      if (hull === 0) {
        gameOver = true;
        loseSummary.textContent = `Score: ${score} | Level ${currentLevel}`;
        loseOverlay.classList.remove("hidden");
      }
    } else if (warnDist <= 1) {
      shoalWarning = true;
    }
  }

  if (gameOver) {
    hudStatus.textContent = "Shipwrecked!";
  } else if (shoalHitTimer > 0) {
    hudStatus.textContent = `Hull Damaged! (${hull}/3)`;
  } else if (shoalWarning) {
    hudStatus.textContent = "Warning: Shoal!";
  } else {
    hudStatus.textContent = "Sailing";
  }
}

function drawShoals(t) {
  for (const s of shoals) {
    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const dist = Math.hypot(dx, dy);
    const near = dist < s.rx + 56;

    ctx.save();
    ctx.translate(s.x, s.y);

    // Warning ring when ship is close
    if (near) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx + 14, s.ry + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Submerged shoal body
    ctx.fillStyle = "rgba(180, 140, 82, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface foam crest
    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx * 0.72, s.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

function updateSeaLane() {
  if (rewardTimer > 0) rewardTimer -= 1;
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const dist = Math.hypot(playerShip.x - targetX, playerShip.y - lane.y);
    if (dist < 32) {
      if (currentLevel >= 3 && !mirrorAligned) {
        hudStatus.textContent = "Align Compass!";
        continue;
      }
      score += 100;
      levelCrossings += 1;
      rewardTimer = 90;
      lane.targetSide = lane.targetSide === "right" ? "left" : "right";
      const requiredCrossings = currentLevel === 3 ? 1 : 2;
      if (levelCrossings >= requiredCrossings) {
        levelWon = true;
        winHeading.textContent = currentLevel === 3 ? "Voyage Complete!" : `Level ${currentLevel} Complete!`;
        winSummary.textContent = `Score: ${score} | Time: ${hudTimer.textContent}`;
        nextLevelBtn.style.display = currentLevel >= 3 ? "none" : "inline-block";
        winOverlay.classList.remove("hidden");
      }
    }
  }
}

function drawSeaLane(t) {
  ctx.save();
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(lane.startX, lane.y - 22);
    ctx.lineTo(lane.endX, lane.y - 22);
    ctx.moveTo(lane.startX, lane.y + 22);
    ctx.lineTo(lane.endX, lane.y + 22);
    ctx.stroke();
    ctx.setLineDash([]);

    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const pulse = 18 + Math.sin(t * 4) * 4;
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetX, lane.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAFE HARBOR", targetX, lane.y - 26);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawScoreBadge() {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 130, 32);
  ctx.strokeRect(16, 16, 130, 32);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Score: ${score}  |  Hull: ${hull}/3`, 24, 32);
  ctx.restore();
}

function drawGameOverOverlay(width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.82)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Shipwrecked!", width / 2, height / 2 - 28);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${score}  |  Level ${currentLevel}`, width / 2, height / 2 + 8);

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Press R to Sail Again", width / 2, height / 2 + 42);
  ctx.restore();
}

function resetGame() {
  score = 0;
  currentLevel = 1;
  levelCrossings = 0;
  hull = 3;
  gameOver = false;
  levelWon = false;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  startTimeMs = null;
  elapsedSeconds = 0;
  shoals.length = 0;
  shoals.push(
    { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
    { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
    { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
  );
  storms.length = 0;
  storms.push(
    { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
    { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
  );
  winOverlay.classList.add("hidden");
  loseOverlay.classList.add("hidden");
  hudStatus.textContent = "Sailing";
}

nextLevelBtn.addEventListener("click", () => {
  levelWon = false;
  levelCrossings = 0;
  winOverlay.classList.add("hidden");
  if (currentLevel === 1) {
    currentLevel = 2;
    shoals.push(
      { x: 340, y: 445, rx: 34, ry: 15, vx: 0.9, vy: 0.14 },
      { x: 580, y: 410, rx: 38, ry: 16, vx: -0.85, vy: 0.16 }
    );
  } else if (currentLevel === 2) {
    currentLevel = 3;
    shoals.push({ x: 480, y: 450, rx: 36, ry: 16, vx: 1.05, vy: -0.2 });
    storms.push({ x: 500, y: 430, r: 58, vx: 0.55, vy: 0.15, phase: 4.2 });
  }
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

retryLevelBtn.addEventListener("click", () => {
  gameOver = false;
  levelCrossings = 0;
  loseOverlay.classList.add("hidden");
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

instantRestartBtn.addEventListener("click", resetGame);
winRestartBtn.addEventListener("click", resetGame);
loseRestartBtn.addEventListener("click", resetGame);

function updateHUD() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  hudTimer.textContent = `${mins}:${secs}`;
  hudScore.textContent = `${score}`;
  hudLevel.textContent =
    currentLevel === 1 ? "1 - Calm Sea" : currentLevel === 2 ? "2 - Split Lanes" : "3 - Stormy Seas";
  hudBattery.textContent = `${Math.round(battery1)}% | ${Math.round(battery2)}%`;
}

function drawLevelBadge(width) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(94, 234, 212, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(width - 176, 16, 160, 32);
  ctx.strokeRect(width - 176, 16, 160, 32);

  ctx.fillStyle = "#5eead4";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const levelLabel =
    currentLevel === 1
      ? "Level 1: Calm Sea"
      : currentLevel === 2
        ? "Level 2: Split Lanes"
        : "Level 3: Stormy Seas";
  ctx.fillText(levelLabel, width - 96, 32);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawDualBatteryGauge() {
  ctx.save();
  const x = 16;
  const y = 56;
  const w = 130;
  const h = 44;

  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = isDashing ? "#5eead4" : "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(isDashing ? "DASHING (SPACE)" : "BATTERY (SPACE)", x + 8, y + 12);

  // Cell 1 & Cell 2
  const cells = [battery1, battery2];
  cells.forEach((val, idx) => {
    const cx = x + 8 + idx * 58;
    const cy = y + 20;
    const cw = 52;
    const ch = 14;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(cx, cy, cw, ch);

    ctx.fillStyle = val > 30 ? "#5eead4" : "#f87171";
    ctx.fillRect(cx + 1, cy + 1, ((cw - 2) * val) / 100, ch - 2);

    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
  });

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawRewardBanner(width) {
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
  ctx.fillRect(width / 2 - 120, 16, 240, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 120, 16, 240, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SAFE PASSAGE! +100 PTS", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawShoalWarningBanner(width) {
  ctx.save();
  ctx.fillStyle = shoalHitTimer > 0 ? "rgba(220, 38, 38, 0.85)" : "rgba(217, 119, 6, 0.85)";
  ctx.fillRect(width / 2 - 110, 16, 220, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 110, 16, 220, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(shoalHitTimer > 0 ? "SHOAL COLLISION!" : "WARNING: SHOAL AHEAD", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawSeaChartOverlay(width, height, horizonY) {
  ctx.save();
  ctx.strokeStyle = "rgba(212, 175, 55, 0.11)";
  ctx.lineWidth = 1;

  // Latitude & longitude lines
  for (let x = 80; x < width; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, horizonY);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = horizonY + 35; y < height; y += 45) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Rhumb lines radiating from chart origin
  const originX = width * 0.5;
  const originY = horizonY + 95;
  ctx.strokeStyle = "rgba(94, 234, 212, 0.09)";
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX + Math.cos(angle) * 520, originY + Math.sin(angle) * 240);
    ctx.stroke();
  }

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function updateShoals(width, height, horizonY) {
  shoalWarning = false;
  if (shoalHitTimer > 0) shoalHitTimer -= 1;

  for (const s of shoals) {
    s.x += s.vx;
    s.y += s.vy;

    if (s.x < s.rx + 20 || s.x > width - s.rx - 20) s.vx *= -1;
    if (s.y < horizonY + 36 || s.y > height - s.ry - 16) s.vy *= -1;

    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const normDist = (dx / (s.rx + 14)) ** 2 + (dy / (s.ry + 10)) ** 2;
    const warnDist = (dx / (s.rx + 48)) ** 2 + (dy / (s.ry + 36)) ** 2;

    if (normDist <= 1 && shoalHitTimer === 0) {
      shoalHitTimer = 35;
      hull = Math.max(0, hull - 1);
      const dist = Math.hypot(dx, dy) || 1;
      playerShip.vx = (dx / dist) * 3.4;
      playerShip.vy = (dy / dist) * 3.4;
      if (hull === 0) {
        gameOver = true;
        loseSummary.textContent = `Score: ${score} | Level ${currentLevel}`;
        loseOverlay.classList.remove("hidden");
      }
    } else if (warnDist <= 1) {
      shoalWarning = true;
    }
  }

  if (gameOver) {
    hudStatus.textContent = "Shipwrecked!";
  } else if (shoalHitTimer > 0) {
    hudStatus.textContent = `Hull Damaged! (${hull}/3)`;
  } else if (shoalWarning) {
    hudStatus.textContent = "Warning: Shoal!";
  } else {
    hudStatus.textContent = "Sailing";
  }
}

function drawShoals(t) {
  for (const s of shoals) {
    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const dist = Math.hypot(dx, dy);
    const near = dist < s.rx + 56;

    ctx.save();
    ctx.translate(s.x, s.y);

    // Warning ring when ship is close
    if (near) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx + 14, s.ry + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Submerged shoal body
    ctx.fillStyle = "rgba(180, 140, 82, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface foam crest
    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx * 0.72, s.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

function updateSeaLane() {
  if (rewardTimer > 0) rewardTimer -= 1;
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const dist = Math.hypot(playerShip.x - targetX, playerShip.y - lane.y);
    if (dist < 32) {
      if (currentLevel >= 3 && !mirrorAligned) {
        hudStatus.textContent = "Align Compass!";
        continue;
      }
      score += 100;
      levelCrossings += 1;
      rewardTimer = 90;
      lane.targetSide = lane.targetSide === "right" ? "left" : "right";
      const requiredCrossings = currentLevel === 3 ? 1 : 2;
      if (levelCrossings >= requiredCrossings) {
        levelWon = true;
        winHeading.textContent = currentLevel === 3 ? "Voyage Complete!" : `Level ${currentLevel} Complete!`;
        winSummary.textContent = `Score: ${score} | Time: ${hudTimer.textContent}`;
        nextLevelBtn.style.display = currentLevel >= 3 ? "none" : "inline-block";
        winOverlay.classList.remove("hidden");
      }
    }
  }
}

function drawSeaLane(t) {
  ctx.save();
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(lane.startX, lane.y - 22);
    ctx.lineTo(lane.endX, lane.y - 22);
    ctx.moveTo(lane.startX, lane.y + 22);
    ctx.lineTo(lane.endX, lane.y + 22);
    ctx.stroke();
    ctx.setLineDash([]);

    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const pulse = 18 + Math.sin(t * 4) * 4;
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetX, lane.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAFE HARBOR", targetX, lane.y - 26);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawScoreBadge() {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 130, 32);
  ctx.strokeRect(16, 16, 130, 32);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Score: ${score}  |  Hull: ${hull}/3`, 24, 32);
  ctx.restore();
}

function drawGameOverOverlay(width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.82)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Shipwrecked!", width / 2, height / 2 - 28);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${score}  |  Level ${currentLevel}`, width / 2, height / 2 + 8);

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Press R to Sail Again", width / 2, height / 2 + 42);
  ctx.restore();
}

function resetGame() {
  score = 0;
  currentLevel = 1;
  levelCrossings = 0;
  hull = 3;
  gameOver = false;
  levelWon = false;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  startTimeMs = null;
  elapsedSeconds = 0;
  shoals.length = 0;
  shoals.push(
    { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
    { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
    { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
  );
  storms.length = 0;
  storms.push(
    { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
    { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
  );
  winOverlay.classList.add("hidden");
  loseOverlay.classList.add("hidden");
  hudStatus.textContent = "Sailing";
}

nextLevelBtn.addEventListener("click", () => {
  levelWon = false;
  levelCrossings = 0;
  winOverlay.classList.add("hidden");
  if (currentLevel === 1) {
    currentLevel = 2;
    shoals.push(
      { x: 340, y: 445, rx: 34, ry: 15, vx: 0.9, vy: 0.14 },
      { x: 580, y: 410, rx: 38, ry: 16, vx: -0.85, vy: 0.16 }
    );
  } else if (currentLevel === 2) {
    currentLevel = 3;
    shoals.push({ x: 480, y: 450, rx: 36, ry: 16, vx: 1.05, vy: -0.2 });
    storms.push({ x: 500, y: 430, r: 58, vx: 0.55, vy: 0.15, phase: 4.2 });
  }
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

retryLevelBtn.addEventListener("click", () => {
  gameOver = false;
  levelCrossings = 0;
  loseOverlay.classList.add("hidden");
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

instantRestartBtn.addEventListener("click", resetGame);
winRestartBtn.addEventListener("click", resetGame);
loseRestartBtn.addEventListener("click", resetGame);

function updateHUD() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  hudTimer.textContent = `${mins}:${secs}`;
  hudScore.textContent = `${score}`;
  hudLevel.textContent =
    currentLevel === 1 ? "1 - Calm Sea" : currentLevel === 2 ? "2 - Split Lanes" : "3 - Stormy Seas";
  hudBattery.textContent = `${Math.round(battery1)}% | ${Math.round(battery2)}%`;
}

function drawLevelBadge(width) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(94, 234, 212, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(width - 176, 16, 160, 32);
  ctx.strokeRect(width - 176, 16, 160, 32);

  ctx.fillStyle = "#5eead4";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const levelLabel =
    currentLevel === 1
      ? "Level 1: Calm Sea"
      : currentLevel === 2
        ? "Level 2: Split Lanes"
        : "Level 3: Stormy Seas";
  ctx.fillText(levelLabel, width - 96, 32);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawDualBatteryGauge() {
  ctx.save();
  const x = 16;
  const y = 56;
  const w = 130;
  const h = 44;

  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = isDashing ? "#5eead4" : "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(isDashing ? "DASHING (SPACE)" : "BATTERY (SPACE)", x + 8, y + 12);

  // Cell 1 & Cell 2
  const cells = [battery1, battery2];
  cells.forEach((val, idx) => {
    const cx = x + 8 + idx * 58;
    const cy = y + 20;
    const cw = 52;
    const ch = 14;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(cx, cy, cw, ch);

    ctx.fillStyle = val > 30 ? "#5eead4" : "#f87171";
    ctx.fillRect(cx + 1, cy + 1, ((cw - 2) * val) / 100, ch - 2);

    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
  });

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawRewardBanner(width) {
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
  ctx.fillRect(width / 2 - 120, 16, 240, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 120, 16, 240, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SAFE PASSAGE! +100 PTS", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawShoalWarningBanner(width) {
  ctx.save();
  ctx.fillStyle = shoalHitTimer > 0 ? "rgba(220, 38, 38, 0.85)" : "rgba(217, 119, 6, 0.85)";
  ctx.fillRect(width / 2 - 110, 16, 220, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 110, 16, 220, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(shoalHitTimer > 0 ? "SHOAL COLLISION!" : "WARNING: SHOAL AHEAD", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawWaterShimmer(moonX, horizonY, height, t) {
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const y = horizonY + 14 + i * 18;
    if (y > height - 10) break;
    const w = 44 - i * 3 + Math.sin(t * 2 + i) * 8;
    ctx.fillStyle = `rgba(244, 234, 210, ${0.14 - i * 0.012})`;
    ctx.fillRect(moonX - w / 2 + Math.sin(t + i) * 5, y, w, 2);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function updateShoals(width, height, horizonY) {
  shoalWarning = false;
  if (shoalHitTimer > 0) shoalHitTimer -= 1;

  for (const s of shoals) {
    s.x += s.vx;
    s.y += s.vy;

    if (s.x < s.rx + 20 || s.x > width - s.rx - 20) s.vx *= -1;
    if (s.y < horizonY + 36 || s.y > height - s.ry - 16) s.vy *= -1;

    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const normDist = (dx / (s.rx + 14)) ** 2 + (dy / (s.ry + 10)) ** 2;
    const warnDist = (dx / (s.rx + 48)) ** 2 + (dy / (s.ry + 36)) ** 2;

    if (normDist <= 1 && shoalHitTimer === 0) {
      shoalHitTimer = 35;
      hull = Math.max(0, hull - 1);
      const dist = Math.hypot(dx, dy) || 1;
      playerShip.vx = (dx / dist) * 3.4;
      playerShip.vy = (dy / dist) * 3.4;
      if (hull === 0) {
        gameOver = true;
        loseSummary.textContent = `Score: ${score} | Level ${currentLevel}`;
        loseOverlay.classList.remove("hidden");
      }
    } else if (warnDist <= 1) {
      shoalWarning = true;
    }
  }

  if (gameOver) {
    hudStatus.textContent = "Shipwrecked!";
  } else if (shoalHitTimer > 0) {
    hudStatus.textContent = `Hull Damaged! (${hull}/3)`;
  } else if (shoalWarning) {
    hudStatus.textContent = "Warning: Shoal!";
  } else {
    hudStatus.textContent = "Sailing";
  }
}

function drawShoals(t) {
  for (const s of shoals) {
    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const dist = Math.hypot(dx, dy);
    const near = dist < s.rx + 56;

    ctx.save();
    ctx.translate(s.x, s.y);

    // Warning ring when ship is close
    if (near) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx + 14, s.ry + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Submerged shoal body
    ctx.fillStyle = "rgba(180, 140, 82, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface foam crest
    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx * 0.72, s.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

function updateSeaLane() {
  if (rewardTimer > 0) rewardTimer -= 1;
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const dist = Math.hypot(playerShip.x - targetX, playerShip.y - lane.y);
    if (dist < 32) {
      if (currentLevel >= 3 && !mirrorAligned) {
        hudStatus.textContent = "Align Compass!";
        continue;
      }
      score += 100;
      levelCrossings += 1;
      rewardTimer = 90;
      lane.targetSide = lane.targetSide === "right" ? "left" : "right";
      const requiredCrossings = currentLevel === 3 ? 1 : 2;
      if (levelCrossings >= requiredCrossings) {
        levelWon = true;
        winHeading.textContent = currentLevel === 3 ? "Voyage Complete!" : `Level ${currentLevel} Complete!`;
        winSummary.textContent = `Score: ${score} | Time: ${hudTimer.textContent}`;
        nextLevelBtn.style.display = currentLevel >= 3 ? "none" : "inline-block";
        winOverlay.classList.remove("hidden");
      }
    }
  }
}

function drawSeaLane(t) {
  ctx.save();
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(lane.startX, lane.y - 22);
    ctx.lineTo(lane.endX, lane.y - 22);
    ctx.moveTo(lane.startX, lane.y + 22);
    ctx.lineTo(lane.endX, lane.y + 22);
    ctx.stroke();
    ctx.setLineDash([]);

    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const pulse = 18 + Math.sin(t * 4) * 4;
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetX, lane.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAFE HARBOR", targetX, lane.y - 26);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawScoreBadge() {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 130, 32);
  ctx.strokeRect(16, 16, 130, 32);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Score: ${score}  |  Hull: ${hull}/3`, 24, 32);
  ctx.restore();
}

function drawGameOverOverlay(width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.82)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Shipwrecked!", width / 2, height / 2 - 28);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${score}  |  Level ${currentLevel}`, width / 2, height / 2 + 8);

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Press R to Sail Again", width / 2, height / 2 + 42);
  ctx.restore();
}

function resetGame() {
  score = 0;
  currentLevel = 1;
  levelCrossings = 0;
  hull = 3;
  gameOver = false;
  levelWon = false;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  startTimeMs = null;
  elapsedSeconds = 0;
  shoals.length = 0;
  shoals.push(
    { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
    { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
    { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
  );
  storms.length = 0;
  storms.push(
    { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
    { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
  );
  winOverlay.classList.add("hidden");
  loseOverlay.classList.add("hidden");
  hudStatus.textContent = "Sailing";
}

nextLevelBtn.addEventListener("click", () => {
  levelWon = false;
  levelCrossings = 0;
  winOverlay.classList.add("hidden");
  if (currentLevel === 1) {
    currentLevel = 2;
    shoals.push(
      { x: 340, y: 445, rx: 34, ry: 15, vx: 0.9, vy: 0.14 },
      { x: 580, y: 410, rx: 38, ry: 16, vx: -0.85, vy: 0.16 }
    );
  } else if (currentLevel === 2) {
    currentLevel = 3;
    shoals.push({ x: 480, y: 450, rx: 36, ry: 16, vx: 1.05, vy: -0.2 });
    storms.push({ x: 500, y: 430, r: 58, vx: 0.55, vy: 0.15, phase: 4.2 });
  }
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

retryLevelBtn.addEventListener("click", () => {
  gameOver = false;
  levelCrossings = 0;
  loseOverlay.classList.add("hidden");
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

instantRestartBtn.addEventListener("click", resetGame);
winRestartBtn.addEventListener("click", resetGame);
loseRestartBtn.addEventListener("click", resetGame);

function updateHUD() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  hudTimer.textContent = `${mins}:${secs}`;
  hudScore.textContent = `${score}`;
  hudLevel.textContent =
    currentLevel === 1 ? "1 - Calm Sea" : currentLevel === 2 ? "2 - Split Lanes" : "3 - Stormy Seas";
  hudBattery.textContent = `${Math.round(battery1)}% | ${Math.round(battery2)}%`;
}

function drawLevelBadge(width) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(94, 234, 212, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(width - 176, 16, 160, 32);
  ctx.strokeRect(width - 176, 16, 160, 32);

  ctx.fillStyle = "#5eead4";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const levelLabel =
    currentLevel === 1
      ? "Level 1: Calm Sea"
      : currentLevel === 2
        ? "Level 2: Split Lanes"
        : "Level 3: Stormy Seas";
  ctx.fillText(levelLabel, width - 96, 32);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawDualBatteryGauge() {
  ctx.save();
  const x = 16;
  const y = 56;
  const w = 130;
  const h = 44;

  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = isDashing ? "#5eead4" : "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(isDashing ? "DASHING (SPACE)" : "BATTERY (SPACE)", x + 8, y + 12);

  // Cell 1 & Cell 2
  const cells = [battery1, battery2];
  cells.forEach((val, idx) => {
    const cx = x + 8 + idx * 58;
    const cy = y + 20;
    const cw = 52;
    const ch = 14;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(cx, cy, cw, ch);

    ctx.fillStyle = val > 30 ? "#5eead4" : "#f87171";
    ctx.fillRect(cx + 1, cy + 1, ((cw - 2) * val) / 100, ch - 2);

    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
  });

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawRewardBanner(width) {
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
  ctx.fillRect(width / 2 - 120, 16, 240, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 120, 16, 240, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SAFE PASSAGE! +100 PTS", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawShoalWarningBanner(width) {
  ctx.save();
  ctx.fillStyle = shoalHitTimer > 0 ? "rgba(220, 38, 38, 0.85)" : "rgba(217, 119, 6, 0.85)";
  ctx.fillRect(width / 2 - 110, 16, 220, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 110, 16, 220, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(shoalHitTimer > 0 ? "SHOAL COLLISION!" : "WARNING: SHOAL AHEAD", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawIsland(island, t) {
  const { x, y, rx, ry, peak, name } = island;
  ctx.save();

  // Coastal foam ring
  ctx.strokeStyle = "rgba(94, 234, 212, 0.28)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, rx + 8 + Math.sin(t * 1.5) * 3, ry + 3, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Sandy shore
  ctx.fillStyle = "#c9a86a";
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  // Island terrain
  ctx.fillStyle = "#1b5e4a";
  ctx.beginPath();
  ctx.moveTo(x - rx * 0.78, y);
  ctx.quadraticCurveTo(x - rx * 0.2, y - peak, x, y - peak * 0.85);
  ctx.quadraticCurveTo(x + rx * 0.35, y - peak * 0.95, x + rx * 0.78, y);
  ctx.closePath();
  ctx.fill();

  // Chart label
  ctx.fillStyle = "rgba(244, 234, 210, 0.7)";
  ctx.font = "italic 12px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(name, x, y + 18);

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function updateShoals(width, height, horizonY) {
  shoalWarning = false;
  if (shoalHitTimer > 0) shoalHitTimer -= 1;

  for (const s of shoals) {
    s.x += s.vx;
    s.y += s.vy;

    if (s.x < s.rx + 20 || s.x > width - s.rx - 20) s.vx *= -1;
    if (s.y < horizonY + 36 || s.y > height - s.ry - 16) s.vy *= -1;

    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const normDist = (dx / (s.rx + 14)) ** 2 + (dy / (s.ry + 10)) ** 2;
    const warnDist = (dx / (s.rx + 48)) ** 2 + (dy / (s.ry + 36)) ** 2;

    if (normDist <= 1 && shoalHitTimer === 0) {
      shoalHitTimer = 35;
      hull = Math.max(0, hull - 1);
      const dist = Math.hypot(dx, dy) || 1;
      playerShip.vx = (dx / dist) * 3.4;
      playerShip.vy = (dy / dist) * 3.4;
      if (hull === 0) {
        gameOver = true;
        loseSummary.textContent = `Score: ${score} | Level ${currentLevel}`;
        loseOverlay.classList.remove("hidden");
      }
    } else if (warnDist <= 1) {
      shoalWarning = true;
    }
  }

  if (gameOver) {
    hudStatus.textContent = "Shipwrecked!";
  } else if (shoalHitTimer > 0) {
    hudStatus.textContent = `Hull Damaged! (${hull}/3)`;
  } else if (shoalWarning) {
    hudStatus.textContent = "Warning: Shoal!";
  } else {
    hudStatus.textContent = "Sailing";
  }
}

function drawShoals(t) {
  for (const s of shoals) {
    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const dist = Math.hypot(dx, dy);
    const near = dist < s.rx + 56;

    ctx.save();
    ctx.translate(s.x, s.y);

    // Warning ring when ship is close
    if (near) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx + 14, s.ry + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Submerged shoal body
    ctx.fillStyle = "rgba(180, 140, 82, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface foam crest
    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx * 0.72, s.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

function updateSeaLane() {
  if (rewardTimer > 0) rewardTimer -= 1;
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const dist = Math.hypot(playerShip.x - targetX, playerShip.y - lane.y);
    if (dist < 32) {
      if (currentLevel >= 3 && !mirrorAligned) {
        hudStatus.textContent = "Align Compass!";
        continue;
      }
      score += 100;
      levelCrossings += 1;
      rewardTimer = 90;
      lane.targetSide = lane.targetSide === "right" ? "left" : "right";
      const requiredCrossings = currentLevel === 3 ? 1 : 2;
      if (levelCrossings >= requiredCrossings) {
        levelWon = true;
        winHeading.textContent = currentLevel === 3 ? "Voyage Complete!" : `Level ${currentLevel} Complete!`;
        winSummary.textContent = `Score: ${score} | Time: ${hudTimer.textContent}`;
        nextLevelBtn.style.display = currentLevel >= 3 ? "none" : "inline-block";
        winOverlay.classList.remove("hidden");
      }
    }
  }
}

function drawSeaLane(t) {
  ctx.save();
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(lane.startX, lane.y - 22);
    ctx.lineTo(lane.endX, lane.y - 22);
    ctx.moveTo(lane.startX, lane.y + 22);
    ctx.lineTo(lane.endX, lane.y + 22);
    ctx.stroke();
    ctx.setLineDash([]);

    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const pulse = 18 + Math.sin(t * 4) * 4;
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetX, lane.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAFE HARBOR", targetX, lane.y - 26);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawScoreBadge() {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 130, 32);
  ctx.strokeRect(16, 16, 130, 32);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Score: ${score}  |  Hull: ${hull}/3`, 24, 32);
  ctx.restore();
}

function drawGameOverOverlay(width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.82)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Shipwrecked!", width / 2, height / 2 - 28);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${score}  |  Level ${currentLevel}`, width / 2, height / 2 + 8);

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Press R to Sail Again", width / 2, height / 2 + 42);
  ctx.restore();
}

function resetGame() {
  score = 0;
  currentLevel = 1;
  levelCrossings = 0;
  hull = 3;
  gameOver = false;
  levelWon = false;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  startTimeMs = null;
  elapsedSeconds = 0;
  shoals.length = 0;
  shoals.push(
    { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
    { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
    { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
  );
  storms.length = 0;
  storms.push(
    { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
    { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
  );
  winOverlay.classList.add("hidden");
  loseOverlay.classList.add("hidden");
  hudStatus.textContent = "Sailing";
}

nextLevelBtn.addEventListener("click", () => {
  levelWon = false;
  levelCrossings = 0;
  winOverlay.classList.add("hidden");
  if (currentLevel === 1) {
    currentLevel = 2;
    shoals.push(
      { x: 340, y: 445, rx: 34, ry: 15, vx: 0.9, vy: 0.14 },
      { x: 580, y: 410, rx: 38, ry: 16, vx: -0.85, vy: 0.16 }
    );
  } else if (currentLevel === 2) {
    currentLevel = 3;
    shoals.push({ x: 480, y: 450, rx: 36, ry: 16, vx: 1.05, vy: -0.2 });
    storms.push({ x: 500, y: 430, r: 58, vx: 0.55, vy: 0.15, phase: 4.2 });
  }
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

retryLevelBtn.addEventListener("click", () => {
  gameOver = false;
  levelCrossings = 0;
  loseOverlay.classList.add("hidden");
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

instantRestartBtn.addEventListener("click", resetGame);
winRestartBtn.addEventListener("click", resetGame);
loseRestartBtn.addEventListener("click", resetGame);

function updateHUD() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  hudTimer.textContent = `${mins}:${secs}`;
  hudScore.textContent = `${score}`;
  hudLevel.textContent =
    currentLevel === 1 ? "1 - Calm Sea" : currentLevel === 2 ? "2 - Split Lanes" : "3 - Stormy Seas";
  hudBattery.textContent = `${Math.round(battery1)}% | ${Math.round(battery2)}%`;
}

function drawLevelBadge(width) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(94, 234, 212, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(width - 176, 16, 160, 32);
  ctx.strokeRect(width - 176, 16, 160, 32);

  ctx.fillStyle = "#5eead4";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const levelLabel =
    currentLevel === 1
      ? "Level 1: Calm Sea"
      : currentLevel === 2
        ? "Level 2: Split Lanes"
        : "Level 3: Stormy Seas";
  ctx.fillText(levelLabel, width - 96, 32);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawDualBatteryGauge() {
  ctx.save();
  const x = 16;
  const y = 56;
  const w = 130;
  const h = 44;

  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = isDashing ? "#5eead4" : "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(isDashing ? "DASHING (SPACE)" : "BATTERY (SPACE)", x + 8, y + 12);

  // Cell 1 & Cell 2
  const cells = [battery1, battery2];
  cells.forEach((val, idx) => {
    const cx = x + 8 + idx * 58;
    const cy = y + 20;
    const cw = 52;
    const ch = 14;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(cx, cy, cw, ch);

    ctx.fillStyle = val > 30 ? "#5eead4" : "#f87171";
    ctx.fillRect(cx + 1, cy + 1, ((cw - 2) * val) / 100, ch - 2);

    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
  });

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawRewardBanner(width) {
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
  ctx.fillRect(width / 2 - 120, 16, 240, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 120, 16, 240, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SAFE PASSAGE! +100 PTS", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawShoalWarningBanner(width) {
  ctx.save();
  ctx.fillStyle = shoalHitTimer > 0 ? "rgba(220, 38, 38, 0.85)" : "rgba(217, 119, 6, 0.85)";
  ctx.fillRect(width / 2 - 110, 16, 220, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 110, 16, 220, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(shoalHitTimer > 0 ? "SHOAL COLLISION!" : "WARNING: SHOAL AHEAD", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawWaveLayer(baseY, amplitude, freq, phase, color) {
  const { width, height } = canvas;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let x = 0; x <= width; x += 12) {
    const y = baseY + Math.sin(x * freq + phase) * amplitude;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fill();
}

function updateAzimuthCompass() {
  if (keys.has("q")) {
    azimuthDeg = (azimuthDeg - 2 + 360) % 360;
    if (Math.round(azimuthDeg) % 10 === 0) playCompassTick();
  }
  if (keys.has("e")) {
    azimuthDeg = (azimuthDeg + 2) % 360;
    if (Math.round(azimuthDeg) % 10 === 0) playCompassTick();
  }
}

function updateHorizonMirror() {
  if (keys.has("z")) mirrorDeg = (mirrorDeg - 2 + 360) % 360;
  if (keys.has("c")) mirrorDeg = (mirrorDeg + 2) % 360;

  let diff = Math.abs(azimuthDeg - mirrorDeg);
  if (diff > 180) diff = 360 - diff;
  mirrorAligned = diff <= 6;
}

function drawHorizonMirror(mx, my) {
  ctx.save();
  ctx.translate(mx, my);

  // Brass mirror frame
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = mirrorAligned ? "#5eead4" : "rgba(212, 175, 55, 0.8)";
  ctx.lineWidth = mirrorAligned ? 2.5 : 2;
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Split-glass horizon reflection
  let diff = ((azimuthDeg - mirrorDeg + 540) % 360) - 180;
  const offset = Math.max(-22, Math.min(22, diff * 0.25));

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.clip();

  // Left half: true horizon
  ctx.strokeStyle = "rgba(212, 175, 55, 0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-34, 0);
  ctx.lineTo(0, 0);
  ctx.stroke();

  // Right half: reflected horizon (shifts with mirror alignment)
  ctx.strokeStyle = mirrorAligned ? "#5eead4" : "#f4ead2";
  ctx.beginPath();
  ctx.moveTo(0, offset);
  ctx.lineTo(34, offset);
  ctx.stroke();
  ctx.restore();

  // Label
  ctx.fillStyle = mirrorAligned ? "#5eead4" : "rgba(244, 234, 210, 0.9)";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(mirrorAligned ? "Horizon Locked" : `Mirror: ${String(Math.round(mirrorDeg)).padStart(3, "0")}° (Z/C)`, 0, 52);

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function updateShoals(width, height, horizonY) {
  shoalWarning = false;
  if (shoalHitTimer > 0) shoalHitTimer -= 1;

  for (const s of shoals) {
    s.x += s.vx;
    s.y += s.vy;

    if (s.x < s.rx + 20 || s.x > width - s.rx - 20) s.vx *= -1;
    if (s.y < horizonY + 36 || s.y > height - s.ry - 16) s.vy *= -1;

    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const normDist = (dx / (s.rx + 14)) ** 2 + (dy / (s.ry + 10)) ** 2;
    const warnDist = (dx / (s.rx + 48)) ** 2 + (dy / (s.ry + 36)) ** 2;

    if (normDist <= 1 && shoalHitTimer === 0) {
      shoalHitTimer = 35;
      hull = Math.max(0, hull - 1);
      const dist = Math.hypot(dx, dy) || 1;
      playerShip.vx = (dx / dist) * 3.4;
      playerShip.vy = (dy / dist) * 3.4;
      if (hull === 0) {
        gameOver = true;
        loseSummary.textContent = `Score: ${score} | Level ${currentLevel}`;
        loseOverlay.classList.remove("hidden");
      }
    } else if (warnDist <= 1) {
      shoalWarning = true;
    }
  }

  if (gameOver) {
    hudStatus.textContent = "Shipwrecked!";
  } else if (shoalHitTimer > 0) {
    hudStatus.textContent = `Hull Damaged! (${hull}/3)`;
  } else if (shoalWarning) {
    hudStatus.textContent = "Warning: Shoal!";
  } else {
    hudStatus.textContent = "Sailing";
  }
}

function drawShoals(t) {
  for (const s of shoals) {
    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const dist = Math.hypot(dx, dy);
    const near = dist < s.rx + 56;

    ctx.save();
    ctx.translate(s.x, s.y);

    // Warning ring when ship is close
    if (near) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx + 14, s.ry + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Submerged shoal body
    ctx.fillStyle = "rgba(180, 140, 82, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface foam crest
    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx * 0.72, s.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

function updateSeaLane() {
  if (rewardTimer > 0) rewardTimer -= 1;
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const dist = Math.hypot(playerShip.x - targetX, playerShip.y - lane.y);
    if (dist < 32) {
      if (currentLevel >= 3 && !mirrorAligned) {
        hudStatus.textContent = "Align Compass!";
        continue;
      }
      score += 100;
      levelCrossings += 1;
      rewardTimer = 90;
      lane.targetSide = lane.targetSide === "right" ? "left" : "right";
      const requiredCrossings = currentLevel === 3 ? 1 : 2;
      if (levelCrossings >= requiredCrossings) {
        levelWon = true;
        winHeading.textContent = currentLevel === 3 ? "Voyage Complete!" : `Level ${currentLevel} Complete!`;
        winSummary.textContent = `Score: ${score} | Time: ${hudTimer.textContent}`;
        nextLevelBtn.style.display = currentLevel >= 3 ? "none" : "inline-block";
        winOverlay.classList.remove("hidden");
      }
    }
  }
}

function drawSeaLane(t) {
  ctx.save();
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(lane.startX, lane.y - 22);
    ctx.lineTo(lane.endX, lane.y - 22);
    ctx.moveTo(lane.startX, lane.y + 22);
    ctx.lineTo(lane.endX, lane.y + 22);
    ctx.stroke();
    ctx.setLineDash([]);

    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const pulse = 18 + Math.sin(t * 4) * 4;
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetX, lane.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAFE HARBOR", targetX, lane.y - 26);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawScoreBadge() {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 130, 32);
  ctx.strokeRect(16, 16, 130, 32);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Score: ${score}  |  Hull: ${hull}/3`, 24, 32);
  ctx.restore();
}

function drawGameOverOverlay(width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.82)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Shipwrecked!", width / 2, height / 2 - 28);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${score}  |  Level ${currentLevel}`, width / 2, height / 2 + 8);

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Press R to Sail Again", width / 2, height / 2 + 42);
  ctx.restore();
}

function resetGame() {
  score = 0;
  currentLevel = 1;
  levelCrossings = 0;
  hull = 3;
  gameOver = false;
  levelWon = false;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  startTimeMs = null;
  elapsedSeconds = 0;
  shoals.length = 0;
  shoals.push(
    { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
    { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
    { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
  );
  storms.length = 0;
  storms.push(
    { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
    { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
  );
  winOverlay.classList.add("hidden");
  loseOverlay.classList.add("hidden");
  hudStatus.textContent = "Sailing";
}

nextLevelBtn.addEventListener("click", () => {
  levelWon = false;
  levelCrossings = 0;
  winOverlay.classList.add("hidden");
  if (currentLevel === 1) {
    currentLevel = 2;
    shoals.push(
      { x: 340, y: 445, rx: 34, ry: 15, vx: 0.9, vy: 0.14 },
      { x: 580, y: 410, rx: 38, ry: 16, vx: -0.85, vy: 0.16 }
    );
  } else if (currentLevel === 2) {
    currentLevel = 3;
    shoals.push({ x: 480, y: 450, rx: 36, ry: 16, vx: 1.05, vy: -0.2 });
    storms.push({ x: 500, y: 430, r: 58, vx: 0.55, vy: 0.15, phase: 4.2 });
  }
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

retryLevelBtn.addEventListener("click", () => {
  gameOver = false;
  levelCrossings = 0;
  loseOverlay.classList.add("hidden");
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

instantRestartBtn.addEventListener("click", resetGame);
winRestartBtn.addEventListener("click", resetGame);
loseRestartBtn.addEventListener("click", resetGame);

function updateHUD() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  hudTimer.textContent = `${mins}:${secs}`;
  hudScore.textContent = `${score}`;
  hudLevel.textContent =
    currentLevel === 1 ? "1 - Calm Sea" : currentLevel === 2 ? "2 - Split Lanes" : "3 - Stormy Seas";
  hudBattery.textContent = `${Math.round(battery1)}% | ${Math.round(battery2)}%`;
}

function drawLevelBadge(width) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(94, 234, 212, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(width - 176, 16, 160, 32);
  ctx.strokeRect(width - 176, 16, 160, 32);

  ctx.fillStyle = "#5eead4";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const levelLabel =
    currentLevel === 1
      ? "Level 1: Calm Sea"
      : currentLevel === 2
        ? "Level 2: Split Lanes"
        : "Level 3: Stormy Seas";
  ctx.fillText(levelLabel, width - 96, 32);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawDualBatteryGauge() {
  ctx.save();
  const x = 16;
  const y = 56;
  const w = 130;
  const h = 44;

  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = isDashing ? "#5eead4" : "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(isDashing ? "DASHING (SPACE)" : "BATTERY (SPACE)", x + 8, y + 12);

  // Cell 1 & Cell 2
  const cells = [battery1, battery2];
  cells.forEach((val, idx) => {
    const cx = x + 8 + idx * 58;
    const cy = y + 20;
    const cw = 52;
    const ch = 14;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(cx, cy, cw, ch);

    ctx.fillStyle = val > 30 ? "#5eead4" : "#f87171";
    ctx.fillRect(cx + 1, cy + 1, ((cw - 2) * val) / 100, ch - 2);

    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
  });

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawRewardBanner(width) {
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
  ctx.fillRect(width / 2 - 120, 16, 240, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 120, 16, 240, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SAFE PASSAGE! +100 PTS", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawShoalWarningBanner(width) {
  ctx.save();
  ctx.fillStyle = shoalHitTimer > 0 ? "rgba(220, 38, 38, 0.85)" : "rgba(217, 119, 6, 0.85)";
  ctx.fillRect(width / 2 - 110, 16, 220, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 110, 16, 220, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(shoalHitTimer > 0 ? "SHOAL COLLISION!" : "WARNING: SHOAL AHEAD", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawCompassMotif(cx, cy, angle = 0) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer azimuth ring
  ctx.fillStyle = "rgba(4, 17, 31, 0.72)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Degree tick marks
  for (let i = 0; i < 24; i++) {
    const tickAngle = (i * Math.PI) / 12;
    const inner = i % 6 === 0 ? 36 : 40;
    ctx.strokeStyle = i % 6 === 0 ? "rgba(212, 175, 55, 0.85)" : "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = i % 6 === 0 ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(tickAngle) * inner, Math.sin(tickAngle) * inner);
    ctx.lineTo(Math.cos(tickAngle) * 44, Math.sin(tickAngle) * 44);
    ctx.stroke();
  }

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", 0, -56);

  // Rotating azimuth needle
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = "rgba(94, 234, 212, 0.95)";
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, 10);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "rgba(244, 234, 210, 0.45)";
  ctx.beginPath();
  ctx.moveTo(0, 34);
  ctx.lineTo(6, 0);
  ctx.lineTo(0, 10);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Center pivot & azimuth readout
  ctx.fillStyle = "#d4af37";
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(244, 234, 210, 0.9)";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.fillText(`Azimuth: ${String(Math.round(azimuthDeg)).padStart(3, "0")}° (Q / E)`, 0, 62);

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function updateShoals(width, height, horizonY) {
  shoalWarning = false;
  if (shoalHitTimer > 0) shoalHitTimer -= 1;

  for (const s of shoals) {
    s.x += s.vx;
    s.y += s.vy;

    if (s.x < s.rx + 20 || s.x > width - s.rx - 20) s.vx *= -1;
    if (s.y < horizonY + 36 || s.y > height - s.ry - 16) s.vy *= -1;

    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const normDist = (dx / (s.rx + 14)) ** 2 + (dy / (s.ry + 10)) ** 2;
    const warnDist = (dx / (s.rx + 48)) ** 2 + (dy / (s.ry + 36)) ** 2;

    if (normDist <= 1 && shoalHitTimer === 0) {
      shoalHitTimer = 35;
      hull = Math.max(0, hull - 1);
      const dist = Math.hypot(dx, dy) || 1;
      playerShip.vx = (dx / dist) * 3.4;
      playerShip.vy = (dy / dist) * 3.4;
      if (hull === 0) {
        gameOver = true;
        loseSummary.textContent = `Score: ${score} | Level ${currentLevel}`;
        loseOverlay.classList.remove("hidden");
      }
    } else if (warnDist <= 1) {
      shoalWarning = true;
    }
  }

  if (gameOver) {
    hudStatus.textContent = "Shipwrecked!";
  } else if (shoalHitTimer > 0) {
    hudStatus.textContent = `Hull Damaged! (${hull}/3)`;
  } else if (shoalWarning) {
    hudStatus.textContent = "Warning: Shoal!";
  } else {
    hudStatus.textContent = "Sailing";
  }
}

function drawShoals(t) {
  for (const s of shoals) {
    const dx = playerShip.x - s.x;
    const dy = playerShip.y - s.y;
    const dist = Math.hypot(dx, dy);
    const near = dist < s.rx + 56;

    ctx.save();
    ctx.translate(s.x, s.y);

    // Warning ring when ship is close
    if (near) {
      ctx.strokeStyle = `rgba(248, 113, 113, ${0.45 + Math.sin(t * 8) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.rx + 14, s.ry + 8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Submerged shoal body
    ctx.fillStyle = "rgba(180, 140, 82, 0.55)";
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Surface foam crest
    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, s.rx * 0.72, s.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }
}

function updateSeaLane() {
  if (rewardTimer > 0) rewardTimer -= 1;
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const dist = Math.hypot(playerShip.x - targetX, playerShip.y - lane.y);
    if (dist < 32) {
      if (currentLevel >= 3 && !mirrorAligned) {
        hudStatus.textContent = "Align Compass!";
        continue;
      }
      score += 100;
      levelCrossings += 1;
      rewardTimer = 90;
      lane.targetSide = lane.targetSide === "right" ? "left" : "right";
      const requiredCrossings = currentLevel === 3 ? 1 : 2;
      if (levelCrossings >= requiredCrossings) {
        levelWon = true;
        winHeading.textContent = currentLevel === 3 ? "Voyage Complete!" : `Level ${currentLevel} Complete!`;
        winSummary.textContent = `Score: ${score} | Time: ${hudTimer.textContent}`;
        nextLevelBtn.style.display = currentLevel >= 3 ? "none" : "inline-block";
        winOverlay.classList.remove("hidden");
      }
    }
  }
}

function drawSeaLane(t) {
  ctx.save();
  const activeLanes = currentLevel >= 2 ? splitLanes : [seaLane];
  for (const lane of activeLanes) {
    ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(lane.startX, lane.y - 22);
    ctx.lineTo(lane.endX, lane.y - 22);
    ctx.moveTo(lane.startX, lane.y + 22);
    ctx.lineTo(lane.endX, lane.y + 22);
    ctx.stroke();
    ctx.setLineDash([]);

    const targetX = lane.targetSide === "right" ? lane.endX : lane.startX;
    const pulse = 18 + Math.sin(t * 4) * 4;
    ctx.strokeStyle = "rgba(94, 234, 212, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(targetX, lane.y, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#5eead4";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SAFE HARBOR", targetX, lane.y - 26);
  }
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawScoreBadge() {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(16, 16, 130, 32);
  ctx.strokeRect(16, 16, 130, 32);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`Score: ${score}  |  Hull: ${hull}/3`, 24, 32);
  ctx.restore();
}

function drawGameOverOverlay(width, height) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.82)";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#f87171";
  ctx.font = "bold 34px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Shipwrecked!", width / 2, height / 2 - 28);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(`Final Score: ${score}  |  Level ${currentLevel}`, width / 2, height / 2 + 8);

  ctx.fillStyle = "#5eead4";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("Press R to Sail Again", width / 2, height / 2 + 42);
  ctx.restore();
}

function resetGame() {
  score = 0;
  currentLevel = 1;
  levelCrossings = 0;
  hull = 3;
  gameOver = false;
  levelWon = false;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  startTimeMs = null;
  elapsedSeconds = 0;
  shoals.length = 0;
  shoals.push(
    { x: 260, y: 420, rx: 36, ry: 16, vx: 0.75, vy: 0.15 },
    { x: 640, y: 470, rx: 42, ry: 18, vx: -0.65, vy: -0.12 },
    { x: 460, y: 500, rx: 32, ry: 14, vx: 0.55, vy: -0.18 }
  );
  storms.length = 0;
  storms.push(
    { x: 380, y: 445, r: 54, vx: 0.45, vy: 0.12, phase: 0 },
    { x: 610, y: 465, r: 48, vx: -0.4, vy: -0.1, phase: 2.1 }
  );
  winOverlay.classList.add("hidden");
  loseOverlay.classList.add("hidden");
  hudStatus.textContent = "Sailing";
}

nextLevelBtn.addEventListener("click", () => {
  levelWon = false;
  levelCrossings = 0;
  winOverlay.classList.add("hidden");
  if (currentLevel === 1) {
    currentLevel = 2;
    shoals.push(
      { x: 340, y: 445, rx: 34, ry: 15, vx: 0.9, vy: 0.14 },
      { x: 580, y: 410, rx: 38, ry: 16, vx: -0.85, vy: 0.16 }
    );
  } else if (currentLevel === 2) {
    currentLevel = 3;
    shoals.push({ x: 480, y: 450, rx: 36, ry: 16, vx: 1.05, vy: -0.2 });
    storms.push({ x: 500, y: 430, r: 58, vx: 0.55, vy: 0.15, phase: 4.2 });
  }
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

retryLevelBtn.addEventListener("click", () => {
  gameOver = false;
  levelCrossings = 0;
  loseOverlay.classList.add("hidden");
  hull = 3;
  battery1 = 100;
  battery2 = 100;
  shoalHitTimer = 0;
  playerShip.x = 480;
  playerShip.y = 440;
  playerShip.vx = 0;
  playerShip.vy = 0;
  hudStatus.textContent = "Sailing";
});

instantRestartBtn.addEventListener("click", resetGame);
winRestartBtn.addEventListener("click", resetGame);
loseRestartBtn.addEventListener("click", resetGame);

function updateHUD() {
  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, "0");
  const secs = String(elapsedSeconds % 60).padStart(2, "0");
  hudTimer.textContent = `${mins}:${secs}`;
  hudScore.textContent = `${score}`;
  hudLevel.textContent =
    currentLevel === 1 ? "1 - Calm Sea" : currentLevel === 2 ? "2 - Split Lanes" : "3 - Stormy Seas";
  hudBattery.textContent = `${Math.round(battery1)}% | ${Math.round(battery2)}%`;
}

function drawLevelBadge(width) {
  ctx.save();
  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = "rgba(94, 234, 212, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(width - 176, 16, 160, 32);
  ctx.strokeRect(width - 176, 16, 160, 32);

  ctx.fillStyle = "#5eead4";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const levelLabel =
    currentLevel === 1
      ? "Level 1: Calm Sea"
      : currentLevel === 2
        ? "Level 2: Split Lanes"
        : "Level 3: Stormy Seas";
  ctx.fillText(levelLabel, width - 96, 32);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawDualBatteryGauge() {
  ctx.save();
  const x = 16;
  const y = 56;
  const w = 130;
  const h = 44;

  ctx.fillStyle = "rgba(4, 17, 31, 0.78)";
  ctx.strokeStyle = isDashing ? "#5eead4" : "rgba(212, 175, 55, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = "#f4ead2";
  ctx.font = "600 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(isDashing ? "DASHING (SPACE)" : "BATTERY (SPACE)", x + 8, y + 12);

  // Cell 1 & Cell 2
  const cells = [battery1, battery2];
  cells.forEach((val, idx) => {
    const cx = x + 8 + idx * 58;
    const cy = y + 20;
    const cw = 52;
    const ch = 14;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(cx, cy, cw, ch);

    ctx.fillStyle = val > 30 ? "#5eead4" : "#f87171";
    ctx.fillRect(cx + 1, cy + 1, ((cw - 2) * val) / 100, ch - 2);

    ctx.strokeStyle = "rgba(244, 234, 210, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(cx, cy, cw, ch);
  });

  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawRewardBanner(width) {
  ctx.save();
  ctx.fillStyle = "rgba(16, 185, 129, 0.88)";
  ctx.fillRect(width / 2 - 120, 16, 240, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 120, 16, 240, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SAFE PASSAGE! +100 PTS", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

function drawShoalWarningBanner(width) {
  ctx.save();
  ctx.fillStyle = shoalHitTimer > 0 ? "rgba(220, 38, 38, 0.85)" : "rgba(217, 119, 6, 0.85)";
  ctx.fillRect(width / 2 - 110, 16, 220, 30);
  ctx.strokeStyle = "#f4ead2";
  ctx.lineWidth = 1;
  ctx.strokeRect(width / 2 - 110, 16, 220, 30);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(shoalHitTimer > 0 ? "SHOAL COLLISION!" : "WARNING: SHOAL AHEAD", width / 2, 31);
  ctx.restore();
}

function updateStorms(width, height, horizonY, t) {
  inStorm = false;
  for (const st of storms) {
    st.x += st.vx;
    st.y += st.vy;

    if (st.x < st.r + 30 || st.x > width - st.r - 30) st.vx *= -1;
    if (st.y < horizonY + 40 || st.y > height - st.r - 20) st.vy *= -1;

    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    const dx = playerShip.x - st.x;
    const dy = playerShip.y - st.y;
    const dist = Math.hypot(dx, dy);

    if (dist < st.r + 12) {
      inStorm = true;
      // Magnetic declination interference + route block pushback
      azimuthDeg = (azimuthDeg + Math.sin(t * 10) * 1.8 + 360) % 360;
      const nx = dx / (dist || 1);
      const ny = dy / (dist || 1);
      playerShip.vx += nx * 0.45;
      playerShip.vy += ny * 0.45;
    }
  }
  if (inStorm) {
    hudStatus.textContent = "Declination Storm!";
  }
}

function drawStorms(t) {
  for (const st of storms) {
    const active = Math.sin(t * 0.45 + st.phase) > -0.25;
    if (!active) continue;

    ctx.save();
    ctx.translate(st.x, st.y);

    // Swirling storm cloud
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, st.r);
    grad.addColorStop(0, "rgba(15, 23, 42, 0.85)");
    grad.addColorStop(0.65, "rgba(30, 58, 95, 0.55)");
    grad.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, st.r, 0, Math.PI * 2);
    ctx.fill();

    // Rotating vortex rings
    ctx.rotate(t * 2.2);
    ctx.strokeStyle = "rgba(94, 234, 212, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, st.r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }
}

requestAnimationFrame(drawOceanScene);
