// The Git panel's Graph section (VS Code's Source Control Graph): commits as dots on colored lanes, a lane per line of work,
// forks and merges drawn as rounded elbows. GPUI has no canvas, so every line is a div
// (verticals, and elbows made of two borders and one rounded corner). The layout is computed
// once per history load (`layoutGraph`), not per frame.

import { div } from "gpui-kit";
import { A } from "./kit.js";

export const ROW_H = 26; // fixed, so the lines of one row meet the next (VS Code's graph: one line per commit)
const LANE_W = 12;
const MAX_LANES = 8; // columns drawn; wider graphs fold their extra lanes into the last one
const LINE = 1.5;
const R = 6; // elbow corner radius
/** The color of the folded column (lanes past MAX_LANES - 1, drawn together in a neutral color). */
export const FOLD = -1;

/** Lane colors, cycled: the first line of work (where HEAD is) gets pink. */
export const laneColors = (c) => [c.primary, c.secondary, c.tertiary, c.coral, c.success, c.done, c.champagne];
/** A lane's color by its number (FOLD: neutral). */
export const laneTint = (c, n) => { if (n === FOLD) return c.fg3; const p = laneColors(c); return p[n % p.length]; };

/**
 * Rows for commits in topological order (each { sha, parents }). A row says where its dot is
 * (`col`), which lanes pass straight through, which come in from above (merge into it) and which
 * go out below (its parents), and which lanes are open after it (for an opened commit's details).
 */
export function layoutGraph(items) {
  const lanes = []; // the commit each column waits for, or null
  const colors = []; // a color number per column
  let next = 0;
  const free = () => {
    let i = lanes.indexOf(null);
    if (i < 0) { i = lanes.length; lanes.push(null); colors.push(0); }
    return i;
  };
  const rows = [];
  for (const it of items) {
    const before = lanes.slice(), beforeColors = colors.slice();
    let col = lanes.indexOf(it.sha);
    const tip = col < 0; // nothing above waits for it: a branch starts here
    if (tip) { col = free(); colors[col] = next++; }
    const color = colors[col];
    // Other lanes waiting for this commit end here: they merge into its dot.
    const mergeIn = [];
    for (let j = 0; j < lanes.length; j++) if (j !== col && lanes[j] === it.sha) { mergeIn.push({ lane: j, color: colors[j] }); lanes[j] = null; }
    const forkOut = [];
    let down = false;
    const ps = it.parents ?? [];
    if (!ps.length) lanes[col] = null; // the first commit
    else {
      const k = lanes.indexOf(ps[0]);
      // Its parent's lane is already open further left: join it here. Further right: this lane
      // (the older line of work) carries on, and that one merges into it at the parent's row,
      // so a main line keeps its place and color through merges.
      if (k >= 0 && k < col) { forkOut.push({ lane: k, color }); lanes[col] = null; } // drawn in this branch's color
      else { lanes[col] = ps[0]; down = true; }
      for (const p of ps.slice(1)) { // a merge: the other parents' lanes
        let k2 = lanes.indexOf(p);
        if (k2 < 0) { k2 = free(); lanes[k2] = p; colors[k2] = next++; }
        forkOut.push({ lane: k2, color: colors[k2] });
      }
    }
    const through = [];
    for (let j = 0; j < before.length; j++) {
      if (j !== col && before[j] && before[j] !== it.sha && lanes[j] === before[j]) through.push({ lane: j, color: beforeColors[j] });
    }
    while (lanes.length && lanes[lanes.length - 1] === null) { lanes.pop(); colors.pop(); }
    const after = [];
    lanes.forEach((s, j) => { if (s) after.push({ lane: j, color: colors[j] }); });
    const width = Math.max(col + 1, before.length, lanes.length, ...mergeIn.map((m) => m.lane + 1), ...forkOut.map((f) => f.lane + 1));
    rows.push({ col, color, top: !tip, down, mergeIn, forkOut, through, after, width, merge: ps.length > 1, folded: false });
  }
  let widest = 1;
  for (const r of rows) if (r.width > widest) widest = r.width;
  return widest > MAX_LANES ? foldRows(rows) : rows;
}

/**
 * Too many lanes for the panel (every branch tip of a big repository is one): the first
 * MAX_LANES - 1 lanes stay as they are and every lane past them is drawn as one neutral column,
 * so a commit is never drawn on another line of work's lane, and nothing is built outside the
 * columns shown. Commits on folded lanes sit on that column (`folded`, a neutral dot).
 */
function foldRows(rows) {
  const F = MAX_LANES - 1;
  const fold = (list, skip) => {
    const out = [], seen = new Set();
    for (const p of list) {
      const lane = p.lane < F ? p.lane : F;
      if (lane === skip || seen.has(lane)) continue;
      seen.add(lane);
      out.push({ lane, color: lane === F ? FOLD : p.color });
    }
    return out;
  };
  return rows.map((r) => {
    const folded = r.col >= F, col = folded ? F : r.col;
    const out = {
      ...r, col, folded, color: folded ? FOLD : r.color, width: Math.min(r.width, MAX_LANES),
      mergeIn: fold(r.mergeIn, col), forkOut: fold(r.forkOut, col), through: fold(r.through, col), after: fold(r.after, null),
    };
    if (folded) {
      // Other folded lanes run through this column: they meet the dot from above and leave below.
      const inFold = (list) => list.some((p) => p.lane >= F);
      if (inFold(r.through) || inFold(r.mergeIn)) out.top = true;
      if (inFold(r.through) || inFold(r.forkOut)) out.down = true;
    }
    return out;
  });
}

export const graphWidth = (rows) => Math.min(MAX_LANES, Math.max(1, ...rows.map((r) => r.width))) * LANE_W + 4;

const x = (lane) => 2 + lane * LANE_W + LANE_W / 2;
const tint = laneTint;
/** A line's color: lanes at 75%, the folded column fainter. */
const lineColor = (c, n) => A(tint(c, n), n === FOLD ? 0.45 : 0.75);

const vline = (color, lane, top, h) => div().absolute().left(x(lane) - LINE / 2).top(top).w(LINE).h(h).bg(color);

/** An elbow from lane `from` at the top edge down to the dot's height, then across to `to`. */
function elbowIn(color, from, to, H) {
  const half = H / 2;
  if (from > to) return div().absolute().left(x(to)).top(0).w(x(from) - x(to) + LINE / 2).h(half + LINE / 2).border_r(LINE).border_b(LINE).border_color(color).rounded_br(R);
  return div().absolute().left(x(from) - LINE / 2).top(0).w(x(to) - x(from) + LINE / 2).h(half + LINE / 2).border_l(LINE).border_b(LINE).border_color(color).rounded_bl(R);
}
/** An elbow from the dot across to lane `to`, then down to the bottom edge. */
function elbowOut(color, from, to, H) {
  const half = H / 2;
  if (to > from) return div().absolute().left(x(from)).top(half - LINE / 2).w(x(to) - x(from) + LINE / 2).h(H - half + LINE / 2).border_t(LINE).border_r(LINE).border_color(color).rounded_tr(R);
  return div().absolute().left(x(to) - LINE / 2).top(half - LINE / 2).w(x(from) - x(to) + LINE / 2).h(H - half + LINE / 2).border_t(LINE).border_l(LINE).border_color(color).rounded_tl(R);
}

/**
 * One row's graph cell. `kind`: "pushed" (a filled dot), "local" (a hollow ring: not pushed),
 * "incoming" (an amber ring: on the remote, not pulled); `head`: the commit you're on (bigger).
 */
export function graphCell(c, row, width, { kind = "pushed", head = false } = {}) {
  const H = ROW_H, col = Math.min(row.col, MAX_LANES - 1);
  const color = tint(c, row.color), own = lineColor(c, row.color);
  const parts = [];
  // Rows are folded to the columns shown (layoutGraph), so every piece here is visible.
  for (const t of row.through) parts.push(vline(lineColor(c, t.color), t.lane, 0, H));
  for (const m of row.mergeIn) parts.push(elbowIn(lineColor(c, m.color), m.lane, col, H));
  for (const f of row.forkOut) parts.push(elbowOut(lineColor(c, f.color), col, f.lane, H));
  if (row.top) parts.push(vline(own, col, 0, H / 2));
  if (row.down) parts.push(vline(own, col, H / 2, H / 2));
  const size = head ? 10 : row.merge || row.folded ? 6 : 8;
  let dotEl = div().absolute().left(x(col) - size / 2).top(H / 2 - size / 2).size(size).rounded_full();
  if (kind === "local") dotEl = dotEl.bg(c.side).border(2).border_color(color);
  else if (kind === "incoming") dotEl = dotEl.bg(c.side).border(2).border_color(c.warning);
  else dotEl = dotEl.bg(color);
  if (head && kind === "pushed") dotEl = dotEl.border(2).border_color(c.fg); // you are here
  parts.push(dotEl);
  return div().relative().flex_none().w(width).h(H).overflow_hidden().children(parts);
}

/** The lanes still open below a row: drawn beside an opened commit's details so lines don't break. */
export function graphContinue(c, row, width) {
  return div().absolute().left(0).top(0).bottom(0).w(width).overflow_hidden()
    .children(row.after.filter((a) => a.lane < MAX_LANES).map((a) => div().absolute().left(x(a.lane) - LINE / 2).top(0).bottom(0).w(LINE).bg(lineColor(c, a.color))));
}
