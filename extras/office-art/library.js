// The library corner (round 4): tall walnut bookcases, a letter board on an easel, and a small
// orange cat asleep in a round bed (two frames: its back rises and falls as it breathes). One
// light (top left); the cat and its bed are shaded as round, the letter board is flat.
const { cyl, inset, box, finish, books, foliage, pot, P, Art, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { letter, measure } = require("./text.js");
const { WALNUT, HONEY, CLAY, LEAF, PORCELAIN, LAVENDER, GRAPHITE, CREAM } = PAL;

function shelfTall(seed = 31) {
  const rnd = P.rng(seed), b = new Art(42, 84), S = WALNUT, y0 = 14, y1 = 82;
  b.R(1, y0, 40, y1, S[2]);
  b.row(y0, 1, 40, S[4]); b.row(y0 + 1, 2, 39, S[3]); b.col(1, y0 + 1, y1, S[3]); b.col(2, y0 + 2, y1, S[2]); b.col(39, y0 + 2, y1, S[1]); b.col(40, y0 + 1, y1, S[1]);
  b.R(3, y0 + 2, 38, y1 - 2, S[0]);
  const boards = [y0 + 15, y0 + 28, y0 + 41, y0 + 54];
  for (const y of [y0 + 2, ...boards.map((v) => v + 2)]) b.row(y, 3, 38, [20, 11, 8]);
  for (const y of boards) { b.row(y, 2, 39, S[3]); b.row(y + 1, 3, 38, S[1]); }
  books(b, rnd, 4, 37, boards[0] - 1, 11);
  books(b, rnd, 4, 25, boards[1] - 1, 10); box(b, 28, boards[1] - 7, 37, boards[1] - 1, fromHex("#3f5f8f", -0.14, 0.1, 5));
  books(b, rnd, 4, 15, boards[2] - 1, 10); pot(b, 18, 25, boards[2] - 6, boards[2] - 1, PORCELAIN);
  foliage(b, [[21, boards[2] - 6, 17, boards[2] - 11, 1.7, 0], [21, boards[2] - 6, 25, boards[2] - 11, 1.7, 0], [21, boards[2] - 6, 21, boards[2] - 12, 1.7, 0]]);
  books(b, rnd, 28, 37, boards[2] - 1, 10);
  books(b, rnd, 4, 37, boards[3] - 1, 11);
  inset(b, 4, boards[3] + 3, 20, y1 - 2, S, 2); inset(b, 21, boards[3] + 3, 37, y1 - 2, S, 2); b.dots([[18, boards[3] + 8], [23, boards[3] + 8]], HONEY[5]);
  // On top: a jar, a plant with vines over the front edge.
  cyl(b, 6, 11, y0 - 6, y0 - 1, fromHex("#5a6f8e", -0.14, 0.12, 5), { hard: true }); b.row(y0 - 7, 6, 11, GRAPHITE[3]);
  pot(b, 24, 34, y0 - 7, y0 - 1, CLAY);
  foliage(b, [[29, y0 - 7, 22, y0 - 13, 2.2, 0], [29, y0 - 7, 36, y0 - 13, 2.2, 0], [29, y0 - 7, 29, y0 - 14, 2.2, 0], [29, y0 - 7, 24, y0 - 14, 1.8, 1]]);
  const rv = P.rng(seed + 7);
  for (const [vx0, len] of [[25, 14], [30, 22], [34, 10]]) {
    let vx = vx0, side = vx0 % 2 ? 1 : -1;
    for (let y = y0 - 2; y < y0 - 2 + len; y++) {
      if (rv() < 0.18) vx += rv() < 0.5 ? -1 : 1;
      b.set(vx, y, LEAF[1]);
      if ((y - y0) % 3 === 0) { b.set(vx + side, y, LEAF[side > 0 ? 3 : 4]); b.set(vx + 2 * side, y, LEAF[2]); b.set(vx + side, y + 1, LEAF[1]); side = -side; }
    }
  }
  rim(b, S);
  return finish(b, [22, 12, 8], [1, 41, 83, 0.55, 1]);
}

// A letter board on a walnut easel: dark felt, cream letters, a small heart.
function easelSign() {
  const b = new Art(34, 60), S = WALNUT, F = fromHex("#241a30", -0.06, 0.1, 4);
  // The easel's legs behind the board: two splayed front legs, a back leg.
  b.line(10, 4, 4, 58, S[3]); b.line(11, 4, 5, 58, S[1]);
  b.line(23, 4, 29, 58, S[2]); b.line(24, 4, 30, 58, S[0]);
  b.line(17, 2, 17, 54, S[0]);
  // The board: a walnut frame lit top left, the felt grooves, the words.
  b.R(2, 6, 31, 36, S[2]); b.row(6, 2, 31, S[4]); b.col(2, 7, 36, S[3]); b.row(36, 3, 31, S[1]); b.col(31, 7, 36, S[1]);
  b.R(4, 8, 29, 34, F[1]);
  for (let y = 9; y <= 33; y += 2) b.row(y, 4, 29, F[0]);
  const ink = hex("#efe6d6");
  for (const [y, word] of [[11, "GOOD"], [18, "VIBES"], [25, "ONLY"]]) letter(b, 5 + Math.floor((25 - measure(word)) / 2), y, word, ink);
  const hx = 16, hy = 31;
  b.dots([[hx - 2, hy], [hx - 1, hy], [hx + 1, hy], [hx + 2, hy], [hx - 2, hy + 1], [hx - 1, hy + 1], [hx, hy + 1], [hx + 1, hy + 1], [hx + 2, hy + 1], [hx - 1, hy + 2], [hx, hy + 2], [hx + 1, hy + 2], [hx, hy + 3]], hex("#c79bf0"));
  b.set(hx - 2, hy, hex("#e6cdfc"));
  // The ledge it rests on, a chalk tray.
  b.R(1, 37, 32, 38, S[2]); b.row(37, 1, 32, S[4]);
  rim(b, S);
  return finish(b, [20, 11, 8], [3, 31, 59, 0.45, 1]);
}

// The cat in its bed. `breath` 0 or 1: the back a pixel higher on 1.
function catBed(breath = 0) {
  const b = new Art(50, 30), BED = fromHex("#2c2638", -0.1, 0.18, 6), IN = fromHex("#4a3f5c", -0.12, 0.08, 4);
  const cx = 25, cy = 19;
  // The bed: a padded ring (shaded as a torus: lit on its top left), its hollow a step darker.
  for (let y = 0; y < 30; y++) for (let x = 0; x < 50; x++) {
    const u = (x + 0.5 - cx) / 22, v = (y + 0.5 - cy) / 10;
    const d = Math.hypot(u, v);
    if (d > 1 || y > 28) continue;
    const ui = (x + 0.5 - cx) / 15, vi = (y + 0.5 - cy + 2) / 5.6;
    if (Math.hypot(ui, vi) < 1) { b.set(x, y, IN[Math.hypot(ui, vi) > 0.75 && vi < 0 ? 0 : 1]); continue; }
    // The ring's own roundness: across its width (from the hollow's edge to the outside).
    const r = (d - 0.62) / 0.38, a = Math.atan2(v, u), nx = Math.cos(a) * r, ny = Math.sin(a) * r;
    const k = Math.round(lambert(nx * 1.2, ny * 1.2, Math.sqrt(Math.max(0.05, 1 - r * r)), 0.15) * 5);
    b.set(x, y, BED[Math.max(0, Math.min(5, k))]);
  }
  // The cat: an orange tabby curled up, its head on the left (toward us), the tail round the
  // front. Body and head shaded as round from the one light; a crease where the head meets the
  // body; stripes a step darker across the back.
  const O = fromHex("#d9822f", -0.26, 0.14, 6), WH = fromHex("#efe3cf", -0.16, 0.04, 3), INKC = hex("#3b2418"), PINK = hex("#e8a0a0");
  const body = { x: cx + 3, y: cy - 3 - breath * 0.5, rx: 11.5, ry: 5.4 + breath * 0.5 };
  const head = { x: cx - 8, y: cy - 2, r: 4.8 };
  const part = new Map();
  const shade = (u, v, dd) => O[Math.max(0, Math.min(5, Math.round(lambert(u, v * 1.1, Math.sqrt(Math.max(0, 1 - dd)), 0.2) * 5)))];
  for (let y = 4; y < 28; y++) for (let x = 6; x < 46; x++) {
    const bu = (x + 0.5 - body.x) / body.rx, bv = (y + 0.5 - body.y) / body.ry, bd = bu * bu + bv * bv;
    if (bd <= 1) { b.set(x, y, shade(bu, bv, bd)); part.set(`${x},${y}`, "b"); }
  }
  for (const sx of [cx - 1, cx + 4, cx + 9]) for (let y = Math.floor(body.y - body.ry) + 1; y < body.y + 2; y++) {
    const x = sx + Math.round((y - body.y) * 0.35);
    if (part.get(`${x},${y}`) === "b") b.set(x, y, O[1]);
  }
  for (let y = 4; y < 28; y++) for (let x = 6; x < 46; x++) {
    const hu = (x + 0.5 - head.x) / head.r, hv = (y + 0.5 - head.y) / (head.r * 0.88), hd = hu * hu + hv * hv;
    if (hd > 1) continue;
    const edge = hd > 0.7 && hu > 0.3 && part.get(`${x},${y}`) === "b";
    b.set(x, y, edge ? O[1] : shade(hu, hv, hd)); part.set(`${x},${y}`, "h");
  }
  // Ears: little triangles lit on their left, pink inside.
  const hx = Math.round(head.x), top = Math.round(head.y - head.r * 0.88);
  for (const [ex, lit] of [[hx - 3, true], [hx + 2, false]]) {
    b.set(ex, top - 2, O[lit ? 4 : 3]);
    b.row(top - 1, ex - 1, ex + 1, O[lit ? 4 : 2]); b.set(ex, top - 1, PINK);
    b.row(top, ex - 1, ex + 1, O[lit ? 3 : 2]);
  }
  // The face: eyes closed (two short dark lines), a pink nose, a white muzzle; white paws in front.
  const fy = Math.round(head.y);
  b.row(fy, hx - 3, hx - 2, INKC); b.row(fy, hx + 1, hx + 2, INKC);
  b.set(hx, fy + 1, PINK);
  b.dots([[hx - 1, fy + 2], [hx, fy + 2], [hx + 1, fy + 2]], WH[2]);
  b.dots([[hx - 3, fy + 4], [hx - 2, fy + 4], [hx + 1, fy + 4], [hx + 2, fy + 4]], WH[1]);
  // The tail: round the front from the body's right end, its white tip by the paws.
  const ty = Math.round(body.y + body.ry * 0.82);
  for (let x = hx + 4; x <= Math.round(body.x + body.rx) - 1; x++) { const y = ty - Math.round(Math.max(0, x - (body.x + body.rx - 5)) * 0.6); b.set(x, y, O[3]); b.set(x, y + 1, O[1]); }
  b.dots([[hx + 4, ty], [hx + 5, ty], [hx + 4, ty + 1]], WH[2]);
  rim(b, O);
  return finish(b, [16, 10, 18], [6, 44, 29, 0.5, 1]);
}
module.exports = { shelfTall, easelSign, catBed };
