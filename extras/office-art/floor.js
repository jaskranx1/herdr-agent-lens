// The floor: long red-brown planks (8 units wide boards: 16 fine pixels), staggered joints, lit
// by the scene's one light (top left). Drawn on the fine grid: each plank face is lit from its own
// height field (a slight crown, grain running along its length); a seam one fine pixel dark with a
// softer pixel under it, each board's top edge catching the light, a couple of nail heads at
// every joint, now and then a knot with its grain flowing round it. Tiles both ways (240 x 192
// units).
const { P, Fine, ramp, lambert } = require("./lib.js");
const W = 240, H = 192, PLANK = 8, ROWS = H / PLANK, K = 2;
// Warm mahogany: the darks lean red-violet, the lights to gold. The seams are its darkest step.
const FLOOR_RAMP = ramp(7, { hue: 15, shift: 16, sat: 0.6, satDrop: 0.32, light: [0.075, 0.35] });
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
    rows.push({ joints, planks: joints.map((j, i) => {
      const len = ((joints[(i + 1) % joints.length] - j + W) % W) || W;
      const knot = rnd() < 0.3 ? { d: 12 + rnd() * (len - 24), v: 4 + rnd() * 8, r: 1.6 + rnd() * 1.2 } : null;
      return { x0: j, len, tone: rnd(), seed: Math.floor(rnd() * 1e6), tilt: rnd() - 0.5, knot };
    }) });
  }
  return rows;
}
function makeFloor({ seed = 7, cols = FLOOR_RAMP, toneSpread = 0.14, grain = 0.22, relief = 1 } = {}) {
  const rows = layout(seed), n = cols.length, PF = PLANK * K, WF = W * K;
  const plankAt = (x, row) => { // x in fine pixels
    for (const p of row.planks) { const dx = (x - p.x0 * K + WF) % WF; if (dx < p.len * K) return { p, dx }; }
    return { p: row.planks[0], dx: 0 };
  };
  const b = new Fine(W, H, K);
  for (let y = 0; y < H * K; y++) {
    const row = rows[Math.floor(y / PF)], yy = y % PF;
    for (let x = 0; x < WF; x++) {
      const { p, dx } = plankAt(x, row);
      if (yy === PF - 1 || dx === 0) { b.fset(x, y, cols[0]); continue; }                       // seam, joint
      // Height: a slight crown across the board, grain along it (long, thin), bent round a knot.
      const h = (d, v) => {
        d = Math.max(1, Math.min(p.len * K - 1, d)); v = Math.max(0, Math.min(PF - 2, v));
        const u = (v - (PF - 2) / 2) / ((PF - 2) / 2 + 1);
        let gv = v;
        if (p.knot) { const kd = d / K - p.knot.d, kv = v / K - p.knot.v, r2 = kd * kd + kv * kv * 2.2; gv += 6 * Math.exp(-r2 / 18) * Math.sign(kv || 1); }
        return -0.1 * u * u + (P.fbm((d + (p.seed % 97)) * 0.012, gv * 0.26 + (p.seed % 13) * 3.1, 4, p.seed % 1000) - 0.5) * grain + p.tilt * 0.02 * (d / (p.len * K));
      };
      const nx = -(h(dx + 1, yy) - h(dx - 1, yy)) * relief * 4, ny = -(h(dx, yy + 1) - h(dx, yy - 1)) * relief * 4;
      const lum = lambert(nx, ny, 1) * (1 + (p.tone - 0.5) * 2 * toneSpread);
      let k = Math.max(1, Math.min(n - 1, Math.round(lum * (n - 1))));
      if (yy === 0) k = Math.min(n - 1, k + 1);                                                   // the top edge, facing the light
      if (yy === PF - 2) k = Math.max(1, k - 1);                                                  // the bevel into the seam
      if (dx === 1 || dx === p.len * K - 1) k = Math.max(1, k - 1);                               // the joint's soft edge
      if (p.knot) {                                                                              // a knot: dark core, a ring
        const kd = (dx + 0.5) / K - p.knot.d, kv = (yy + 0.5) / K - p.knot.v, r = Math.hypot(kd, kv * 1.5);
        if (r < p.knot.r * 0.45) k = 1; else if (r < p.knot.r * 0.75) k = Math.max(1, k - 1);
      }
      b.fset(x, y, cols[k]);
    }
  }
  // Nail heads: two at each end of every plank, one fine pixel a step down, its lower edge softer.
  rows.forEach((row, r) => row.planks.forEach((p) => {
    for (const ex of [3, p.len * K - 4]) for (const ey of [3, PF - 5]) {
      const x = (p.x0 * K + ex) % WF, y = r * PF + ey;
      b.fset(x, y, cols[1]); b.fset(x + 1, y + 1, cols[2]);                                    // small: a hint, not a grid of dots
    }
  }));
  return { b, rows };
}
module.exports = { makeFloor, layout, FLOOR_RAMP, W, H, PLANK };
