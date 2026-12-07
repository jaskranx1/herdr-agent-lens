// A workstation (64 x 56): the chair behind, the developer (unchanged here), the desk in front.
// The layout is fixed (the app puts the agent's logo on the monitor's plate, PLATE). Shading:
// hue-shifted ramps per material, one light from the top left, round things shaded as round,
// outlines from each part's own dark, contact shadows.
const { P, Art, ramp, band, lambert, selout, rim, shadow, glow, hex, closeHoles } = require("./lib.js");
const WS_W = 64, WS_H = 56, MONITOR = [22, 29, 41, 41], PLATE = [28, 32, 35, 37];
// Chairs: dark, trimmed in the project's color (the same names as the project avatars).
const CHAIR_COLORS = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a", plain: "#7a766c" };
const WOOD = ramp(7, { hue: 25, shift: 13, sat: 0.6, satDrop: 0.3, light: [0.11, 0.67] });
const MON = ramp(5, { hue: 230, shift: 8, sat: 0.1, satDrop: 0.2, light: [0.08, 0.3] });
const BRASS = ramp(6, { hue: 37, shift: 12, sat: 0.56, satDrop: 0.3, light: [0.15, 0.66] });
const CREAM = ramp(4, { hue: 40, shift: 10, sat: 0.22, light: [0.6, 0.92] });
const LEAF = ramp(5, { hue: 112, shift: 34, sat: 0.42, satDrop: 0.3, light: [0.14, 0.5] });
const CLAY = ramp(4, { hue: 18, shift: 12, sat: 0.5, light: [0.24, 0.55] });
const FABRIC = ramp(5, { hue: 238, shift: 8, sat: 0.08, satDrop: 0.2, light: [0.09, 0.3] });
const INK = [34, 18, 10];
// A cylinder seen from the front, x0..x1: light from the left, flat bands with a thin dither.
const cyl = (b, x0, x1, y0, y1, rmp, { lo = 0.1, hi = 1, strip = 0.25 } = {}) => {
  for (let x = x0; x <= x1; x++) { const u = (x - x0 + 0.5) / (x1 - x0 + 1) * 2 - 1, v = lambert(u, 0, Math.sqrt(Math.max(0, 1 - u * u)), 0.25);
    for (let y = y0; y <= y1; y++) b.set(x, y, band(rmp, lo + (hi - lo) * v, x, y, strip)); }
};
function chair(color) {
  const b = new Art(WS_W, WS_H);
  const [h, s, l] = P.toHsl(hex(color));
  const TRIM = P.hueRamp(4, { hue: h, sat: Math.min(0.7, s), shift: 12, satDrop: 0.3, light: [Math.max(0.12, l - 0.3), Math.min(0.78, l + 0.08)] }).map(P.unpack);
  // The cap in the project's color, rounded, lit along its top left.
  for (const [y, x0, x1] of [[13, 21, 42], [14, 18, 45], [15, 16, 47]]) b.row(y, x0, x1, y === 13 ? TRIM[3] : TRIM[2]);
  b.row(14, 41, 45, TRIM[1]); b.row(15, 43, 47, TRIM[1]);                   // its right end turns from the light
  b.row(16, 15, 48, TRIM[0]);
  // The back: a padded panel, rounder at its sides (lit left, shade right), a frame around it.
  for (let x = 15; x <= 48; x++) {
    const u = (x - 31.5) / 17, v = lambert(u * 0.9, 0, Math.sqrt(1 - Math.min(0.81, u * u * 0.81)), 0.3);
    for (let y = 17; y <= 38; y++) b.set(x, y, FABRIC[v > 0.78 ? 3 : v > 0.5 ? 2 : 1]);
  }
  b.col(15, 17, 38, FABRIC[1]); b.col(48, 17, 38, FABRIC[0]); b.row(38, 16, 47, FABRIC[0]);
  // Armrests: pads lit on top, dark posts.
  for (const x0 of [10, 49]) {
    b.R(x0, 34, x0 + 4, 35, FABRIC[2]); b.row(34, x0, x0 + 4, FABRIC[3]); b.set(x0, 34, FABRIC[4]);
    b.R(x0 + 1, 36, x0 + 2, 40, FABRIC[0]); b.col(x0 + 1, 36, 40, FABRIC[1]);
  }
  rim(b, TRIM);
  selout(b, { deep: [9, 8, 14], lit: 0.24, dark: 0.1 }); closeHoles(b, [9, 8, 14]);
  return b;
}
function desk(variant, litUp = true) {
  const b = new Art(WS_W, WS_H), rnd = P.rng(variant * 7 + 3), W = WOOD;
  // The top: far edge, the surface with long grain (one step darker, along the wood), the lit lip.
  b.row(40, 3, 60, W[5]);
  b.R(2, 41, 61, 46, W[4]);
  for (let i = 0; i < 7; i++) {
    const y = 41 + Math.floor(rnd() * 6), x = 3 + Math.floor(rnd() * 44), n = 6 + Math.floor(rnd() * 12);
    for (let d = 0; d < n; d++) b.set(x + d, y, W[3]);
  }
  b.row(47, 2, 61, W[6]);
  // The front: the apron (lit at its top), the dark under the desk, drawers left, a leg right.
  b.row(48, 2, 61, W[2]); b.row(49, 3, 60, W[1]);
  b.R(19, 50, 55, 53, [26, 15, 9]);
  b.R(3, 50, 18, 54, W[2]); b.row(50, 3, 18, W[3]); b.row(52, 3, 18, W[0]); b.row(53, 3, 18, W[3]);
  b.col(18, 50, 54, W[1]);
  for (const y of [51, 54]) { b.R(9, y, 11, y, BRASS[3]); b.set(9, y, BRASS[5]); }
  b.R(56, 50, 59, 54, W[1]); b.col(56, 50, 54, W[2]); b.col(59, 50, 54, W[0]);
  b.R(4, 54, 5, 54, W[1]);
  // The monitor's back: cool plastic, its top and left edges catching the light, vents, the plate.
  const [x0, y0, x1, y1] = MONITOR;
  b.R(x0, y0 + 1, x1, y1 - 1, MON[1]);
  b.row(y0, x0 + 1, x1 - 1, MON[3]); b.col(x0, y0 + 1, y1 - 1, MON[2]);
  b.col(x1, y0 + 1, y1 - 1, MON[0]); b.row(y1, x0 + 1, x1 - 1, MON[0]);
  const [px0, py0, px1, py1] = PLATE;
  b.R(px0, py0, px1, py1, MON[2]); b.row(py0, px0, px1, MON[3]); b.col(px1, py0 + 1, py1, MON[1]);
  for (let vy = y0 + 3; vy < y1 - 1; vy += 2) { b.set(x0 + 3, vy, MON[0]); b.set(x1 - 3, vy, MON[0]); }
  b.R(30, 42, 33, 43, MON[1]); b.col(30, 42, 43, MON[2]);
  b.row(44, 27, 36, MON[1]); b.row(44, 28, 35, MON[2]); b.set(28, 44, MON[3]);
  // The mouse.
  b.R(45, 44, 47, 45, MON[1]); b.set(45, 44, MON[3]); b.set(46, 44, MON[2]);
  // The lamp: a brass dome (shaded as round), a stem lit on its left, a round base.
  const dome = [[28, 51, 56], [29, 50, 57], [30, 49, 58], [31, 48, 59], [32, 48, 59]];
  for (const [y, xa, xb] of dome) for (let x = xa; x <= xb; x++) {
    const u = (x - 53.5) / 6.2, w = (y - 33) / 5.5, nz = Math.sqrt(Math.max(0.05, 1 - u * u - w * w * 0.5));
    b.set(x, y, band(BRASS, 0.05 + 0.95 * lambert(u, w, nz, 0.15), x, y, 0.3));
  }
  b.row(33, 49, 58, litUp ? [255, 241, 198] : [74, 66, 54]);
  b.col(53, 34, 43, BRASS[3]); b.col(54, 34, 43, BRASS[1]);
  b.R(50, 44, 57, 45, BRASS[1]); b.row(44, 51, 56, BRASS[3]); b.set(51, 44, BRASS[4]); b.set(52, 44, BRASS[5]); b.set(57, 45, BRASS[0]);
  // Their things, left (four sets, one per desk variant).
  if (variant === 0) { // a mug, a notebook and a pen
    cyl(b, 6, 9, 40, 44, CREAM); b.row(40, 6, 9, [74, 43, 23]); b.dots([[10, 41], [11, 42], [10, 43]], CREAM[1]);
    b.R(11, 44, 18, 45, hex("#33475a")); b.row(44, 11, 18, hex("#4a6580")); b.row(46, 12, 18, CREAM[3]);
    b.line(14, 43, 18, 42, hex("#c8463c"));
  } else if (variant === 1) { // a plant in a clay pot, a phone
    cyl(b, 6, 10, 42, 45, CLAY, { lo: 0.15 }); b.row(41, 5, 11, CLAY[3]); b.set(5, 41, CLAY[2]);
    for (const [ex, ey] of [[4, 35], [8, 33], [12, 35], [6, 36], [11, 37]]) b.line(8, 40, ex, ey, LEAF[1]);
    b.dots([[4, 35], [8, 33], [12, 35], [5, 35], [7, 33], [9, 34], [11, 34], [13, 36], [3, 36], [7, 34]], LEAF[3]);
    b.dots([[4, 35], [7, 33], [5, 35]], LEAF[4]);
    b.dots([[6, 37], [10, 37], [8, 36], [12, 36]], LEAF[0]);
    b.R(13, 44, 17, 45, MON[0]); b.row(44, 14, 16, hex("#3e5266")); b.set(14, 44, hex("#5d7790"));
  } else if (variant === 2) { // binders in a row, a mug
    ["#2b4a6e", "#7a3330", "#2f5a46", "#a07a3c"].forEach((c0, i) => {
      const [hh, ss, ll] = P.toHsl(hex(c0)), R = P.hueRamp(4, { hue: hh, sat: ss, shift: 12, light: [ll - 0.12, ll + 0.14] }).map(P.unpack);
      const x = 3 + i * 3, top = 32 + (i % 2);
      b.R(x, top, x + 2, 45, R[1]); b.col(x, top, 45, R[2]); b.row(top, x, x + 2, R[3]); b.col(x + 2, top + 1, 45, R[0]);
      b.row(top + 3, x, x + 2, CREAM[2]); b.set(x, top + 3, CREAM[3]);
    });
    cyl(b, 15, 17, 41, 45, CREAM); b.row(41, 15, 17, [74, 43, 23]);
  } else { // papers, a cup of pens
    b.R(4, 43, 14, 46, CREAM[2]); b.R(6, 42, 15, 44, CREAM[3]); b.row(46, 4, 14, CREAM[1]);
    b.dots([[7, 43], [8, 43], [9, 43], [11, 43], [7, 45], [8, 45], [10, 45]], CREAM[0]);
    cyl(b, 15, 17, 39, 45, MON, { lo: 0.25 });
    b.dots([[15, 36], [15, 37], [15, 38]], hex("#e0b050")); b.dots([[16, 35], [16, 36], [16, 37], [16, 38]], hex("#5b8def")); b.dots([[17, 37], [17, 38]], hex("#d9649a"));
  }
  // More of their things: notes stuck to the screen's edge, headphones, a bottle of water, a
  // takeaway coffee.
  if (variant === 0) {
    b.dots([[42, 31], [42, 32], [42, 33], [43, 31], [43, 32]], hex("#f1d36b")); b.set(43, 33, hex("#c9a94a"));
    b.dots([[42, 36], [42, 37], [43, 36]], hex("#f2a7b8"));
  } else if (variant === 1) {
    // Headphones lying on the desk: the band's arc, two cups (lit on their tops), the cushions.
    const HP = ramp(5, { hue: 214, shift: 10, sat: 0.14, satDrop: 0.3, light: [0.16, 0.62] });
    b.dots([[38, 42], [39, 41], [40, 41], [41, 41], [42, 42]], HP[3]); b.set(39, 41, HP[4]);
    for (const cx0 of [37, 42]) { b.R(cx0, 43, cx0 + 1, 45, HP[2]); b.row(43, cx0, cx0 + 1, HP[3]); b.set(cx0 + 1, 45, HP[1]); }
    b.dots([[38, 44], [42, 44]], HP[0]);
  } else if (variant === 2) {
    const WT = ramp(4, { hue: 196, shift: 14, sat: 0.38, light: [0.36, 0.78] });
    cyl(b, 19, 21, 37, 45, WT, { strip: 0 }); b.row(37, 19, 21, WT[3]);
    b.R(19, 35, 21, 36, hex("#2b3640")); b.set(19, 35, hex("#4a5a68"));
    b.col(19, 39, 44, [255, 255, 255], 0.35);
  } else {
    cyl(b, 38, 41, 40, 45, CREAM, { strip: 0 });
    b.R(38, 42, 41, 43, hex("#8a5a34")); b.row(42, 38, 41, hex("#a56d40"));
    b.row(39, 37, 42, hex("#ece6da")); b.row(38, 38, 41, hex("#d6cfc2"));
  }
  rim(b, WOOD); rim(b, BRASS); rim(b, MON);
  selout(b, { deep: INK, lit: 0.26, dark: 0.12 }); closeHoles(b, INK);
  shadow(b, 2, 61, 55, 0.55, 1);
  if (litUp) {
    glow(b, 51, 44, 14, 3.2, hex("#ffd48a"), 0.55, true);                 // the lamp's pool on the desk
    glow(b, 53.5, 34.5, 6.5, 2.4, hex("#ffe09a"), 0.45);                  // under the dome
    for (let y = y0 + 2; y < y1; y++) { b.set(x0 - 1, y, [120, 226, 214], 0.19); b.set(x1 + 1, y, [120, 226, 214], 0.19); }
    glow(b, 31.5, 43, 9, 1.6, hex("#78e2d6"), 0.16, true);                 // the screen's light on the desk
  }
  return b;
}
// Where a hot drink stands on each desk (its rim's centre, art px): the app's steam rises there.
const STEAM_AT = { 0: [7.5, 39], 2: [16, 40], 3: [39.5, 38] };
module.exports = { chair, desk, CHAIR_COLORS, STEAM_AT, WS_W, WS_H, MONITOR, PLATE };
