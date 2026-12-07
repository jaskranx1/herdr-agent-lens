// The lounge (round 4): a purple velvet sofa on a rug with a low table (a laptop, a mug, a small
// plant), a beanbag, a tall floor lamp lit warm, a tall plant in a white pot, a low bookcase with
// a robot toy and a trailing plant. One light (top left); cushions shaded as pillows; the rug's
// tones come from its pattern (it's flat).
const { cyl, inset, box, finish, books, foliage, pot, pillow, P, Art, Fine, band, lambert, rim, shadow, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { VELVET, RUG, WALNUT, HONEY, CHAR, STEEL, GRAPHITE, CREAM, PORCELAIN, LEAF, LAVENDER, CLAY, MET } = PAL;

// A rug on the floor (flat: its tones come from its pattern), on the fine grid: a dark edge, a
// border band, a light line inside it, a field of linked diamonds (lines one fine pixel thin, a
// dot at each centre), cut corners, a cream fringe on its short ends.
function rug(b, x0, y0, x1, y1, R = RUG, { fringe = true } = {}) {
  const K = b.K, fr = fringe ? 3 : 0, X0 = x0 * K + fr, Y0 = y0 * K, X1 = (x1 + 1) * K - 1 - fr, Y1 = (y1 + 1) * K - 1;
  const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
  for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
    const ex = Math.min(x - X0, X1 - x), ey = Math.min(y - Y0, Y1 - y);
    if (ex + ey < 3) continue;                                            // cut corners
    let k = 2;
    if (ex === 0 || ey === 0) k = 0;
    else if (ex < 4 || ey < 4) k = 1;
    else if (ex === 6 || ey === 6) k = 3;
    else if (ex >= 9 && ey >= 9) {
      const dx = Math.abs((((x - cx) % 16) + 24) % 16 - 8), dy = Math.abs((((y - cy) % 12) + 18) % 12 - 6);
      const d = dx / 8 + dy / 6;
      if (Math.abs(d - 1) < 0.07) k = 3; else if (d < 0.2) k = 1;
    }
    b.fset(x, y, R[k]);
  }
  if (fringe) for (let y = Y0 + 3; y <= Y1 - 3; y += 2) for (const [xa, dir] of [[X0 - 1, -1], [X1 + 1, 1]]) {
    const n = 2 + ((y >> 1) % 2);
    for (let i = 0; i < n; i++) b.fset(xa + dir * i, y, i === n - 1 ? CREAM[1] : CREAM[2]);
  }
}

function sofaSet() {
  const b = new Fine(150, 66), V = VELVET, K = b.K, T = WALNUT;
  rug(b, 2, 42, 147, 64);
  // Shadow of the sofa on the rug, softening at its ends.
  b.fR(48, 94, 257, 97, RUG[0]); b.frow(98, 52, 253, RUG[0], 0.6); b.frow(99, 58, 247, RUG[0], 0.3);
  // The back frame: a long rounded bolster behind the cushions.
  pillow(b, 25, 12, 125, 24, V, { lo: 0.1, hi: 0.85, round: 1.6 });
  b.frow(25, 54, 247, V[3]);                                               // piping along its top
  // Back cushions, three across, each tufted: two buttons with creases running out from them.
  for (const [x0, x1] of [[29, 60], [61, 92], [93, 122]]) {
    pillow(b, x0, 16, x1, 33, V, { lo: 0.18, hi: 1, round: 1.4 });
    for (const t of [0.3, 0.7]) {
      const bx = Math.round((x0 + (x1 - x0 + 1) * t) * K), by = 46;
      b.fdots([[bx - 3, by - 2], [bx + 2, by - 2], [bx - 3, by + 1], [bx + 2, by + 1]], V[2]);
      b.fR(bx - 1, by - 1, bx, by, V[1]); b.fset(bx, by, V[0]); b.fset(bx - 1, by - 1, V[3]);
    }
  }
  // Seat cushions: their top faces (lit), piping along the front edge, then the front faces a
  // step darker with a stitched seam; a dark gap between cushions.
  for (const [x0, x1] of [[29, 60], [61, 92], [93, 122]]) {
    pillow(b, x0, 33, x1, 38, V, { lo: 0.35, hi: 1, round: 1.2 });
    const X0 = x0 * K, X1 = (x1 + 1) * K - 1;
    b.fR(X0, 78, X1, 85, V[2]); b.frow(78, X0 + 1, X1 - 1, V[4]); b.frow(79, X0 + 1, X1 - 1, V[3]);
    b.fcol(X1, 78, 85, V[1]); b.fcol(X0, 79, 85, V[3]);
    for (let x = X0 + 3; x <= X1 - 3; x += 3) b.fset(x, 82, V[1]);
    b.frow(85, X0 + 1, X1, V[1]);
  }
  for (const x of [121, 185]) { b.fcol(x, 70, 77, V[1]); b.fcol(x, 78, 85, V[0]); }
  // The base and the legs: a kick rail, tapered walnut legs lit on their left with brass caps.
  b.fR(54, 86, 249, 91, V[1]); b.frow(86, 55, 248, V[2]); b.frow(91, 56, 247, V[0]);
  for (const lx of [60, 240]) {
    b.fR(lx, 92, lx + 3, 95, T[2]); b.fcol(lx, 92, 95, T[4]); b.fcol(lx + 3, 92, 95, T[0]);
    b.fR(lx + 1, 96, lx + 2, 97, T[1]); b.fset(lx + 1, 96, T[3]);
    b.fR(lx + 1, 98, lx + 2, 98, hex("#c9a04a"));
  }
  // Arms: rolled, lit on their tops and left sides, piping where the roll meets the face.
  for (const [x0, x1] of [[19, 30], [121, 132]]) {
    pillow(b, x0, 20, x1, 45, V, { lo: 0.12, hi: 0.95, round: 1.2 });
    b.frow(40, x0 * K + 4, (x1 + 1) * K - 5, V[5]); b.frow(41, x0 * K + 3, (x1 + 1) * K - 4, V[4]);
    b.frow(52, x0 * K + 2, (x1 + 1) * K - 3, V[1]); b.frow(53, x0 * K + 2, (x1 + 1) * K - 3, V[3], 0.6);
  }
  // Throw pillows: cream on the left (a fold across it), lavender on the right with a seam and a
  // button; both tipped a little.
  const CR = fromHex("#e8dcc6", -0.3, 0.05, 5), LV = fromHex("#b9a3e8", -0.3, 0.06, 5);
  pillow(b, 32, 24, 44, 34, CR, { lo: 0.1, hi: 1, round: 1.4 });
  pillow(b, 107, 24, 119, 34, LV, { lo: 0.1, hi: 1, round: 1.4 });
  b.fline(67, 51, 87, 67, CR[2]); b.fline(68, 51, 88, 67, CR[4], 0.5);
  b.fdots([[66, 49], [89, 49], [66, 69], [89, 69]], CR[3]);
  b.fline(216, 50, 237, 68, LV[2]); b.fR(226, 58, 227, 59, LV[1]); b.fset(226, 58, LV[4]);
  // The low table: its top seen from above (lit, long grain one fine pixel thin), the front edge
  // lit along its top, two legs lit on their left.
  b.fR(92, 94, 209, 105, T[3]);
  const rnd = P.rng(8);
  for (let i = 0; i < 16; i++) { const y = 96 + Math.floor(rnd() * 10), x = 94 + Math.floor(rnd() * 100), n = 10 + Math.floor(rnd() * 24); b.frow(y, x, Math.min(207, x + n), rnd() < 0.75 ? T[2] : T[4]); }
  b.frow(94, 92, 209, T[5]); b.frow(95, 93, 208, T[4]); b.fcol(92, 95, 105, T[4]);
  b.fR(92, 106, 209, 111, T[1]); b.frow(106, 92, 209, T[2]); b.frow(111, 93, 208, T[0]);
  for (const lx of [96, 202]) { b.fR(lx, 112, lx + 3, 121, T[1]); b.fcol(lx, 112, 121, T[3]); b.fcol(lx + 3, 112, 121, T[0]); b.frow(112, lx, lx + 3, T[0]); }
  b.frow(122, 100, 205, RUG[0], 0.8); b.frow(123, 104, 201, RUG[0], 0.4);              // its shadow
  // On it: a laptop open toward the sofa (the lid's back: brushed, lit at its top and left, a
  // round sticker), its base; a book lying flat; a mug; a succulent in a clay pot.
  const L = STEEL;
  b.fR(132, 80, 163, 99, L[2]);
  for (let y = 82; y < 98; y += 3) b.frow(y, 134, 161, L[3], 0.35);
  b.frow(80, 133, 162, L[4]); b.fcol(132, 81, 99, L[3]); b.fcol(163, 81, 99, L[1]); b.frow(99, 133, 163, L[1]);
  b.fR(146, 87, 149, 90, LAVENDER[2]); b.fset(146, 87, LAVENDER[3]); b.fset(149, 90, LAVENDER[1]);
  b.fR(128, 100, 167, 103, L[3]); b.frow(100, 128, 167, L[4]); b.frow(103, 129, 167, L[1]); b.fR(144, 101, 151, 101, L[2]);
  b.fR(170, 98, 186, 103, hex("#3c6767")); b.frow(98, 170, 186, hex("#548a8a")); b.frow(103, 171, 186, CREAM[2]); b.fcol(186, 99, 102, CREAM[1]); b.fcol(183, 98, 102, hex("#d8b25a"));
  cyl(b, 53, 57, 46, 51, CREAM); b.frow(92, 106, 115, CREAM[3]); b.frow(93, 107, 114, [74, 43, 23]);
  b.fdots([[116, 95], [117, 95], [118, 96], [118, 97], [118, 98], [117, 99], [116, 99]], CREAM[1]);
  pot(b, 89, 95, 47, 51, CLAY);
  foliage(b, [[92, 47, 88, 41, 1.6, 0], [92, 47, 96, 41, 1.6, 0], [92, 47, 92, 40, 1.6, 0]]);
  rim(b, V);
  return finish(b, [12, 8, 18]);
}

function beanbag() {
  const b = new Fine(32, 26), R = fromHex("#2a2236", -0.12, 0.2, 6);
  // Round, a little taller at the back; shaded per fine pixel. The dent where someone sat (a soft
  // hollow, shade on its lit side), seams between the cover's panels, a carry loop on top.
  b.each(0, 0, 31, 23, (x, y, fx, fy) => {
    const u = (x - 16) / 14.5, v = (y - 15) / 10, top = v < 0 ? v * 1.15 : v, d = u * u + top * top;
    if (d > 1) return;
    const nz = Math.sqrt(Math.max(0, 1 - d));
    let t = lambert(u, top, nz, 0.15);
    const dx = (x - 17) / 7, dy = (y - 11) / 3.5, dd = dx * dx + dy * dy;
    if (dd < 1) t -= dy < 0 ? 0.16 * (1 - dd) : -0.05 * (1 - dd);
    b.fset(fx, fy, band(R, Math.max(0, Math.min(1, t)), fx, fy, 0.16));
  });
  for (const [x0, y0, x1, y1] of [[18, 20, 27, 14], [44, 14, 53, 20], [12, 34, 14, 44], [52, 30, 55, 42]]) b.fline(x0, y0, x1, y1, R[1]);
  b.fline(19, 21, 27, 15, R[3]); b.fline(45, 15, 53, 21, R[2]);
  b.frow(5, 30, 34, R[1]); b.fdots([[29, 6], [35, 6]], R[1]); b.frow(4, 31, 33, R[3]);
  return finish(b, [10, 7, 14], [3, 28, 24, 0.5, 2]);
}

function tallLamp() {
  const b = new Fine(22, 78), K = b.K, SH = fromHex("#f2c879", -0.3, 0.12, 5);
  // The drum lit from inside: brighter low down (the bulb), darker at its sides, faint pleats;
  // a dark top rim, a bright bottom edge where the light spills out.
  for (let y = 4; y <= 33; y++) {
    const half = 12 + Math.floor((y - 4) / 5);
    for (let x = 22 - half; x <= 21 + half; x++) {
      let k = y > 23 ? 4 : y > 13 ? 3 : 2;
      const e = Math.min(x - (22 - half), 21 + half - x);
      if (e === 0) k -= x < 22 ? 1 : 2; else if (e === 1 && x > 22) k -= 1;
      if (e > 2 && (x - 22 + half) % 5 === 0 && y < 31) k -= 1;
      b.fset(x, y, SH[Math.max(0, Math.min(4, k))]);
    }
  }
  b.frow(4, 12, 31, SH[1]); b.frow(5, 13, 30, SH[2]);
  b.frow(34, 10, 33, [255, 240, 196]); b.frow(35, 12, 31, [255, 226, 160]);
  // The pole: lit on its left, a joint halfway, a weighted round base.
  b.fcol(20, 36, 147, MET[4]); b.fcol(21, 36, 147, MET[3]); b.fcol(22, 36, 147, MET[1]);
  b.fR(19, 90, 23, 92, MET[2]); b.frow(90, 19, 23, MET[5]); b.fset(23, 92, MET[0]);
  b.fR(10, 148, 33, 151, MET[1]); b.frow(148, 12, 31, MET[4]); b.frow(149, 11, 32, MET[3]); b.fset(10, 149, MET[2]); b.frow(151, 11, 32, MET[0]);
  finish(b, [14, 10, 8], [4, 17, 76, 0.45, 1]);
  glow(b, 10.5, 10, 11, 10, PAL.AMBER, 0.2);
  glow(b, 10.5, 76.5, 10.5, 1.6, PAL.AMBER, 0.24);
  return b;
}

function plantTall() {
  const b = new Fine(38, 78);
  // A fan of long arching leaves (like a palm), gaps between them; the low ones droop.
  const fan = [[-8, 46, 1], [22, 44, 1], [-36, 40, 1], [48, 36, 1], [-62, 30, 0], [70, 28, 0], [-22, 42, 0], [34, 40, 0], [6, 38, 0], [-82, 22, 0], [86, 20, 0]];
  foliage(b, fan.map(([deg, lg, z]) => {
    const a = deg * Math.PI / 180, bx = 19, by = 52, droop = Math.max(0, Math.abs(deg) - 40) * 0.22;
    const tip = [bx + Math.sin(a) * lg * 0.72, by - Math.cos(a) * lg + droop * 1.4];
    const bend = [bx + Math.sin(a * 0.85) * lg * 0.5, by - Math.cos(a * 0.85) * lg * 0.62 - droop * 0.4];
    return [bx, by, bend[0], bend[1], tip[0], tip[1], Math.abs(deg) > 60 ? 2.4 : 3.1, z];
  }));
  b.fcol(38, 80, 109, LEAF[1]); b.fcol(39, 84, 109, LEAF[2]);           // the stems into the soil
  pot(b, 9, 28, 55, 75);
  rim(b, LEAF); rim(b, PORCELAIN);
  return finish(b, [10, 16, 12], [7, 30, 76, 0.55, 1]);
}

// A smaller palm for a team's spare desk cell (34 x 56): the same fan at about two thirds.
function plantMid() {
  const b = new Fine(34, 56);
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

// A small robot toy (units x, y; 8 x 11): a white helmet lit top left, a dark visor with two lit
// eyes, an antenna, a little body with a lavender chest light, arms, feet.
function robot(b, x, y) {
  const W = PORCELAIN, K = b.K, X = x * K, Y = y * K, EYE = hex("#9fd8ff");
  b.fR(X + 2, Y + 1, X + 13, Y + 11, W[3]); b.frow(Y + 1, X + 4, X + 11, W[4]); b.fcol(X + 2, Y + 3, Y + 10, W[4]); b.fcol(X + 13, Y + 3, Y + 11, W[1]); b.frow(Y + 11, X + 3, X + 13, W[1]);
  b.fclear([[X + 2, Y + 1], [X + 3, Y + 1], [X + 2, Y + 2], [X + 13, Y + 1], [X + 12, Y + 1], [X + 13, Y + 2]]);
  b.fcol(X + 8, Y - 2, Y, GRAPHITE[2]); b.fset(X + 8, Y - 3, hex("#e5534b"));
  b.fR(X + 4, Y + 4, X + 11, Y + 9, GRAPHITE[0]); b.frow(Y + 4, X + 5, X + 10, GRAPHITE[1]);
  b.fR(X + 5, Y + 6, X + 6, Y + 7, EYE); b.fR(X + 9, Y + 6, X + 10, Y + 7, EYE); b.fset(X + 5, Y + 6, [235, 250, 255]); b.fset(X + 9, Y + 6, [235, 250, 255]);
  b.fR(X + 4, Y + 12, X + 11, Y + 19, W[2]); b.fcol(X + 4, Y + 12, Y + 19, W[3]); b.fcol(X + 11, Y + 13, Y + 19, W[1]);
  b.fR(X + 7, Y + 14, X + 8, Y + 15, LAVENDER[1]); b.fset(X + 7, Y + 14, LAVENDER[3]);
  b.fR(X + 2, Y + 13, X + 3, Y + 17, W[2]); b.fR(X + 12, Y + 13, X + 13, Y + 17, W[1]);
  b.fR(X + 4, Y + 20, X + 6, Y + 21, W[1]); b.fR(X + 9, Y + 20, X + 11, Y + 21, W[1]);
}
// Vines from a pot: a stem one fine pixel thin wandering down (`fall(y)` may move it, fine
// pixels), small leaves on alternate sides lit on top.
function vines(b, list, seed, fall = null) {
  const rv = P.rng(seed);
  for (const [fx0, fy0, len] of list) {
    let vx = fx0, side = fx0 % 2 ? 1 : -1;
    for (let y = fy0; y < fy0 + len; y++) {
      if (fall) vx = fall(y, vx, fx0);
      if (rv() < 0.12) vx += rv() < 0.5 ? -1 : 1;
      b.fset(vx, y, LEAF[2]);
      if ((y - fy0) % 4 === 2) {
        const lx = vx + side;
        b.fdots([[lx, y], [lx + side, y], [lx + side * 2, y], [lx, y + 1], [lx + side, y + 1], [lx + side * 2, y + 1], [lx + side, y + 2]], LEAF[3]);
        b.fdots([[lx + side, y - 1], [lx + side * 2, y - 1]], LEAF[4]); b.fdots([[lx + side * 2, y + 2], [lx + side, y + 3]], LEAF[1]);
        side = -side;
      }
    }
  }
}
function shelfWide() {
  const rnd = P.rng(21), b = new Fine(68, 58), S = WALNUT, K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  const y0 = 20, y1 = 56;
  // The case: a lit top lip, sides lit left and dark right, a plinth; six cubbies (dark backs,
  // a shadow under each board), the dividers lit on their left.
  b.fR(X(1), X(y0), E(66), E(y1), S[2]);
  b.frow(X(y0), X(1), E(66), S[5]); b.frow(X(y0) + 1, X(1), E(66), S[4]); b.frow(X(y0) + 2, X(1) + 1, E(66) - 1, S[3]); b.frow(X(y0) + 3, X(1) + 1, E(66) - 1, S[1]);
  b.fcol(X(1), X(y0) + 2, E(y1), S[4]); b.fcol(X(1) + 1, X(y0) + 2, E(y1), S[3]); b.fcol(E(66), X(y0) + 2, E(y1), S[0]); b.fcol(E(66) - 1, X(y0) + 2, E(y1), S[1]);
  b.frow(E(y1), X(1), E(66), S[0]);
  for (const [cx0, cx1] of [[3, 22], [24, 43], [45, 64]]) for (const [ry0, ry1] of [[y0 + 2, y0 + 17], [y0 + 20, y1 - 2]]) {
    b.fR(X(cx0), X(ry0), E(cx1), E(ry1), S[0]);
    b.frow(X(ry0), X(cx0), E(cx1), [20, 11, 8]); b.frow(X(ry0) + 1, X(cx0), E(cx1), [20, 11, 8], 0.45);
    b.fcol(X(cx0), X(ry0), E(ry1), [24, 13, 9]);
    for (let x = X(cx0) + 9; x < E(cx1); x += 12) b.fcol(x, X(ry0) + 2, E(ry1), S[1]);
  }
  b.frow(X(y0 + 18), X(2), E(65), S[4]); b.frow(X(y0 + 18) + 1, X(2), E(65), S[3]); b.frow(X(y0 + 19), X(2), E(65), S[2]); b.frow(E(y0 + 19), X(2), E(65), S[1]);
  for (const dx of [23, 44]) { b.fcol(X(dx), X(y0 + 2), E(y1 - 2), S[4]); b.fcol(X(dx) + 1, X(y0 + 2), E(y1 - 2), S[2]); }
  // Their contents.
  books(b, rnd, 4, 21, y0 + 17, 12);
  books(b, rnd, 25, 34, y0 + 17, 11);
  cyl(b, 36, 42, y0 + 10, y0 + 17, CLAY); b.frow(X(y0 + 10), X(36), E(42), CLAY[3]); b.frow(X(y0 + 10) + 1, X(36) + 1, E(42) - 1, CLAY[0]);
  for (let x = X(37); x < E(42); x += 3) b.fcol(x, X(y0 + 12), X(y0 + 12) + 1, CLAY[1]);
  pot(b, 50, 58, y0 + 11, y0 + 17, PORCELAIN); foliage(b, [[54, y0 + 11, 50, y0 + 5, 1.8, 0], [54, y0 + 11, 58, y0 + 5, 1.8, 0], [54, y0 + 11, 54, y0 + 4, 1.8, 0]]);
  const B1 = fromHex("#4a5f82", -0.14, 0.12, 5), B2 = fromHex("#6a4f8e", -0.14, 0.12, 5);
  box(b, 4, y1 - 9, 12, y1 - 2, B1); box(b, 13, y1 - 7, 21, y1 - 2, B2);
  b.fR(X(6), X(y1 - 6), E(10), X(y1 - 5), CREAM[2]); b.frow(X(y1 - 6), X(6), E(10), CREAM[3]);
  b.fR(X(16), X(y1 - 5), X(17) + 1, X(y1 - 4), B2[0]); b.fset(X(16), X(y1 - 5), B2[3]);
  books(b, rnd, 25, 43, y1 - 2, 11);
  books(b, rnd, 46, 54, y1 - 2, 11);
  const VS = fromHex("#7a8fb5", -0.15, 0.15, 5);
  cyl(b, 57, 62, y1 - 9, y1 - 2, VS); b.frow(X(y1 - 9), X(57) + 1, E(62) - 1, VS[4]); b.fcol(X(58), X(y1 - 8), E(y1 - 3), [255, 255, 255], 0.3);
  // On top: a short stack of books (pages showing on their ends), the robot toy, a trailing plant
  // whose vines fall over the side.
  [["#5a3a8e", 4], ["#a27a3c", 3], ["#3f5f8f", 4]].forEach(([h], i) => {
    const R = fromHex(h, -0.1, 0.1, 4), ya = X(y0 - 2 - i * 2), xa = X(6 + i), xb = E(18 - i);
    b.fR(xa, ya, xb, ya + 3, R[1]); b.frow(ya, xa, xb, R[3]); b.frow(ya + 1, xa, xb, R[2]); b.frow(ya + 3, xa, xb, R[0]);
    b.fR(xb - 1, ya + 1, xb, ya + 2, CREAM[2]); b.fcol(xa, ya, ya + 3, R[2]);
  });
  robot(b, 28, y0 - 11);
  vines(b, [[X(51), X(y0 - 6), 36], [X(55), X(y0 - 6), 52], [X(59), X(y0 - 6), 28], [X(61), X(y0 - 6), 44]], 9,
    (y, vx, fx0) => (y > X(y0) && vx < X(63) ? X(63) + (fx0 % 3) : vx));
  pot(b, 50, 60, y0 - 7, y0 - 1, CLAY);                                     // over the vines' roots
  foliage(b, [[55, y0 - 7, 49, y0 - 12, 2, 0], [55, y0 - 7, 61, y0 - 13, 2, 0], [55, y0 - 7, 55, y0 - 14, 2, 0]]);
  rim(b, S);
  return finish(b, [22, 12, 8], [1, 67, 57, 0.55, 1]);
}
module.exports = { sofaSet, beanbag, tallLamp, plantTall, plantMid, shelfWide, rug, robot, vines };
