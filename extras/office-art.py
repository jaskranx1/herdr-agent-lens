#!/usr/bin/env python3
"""Agent Lens pixel office: every sprite is drawn here, pixel by pixel (original art, no asset
packs). Run it to rebuild mods/agent-lens/office/*.png:

    python3 extras/office-art.py              # writes the sprites
    python3 extras/office-art.py preview.png  # also writes a picture of an office to look at

The look: one open office at night, warm lamps and cool screens. A dark plank floor runs under
everything, below a paneled back wall with tall windows on the city. Each project is a team of
desks on that floor: honey wood desks with a lamp, a monitor (its back to us: the app puts the
agent's logo on it) and a few things of the person's; a dark office chair trimmed in the
project's color. Props fill the gaps: bookshelves, plants, a server rack, a whiteboard, a floor
lamp, a water cooler, a coffee station, a meeting table and a sofa corner.

Each art pixel is written as a 4 x 4 block and shown at 2 logical pixels: sharp on a 2x screen
(1:1) and on a 1x one (exactly half). A workstation is 64 x 56 art pixels. Layers, back to
front: floor and wall, chair, developer, desk, bubble. Needs Pillow.
"""
import math
import os
import random
import sys

from PIL import Image

S = 4  # device pixels per art pixel (the office shows one at 2 logical px)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "mods", "agent-lens", "office"))


def rgba(h, a=255):
    if isinstance(h, tuple):
        return h if len(h) == 4 else tuple(h) + (a,)
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix(a, b, t):
    """a blended toward b by t (0..1), both '#rrggbb'."""
    ca, cb = rgba(a), rgba(b)
    return "#%02x%02x%02x" % tuple(round(ca[i] * (1 - t) + cb[i] * t) for i in range(3))


def lit(h, t):    # toward warm lamplight
    return mix(h, "#fff0cc", t)


def shade(h, t):  # toward a cool, deep shadow (shadows keep some color)
    return mix(h, "#140f1c", t)


INK = "#0f0c0b"
BG = "#14130f"  # the theme's canvas


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = {}

    def set(self, x, y, c):
        if c is None or not (0 <= x < self.w and 0 <= y < self.h):
            return
        c = rgba(c)
        if c[3] < 255 and (x, y) in self.px:  # see-through paint: blend onto what's there
            b, a = self.px[(x, y)], c[3] / 255
            self.px[(x, y)] = tuple(round(b[i] * (1 - a) + c[i] * a) for i in range(3)) + (max(b[3], c[3]),)
        else:
            self.px[(x, y)] = c

    def get(self, x, y):
        return self.px.get((x, y))

    def rect(self, x0, y0, x1, y1, c):  # inclusive
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def row(self, y, x0, x1, c):
        self.rect(x0, y, x1, y, c)

    def col(self, x, y0, y1, c):
        self.rect(x, y0, x, y1, c)

    def dots(self, pts, c):
        for x, y in pts:
            self.set(x, y, c)

    def rows(self, spec, c, dy=0, dx=0):
        """spec: [(y, x0, x1), ...]"""
        for y, x0, x1 in spec:
            self.row(y + dy, x0 + dx, x1 + dx, c)

    def line(self, x0, y0, x1, y1, c):
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        err = dx + dy
        while True:
            self.set(x0, y0, c)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy
                x0 += sx
            if e2 <= dx:
                err += dx
                y0 += sy

    def ellipse(self, cx, cy, rx, ry, c):
        for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
            for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
                if ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1:
                    self.set(x, y, c)

    def paste(self, other, ox=0, oy=0):
        for (x, y), c in other.px.items():
            self.set(x + ox, y + oy, c)

    def outline(self, ink=INK, tint=0.0, only=None):
        """Ink on every empty pixel touching a drawn one (4 neighbours). `tint`: how much of the
        neighbour's own color the ink keeps (a selective outline: softer than black)."""
        add = {}
        for y in range(self.h):
            for x in range(self.w):
                if (x, y) in self.px:
                    continue
                nb = [self.px[(x + dx, y + dy)] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                      if (x + dx, y + dy) in self.px and self.px[(x + dx, y + dy)][3] == 255]
                if not nb or (only and not only(x, y)):
                    continue
                if tint:
                    n = nb[0]
                    add[(x, y)] = rgba(mix("#%02x%02x%02x" % n[:3], ink, 1 - tint))
                else:
                    add[(x, y)] = rgba(ink)
        self.px.update(add)

    def image(self, scale=S):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.px.items():
            im.putpixel((x, y), c)
        return im.resize((self.w * scale, self.h * scale), Image.NEAREST)

    def crop(self, x0, y0, w, h):
        out = Canvas(w, h)
        out.px = {(x - x0, y - y0): c for (x, y), c in self.px.items() if x0 <= x < x0 + w and y0 <= y < y0 + h}
        return out


def light(c, cx, cy, rx, ry, color, peak, only_drawn=False):
    """A pool of light in three steps (pixel art, not a smooth blur). See-through: it brightens
    what's under it, on the canvas or (where the canvas is empty) on the floor in the app."""
    col = rgba(color)[:3]
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if d > 1 or (only_drawn and (x, y) not in c.px):
                continue
            a = peak if d < 0.3 else peak * 2 // 3 if d < 0.62 else peak // 3
            c.set(x, y, col + (a,))


def floor_shadow(c, x0, x1, y, a=120, soft=True):
    """A shadow on the floor under something (drawn last: it isn't outlined)."""
    for x in range(x0, x1 + 1):
        if (x, y) not in c.px:
            edge = soft and (x - x0 < 2 or x1 - x < 2)
            c.px[(x, y)] = (8, 4, 2, a // 2 if edge else a)


# ── People ──────────────────────────────────────────────────────────────────────────────────

SKIN = {  # base, shade, deep, highlight
    "s1": ("#f1c6a3", "#d9a47f", "#ab7652", "#f9dcc2"),
    "s2": ("#d99f74", "#bc8058", "#8c5739", "#e9b991"),
    "s3": ("#ad6f46", "#8e5535", "#663a20", "#c3875c"),
    "s4": ("#83512f", "#683e23", "#482914", "#9c6741"),
}
HAIR = {  # base, highlight, low
    "black": ("#26201c", "#40362e", "#141110"),
    "brown": ("#6d4325", "#8f5a33", "#4b2d17"),
    "auburn": ("#8c3b22", "#ae522f", "#632815"),
    "blond": ("#cfa857", "#e8c97c", "#a2803b"),
    "gray": ("#9c988f", "#c0bcb3", "#78746c"),
    "violet": ("#6f5fa8", "#9282c8", "#4f4386"),
}
SHIRT = {  # base, highlight, shade
    "teal": ("#4e8f94", "#68a9ad", "#386c71"),
    "amber": ("#c49233", "#dbab4e", "#9a7127"),
    "violet": ("#7a6cae", "#9587c5", "#5c508c"),
    "coral": ("#c66a47", "#da8461", "#9f5137"),
    "green": ("#3f9862", "#57b17a", "#2e754a"),
    "blue": ("#5a7ebe", "#7597d1", "#43629a"),
    "char": ("#57534c", "#6d685f", "#423f39"),
}
# Eight people (store.js keeps each agent's look). Names are picked at random in the app and
# never imply a look.
LOOKS = [
    dict(skin="s2", hair="long", hc="black", shirt="teal", top="tee"),
    dict(skin="s1", hair="short", hc="brown", shirt="coral", top="shirt", glasses="#3a2a22"),
    dict(skin="s3", hair="curly", hc="black", shirt="violet", top="hoodie"),
    dict(skin="s4", hair="buzz", hc="black", shirt="green", top="tee", beard=True, phones=True),
    dict(skin="s1", hair="bun", hc="blond", shirt="blue", top="sweater"),
    dict(skin="s3", hair="short", hc="gray", shirt="char", top="shirt", glasses="#c9c2b0"),
    dict(skin="s2", hair="pony", hc="auburn", shirt="amber", top="hoodie"),
    dict(skin="s4", hair="bob", hc="violet", shirt="teal", top="tee"),
]
FACES = ["neutral", "thinking", "happy", "angry", "tired", "sleeping"]

DEV_W, DEV_H = 44, 40
# The face's skin, forehead to chin (y, x0, x1). Centre x = 21.5.
HEAD = [(6, 16, 27), (7, 15, 28), (8, 14, 29), (9, 14, 29), (10, 14, 29), (11, 14, 29), (12, 14, 29),
        (13, 14, 29), (14, 14, 29), (15, 14, 29), (16, 14, 29), (17, 15, 28), (18, 15, 28),
        (19, 16, 27), (20, 17, 26), (21, 19, 24)]
EYE_L, EYE_R = 17, 24   # left x of each eye (3 wide)
EYE_Y = 13


def draw_hair_back(c, look, dy):
    base, hi, lo = HAIR[look["hc"]]
    style = look["hair"]
    if style == "long":  # falls behind the shoulders
        c.rows([(3, 16, 27), (4, 14, 29), (5, 13, 30)], base, dy)
        c.rect(12, 6 + dy, 31, 30, base)
        c.col(12, 8 + dy, 30, lo)
        c.col(31, 8 + dy, 30, lo)
    elif style == "bob":
        c.rect(12, 6 + dy, 31, 20 + dy, base)
        c.row(20 + dy, 13, 30, lo)
    elif style == "pony":  # the tail, behind and to the right
        for y, x0, x1 in [(6, 30, 32), (7, 30, 33), (8, 31, 34), (9, 31, 34), (10, 32, 35), (11, 32, 35),
                          (12, 32, 35), (13, 32, 35), (14, 32, 35), (15, 32, 34), (16, 32, 34), (17, 31, 34),
                          (18, 31, 33), (19, 31, 33), (20, 30, 32), (21, 30, 32), (22, 30, 31)]:
            c.row(y + dy, x0, x1, base)
        c.dots([(33, 9 + dy), (33, 12 + dy), (34, 13 + dy), (33, 16 + dy), (32, 19 + dy)], hi)
        c.dots([(32, 8 + dy), (32, 7 + dy)], lo)  # the tie
    elif style == "curly":  # a big round volume behind the head
        for y, x0, x1 in [(0, 17, 26), (1, 14, 29), (2, 12, 31), (3, 11, 32), (4, 10, 33), (5, 10, 33),
                          (6, 10, 33), (7, 10, 33), (8, 10, 33), (9, 10, 33), (10, 11, 32), (11, 11, 32),
                          (12, 11, 32), (13, 11, 32), (14, 12, 31), (15, 12, 31)]:
            c.row(y + dy, x0, x1, base)
    elif style == "bun":
        c.ellipse(21.5, 1.8 + dy, 3.6, 2.6, base)
        c.dots([(20, 0 + dy), (21, 0 + dy), (19, 1 + dy)], hi)


def draw_body(c, look, face):
    base, hi, lo = SHIRT[look["shirt"]]
    skin, sshade, sdeep, _ = SKIN[look["skin"]]
    slump = 1 if face in ("tired", "sleeping") else 0
    # Shoulders and chest (the monitor hides the rest).
    c.rows([(24, 16, 27), (25, 12, 31), (26, 10, 33)], base, slump)
    c.rect(8, 27 + slump, 35, 39, base)
    c.rows([(25, 12, 14), (26, 10, 12)], hi, slump)                 # the light catches the left shoulder
    c.rect(8, 27 + slump, 9, 39, hi)
    c.rect(33, 27 + slump, 35, 39, lo)                              # the right side in shade
    c.rows([(25, 30, 31), (26, 31, 33)], lo, slump)
    for y in range(30, 40, 3):                                      # folds
        c.set(15, y, lo)
        c.set(28, y + 1, lo)
    # The neck, with the chin's shadow.
    c.rect(19, 21, 24, 24 + slump, skin)
    c.row(22, 19, 24, sshade)
    c.col(24, 22, 24 + slump, sshade)
    top = look.get("top", "tee")
    if top == "tee":
        c.rows([(24, 18, 25)], lo, slump)
        c.row(25 + slump, 19, 24, shade(base, 0.35))
    elif top == "shirt":  # collar points and a button line
        c.rows([(24, 17, 18), (24, 25, 26), (25, 17, 19), (25, 24, 26), (26, 18, 19), (26, 24, 25)], lit(base, 0.35), slump)
        c.dots([(21, 25 + slump), (22, 25 + slump)], skin)
        c.dots([(21, 26 + slump), (22, 26 + slump)], sshade)
        c.col(21, 27 + slump, 39, lo)
        c.dots([(22, 29), (22, 33), (22, 37)], lit(base, 0.5))
    elif top == "hoodie":  # the hood behind the neck, its strings
        c.rows([(23, 15, 18), (23, 25, 28), (24, 14, 18), (24, 25, 29)], lo, 0)
        c.row(25 + slump, 18, 25, shade(base, 0.45))
        c.col(19, 26 + slump, 31, lit(base, 0.45))
        c.col(24, 26 + slump, 31, lit(base, 0.45))
        c.dots([(19, 32), (24, 32)], lit(base, 0.7))
    elif top == "sweater":  # a ribbed crew neck
        c.rows([(24, 17, 26)], lit(base, 0.3), slump)
        c.row(25 + slump, 18, 25, shade(base, 0.25))
        c.dots([(x, 24 + slump) for x in range(17, 27, 2)], base)
    # Arms: typing (hands on the desk beside the monitor), up in joy, or a hand at the chin.
    if face == "happy":
        for x0, x1, hx in ((5, 8, 4), (35, 38, 35)):
            c.rect(x0, 13, x1, 30, base)
            c.col(x0 if x0 < 20 else x1, 13, 30, hi if x0 < 20 else lo)
            c.rect(hx, 8, hx + 4, 12, skin)                         # fists up
            c.row(12, hx, hx + 4, sshade)
            c.dots([(hx + 1, 9), (hx + 3, 9)], sshade)
    else:
        c.rect(5, 28, 8, 39, base)
        c.col(5, 28, 39, hi)
        c.rect(35, 28, 38, 39, base)
        c.col(38, 28, 39, lo)
        c.rect(6, 36, 10, 38, skin)                                 # hands on the keys
        c.rect(33, 36, 37, 38, skin)
        c.row(38, 6, 10, sshade)
        c.row(38, 33, 37, sshade)
    if face == "thinking":  # the right forearm up from the desk, its fist under the chin
        c.rect(25, 25, 29, 39, base)
        c.col(29, 25, 39, lo)
        c.col(25, 25, 39, hi)


def draw_head(c, look, dy):
    skin, sshade, sdeep, shi = SKIN[look["skin"]]
    c.rows(HEAD, skin, dy)
    for y, x0, x1 in HEAD:  # light from the left: the right side in shade
        c.row(y + dy, x1 - 1, x1, sshade)
        c.set(x0, y + dy, shi if 8 <= y <= 15 else skin)
    c.rows([(19, 25, 26), (20, 24, 25), (21, 23, 24)], sshade, dy)  # the jaw's shade
    for ex in (12, 30):  # ears
        c.rect(ex, 11 + dy, ex + 1, 15 + dy, skin)
        c.col(ex + (1 if ex < 20 else 0), 12 + dy, 14 + dy, sshade)
    c.set(31, 13 + dy, sdeep)


def draw_hair_front(c, look, dy):
    base, hi, lo = HAIR[look["hc"]]
    style = look["hair"]
    cap = [(2, 17, 26), (3, 15, 28), (4, 14, 29), (5, 13, 30), (6, 13, 30)]
    if style in ("short", "bun", "pony", "bob", "long"):
        c.rows(cap, base, dy)
    if style == "short":
        c.rows([(7, 13, 15), (7, 17, 19), (7, 28, 30), (8, 13, 14), (8, 29, 30), (9, 13, 13), (10, 13, 13),
                (9, 30, 30), (10, 30, 30)], base, dy)
        c.dots([(18, 3 + dy), (19, 3 + dy), (20, 3 + dy), (21, 3 + dy), (17, 4 + dy), (18, 4 + dy), (23, 3 + dy), (24, 4 + dy)], hi)
        c.dots([(18, 2 + dy), (18, 5 + dy), (19, 6 + dy), (16, 7 + dy)], lo)  # the part, a tuft
    elif style == "long":
        c.rows([(7, 13, 17), (7, 26, 30), (8, 13, 15), (8, 28, 30)], base, dy)
        for y in range(9, 19):
            c.row(y + dy, 13, 14, base)
            c.row(y + dy, 29, 30, base)
        for y in range(19, 30):  # locks over the shoulders
            c.row(y + dy, 12, 15, base)
            c.row(y + dy, 28, 31, base)
        c.rect(21, 2 + dy, 22, 6 + dy, lo)  # the parting
        c.dots([(17, 3 + dy), (16, 4 + dy), (15, 5 + dy), (26, 3 + dy), (27, 4 + dy), (28, 5 + dy)], hi)
        for y in range(20, 30, 2):
            c.set(13, y + dy, hi)
            c.set(30, y + dy, lo)
    elif style == "curly":
        rnd = random.Random(11)
        for y, x0, x1 in [(4, 12, 31), (5, 12, 31), (6, 12, 31), (7, 12, 15), (7, 18, 25), (7, 28, 31),
                          (8, 12, 13), (8, 30, 31), (9, 12, 13), (9, 30, 31)]:
            c.row(y + dy, x0, x1, base)
        for _ in range(42):  # curls
            x, y = rnd.randrange(11, 33), rnd.randrange(0, 12)
            if c.get(x, y + dy) and c.get(x, y + dy)[:3] == rgba(base)[:3]:
                c.set(x, y + dy, hi if rnd.random() < 0.55 else lo)
    elif style == "buzz":
        c.rows([(4, 15, 28), (5, 14, 29), (6, 14, 29)], base, dy)
        c.dots([(14, 7 + dy), (29, 7 + dy), (14, 8 + dy), (29, 8 + dy)], mix(base, SKIN[look["skin"]][0], 0.45))
        for x in range(16, 28, 3):
            c.set(x, 5 + dy, hi)
    elif style == "bun":
        c.rows([(7, 13, 14), (7, 29, 30), (8, 13, 13), (8, 30, 30), (9, 13, 13), (9, 30, 30)], base, dy)
        c.row(3 + dy, 19, 24, lo)  # the band
        for x in (16, 18, 20, 23, 25, 27):  # combed back
            c.set(x, 4 + dy, hi)
            c.set(x + 1, 5 + dy, hi)
    elif style == "pony":
        c.rows([(7, 13, 21), (8, 13, 17), (8, 29, 30), (9, 13, 14), (9, 30, 30), (10, 13, 13)], base, dy)
        c.dots([(16, 3 + dy), (17, 3 + dy), (18, 4 + dy), (19, 5 + dy), (20, 6 + dy), (21, 7 + dy)], hi)
        c.dots([(14, 8 + dy), (15, 8 + dy)], lo)
    elif style == "bob":
        c.rows([(7, 13, 30), (8, 13, 30), (9, 13, 15), (9, 28, 30)], base, dy)
        for y in range(10, 20):
            c.row(y + dy, 12, 14, base)
            c.row(y + dy, 29, 31, base)
        for x in range(15, 29, 2):  # the fringe's ends
            c.set(x, 9 + dy, base)
        c.dots([(16, 3 + dy), (17, 3 + dy), (15, 4 + dy), (18, 4 + dy), (26, 4 + dy), (27, 5 + dy)], hi)
        c.row(8 + dy, 15, 28, lo)
    if look.get("phones"):  # headphones: the band over the head, the cups on the ears
        band, cup = "#2b2d33", "#3a3d45"
        c.rows([(1, 17, 26), (2, 15, 16), (2, 27, 28), (3, 14, 14), (3, 29, 29)], band, dy)
        c.rect(13, 4 + dy, 13, 8 + dy, band)
        c.rect(30, 4 + dy, 30, 8 + dy, band)
        c.rect(10, 9 + dy, 13, 16 + dy, cup)
        c.rect(30, 9 + dy, 33, 16 + dy, cup)
        c.col(10, 10 + dy, 15 + dy, "#4a4e58")
        c.col(33, 10 + dy, 15 + dy, "#24262b")
        c.dots([(11, 12 + dy), (32, 12 + dy)], "#57e08a")  # a little light on each cup


def draw_face(c, look, face, dy):
    skin, sshade, sdeep, shi = SKIN[look["skin"]]
    hb, hhi, hlo = HAIR[look["hc"]]
    white, pupil, glint = "#f3eee6", "#201814", "#f8f4ec"
    lip, mouth, teeth, tongue = mix(sdeep, "#a0453a", 0.4), "#3a1712", "#f7f3ea", "#c4545a"
    brow = hlo if look["hc"] not in ("gray", "blond") else shade(hb, 0.35)
    ey = EYE_Y + dy
    L, R = EYE_L, EYE_R

    def eyes(look_x=0, look_y=0, h=2):
        for x0 in (L, R):
            c.rect(x0, ey + (2 - h), x0 + 2, ey + 1, white)
            px = x0 + 1 + look_x
            c.rect(px, ey + (2 - h), min(px + 1, x0 + 2), ey + 1, pupil)
            c.set(px, ey + (2 - h), glint if h == 2 else pupil)
            c.set(x0 - 1 if x0 == L else x0 + 3, ey + 1, sshade)  # the eye's corner in shade

    def brows(spec):
        for x, y in spec:
            c.set(x, y + dy, brow)

    plain_brows = [(L, 11), (L + 1, 11), (L + 2, 11), (R, 11), (R + 1, 11), (R + 2, 11)]
    c.dots([(21, 16 + dy), (22, 16 + dy)], sshade)  # the nose
    c.set(21, 15 + dy, shi)
    if face == "neutral":
        eyes()
        brows(plain_brows)
        c.row(18 + dy, 20, 23, lip)
        c.dots([(19, 18 + dy), (24, 18 + dy)], sshade)
    elif face == "thinking":  # eyes up and aside, one brow up, the mouth pulled to one side
        eyes(look_x=1, h=2)
        c.dots([(L + 2, ey), (R + 2, ey)], pupil)
        c.dots([(L + 1, ey + 1), (R + 1, ey + 1)], white)
        brows([(L, 10), (L + 1, 10), (L + 2, 10), (R, 11), (R + 1, 11), (R + 2, 11)])
        c.dots([(21, 18 + dy), (22, 18 + dy), (23, 17 + dy)], lip)
    elif face == "happy":  # eyes closed in a smile, mouth open, cheeks warm
        for x0 in (L, R):
            c.dots([(x0, ey + 1), (x0 + 1, ey), (x0 + 2, ey + 1)], pupil)
        brows([(L, 10), (L + 1, 10), (L + 2, 10), (R, 10), (R + 1, 10), (R + 2, 10)])
        c.row(17 + dy, 19, 24, mouth)
        c.row(18 + dy, 19, 24, mouth)
        c.row(17 + dy, 20, 23, teeth)
        c.row(19 + dy, 20, 23, mouth)
        c.dots([(21, 19 + dy), (22, 19 + dy)], tongue)
        c.dots([(18, 16 + dy), (19, 16 + dy)], mix(skin, "#e27a80", 0.55))
        c.dots([(24, 16 + dy), (25, 16 + dy)], mix(skin, "#e27a80", 0.55))
    elif face == "angry":  # brows down in a V, eyes narrowed, teeth set
        eyes(h=1)
        brows([(L - 1, 10), (L, 10), (L + 1, 11), (L + 2, 12), (R, 12), (R + 1, 11), (R + 2, 10), (R + 3, 10)])
        c.row(18 + dy, 19, 24, mouth)
        c.row(18 + dy, 20, 23, teeth)
        c.dots([(21, 18 + dy)], mouth)
        c.dots([(19, 19 + dy), (24, 19 + dy)], lip)
    elif face == "tired":  # heavy lids, bags under the eyes, a sigh
        for x0 in (L, R):
            c.row(ey, x0, x0 + 2, sshade)
            c.row(ey + 1, x0, x0 + 2, white)
            c.rect(x0 + 1, ey + 1, x0 + 2, ey + 1, pupil)
            c.row(ey + 2, x0, x0 + 2, mix(skin, "#6a4a7a", 0.35))
        brows([(L, 11), (L + 1, 11), (L + 2, 12), (R, 12), (R + 1, 11), (R + 2, 11)])
        c.rect(21, 18 + dy, 22, 19 + dy, mouth)
    elif face == "sleeping":  # eyes shut, mouth a little open
        for x0 in (L, R):
            c.dots([(x0, ey + 1), (x0 + 1, ey + 1), (x0 + 2, ey + 1)], pupil)
            c.set(x0 + 1, ey + 2, sshade)
        brows([(L, 12), (L + 1, 12), (L + 2, 12), (R, 12), (R + 1, 12), (R + 2, 12)])
        c.rect(21, 18 + dy, 22, 18 + dy, mouth)
    if look.get("glasses"):
        g = look["glasses"]
        dark_frames = sum(rgba(g)[:3]) < 300
        for x0 in (L, R):
            c.row(ey - 1, x0 - 1, x0 + 3, g)                      # the rim's top, strong
            c.dots([(x0 - 1, ey), (x0 + 3, ey), (x0 - 1, ey + 1), (x0 + 3, ey + 1)], g)
            if dark_frames:
                c.row(ey + 2, x0 - 1, x0 + 3, g)
            else:
                c.row(ey + 2, x0, x0 + 2, mix(g, skin, 0.5))      # a fine wire below
        c.row(ey, L + 3, R - 1, g)  # the bridge
        c.dots([(13, ey), (30, ey)], g)
    if look.get("beard"):
        b = HAIR[look["hc"]][0]
        for y, x0, x1 in [(15, 14, 15), (15, 28, 29), (16, 14, 16), (16, 27, 29), (17, 15, 19), (17, 24, 28),
                          (18, 15, 18), (18, 25, 28), (19, 16, 19), (19, 24, 27), (20, 17, 26), (21, 19, 24)]:
            for x in range(x0, x1 + 1):
                if c.get(x, y + dy) is None or c.get(x, y + dy)[:3] in (rgba(skin)[:3], rgba(sshade)[:3], rgba(shi)[:3]):
                    c.set(x, y + dy, b)
        c.dots([(20, 17 + dy), (23, 17 + dy)], b)  # the moustache's ends


def developer(look, face):
    c = Canvas(DEV_W, DEV_H)
    dy = 1 if face == "tired" else 2 if face == "sleeping" else 0
    draw_hair_back(c, look, dy)
    draw_body(c, look, face)
    draw_head(c, look, dy)
    draw_hair_front(c, look, dy)
    draw_face(c, look, face, dy)
    if face == "thinking":  # the fist goes over the jaw, edged so it reads apart from the face
        skin, sshade, sdeep, shi = SKIN[look["skin"]]
        c.rect(23, 20, 29, 24, skin)
        c.row(19, 23, 28, sdeep)
        c.col(22, 20, 24, sdeep)
        c.row(24, 23, 29, sshade)
        c.col(29, 20, 24, sshade)
        c.row(20, 23, 28, shi)
        c.dots([(25, 21), (27, 21), (25, 22), (27, 22)], sshade)  # between the fingers
    if face == "tired":  # a sweat drop at the temple
        c.dots([(32, 6), (32, 7), (33, 7), (32, 8), (33, 8), (32, 9), (33, 9)], "#93d2d6")
        c.dots([(32, 7)], "#e8f6f7")
    c.outline(INK, tint=0.22)
    # Painted on the finished figure (see-through): the anger's flush and mark; the screen's light.
    if face == "angry":
        for (x, y), col in list(c.px.items()):
            if 6 <= y <= 21 and 14 <= x <= 29 and col[:3] == rgba(SKIN[look["skin"]][0])[:3]:
                c.set(x, y, (229, 83, 75, 70))
        c.dots([(31, 2), (33, 2), (32, 3), (31, 4), (33, 4)], "#e5534b")
    for (x, y) in list(c.px):  # the monitor's cool light from below on the face and chest
        if y >= 16 and c.px[(x, y)][3] == 255 and 12 <= x <= 31:
            c.set(x, y, (120, 220, 214, 26))
    return c


# The agent window's head shows the same person, head and shoulders: the developer cropped,
# saved at 4 device px per art pixel to show crisp at 2 logical px per art pixel.
PORTRAIT = (10, 0, 24, 24)
PORTRAIT_SCALE = 4


def portrait(look, face):
    return developer(look, face).crop(*PORTRAIT)


# ── Workstations: chair, developer, desk ────────────────────────────────────────────────────

WS_W, WS_H = 64, 56
DEV_AT = (10, 2)              # where the developer sits on the workstation
MONITOR = (22, 29, 41, 41)    # the monitor's back: x0, y0, x1, y1
PLATE = (28, 32, 35, 37)      # on it, the plate where the app shows the agent's logo
# Chairs: dark, trimmed in the project's color (the same names as the project avatars).
CHAIR_COLORS = {"ansi6": "#22a99a", "ansi3": "#e3814f", "ansi4": "#5b8def", "ansi5": "#8b7cf6",
                "ansi2": "#3fae6a", "ansi1": "#d9649a", "plain": "#7a766c"}


def seated(dev):
    out = Canvas(WS_W, WS_H)
    out.paste(dev, *DEV_AT)
    return out


def chair(color):
    c = Canvas(WS_W, WS_H)
    body, mesh, edge = "#2a2a31", "#33333b", "#1d1d22"
    trim, trim_lo = mix(color, "#1c1b20", 0.15), mix(color, "#1c1b20", 0.5)
    # The backrest: a rounded top in the project's color, mesh, a darker frame.
    c.rows([(13, 21, 42), (14, 18, 45), (15, 16, 47)], trim)
    c.row(16, 15, 48, trim_lo)
    c.rect(15, 17, 48, 38, body)
    for y in range(18, 38, 2):
        for x in range(17 + (y // 2) % 2, 47, 2):
            c.set(x, y, mesh)
    c.col(15, 17, 38, edge)
    c.col(48, 17, 38, edge)
    c.row(38, 16, 47, edge)
    c.dots([(22, 13), (23, 13), (24, 13), (25, 13)], lit(color, 0.35))  # a shine on the trim
    # Armrests: pads and posts.
    for x0 in (10, 49):
        c.rect(x0, 34, x0 + 4, 35, "#26262c")
        c.row(34, x0, x0 + 4, "#3b3b44")
        c.rect(x0 + 1, 36, x0 + 2, 40, "#1c1c21")
    c.outline("#0b0b0d")
    return c


WOOD = {"top": "#bf8246", "far": "#cc9152", "grain": "#a56e39", "lip": "#dca668", "front": "#7c4b27",
        "front_lo": "#623a1d", "drawer": "#8a542c", "drawer_hi": "#a2683b", "handle": "#e6c08a",
        "leg": "#5a3519", "under": "#21130a", "ink": "#2a160b"}


def desk(variant, lit_up=True):
    """The desk in front of the developer: the monitor's back toward us (the app puts the agent's
    logo on its plate), an articulated lamp, a mouse, a few things of theirs. `lit_up`: someone
    works here (lamp on, the screen glowing); a free desk is dark."""
    rnd = random.Random(variant * 7 + 3)
    c = Canvas(WS_W, WS_H)
    W = WOOD
    # The top: far edge, the surface with grain, the near edge catching the light.
    c.row(40, 3, 60, W["far"])
    c.rect(2, 41, 61, 46, W["top"])
    for _ in range(14):
        gx, gy = rnd.randrange(3, 56), rnd.randrange(41, 47)
        for d in range(rnd.randrange(3, 9)):
            c.set(gx + d, gy, W["grain"])
    c.row(47, 2, 61, W["lip"])
    # The front: an apron, drawers on the left, legs on the right, the dark underneath.
    c.rect(2, 48, 61, 49, W["front"])
    c.row(49, 3, 60, W["front_lo"])
    c.rect(19, 50, 55, 53, W["under"])
    c.rect(3, 50, 18, 54, W["drawer"])
    c.row(50, 3, 18, W["drawer_hi"])
    c.row(52, 3, 18, W["front_lo"])
    c.dots([(9, 51), (10, 51), (11, 51), (9, 53), (10, 53), (11, 53)], W["handle"])
    c.rect(56, 50, 59, 54, W["leg"])
    c.col(56, 50, 54, mix(W["leg"], W["lip"], 0.3))
    c.rect(4, 54, 5, 54, W["leg"])
    # The monitor's back, its stand.
    x0, y0, x1, y1 = MONITOR
    c.row(y0, x0 + 1, x1 - 1, "#454650")
    c.rect(x0, y0 + 1, x1, y1 - 1, "#2a2b32")
    c.col(x1, y0 + 1, y1 - 1, "#212228")
    c.col(x0, y0 + 1, y1 - 1, "#32333b")
    c.row(y1, x0 + 1, x1 - 1, "#1c1d22")
    px0, py0, px1, py1 = PLATE
    c.rect(px0, py0, px1, py1, "#34353e")
    c.row(py0, px0, px1, "#3d3e48")
    for vy in range(y0 + 3, y1 - 1, 2):  # vents
        c.set(x0 + 3, vy, "#1d1e23")
        c.set(x1 - 3, vy, "#1d1e23")
    c.rect(30, 42, 33, 43, "#24252b")
    c.col(30, 42, 43, "#33343c")
    c.rect(27, 44, 36, 44, "#2c2d34")
    c.row(44, 28, 35, "#3b3c45")
    # The mouse, right of the monitor.
    c.rect(45, 44, 47, 45, "#2a2b31")
    c.set(46, 44, "#43444d")
    # The lamp, right: a brass dome on a stem (the bulb under it on or off).
    brass, brass_hi, brass_lo = "#b8914f", "#e2c084", "#7d5f31"
    c.rect(50, 44, 57, 45, brass_lo)
    c.row(44, 51, 56, brass)
    c.set(52, 44, brass_hi)
    c.rect(53, 33, 54, 43, brass_lo)
    c.col(53, 33, 43, brass)
    c.rows([(28, 51, 56), (29, 50, 57), (30, 49, 58), (31, 48, 59), (32, 48, 59)], brass)
    c.rows([(28, 52, 54), (29, 51, 53), (30, 50, 51)], brass_hi)
    c.rows([(31, 57, 59), (32, 56, 59)], brass_lo)
    c.row(33, 49, 58, "#fff1c6" if lit_up else "#4a4236")
    # Their things, left.
    if variant == 0:  # a mug and a notebook
        c.rect(6, 40, 9, 44, "#ebe5d9")
        c.col(9, 40, 44, "#c9c0b0")
        c.row(40, 6, 9, "#4a2b17")
        c.dots([(10, 41), (11, 42), (10, 43)], "#ebe5d9")
        c.rect(11, 44, 18, 45, "#33475a")
        c.row(44, 11, 18, "#466079")
        c.row(46, 12, 18, "#ece6da")
        c.line(14, 43, 18, 42, "#c8463c")
    elif variant == 1:  # a plant in a clay pot, a phone
        c.rect(6, 41, 10, 45, "#b5643a")
        c.row(41, 5, 11, "#c97a4c")
        c.col(10, 42, 45, "#8f4a28")
        for (lx, ly, ex, ey) in ((8, 40, 4, 35), (8, 40, 8, 33), (8, 40, 12, 35), (8, 40, 6, 36), (8, 40, 11, 37)):
            c.line(lx, ly, ex, ey, "#3f7d3a")
        c.dots([(4, 35), (8, 33), (12, 35), (5, 35), (7, 33), (9, 34), (11, 34), (13, 36), (3, 36)], "#5f9f4c")
        c.dots([(6, 37), (10, 37), (8, 36)], "#2d5c2b")
        c.rect(13, 44, 17, 45, "#1d1e24")
        c.row(44, 14, 16, "#3a4a5a")
    elif variant == 2:  # binders in a row, a mug
        for i, col in enumerate(("#2b4a6e", "#7a3330", "#2f5a46", "#a07a3c")):
            x = 3 + i * 3
            top = 32 + (i % 2)
            c.rect(x, top, x + 2, 45, col)
            c.row(top + 3, x, x + 2, "#e2dacb")
            c.col(x, top, 45, lit(col, 0.2))
        c.rect(15, 41, 17, 45, "#e6dfd2")
        c.row(41, 15, 17, "#4a2b17")
    else:  # papers, a cup of pens
        c.rect(4, 43, 14, 46, "#ece6da")
        c.rect(6, 42, 15, 44, "#f4efe6")
        c.dots([(7, 43), (8, 43), (9, 43), (11, 43), (7, 45), (8, 45), (10, 45)], "#bdb5a6")
        c.rect(15, 39, 17, 45, "#3a3a42")
        c.col(15, 39, 45, "#4a4a54")
        c.dots([(15, 36), (15, 37), (15, 38)], "#e0b050")
        c.dots([(16, 35), (16, 36), (16, 37), (16, 38)], "#5b8def")
        c.dots([(17, 37), (17, 38)], "#d9649a")
    c.outline(W["ink"], tint=0.15)
    floor_shadow(c, 2, 61, 55, 130)
    if lit_up:
        light(c, 51, 44, 14, 3.2, "#ffd48a", 150, only_drawn=True)   # the lamp's pool on the desk
        light(c, 53.5, 34.5, 6.5, 2.4, "#ffe09a", 120)                # under the dome
        for y in range(y0 + 2, y1):                                   # the screen's light spills
            c.set(x0 - 1, y, (120, 226, 214, 48))                     # past its edges
            c.set(x1 + 1, y, (120, 226, 214, 48))
        light(c, 31.5, 43, 9, 1.6, "#78e2d6", 40, only_drawn=True)
    return c


# ── Speech bubbles ──────────────────────────────────────────────────────────────────────────

def bubble(kind, dots=3):
    c = Canvas(18, 15)
    fill = {"think": "#f7f5f0", "tired": "#f7f5f0", "alert": "#f08a5d", "error": "#e5534b", "done": "#4ad07f"}[kind]
    c.row(0, 2, 15, fill)
    c.rect(1, 1, 16, 8, fill)
    c.row(9, 2, 15, fill)
    c.dots([(3, 10), (4, 10), (5, 10), (2, 11), (3, 11), (1, 12)], fill)  # the tail, toward the head
    c.row(1, 3, 14, lit(fill, 0.5))
    ink, white = "#14130f", "#ffffff"
    if kind == "think":
        for x in (4, 8, 12)[:dots]:
            c.rect(x, 4, x + 1, 5, ink)
    elif kind == "alert":
        c.rect(8, 2, 9, 5, white)
        c.rect(8, 7, 9, 7, white)
    elif kind == "error":
        for i in range(5):
            c.dots([(6 + i, 2 + i), (7 + i, 2 + i), (11 - i, 2 + i), (12 - i, 2 + i)], white)
    elif kind == "done":
        c.dots([(4, 5), (5, 6), (6, 7), (7, 6), (8, 5), (9, 4), (10, 3), (11, 2)], ink)
        c.dots([(5, 5), (6, 6), (7, 5), (8, 4), (9, 3), (10, 2)], ink)
    elif kind == "tired":  # a sigh: a wavy line
        c.dots([(3, 5), (4, 4), (5, 4), (6, 5), (7, 6), (8, 6), (9, 5), (10, 4), (11, 4), (12, 5), (13, 6), (14, 6)], ink)
    c.outline(INK)
    return c


def zzz():
    c = Canvas(16, 15)
    z, z2 = "#c1b5e8", "#9c8fd0"
    c.row(0, 9, 14, z)
    c.dots([(13, 1), (12, 2), (11, 3), (10, 4)], z)
    c.row(5, 9, 14, z)
    c.row(7, 3, 7, z2)
    c.dots([(6, 8), (5, 9), (4, 10)], z2)
    c.row(11, 3, 7, z2)
    c.outline(INK)
    return c


# ── The room: floor and back wall ───────────────────────────────────────────────────────────

FLOOR_W, FLOOR_H = 240, 192   # one floor tile (480 x 384 logical), repeated
PLANK = 6                     # a plank row's height, its seam included
WALL_W, WALL_H = 240, 44      # the back wall (480 x 88 logical), repeated along the office's top


def floor():
    """Dark mahogany planks, long, joints staggered, a little grain and varnish. Tiles both ways."""
    rnd = random.Random(7)
    c = Canvas(FLOOR_W, FLOOR_H)
    bases = ["#3e261a", "#41281b", "#3b2419", "#43291c", "#3c2519", "#40271a"]
    for r in range(FLOOR_H // PLANK):
        y0 = r * PLANK
        x, joints = rnd.randrange(0, 90), []
        start = x
        while x - start < FLOOR_W:
            joints.append(x % FLOOR_W)
            x += rnd.randrange(80, 160)
        joints.sort()
        for i, j in enumerate(joints):
            length = ((joints[(i + 1) % len(joints)] - j) % FLOOR_W) or FLOOR_W
            base = rnd.choice(bases)
            for dx in range(length):
                for yy in range(y0, y0 + PLANK - 1):
                    c.set((j + dx) % FLOOR_W, yy, base)
            for dx in range(length):  # the plank's top edge a touch lighter, its bottom darker
                c.set((j + dx) % FLOOR_W, y0, mix(base, "#5a3725", 0.25))
                c.set((j + dx) % FLOOR_W, y0 + PLANK - 2, mix(base, "#24140d", 0.25))
            for _ in range(max(1, length // 10)):  # grain
                gx, gy = j + rnd.randrange(0, length), y0 + rnd.randrange(1, PLANK - 2)
                col = "#4a2c1e" if rnd.random() < 0.5 else "#341f15"
                for d in range(rnd.randrange(4, 14)):
                    c.set((gx + d) % FLOOR_W, gy, col)
            if rnd.random() < 0.4:  # the varnish catches the light
                gx, n = j + rnd.randrange(0, length), rnd.randrange(8, 24)
                for d in range(n):
                    c.set((gx + d) % FLOOR_W, y0 + 1, "#5a3826" if 3 < d < n - 4 else "#4d3021")
            if rnd.random() < 0.15:  # a knot
                kx = (j + rnd.randrange(4, max(5, length - 4))) % FLOOR_W
                ky = y0 + rnd.randrange(1, PLANK - 2)
                c.set(kx, ky, "#24140d")
                c.set((kx + 1) % FLOOR_W, ky, "#2e1a11")
            for yy in range(y0, y0 + PLANK - 1):  # the joint
                c.set(j, yy, "#2a1810")
        c.row(y0 + PLANK - 1, 0, FLOOR_W - 1, "#27160e")
    return c


def skyline(c, x0, y0, x1, y1, seed):
    """A night city through a window: a dark sky going lighter at the horizon, buildings, a few
    lit windows. Still: nothing blinks."""
    rnd = random.Random(seed)
    for y in range(y0, y1 + 1):
        t = (y - y0) / max(1, y1 - y0)
        c.row(y, x0, x1, mix("#0e1626", "#22324a", t))
    for _ in range(4):  # stars
        c.set(rnd.randrange(x0, x1 + 1), rnd.randrange(y0, y0 + 4), "#9fb4d0")
    x = x0
    while x <= x1:
        w, h = rnd.randrange(4, 9), rnd.randrange(4, max(5, y1 - y0 - 2))
        col = rnd.choice(["#0b111b", "#0d1420", "#101826"])
        c.rect(x, y1 - h + 1, min(x + w - 1, x1), y1, col)
        for wy in range(y1 - h + 2, y1, 2):
            for wx in range(x + 1, min(x + w - 1, x1), 2):
                if rnd.random() < 0.28:
                    c.set(wx, wy, rnd.choice(["#e8c06a", "#d9a54e", "#8fc9e8"]))
        x += w + rnd.randrange(0, 2)


def wall(variant):
    """The office's back wall: dark wood panels, a tall window on the night city, between the
    windows a framed print, a clock or a shelf; a lit baseboard. Two variants alternate."""
    c = Canvas(WALL_W, WALL_H)
    c.rect(0, 0, WALL_W - 1, 37, "#221c17")
    for x0 in range(0, WALL_W, 30):  # panel grooves
        c.col(x0, 0, 37, "#191511")
        c.col(x0 + 1, 0, 37, "#2a231c")
    c.row(0, 0, WALL_W - 1, "#191511")
    for wx in (14, 134):  # two windows: frame, mullions, glass on the city, a sill
        c.rect(wx, 3, wx + 61, 32, "#121214")
        skyline(c, wx + 2, 5, wx + 59, 30, wx + variant * 101)
        c.col(wx + 21, 5, 30, "#121214")
        c.col(wx + 41, 5, 30, "#121214")
        c.row(17, wx + 2, wx + 59, "#121214")
        for i in range(6):  # a reflection across the glass
            c.set(wx + 5 + i, 15 - i, (255, 255, 255, 26))
            c.set(wx + 26 + i, 29 - i, (255, 255, 255, 20))
        c.rect(wx - 1, 33, wx + 62, 34, "#3a2a1e")
        c.row(33, wx - 1, wx + 62, "#59412c")
        if variant == 1:  # a plant on the sill
            c.rect(wx + 50, 29, wx + 54, 32, "#b5643a")
            c.dots([(wx + 52, 26), (wx + 51, 27), (wx + 53, 27), (wx + 50, 28), (wx + 52, 28), (wx + 54, 28)], "#4f8f45")
    mid = 105
    if variant == 0:  # a framed print
        c.rect(mid - 9, 8, mid + 9, 24, "#3a2c20")
        c.rect(mid - 7, 10, mid + 7, 22, "#c9b48a")
        c.rect(mid - 5, 15, mid + 5, 20, "#5b7d9a")
        c.ellipse(mid + 2, 13, 2, 1.5, "#e0a050")
        c.rows([(18, mid - 5, mid - 1), (17, mid - 4, mid - 2)], "#3f6b52")
    else:  # a clock: it says nothing in particular
        c.ellipse(mid, 15, 6, 6, "#d8d0c0")
        c.ellipse(mid, 15, 5, 5, "#efe9dc")
        c.line(mid, 15, mid, 11, "#26201c")
        c.line(mid, 15, mid + 3, 16, "#26201c")
        c.set(mid, 15, "#c8463c")
        for a in range(12):
            c.set(round(mid + 4.4 * math.cos(a * math.pi / 6)), round(15 + 4.4 * math.sin(a * math.pi / 6)), "#8a8274")
    for x in range(WALL_W):  # a little light from below on the panels
        c.set(x, 36, (255, 210, 140, 14))
    c.row(37, 0, WALL_W - 1, "#2a2018")
    c.row(38, 0, WALL_W - 1, "#4b3423")
    c.rect(0, 39, WALL_W - 1, 41, "#33231a")
    c.row(42, 0, WALL_W - 1, "#21150d")
    c.row(43, 0, WALL_W - 1, "#170d08")  # where the floor starts: a line of shadow
    return c


# ── Props (in the gaps: the last row of a team, the office's corners) ───────────────────────

BOOKS = ["#2f3f5c", "#2f4d3c", "#6b2d2b", "#a27a3c", "#3c6767", "#4a4a53", "#c8b58c", "#5a3a5e", "#7a4a2a", "#8a3f3a"]


def books(c, rnd, x0, x1, bottom, height):
    x = x0
    while x <= x1:
        w = 1 if rnd.random() < 0.45 else 2
        if x + w - 1 > x1:
            break
        col = rnd.choice(BOOKS)
        h = height - rnd.randrange(0, 3)
        c.rect(x, bottom - h + 1, x + w - 1, bottom, col)
        c.set(x, bottom - h + 2, lit(col, 0.35))
        c.set(x, bottom - 1, shade(col, 0.3))
        if rnd.random() < 0.12 and x + w + 2 <= x1:  # one leaning
            x += 1
        x += w


def bookshelf():
    rnd = random.Random(3)
    c = Canvas(38, 58)
    wood, hi, lo, back = "#6f4426", "#8e5b34", "#55331b", "#22150d"
    c.rect(1, 6, 36, 56, lo)
    c.row(6, 1, 36, hi)
    c.rect(3, 8, 34, 49, back)
    c.col(2, 7, 56, wood)
    c.col(35, 7, 56, shade(wood, 0.3))
    for y in (18, 29, 40):
        c.row(y, 2, 35, wood)
        c.row(y + 1, 3, 34, "#3a2414")
    books(c, rnd, 4, 24, 17, 8)
    c.rect(26, 12, 33, 17, "#56616d")
    c.row(12, 26, 33, "#6b7785")
    c.rect(28, 14, 31, 15, "#cfc8b8")
    books(c, rnd, 4, 33, 28, 8)
    c.rect(4, 32, 12, 39, "#b06a35")
    c.row(32, 4, 12, "#c98048")
    books(c, rnd, 14, 33, 39, 8)
    books(c, rnd, 4, 20, 48, 7)
    c.ellipse(28, 46, 4, 2.4, "#3f7d3a")  # a little plant on the lowest shelf
    c.rect(26, 47, 30, 49, "#b5643a")
    c.rect(3, 50, 34, 55, "#2c1b10")  # cupboard doors
    c.col(18, 50, 55, lo)
    c.dots([(16, 52), (20, 52)], "#d9b27a")
    c.rect(24, 1, 30, 5, "#59606a")  # a plant on top
    c.row(1, 23, 31, "#6e7680")
    c.dots([(25, 0), (27, 0), (29, 0), (24, 0), (30, 0)], "#5f9f4c")
    c.outline("#1a0e07", tint=0.15)
    floor_shadow(c, 1, 37, 57, 130)
    return c


def rack():
    rnd = random.Random(5)
    c = Canvas(26, 58)
    c.rect(1, 2, 24, 55, "#14161a")
    c.row(2, 1, 24, "#30343c")
    c.col(1, 3, 55, "#22252b")
    c.rect(3, 4, 22, 53, "#1b1e24")
    leds = ["#58e08b", "#58e08b", "#4fd1c1", "#e5b24f", "#2f5a3e", "#2f5a3e"]
    for y in range(4, 52, 4):
        c.row(y + 3, 3, 22, "#262a31")
        c.row(y, 4, 21, "#20232a")
        for x in range(5, 12):
            if rnd.random() < 0.5:
                c.set(x, y + 1, rnd.choice(leds))
        for x in range(14, 21, 2):
            c.set(x, y + 1, "#2c313a")
            c.set(x, y + 2, "#2c313a")
    c.dots([(3, 56), (4, 56), (21, 56), (22, 56)], "#0d0e10")
    c.outline("#07080a")
    floor_shadow(c, 1, 25, 57, 140)
    for y in range(5, 52, 4):  # the lights glow a little (still: nothing blinks)
        c.set(4, y + 1, (88, 224, 139, 40))
    return c


def whiteboard():
    c = Canvas(46, 56)
    frame, frame_lo = "#9aa0a6", "#686e74"
    c.rect(1, 2, 44, 33, frame)
    c.rect(2, 3, 43, 32, "#e8e5de")
    c.row(32, 2, 43, "#cfcbc2")
    c.col(43, 3, 32, "#d6d2ca")
    blue, red, green, gray = "#6f8199", "#b85a4a", "#4f7d5c", "#8a8f98"
    for bx0, by0, bx1, by1 in ((5, 6, 13, 11), (21, 6, 30, 11), (21, 18, 30, 23)):
        c.row(by0, bx0, bx1, blue)
        c.row(by1, bx0, bx1, blue)
        c.col(bx0, by0, by1, blue)
        c.col(bx1, by0, by1, blue)
    c.row(8, 14, 20, blue)
    c.dots([(19, 7), (19, 9)], blue)
    c.col(25, 12, 17, blue)
    c.dots([(24, 16), (26, 16)], blue)
    for y, a, b in ((16, 5, 14), (19, 5, 12), (22, 5, 15), (26, 5, 11)):
        c.row(y, a, b, gray)
    c.row(28, 5, 14, red)
    c.dots([(34, 7), (35, 8), (36, 9), (37, 8), (38, 7), (39, 6)], green)
    c.row(14, 34, 40, gray)
    c.row(17, 34, 39, gray)
    c.row(20, 34, 41, gray)
    c.row(34, 3, 42, frame_lo)  # the marker tray, markers
    c.dots([(6, 33), (7, 33), (9, 33), (10, 33)], red)
    c.dots([(13, 33), (14, 33)], blue)
    c.col(8, 35, 52, frame_lo)  # the stand
    c.col(37, 35, 52, frame_lo)
    c.row(53, 3, 13, frame_lo)
    c.row(53, 32, 42, frame_lo)
    c.dots([(3, 54), (13, 54), (32, 54), (42, 54)], "#2a2b2e")
    c.outline("#1a1b1e")
    floor_shadow(c, 2, 43, 55, 110)
    return c


def leaf(c, x0, y0, x1, y1, width, base, hi, lo, split=False):
    """A leaf from (x0, y0) to (x1, y1): lit on one side, shaded on the other, a vein down it."""
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy) or 1
    ux, uy = dx / length, dy / length
    for y in range(min(y0, y1) - width - 1, max(y0, y1) + width + 2):
        for x in range(min(x0, x1) - width - 1, max(x0, x1) + width + 2):
            t = ((x - x0) * ux + (y - y0) * uy) / length
            if not 0 <= t <= 1:
                continue
            side = (x - x0) * -uy + (y - y0) * ux
            half = width * math.sin(math.pi * min(1, t * 1.05))
            if abs(side) > half:
                continue
            if split and 0.35 < t < 0.9 and abs(side) > half * 0.55 and int(t * 10) % 2 == 0:
                continue  # the monstera's splits
            c.set(x, y, hi if side < -half / 3 else lo if side > half / 3 else base)
    for i in range(int(length * 0.9)):
        c.set(round(x0 + ux * i), round(y0 + uy * i), lo)


def big_plant():
    c = Canvas(34, 52)
    base, hi, lo = "#3d7a37", "#5f9e48", "#29572a"
    for (x0, y0, x1, y1, w, sp) in ((17, 34, 3, 16, 5, True), (17, 34, 30, 14, 5, True), (17, 33, 15, 2, 4, True),
                                    (17, 35, 1, 30, 3, False), (17, 35, 32, 28, 3, False), (17, 33, 8, 6, 3, False),
                                    (17, 33, 26, 5, 3, False)):
        leaf(c, x0, y0, x1, y1, w, base, hi, lo, sp)
    pot, pot_hi, pot_lo = "#5b6068", "#767d86", "#43474e"
    c.rect(9, 37, 24, 50, pot)
    c.row(37, 8, 25, pot_hi)
    c.row(38, 8, 25, pot_lo)
    c.rect(22, 39, 24, 50, pot_lo)
    c.col(10, 39, 49, pot_hi)
    c.outline("#14200f", tint=0.1)
    floor_shadow(c, 7, 26, 51, 130)
    return c


def floor_lamp():
    c = Canvas(22, 58)
    c.row(2, 7, 14, "#c69e62")
    c.rect(6, 3, 15, 9, "#d8b47a")
    c.rect(5, 10, 16, 12, "#e2c389")
    c.col(6, 3, 12, "#a88452")
    c.col(15, 3, 12, "#b08c58")
    c.row(13, 8, 13, "#fff0c4")
    c.rect(10, 14, 11, 53, "#2e2821")
    c.col(10, 14, 53, "#463c30")
    c.rect(6, 54, 15, 55, "#3b3329")
    c.row(54, 7, 14, "#5a4c39")
    c.outline("#120c07")
    floor_shadow(c, 5, 16, 56, 110)
    light(c, 10.5, 8, 10, 8, "#ffd28a", 60)
    light(c, 10.5, 56, 10.5, 1.8, "#ffcf7a", 70)
    return c


def cooler():
    c = Canvas(20, 50)
    water, water_hi = "#6fb9c0", "#a8dde1"
    c.rect(5, 1, 14, 12, water)
    c.col(7, 2, 11, water_hi)
    c.row(0, 6, 13, "#4f9aa1")
    c.row(12, 5, 14, "#4f9aa1")
    c.rect(4, 13, 15, 47, "#d6d1c5")
    c.col(15, 14, 47, "#aea898")
    c.col(4, 14, 47, "#e4e0d6")
    c.rect(6, 17, 13, 19, "#3b3934")
    c.dots([(7, 20), (12, 20)], "#e5534b")
    c.dots([(8, 20), (11, 20)], "#5b8def")
    c.row(30, 5, 14, "#c2bdb0")
    c.row(47, 4, 15, "#aea898")
    c.outline("#1d1b18")
    floor_shadow(c, 3, 16, 49, 110)
    return c


def coffee():
    """A low cabinet with a coffee machine, mugs and a kettle."""
    c = Canvas(40, 52)
    c.rect(1, 24, 38, 49, "#5b3a22")   # the cabinet
    c.row(24, 1, 38, "#c9a774")        # its top (light wood)
    c.rect(1, 25, 38, 26, "#a8875a")
    c.rect(3, 29, 18, 47, "#6c4529")
    c.rect(21, 29, 36, 47, "#6c4529")
    c.dots([(16, 38), (23, 38)], "#e6c08a")
    c.rect(4, 8, 17, 23, "#2a2b31")     # the machine
    c.row(8, 4, 17, "#43444d")
    c.rect(6, 11, 15, 13, "#1a1b20")
    c.dots([(7, 12), (9, 12)], "#58e08b")
    c.rect(8, 16, 13, 17, "#1a1b20")    # the spout
    c.rect(9, 19, 12, 23, "#ebe5d9")    # a cup under it
    c.row(19, 9, 12, "#4a2b17")
    c.rect(21, 18, 24, 23, "#d9649a")   # mugs
    c.rect(26, 19, 29, 23, "#5b8def")
    c.row(18, 21, 24, "#e07aac")
    c.rect(31, 15, 36, 23, "#b9bec6")   # a kettle
    c.row(15, 32, 35, "#d6dae0")
    c.dots([(30, 18), (30, 19)], "#8a9099")
    c.outline("#170e08", tint=0.15)
    floor_shadow(c, 1, 38, 50, 130)
    light(c, 10, 14, 7, 4, "#78e2d6", 24)
    return c


def meeting():
    """Two cells wide: a round table on a rug, four chairs, a few things on it."""
    c = Canvas(120, 56)
    c.rect(8, 22, 111, 52, "#3e1f1a")       # the rug: border, field, a quiet pattern, fringes
    c.rect(10, 23, 109, 51, "#6a3626")
    c.rect(12, 25, 107, 49, "#4d271f")
    for y in range(28, 48, 5):
        for x in range(16 + (y % 10), 104, 10):
            c.dots([(x, y), (x - 1, y + 1), (x + 1, y + 1), (x, y + 2)], "#5e3127")
    for y in range(23, 52, 2):
        c.set(7, y, "#b8a58a")
        c.set(112, y, "#b8a58a")

    def chair_back(cx, cy):
        c.rect(cx - 6, cy, cx + 6, cy + 10, "#2a2a31")
        c.rect(cx - 5, cy + 1, cx + 5, cy + 7, "#383840")
        c.row(cy, cx - 5, cx + 5, "#45454e")
    chair_back(44, 10)
    chair_back(76, 10)
    for x0 in (20, 92):  # side chairs
        c.rect(x0, 26, x0 + 8, 38, "#2a2a31")
        c.rect(x0 + (1 if x0 < 60 else 5), 27, x0 + (3 if x0 < 60 else 7), 35, "#383840")
    c.rect(56, 37, 64, 46, "#3a2414")       # the table: its foot, its top
    c.ellipse(60, 30, 28, 10, "#6d4426")
    c.ellipse(60, 29, 28, 9.5, "#b07743")
    c.ellipse(60, 28, 25, 7.5, "#bc8149")
    c.row(20, 50, 70, "#c98e53")
    for x, y, n in ((40, 29, 7), (66, 32, 8), (52, 26, 5), (71, 25, 4)):
        c.row(y, x, x + n, "#a46e3c")
    c.rect(46, 26, 49, 29, "#e6dfd2")       # a mug, papers, a laptop
    c.row(26, 46, 49, "#4a2b17")
    c.rect(64, 27, 71, 30, "#ece6da")
    c.row(29, 65, 70, "#c9c2b4")
    c.rect(55, 22, 63, 26, "#2a2b31")
    c.row(22, 55, 63, "#43444d")
    c.outline("#160c07", tint=0.1)
    floor_shadow(c, 8, 111, 53, 100)
    light(c, 60, 28, 18, 5, "#ffd28a", 40, only_drawn=True)
    return c


def sofa():
    """Two cells wide: a sofa facing us, a low table, a rug, a plant."""
    c = Canvas(120, 56)
    c.rect(14, 34, 105, 53, "#2f3a4a")      # the rug
    c.rect(16, 35, 103, 52, "#3b4a5e")
    for x in range(20, 100, 6):
        c.col(x, 37, 50, "#34435a")
    c.rect(22, 12, 97, 26, "#5a4a72")       # the sofa: back, seat, arms, cushions
    c.row(12, 23, 96, "#72628f")
    c.rect(18, 18, 26, 34, "#4c3e62")
    c.rect(93, 18, 101, 34, "#4c3e62")
    c.row(18, 18, 26, "#6a5a86")
    c.row(18, 93, 101, "#6a5a86")
    c.rect(27, 24, 92, 33, "#66568a")
    c.row(24, 27, 92, "#7a6aa0")
    c.col(59, 24, 33, "#54467a")
    c.rect(30, 15, 38, 22, "#c9a774")       # cushions
    c.rect(81, 15, 89, 22, "#4ea89c")
    c.rect(22, 34, 24, 36, "#2a2030")       # feet
    c.rect(95, 34, 97, 36, "#2a2030")
    c.rect(44, 40, 76, 44, "#7a4a28")       # the low table
    c.row(40, 44, 76, "#a0663a")
    c.rect(46, 45, 47, 48, "#5a3519")
    c.rect(73, 45, 74, 48, "#5a3519")
    c.rect(52, 38, 57, 39, "#ece6da")       # a magazine, a mug
    c.rect(66, 37, 68, 39, "#e6dfd2")
    c.outline("#120c10", tint=0.1)
    floor_shadow(c, 14, 105, 54, 90)
    pl = big_plant()                        # a plant beside it
    small = Canvas(17, 26)
    for (x, y), col in pl.px.items():
        if x % 2 == 0 and y % 2 == 0:
            small.px[(x // 2, y // 2)] = col
    c.paste(small, 103, 29)
    return c


def main():
    os.makedirs(OUT, exist_ok=True)
    made = {}
    for i, look in enumerate(LOOKS):
        for face in FACES:
            made[f"dev-{i}-{face}"] = seated(developer(look, face))
    for name, col in CHAIR_COLORS.items():
        made[f"chair-{name}"] = chair(col)
    for v in range(4):
        made[f"desk-{v}"] = desk(v)
        made[f"desk-{v}-off"] = desk(v, lit_up=False)
    for n in (1, 2, 3):
        made[f"bubble-think-{n}"] = bubble("think", n)
    for kind in ("alert", "error", "done", "tired"):
        made[f"bubble-{kind}"] = bubble(kind)
    made["zzz"] = zzz()
    made["shelf"] = bookshelf()
    made["rack"] = rack()
    made["whiteboard"] = whiteboard()
    made["plant"] = big_plant()
    made["lamp"] = floor_lamp()
    made["cooler"] = cooler()
    made["coffee"] = coffee()
    made["meeting"] = meeting()
    made["sofa"] = sofa()
    made["floor"] = floor()
    made["wall-0"] = wall(0)
    made["wall-1"] = wall(1)
    portraits = {f"portrait-{i}-{face}": portrait(look, face) for i, look in enumerate(LOOKS) for face in FACES}
    for name in os.listdir(OUT):
        if name.endswith(".png") and name[:-4] not in made and name[:-4] not in portraits:
            os.remove(os.path.join(OUT, name))
    for name, canvas in made.items():
        canvas.image().save(os.path.join(OUT, f"{name}.png"), optimize=True)
    for name, canvas in portraits.items():
        canvas.image(PORTRAIT_SCALE).save(os.path.join(OUT, f"{name}.png"), optimize=True)
    print(f"wrote {len(made) + len(portraits)} sprites to {OUT}")
    if len(sys.argv) > 1:
        preview(made, sys.argv[1])


def preview(made, path):
    """An office as the app lays it out (1 px per art pixel, then scaled up): the wall, the floor,
    two teams with every face, free desks and props."""
    cell_w, cell_h, gap = 74, 82, 5
    w, h = 4 * cell_w * 2 + 3 * gap * 2 + 40, WALL_H + 2 * (cell_h + gap) + 20
    room = Image.new("RGBA", (w, h), rgba(BG))
    fl = made["floor"].image(1)
    for ty in range(WALL_H, h, FLOOR_H):
        for tx in range(0, w, FLOOR_W):
            room.alpha_composite(fl, (tx, ty))
    for i, tx in enumerate(range(0, w, WALL_W)):
        room.alpha_composite(made[f"wall-{i % 2}"].image(1), (tx, 0))
    chairs = list(CHAIR_COLORS)
    faces = ["thinking", "happy", "angry", "tired", "sleeping", "neutral"]
    k = 0
    for team in range(2):
        ox = 12 + team * (4 * cell_w + 3 * gap + 16)
        for r in range(2):
            for col in range(4):
                x, y = ox + col * (cell_w + gap), WALL_H + 8 + r * (cell_h + gap)
                if r == 1 and col == 3:
                    im = made["shelf" if team == 0 else "plant"].image(1)
                    room.alpha_composite(im, (x + (WS_W - im.width) // 2, y + WS_H - im.height))
                    continue
                if r == 1 and col == 2:
                    for layer in (f"chair-{chairs[team + 2]}", f"desk-{(col + team) % 4}-off"):
                        room.alpha_composite(made[layer].image(1), (x, y))
                    continue
                face = faces[k % len(faces)]
                for layer in (f"chair-{chairs[team]}", f"dev-{k % len(LOOKS)}-{face}", f"desk-{(col + r + team) % 4}"):
                    room.alpha_composite(made[layer].image(1), (x, y))
                k += 1
    props = Image.new("RGBA", (w, 64), rgba(BG))
    for tx in range(0, w, FLOOR_W):
        props.alpha_composite(fl.crop((0, 0, min(FLOOR_W, w - tx), 64)), (tx, 0))
    x = 4
    for name in ("rack", "whiteboard", "lamp", "cooler", "coffee", "meeting", "sofa"):
        im = made[name].image(1)
        props.alpha_composite(im, (x, 62 - im.height))
        x += im.width + 6
    sheet = Image.new("RGBA", (w, h + 70), rgba(BG))
    sheet.alpha_composite(room, (0, 0))
    sheet.alpha_composite(props, (0, h + 4))
    sheet = sheet.resize((sheet.width * 3, sheet.height * 3), Image.NEAREST)
    sheet.save(path)
    print(f"preview: {path}")


if __name__ == "__main__":
    main()
