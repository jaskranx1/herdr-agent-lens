// The back wall (240 x 44, tiles along the top): dark wood panels, two tall windows on the night
// city, a framed print or a clock between them, a lit baseboard. One light: top left (the room),
// plus the city's glow low in the sky. Flat bands, dither only where two bands meet.
const { P, Art, ramp, band, hex, glow } = require("./lib.js");
const W = 240, H = 44;
const PANEL = ramp(5, { hue: 24, shift: 14, sat: 0.22, satDrop: 0.3, light: [0.05, 0.19] });
const FRAME = ramp(4, { hue: 228, shift: 10, sat: 0.09, satDrop: 0.2, light: [0.04, 0.17] });
const SKY = ramp(6, { hue: 224, shift: 16, sat: 0.4, satDrop: 0.25, light: [0.07, 0.27] });
const SILL = ramp(5, { hue: 26, shift: 16, sat: 0.32, satDrop: 0.3, light: [0.1, 0.36] });
const LEAF = ramp(5, { hue: 112, shift: 36, sat: 0.42, satDrop: 0.3, light: [0.12, 0.45] });
const CLAY = ramp(4, { hue: 18, shift: 14, sat: 0.5, satDrop: 0.3, light: [0.22, 0.52] });
const LIT = [hex("#e8c06a"), hex("#d9a54e"), hex("#f0d58a"), hex("#8fc9e8")];
function skyline(b, x0, y0, x1, y1, seed, lit = []) {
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
          if (rnd() < (far ? 0.08 : 0.3)) {
            b.set(wx, wy, far ? P.mix(LIT[1], col, 0.45) : LIT[Math.floor(rnd() * (rnd() < 0.85 ? 3 : 4))]);
            if (!far) lit.push([wx, wy, col]);
          }
      x += w + (far ? 0 : Math.floor(rnd() * 3));
    }
  };
  layer(true); layer(false);
  return lit;
}
// Roller blinds half down a window: slats lit along their top, a shadow under each, a pull cord.
function blinds(b, x0, y0, x1, y1) {
  const SL = ramp(4, { hue: 38, shift: 10, sat: 0.16, satDrop: 0.3, light: [0.46, 0.8] });
  b.R(x0 - 1, y0 - 1, x1 + 1, y0, SL[0]);                               // the roller
  b.row(y0 - 1, x0, x1, SL[1]);
  for (let y = y0 + 1; y <= y1; y++) {
    const k = (y - y0) % 3;
    b.row(y, x0, x1, k === 1 ? SL[3] : k === 2 ? SL[2] : SL[1]);
  }
  b.row(y1 + 1, x0, x1, SL[0]);                                          // the bottom rail
  b.col(x1 - 4, y1 + 2, y1 + 6, SL[1]); b.set(x1 - 4, y1 + 7, SL[0]);   // the cord
  for (let y = y0 + 1; y <= y1 + 1; y++) b.set(x0, y, SL[0], 0.5);
}
// The clock's face (no hands: the app draws them at the real time): a rim lit on its top left, a
// cream face, twelve ticks (the quarters longer), a small maker's line under the centre.
function clockFace(b, cx, cy, r) {
  const RIM = ramp(4, { hue: 30, shift: 12, sat: 0.18, light: [0.16, 0.6] });
  const FACE = ramp(3, { hue: 42, shift: 8, sat: 0.24, light: [0.76, 0.92] });
  for (let y = cy - r - 1; y <= cy + r + 1; y++) for (let x = cx - r - 1; x <= cx + r + 1; x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d > r + 0.45) continue;
    if (d > r - 1.1) b.set(x, y, RIM[dx + dy < -2 ? 3 : dx + dy < 2 ? 2 : dx + dy < 6 ? 1 : 0]);
    else b.set(x, y, d > r - 2.2 && dx + dy > 3 ? FACE[1] : FACE[2]);
  }
  const tick = hex("#6b6253"), quarter = hex("#3b342c");
  for (let a = 0; a < 12; a++) {
    const t = a * Math.PI / 6, ux = Math.sin(t), uy = -Math.cos(t), q = a % 3 === 0;
    b.set(Math.round(cx + (r - 2) * ux), Math.round(cy + (r - 2) * uy), q ? quarter : tick);
    if (q) b.set(Math.round(cx + (r - 3) * ux), Math.round(cy + (r - 3) * uy), quarter);
  }
  b.row(cy + 3, cx - 1, cx + 1, FACE[0]);
  b.row(cy + r + 1, cx - r + 2, cx + r - 2, PANEL[0], 0.55);             // its shadow on the wall
}
// A wall screen with the team's dashboard: a dark bezel, a line chart, bars, status lights; its
// light falls on the wall around it.
function dashboard(b, mid) {
  const x0 = mid - 17, x1 = mid + 17, y0 = 7, y1 = 26;
  const BZ = ramp(4, { hue: 226, shift: 8, sat: 0.08, light: [0.04, 0.2] });
  const SC = ramp(4, { hue: 218, shift: 12, sat: 0.36, satDrop: 0.3, light: [0.06, 0.2] });
  b.R(x0, y0, x1, y1, BZ[1]); b.row(y0, x0, x1, BZ[2]); b.col(x0, y0, y1, BZ[2]); b.row(y1, x0, x1, BZ[0]); b.col(x1, y0, y1, BZ[0]);
  b.R(x0 + 2, y0 + 2, x1 - 2, y1 - 2, SC[0]);
  b.row(y0 + 2, x0 + 2, x1 - 2, SC[1]);                                 // a header strip
  b.dots([[x0 + 3, y0 + 2], [x0 + 5, y0 + 2]], hex("#78e2d6"));
  const teal = hex("#5fc9b8"), amber = hex("#e0a957"), rose = hex("#d9708a"), grid = SC[1];
  for (const gy of [y0 + 7, y0 + 10]) for (let x = x0 + 3; x <= mid + 3; x += 2) b.set(x, gy, grid);
  const pts = [[x0 + 3, y0 + 11], [x0 + 6, y0 + 9], [x0 + 9, y0 + 10], [x0 + 12, y0 + 7], [x0 + 15, y0 + 8], [x0 + 18, y0 + 5], [mid + 3, y0 + 6]];
  for (let i = 1; i < pts.length; i++) b.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], teal);
  b.set(mid + 3, y0 + 6, hex("#c9fff4"));
  [3, 5, 4, 6, 5, 7, 6].forEach((h, i) => { const x = x0 + 4 + i * 3; b.R(x, y1 - 3 - h + 1, x + 1, y1 - 3, i === 6 ? amber : P.mix(amber, SC[0], 0.45)); });
  const rx = mid + 7;
  b.R(rx, y0 + 4, x1 - 3, y1 - 3, SC[1]);
  [[teal, 0], [teal, 1], [amber, 2], [teal, 3], [rose, 4]].forEach(([col, i]) => { b.set(rx + 1, y0 + 6 + i * 3, col); b.row(y0 + 6 + i * 3, rx + 3, x1 - 5 - (i % 2) * 2, SC[3]); });
  b.set(x0 + 3, y0 + 3, [255, 255, 255], 0.25);
  b.R(mid - 3, y1 + 1, mid + 3, y1 + 1, BZ[0]);                          // the mount's shadow
}
// A cork board: a wood frame lit top left, papers and notes pinned at slight angles.
function corkBoard(b, mid) {
  const x0 = mid - 14, x1 = mid + 14, y0 = 8, y1 = 25;
  const CORK = ramp(4, { hue: 30, shift: 12, sat: 0.42, satDrop: 0.3, light: [0.3, 0.55] });
  b.R(x0, y0, x1, y1, SILL[1]); b.row(y0, x0, x1, SILL[3]); b.col(x0, y0, y1, SILL[2]); b.row(y1, x0, x1, SILL[0]); b.col(x1, y0, y1, SILL[0]);
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1; x < x1; x++) b.set(x, y, CORK[1 + (((x * 7 + y * 13) % 11) === 0 ? 1 : 0)]);
  b.row(y0 + 1, x0 + 1, x1 - 1, CORK[0]); b.col(x0 + 1, y0 + 1, y1 - 1, CORK[0]);
  const paper = (x, y, w, h, col, lines) => {
    b.R(x, y, x + w - 1, y + h - 1, col); b.row(y + h, x + 1, x + w, CORK[0]); b.col(x + w, y + 1, y + h, CORK[0]);
    for (let i = 0; i < lines; i++) b.row(y + 2 + i * 2, x + 1, x + w - 2 - (i % 2), P.mix(col, [60, 52, 44], 0.45));
  };
  paper(x0 + 3, y0 + 3, 8, 10, hex("#efe9dc"), 4);
  paper(x0 + 13, y0 + 4, 6, 6, hex("#f1d36b"), 2);
  paper(x0 + 13, y0 + 11, 6, 6, hex("#f2a7b8"), 2);
  paper(x0 + 21, y0 + 3, 5, 5, hex("#9fdcc2"), 1);
  paper(x0 + 20, y0 + 10, 7, 5, hex("#efe9dc"), 2);
  b.dots([[x0 + 7, y0 + 3], [x0 + 16, y0 + 4], [x0 + 23, y0 + 3]], hex("#d0463c"));
  b.dots([[x0 + 16, y0 + 11], [x0 + 23, y0 + 10]], hex("#4d7fd6"));
}
function outlet(b, x, y) {
  b.R(x, y, x + 3, y + 3, hex("#d9d2c4")); b.row(y, x, x + 3, hex("#efe9dc")); b.col(x + 3, y + 1, y + 3, hex("#a59d8e"));
  b.dots([[x + 1, y + 1], [x + 2, y + 1], [x + 1, y + 2], [x + 2, y + 2]], hex("#6b6253"));
  b.row(y + 4, x + 1, x + 4, PANEL[0], 0.5);
}
// Variants: 0 a framed print, 1 the clock (its hands are drawn by the app: the real time), 2 a
// screen with the team's dashboard, 3 a cork board. `lights` collects the city's lit windows (the
// app dims a few of them now and then: wallLights).
const CLOCK = { x: 105, y: 15, r: 7 };
function wall(variant, lights = []) {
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
    for (const l of skyline(b, wx + 2, 5, wx + 59, 30, wx + variant * 101)) lights.push(l);
    for (const mx of [wx + 21, wx + 41]) b.col(mx, 5, 30, FRAME[1]);
    b.row(17, wx + 2, wx + 59, FRAME[1]);
    b.row(4, wx + 1, wx + 60, FRAME[0]); b.col(wx + 1, 4, 31, FRAME[0]);      // the inner reveal in shade
    for (let i = 0; i < 6; i++) { b.set(wx + 5 + i, 14 - i, [255, 255, 255], 0.09); b.set(wx + 26 + i, 29 - i, [255, 255, 255], 0.07); }
    if (variant >= 2 && wx === 134) blinds(b, wx + 2, 5, wx + 59, variant === 2 ? 14 : 19);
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
  } else if (variant === 1) {
    clockFace(b, CLOCK.x, CLOCK.y, CLOCK.r);
  } else if (variant === 2) {
    dashboard(b, mid);
  } else {
    corkBoard(b, mid);
  }
  // A power outlet low on the wall and, by the left window, a light switch (every room has them).
  if (variant !== 1) outlet(b, variant === 3 ? 122 : 86, 31);
  if (variant === 0 || variant === 3) { b.R(80, 17, 81, 20, hex("#d9d2c4")); b.row(17, 80, 81, hex("#efe9dc")); b.set(81, 20, hex("#a59d8e")); b.set(80, 18, hex("#bdb5a6")); }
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
// The few city windows that go dark now and then (the app fades this in and out, slowly): the
// building's own color over a quarter of the lit windows.
function wallLights(variant) {
  const lights = [], b = new Art(W, H);
  wall(variant, lights);
  const rnd = P.rng(40 + variant);
  for (const [x, y, col] of lights) if (rnd() < 0.28) b.set(x, y, col);
  return b;
}
// The dashboard's newest point, lit (the app pulses it): a bright pixel and a soft ring.
function dashLive() {
  const b = new Art(W, H), x = 108, y = 13;
  b.set(x, y, hex("#e8fffa"));
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) b.set(x + dx, y + dy, hex("#78e2d6"), 0.45);
  return b;
}
module.exports = { wall, wallLights, dashLive, CLOCK, W, H };
