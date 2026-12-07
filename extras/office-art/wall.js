// The back wall (240 x 44, tiles along the top): dark wood panels, two tall windows on the night
// city, a framed print or a clock between them, a lit baseboard. One light: top left (the room),
// plus the city's glow low in the sky. Flat bands, dither only where two bands meet.
const { P, Art, ramp, band, hex } = require("./lib.js");
const W = 240, H = 44;
const PANEL = ramp(5, { hue: 24, shift: 14, sat: 0.22, satDrop: 0.3, light: [0.05, 0.19] });
const FRAME = ramp(4, { hue: 228, shift: 10, sat: 0.09, satDrop: 0.2, light: [0.04, 0.17] });
const SKY = ramp(6, { hue: 224, shift: 16, sat: 0.4, satDrop: 0.25, light: [0.07, 0.27] });
const SILL = ramp(5, { hue: 26, shift: 16, sat: 0.32, satDrop: 0.3, light: [0.1, 0.36] });
const LEAF = ramp(5, { hue: 112, shift: 36, sat: 0.42, satDrop: 0.3, light: [0.12, 0.45] });
const CLAY = ramp(4, { hue: 18, shift: 14, sat: 0.5, satDrop: 0.3, light: [0.22, 0.52] });
const LIT = [hex("#e8c06a"), hex("#d9a54e"), hex("#f0d58a"), hex("#8fc9e8")];
function skyline(b, x0, y0, x1, y1, seed) {
  const rnd = P.rng(seed);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    // Top dark, lighter low down (the city's glow): bands with a thin dither at each edge.
    b.set(x, y, band(SKY, ((y - y0) / Math.max(1, y1 - y0)) * 0.78, x, y, 0.3));
  }
  for (let i = 0; i < 5; i++) b.set(x0 + Math.floor(rnd() * (x1 - x0 + 1)), y0 + Math.floor(rnd() * 6), [150, 168, 200]);
  // Far buildings: low contrast, the color of the air (haze); then near ones, dark, with lights.
  const layer = (far) => {
    let x = x0 - Math.floor(rnd() * 3);
    while (x <= x1) {
      const w = far ? 4 + Math.floor(rnd() * 6) : 4 + Math.floor(rnd() * 5);
      const span = y1 - y0 + 1, h = far ? Math.round(span * (0.3 + rnd() * 0.35)) : Math.round(span * (0.14 + rnd() * 0.36));
      const col = far ? SKY[2 + (rnd() < 0.5 ? 0 : 1)] : SKY[rnd() < 0.5 ? 0 : 1];
      const top = y1 - h + 1, xe = Math.min(x + w - 1, x1);
      for (let yy = Math.max(top, y0); yy <= y1; yy++) for (let xx = Math.max(x, x0); xx <= xe; xx++) b.set(xx, yy, col);
      if (!far && h > 6 && rnd() < 0.35) b.set(Math.max(x, x0) + Math.floor(w / 2), Math.max(top - 1, y0), col);   // a mast
      for (let wy = top + 1; wy < y1; wy += 2)
        for (let wx = Math.max(x, x0) + 1; wx < xe; wx += 2)
          if (rnd() < (far ? 0.08 : 0.3)) b.set(wx, wy, far ? P.mix(LIT[1], col, 0.45) : LIT[Math.floor(rnd() * (rnd() < 0.85 ? 3 : 4))]);
      x += w + (far ? 0 : Math.floor(rnd() * 3));
    }
  };
  layer(true); layer(false);
}
function wall(variant) {
  const b = new Art(W, H);
  // Panels: dark wood, a little lighter low down (the lamps below); grooves every 30 px, their
  // right lip catching the light from the left.
  b.R(0, 0, W - 1, 37, PANEL[1]);
  for (let x0 = 0; x0 < W; x0 += 30) { b.col(x0, 0, 37, PANEL[0]); b.col(x0 + 1, 0, 37, PANEL[3]); }
  b.row(0, 0, W - 1, PANEL[0]);
  b.row(1, 0, W - 1, PANEL[1]);
  for (const wx of [14, 134]) {
    // The frame (cool dark metal), the glass on the city, mullions with a lit left side, the sill.
    b.R(wx, 3, wx + 61, 32, FRAME[1]);
    b.row(3, wx, wx + 61, FRAME[2]); b.col(wx, 3, 32, FRAME[2]);              // outer edges toward the light
    b.row(32, wx, wx + 61, FRAME[0]); b.col(wx + 61, 3, 32, FRAME[0]);
    skyline(b, wx + 2, 5, wx + 59, 30, wx + variant * 101);
    for (const mx of [wx + 21, wx + 41]) b.col(mx, 5, 30, FRAME[1]);
    b.row(17, wx + 2, wx + 59, FRAME[1]);
    b.row(4, wx + 1, wx + 60, FRAME[0]); b.col(wx + 1, 4, 31, FRAME[0]);      // the inner reveal in shade
    for (let i = 0; i < 6; i++) { b.set(wx + 5 + i, 14 - i, [255, 255, 255], 0.09); b.set(wx + 26 + i, 29 - i, [255, 255, 255], 0.07); }
    b.R(wx - 1, 33, wx + 62, 34, SILL[1]); b.row(33, wx - 1, wx + 62, SILL[3]); b.set(wx - 1, 33, SILL[2]);
    b.row(35, wx, wx + 61, PANEL[0], 0.6);                                     // the sill's shadow on the wall
    if (variant === 1) {
      const px = wx + 50;
      b.R(px, 29, px + 4, 32, CLAY[1]); b.row(29, px - 1, px + 5, CLAY[2]); b.col(px, 30, 32, CLAY[2]); b.col(px + 4, 30, 32, CLAY[0]);
      b.dots([[px + 2, 25], [px + 1, 26], [px + 3, 26], [px, 27], [px + 2, 27], [px + 4, 27], [px + 1, 28], [px + 3, 28]], LEAF[2]);
      b.dots([[px + 1, 26], [px, 27], [px + 2, 25]], LEAF[3]);
      b.dots([[px + 4, 27], [px + 3, 28]], LEAF[1]);
    }
  }
  const mid = 105;
  if (variant === 0) {
    // A framed print: the frame lit top-left, a mat, a small landscape, a glint on the glass.
    b.R(mid - 9, 8, mid + 9, 24, SILL[1]);
    b.row(8, mid - 9, mid + 9, SILL[3]); b.col(mid - 9, 8, 24, SILL[2]);
    b.row(24, mid - 9, mid + 9, SILL[0]); b.col(mid + 9, 8, 24, SILL[0]);
    b.R(mid - 7, 10, mid + 7, 22, hex("#c9b48a")); b.row(10, mid - 7, mid + 7, hex("#a8946c")); b.col(mid - 7, 10, 22, hex("#a8946c"));
    const PIC = ramp(4, { hue: 205, shift: 20, sat: 0.3, light: [0.3, 0.62] });
    for (let y = 12; y <= 20; y++) for (let x = mid - 5; x <= mid + 5; x++) b.set(x, y, band(PIC, 1 - (y - 12) / 9, x, y, 0.35));
    b.dots([[mid + 2, 13], [mid + 3, 13], [mid + 1, 14], [mid + 2, 14], [mid + 3, 14], [mid + 4, 14], [mid + 2, 15], [mid + 3, 15]], hex("#e8b060"));
    const HILL = ramp(3, { hue: 130, shift: 24, sat: 0.3, light: [0.22, 0.4] });
    for (let x = mid - 5; x <= mid + 5; x++) { const top = 17 + Math.round(1.4 * Math.sin((x - mid) * 0.55)); for (let y = top; y <= 20; y++) b.set(x, y, HILL[y === top ? 2 : y < 19 ? 1 : 0]); }
    b.set(mid - 4, 12, [255, 255, 255], 0.35); b.set(mid - 3, 11 + 0, [255, 255, 255], 0.0);
  } else {
    // A clock: a round rim lit top-left, the face, ticks, two hands, a red centre.
    const RIM = ramp(4, { hue: 34, shift: 12, sat: 0.12, light: [0.35, 0.8] });
    for (let y = 8; y <= 22; y++) for (let x = mid - 7; x <= mid + 7; x++) {
      const dx = x - mid, dy = y - 15, d = Math.hypot(dx, dy);
      if (d > 6.4) continue;
      if (d > 5.2) { const v = 0.55 - (dx + dy) / 14; b.set(x, y, band(RIM, v, x, y, 0.3)); }
      else b.set(x, y, d > 4.4 && dx + dy > 2 ? hex("#d6cfbf") : hex("#efe9dc"));
    }
    for (let a = 0; a < 12; a++) b.set(Math.round(mid + 4.2 * Math.cos(a * Math.PI / 6)), Math.round(15 + 4.2 * Math.sin(a * Math.PI / 6)), hex("#8a8274"));
    b.line(mid, 15, mid, 11, hex("#26201c")); b.line(mid, 15, mid + 3, 16, hex("#26201c"));
    b.set(mid, 15, hex("#c8463c"));
  }
  // The baseboard: a lit molding, the board, its shadow where the floor starts.
  b.row(36, 0, W - 1, PANEL[0], 0.5);
  b.row(37, 0, W - 1, SILL[0]);
  b.row(38, 0, W - 1, SILL[3]);
  b.R(0, 39, W - 1, 41, SILL[1]);
  b.row(39, 0, W - 1, SILL[2]);
  b.row(42, 0, W - 1, PANEL[0]);
  b.row(43, 0, W - 1, [16, 9, 7]);
  return b;
}
module.exports = { wall, W, H };
