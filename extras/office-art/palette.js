// The office's materials (round 4: the night office in deep purple, charcoal, brown wood and warm
// amber light). Every ramp is hue-shifted (darks lean cool, lights warm) and muted like real
// things; each material keeps its own ramp so one light (top left) reads the same everywhere.
const { P, ramp, hex } = require("./lib.js");

const PAL = {
  // Walls: plum charcoal; the frames and beams a step darker, nearly black.
  PLUM: ramp(6, { hue: 296, shift: 20, sat: 0.16, satDrop: 0.3, light: [0.065, 0.28] }),
  FRAME: ramp(4, { hue: 272, shift: 10, sat: 0.1, satDrop: 0.2, light: [0.035, 0.16] }),
  // The night sky over the city: deep indigo, lighter low down (the city's glow).
  SKY: ramp(6, { hue: 248, shift: 22, sat: 0.5, satDrop: 0.25, light: [0.06, 0.26] }),
  FAR: ramp(3, { hue: 262, shift: 10, sat: 0.3, satDrop: 0.2, light: [0.15, 0.23] }),
  NEAR: ramp(3, { hue: 252, shift: 10, sat: 0.32, satDrop: 0.2, light: [0.065, 0.12] }),
  WINDOW_LIT: [hex("#f2c26b"), hex("#e6a34f"), hex("#ffe3a0"), hex("#a98bf0"), hex("#8a72e0")],
  // Woods: walnut for shelves and trim, honey for desks and tables.
  WALNUT: ramp(6, { hue: 20, shift: 14, sat: 0.42, satDrop: 0.3, light: [0.09, 0.42] }),
  HONEY: ramp(7, { hue: 25, shift: 13, sat: 0.6, satDrop: 0.3, light: [0.11, 0.67] }),
  // Purple upholstery (sofa, beanbag, cushions), a muted rug, lavender accents.
  VELVET: ramp(6, { hue: 276, shift: 16, sat: 0.42, satDrop: 0.3, light: [0.1, 0.56] }),
  RUG: ramp(5, { hue: 284, shift: 12, sat: 0.16, satDrop: 0.25, light: [0.13, 0.36] }),
  LAVENDER: ramp(4, { hue: 262, shift: 12, sat: 0.5, satDrop: 0.25, light: [0.48, 0.82] }),
  // Charcoal fabric and black metal (chairs, lamps, the beanbag's dark).
  CHAR: ramp(5, { hue: 250, shift: 8, sat: 0.08, satDrop: 0.2, light: [0.07, 0.3] }),
  MET: ramp(6, { hue: 222, shift: 10, sat: 0.12, satDrop: 0.2, light: [0.05, 0.34] }),
  STEEL: ramp(6, { hue: 230, shift: 10, sat: 0.08, satDrop: 0.2, light: [0.3, 0.84] }),
  GRAPHITE: ramp(5, { hue: 238, shift: 8, sat: 0.1, satDrop: 0.2, light: [0.16, 0.52] }),
  // Ceramics and paper.
  CREAM: ramp(4, { hue: 40, shift: 10, sat: 0.22, light: [0.6, 0.92] }),
  PORCELAIN: ramp(5, { hue: 36, shift: 12, sat: 0.12, satDrop: 0.3, light: [0.42, 0.9] }),
  CLAY: ramp(4, { hue: 18, shift: 12, sat: 0.5, light: [0.26, 0.56] }),
  // Leaves.
  LEAF: ramp(6, { hue: 112, shift: 34, sat: 0.46, satDrop: 0.3, light: [0.1, 0.52] }),
  // Light: warm lamps, a lava lamp's violet, a screen's cool.
  AMBER: hex("#ffd28a"), AMBER_HOT: hex("#fff0c8"), VIOLET_GLOW: hex("#a77cff"), SCREEN: hex("#8fb4ff"),
};
const fromHex = (h0, lo = -0.12, hi = 0.12, n = 4) => {
  const [h, s, l] = P.toHsl(hex(h0));
  return P.hueRamp(n, { hue: h, sat: s, shift: 12, satDrop: 0.25, light: [Math.max(0.04, l + lo), Math.min(0.92, l + hi)] }).map(P.unpack);
};
module.exports = { PAL, fromHex };
