const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const $ = id => document.getElementById(id);
const slider = $("resistance");

const TOTAL_CARGO = 8;
const CARGO_SIZE = 34;
const SPAWN_INTERVAL = 1.6;
const DESTINATION_X = 922;
const DRIFTS = [-3, 3, -2.5, 2.5, -3, 3, -2.5, 2.5];

let running = false;
let paused = false;
let ended = false;
let level2Unlocked = false;
let score = 0;
let delivered = 0;
let elapsed = 0;
let lastTime = 0;
let frameHandle = null;
let spawnTimer = 0;
let cargoCreated = 0;
let resistance = 50;
let temperature = 24;
let cargo = [];
let beltOffset = 0;

function beltSpeed() {
  const temperatureFactor = 1 + (temperature - 24) * 0.012;
  return (42 + (100 - resistance) * 1.38) * temperatureFactor;
}

function setResistance(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return;

  resistance = Math.max(0, Math.min(100, numericValue));
  slider.value = String(resistance);
  $("resistanceValue").textContent = `${Math.round(resistance)}%`;
  $("needleValue").textContent =
    `${Math.round((resistance / 100) * 300 + 30)}°`;
  $("needle").style.transform =
    `rotate(${(resistance / 100) * 300 - 150}deg)`;
  updateSpeedReadout();
}

function updateSpeedReadout() {
  $("speedReadout").textContent = `${Math.round(beltSpeed())} px/s`;
}

function updateHud() {
  const phase =
    temperature > 25.2 ? "EXPANDING" :
    temperature < 22.8 ? "CONTRACTING" :
    "STABLE";

  $("score").textContent = String(score);
  $("delivered").textContent = `${delivered} / ${TOTAL_CARGO}`;
  $("remaining").textContent = String(TOTAL_CARGO - delivered);
  $("temperature").textContent =
    `${temperature.toFixed(1)}°C · ${phase}`;
  $("temperaturePhase").textContent = phase;
  $("routeProgress").value = delivered;
  $("progressLabel").textContent =
    `${delivered} / ${TOTAL_CARGO} delivered`;
  updateSpeedReadout();
}

function updateUnlockStatus() {
  const message = level2Unlocked
    ? "Level 2 unlocked!"
    : "Complete this route to unlock Level 2.";

  $("levelStatus").textContent =
    level2Unlocked ? "LEVEL 2 UNLOCKED" : "LEVEL 2 LOCKED";
  $("unlockStatus").textContent = message;
}

function resetGame() {
  if (frameHandle !== null) {
    cancelAnimationFrame(frameHandle);
    frameHandle = null;
  }

  running = false;
  paused = false;
  ended = false;
  score = 0;
  delivered = 0;
  elapsed = 0;
  lastTime = 0;
  spawnTimer = 0;
  cargoCreated = 0;
  resistance = 50;
  temperature = 24;
  beltOffset = 0;
  cargo = [];
  slider.value = "50";

  $("overlayTitle").textContent = "Calm Navigation";
  $("overlayText").textContent =
    "Deliver all 8 cargo boxes without collisions. Start near 50% resistance.";
  $("startBtn").textContent = "Start Level 1";
  $("overlay").classList.remove("hidden");
  $("pauseBtn").disabled = true;
  $("pauseBtn").textContent = "Pause";
  $("spacingWarning").hidden = true;

  setResistance(resistance);
  updateHud();
  updateUnlockStatus();
  draw();
}

function startGame() {
  if (running && !paused) return;
  if (ended) resetGame();

  running = true;
  paused = false;
  $("overlay").classList.add("hidden");
  $("pauseBtn").disabled = false;
  $("pauseBtn").textContent = "Pause";
  lastTime = performance.now();
  scheduleFrame();
}

function restartLevel() {
  resetGame();
  startGame();
}

function scheduleFrame() {
  if (frameHandle === null) {
    frameHandle = requestAnimationFrame(loop);
  }
}

function spawnCargo() {
  if (cargoCreated >= TOTAL_CARGO) return;

  const id = cargoCreated + 1;
  cargo.push({
    id,
    x: -18,
    y: 278,
    drift: DRIFTS[cargoCreated],
    color: id % 2 === 0 ? "#7dd0c3" : "#e9b96a"
  });
  cargoCreated++;
}

function loop(now) {
  frameHandle = null;
  if (!running || paused || ended) return;

  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  update(dt);
  draw();

  if (running && !paused && !ended) {
    scheduleFrame();
  }
}

function update(dt) {
  elapsed += dt;
  temperature = 24 + Math.sin(elapsed * 0.7) * 5;

  const currentBeltSpeed = beltSpeed();
  beltOffset = (beltOffset + currentBeltSpeed * dt) % 46;
  spawnTimer += dt;

  if (spawnTimer >= SPAWN_INTERVAL && cargoCreated < TOTAL_CARGO) {
    spawnTimer -= SPAWN_INTERVAL;
    spawnCargo();
  }

  cargo.forEach(item => {
    const thermalDrift = (temperature - 24) * (item.id % 2 ? 0.04 : -0.04);
    item.x += (currentBeltSpeed + item.drift + thermalDrift) * dt;
  });

  let deliveredThisFrame = 0;
  cargo = cargo.filter(item => {
    if (item.x - CARGO_SIZE / 2 >= DESTINATION_X) {
      delivered++;
      deliveredThisFrame++;
      return false;
    }
    return true;
  });
  score += deliveredThisFrame * 100;

  const sortedCargo = [...cargo].sort((a, b) => a.x - b.x);
  let collision = false;
  let warning = false;

  for (let index = 0; index < sortedCargo.length - 1; index++) {
    const leading = sortedCargo[index];
    const following = sortedCargo[index + 1];
    const gap = following.x - leading.x;

    if (gap < 112) warning = true;
    if (spritesOverlap(leading, following)) {
      collision = true;
      break;
    }
  }

  $("spacingWarning").hidden = !warning;
  updateHud();

  if (collision) {
    finishGame(false);
    return;
  }

  if (delivered === TOTAL_CARGO) {
    level2Unlocked = true;
    finishGame(true);
  }
}

function spritesOverlap(first, second) {
  const halfSize = CARGO_SIZE / 2;
  return (
    first.x - halfSize < second.x + halfSize &&
    first.x + halfSize > second.x - halfSize &&
    first.y - halfSize < second.y + halfSize &&
    first.y + halfSize > second.y - halfSize
  );
}

function finishGame(won) {
  running = false;
  ended = true;
  if (frameHandle !== null) {
    cancelAnimationFrame(frameHandle);
    frameHandle = null;
  }
  $("pauseBtn").disabled = true;
  $("overlayTitle").textContent = won ? "Level Complete!" : "Game Over";
  $("overlayText").textContent = won
    ? `Excellent navigation. All ${TOTAL_CARGO} cargo boxes arrived safely. Score: ${score}.`
    : `Cargo collision detected. Lower resistance to increase belt speed, then try again. Score: ${score}.`;
  $("startBtn").textContent = "Play Again";
  $("spacingWarning").hidden = true;

  if (won) {
    updateUnlockStatus();
    document.dispatchEvent(new Event("compass-rheostat-level1-complete"));
  }
  $("overlay").classList.remove("hidden");
}

function togglePause() {
  if (!running || ended) return;

  paused = !paused;
  $("pauseBtn").textContent = paused ? "Resume" : "Pause";

  if (paused) {
    if (frameHandle !== null) {
      cancelAnimationFrame(frameHandle);
      frameHandle = null;
    }
    draw();
  } else {
    lastTime = performance.now();
    scheduleFrame();
  }
}

function drawPauseOverlay() {
  ctx.fillStyle = "rgba(4, 17, 26, 0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#f0f7ee";
  ctx.font = "bold 36px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2);
  ctx.font = "15px Segoe UI, sans-serif";
  ctx.fillText("Press Resume or Space to continue", canvas.width / 2, canvas.height / 2 + 30);
  ctx.textAlign = "left";
}

function drawChartBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 1000, 540);
  gradient.addColorStop(0, "#174b5b");
  gradient.addColorStop(0.55, "#103b4c");
  gradient.addColorStop(1, "#0b2939");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(143, 205, 195, 0.1)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += 42) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 42) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  drawSeaContours();
  drawCompassRose(155, 132, 72);
  drawMapLabels();
  drawConveyor();
}

function drawSeaContours() {
  ctx.save();
  ctx.strokeStyle = "rgba(130, 205, 194, 0.2)";
  ctx.lineWidth = 1.3;

  for (let line = 0; line < 5; line++) {
    const offset = line * 18;
    ctx.beginPath();
    ctx.moveTo(300, 58 + offset);
    ctx.bezierCurveTo(420, 10 + offset, 515, 116 + offset, 640, 69 + offset);
    ctx.bezierCurveTo(750, 28 + offset, 827, 125 + offset, 987, 73 + offset);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(40, 390 + offset);
    ctx.bezierCurveTo(150, 344 + offset, 235, 448 + offset, 350, 398 + offset);
    ctx.bezierCurveTo(425, 366 + offset, 485, 429 + offset, 540, 414 + offset);
    ctx.stroke();
  }

  ctx.restore();
}

function drawCompassRose(x, y, radius) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "rgba(198, 226, 211, 0.58)";
  ctx.fillStyle = "rgba(198, 226, 211, 0.7)";
  ctx.lineWidth = 1.2;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.arc(0, 0, radius - 7, 0, Math.PI * 2);
  ctx.stroke();

  for (let point = 0; point < 16; point++) {
    const angle = (Math.PI * 2 * point) / 16 - Math.PI / 2;
    const outer = point % 2 === 0 ? radius - 8 : radius - 20;
    const inner = point % 2 === 0 ? 13 : 9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = "bold 12px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("N", 0, -radius - 7);
  ctx.fillText("S", 0, radius + 16);
  ctx.fillText("W", -radius - 12, 4);
  ctx.fillText("E", radius + 12, 4);
  ctx.restore();
}

function drawMapLabels() {
  ctx.fillStyle = "#c1ddd1";
  ctx.font = "bold 14px Georgia, serif";
  ctx.fillText("LEVEL 1 - CALM NAVIGATION", 270, 39);
  ctx.font = "11px Georgia, serif";
  ctx.fillStyle = "rgba(208, 231, 219, 0.8)";
  ctx.fillText("CARTOGRAPHER'S SEA CHART  /  ROUTE 01", 270, 59);
  ctx.fillText("NORTH PASSAGE", 772, 104);
  ctx.fillText("CALM WATERS", 789, 486);
  ctx.fillText("DEPTH 24 m", 59, 490);

  ctx.save();
  ctx.strokeStyle = "rgba(196, 223, 210, 0.55)";
  ctx.setLineDash([4, 7]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(240, 158);
  ctx.bezierCurveTo(310, 176, 338, 128, 397, 156);
  ctx.bezierCurveTo(452, 185, 494, 126, 548, 153);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#f4c76b";
  ctx.beginPath();
  ctx.arc(240, 158, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawConveyor() {
  fillRoundedRect(35, 213, 930, 134, 18, "#102e3b");
  fillRoundedRect(45, 226, 910, 108, 13, "#285866");

  ctx.fillStyle = "rgba(179, 215, 202, 0.28)";
  ctx.fillRect(53, 235, 894, 3);
  ctx.fillRect(53, 322, 894, 3);

  for (let x = 55 - beltOffset; x < 950; x += 46) {
    fillRoundedRect(x, 241, 7, 75, 3, "#8ab5ae");
  }

  ctx.fillStyle = "#f2c76d";
  ctx.fillRect(DESTINATION_X, 218, 5, 125);
  ctx.fillStyle = "#d9ece2";
  ctx.font = "bold 11px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("ARRIVAL", DESTINATION_X + 2, 204);
  ctx.textAlign = "left";

  ctx.fillStyle = "#d2e8df";
  ctx.font = "bold 11px Segoe UI, sans-serif";
  ctx.fillText("CARGO CONVEYOR", 58, 366);
  ctx.fillText("RHEOSTAT-GUIDED ROUTE", 746, 366);

  ctx.strokeStyle = "rgba(151, 208, 198, 0.45)";
  ctx.setLineDash([5, 8]);
  ctx.beginPath();
  ctx.moveTo(56, 382);
  ctx.lineTo(944, 382);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let marker = 0; marker <= 8; marker++) {
    const markerX = 56 + marker * 111;
    ctx.beginPath();
    ctx.moveTo(markerX, 378);
    ctx.lineTo(markerX, 387);
    ctx.stroke();
  }
}

function drawCargo(item) {
  const half = CARGO_SIZE / 2;
  ctx.save();
  ctx.translate(item.x, item.y);

  ctx.fillStyle = "rgba(4, 20, 28, 0.45)";
  fillRoundedRect(-half + 3, half - 2, CARGO_SIZE, 8, 3, ctx.fillStyle);
  fillRoundedRect(-half, -half, CARGO_SIZE, CARGO_SIZE, 5, item.color);

  ctx.strokeStyle = "#f7e6bb";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-half + 5, -half + 5, CARGO_SIZE - 10, CARGO_SIZE - 10);
  ctx.beginPath();
  ctx.moveTo(-half + 5, 0);
  ctx.lineTo(half - 5, 0);
  ctx.moveTo(0, -half + 5);
  ctx.lineTo(0, half - 5);
  ctx.stroke();

  ctx.fillStyle = "#173845";
  ctx.font = "bold 10px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(item.id), 0, 0);
  ctx.restore();
}

function draw() {
  drawChartBackground();
  cargo.forEach(drawCargo);

  ctx.fillStyle = "#cde7df";
  ctx.font = "12px Segoe UI, sans-serif";
  ctx.fillText(`AMBIENT ${temperature.toFixed(1)}°C`, 32, 464);
  ctx.fillText(`RESISTANCE ${Math.round(resistance)}%`, 32, 487);
  ctx.textAlign = "right";
  ctx.fillText(`${delivered}/${TOTAL_CARGO} DELIVERED`, 968, 487);
  ctx.textAlign = "left";

  if (paused) drawPauseOverlay();
}

function fillRoundedRect(x, y, width, height, radius, color) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

slider.addEventListener("input", event => {
  setResistance(event.target.value);
});

$("startBtn").addEventListener("click", startGame);
$("restartBtn").addEventListener("click", restartLevel);
$("pauseBtn").addEventListener("click", togglePause);

document.addEventListener("compass-rheostat-leave-level1", () => {
  if (frameHandle !== null) {
    cancelAnimationFrame(frameHandle);
    frameHandle = null;
  }
  running = false;
  paused = false;
  $("pauseBtn").disabled = true;
  $("pauseBtn").textContent = "Pause";
});

document.addEventListener("compass-rheostat-enter-level1", () => {
  if (!ended && $("overlay").classList.contains("hidden")) {
    startGame();
  }
});

document.addEventListener("keydown", event => {
  if ($("level1Screen").hidden) return;

  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    const adjustment = event.key === "ArrowLeft" ? -3 : 3;
    setResistance(resistance + adjustment);
  }

  if (event.code === "Space" && running && !event.repeat) {
    event.preventDefault();
    togglePause();
  }
});

resetGame();
