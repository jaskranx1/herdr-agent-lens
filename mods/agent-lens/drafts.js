// The composer's drafts: per agent, the text typed and the files attached, not sent yet.
// Herdr gives every view its own localStorage, and an agent window's views are new each time it
// opens (a new store file each time), so a draft kept there was gone when the window opened
// again. They live in `shared("lens.drafts")` instead (persisted, every view reads it) and, between
// writes, in module scope: a write makes every mod redraw, so it waits for a pause in the typing
// (live.js init's timer) or the view closing.

import { shared, setShared } from "herdr";

const KEY = "lens.drafts";
let MEM = null;   // { drafts: address -> text, attach: address -> files, at }: the newest seen here
let WRITTEN = 0;  // the `at` last written to shared

const clean = (v) => ({
  drafts: v?.drafts && typeof v.drafts === "object" ? { ...v.drafts } : {},
  attach: v?.attach && typeof v.attach === "object" ? { ...v.attach } : {},
  at: Number(v?.at) || 0,
});

/** Every kept draft: whichever of this module's copy and the shared one was written last.
 *  `legacy` (the view's old localStorage copy) only when neither has any. */
export function loadDrafts(legacy = null) {
  let s = null;
  try { s = shared(KEY); } catch {}
  const kept = s && typeof s === "object" ? clean(s) : null;
  const best = MEM && (!kept || MEM.at >= kept.at) ? MEM : kept;
  return clean(best ?? legacy ?? {});
}

/** One agent's kept draft: { text, attach }. */
export function keptDraft(address) {
  const k = loadDrafts();
  return { text: k.drafts[address] ?? "", attach: k.attach[address] ?? null };
}

/** Keeps one agent's draft over the newest kept ones (the others stay as they are). Returns the
 *  kept drafts' new `at`, or nothing when nothing changed. */
export function putDraft(address, text, attach) {
  if (!address) return 0;
  const cur = loadDrafts();
  const same = (cur.drafts[address] ?? "") === (text ?? "") && JSON.stringify(cur.attach[address] ?? null) === JSON.stringify(attach?.length ? attach : null);
  if (same) return 0;
  if (text) cur.drafts[address] = text; else delete cur.drafts[address];
  if (attach?.length) cur.attach[address] = attach; else delete cur.attach[address];
  cur.at = Math.max(Date.now(), (MEM?.at ?? 0) + 1);
  MEM = cur;
  return cur.at;
}

/** Writes the newest drafts to shared, if this module holds newer ones than it last wrote.
 *  `idle`: only once they're that many ms old (typing has paused). */
export function flushDrafts(idle = 0) {
  if (!MEM || MEM.at <= WRITTEN || Date.now() - MEM.at < idle) return;
  WRITTEN = MEM.at;
  try { setShared(KEY, { drafts: MEM.drafts, attach: MEM.attach, at: MEM.at }); } catch {}
}
