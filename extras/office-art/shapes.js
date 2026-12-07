// Shapes the props share, on the fine grid (lib.js Fine: coordinates in units, painted per fine
// pixel): cylinders, recessed panels, raised boxes, pillows, books, leaves, a potted plant's pot,
// finishing (selective outline one fine pixel thin, closed holes, contact shadow).
const { P, Art, Fine, band, lambert, selout, rim, shadow, LIGHT, closeHoles } = require("./lib.js");
const { PAL, fromHex } = require("./palette.js");
const clampK = (R, k) => R[Math.max(0, Math.min(R.length - 1, k))];
const F = (b, x) => x * b.K;                           // a unit edge in fine pixels
const L1 = (b, x) => (x + 1) * b.K - 1;                // the last fine pixel of unit x

// A cylinder seen from the front, x0..x1: light from the left, flat bands with a thin dither.
const cyl = (b, x0, x1, y0, y1, rmp, { lo = 0.1, hi = 1, hard = false } = {}) => {
  const X0 = F(b, x0), X1 = L1(b, x1);
  for (let x = X0; x <= X1; x++) {
    const u = (x - X0 + 0.5) / (X1 - X0 + 1) * 2 - 1, v = lo + (hi - lo) * lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25);
    for (let y = F(b, y0); y <= L1(b, y1); y++) b.fset(x, y, hard ? clampK(rmp, Math.round(v * (rmp.length - 1))) : band(rmp, v, x, y, 0.22));
  }
};
// A recessed panel: the frame's inner top/left edges in shadow, bottom/right catching the light.
const inset = (b, x0, y0, x1, y1, R, base = 1) => {
  const X0 = F(b, x0), Y0 = F(b, y0), X1 = L1(b, x1), Y1 = L1(b, y1);
  b.fR(X0, Y0, X1, Y1, R[base]);
  b.frow(Y0, X0, X1, R[base - 1]); b.fcol(X0, Y0, Y1, R[base - 1]);
  b.frow(Y0 + 1, X0 + 1, X1 - 1, R[base - 1], 0.45); b.fcol(X0 + 1, Y0 + 1, Y1 - 1, R[base - 1], 0.45);   // the shadow softens inward
  b.frow(Y1, X0 + 1, X1, R[base + 1]); b.fcol(X1, Y0 + 1, Y1, R[base + 1]);
};
// A raised box face: lit top and left edges, dark bottom and right (one fine pixel each, the
// top's highlight two: an edge and the face just under it).
const box = (b, x0, y0, x1, y1, R, base = 2) => {
  const X0 = F(b, x0), Y0 = F(b, y0), X1 = L1(b, x1), Y1 = L1(b, y1);
  b.fR(X0, Y0, X1, Y1, R[base]);
  b.frow(Y0, X0, X1, R[base + 2] ?? R[base + 1]); b.frow(Y0 + 1, X0 + 1, X1 - 1, R[base + 1]);
  b.fcol(X0, Y0 + 1, Y1, R[base + 1]);
  b.frow(Y1, X0 + 1, X1, R[base - 1]); b.fcol(X1, Y0 + 1, Y1, R[base - 1]);
};
const finish = (b, deep, sh) => { selout(b, { deep, lit: 0.26, dark: 0.12 }); closeHoles(b, deep); if (sh) shadow(b, ...sh); return b; };

// A pillow: flat in the middle, rounding at its edges; lit top left. Corners cut round.
function pillow(b, x0, y0, x1, y1, rmp, { lo = 0.05, hi = 1, round = 2.2, cut = true } = {}) {
  const X0 = F(b, x0), Y0 = F(b, y0), X1 = L1(b, x1), Y1 = L1(b, y1);
  const cx = (X0 + X1 + 1) / 2, cy = (Y0 + Y1 + 1) / 2, hw = (X1 - X0 + 1) / 2, hh = (Y1 - Y0 + 1) / 2, r = cut ? b.K : 0;
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    // Round corners: a quarter circle of radius r fine pixels cut from each.
    const ex = x < X0 + r ? X0 + r - x : x > X1 - r ? x - (X1 - r) : 0, ey = y < Y0 + r ? Y0 + r - y : y > Y1 - r ? y - (Y1 - r) : 0;
    if (r && ex && ey && ex * ex + ey * ey > r * r) continue;
    const u = (x + 0.5 - cx) / hw, v = (y + 0.5 - cy) / hh;
    const nx = Math.sign(u) * Math.pow(Math.abs(u), round * 2), ny = Math.sign(v) * Math.pow(Math.abs(v), round * 2);
    const t = lo + (hi - lo) * lambert(nx * 1.3, ny * 1.3, 1, 0.2);
    b.fset(x, y, band(rmp, t, x, y, 0.18));
  }
}

const BOOKS = ["#2f3f5c", "#2f4d3c", "#6b2d2b", "#a27a3c", "#3c6767", "#4a4a53", "#c8b58c", "#5a3a8e", "#7a4a2a", "#8a6ad0", "#b0583a", "#3f5f8f"].map((h) => fromHex(h, -0.1, 0.1, 4));
const GILT = fromHex("#d8b25a", -0.12, 0.1, 3);
// A row of books on a board whose top is unit row `bottom` + 1: spines 2 to 5 fine pixels wide,
// lit on their left, a dark right edge, tops facing up; bands, a gilt title line or a label on
// some; now and then a gap, a book lying flat, one leaning.
function books(b, rnd, x0, x1, bottom, height) {
  const X1 = L1(b, x1), B = L1(b, bottom);
  let x = F(b, x0);
  while (x <= X1) {
    if (rnd() < 0.07 && X1 - x > 10) {                       // a small stack lying flat
      const n = 2 + Math.floor(rnd() * 2), w = 8 + Math.floor(rnd() * 4);
      if (x + w - 1 > X1) break;
      for (let k = 0; k < n; k++) {
        const R = BOOKS[Math.floor(rnd() * BOOKS.length)], yb = B - k * 3, ww = w - (k % 2) * 2;
        b.fR(x, yb - 2, x + ww - 1, yb, R[1]); b.frow(yb - 2, x, x + ww - 1, R[2]); b.fcol(x + ww - 1, yb - 2, yb, R[0]);
        b.frow(yb - 1, x + ww - 3, x + ww - 2, PAL.CREAM[2]);                           // the pages' edge
      }
      x += w + 1; continue;
    }
    const w = 2 + Math.floor(rnd() * 4);
    if (x + w - 1 > X1) break;
    const R = BOOKS[Math.floor(rnd() * BOOKS.length)], h = height * b.K - Math.floor(rnd() * 6), top = B - h + 1;
    b.fR(x, top, x + w - 1, B, R[1]);
    b.fcol(x, top, B, R[2]);                                  // the lit side
    if (w > 3) b.fcol(x + 1, top, B, R[2], 0.5);
    b.fcol(x + w - 1, top + 1, B, R[0]);                      // the shade side
    b.frow(top, x, x + w - 1, R[3]);                          // the top
    const kind = rnd();
    if (kind < 0.35 && h > 8) { b.frow(top + 2, x, x + w - 2, GILT[1]); b.frow(B - 2, x, x + w - 2, GILT[1]); }   // gilt bands
    else if (kind < 0.6 && h > 10 && w > 2) { const ly = top + 3 + Math.floor(rnd() * 3); b.fR(x + 1, ly, x + w - 2, ly + 2, PAL.CREAM[2]); b.frow(ly, x + 1, x + w - 2, PAL.CREAM[3]); }   // a label
    else if (h > 8) b.fcol(x + Math.floor(w / 2), top + 3, top + 3 + Math.min(h - 7, 4 + Math.floor(rnd() * 5)), R[3]);   // a title
    x += w + (rnd() < 0.08 ? 2 : 0);
  }
}

// A leaf from (x0, y0) to its tip (x1, y1) in units: folded along its midrib (the half facing the
// light a step lighter, the midrib a thin line), lighter toward its tip; `depth` 1 sets it back a
// step. `own` records which leaf a fine pixel belongs to (for the creases where one lies over
// another).
function leaf(b, own, x0, y0, x1, y1, width, depth, id, L = PAL.LEAF) {
  const K = b.K, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
  const px = -uy, py = ux, litSide = px * LIGHT[0] + py * LIGHT[1] > 0 ? 1 : -1;
  for (let y = Math.floor((Math.min(y0, y1) - width - 1) * K); y <= Math.ceil((Math.max(y0, y1) + width + 1) * K); y++)
    for (let x = Math.floor((Math.min(x0, x1) - width - 1) * K); x <= Math.ceil((Math.max(x0, x1) + width + 1) * K); x++) {
      const cx = (x + 0.5) / K, cy = (y + 0.5) / K;
      const t = ((cx - x0) * ux + (cy - y0) * uy) / len;
      if (t < 0 || t > 1) continue;
      const side = (cx - x0) * px + (cy - y0) * py;
      const half = width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.85) + (t < 0.12 ? 0.6 : 0);
      if (Math.abs(side) > half) continue;
      let k = 2 - depth + (t > 0.55 ? 1 : 0) + (side * litSide > 0.2 ? 1 : 0);
      if (Math.abs(side) <= 0.5 / K && t > 0.06 && t < 0.9) k = 1 - depth + (t > 0.55 ? 1 : 0);   // the midrib
      b.fset(x, y, clampK(L, k));
      if (own) own.set(`${x},${y}`, id);
    }
}
// A leaf that bends: along a quadratic curve from its base p0 through p1 to its tip p2 (units).
// Painted across its width at small steps along the curve, per fine pixel; the half facing the
// light a step lighter, a thin midrib on the curve, lighter toward the tip.
function curvedLeaf(b, own, p0, p1, p2, width, depth, id, L = PAL.LEAF) {
  const K = b.K;
  const at = (t) => [(1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]];
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const steps = Math.ceil(len * 3 * K), seen = new Map();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, [cx, cy] = at(t), [nx0, ny0] = at(Math.min(1, t + 0.01)), [bx, by] = at(Math.max(0, t - 0.01));
    let tx = nx0 - bx, ty = ny0 - by; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const px = -ty, py = tx, litSide = px * LIGHT[0] + py * LIGHT[1] > 0 ? 1 : -1;
    const half = width * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 0.8) + (t < 0.08 ? 0.5 : 0);
    for (let s = -half; s <= half; s += 0.25 / K) {
      const x = Math.round((cx + px * s) * K - 0.5), y = Math.round((cy + py * s) * K - 0.5), key = `${x},${y}`;
      const rib = Math.abs(s) <= 0.3 / K && t > 0.05 && t < 0.88;
      let k = 2 - depth + (t > 0.5 ? 1 : 0) + (!rib && s * litSide > 0 ? 1 : 0);
      if (rib) k = 1 - depth + (t > 0.5 ? 1 : 0);
      const prev = seen.get(key);
      if (prev != null && !rib && prev.rib) continue;
      if (prev != null && prev.k >= k && !rib) continue;
      seen.set(key, { k, rib });
      b.fset(x, y, clampK(L, k));
      if (own) own.set(key, id);
    }
  }
}
// Leaves from a list [base x, base y, tip x, tip y, half width, depth] (or with a bend point:
// [base x, base y, bend x, bend y, tip x, tip y, half width, depth]), back to front, with a dark
// crease one fine pixel thin where a leaf lies over one behind it.
function foliage(b, list, L = PAL.LEAF) {
  const own = new Map();
  list.forEach((e, i) => (e.length === 8 ? curvedLeaf(b, own, [e[0], e[1]], [e[2], e[3]], [e[4], e[5]], e[6], e[7], i, L) : leaf(b, own, e[0], e[1], e[2], e[3], e[4], e[5], i, L)));
  const crease = [];
  for (const [key, me] of own) {
    const [x, y] = key.split(",").map(Number);
    for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = own.get(`${x + ex},${y + ey}`); if (o != null && o < me) crease.push([x + ex, y + ey]); }
  }
  for (const [x, y] of crease) b.fset(x, y, L[0]);
  return own;
}
// A white ceramic pot (a cylinder lit from the left), its rim lit on top, soil inside, a foot.
function pot(b, x0, x1, y0, y1, R = PAL.PORCELAIN) {
  const X0 = F(b, x0), X1 = L1(b, x1), Y0 = F(b, y0), Y1 = L1(b, y1);
  b.fR(X0, Y0, X1, Y0 + 2, R[3]); b.frow(Y0, X0 + 1, X1 - 1, R[4]); b.fset(X0, Y0 + 1, R[4]); b.fcol(X1, Y0 + 1, Y0 + 2, R[2]);
  b.fR(X0 + 2, Y0 + 1, X1 - 2, Y0 + 2, [44, 30, 22]); b.frow(Y0 + 1, X0 + 3, X1 - 3, [62, 44, 32]);   // soil, its top catching light
  cyl(b, x0 + 1 / b.K, x1 - 1 / b.K, y0 + 3 / b.K, y1 - 1 / b.K, R, { lo: 0.15, hard: true });
  b.frow(Y0 + 3, X0 + 1, X1 - 1, R[1], 0.6);                                  // under the rim's lip
  b.frow(Y1 - 1, X0 + 2, X1 - 2, R[1]); b.frow(Y1, X0 + 3, X1 - 3, R[1]);
}
module.exports = { cyl, inset, box, finish, books, leaf, curvedLeaf, foliage, pot, pillow, BOOKS, P, Art, Fine, band, lambert, selout, rim, shadow, closeHoles, PAL, fromHex };
