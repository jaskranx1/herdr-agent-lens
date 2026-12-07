// The kitchen (round 4): a walnut counter with cupboards and a glass-door drinks fridge, an
// open shelf above on two posts (jars, mugs on hooks, a plant on top), an espresso machine, a
// kettle, snack jars, a fruit bowl, paper towels; a steel side-by-side fridge with magnets and
// notes; a water dispenser with a blue bottle. One light (top left); glass shows what's inside,
// a step dimmer, with a glint.
const { cyl, inset, box, finish, books, foliage, pot, P, Art, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { WALNUT, HONEY, STEEL, GRAPHITE, MET, CREAM, PORCELAIN, CLAY, LEAF, LAVENDER } = PAL;
const INK = [24, 13, 9];

function jar(b, x0, y0, x1, y1, fill) {
  const G = fromHex("#c9d6e2", -0.2, 0.08, 4), F = fromHex(fill, -0.14, 0.1, 4);
  b.R(x0, y0 + 2, x1, y1, G[1]);
  b.R(x0 + 1, y0 + 4, x1 - 1, y1 - 1, F[1]); b.row(y0 + 4, x0 + 1, x1 - 1, F[2]);
  for (let x = x0 + 1; x < x1; x += 2) b.set(x, y0 + 6, F[3]);
  b.col(x0 + 1, y0 + 3, y1 - 1, [255, 255, 255], 0.35);                  // the glint on the glass
  b.R(x0, y0, x1, y0 + 1, MET[2]); b.row(y0, x0, x1, MET[4]);              // the lid
}
function mug(b, x, y, col, side = 1) {
  const R = fromHex(col, -0.16, 0.1, 4);
  cyl(b, x, x + 3, y, y + 3, R, { hard: true });
  b.dots(side > 0 ? [[x + 4, y + 1], [x + 4, y + 2]] : [[x - 1, y + 1], [x - 1, y + 2]], R[1]);
}

function counter() {
  const b = new Art(104, 84), S = WALNUT;
  // The hutch: two posts, a top board with a plant, a shelf with jars, hooks with mugs under it.
  for (const px of [2, 99]) { b.R(px, 12, px + 2, 53, S[2]); b.col(px, 12, 53, S[3]); b.col(px + 2, 13, 53, S[1]); }
  for (const [y, h] of [[11, 2], [22, 2]]) { b.R(1, y, 102, y + h - 1, S[2]); b.row(y, 1, 102, S[4]); b.row(y + h, 2, 101, INK, 0.5); }
  pot(b, 84, 92, 5, 10, CLAY); foliage(b, [[88, 5, 83, 0, 1.8, 0], [88, 5, 93, 0, 1.8, 0], [88, 5, 88, 0, 1.8, 0]]);
  b.R(10, 7, 24, 10, fromHex("#6a4f8e", -0.12, 0.1, 4)[1]); b.row(7, 10, 24, fromHex("#6a4f8e", -0.12, 0.1, 4)[3]);   // a cookbook stack
  b.R(12, 5, 22, 6, fromHex("#a27a3c", -0.1, 0.1, 4)[2]); b.row(5, 12, 22, fromHex("#a27a3c", -0.1, 0.1, 4)[3]);
  const fills = ["#c07a3a", "#3a2a22", "#e8d9b0", "#8a5a34", "#d7a24a", "#6b3a2a"];
  fills.forEach((f, i) => jar(b, 8 + i * 9, 14, 14 + i * 9, 21, f));
  for (let i = 0; i < 5; i++) { const x = 64 + i * 7; b.set(x + 1, 24, MET[3]); b.set(x + 1, 25, MET[1]); mug(b, x, 26, ["#efe6d6", "#b9a3e8", "#e9a0b4", "#efe6d6", "#7fb0d9"][i]); }
  // The counter top (lit edge, its depth seen from above), the cupboards, the drinks fridge.
  const T = fromHex("#2b2a30", -0.06, 0.18, 5);
  b.R(0, 52, 103, 55, T[2]); b.row(52, 0, 103, T[4]); b.row(55, 0, 103, T[0]);
  b.R(1, 56, 102, 82, S[2]); b.col(1, 56, 82, S[3]); b.col(102, 56, 82, S[1]); b.row(82, 1, 102, S[0]);
  for (const [x0, x1] of [[3, 24], [26, 47], [49, 70]]) { inset(b, x0, 58, x1, 80, S, 2); b.set(x1 - 3, 64, HONEY[5]); b.set(x1 - 3, 65, HONEY[3]); }
  // The drinks fridge: a steel frame, glass on lit shelves of cans and bottles.
  b.R(73, 57, 100, 81, STEEL[1]); b.row(57, 73, 100, STEEL[3]); b.col(73, 58, 81, STEEL[2]);
  b.R(75, 59, 98, 78, hex("#1d2433"));
  const cans = ["#d9464a", "#e8c24a", "#4a8fd9", "#58b06a", "#efe6d6", "#9a6ad9"];
  for (const [sy, h] of [[66, 6], [72, 5], [78, 5]]) {
    b.row(sy, 75, 98, STEEL[3]);
    for (let x = 76, i = sy; x < 97; x += 3, i++) { const R = fromHex(cans[(i * 5 + x) % cans.length], -0.14, 0.08, 3); b.R(x, sy - h + 1, x + 1, sy - 1, R[1]); b.set(x, sy - h + 1, R[2]); }
  }
  b.R(75, 59, 98, 60, hex("#cfe4ff")); b.row(59, 76, 97, hex("#f2f8ff"));  // its light
  for (let i = 0; i < 9; i++) b.set(78 + i, 77 - i, [255, 255, 255], 0.18);
  b.col(97, 62, 74, STEEL[4]);                                           // the handle
  // On the counter: the espresso machine, a kettle, a fruit bowl, paper towels.
  const M = GRAPHITE;
  box(b, 6, 33, 23, 51, M, 1);
  b.R(7, 33, 22, 34, STEEL[4]); b.row(33, 7, 22, STEEL[5]);              // its steel top
  b.R(9, 37, 20, 40, M[0]); b.dots([[11, 38], [14, 38]], hex("#7fe0a8")); b.set(17, 38, hex("#e8c24a"));
  b.R(12, 41, 17, 42, STEEL[3]); b.col(13, 43, 44, STEEL[2]); b.col(16, 43, 44, STEEL[2]);   // the group head, spouts
  mug(b, 13, 46, "#efe6d6", -1);
  b.R(9, 50, 20, 51, STEEL[2]); b.row(50, 9, 20, STEEL[4]);
  cyl(b, 27, 35, 43, 51, STEEL, { hard: true }); b.R(29, 41, 33, 42, MET[1]); b.set(31, 40, MET[3]); b.dots([[36, 45], [37, 46], [37, 47], [36, 48]], MET[2]);
  b.R(40, 47, 54, 51, fromHex("#c9d6e2", -0.2, 0.08, 4)[1]); b.row(47, 40, 54, fromHex("#c9d6e2", -0.2, 0.08, 4)[3]);    // a fruit bowl
  for (const [fx, col] of [[42, "#d9464a"], [45, "#e8c24a"], [48, "#58b06a"], [51, "#e8823a"], [44, "#d9464a"]]) { const R = fromHex(col, -0.14, 0.1, 3); b.R(fx, 44, fx + 2, 46, R[1]); b.set(fx, 44, R[2]); }
  cyl(b, 60, 64, 40, 51, PORCELAIN, { hard: true }); b.R(61, 39, 63, 39, MET[2]); b.R(61, 52, 63, 52, MET[2]);
  b.R(68, 46, 75, 51, fromHex("#d6c19a", -0.12, 0.08, 4)[1]); b.row(46, 68, 75, fromHex("#d6c19a", -0.12, 0.08, 4)[3]);   // a bread box
  rim(b, S);
  finish(b, [20, 11, 8], [1, 102, 83, 0.55, 1]);
  glow(b, 87, 70, 13, 11, hex("#cfe4ff"), 0.06, true);
  return b;
}

function fridge() {
  const b = new Art(38, 78), S = STEEL;
  b.R(1, 2, 36, 74, S[3]);
  for (let y = 2; y <= 74; y++) for (let x = 1; x <= 36; x++) { const d = x - (y - 2) * 0.35; if (d > 2 && d < 7) b.set(x, y, S[4]); }   // a sheen on the steel
  b.row(2, 1, 36, S[5]); b.col(1, 3, 74, S[4]); b.col(36, 3, 74, S[1]); b.col(35, 3, 74, S[2]);
  b.col(18, 3, 73, S[1]); b.col(19, 3, 73, S[0]);                        // the split between the doors
  for (const hx of [15, 22]) { b.R(hx, 18, hx + 1, 50, S[1]); b.col(hx, 18, 50, S[5]); b.set(hx + 1, 50, S[0]); }
  // The dispenser on the left door: a dark recess, a blue light, a lever.
  b.R(5, 14, 12, 26, GRAPHITE[0]); b.row(14, 5, 12, GRAPHITE[1]); b.row(15, 6, 11, hex("#5aa8ff")); b.col(8, 18, 21, S[2]); b.R(7, 24, 10, 25, GRAPHITE[2]);
  // Notes and magnets on the right door.
  const note = (x, y, w, h, col) => { const R = fromHex(col, -0.12, 0.06, 3); b.R(x, y, x + w - 1, y + h - 1, R[1]); b.row(y, x, x + w - 1, R[2]); b.row(y + h, x + 1, x + w, S[1]); };
  note(24, 12, 7, 8, "#f1d36b"); b.set(27, 12, hex("#d9464a"));
  note(25, 24, 8, 6, "#cdb7f0"); b.set(28, 24, hex("#4a8fd9"));
  note(23, 34, 6, 7, "#efe6d6"); b.R(24, 36, 27, 38, fromHex("#7fb0d9", -0.1, 0.05, 3)[1]);   // a photo
  b.dots([[31, 40], [32, 40], [31, 41], [32, 41]], hex("#58b06a"));
  b.R(3, 70, 34, 74, GRAPHITE[0]); for (let x = 4; x < 34; x += 2) b.col(x, 71, 73, GRAPHITE[1]);   // the grille
  b.R(4, 75, 6, 76, MET[0]); b.R(31, 75, 33, 76, MET[0]);
  rim(b, S);
  return finish(b, [18, 18, 24], [1, 36, 77, 0.55, 1]);
}

function cooler() {
  const b = new Art(24, 66), WATER = fromHex("#5aa8e0", -0.2, 0.14, 5), PL = PORCELAIN;
  // The bottle: blue, shaded as round, ribs, a glint.
  cyl(b, 5, 18, 2, 18, WATER, { lo: 0.15, hard: true });
  b.row(1, 7, 16, WATER[2]); b.row(0, 9, 14, WATER[3]);
  for (const y of [6, 11, 16]) b.row(y, 5, 18, WATER[1]);
  b.col(7, 3, 15, WATER[4]);
  b.R(8, 19, 15, 20, WATER[1]);
  // The body: white, lit left, the taps (red hot, blue cold), the drip tray, a cupboard door.
  b.R(4, 21, 19, 62, PL[3]); b.col(4, 22, 62, PL[4]); b.row(21, 4, 19, PL[4]); b.col(19, 22, 62, PL[1]); b.col(18, 22, 62, PL[2]);
  b.R(6, 26, 17, 33, GRAPHITE[1]); b.row(26, 6, 17, GRAPHITE[0]);
  b.R(8, 28, 9, 29, hex("#d9464a")); b.R(14, 28, 15, 29, hex("#4a8fd9"));
  b.R(7, 34, 16, 35, MET[2]); b.row(34, 7, 16, MET[4]);
  inset(b, 6, 40, 17, 60, PL, 2); b.set(15, 50, MET[2]);
  b.R(5, 63, 18, 64, MET[1]);
  rim(b, PL);
  return finish(b, [22, 20, 22], [3, 20, 65, 0.5, 1]);
}
module.exports = { counter, fridge, cooler, jar, mug };
