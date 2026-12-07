// The library corner (round 4): tall walnut bookcases, a letter board on an easel, and a small
// orange cat asleep in a round bed (two frames: its back rises and falls as it breathes). One
// light (top left); the cat and its bed are shaded as round, the letter board is flat.
const { cyl, inset, box, finish, books, foliage, pot, P, Art, Fine, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { letter, measure } = require("./text.js");
const { WALNUT, HONEY, CLAY, LEAF, PORCELAIN, LAVENDER, GRAPHITE, CREAM } = PAL;

function shelfTall(seed = 31) {
  const rnd = P.rng(seed), b = new Fine(42, 84), S = WALNUT, K = b.K, y0 = 14, y1 = 82;
  const X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // The case: sides lit on the left (an edge, a face with long grain), dark on the right; a crown
  // moulding on top (a lit lip, a shadow line under it); a plinth at the foot.
  b.fR(X(1), X(y0), E(40), E(y1), S[2]);
  b.fcol(X(1), X(y0) + 2, E(y1), S[4]); b.fcol(X(1) + 1, X(y0) + 2, E(y1), S[3]);
  for (const gx of [X(1) + 2, X(2) + 1]) for (let y = X(y0) + 4 + (gx % 5); y < E(y1) - 4; y += 13) b.fcol(gx, y, y + 6, S[3]);
  b.fcol(E(40), X(y0) + 2, E(y1), S[0]); b.fcol(E(40) - 1, X(y0) + 2, E(y1), S[1]);
  for (let y = X(y0) + 9; y < E(y1) - 4; y += 15) b.fcol(E(39) - 1, y, y + 5, S[1]);
  b.frow(X(y0), X(1), E(40), S[5]); b.frow(X(y0) + 1, X(1), E(40), S[4]); b.frow(X(y0) + 2, X(1) + 1, E(40) - 1, S[3]); b.frow(X(y0) + 3, X(1) + 1, E(40) - 1, S[1]);
  b.frow(X(y1 - 1), X(1) + 2, E(40) - 2, S[3]); b.frow(E(y1), X(1), E(40), S[0]);
  // The back: dark boards, their seams a step lighter.
  b.fR(X(3), X(y0 + 2), E(38), E(y1 - 2), S[0]);
  for (let x = X(3) + 9; x < E(38); x += 12) b.fcol(x, X(y0 + 2), E(y1 - 2), S[1]);
  const boards = [y0 + 15, y0 + 28, y0 + 41, y0 + 54];
  // The shelves: a lit front edge, the face, a dark underside; a soft shadow on the back below.
  for (const y of [y0 + 2, ...boards.map((v) => v + 2)]) { b.frow(X(y), X(3), E(38), [20, 11, 8]); b.frow(X(y) + 1, X(3), E(38), [20, 11, 8], 0.45); }
  for (const y of boards) { b.frow(X(y), X(2), E(39), S[4]); b.frow(X(y) + 1, X(2), E(39), S[3]); b.frow(X(y) + 2, X(3), E(38), S[2]); b.frow(X(y) + 3, X(3), E(38), S[1]); }
  books(b, rnd, 4, 37, boards[0] - 1, 11);
  books(b, rnd, 4, 25, boards[1] - 1, 10);
  const BX = fromHex("#3f5f8f", -0.14, 0.1, 5);
  box(b, 28, boards[1] - 7, 37, boards[1] - 1, BX);
  b.fR(X(30), X(boards[1] - 5), E(35), X(boards[1] - 3), CREAM[2]); b.frow(X(boards[1] - 5), X(30), E(35), CREAM[3]); b.frow(X(boards[1] - 4) + 1, X(31), E(33), CREAM[0]);
  b.frow(X(boards[1] - 7) + 2, X(28) + 1, E(37) - 1, BX[0], 0.5);                            // the lid's edge
  books(b, rnd, 4, 15, boards[2] - 1, 10); pot(b, 18, 25, boards[2] - 6, boards[2] - 1, PORCELAIN);
  foliage(b, [[21, boards[2] - 6, 17, boards[2] - 11, 1.7, 0], [21, boards[2] - 6, 25, boards[2] - 11, 1.7, 0], [21, boards[2] - 6, 21, boards[2] - 12, 1.7, 0]]);
  books(b, rnd, 28, 37, boards[2] - 1, 10);
  books(b, rnd, 4, 37, boards[3] - 1, 11);
  // The cupboard: two doors (recessed panels), brass knobs lit top left with a shadow.
  inset(b, 4, boards[3] + 3, 20, y1 - 2, S, 2); inset(b, 21, boards[3] + 3, 37, y1 - 2, S, 2);
  for (const kx of [X(18) + 1, X(23)]) { const ky = X(boards[3] + 8); b.fR(kx, ky, kx + 1, ky + 1, HONEY[3]); b.fset(kx, ky, HONEY[6]); b.fset(kx + 1, ky + 1, HONEY[1]); b.fset(kx + 2, ky + 2, S[0], 0.7); }
  // On top: a jar with a lid, a plant with vines over the front edge.
  const JR = fromHex("#5a6f8e", -0.14, 0.12, 5);
  cyl(b, 6, 11, y0 - 6, y0 - 1, JR, { hard: true });
  b.frow(X(y0 - 6), X(6), E(11), JR[4]); b.fcol(X(6) + 2, X(y0 - 5), E(y0 - 2), [255, 255, 255], 0.3);
  b.fR(X(6), X(y0 - 7), E(11), E(y0 - 7), GRAPHITE[2]); b.frow(X(y0 - 7), X(6), E(11), GRAPHITE[4]); b.fset(X(6), X(y0 - 7) + 1, GRAPHITE[3]);
  pot(b, 24, 34, y0 - 7, y0 - 1, CLAY);
  foliage(b, [[29, y0 - 7, 22, y0 - 13, 2.2, 0], [29, y0 - 7, 36, y0 - 13, 2.2, 0], [29, y0 - 7, 29, y0 - 14, 2.2, 0], [29, y0 - 7, 24, y0 - 14, 1.8, 1]]);
  // Vines: a stem one fine pixel thin wandering down, small leaves on alternate sides (lit on top).
  const rv = P.rng(seed + 7);
  for (const [vx0, len] of [[25, 14], [30, 22], [34, 10]]) {
    let vx = X(vx0), side = vx0 % 2 ? 1 : -1;
    for (let y = X(y0 - 2); y < X(y0 - 2 + len); y++) {
      if (rv() < 0.12) vx += rv() < 0.5 ? -1 : 1;
      b.fset(vx, y, LEAF[2]);
      if ((y - X(y0)) % 4 === 0) {
        const lx = vx + side;
        b.fdots([[lx, y], [lx + side, y], [lx + side * 2, y], [lx, y + 1], [lx + side, y + 1], [lx + side * 2, y + 1], [lx + side, y + 2]], LEAF[3]);
        b.fdots([[lx + side, y - 1], [lx + side * 2, y - 1]], LEAF[4]); b.fdots([[lx + side * 2, y + 2], [lx + side, y + 3]], LEAF[1]);
        side = -side;
      }
    }
  }
  rim(b, S);
  return finish(b, [22, 12, 8], [1, 41, 83, 0.55, 1]);
}

// A letter board on a walnut easel: dark felt with grooves, cream letters, a small heart.
function easelSign() {
  const b = new Fine(34, 60), S = WALNUT, F = fromHex("#241a30", -0.06, 0.1, 4), K = b.K, X = (u) => u * K, E = (u) => (u + 1) * K - 1;
  // The easel's legs behind the board: two splayed front legs (lit on their left), a back leg.
  b.fline(X(10), X(4), X(4), E(58), S[4]); b.fline(X(10) + 1, X(4), X(4) + 1, E(58), S[3]); b.fline(X(10) + 2, X(4), X(4) + 2, E(58), S[1]);
  b.fline(X(23) + 1, X(4), X(29) + 1, E(58), S[3]); b.fline(X(23) + 2, X(4), X(29) + 2, E(58), S[2]); b.fline(X(23) + 3, X(4), X(29) + 3, E(58), S[0]);
  b.fcol(X(17), X(2), E(54), S[1]); b.fcol(X(17) + 1, X(2), E(54), S[0]);
  // The board: a walnut frame lit top left (an edge and a face), the felt with its grooves.
  b.fR(X(2), X(6), E(31), E(36), S[2]); b.frow(X(6), X(2), E(31), S[5]); b.frow(X(6) + 1, X(2), E(31), S[3]); b.fcol(X(2), X(6) + 1, E(36), S[4]); b.fcol(X(2) + 1, X(6) + 2, E(36), S[3]);
  b.frow(E(36), X(2) + 1, E(31), S[0]); b.fcol(E(31), X(6) + 1, E(36), S[1]);
  b.fR(X(4), X(8), E(29), E(34), F[1]); b.frow(X(8), X(4), E(29), F[0]); b.fcol(X(4), X(8), E(34), F[0]);
  for (let y = X(8) + 3; y <= E(34) - 1; y += 3) b.frow(y, X(4) + 1, E(29), F[0]);
  const ink = hex("#efe6d6"), inkLo = hex("#b9ad98");
  for (const [y, word] of [[11, "GOOD"], [17.5, "VIBES"], [24, "ONLY"]]) {
    const w = measure(word, true, b), x = 4 + (26 - w) / 2;
    letter(b, x, y + 0.5, word, inkLo, { bold: true }); letter(b, x, y, word, ink, { bold: true });
  }
  const hx = X(16) + 1, hy = X(30) + 1, HT = [[-3, 0], [-2, -1], [-1, -1], [1, -1], [2, -1], [3, 0]];
  for (let j = 0; j < 6; j++) { const half = [3, 3, 3, 2, 1, 0][j]; for (let i = -half; i <= half; i++) if (!(j === 0 && i === 0)) b.fset(hx + i, hy + j, hex("#c79bf0")); }
  b.fdots(HT.map(([i, j]) => [hx + i, hy + j]), hex("#c79bf0")); b.fdots([[hx - 2, hy], [hx - 2, hy - 1]], hex("#e6cdfc")); b.fdots([[hx + 2, hy + 2], [hx + 1, hy + 3]], hex("#9a6ad0"));
  // The ledge it rests on: a lit top, a dark front.
  b.fR(X(1), X(37), E(32), E(38), S[2]); b.frow(X(37), X(1), E(32), S[5]); b.frow(X(37) + 1, X(1), E(32), S[4]); b.frow(E(38), X(1), E(32), S[0]);
  b.fR(X(6), X(37) - 1, X(9), X(37) - 1, hex("#efe6d6"));
  rim(b, S);
  return finish(b, [20, 11, 8], [3, 31, 59, 0.45, 1]);
}

// The cat in its bed. `breath` 0 or 1: the back a little higher on 1.
function catBed(breath = 0) {
  const b = new Fine(50, 30), K = b.K, BED = fromHex("#2c2638", -0.1, 0.18, 6), IN = fromHex("#4a3f5c", -0.12, 0.08, 4);
  const cx = 25, cy = 19;
  // The bed: a padded ring (shaded as a torus: lit on its top left), its hollow a step darker,
  // a seam along the ring's top.
  b.each(0, 0, 49, 28, (x, y, fx, fy) => {
    const u = (x - cx) / 22, v = (y - cy) / 10, d = Math.hypot(u, v);
    if (d > 1) return;
    const ui = (x - cx) / 15, vi = (y - cy + 2) / 5.6, di = Math.hypot(ui, vi);
    if (di < 1) { b.fset(fx, fy, IN[di > 0.8 && vi < 0 ? 0 : di > 0.55 && vi < 0 ? 1 : 2]); return; }
    const r = (d - 0.62) / 0.38, a = Math.atan2(v, u), nx = Math.cos(a) * r, ny = Math.sin(a) * r;
    let t = lambert(nx * 1.2, ny * 1.2, Math.sqrt(Math.max(0.05, 1 - r * r)), 0.15);
    if (Math.abs(r - 0.1) < 0.06) t -= 0.12;
    b.fset(fx, fy, band(BED, Math.max(0, Math.min(1, t)), fx, fy, 0.15));
  });
  // The cat: an orange tabby curled up, its head on the left (toward us), the tail round the
  // front. Body and head shaded as round from the one light; thin stripes curving over the back;
  // a crease where the head meets the body.
  const O = fromHex("#d9822f", -0.26, 0.14, 6), WH = fromHex("#efe3cf", -0.16, 0.04, 3), INKC = hex("#3b2418"), PINK = hex("#e8a0a0");
  const body = { x: cx + 3, y: cy - 3 - breath * 0.5, rx: 11.5, ry: 5.4 + breath * 0.5 };
  const head = { x: cx - 8, y: cy - 2, r: 4.8 };
  const part = new Map();
  const shade = (u, v, dd, fx, fy) => band(O, lambert(u, v * 1.1, Math.sqrt(Math.max(0, 1 - dd)), 0.2), fx, fy, 0.12);
  b.each(6, 4, 45, 27, (x, y, fx, fy) => {
    const bu = (x - body.x) / body.rx, bv = (y - body.y) / body.ry, bd = bu * bu + bv * bv;
    if (bd > 1) return;
    let c = shade(bu, bv, bd, fx, fy);
    const sx = (bu * 4.2 + bv * bv * 1.1) % 1;
    if (bv < 0.5 && Math.abs(bu) < 0.8 && ((sx + 1) % 1) < 0.1) c = O[1];
    b.fset(fx, fy, c); part.set(fy * b.w + fx, "b");
  });
  b.each(6, 4, 45, 27, (x, y, fx, fy) => {
    const hu = (x - head.x) / head.r, hv = (y - head.y) / (head.r * 0.88), hd = hu * hu + hv * hv;
    if (hd > 1) return;
    const edge = hd > 0.78 && hu > 0.3 && part.get(fy * b.w + fx) === "b";
    let c = edge ? O[1] : shade(hu, hv, hd, fx, fy);
    if (hv < -0.35 && Math.abs(hu) < 0.4 && ((fx + 1) % 3 === 0)) c = O[2];              // the tabby's forehead stripes
    b.fset(fx, fy, c); part.set(fy * b.w + fx, "h");
  });
  // Ears: little triangles lit on their left, pink inside.
  const HX = Math.round(head.x * K), TOP = Math.round((head.y - head.r * 0.88) * K);
  for (const [ex, lit] of [[HX - 6, true], [HX + 5, false]]) {
    for (let j = 0; j < 5; j++) for (let i = -j; i <= j; i++) b.fset(ex + i, TOP - 4 + j, O[lit ? (i < 0 ? 5 : 4) : (i < 0 ? 3 : 2)]);
    b.fdots([[ex, TOP - 2], [ex, TOP - 1], [ex - 1, TOP], [ex + 1, TOP - 1]], PINK);
  }
  // The face: eyes closed (curved lines), a pink nose and its mouth, a white muzzle, whiskers;
  // white paws tucked in front.
  const FY = Math.round(head.y * K);
  b.fdots([[HX - 6, FY], [HX - 5, FY + 1], [HX - 4, FY + 1], [HX - 3, FY]], INKC);
  b.fdots([[HX + 2, FY], [HX + 3, FY + 1], [HX + 4, FY + 1], [HX + 5, FY]], INKC);
  b.fR(HX - 2, FY + 4, HX + 1, FY + 6, WH[2]); b.fdots([[HX - 3, FY + 5], [HX + 2, FY + 5]], WH[1]);
  b.fR(HX - 1, FY + 3, HX, FY + 3, PINK); b.fset(HX - 1, FY + 4, INKC, 0.5);
  b.fdots([[HX - 4, FY + 4], [HX - 5, FY + 4], [HX - 6, FY + 3], [HX + 3, FY + 4], [HX + 4, FY + 4], [HX + 5, FY + 3]], WH[2], 0.8);
  b.fR(HX - 6, FY + 8, HX - 3, FY + 9, WH[1]); b.fR(HX + 2, FY + 8, HX + 5, FY + 9, WH[1]); b.frow(FY + 8, HX - 6, HX - 4, WH[2]); b.frow(FY + 8, HX + 2, HX + 4, WH[2]);
  b.fdots([[HX - 5, FY + 9], [HX + 3, FY + 9]], WH[0]);
  // The tail: round the front from the body's right end (two fine pixels thick, lit on top,
  // stripes), its white tip by the paws.
  const TY = Math.round((body.y + body.ry * 0.82) * K), TX1 = Math.round((body.x + body.rx) * K) - 2;
  for (let x = HX + 8; x <= TX1; x++) {
    const y = TY - Math.round(Math.max(0, x - (body.x + body.rx - 5) * K) * 0.6);
    const st = (x - HX) % 7 < 2;
    b.fset(x, y, st ? O[2] : O[4]); b.fset(x, y + 1, st ? O[1] : O[3]); b.fset(x, y + 2, O[1]);
  }
  b.fR(HX + 7, TY, HX + 10, TY + 2, WH[2]); b.frow(TY, HX + 7, HX + 10, WH[2]); b.fset(HX + 7, TY + 2, WH[1]);
  rim(b, O);
  return finish(b, [16, 10, 18], [6, 44, 29, 0.5, 1]);
}
module.exports = { shelfTall, easelSign, catBed };
