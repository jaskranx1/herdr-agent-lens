// Shapes the round-4 props share: cylinders, recessed panels, pillows, books, leaves, a potted
// plant of any size, finishing (selective outline, closed holes, contact shadow).
const { P, Art, band, lambert, selout, rim, shadow, LIGHT, closeHoles } = require("./lib.js");
const { PAL, fromHex } = require("./palette.js");
const { pillow } = require("./sofa.js");

// A cylinder seen from the front, x0..x1: light from the left, flat bands with a thin dither.
const cyl = (b, x0, x1, y0, y1, rmp, { lo = 0.1, hi = 1, hard = false } = {}) => {
  for (let x = x0; x <= x1; x++) {
    const u = (x - x0 + 0.5) / (x1 - x0 + 1) * 2 - 1, v = lo + (hi - lo) * lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25);
    for (let y = y0; y <= y1; y++) b.set(x, y, hard ? rmp[Math.max(0, Math.min(rmp.length - 1, Math.round(v * (rmp.length - 1))))] : band(rmp, v, x, y, 0.22));
  }
};
// A recessed panel: the frame's inner top/left edges in shadow, bottom/right catching the light.
const inset = (b, x0, y0, x1, y1, R, base = 1) => {
  b.R(x0, y0, x1, y1, R[base]); b.row(y0, x0, x1, R[base - 1]); b.col(x0, y0, y1, R[base - 1]);
  b.row(y1, x0 + 1, x1, R[base + 1]); b.col(x1, y0 + 1, y1, R[base + 1]);
};
// A raised box face: lit top and left edges, dark bottom and right.
const box = (b, x0, y0, x1, y1, R, base = 2) => {
  b.R(x0, y0, x1, y1, R[base]); b.row(y0, x0, x1, R[base + 2] ?? R[base + 1]); b.col(x0, y0 + 1, y1, R[base + 1]);
  b.row(y1, x0 + 1, x1, R[base - 1]); b.col(x1, y0 + 1, y1, R[base - 1]);
};
const finish = (b, deep, sh) => { selout(b, { deep, lit: 0.26, dark: 0.12 }); closeHoles(b, deep); if (sh) shadow(b, ...sh); return b; };

const BOOKS = ["#2f3f5c", "#2f4d3c", "#6b2d2b", "#a27a3c", "#3c6767", "#4a4a53", "#c8b58c", "#5a3a8e", "#7a4a2a", "#8a6ad0", "#b0583a", "#3f5f8f"].map((h) => fromHex(h, -0.1, 0.1, 4));
// A row of books on a board at `bottom`: spines lit on their left, tops facing up, a band on
// some, now and then a gap and one leaning.
function books(b, rnd, x0, x1, bottom, height) {
  let x = x0;
  while (x <= x1) {
    const w = rnd() < 0.45 ? 1 : 2;
    if (x + w - 1 > x1) break;
    const R = BOOKS[Math.floor(rnd() * BOOKS.length)], h = height - Math.floor(rnd() * 3), top = bottom - h + 1;
    b.R(x, top, x + w - 1, bottom, R[1]);
    b.col(x, top, bottom, w === 2 ? R[2] : R[1]);
    b.row(top, x, x + w - 1, R[3]);
    if (h > 5) b.row(top + 2, x, x + w - 1, R[w === 2 ? 3 : 2]);
    b.set(x + w - 1, bottom, R[0]);
    if (rnd() < 0.1 && x + w + 2 <= x1) x += 1;
    x += w;
  }
}

// A leaf from (x0, y0) to its tip (x1, y1): folded along its midrib (the half facing the light a
// step lighter), lighter toward its tip; `depth` 1 sets it back a step. `own` records which leaf
// a pixel belongs to (for the creases where one lies over another).
function leaf(b, own, x0, y0, x1, y1, width, depth, id, L = PAL.LEAF) {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const px = -uy, py = ux, litSide = px * LIGHT[0] + py * LIGHT[1] > 0 ? 1 : -1;
  for (let y = Math.floor(Math.min(y0, y1) - width - 1); y <= Math.ceil(Math.max(y0, y1) + width + 1); y++)
    for (let x = Math.floor(Math.min(x0, x1) - width - 1); x <= Math.ceil(Math.max(x0, x1) + width + 1); x++) {
      const t = ((x + 0.5 - x0) * ux + (y + 0.5 - y0) * uy) / len;
      if (t < 0 || t > 1) continue;
      const side = (x + 0.5 - x0) * px + (y + 0.5 - y0) * py;
      const half = width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85) + (t < 0.12 ? 0.6 : 0);
      if (Math.abs(side) > half) continue;
      let k = 2 - depth + (t > 0.55 ? 1 : 0) + (side * litSide > 0.35 ? 1 : 0);
      if (Math.abs(side) <= 0.35 && t > 0.08 && t < 0.92) k = 2 - depth + (t > 0.55 ? 1 : 0);
      b.set(x, y, L[Math.max(0, Math.min(L.length - 1, k))]);
      if (own) own.set(`${x},${y}`, id);
    }
}
// A leaf that bends: along a quadratic curve from its base p0 through p1 to its tip p2 (a broad
// leaf arching out and drooping). Painted across its width at small steps along the curve; the
// half facing the light a step lighter, its fold (the midrib) on the curve, lighter toward the tip.
function curvedLeaf(b, own, p0, p1, p2, width, depth, id, L = PAL.LEAF) {
  const at = (t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const steps = Math.ceil(len * 3), seen = new Map();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, [cx, cy] = at(t), [nx0, ny0] = at(Math.min(1, t + 0.01)), [bx, by] = at(Math.max(0, t - 0.01));
    let tx = nx0 - bx, ty = ny0 - by; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const px = -ty, py = tx, litSide = px * LIGHT[0] + py * LIGHT[1] > 0 ? 1 : -1;
    const half = width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8) + (t < 0.08 ? 0.5 : 0);
    for (let s = -half; s <= half; s += 0.25) {
      const x = Math.round(cx + px * s - 0.5), y = Math.round(cy + py * s - 0.5), key = `${x},${y}`;
      const fold = Math.abs(s) <= 0.4 && t > 0.06 && t < 0.94;
      let k = 2 - depth + (t > 0.5 ? 1 : 0) + (!fold && s * litSide > 0 ? 1 : 0);
      const prev = seen.get(key);
      if (prev != null && prev >= k && !fold) continue;
      seen.set(key, k);
      b.set(x, y, L[Math.max(0, Math.min(L.length - 1, k))]);
      if (own) own.set(key, id);
    }
  }
}
// Leaves from a list [base x, base y, tip x, tip y, half width, depth], back to front, with a
// dark crease where a leaf lies over one behind it.
function foliage(b, list, L = PAL.LEAF) {
  const own = new Map();
  // An entry with a bend point: [base x, base y, bend x, bend y, tip x, tip y, half width, depth].
  list.forEach((e, i) => (e.length === 8 ? curvedLeaf(b, own, [e[0], e[1]], [e[2], e[3]], [e[4], e[5]], e[6], e[7], i, L) : leaf(b, own, e[0], e[1], e[2], e[3], e[4], e[5], i, L)));
  const crease = [];
  for (const [key, me] of own) {
    const [x, y] = key.split(",").map(Number);
    for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = own.get(`${x + ex},${y + ey}`); if (o != null && o < me) crease.push([x + ex, y + ey]); }
  }
  for (const [x, y] of crease) b.set(x, y, L[0]);
  return own;
}
// A white ceramic pot (a cylinder lit from the left), its rim lit on top, soil inside, a foot.
function pot(b, x0, x1, y0, y1, R = PAL.PORCELAIN) {
  b.row(y0, x0, x1, R[4]); b.set(x0, y0, R[3]); b.set(x1, y0, R[2]);
  b.row(y0 + 1, x0, x1, R[3]); b.row(y0 + 1, x0 + 2, x1 - 2, [44, 30, 22]);
  cyl(b, x0 + 1, x1 - 1, y0 + 2, y1 - 1, R, { lo: 0.15, hard: true });
  b.row(y1, x0 + 2, x1 - 2, R[1]);
}
module.exports = { cyl, inset, box, finish, books, leaf, curvedLeaf, foliage, pot, pillow, BOOKS, P, Art, band, lambert, selout, rim, shadow, closeHoles, PAL, fromHex };
