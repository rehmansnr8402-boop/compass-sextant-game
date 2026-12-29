const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Night sky & sea horizon
  ctx.fillStyle = "#0b1d2e";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "#081523";
  ctx.fillRect(0, canvas.height * 0.68, canvas.width, canvas.height * 0.32);

  // Horizon line
  ctx.strokeStyle = "rgba(201, 162, 77, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, canvas.height * 0.68);
  ctx.lineTo(canvas.width, canvas.height * 0.68);
  ctx.stroke();

  // Title text
  ctx.fillStyle = "#f4e8c1";
  ctx.font = "bold 32px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Compass & Sextant", canvas.width / 2, canvas.height / 2 - 20);

  ctx.fillStyle = "#c9a24d";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText("Phase 1: Project Setup Ready", canvas.width / 2, canvas.height / 2 + 16);
}

render();
