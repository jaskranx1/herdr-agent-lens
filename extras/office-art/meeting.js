// The meeting area (round 4): an oval honey-wood table with six black chairs on a rug, a big
// screen on a rolling stand behind it (a slide: a chart going up); boards on wheels: the sprint
// plan (a checklist and a rocket), a workflow whiteboard (boxes, arrows, sticky notes), a cork
// task board ("Ship better", notes, a smile). One light (top left); boards are flat (their tones
// come from what's drawn on them), the chairs and the table are lit as solids.
const { cyl, inset, box, finish, foliage, pot, pillow, P, Art, band, lambert, rim, PAL, fromHex } = require("./shapes.js");
const { glow, hex } = require("./lib.js");
const { letter, measure } = require("./text.js");
const { rug } = require("./lounge.js");
const { HONEY, WALNUT, CHAR, MET, STEEL, GRAPHITE, CREAM, PORCELAIN, CLAY, LEAF, LAVENDER, RUG } = PAL;

const AL = fromHex("#a8adb8", -0.3, 0.2, 5);
const BOARD = fromHex("#ece8e0", -0.1, 0.04, 4);
// A board on a rolling stand: an aluminium frame lit top left, the white face, a marker tray,
// two legs with a foot and casters each. Returns the face's box.
function rollingBoard(b, x0, y0, x1, y1, floor) {
  b.R(x0, y0, x1, y1, AL[2]); b.row(y0, x0, x1, AL[4]); b.col(x0, y0 + 1, y1, AL[3]); b.row(y1, x0 + 1, x1, AL[1]); b.col(x1, y0 + 1, y1, AL[1]);
  b.R(x0 + 1, y0 + 1, x1 - 1, y1 - 1, BOARD[2]);
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) { const d = x - x0 + (y - y0) * 0.7; if (d > 10 && d < 16) b.set(x, y, BOARD[3]); }   // a sheen on the gloss
  b.row(y0 + 1, x0 + 1, x1 - 1, BOARD[1]); b.col(x0 + 1, y0 + 2, y1 - 1, BOARD[1]);
  b.row(y1 + 1, x0 + 2, x1 - 2, AL[1]); b.row(y1 + 2, x0 + 3, x1 - 3, AL[0]);
  const lx = [x0 + 6, x1 - 6];
  for (const x of lx) { b.col(x, y1 + 3, floor - 3, AL[3]); b.col(x + 1, y1 + 3, floor - 3, AL[1]); b.R(x - 4, floor - 2, x + 5, floor - 2, AL[2]); b.row(floor - 2, x - 4, x + 5, AL[3]); b.dots([[x - 4, floor - 1], [x + 5, floor - 1]], MET[1]); }
  return { x0: x0 + 2, y0: y0 + 2, x1: x1 - 2, y1: y1 - 2 };
}
const note = (b, x, y, col, w = 5, h = 5) => { const N = fromHex(col, -0.14, 0.06, 3); b.R(x, y, x + w - 1, y + h - 1, N[1]); b.row(y, x, x + w - 1, N[2]); b.row(y + h, x + 1, x + w, N[0], 0.6); b.col(x + w, y + 1, y + h - 1, N[0], 0.6); };

function sprintBoard() {
  const b = new Art(64, 72), f = rollingBoard(b, 1, 2, 62, 46, 71);
  const ink = hex("#2b2a3a"), soft = hex("#7a7890"), violet = hex("#7a52d0"), check = hex("#4f9a6a");
  letter(b, f.x0 + 3, f.y0 + 3, "SPRINT PLAN", ink);
  b.row(f.y0 + 9, f.x0 + 3, f.x0 + 3 + measure("SPRINT PLAN"), soft);
  [["DESIGN", true], ["DEVELOP", true], ["TEST", false], ["LAUNCH", false]].forEach(([word, done], i) => {
    const y = f.y0 + 13 + i * 7, x = f.x0 + 3;
    b.row(y, x, x + 4, ink); b.row(y + 4, x, x + 4, ink); b.col(x, y, y + 4, ink); b.col(x + 4, y, y + 4, ink);
    if (done) b.dots([[x + 1, y + 2], [x + 2, y + 3], [x + 3, y + 1], [x + 4, y], [x + 5, y - 1]], check);
    letter(b, x + 8, y, word, done ? soft : ink);
  });
  // A rocket: a pointed body, a round window, fins, a flame.
  const rx = f.x1 - 10, ry = f.y0 + 14;
  b.dots([[rx + 3, ry], [rx + 2, ry + 1], [rx + 4, ry + 1], [rx + 1, ry + 2], [rx + 5, ry + 2]], violet);
  for (let y = ry + 3; y <= ry + 11; y++) { b.set(rx + 1, y, violet); b.set(rx + 5, y, violet); }
  b.dots([[rx + 3, ry + 5], [rx + 2, ry + 6], [rx + 4, ry + 6], [rx + 3, ry + 7]], violet);
  b.dots([[rx, ry + 10], [rx - 1, ry + 11], [rx - 1, ry + 12], [rx + 6, ry + 10], [rx + 7, ry + 11], [rx + 7, ry + 12], [rx + 2, ry + 12], [rx + 3, ry + 12], [rx + 4, ry + 12]], violet);
  b.dots([[rx + 2, ry + 14], [rx + 3, ry + 15], [rx + 4, ry + 14], [rx + 3, ry + 13]], hex("#e0a957"));
  b.dots([[f.x0 + 4, f.y1], [f.x0 + 5, f.y1], [f.x0 + 9, f.y1]], hex("#b85a4a"));   // markers in the tray
  b.dots([[f.x0 + 4, f.y1 + 3], [f.x0 + 5, f.y1 + 3], [f.x0 + 9, f.y1 + 3], [f.x0 + 10, f.y1 + 3]], violet);
  rim(b, AL);
  return finish(b, [16, 17, 22], [2, 61, 71, 0.45, 1]);
}

function flowBoard() {
  const b = new Art(58, 70), f = rollingBoard(b, 1, 2, 56, 44, 69);
  const blue = hex("#5b6fa8"), ink = hex("#2b2a3a"), soft = hex("#8a8fa0");
  const boxAt = (x, y, w, h, col = blue) => { b.row(y, x, x + w, col); b.row(y + h, x, x + w, col); b.col(x, y, y + h, col); b.col(x + w, y, y + h, col); };
  boxAt(f.x0 + 2, f.y0 + 2, 9, 5); boxAt(f.x0 + 17, f.y0 + 2, 9, 5); boxAt(f.x0 + 17, f.y0 + 14, 9, 5); boxAt(f.x0 + 2, f.y0 + 14, 9, 5); boxAt(f.x0 + 9, f.y0 + 26, 9, 5, hex("#7a52d0"));
  b.row(f.y0 + 4, f.x0 + 12, f.x0 + 16, blue); b.dots([[f.x0 + 15, f.y0 + 3], [f.x0 + 15, f.y0 + 5]], blue);
  b.col(f.x0 + 21, f.y0 + 8, f.y0 + 13, blue); b.dots([[f.x0 + 20, f.y0 + 12], [f.x0 + 22, f.y0 + 12]], blue);
  b.row(f.y0 + 16, f.x0 + 12, f.x0 + 16, blue); b.dots([[f.x0 + 13, f.y0 + 15], [f.x0 + 13, f.y0 + 17]], blue);
  b.col(f.x0 + 6, f.y0 + 20, f.y0 + 23, blue); b.row(f.y0 + 23, f.x0 + 6, f.x0 + 12, blue); b.col(f.x0 + 13, f.y0 + 23, f.y0 + 25, blue);
  for (const [y, x0, x1] of [[f.y0 + 4, f.x0 + 4, f.x0 + 9], [f.y0 + 4, f.x0 + 19, f.x0 + 24], [f.y0 + 16, f.x0 + 19, f.x0 + 23], [f.y0 + 16, f.x0 + 4, f.x0 + 8], [f.y0 + 28, f.x0 + 11, f.x0 + 16]]) b.row(y, x0, x1, soft);
  note(b, f.x1 - 14, f.y0 + 2, "#f1d36b"); note(b, f.x1 - 7, f.y0 + 4, "#f1d36b"); note(b, f.x1 - 12, f.y0 + 10, "#cdb7f0"); note(b, f.x1 - 6, f.y0 + 18, "#f2a7c4"); note(b, f.x1 - 13, f.y0 + 24, "#f1d36b");
  b.line(f.x1 - 12, f.y0 + 33, f.x1 - 10, f.y0 + 35, hex("#4f9a6a")); b.line(f.x1 - 10, f.y0 + 35, f.x1 - 6, f.y0 + 31, hex("#4f9a6a"));
  for (const [y, w] of [[f.y0 + 34, 12], [f.y0 + 37, 9]]) b.row(y, f.x0 + 2, f.x0 + 2 + w, soft);
  b.dots([[f.x0 + 4, f.y1 + 3], [f.x0 + 5, f.y1 + 3]], hex("#b85a4a")); b.dots([[f.x0 + 9, f.y1 + 3], [f.x0 + 10, f.y1 + 3]], blue);
  rim(b, AL);
  return finish(b, [16, 17, 22], [2, 55, 69, 0.45, 1]);
}

function taskBoard() {
  const b = new Art(46, 70), S = WALNUT, CORK = fromHex("#b07a48", -0.14, 0.08, 4);
  b.R(1, 2, 44, 44, S[2]); b.row(2, 1, 44, S[4]); b.col(1, 3, 44, S[3]); b.row(44, 2, 44, S[0]); b.col(44, 3, 44, S[1]);
  for (let y = 4; y <= 42; y++) for (let x = 3; x <= 42; x++) b.set(x, y, CORK[((x * 7 + y * 13) % 11) === 0 ? 2 : 1]);
  b.row(4, 3, 42, CORK[0]); b.col(3, 4, 42, CORK[0]);
  // A paper banner with the words, pinned.
  b.R(7, 7, 38, 21, CREAM[3]); b.row(22, 8, 39, CORK[0]); b.col(39, 8, 21, CORK[0]);
  letter(b, 7 + Math.floor((32 - measure("SHIP")) / 2), 9, "SHIP", hex("#3a2f4a"));
  letter(b, 7 + Math.floor((32 - measure("BETTER")) / 2), 15, "BETTER", hex("#3a2f4a"));
  b.dots([[22, 7]], hex("#d0463c"));
  note(b, 6, 26, "#f1d36b", 7, 6); note(b, 15, 25, "#f2a7c4", 7, 6); note(b, 24, 27, "#cdb7f0", 6, 6); note(b, 32, 25, "#f1d36b", 7, 7);
  note(b, 9, 34, "#9fdcc2", 7, 6); note(b, 19, 34, "#f1d36b", 6, 6);
  // A smiling note.
  note(b, 29, 34, "#f1d36b", 9, 8); b.dots([[31, 36], [35, 36], [31, 39], [32, 40], [33, 40], [34, 40], [35, 39]], hex("#6b4a2a"));
  for (const [x, y] of [[9, 26], [18, 25], [26, 27], [35, 25], [12, 34], [21, 34]]) b.set(x, y, hex(["#d0463c", "#4d7fd6"][(x + y) % 2]));
  for (const x of [8, 37]) { b.col(x, 45, 65, S[2]); b.col(x + 1, 45, 65, S[0]); b.R(x - 4, 66, x + 5, 66, S[2]); b.row(66, x - 4, x + 5, S[3]); b.dots([[x - 4, 67], [x + 5, 67]], MET[1]); }
  rim(b, S);
  return finish(b, [20, 11, 8], [2, 43, 69, 0.45, 1]);
}

// A black meeting chair. `view`: "front" (we see its seat and back's front), "back" (its back
// faces us), "left" / "right" (side on, facing the table in the middle).
function meetChair(b, x, y, view) {
  const C = CHAR;
  if (view === "front" || view === "back") {
    pillow(b, x, y, x + 15, y + 13, C, { lo: 0.12, hi: view === "back" ? 0.7 : 0.95, round: 1.5 });
    if (view === "back") { b.col(x + 7, y + 14, y + 17, C[0]); b.col(x + 8, y + 14, y + 17, C[1]); b.R(x + 1, y + 18, x + 14, y + 19, C[1]); b.row(y + 18, x + 2, x + 13, C[2]); b.line(x + 7, y + 20, x + 2, y + 23, C[0]); b.line(x + 8, y + 20, x + 13, y + 23, C[1]); b.dots([[x + 1, y + 23], [x + 14, y + 23], [x + 7, y + 23]], MET[0]); }
    return;
  }
  const bx = view === "left" ? x : x + 7;
  pillow(b, bx, y, bx + 5, y + 15, C, { lo: 0.15, hi: view === "left" ? 0.95 : 0.6, round: 1.4 });
  const sx0 = view === "left" ? x + 3 : x - 2;
  pillow(b, sx0, y + 12, sx0 + 11, y + 16, C, { lo: 0.25, hi: 0.95, round: 1.3 });
  b.col(x + 6, y + 17, y + 21, MET[1]); b.line(x + 6, y + 22, x + 1, y + 24, C[0]); b.line(x + 6, y + 22, x + 11, y + 24, C[1]); b.dots([[x + 1, y + 25], [x + 11, y + 25]], MET[0]);
}

function meetingSet() {
  const b = new Art(164, 88), T = fromHex("#b06a3a", -0.3, 0.2, 7);
  rug(b, 6, 60, 157, 86, fromHex("#3a2c48", -0.1, 0.1, 5));
  // The screen on its stand: two posts, a black bezel, a slide (a title bar, bars, a line up).
  for (const px of [66, 96]) { b.col(px, 36, 66, MET[2]); b.col(px + 1, 36, 66, MET[0]); }
  b.R(48, 2, 115, 38, GRAPHITE[0]); b.row(2, 48, 115, GRAPHITE[2]); b.col(48, 3, 38, GRAPHITE[1]);
  const SC = fromHex("#241a44", -0.1, 0.14, 5);
  for (let y = 4; y <= 36; y++) for (let x = 50; x <= 113; x++) b.set(x, y, band(SC, 0.25 + (y - 4) / 32 * 0.35, x, y, 0.3));
  b.R(50, 4, 113, 8, SC[3]); letter(b, 53, 6 - 1, "Q4 PLAN", hex("#e9e2f5"));
  [6, 9, 8, 12, 14, 18].forEach((h, i) => { const x = 56 + i * 8; b.R(x, 33 - h, x + 4, 33, LAVENDER[i === 5 ? 3 : 1]); b.row(33 - h, x, x + 4, LAVENDER[i === 5 ? 3 : 2]); });
  const pts = [[55, 26], [63, 24], [71, 25], [79, 20], [87, 18], [95, 14], [103, 11]];
  for (let i = 1; i < pts.length; i++) b.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], hex("#e0a957"));
  b.set(103, 11, hex("#fff0c8"));
  for (let i = 0; i < 10; i++) b.set(52 + i, 30 - i, [255, 255, 255], 0.06);
  // Chairs behind the table (their fronts toward us), then at the ends.
  meetChair(b, 52, 36, "front"); meetChair(b, 96, 36, "front");
  meetChair(b, 12, 46, "left"); meetChair(b, 141, 46, "right");
  // The table: an oval top seen from above (lit honey, a sheen on its left), its edge, a pedestal.
  const cx = 82, cy = 56, rx = 60, ry = 10;
  for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry;
    if (u * u + v * v > 1) continue;
    const edge = u * u + v * v > 0.86;
    b.set(x, y, edge ? (v < 0 || u < -0.5 ? T[6] : T[4]) : band(T, 0.62 + (-u * 0.18) - v * 0.08, x, y, 0.25));
  }
  for (let x = cx - rx + 2; x <= cx + rx - 2; x++) { const u = (x + 0.5 - cx) / rx, yy = Math.round(cy + ry * Math.sqrt(Math.max(0, 1 - u * u))); b.set(x, yy + 1, T[2]); b.set(x, yy + 2, T[1]); }
  b.R(78, 69, 86, 74, WALNUT[1]); b.col(78, 69, 74, WALNUT[3]); b.R(72, 75, 92, 76, WALNUT[2]); b.row(75, 72, 92, WALNUT[3]);
  // On it: a laptop (its lid's back), mugs, papers, a small plant, a conference speaker.
  const L = STEEL;
  b.R(88, 46, 102, 54, L[2]); b.row(46, 88, 102, L[4]); b.col(88, 47, 54, L[3]); b.col(102, 47, 54, L[1]); b.R(86, 55, 104, 56, L[3]);
  cyl(b, 40, 43, 52, 56, PORCELAIN, { hard: true }); b.row(52, 40, 43, [74, 43, 23]); b.dots([[44, 53], [44, 54]], PORCELAIN[1]);
  cyl(b, 118, 121, 54, 58, fromHex("#b9a3e8", -0.16, 0.1, 4), { hard: true });
  b.R(52, 57, 61, 60, CREAM[3]); b.R(54, 56, 63, 59, CREAM[2]); b.row(57, 56, 61, CREAM[0]);
  b.R(76, 54, 84, 56, GRAPHITE[1]); b.row(54, 77, 83, GRAPHITE[3]); b.set(80, 55, hex("#7fe0a8"));
  pot(b, 64, 70, 50, 55, PORCELAIN); foliage(b, [[67, 50, 63, 45, 1.6, 0], [67, 50, 71, 45, 1.6, 0], [67, 50, 67, 44, 1.6, 0]]);
  // Chairs in front of the table: their backs toward us.
  meetChair(b, 50, 62, "back"); meetChair(b, 98, 62, "back");
  rim(b, T);
  return finish(b, [16, 10, 14]);
}
module.exports = { sprintBoard, flowBoard, taskBoard, meetingSet, meetChair, rollingBoard };
