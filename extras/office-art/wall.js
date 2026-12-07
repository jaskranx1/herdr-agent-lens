// The back wall (240 x 56 units, tiles along the top), drawn on the fine grid (each unit 2 x 2
// pixels): plum charcoal under a dark ceiling beam, two tall windows on the night city (indigo sky
// with a few stars, three depths of buildings, warm and violet lit windows, masts with a red
// light, the moon in one), a feature between them (a framed print, the clock over a shelf, a
// poster, a pegboard and shelf, or a glass door), a black pendant lamp in the gap between tiles
// with its warm light down the wall, a chair rail, wainscot and baseboard. One light for the room:
// top left, plus the lamps' warm pools. Flat bands, dither only where two bands meet; soft light
// is see-through.
const { P, Fine, band, hex, glow } = require("./lib.js");
const { PAL, fromHex } = require("./palette.js");
const { letter, measure } = require("./text.js");
const W = 240, H = 56, K = 2;
const { PLUM, FRAME, SKY, FAR, NEAR, WINDOW_LIT, WALNUT, MET, LEAF, CLAY, LAVENDER, CREAM } = PAL;
const WINDOWS = [10, 134];                 // left edges (units); each 64 wide
const WIN = { w: 64, y0: 7, y1: 37 };
const MID = 104;                           // the feature between the windows
const LAMP = 223;                          // the pendant lamp, in the gap between tiles
const CLOCK = { x: MID, y: 20, r: 8 };     // the app draws the hands here (variant 1)
const f = (u) => u * K;                    // units to fine pixels
const MID3 = fromHex("#251a3c", -0.06, 0.06, 3);   // the mid-distance buildings, between far and near

// The city through one pane x0..x1, y0..y1 (fine pixels): the sky in bands, stars, the moon
// (`moon`), three rows of buildings, far to near, their windows in a grid (lit at random: warm
// mostly, some violet screens), masts with a red light. `lit` collects the near lit windows.
function skyline(b, x0, y0, x1, y1, seed, lit, moon) {
  const rnd = P.rng(seed), span = y1 - y0 + 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) b.fset(x, y, band(SKY, ((y - y0) / Math.max(1, y1 - y0)) * 0.88, x, y, 0.25));
  for (let i = 0; i < 14; i++) { const sx = x0 + Math.floor(rnd() * (x1 - x0 + 1)), sy = y0 + Math.floor(rnd() * span * 0.4); b.fset(sx, sy, i % 4 ? [150, 150, 205] : [232, 226, 255]); }
  if (moon) {                                // a crescent, its lit side toward the room's light
    const [mx, my, r] = moon;
    for (let y = my - r - 1; y <= my + r + 1; y++) for (let x = mx - r - 1; x <= mx + r + 1; x++) {
      const d = Math.hypot(x + 0.5 - mx, y + 0.5 - my), d2 = Math.hypot(x + 0.5 - mx - r * 0.55, y + 0.5 - my + r * 0.25);
      if (d <= r && d2 > r * 0.85) b.fset(x, y, d > r - 1 ? [214, 206, 236] : [246, 240, 222]);
      else if (d <= r + 1.5) b.fset(x, y, [190, 180, 255], 0.12);
    }
  }
  const layer = (R, minH, maxH, density, grid, near) => {
    let x = x0 - Math.floor(rnd() * 6);
    while (x <= x1) {
      const w = 8 + Math.floor(rnd() * (near ? 14 : 12)), h = Math.round(span * (minH + rnd() * (maxH - minH)));
      const top = y1 - h + 1, xs = Math.max(x, x0), xe = Math.min(x + w - 1, x1);
      for (let yy = Math.max(top, y0); yy <= y1; yy++) for (let xx = xs; xx <= xe; xx++) b.fset(xx, yy, R[xx === x ? 2 : xx === x + w - 1 ? 0 : 1]);
      if (top >= y0) b.frow(top, xs, xe, R[2]);
      // A stepped crown on some, a mast with a red light on a few of the tall ones.
      if (near && w > 12 && rnd() < 0.35 && top - 3 >= y0) b.fR(Math.max(xs, x + 3), top - 3, Math.min(xe, x + w - 4), top - 1, R[1]);
      if (h > span * 0.42 && rnd() < 0.4) {
        const mx = x + (w >> 1);
        if (mx >= x0 && mx <= x1) { b.fcol(mx, Math.max(y0, top - 6), top - 1, R[1]); if (top - 7 >= y0) b.fset(mx, top - 7, [232, 74, 74]); }
      }
      // Windows: a grid of 1 x 1 (far) or 2 x 1 (near) panes, lit at random.
      for (let wy = top + 3; wy < y1 - 1; wy += grid[1])
        for (let wx = x + 2; wx + grid[2] - 1 <= x + w - 3; wx += grid[0]) {
          if (wx < x0 || wx + grid[2] - 1 > x1 || wy < y0 || rnd() >= density) continue;
          const col = !near ? P.mix(WINDOW_LIT[1], R[1], 0.55) : WINDOW_LIT[rnd() < 0.72 ? Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 2)];
          for (let i = 0; i < grid[2]; i++) { b.fset(wx + i, wy, col); if (near) lit.push([wx + i, wy, R[1]]); }
        }
      x += w + (near ? Math.floor(rnd() * 4) : 0);
    }
  };
  layer(FAR, 0.34, 0.66, 0.12, [3, 3, 1], false);
  layer(MID3, 0.22, 0.5, 0.18, [3, 3, 1], false);
  layer(NEAR, 0.12, 0.38, 0.3, [4, 3, 2], true);
}

function windowAt(b, wx, variant, lit) {
  const X0 = f(wx), X1 = f(wx + WIN.w) - 1, Y0 = f(WIN.y0), Y1 = f(WIN.y1 + 1) - 1;
  // The frame: lit outer edges top and left, a dark reveal inside (in shade), the glass.
  b.fR(X0, Y0, X1, Y1, FRAME[1]);
  b.frow(Y0, X0, X1, FRAME[3]); b.fcol(X0, Y0, Y1, FRAME[2]); b.frow(Y0 + 1, X0 + 1, X1 - 1, FRAME[2]);
  b.frow(Y1, X0, X1, FRAME[0]); b.fcol(X1, Y0, Y1, FRAME[0]);
  const gx0 = X0 + 4, gy0 = Y0 + 4, gx1 = X1 - 4, gy1 = Y1 - 4;
  skyline(b, gx0, gy0, gx1, gy1, wx * 3 + variant * 101, lit, wx === WINDOWS[1] && variant % 2 === 0 ? [gx1 - 22, gy0 + 9, 5] : null);
  b.frow(gy0 - 1, gx0 - 1, gx1 + 1, FRAME[0]); b.fcol(gx0 - 1, gy0 - 1, gy1 + 1, FRAME[0]);   // the reveal, in shade
  b.frow(gy0, gx0, gx1, [0, 0, 0], 0.35); b.fcol(gx0, gy0 + 1, gy1, [0, 0, 0], 0.25);
  // Mullions (lit left edge, dark right) and the transom.
  for (const mx of [X0 + 42, X0 + 84]) { b.fcol(mx, gy0, gy1, FRAME[2]); b.fcol(mx + 1, gy0, gy1, FRAME[1]); b.fcol(mx + 2, gy0, gy1, FRAME[0]); }
  b.frow(Y0 + 30, gx0, gx1, FRAME[2]); b.frow(Y0 + 31, gx0, gx1, FRAME[1]); b.frow(Y0 + 32, gx0, gx1, FRAME[0]);
  // A latch on the transom, glints across the glass.
  b.fR(X0 + 62, Y0 + 29, X0 + 64, Y0 + 30, PAL.STEEL[3]); b.fset(X0 + 62, Y0 + 29, PAL.STEEL[5]);
  for (let i = 0; i < 14; i++) { b.fset(gx0 + 6 + i, gy0 + 22 - i, [255, 255, 255], 0.07); b.fset(gx0 + 9 + i, gy0 + 22 - i, [255, 255, 255], 0.05); b.fset(gx0 + 50 + i, gy1 - 6 - i, [255, 255, 255], 0.05); }
  // The sill (walnut): its top lit, a lit nose, the underside dark, its shadow on the wall.
  const SY = Y1 + 1;
  b.fR(X0 - 4, SY, X1 + 4, SY + 4, WALNUT[2]); b.frow(SY, X0 - 4, X1 + 4, WALNUT[4]); b.frow(SY + 1, X0 - 4, X1 + 4, WALNUT[3]);
  b.fcol(X0 - 4, SY, SY + 4, WALNUT[3]); b.frow(SY + 4, X0 - 3, X1 + 4, WALNUT[0]);
  b.frow(SY + 5, X0 - 2, X1 + 2, PLUM[0], 0.7); b.frow(SY + 6, X0, X1, PLUM[0], 0.35);
}

// A small potted plant standing on a sill (its pot's bottom at unit row y): a terracotta pot (lit
// left, a lit rim) and a little fan of pointed leaves.
function sillPlant(b, x, y, seed = 1) {
  const rnd = P.rng(seed), X = f(x), Y = f(y + 1) - 1;
  // The pot: 10 wide, 7 tall, narrowing to its foot.
  for (let j = 0; j < 7; j++) { const inset = j > 4 ? 1 : 0; for (let i = inset; i < 10 - inset; i++) b.fset(X + i, Y - 6 + j, CLAY[i < 3 ? 2 : i > 7 ? 0 : 1]); }
  b.frow(Y - 7, X - 1, X + 10, CLAY[3]); b.frow(Y - 6, X - 1, X + 10, CLAY[2]); b.fset(X - 1, Y - 7, CLAY[3]);
  b.frow(Y - 5, X, X + 9, CLAY[0], 0.5);
  // Leaves: thin blades from the soil, lit on the left half, a dark crease where they cross.
  const tips = [[-3, -16], [2, -19], [7, -18], [11, -14], [-1, -12], [9, -11], [4, -14]];
  tips.forEach(([tx, ty], i) => {
    const x0 = X + 4.5, y0 = Y - 7, x1 = X + tx, y1 = Y + ty, n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
    for (let s = 0; s <= n; s++) {
      const t = s / n, cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 1.5, wdt = Math.sin(Math.PI * Math.pow(t, 0.7)) * 1.6;
      for (let o = -wdt; o <= wdt; o += 0.5) b.fset(Math.round(cx + o), Math.round(cy), LEAF[(o < 0 ? 3 : 2) + (t > 0.6 ? 1 : 0) - (i > 4 ? 1 : 0)]);
    }
    b.fset(x1, y1, LEAF[4]);
  });
  if (rnd() < 2) b.fset(X + 4, Y - 8, LEAF[1]);
}

// A hanging pothos: a hook and three cords from the ceiling, a small terracotta pot, a crown of
// leaves over its rim and vines trailing down. Each leaf is a small heart (5 x 4 fine pixels):
// lit on its top left, a step darker on its lower right, a vein; leaves alternate sides along a
// vine, smaller and sparser toward its end.
function heart(b, X, Y, side, k = 3, small = false) {
  const L = LEAF, s = side < 0 ? -1 : 1;
  const shape = small ? ["##.", ".#."] : [".#.#.", "#####", "#####", ".###.", "..#.."];
  shape.forEach((row, j) => [...row].forEach((d, i) => {
    if (d !== "#") return;
    const x = X + s * (i + 1) - (s < 0 ? row.length - 1 : 0) * 0, lx = s > 0 ? i : row.length - 1 - i;
    const tone = j < 2 && lx < 3 ? k + 1 : j >= 3 || lx >= 3 ? k - 1 : k;
    b.fset(X + s * (i + 1), Y + j - 1, L[Math.max(0, Math.min(L.length - 1, tone))]);
  }));
  if (!small) b.fset(X + s * 3, Y + 1, L[Math.max(0, k - 2)]);   // the vein
}
function hangingPlant(b, x, len = 18, seed = 2) {
  const rnd = P.rng(seed), cord = fromHex("#c9b79a", -0.12, 0.04, 3), X = f(x);
  b.fR(X - 1, 6, X + 1, 7, MET[3]); b.fset(X, 8, MET[1]);
  for (let y = 9; y <= 19; y++) { const s = Math.round((y - 9) * 0.85); b.fset(X - s, y, cord[1]); b.fset(X, y, cord[1], 0.6); b.fset(X + s, y, cord[0]); }
  // The pot: terracotta, round (lit left), a rim lit on top, its foot.
  for (let y = 21; y <= 28; y++) for (let i = -8; i <= 8; i++) { const u = i / 8.5; b.fset(X + i, y, band(CLAY, 0.85 - (u + 1) * 0.42, X + i, y, 0.2)); }
  b.frow(20, X - 10, X + 10, CLAY[3]); b.frow(21, X - 10, X + 10, CLAY[2]); b.fset(X - 10, 20, CLAY[3]);
  b.frow(22, X - 8, X + 8, CLAY[0], 0.5); b.frow(29, X - 6, X + 6, CLAY[0]);
  // The vines: each wanders a little, a leaf every 5-6 rows on alternating sides.
  const vines = [[-8, len - 2], [-3, len + 3], [3, len - 7], [8, len + 1]];
  for (const [dx, l] of vines) {
    let vx = X + dx, side = dx < 0 ? -1 : 1, y = 24, n = 0;
    const end = 24 + f(l);
    while (y < end) {
      if (rnd() < 0.15) vx += rnd() < 0.5 ? -1 : 1;
      b.fset(vx, y, LEAF[1]);
      if ((y - 24) % 5 === 2) { const t = (y - 24) / (end - 24); heart(b, vx, y, side, t > 0.7 ? 2 : 3, t > 0.85); side = -side; n++; }
      y++;
    }
    b.fset(vx, y, LEAF[2]);
  }
  // The crown over the rim.
  for (const [cx, cy, s, k] of [[-8, 17, -1, 4], [-2, 15, -1, 4], [2, 15, 1, 3], [8, 17, 1, 3], [-12, 21, -1, 3], [12, 21, 1, 2], [-5, 18, 1, 4]]) heart(b, X + cx, cy, s, k);
}

// The black pendant lamp: a canopy and cord from the ceiling, a dome lit on its top left, a warm
// brass rim, a hot bulb, then its light down the wall (see-through, wider and fainter as it
// falls).
function pendant(b, x) {
  const X = f(x) + 1;
  b.fR(X - 5, 4, X + 5, 6, MET[1]); b.frow(4, X - 5, X + 5, MET[3]); b.frow(7, X - 4, X + 4, MET[0]);
  b.fcol(X, 8, 17, MET[0]); b.fcol(X - 1, 8, 17, MET[1], 0.5);
  b.fR(X - 2, 16, X + 2, 18, MET[2]); b.frow(16, X - 2, X + 2, MET[3]);
  for (let y = 18; y <= 27; y++) {
    const r = Math.round(4 + (y - 18) * 1.05);
    for (let dx = -r; dx <= r; dx++) {
      const u = dx / 13, v = (y - 22) / 6, nz = Math.sqrt(Math.max(0.05, 1 - u * u * 0.8 - v * v * 0.3));
      const l = Math.max(0, -u * 0.55 - v * 0.6 + nz * 0.5);
      b.fset(X + dx, y, band(MET, Math.min(1, l * 1.05), X + dx, y, 0.2));
    }
  }
  b.frow(27, X - 13, X + 13, MET[0]);
  b.frow(28, X - 12, X + 12, hex("#9a6a32")); b.frow(29, X - 11, X + 11, hex("#c98a3e"));
  b.frow(29, X - 5, X + 5, hex("#ffd28a")); b.frow(30, X - 4, X + 4, PAL.AMBER_HOT); b.frow(31, X - 2, X + 2, [255, 252, 240]);
  // The light: see-through steps of amber down the wall.
  for (let y = 31; y <= 93; y++) {
    const t = (y - 31) / 62, half = 10 + t * 38;
    for (let dx = -Math.ceil(half); dx <= Math.ceil(half); dx++) {
      const d = Math.abs(dx) / half;
      if (d > 1) continue;
      const a = (d < 0.3 ? 0.2 : d < 0.55 ? 0.15 : d < 0.8 ? 0.1 : 0.05) * (1 - t * 0.6);
      if ((b.at(X + dx, y) >>> 24) === 255) b.fset(X + dx, y, PAL.AMBER, a);
    }
  }
  glow(b, x + 0.5, 15, 5, 1.6, PAL.AMBER, 0.5);
}

// A framed print: a dark frame (lit top left, a bevel), a cream mat, a violet galaxy across a dark
// sky with stars, a glint on the glass, its shadow on the wall.
function print(b, cx) {
  const X0 = f(cx - 12), X1 = f(cx + 13) - 1, Y0 = f(10), Y1 = f(33) - 1;
  b.fR(X0, Y0, X1, Y1, FRAME[1]); b.frow(Y0, X0, X1, FRAME[3]); b.fcol(X0, Y0, Y1, FRAME[2]); b.frow(Y1, X0, X1, FRAME[0]); b.fcol(X1, Y0, Y1, FRAME[0]);
  b.frow(Y0 + 2, X0 + 2, X1 - 2, FRAME[0]); b.fcol(X0 + 2, Y0 + 2, Y1 - 2, FRAME[0]);              // the frame's inner bevel
  b.fR(X0 + 3, Y0 + 3, X1 - 3, Y1 - 3, CREAM[1]); b.frow(Y0 + 3, X0 + 3, X1 - 3, CREAM[0]); b.fcol(X0 + 3, Y0 + 3, Y1 - 3, CREAM[0]);
  const G = fromHex("#5b3aa8", -0.22, 0.26, 6), gx0 = X0 + 7, gy0 = Y0 + 7, gx1 = X1 - 7, gy1 = Y1 - 7;
  b.frow(gy0 - 1, gx0 - 1, gx1 + 1, CREAM[0]); b.fcol(gx0 - 1, gy0 - 1, gy1 + 1, CREAM[0]);
  const rnd = P.rng(5);
  for (let y = gy0; y <= gy1; y++) for (let x = gx0; x <= gx1; x++) {
    const d = Math.abs((x - gx0) * 0.8 - (gy1 - y) * 1.0 + 4) / 11 + (P.fbm(x * 0.08, y * 0.08, 3, 9) - 0.5) * 0.5;
    b.fset(x, y, d < 1 ? band(G, 0.98 - d * 0.85, x, y, 0.25) : hex("#120d22"));
  }
  for (let i = 0; i < 18; i++) b.fset(gx0 + Math.floor(rnd() * (gx1 - gx0)), gy0 + Math.floor(rnd() * (gy1 - gy0)), i % 3 ? [200, 190, 245] : [255, 250, 235]);
  for (let i = 0; i < 8; i++) b.fset(gx0 + 2 + i, gy0 + 9 - i, [255, 255, 255], 0.18);
  b.frow(Y1 + 1, X0 + 2, X1 + 2, PLUM[0], 0.6); b.fcol(X1 + 1, Y0 + 2, Y1, PLUM[0], 0.6); b.frow(Y1 + 2, X0 + 3, X1 + 3, PLUM[0], 0.3);
}

// A poster: dark, a thin lavender border, three words, a four-point star and a small line.
function poster(b, cx) {
  const X0 = f(cx - 14), X1 = f(cx + 15) - 1, Y0 = f(8), Y1 = f(41) - 1;
  b.fR(X0, Y0, X1, Y1, FRAME[0]); b.frow(Y0, X0, X1, FRAME[2]); b.fcol(X0, Y0, Y1, FRAME[2]);
  b.fR(X0 + 1, Y0 + 1, X1 - 1, Y1 - 1, hex("#17111f"));
  b.frow(Y0 + 3, X0 + 3, X1 - 3, LAVENDER[0]); b.frow(Y1 - 3, X0 + 3, X1 - 3, LAVENDER[0]); b.fcol(X0 + 3, Y0 + 3, Y1 - 3, LAVENDER[0]); b.fcol(X1 - 3, Y0 + 3, Y1 - 3, LAVENDER[0]);
  const TXT = hex("#ece6f7");
  [["DESIGN", 8], ["BUILD", 19], ["GROW", 30]].forEach(([word, dy]) => letter(b, (X0 + 8) / K, (Y0 + dy) / K, word, TXT));
  b.frow(Y0 + 41, X0 + 8, X0 + 20, LAVENDER[2]);
  const sx = X0 + 12, sy = Y1 - 14;                       // the star: four points, a bright middle
  for (let i = -4; i <= 4; i++) { b.fset(sx + i, sy, LAVENDER[Math.abs(i) < 2 ? 3 : 1]); b.fset(sx, sy + i, LAVENDER[Math.abs(i) < 2 ? 3 : 1]); }
  b.fdots([[sx - 1, sy - 1], [sx + 1, sy - 1], [sx - 1, sy + 1], [sx + 1, sy + 1]], LAVENDER[2]);
  b.fset(sx, sy, [255, 255, 255]);
  b.frow(Y1 + 1, X0 + 2, X1 + 2, PLUM[0], 0.6); b.fcol(X1 + 1, Y0 + 2, Y1, PLUM[0], 0.6);
}

// A pegboard with sticky notes (a line of writing on each) and a pinned page, and under it a
// floating walnut shelf with books, a box and a small plant.
function pegboard(b, cx) {
  const X0 = f(cx - 18), X1 = f(cx + 19) - 1, Y0 = f(9), Y1 = f(23) - 1;
  const PB = fromHex("#3a3340", -0.08, 0.08, 4);
  b.fR(X0, Y0, X1, Y1, PB[1]); b.frow(Y0, X0, X1, PB[3]); b.fcol(X0, Y0, Y1, PB[2]); b.frow(Y1, X0, X1, PB[0]); b.fcol(X1, Y0, Y1, PB[0]);
  for (let y = Y0 + 3; y < Y1 - 1; y += 3) for (let x = X0 + 3; x < X1 - 1; x += 3) b.fset(x, y, PB[0]);
  const note = (x, y, h0, tilt = 0) => {
    const N = fromHex(h0, -0.16, 0.06, 3);
    b.fR(x, y, x + 7, y + 7, N[1]); b.frow(y, x, x + 7, N[2]); b.frow(y + 8, x + 1, x + 8, PB[0]); b.fcol(x + 8, y + 1, y + 7, PB[0]);
    b.frow(y + 3, x + 1, x + 5 + tilt, N[0]); b.frow(y + 5, x + 1, x + 4, N[0]); b.fset(x + 3, y, hex("#d9464a"));   // writing, a pin
  };
  note(X0 + 6, Y0 + 5, "#cdb7f0"); note(X0 + 18, Y0 + 5, "#f2a7c4", 1); note(X0 + 30, Y0 + 5, "#f1d36b");
  note(X0 + 18, Y0 + 16, "#f1d36b"); note(X0 + 30, Y0 + 16, "#f1d36b", 1); note(X0 + 6, Y0 + 16, "#cdb7f0");
  const PX0 = X0 + 44, PY0 = Y0 + 7;                      // the pinned page: lines of text, a chart
  b.fR(PX0, PY0, PX0 + 21, PY0 + 14, CREAM[2]); b.frow(PY0, PX0, PX0 + 21, CREAM[3]); b.frow(PY0 + 15, PX0 + 1, PX0 + 22, PB[0]); b.fcol(PX0 + 22, PY0 + 1, PY0 + 14, PB[0]);
  for (const [y, w] of [[3, 14], [5, 10], [7, 12]]) b.frow(PY0 + y, PX0 + 3, PX0 + 3 + w, CREAM[0]);
  [[3, 2], [6, 4], [9, 3], [12, 5]].forEach(([dx, h]) => b.fR(PX0 + 2 + dx, PY0 + 13 - h, PX0 + 3 + dx, PY0 + 12, hex("#8a6ad0")));
  b.fset(PX0 + 10, PY0, hex("#5b8def"));
  // The shelf: books on the left (one leaning), a box, a small plant on the right; brackets.
  const SY = f(32);
  b.fR(X0 + 4, SY, X1 - 4, SY + 3, WALNUT[2]); b.frow(SY, X0 + 4, X1 - 4, WALNUT[4]); b.frow(SY + 3, X0 + 5, X1 - 4, WALNUT[0]);
  b.frow(SY + 4, X0 + 6, X1 - 3, PLUM[0], 0.7); b.frow(SY + 5, X0 + 7, X1 - 4, PLUM[0], 0.3);
  for (const bx of [X0 + 12, X1 - 12]) { b.fR(bx, SY + 4, bx + 1, SY + 7, MET[1]); b.fset(bx, SY + 4, MET[3]); }
  const BK = ["#5a3a8e", "#8a6ad0", "#a07a3c", "#2f4d6c", "#6b2d4b", "#3c6767"].map((h) => fromHex(h, -0.1, 0.1, 4));
  let bx = X0 + 8;
  BK.forEach((R, i) => { const w = 3 + (i % 2), top = SY - 13 + (i % 3); b.fR(bx, top, bx + w - 1, SY - 1, R[1]); b.fcol(bx, top, SY - 1, R[2]); b.frow(top, bx, bx + w - 1, R[3]); b.fcol(bx + w - 1, top + 1, SY - 1, R[0]); if (i % 2) b.frow(top + 3, bx, bx + w - 2, hex("#d8b25a")); bx += w; });
  for (let i = 0; i < 11; i++) { b.fset(bx + 1 + Math.round(i * 0.45), SY - 1 - i, BK[2][1]); b.fset(bx + 2 + Math.round(i * 0.45), SY - 1 - i, BK[2][2]); b.fset(bx + 3 + Math.round(i * 0.45), SY - 1 - i, BK[2][0]); }
  b.fR(X0 + 42, SY - 8, X0 + 53, SY - 1, CLAY[1]); b.frow(SY - 8, X0 + 42, X0 + 53, CLAY[3]); b.fcol(X0 + 53, SY - 7, SY - 1, CLAY[0]); b.fcol(X0 + 42, SY - 7, SY - 1, CLAY[2]);
  b.frow(SY - 5, X0 + 46, X0 + 49, CLAY[0]);
  sillPlant(b, cx + 10, 31, 5);
}

// A glass double door in the wall (it replaces the left window on variant 4): a dark frame lit
// on its top left, two leaves of glass on a dim hall (violet reflections across them), steel
// push bars, an exit sign over it, the baseboard stopping at its frame.
function door(b, cx) {
  const X0 = f(cx - 20), X1 = f(cx + 21) - 1, Y0 = f(11), Y1 = f(56) - 1, CX = f(cx);
  b.fR(X0 - 4, Y0 - 4, X1 + 4, Y1, FRAME[1]); b.frow(Y0 - 4, X0 - 4, X1 + 4, FRAME[3]); b.fcol(X0 - 4, Y0 - 3, Y1, FRAME[2]); b.fcol(X1 + 4, Y0 - 3, Y1, FRAME[0]);
  b.frow(Y0 - 1, X0 - 1, X1 + 1, FRAME[0]);
  const HALL = fromHex("#2a2040", -0.12, 0.06, 5);
  for (const [lx0, lx1] of [[X0, CX - 2], [CX + 1, X1]]) {
    b.fR(lx0, Y0, lx1, Y1 - 1, FRAME[2]); b.frow(Y0, lx0, lx1, FRAME[3]); b.fcol(lx1, Y0, Y1 - 1, FRAME[0]);
    for (let y = Y0 + 4; y <= Y1 - 8; y++) for (let x = lx0 + 4; x <= lx1 - 4; x++) {
      const d = (x - lx0) + (y - Y0) * 0.55;
      b.fset(x, y, d > 28 && d < 37 ? PAL.LAVENDER[0] : d > 41 && d < 44 ? HALL[4] : band(HALL, 0.2 + (y - Y0) / (Y1 - Y0) * 0.6, x, y, 0.25));
    }
    b.frow(Y0 + 4, lx0 + 4, lx1 - 4, FRAME[0]); b.fcol(lx0 + 4, Y0 + 4, Y1 - 8, FRAME[0]);
    b.fR(lx0 + 4, f(32), lx1 - 4, f(32) + 3, PAL.STEEL[3]); b.frow(f(32), lx0 + 4, lx1 - 4, PAL.STEEL[5]); b.frow(f(32) + 3, lx0 + 4, lx1 - 4, PAL.STEEL[1]);
    for (const hx of [lx0 + 6, lx1 - 7]) b.fR(hx, f(32) + 4, hx + 1, f(32) + 5, PAL.STEEL[1]);
  }
  b.fcol(CX - 1, Y0, Y1 - 1, FRAME[0]); b.fcol(CX, Y0, Y1 - 1, FRAME[0]);
  // The exit sign: a dark box, green letters, its glow.
  b.fR(CX - 17, 4, CX + 17, 16, FRAME[0]); b.frow(4, CX - 17, CX + 17, FRAME[2]); b.fcol(CX - 17, 4, 16, FRAME[1]);
  b.fR(CX - 15, 6, CX + 15, 14, hex("#0e2a1a"));
  letter(b, (CX - 11) / K, 7 / K, "EXIT", hex("#6ff09a"));
  glow(b, cx, 5, 13, 5, hex("#5fe08a"), 0.08);
}

// The clock's face (no hands: the app draws them at the real time): a dark rim lit on its top
// left, a cream face, sixty minute dots, twelve hour ticks (the quarters longer), a shadow.
function clockFace(b, cx, cy, r) {
  const RIM = fromHex("#2a2430", -0.06, 0.2, 4);
  const FACE = fromHex("#ece3cf", -0.1, 0.04, 3);
  const CX = f(cx) + 1, CY = f(cy) + 1, R = f(r);
  for (let y = CY - R - 2; y <= CY + R + 2; y++) for (let x = CX - R - 2; x <= CX + R + 2; x++) {
    const dx = x + 0.5 - CX, dy = y + 0.5 - CY, d = Math.hypot(dx, dy);
    if (d > R + 0.6) continue;
    if (d > R - 2.4) b.fset(x, y, RIM[dx + dy < -8 ? 3 : dx + dy < 3 ? 2 : dx + dy < 12 ? 1 : 0]);
    else if (d > R - 3.4) b.fset(x, y, RIM[0]);
    else b.fset(x, y, d > R - 6 && dx + dy > 6 ? FACE[1] : FACE[2]);
  }
  const tick = hex("#9a9080"), hour = hex("#5a5046"), quarter = hex("#2f2a24");
  for (let a = 0; a < 60; a++) {
    const t = a * Math.PI / 30, ux = Math.sin(t), uy = -Math.cos(t);
    if (a % 5) { b.fset(Math.floor(CX + (R - 4.6) * ux), Math.floor(CY + (R - 4.6) * uy), tick); continue; }
    const q = a % 15 === 0;
    for (let s = 0; s < (q ? 4 : 3); s++) b.fset(Math.floor(CX + (R - 4.5 - s) * ux), Math.floor(CY + (R - 4.5 - s) * uy), q ? quarter : hour);
  }
  b.frow(CY + R + 3, CX - R + 4, CX + R - 2, PLUM[0], 0.5); b.frow(CY + R + 4, CX - R + 6, CX + R - 4, PLUM[0], 0.25);
}

// Variants: 0 a framed print, 1 the clock, 2 a poster, 3 a pegboard and shelf, 4 a glass door
// (in place of the left window) and the poster. `lights` collects the city's lit windows (fine
// pixels: the app dims a few now and then, wallLights).
function wall(variant, lights = []) {
  const b = new Fine(W, H, K);
  const WF = f(W);
  // The wall: plum charcoal, darker in a band under the beam (fine dither where bands meet), panel
  // seams every 60 units (a shaded groove, the right lip catching the light from the left), a
  // faint broad mottle in the plaster.
  for (let y = 6; y <= f(44) - 1; y++) for (let x = 0; x < WF; x++) {
    const v = y < 26 ? 0.2 + (y - 6) * 0.011 : 0.42 + (P.fbm(x * 0.012, y * 0.02, 3, 31) - 0.5) * 0.18;
    b.fset(x, y, band(PLUM, v, x, y, 0));                     // flat bands: dither on wide plaster reads as dotted lines
  }
  for (let x0 = 0; x0 < WF; x0 += f(60)) { b.fcol(x0 + 4, 6, f(44) - 1, PLUM[1]); b.fcol(x0 + 5, 6, f(44) - 1, PLUM[0]); b.fcol(x0 + 6, 6, f(44) - 1, PLUM[3]); }
  // The ceiling beam: a lit lower edge, its face, a deep line, its shadow.
  b.fR(0, 0, WF - 1, 4, FRAME[1]); b.frow(0, 0, WF - 1, FRAME[0]); b.frow(2, 0, WF - 1, FRAME[2]); b.frow(3, 0, WF - 1, FRAME[2]);
  b.frow(5, 0, WF - 1, FRAME[0]); b.frow(6, 0, WF - 1, PLUM[0], 0.8); b.frow(7, 0, WF - 1, PLUM[0], 0.5); b.frow(8, 0, WF - 1, PLUM[0], 0.25);
  const lit = [];
  for (const wx of WINDOWS) if (!(variant === 4 && wx === WINDOWS[0])) windowAt(b, wx, variant, lit);
  for (const l of lit) lights.push(l);
  if (variant === 0) { print(b, MID - 4); hangingPlant(b, 124, 16, 3); sillPlant(b, WINDOWS[1] + 52, WIN.y1, 7); }
  else if (variant === 1) {
    clockFace(b, CLOCK.x, CLOCK.y, CLOCK.r); sillPlant(b, WINDOWS[0] + 50, WIN.y1, 9);
    // A floating shelf under the clock: a few books, one leaning, a small plant.
    const SY = f(35), X0 = f(MID - 13), X1 = f(MID + 14) - 1;
    b.fR(X0, SY, X1, SY + 3, WALNUT[2]); b.frow(SY, X0, X1, WALNUT[4]); b.frow(SY + 3, X0 + 1, X1, WALNUT[0]);
    b.frow(SY + 4, X0 + 2, X1 + 1, PLUM[0], 0.7); b.frow(SY + 5, X0 + 3, X1, PLUM[0], 0.3);
    let bx = X0 + 4;
    ["#5a3a8e", "#a27a3c", "#3f5f8f", "#8a6ad0", "#6b2d2b"].forEach((h, i) => {
      const R = fromHex(h, -0.1, 0.1, 4), w = 3 + (i % 2), top = SY - 12 + (i % 3);
      b.fR(bx, top, bx + w - 1, SY - 1, R[1]); b.fcol(bx, top, SY - 1, R[2]); b.frow(top, bx, bx + w - 1, R[3]); b.fcol(bx + w - 1, top + 1, SY - 1, R[0]);
      if (i === 1 || i === 3) b.frow(top + 3, bx, bx + w - 2, hex("#d8b25a"));
      bx += w;
    });
    const LB = fromHex("#b0583a", -0.1, 0.1, 3);
    for (let i = 0; i < 9; i++) { b.fset(bx + 1 + Math.round(i * 0.6), SY - 1 - i, LB[1]); b.fset(bx + 2 + Math.round(i * 0.6), SY - 1 - i, LB[2]); b.fset(bx + 3 + Math.round(i * 0.6), SY - 1 - i, LB[0]); }
    sillPlant(b, MID + 6, 34, 19);
  }
  else if (variant === 2) { poster(b, MID); hangingPlant(b, 206, 20, 11); }
  else if (variant === 3) { pegboard(b, MID); sillPlant(b, WINDOWS[1] + 6, WIN.y1, 13); }
  else { poster(b, MID + 4); hangingPlant(b, 206, 16, 17); }
  // The chair rail (a lit round top, a shadow under it), the wainscot (recessed panels: shade
  // top-left, lit bottom-right), the baseboard (a lit cap, its face, a dark foot).
  const RY = f(44);
  b.frow(RY, 0, WF - 1, WALNUT[1]); b.frow(RY + 1, 0, WF - 1, WALNUT[4]); b.frow(RY + 2, 0, WF - 1, WALNUT[3]); b.frow(RY + 3, 0, WF - 1, WALNUT[2]);
  b.frow(RY + 4, 0, WF - 1, WALNUT[2]); b.frow(RY + 5, 0, WF - 1, WALNUT[0]);
  b.fR(0, RY + 6, WF - 1, f(52) - 1, PLUM[1]); b.frow(RY + 6, 0, WF - 1, PLUM[0], 0.8);
  for (let x0 = 4; x0 < WF; x0 += f(30)) {
    const px0 = x0, px1 = x0 + 52, py0 = RY + 9, py1 = f(51) - 1;
    b.frow(py0, px0, px1, PLUM[0]); b.fcol(px0, py0, py1, PLUM[0]); b.frow(py0 + 1, px0 + 1, px1 - 1, PLUM[0], 0.4);
    b.frow(py1, px0 + 1, px1, PLUM[2]); b.fcol(px1, py0 + 1, py1, PLUM[2]);
  }
  const BY = f(52);
  b.frow(BY, 0, WF - 1, WALNUT[4]); b.frow(BY + 1, 0, WF - 1, WALNUT[3]); b.fR(0, BY + 2, WF - 1, BY + 5, WALNUT[2]);
  b.frow(BY + 4, 0, WF - 1, WALNUT[1]); b.frow(BY + 6, 0, WF - 1, WALNUT[0]); b.frow(BY + 7, 0, WF - 1, [18, 8, 6]);
  if (variant === 4) door(b, WINDOWS[0] + 30);
  pendant(b, LAMP);
  return b;
}
// The few city windows that go dark now and then (the app shows this layer on some steps): the
// building's own color over about a quarter of the lit windows.
function wallLights(variant) {
  const lights = [], b = new Fine(W, H, K);
  wall(variant, lights);
  const rnd = P.rng(40 + variant);
  for (const [x, y, col] of lights) if (rnd() < 0.28) b.fset(x, y, col);
  return b;
}
module.exports = { wall, wallLights, CLOCK, W, H, LAMP, WINDOWS, MID, hangingPlant, sillPlant, pendant };
