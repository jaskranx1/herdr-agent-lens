// The back wall (240 x 56, tiles along the top): plum charcoal under a dark ceiling beam, two tall
// windows on the night city (indigo sky, violet haze, warm and violet lit windows), a feature
// between them (a framed print, the clock, a poster, a pegboard and shelf), a black pendant lamp
// hanging in the gap between tiles with its warm light down the wall, a chair rail, wainscot and
// baseboard. One light for the room: top left, plus the lamps' warm pools. Flat bands, dither
// only where two bands meet; soft light is see-through.
const { P, Art, band, hex, glow } = require("./lib.js");
const { PAL, fromHex } = require("./palette.js");
const { letter, measure } = require("./text.js");
const W = 240, H = 56;
const { PLUM, FRAME, SKY, FAR, NEAR, WINDOW_LIT, WALNUT, MET, LEAF, CLAY, LAVENDER, CREAM, VELVET } = PAL;
const WINDOWS = [10, 134];                 // left edges; each 64 wide
const WIN = { w: 64, y0: 7, y1: 37 };
const MID = 104;                           // the feature between the windows
const LAMP = 223;                          // the pendant lamp, in the gap between tiles
const CLOCK = { x: MID, y: 20, r: 8 };     // the app draws the hands here (variant 1)

function skyline(b, x0, y0, x1, y1, seed, lit) {
  const rnd = P.rng(seed);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.set(x, y, band(SKY, ((y - y0) / Math.max(1, y1 - y0)) * 0.85, x, y, 0.3));
  for (let i = 0; i < 7; i++) { const sx = x0 + Math.floor(rnd() * (x1 - x0 + 1)), sy = y0 + Math.floor(rnd() * 9); b.set(sx, sy, i % 3 ? [170, 170, 220] : [228, 222, 255]); }
  const layer = (far) => {
    let x = x0 - Math.floor(rnd() * 3);
    while (x <= x1) {
      const w = far ? 5 + Math.floor(rnd() * 6) : 4 + Math.floor(rnd() * 6);
      const span = y1 - y0 + 1, h = Math.round(span * (far ? 0.32 + rnd() * 0.34 : 0.16 + rnd() * 0.36));
      const R = far ? FAR : NEAR, top = y1 - h + 1, xe = Math.min(x + w - 1, x1), xs = Math.max(x, x0);
      for (let yy = Math.max(top, y0); yy <= y1; yy++) for (let xx = xs; xx <= xe; xx++) b.set(xx, yy, R[xx === xs ? 2 : 1]);
      b.row(Math.max(top, y0), xs, xe, R[2]);
      if (!far && h > 8 && rnd() < 0.3) { b.col(xs + (w >> 1), Math.max(top - 2, y0), top - 1, R[1]); }   // a mast
      for (let wy = top + 2; wy < y1; wy += 2)
        for (let wx = xs + 1; wx < xe; wx += 2) {
          if (rnd() >= (far ? 0.1 : 0.32)) continue;
          const col = far ? P.mix(WINDOW_LIT[1], R[1], 0.5) : WINDOW_LIT[rnd() < 0.72 ? Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 2)];
          b.set(wx, wy, col);
          if (!far) lit.push([wx, wy, R[1]]);
        }
      x += w + (far ? 0 : Math.floor(rnd() * 3));
    }
  };
  layer(true); layer(false);
}

function windowAt(b, wx, variant, lit) {
  const { w, y0, y1 } = WIN, x1 = wx + w - 1;
  b.R(wx, y0, x1, y1, FRAME[1]);
  b.row(y0, wx, x1, FRAME[2]); b.col(wx, y0, y1, FRAME[2]);                 // outer edges toward the light
  b.row(y1, wx, x1, FRAME[0]); b.col(x1, y0, y1, FRAME[0]);
  skyline(b, wx + 2, y0 + 2, x1 - 2, y1 - 2, wx * 3 + variant * 101, lit);
  for (const mx of [wx + 21, wx + 42]) { b.col(mx, y0 + 2, y1 - 2, FRAME[1]); b.col(mx + 1, y0 + 2, y1 - 2, FRAME[0]); }
  b.row(y0 + 15, wx + 2, x1 - 2, FRAME[1]); b.row(y0 + 16, wx + 2, x1 - 2, FRAME[0]);
  b.row(y0 + 1, wx + 1, x1 - 1, FRAME[0]); b.col(wx + 1, y0 + 1, y1 - 1, FRAME[0]);   // the reveal, in shade
  for (let i = 0; i < 6; i++) { b.set(wx + 5 + i, y0 + 11 - i, [255, 255, 255], 0.08); b.set(wx + 27 + i, y1 - 4 - i, [255, 255, 255], 0.06); }
  // The sill (walnut), lit on top, its shadow on the wall.
  b.R(wx - 2, y1 + 1, x1 + 2, y1 + 2, WALNUT[2]); b.row(y1 + 1, wx - 2, x1 + 2, WALNUT[4]); b.set(wx - 2, y1 + 1, WALNUT[3]);
  b.row(y1 + 3, wx - 1, x1 + 1, PLUM[0], 0.7);
}

// A small potted plant standing on a sill (its pot's bottom at y).
function sillPlant(b, x, y, seed = 1) {
  const rnd = P.rng(seed);
  b.R(x, y - 3, x + 4, y, CLAY[1]); b.row(y - 3, x - 1, x + 5, CLAY[3]); b.col(x, y - 2, y, CLAY[2]); b.col(x + 4, y - 2, y, CLAY[0]);
  const tips = [[x - 1, y - 7], [x + 2, y - 9], [x + 5, y - 7], [x + 1, y - 6], [x + 4, y - 6]];
  for (const [tx, ty] of tips) b.line(x + 2, y - 4, tx, ty, LEAF[2]);
  for (const [tx, ty] of tips) { b.set(tx, ty, LEAF[4]); if (rnd() < 0.6) b.set(tx + 1, ty, LEAF[3]); }
  b.dots([[x + 1, y - 5], [x + 3, y - 5]], LEAF[1]);
}

// A hanging pothos: a hook and three cords from the ceiling, a small pot, a crown of leaves
// spilling over its rim and vines trailing down. Each leaf is a little heart (3 x 2): lit on its
// top left, a step darker on its bottom right; leaves alternate sides along a vine, smaller and
// sparser toward its end.
function leaf(b, x, y, side, k = 3) {
  const L = LEAF;
  if (side < 0) { b.set(x - 2, y, L[k + 1]); b.set(x - 1, y, L[k]); b.set(x - 1, y + 1, L[k - 1]); b.set(x - 2, y + 1, L[k - 1]); }
  else { b.set(x + 1, y, L[k]); b.set(x + 2, y, L[k]); b.set(x + 1, y + 1, L[k - 1]); b.set(x + 2, y + 1, L[k - 2]); }
}
function hangingPlant(b, x, len = 18, seed = 2) {
  const rnd = P.rng(seed), cord = fromHex("#c9b79a", -0.12, 0.04, 3);
  b.set(x, 3, MET[3]); b.set(x, 4, MET[1]);
  for (let y = 5; y <= 9; y++) { const s = Math.round((y - 5) * 0.9); b.set(x - s, y, cord[1]); b.set(x + s, y, cord[0]); }
  // The pot: terracotta, round (lit left), a rim lit on top.
  b.R(x - 4, 10, x + 4, 13, CLAY[1]); b.col(x - 4, 11, 13, CLAY[2]); b.col(x - 3, 11, 13, CLAY[2]); b.col(x + 4, 11, 13, CLAY[0]); b.col(x + 3, 11, 13, CLAY[0]);
  b.row(10, x - 5, x + 5, CLAY[3]); b.row(14, x - 3, x + 3, CLAY[0]);
  // The vines: each wanders a little, leaves every 2-3 rows on alternating sides.
  const vines = [[-4, len - 2], [-1, len + 3], [2, len - 7], [4, len + 1]];
  for (const [dx, l] of vines) {
    let vx = x + dx, side = dx < 0 ? -1 : 1, y = 12;
    while (y < 12 + l) {
      if (rnd() < 0.2) vx += rnd() < 0.5 ? -1 : 1;
      b.set(vx, y, LEAF[1]);
      if ((y - 12) % 3 === 1) { const t = (y - 12) / l; leaf(b, vx, y, side, t > 0.7 ? 2 : 3); side = -side; }
      y++;
    }
    b.set(vx, y, LEAF[2]);
  }
  // The crown over the rim.
  for (const [cx, cy, s, k] of [[x - 4, 8, -1, 4], [x - 1, 7, -1, 4], [x + 1, 7, 1, 3], [x + 4, 8, 1, 3], [x - 6, 10, -1, 3], [x + 6, 10, 1, 2]]) leaf(b, cx, cy, s, k);
}

// The black pendant lamp: a cord from the ceiling, a dome lit on its top left, a warm rim, a hot
// bulb, then its light down the wall (see-through, wider and fainter as it falls).
function pendant(b, x) {
  b.R(x - 2, 2, x + 2, 3, MET[1]); b.row(2, x - 2, x + 2, MET[3]);
  b.col(x, 4, 8, MET[0]);
  const rows = [[9, 3], [10, 4], [11, 5], [12, 6], [13, 6]];
  for (const [y, r] of rows) for (let dx = -r; dx <= r; dx++) {
    const u = dx / 6.5, v = (y - 11) / 3, nz = Math.sqrt(Math.max(0.05, 1 - u * u * 0.8 - v * v * 0.3));
    const l = Math.max(0, -u * 0.55 - v * 0.6 + nz * 0.5);
    b.set(x + dx, y, MET[Math.max(0, Math.min(4, Math.round(l * 4)))]);
  }
  b.row(13, x - 6, x + 6, MET[0]);
  b.row(14, x - 5, x + 5, hex("#c98a3e")); b.row(14, x - 2, x + 2, PAL.AMBER_HOT);
  b.set(x - 6, 13, hex("#8a5a2a"));
  // The light: a few see-through steps of amber down the wall.
  for (let y = 15; y <= 46; y++) {
    const t = (y - 15) / 31, half = 5 + t * 19;
    for (let dx = -Math.ceil(half); dx <= Math.ceil(half); dx++) {
      const d = Math.abs(dx) / half;
      if (d > 1) continue;
      const a = (d < 0.4 ? 0.2 : d < 0.75 ? 0.12 : 0.06) * (1 - t * 0.6);
      if ((b.at(x + dx, y) >>> 24) === 255) b.set(x + dx, y, PAL.AMBER, a);
    }
  }
  glow(b, x, 14.5, 4.5, 1.4, PAL.AMBER, 0.5);
}

// A framed print: a dark frame lit on its top left, a lavender mat line, a violet galaxy across a
// dark sky, a few stars, a glint on the glass.
function print(b, cx) {
  const x0 = cx - 12, x1 = cx + 12, y0 = 10, y1 = 32;
  b.R(x0, y0, x1, y1, FRAME[1]); b.row(y0, x0, x1, FRAME[3]); b.col(x0, y0, y1, FRAME[2]); b.row(y1, x0, x1, FRAME[0]); b.col(x1, y0, y1, FRAME[0]);
  b.R(x0 + 2, y0 + 2, x1 - 2, y1 - 2, LAVENDER[0]);
  const G = fromHex("#5b3aa8", -0.2, 0.22, 5);
  for (let y = y0 + 3; y <= y1 - 3; y++) for (let x = x0 + 3; x <= x1 - 3; x++) {
    const d = Math.abs((x - x0) * 0.8 - (y1 - y) * 1.0 + 2) / 6;             // distance from the band's axis
    b.set(x, y, d < 1 ? band(G, 0.95 - d * 0.75, x, y, 0.3) : hex("#120d22"));
  }
  b.dots([[x0 + 5, y0 + 5], [x1 - 5, y0 + 8], [x0 + 7, y1 - 6], [x1 - 6, y1 - 5]], [220, 210, 255]);
  b.set(x0 + 4, y0 + 4, [255, 255, 255], 0.3); b.set(x0 + 5, y0 + 3 + 1, [255, 255, 255], 0.15);
  b.row(y1 + 1, x0 + 1, x1 + 1, PLUM[0], 0.6); b.col(x1 + 1, y0 + 1, y1, PLUM[0], 0.6);
}

// A poster: dark, a thin lavender border, three words and a four-point star.
function poster(b, cx) {
  const x0 = cx - 14, x1 = cx + 14, y0 = 8, y1 = 40;
  b.R(x0, y0, x1, y1, FRAME[0]); b.row(y0, x0, x1, FRAME[2]); b.col(x0, y0, y1, FRAME[2]); b.col(x1, y0, y1, FRAME[0]);
  b.R(x0 + 1, y0 + 1, x1 - 1, y1 - 1, hex("#16111f"));
  for (const [y, word] of [[y0 + 4, "DESIGN"], [y0 + 11, "BUILD"], [y0 + 18, "GROW"]]) letter(b, x0 + 4, y, word, hex("#e9e2f5"));
  const sx = x0 + 6, sy = y1 - 6;
  b.dots([[sx, sy - 2], [sx, sy - 1], [sx - 2, sy], [sx - 1, sy], [sx, sy], [sx + 1, sy], [sx + 2, sy], [sx, sy + 1], [sx, sy + 2]], LAVENDER[1]);
  b.set(sx, sy, LAVENDER[3]);
  b.row(y1 + 1, x0 + 1, x1 + 1, PLUM[0], 0.6); b.col(x1 + 1, y0 + 1, y1, PLUM[0], 0.6);
}

// A pegboard with sticky notes and a pinned page, and under it a floating walnut shelf with
// books, a box and a small plant.
function pegboard(b, cx) {
  const x0 = cx - 18, x1 = cx + 18, y0 = 9, y1 = 22;
  const PB = fromHex("#3a3340", -0.08, 0.08, 4);
  b.R(x0, y0, x1, y1, PB[1]); b.row(y0, x0, x1, PB[3]); b.col(x0, y0, y1, PB[2]); b.row(y1, x0, x1, PB[0]); b.col(x1, y0, y1, PB[0]);
  for (let y = y0 + 2; y < y1; y += 3) for (let x = x0 + 2; x < x1; x += 3) b.set(x, y, PB[0]);
  const note = (x, y, h0) => { const N = fromHex(h0, -0.14, 0.06, 3); b.R(x, y, x + 3, y + 3, N[1]); b.row(y, x, x + 3, N[2]); b.row(y + 4, x + 1, x + 4, PB[0]); b.col(x + 4, y + 1, y + 3, PB[0]); };
  note(x0 + 3, y0 + 3, "#cdb7f0"); note(x0 + 9, y0 + 3, "#f2a7c4"); note(x0 + 15, y0 + 3, "#f1d36b");
  note(x0 + 9, y0 + 8, "#f1d36b"); note(x0 + 15, y0 + 8, "#f1d36b"); note(x0 + 3, y0 + 8, "#cdb7f0");
  b.R(x0 + 22, y0 + 4, x0 + 32, y0 + 10, CREAM[2]); b.row(y0 + 4, x0 + 22, x0 + 32, CREAM[3]);
  for (const y of [y0 + 6, y0 + 8]) b.row(y, x0 + 24, x0 + 30 - (y === y0 + 8 ? 2 : 0), CREAM[0]);
  b.row(y0 + 11, x0 + 23, x0 + 33, PB[0]);
  // The shelf: books on the left, a box, a small plant on the right; its brackets.
  const sy = 32;
  b.R(x0 + 2, sy, x1 - 2, sy + 1, WALNUT[2]); b.row(sy, x0 + 2, x1 - 2, WALNUT[4]); b.row(sy + 2, x0 + 3, x1 - 2, PLUM[0], 0.7);
  for (const bx of [x0 + 6, x1 - 6]) { b.col(bx, sy + 2, sy + 3, MET[1]); }
  const BK = ["#5a3a8e", "#8a6ad0", "#a07a3c", "#2f4d6c", "#6b2d4b"].map((h) => fromHex(h, -0.1, 0.1, 3));
  BK.forEach((R, i) => { const x = x0 + 4 + i * 2, top = sy - 7 + (i % 2); b.R(x, top, x + 1, sy - 1, R[1]); b.col(x, top, sy - 1, R[2]); b.row(top, x, x + 1, R[2]); });
  b.line(x0 + 15, sy - 1, x0 + 18, sy - 6, BK[2][1]); b.line(x0 + 16, sy - 1, x0 + 19, sy - 6, BK[2][2]);   // one leaning
  b.R(x0 + 21, sy - 4, x0 + 26, sy - 1, CLAY[1]); b.row(sy - 4, x0 + 21, x0 + 26, CLAY[3]); b.col(x0 + 26, sy - 3, sy - 1, CLAY[0]);
  sillPlant(b, x1 - 8, sy - 1, 5);
}

// A glass double door in the wall (it replaces the left window on variant 4): a dark frame lit
// on its top left, two leaves of glass on a dim hall (a violet reflection across them), steel
// push bars, an exit sign over it, the baseboard stopping at its frame.
function door(b, cx) {
  const x0 = cx - 20, x1 = cx + 20, y0 = 11, y1 = 55;
  b.R(x0 - 2, y0 - 2, x1 + 2, y1, FRAME[1]); b.row(y0 - 2, x0 - 2, x1 + 2, FRAME[3]); b.col(x0 - 2, y0 - 1, y1, FRAME[2]); b.col(x1 + 2, y0 - 1, y1, FRAME[0]);
  const HALL = fromHex("#2a2040", -0.12, 0.06, 4);
  for (const [lx0, lx1] of [[x0, cx - 1], [cx + 1, x1]]) {
    b.R(lx0, y0, lx1, y1 - 1, FRAME[2]); b.row(y0, lx0, lx1, FRAME[3]);
    for (let y = y0 + 2; y <= y1 - 4; y++) for (let x = lx0 + 2; x <= lx1 - 2; x++) {
      const d = (x - lx0) + (y - y0) * 0.55;
      b.set(x, y, d > 14 && d < 19 ? PAL.LAVENDER[0] : d > 21 && d < 23 ? HALL[3] : band(HALL, 0.2 + (y - y0) / (y1 - y0) * 0.5, x, y, 0.3));
    }
    b.row(y0 + 2, lx0 + 2, lx1 - 2, FRAME[0]); b.col(lx0 + 2, y0 + 2, y1 - 4, FRAME[0]);
    b.R(lx0 + 2, 32, lx1 - 2, 33, PAL.STEEL[3]); b.row(32, lx0 + 2, lx1 - 2, PAL.STEEL[5]);
  }
  b.col(cx, y0, y1 - 1, FRAME[0]);
  // The exit sign: a dark box, green letters.
  b.R(cx - 9, 2, cx + 9, 8, FRAME[0]); b.row(2, cx - 9, cx + 9, FRAME[2]);
  letter(b, cx - 7, 3, "EXIT", hex("#5fe08a"));
  glow(b, cx, 5, 12, 5, hex("#5fe08a"), 0.08);
}

// The clock's face (no hands: the app draws them at the real time): a dark rim lit on its top
// left, a cream face, twelve ticks (the quarters longer).
function clockFace(b, cx, cy, r) {
  const RIM = fromHex("#2a2430", -0.06, 0.2, 4);
  const FACE = fromHex("#ece3cf", -0.1, 0.04, 3);
  for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d > r + 0.45) continue;
    if (d > r - 1.2) b.set(x, y, RIM[dx + dy < -3 ? 3 : dx + dy < 2 ? 2 : dx + dy < 6 ? 1 : 0]);
    else b.set(x, y, d > r - 2.3 && dx + dy > 3 ? FACE[1] : FACE[2]);
  }
  const tick = hex("#7a7060"), quarter = hex("#3b342c");
  for (let a = 0; a < 12; a++) {
    const t = a * Math.PI / 6, ux = Math.sin(t), uy = -Math.cos(t), q = a % 3 === 0;
    b.set(Math.round(cx + (r - 2) * ux), Math.round(cy + (r - 2) * uy), q ? quarter : tick);
    if (q) b.set(Math.round(cx + (r - 3) * ux), Math.round(cy + (r - 3) * uy), quarter);
  }
  b.row(cy + r + 2, cx - r + 2, cx + r - 2, PLUM[0], 0.6);
}

// Variants: 0 a framed print, 1 the clock, 2 a poster, 3 a pegboard and shelf, 4 a glass door
// (in place of the left window) and the poster. `lights` collects
// the city's lit windows (the app dims a few now and then: wallLights).
function wall(variant, lights = []) {
  const b = new Art(W, H);
  // The wall: plum charcoal, a step darker in a band under the beam; panel seams every 60 px (the
  // right lip catching the light from the left).
  b.R(0, 3, W - 1, 43, PLUM[2]);
  for (let y = 3; y <= 12; y++) for (let x = 0; x < W; x++) b.set(x, y, band(PLUM, 0.2 + (y - 3) * 0.022, x, y, 0.35));
  for (let x0 = 0; x0 < W; x0 += 60) { b.col(x0 + 2, 3, 43, PLUM[1]); b.col(x0 + 3, 3, 43, PLUM[3]); }
  // The ceiling beam.
  b.row(0, 0, W - 1, FRAME[1]); b.row(1, 0, W - 1, FRAME[2]); b.row(2, 0, W - 1, FRAME[0]); b.row(3, 0, W - 1, PLUM[0], 0.8); b.row(4, 0, W - 1, PLUM[0], 0.35);
  const lit = [];
  for (const wx of WINDOWS) if (!(variant === 4 && wx === WINDOWS[0])) windowAt(b, wx, variant, lit);
  for (const l of lit) lights.push(l);
  if (variant === 0) { print(b, MID - 4); hangingPlant(b, 124, 16, 3); sillPlant(b, WINDOWS[1] + 52, WIN.y1, 7); }
  else if (variant === 1) {
    clockFace(b, CLOCK.x, CLOCK.y, CLOCK.r); sillPlant(b, WINDOWS[0] + 50, WIN.y1, 9);
    // A floating shelf under the clock: a few books, one leaning, a small plant.
    const sy = 35, x0 = MID - 13, x1 = MID + 13;
    b.R(x0, sy, x1, sy + 1, WALNUT[2]); b.row(sy, x0, x1, WALNUT[4]); b.row(sy + 2, x0 + 1, x1, PLUM[0], 0.7);
    ["#5a3a8e", "#a27a3c", "#3f5f8f", "#8a6ad0"].forEach((h, i) => { const R = fromHex(h, -0.1, 0.1, 3), x = x0 + 2 + i * 2, top = sy - 6 + (i % 2); b.R(x, top, x + 1, sy - 1, R[1]); b.col(x, top, sy - 1, R[2]); b.row(top, x, x + 1, R[2]); });
    b.line(x0 + 10, sy - 1, x0 + 13, sy - 5, fromHex("#b0583a", -0.1, 0.1, 3)[1]);
    sillPlant(b, x1 - 7, sy - 1, 19);
  }
  else if (variant === 2) { poster(b, MID); hangingPlant(b, 206, 20, 11); }
  else if (variant === 3) { pegboard(b, MID); sillPlant(b, WINDOWS[1] + 6, WIN.y1, 13); }
  else { poster(b, MID + 4); hangingPlant(b, 206, 16, 17); }
  // The chair rail, the wainscot (recessed panels: shade top-left, lit bottom-right), the baseboard.
  b.row(44, 0, W - 1, WALNUT[1]); b.row(45, 0, W - 1, WALNUT[4]); b.row(46, 0, W - 1, WALNUT[2]);
  b.R(0, 47, W - 1, 51, PLUM[1]);
  for (let x0 = 2; x0 < W; x0 += 30) { b.row(48, x0, x0 + 26, PLUM[0]); b.col(x0, 48, 50, PLUM[0]); b.row(50, x0 + 1, x0 + 26, PLUM[2]); b.col(x0 + 26, 49, 50, PLUM[2]); }
  b.row(52, 0, W - 1, WALNUT[3]); b.row(53, 0, W - 1, WALNUT[2]); b.row(54, 0, W - 1, WALNUT[0]); b.row(55, 0, W - 1, [18, 8, 6]);
  if (variant === 4) door(b, WINDOWS[0] + 30);
  pendant(b, LAMP);
  return b;
}
// The few city windows that go dark now and then (the app shows this layer on some steps): the
// building's own color over about a quarter of the lit windows.
function wallLights(variant) {
  const lights = [], b = new Art(W, H);
  wall(variant, lights);
  const rnd = P.rng(40 + variant);
  for (const [x, y, col] of lights) if (rnd() < 0.28) b.set(x, y, col);
  return b;
}
module.exports = { wall, wallLights, CLOCK, W, H, LAMP, WINDOWS, MID, hangingPlant, sillPlant, pendant };
