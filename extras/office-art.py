#!/usr/bin/env python3
"""Agent Lens pixel office: every sprite is drawn here, pixel by pixel (original art, no asset
packs). Run it to rebuild mods/agent-lens/office/*.png:

    python3 extras/office-art.py            # writes the sprites
    python3 extras/office-art.py preview.png  # also writes a contact sheet to look at

The art grid is small (a desk is 32 x 30 art pixels). Each art pixel is written as a 6 x 6 block,
so the office shows it at 3 logical pixels: sharp on a 2x screen (1:1) and on a 1x one (exactly
half). Layers, back to front: chair, developer, desk (with the monitor's back, where the agent's
logo goes), bubble. Needs Pillow.
"""
import os
import sys

from PIL import Image

S = 6  # device pixels per art pixel
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "mods", "agent-lens", "office"))


def rgba(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def mix(a, b, t):
    """a blended toward b by t (0..1), both '#rrggbb'."""
    ca, cb = rgba(a), rgba(b)
    return "#%02x%02x%02x" % tuple(round(ca[i] * (1 - t) + cb[i] * t) for i in range(3))


INK = rgba("#0d0c0a")        # outlines
EYE = rgba("#1a1612")
LIP = rgba("#7a3a2e")
MOUTH = rgba("#3a1712")
TEETH = rgba("#f7f5f0")
BG = "#14130f"               # the theme's canvas, for mixing


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = {}

    def set(self, x, y, c):
        if c is None or not (0 <= x < self.w and 0 <= y < self.h):
            return
        if c[3] < 255 and (x, y) in self.px:  # see-through paint: blend onto what's there
            b, a = self.px[(x, y)], c[3] / 255
            self.px[(x, y)] = tuple(round(b[i] * (1 - a) + c[i] * a) for i in range(3)) + (b[3],)
        else:
            self.px[(x, y)] = c

    def rect(self, x0, y0, x1, y1, c):  # inclusive
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def row(self, y, x0, x1, c):
        self.rect(x0, y, x1, y, c)

    def dots(self, pts, c):
        for x, y in pts:
            self.set(x, y, c)

    def outline(self, c=INK):
        """Ink on every empty pixel that touches a drawn one (4 neighbours)."""
        add = [(x, y) for y in range(self.h) for x in range(self.w) if (x, y) not in self.px
               and any((x + dx, y + dy) in self.px for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
        for p in add:
            self.px[p] = c

    def image(self, scale=S):
        im = Image.new("RGBA", (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.px.items():
            im.putpixel((x, y), c)
        return im.resize((self.w * scale, self.h * scale), Image.NEAREST)

    def crop(self, x0, y0, w, h):
        out = Canvas(w, h)
        out.px = {(x - x0, y - y0): c for (x, y), c in self.px.items() if x0 <= x < x0 + w and y0 <= y < y0 + h}
        return out


# ── People ──────────────────────────────────────────────────────────────────────────────────

SKIN = {  # base, shade
    "s1": ("#f1c6a3", "#d6a17c"),
    "s2": ("#d99f74", "#bb8058"),
    "s3": ("#ad6f46", "#8c5434"),
    "s4": ("#83512f", "#663e22"),
}
HAIR = {  # base, highlight
    "black": ("#231e1a", "#3d342c"),
    "dark": ("#4a2f1e", "#64412a"),
    "brown": ("#6d4325", "#8d5932"),
    "auburn": ("#8a3a21", "#aa4f2d"),
    "blond": ("#cfa857", "#e6c578"),
    "gray": ("#9a968e", "#bcb8af"),
    "violet": ("#6f5fa8", "#8f80c6"),
}
SHIRT = {  # base, shade (the theme's accents, muted)
    "teal": ("#4e8f94", "#3a7075"),
    "amber": ("#c49233", "#9d7428"),
    "violet": ("#7a6cae", "#5f538e"),
    "coral": ("#c66a47", "#a15339"),
    "green": ("#3f9862", "#2f784c"),
    "blue": ("#5a7ebe", "#45649b"),
    "char": ("#57534c", "#45423b"),
}
# Eight people. Names are picked at random in the app and never imply a look.
LOOKS = [
    dict(skin="s2", hair="long", hc="black", shirt="teal"),
    dict(skin="s1", hair="short", hc="brown", shirt="coral", glasses="#3a2a22"),
    dict(skin="s3", hair="curly", hc="black", shirt="violet"),
    dict(skin="s4", hair="buzz", hc="black", shirt="green", beard=True),
    dict(skin="s1", hair="bun", hc="blond", shirt="blue"),
    dict(skin="s3", hair="short", hc="gray", shirt="char", glasses="#e0dccf"),
    dict(skin="s2", hair="pony", hc="auburn", shirt="amber"),
    dict(skin="s4", hair="bob", hc="violet", shirt="teal"),
]
FACES = ["neutral", "thinking", "happy", "angry", "tired", "sleeping"]


def head_rows(dy):
    """(y, x0, x1) for the head's skin, top to chin."""
    return [(2 + dy, 13, 18), (3 + dy, 12, 19)] + [(y + dy, 11, 20) for y in range(4, 11)] + [(11 + dy, 12, 19)]


def draw_hair_back(c, style, hc, dy):
    base, hi = rgba(HAIR[hc][0]), rgba(HAIR[hc][1])
    if style == "long":  # falls past the shoulders, in front of them (drawn after the body too)
        c.rect(9, 4 + dy, 10, 15, base)
        c.rect(21, 4 + dy, 22, 15, base)
        c.dots([(9, 6 + dy), (22, 8 + dy)], hi)
    if style == "pony":
        c.rect(21, 4 + dy, 23, 6 + dy, base)
        c.rect(22, 7 + dy, 24, 11 + dy, base)
        c.set(23, 12 + dy, base)
        c.dots([(23, 8 + dy), (23, 9 + dy)], hi)


def draw_body(c, look, pose, slump):
    sh, sd = rgba(SHIRT[look["shirt"]][0]), rgba(SHIRT[look["shirt"]][1])
    skin = rgba(SKIN[look["skin"]][0])
    sk_sh = rgba(SKIN[look["skin"]][1])
    y0 = 13 + slump
    c.row(y0, 9, 22, sh)                 # shoulders
    c.rect(8, y0 + 1, 23, 21, sh)        # torso (the monitor hides most of it)
    c.dots([(15, 12 + slump), (16, 12 + slump)], sk_sh)  # neck
    if pose == "up":                      # arms raised beside the head
        c.rect(7, 5, 9, y0, sh)
        c.rect(22, 5, 24, y0, sh)
        c.rect(9, 6, 9, y0, sd)
        c.rect(22, 6, 22, y0, sd)
        c.rect(7, 3, 9, 4, skin)
        c.rect(22, 3, 24, 4, skin)
        c.dots([(9, 4), (24, 4)], sk_sh)
    else:                                 # arms down to the desk
        c.rect(6, y0 + 1, 8, 18, sh)
        c.rect(23, y0 + 1, 25, 18, sh)
        c.rect(8, y0 + 2, 8, 18, sd)
        c.rect(23, y0 + 2, 23, 18, sd)
        c.rect(6, 19, 8, 20, skin)        # hands on the desk's far edge
        c.rect(23, 19, 25, 20, skin)
        c.dots([(8, 20), (25, 20)], sk_sh)


def draw_head(c, look, dy, skinset):
    skin, shade = rgba(SKIN[look["skin"]][0]), rgba(SKIN[look["skin"]][1])
    for y, x0, x1 in head_rows(dy):
        c.row(y, x0, x1, skin)
        for x in range(x0, x1 + 1):
            skinset.add((x, y))
        c.set(x1, y, shade)
    c.row(11 + dy, 13, 19, shade)
    if look["hair"] not in ("long", "bob", "curly"):
        c.dots([(10, 7 + dy), (10, 8 + dy)], skin)
        c.dots([(21, 7 + dy), (21, 8 + dy)], shade)
        skinset.update([(10, 7 + dy), (10, 8 + dy), (21, 7 + dy), (21, 8 + dy)])


def draw_hair_front(c, look, dy):
    style = look["hair"]
    base, hi = rgba(HAIR[look["hc"]][0]), rgba(HAIR[look["hc"]][1])
    if style in ("short", "pony", "bun"):
        c.row(2 + dy, 13, 18, base)
        c.row(3 + dy, 12, 19, base)
        c.row(4 + dy, 11, 20, base)
        c.dots([(11, 5 + dy), (12, 5 + dy), (13, 5 + dy), (14, 5 + dy), (19, 5 + dy), (20, 5 + dy), (11, 6 + dy), (20, 6 + dy)], base)
        c.dots([(14, 2 + dy), (15, 2 + dy), (13, 3 + dy), (16, 3 + dy)], hi)
        if style == "bun":
            c.row(0 + dy, 15, 16, base)
            c.row(1 + dy, 14, 17, base)
            c.set(15, 0 + dy, hi)
        if style == "pony":
            c.set(21, 5 + dy, rgba("#edb843"))  # hair tie
    elif style == "buzz":
        c.row(2 + dy, 13, 18, base)
        c.row(3 + dy, 12, 19, base)
        c.dots([(11, 4 + dy), (20, 4 + dy)], base)
        c.dots([(14, 2 + dy), (16, 3 + dy)], hi)
    elif style == "long":
        c.row(2 + dy, 13, 18, base)
        c.row(3 + dy, 12, 19, base)
        c.row(4 + dy, 11, 20, base)
        c.dots([(11, 5 + dy), (12, 5 + dy), (19, 5 + dy), (20, 5 + dy)], base)
        c.rect(11, 6 + dy, 11, 10 + dy, base)
        c.rect(20, 6 + dy, 20, 10 + dy, base)
        c.dots([(15, 2 + dy), (16, 2 + dy), (13, 3 + dy), (14, 4 + dy)], hi)
    elif style == "bob":
        c.row(1 + dy, 13, 18, base)
        c.row(2 + dy, 11, 20, base)
        c.row(3 + dy, 10, 21, base)
        c.row(4 + dy, 10, 21, base)
        c.rect(10, 5 + dy, 11, 10 + dy, base)
        c.rect(20, 5 + dy, 21, 10 + dy, base)
        c.dots([(10, 11 + dy), (21, 11 + dy)], base)
        c.dots([(14, 1 + dy), (12, 2 + dy), (13, 3 + dy), (11, 5 + dy)], hi)
    elif style == "curly":
        c.row(0 + dy, 13, 18, base)
        c.row(1 + dy, 11, 20, base)
        c.row(2 + dy, 10, 21, base)
        c.row(3 + dy, 9, 22, base)
        c.row(4 + dy, 9, 22, base)
        c.dots([(9, 5 + dy), (10, 5 + dy), (11, 5 + dy), (20, 5 + dy), (21, 5 + dy), (22, 5 + dy),
                (9, 6 + dy), (10, 6 + dy), (21, 6 + dy), (22, 6 + dy), (10, 7 + dy), (21, 7 + dy)], base)
        c.dots([(13, 1 + dy), (17, 1 + dy), (11, 2 + dy), (15, 2 + dy), (19, 2 + dy), (10, 4 + dy),
                (13, 3 + dy), (17, 3 + dy), (21, 4 + dy), (9, 6 + dy), (22, 6 + dy)], hi)
    if look.get("beard"):
        c.dots([(11, 9 + dy), (20, 9 + dy), (11, 10 + dy), (12, 10 + dy), (19, 10 + dy), (20, 10 + dy)], hi)
        c.row(11 + dy, 12, 19, hi)


def draw_face(c, face, dy, glasses, look):
    shade = rgba(SKIN[look["skin"]][1])
    lid = rgba(mix(SKIN[look["skin"]][1], "#1a1612", 0.45))
    brow = rgba(HAIR[look["hc"]][0]) if look["hc"] not in ("blond", "gray") else rgba("#6b5a46")
    by, ey, my = (5 if glasses else 6) + dy, 7 + dy, 10 + dy
    if face == "neutral":
        c.rect(14, ey, 14, ey + 1, EYE)
        c.rect(17, ey, 17, ey + 1, EYE)
        c.dots([(15, my), (16, my)], LIP)
    elif face == "thinking":  # looking up and to the side, one brow up
        c.dots([(15, ey), (18, ey)], EYE)
        c.dots([(13, by), (14, by), (17, by - 1), (18, by - 1)], brow)
        c.dots([(16, my), (17, my)], LIP)
    elif face == "happy":  # ^ ^ and an open smile
        c.dots([(13, ey + 1), (14, ey), (15, ey + 1), (16, ey + 1), (17, ey), (18, ey + 1)], EYE)
        c.dots([(14, my), (17, my), (15, my + 1), (16, my + 1)], MOUTH)
        c.dots([(15, my), (16, my)], TEETH)
    elif face == "angry":  # brows down to the middle, narrow eyes, teeth
        c.dots([(13, by - 1), (14, by), (18, by - 1), (17, by)], brow)
        c.dots([(14, ey + 1), (17, ey + 1)], EYE)
        c.dots([(14, my), (17, my)], MOUTH)
        c.dots([(15, my), (16, my)], TEETH)
    elif face == "tired":  # heavy lids, small eyes, mouth open
        c.dots([(13, ey), (14, ey), (17, ey), (18, ey)], lid)
        c.dots([(14, ey + 1), (17, ey + 1)], EYE)
        c.dots([(15, my), (16, my)], MOUTH)
    elif face == "sleeping":  # eyes shut
        c.dots([(13, ey + 1), (14, ey + 1), (17, ey + 1), (18, ey + 1)], lid)
        c.set(16, my, MOUTH)
    if glasses:
        fr = rgba(glasses)
        for ex in (14, 17):
            c.dots([(ex, ey - 1), (ex - 1, ey), (ex - 1, ey + 1), (ex + 1, ey), (ex + 1, ey + 1), (ex, ey + 2)], fr)
    _ = shade


def developer(look, face):
    c = Canvas(32, 30)
    dy = 1 if face in ("tired", "sleeping") else 0
    slump = 1 if face in ("tired", "sleeping") else 0
    pose = "up" if face == "happy" else "down"
    skinset = set()
    draw_hair_back(c, look["hair"], look["hc"], dy)
    draw_body(c, look, pose, slump)
    draw_head(c, look, dy, skinset)
    if look["hair"] == "long":  # the front locks fall over the shoulders
        draw_hair_back(c, "long", look["hc"], dy)
    draw_hair_front(c, look, dy)
    draw_face(c, face, dy, look.get("glasses"), look)
    if face == "tired":  # a sweat drop beside the head
        c.dots([(22, 4 + dy), (22, 5 + dy), (23, 5 + dy), (22, 6 + dy), (23, 6 + dy)], rgba("#93d2d6"))
        c.set(22, 5 + dy, rgba("#e8f6f7"))
    c.outline()
    # Painted over the finished figure (see-through, so they keep the skin underneath).
    if face == "happy":
        c.dots([(12, 9 + dy), (19, 9 + dy)], (240, 120, 130, 120))
    if face == "angry":
        for p in skinset:
            if c.px.get(p) not in (EYE, MOUTH, TEETH, INK):
                c.set(p[0], p[1], (229, 83, 75, 64))
        red = rgba("#e5534b")
        c.dots([(19, 1), (21, 1), (19, 3), (21, 3)], red)  # the anger mark, over the hair
    if face == "tired":
        c.dots([(13, 9 + dy), (14, 9 + dy), (17, 9 + dy), (18, 9 + dy)], (70, 40, 80, 70))
    return c


# The agent sheet's header shows the same person, head and shoulders: the developer cropped
# (x 7..24, y 0..15), saved at 4 device px per art pixel to show crisp at 2 px per art pixel.
PORTRAIT = (7, 0, 18, 16)
PORTRAIT_SCALE = 4


def portrait(look, face):
    return developer(look, face).crop(*PORTRAIT)


# ── Furniture ───────────────────────────────────────────────────────────────────────────────

# Chairs take the project's color (the same names as the project avatars).
CHAIR_COLORS = {"ansi6": "#22a99a", "ansi3": "#e3814f", "ansi4": "#5b8def", "ansi5": "#8b7cf6",
                "ansi2": "#3fae6a", "ansi1": "#d9649a", "plain": "#5b5850"}


def chair(color):
    c = Canvas(32, 30)
    base, shade, hi = rgba(mix(color, BG, 0.45)), rgba(mix(color, BG, 0.62)), rgba(mix(color, BG, 0.25))
    c.row(5, 10, 21, base)
    c.rect(9, 6, 22, 12, base)
    c.row(6, 10, 21, hi)
    c.rect(9, 7, 9, 12, shade)
    c.rect(22, 7, 22, 12, shade)
    c.rect(12, 8, 19, 11, rgba(mix(color, BG, 0.52)))  # cushion seam
    c.outline()
    return c


MON, MON_HI, MON_LO, PLATE = rgba("#3b3934"), rgba("#4d4a43"), rgba("#2d2b27"), rgba("#34322d")
TOP, TOP_HI, FRONT, FRONT_LO, LEG = rgba("#9b7752"), rgba("#b08c64"), rgba("#6f5338"), rgba("#5a432c"), rgba("#3e2f22")


def desk(variant):
    c = Canvas(32, 30)
    # The monitor's back, facing us; the agent's logo is shown on its plate (x 12..19, y 14..18).
    c.row(12, 10, 21, MON_HI)
    c.rect(9, 13, 22, 19, MON)
    c.row(20, 10, 21, MON_LO)
    c.rect(12, 14, 19, 18, PLATE)
    c.dots([(10, 13), (21, 13)], MON_HI)
    # Desk
    c.row(21, 1, 30, TOP_HI)
    c.rect(1, 22, 30, 23, TOP)
    c.rect(1, 24, 30, 26, FRONT)
    c.row(27, 1, 30, FRONT_LO)
    c.rect(2, 28, 3, 29, LEG)
    c.rect(28, 28, 29, 29, LEG)
    c.rect(21, 24, 21, 26, FRONT_LO)        # drawer
    c.dots([(25, 25), (26, 25)], rgba("#c8a874"))
    c.rect(15, 21, 16, 21, rgba("#2a2824"))  # stand
    c.row(22, 13, 18, rgba("#2a2824"))
    if variant in (0, 2):  # coffee
        x = 26 if variant == 0 else 2
        c.rect(x, 18, x + 1, 20, rgba("#e8e4da"))
        c.dots([(x, 18), (x + 1, 18)], rgba("#5a3a22"))
        c.set(x + 2, 19, rgba("#e8e4da"))
    if variant == 1:  # a small plant
        c.rect(2, 18, 4, 20, rgba("#b4643c"))
        c.row(18, 2, 4, rgba("#c9774d"))
        c.dots([(3, 14), (2, 15), (3, 15), (4, 15), (1, 16), (3, 16), (5, 16), (2, 17), (3, 17), (4, 17)], rgba("#4f9a5a"))
        c.dots([(3, 14), (4, 15), (2, 17)], rgba("#6dba73"))
    if variant == 2:  # papers
        c.rect(25, 19, 29, 20, rgba("#ece7dc"))
        c.dots([(26, 19), (27, 19), (28, 19)], rgba("#c9c3b6"))
    if variant == 3:  # books
        for i, col in enumerate(("#4e8f94", "#c49233", "#7a6cae")):
            c.rect(1 + i * 2, 15 + (i % 2), 2 + i * 2, 20, rgba(col))
            c.set(1 + i * 2, 17 + (i % 2), rgba(mix(col, "#ffffff", 0.35)))
    c.outline()
    return c


def bubble(kind, dots=3):
    c = Canvas(13, 11)
    fill = {"think": "#f7f5f0", "tired": "#f7f5f0", "alert": "#f08a5d", "error": "#e5534b", "done": "#4ad07f"}[kind]
    f = rgba(fill)
    c.row(0, 2, 10, f)
    c.rect(1, 1, 11, 5, f)
    c.row(6, 2, 10, f)
    c.dots([(3, 7), (4, 7), (2, 8)], f)  # tail, toward the head
    ink = rgba("#14130f")
    white = rgba("#ffffff")
    if kind == "think":
        c.dots([(4, 3), (6, 3), (8, 3)][:dots], ink)
    elif kind == "alert":
        c.rect(6, 1, 6, 3, white)
        c.set(6, 5, white)
    elif kind == "error":
        c.dots([(4, 1), (8, 1), (5, 2), (7, 2), (6, 3), (5, 4), (7, 4), (4, 5), (8, 5)], white)
    elif kind == "done":
        c.dots([(3, 3), (4, 4), (5, 5), (6, 4), (7, 3), (8, 2), (9, 1)], ink)
    elif kind == "tired":
        c.row(2, 3, 8, ink)
        c.row(4, 3, 8, ink)
        c.dots([(3, 3), (8, 3), (9, 3)], ink)
        c.set(4, 3, rgba("#e5534b"))
    c.outline()
    return c


def zzz():
    c = Canvas(12, 11)
    z = rgba("#c1b5e8")
    c.row(0, 6, 10, z)
    c.dots([(9, 1), (8, 2), (7, 3)], z)
    c.row(4, 6, 10, z)
    c.row(6, 2, 4, z)
    c.set(3, 7, z)
    c.row(8, 2, 4, z)
    c.outline()
    return c


def plant():
    c = Canvas(16, 24)
    pot, pot_hi, rim = rgba("#a85c37"), rgba("#c47149"), rgba("#8c4b2c")
    c.rect(4, 16, 11, 22, pot)
    c.row(16, 3, 12, rim)
    c.rect(5, 17, 5, 21, pot_hi)
    leaf, leaf_hi, leaf_lo = rgba("#4f9a5a"), rgba("#73c07a"), rgba("#3a7a46")
    shape = {1: (7, 8), 2: (6, 9), 3: (4, 10), 4: (3, 12), 5: (2, 13), 6: (2, 13), 7: (1, 14),
             8: (2, 13), 9: (1, 14), 10: (2, 13), 11: (3, 12), 12: (4, 11), 13: (5, 10), 14: (6, 9), 15: (7, 8)}
    for y, (x0, x1) in shape.items():
        c.row(y, x0, x1, leaf)
    c.dots([(7, 1), (5, 3), (9, 4), (3, 6), (11, 7), (6, 8), (2, 9), (12, 10), (8, 11), (4, 12)], leaf_hi)
    c.dots([(8, 3), (4, 5), (10, 6), (7, 9), (3, 10), (11, 12), (6, 13), (9, 14)], leaf_lo)
    c.outline()
    return c


def cooler():
    c = Canvas(12, 26)
    water, water_hi = rgba("#7fc4c9"), rgba("#b4e2e5")
    c.rect(3, 1, 8, 7, water)
    c.rect(4, 2, 4, 6, water_hi)
    c.row(0, 4, 7, rgba("#5a9ea3"))
    body, body_lo = rgba("#d9d4c8"), rgba("#b3ad9f")
    c.rect(2, 8, 9, 24, body)
    c.rect(9, 9, 9, 24, body_lo)
    c.rect(4, 11, 7, 12, rgba("#3b3934"))
    c.dots([(4, 13), (7, 13)], rgba("#e5534b"))
    c.row(24, 2, 9, body_lo)
    c.outline()
    return c


def shelf():
    c = Canvas(22, 26)
    wood, wood_lo = rgba("#7a5b3c"), rgba("#5f4630")
    c.rect(1, 1, 20, 24, wood_lo)
    c.rect(2, 2, 19, 23, rgba("#2c241c"))
    for y in (8, 15):
        c.row(y, 2, 19, wood)
    c.row(1, 1, 20, wood)
    c.row(24, 1, 20, wood)
    cols = ["#4e8f94", "#c49233", "#7a6cae", "#c66a47", "#3f9862", "#5a7ebe", "#d9d4c8"]
    i = 0
    for top, bottom in ((2, 7), (9, 14), (16, 23)):
        x = 3
        while x < 18:
            w = 1 + (i % 2)
            h = (bottom - top) - (i % 3)
            c.rect(x, bottom - h + 1, x + w - 1, bottom, rgba(cols[i % len(cols)]))
            x += w + (1 if i % 4 == 3 else 0)
            i += 1
    c.outline()
    return c


def main():
    os.makedirs(OUT, exist_ok=True)
    made = {}
    for i, look in enumerate(LOOKS):
        for face in FACES:
            made[f"dev-{i}-{face}"] = developer(look, face)
    for name, col in CHAIR_COLORS.items():
        made[f"chair-{name}"] = chair(col)
    for v in range(4):
        made[f"desk-{v}"] = desk(v)
    for n in (1, 2, 3):
        made[f"bubble-think-{n}"] = bubble("think", n)
    for kind in ("alert", "error", "done", "tired"):
        made[f"bubble-{kind}"] = bubble(kind)
    made["zzz"] = zzz()
    made["plant"] = plant()
    made["cooler"] = cooler()
    made["shelf"] = shelf()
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
    """Every person with every face at a desk, on the theme's canvas color."""
    cell_w, cell_h = 34 * S, 36 * S
    sheet = Image.new("RGBA", (cell_w * len(FACES), cell_h * (len(LOOKS) + 1)), rgba(BG))
    chairs = list(CHAIR_COLORS)
    for li in range(len(LOOKS)):
        for fi, face in enumerate(FACES):
            x, y = fi * cell_w + S, li * cell_h + 4 * S
            for layer in (f"chair-{chairs[li % len(chairs)]}", f"dev-{li}-{face}", f"desk-{(li + fi) % 4}"):
                im = made[layer].image()
                sheet.alpha_composite(im, (x, y))
            bub = {"thinking": "bubble-think-3", "happy": "bubble-done", "angry": "bubble-alert", "tired": "bubble-tired", "sleeping": "zzz"}.get(face)
            if bub:
                sheet.alpha_composite(made[bub].image(), (x + 20 * S, max(0, y - 4 * S)))
    y = len(LOOKS) * cell_h + 2 * S
    x = S
    for layer in ("chair-ansi6", "desk-1"):
        sheet.alpha_composite(made[layer].image(), (x, y))
    for name in ("plant", "cooler", "shelf", "bubble-error"):
        x += 34 * S
        sheet.alpha_composite(made[name].image(), (x, y))
    sheet.save(path)
    print(f"preview: {path}")


if __name__ == "__main__":
    main()
