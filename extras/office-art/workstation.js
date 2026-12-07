// A workstation (64 x 56 units, drawn on the fine grid: 128 x 112 pixels): the chair behind, the
// developer (people.js), the desk in front. The layout is fixed in units (the app puts the agent's
// logo on the monitor's plate, PLATE). Shading: hue-shifted ramps per material, one light from the
// top left, round things shaded as round, outlines one fine pixel thin from each part's own dark,
// contact shadows. Details: the desk's grain, two drawers with brass pulls, the monitor's vents,
// stand and cable, a mouse on its cable, the lamp's switch and cord, and each desk's own things.
const { P, Fine, ramp, band, lambert, selout, rim, shadow, glow, hex, closeHoles } = require("./lib.js");
const { foliage } = require("./shapes.js");
const WS_W = 64, WS_H = 56, MONITOR = [22, 29, 41, 41], PLATE = [28, 32, 35, 37], K = 2;
// Chairs: dark, trimmed in the project's color (the same names as the project avatars).
const CHAIR_COLORS = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a", plain: "#7a766c" };
const WOOD = ramp(7, { hue: 25, shift: 13, sat: 0.6, satDrop: 0.3, light: [0.11, 0.67] });
const MON = ramp(6, { hue: 230, shift: 8, sat: 0.1, satDrop: 0.2, light: [0.07, 0.32] });
const BRASS = ramp(6, { hue: 37, shift: 12, sat: 0.56, satDrop: 0.3, light: [0.15, 0.66] });
const CREAM = ramp(4, { hue: 40, shift: 10, sat: 0.22, light: [0.6, 0.92] });
const LEAF = ramp(6, { hue: 112, shift: 34, sat: 0.44, satDrop: 0.3, light: [0.12, 0.52] });
const CLAY = ramp(4, { hue: 18, shift: 12, sat: 0.5, light: [0.24, 0.55] });
const FABRIC = ramp(5, { hue: 238, shift: 8, sat: 0.08, satDrop: 0.2, light: [0.09, 0.3] });
const INK = [34, 18, 10];
const fromHex = (h0, lo = -0.12, hi = 0.12, n = 4) => { const [h, s, l] = P.toHsl(hex(h0)); return P.hueRamp(n, { hue: h, sat: s, shift: 12, light: [Math.max(0.04, l + lo), Math.min(0.94, l + hi)] }).map(P.unpack); };
// A cylinder seen from the front, fine x0..x1, y0..y1: light from the left, flat bands.
const cylF = (b, x0, x1, y0, y1, rmp, { lo = 0.1, hi = 1, strip = 0.2 } = {}) => {
  for (let x = x0; x <= x1; x++) { const u = (x - x0 + 0.5) / (x1 - x0 + 1) * 2 - 1, v = lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25);
    for (let y = y0; y <= y1; y++) b.fset(x, y, band(rmp, lo + (hi - lo) * v, x, y, strip)); }
};
// A mug (fine x, top y, w wide, h tall): a cylinder, a dark rim of coffee, a handle on its right.
function mug(b, x, y, R, { w = 7, h = 9, coffee = true, handle = 1 } = {}) {
  cylF(b, x, x + w - 1, y, y + h - 1, R, { strip: 0 });
  b.frow(y, x, x + w - 1, R[R.length - 1]);
  if (coffee) b.frow(y + 1, x + 1, x + w - 2, [74, 43, 23]);
  const hx0 = handle > 0 ? x + w : x - 3;
  b.fdots([[hx0, y + 2], [hx0 + 1, y + 2], [hx0 + (handle > 0 ? 2 : 0), y + 3], [hx0 + (handle > 0 ? 2 : 0), y + 4], [hx0, y + 5], [hx0 + 1, y + 5]], R[1]);
}

function chair(color) {
  const b = new Fine(WS_W, WS_H, K);
  const [h, s, l] = P.toHsl(hex(color));
  const TRIM = P.hueRamp(5, { hue: h, sat: Math.min(0.7, s), shift: 12, satDrop: 0.3, light: [Math.max(0.1, l - 0.32), Math.min(0.8, l + 0.1)] }).map(P.unpack);
  // The cap in the project's color: a rounded top, lit along its top left, its right end turning
  // from the light, a seam where it meets the back.
  for (let y = 26; y <= 32; y++) {
    const inset = [16, 10, 6, 4, 2, 1, 0][y - 26], x0 = 30 + inset, x1 = 97 - inset;
    for (let x = x0; x <= x1; x++) {
      const u = (x - 63.5) / 34, v = (y - 30) / 4, t = lambert(u * 0.8, v * 0.9, 1, 0.25);
      b.fset(x, y, band(TRIM, t, x, y, 0.15));
    }
  }
  b.frow(33, 30, 97, TRIM[0]);
  // The back: a padded panel, rounder at its sides (lit left, shade right), three stitched
  // channels down it, a frame around it.
  for (let x = 30; x <= 97; x++) {
    const u = (x - 63.5) / 34, v = lambert(u * 0.9, 0, Math.sqrt(1 - Math.min(0.81, u * u * 0.81)), 0.3);
    for (let y = 34; y <= 77; y++) b.fset(x, y, band(FABRIC, 0.2 + v * 0.72, x, y, 0.15));
  }
  for (const cx of [46, 63, 80]) { b.fcol(cx, 36, 75, FABRIC[0]); b.fcol(cx + 1, 36, 75, FABRIC[cx < 64 ? 3 : 2]); for (let y = 40; y < 75; y += 6) b.fset(cx, y, FABRIC[0]); }
  b.frow(35, 32, 95, FABRIC[3]);
  b.fcol(30, 34, 77, FABRIC[1]); b.fcol(97, 34, 77, FABRIC[0]); b.frow(77, 31, 96, FABRIC[0]);
  // Armrests: pads lit on top, dark posts with a lit edge.
  for (const x0 of [20, 98]) {
    b.fR(x0, 68, x0 + 9, 71, FABRIC[2]); b.frow(68, x0, x0 + 9, FABRIC[4]); b.frow(69, x0, x0 + 9, FABRIC[3]); b.fset(x0, 68, FABRIC[4]); b.frow(71, x0 + 1, x0 + 9, FABRIC[1]);
    b.fR(x0 + 2, 72, x0 + 5, 81, FABRIC[0]); b.fcol(x0 + 2, 72, 81, FABRIC[1]);
  }
  rim(b, TRIM);
  selout(b, { deep: [9, 8, 14], lit: 0.24, dark: 0.1 }); closeHoles(b, [9, 8, 14]);
  return b;
}

function desk(variant, litUp = true) {
  const b = new Fine(WS_W, WS_H, K), rnd = P.rng(variant * 7 + 3), W = WOOD;
  // The top: the far edge, the surface with long grain (thin streaks a step darker, a few a step
  // lighter, along the wood), a knot on some, the lit lip and its edge.
  b.frow(80, 6, 121, W[5]); b.frow(81, 5, 122, W[4]);
  b.fR(4, 82, 123, 93, W[4]);
  for (let i = 0; i < 22; i++) {
    const y = 82 + Math.floor(rnd() * 12), x = 6 + Math.floor(rnd() * 100), n = 8 + Math.floor(rnd() * 30), dark = rnd() < 0.75;
    for (let d = 0; d < n; d++) if (x + d < 122) b.fset(x + d, y, dark ? W[3] : W[5]);
  }
  if (variant % 2) { const kx = 20 + variant * 9, ky = 88; b.fdots([[kx, ky], [kx + 1, ky], [kx + 2, ky]], W[2]); b.fdots([[kx - 2, ky - 1], [kx + 4, ky - 1], [kx - 1, ky + 1], [kx + 3, ky + 1]], W[3]); }
  b.frow(94, 4, 123, W[6]); b.frow(95, 4, 123, W[5]);
  // The front: the apron (lit at its top, a groove), the dark under the desk, drawers left, a leg
  // right; a cable down the back.
  b.frow(96, 4, 123, W[3]); b.fR(4, 97, 123, 98, W[2]); b.frow(98, 6, 121, W[1]); b.frow(99, 5, 122, W[1]);
  b.fR(38, 100, 111, 107, [26, 15, 9]); b.frow(100, 38, 111, [18, 10, 6]);
  b.fcol(66, 100, 107, [44, 40, 52]); b.fcol(67, 101, 106, [30, 28, 38]);
  b.fR(6, 100, 37, 109, W[2]);
  for (const [y0, y1] of [[100, 104], [105, 109]]) {
    b.frow(y0, 7, 36, W[3]); b.fcol(7, y0, y1, W[3]); b.frow(y1, 7, 36, W[0]); b.fcol(36, y0, y1, W[1]);
    b.fR(18, y0 + 2, 25, y0 + 2, BRASS[3]); b.fset(18, y0 + 2, BRASS[5]); b.fset(25, y0 + 2, BRASS[1]); b.frow(y0 + 3, 19, 24, W[1]);
  }
  b.fcol(37, 100, 109, W[1]);
  b.fR(112, 100, 119, 109, W[1]); b.fcol(112, 100, 109, W[2]); b.fcol(113, 100, 109, W[2], 0.5); b.fcol(119, 100, 109, W[0]); b.frow(109, 112, 119, W[0]);
  b.fR(8, 108, 11, 109, W[1]);
  // The monitor's back: cool plastic rounded side to side, its top and left edges catching the
  // light, rows of vents, the plate (the logo goes there), the stand's neck and foot, a cable.
  const [mx0, my0, mx1, my1] = MONITOR.map((v) => v * K), X1 = mx1 + 1, Y1 = my1 + 1;
  for (let x = mx0; x <= X1; x++) {
    const u = (x - mx0 + 0.5) / (X1 - mx0 + 1) * 2 - 1, t = 0.15 + 0.8 * lambert(u * 0.7, 0, 1, 0.3);
    for (let y = my0 + 1; y <= Y1 - 1; y++) b.fset(x, y, band(MON, t, x, y, 0.15));
  }
  b.frow(my0, mx0 + 2, X1 - 2, MON[4]); b.frow(my0 + 1, mx0 + 1, X1 - 1, MON[3]); b.fcol(mx0, my0 + 2, Y1 - 2, MON[3]);
  b.fcol(X1, my0 + 2, Y1 - 2, MON[0]); b.frow(Y1, mx0 + 2, X1 - 2, MON[0]); b.frow(Y1 - 1, mx0 + 1, X1 - 1, MON[1]);
  for (let vy = my0 + 4; vy <= my0 + 9; vy += 2) for (let vx = mx0 + 4; vx <= X1 - 4; vx += 4) {
    if (vx > 52 && vx < 74) continue;
    b.fR(vx, vy, vx + 2, vy, MON[0]); b.fset(vx, vy + 1, MON[3]);
  }
  const [px0, py0, px1, py1] = PLATE.map((v) => v * K), PX1 = px1 + 1, PY1 = py1 + 1;
  b.fR(px0, py0, PX1, PY1, MON[2]); b.frow(py0, px0, PX1, MON[4]); b.fcol(px0, py0, PY1, MON[3]); b.fcol(PX1, py0 + 1, PY1, MON[1]); b.frow(PY1, px0 + 1, PX1, MON[1]);
  b.fR(60, 84, 67, 87, MON[1]); b.fcol(60, 84, 87, MON[3]); b.fcol(61, 84, 87, MON[2]); b.fcol(67, 84, 87, MON[0]);
  b.fR(54, 88, 73, 89, MON[2]); b.frow(88, 55, 72, MON[4]); b.frow(89, 54, 73, MON[1]); b.fset(54, 88, MON[3]);
  b.fdots([[68, 86], [69, 87], [70, 88], [70, 89]], [20, 20, 26]);
  // The mouse on its cable: rounded, lit top left, a wheel.
  b.fR(90, 88, 95, 91, MON[2]); b.frow(88, 91, 94, MON[4]); b.fset(90, 89, MON[3]); b.frow(91, 91, 94, MON[1]); b.fset(95, 89, MON[1]);
  b.fset(92, 88, MON[0]); b.fset(92, 89, MON[0]);
  b.fline(92, 87, 91, 86, [20, 20, 26]); b.fline(90, 86, 86, 86, [20, 20, 26]); b.fline(85, 87, 81, 87, [20, 20, 26]); b.fline(80, 88, 74, 88, [20, 20, 26]);
  // The lamp: a brass dome (shaded as round, a rolled rim), a stem lit on its left with a joint,
  // a round base with a switch.
  for (let y = 56; y <= 65; y++) {
    const r = [6, 8, 10, 11, 12, 12, 13, 13, 13, 13][y - 56];
    for (let x = 107 - r; x <= 107 + r; x++) {
      const u = (x + 0.5 - 107.5) / 13, w = (y - 66) / 11, nz = Math.sqrt(Math.max(0.05, 1 - u * u - w * w * 0.5));
      b.fset(x, y, band(BRASS, 0.05 + 0.95 * lambert(u, w, nz, 0.15), x, y, 0.2));
    }
  }
  b.frow(65, 94, 120, BRASS[1]); b.frow(66, 96, 118, litUp ? [255, 241, 198] : [74, 66, 54]); b.frow(67, 99, 115, litUp ? [255, 226, 160] : [60, 54, 44]);
  b.fset(107, 55, BRASS[4]); b.fset(106, 55, BRASS[5]);
  b.fcol(106, 68, 87, BRASS[4]); b.fcol(107, 68, 87, BRASS[2]); b.fcol(108, 68, 87, BRASS[1]);
  b.fR(105, 76, 109, 77, BRASS[3]); b.fset(105, 76, BRASS[5]);
  b.fR(100, 88, 115, 91, BRASS[2]); b.frow(88, 101, 114, BRASS[4]); b.frow(89, 100, 115, BRASS[3]); b.frow(91, 101, 114, BRASS[0]); b.fset(100, 88, BRASS[3]);
  b.fR(111, 88, 112, 88, [40, 30, 20]);
  b.fline(116, 90, 117, 90, [30, 22, 16]); b.fline(118, 91, 121, 91, [30, 22, 16]); b.fset(122, 92, [30, 22, 16]);
  // Their things, left (four sets, one per desk variant).
  if (variant === 0) { // a mug, a notebook (its elastic, lined page edge) and a pen
    mug(b, 12, 80, CREAM);
    b.fR(22, 88, 37, 91, hex("#33475a")); b.frow(88, 22, 37, hex("#4a6580")); b.frow(92, 23, 37, CREAM[3]); b.fcol(34, 88, 91, hex("#d9464a"));
    b.fdots([[24, 90], [26, 90], [28, 90]], hex("#2a3a4a"));
    b.fline(28, 86, 37, 83, hex("#c8463c")); b.fset(37, 83, hex("#e8e0d0")); b.fset(28, 86, [40, 30, 30]);
  } else if (variant === 1) { // a plant in a clay pot, a phone
    cylF(b, 12, 21, 84, 91, CLAY, { lo: 0.15, strip: 0 }); b.frow(82, 10, 23, CLAY[3]); b.frow(83, 10, 23, CLAY[2]); b.frow(84, 12, 21, CLAY[0], 0.6);
    foliage(b, [[8.3, 41.5, 3, 34, 1.4, 1], [8.3, 41.5, 13, 34, 1.4, 1], [8.3, 41.5, 8, 32, 1.6, 0], [8.3, 41.5, 4, 37.5, 1.4, 0], [8.3, 41.5, 13, 37, 1.4, 0]], LEAF);
    b.fR(26, 88, 35, 91, MON[0]); b.frow(88, 27, 34, hex("#3e5266")); b.fset(27, 88, hex("#6d87a0")); b.fR(28, 89, 33, 90, hex("#24324a")); b.fset(31, 89, hex("#5b8def"));
  } else if (variant === 2) { // binders in a row (labels, rings), a mug
    ["#2b4a6e", "#7a3330", "#2f5a46", "#a07a3c"].forEach((c0, i) => {
      const [hh, ss, ll] = P.toHsl(hex(c0)), R = P.hueRamp(4, { hue: hh, sat: ss, shift: 12, light: [ll - 0.12, ll + 0.14] }).map(P.unpack);
      const x = 6 + i * 6, top = 64 + (i % 2) * 2;
      b.fR(x, top, x + 5, 91, R[1]); b.fcol(x, top, 91, R[2]); b.frow(top, x, x + 5, R[3]); b.fcol(x + 5, top + 1, 91, R[0]);
      b.fR(x + 1, top + 5, x + 4, top + 9, CREAM[2]); b.frow(top + 5, x + 1, x + 4, CREAM[3]); b.frow(top + 7, x + 2, x + 3, CREAM[0]);
      b.fR(x + 2, top + 17, x + 3, top + 18, [30, 26, 24]);
    });
    mug(b, 30, 82, fromHex("#7a5cc8", -0.14, 0.12, 4), { w: 6, h: 9 });
  } else { // papers (lines of text, a clip), a cup of pens
    b.fR(8, 86, 28, 92, CREAM[2]); b.fR(12, 84, 30, 88, CREAM[3]); b.frow(92, 8, 28, CREAM[1]); b.fcol(30, 85, 88, CREAM[1]);
    for (const [y, x0, x1] of [[85, 14, 26], [87, 14, 22], [89, 10, 24], [91, 10, 20]]) b.frow(y, x0, x1, CREAM[0]);
    b.fR(24, 83, 25, 85, [140, 150, 165]);
    cylF(b, 30, 35, 78, 91, MON, { lo: 0.25 });
    b.fcol(30, 70, 77, hex("#e0b050")); b.fset(30, 70, hex("#3a3a3a"));
    b.fcol(32, 68, 77, hex("#5b8def")); b.fset(32, 68, hex("#d9d9e0"));
    b.fcol(34, 72, 77, hex("#d9649a")); b.fcol(33, 74, 77, hex("#2f2f36"));
  }
  // More of their things: notes stuck to the screen's edge, headphones, a bottle of water, a
  // takeaway coffee.
  if (variant === 0) {
    const N1 = fromHex("#f1d36b", -0.14, 0.06, 3), N2 = fromHex("#f2a7b8", -0.14, 0.06, 3);
    b.fR(84, 62, 88, 67, N1[1]); b.frow(62, 84, 88, N1[2]); b.frow(64, 85, 87, N1[0]); b.frow(66, 85, 86, N1[0]);
    b.fR(84, 72, 88, 76, N2[1]); b.frow(72, 84, 88, N2[2]); b.frow(74, 85, 87, N2[0]);
  } else if (variant === 1) {
    // Headphones lying on the desk: the band's arc, two cups (lit on their tops), the cushions.
    const HP = ramp(5, { hue: 214, shift: 10, sat: 0.14, satDrop: 0.3, light: [0.16, 0.62] });
    for (let i = 0; i <= 12; i++) { const a = Math.PI * (i / 12), x = Math.round(80 - Math.cos(a) * 6), y = Math.round(86 - Math.sin(a) * 4); b.fset(x, y, HP[i < 5 ? 4 : 3]); b.fset(x, y + 1, HP[1]); }
    for (const cx0 of [72, 85]) { b.fR(cx0, 86, cx0 + 3, 91, HP[2]); b.frow(86, cx0, cx0 + 3, HP[3]); b.fcol(cx0 + 3, 87, 91, HP[1]); b.fR(cx0 + 1, 88, cx0 + 2, 90, HP[0]); }
  } else if (variant === 2) {
    const WT = ramp(5, { hue: 196, shift: 14, sat: 0.38, light: [0.32, 0.8] });
    cylF(b, 38, 43, 74, 91, WT, { strip: 0 }); b.frow(74, 38, 43, WT[4]);
    b.fR(39, 70, 42, 73, hex("#2b3640")); b.frow(70, 39, 42, hex("#4a5a68"));
    b.fcol(39, 78, 89, [255, 255, 255], 0.35); b.frow(82, 38, 43, WT[2]); b.frow(86, 38, 43, WT[2]);
  } else {
    cylF(b, 76, 83, 80, 91, CREAM, { strip: 0 });
    b.fR(76, 84, 83, 87, hex("#8a5a34")); b.frow(84, 76, 83, hex("#a56d40")); b.fR(78, 85, 81, 86, hex("#e8d8b8"));
    b.frow(78, 75, 84, hex("#ece6da")); b.frow(79, 75, 84, hex("#bfb7aa")); b.frow(77, 76, 83, hex("#d6cfc2")); b.fset(81, 76, hex("#d6cfc2"));
  }
  rim(b, WOOD); rim(b, BRASS); rim(b, MON);
  selout(b, { deep: INK, lit: 0.26, dark: 0.12 }); closeHoles(b, INK);
  shadow(b, 2, 61, 55, 0.55, 1);
  if (litUp) {
    glow(b, 51, 44, 14, 3.2, hex("#ffd48a"), 0.55, true);                 // the lamp's pool on the desk
    glow(b, 53.5, 34.5, 6.5, 2.4, hex("#ffe09a"), 0.45);                  // under the dome
    for (let y = my0 + 4; y < Y1; y++) { b.fset(mx0 - 1, y, [120, 226, 214], 0.19); b.fset(X1 + 1, y, [120, 226, 214], 0.19); }
    glow(b, 31.5, 43, 9, 1.6, hex("#78e2d6"), 0.16, true);                 // the screen's light on the desk
  }
  return b;
}
// Where a hot drink stands on each desk (its rim's centre, units): the app's steam rises there.
const STEAM_AT = { 0: [7.5, 39], 2: [16.5, 40], 3: [39.5, 38] };
module.exports = { chair, desk, CHAIR_COLORS, STEAM_AT, WS_W, WS_H, MONITOR, PLATE };
