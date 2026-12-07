// The copy corner (round 4): a big office copier (document feeder, panel with a lit screen,
// paper drawers, casters), a graphite filing cabinet with folders and a plant on top, a walnut
// side table with a violet lava lamp (two frames: its blobs drift). One light (top left).
const { cyl, inset, box, finish, foliage, pot, P, Art, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { WALNUT, HONEY, MET, STEEL, GRAPHITE, CREAM, PORCELAIN, CLAY, LEAF, LAVENDER } = PAL;
const BODY = fromHex("#d9d6d0", -0.36, 0.08, 6);

function copier() {
  const b = new Art(50, 72), B = BODY, D = GRAPHITE;
  // The document feeder: a tray with a page in it, rollers under a dark lid.
  b.R(8, 4, 40, 8, B[3]); b.row(4, 8, 40, B[5]); b.col(8, 5, 8, B[4]); b.col(40, 5, 8, B[1]);
  b.R(11, 2, 30, 5, CREAM[3]); b.row(2, 11, 30, CREAM[3]); b.row(5, 11, 30, CREAM[1]); for (const y of [3, 4]) b.row(y, 13, 24 - (y % 2) * 4, CREAM[0]);
  b.R(5, 9, 44, 13, D[1]); b.row(9, 5, 44, D[3]); b.col(5, 10, 13, D[2]); b.row(13, 6, 44, D[0]);
  // The top body: the panel on the right (a lit screen, buttons), the output tray's dark recess.
  b.R(3, 14, 46, 30, B[3]); b.row(14, 3, 46, B[5]); b.col(3, 15, 30, B[4]); b.col(46, 15, 30, B[1]);
  b.R(30, 16, 44, 22, D[1]); b.row(16, 30, 44, D[2]);
  b.R(32, 17, 39, 20, hex("#5a4a9a")); b.row(17, 32, 39, hex("#8f7ae0")); b.set(33, 18, hex("#c9bdf7"));
  b.dots([[41, 18], [43, 18], [41, 20], [43, 20]], B[4]); b.set(42, 19, hex("#7fe0a8"));
  b.R(6, 22, 26, 28, D[0]); b.row(22, 6, 26, D[1]);
  b.R(8, 25, 24, 27, CREAM[3]); b.row(25, 8, 24, CREAM[3]); b.row(27, 9, 24, CREAM[1]);
  // The base: two paper drawers (a handle slot each), a kick plate, casters.
  b.R(4, 31, 45, 66, B[2]); b.col(4, 31, 66, B[3]); b.col(45, 31, 66, B[0]); b.row(31, 4, 45, B[1]);
  for (const [y0, y1] of [[33, 47], [49, 63]]) { inset(b, 6, y0, 43, y1, B, 2); b.R(19, y0 + 3, 30, y0 + 4, D[0]); b.row(y0 + 3, 19, 30, D[1]); b.R(8, y0 + 3, 12, y0 + 4, B[4]); }
  b.R(4, 64, 45, 66, D[1]); b.row(64, 4, 45, D[2]);
  for (const x of [6, 42]) b.R(x, 67, x + 2, 69, MET[0]);
  rim(b, B);
  return finish(b, [22, 20, 24], [2, 47, 70, 0.55, 1]);
}

function files() {
  const b = new Art(38, 62), G = fromHex("#5a5a6e", -0.26, 0.16, 6);
  b.R(2, 16, 35, 60, G[2]); b.row(16, 2, 35, G[4]); b.col(2, 17, 60, G[3]); b.col(35, 17, 60, G[1]); b.row(60, 3, 35, G[0]);
  for (const [y0, y1] of [[18, 31], [33, 46], [48, 58]]) {
    inset(b, 4, y0, 33, y1, G, 2);
    b.R(13, y0 + 3, 24, y0 + 4, G[1]); b.row(y0 + 3, 13, 24, G[4]);               // the handle
    b.R(15, y0 + 6, 22, y0 + 8, CREAM[2]); b.row(y0 + 6, 15, 22, CREAM[3]);       // a label slot
  }
  // On top: a stack of folders, a small plant.
  [["#c9a24a", 3], ["#6a8fc9", 2], ["#b9a3e8", 1]].forEach(([h, i]) => { const R = fromHex(h, -0.12, 0.08, 3); const y = 14 - (3 - i) * 2; b.R(4, y, 20, y + 1, R[1]); b.row(y, 4, 20, R[2]); });
  pot(b, 24, 32, 9, 15, PORCELAIN);
  foliage(b, [[28, 9, 22, 2, 2, 0], [28, 9, 34, 3, 2, 0], [28, 9, 28, 1, 2, 0], [28, 9, 24, 4, 1.6, 1]]);
  rim(b, G);
  return finish(b, [16, 16, 22], [2, 36, 61, 0.55, 1]);
}

// The side table and its lava lamp. `phase` 0 or 1: where the blobs are.
function lava(phase = 0) {
  const b = new Art(28, 66), S = WALNUT;
  // The table: a top lit along its front edge, a door with a knob, short legs.
  b.R(2, 36, 25, 38, S[4]); b.row(36, 2, 25, S[5]); b.row(38, 2, 25, S[2]);
  b.R(3, 39, 24, 60, S[2]); b.col(3, 39, 60, S[3]); b.col(24, 39, 60, S[1]);
  inset(b, 5, 41, 22, 58, S, 2); b.set(19, 49, HONEY[5]);
  for (const x of [4, 22]) b.R(x, 61, x + 1, 63, S[0]);
  // The lamp: a metal cone base, a glass body glowing violet, blobs a step lighter, a cap.
  const M = STEEL, V = fromHex("#7a4ad9", -0.18, 0.22, 6);
  for (let y = 26; y <= 35; y++) { const half = 3 + Math.floor((y - 26) / 3); for (let x = 14 - half; x <= 13 + half; x++) b.set(x, y, M[x < 13 ? 3 : x < 15 ? 2 : 1]); }
  b.row(35, 9, 18, M[1]);
  for (let y = 9; y <= 25; y++) {
    const half = 2 + Math.round((y - 9) / 6);
    for (let x = 14 - half; x <= 13 + half; x++) b.set(x, y, V[x === 14 - half ? 3 : x === 13 + half ? 1 : 2]);
  }
  const blobs = phase ? [[12, 12, 1.6], [14, 19, 2.2], [13, 24, 1.4]] : [[13, 15, 2.1], [14, 22, 1.7], [12, 10, 1.2]];
  for (const [bx, by, r] of blobs) for (let y = by - 3; y <= by + 3; y++) for (let x = bx - 3; x <= bx + 3; x++) if (Math.hypot(x - bx, (y - by) * 0.8) <= r && (b.at(x, y) >>> 24) === 255 && y >= 9 && y <= 25) b.set(x, y, V[x < bx ? 5 : 4]);
  b.R(11, 6, 16, 8, M[2]); b.row(6, 11, 16, M[4]); b.col(16, 6, 8, M[0]);
  rim(b, S);
  finish(b, [20, 12, 18], [2, 25, 64, 0.5, 1]);
  glow(b, 13.5, 17, 11, 12, PAL.VIOLET_GLOW, 0.16);
  glow(b, 13.5, 36.5, 9, 1.4, PAL.VIOLET_GLOW, 0.3, true);
  return b;
}
module.exports = { copier, files, lava };
