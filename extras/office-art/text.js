// Lettering for signs, posters and boards: the codixel 3 x 5 capitals (P.FONT), one art pixel per
// dot, so a sign reads as pixel art next to the rest (never a vector font over the art).
const { P } = require("./lib.js");
const ADV = 4;   // a glyph's advance (3 wide and a gap); a space is 3
/** Width of `str` in art pixels (bold adds one per glyph). */
function measure(str, bold = false) {
  let w = 0;
  for (const ch of String(str).toUpperCase()) w += ch === " " ? 3 : ADV + (bold ? 1 : 0);
  return Math.max(0, w - 1);
}
/** Writes `str` at (x, y) in `col` ([r,g,b]); bold doubles each dot's column. Returns its width. */
function letter(b, x, y, str, col, { bold = false, a = 1 } = {}) {
  let cx = x;
  for (const ch of String(str).toUpperCase()) {
    if (ch === " ") { cx += 3; continue; }
    const g = P.FONT[ch];
    if (g) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === "1") {
      b.set(cx + i, y + j, col, a);
      if (bold) b.set(cx + i + 1, y + j, col, a);
    }
    cx += ADV + (bold ? 1 : 0);
  }
  return cx - x - 1;
}
module.exports = { letter, measure };
