(() => {
  const $ = id => document.getElementById(id);
  const canvas = $("l2Canvas");
  const ctx = canvas.getContext("2d");
  const laneCards = Array.from(document.querySelectorAll(".l2-control"));

  const TOTAL_CARGO = 15;
  const CARGO_PER_LANE = 5;
  const BOX_WIDTH = 40;
  const BOX_HEIGHT = 34;
  const ROUTE_END = 940;
  const LANE_Y = [210, 365, 520];
  const LANE_NAMES = ["North", "Mid", "South"];
  const DRIFT_PATTERNS = [
    [-2.4, 2.2, -2, 2.8, -2.2],
    [2.4, -2.2, 2.8, -2.5, 2],
    [-2, 2.7, -2.6, 2, -2.2]
  ];
  const CARGO_COLORS = ["#5bd5c2", "#f0c46b", "#9cadf0"];

  let running = false;
  let paused = false;
  let ended = false;
  let level2Unlocked = false;
  let resumeLevel2OnEnter = false;
  let frameHandle = null;
  let score = 0;
  let delivered = 0;
  let elapsed = 0;
  let lastTime = 0;
  let temperature = 22;
  let cargo = [];
  let created = [0, 0, 0];
  let spawnTimers = [0.85, 1.25, 1.65];
  let resistance = [35, 50, 65];
  let activeLane = 0;
  let beltOffsets = [0, 0, 0];

  function laneSpeed(lane) {
    const temperatureFactor = 1 + (temperature - 22) * 0.012;
    return (62 + (100 - resistance[lane]) * 0.82) * temperatureFactor;
  }

  function stormCenter(lane) {
    return 220 + (Math.sin(elapsed * 0.24 + lane * 2.1) + 1) * 300;
  }

  function updateControlReadouts() {
    for (let lane = 0; lane < LANE_Y.length; lane++) {
      $(`l2Resistance${lane}`).value = String(resistance[lane]);
      $(`l2ResistanceValue${lane}`).textContent = `${Math.round(resistance[lane])}%`;
      $(`l2Needle${lane}`).style.transform =
        `rotate(${(resistance[lane] / 100) * 300 - 150}deg)`;
      $(`l2Speed${lane}`).textContent = `${Math.round(laneSpeed(lane))} px/s`;
      laneCards[lane].classList.toggle("is-active", lane === activeLane);
    }

    $("l2ActiveLane").textContent =
      `Active rheostat: Lane ${activeLane + 1} · ${LANE_NAMES[activeLane]}`;
  }

  function updateHud() {
    const phase =
      temperature > 25.2 ? "EXPANDING" :
      temperature < 20.8 ? "CONTRACTING" :
      "STABLE";
    const temperatureWarning = temperature > 26.5 || temperature < 17.5;

    $("l2Score").textContent = String(score);
    $("l2Delivered").textContent = `${delivered} / ${TOTAL_CARGO}`;
    $("l2Remaining").textContent = String(TOTAL_CARGO - delivered);
    $("l2Temperature").textContent = `${temperature.toFixed(1)}°C`;
    $("l2Phase").textContent = phase;
    $("l2Temperature").classList.toggle("temp-warning", temperatureWarning);
    $("l2Phase").classList.toggle("temp-warning", temperatureWarning);
    $("l2Progress").value = delivered;
    $("l2ProgressLabel").textContent = `${delivered} / ${TOTAL_CARGO} delivered`;
    updateControlReadouts();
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
    temperature = 22;
    cargo = [];
    created = [0, 0, 0];
    spawnTimers = [0.85, 1.25, 1.65];
    resistance = [35, 50, 65];
    activeLane = 0;
    beltOffsets = [0, 0, 0];
    resumeLevel2OnEnter = false;

    $("l2OverlayTitle").textContent = "Declination Storm";
    $("l2OverlayText").textContent =
      "Guide 15 cargo boxes through three storm-shifted conveyor lanes. Tune each rheostat independently.";
    $("l2StartBtn").textContent = "Start Level 2";
    $("l2Overlay").classList.remove("hidden");
    $("l2PauseBtn").disabled = true;
    $("l2PauseBtn").textContent = "Pause";
    $("l2Warning").hidden = true;
    for (let lane = 0; lane < LANE_Y.length; lane++) {
      laneCards[lane].classList.remove("is-warning");
    }

    updateHud();
    $("l2StormStatus").textContent = "TRACKING";
    draw();
  }

  function startGame() {
    if (running && !paused) return;
    if (ended) resetGame();

    running = true;
    paused = false;
    $("l2Overlay").classList.add("hidden");
    $("l2PauseBtn").disabled = false;
    $("l2PauseBtn").textContent = "Pause";
    lastTime = performance.now();
    scheduleFrame();
  }

  function scheduleFrame() {
    if (frameHandle === null) {
      frameHandle = requestAnimationFrame(loop);
    }
  }

  function spawnCargo(lane) {
    if (created[lane] >= CARGO_PER_LANE) return;

    const id = created[lane] + 1;
    cargo.push({
      id,
      lane,
      x: -24,
      y: LANE_Y[lane],
      drift: DRIFT_PATTERNS[lane][id - 1],
      color: CARGO_COLORS[lane]
    });
    created[lane]++;
  }

  function loop(now) {
    frameHandle = null;
    if (!running || paused || ended) return;

    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    update(dt);
    draw();

    if (running && !paused && !ended) scheduleFrame();
  }

  function update(dt) {
    elapsed += dt;
    temperature = 22 + Math.sin(elapsed * 0.55) * 6;

    const difficulty = delivered / TOTAL_CARGO;
    const spawnInterval = 2.2 - difficulty * 0.65;

    for (let lane = 0; lane < LANE_Y.length; lane++) {
      beltOffsets[lane] = (beltOffsets[lane] + laneSpeed(lane) * dt) % 46;
      spawnTimers[lane] += dt;
      if (spawnTimers[lane] >= spawnInterval && created[lane] < CARGO_PER_LANE) {
        spawnTimers[lane] -= spawnInterval;
        spawnCargo(lane);
      }
    }

    cargo.forEach(item => {
      const frontGap = Math.abs(item.x - stormCenter(item.lane));
      const stormPenalty = 22 + difficulty * 12;
      const inStorm = frontGap < 82;
      const thermalDrift = (temperature - 22) * (item.id % 2 ? 0.06 : -0.06);
      const speed = laneSpeed(item.lane) - (inStorm ? stormPenalty : 0);
      item.x += Math.max(26, speed) * dt + (item.drift + thermalDrift) * dt;
    });

    let deliveredThisFrame = 0;
    cargo = cargo.filter(item => {
      if (item.x - BOX_WIDTH / 2 >= ROUTE_END) {
        delivered++;
        deliveredThisFrame++;
        return false;
      }
      return true;
    });
    score += deliveredThisFrame * 150;

    const warning = findWarning();
    $("l2Warning").hidden = !warning.active;
    for (let lane = 0; lane < LANE_Y.length; lane++) {
      laneCards[lane].classList.toggle("is-warning", warning.active && warning.lane === lane);
    }
    if (warning.active) {
      $("l2Warning").textContent = warning.cargo
        ? `LANE ${warning.lane + 1} CARGO BUNCHING — adjust Node ${String.fromCharCode(65 + warning.lane)}.`
        : `STORM FRONT APPROACHING LANE ${warning.lane + 1} — tune Node ${String.fromCharCode(65 + warning.lane)}.`;
    }
    $("l2StormStatus").textContent = warning.insideStorm
      ? `IN LANE ${warning.statusLane + 1}`
      : warning.active
        ? `APPROACH LANE ${warning.lane + 1}`
        : "MOVING FRONTS";

    updateHud();

    if (hasCollision()) {
      finishGame(false);
      return;
    }

    if (delivered === TOTAL_CARGO) finishGame(true);
  }

  function findWarning() {
    let closest = Infinity;
    let closestLane = 0;
    let inStorm = false;
    let stormLane = 0;
    let cargoRisk = false;
    let cargoRiskLane = 0;

    for (let lane = 0; lane < LANE_Y.length; lane++) {
      const laneCargo = cargo
        .filter(item => item.lane === lane)
        .sort((a, b) => a.x - b.x);

      for (let index = 0; index < laneCargo.length - 1; index++) {
        if (laneCargo[index + 1].x - laneCargo[index].x < 108) {
          cargoRisk = true;
          cargoRiskLane = lane;
        }
      }

      const center = stormCenter(lane);
      for (const item of laneCargo) {
        const distance = Math.abs(item.x - center);
        if (distance < closest && !cargoRisk) {
          closest = distance;
          closestLane = lane;
        }
        if (distance < 82) {
          inStorm = true;
          stormLane = lane;
        }
      }
    }

    return {
      active: cargoRisk || closest < 185,
      lane: cargoRisk ? cargoRiskLane : closestLane,
      cargo: cargoRisk,
      insideStorm: inStorm,
      statusLane: inStorm ? stormLane : cargoRisk ? cargoRiskLane : closestLane
    };
  }

  function hasCollision() {
    for (let first = 0; first < cargo.length; first++) {
      for (let second = first + 1; second < cargo.length; second++) {
        if (spritesOverlap(cargo[first], cargo[second])) return true;
      }
    }
    return false;
  }

  function spritesOverlap(first, second) {
    return (
      first.x - BOX_WIDTH / 2 < second.x + BOX_WIDTH / 2 &&
      first.x + BOX_WIDTH / 2 > second.x - BOX_WIDTH / 2 &&
      first.y - BOX_HEIGHT / 2 < second.y + BOX_HEIGHT / 2 &&
      first.y + BOX_HEIGHT / 2 > second.y - BOX_HEIGHT / 2
    );
  }

  function finishGame(won) {
    running = false;
    ended = true;
    if (frameHandle !== null) {
      cancelAnimationFrame(frameHandle);
      frameHandle = null;
    }
    $("l2PauseBtn").disabled = true;
    $("l2Warning").hidden = true;
    $("l2OverlayTitle").textContent = won ? "Level Complete!" : "Game Over";

    if (won) {
      const performanceNote = elapsed < 32
        ? "Stormmaster rating — a fast, clean manifest."
        : elapsed < 48
          ? "Navigator rating — all cargo charted safely."
          : "Safe passage — every manifest reached harbor.";
      $("l2OverlayText").textContent =
        `${performanceNote} Final score: ${score}. Route time: ${elapsed.toFixed(1)} seconds.`;
      $("l2StartBtn").textContent = "Play Level 2 Again";
    } else {
      $("l2OverlayText").textContent =
        `Cargo collision in Lane ${findWarning().lane + 1}. Adjust that lane's resistance and try again. Score: ${score}.`;
      $("l2StartBtn").textContent = "Try Level 2 Again";
    }

    $("l2Overlay").classList.remove("hidden");
  }

  function setResistance(lane, value) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return;
    resistance[lane] = Math.max(0, Math.min(100, numericValue));
    activeLane = lane;
    updateControlReadouts();
  }

  function togglePause() {
    if (!running || ended) return;

    paused = !paused;
    $("l2PauseBtn").textContent = paused ? "Resume" : "Pause";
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

  function draw() {
    drawStormChart();
    for (const item of cargo) drawCargo(item);
    drawReadouts();
    if (paused) drawPauseOverlay();
  }

  function drawStormChart() {
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#102e43");
    gradient.addColorStop(0.52, "#0b2436");
    gradient.addColorStop(1, "#071722");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawOceanWaves();
    drawChartGrid();

    for (let lane = 0; lane < LANE_Y.length; lane++) {
      drawLane(lane);
    }
    drawStorms();

    ctx.fillStyle = "#d5e9e5";
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText("LEVEL 2 – DECLINATION STORM", 32, 34);
    ctx.font = "11px Georgia, serif";
    ctx.fillStyle = "rgba(205, 225, 222, 0.75)";
    ctx.fillText("NORTH ATLANTIC CHART  /  STORM ROUTE 02", 32, 53);
    ctx.fillText("BAROMETER FALLING", 805, 53);
  }

  function drawOceanWaves() {
    ctx.save();
    for (let row = 0; row < 5; row++) {
      ctx.strokeStyle = `rgba(77, 170, 179, ${0.1 + row * 0.025})`;
      ctx.lineWidth = 1 + row * 0.15;
      ctx.beginPath();
      for (let x = 0; x <= canvas.width; x += 16) {
        const y = 81 + row * 17 +
          Math.sin(x * 0.018 + elapsed * (0.7 + row * 0.08)) * 6 +
          Math.sin(x * 0.008 - elapsed * 0.4) * 4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawChartGrid() {
    ctx.save();
    ctx.strokeStyle = "rgba(133, 179, 187, 0.1)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 50) {
      ctx.beginPath();
      ctx.moveTo(x, 58);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 70; y <= canvas.height; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(161, 197, 197, 0.25)";
    for (let ring = 0; ring < 3; ring++) {
      ctx.beginPath();
      ctx.arc(900, 108, 26 + ring * 18, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStorms() {
    for (let lane = 0; lane < LANE_Y.length; lane++) {
      const center = stormCenter(lane);
      const y = LANE_Y[lane];
      const flash = (elapsed * 1.1 + lane * 0.82) % 4 < 0.1;

      ctx.fillStyle = "rgba(91, 109, 123, 0.13)";
      ctx.fillRect(center - 84, y - 34, 168, 68);
      ctx.strokeStyle = "rgba(178, 197, 199, 0.27)";
      ctx.setLineDash([5, 7]);
      ctx.strokeRect(center - 84, y - 34, 168, 68);
      ctx.setLineDash([]);

      drawCloud(center, y - 49, lane);
      if (flash) drawLightning(center + 4, y - 57, y - 10);
    }
  }

  function drawCloud(x, y, lane) {
    ctx.save();
    ctx.fillStyle = lane === activeLane
      ? "rgba(121, 145, 158, 0.92)"
      : "rgba(92, 111, 124, 0.86)";
    ctx.beginPath();
    ctx.ellipse(x - 24, y + 4, 26, 13, 0, 0, Math.PI * 2);
    ctx.ellipse(x, y - 4, 31, 19, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 25, y + 5, 25, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(47, 63, 77, 0.75)";
    ctx.fillRect(x - 34, y + 5, 68, 8);
    ctx.restore();
  }

  function drawLightning(x, top, bottom) {
    ctx.save();
    ctx.shadowColor = "#b8fbf2";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = "#d8fff7";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x - 9, top + 16);
    ctx.lineTo(x + 3, top + 18);
    ctx.lineTo(x - 5, bottom);
    ctx.stroke();
    ctx.restore();
  }

  function drawLane(lane) {
    const y = LANE_Y[lane];
    const colors = ["#28645f", "#5a4d34", "#3e4c72"];
    fillRoundedRect(38, y - 34, 922, 68, 12, "#0a1924");
    fillRoundedRect(45, y - 27, 908, 54, 9, colors[lane]);

    ctx.fillStyle = "rgba(198, 219, 211, 0.26)";
    ctx.fillRect(49, y - 24, 895, 2);
    ctx.fillRect(49, y + 22, 895, 2);
    for (let x = 54 - beltOffsets[lane]; x < 948; x += 46) {
      fillRoundedRect(x, y - 19, 7, 38, 3, "#9ab8b4");
    }

    ctx.fillStyle = CARGO_COLORS[lane];
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.fillText(`LANE ${lane + 1}`, 50, y - 40);
    ctx.fillStyle = "#e8d08f";
    ctx.fillRect(932, y - 31, 4, 62);
    ctx.fillStyle = "#dce9e3";
    ctx.textAlign = "right";
    ctx.fillText("DOCK", 971, y + 4);
    ctx.textAlign = "left";
  }

  function drawCargo(item) {
    const halfWidth = BOX_WIDTH / 2;
    const halfHeight = BOX_HEIGHT / 2;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.fillStyle = "rgba(2, 12, 19, 0.5)";
    fillRoundedRect(-halfWidth + 3, halfHeight - 1, BOX_WIDTH, 7, 3, ctx.fillStyle);
    fillRoundedRect(-halfWidth, -halfHeight, BOX_WIDTH, BOX_HEIGHT, 5, item.color);
    ctx.strokeStyle = "#f4ead0";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-halfWidth + 5, -halfHeight + 5, BOX_WIDTH - 10, BOX_HEIGHT - 10);
    ctx.beginPath();
    ctx.moveTo(-halfWidth + 5, 0);
    ctx.lineTo(halfWidth - 5, 0);
    ctx.moveTo(0, -halfHeight + 5);
    ctx.lineTo(0, halfHeight - 5);
    ctx.stroke();
    ctx.fillStyle = "#132b37";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`${item.lane + 1}-${item.id}`, 0, 0);
    ctx.restore();
  }

  function drawReadouts() {
    ctx.fillStyle = "#ccdfdc";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(`AMBIENT ${temperature.toFixed(1)}°C`, 32, 574);
    for (let lane = 0; lane < LANE_Y.length; lane++) {
      ctx.fillStyle = CARGO_COLORS[lane];
      ctx.fillText(
        `NODE ${String.fromCharCode(65 + lane)} ${Math.round(resistance[lane])}%  ·  ${Math.round(laneSpeed(lane))} px/s`,
        210 + lane * 245,
        574
      );
    }
  }

  function drawPauseOverlay() {
    ctx.fillStyle = "rgba(4, 14, 24, 0.76)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#eff8f3";
    ctx.font = "bold 36px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2);
    ctx.font = "15px Segoe UI, sans-serif";
    ctx.fillText("Press Resume or Space to continue", canvas.width / 2, canvas.height / 2 + 30);
    ctx.textAlign = "left";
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

  function leaveLevel2() {
    if (running || paused) resumeLevel2OnEnter = !ended;
    running = false;
    paused = false;
    if (frameHandle !== null) {
      cancelAnimationFrame(frameHandle);
      frameHandle = null;
    }
    $("l2PauseBtn").disabled = true;
    $("l2PauseBtn").textContent = "Pause";
  }

  function showSelection() {
    document.dispatchEvent(new Event("compass-rheostat-leave-level1"));
    leaveLevel2();
    $("level1Screen").hidden = true;
    $("level2Screen").hidden = true;
    $("levelSelection").hidden = false;
  }

  $("selectLevel1").addEventListener("click", () => {
    document.dispatchEvent(new Event("compass-rheostat-leave-level2"));
    $("levelSelection").hidden = true;
    $("level2Screen").hidden = true;
    $("level1Screen").hidden = false;
    document.dispatchEvent(new Event("compass-rheostat-enter-level1"));
  });

  $("selectLevel2").addEventListener("click", () => {
    if (!level2Unlocked) return;
    document.dispatchEvent(new Event("compass-rheostat-leave-level1"));
    $("levelSelection").hidden = true;
    $("level1Screen").hidden = true;
    $("level2Screen").hidden = false;
    if (resumeLevel2OnEnter && !ended) {
      resumeLevel2OnEnter = false;
      startGame();
    }
  });

  $("backToSelection").addEventListener("click", showSelection);
  $("l2BackBtn").addEventListener("click", showSelection);

  document.addEventListener("compass-rheostat-level1-complete", () => {
    level2Unlocked = true;
    $("selectLevel2").disabled = false;
    $("selectLevel2").textContent = "Play Level 2";
    $("level2Card").classList.remove("level-card-locked");
    $("level2LockMessage").textContent =
      "Unlocked. Manage three independent lanes through shifting storm fronts.";
  });

  $("l2StartBtn").addEventListener("click", startGame);
  $("l2RestartBtn").addEventListener("click", () => {
    resetGame();
    startGame();
  });
  $("l2PauseBtn").addEventListener("click", togglePause);

  for (let lane = 0; lane < LANE_Y.length; lane++) {
    $(`l2Resistance${lane}`).addEventListener("input", event => {
      setResistance(lane, event.target.value);
    });
  }

  document.addEventListener("compass-rheostat-leave-level2", leaveLevel2);
  document.addEventListener("keydown", event => {
    if ($("level2Screen").hidden) return;

    if (event.key === "1" || event.key === "2" || event.key === "3") {
      activeLane = Number(event.key) - 1;
      updateControlReadouts();
    }

    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const change = event.key === "ArrowLeft" ? -3 : 3;
      setResistance(activeLane, resistance[activeLane] + change);
    }

    if (event.code === "Space" && running && !event.repeat) {
      event.preventDefault();
      togglePause();
    }
  });

  resetGame();
})();
