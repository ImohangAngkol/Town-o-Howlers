// Coordinates are measured on Abby's original painting, at 1900 × 1080.
// Keep the effects layer in the same frame as the art on every screen size.
const canvas = document.getElementById("fire");
const ctx = canvas.getContext("2d");
const motion = document.getElementById("motion");
const watcher = document.getElementById("watcher");
const fullscreen = document.getElementById("fullscreen");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const torches = [
  { x: 822, y: 501, size: 0.35, lean: 0.15, phase: 1, sparks: 9 },
  { x: 1250, y: 310, size: 0.33, lean: -0.18, phase: 4, sparks: 8 },
  { x: 1118, y: 720, size: 1, lean: -0.33, phase: 0, sparks: 24 },
];

function bloom(x, y, radius, color, strength) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, `rgba(${color},${strength})`);
  glow.addColorStop(.35, `rgba(${color},${strength * .48})`);
  glow.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

// Stack short angular strokes. Lateral wind reaches the flame tips later than the base.
function tongue(t, x, lean, height, width, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const profile = [.62, 1, .88, .56, .43, .22, 0];
  for (let i = 0; i <= 12; i++) {
    const k = i <= 6 ? i : 12 - i;
    const u = k / 6;
    const gust = Math.sin(t * 7 - 5 * u) * .09 + Math.sin(t * 11 - 6 * u) * .04;
    const center = x + height * u * (lean + gust);
    const radius = profile[k] * width * (1 + .15 * Math.sin(9 * t - k + i));
    ctx.lineTo(center + (i <= 6 ? -radius : radius), -u * height);
  }
  ctx.closePath();
  ctx.fill();
}

function lightTorch({ x, y, size, lean, phase, sparks }, time) {
  const t = time + phase;
  const pulse = Math.sin(6 * t) * .55 + Math.sin(11.7 * t) * .25 + Math.cos(17 * t) * .2;
  const gust = lean + Math.sin(2 * t) * .09;
  const h = 181 + pulse * 25 + Math.sin(t * 3) * 10;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);

  bloom(lean * 80, -80, 320 + pulse * 32, "255,105,24", .22 + .065 * pulse);
  bloom(lean * 68, -55, 160, "255,155,38", .38 + .1 * pulse);
  tongue(t, -8, gust, h, 48, "#ff891b85");
  tongue(t + 2, -31, gust - .17, 104 + 24 * Math.sin(8 * t), 23, "#ffa129ad");
  tongue(t + .6, 13, gust + .12, 116 + 25 * Math.sin(7 * t), 24, "#ffad31c9");
  tongue(t + .1, -7, gust, h * .8, 40, "#ffc23fed");
  tongue(t + 1.1, -9, gust + .04, h * .54, 30, "#ffdf65ef");
  tongue(t, 3, gust - .12, h * .31, 22, "#fff2a0f5");

  // Lighter embers drift farther downwind and cool as they rise.
  for (let i = 0; i < sparks; i++) {
    const seed = i * 71.31 + phase;
    const life = (time * (.21 + .095 * (1 + Math.sin(seed))) + i * .618) % 1;
    const speed = 230 + 100 * Math.sin(seed * 4);
    const up = 57 + speed * (1.7 * life - .7 * life * life);
    const drift = Math.sin(t * 2.4 + seed) * 16 + Math.sin(seed) * (28 + life * 86);
    const sx = drift + lean * up + 31 * Math.sin(life * 4 + seed);
    const brightness = Math.sin(Math.PI * life) * (.7 + .25 * Math.sin(t * 6 + seed));
    const r = 1.4 + .9 * Math.cos(seed * 9);
    ctx.globalAlpha = brightness;
    bloom(sx, -up, 10, "253,99,15", .58);
    ctx.fillStyle = life < .4 ? "#fff2ac" : "#ffab40";
    ctx.fillRect(sx, -up, r * 1.55, r * (3.8 - life * 2));
  }
  ctx.restore();
  return pulse;
}

// A short glance and a blink in the dark upstairs doorway.
function eyes(time) {
  const t = (time + 1.1) % 14;
  if (t > 4.7) return;
  const blink = Math.min(1, 8 * Math.abs(t - 2.55));
  const strength = Math.max(0, Math.min(1, t * 2, (4.7 - t) * 1.7)) * blink;
  ctx.save();
  ctx.translate(1344 + 3 * Math.tanh((t - 3) * 4), 350);
  ctx.globalAlpha = strength * .93;
  for (const direction of [-1, 1]) {
    ctx.save();
    ctx.scale(direction, Math.max(.04, blink));
    bloom(16, 0, 20, "255,85,15", .55);
    ctx.fillStyle = "#ffb545";
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(26, -6);
    ctx.quadraticCurveTo(20, 10, 6, 0);
    ctx.fill();
    ctx.fillStyle = "#42170c";
    ctx.fillRect(15, -3, 2, 6);
    ctx.restore();
  }
  ctx.restore();
}

function draw(time, moving) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const torch of torches) {
    const pulse = lightTorch(torch, time);
    if (torch.size === 1) {
      // Cast the near fire's light across the wood and the path.
      bloom(1240, 610, 340, "255,138,50", .105 + pulse * .055);
      bloom(1080, 840, 240, "255,111,26", .074 + pulse * .045);
    }
  }
  if (moving && watcher.checked) eyes(time);
}

let frame;
let elapsed = 0;
let last = 0;
function animate(now) {
  if (now - last >= 30) {
    elapsed += Math.min(65, now - last) / 1000;
    last = now;
    draw(elapsed, true);
  }
  frame = requestAnimationFrame(animate);
}
function refresh() {
  cancelAnimationFrame(frame);
  const moving = motion.checked;
  document.body.classList.toggle("still", !moving);
  watcher.disabled = !moving;
  if (document.hidden) return;
  if (moving) frame = requestAnimationFrame(animate);
  else draw(0, false);
}

function preference(name, fallback) {
  try {
    const saved = localStorage.getItem(name);
    return saved === null ? fallback : saved === "true";
  } catch { return fallback; }
}
motion.checked = preference("howlers-motion", !reduced.matches);
watcher.checked = preference("howlers-watcher", true);
for (const control of [motion, watcher]) {
  control.onchange = () => {
    try { localStorage.setItem("howlers-" + control.id, String(control.checked)); }
    catch { /* The controls still work with storage blocked. */ }
    refresh();
  };
}
reduced.onchange = () => { motion.checked = !reduced.matches; refresh(); };
document.addEventListener("visibilitychange", refresh);
document.getElementById("fullscreenRow").hidden = !document.fullscreenEnabled;
document.onfullscreenchange = () => { fullscreen.checked = Boolean(document.fullscreenElement); };
fullscreen.onchange = async () => {
  try {
    if (fullscreen.checked) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    fullscreen.checked = Boolean(document.fullscreenElement);
    document.getElementById("error").textContent = "Full screen is unavailable in this browser.";
  }
};
refresh();
