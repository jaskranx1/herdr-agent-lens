// More of a real office: a printer, a filing cabinet, a coat rack, a fridge, a snake plant and a
// waste bin; and the small parts the app animates (steam over a hot drink, the server rack's
// activity lights, a screen's light on a working face, a blink). Same rules as the rest: one light
// from the top left, a hue-shifted ramp per material, outlines from each part's own dark.
const { P, Art, Fine, ramp, band, lambert, selout, rim, shadow, glow, hex, closeHoles } = require("./lib.js");
const PLASTIC = ramp(6, { hue: 40, shift: 10, sat: 0.08, satDrop: 0.3, light: [0.24, 0.74] });
const DARK = ramp(5, { hue: 224, shift: 10, sat: 0.1, satDrop: 0.2, light: [0.06, 0.3] });
const STEEL = ramp(5, { hue: 212, shift: 8, sat: 0.09, satDrop: 0.2, light: [0.36, 0.84] });
const METAL = ramp(6, { hue: 205, shift: 10, sat: 0.1, satDrop: 0.25, light: [0.16, 0.6] });
const WALNUT = ramp(6, { hue: 20, shift: 14, sat: 0.42, satDrop: 0.3, light: [0.09, 0.42] });
const ENAMEL = ramp(5, { hue: 40, shift: 10, sat: 0.12, satDrop: 0.3, light: [0.42, 0.76] });
const CREAM = ramp(4, { hue: 40, shift: 10, sat: 0.22, light: [0.6, 0.92] });
const NAVY = ramp(5, { hue: 222, shift: 14, sat: 0.32, satDrop: 0.25, light: [0.1, 0.38] });
const CANVAS = ramp(4, { hue: 36, shift: 10, sat: 0.3, light: [0.42, 0.74] });
const SNAKE = ramp(5, { hue: 122, shift: 28, sat: 0.34, satDrop: 0.3, light: [0.1, 0.4] });
const POT = ramp(5, { hue: 24, shift: 12, sat: 0.3, satDrop: 0.3, light: [0.24, 0.58] });
const finish = (b, deep, sh) => { selout(b, { deep, lit: 0.26, dark: 0.12 }); closeHoles(b, deep); if (sh) shadow(b, ...sh); return b; };
// A box face: lit top and left edges, shaded right and bottom (the room's light from the top left).
const box = (b, x0, y0, x1, y1, R, base) => {
  b.R(x0, y0, x1, y1, R[base]);
  b.row(y0, x0, x1, R[Math.min(R.length - 1, base + 2)]); b.col(x0, y0 + 1, y1, R[Math.min(R.length - 1, base + 1)]);
  b.col(x1, y0 + 1, y1, R[Math.max(0, base - 1)]); b.row(y1, x0 + 1, x1, R[Math.max(0, base - 1)]);
};
// A recessed slot: dark top/left (in shadow), the lit lip below.
const slot = (b, x0, x1, y, R) => { b.row(y, x0, x1, R[0]); b.row(y + 1, x0, x1, R[R.length - 2]); };

function printer() {
  const b = new Art(34, 40), R = PLASTIC;
  box(b, 2, 22, 31, 37, R, 2);                                          // the paper drawers
  for (const y of [24, 31]) { b.row(y, 3, 30, R[1]); slot(b, 12, 21, y + 2, R); b.R(25, y + 2, 27, y + 3, hex("#5fae8a")); b.set(25, y + 2, hex("#8fd8b0")); }
  box(b, 1, 9, 32, 21, R, 3);                                           // the body
  b.R(5, 14, 24, 17, R[1]); b.row(14, 5, 24, R[0]); b.row(17, 5, 24, R[4]);   // the output tray, recessed
  b.R(8, 13, 21, 15, CREAM[3]); b.row(15, 8, 21, CREAM[2]); b.dots([[10, 14], [11, 14], [13, 14], [15, 14], [16, 14]], CREAM[1]);
  box(b, 2, 5, 31, 8, DARK, 2);                                         // the scanner's lid
  box(b, 6, 2, 24, 4, DARK, 1); b.R(8, 1, 21, 2, CREAM[3]); b.row(1, 8, 21, CREAM[2]);   // the feeder, a few sheets
  box(b, 24, 9, 31, 13, DARK, 0); b.R(25, 10, 29, 11, hex("#2e6f6a")); b.row(10, 25, 28, hex("#5fc9b8")); b.set(30, 12, hex("#58e08b"));
  b.dots([[26, 12], [28, 12]], DARK[3]);
  b.dots([[3, 38], [4, 38], [29, 38], [30, 38]], DARK[0]);
  rim(b, R); rim(b, DARK);
  return finish(b, [30, 28, 26], [1, 32, 39, 0.55, 1]);
}
function cabinet() {
  const b = new Art(20, 44), M = METAL;
  box(b, 1, 3, 18, 41, M, 2);
  b.row(3, 1, 18, M[5]); b.row(4, 2, 17, M[4]);
  for (const y of [5, 14, 23, 32]) {
    b.R(3, y + 1, 16, y + 7, M[2]); b.row(y + 1, 3, 16, M[1]); b.col(3, y + 2, y + 7, M[1]);   // the drawer face, recessed
    b.row(y + 8, 3, 16, M[4]); b.col(16, y + 2, y + 7, M[3]);
    b.R(7, y + 2, 12, y + 3, CREAM[3]); b.row(y + 3, 7, 12, CREAM[2]); b.set(8, y + 2, CREAM[1]); b.set(10, y + 2, CREAM[1]);   // its label
    b.R(7, y + 5, 12, y + 5, STEEL[3]); b.set(7, y + 5, STEEL[4]); b.row(y + 6, 8, 12, M[0]);  // the handle, its shadow
  }
  const F = [hex("#2b4a6e"), hex("#a07a3c"), hex("#7a3330")];
  F.forEach((c0, i) => b.row(2 - (i % 2), 4 + i * 3, 7 + i * 3, c0));     // folders lying on top
  b.dots([[2, 42], [17, 42]], M[0]);
  rim(b, M);
  return finish(b, [14, 18, 22], [1, 18, 43, 0.55, 1]);
}
function coatRack() {
  const b = new Fine(18, 58), W = WALNUT, K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // The pole: turned walnut (lit left, dark right), two rings, a round knob on top; curved hooks
  // with ball ends.
  b.fcol(X(8), X(6), E(52), W[4]); b.fcol(X(8) + 1, X(6), E(52), W[3]); b.fcol(X(9), X(6), E(52), W[2]); b.fcol(X(9) + 1, X(6), E(52), W[1]);
  for (const ry of [X(30), X(44)]) { b.frow(ry, X(8) - 1, E(9) + 1, W[4]); b.frow(ry + 1, X(8) - 1, E(9) + 1, W[1]); }
  b.fR(X(8) - 1, X(3), E(9) + 1, E(5), W[3]); b.frow(X(3), X(8), E(9), W[5]);
  b.fclear([[X(8) - 1, X(3)], [E(9) + 1, X(3)], [X(8) - 1, E(5)], [E(9) + 1, E(5)]]); b.fset(X(8), X(3) + 1, W[5]); b.frow(E(5), X(8), E(9), W[1]);
  for (const [dir, hy] of [[-1, X(8)], [1, X(8)]]) {
    const hx = dir < 0 ? X(8) - 1 : E(9) + 1;
    b.fdots([[hx, hy + 2], [hx + dir, hy + 2], [hx + dir * 2, hy + 1], [hx + dir * 3, hy], [hx + dir * 4, hy - 1]], W[3]);
    b.fR(Math.min(hx + dir * 4, hx + dir * 5), hy - 3, Math.max(hx + dir * 4, hx + dir * 5), hy - 2, W[4]);
  }
  // A long coat on the left hook: shoulders widening to the hem, the collar and lapel folded
  // over (lit), the front edge, buttons, a pocket flap, folds down it, a sleeve hanging in front
  // with its cuff.
  const coat = [[9, 6, 8], [10, 5, 9], [11, 4, 9], [12, 4, 9], [13, 3, 9], [14, 3, 9], [15, 3, 9], [16, 3, 9], [17, 3, 9], [18, 3, 9], [19, 2, 9], [20, 2, 9], [21, 2, 9], [22, 2, 9], [23, 2, 9], [24, 2, 9], [25, 2, 9], [26, 2, 9], [27, 2, 8], [28, 3, 8]];
  for (const [y, xa, xb] of coat) for (let fy = X(y); fy <= E(y); fy++) for (let fx = X(xa); fx <= E(xb); fx++) b.fset(fx, fy, NAVY[fx <= X(xa) ? 3 : fx >= E(xb) - 1 ? 1 : 2]);
  for (const fx of [X(4) + 1, X(7)]) b.fcol(fx, X(16), E(27), NAVY[1]);
  b.fcol(X(8) + 1, X(18), E(26), NAVY[3], 0.5);
  b.fdots([[X(6), X(9)], [X(6) + 1, X(9)], [X(7), X(9)], [X(5), X(10)], [X(5) + 1, X(10) + 1], [X(8), X(10)], [X(8) + 1, X(10)], [X(5), X(11)], [X(6), X(11) + 1], [X(6) + 1, X(12)]], NAVY[4]);
  b.fcol(X(6), X(12), E(28), NAVY[0]); b.fcol(X(6) + 1, X(13), E(28), NAVY[3]);
  for (const by of [X(15), X(19), X(23)]) { b.fset(X(6) + 3, by, NAVY[4]); b.fset(X(6) + 3, by + 1, NAVY[0]); }
  b.frow(X(21), X(7), E(8), NAVY[0]); b.frow(X(21) + 1, X(7), E(8), NAVY[3]);
  for (let y = X(13); y <= E(24); y++) { const x = y < X(19) ? X(4) : X(3) + 1; b.fset(x, y, NAVY[3]); b.fset(x + 1, y, NAVY[2]); }
  b.fR(X(3), X(25), E(4), E(25), NAVY[0]); b.frow(X(25), X(3), E(4), NAVY[2]);
  // A canvas tote on the right hook: straps (fine lines), a stitched top, a red circle printed on it.
  b.fline(X(10), X(9) + 1, X(12), X(12) + 1, CANVAS[1]); b.fline(X(13) + 1, X(12) + 1, X(14) + 1, X(9) + 1, CANVAS[1]);
  b.fR(X(10), X(13), E(15), E(22), CANVAS[2]); b.frow(X(13), X(10), E(15), CANVAS[3]); b.fcol(X(10), X(13) + 1, E(22), CANVAS[3]); b.fcol(E(15), X(13) + 1, E(22), CANVAS[0]); b.frow(E(22), X(10) + 1, E(15), CANVAS[0]);
  for (let x = X(10) + 1; x < E(15); x += 2) b.fset(x, X(13) + 2, CANVAS[1]);
  const rc = hex("#c8463c"), RCX = X(12) + 2, RCY = X(17) + 1;
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 10) b.fset(RCX + x, RCY + y, rc);
  b.fdots([[RCX - 2, RCY - 2], [RCX - 1, RCY - 2]], hex("#e46a5c"));
  // Three feet, lit on top.
  b.fline(X(8), X(53), X(3), E(55), W[3]); b.fline(X(8), X(53) + 1, X(3), E(55) + 1, W[1]);
  b.fline(E(9), X(53), E(14), E(55), W[2]); b.fline(E(9), X(53) + 1, E(14), E(55) + 1, W[0]);
  b.fR(X(8), X(53), E(9), E(55), W[2]); b.fcol(X(8), X(53), E(55), W[4]);
  rim(b, W); rim(b, NAVY);
  return finish(b, [18, 12, 10], [2, 15, 56, 0.5, 1]);
}
function fridge() {
  const b = new Art(26, 58), E = ENAMEL;
  b.R(1, 1, 24, 55, E[2]);
  b.row(1, 2, 23, E[4]); b.col(1, 2, 55, E[3]); b.col(24, 2, 55, E[1]); b.col(23, 2, 55, E[2]);
  b.row(19, 2, 23, E[0]); b.row(20, 2, 23, E[3]);                        // the freezer door's seam
  b.R(20, 7, 21, 15, STEEL[2]); b.col(20, 7, 15, STEEL[3]);              // handles
  b.R(20, 24, 21, 38, STEEL[2]); b.col(20, 24, 38, STEEL[3]);
  b.R(5, 24, 9, 28, hex("#f1d36b")); b.row(28, 6, 9, hex("#c9a94a")); b.row(26, 6, 8, hex("#a68a3a"));   // a note
  b.R(10, 29, 15, 33, hex("#6f9ccf")); b.R(11, 30, 14, 31, hex("#a9c8e8")); b.row(33, 11, 15, hex("#4d6f99"));   // a postcard
  b.dots([[7, 23], [12, 28]], hex("#d0463c")); b.set(14, 36, hex("#58b07a")); b.set(6, 40, hex("#e0a957"));
  b.R(2, 54, 23, 55, DARK[1]); b.row(54, 2, 23, DARK[2]);
  for (let x = 4; x <= 21; x += 2) b.set(x, 55, DARK[0]);
  rim(b, E);
  return finish(b, [40, 36, 34], [1, 24, 57, 0.5, 1]);
}
function snakePlant() {
  const b = new Fine(22, 44), G = SNAKE, RIMC = hex("#b8b860"), K = b.K;
  // Stiff upright leaves from the pot, back ones first (fine pixels). Each is dark green with
  // lighter bands across it (the plant's own pattern, wavy), its lit (left) half a step up, a dark
  // right edge, a thin yellow-green margin on the lit side of wide leaves.
  const leaves = [[9, 34, 7, 6, 4], [14, 34, 16, 4, 4], [11, 34, 11, 1, 4], [6, 34, 3, 13, 3], [16, 34, 19, 12, 3], [12, 34, 14, 9, 3]];
  for (const [bx, by, tx, ty, wid] of leaves.map((l) => l.map((v) => v * K))) {
    const len = by - ty;
    for (let i = 0; i <= len; i++) {
      const t = i / len, y = by - i, cx = bx + (tx - bx) * t * t + K / 2, half = Math.max(1, (wid / 2) * (1 - t * t * 0.8));
      const x0 = Math.round(cx - half), x1 = Math.max(x0, Math.round(cx + half) - 1);
      for (let x = x0; x <= x1; x++) {
        const lit = x <= (x0 + x1) / 2, band = ((y + Math.round(Math.sin(x * 0.9) * 1.2) + i) % 9) < 3;
        b.fset(x, y, G[(lit ? 2 : 1) + (band ? 1 : 0)]);
      }
      if (wid >= 8 && x1 - x0 >= 3 && t < 0.85) b.fset(x0, y, RIMC);
      if (x1 > x0) b.fset(x1, y, G[0]);
    }
  }
  // The pot: round, a rolled rim lit on top, the soil's shadow, a foot.
  const R = POT;
  for (let x = 10; x <= 33; x++) { const u = (x - 21.5) / 12, v = 0.15 + 0.85 * lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25);
    for (let y = 70; y <= 85; y++) b.fset(x, y, band(R, v, x, y, 0)); }
  b.frow(68, 9, 34, R[4]); b.frow(69, 8, 35, R[3]); b.fset(8, 69, R[2]); b.frow(70, 10, 33, R[1]); b.frow(71, 11, 32, R[1], 0.5);
  b.frow(85, 12, 31, R[0]); b.frow(84, 11, 32, R[1]);
  rim(b, SNAKE);
  return finish(b, [10, 18, 12], [4, 17, 43, 0.5, 1]);
}
function bin() {
  const b = new Fine(12, 14), K = b.K, M = ramp(4, { hue: 220, shift: 8, sat: 0.08, light: [0.1, 0.36] });
  // A mesh bin: a rolled rim lit on top, slats (each lit on its left), a band at the foot; a
  // crumpled page in it (creases).
  b.fR(2, 7, 21, 25, M[1]); b.frow(6, 2, 21, M[3]); b.frow(7, 2, 21, M[2]); b.fcol(2, 7, 25, M[2]); b.fcol(21, 7, 25, M[0]);
  for (let x = 5; x <= 18; x += 3) { b.fcol(x, 9, 22, M[0]); b.fcol(x + 1, 9, 22, M[2], 0.5); }
  b.frow(23, 3, 20, M[2]); b.frow(25, 3, 20, M[0]);
  b.fR(6, 2, 15, 6, CREAM[3]); b.fdots([[7, 1], [8, 1], [11, 1], [12, 1], [13, 2], [5, 3], [16, 4]], CREAM[3]);
  b.fdots([[9, 2], [10, 3], [12, 4], [8, 5], [13, 3]], CREAM[1]); b.fdots([[7, 3], [11, 2]], CREAM[2]);
  return finish(b, [10, 10, 14], [1, 10, 13, 0.5, 1]);
}

// ── What the app animates (each drawn once; the app fades or floats it natively) ────────────
// Steam: one thin see-through wisp, fainter as it rises (a pixel-perfect line). Two shapes that
// share their foot and lean opposite ways (0 right, 1 left): the app fades one into the other, so
// the steam sways in place. 5 x 11, its foot at (2, 10).
function steam(v = 0) {
  // Fine: a wisp one fine pixel wide curling up (an S), fainter as it rises. 5 x 11 units, its
  // foot at unit (2, 10).
  const b = new Fine(5, 11), c = hex("#f4ece0");
  for (let i = 0; i < 21; i++) {
    const y = 21 - i, t = i / 20, x = Math.round(4.5 + Math.sin(t * Math.PI * 1.6) * 2.2 * (0.4 + t)), a = 0.55 * (1 - t) + 0.06;
    b.fset(v ? 9 - x : x, y, c, a);
    if (i > 3 && i < 12) b.fset(v ? 9 - x - 1 : x + 1, y, c, a * 0.35);
  }
  return b;
}
// The rack's lights at their brightest (a set of them): the app swings each set's opacity.
function rackLeds(leds, set) {
  const b = new Fine(26, 58);
  leds.forEach(([x, y, col], i) => {
    if (i % 2 !== set) return;
    const hot = P.mix(col, [255, 255, 255], 0.45);
    b.fset(x, y, hot); b.fset(x + 1, y, hot); b.fset(x + 2, y, col, 0.3); b.fset(x, y - 1, col, 0.25); b.fset(x + 1, y - 1, col, 0.25);
  });
  return b;
}
// A screen's light on the person at a working desk: cool, strongest low near the monitor, only on
// the person's own pixels (the desk is drawn over it). 3 alpha steps. Works on the unit picture
// or the fine one (`dev.w` 64 or 128).
function screenLight(dev) {
  const K = dev.w / 64, b = K > 1 ? new Fine(dev.w / K, dev.h / K, K) : new Art(dev.w, dev.h), col = hex("#bfe6f2");
  for (let y = 0; y < dev.h; y++) for (let x = 0; x < dev.w; x++) {
    if ((dev.px[y * dev.w + x] >>> 24) !== 255) continue;
    const d = Math.hypot(((x + 0.5) / K - 32) / 1.3, (y + 0.5) / K - 30.5), k = 1 - d / 22;
    if (k <= 0.05) continue;
    Art.prototype.set.call(b, x, y, col, k > 0.6 ? 0.26 : k > 0.35 ? 0.18 : 0.1);
  }
  return b;
}
module.exports = { printer, cabinet, coatRack, fridge, snakePlant, bin, steam, rackLeds, screenLight };
