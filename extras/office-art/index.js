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
// codixel 3 x 5 capitals (text.js).
//
// Each art pixel is written as a 4 x 4 block and shown at 2 logical pixels: sharp on a 2x screen
// (1:1) and on a 1x one (exactly half). A workstation is 64 x 56 art pixels; the wall 240 x 56.
// Layers, back to front: floor and wall, chair, developer, desk, bubble. Needs Node 18+.
const fs = require("fs");
const path = require("path");
const { P, Art, big } = require("./lib.js");
const { LOOKS, FACES, developer, seated, portrait, refined } = require("./people.js");
const { chair, desk, CHAIR_COLORS } = require("./workstation.js");
const { makeFloor } = require("./floor.js");
const { wall, wallLights } = require("./wall.js");
const { rack, bubble, zzz } = require("./props.js");
const { coatRack, snakePlant, bin, steam, rackLeds, screenLight } = require("./details.js");
const L = require("./lounge.js"), K = require("./kitchen.js"), M = require("./meeting.js"), B = require("./library.js"), C = require("./corner.js");

const S = 4; // device pixels per art pixel (the office shows one at 2 logical px)
const OUT = path.normalize(path.join(__dirname, "..", "..", "mods", "agent-lens", "office"));

function build() {
  const pal = refined(), made = {}, portraits = {};
  LOOKS.forEach((look, i) => FACES.forEach((face) => {
    made[`dev-${i}-${face}`] = seated(developer(look, face, pal)).toBuf(P);
    portraits[`portrait-${i}-${face}`] = portrait(look, face, pal).toBuf(P);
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
  LOOKS.forEach((look, i) => { for (const face of ["thinking", "tired"]) made[`glow-${i}-${face}`] = screenLight(seated(developer(look, face, pal)).toBuf(P)); });
  return { made, portraits };
}

// A layer of only the pixels where `a` differs from `b` (a covers b wherever b shows): shown over
// b, it makes a.
function changed(a, b) {
  const o = new Art(a.w, a.h);
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) o.px[i] = a.px[i];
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
  for (const [name, b] of Object.entries(all)) P.save(big(b, S), path.join(OUT, `${name}.png`));
  console.log(`wrote ${Object.keys(all).length} sprites to ${OUT}`);
  if (process.argv[2]) preview(made, process.argv[2]);
}

// A strip to look at: the wall, then every prop standing on the floor (1 px per art pixel, then
// scaled up). The office as the app lays it out is best seen in the app itself.
function preview(made, file) {
  const names = ["shelf-wide", "plant-mid", "plant-tall", "sofa-set", "beanbag", "lamp-tall", "board-flow", "board-task", "cooler", "counter", "fridge", "bin",
    "board-sprint", "meeting-set", "shelf-tall-0", "easel", "cat", "copier", "files", "lava", "rack", "coatrack", "snake"];
  const w = 960, rowsH = 100, fl = made.floor;
  const rows = [[]]; let x = 0;
  for (const n of names) { const im = made[n]; if (x + im.w > w - 8) { rows.push([]); x = 0; } rows.at(-1).push([n, x + 4]); x += im.w + 8; }
  const h = 56 + rows.length * rowsH, sheet = new Art(w, h);
  for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) sheet.px[y * w + xx] = fl.px[(y % fl.h) * fl.w + (xx % fl.w)];
  for (let tx = 0, i = 0; tx < w; tx += 240, i++) sheet.paste(made[`wall-${wallAt(i)}`], tx, 0);
  rows.forEach((r, k) => { for (const [n, px] of r) { const im = made[n]; sheet.paste(im, px, 56 + (k + 1) * rowsH - 6 - im.h); } });
  P.save(big(sheet, 2), file);
  console.log(`preview: ${file}`);
}

if (require.main === module) main();
module.exports = { build, preview, wallAt, OUT };
