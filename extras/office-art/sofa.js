// The sofa corner (120 x 56): a sofa facing us, a low table, a rug, a small plant. Cushions
// shaded as pillows (round edges, flat middle) by the one light (top left), seams
// and the shadow under them on the rug; the rug's tones come from its pattern (it's flat).
const { P, Art, ramp, band, lambert, selout, rim, shadow, hex, closeHoles } = require("./lib.js");
const { LEAF, POT } = require("./plant.js");
const SOFA = ramp(6, { hue: 262, shift: 18, sat: 0.3, satDrop: 0.3, light: [0.13, 0.52] });
const RUG = ramp(5, { hue: 214, shift: 14, sat: 0.24, satDrop: 0.3, light: [0.13, 0.38] });
const WOOD = ramp(6, { hue: 25, shift: 13, sat: 0.56, satDrop: 0.3, light: [0.1, 0.55] });
const CREAM = ramp(4, { hue: 40, shift: 10, sat: 0.22, light: [0.6, 0.92] });
const fromHex = (h0, d = 0.14) => { const [h, s, l] = P.toHsl(hex(h0)); return P.hueRamp(4, { hue: h, sat: s, shift: 12, light: [l - d * 1.4, l + d] }).map(P.unpack); };
// A pillow: flat in the middle, rounding at its edges; lit top left. Corners cut round.
function pillow(b, x0, y0, x1, y1, rmp, { lo = 0.05, hi = 1, round = 2.2, cut = true } = {}) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0 + 1) / 2, hh = (y1 - y0 + 1) / 2;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (cut && (x === x0 || x === x1) && (y === y0 || y === y1)) continue;
    const u = (x + 0.5 - cx) / hw, v = (y + 0.5 - cy) / hh;
    const nx = Math.sign(u) * Math.pow(Math.abs(u), round * 2), ny = Math.sign(v) * Math.pow(Math.abs(v), round * 2);
    const k = Math.round((lo + (hi - lo) * lambert(nx * 1.3, ny * 1.3, 1, 0.2)) * (rmp.length - 1));
    b.set(x, y, rmp[Math.max(0, Math.min(rmp.length - 1, k))]);
  }
}
function smallPlant(b, ox, oy) {
  // The big plant's fan at half size, drawn at its size (not shrunk): five leaves, a pot.
  const L = [[8, 15, 7, 1, 1.4, 1], [8, 15, 2, 7, 2.0, 0], [8, 15, 14, 6, 2.0, 0], [8, 16, 1, 13, 1.3, 0], [8, 16, 15, 12, 1.3, 0]];
  for (const [x0, y0, x1, y1, w, z] of L) {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, px = -uy, py = ux;
    const litSide = px * -0.55 + py * -0.65 > 0 ? 1 : -1;
    for (let y = -2; y <= 18; y++) for (let x = -2; x <= 18; x++) {
      const t = ((x + 0.5 - x0) * ux + (y + 0.5 - y0) * uy) / len; if (t < 0 || t > 1) continue;
      const side = (x + 0.5 - x0) * px + (y + 0.5 - y0) * py, half = w * Math.sin(Math.PI * Math.pow(t, 0.75)) + (t < 0.15 ? 0.5 : 0);
      if (Math.abs(side) > half) continue;
      b.set(ox + x, oy + y, LEAF[Math.max(0, Math.min(5, 2 - z + (t > 0.5 ? 1 : 0) + (side * litSide > 0.3 ? 1 : 0)))]);
    }
  }
  b.row(oy + 16, ox + 4, ox + 12, POT[3]);
  for (let x = ox + 5; x <= ox + 11; x++) { const u = (x - ox - 8) / 3.5; b.R(x, oy + 17, x, oy + 22, POT[u < -0.3 ? 3 : u < 0.4 ? 2 : 1]); }
  b.row(oy + 23, ox + 6, ox + 10, POT[0]);
}
function sofa() {
  const b = new Art(120, 56);
  // The rug: a dark border, the field, an inner line, quiet stripes (the pattern gives its tones).
  b.R(14, 34, 105, 53, RUG[0]); b.R(16, 35, 103, 52, RUG[2]); b.R(18, 37, 101, 50, RUG[1]); b.R(19, 38, 100, 49, RUG[2]);
  for (let x = 22; x < 100; x += 6) b.col(x, 39, 48, RUG[1]);
  b.row(35, 16, 103, RUG[3]);                                            // its near edge toward the light
  // The sofa: the back (two cushions), arms, two seat cushions, feet.
  pillow(b, 22, 12, 59, 24, SOFA, { lo: 0.18, hi: 0.95 }); pillow(b, 60, 12, 97, 24, SOFA, { lo: 0.18, hi: 0.95 });
  b.col(59, 13, 24, SOFA[1]); b.col(60, 13, 24, SOFA[2]);
  for (const [x0, x1] of [[18, 26], [93, 101]]) {
    pillow(b, x0, 17, x1, 22, SOFA, { lo: 0.25, hi: 1 });                // the arm's rounded top
    b.R(x0, 23, x1, 33, SOFA[2]); b.col(x0, 23, 33, SOFA[3]); b.col(x1, 23, 33, SOFA[1]); b.row(33, x0, x1, SOFA[1]);
  }
  for (const [x0, x1] of [[27, 59], [60, 92]]) {
    pillow(b, x0, 24, x1, 28, SOFA, { lo: 0.3, hi: 1, cut: false });     // the seat's top
    b.R(x0, 29, x1, 33, SOFA[2]); b.row(29, x0, x1, SOFA[3]); b.row(33, x0, x1, SOFA[1]);
  }
  b.col(59, 24, 33, SOFA[0]); b.row(23, 27, 92, SOFA[1]);                // seams: between the seats, under the back
  // Throw pillows (cream, teal): a dent at the middle of their top, a crease.
  const CUSH1 = fromHex("#c9a774"), CUSH2 = fromHex("#4ea89c");
  pillow(b, 30, 14, 39, 22, CUSH1, { lo: 0.1, hi: 1 }); b.set(34, 14, CUSH1[1]); b.set(35, 15, CUSH1[1]);
  pillow(b, 80, 14, 89, 22, CUSH2, { lo: 0.1, hi: 1 }); b.set(84, 14, CUSH2[1]); b.set(85, 15, CUSH2[1]);
  b.R(22, 34, 24, 36, WOOD[1]); b.R(95, 34, 97, 36, WOOD[1]); b.col(22, 34, 36, WOOD[2]); b.col(95, 34, 36, WOOD[2]);
  // Its shadow on the rug.
  for (let x = 19; x <= 100; x++) { b.set(x, 34, [8, 6, 14], 0.45); b.set(x, 35, [8, 6, 14], 0.3); }
  // The low table: a lit top edge, the front, legs; its shadow; a magazine and a mug on it.
  b.R(44, 40, 76, 44, WOOD[2]); b.row(40, 44, 76, WOOD[4]); b.row(41, 44, 76, WOOD[3]); b.col(44, 40, 44, WOOD[3]);
  b.row(44, 44, 76, WOOD[1]);
  b.R(46, 45, 47, 48, WOOD[1]); b.R(73, 45, 74, 48, WOOD[1]); b.col(46, 45, 48, WOOD[2]); b.col(73, 45, 48, WOOD[2]);
  for (let x = 45; x <= 77; x++) b.set(x, 49, [8, 6, 14], 0.4);
  b.R(52, 38, 57, 39, CREAM[2]); b.row(38, 52, 57, CREAM[3]); b.R(52, 39, 53, 39, hex("#b85a4a"));
  b.R(66, 37, 68, 39, CREAM[2]); b.col(66, 37, 39, CREAM[3]); b.row(37, 66, 68, [74, 43, 23]); b.set(69, 38, CREAM[1]);
  rim(b, SOFA); rim(b, WOOD);
  selout(b, { deep: [12, 9, 18], lit: 0.24, dark: 0.1 }); closeHoles(b, [12, 9, 18]);
  shadow(b, 14, 105, 54, 0.45, 1);
  const pl = new Art(120, 56);                       // the small plant, outlined on its own (it's in front)
  smallPlant(pl, 102, 29); rim(pl, LEAF); rim(pl, POT);
  selout(pl, { deep: [10, 16, 12], lit: 0.24, dark: 0.1 });
  closeHoles(pl, [10, 16, 12]);
  shadow(pl, 103, 117, 53, 0.5, 1);
  b.paste(pl);
  closeHoles(b, [12, 9, 18]);
  return b;
}
module.exports = { sofa, pillow, WOOD, SOFA, RUG };
