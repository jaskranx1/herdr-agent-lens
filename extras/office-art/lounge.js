// The lounge (round 4): a purple velvet sofa on a rug with a low table (a laptop, a mug, a small
// plant), a beanbag, a tall floor lamp lit warm, a tall plant in a white pot, a low bookcase with
// a robot toy and a trailing plant. One light (top left); cushions shaded as pillows; the rug's
// tones come from its pattern (it's flat).
const { cyl, inset, box, finish, books, foliage, pot, pillow, P, Art, band, lambert, rim, shadow, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { VELVET, RUG, WALNUT, HONEY, CHAR, STEEL, GRAPHITE, CREAM, PORCELAIN, LEAF, LAVENDER, CLAY, MET } = PAL;

// A rug on the floor (flat: its tones come from its pattern): the field, a border band, a
// lighter line inside it, a dotted inner line, cut corners.
function rug(b, x0, y0, x1, y1, R = RUG) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const ex = Math.min(x - x0, x1 - x), ey = Math.min(y - y0, y1 - y);
    if (ex + ey < 2) continue;                                            // cut corners
    let k = 2;
    if (ex < 2 || ey < 2) k = 1;
    else if (ex === 3 || ey === 3) k = 3;
    else if ((ex === 5 || ey === 5) && (x + y) % 2 === 0 && ex >= 5 && ey >= 5) k = 3;
    b.set(x, y, R[k]);
  }
}

function sofaSet() {
  const b = new Art(150, 66), V = VELVET;
  rug(b, 2, 42, 147, 64);
  // Shadow of the sofa on the rug.
  b.R(24, 47, 128, 48, RUG[0]);
  // The back frame: a long rounded bolster behind the cushions.
  pillow(b, 25, 12, 125, 24, V, { lo: 0.1, hi: 0.85, round: 1.6 });
  // Back cushions, three across.
  for (const [x0, x1] of [[29, 60], [61, 92], [93, 122]]) pillow(b, x0, 16, x1, 33, V, { lo: 0.18, hi: 1, round: 1.4 });
  // Seat cushions: their top faces (lit), then the front faces a step darker.
  for (const [x0, x1] of [[29, 60], [61, 92], [93, 122]]) {
    pillow(b, x0, 33, x1, 38, V, { lo: 0.35, hi: 1, round: 1.2 });
    b.R(x0, 39, x1, 42, V[2]); b.row(39, x0 + 1, x1 - 1, V[3]); b.col(x1, 39, 42, V[1]);
  }
  // The base and the legs.
  b.R(27, 43, 124, 45, V[1]); b.row(45, 28, 123, V[0]);
  for (const lx of [30, 120]) { b.R(lx, 46, lx + 1, 48, WALNUT[1]); b.set(lx, 46, WALNUT[3]); }
  // Arms: rolled, lit on their tops and left sides.
  for (const [x0, x1] of [[19, 30], [121, 132]]) {
    pillow(b, x0, 20, x1, 45, V, { lo: 0.12, hi: 0.95, round: 1.2 });
    b.row(20, x0 + 2, x1 - 2, V[4]);
  }
  // Throw pillows: cream on the left, lavender on the right, each tipped a little.
  pillow(b, 32, 24, 44, 34, fromHex("#e8dcc6", -0.3, 0.05, 5), { lo: 0.1, hi: 1, round: 1.4 });
  pillow(b, 107, 24, 119, 34, fromHex("#b9a3e8", -0.3, 0.06, 5), { lo: 0.1, hi: 1, round: 1.4 });
  b.line(33, 25, 43, 33, fromHex("#e8dcc6", -0.3, 0.05, 5)[2]);   // a fold across the cream one
  // The low table: its top seen from above (lit, grain), the front edge, two legs.
  const T = WALNUT;
  b.R(46, 47, 104, 52, T[3]);
  for (let i = 0; i < 6; i++) { const y = 48 + (i % 4), x = 48 + i * 9; b.row(y, x, x + 5, T[2]); }
  b.row(47, 46, 104, T[5]); b.col(46, 47, 52, T[4]);
  b.R(46, 53, 104, 55, T[1]); b.row(53, 46, 104, T[2]);
  for (const lx of [48, 101]) { b.R(lx, 56, lx + 1, 60, T[0]); b.set(lx, 56, T[2]); }
  b.R(50, 61, 102, 61, RUG[0]);                                         // its shadow
  // On it: a laptop open toward the sofa (we see the lid's back), a mug, a succulent.
  const L = STEEL;
  b.R(66, 40, 81, 49, L[2]); b.row(40, 66, 81, L[4]); b.col(66, 41, 49, L[3]); b.col(81, 41, 49, L[1]); b.row(49, 66, 81, L[1]);
  b.R(64, 50, 83, 51, L[3]); b.row(51, 64, 83, L[1]);
  cyl(b, 53, 57, 46, 51, CREAM); b.row(46, 53, 57, [74, 43, 23]); b.dots([[58, 47], [59, 48], [58, 49]], CREAM[1]);
  pot(b, 89, 95, 47, 51, CLAY);
  foliage(b, [[92, 47, 88, 41, 1.6, 0], [92, 47, 96, 41, 1.6, 0], [92, 47, 92, 40, 1.6, 0]]);
  rim(b, V);
  return finish(b, [12, 8, 18]);
}

function beanbag() {
  const b = new Art(32, 26), R = fromHex("#2a2236", -0.12, 0.2, 6);
  for (let y = 0; y < 26; y++) for (let x = 0; x < 32; x++) {
    const u = (x + 0.5 - 16) / 14.5, v = (y + 0.5 - 15) / 10;
    const top = v < 0 ? v * 1.15 : v;                                     // a little taller than wide at the back
    const d = u * u + top * top;
    if (d > 1 || y > 23) continue;
    const nz = Math.sqrt(Math.max(0, 1 - d));
    let k = Math.round(lambert(u, top, nz, 0.15) * 5);
    // The dent where someone sat: a soft hollow (shade on its lit side, light on its far side).
    const dx = (x + 0.5 - 17) / 7, dy = (y + 0.5 - 11) / 3.5, dd = dx * dx + dy * dy;
    if (dd < 1) k += dy < 0 ? -1 : 0;
    b.set(x, y, R[Math.max(0, Math.min(5, k))]);
  }
  b.line(9, 9, 13, 7, R[1]); b.line(21, 7, 25, 9, R[1]);                 // seams on the cover
  return finish(b, [10, 7, 14], [3, 28, 24, 0.5, 2]);
}

function tallLamp() {
  const b = new Art(22, 78), SH = fromHex("#f2c879", -0.3, 0.12, 5);
  // The drum lit from inside: brighter low down (the bulb), darker at its sides.
  for (let y = 2; y <= 16; y++) {
    const half = 6 + Math.floor((y - 2) / 5);
    for (let x = 11 - half; x <= 10 + half; x++) {
      let k = y > 11 ? 4 : y > 6 ? 3 : 2;
      if (x === 11 - half) k -= 1; if (x === 10 + half) k -= 2; if (x === 9 + half) k -= 1;
      b.set(x, y, SH[Math.max(0, k)]);
    }
  }
  b.row(2, 6, 15, SH[1]); b.row(17, 5, 16, [255, 240, 196]);
  b.col(10, 18, 73, MET[3]); b.col(11, 18, 73, MET[1]);
  b.R(5, 74, 16, 75, MET[1]); b.row(74, 6, 15, MET[3]); b.set(16, 75, MET[0]);
  finish(b, [14, 10, 8], [4, 17, 76, 0.45, 1]);
  glow(b, 10.5, 10, 11, 10, PAL.AMBER, 0.2);
  glow(b, 10.5, 76.5, 10.5, 1.6, PAL.AMBER, 0.24);
  return b;
}

function plantTall() {
  const b = new Art(38, 78);
  // Broad leaves rising from the pot: back ones a step darker, tips toward the light brighter.
  // A fan of long arching leaves (like a palm), gaps between them; the low ones droop.
  const fan = [[-8, 46, 1], [22, 44, 1], [-36, 40, 1], [48, 36, 1], [-62, 30, 0], [70, 28, 0], [-22, 42, 0], [34, 40, 0], [6, 38, 0], [-82, 22, 0], [86, 20, 0]];
  foliage(b, fan.map(([deg, lg, z]) => {
    const a = deg * Math.PI / 180, bx = 19, by = 52, droop = Math.max(0, Math.abs(deg) - 40) * 0.22;
    const tip = [bx + Math.sin(a) * lg * 0.72, by - Math.cos(a) * lg + droop * 1.4];
    const bend = [bx + Math.sin(a * 0.85) * lg * 0.5, by - Math.cos(a * 0.85) * lg * 0.62 - droop * 0.4];
    return [bx, by, bend[0], bend[1], tip[0], tip[1], Math.abs(deg) > 60 ? 2.4 : 3.1, z];
  }));
  for (let y = 40; y <= 54; y++) b.set(19, y, LEAF[1]);                 // the stems into the soil
  pot(b, 9, 28, 55, 75);
  rim(b, LEAF); rim(b, PORCELAIN);
  return finish(b, [10, 16, 12], [7, 30, 76, 0.55, 1]);
}

// A smaller palm for a team's spare desk cell (34 x 56): the same fan at about two thirds.
function plantMid() {
  const b = new Art(34, 56);
  const fan = [[-8, 32, 1], [22, 31, 1], [-36, 28, 1], [48, 26, 1], [-62, 22, 0], [70, 20, 0], [-22, 30, 0], [34, 28, 0], [6, 27, 0], [-82, 16, 0], [86, 15, 0]];
  foliage(b, fan.map(([deg, lg, z]) => {
    const a = deg * Math.PI / 180, bx = 17, by = 38, droop = Math.max(0, Math.abs(deg) - 40) * 0.16;
    const tip = [bx + Math.sin(a) * lg * 0.72, by - Math.cos(a) * lg + droop * 1.4];
    const bend = [bx + Math.sin(a * 0.85) * lg * 0.5, by - Math.cos(a * 0.85) * lg * 0.62 - droop * 0.4];
    return [bx, by, bend[0], bend[1], tip[0], tip[1], Math.abs(deg) > 60 ? 1.9 : 2.4, z];
  }));
  pot(b, 9, 24, 39, 54);
  rim(b, LEAF); rim(b, PORCELAIN);
  return finish(b, [10, 16, 12], [7, 26, 55, 0.55, 1]);
}

// A small robot toy (a white helmet, a dark visor with two lit eyes, a little body).
function robot(b, x, y) {
  const W = PORCELAIN;
  b.R(x + 1, y, x + 6, y + 5, W[3]); b.row(y, x + 2, x + 5, W[4]); b.col(x + 1, y + 1, y + 5, W[4]); b.col(x + 6, y + 1, y + 5, W[1]);
  b.R(x + 2, y + 2, x + 5, y + 4, GRAPHITE[0]); b.set(x + 3, y + 3, hex("#9fd8ff")); b.set(x + 4, y + 3, hex("#9fd8ff"));
  b.R(x + 2, y + 6, x + 5, y + 9, W[2]); b.col(x + 2, y + 6, y + 9, W[3]); b.set(x + 3, y + 7, LAVENDER[1]);
  b.dots([[x + 1, y + 7], [x + 6, y + 7], [x + 2, y + 10], [x + 5, y + 10]], W[1]);
}
function shelfWide() {
  const rnd = P.rng(21), b = new Art(68, 58), S = WALNUT;
  const y0 = 20, y1 = 56;
  b.R(1, y0, 66, y1, S[2]);
  b.row(y0, 1, 66, S[4]); b.row(y0 + 1, 2, 65, S[3]); b.col(1, y0 + 1, y1, S[3]); b.col(66, y0 + 1, y1, S[1]);
  for (const [cx0, cx1] of [[3, 22], [24, 43], [45, 64]]) for (const [ry0, ry1] of [[y0 + 2, y0 + 17], [y0 + 20, y1 - 2]]) {
    b.R(cx0, ry0, cx1, ry1, S[0]); b.row(ry0, cx0, cx1, [20, 11, 8]); b.col(cx0, ry0, ry1, [24, 13, 9]);
  }
  for (const y of [y0 + 18, y0 + 19]) b.row(y, 2, 65, y === y0 + 18 ? S[3] : S[1]);
  b.col(23, y0 + 2, y1, S[3]); b.col(44, y0 + 2, y1, S[3]);
  // Their contents.
  books(b, rnd, 4, 21, y0 + 17, 12);
  books(b, rnd, 25, 34, y0 + 17, 11); b.R(36, y0 + 10, 42, y0 + 17, CLAY[1]); b.row(y0 + 10, 36, 42, CLAY[3]); b.col(42, y0 + 11, y0 + 17, CLAY[0]);
  pot(b, 50, 58, y0 + 11, y0 + 17, PORCELAIN); foliage(b, [[54, y0 + 11, 50, y0 + 5, 1.8, 0], [54, y0 + 11, 58, y0 + 5, 1.8, 0], [54, y0 + 11, 54, y0 + 4, 1.8, 0]]);
  box(b, 4, y1 - 9, 12, y1 - 2, fromHex("#4a5f82", -0.14, 0.12, 5)); box(b, 13, y1 - 7, 21, y1 - 2, fromHex("#6a4f8e", -0.14, 0.12, 5));
  books(b, rnd, 25, 43, y1 - 2, 11);
  books(b, rnd, 46, 54, y1 - 2, 11); cyl(b, 57, 62, y1 - 9, y1 - 2, fromHex("#7a8fb5", -0.15, 0.15, 5));
  // On top: a short stack of books, the robot toy, a trailing plant whose vines fall over the side.
  [["#5a3a8e", 4], ["#a27a3c", 3], ["#3f5f8f", 4]].forEach(([h, t], i) => { const R = fromHex(h, -0.1, 0.1, 4); b.R(6 + i, y0 - 2 - i * 2, 18 - i, y0 - 1 - i * 2, R[1]); b.row(y0 - 2 - i * 2, 6 + i, 18 - i, R[3]); });
  robot(b, 28, y0 - 11);
  pot(b, 50, 60, y0 - 7, y0 - 1, CLAY);
  const rv = P.rng(9);
  for (const [vx0, len] of [[51, 18], [55, 26], [59, 14], [61, 22]]) {
    let vx = vx0, side = 1;
    for (let y = y0 - 6; y < y0 - 6 + len; y++) {
      if (y > y0 && vx < 63) vx = 63 + (vx0 % 2);                           // the vines fall over the side
      if (rv() < 0.2) vx += rv() < 0.5 ? -1 : 1;
      b.set(vx, y, LEAF[1]);
      if ((y - y0) % 3 === 0) { if (side > 0) { b.set(vx + 1, y, LEAF[3]); b.set(vx + 2, y, LEAF[2]); b.set(vx + 1, y + 1, LEAF[1]); } else { b.set(vx - 1, y, LEAF[4]); b.set(vx - 2, y, LEAF[3]); b.set(vx - 1, y + 1, LEAF[2]); } side = -side; }
    }
  }
  foliage(b, [[55, y0 - 7, 49, y0 - 12, 2, 0], [55, y0 - 7, 61, y0 - 13, 2, 0], [55, y0 - 7, 55, y0 - 14, 2, 0]]);
  rim(b, S);
  return finish(b, [22, 12, 8], [1, 67, 57, 0.55, 1]);
}
module.exports = { sofaSet, beanbag, tallLamp, plantTall, plantMid, shelfWide, rug, robot };
