#!/usr/bin/env node
// Agent Lens pixel office: every sprite is drawn here in code (original art, no asset packs), with
// the codixel core (extras/codixel/pixel.js, MIT). Run it to rebuild mods/agent-lens/office/*.png:
//
//     node extras/office-art              # writes the sprites
//     node extras/office-art preview.png  # also writes a picture of the props to look at
//
// The look (round 4): a small tech office at night in deep purple, charcoal, brown wood and warm
// amber light. A red-brown plank floor runs under everything, below a plum charcoal back wall
// with tall windows on a violet night city, black pendant lamps throwing warm light down the
// wall, a clock, prints, a pegboard, a glass door. Each project is a team of desks on that floor:
// honey wood desks with a brass lamp, a monitor (its back to us: the app puts the agent's logo on
// its plate) and a few things of the person's; a dark office chair trimmed in the project's
// color. The rest of the floor is the office's other areas (palette.js, lounge.js, kitchen.js,
// meeting.js, library.js, corner.js): boards on wheels (a workflow, sticky-note tasks, the sprint
// plan), a kitchen counter with an espresso machine, a fridge and a water dispenser; a purple
// sofa on a rug, a beanbag, floor lamps, tall plants; a meeting table with six chairs and a
// screen; tall bookcases, a letter board, a cat asleep in its bed; a copier, a filing cabinet,
// a lava lamp.
//
// What moves is drawn here as separate layers the app steps through like a flip-book (never in
// Lite mode): steam over hot drinks, the server rack's lights, city windows going
// dark, a "…" bubble's dots, a screen's light on a working face, the cat breathing and
// the lava lamp's blobs (cat-breath and lava-flow: only the pixels that change).
//
// How it's drawn (codixel's rules): one light for the whole room, from the top left; every
// material has its own hue-shifted ramp (darks lean cool, lights warm; muted, like real things);
// round things are shaded as round, flat things take their tones from their own structure (plank
// seams, panels, spines, a rug's pattern); dither only in a thin strip where two bands meet, none
// on wide flat areas; outlines take each part's own dark, lighter on the side toward the light;
// soft things (shadows, lamp light, a screen's glow) are see-through. Signs are lettered in the
// codixel 3 x 5 capitals and a 5 x 7 face for the finer grid (text.js).
//
// Round 5, finer pixels: the layout is in art units (a workstation is 64 x 56 units, the wall
// 240 x 56) and every unit is drawn as 2 x 2 fine pixels (lib.js Fine), so each sprite has twice
// the detail each way at the same size: edges, outlines and lines one fine pixel thin, small
// things (eyes, lights, writing, grain) drawn on the fine grid. A fine pixel is written as a
// 2 x 2 block and shown at 1 logical pixel (a unit at 2): sharp on a 2x screen (1:1) and on a 1x
// one (exactly half). Layers, back to front: floor and wall, chair, developer, desk, bubble.
//
// Round 6, night light (light.js): the app shades the whole floor plum and lays see-through
// light on it under the furniture: a warm pool under each pendant lamp and cool moonlight from
// each window (floor-light-<v>, one per wall tile), a desk lamp's halo and spill (desk-light),
// a floor lamp's halo, cone and pool (lamp-light), the lava lamp's violet (lava-light), the
// kitchen's fridge light (counter-light). The furniture's darks lean plum (grade): more on a
// free desk (its lamp off), less on a lit one; people and lights keep their colors.
// Needs Node 18+.
const fs = require("fs");
const path = require("path");
const { P, Art, big } = require("./lib.js");
const { LOOKS, FACES, developerFine, seatedFine, portraitFine, refined } = require("./people.js");
const { chair, desk, CHAIR_COLORS } = require("./workstation.js");
const { makeFloor } = require("./floor.js");
const { wall, wallLights } = require("./wall.js");
const { rack, bubble, zzz } = require("./props.js");
const { coatRack, snakePlant, bin, steam, rackLeds, screenLight } = require("./details.js");
const LT = require("./light.js");
const L = require("./lounge.js"), K = require("./kitchen.js"), M = require("./meeting.js"), B = require("./library.js"), C = require("./corner.js");

const S = 4; // device pixels per art unit (the office shows one at 2 logical px): 2 per fine pixel
const fine = (b) => { b.K = 2; return b; };
const OUT = path.normalize(path.join(__dirname, "..", "..", "mods", "agent-lens", "office"));

function build() {
  const pal = refined(), made = {}, portraits = {};
  LOOKS.forEach((look, i) => FACES.forEach((face) => {
    made[`dev-${i}-${face}`] = fine(seatedFine(developerFine(look, face, pal)));
    portraits[`portrait-${i}-${face}`] = fine(portraitFine(look, face, pal));
  }));
  for (const [name, color] of Object.entries(CHAIR_COLORS)) made[`chair-${name}`] = chair(color);
  for (let v = 0; v < 4; v++) { made[`desk-${v}`] = desk(v); made[`desk-${v}-off`] = desk(v, false); }
  for (const n of [1, 2, 3]) made[`bubble-think-${n}`] = bubble("think", n);
  for (const kind of ["alert", "error", "done", "tired"]) made[`bubble-${kind}`] = bubble(kind);
  made.zzz = zzz();
  const leds = [];
  Object.assign(made, {
    floor: makeFloor().b, rack: rack(leds), coatrack: coatRack(), snake: snakePlant(), bin: bin(),
    "shelf-wide": L.shelfWide(), "plant-mid": L.plantMid(), "plant-tall": L.plantTall(), "sofa-set": L.sofaSet(), beanbag: L.beanbag(), "lamp-tall": L.tallLamp(),
    cooler: K.cooler(), counter: K.counter(), fridge: K.fridge(),
    "board-flow": M.flowBoard(), "board-task": M.taskBoard(), "board-sprint": M.sprintBoard(), "meeting-set": M.meetingSet(),
    "shelf-tall-0": B.shelfTall(31), "shelf-tall-1": B.shelfTall(57), easel: B.easelSign(), cat: B.catBed(0), "cat-breath": changed(B.catBed(1), B.catBed(0)),
    copier: C.copier(), files: C.files(), lava: C.lava(0), "lava-flow": changed(C.lava(1), C.lava(0)),
  });
  for (let v = 0; v < 5; v++) { made[`wall-${v}`] = wall(v); made[`wall-${v}-lights`] = wallLights(v); }
  // The layers the app animates (see the top of this file).
  made["rack-leds-0"] = rackLeds(leds, 0); made["rack-leds-1"] = rackLeds(leds, 1);
  made["steam-0"] = steam(0); made["steam-1"] = steam(1);
  for (const n of [2, 3]) made[`think-dot-${n}`] = thinkDot(n);
  LOOKS.forEach((look, i) => { for (const face of ["thinking", "tired"]) made[`glow-${i}-${face}`] = screenLight(made[`dev-${i}-${face}`]); });
  // Night (light.js): the furniture's darks lean plum, a layer the same as what it lies on.
  for (const [name, b] of Object.entries(made)) { const k = gradeOf(name); if (k) made[name] = LT.grade(b, k); }
  for (let v = 0; v < 5; v++) made[`floor-light-${v}`] = LT.floorLight(v);
  Object.assign(made, { "desk-light": LT.deskPool(), "counter-light": LT.counterPool(), "lamp-light": LT.lampPool(), "lava-light": LT.lavaPool() });
  return { made, portraits };
}

// How far a sprite's darks lean plum at night (0: not at all): chairs a little, a lit desk less
// than one with its lamp off, everything else standing on the floor more. People, the wall, the
// floor, bubbles, steam and lights keep their colors.
function gradeOf(name) {
  if (/^(dev|portrait|glow|bubble|think|zzz|steam|wall|floor)/.test(name)) return 0;
  if (name.startsWith("chair-")) return 0.18;
  if (name.startsWith("desk-")) return name.endsWith("-off") ? 0.3 : 0.14;
  return 0.24;
}

// A layer of only the pixels where `a` differs from `b` (a covers b wherever b shows): shown over
// b, it makes a.
function changed(a, b) {
  const o = new Art(a.w, a.h);
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) o.px[i] = a.px[i];
  o.K = a.K;
  return o;
}
// The dot a "…" bubble adds at step n.
const thinkDot = (n) => changed(bubble("think", n), bubble("think", n - 1));

// Which wall goes where along the top (the app does the same): a print, the clock, the door, the
// pegboard, then print, poster, pegboard again.
const wallAt = (i) => (i < 4 ? [0, 1, 4, 3][i] : [0, 2, 3][(i - 4) % 3]);

function main() {
  const { made, portraits } = build();
  const all = { ...made, ...portraits };
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of fs.readdirSync(OUT))
    if (name.endsWith(".png") && !(name.slice(0, -4) in all)) fs.unlinkSync(path.join(OUT, name));
  for (const [name, b] of Object.entries(all)) P.save(big(b, S / (b.K || 1)), path.join(OUT, `${name}.png`));
  console.log(`wrote ${Object.keys(all).length} sprites to ${OUT}`);
  if (process.argv[2]) preview(made, process.argv[2]);
}

// A strip to look at: the wall, then every prop standing on the floor (1 px per fine pixel, 2 per
// unit). The office as the app lays it out is best seen in the app itself.
function preview(made, file) {
  const names = ["shelf-wide", "plant-mid", "plant-tall", "sofa-set", "beanbag", "lamp-tall", "board-flow", "board-task", "cooler", "counter", "fridge", "bin",
    "board-sprint", "meeting-set", "shelf-tall-0", "easel", "cat", "copier", "files", "lava", "rack", "coatrack", "snake"];
  const w = 960, rowsH = 100, fl = made.floor;
  const rows = [[]]; let x = 0;
  for (const n of names) { const im = made[n], iw = im.w / (im.K || 1); if (x + iw > w - 8) { rows.push([]); x = 0; } rows.at(-1).push([n, x + 4]); x += iw + 8; }
  const h = 56 + rows.length * rowsH, F = 2, sheet = new Art(w * F, h * F);
  for (let y = 0; y < h * F; y++) for (let xx = 0; xx < w * F; xx++) sheet.px[y * w * F + xx] = fl.px[(y % fl.h) * fl.w + (xx % fl.w)];
  sheet.R(0, 56 * F, w * F - 1, h * F - 1, LT.NIGHT.color, LT.NIGHT.alpha);
  for (let tx = 0, i = 0; tx < w; tx += 240, i++) { sheet.paste(made[`wall-${wallAt(i)}`], tx * F, 0); sheet.paste(made[`floor-light-${wallAt(i)}`], tx * F, 56 * F); }
  const LIGHTS = { "lamp-tall": ["lamp-light", -24, -4], lava: ["lava-light", -16, -4], counter: ["counter-light", -8, 70] };
  const at = (k, im) => (56 + (k + 1) * rowsH - 6) * F - im.h;
  rows.forEach((r, k) => { for (const [n, px] of r) if (LIGHTS[n]) { const [l, dx, dy] = LIGHTS[n]; sheet.paste(made[l], (px + dx) * F, at(k, made[n]) + dy * F); } });
  rows.forEach((r, k) => { for (const [n, px] of r) { const im = made[n]; sheet.paste(im, px * F, at(k, im)); } });
  P.save(sheet, file);
  console.log(`preview: ${file}`);
}

if (require.main === module) main();
module.exports = { build, preview, wallAt, OUT };
