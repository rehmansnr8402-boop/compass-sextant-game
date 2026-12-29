const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const mainMenu = document.getElementById("mainMenu");
const instructionsPanel = document.getElementById("instructionsPanel");
const startGameBtn = document.getElementById("startGameBtn");
const instructionsBtn = document.getElementById("instructionsBtn");
const backToMenuBtn = document.getElementById("backToMenuBtn");
const hudStatus = document.getElementById("hudStatus");

let gameStarted = false;

startGameBtn.addEventListener("click", () => {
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

  // Animated wave layers
  drawWaveLayer(horizonY + 18, 6, 0.018, t, "rgba(94, 234, 212, 0.16)");
  drawWaveLayer(horizonY + 46, 9, 0.014, -t * 0.8, "rgba(20, 92, 122, 0.35)");
  drawWaveLayer(horizonY + 84, 12, 0.011, t * 0.6, "rgba(7, 29, 46, 0.55)");

  // Horizon line
  ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width, horizonY);
  ctx.stroke();

  if (gameStarted) {
    drawCompassMotif(width / 2, horizonY - 48, Math.sin(t * 0.7) * 0.12);
  }

  requestAnimationFrame(drawOceanScene);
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

function drawCompassMotif(cx, cy, angle = 0) {
  ctx.save();
  ctx.translate(cx, cy);

  ctx.strokeStyle = "rgba(212, 175, 55, 0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "#f4ead2";
  ctx.font = "bold 20px Georgia, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", 0, -56);

  ctx.rotate(angle);
  ctx.fillStyle = "rgba(94, 234, 212, 0.9)";
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(8, 0);
  ctx.lineTo(0, 30);
  ctx.lineTo(-8, 0);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

requestAnimationFrame(drawOceanScene);
