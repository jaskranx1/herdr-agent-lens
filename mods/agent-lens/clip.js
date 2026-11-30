// Copying out of Agent Lens: clean copies of terminal text (⌘⇧C) and the bar that appears over a
// selection in the rich view (Copy · Quote). See RECIPE.md "Copy and paste".

import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { run, focused, notify, props, closeOverlay, setShared } from "herdr";
import { C, A, ic, glass } from "./kit.js";

// Claude Code's screen marks: the reply dot, the result elbow, the spinner stars, list bullets it
// draws itself. Replaced by spaces of the same width so the text keeps its column.
const MARK = /^(\s*)(⏺|●|⎿|✻|✶|✳|✢|✽|·)(\s+)/;
// A line made only of box-drawing characters (the prompt box's top and bottom, rules).
const RULE = /^[\s─━═┄┈╌╭╮╰╯┌┐└┘├┤┬┴┼]*$/;
const BOX = /[─━═╭╮╰╯┌┐└┘│┃]/;
// Lines that start something of their own and are never the tail of a wrapped line.
const STARTS = /^\s*([-*•+]\s|\d+[.)]\s|#{1,6}\s|\||>|```|\$\s)/;

/** Text copied from a terminal, as it was meant: no screen marks or box edges, no shared indent,
 *  paragraphs that the terminal's width broke joined again. Code fences and lists are kept. */
export function cleanTerminalText(raw) {
  let lines = String(raw ?? "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n").map((l) => l.replace(/\s+$/, ""));
  // Box edges: "│ text │" (the prompt box) and rules made of box characters.
  lines = lines.filter((l) => !(l.trim() && BOX.test(l) && RULE.test(l)));
  lines = lines.map((l) => l.replace(/^(\s*)[│┃] ?/, "$1").replace(/[│┃]\s*$/, "").replace(/\s+$/, ""));
  lines = lines.map((l) => l.replace(MARK, (_m, a, b, s) => a + " ".repeat(b.length + s.length)));
  // The indent every line shares (Claude Code indents its replies by two).
  const ind = (l) => l.match(/^ */)[0].length;
  const shared = Math.min(...lines.filter((l) => l.trim()).map(ind));
  if (Number.isFinite(shared) && shared > 0) lines = lines.map((l) => l.slice(Math.min(shared, ind(l))));
  // Join lines the terminal wrapped: the line runs (almost) to the widest line's end, the next
  // one carries on at the same indent and doesn't start a list item, heading, table or fence.
  const width = Math.max(0, ...lines.map((l) => l.length));
  const out = [];
  let fence = false;
  for (const l of lines) {
    if (/^\s*```/.test(l)) { fence = !fence; out.push(l); continue; }
    const prev = out.length ? out[out.length - 1] : null;
    const join = !fence && width >= 40 && prev != null && prev.trim() && l.trim()
      && prev.length >= width - 12 && ind(prev.replace(/^(\s*)([-*•+]|\d+[.)])\s/, (_m, a, b) => a + " ".repeat(b.length + 1))) === ind(l)
      && !STARTS.test(l) && !/\S {2,}\S/.test(prev.trim()) && !/^\s*```/.test(prev);
    if (join) out[out.length - 1] = prev + " " + l.trim();
    else out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
}

/** ⌘⇧C: the focused terminal's selection, cleaned; else the rich view's selection. */
export function copyClean(cx) {
  const f = focused();
  if (f?.selection) {
    // Herdr copies a mouse selection when it's let go; this copies a keyboard one too. Read the
    // clipboard once that has landed.
    run("terminal.copy");
    cx.timer.after(80, (cx) => {
      const text = cx.read_from_clipboard();
      if (!text) return notify({ title: "Nothing copied", body: "The selection had no text.", level: "info", timeout: 3000 });
      const clean = cleanTerminalText(text);
      cx.write_to_clipboard(clean);
      const n = clean.split("\n").length;
      notify({ title: "Copied clean text", body: `${n} line${n === 1 ? "" : "s"}, without the terminal's marks and line breaks. ⌘C copies exactly what's on screen.`, level: "info", timeout: 3000 });
    });
    return;
  }
  const sel = richSelection();
  if (sel) { cx.write_to_clipboard(sel.text); notify({ title: "Copied", body: "The selected text.", level: "info", timeout: 2500 }); return; }
  notify({ title: "Select some text first", body: "Drag over text in the terminal, then press ⌘⇧C for a clean copy.", level: "info", timeout: 3500 });
}

// The rich view's last settled selection (module state: every copy of the mod shares it).
let SEL = null; // { text, markdown, id, at }
export const richSelection = () => (SEL && Date.now() - SEL.at < 10 * 60000 ? SEL : null);
export function setRichSelection(s) { SEL = s ? { ...s, at: Date.now() } : null; }

/** The bar over a selection in the rich view: Copy, and Quote (into the message box as "> …").
 *  It opens as a popup and so takes the keyboard: ⌘C copies from here too, Esc closes it. */
export class SelBar {
  init(_props, cx) {
    this.focus = cx.focus_handle();
    cx.timer.after(16, () => { try { this.focus.focus(); } catch {} });
  }
  render(_cx) {
    const p = props() ?? {};
    return selectionBar().track_focus(this.focus).on_key_down((e, cx) => {
      if (e.keystroke === "cmd-c") { cx.write_to_clipboard(p.selbar?.text ?? ""); closeOverlay(p.overlay); cx.stop_propagation(); }
      else if (e.keystroke === "escape") { closeOverlay(p.overlay); cx.stop_propagation(); }
    });
  }
}

export function selectionBar() {
  const c = C();
  const p = props() ?? {};
  const text = p.selbar?.text ?? "";
  const close = () => { if (p.overlay) closeOverlay(p.overlay); };
  const action = (id, icon, label, tip, fn) => h_flex().id(id).h(28).px(10).gap(6).items_center().rounded(8).cursor_pointer()
    .text_size(13).font_weight(500).text_color(c.fg2).hover((s) => s.bg(c.w(0.06)).text_color(c.fg)).active((s) => s.bg(c.w(0.1)))
    .tooltip(tip).on_click((_e, cx) => fn(cx))
    .child(ic(icon, 14, c.fg3)).child(label);
  return glass(c, h_flex().size_full().p(4).gap(2).items_center(), { radius: 12, shadow: false })
    .child(action("lens-sel-copy", "copy", "Copy", "Copy the selected text (⌘C)", (cx) => { cx.write_to_clipboard(text); close(); }))
    .child(div().w(1).h(16).flex_none().bg(c.w(0.08)))
    .child(action("lens-sel-quote", "text-quote", "Quote", "Quote it in your message to the agent", () => {
      const quote = text.trim().split("\n").map((l) => `> ${l}`.trimEnd()).join("\n");
      setShared("lens.composerFill", { text: `${quote}\n\n`, at: Date.now(), prepend: true });
      close();
    }));
}

/** Copy buttons' "Copied" check: which one was pressed last, and when. */
let COPIED = { id: null, at: 0 };
export const wasCopied = (id) => COPIED.id === id && Date.now() - COPIED.at < 2000;
export function copyText(cx, id, text) {
  cx.write_to_clipboard(text ?? "");
  COPIED = { id, at: Date.now() };
  cx.notify();
  // Back to the copy icon after a moment (one redraw, only if it's still this one).
  cx.timer.after(2100, (cx) => { if (COPIED.id === id) cx.notify(); });
}

export const quiet = (c) => A(c.fg3, 0.7);
