// The office's people: eight looks, six faces each, and the agent window's portraits (head and
// shoulders). Their shapes and expressions are exactly as first drawn: this was ported line for
// line from the original Python art script (its Canvas, rounding and random, so the curls come
// out the same) and checked pixel for pixel. `refined()` gives them their shading now: the same
// base colors, darks leaning cool, lights warm, the hair's shadow on the forehead, lit edges
// toward the light (top left) and a selective outline.
const P = require("../codixel/pixel.js");
const { PyRandom } = require("./pyrandom.js");

const pyRound = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };
const rgba = (h, a = 255) => {
  if (Array.isArray(h)) return h.length === 4 ? h : [h[0], h[1], h[2], a];
  h = h.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), a];
};
const hx = (c) => "#" + c.slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => { const ca = rgba(a), cb = rgba(b); return hx([0, 1, 2].map((i) => pyRound(ca[i] * (1 - t) + cb[i] * t))); };
const lit = (h, t) => mix(h, "#fff0cc", t);
const shade = (h, t) => mix(h, "#140f1c", t);
const same3 = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const INK = "#0f0c0b";

class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Map(); }
  key(x, y) { return y * 4096 + x; }
  set(x, y, c) {
    if (c == null || !(x >= 0 && x < this.w && y >= 0 && y < this.h)) return;
    c = rgba(c);
    const k = this.key(x, y);
    if (c[3] < 255 && this.px.has(k)) {
      const b = this.px.get(k), a = c[3] / 255;
      this.px.set(k, [0, 1, 2].map((i) => pyRound(b[i] * (1 - a) + c[i] * a)).concat([Math.max(b[3], c[3])]));
    } else this.px.set(k, c);
  }
  get(x, y) { return this.px.get(this.key(x, y)) ?? null; }
  has(x, y) { return this.px.has(this.key(x, y)); }
  rect(x0, y0, x1, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c); }
  row(y, x0, x1, c) { this.rect(x0, y, x1, y, c); }
  col(x, y0, y1, c) { this.rect(x, y0, x, y1, c); }
  dots(pts, c) { for (const [x, y] of pts) this.set(x, y, c); }
  rows(spec, c, dy = 0, dx = 0) { for (const [y, x0, x1] of spec) this.row(y + dy, x0 + dx, x1 + dx, c); }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.trunc(cy - ry) - 1; y < Math.trunc(cy + ry) + 2; y++)
      for (let x = Math.trunc(cx - rx) - 1; x < Math.trunc(cx + rx) + 2; x++)
        if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c);
  }
  paste(o, ox = 0, oy = 0) { for (const [k, c] of o.px) this.set((k % 4096) + ox, Math.floor(k / 4096) + oy, c); }
  // Ink on every empty pixel touching a drawn one; `tint`: how much of the neighbour it keeps.
  outline(ink = INK, tint = 0, sel = null) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.has(x, y)) continue;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]], nb = [];
      for (const [dx, dy] of dirs) { const c = this.get(x + dx, y + dy); if (c && c[3] === 255) nb.push([dx, dy, c]); }
      if (!nb.length) continue;
      let t = tint;
      if (sel) { // selective: the light side (the figure is right of or below this pixel) keeps more
        const litSide = nb.some(([dx, dy]) => dx === 1 || dy === 1), shadeSide = nb.some(([dx, dy]) => dx === -1 || dy === -1);
        t = litSide && !shadeSide ? sel.lit : sel.dark;
      }
      add.push([x, y, t ? rgba(mix(hx(nb[0][2]), ink, 1 - t)) : rgba(ink)]);
    }
    for (const [x, y, c] of add) this.px.set(this.key(x, y), c);
  }
  crop(x0, y0, w, h) {
    const o = new Canvas(w, h);
    for (const [k, c] of this.px) { const x = k % 4096, y = Math.floor(k / 4096); if (x >= x0 && x < x0 + w && y >= y0 && y < y0 + h) o.px.set(o.key(x - x0, y - y0), c); }
    return o;
  }
  // To a codixel buffer (packed RGBA), optionally scaled up in blocks.
  toBuf(P, scale = 1) {
    const b = new P.Buf(this.w * scale, this.h * scale);
    for (const [k, c] of this.px) {
      const x = k % 4096, y = Math.floor(k / 4096), v = ((c[3] << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
      for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) b.px[(y * scale + j) * b.w + x * scale + i] = v;
    }
    return b;
  }
}

// ── Palettes: the ones the people were first drawn with (`refined()` shades from these) ─────
const LEGACY = {
  SKIN: { // base, shade, deep, highlight
    s1: ["#f1c6a3", "#d9a47f", "#ab7652", "#f9dcc2"], s2: ["#d99f74", "#bc8058", "#8c5739", "#e9b991"],
    s3: ["#ad6f46", "#8e5535", "#663a20", "#c3875c"], s4: ["#83512f", "#683e23", "#482914", "#9c6741"],
  },
  HAIR: { // base, highlight, low
    black: ["#26201c", "#40362e", "#141110"], brown: ["#6d4325", "#8f5a33", "#4b2d17"], auburn: ["#8c3b22", "#ae522f", "#632815"],
    blond: ["#cfa857", "#e8c97c", "#a2803b"], gray: ["#9c988f", "#c0bcb3", "#78746c"], violet: ["#6f5fa8", "#9282c8", "#4f4386"],
  },
  SHIRT: { // base, highlight, shade
    teal: ["#4e8f94", "#68a9ad", "#386c71"], amber: ["#c49233", "#dbab4e", "#9a7127"], violet: ["#7a6cae", "#9587c5", "#5c508c"],
    coral: ["#c66a47", "#da8461", "#9f5137"], green: ["#3f9862", "#57b17a", "#2e754a"], blue: ["#5a7ebe", "#7597d1", "#43629a"],
    char: ["#57534c", "#6d685f", "#423f39"],
  },
  // extras the refinement may set: shirt rim / deep, skin rim, hair rim, outline
  outline: { ink: INK, tint: 0.22, sel: null },
  phones: { band: "#2b2d33", cup: "#3a3d45", cupHi: "#4a4e58", cupLo: "#24262b" },
};
const LOOKS = [
  { skin: "s2", hair: "long", hc: "black", shirt: "teal", top: "tee" },
  { skin: "s1", hair: "short", hc: "brown", shirt: "coral", top: "shirt", glasses: "#3a2a22" },
  { skin: "s3", hair: "curly", hc: "black", shirt: "violet", top: "hoodie" },
  { skin: "s4", hair: "buzz", hc: "black", shirt: "green", top: "tee", beard: true, phones: true },
  { skin: "s1", hair: "bun", hc: "blond", shirt: "blue", top: "sweater" },
  { skin: "s3", hair: "short", hc: "gray", shirt: "char", top: "shirt", glasses: "#c9c2b0" },
  { skin: "s2", hair: "pony", hc: "auburn", shirt: "amber", top: "hoodie" },
  { skin: "s4", hair: "bob", hc: "violet", shirt: "teal", top: "tee" },
];
const FACES = ["neutral", "thinking", "happy", "angry", "tired", "sleeping"];
const DEV_W = 44, DEV_H = 40;
const HEAD = [[6, 16, 27], [7, 15, 28], [8, 14, 29], [9, 14, 29], [10, 14, 29], [11, 14, 29], [12, 14, 29],
  [13, 14, 29], [14, 14, 29], [15, 14, 29], [16, 14, 29], [17, 15, 28], [18, 15, 28], [19, 16, 27], [20, 17, 26], [21, 19, 24]];
const EYE_L = 17, EYE_R = 24, EYE_Y = 13;

function drawHairBack(c, look, dy, pal) {
  const [base, hi, lo] = pal.HAIR[look.hc], style = look.hair;
  if (style === "long") {
    c.rows([[3, 16, 27], [4, 14, 29], [5, 13, 30]], base, dy);
    c.rect(12, 6 + dy, 31, 30, base);
    c.col(12, 8 + dy, 30, lo);
    c.col(31, 8 + dy, 30, lo);
  } else if (style === "bob") {
    c.rect(12, 6 + dy, 31, 20 + dy, base);
    c.row(20 + dy, 13, 30, lo);
  } else if (style === "pony") {
    for (const [y, x0, x1] of [[6, 30, 32], [7, 30, 33], [8, 31, 34], [9, 31, 34], [10, 32, 35], [11, 32, 35], [12, 32, 35], [13, 32, 35], [14, 32, 35],
      [15, 32, 34], [16, 32, 34], [17, 31, 34], [18, 31, 33], [19, 31, 33], [20, 30, 32], [21, 30, 32], [22, 30, 31]]) c.row(y + dy, x0, x1, base);
    c.dots([[33, 9 + dy], [33, 12 + dy], [34, 13 + dy], [33, 16 + dy], [32, 19 + dy]], hi);
    c.dots([[32, 8 + dy], [32, 7 + dy]], lo);
  } else if (style === "curly") {
    for (const [y, x0, x1] of [[0, 17, 26], [1, 14, 29], [2, 12, 31], [3, 11, 32], [4, 10, 33], [5, 10, 33], [6, 10, 33], [7, 10, 33], [8, 10, 33],
      [9, 10, 33], [10, 11, 32], [11, 11, 32], [12, 11, 32], [13, 11, 32], [14, 12, 31], [15, 12, 31]]) c.row(y + dy, x0, x1, base);
  } else if (style === "bun") {
    c.ellipse(21.5, 1.8 + dy, 3.6, 2.6, base);
    c.dots([[20, 0 + dy], [21, 0 + dy], [19, 1 + dy]], hi);
  }
}

function drawBody(c, look, face, pal) {
  const [base, hi, lo] = pal.SHIRT[look.shirt], [skin, sshade] = pal.SKIN[look.skin];
  const slump = face === "tired" || face === "sleeping" ? 1 : 0;
  c.rows([[24, 16, 27], [25, 12, 31], [26, 10, 33]], base, slump);
  c.rect(8, 27 + slump, 35, 39, base);
  c.rows([[25, 12, 14], [26, 10, 12]], hi, slump);
  c.rect(8, 27 + slump, 9, 39, hi);
  c.rect(33, 27 + slump, 35, 39, lo);
  c.rows([[25, 30, 31], [26, 31, 33]], lo, slump);
  if (pal.shirtDeep) c.col(35, 27 + slump, 39, pal.shirtDeep(look.shirt));            // refined: the far edge deepest
  for (let y = 30; y < 40; y += 3) { c.set(15, y, lo); c.set(28, y + 1, lo); }
  c.rect(19, 21, 24, 24 + slump, skin);
  c.row(22, 19, 24, sshade);
  c.col(24, 22, 24 + slump, sshade);
  const top = look.top ?? "tee";
  if (top === "tee") {
    c.rows([[24, 18, 25]], lo, slump);
    c.row(25 + slump, 19, 24, shade(base, 0.35));
  } else if (top === "shirt") {
    c.rows([[24, 17, 18], [24, 25, 26], [25, 17, 19], [25, 24, 26], [26, 18, 19], [26, 24, 25]], lit(base, 0.35), slump);
    c.dots([[21, 25 + slump], [22, 25 + slump]], skin);
    c.dots([[21, 26 + slump], [22, 26 + slump]], sshade);
    c.col(21, 27 + slump, 39, lo);
    c.dots([[22, 29], [22, 33], [22, 37]], lit(base, 0.5));
  } else if (top === "hoodie") {
    c.rows([[23, 15, 18], [23, 25, 28], [24, 14, 18], [24, 25, 29]], lo, 0);
    c.row(25 + slump, 18, 25, shade(base, 0.45));
    c.col(19, 26 + slump, 31, lit(base, 0.45));
    c.col(24, 26 + slump, 31, lit(base, 0.45));
    c.dots([[19, 32], [24, 32]], lit(base, 0.7));
  } else if (top === "sweater") {
    c.rows([[24, 17, 26]], lit(base, 0.3), slump);
    c.row(25 + slump, 18, 25, shade(base, 0.25));
    const pts = []; for (let x = 17; x < 27; x += 2) pts.push([x, 24 + slump]);
    c.dots(pts, base);
  }
  if (face === "happy") {
    for (const [x0, x1, hxx] of [[5, 8, 4], [35, 38, 35]]) {
      c.rect(x0, 13, x1, 30, base);
      c.col(x0 < 20 ? x0 : x1, 13, 30, x0 < 20 ? hi : lo);
      c.rect(hxx, 8, hxx + 4, 12, skin);
      c.row(12, hxx, hxx + 4, sshade);
      c.dots([[hxx + 1, 9], [hxx + 3, 9]], sshade);
    }
  } else {
    c.rect(5, 28, 8, 39, base);
    c.col(5, 28, 39, hi);
    c.rect(35, 28, 38, 39, base);
    c.col(38, 28, 39, lo);
    c.rect(6, 36, 10, 38, skin);
    c.rect(33, 36, 37, 38, skin);
    c.row(38, 6, 10, sshade);
    c.row(38, 33, 37, sshade);
  }
  if (face === "thinking") {
    c.rect(25, 25, 29, 39, base);
    c.col(29, 25, 39, lo);
    c.col(25, 25, 39, hi);
  }
}

function drawHead(c, look, dy, pal) {
  const [skin, sshade, sdeep, shi] = pal.SKIN[look.skin];
  c.rows(HEAD, skin, dy);
  for (const [y, x0, x1] of HEAD) {
    c.row(y + dy, x1 - 1, x1, sshade);
    c.set(x0, y + dy, y >= 8 && y <= 15 ? shi : skin);
  }
  c.rows([[19, 25, 26], [20, 24, 25], [21, 23, 24]], sshade, dy);
  for (const ex of [12, 30]) {
    c.rect(ex, 11 + dy, ex + 1, 15 + dy, skin);
    c.col(ex + (ex < 20 ? 1 : 0), 12 + dy, 14 + dy, sshade);
  }
  c.set(31, 13 + dy, sdeep);
}

function drawHairFront(c, look, dy, pal) {
  const [base, hi, lo] = pal.HAIR[look.hc], style = look.hair;
  const cap = [[2, 17, 26], [3, 15, 28], [4, 14, 29], [5, 13, 30], [6, 13, 30]];
  if (["short", "bun", "pony", "bob", "long"].includes(style)) c.rows(cap, base, dy);
  if (style === "short") {
    c.rows([[7, 13, 15], [7, 17, 19], [7, 28, 30], [8, 13, 14], [8, 29, 30], [9, 13, 13], [10, 13, 13], [9, 30, 30], [10, 30, 30]], base, dy);
    c.dots([[18, 3 + dy], [19, 3 + dy], [20, 3 + dy], [21, 3 + dy], [17, 4 + dy], [18, 4 + dy], [23, 3 + dy], [24, 4 + dy]], hi);
    c.dots([[18, 2 + dy], [18, 5 + dy], [19, 6 + dy], [16, 7 + dy]], lo);
  } else if (style === "long") {
    c.rows([[7, 13, 17], [7, 26, 30], [8, 13, 15], [8, 28, 30]], base, dy);
    for (let y = 9; y < 19; y++) { c.row(y + dy, 13, 14, base); c.row(y + dy, 29, 30, base); }
    for (let y = 19; y < 30; y++) { c.row(y + dy, 12, 15, base); c.row(y + dy, 28, 31, base); }
    c.rect(21, 2 + dy, 22, 6 + dy, lo);
    c.dots([[17, 3 + dy], [16, 4 + dy], [15, 5 + dy], [26, 3 + dy], [27, 4 + dy], [28, 5 + dy]], hi);
    for (let y = 20; y < 30; y += 2) { c.set(13, y + dy, hi); c.set(30, y + dy, lo); }
  } else if (style === "curly") {
    const rnd = new PyRandom(11);
    for (const [y, x0, x1] of [[4, 12, 31], [5, 12, 31], [6, 12, 31], [7, 12, 15], [7, 18, 25], [7, 28, 31], [8, 12, 13], [8, 30, 31], [9, 12, 13], [9, 30, 31]]) c.row(y + dy, x0, x1, base);
    const b3 = rgba(base);
    for (let i = 0; i < 42; i++) {
      const x = rnd.randrange(11, 33), y = rnd.randrange(0, 12), g = c.get(x, y + dy);
      if (g && same3(g, b3)) c.set(x, y + dy, rnd.random() < 0.55 ? hi : lo);
    }
  } else if (style === "buzz") {
    c.rows([[4, 15, 28], [5, 14, 29], [6, 14, 29]], base, dy);
    c.dots([[14, 7 + dy], [29, 7 + dy], [14, 8 + dy], [29, 8 + dy]], mix(base, pal.SKIN[look.skin][0], 0.45));
    for (let x = 16; x < 28; x += 3) c.set(x, 5 + dy, hi);
  } else if (style === "bun") {
    c.rows([[7, 13, 14], [7, 29, 30], [8, 13, 13], [8, 30, 30], [9, 13, 13], [9, 30, 30]], base, dy);
    c.row(3 + dy, 19, 24, lo);
    for (const x of [16, 18, 20, 23, 25, 27]) { c.set(x, 4 + dy, hi); c.set(x + 1, 5 + dy, hi); }
  } else if (style === "pony") {
    c.rows([[7, 13, 21], [8, 13, 17], [8, 29, 30], [9, 13, 14], [9, 30, 30], [10, 13, 13]], base, dy);
    c.dots([[16, 3 + dy], [17, 3 + dy], [18, 4 + dy], [19, 5 + dy], [20, 6 + dy], [21, 7 + dy]], hi);
    c.dots([[14, 8 + dy], [15, 8 + dy]], lo);
  } else if (style === "bob") {
    c.rows([[7, 13, 30], [8, 13, 30], [9, 13, 15], [9, 28, 30]], base, dy);
    for (let y = 10; y < 20; y++) { c.row(y + dy, 12, 14, base); c.row(y + dy, 29, 31, base); }
    for (let x = 15; x < 29; x += 2) c.set(x, 9 + dy, base);
    c.dots([[16, 3 + dy], [17, 3 + dy], [15, 4 + dy], [18, 4 + dy], [26, 4 + dy], [27, 5 + dy]], hi);
    c.row(8 + dy, 15, 28, lo);
  }
  if (look.phones) {
    const { band, cup, cupHi, cupLo } = pal.phones;
    c.rows([[1, 17, 26], [2, 15, 16], [2, 27, 28], [3, 14, 14], [3, 29, 29]], band, dy);
    c.rect(13, 4 + dy, 13, 8 + dy, band);
    c.rect(30, 4 + dy, 30, 8 + dy, band);
    c.rect(10, 9 + dy, 13, 16 + dy, cup);
    c.rect(30, 9 + dy, 33, 16 + dy, cup);
    c.col(10, 10 + dy, 15 + dy, cupHi);
    c.col(33, 10 + dy, 15 + dy, cupLo);
    c.dots([[11, 12 + dy], [32, 12 + dy]], "#57e08a");
  }
}

function drawFace(c, look, face, dy, pal) {
  const [skin, sshade, sdeep, shi] = pal.SKIN[look.skin];
  const [hb, hhi, hlo] = pal.HAIR[look.hc];
  const white = "#f3eee6", pupil = "#201814", glint = "#f8f4ec";
  const lip = mix(sdeep, "#a0453a", 0.4), mouth = "#3a1712", teeth = "#f7f3ea", tongue = "#c4545a";
  const brow = !["gray", "blond"].includes(look.hc) ? hlo : shade(hb, 0.35);
  const ey = EYE_Y + dy, L = EYE_L, R = EYE_R;
  const eyes = (lookX = 0, lookY = 0, h = 2) => {
    for (const x0 of [L, R]) {
      c.rect(x0, ey + (2 - h), x0 + 2, ey + 1, white);
      const px = x0 + 1 + lookX;
      c.rect(px, ey + (2 - h), Math.min(px + 1, x0 + 2), ey + 1, pupil);
      c.set(px, ey + (2 - h), h === 2 ? glint : pupil);
      c.set(x0 === L ? x0 - 1 : x0 + 3, ey + 1, sshade);
    }
  };
  const brows = (spec) => { for (const [x, y] of spec) c.set(x, y + dy, brow); };
  const plain = [[L, 11], [L + 1, 11], [L + 2, 11], [R, 11], [R + 1, 11], [R + 2, 11]];
  c.dots([[21, 16 + dy], [22, 16 + dy]], sshade);
  c.set(21, 15 + dy, shi);
  if (face === "neutral") {
    eyes(); brows(plain);
    c.row(18 + dy, 20, 23, lip);
    c.dots([[19, 18 + dy], [24, 18 + dy]], sshade);
  } else if (face === "thinking") {
    eyes(1, 0, 2);
    c.dots([[L + 2, ey], [R + 2, ey]], pupil);
    c.dots([[L + 1, ey + 1], [R + 1, ey + 1]], white);
    brows([[L, 10], [L + 1, 10], [L + 2, 10], [R, 11], [R + 1, 11], [R + 2, 11]]);
    c.dots([[21, 18 + dy], [22, 18 + dy], [23, 17 + dy]], lip);
  } else if (face === "happy") {
    for (const x0 of [L, R]) c.dots([[x0, ey + 1], [x0 + 1, ey], [x0 + 2, ey + 1]], pupil);
    brows([[L, 10], [L + 1, 10], [L + 2, 10], [R, 10], [R + 1, 10], [R + 2, 10]]);
    c.row(17 + dy, 19, 24, mouth);
    c.row(18 + dy, 19, 24, mouth);
    c.row(17 + dy, 20, 23, teeth);
    c.row(19 + dy, 20, 23, mouth);
    c.dots([[21, 19 + dy], [22, 19 + dy]], tongue);
    c.dots([[18, 16 + dy], [19, 16 + dy]], mix(skin, "#e27a80", 0.55));
    c.dots([[24, 16 + dy], [25, 16 + dy]], mix(skin, "#e27a80", 0.55));
  } else if (face === "angry") {
    eyes(0, 0, 1);
    brows([[L - 1, 10], [L, 10], [L + 1, 11], [L + 2, 12], [R, 12], [R + 1, 11], [R + 2, 10], [R + 3, 10]]);
    c.row(18 + dy, 19, 24, mouth);
    c.row(18 + dy, 20, 23, teeth);
    c.dots([[21, 18 + dy]], mouth);
    c.dots([[19, 19 + dy], [24, 19 + dy]], lip);
  } else if (face === "tired") {
    for (const x0 of [L, R]) {
      c.row(ey, x0, x0 + 2, sshade);
      c.row(ey + 1, x0, x0 + 2, white);
      c.rect(x0 + 1, ey + 1, x0 + 2, ey + 1, pupil);
      c.row(ey + 2, x0, x0 + 2, mix(skin, "#6a4a7a", 0.35));
    }
    brows([[L, 11], [L + 1, 11], [L + 2, 12], [R, 12], [R + 1, 11], [R + 2, 11]]);
    c.rect(21, 18 + dy, 22, 19 + dy, mouth);
  } else if (face === "sleeping") {
    for (const x0 of [L, R]) { c.dots([[x0, ey + 1], [x0 + 1, ey + 1], [x0 + 2, ey + 1]], pupil); c.set(x0 + 1, ey + 2, sshade); }
    brows([[L, 12], [L + 1, 12], [L + 2, 12], [R, 12], [R + 1, 12], [R + 2, 12]]);
    c.rect(21, 18 + dy, 22, 18 + dy, mouth);
  }
  if (look.glasses) {
    const g = look.glasses, gc = rgba(g), dark = gc[0] + gc[1] + gc[2] < 300;
    for (const x0 of [L, R]) {
      c.row(ey - 1, x0 - 1, x0 + 3, g);
      c.dots([[x0 - 1, ey], [x0 + 3, ey], [x0 - 1, ey + 1], [x0 + 3, ey + 1]], g);
      if (dark) c.row(ey + 2, x0 - 1, x0 + 3, g); else c.row(ey + 2, x0, x0 + 2, mix(g, skin, 0.5));
    }
    c.row(ey, L + 3, R - 1, g);
    c.dots([[13, ey], [30, ey]], g);
  }
  if (look.beard) {
    const b = pal.HAIR[look.hc][0], skins = [skin, sshade, shi].map((v) => rgba(v));
    for (const [y, x0, x1] of [[15, 14, 15], [15, 28, 29], [16, 14, 16], [16, 27, 29], [17, 15, 19], [17, 24, 28], [18, 15, 18], [18, 25, 28], [19, 16, 19], [19, 24, 27], [20, 17, 26], [21, 19, 24]])
      for (let x = x0; x <= x1; x++) { const g = c.get(x, y + dy); if (g == null || skins.some((s) => same3(g, s))) c.set(x, y + dy, b); }
    c.dots([[20, 17 + dy], [23, 17 + dy]], b);
  }
}

function drawDeveloper(look, face, pal) {
  const c = new Canvas(DEV_W, DEV_H);
  const dy = face === "tired" ? 1 : face === "sleeping" ? 2 : 0;
  drawHairBack(c, look, dy, pal);
  drawBody(c, look, face, pal);
  drawHead(c, look, dy, pal);
  drawHairFront(c, look, dy, pal);
  drawFace(c, look, face, dy, pal);
  if (face === "thinking") {
    const [skin, sshade, sdeep, shi] = pal.SKIN[look.skin];
    c.rect(23, 20, 29, 24, skin);
    c.row(19, 23, 28, sdeep);
    c.col(22, 20, 24, sdeep);
    c.row(24, 23, 29, sshade);
    c.col(29, 20, 24, sshade);
    c.row(20, 23, 28, shi);
    c.dots([[25, 21], [27, 21], [25, 22], [27, 22]], sshade);
  }
  if (face === "tired") {
    c.dots([[32, 6], [32, 7], [33, 7], [32, 8], [33, 8], [32, 9], [33, 9]], "#93d2d6");
    c.dots([[32, 7]], "#e8f6f7");
  }
  return c;
}
function developer(look, face, pal = LEGACY) {
  const c = drawDeveloper(look, face, pal), dy = face === "tired" ? 1 : face === "sleeping" ? 2 : 0;
  if (pal.rim) pal.rim(c, look, face, dy);                                     // refined: lit edges
  c.outline(pal.outline.ink, pal.outline.tint, pal.outline.sel);
  if (face === "angry") {
    const s0 = rgba(pal.SKIN[look.skin][0]);
    for (const [k, col] of [...c.px]) { const x = k % 4096, y = Math.floor(k / 4096); if (y >= 6 && y <= 21 && x >= 14 && x <= 29 && same3(col, s0)) c.set(x, y, [229, 83, 75, 70]); }
    c.dots([[31, 2], [33, 2], [32, 3], [31, 4], [33, 4]], "#e5534b");
  }
  for (const [k, col] of [...c.px]) { const x = k % 4096, y = Math.floor(k / 4096); if (y >= 16 && col[3] === 255 && x >= 12 && x <= 31) c.set(x, y, [120, 220, 214, 26]); }
  return c;
}
const DEV_AT = [10, 2], WS_W = 64, WS_H = 56, PORTRAIT = [10, 0, 24, 24];
const seated = (dev) => { const o = new Canvas(WS_W, WS_H); o.paste(dev, ...DEV_AT); return o; };
const portrait = (look, face, pal) => developer(look, face, pal).crop(...PORTRAIT);
// Refined palettes for the people: the same lightness as the first palettes, hue-shifted (darks cooler and
// redder, lights warmer), a little more saturation in the middle; plus form: the hair's shadow
// on the forehead, lit edges toward the light (top left), a selective outline.
const toward = (h, target, amt) => { const d = ((target - h + 540) % 360) - 180; return h + Math.sign(d) * Math.min(Math.abs(d), amt); };
// Re-hue a color by where it sits between `dark` and `light` lightness (keeps its lightness).
function shiftColor(c, lo, hi, { shift = 14, drop = 0.18, boost = 0.06 } = {}) {
  const [h, s, l] = P.toHsl(rgba(c).slice(0, 3)), t = hi > lo ? Math.min(1, Math.max(0, (l - lo) / (hi - lo))) : 0.5, e = Math.abs(2 * t - 1);
  const nh = toward(h, t < 0.5 ? 240 : 60, shift * e), ns = Math.min(1, s * (1 - drop * e) + boost * (1 - e));
  return hx(P.hsl((nh + 360) % 360, ns, l));
}
const shiftSet = (cols, o) => { const ls = cols.map((c) => P.toHsl(rgba(c).slice(0, 3))[2]); const lo = Math.min(...ls), hi = Math.max(...ls); return cols.map((c) => shiftColor(c, lo, hi, o)); };
function refined() {
  const pal = JSON.parse(JSON.stringify(LEGACY));
  // Each base stays as it is (the colors you know); its darks lean cool, its lights warm.
  const re = (c, { dh = 0, ds = 0, to }) => { const [h, s0, l] = P.toHsl(rgba(c).slice(0, 3)); return hx(P.hsl((toward(h, to, dh) + 360) % 360, Math.max(0, Math.min(1, s0 + ds)), l)); };
  for (const k of Object.keys(pal.SKIN)) { const [b0, sh, dp, hi] = LEGACY.SKIN[k];
    pal.SKIN[k] = [b0, re(sh, { dh: 7, ds: 0.04, to: 240 }), re(dp, { dh: 13, ds: -0.03, to: 240 }), re(hi, { dh: 5, ds: -0.06, to: 60 })]; }
  for (const k of Object.keys(pal.HAIR)) { const [b0, hi, lo] = LEGACY.HAIR[k];
    pal.HAIR[k] = [b0, re(hi, { dh: 9, ds: -0.03, to: 60 }), re(lo, { dh: 14, ds: 0.02, to: 240 })]; }
  for (const k of Object.keys(pal.SHIRT)) { const [b0, hi, sh] = LEGACY.SHIRT[k];
    pal.SHIRT[k] = [b0, re(hi, { dh: 8, ds: -0.04, to: 60 }), re(sh, { dh: 10, ds: 0.03, to: 240 })]; }
  // The shirt's far edge one step deeper than its shade (the side turning away from the light).
  pal.shirtDeep = (k) => { const [h, s, l] = P.toHsl(rgba(pal.SHIRT[k][2]).slice(0, 3)); return hx(P.hsl((toward(h, 240, 6) + 360) % 360, Math.min(1, s * 1.02), Math.max(0, l - 0.06))); };
  pal.phones = { band: "#2a2c34", cup: "#393c47", cupHi: "#4d5261", cupLo: "#22232b" };
  pal.outline = { ink: "#120d14", tint: 0.2, sel: { lit: 0.34, dark: 0.16 } };
  pal.rim = (c, look, face, dy) => {
    const skin = pal.SKIN[look.skin], hair = pal.HAIR[look.hc], shirt = pal.SHIRT[look.shirt];
    const isHair = (g) => g && hair.some((v) => same3(g, rgba(v)));
    // The hair's shadow on the forehead: skin just under the hairline goes one step down.
    const s0 = rgba(skin[0]), out = [];
    for (let y = 1; y <= 10 + dy; y++) for (let x = 12; x <= 31; x++) {
      const g = c.get(x, y), up = c.get(x, y - 1);
      if (g && same3(g, s0) && isHair(up)) out.push([x, y, skin[1]]);
    }
    for (const [x, y, v] of out) c.set(x, y, v);
    // Lit edges toward the light: base colors on the top/left silhouette step up.
    const up = new Map([[hair[0], hair[1]], [shirt[0], shirt[1]], [skin[0], skin[3]]].map(([a, b]) => [rgba(a).slice(0, 3).join(), b]));
    const rims = [];
    for (const [k, g] of c.px) {
      const x = k % 4096, y = Math.floor(k / 4096);
      if (g[3] !== 255 || (c.get(x - 1, y) && c.get(x, y - 1))) continue;
      const to = up.get(g.slice(0, 3).join()); if (to) rims.push([x, y, to]);
    }
    for (const [x, y, v] of rims) c.set(x, y, v);
  };
  return pal;
}

// ── The people on the fine grid (2 x 2 pixels a unit) ──────────────────────────────────────
// Drawn from the people above (the approved look): the same drawing, scaled up with EPX
// (Scale2x: a diagonal step becomes a finer one, curves round, no new colors), then finished on
// the fine grid: eye glints one pixel, the hair's shadow on the forehead one row, lit edges one
// pixel toward the light, strands in the hair, a selective outline one pixel thin, and the same
// tints as before (an angry flush, the screen's light).
// `big`: the colors of the big shapes (hair, skin, shirt); only the silhouette and edges between
// big shapes are rounded, so eyes, glasses and mouths keep their drawn shapes.
function epx(U, big = null) {
  const O = new P.Buf(U.w * 2, U.h * 2), at = (x, y) => (x < 0 || y < 0 || x >= U.w || y >= U.h ? 0 : U.px[y * U.w + x]);
  const ok = (p, n) => !big || !(p >>> 24) || !(n >>> 24) || (big.has(p) && big.has(n));
  for (let y = 0; y < U.h; y++) for (let x = 0; x < U.w; x++) {
    const p = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
    let e1 = p, e2 = p, e3 = p, e4 = p;
    if (C === A && C !== D && A !== B && ok(p, A)) e1 = A;
    if (A === B && A !== C && B !== D && ok(p, B)) e2 = B;
    if (D === C && D !== B && C !== A && ok(p, C)) e3 = C;
    if (B === D && B !== A && D !== C && ok(p, D)) e4 = D;
    O.px[(2 * y) * O.w + 2 * x] = e1; O.px[(2 * y) * O.w + 2 * x + 1] = e2;
    O.px[(2 * y + 1) * O.w + 2 * x] = e3; O.px[(2 * y + 1) * O.w + 2 * x + 1] = e4;
  }
  return O;
}
const packOf = (h) => { const c = rgba(h); return ((c[3] << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; };
const unpackOf = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, v >>> 24];
function developerFine(look, face, pal) {
  const dy = face === "tired" ? 1 : face === "sleeping" ? 2 : 0;
  const skin = pal.SKIN[look.skin].map(packOf), hair = pal.HAIR[look.hc].map(packOf), shirt = pal.SHIRT[look.shirt].map(packOf);
  const U = drawDeveloper(look, face, pal).toBuf(P), F = epx(U, new Set([...skin, ...hair, ...shirt])), w = F.w, h = F.h;
  const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : F.px[y * w + x]);
  const put = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h) F.px[y * w + x] = v; };
  // The shirt's fold marks (lone 2 x 2 darks in the shirt): a thin crease, one pixel wide, three long.
  for (let y = 1; y < h - 2; y++) for (let x = 1; x < w - 2; x++) {
    const v = get(x, y);
    if (v !== shirt[2] || get(x + 1, y) !== v || get(x, y + 1) !== v || get(x + 1, y + 1) !== v || get(x - 1, y) !== shirt[0] || get(x + 2, y) !== shirt[0] || get(x, y - 1) !== shirt[0]) continue;
    put(x, y, shirt[0]); put(x + 1, y, shirt[2]); put(x, y + 1, shirt[0]); put(x + 1, y + 1, shirt[2]); if (get(x + 1, y + 2) === shirt[0]) put(x + 1, y + 2, shirt[2]);
    put(x, y - 1, shirt[1]);
  }
  const glint = packOf("#f8f4ec"), pupil = packOf("#201814");
  // Eye glints: a 2 x 2 glint becomes one pixel at its top left, the rest pupil.
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++)
    if (get(x, y) === glint && get(x + 1, y) === glint && get(x, y + 1) === glint && get(x + 1, y + 1) === glint && get(x - 1, y) !== glint && get(x, y - 1) !== glint) {
      put(x + 1, y, pupil); put(x, y + 1, pupil); put(x + 1, y + 1, pupil);
    }
  // Strands in the hair: thin darker lines falling from the crown, a lit streak near the top left.
  const isHair = (v) => v === hair[0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!isHair(get(x, y))) continue;
    const s = (x + Math.floor(y / 5) * 2) % 5, lit = (x + Math.floor(y / 3)) % 7 === 0 && y < 16 + dy * 2 && x < w / 2;
    if (s === 0 && isHair(get(x, y - 1)) && isHair(get(x, y + 1)) && isHair(get(x - 1, y)) && isHair(get(x + 1, y))) put(x, y, hair[2]);
    else if (lit && isHair(get(x + 1, y))) put(x, y, hair[1]);
  }
  // The hair's shadow on the forehead: one fine row of skin under the hairline steps down.
  const out = [];
  for (let y = 1; y < (12 + dy) * 2; y++) for (let x = 0; x < w; x++) if (get(x, y) === skin[0] && hair.includes(get(x, y - 1))) out.push([x, y, skin[1]]);
  for (const [x, y, v] of out) put(x, y, v);
  // Lit edges toward the light: base colors on the top/left silhouette, one pixel, step up.
  const up = new Map([[hair[0], hair[1]], [shirt[0], shirt[1]], [skin[0], skin[3]]]), rims = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = get(x, y); if (v >>> 24 !== 255 || (get(x - 1, y) >>> 24 && get(x, y - 1) >>> 24)) continue;
    if (up.has(v)) rims.push([x, y, up.get(v)]);
  }
  for (const [x, y, v] of rims) put(x, y, v);
  // A selective outline one fine pixel thin, from each neighbour's own color.
  const ink = rgba(pal.outline.ink), sel = pal.outline.sel ?? { lit: pal.outline.tint, dark: pal.outline.tint }, add = [];
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    if (get(x, y) >>> 24) continue;
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ex, ey]) => [ex, ey, get(x + ex, y + ey)]).filter(([, , v]) => v >>> 24 === 255);
    if (!nb.length) continue;
    const litSide = nb.some(([ex, ey]) => ex === 1 || ey === 1), shadeSide = nb.some(([ex, ey]) => ex === -1 || ey === -1);
    const t = litSide && !shadeSide ? sel.lit : sel.dark, n = unpackOf(nb[0][2]);
    add.push([x, y, packOf(hx([0, 1, 2].map((i) => Math.round(n[i] * t + ink[i] * (1 - t)))))]);
  }
  for (const [x, y, v] of add) put(x, y, v);
  // Tints, as before (on the fine grid): an angry flush on the face, the screen's light below.
  const tint = (x, y, c, a) => { const v = get(x, y); if (!(v >>> 24)) return; const o = unpackOf(v); put(x, y, packOf(hx([0, 1, 2].map((i) => Math.round(o[i] * (1 - a) + c[i] * a))))); };
  if (face === "angry") {
    const s0 = skin[0];
    for (let y = 12; y <= 43; y++) for (let x = 28; x <= 59; x++) if (get(x, y) === s0) tint(x, y, [229, 83, 75], 70 / 255);
    for (const [ax, ay] of [[31, 2], [33, 2], [32, 3], [31, 4], [33, 4]]) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(ax * 2 + i, ay * 2 + j, packOf("#e5534b"));
  }
  for (let y = 32; y < h; y++) for (let x = 24; x <= 63; x++) if (get(x, y) >>> 24 === 255) tint(x, y, [120, 220, 214], 26 / 255);
  return F;
}
const seatedFine = (F) => { const o = new P.Buf(WS_W * 2, WS_H * 2); for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) { const v = F.px[y * F.w + x]; if (v >>> 24) o.px[(y + DEV_AT[1] * 2) * o.w + x + DEV_AT[0] * 2] = v; } return o; };
const portraitFine = (look, face, pal) => P.crop(developerFine(look, face, pal), PORTRAIT[0] * 2, PORTRAIT[1] * 2, PORTRAIT[2] * 2, PORTRAIT[3] * 2);

module.exports = { Canvas, LEGACY, LOOKS, FACES, developer, seated, portrait, refined, developerFine, seatedFine, portraitFine, epx, mix, lit, shade, rgba, hx, pyRound, same3, INK, DEV_AT, PORTRAIT };
