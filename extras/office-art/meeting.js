// The meeting area (round 4): an oval honey-wood table with six black chairs on a rug, a big
// screen on a rolling stand behind it (a slide: a chart going up); boards on wheels: the sprint
// plan (a checklist and a rocket), a workflow whiteboard (boxes, arrows, sticky notes), a cork
// task board ("Ship better", notes, a smile). One light (top left); boards are flat (their tones
// come from what's drawn on them), the chairs and the table are lit as solids.
const { cyl, inset, box, finish, foliage, pot, pillow, P, Art, Fine, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { letter, measure } = require("./text.js");
const { rug } = require("./lounge.js");
const { HONEY, WALNUT, CHAR, MET, STEEL, GRAPHITE, CREAM, PORCELAIN, CLAY, LEAF, LAVENDER, RUG } = PAL;

const AL = fromHex("#a8adb8", -0.3, 0.2, 5);
const BOARD = fromHex("#ece8e0", -0.1, 0.04, 4);
const fx = (b, u) => u * b.K, ex = (b, u) => (u + 1) * b.K - 1;
// A board on a rolling stand (units): an aluminium frame lit top left (two fine pixels: its edge
// and its face), the white face with a sheen across the gloss, a marker tray with a lip, two legs
// on feet with round casters. Returns the face's box (units, a margin inside).
function rollingBoard(b, x0, y0, x1, y1, floor) {
  const X0 = fx(b, x0), Y0 = fx(b, y0), X1 = ex(b, x1), Y1 = ex(b, y1);
  b.fR(X0, Y0, X1, Y1, AL[2]); b.frow(Y0, X0, X1, AL[4]); b.fcol(X0, Y0 + 1, Y1, AL[3]); b.frow(Y1, X0 + 1, X1, AL[0]); b.fcol(X1, Y0 + 1, Y1, AL[0]);
  b.frow(Y0 + 1, X0 + 1, X1 - 1, AL[3]); b.fcol(X1 - 1, Y0 + 2, Y1 - 1, AL[1]); b.frow(Y1 - 1, X0 + 2, X1 - 1, AL[1]);
  b.fR(X0 + 2, Y0 + 2, X1 - 2, Y1 - 2, BOARD[2]);
  for (let y = Y0 + 2; y <= Y1 - 2; y++) for (let x = X0 + 2; x <= X1 - 2; x++) { const d = (x - X0) + (y - Y0) * 0.7; if ((d > 20 && d < 30) || (d > 34 && d < 37)) b.fset(x, y, BOARD[3]); }
  b.frow(Y0 + 2, X0 + 2, X1 - 2, BOARD[1]); b.fcol(X0 + 2, Y0 + 3, Y1 - 2, BOARD[1]);
  // The tray: a lit lip, its dark inside.
  b.frow(Y1 + 1, X0 + 4, X1 - 4, AL[3]); b.frow(Y1 + 2, X0 + 4, X1 - 4, AL[1]); b.frow(Y1 + 3, X0 + 5, X1 - 5, AL[0]); b.frow(Y1 + 4, X0 + 6, X1 - 6, AL[0], 0.6);
  const F = fx(b, floor);
  for (const lx of [fx(b, x0 + 6), fx(b, x1 - 6)]) {
    b.fcol(lx, Y1 + 5, F - 5, AL[4]); b.fcol(lx + 1, Y1 + 5, F - 5, AL[3]); b.fcol(lx + 2, Y1 + 5, F - 5, AL[1]);
    b.fR(lx - 8, F - 4, lx + 10, F - 3, AL[2]); b.frow(F - 4, lx - 8, lx + 10, AL[4]); b.frow(F - 3, lx - 7, lx + 10, AL[1]);
    for (const cx of [lx - 7, lx + 9]) { b.fR(cx - 1, F - 2, cx + 1, F, MET[1]); b.fset(cx - 1, F - 2, MET[3]); b.fset(cx + 1, F, MET[0]); }
  }
  return { x0: x0 + 2, y0: y0 + 2, x1: x1 - 2, y1: y1 - 2 };
}
// A sticky note (units): lit along its top, its bottom right corner curling up (a fold, a
// shadow under it), a soft shadow on the board, lines of writing.
const note = (b, x, y, col, w = 5, h = 5, { lines = true } = {}) => {
  const N = fromHex(col, -0.14, 0.06, 3), X0 = fx(b, x), Y0 = fx(b, y), X1 = ex(b, x + w - 1), Y1 = ex(b, y + h - 1);
  b.fR(X0, Y0, X1, Y1, N[1]); b.frow(Y0, X0, X1, N[2]); b.frow(Y0 + 1, X0, X1, N[2], 0.5);
  b.frow(Y1 + 1, X0 + 1, X1, N[0], 0.5); b.fcol(X1 + 1, Y0 + 1, Y1, N[0], 0.5);
  b.fclear([[X1, Y1], [X1 - 1, Y1], [X1, Y1 - 1]]); b.fset(X1 - 1, Y1 - 1, N[2]); b.fdots([[X1, Y1 - 2], [X1 - 2, Y1]], N[0]);
  if (lines) for (let ly = Y0 + 3; ly < Y1 - 2; ly += 2) b.frow(ly, X0 + 2, X1 - 2 - ((ly * 3) % 4), N[0]);
  return N;
};
// A push pin (fine x, y): a round head lit top left.
const pin = (b, X, Y, col) => { const R = fromHex(col, -0.16, 0.14, 4); b.fR(X - 1, Y - 1, X, Y, R[1]); b.fset(X - 1, Y - 1, R[3]); b.fset(X + 1, Y + 1, R[0], 0.6); };

function sprintBoard() {
  const b = new Fine(64, 72), f = rollingBoard(b, 1, 2, 62, 46, 71);
  const ink = hex("#2b2a3a"), soft = hex("#7a7890"), violet = hex("#7a52d0"), check = hex("#4f9a6a"), K = b.K;
  const w = letter(b, f.x0 + 2, f.y0 + 2, "SPRINT PLAN", ink, { bold: true });
  b.frow(fx(b, f.y0 + 6) + 1, fx(b, f.x0 + 2), fx(b, f.x0 + 2 + w), soft); b.frow(fx(b, f.y0 + 6) + 2, fx(b, f.x0 + 2) + 2, fx(b, f.x0 + 2 + w) - 6, soft, 0.5);
  [["DESIGN", true], ["DEVELOP", true], ["TEST", false], ["LAUNCH", false]].forEach(([word, done], i) => {
    const X = fx(b, f.x0 + 3), Y = fx(b, f.y0 + 11 + i * 7);
    b.frow(Y, X, X + 7, ink); b.frow(Y + 7, X, X + 7, ink); b.fcol(X, Y, Y + 7, ink); b.fcol(X + 7, Y, Y + 7, ink);
    if (done) { const pts = [[X + 2, Y + 4], [X + 4, Y + 6], [X + 10, Y - 1]]; b.fline(pts[0][0], pts[0][1], pts[1][0], pts[1][1], check); b.fline(pts[1][0], pts[1][1], pts[2][0], pts[2][1], check); b.fline(pts[0][0], pts[0][1] - 1, pts[1][0], pts[1][1] - 1, check); b.fline(pts[1][0], pts[1][1] - 1, pts[2][0], pts[2][1] - 1, check); }
    letter(b, f.x0 + 9, f.y0 + 11.5 + i * 7, word, done ? soft : ink);
    if (done) b.frow(Y + 4, fx(b, f.x0 + 9) - 1, fx(b, f.x0 + 9 + measure(word, false, b)) + 1, soft);
  });
  // A rocket: a pointed body (an outline one fine pixel thin), a round window, fins, a flame in
  // two colors, little lines for speed.
  const RX = fx(b, f.x1 - 9), RY = fx(b, f.y0 + 10);
  const body = [[6, 0], [5, 1], [7, 1], [4, 2], [8, 2], [3, 4], [9, 4], [3, 3], [9, 3]];
  b.fdots(body.map(([x, y]) => [RX + x, RY + y]), violet);
  b.fcol(RX + 3, RY + 5, RY + 20, violet); b.fcol(RX + 9, RY + 5, RY + 20, violet);
  b.fR(RX + 4, RY + 2, RX + 8, RY + 20, hex("#efe9fb")); b.fR(RX + 5, RY + 1, RX + 7, RY + 1, hex("#efe9fb"));
  b.fcol(RX + 8, RY + 4, RY + 20, hex("#d9cff2"));
  for (const [x, y] of [[5, 7], [6, 6], [7, 7], [5, 9], [6, 10], [7, 9], [5, 8], [7, 8]]) b.fset(RX + x, RY + y, violet);
  b.fset(RX + 6, RY + 8, hex("#9fd8ff")); b.fset(RX + 6, RY + 7, hex("#e8f6ff"));
  b.fdots([[RX + 2, RY + 17], [RX + 1, RY + 18], [RX + 0, RY + 19], [RX + 0, RY + 20], [RX + 1, RY + 20], [RX + 2, RY + 20], [RX + 10, RY + 17], [RX + 11, RY + 18], [RX + 12, RY + 19], [RX + 12, RY + 20], [RX + 11, RY + 20], [RX + 10, RY + 20]], violet);
  b.frow(RY + 21, RX + 3, RX + 9, violet);
  b.fdots([[RX + 4, RY + 22], [RX + 5, RY + 23], [RX + 6, RY + 25], [RX + 7, RY + 23], [RX + 8, RY + 22], [RX + 5, RY + 22], [RX + 6, RY + 22], [RX + 7, RY + 22], [RX + 6, RY + 23], [RX + 6, RY + 24]], hex("#e0a957"));
  b.fdots([[RX + 6, RY + 22], [RX + 6, RY + 23]], hex("#fff0c8"));
  for (const [x, y, n] of [[-3, 14, 2], [-4, 18, 3], [14, 16, 2]]) b.frow(RY + y, RX + x, RX + x + n - 1, soft);
  // Markers in the tray.
  for (const [x, col] of [[f.x0 + 4, "#b85a4a"], [f.x0 + 9, "#7a52d0"], [f.x0 + 14, "#4f9a6a"]]) { const X = fx(b, x), Y = fx(b, f.y1 + 4) - 1; b.frow(Y, X, X + 6, hex("#e8e4dc")); b.frow(Y, X + 7, X + 8, hex(col)); b.frow(Y + 1, X, X + 8, hex("#9a968e")); }
  rim(b, AL);
  return finish(b, [16, 17, 22], [2, 61, 71, 0.45, 1]);
}

function flowBoard() {
  const b = new Fine(58, 70), f = rollingBoard(b, 1, 2, 56, 44, 69);
  const blue = hex("#5b6fa8"), ink = hex("#2b2a3a"), soft = hex("#8a8fa0"), violet = hex("#7a52d0"), K = b.K;
  // Boxes (corners rounded, a line of writing in each), arrows between them with heads.
  const boxAt = (x, y, w, h, col = blue) => { const X0 = fx(b, x), Y0 = fx(b, y), X1 = fx(b, x + w), Y1 = fx(b, y + h);
    b.frow(Y0, X0 + 1, X1 - 1, col); b.frow(Y1, X0 + 1, X1 - 1, col); b.fcol(X0, Y0 + 1, Y1 - 1, col); b.fcol(X1, Y0 + 1, Y1 - 1, col);
    b.frow(Y0 + 4, X0 + 3, X1 - 3, soft); b.frow(Y0 + 6, X0 + 3, X1 - 6, soft); };
  boxAt(f.x0 + 2, f.y0 + 2, 9, 5); boxAt(f.x0 + 17, f.y0 + 2, 9, 5); boxAt(f.x0 + 17, f.y0 + 14, 9, 5); boxAt(f.x0 + 2, f.y0 + 14, 9, 5); boxAt(f.x0 + 9, f.y0 + 26, 9, 5, violet);
  const arrow = (pts, col = blue) => { for (let i = 1; i < pts.length; i++) b.fline(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], col);
    const [ax, ay] = pts.at(-1), [px, py] = pts.at(-2), dx = Math.sign(ax - px), dy = Math.sign(ay - py);
    if (dx) b.fdots([[ax - dx, ay - 1], [ax - dx, ay + 1], [ax - 2 * dx, ay - 2], [ax - 2 * dx, ay + 2]], col);
    else b.fdots([[ax - 1, ay - dy], [ax + 1, ay - dy], [ax - 2, ay - 2 * dy], [ax + 2, ay - 2 * dy]], col); };
  const P0 = (x, y) => [fx(b, x), fx(b, y)];
  arrow([P0(f.x0 + 11, f.y0 + 4.5), P0(f.x0 + 16.5, f.y0 + 4.5)]);
  arrow([P0(f.x0 + 21.5, f.y0 + 7), P0(f.x0 + 21.5, f.y0 + 13.5)]);
  arrow([P0(f.x0 + 17, f.y0 + 16.5), P0(f.x0 + 11.5, f.y0 + 16.5)]);
  arrow([P0(f.x0 + 6.5, f.y0 + 19), P0(f.x0 + 6.5, f.y0 + 23), P0(f.x0 + 13.5, f.y0 + 23), P0(f.x0 + 13.5, f.y0 + 25.5)]);
  // Sticky notes down the right, pinned; a check; lines of notes at the bottom.
  [[f.x1 - 14, f.y0 + 2, "#f1d36b"], [f.x1 - 7, f.y0 + 4, "#f1d36b"], [f.x1 - 12, f.y0 + 10, "#cdb7f0"], [f.x1 - 6, f.y0 + 18, "#f2a7c4"], [f.x1 - 13, f.y0 + 24, "#f1d36b"]].forEach(([x, y, c], i) => { note(b, x, y, c); pin(b, fx(b, x + 2) + 1, fx(b, y) + 1, ["#d0463c", "#4d7fd6"][i % 2]); });
  const C = [P0(f.x1 - 12, f.y0 + 33), P0(f.x1 - 10, f.y0 + 35), P0(f.x1 - 6, f.y0 + 31)];
  b.fline(C[0][0], C[0][1], C[1][0], C[1][1], hex("#4f9a6a")); b.fline(C[1][0], C[1][1], C[2][0], C[2][1], hex("#4f9a6a"));
  b.fline(C[0][0], C[0][1] + 1, C[1][0], C[1][1] + 1, hex("#4f9a6a")); b.fline(C[1][0], C[1][1] + 1, C[2][0], C[2][1] + 1, hex("#4f9a6a"));
  for (const [y, w] of [[f.y0 + 34, 12], [f.y0 + 36, 9], [f.y0 + 38, 11]]) { b.fset(fx(b, f.x0 + 2), fx(b, y), ink); b.frow(fx(b, y), fx(b, f.x0 + 3), fx(b, f.x0 + 3 + w), soft); }
  for (const [x, col] of [[f.x0 + 4, "#b85a4a"], [f.x0 + 9, "#5b6fa8"]]) { const X = fx(b, x), Y = fx(b, f.y1 + 4) - 1; b.frow(Y, X, X + 6, hex("#e8e4dc")); b.frow(Y, X + 7, X + 8, hex(col)); b.frow(Y + 1, X, X + 8, hex("#9a968e")); }
  rim(b, AL);
  return finish(b, [16, 17, 22], [2, 55, 69, 0.45, 1]);
}

function taskBoard() {
  const b = new Fine(46, 70), S = WALNUT, CORK = fromHex("#b07a48", -0.14, 0.08, 4), K = b.K, X = (u) => fx(b, u), E = (u) => ex(b, u);
  // A walnut frame (mitred corners, lit top left), the cork (its grain: small flecks in a loose
  // pattern, a shadow under the frame), a paper banner, notes and pins, a smile.
  b.fR(X(1), X(2), E(44), E(44), S[2]); b.frow(X(2), X(1), E(44), S[4]); b.fcol(X(1), X(2) + 1, E(44), S[3]); b.frow(E(44), X(1) + 1, E(44), S[0]); b.fcol(E(44), X(2) + 1, E(44), S[1]);
  b.fline(X(1) + 1, X(2) + 1, X(3) - 1, X(4) - 1, S[1]); b.fline(E(44) - 1, X(2) + 1, E(42) + 1, X(4) - 1, S[1]);
  const rc = P.rng(12);
  for (let y = X(4); y <= E(42); y++) for (let x = X(3); x <= E(42); x++) { const r = rc(); b.fset(x, y, CORK[r < 0.08 ? 2 : r < 0.14 ? 0 : 1]); }
  b.frow(X(4), X(3), E(42), CORK[0]); b.fcol(X(3), X(4), E(42), CORK[0]); b.frow(X(4) + 1, X(3), E(42), CORK[0], 0.5);
  b.fR(X(7), X(7), E(38), E(21), CREAM[3]); b.frow(X(7), X(7), E(38), hex("#fbf6ea")); b.frow(E(21) + 1, X(8), E(38) + 1, CORK[0]); b.fcol(E(38) + 1, X(8), E(21) + 1, CORK[0]);
  b.fclear([[E(38), E(21)]]); b.fset(E(38) - 1, E(21) - 1, CREAM[1]);
  const t1 = measure("SHIP", true, b), t2 = measure("BETTER", true, b);
  letter(b, 7 + (32 - t1) / 2, 9.5, "SHIP", hex("#3a2f4a"), { bold: true });
  letter(b, 7 + (32 - t2) / 2, 14.5, "BETTER", hex("#3a2f4a"), { bold: true });
  pin(b, X(22) + 1, X(7) + 1, "#d0463c");
  note(b, 6, 26, "#f1d36b", 7, 6); note(b, 15, 25, "#f2a7c4", 7, 6); note(b, 24, 27, "#cdb7f0", 6, 6); note(b, 32, 25, "#f1d36b", 7, 7);
  note(b, 9, 34, "#9fdcc2", 7, 6); note(b, 19, 34, "#f1d36b", 6, 6);
  note(b, 29, 34, "#f1d36b", 9, 8, { lines: false });
  const SX = X(29), SY = X(34), mouth = hex("#6b4a2a");
  b.fR(SX + 4, SY + 4, SX + 5, SY + 5, mouth); b.fR(SX + 12, SY + 4, SX + 13, SY + 5, mouth);
  b.fdots([[SX + 3, SY + 9], [SX + 4, SY + 10], [SX + 5, SY + 11], [SX + 6, SY + 11], [SX + 7, SY + 12], [SX + 8, SY + 12], [SX + 9, SY + 12], [SX + 10, SY + 12], [SX + 11, SY + 11], [SX + 12, SY + 11], [SX + 13, SY + 10], [SX + 14, SY + 9]], mouth);
  for (const [x, y] of [[9, 26], [18, 25], [26, 27], [35, 25], [12, 34], [21, 34], [33, 34]]) pin(b, X(x) + 1, X(y) + 1, ["#d0463c", "#4d7fd6"][(x + y) % 2]);
  // The legs: turned walnut posts, feet, casters.
  for (const x of [8, 37]) {
    b.fcol(X(x), X(45), E(65), S[3]); b.fcol(X(x) + 1, X(45), E(65), S[2]); b.fcol(X(x) + 2, X(45), E(65), S[1]); b.fcol(X(x) + 3, X(45), E(65), S[0]);
    b.fR(X(x - 4), X(66), E(x + 5), X(66) + 1, S[2]); b.frow(X(66), X(x - 4), E(x + 5), S[4]); b.frow(X(66) + 1, X(x - 4) + 1, E(x + 5), S[1]);
    for (const cx of [X(x - 4) + 1, E(x + 5) - 1]) { b.fR(cx - 1, X(67), cx + 1, X(67) + 2, MET[1]); b.fset(cx - 1, X(67), MET[3]); }
  }
  rim(b, S);
  return finish(b, [20, 11, 8], [2, 43, 69, 0.45, 1]);
}

// A black meeting chair. `view`: "front" (we see its seat and back's front), "back" (its back
// faces us), "left" / "right" (side on, facing the table in the middle). Units; seams, the stem,
// the star base and its casters on the fine grid.
function meetChair(b, x, y, view) {
  const C = CHAR, X = (u) => fx(b, u);
  if (view === "front" || view === "back") {
    pillow(b, x, y, x + 15, y + 13, C, { lo: 0.12, hi: view === "back" ? 0.7 : 0.95, round: 1.5 });
    if (view === "front") { for (const cx of [X(x + 5), X(x + 10)]) b.fcol(cx, X(y + 2), X(y + 12), C[1]); b.frow(X(y + 1) + 1, X(x + 2), X(x + 14), C[3]); }
    else { b.frow(X(y + 2), X(x + 3), X(x + 13), C[2]); b.fR(X(x + 6), X(y + 5), X(x + 9) + 1, X(y + 5) + 1, C[1]); }
    if (view === "back") {
      b.fcol(X(x + 7), X(y + 14), X(y + 18) - 1, C[2]); b.fcol(X(x + 7) + 1, X(y + 14), X(y + 18) - 1, C[1]); b.fcol(X(x + 8) + 1, X(y + 14), X(y + 18) - 1, C[0]);
      b.fR(X(x + 1), X(y + 18), X(x + 15) - 1, X(y + 20) - 1, C[1]); b.frow(X(y + 18), X(x + 2), X(x + 14), C[3]); b.frow(X(y + 18) + 1, X(x + 1) + 1, X(x + 15) - 2, C[2]);
      b.fline(X(x + 7), X(y + 20), X(x + 2), X(y + 23), C[1]); b.fline(X(x + 8) + 1, X(y + 20), X(x + 13) + 1, X(y + 23), C[0]); b.fcol(X(x + 8), X(y + 20), X(y + 23), C[1]);
      for (const cx of [X(x + 2), X(x + 8), X(x + 13) + 1]) { b.fR(cx - 1, X(y + 23) + 1, cx + 1, X(y + 24), MET[0]); b.fset(cx - 1, X(y + 23) + 1, MET[2]); }
    }
    return;
  }
  const bx = view === "left" ? x : x + 7;
  pillow(b, bx, y, bx + 5, y + 15, C, { lo: 0.15, hi: view === "left" ? 0.95 : 0.6, round: 1.4 });
  const sx0 = view === "left" ? x + 3 : x - 2;
  pillow(b, sx0, y + 12, sx0 + 11, y + 16, C, { lo: 0.25, hi: 0.95, round: 1.3 });
  b.frow(X(y + 12) + 1, X(sx0) + 2, X(sx0 + 11), C[4], 0.6);
  b.fcol(X(x + 6), X(y + 17), X(y + 22) - 1, MET[2]); b.fcol(X(x + 6) + 1, X(y + 17), X(y + 22) - 1, MET[0]);
  b.fline(X(x + 6), X(y + 22), X(x + 1), X(y + 24), C[1]); b.fline(X(x + 6) + 1, X(y + 22), X(x + 11) + 1, X(y + 24), C[0]);
  for (const cx of [X(x + 1), X(x + 11) + 1]) { b.fR(cx - 1, X(y + 24) + 1, cx + 1, X(y + 25) + 1, MET[0]); b.fset(cx - 1, X(y + 24) + 1, MET[2]); }
}

function meetingSet() {
  const b = new Fine(164, 88), T = fromHex("#b06a3a", -0.3, 0.2, 7), X = (u) => fx(b, u), E = (u) => ex(b, u);
  rug(b, 6, 60, 157, 86, fromHex("#3a2c48", -0.1, 0.1, 5));
  // The screen on its stand: two posts (lit left), a black bezel lit along its top, a camera; a
  // slide: a title bar, bars lit on top, a line going up through points, a gloss across it.
  for (const px of [66, 96]) { b.fcol(X(px), X(36), E(66), MET[3]); b.fcol(X(px) + 1, X(36), E(66), MET[2]); b.fcol(X(px + 1), X(36), E(66), MET[1]); b.fcol(E(px + 1), X(36), E(66), MET[0]); }
  b.fR(X(48), X(2), E(115), E(38), GRAPHITE[0]); b.frow(X(2), X(48), E(115), GRAPHITE[3]); b.frow(X(2) + 1, X(48), E(115), GRAPHITE[1]); b.fcol(X(48), X(2) + 1, E(38), GRAPHITE[2]); b.frow(E(38), X(48), E(115), GRAPHITE[1]);
  b.fset(X(81), X(3), GRAPHITE[2]); b.fset(X(81) + 1, X(3), hex("#3a4a5a"));
  const SC = fromHex("#241a44", -0.1, 0.14, 5);
  for (let y = X(4); y <= E(36); y++) for (let x = X(50); x <= E(113); x++) b.fset(x, y, band(SC, 0.25 + (y - X(4)) / (E(36) - X(4)) * 0.35, x, y, 0.25));
  b.fR(X(50), X(4), E(113), E(8), SC[3]); b.frow(E(8), X(50), E(113), SC[4]);
  letter(b, 53, 4.5, "Q4 PLAN", hex("#e9e2f5"), { bold: true });
  b.fR(X(104), X(5) + 1, X(104) + 7, X(5) + 4, SC[4]); b.fset(X(104) + 2, X(5) + 2, LAVENDER[3]);
  for (let y = X(11); y <= X(33); y += 6) b.frow(y, X(54), E(108), SC[2], 0.6);
  [6, 9, 8, 12, 14, 18].forEach((h, i) => { const x = X(56 + i * 8), top = X(33 - h); b.fR(x, top, x + 9, E(33), LAVENDER[i === 5 ? 3 : 1]); b.frow(top, x, x + 9, LAVENDER[i === 5 ? 3 : 2]); b.fcol(x + 9, top + 1, E(33), LAVENDER[0]); });
  b.frow(E(33) + 1, X(54), E(108), SC[4]);
  const pts = [[55, 26], [63, 24], [71, 25], [79, 20], [87, 18], [95, 14], [103, 11]].map(([x, y]) => [X(x) + 1, X(y) + 1]);
  for (let i = 1; i < pts.length; i++) b.fline(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], hex("#e0a957"));
  for (const [x, y] of pts) { b.fR(x - 1, y - 1, x + 1, y + 1, hex("#e0a957")); b.fset(x, y, hex("#fff0c8")); }
  for (let i = 0; i < 22; i++) { b.fset(X(52) + i, X(30) - i, [255, 255, 255], 0.07); b.fset(X(52) + i + 1, X(30) - i, [255, 255, 255], 0.05); }
  // Chairs behind the table (their fronts toward us), then at the ends.
  meetChair(b, 52, 36, "front"); meetChair(b, 96, 36, "front");
  meetChair(b, 12, 46, "left"); meetChair(b, 141, 46, "right");
  // The table: an oval top seen from above (lit honey, a sheen on its left), its rounded edge, the apron below it, a pedestal on a foot.
  const cx = 82, cy = 56, rx = 60, ry = 10;
  b.each(cx - rx, cy - ry, cx + rx, cy + ry, (x, y, fx0, fy0) => {
    const u = (x - cx) / rx, v = (y - cy) / ry, d = u * u + v * v;
    if (d > 1) return;
    let c = d > 0.9 ? (v < 0 || u < -0.5 ? T[6] : T[4]) : band(T, 0.62 + (-u * 0.18) - v * 0.08, fx0, fy0, 0.2);
    b.fset(fx0, fy0, c);
  });
  for (let fx0 = X(cx - rx + 2); fx0 <= E(cx + rx - 2); fx0++) {
    const u = ((fx0 + 0.5) / b.K - cx) / rx, yy = Math.round((cy + ry * Math.sqrt(Math.max(0, 1 - u * u))) * b.K);
    b.fset(fx0, yy, T[3]); b.fset(fx0, yy + 1, T[2]); b.fset(fx0, yy + 2, T[2]); b.fset(fx0, yy + 3, T[1]);
  }
  b.fR(X(78), X(69), E(86), E(74), WALNUT[1]); b.fcol(X(78), X(69), E(74), WALNUT[4]); b.fcol(X(78) + 1, X(69), E(74), WALNUT[3]); b.fcol(E(86), X(69), E(74), WALNUT[0]);
  b.fR(X(72), X(75), E(92), E(76), WALNUT[2]); b.frow(X(75), X(72), E(92), WALNUT[4]); b.frow(E(76), X(72), E(92), WALNUT[0]);
  // On it: a laptop (its lid's back, lit at its top), mugs, papers (writing on them), a
  // conference speaker with a light, a small plant.
  const L = STEEL;
  b.fR(X(88), X(46), E(102), E(54), L[2]); b.frow(X(46), X(88), E(102), L[4]); b.fcol(X(88), X(46) + 1, E(54), L[3]); b.fcol(E(102), X(46) + 1, E(54), L[1]);
  for (let y = X(47); y < E(54); y += 3) b.frow(y, X(89), E(101), L[3], 0.3);
  b.fR(X(94) + 1, X(49), X(96), X(50), LAVENDER[2]);
  b.fR(X(86), X(55), E(104), E(56), L[3]); b.frow(X(55), X(86), E(104), L[4]); b.frow(E(56), X(87), E(104), L[1]);
  cyl(b, 40, 43, 52, 56, PORCELAIN); b.frow(X(52), X(40), E(43), PORCELAIN[4]); b.frow(X(52) + 1, X(40) + 1, E(43) - 1, [74, 43, 23]);
  b.fdots([[E(43) + 1, X(53)], [E(43) + 2, X(53) + 1], [E(43) + 2, X(54)], [E(43) + 1, X(54) + 1]], PORCELAIN[1]);
  const MG = fromHex("#b9a3e8", -0.16, 0.1, 4);
  cyl(b, 118, 121, 54, 58, MG); b.frow(X(54), X(118), E(121), MG[3]); b.fdots([[E(121) + 1, X(55)], [E(121) + 2, X(55) + 1], [E(121) + 2, X(56)], [E(121) + 1, X(56) + 1]], MG[1]);
  b.fR(X(52), X(57), E(61), E(60), CREAM[2]); b.fR(X(54), X(56), E(63), E(59), CREAM[3]); b.frow(E(59) + 1, X(54) + 1, E(63), CREAM[1]);
  for (let y = X(56) + 2; y < E(59) - 1; y += 2) b.frow(y, X(55), E(62) - ((y * 5) % 6), CREAM[0]);
  b.fR(X(76), X(54), E(84), E(56), GRAPHITE[1]); b.frow(X(54), X(77), E(83), GRAPHITE[3]); b.frow(X(54) + 1, X(76), E(84), GRAPHITE[2]);
  for (let x = X(77); x < E(83); x += 2) b.fset(x, X(55) + 1, GRAPHITE[0]);
  b.fR(X(80), X(56), X(80) + 1, X(56), hex("#7fe0a8"));
  pot(b, 64, 70, 50, 55, PORCELAIN); foliage(b, [[67, 50, 63, 45, 1.6, 0], [67, 50, 71, 45, 1.6, 0], [67, 50, 67, 44, 1.6, 0]]);
  // Chairs in front of the table: their backs toward us.
  meetChair(b, 50, 62, "back"); meetChair(b, 98, 62, "back");
  rim(b, T);
  return finish(b, [16, 10, 14]);
}
module.exports = { sprintBoard, flowBoard, taskBoard, meetingSet, meetChair, rollingBoard };
