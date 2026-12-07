// The big plant (34 x 52): a fan of seven leaves, each leaf folded along its midrib (the
// half facing the light one step lighter, the fold reads as the midrib), lighter toward its tip,
// leaves further back one step darker, a dark crease where a leaf lies over another. A ceramic pot
// shaded as a cylinder, soil inside its rim, a contact shadow.
const { P, Art, ramp, band, lambert, selout, rim, shadow, LIGHT, closeHoles } = require("./lib.js");
const LEAF = ramp(6, { hue: 116, shift: 34, sat: 0.46, satDrop: 0.3, light: [0.1, 0.5] });
const POT = ramp(5, { hue: 214, shift: 10, sat: 0.1, satDrop: 0.2, light: [0.16, 0.56] });
const SOIL = [[38, 26, 20], [54, 38, 28]];
function leaf(b, own, x0, y0, x1, y1, width, depth, id) {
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
      if (Math.abs(side) <= 0.35 && t > 0.08 && t < 0.92) k = 2 - depth + (t > 0.55 ? 1 : 0);   // the fold
      b.set(x, y, LEAF[Math.max(0, Math.min(LEAF.length - 1, k))]);
      own.set(`${x},${y}`, id);
    }
}
function bigPlant() {
  const b = new Art(34, 52), own = new Map();
  // back to front: [base x, base y, tip x, tip y, half width, depth (1 = behind)]
  const leaves = [[17, 34, 15, 2, 3.2, 1], [17, 33, 8, 6, 2.6, 1], [17, 33, 26, 5, 2.6, 1],
                  [17, 34, 3, 16, 4.2, 0], [17, 34, 30, 14, 4.2, 0], [17, 35, 1, 30, 2.8, 0], [17, 35, 32, 28, 2.8, 0]];
  leaves.forEach(([a, c, d, e, w, z], i) => leaf(b, own, a, c, d, e, w, z, i));
  // A crease where a leaf lies over one behind it: the front leaf's edge pixel goes darkest.
  const crease = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const me = own.get(`${x},${y}`); if (me == null) continue;
    for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = own.get(`${x + ex},${y + ey}`); if (o != null && o < me) { crease.push([x + ex, y + ey]); } }
  }
  for (const [x, y] of crease) b.set(x, y, LEAF[0]);
  // One-pixel holes between leaves read as noise: fill them as creases (tips stay pointed).
  for (const [x, y] of P.edgeCheck(b).holes) if (y < 37) b.set(x, y, LEAF[0]);
  // The pot: rim lit on top, soil inside, the body a cylinder lit from the left, a darker foot.
  b.row(37, 9, 24, POT[3]); b.row(37, 8, 8, POT[2]); b.row(37, 25, 25, POT[1]);
  b.row(38, 8, 25, POT[2]); b.row(38, 10, 23, SOIL[1]);
  for (let x = 9; x <= 24; x++) { const u = (x - 16.5) / 8, v = lambert(u, 0.1, Math.sqrt(Math.max(0, 1 - u * u)), 0.2);
    for (let y = 39; y <= 49; y++) b.set(x, y, POT[Math.min(4, Math.max(0, Math.round((0.08 + 0.8 * v) * 4)))]); }
  b.row(50, 10, 23, POT[0]);
  rim(b, LEAF); rim(b, POT);
  selout(b, { deep: [10, 16, 12], lit: 0.24, dark: 0.1 });
  closeHoles(b, [10, 16, 12]);
  shadow(b, 7, 26, 51, 0.55, 1);
  b.set(8, 50, [10, 5, 4], 0.3); b.set(25, 50, [10, 5, 4], 0.3);          // the shadow round the pot's foot
  return b;
}
module.exports = { bigPlant, LEAF, POT };
