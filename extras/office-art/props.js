// The rest of the props, refined the same way (sizes fixed: office.js lays them out): hue-shifted
// ramps per material, one light (top left), recessed panels shadowed top-left and lit
// bottom-right, round things shaded as round, outlines from each part's own dark.
const { P, Art, Fine, ramp, band, lambert, selout, rim, shadow, glow, hex, closeHoles } = require("./lib.js");
const { pillow } = require("./sofa.js");
const { Canvas, INK } = require("./people.js");
const WALNUT = ramp(6, { hue: 20, shift: 14, sat: 0.42, satDrop: 0.3, light: [0.09, 0.42] });
const HONEY = ramp(6, { hue: 27, shift: 13, sat: 0.5, satDrop: 0.3, light: [0.3, 0.72] });
const MET = ramp(6, { hue: 222, shift: 10, sat: 0.12, satDrop: 0.2, light: [0.05, 0.34] });
const AL = ramp(5, { hue: 214, shift: 8, sat: 0.07, satDrop: 0.2, light: [0.3, 0.78] });
const STEEL = ramp(5, { hue: 212, shift: 8, sat: 0.09, satDrop: 0.2, light: [0.4, 0.86] });
const CREAM = ramp(4, { hue: 40, shift: 10, sat: 0.22, light: [0.6, 0.92] });
const LEAF = ramp(6, { hue: 116, shift: 34, sat: 0.46, satDrop: 0.3, light: [0.1, 0.5] });
const CLAY = ramp(4, { hue: 18, shift: 12, sat: 0.5, light: [0.26, 0.56] });
const SLATE = ramp(5, { hue: 214, shift: 10, sat: 0.1, satDrop: 0.2, light: [0.16, 0.56] });
const FABRIC = ramp(5, { hue: 238, shift: 8, sat: 0.08, satDrop: 0.2, light: [0.09, 0.3] });
const fromHex = (h0, lo = -0.12, hi = 0.12, n = 4) => { const [h, s, l] = P.toHsl(hex(h0)); return P.hueRamp(n, { hue: h, sat: s, shift: 12, satDrop: 0.25, light: [Math.max(0.04, l + lo), Math.min(0.9, l + hi)] }).map(P.unpack); };
const cyl = (b, x0, x1, y0, y1, rmp, { lo = 0.1, hi = 1, hard = false } = {}) => {
  for (let x = x0; x <= x1; x++) { const u = (x - x0 + 0.5) / (x1 - x0 + 1) * 2 - 1, v = lo + (hi - lo) * lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25);
    for (let y = y0; y <= y1; y++) b.set(x, y, hard ? rmp[Math.max(0, Math.min(rmp.length - 1, Math.round(v * (rmp.length - 1))))] : band(rmp, v, x, y, 0.22)); }
};
// A recessed panel: the frame's inner top/left edges in shadow, bottom/right catching the light.
const inset = (b, x0, y0, x1, y1, R, base = 1) => {
  b.R(x0, y0, x1, y1, R[base]); b.row(y0, x0, x1, R[base - 1]); b.col(x0, y0, y1, R[base - 1]);
  b.row(y1, x0 + 1, x1, R[base + 1]); b.col(x1, y0 + 1, y1, R[base + 1]);
};
const finish = (b, deep, sh) => { selout(b, { deep, lit: 0.26, dark: 0.12 }); closeHoles(b, deep); if (sh) shadow(b, ...sh); return b; };

const BOOKS = ["#2f3f5c", "#2f4d3c", "#6b2d2b", "#a27a3c", "#3c6767", "#4a4a53", "#c8b58c", "#5a3a5e", "#7a4a2a", "#8a3f3a"].map((h) => fromHex(h, -0.1, 0.1, 4));
function books(b, rnd, x0, x1, bottom, height) {
  let x = x0;
  while (x <= x1) {
    const w = rnd() < 0.45 ? 1 : 2;
    if (x + w - 1 > x1) break;
    const R = BOOKS[Math.floor(rnd() * BOOKS.length)], h = height - Math.floor(rnd() * 3), top = bottom - h + 1;
    b.R(x, top, x + w - 1, bottom, R[1]);
    b.col(x, top, bottom, w === 2 ? R[2] : R[1]);                    // the spine's side toward the light
    b.row(top, x, x + w - 1, R[3]);                                  // its top, facing up
    if (h > 5) b.row(top + 2, x, x + w - 1, R[w === 2 ? 3 : 2]);     // a band on the spine
    b.set(x + w - 1, bottom, R[0]);
    if (rnd() < 0.12 && x + w + 2 <= x1) x += 1;                     // a gap, one leaning
    x += w;
  }
}
function bookshelf() {
  const rnd = P.rng(3), b = new Art(38, 58), S = WALNUT;
  b.R(1, 6, 36, 56, S[2]);
  b.row(6, 1, 36, S[4]); b.row(7, 2, 35, S[3]);                        // the top, lit
  b.col(1, 7, 56, S[3]); b.col(2, 8, 56, S[2]); b.col(35, 8, 56, S[1]); b.col(36, 7, 56, S[1]);
  b.R(3, 8, 34, 49, S[0]);                                             // the back, in shadow
  for (const y of [8, 19, 30, 41]) b.row(y, 3, 34, [20, 11, 8]);       // deeper under each board
  for (const y of [18, 29, 40]) { b.row(y, 2, 35, S[3]); b.row(y + 1, 3, 34, S[1]); }
  books(b, rnd, 4, 24, 17, 8);
  b.R(26, 12, 33, 17, MET[2]); b.row(12, 26, 33, MET[4]); b.col(26, 13, 17, MET[3]); b.col(33, 13, 17, MET[1]);   // a small radio
  b.R(28, 14, 31, 15, CREAM[2]); b.set(28, 14, CREAM[3]);
  books(b, rnd, 4, 33, 28, 8);
  b.R(4, 32, 12, 39, CLAY[1]); b.row(32, 4, 12, CLAY[3]); b.col(4, 33, 39, CLAY[2]); b.col(12, 33, 39, CLAY[0]);   // a clay box
  books(b, rnd, 14, 33, 39, 8);
  books(b, rnd, 4, 20, 48, 7);
  for (const [lx, ly, k] of [[26, 45, 3], [27, 44, 4], [28, 44, 3], [29, 45, 2], [30, 45, 2], [25, 46, 2], [26, 46, 3], [27, 45, 3], [28, 45, 2], [29, 46, 1], [31, 46, 1], [24, 46, 1], [27, 46, 2], [28, 46, 1], [30, 46, 1]]) b.set(lx, ly, LEAF[k]);
  b.R(26, 47, 30, 49, CLAY[1]); b.row(47, 26, 30, CLAY[3]); b.col(30, 48, 49, CLAY[0]);
  inset(b, 3, 50, 18, 55, S, 2); inset(b, 19, 50, 34, 55, S, 2);    // cupboard doors
  b.dots([[16, 52], [21, 52]], HONEY[4]);
  b.R(24, 1, 30, 5, SLATE[2]); b.row(1, 23, 31, SLATE[4]); b.col(24, 2, 5, SLATE[3]); b.col(30, 2, 5, SLATE[1]);  // a plant on top
  b.dots([[25, 0], [27, 0], [29, 0], [24, 0], [30, 0]], LEAF[3]); b.dots([[26, 0], [28, 0]], LEAF[4]);
  rim(b, S);
  return finish(b, [26, 14, 7], [1, 37, 57, 0.55, 1]);
}
function rack(ledsOut = []) {
  const rnd = P.rng(5), b = new Fine(26, 58), M = MET, K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // A server cabinet: a dark steel case lit along its top and left, rails with screw holes, units
  // stacked in it (a lit top edge, drive bays with handles, a row of status lights in each, a vent
  // grille), the feet. `ledsOut` gets every status light (fine x, y, color) for the blinking layer.
  b.fR(X(1), X(2), E(24), E(55), M[0]); b.frow(X(2), X(1), E(24), M[4]); b.frow(X(2) + 1, X(1), E(24), M[3]); b.fcol(X(1), X(2) + 1, E(55), M[3]); b.fcol(X(1) + 1, X(2) + 2, E(55), M[2]); b.fcol(E(24), X(2) + 1, E(55), M[0]);
  b.fR(X(3), X(4), E(22), E(53), M[1]);
  for (const rx of [X(3), E(22) - 1]) { b.fcol(rx, X(4), E(53), M[2]); b.fcol(rx + 1, X(4), E(53), M[1]); for (let y = X(4) + 2; y < E(53); y += 4) b.fset(rx + (rx < X(10) ? 0 : 1), y, M[0]); }
  const leds = [[88, 224, 139], [88, 224, 139], [79, 209, 193], [229, 178, 79], [47, 90, 62], [47, 90, 62]];
  for (let y = 4; y < 52; y += 4) {
    const Y = X(y), F = X(5), L = E(20);
    b.fR(F, Y, L, Y + 6, M[1]); b.frow(Y, F, L, M[3]); b.frow(Y + 6, F, L, M[0]); b.frow(Y + 7, X(3), E(22), M[0]);
    b.fcol(F, Y + 1, Y + 5, M[2]); b.fcol(L, Y + 1, Y + 5, M[0]);
    // Drive bays on the left: a face lit at its top, a tiny handle; the lights over them.
    for (let x = F + 2; x < X(12); x += 4) { b.fR(x, Y + 2, x + 2, Y + 5, M[2]); b.frow(Y + 2, x, x + 2, M[3]); b.fset(x + 1, Y + 4, M[0]); }
    for (let x = F + 3; x < X(12) - 1; x += 3) if (rnd() < 0.6) { const col = leds[Math.floor(rnd() * leds.length)]; b.fset(x, Y + 1, col); b.fset(x + 1, Y + 1, col); ledsOut.push([x, Y + 1, col]); }
    // The vent grille on the right.
    for (let x = X(14); x < E(19); x += 2) b.fcol(x, Y + 2, Y + 4, M[0]);
  }
  b.fR(X(3), X(56), E(4), E(56), M[0]); b.fR(X(21), X(56), E(22), E(56), M[0]); b.frow(X(56), X(3), E(4), M[2]); b.frow(X(56), X(21), E(22), M[2]);
  rim(b, M);
  finish(b, [6, 7, 10], [1, 25, 57, 0.6, 1]);
  for (const [x, y, col] of ledsOut) { b.fset(x, y + 1, col, 0.18); b.fset(x + 1, y + 1, col, 0.18); }                    // the lights glow a little (still)
  return b;
}
function whiteboard() {
  const b = new Art(46, 56), BOARD = ramp(4, { hue: 44, shift: 10, sat: 0.12, satDrop: 0.3, light: [0.8, 0.94] });
  b.R(1, 2, 44, 33, AL[2]); b.row(2, 1, 44, AL[4]); b.col(1, 3, 33, AL[3]); b.row(33, 2, 44, AL[1]); b.col(44, 3, 32, AL[1]);
  b.R(2, 3, 43, 32, BOARD[2]);
  for (let y = 3; y <= 32; y++) for (let x = 2; x <= 43; x++) { const d = x + y * 0.6; if (d > 12 && d < 19) b.set(x, y, BOARD[3]); }  // a sheen on the gloss
  b.row(3, 2, 43, BOARD[1]); b.col(2, 4, 32, BOARD[1]); b.row(32, 3, 43, BOARD[1]);
  const blue = hex("#6f8199"), red = hex("#b85a4a"), green = hex("#4f7d5c"), gray = hex("#8a8f98");
  for (const [bx0, by0, bx1, by1] of [[5, 6, 13, 11], [21, 6, 30, 11], [21, 18, 30, 23]]) { b.row(by0, bx0, bx1, blue); b.row(by1, bx0, bx1, blue); b.col(bx0, by0, by1, blue); b.col(bx1, by0, by1, blue); }
  b.row(8, 14, 20, blue); b.dots([[19, 7], [19, 9]], blue); b.col(25, 12, 17, blue); b.dots([[24, 16], [26, 16]], blue);
  for (const [y, a, c] of [[16, 5, 14], [19, 5, 12], [22, 5, 15], [26, 5, 11]]) b.row(y, a, c, gray);
  b.row(28, 5, 14, red);
  b.line(34, 7, 35, 8, green); b.line(35, 8, 36, 9, green); b.line(36, 9, 39, 6, green);
  b.row(14, 34, 40, gray); b.row(17, 34, 39, gray); b.row(20, 34, 41, gray);
  b.row(34, 3, 42, AL[1]); b.row(35, 4, 41, AL[0]);                     // the tray, markers in it
  b.dots([[6, 34], [7, 34], [9, 34], [10, 34]], red); b.dots([[13, 34], [14, 34]], blue);
  b.col(8, 36, 52, AL[2]); b.col(37, 36, 52, AL[2]);
  b.row(53, 3, 13, AL[1]); b.row(53, 32, 42, AL[1]); b.row(53, 4, 12, AL[2]); b.row(53, 33, 41, AL[2]);
  b.dots([[3, 54], [13, 54], [32, 54], [42, 54]], MET[1]);
  rim(b, AL);
  return finish(b, [16, 17, 22], [2, 43, 55, 0.5, 1]);
}
function floorLamp() {
  const b = new Art(22, 58), SH = ramp(5, { hue: 38, shift: 12, sat: 0.55, satDrop: 0.3, light: [0.36, 0.84] }), BR = ramp(4, { hue: 30, shift: 10, sat: 0.2, light: [0.1, 0.34] });
  const rows = [[2, 7, 14], [3, 6, 15], [4, 6, 15], [5, 6, 15], [6, 6, 15], [7, 6, 15], [8, 6, 15], [9, 6, 15], [10, 5, 16], [11, 5, 16], [12, 5, 16]];
  // A drum lit from inside: one glow, a step brighter low down (the bulb), a step darker where
  // it turns away at its sides (the right more, away from the room's light).
  for (const [y, x0, x1] of rows) for (let x = x0; x <= x1; x++) {
    let k = y >= 10 ? 3 : 2;
    if (x === x1 || (x === x1 - 1 && y < 10)) k -= 1; else if (x === x0) k -= y >= 10 ? 0 : 1;
    b.set(x, y, SH[k]);
  }
  b.row(2, 7, 14, SH[1]); b.row(13, 8, 13, [255, 240, 196]);
  b.col(10, 14, 53, BR[2]); b.col(11, 14, 53, BR[0]);
  b.R(6, 54, 15, 55, BR[1]); b.row(54, 7, 14, BR[3]); b.set(6, 55, BR[0]);
  finish(b, [18, 12, 7], [5, 16, 56, 0.45, 1]);
  glow(b, 10.5, 8, 10, 8, hex("#ffd28a"), 0.24);
  glow(b, 10.5, 56, 10.5, 1.8, hex("#ffcf7a"), 0.28);
  return b;
}
function cooler() {
  const b = new Art(20, 50), WATER = ramp(5, { hue: 188, shift: 14, sat: 0.42, satDrop: 0.3, light: [0.34, 0.8] }), PL = ramp(5, { hue: 42, shift: 8, sat: 0.1, satDrop: 0.3, light: [0.5, 0.88] });
  cyl(b, 5, 14, 1, 11, WATER, { lo: 0.15, hard: true }); b.col(7, 2, 10, WATER[4]);
  b.row(0, 6, 13, WATER[2]); b.row(0, 6, 9, WATER[3]); b.row(12, 5, 14, WATER[1]);
  b.R(4, 13, 15, 47, PL[3]); b.col(4, 14, 47, PL[4]); b.row(13, 4, 15, PL[4]); b.col(15, 14, 47, PL[1]); b.col(14, 14, 47, PL[2]);
  b.R(6, 17, 13, 19, MET[1]); b.row(17, 6, 13, MET[0]);
  b.dots([[7, 20], [12, 20]], hex("#e5534b")); b.dots([[8, 20], [11, 20]], hex("#5b8def"));
  b.row(30, 5, 14, PL[2]); b.row(31, 5, 14, PL[4]);
  b.row(47, 4, 15, PL[1]);
  rim(b, PL); rim(b, WATER);
  return finish(b, [22, 20, 18], [3, 16, 49, 0.5, 1]);
}
function coffee() {
  const b = new Art(40, 52), S = WALNUT, H = HONEY, M = MET;
  b.R(1, 24, 38, 49, S[2]);                                          // the cabinet
  b.row(24, 1, 38, H[4]); b.R(1, 25, 38, 26, H[2]); b.row(26, 1, 38, H[1]);   // the counter: lit edge, its front
  b.col(1, 27, 49, S[3]); b.col(38, 27, 49, S[1]);
  inset(b, 3, 29, 18, 47, S, 2); inset(b, 21, 29, 36, 47, S, 2);
  b.dots([[16, 38], [23, 38]], H[5]);
  b.row(49, 1, 38, S[0]);
  b.R(4, 8, 17, 23, M[1]); b.row(8, 4, 17, M[3]); b.col(4, 9, 23, M[2]); b.col(17, 9, 23, M[0]);   // the machine
  b.R(6, 11, 15, 13, M[0]); b.dots([[7, 12], [9, 12]], [88, 224, 139]);
  b.R(8, 16, 13, 17, M[0]); b.row(16, 8, 13, M[2]);
  cyl(b, 9, 12, 19, 23, CREAM, { hard: true }); b.row(19, 9, 12, [74, 43, 23]);
  const PINK = fromHex("#d9649a"), BLUE = fromHex("#5b8def");
  cyl(b, 21, 24, 18, 23, PINK, { hard: true }); b.row(18, 21, 24, PINK[3]);
  cyl(b, 26, 29, 19, 23, BLUE, { hard: true }); b.row(19, 26, 29, BLUE[3]);
  cyl(b, 31, 36, 15, 23, STEEL, { lo: 0.05, hard: true }); b.row(15, 32, 35, STEEL[4]); b.dots([[30, 18], [30, 19]], STEEL[1]);  // a kettle
  rim(b, H); rim(b, M);
  finish(b, [23, 13, 8], [1, 38, 50, 0.55, 1]);
  glow(b, 10, 14, 7, 4, hex("#78e2d6"), 0.1);
  return closeHoles(b, [23, 13, 8]);
}
function meeting() {
  const b = new Art(120, 56), RUG = ramp(5, { hue: 9, shift: 14, sat: 0.46, satDrop: 0.3, light: [0.12, 0.46] }), W = HONEY;
  b.R(8, 22, 111, 52, RUG[0]); b.R(10, 23, 109, 51, RUG[3]); b.R(12, 25, 107, 49, RUG[1]);   // border, band, field
  for (let y = 28; y < 48; y += 5) for (let x = 16 + (y % 10); x < 104; x += 10) b.dots([[x, y], [x - 1, y + 1], [x + 1, y + 1], [x, y + 2]], RUG[2]);
  for (let y = 23; y < 52; y += 2) { b.set(7, y, CREAM[1]); b.set(112, y, CREAM[1]); }
  // Two chairs behind the table (their padded backs), one each side (seen from the side).
  for (const cx of [44, 76]) { pillow(b, cx - 6, 10, cx + 6, 19, FABRIC, { lo: 0.2, hi: 1 }); b.row(20, cx - 6, cx + 6, FABRIC[0]); }
  for (const [x0, back] of [[20, 20], [92, 98]]) {
    b.R(back, 26, back + 2, 37, FABRIC[1]); b.col(back, 26, 37, FABRIC[2]); b.row(26, back, back + 2, FABRIC[3]);
    b.R(x0, 32, x0 + 8, 34, FABRIC[2]); b.row(32, x0, x0 + 8, FABRIC[3]); b.row(34, x0, x0 + 8, FABRIC[1]);
    b.col(x0 + 4, 35, 38, FABRIC[0]);
  }
  // The table: its foot, its edge in shade, the top lit along its far-left rim; grain; things on it.
  b.R(56, 37, 64, 46, WALNUT[1]); b.col(56, 37, 46, WALNUT[2]);
  // Its shadow on the rug: a soft oval under the top (see-through), mostly hidden by it.
  for (let y = 33; y <= 44; y++) for (let x = 30; x <= 92; x++) if (((x - 62) / 27) ** 2 + ((y - 38.5) / 5.5) ** 2 <= 1) b.set(x, y, [10, 5, 4], 0.3);
  for (let y = 18; y <= 41; y++) for (let x = 30; x <= 90; x++) {
    const e = ((x - 60) / 28) ** 2 + ((y - 30) / 10) ** 2, t = ((x - 60) / 28) ** 2 + ((y - 29) / 9.5) ** 2;
    if (t <= 1) {
      const i = ((x - 60) / 25) ** 2 + ((y - 28) / 7.5) ** 2;
      let k = i <= 1 ? 3 : 2;
      if (t > 0.72) {                                                    // the rim: lit where it faces the light
        const nx = (x - 60) / 784, ny = (y - 29) / 90.25, n = Math.hypot(nx, ny) || 1, f = (nx * -0.55 + ny * -0.65) / n;
        if (f > 0.35) k = 4; else if (f < -0.45) k = 1;
      }
      b.set(x, y, W[k]);
    } else if (e <= 1) b.set(x, y, WALNUT[2]);
  }
  for (const [x, y, n] of [[40, 29, 7], [66, 32, 8], [52, 26, 5], [71, 25, 4]]) b.row(y, x, x + n, W[2]);
  b.R(46, 26, 49, 29, CREAM[2]); b.col(46, 26, 29, CREAM[3]); b.row(26, 46, 49, [74, 43, 23]);
  b.R(64, 27, 71, 30, CREAM[3]); b.row(29, 65, 70, CREAM[1]); b.row(27, 65, 69, CREAM[1]);
  b.R(55, 22, 63, 26, MET[1]); b.row(22, 55, 63, MET[3]); b.col(55, 23, 26, MET[2]);
  rim(b, W); rim(b, FABRIC);
  finish(b, [22, 11, 7], [8, 111, 53, 0.45, 1]);
  glow(b, 60, 28, 18, 5, hex("#ffd28a"), 0.14, true);
  return b;
}
// Speech bubbles: the same shapes and signs on the fine grid: a rounded body lit along its top,
// a step down along its bottom (it reads round), a tail, the dark outline one fine pixel thin
// (they're signals: they must read at a glance), the signs drawn in strokes two pixels wide.
function bubble(kind, dots = 3) {
  const b = new Fine(18, 15), fill = hex({ think: "#f7f5f0", tired: "#f7f5f0", alert: "#f08a5d", error: "#e5534b", done: "#4ad07f" }[kind]);
  const [h, s, l] = P.toHsl(fill), lo = P.hsl((h + (h < 60 || h > 240 ? -6 : 6) + 360) % 360, Math.min(1, s + 0.04), l - 0.08), hi = P.hsl(h, Math.max(0, s - 0.1), Math.min(0.97, l + 0.1));
  const X0 = 1, Y0 = 1, X1 = 34, Y1 = 19, R = 4;
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const ex = x < X0 + R ? X0 + R - x : x > X1 - R ? x - (X1 - R) : 0, ey = y < Y0 + R ? Y0 + R - y : y > Y1 - R ? y - (Y1 - R) : 0;
    if (ex && ey && ex * ex + ey * ey > R * R + 1) continue;
    b.fset(x, y, y >= Y1 - 1 || (x >= X1 - 1 && y > Y0 + 8) ? lo : fill);
  }
  b.frow(Y0 + 1, X0 + 4, X1 - 5, hi); b.fdots([[X0 + 2, Y0 + 3], [X0 + 3, Y0 + 2]], hi);
  // The tail: down and to the left.
  for (const [y, x0, x1] of [[20, 6, 11], [21, 5, 9], [22, 4, 7], [23, 3, 5], [24, 2, 3]]) b.frow(y, x0, x1, y > 21 ? lo : fill);
  const ink = hex("#14130f"), white = [255, 255, 255];
  const stroke = (pts, c) => { for (let i = 1; i < pts.length; i++) { b.fline(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c); b.fline(pts[i - 1][0] + 1, pts[i - 1][1], pts[i][0] + 1, pts[i][1], c); b.fline(pts[i - 1][0], pts[i - 1][1] + 1, pts[i][0], pts[i][1] + 1, c); } };
  if (kind === "think") for (const x of [9, 17, 25].slice(0, dots)) { b.fR(x - 1, 9, x + 2, 11, ink); b.fR(x, 8, x + 1, 12, ink); }
  else if (kind === "alert") { b.fR(16, 4, 19, 6, white); b.fR(16, 7, 19, 11, white); b.fclear([]); b.frow(11, 17, 18, white); b.fR(17, 12, 18, 12, white); b.fR(16, 14, 19, 16, white); b.fdots([[16, 4], [19, 4], [16, 16], [19, 16]], fill); }
  else if (kind === "error") { stroke([[12, 5], [22, 15]], white); stroke([[22, 5], [12, 15]], white); }
  else if (kind === "done") { stroke([[9, 10], [13, 14], [24, 4]], ink); b.fline(9, 11, 13, 15, ink); }
  else if (kind === "tired") { const pts = []; for (let x = 6; x <= 29; x++) pts.push([x, Math.round(10 + Math.sin((x - 6) / 23 * Math.PI * 2) * 2.5)]); for (const [x, y] of pts) { b.fset(x, y, ink); b.fset(x, y + 1, ink); } }
  // The dark outline (4 neighbours).
  const add = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!(b.at(x, y) >>> 24) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (b.at(x + dx, y + dy) >>> 24) === 255)) add.push([x, y]);
  for (const [x, y] of add) b.fset(x, y, hex("#0f0c0b"));
  return b;
}
// Zzz over a sleeper: a big Z and a small one in lavender, strokes two pixels wide, an outline.
function zzz() {
  const b = new Fine(16, 15), z = hex("#c1b5e8"), z2 = hex("#9c8fd0");
  const Z = (x0, y0, w, h, c) => { b.fR(x0, y0, x0 + w - 1, y0 + 1, c); b.fR(x0, y0 + h - 2, x0 + w - 1, y0 + h - 1, c);
    for (let i = 0; i <= h - 4; i++) { const x = Math.round(x0 + w - 2 - (w - 2) * i / (h - 4)); b.fR(x, y0 + 2 + i, x + 1, y0 + 2 + i, c); } };
  Z(17, 1, 12, 11, z); b.frow(1, 17, 27, hex("#e4dcfb"));
  Z(5, 15, 9, 8, z2); b.frow(15, 5, 12, z);
  const add = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (!(b.at(x, y) >>> 24) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (b.at(x + dx, y + dy) >>> 24) === 255)) add.push([x, y]);
  for (const [x, y] of add) b.fset(x, y, hex("#1a1426"));
  return b;
}
module.exports = { bookshelf, rack, whiteboard, floorLamp, cooler, coffee, meeting, bubble, zzz, HONEY, WALNUT };
