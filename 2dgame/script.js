"use strict";

const canvas = document.querySelector("#game");
const context = canvas.getContext("2d");

const state = {
  width: 0,
  height: 0,
  pixelRatio: 1,
  resistance: 50,
  targetAngle: randomTarget(),
  score: 0,
  message: "Adjust the rheostat to match the target bearing.",
  messageGood: false,
  dragging: false,
  slider: null,
  lockButton: null,
};

const COLORS = {
  ink: "#e8f0ed",
  muted: "#91a5a6",
  dim: "#536c70",
  teal: "#58d6c3",
  gold: "#f0bf68",
  red: "#f2786c",
  panel: "rgba(12, 30, 39, 0.88)",
  line: "rgba(137, 176, 173, 0.2)",
};

function randomTarget() {
  return Math.round(-140 + Math.random() * 280);
}

function needleAngle() {
  return -140 + (state.resistance / 100) * 280;
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  state.width = bounds.width;
  state.height = bounds.height;
  state.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(state.width * state.pixelRatio);
  canvas.height = Math.round(state.height * state.pixelRatio);
  context.setTransform(state.pixelRatio, 0, 0, state.pixelRatio, 0, 0);
  draw();
}

function roundedRect(x, y, width, height, radius, fill, stroke) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.stroke();
  }
}

function drawText(text, x, y, size, color, options = {}) {
  context.fillStyle = color;
  context.font = `${options.weight || 400} ${size}px "Segoe UI", Arial, sans-serif`;
  context.textAlign = options.align || "left";
  context.textBaseline = options.baseline || "middle";
  context.fillText(text, x, y);
}

function drawBackground() {
  const { width, height } = state;
  context.clearRect(0, 0, width, height);

  context.strokeStyle = "rgba(128, 172, 170, 0.055)";
  context.lineWidth = 1;
  const spacing = Math.max(26, Math.min(42, width / 24));
  for (let x = 0; x < width; x += spacing) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y < height; y += spacing) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  const glow = context.createRadialGradient(width / 2, height * 0.44, 8, width / 2, height * 0.44, Math.min(width, height) * 0.62);
  glow.addColorStop(0, "rgba(38, 95, 88, 0.19)");
  glow.addColorStop(1, "rgba(7, 19, 28, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, width, height);
}

function drawHeader() {
  const { width } = state;
  const pad = Math.max(22, Math.min(54, width * 0.07));

  context.fillStyle = COLORS.teal;
  context.fillRect(pad, 29, 3, 40);
  drawText("FIELD LAB  /  0866", pad + 16, 32, 10, COLORS.teal, { weight: 700 });
  drawText("COMPASS RHEOSTAT", pad + 16, 53, 17, COLORS.ink, { weight: 650 });
  if (width >= 520) {
    drawText("ELECTROMAGNETIC CALIBRATION", width - pad, 42, 10, COLORS.muted, { align: "right", weight: 600 });
  }

  context.strokeStyle = COLORS.line;
  context.beginPath();
  context.moveTo(pad, 82);
  context.lineTo(width - pad, 82);
  context.stroke();
}

function drawCompass(cx, cy, radius) {
  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.38)";
  context.shadowBlur = 28;
  context.shadowOffsetY = 12;
  context.beginPath();
  context.arc(cx, cy, radius + 13, 0, Math.PI * 2);
  context.fillStyle = "#0c2028";
  context.fill();
  context.restore();

  context.beginPath();
  context.arc(cx, cy, radius + 12, 0, Math.PI * 2);
  context.strokeStyle = "rgba(114, 164, 160, 0.5)";
  context.lineWidth = 1;
  context.stroke();
  context.beginPath();
  context.arc(cx, cy, radius + 6, 0, Math.PI * 2);
  context.strokeStyle = "rgba(114, 164, 160, 0.17)";
  context.stroke();
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.fillStyle = "#10252d";
  context.fill();
  context.strokeStyle = "rgba(204, 225, 214, 0.12)";
  context.stroke();

  for (let index = 0; index < 36; index += 1) {
    const angle = (index * Math.PI) / 18;
    const major = index % 3 === 0;
    const inner = radius - (major ? 12 : 6);
    context.beginPath();
    context.moveTo(cx + Math.sin(angle) * inner, cy - Math.cos(angle) * inner);
    context.lineTo(cx + Math.sin(angle) * (radius - 2), cy - Math.cos(angle) * (radius - 2));
    context.strokeStyle = major ? "rgba(203, 222, 213, 0.62)" : "rgba(203, 222, 213, 0.24)";
    context.lineWidth = major ? 1.5 : 1;
    context.stroke();
  }

  const directions = [
    ["N", 0, COLORS.red],
    ["E", 90, COLORS.muted],
    ["S", 180, COLORS.muted],
    ["W", 270, COLORS.muted],
  ];
  directions.forEach(([label, degrees, color]) => {
    const angle = (degrees * Math.PI) / 180;
    drawText(label, cx + Math.sin(angle) * (radius - 27), cy - Math.cos(angle) * (radius - 27), Math.max(10, radius * 0.105), color, { align: "center", weight: 700 });
  });

  drawBearingMarker(cx, cy, radius - 19, state.targetAngle, COLORS.gold, 6);
  drawNeedle(cx, cy, radius - 24, needleAngle());

  context.beginPath();
  context.arc(cx, cy, 5, 0, Math.PI * 2);
  context.fillStyle = COLORS.ink;
  context.fill();
  context.beginPath();
  context.arc(cx, cy, 2.2, 0, Math.PI * 2);
  context.fillStyle = COLORS.teal;
  context.fill();
}

function drawBearingMarker(cx, cy, radius, degrees, color, markerSize) {
  const angle = (degrees * Math.PI) / 180;
  const tipX = cx + Math.sin(angle) * radius;
  const tipY = cy - Math.cos(angle) * radius;
  context.save();
  context.translate(tipX, tipY);
  context.rotate(angle);
  context.beginPath();
  context.moveTo(0, -markerSize);
  context.lineTo(markerSize * 0.72, markerSize * 0.65);
  context.lineTo(0, markerSize * 0.35);
  context.lineTo(-markerSize * 0.72, markerSize * 0.65);
  context.closePath();
  context.fillStyle = color;
  context.shadowColor = color;
  context.shadowBlur = 11;
  context.fill();
  context.restore();
}

function drawNeedle(cx, cy, radius, degrees) {
  const angle = (degrees * Math.PI) / 180;
  const tipX = cx + Math.sin(angle) * radius;
  const tipY = cy - Math.cos(angle) * radius;
  const tailX = cx - Math.sin(angle) * radius * 0.48;
  const tailY = cy + Math.cos(angle) * radius * 0.48;

  context.save();
  context.lineCap = "round";
  context.shadowColor = "rgba(0, 0, 0, 0.4)";
  context.shadowBlur = 8;
  context.shadowOffsetY = 3;
  context.beginPath();
  context.moveTo(tailX, tailY);
  context.lineTo(tipX, tipY);
  context.strokeStyle = COLORS.ink;
  context.lineWidth = Math.max(3, radius * 0.055);
  context.stroke();
  context.shadowColor = COLORS.red;
  context.shadowBlur = 13;
  context.beginPath();
  context.moveTo(cx, cy);
  context.lineTo(tipX, tipY);
  context.strokeStyle = COLORS.red;
  context.lineWidth = Math.max(3, radius * 0.055);
  context.stroke();
  context.restore();
}

function drawReadout(x, y, width, target, delta, compact) {
  const panelHeight = compact ? 54 : 72;
  roundedRect(x, y, width, panelHeight, 10, COLORS.panel, COLORS.line);
  const labelSize = compact ? 9 : 10;
  drawText("TARGET BEARING", x + 16, y + (compact ? 17 : 20), labelSize, COLORS.muted, { weight: 700 });
  drawText(`${formatBearing(target)}°`, x + 16, y + (compact ? 39 : 46), compact ? 16 : 20, COLORS.gold, { weight: 700 });
  context.strokeStyle = COLORS.line;
  context.beginPath();
  context.moveTo(x + width * 0.52, y + 13);
  context.lineTo(x + width * 0.52, y + panelHeight - 13);
  context.stroke();
  drawText("DEVIATION", x + width * 0.6, y + (compact ? 17 : 20), labelSize, COLORS.muted, { weight: 700 });
  drawText(`${Math.round(delta)}°`, x + width * 0.6, y + (compact ? 39 : 46), compact ? 16 : 20, delta <= 3 ? COLORS.teal : COLORS.ink, { weight: 700 });
}

function drawRheostat(x, y, width, compact) {
  const panelHeight = compact ? 96 : 126;
  roundedRect(x, y, width, panelHeight, 12, COLORS.panel, COLORS.line);
  drawText("RHEOSTAT", x + 18, y + (compact ? 18 : 23), 10, COLORS.muted, { weight: 700 });
  drawText("Resistance", x + 18, y + (compact ? 40 : 49), compact ? 13 : 16, COLORS.ink, { weight: 600 });
  drawText(`${Math.round(state.resistance)} Ω`, x + width - 18, y + (compact ? 31 : 34), compact ? 16 : 19, COLORS.teal, { align: "right", weight: 700 });

  const sliderLeft = x + 20;
  const sliderRight = x + width - 20;
  const sliderY = y + (compact ? 70 : 91);
  const knobX = sliderLeft + ((sliderRight - sliderLeft) * state.resistance) / 100;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(sliderLeft, sliderY);
  context.lineTo(sliderRight, sliderY);
  context.strokeStyle = "rgba(124, 156, 154, 0.28)";
  context.lineWidth = 6;
  context.stroke();
  context.beginPath();
  context.moveTo(sliderLeft, sliderY);
  context.lineTo(knobX, sliderY);
  context.strokeStyle = COLORS.teal;
  context.lineWidth = 6;
  context.stroke();
  [0, 25, 50, 75, 100].forEach((value) => {
    const tickX = sliderLeft + ((sliderRight - sliderLeft) * value) / 100;
    context.beginPath();
    context.arc(tickX, sliderY, 2, 0, Math.PI * 2);
    context.fillStyle = COLORS.ink;
    context.fill();
  });
  context.beginPath();
  context.arc(knobX, sliderY, 10, 0, Math.PI * 2);
  context.fillStyle = COLORS.teal;
  context.shadowColor = COLORS.teal;
  context.shadowBlur = 12;
  context.fill();
  context.shadowBlur = 0;

  state.slider = { left: sliderLeft, right: sliderRight, y: sliderY, top: y + (compact ? 51 : 55), bottom: y + panelHeight };
}

function drawLockButton(x, y, width, height, compact) {
  state.lockButton = { x, y, width, height };
  roundedRect(x, y, width, height, 10, COLORS.teal, null);
  drawText("LOCK HEADING", x + width / 2, y + height / 2 - (compact ? 1 : 3), compact ? 11 : 12, "#08201f", { align: "center", weight: 800 });
  if (!compact) {
    drawText("ENTER", x + width / 2, y + height / 2 + 14, 8, "rgba(8, 32, 31, 0.65)", { align: "center", weight: 700 });
  }
}

function draw() {
  const { width, height } = state;
  if (!width || !height) return;
  drawBackground();
  drawHeader();

  const compact = width < 600 || height < 650;
  const pad = Math.max(22, Math.min(54, width * 0.07));
  const centerX = width / 2;
  const dialRadius = Math.min(width * (compact ? 0.27 : 0.19), height * (compact ? 0.165 : 0.235), compact ? 126 : 168);
  const dialY = compact ? height * 0.34 : height * 0.39;
  const readoutWidth = Math.min(width - pad * 2, compact ? 390 : 410);
  const readoutHeight = compact ? 54 : 72;
  const readoutY = dialY + dialRadius + (compact ? 12 : 25);

  drawCompass(centerX, dialY, dialRadius);
  drawReadout(centerX - readoutWidth / 2, readoutY, readoutWidth, state.targetAngle, angularDifference(needleAngle(), state.targetAngle), compact);

  const controlWidth = Math.min(width - pad * 2, 520);
  const buttonWidth = compact ? 145 : 160;
  const buttonHeight = compact ? 38 : 52;
  const buttonY = height - (compact ? 58 : 76);
  const panelHeight = compact ? 96 : 126;
  const controlsY = buttonY - (compact ? 10 : 12) - panelHeight;
  const controlX = centerX - controlWidth / 2;
  drawRheostat(controlX, controlsY, controlWidth, compact);
  drawLockButton(centerX - buttonWidth / 2, buttonY, buttonWidth, buttonHeight, compact);

  const message = compact && !state.messageGood ? "Tune resistance to match the target." : state.message;
  const messageY = compact ? readoutY + readoutHeight + 7 : Math.min(readoutY + readoutHeight + 23, controlsY - 15);
  drawText(message, centerX, messageY, compact ? 9 : 12, state.messageGood ? COLORS.teal : COLORS.muted, { align: "center" });
  drawText(`CALIBRATIONS  ${String(state.score).padStart(2, "0")}`, width - pad, height - 23, 9, COLORS.muted, { align: "right", weight: 700 });
  drawText("←  →  ADJUST", pad, height - 23, 9, COLORS.muted, { weight: 700 });
}

function formatBearing(angle) {
  return angle < 0 ? `W ${Math.abs(angle)}` : `E ${angle}`;
}

function angularDifference(first, second) {
  return Math.abs(((first - second + 540) % 360) - 180);
}

function setResistance(value) {
  state.resistance = Math.max(0, Math.min(100, value));
  draw();
}

function lockHeading() {
  const deviation = angularDifference(needleAngle(), state.targetAngle);
  if (deviation <= 3) {
    state.score += 1;
    state.targetAngle = randomTarget();
    state.message = "Calibration locked. Find the next bearing.";
    state.messageGood = true;
  } else {
    state.message = `Not aligned yet — reduce the ${Math.round(deviation)}° deviation.`;
    state.messageGood = false;
  }
  draw();
}

function pointerPosition(event) {
  const bounds = canvas.getBoundingClientRect();
  return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
}

function updateSlider(event) {
  if (!state.slider) return;
  const { x } = pointerPosition(event);
  const percentage = ((x - state.slider.left) / (state.slider.right - state.slider.left)) * 100;
  setResistance(percentage);
}

canvas.addEventListener("pointerdown", (event) => {
  const point = pointerPosition(event);
  const slider = state.slider;
  const button = state.lockButton;
  if (button && point.x >= button.x && point.x <= button.x + button.width && point.y >= button.y && point.y <= button.y + button.height) {
    lockHeading();
    return;
  }
  if (slider && point.y >= slider.top && point.y <= slider.bottom && point.x >= slider.left - 10 && point.x <= slider.right + 10) {
    state.dragging = true;
    canvas.setPointerCapture(event.pointerId);
    updateSlider(event);
  }
});

canvas.addEventListener("pointermove", (event) => {
  if (state.dragging) updateSlider(event);
});

function stopDragging() {
  state.dragging = false;
}

canvas.addEventListener("pointerup", stopDragging);
canvas.addEventListener("pointercancel", stopDragging);
canvas.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
    event.preventDefault();
    setResistance(state.resistance - (event.shiftKey ? 5 : 1));
  } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
    event.preventDefault();
    setResistance(state.resistance + (event.shiftKey ? 5 : 1));
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    lockHeading();
  }
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
