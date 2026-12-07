// The kitchen (round 4): a walnut counter with cupboards and a glass-door drinks fridge, an
// open shelf above on two posts (jars, mugs on hooks, a plant on top), an espresso machine, a
// kettle, snack jars, a fruit bowl, paper towels; a steel side-by-side fridge with magnets and
// notes; a water dispenser with a blue bottle. One light (top left); glass shows what's inside,
// a step dimmer, with a glint.
const { cyl, inset, box, finish, books, foliage, pot, P, Art, Fine, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { WALNUT, HONEY, STEEL, GRAPHITE, MET, CREAM, PORCELAIN, CLAY, LEAF, LAVENDER } = PAL;
const INK = [24, 13, 9];

// A glass jar (units x0..x1, y0..y1) of `fill`: a lid with a lit rim, glass a step lighter at its
// edges, what's inside with its own texture (beans, grains, a level line), a glint down the
// left, a label on some.
function jar(b, x0, y0, x1, y1, fill, { label = false, seed = 0 } = {}) {
  const K = b.K, X0 = x0 * K, X1 = (x1 + 1) * K - 1, Y0 = y0 * K, Y1 = (y1 + 1) * K - 1;
  const G = fromHex("#c9d6e2", -0.2, 0.08, 4), F = fromHex(fill, -0.14, 0.1, 4), rnd = P.rng(seed + 3);
  b.fR(X0, Y0 + 4, X1, Y1, G[1]); b.fcol(X0, Y0 + 5, Y1 - 1, G[2]); b.fcol(X1, Y0 + 5, Y1 - 1, G[0]); b.frow(Y1, X0 + 1, X1 - 1, G[0]);
  const top = Y0 + 8 + (seed % 3);
  b.fR(X0 + 1, top, X1 - 1, Y1 - 1, F[1]); b.frow(top, X0 + 1, X1 - 1, F[2]);
  for (let y = top + 2; y < Y1 - 1; y += 2) for (let x = X0 + 1 + ((y >> 1) % 2); x < X1; x += 2) if (rnd() < 0.7) b.fset(x, y, rnd() < 0.5 ? F[3] : F[0]);
  b.fcol(X0 + 1, Y0 + 5, Y1 - 2, [255, 255, 255], 0.4); b.fcol(X0 + 2, Y0 + 6, Y0 + 9, [255, 255, 255], 0.25);
  if (label) { b.fR(X0 + 2, Y1 - 5, X1 - 2, Y1 - 2, CREAM[2]); b.frow(Y1 - 5, X0 + 2, X1 - 2, CREAM[3]); b.frow(Y1 - 3, X0 + 4, X1 - 4, CREAM[0]); }
  b.fR(X0, Y0, X1, Y0 + 3, MET[2]); b.frow(Y0, X0 + 1, X1 - 1, MET[4]); b.frow(Y0 + 1, X0, X1, MET[3]); b.frow(Y0 + 3, X0, X1, MET[1]);
  for (let x = X0 + 2; x < X1; x += 2) b.fset(x, Y0 + 2, MET[1]);
}
// A mug (units x, y, 4 x 4): shaded as round, a lit rim, the coffee's dark line, a handle one
// fine pixel thin.
function mug(b, x, y, col, side = 1) {
  const K = b.K, R = fromHex(col, -0.16, 0.1, 4), X0 = x * K, X1 = (x + 4) * K - 1, Y0 = y * K;
  cyl(b, x, x + 3, y, y + 3, R);
  b.frow(Y0, X0, X1, R[3]); b.frow(Y0 + 1, X0 + 1, X1 - 1, R[0]);
  const hx = side > 0 ? X1 + 1 : X0 - 1, d = side;
  b.fdots([[hx, Y0 + 2], [hx + d, Y0 + 3], [hx + d, Y0 + 4], [hx + d, Y0 + 5], [hx, Y0 + 6]], R[1]);
}

function counter() {
  const b = new Fine(104, 84), S = WALNUT, K = b.K;
  const X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // The hutch: two posts lit on their left, two boards (a lit lip, the face, a dark underside, a
  // soft shadow under them), a plant and a stack of cookbooks on top.
  for (const px of [2, 99]) { b.fR(X(px), X(12), E(px + 2), E(53), S[2]); b.fcol(X(px), X(12), E(53), S[4]); b.fcol(X(px) + 1, X(12), E(53), S[3]); b.fcol(E(px + 2), X(12), E(53), S[0]); b.fcol(E(px + 2) - 1, X(12), E(53), S[1]); }
  for (const y of [11, 22]) {
    b.fR(X(1), X(y), E(102), E(y + 1), S[2]); b.frow(X(y), X(1), E(102), S[5]); b.frow(X(y) + 1, X(1), E(102), S[4]); b.frow(E(y + 1), X(1), E(102), S[0]);
    b.frow(X(y + 2), X(2) + 2, E(101) - 2, INK, 0.5); b.frow(X(y + 2) + 1, X(2) + 4, E(101) - 4, INK, 0.25);
    for (let x = X(6); x < E(98); x += 23) b.frow(X(y) + 2, x, x + 9, S[3]);
  }
  pot(b, 84, 92, 5, 10, CLAY); foliage(b, [[88, 5, 83, 0, 1.8, 0], [88, 5, 93, 0, 1.8, 0], [88, 5, 88, 0, 1.8, 0]]);
  const CB = fromHex("#6a4f8e", -0.12, 0.1, 4), CO = fromHex("#a27a3c", -0.1, 0.1, 4);
  b.fR(X(10), X(7), E(24), E(10), CB[1]); b.frow(X(7), X(10), E(24), CB[3]); b.frow(X(7) + 1, X(10), E(24), CB[2]); b.fcol(E(24), X(7) + 1, E(10), CREAM[1]); b.frow(X(9), X(12), E(20), CB[0]);
  b.fR(X(12), X(5), E(22), E(6), CO[2]); b.frow(X(5), X(12), E(22), CO[3]); b.fcol(E(22), X(5) + 1, E(6), CREAM[2]); b.frow(E(6), X(12), E(22), CO[0]);
  // Jars along the shelf, labels on some.
  const fills = ["#c07a3a", "#3a2a22", "#e8d9b0", "#8a5a34", "#d7a24a", "#6b3a2a"];
  fills.forEach((f, i) => jar(b, 8 + i * 9, 14, 14 + i * 9, 21, f, { label: i % 2 === 1, seed: i }));
  // Hooks under the shelf, each with a mug hanging by its handle.
  for (let i = 0; i < 5; i++) {
    const x = 64 + i * 7, hx = X(x + 1);
    b.fcol(hx, X(24), X(24) + 2, MET[3]); b.fset(hx + 1, X(24) + 3, MET[2]); b.fset(hx, X(24), MET[5]);
    mug(b, x, 26, ["#efe6d6", "#b9a3e8", "#e9a0b4", "#efe6d6", "#7fb0d9"][i]);
  }
  // The counter top: dark stone, lit along its back edge, a soft reflection, the front edge.
  const T = fromHex("#2b2a30", -0.06, 0.18, 5);
  b.fR(X(0), X(52), E(103), E(55), T[2]); b.frow(X(52), X(0), E(103), T[4]); b.frow(X(52) + 1, X(0), E(103), T[3]);
  for (let x = X(6); x < E(100); x += 31) b.frow(X(53) + 1, x, x + 12, T[3]);
  b.frow(X(55), X(0), E(103), T[3]); b.frow(E(55), X(0), E(103), T[0]);
  // The cupboards: walnut, lit on the left; three doors (recessed panels) with brass bar pulls.
  b.fR(X(1), X(56), E(102), E(82), S[2]); b.fcol(X(1), X(56), E(82), S[4]); b.fcol(X(1) + 1, X(56), E(82), S[3]); b.fcol(E(102), X(56), E(82), S[1]); b.frow(E(82), X(1), E(102), S[0]);
  b.frow(X(56), X(1), E(102), INK, 0.55);
  for (const [x0, x1] of [[3, 24], [26, 47], [49, 70]]) {
    inset(b, x0, 58, x1, 80, S, 2);
    const hx = X(x1 - 3), hy = X(62);
    b.fR(hx, hy, hx + 1, hy + 9, HONEY[3]); b.fcol(hx, hy, hy + 9, HONEY[5]); b.fset(hx, hy, HONEY[6]); b.fcol(hx + 2, hy + 1, hy + 10, S[0], 0.6);
  }
  // The drinks fridge: a steel frame lit on its left, glass on three wire shelves of cans and
  // bottles (each lit on its left, a rim on top), a light along its top, a glint across the glass.
  b.fR(X(73), X(57), E(100), E(81), STEEL[1]); b.frow(X(57), X(73), E(100), STEEL[4]); b.fcol(X(73), X(57) + 1, E(81), STEEL[3]); b.fcol(E(100), X(57) + 1, E(81), STEEL[0]);
  b.fR(X(75), X(59), E(98), E(78), hex("#1d2433")); b.frow(X(59), X(75), E(98), STEEL[0]); b.fcol(X(75), X(59), E(78), STEEL[0]);
  const cans = ["#d9464a", "#e8c24a", "#4a8fd9", "#58b06a", "#efe6d6", "#9a6ad9"], rc = P.rng(4);
  for (const [sy, h] of [[66, 6], [72, 5], [78, 5]]) {
    b.frow(X(sy), X(75), E(98), STEEL[3]); b.frow(X(sy) + 1, X(75), E(98), STEEL[1]);
    for (let x = X(76); x < X(97); ) {
      const R = fromHex(cans[Math.floor(rc() * cans.length)], -0.14, 0.08, 3), bottle = rc() < 0.2, w = bottle ? 4 : 3;
      const top = X(sy) - (h - 1) * K + (bottle ? 3 : 1);
      b.fR(x, top, x + w - 1, X(sy) - 1, R[1]); b.fcol(x, top, X(sy) - 1, R[2]); b.fcol(x + w - 1, top, X(sy) - 1, R[0]);
      if (bottle) { b.fR(x + 1, top - 3, x + 2, top - 1, R[1]); b.fset(x + 1, top - 4, MET[4]); b.fset(x + 2, top - 4, MET[3]); b.frow(top + 3, x, x + w - 1, CREAM[2]); }
      else { b.frow(top, x, x + w - 1, STEEL[4]); b.frow(top + 3, x, x + w - 1, R[2]); }
      x += w + 1;
    }
  }
  b.fR(X(75), X(59), E(98), X(60), hex("#cfe4ff")); b.frow(X(59), X(76), E(97), hex("#f2f8ff")); b.frow(X(60) + 1, X(75), E(98), hex("#cfe4ff"), 0.35);
  for (let i = 0; i < 22; i++) { b.fset(X(78) + i, X(77) - i, [255, 255, 255], 0.2); b.fset(X(78) + i + 2, X(77) - i, [255, 255, 255], 0.1); }
  b.fR(E(97) - 1, X(62), E(97), E(74), STEEL[4]); b.fcol(E(97) - 1, X(62), E(74), STEEL[5]); b.fset(E(97), E(74), STEEL[1]);
  // The espresso machine: graphite, a steel top with cups warming on it, a display (two green
  // lights, an amber one), a round pressure gauge, the group head with a portafilter (its handle
  // out to the left), two spouts over a mug, a drip tray with slots.
  const M = GRAPHITE;
  box(b, 6, 33, 23, 51, M, 1);
  b.fR(X(7), X(33), E(22), E(34), STEEL[4]); b.frow(X(33), X(7), E(22), STEEL[5]); b.frow(E(34), X(7), E(22), STEEL[1]);
  for (const cx of [X(9), X(14)]) { b.fR(cx, X(31) + 1, cx + 5, E(32), PORCELAIN[3]); b.frow(X(31) + 1, cx, cx + 5, PORCELAIN[4]); b.fcol(cx + 5, X(31) + 2, E(32), PORCELAIN[1]); }
  b.fR(X(9), X(37), E(14), E(39), M[0]); b.fset(X(10), X(38), hex("#7fe0a8")); b.fset(X(12), X(38), hex("#7fe0a8")); b.fset(X(14), X(38), hex("#e8c24a"));
  b.frow(E(39), X(9), E(14), M[2]);
  const gx = X(18) + 1, gy = X(38) + 1;
  for (const [dx, dy] of [[-2, -1], [-2, 0], [-2, 1], [2, -1], [2, 0], [2, 1], [-1, -2], [0, -2], [1, -2], [-1, 2], [0, 2], [1, 2]]) b.fset(gx + dx, gy + dy, STEEL[dy < 0 || dx < 0 ? 4 : 2]);
  b.fR(gx - 1, gy - 1, gx + 1, gy + 1, CREAM[3]); b.fset(gx, gy, hex("#d9464a")); b.fset(gx + 1, gy - 1, hex("#d9464a"));
  b.fR(X(12), X(41), E(17), E(42), STEEL[3]); b.frow(X(41), X(12), E(17), STEEL[5]); b.frow(E(42), X(12), E(17), STEEL[1]);
  b.fR(X(5), X(42), X(12) - 1, X(42) + 1, M[0]); b.frow(X(42), X(5), X(12) - 1, M[2]);
  b.fcol(X(13) + 1, X(43), E(44), STEEL[2]); b.fcol(X(16), X(43), E(44), STEEL[2]);
  mug(b, 13, 46, "#efe6d6", -1);
  b.fR(X(9), X(50), E(20), E(51), STEEL[2]); b.frow(X(50), X(9), E(20), STEEL[4]);
  for (let x = X(9) + 2; x < E(20); x += 2) b.fset(x, X(50) + 2, STEEL[0]);
  // A kettle: steel, shaded as round; a handle over its top, a spout, a knob on the lid.
  cyl(b, 27, 35, 43, 51, STEEL);
  b.frow(X(43), X(27) + 1, E(35) - 1, STEEL[5]); b.frow(X(46), X(27), E(35), STEEL[2], 0.6);
  b.fR(X(29), X(41), E(33), E(42), STEEL[2]); b.frow(X(41), X(29), E(33), STEEL[4]); b.frow(E(42), X(29), E(33), STEEL[0]); b.fR(X(31), X(40), X(31) + 1, X(40) + 1, GRAPHITE[1]); b.fset(X(31), X(40), GRAPHITE[3]);
  const arc = [[0, 0], [2, -2], [4, -3], [10, -3], [12, -2], [14, 0]];
  for (let i = 1; i < arc.length; i++) b.fline(X(28) + 1 + arc[i - 1][0], X(41) + arc[i - 1][1], X(28) + 1 + arc[i][0], X(41) + arc[i][1], i < 4 ? GRAPHITE[2] : GRAPHITE[0]);
  b.fdots([[E(35) + 1, X(45)], [E(35) + 2, X(45) + 1], [E(35) + 2, X(46)], [E(35) + 3, X(46)], [E(35) + 3, X(46) + 1], [E(35) + 4, X(46) - 1]], STEEL[2]);
  // A glass fruit bowl: round fruit (lit top left, a stem), the glass in front with its rim.
  const GB = fromHex("#c9d6e2", -0.2, 0.08, 4);
  for (const [fx, fy, col] of [[42, 44, "#d9464a"], [48, 44, "#58b06a"], [45, 43, "#e8c24a"], [51, 45, "#e8823a"], [44, 45, "#d9464a"]]) {
    const R = fromHex(col, -0.16, 0.1, 4), cx = X(fx) + 3, cy = X(fy) + 3;
    for (let y = -3; y <= 2; y++) for (let x = -3; x <= 2; x++) { const d = (x + 0.5) ** 2 + (y + 0.5) ** 2; if (d > 9) continue; b.fset(cx + x, cy + y, band(R, lambert((x + 0.5) / 3, (y + 0.5) / 3, Math.sqrt(Math.max(0.05, 1 - d / 9)), 0.2), cx + x, cy + y, 0)); }
    b.fset(cx - 2, cy - 2, R[3]); b.fset(cx, cy - 4, WALNUT[1]);
  }
  b.fR(X(40), X(47), E(54), E(51), GB[1]); b.frow(X(47), X(40), E(54), GB[3]); b.frow(X(47) + 1, X(40), E(54), GB[2]);
  b.fcol(X(40), X(47), E(50), GB[2]); b.fcol(E(54), X(47), E(50), GB[0]); b.frow(E(51), X(41), E(53), GB[0]); b.fcol(X(41), X(48), E(50), [255, 255, 255], 0.35);
  // Paper towels on a steel holder: the roll (perforations, its edge), the rod's caps.
  cyl(b, 60, 64, 40, 51, PORCELAIN);
  for (let y = X(42); y < E(51); y += 5) b.frow(y, X(60), E(64), PORCELAIN[1], 0.5);
  b.fcol(E(64), X(44), X(49), PORCELAIN[4]); b.fset(E(64) + 1, X(49), PORCELAIN[3]);
  b.fR(X(61), X(39), E(63), E(39), MET[2]); b.frow(X(39), X(61), E(63), MET[4]); b.fR(X(61), X(52), E(63), E(52), MET[2]); b.frow(X(52), X(61), E(63), MET[3]);
  // A bread box: its rolled lid (lit lines), a small handle.
  const BB = fromHex("#d6c19a", -0.12, 0.08, 4);
  b.fR(X(68), X(46), E(75), E(51), BB[1]); b.frow(X(46), X(68) + 1, E(75) - 1, BB[3]); b.fcol(X(68), X(46) + 1, E(51), BB[2]); b.fcol(E(75), X(46) + 1, E(51), BB[0]);
  for (let y = X(46) + 2; y < X(49); y += 2) b.frow(y, X(68) + 1, E(75) - 1, BB[2]);
  b.frow(X(49), X(68), E(75), BB[0]); b.fR(X(71), X(49) + 2, X(72) + 1, X(49) + 2, MET[3]);
  rim(b, S);
  finish(b, [20, 11, 8], [1, 102, 83, 0.55, 1]);
  glow(b, 87, 70, 13, 11, hex("#cfe4ff"), 0.06, true);
  return b;
}

function fridge() {
  const b = new Fine(38, 78), S = STEEL, K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // Brushed steel: a soft diagonal sheen, faint vertical brushing, lit top and left edges; two
  // doors split down the middle with long bar handles.
  b.each(1, 2, 36, 74, (x, y, fx, fy) => { const d = x - (y - 2) * 0.35; b.fset(fx, fy, d > 2 && d < 7 ? S[4] : S[3]); });
  for (let x = X(3); x < E(35); x += 7) for (let y = X(6) + (x * 5) % 23; y < E(70); y += 41) b.fcol(x, y, y + 12, S[4], 0.3);
  b.frow(X(2), X(1), E(36), S[5]); b.frow(X(2) + 1, X(1), E(36), S[4]);
  b.fcol(X(1), X(2) + 1, E(74), S[4]); b.fcol(E(36), X(2) + 1, E(74), S[1]); b.fcol(E(36) - 1, X(2) + 1, E(74), S[2]);
  b.fcol(E(18) - 1, X(3), E(73), S[1]); b.fcol(E(18), X(3), E(73), S[0]); b.fcol(X(19), X(3), E(73), S[0]); b.fcol(X(19) + 1, X(3), E(73), S[4]);
  for (const hx of [X(15) + 1, X(22)]) {
    b.fR(hx, X(18), hx + 2, E(50), S[1]); b.fcol(hx, X(18), E(50), S[5]); b.fcol(hx + 1, X(18), E(50), S[3]);
    for (const hy of [X(18) - 2, E(50) + 1]) b.fR(hx, hy, hx + 2, hy + 1, S[2]);
    b.fcol(hx + 3, X(18) + 1, E(50) + 1, S[1], 0.6);
  }
  // The dispenser on the left door: a dark recess (lit lip below), a blue status light and a
  // small display, the lever, the drip grille.
  b.fR(X(5), X(14), E(12), E(26), GRAPHITE[0]); b.frow(X(14), X(5), E(12), GRAPHITE[1]); b.frow(E(26), X(5), E(12), S[4]);
  b.fR(X(6), X(15), E(11), X(15) + 1, hex("#1b2a44")); b.frow(X(15), X(6) + 1, X(7), hex("#5aa8ff")); b.fR(X(9), X(15), X(9) + 4, X(15), hex("#9fd8ff"));
  b.fR(X(8), X(18), X(8) + 2, E(21), S[2]); b.fcol(X(8), X(18), E(21), S[4]);
  b.fR(X(7), X(24), E(10), E(25), GRAPHITE[2]); for (let x = X(7) + 1; x < E(10); x += 2) b.fset(x, X(24) + 1, GRAPHITE[0]);
  // Notes and magnets on the right door: a list (lines of writing), a lilac note, a photo (a
  // little landscape), a green magnet.
  const note = (x, y, w, h, col) => { const R = fromHex(col, -0.12, 0.06, 3); b.fR(X(x), X(y), E(x + w - 1), E(y + h - 1), R[1]); b.frow(X(y), X(x), E(x + w - 1), R[2]); b.frow(E(y + h - 1) + 1, X(x) + 1, E(x + w - 1) + 1, S[1]); b.fcol(E(x + w - 1) + 1, X(y) + 1, E(y + h - 1), S[1]); return R; };
  const N1 = note(24, 12, 7, 8, "#f1d36b"); for (let y = X(14); y < E(19); y += 3) b.frow(y, X(25), E(29) - (y % 4), N1[0]);
  b.fR(X(27), X(12) - 1, X(27) + 1, X(12) + 1, hex("#d9464a")); b.fset(X(27), X(12) - 1, hex("#ff8a80"));
  const N2 = note(25, 24, 8, 6, "#cdb7f0"); b.frow(X(26) + 1, X(27), E(31), N2[0]); b.frow(X(28) - 1, X(27), E(30), N2[0]);
  b.fR(X(28), X(24) - 1, X(28) + 1, X(24) + 1, hex("#4a8fd9")); b.fset(X(28), X(24) - 1, hex("#9fd0ff"));
  note(23, 34, 6, 7, "#efe6d6");
  b.fR(X(24), X(35), E(27), E(38), hex("#7fb0d9")); b.frow(X(37), X(24), E(27), hex("#58b06a")); b.fR(X(24), X(38), E(27), E(38), hex("#3f7a4a"));
  b.fdots([[X(25) + 1, X(36)], [X(26), X(36)], [X(26) + 1, X(35) + 1]], hex("#f1d36b"));
  b.fR(X(31), X(40), E(32), E(41), hex("#58b06a")); b.fset(X(31), X(40), hex("#9ce0a8")); b.fset(E(32), E(41), hex("#2f7a46"));
  // The grille at the foot, the feet.
  b.fR(X(3), X(70), E(34), E(74), GRAPHITE[0]); b.frow(X(70), X(3), E(34), GRAPHITE[2]);
  for (let x = X(4); x < E(33); x += 2) b.fcol(x, X(71), E(73), GRAPHITE[1]);
  b.fR(X(4), X(75), E(6), E(76), MET[0]); b.fR(X(31), X(75), E(33), E(76), MET[0]); b.frow(X(75), X(4), E(6), MET[2]); b.frow(X(75), X(31), E(33), MET[2]);
  rim(b, S);
  return finish(b, [18, 18, 24], [1, 36, 77, 0.55, 1]);
}

function cooler() {
  const b = new Fine(24, 66), K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1, WATER = fromHex("#5aa8e0", -0.2, 0.14, 5), PL = PORCELAIN;
  // The bottle: blue, shaded as round; its shoulders, ribs (a lit line over a dark one), the
  // water's level with an air gap above, a glint; the neck into the cooler.
  cyl(b, 5, 18, 2, 18, WATER, { lo: 0.15 });
  b.fR(X(5), X(2), E(18), X(4) - 1, WATER[3]);
  for (let x = X(5); x <= E(18); x++) { b.fset(x, X(4), WATER[4], 0.45); }
  b.fclear([[X(5), X(2)], [X(5) + 1, X(2)], [X(5), X(2) + 1], [E(18), X(2)], [E(18) - 1, X(2)], [E(18), X(2) + 1]]);
  b.frow(X(1), X(7), E(16), WATER[2]); b.frow(X(1) + 1, X(6), E(17), WATER[3]); b.frow(X(0), X(9), E(14), WATER[3]); b.frow(X(0) + 1, X(8), E(15), WATER[2]);
  for (const y of [6, 11, 16]) { b.frow(X(y), X(5), E(18), WATER[1]); b.frow(X(y) + 1, X(5), E(18), WATER[3]); }
  b.fcol(X(7), X(3), E(15), WATER[4]); b.fcol(X(7) + 1, X(5), X(9), [255, 255, 255], 0.45);
  b.fR(X(8), X(19), E(15), E(20), WATER[1]); b.frow(X(19), X(8), E(15), WATER[2]);
  // The body: white, lit left; a dark panel with the taps (red hot, blue cold; each a lit cap),
  // the drip tray's grille, a cupboard door with a small handle; the base.
  b.fR(X(4), X(21), E(19), E(62), PL[3]); b.fcol(X(4), X(21) + 1, E(62), PL[4]); b.frow(X(21), X(4), E(19), PL[4]);
  b.fcol(E(19), X(21) + 1, E(62), PL[1]); b.fcol(E(19) - 1, X(21) + 1, E(62), PL[2]);
  b.frow(X(21) + 2, X(5), E(18), PL[2]);
  b.fR(X(6), X(26), E(17), E(33), GRAPHITE[1]); b.frow(X(26), X(6), E(17), GRAPHITE[0]); b.fcol(X(6), X(26), E(33), GRAPHITE[0]); b.frow(E(33), X(6), E(17), GRAPHITE[2]);
  for (const [tx, col] of [[X(8), "#d9464a"], [X(14), "#4a8fd9"]]) {
    const R = fromHex(col, -0.14, 0.12, 4);
    b.fR(tx, X(28), tx + 3, X(28) + 2, R[1]); b.frow(X(28), tx, tx + 3, R[3]); b.fset(tx, X(28), R[3]);
    b.fR(tx + 1, X(28) + 3, tx + 2, X(28) + 5, MET[3]); b.fset(tx + 1, X(28) + 3, MET[5]);
  }
  b.fR(X(7), X(34), E(16), E(35), MET[2]); b.frow(X(34), X(7), E(16), MET[4]); for (let x = X(7) + 1; x < E(16); x += 2) b.fset(x, X(34) + 2, MET[0]);
  inset(b, 6, 40, 17, 60, PL, 2); b.fR(X(15), X(50), X(15) + 1, X(50) + 3, MET[2]); b.fset(X(15), X(50), MET[4]);
  b.fR(X(5), X(63), E(18), E(64), MET[1]); b.frow(X(63), X(5), E(18), MET[3]);
  rim(b, PL);
  return finish(b, [22, 20, 22], [3, 20, 65, 0.5, 1]);
}
module.exports = { counter, fridge, cooler, jar, mug };
