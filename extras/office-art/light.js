// Round 6, the room's light at night: see-through layers the app lays on the floor under the
// furniture, and a night grade for the furniture's own colors. Nothing here moves (Lite mode
// shows it too: it is the look, not motion).
//   floor-light-<v>  under each wall tile v (240 x 48 units, at the wall's foot): the shadow
//                    along the baseboard, the pendant lamp's warm pool, cool moonlight from the
//                    windows (the panes' bars in it), fading with distance.
//   desk-light       under a workstation whose lamp is on (100 x 70, from 13 units left of the
//                    cell): a halo round the lamp's head, a pool spilling out round the card.
//   counter-light    in front of the kitchen counter: the drinks fridge's cool light, the
//                    cabinets' warm under-light.
//   lamp-light       under a floor lamp: a halo round the shade, a faint cone, a pool at its foot.
//   lava-light       the lava lamp's violet halo and pool.
//   NIGHT            the plum shade the app lays over the whole floor (one flat color).
//   grade(b, k)      darks lean to plum (k: how much), lights kept: furniture sits in the night.
// Light is flat steps of alpha; only a thin strip where two steps meet is dithered.
const { P, hex, Art, Fine } = require("./lib.js");
const { PAL } = require("./palette.js");
const { WINDOWS, LAMP } = require("./wall.js");

const AMBER = PAL.AMBER, MOON = hex("#93a4ff"), COOL = hex("#cfe0ff"), VIOLET = PAL.VIOLET_GLOW, SHADE = [12, 6, 14];
const NIGHT = { color: [22, 11, 30], alpha: 0.36 };

// A pool: alpha steps from `peak` at the centre to nothing at the ellipse's edge (n steps), the
// meeting lines dithered. fall: how fast it fades (1 = by distance; >1 a brighter middle).
function pool(b, cx, cy, rx, ry, col, peak, n = 4, fall = 1, strip = 0.3) {
  const K = b.K;
  for (let y = Math.floor((cy - ry) * K); y <= Math.ceil((cy + ry) * K); y++)
    for (let x = Math.floor((cx - rx) * K); x <= Math.ceil((cx + rx) * K); x++) {
      const u = (x + 0.5) / K, v = (y + 0.5) / K, d = Math.sqrt(((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2);
      if (d >= 1) continue;
      const k = P.band(Math.pow(1 - d, fall), n + 1, x, y, strip);
      if (k) b.fset(x, y, col, (peak * k) / n);
    }
}

// The moon's light through one window onto the planks: the glass's shape thrown forward and to
// the right (the room's light comes from the top left), the bars dark, brightest at the wall.
function moonlight(b, wx, top = 5, len = 34, slant = 0.42, peak = 0.12) {
  const K = b.K, g0 = wx + 2, g1 = wx + 62;            // the glass, in units
  for (let fy = top * K; fy < (top + len) * K; fy++) {
    const v = (fy + 0.5) / K - top, t = v / len;        // 0 at the wall, 1 at the far end
    const s = v * slant, x0 = (g0 + s) * K, x1 = (g1 + s) * K;
    // The window's transom (its top light ends here) and two mullions: dark bars in the light.
    const bar = Math.abs(t - 0.5) < 0.035;
    for (let fx = Math.floor(x0); fx <= Math.ceil(x1); fx++) {
      const u = (fx + 0.5) / K - s - wx;                  // across the window, in units
      if (u < 2 || u > 62) continue;
      if (bar || Math.abs(u - 21.5) < 0.9 || Math.abs(u - 42.5) < 0.9) continue;
      const edge = Math.min(u - 2, 62 - u);               // soft sides: one unit fainter
      const w = (1 - t) * (edge < 1 ? 0.55 : 1);
      const k = P.band(w, 4, fx, fy, 0.35);
      if (k) b.fset(fx, fy, MOON, (peak * k) / 3);
    }
  }
}

function floorLight(variant) {
  const b = new Fine(240, 48), K = b.K;
  // The wall's foot: a soft dark line along the baseboard.
  for (let fy = 0; fy < 3 * K; fy++) for (let fx = 0; fx < b.w; fx++) {
    const k = P.band(1 - fy / (3 * K), 4, fx, fy, 0.3);
    if (k) b.fset(fx, fy, SHADE, [0, 0.12, 0.22, 0.34][k]);
  }
  for (const wx of WINDOWS) if (!(variant === 4 && wx === WINDOWS[0])) moonlight(b, wx);
  // The pendant lamp's pool (it hangs at LAMP + 0.5, in the gap between tiles: the pool goes on
  // into the next tile, so draw it at both ends).
  for (const x of [LAMP + 0.5, LAMP + 0.5 - 240]) pool(b, x, 10, 42, 14, AMBER, 0.3, 4, 1.2);
  return b;
}

// Under a workstation whose lamp is on (100 x 70, its left 13 units left of the cell: the
// sprite's 64 units start 5 into the cell): a halo round the lamp's head (at 53, 29 in the
// sprite), seen on the floor behind it, and a pool spilling out in front of the desk round the
// name card.
function deskPool() {
  const b = new Fine(100, 70);
  pool(b, 71, 30, 17, 13, AMBER, 0.16, 3, 1);
  pool(b, 64, 58, 38, 10, AMBER, 0.26, 4, 1.2);
  return b;
}
// In front of the kitchen counter (104 x 84; this one 120 x 30, at -8, 70): the drinks fridge's
// cool light on the floor, the cabinets' warm under-light along their foot.
function counterPool() {
  const b = new Fine(120, 30);
  pool(b, 90, 16, 26, 10, COOL, 0.26, 3, 1.1);
  pool(b, 46, 14, 46, 7, AMBER, 0.16, 3, 1);
  return b;
}

// Under a floor lamp (its sprite at 24, 4 in this one): a halo round the drum, a faint cone down
// to the floor, a pool at its foot.
function lampPool() {
  const b = new Fine(70, 86), K = b.K, cx = 35;
  pool(b, cx, 12, 19, 15, AMBER, 0.14, 3, 1);
  for (let fy = 22 * K; fy < 80 * K; fy++) {
    const t = (fy / K - 22) / 58, half = (8 + t * 18) * K;
    for (let fx = Math.floor(cx * K - half); fx <= Math.ceil(cx * K + half); fx++) {
      const e = Math.abs(fx + 0.5 - cx * K) / half;
      const k = P.band((1 - e) * 1.4, 3, fx, fy, 0.3);
      if (k) b.fset(fx, fy, AMBER, 0.035 * k);
    }
  }
  pool(b, cx, 80.5, 34, 9, AMBER, 0.32, 4, 1.15);
  return b;
}

// The lava lamp (its sprite at 16, 4 in this one): a violet halo round the glass, a pool below.
function lavaPool() {
  const b = new Fine(60, 74), cx = 30;
  pool(b, cx, 20, 16, 19, VIOLET, 0.16, 3, 1);
  pool(b, cx, 68, 28, 7, VIOLET, 0.16, 3, 1.1);
  return b;
}

// The night grade: each pixel's darks move toward plum (more the darker it is), lights stay.
// Keeps the picture's grid (K).
function grade(buf, k = 0.22, to = [24, 12, 34]) {
  const o = new Art(buf.w, buf.h);
  o.K = buf.K;
  for (let i = 0; i < buf.px.length; i++) {
    const c = buf.px[i], a = c >>> 24;
    if (!a) continue;
    const r = c & 255, g = (c >>> 8) & 255, bl = (c >>> 16) & 255;
    const L = (0.299 * r + 0.587 * g + 0.114 * bl) / 255, w = k * Math.pow(1 - L, 1.6);
    const m = (x, y) => Math.round(x + (y - x) * w);
    o.px[i] = ((a << 24) | (m(bl, to[2]) << 16) | (m(g, to[1]) << 8) | m(r, to[0])) >>> 0;
  }
  return o;
}

module.exports = { floorLight, deskPool, counterPool, lampPool, lavaPool, grade, NIGHT, pool, moonlight };
