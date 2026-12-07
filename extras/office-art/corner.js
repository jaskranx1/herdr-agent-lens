// The copy corner (round 4): a big office copier (document feeder, panel with a lit screen,
// paper drawers, casters), a graphite filing cabinet with folders and a plant on top, a walnut
// side table with a violet lava lamp (two frames: its blobs drift). One light (top left).
const { cyl, inset, box, finish, foliage, pot, P, Art, Fine, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { WALNUT, HONEY, MET, STEEL, GRAPHITE, CREAM, PORCELAIN, CLAY, LEAF, LAVENDER } = PAL;
const BODY = fromHex("#d9d6d0", -0.36, 0.08, 6);

function copier() {
  const b = new Fine(50, 72), B = BODY, D = GRAPHITE, K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // The document feeder: a tray with pages in it (lines of print), rollers under a dark lid.
  b.fR(X(8), X(4), E(40), E(8), B[3]); b.frow(X(4), X(8), E(40), B[5]); b.frow(X(4) + 1, X(8), E(40), B[4]); b.fcol(X(8), X(4) + 1, E(8), B[4]); b.fcol(E(40), X(4) + 1, E(8), B[1]);
  b.fR(X(11), X(2), E(30), E(5), CREAM[3]); b.frow(E(5), X(11), E(30), CREAM[1]); b.fcol(E(30), X(2), E(5), CREAM[2]);
  for (let y = X(2) + 2; y < E(5) - 1; y += 2) b.frow(y, X(13), E(26) - ((y * 7) % 10), CREAM[0]);
  b.fR(X(5), X(9), E(44), E(13), D[1]); b.frow(X(9), X(5), E(44), D[3]); b.frow(X(9) + 1, X(5), E(44), D[2]); b.fcol(X(5), X(9) + 1, E(13), D[2]); b.frow(E(13), X(5), E(44), D[0]);
  for (let x = X(8); x < E(42); x += 6) b.fR(x, X(11), x + 2, X(11) + 1, D[0]);
  // The top body: the panel on the right (a lit screen with a menu, buttons, a green light), the
  // output tray's dark recess with copies in it.
  b.fR(X(3), X(14), E(46), E(30), B[3]); b.frow(X(14), X(3), E(46), B[5]); b.frow(X(14) + 1, X(3), E(46), B[4]); b.fcol(X(3), X(14) + 1, E(30), B[4]); b.fcol(E(46), X(14) + 1, E(30), B[1]);
  b.fR(X(30), X(16), E(44), E(22), D[1]); b.frow(X(16), X(30), E(44), D[0]); b.frow(E(22), X(30), E(44), D[2]);
  b.fR(X(32), X(17), E(39), E(20), hex("#5a4a9a")); b.frow(X(17), X(32), E(39), hex("#8f7ae0"));
  for (let y = X(18); y <= E(20) - 1; y += 2) b.frow(y, X(32) + 2, E(37) - ((y * 3) % 5), hex("#b7a8f0"));
  b.fset(X(32) + 1, X(18), hex("#e9e2ff"));
  for (const [x, y] of [[41, 18], [43, 18], [41, 20], [43, 20]]) { b.fR(X(x), X(y), X(x) + 1, X(y) + 1, B[3]); b.fset(X(x), X(y), B[5]); b.fset(X(x) + 1, X(y) + 1, B[1]); }
  b.fR(X(42), X(19) + 1, X(42) + 1, X(19) + 1, hex("#7fe0a8"));
  b.fR(X(6), X(22), E(26), E(28), D[0]); b.frow(X(22), X(6), E(26), D[1]); b.frow(E(28), X(6), E(26), B[4]);
  b.fR(X(8), X(25), E(24), E(27), CREAM[3]); b.frow(E(27), X(9), E(24), CREAM[1]); b.frow(X(25) + 1, X(9), E(23), CREAM[2]); b.frow(X(26), X(10), E(18), CREAM[0]);
  // The base: two paper drawers (a recessed handle each, a paper-level window), a kick plate,
  // casters.
  b.fR(X(4), X(31), E(45), E(66), B[2]); b.fcol(X(4), X(31), E(66), B[3]); b.fcol(E(45), X(31), E(66), B[0]); b.frow(X(31), X(4), E(45), B[1]);
  for (const [y0, y1] of [[33, 47], [49, 63]]) {
    inset(b, 6, y0, 43, y1, B, 2);
    b.fR(X(19), X(y0 + 3), E(30), E(y0 + 4), D[0]); b.frow(X(y0 + 3), X(19), E(30), D[1]); b.frow(E(y0 + 4), X(19) + 1, E(30), B[4]);
    b.fR(X(8), X(y0 + 3), E(12), E(y0 + 4), B[4]); b.frow(E(y0 + 4), X(8), E(12), B[1]);
    b.fR(X(36), X(y0 + 3), E(40), X(y0 + 4), D[1]); b.frow(X(y0 + 3), X(36), E(38) - (y0 % 3), CREAM[2]);
  }
  b.fR(X(4), X(64), E(45), E(66), D[1]); b.frow(X(64), X(4), E(45), D[2]); for (let x = X(6); x < E(43); x += 3) b.fcol(x, X(65), E(66) - 1, D[0]);
  for (const x of [6, 42]) { b.fR(X(x), X(67), E(x + 2), E(69), MET[0]); b.fR(X(x) + 1, X(67) + 1, E(x + 2) - 1, E(69) - 1, MET[2]); b.fset(X(x) + 1, X(67) + 1, MET[4]); }
  rim(b, B);
  return finish(b, [22, 20, 24], [2, 47, 70, 0.55, 1]);
}

function files() {
  const b = new Fine(38, 62), G = fromHex("#5a5a6e", -0.26, 0.16, 6), K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // Graphite steel: lit top lip and left edge; three drawers (recessed), each with a bar handle
  // lit on top and a label in its slot.
  b.fR(X(2), X(16), E(35), E(60), G[2]); b.frow(X(16), X(2), E(35), G[5]); b.frow(X(16) + 1, X(2), E(35), G[4]); b.fcol(X(2), X(16) + 1, E(60), G[3]); b.fcol(E(35), X(16) + 1, E(60), G[1]); b.frow(E(60), X(2) + 1, E(35), G[0]);
  for (const [y0, y1] of [[18, 31], [33, 46], [48, 58]]) {
    inset(b, 4, y0, 33, y1, G, 2);
    b.fR(X(13), X(y0 + 3), E(24), E(y0 + 4), G[1]); b.frow(X(y0 + 3), X(13), E(24), G[5]); b.frow(X(y0 + 3) + 1, X(13), E(24), G[3]); b.frow(E(y0 + 4) + 1, X(13) + 1, E(24), G[0], 0.6);
    b.fR(X(15), X(y0 + 6), E(22), E(y0 + 8), G[1]); b.fR(X(15) + 1, X(y0 + 6) + 1, E(22) - 1, E(y0 + 8) - 1, CREAM[2]); b.frow(X(y0 + 6) + 1, X(15) + 1, E(22) - 1, CREAM[3]);
    b.frow(X(y0 + 7) + 1, X(16), E(20) - (y0 % 4), CREAM[0]);
  }
  // On top: a stack of folders (papers peeking out), a small plant.
  [["#c9a24a", 3], ["#6a8fc9", 2], ["#b9a3e8", 1]].forEach(([h, i]) => { const R = fromHex(h, -0.12, 0.08, 3), y = X(14 - (3 - i) * 2);
    b.fR(X(4), y, E(20), y + 3, R[1]); b.frow(y, X(4), E(20), R[2]); b.frow(y + 3, X(4), E(20), R[0]); b.fR(E(20) - 4, y + 1, E(20) - 1, y + 2, CREAM[3]); b.fR(X(4) + 2, y - 1, X(4) + 6, y, R[1]); });
  pot(b, 24, 32, 9, 15, PORCELAIN);
  foliage(b, [[28, 9, 22, 2, 2, 0], [28, 9, 34, 3, 2, 0], [28, 9, 28, 1, 2, 0], [28, 9, 24, 4, 1.6, 1]]);
  rim(b, G);
  return finish(b, [16, 16, 22], [2, 36, 61, 0.55, 1]);
}

// The side table and its lava lamp. `phase` 0 or 1: where the blobs are.
function lava(phase = 0) {
  const b = new Fine(28, 66), S = WALNUT, K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // The table: a top lit along its front edge, a door (a recessed panel) with a brass knob, short
  // tapered legs.
  b.fR(X(2), X(36), E(25), E(38), S[4]); b.frow(X(36), X(2), E(25), S[5]); b.frow(E(38), X(2), E(25), S[1]); b.frow(E(38) - 1, X(2), E(25), S[3]);
  b.fR(X(3), X(39), E(24), E(60), S[2]); b.fcol(X(3), X(39), E(60), S[4]); b.fcol(X(3) + 1, X(39), E(60), S[3]); b.fcol(E(24), X(39), E(60), S[1]); b.frow(X(39), X(3), E(24), S[0], 0.7);
  inset(b, 5, 41, 22, 58, S, 2);
  b.fR(X(19), X(49), X(19) + 1, X(49) + 1, HONEY[3]); b.fset(X(19), X(49), HONEY[6]); b.fset(X(19) + 2, X(49) + 2, S[0], 0.6);
  for (const x of [4, 22]) { b.fR(X(x), X(61), E(x + 1), E(63), S[1]); b.fcol(X(x), X(61), E(63), S[3]); b.fclear([[E(x + 1), E(63)]]); }
  // The lamp: a metal cone base (shaded as round), a glass body glowing violet (lit edge, dark
  // edge, a glint), blobs a step lighter, a cap.
  const M = STEEL, V = fromHex("#7a4ad9", -0.18, 0.22, 6);
  for (let y = X(26); y <= E(35); y++) { const half = 6 + Math.floor((y - X(26)) / 3); for (let x = X(14) - half; x <= X(14) + half - 1; x++) { const u = (x + 0.5 - X(14)) / half; b.fset(x, y, band(M, 0.15 + 0.8 * lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25), x, y, 0)); } }
  b.frow(E(35), X(9), E(18), M[1]); b.frow(X(26), X(14) - 6, X(14) + 5, M[4]);
  for (let y = X(9); y <= E(25); y++) {
    const half = 4 + Math.round((y - X(9)) / 6);
    for (let x = X(14) - half; x <= X(14) + half - 1; x++) { const e = Math.min(x - (X(14) - half), X(14) + half - 1 - x); b.fset(x, y, V[e === 0 ? (x < X(14) ? 3 : 1) : e === 1 && x > X(14) ? 1 : 2]); }
  }
  const blobs = phase ? [[12, 12, 1.6], [14, 19, 2.2], [13, 24, 1.4]] : [[13, 15, 2.1], [14, 22, 1.7], [12, 10, 1.2]];
  for (const [bx, by, r] of blobs) b.each(bx - 3, by - 3, bx + 3, by + 3, (x, y, fx, fy) => {
    if (Math.hypot(x - bx - 0.5, (y - by - 0.5) * 0.8) > r || (b.at(fx, fy) >>> 24) !== 255 || fy < X(9) || fy > E(25)) return;
    const lit = x - bx - 0.5 < -r * 0.3 && y - by - 0.5 < 0;
    b.fset(fx, fy, V[lit ? 5 : 4]);
  });
  b.fcol(X(12) + 1, X(10), E(22), [255, 255, 255], 0.22);
  b.fR(X(11), X(6), E(16), E(8), M[2]); b.frow(X(6), X(11), E(16), M[4]); b.frow(X(6) + 1, X(11), E(16), M[3]); b.fcol(E(16), X(6), E(8), M[0]); b.frow(E(8), X(11), E(16), M[1]);
  rim(b, S);
  finish(b, [20, 12, 18], [2, 25, 64, 0.5, 1]);
  glow(b, 13.5, 17, 11, 12, PAL.VIOLET_GLOW, 0.16);
  glow(b, 13.5, 36.5, 9, 1.4, PAL.VIOLET_GLOW, 0.3, true);
  return b;
}
module.exports = { copier, files, lava };
