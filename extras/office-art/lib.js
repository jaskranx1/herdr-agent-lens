// Shared helpers for the refined office art (codixel core).
const P = require("../codixel/pixel.js");
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ch = (v) => Math.max(0, Math.min(255, Math.round(v)));   // a channel: rounded, never wrapped
const pack = (rgb, a = 1) => ((ch(a * 255) << 24) | (ch(rgb[2]) << 16) | (ch(rgb[1]) << 8) | ch(rgb[0])) >>> 0;
const rgbOf = (c) => P.unpack(c);
// A ramp, dark to light, as [r,g,b] lists (hue-shifted: darks cool, lights warm).
const ramp = (n, o) => P.hueRamp(n, o).map(rgbOf);
class Art extends P.Buf {
  set(x, y, c, a = 1) { // c: [r,g,b]; a < 1 mixes onto what's there (or stays see-through on clear)
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return;
    const i = y * this.w + x, cur = this.px[i];
    if (a >= 1) { this.px[i] = pack(c); return; }
    if (cur >>> 24 === 255) { this.px[i] = pack(P.mix(rgbOf(cur), c, a)); return; }
    if (!(cur >>> 24)) { this.px[i] = pack(c, a); return; }
    const ca = (cur >>> 24) / 255, na = ca + a * (1 - ca);
    this.px[i] = pack(P.mix(rgbOf(cur), c, a / na), na);
  }
  at(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.px[y * this.w + x]; }
  solid(x, y) { return (this.at(x, y) >>> 24) === 255; }
  R(x0, y0, x1, y1, c, a) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c, a); }
  row(y, x0, x1, c, a) { this.R(x0, y, x1, y, c, a); }
  col(x, y0, y1, c, a) { this.R(x, y0, x, y1, c, a); }
  dots(pts, c, a) { for (const [x, y] of pts) this.set(x, y, c, a); }
  // Pixel-perfect 1px line (no L corners).
  line(x0, y0, x1, y1, c, a) {
    const pts = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, x = x0, y = y0;
    for (;;) { pts.push([x, y]); if (x === x1 && y === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } }
    const keep = pts.filter((p, i) => { if (i === 0 || i === pts.length - 1) return true; const a0 = pts[i - 1], b0 = pts[i + 1];
      return !(a0[0] !== b0[0] && a0[1] !== b0[1] && (a0[0] === p[0] || a0[1] === p[1]) && (b0[0] === p[0] || b0[1] === p[1])); });
    for (const [px, py] of keep) this.set(px, py, c, a);
  }
  paste(o, ox = 0, oy = 0) { for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = o.px[y * o.w + x], a = (c >>> 24) / 255; if (a) this.set(x + ox, y + oy, rgbOf(c), a); } }
  copy() { const o = new Art(this.w, this.h); o.px.set(this.px); return o; }
}
// A picture drawn in art units on a K times finer grid (K = 2: every unit is 2 x 2 pixels, so
// the office keeps its layout and gains twice the detail each way). Area fills (set, R, row, col,
// dots, line) take units and fill whole units: the structure. The f* methods take fine pixels,
// and `dot(x, y)` a fine pixel at a unit position (fractions allowed): detail finer than a unit.
// Outlines, rims and holes (selout, rim, closeHoles) work on fine pixels: one fine pixel thin.
class Fine extends Art {
  constructor(w, h, K = 2) { super(w * K, h * K); this.K = K; this.uw = w; this.uh = h; }
  set(x, y, c, a = 1) {
    x = Math.round(x); y = Math.round(y);
    for (let j = 0; j < this.K; j++) for (let i = 0; i < this.K; i++) super.set(x * this.K + i, y * this.K + j, c, a);
  }
  fset(x, y, c, a = 1) { super.set(x, y, c, a); }
  fR(x0, y0, x1, y1, c, a) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) super.set(x, y, c, a); }
  frow(y, x0, x1, c, a) { this.fR(x0, y, x1, y, c, a); }
  fcol(x, y0, y1, c, a) { this.fR(x, y0, x, y1, c, a); }
  fdots(pts, c, a) { for (const [x, y] of pts) super.set(x, y, c, a); }
  fclear(pts) { for (const [x, y] of pts) if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = 0; }
  // A pixel-perfect line one fine pixel thin, between fine pixels.
  fline(x0, y0, x1, y1, c, a) {
    const pts = [], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, x = x0, y = y0;
    for (;;) { pts.push([x, y]); if (x === x1 && y === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } }
    const keep = pts.filter((p, i) => { if (i === 0 || i === pts.length - 1) return true; const a0 = pts[i - 1], b0 = pts[i + 1];
      return !(a0[0] !== b0[0] && a0[1] !== b0[1] && (a0[0] === p[0] || a0[1] === p[1]) && (b0[0] === p[0] || b0[1] === p[1])); });
    for (const [px, py] of keep) super.set(px, py, c, a);
  }
  // Unit coordinates to the fine pixel they fall in.
  fx(x) { return Math.floor(x * this.K); }
  dot(x, y, c, a) { super.set(this.fx(x), this.fx(y), c, a); }
  // Every fine pixel of the units x0..x1, y0..y1: fn(u, v, fx, fy), (u, v) the pixel's centre in
  // units, (fx, fy) the pixel (for dither).
  each(x0, y0, x1, y1, fn) {
    const K = this.K;
    for (let fy = y0 * K; fy < (y1 + 1) * K; fy++) for (let fx = x0 * K; fx < (x1 + 1) * K; fx++) fn((fx + 0.5) / K, (fy + 0.5) / K, fx, fy);
  }
  paste(o, ox = 0, oy = 0) {
    if (o.K !== this.K) return super.paste(o, ox, oy);
    const X = Math.round(ox * this.K), Y = Math.round(oy * this.K);
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) { const c = o.px[y * o.w + x], a = (c >>> 24) / 255; if (a) super.set(x + X, y + Y, rgbOf(c), a); }
  }
  copy() { const o = new Fine(this.uw, this.uh, this.K); o.px.set(this.px); return o; }
}
// One pixel of the buffer itself (a Fine picture's `set` fills a unit): for the helpers below.
const pix = (b, x, y, c, a) => Art.prototype.set.call(b, x, y, c, a);
// Band shading: v in 0..1 to a ramp step; flat bands, dither only in a thin strip at each edge.
const band = (rmp, v, x, y, strip = 0.25) => rmp[P.band(v, rmp.length, x, y, strip)];
// Lambert from a normal, light from the top left and the viewer (the scene's one light).
const LIGHT = (() => { const L = [-0.55, -0.65, 0.52], l = Math.hypot(...L); return L.map((v) => v / l); })();
const lambert = (nx, ny, nz, amb = 0.3) => { const n = Math.hypot(nx, ny, nz) || 1; return amb + (1 - amb) * Math.max(0, (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / n); };
// Selective outline from each neighbour's own color: kept lighter on the light side (top, left),
// deep on the shade side. `deep`: the cool dark the outline leans to.
function selout(b, { deep = [14, 10, 16], lit = 0.42, dark = 0.16, only } = {}) {
  const add = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    if (b.at(x, y) >>> 24) continue;
    if (only && !only(x, y)) continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [dx, dy, b.at(x + dx, y + dy)]).filter(([, , c]) => (c >>> 24) === 255);
    if (!nb.length) continue;
    // The object is right of / below this pixel: this is its top or left edge (lit side).
    const litSide = nb.some(([dx, dy]) => dx === 1 || dy === 1);
    const shadeSide = nb.some(([dx, dy]) => dx === -1 || dy === -1);
    const src = rgbOf(nb[0][2]);
    add.push([x, y, P.mix(deep, src, litSide && !shadeSide ? lit : dark)]);
  }
  for (const [x, y, c] of add) pix(b, x, y, c);
  return b;
}
// One-pixel holes the outline closed in (a gap between two parts): filled with their darkest
// neighbour leaned to the outline's dark, so they read as a crease, not a speck of floor.
function closeHoles(b, deep = [14, 10, 16], pass = 0) {
  const solid = new P.Buf(b.w, b.h);                       // the opaque silhouette (see-through shadows and glows left out)
  for (let i = 0; i < b.px.length; i++) if ((b.px[i] >>> 24) === 255) solid.px[i] = b.px[i];
  const holes = P.edgeCheck(solid).holes;
  for (const [x, y] of holes) {
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => b.at(x + dx, y + dy)).filter((c) => (c >>> 24) === 255).map(rgbOf);
    if (!nb.length) continue;
    const dark = nb.reduce((m, c) => (c[0] + c[1] + c[2] < m[0] + m[1] + m[2] ? c : m));
    pix(b, x, y, P.mix(deep, dark, 0.3));
  }
  return holes.length && pass < 3 ? closeHoles(b, deep, pass + 1) : b;
}
// Silhouette edge pixels facing the light one ramp step up (per material ramp).
function rim(b, rmp, steps = 1) {
  const packed = rmp.map((c) => pack(c)), out = [];
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const c = b.at(x, y); if ((c >>> 24) !== 255) continue;
    if (b.at(x - 1, y) >>> 24 && b.at(x, y - 1) >>> 24) continue;
    const i = packed.indexOf(c); if (i >= 0) out.push([x, y, rmp[Math.min(rmp.length - 1, i + steps)]]);
  }
  for (const [x, y, c] of out) pix(b, x, y, c);
  return b;
}
// A soft contact shadow on the floor (see-through: the app's floor shows through).
function shadow(b, x0, x1, y, a = 0.5, rows = 2) {
  const K = b.K || 1, put = (x, y, c, al) => (K > 1 ? b.fset(x, y, c, al) : b.set(x, y, c, al));
  // In fine pixels: rows*K rows, each a little shorter and fainter than the one above.
  for (let r = 0; r < rows * K; r++) for (let x = x0 * K + r; x <= (x1 + 1) * K - 1 - r; x++) {
    if ((b.at(x, y * K + r) >>> 24) === 255) continue;
    const edge = x - x0 * K < (2 + r) * K / (K > 1 ? 1.5 : 1) || (x1 + 1) * K - 1 - x < (2 + r) * K / (K > 1 ? 1.5 : 1);
    put(x, y * K + r, [10, 5, 4], (edge ? a * 0.5 : a) * Math.pow(0.6, r / K));
  }
}
// A pool of light in a few see-through steps.
function glow(b, cx, cy, rx, ry, c, peak, onlyDrawn = false) {
  const K = b.K || 1;
  for (let y = Math.floor((cy - ry - 1) * K); y <= Math.ceil((cy + ry + 1) * K); y++)
    for (let x = Math.floor((cx - rx - 1) * K); x <= Math.ceil((cx + rx + 1) * K); x++) {
      const u = (x + 0.5) / K - 0.5, v = (y + 0.5) / K - 0.5;   // the unit grid's pixel centres line up
      const d = ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2;
      if (d > 1 || (onlyDrawn && (b.at(x, y) >>> 24) !== 255)) continue;
      // Four steps on the fine grid (three on units).
      const al = K > 1 ? (d < 0.22 ? peak : d < 0.45 ? peak * 0.75 : d < 0.72 ? peak * 0.5 : peak * 0.25) : (d < 0.3 ? peak : d < 0.62 ? (peak * 2) / 3 : peak / 3);
      if (K > 1) b.fset(x, y, c, al); else b.set(x, y, c, al);
    }
}
// Upscale to the app's 4x PNG blocks.
const big = (b, s = 4) => { const o = new P.Buf(b.w * s, b.h * s);
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) o.px[y * o.w + x] = b.px[((y / s) | 0) * b.w + ((x / s) | 0)]; return o; };
// Composite onto a solid color (for previews).
const onto = (b, bg) => { const o = new Art(b.w, b.h); o.R(0, 0, b.w - 1, b.h - 1, bg); o.paste(b); return o; };
module.exports = { P, hex, pack, rgbOf, ramp, Art, Fine, band, lambert, LIGHT, selout, rim, shadow, glow, big, onto, closeHoles };
