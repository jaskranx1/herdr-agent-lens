// The floor: long dark planks, staggered joints, lit by the scene's one light (top left). Each
// plank face is lit from its own height field (a slight crown, soft grain along its length);
// seams, joints and the lit bevels are one ramp step each. Tiles both ways (240 x 192).
const { P, Art, ramp, lambert } = require("./lib.js");
const W = 240, H = 192, PLANK = 6, ROWS = H / PLANK;
// Mahogany, muted: the darks lean red-violet, the lights to gold. The seams are its darkest step.
const FLOOR_RAMP = ramp(6, { hue: 15, shift: 14, sat: 0.38, satDrop: 0.3, light: [0.115, 0.245] });
function layout(seed = 7) {
  const rnd = P.rng(seed), rows = [];
  const near = (a, b) => Math.min(Math.abs(a - b), W - Math.abs(a - b)) < 18;
  for (let r = 0; r < ROWS; r++) {
    let joints;
    for (let tries = 0; tries < 80; tries++) {
      joints = [];
      let x = Math.floor(rnd() * 90), last = x;
      const start = x;
      while (x - start < W) { joints.push(x % W); last = x; x += 70 + Math.floor(rnd() * 90); }
      if (joints.length > 1 && start + W - last < 36) joints.pop();   // the plank that wraps round: not a stub
      joints.sort((a, b) => a - b);
      const prev = rows[r - 1]?.joints ?? [], first = r === ROWS - 1 ? rows[0].joints : [];
      if (!joints.some((j) => prev.some((p) => near(j, p)) || first.some((p) => near(j, p)))) break;
    }
    rows.push({ joints, planks: joints.map((j, i) => ({ x0: j, len: ((joints[(i + 1) % joints.length] - j + W) % W) || W,
      tone: rnd(), seed: Math.floor(rnd() * 1e6), tilt: rnd() - 0.5 })) });
  }
  return rows;
}
function makeFloor({ seed = 7, cols = FLOOR_RAMP, toneSpread = 0.1, grain = 0.16, relief = 1, grainX = 0.03, grainY = 0.22, bevel = false } = {}) {
  const rows = layout(seed), n = cols.length;
  const plankAt = (x, y) => { const row = rows[Math.floor(y / PLANK)];
    for (const p of row.planks) { const dx = (x - p.x0 + W) % W; if (dx < p.len) return { p, dx }; } return { p: row.planks[0], dx: 0 }; };
  const b = new Art(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const yy = y % PLANK, { p, dx } = plankAt(x, y);
    if (yy === PLANK - 1 || dx === 0) { b.set(x, y, cols[0]); continue; }       // seam, joint
    const h = (d, v) => { d = Math.max(1, Math.min(p.len - 1, d)); v = Math.max(0, Math.min(PLANK - 2, v));
      const u = (v - 1.5) / 2.5; return -0.1 * u * u + (P.fbm((d + (p.seed % 97)) * grainX, v * grainY + (p.seed % 13) * 3.1, 3, p.seed % 1000) - 0.5) * grain + p.tilt * 0.02 * (d / p.len); };
    const nx = -(h(dx + 1, yy) - h(dx - 1, yy)) * relief * 4, ny = -(h(dx, yy + 1) - h(dx, yy - 1)) * relief * 4;
    const lum = lambert(nx, ny, 1) * (1 + (p.tone - 0.5) * 2 * toneSpread);
    let k = Math.max(1, Math.min(n - 1, Math.round(lum * (n - 1))));
    if (bevel && (yy === 0 || dx === 1)) k = Math.min(n - 1, k + 1);               // edges facing the light
    b.set(x, y, cols[k]);
  }
  return { b, rows };
}
module.exports = { makeFloor, layout, FLOOR_RAMP, W, H, PLANK };
