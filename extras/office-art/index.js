#!/usr/bin/env node
// Agent Lens pixel office: every sprite is drawn here in code (original art, no asset packs), with
// the codixel core (extras/codixel/pixel.js, MIT). Run it to rebuild mods/agent-lens/office/*.png:
//
//     node extras/office-art              # writes the sprites
//     node extras/office-art preview.png  # also writes a picture of an office to look at
//
// The look: one open office at night, warm lamps and cool screens. A dark plank floor runs under
// everything, below a paneled back wall with tall windows on the city. Each project is a team of
// desks on that floor: honey wood desks with a brass lamp, a monitor (its back to us: the app puts
// the agent's logo on its plate) and a few things of the person's; a dark office chair trimmed in
// the project's color. Props fill the gaps: bookshelves, plants, a server rack, a whiteboard, a
// floor lamp, a water cooler, a coffee station, a meeting table and a sofa corner; a fridge, a
// printer, a filing cabinet, a waste bin, a coat rack and a snake plant. Four kinds of wall: a
// print, a clock (its face only: the app draws the hands at the real time), a team screen, a cork
// board; blinds half down some windows.
//
// What moves is drawn here as separate see-through layers the app fades or floats natively (never
// in Lite mode): steam over hot drinks (two shapes faded into each other), the server rack's
// lights, city windows going dark, the team screen's newest point, a "…" bubble's dots, a screen's
// light on a working face.
//
// How it's drawn (codixel's rules): one light for the whole room, from the top left; every
// material has its own hue-shifted ramp (darks lean cool, lights warm; muted, like real things);
// round things are shaded as round, flat things take their tones from their own structure (plank
// seams, panels, spines, a rug's pattern); dither only in a thin strip where two bands meet, none
// on wide flat areas; outlines take each part's own dark, lighter on the side toward the light;
// soft things (shadows, lamp light, a screen's glow) are see-through.
//
// Each art pixel is written as a 4 x 4 block and shown at 2 logical pixels: sharp on a 2x screen
// (1:1) and on a 1x one (exactly half). A workstation is 64 x 56 art pixels. Layers, back to front:
// floor and wall, chair, developer, desk, bubble. Needs Node 18+, nothing else.
const fs = require("fs");
const path = require("path");
const { P, Art, big } = require("./lib.js");
const { LOOKS, FACES, developer, seated, portrait, refined } = require("./people.js");
const { chair, desk, CHAIR_COLORS, WS_W, WS_H } = require("./workstation.js");
const { makeFloor } = require("./floor.js");
const { wall, wallLights, dashLive } = require("./wall.js");
const { bigPlant } = require("./plant.js");
const { sofa } = require("./sofa.js");
const { bookshelf, rack, whiteboard, floorLamp, cooler, coffee, meeting, bubble, zzz } = require("./props.js");
const { printer, cabinet, coatRack, fridge, snakePlant, bin, steam, rackLeds, screenLight } = require("./details.js");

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
    shelf: bookshelf(), rack: rack(leds), whiteboard: whiteboard(), plant: bigPlant(), lamp: floorLamp(),
    cooler: cooler(), coffee: coffee(), meeting: meeting(), sofa: sofa(), floor: makeFloor().b,
    printer: printer(), cabinet: cabinet(), coatrack: coatRack(), fridge: fridge(), snake: snakePlant(), bin: bin(),
  });
  for (let v = 0; v < 4; v++) { made[`wall-${v}`] = wall(v); made[`wall-${v}-lights`] = wallLights(v); }
  // The layers the app animates (see the top of this file).
  made["wall-2-live"] = dashLive();
  made["rack-leds-0"] = rackLeds(leds, 0); made["rack-leds-1"] = rackLeds(leds, 1);
  made["steam-0"] = steam(0); made["steam-1"] = steam(1);
  for (const n of [2, 3]) made[`think-dot-${n}`] = thinkDot(n);
  LOOKS.forEach((look, i) => { for (const face of ["thinking", "tired"]) made[`glow-${i}-${face}`] = screenLight(seated(developer(look, face, pal)).toBuf(P)); });
  return { made, portraits };
}

// The dot a "…" bubble adds at step n: only the pixels that differ from step n - 1.
function thinkDot(n) {
  const a = bubble("think", n), b = bubble("think", n - 1), o = new Art(a.w, a.h);
  for (let i = 0; i < a.px.length; i++) if (a.px[i] !== b.px[i]) o.px[i] = a.px[i];
  return o;
}

// Which wall goes where along the top (the app does the same): one clock, second from the left.
const wallAt = (i) => (i === 1 ? 1 : [0, 2, 3][(i === 0 ? 0 : i - 1) % 3]);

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

// An office as the app lays it out (1 px per art pixel, then scaled up): the wall, the floor, two
// teams with every face, free desks and props.
function preview(made, file) {
  const WALL_H = made["wall-0"].h, cellW = 74, cellH = 82, gap = 5;
  const w = 4 * cellW * 2 + 3 * gap * 2 + 40, h = WALL_H + 2 * (cellH + gap) + 20;
  const sheet = new Art(w, h + 70), fl = made.floor;
  sheet.R(0, 0, w - 1, h + 69, [20, 19, 15]);
  const floorAt = (y0, y1) => { for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) sheet.px[y * w + x] = fl.px[((y - y0) % fl.h) * fl.w + (x % fl.w)]; };
  floorAt(WALL_H, h);
  for (let tx = 0, i = 0; tx < w; tx += made["wall-0"].w, i++) sheet.paste(made[`wall-${wallAt(i)}`], tx, 0);
  const chairs = Object.keys(CHAIR_COLORS), faces = ["thinking", "happy", "angry", "tired", "sleeping", "neutral"];
  let k = 0;
  for (let team = 0; team < 2; team++) {
    const ox = 12 + team * (4 * cellW + 3 * gap + 16);
    for (let r = 0; r < 2; r++) for (let col = 0; col < 4; col++) {
      const x = ox + col * (cellW + gap), y = WALL_H + 8 + r * (cellH + gap);
      if (r === 1 && col === 3) { const im = made[team === 0 ? "shelf" : "plant"]; sheet.paste(im, x + ((WS_W - im.w) >> 1), y + WS_H - im.h); continue; }
      if (r === 1 && col === 2) { for (const l of [`chair-${chairs[team + 2]}`, `desk-${(col + team) % 4}-off`]) sheet.paste(made[l], x, y); continue; }
      for (const l of [`chair-${chairs[team]}`, `dev-${k % LOOKS.length}-${faces[k % faces.length]}`, `desk-${(col + r + team) % 4}`]) sheet.paste(made[l], x, y);
      k++;
    }
  }
  floorAt(h + 4, h + 68);
  let x = 4;
  for (const name of ["rack", "whiteboard", "lamp", "fridge", "coffee", "cooler", "cabinet", "printer", "bin", "coatrack", "snake", "sofa"]) { const im = made[name]; sheet.paste(im, x, h + 4 + 62 - im.h); x += im.w + 6; }
  P.save(big(sheet, 3), file);
  console.log(`preview: ${file}`);
}

if (require.main === module) main();
module.exports = { build, preview, wallAt, OUT };
