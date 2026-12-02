#!/usr/bin/env python3
"""Build the primary Santify Me! poster and the alternate outlined wordmarks."""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "assets" / "fonts"
OUT_DIR = ROOT / "public" / "art"

INK = "#252525"
RED = "#C62828"
PINE = "#164A35"
GOLD = "#E8B44F"
CREAM = "#FFF5E4"


def text_outlines(font_path: Path, text: str, x: float, baseline: float, scale: float) -> tuple[str, float]:
    font = TTFont(font_path)
    cmap = font.getBestCmap()
    hmtx = font["hmtx"]
    glyph_set = font.getGlyphSet()
    cursor = x
    outlines: list[str] = []
    for char in text:
        name = cmap[ord(char)]
        # Each glyph needs its own transform: italic script glyphs have wide
        # side bearings, and a single shared pen would stack them on top of each other.
        pen = SVGPathPen(glyph_set)
        transform = TransformPen(pen, (scale, 0, 0, -scale, cursor, baseline))
        glyph_set[name].draw(transform)
        outlines.append(pen.getCommands())
        cursor += hmtx[name][0] * scale
    return " ".join(outlines), cursor - x


def lettering(font, text, box, colour):
    """Fit outlined lettering to a box using its actual ink bounds and aspect ratio."""
    from fontTools.pens.boundsPen import BoundsPen
    from fontTools.svgLib.path import parse_path

    path, _ = text_outlines(FONTS / font, text, 0, 0, 1)
    bounds = BoundsPen(None)
    parse_path(path, bounds)
    left, top, right, bottom = bounds.bounds
    x, y, width, height = box
    scale = min(width / (right - left), height / (bottom - top))
    dx = x + (width - (right - left) * scale) / 2 - left * scale
    dy = y + (height - (bottom - top) * scale) / 2 - top * scale
    return f'<path transform="translate({dx:.3f} {dy:.3f}) scale({scale:.6f})" d="{path}" fill="{colour}"/>'


def wordmark_options():
    serif = "playfair-italic.woff2"
    script = "greatvibes.woff2"
    # Broad folded satin ribbon, with clear lettering at camera-screen sizes.
    ribbon = f"""
<g stroke="{INK}" stroke-width="3" stroke-linejoin="round">
<path fill="{PINE}" d="M77 56 L12 62 L32 88 L13 114 L85 107 Z M405 54 L469 44 L453 73 L472 94 L399 105 Z"/>
<path fill="{RED}" d="M55 37 Q218 5 426 30 L433 87 Q229 62 62 96 Z"/>
<path fill="#9E1F1F" d="M62 96 L83 104 L81 92 Z M432 87 L403 101 L406 84 Z"/></g>
<g transform="rotate(-2 240 56)">{lettering(serif, 'Santa-ify Me!', (87, 28, 309, 51), CREAM)}</g>"""
    # A compact two-line seal with gold rules either side of the script signature.
    seal = f"""
<path fill="{CREAM}" stroke="{PINE}" stroke-width="4" d="M31 63 Q43 19 116 16 Q240 -1 364 16 Q436 19 449 63 Q436 112 367 119 Q240 137 111 119 Q44 113 31 63Z"/>
{lettering(serif, 'Santa-ify', (73, 18, 334, 60), RED)}
{lettering(script, 'Me!', (182, 80, 116, 42), PINE)}
<path stroke="{GOLD}" stroke-width="3" d="M87 95 Q125 102 177 101 M303 101 Q356 101 393 95"/>"""
    # Single rising brush signature with a comet-like snow trail.
    comet = f"""
<g transform="rotate(-4 241 64)">
{lettering(script, 'Santa-ify Me!', (35, 18, 390, 84), PINE)}
<path fill="{RED}" d="M67 96 C152 124 264 91 369 105 C262 81 163 112 67 96Z"/>
</g>
<g fill="{GOLD}" stroke="{INK}" stroke-width="1.8" stroke-linejoin="round">
<path d="M438 5 Q439 19 451 20 Q440 23 439 36 Q436 24 425 23 Q437 20 438 5Z"/>
<path d="M458 29 L460 36 L467 38 L460 40 L458 47 L456 40 L450 38 L456 36Z"/></g>"""
    for name, height, body in [('ribbon', 123, ribbon), ('seal', 137, seal), ('comet', 127, comet)]:
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 {height}" '
            f'width="480" height="{height}" role="img" aria-label="Santa-ify Me!">{body}</svg>\n'
        )



# Original cut-paper glyphs on a 60-unit cap height. Unequal shoulders and
# shallow notches survive at a small display size without distress textures.
CUT_GLYPHS = {
    'S': (49, 'M46 3 L43 19 Q34 12 23 14 Q14 15 18 21 L34 26 Q50 30 47 43 L44 54 Q29 65 3 56 L5 39 Q16 48 28 46 Q34 44 29 40 L12 35 Q-2 30 2 15 L8 6 Q24 -3 46 3Z'),
    'A': (49, 'M1 59 L13 12 L18 1 L35 0 L50 59 L32 60 L30 48 L18 49 L16 60Z M21 36 L28 35 L24 18Z'),
    'N': (49, 'M2 60 L1 3 L18 1 L34 30 L31 1 L47 0 L49 58 L33 60 L17 33 L19 59Z'),
    'T': (48, 'M1 3 L47 0 L46 16 L32 17 L35 59 L15 60 L16 18 L0 20Z'),
    'I': (20, 'M1 3 L20 0 L18 59 L2 60Z'),
    'F': (42, 'M1 2 L42 0 L40 16 L19 16 L19 25 L36 23 L35 39 L19 40 L18 59 L1 60Z'),
    'Y': (48, 'M0 3 L18 0 L26 22 L33 1 L50 0 L34 37 L34 59 L15 60 L17 38Z'),
    'M': (59, 'M1 59 L3 1 L20 0 L31 23 L43 2 L57 0 L60 59 L42 60 L41 30 L32 46 L28 46 L17 31 L19 58Z'),
    'E': (43, 'M1 4 L42 0 L40 16 L19 17 L19 24 L35 23 L34 36 L19 38 L19 44 L42 42 L43 58 L1 60Z'),
    '!': (20, 'M0 2 L20 0 L15 39 L4 41Z M1 48 L14 45 L19 51 L16 60 L4 61 L0 56Z'),
    'a': (43, 'M3 20 Q18 11 36 16 L40 21 L42 58 L27 60 L25 54 Q18 62 8 59 Q-1 57 1 44 Q3 32 24 31 Q26 23 6 31Z M25 40 Q14 40 15 46 Q17 51 25 45Z'),
    'n': (45, 'M1 18 L17 15 L18 22 Q27 11 37 16 Q43 18 43 29 L44 59 L27 60 L26 34 Q25 26 18 33 L19 59 L2 60Z'),
    't': (33, 'M8 9 L23 5 L23 20 L33 19 L31 32 L23 32 L24 44 Q24 50 32 45 L32 58 Q11 66 8 51 L7 33 L1 34 L0 21 L8 20Z'),
    'i': (18, 'M0 8 L6 0 L16 1 L19 10 L12 16 L2 15Z M2 22 L18 19 L17 59 L2 60Z'),
    'f': (32, 'M7 60 L7 32 L0 33 L1 21 L7 20 Q4 -2 32 0 L31 13 Q21 10 22 20 L31 19 L30 31 L22 32 L24 58Z'),
    'y': (44, 'M0 19 L17 16 L23 39 L29 17 L45 15 L30 62 Q25 78 6 75 L5 62 Q16 64 17 55Z'),
    'e': (41, 'M40 39 L16 44 Q18 52 36 44 L38 56 Q21 65 9 58 Q-2 52 1 35 Q4 16 22 15 Q40 12 41 30Z M15 35 L27 32 Q27 24 21 26 Q17 26 15 35Z'),
}


def cut_line(text, colours, bounce, angles, gap=3):
    cursor, paths = 0, []
    for i, char in enumerate(text):
        width, path = CUT_GLYPHS[char]
        paths.append(f'<path transform="translate({cursor} {bounce[i]}) rotate({angles[i]} {width/2} 30)" '
                     f'fill="{colours[i % len(colours)]}" fill-rule="evenodd" d="{path}"/>')
        cursor += width + gap
    return ''.join(paths)


def poster_trim():
    # A small holly sprig crowns the S. The striped cane tucks into the open
    # corner beside the lower panel, leaving both lines of type unobstructed.
    return f"""
<g transform="translate(32 15) rotate(-8)">
  <path fill="{PINE}" d="M0 0 Q-10 -16 -32 -18 L-27 -10 L-34 -9 L-23 -4 L-26 -1 Q-11 4 0 0Z
    M1 -1 Q0 -16 17 -29 L16 -20 L22 -20 L16 -12 L21 -12 Q14 -2 1 -1Z"/>
  <path fill="none" stroke="{CREAM}" stroke-width="1.5" d="M-24 -13 L-5 -2 M13 -21 L4 -6"/>
  <g fill="{RED}"><circle cx="-3" cy="1" r="5"/><circle cx="5" cy="-4" r="4.7"/><circle cx="6" cy="4" r="4.5"/></g>
  <path fill="{CREAM}" d="M-5 -1 l2 -1 1 2 -2 1Z M3 -6 l2 -1 1 2 -2 1Z"/>
</g>
<g transform="translate(301 124) rotate(18)" fill="none" stroke-linecap="round">
  <path d="M0 37 V1 C0 -13 18 -14 18 0" stroke="{INK}" stroke-width="10"/>
  <path d="M0 37 V1 C0 -13 18 -14 18 0" stroke="{CREAM}" stroke-width="7"/>
  <path d="M0 37 V1 C0 -13 18 -14 18 0" stroke="{RED}" stroke-width="7" stroke-dasharray="6 6" stroke-linecap="butt"/>
</g>
<g transform="translate(255 -2)" stroke="{GOLD}" stroke-width="2.4" stroke-linecap="round">
  <path d="M0 -10 V10 M-9 -5 L9 5 M-9 5 L9 -5 M-3 -7 L0 -4 L3 -7 M-3 7 L0 4 L3 7"/>
</g>
<path fill="{GOLD}" d="M65 5 l2 4 4 1 -4 2 -2 4 -1 -4 -4 -2 4 -1Z"/>
"""


def cut_wordmarks():
    caps = cut_line('SANTIFY', [RED], [3, 0, 2, -2, 1, -2, 0], [-5, 2, -2, 3, -3, 2, 5])
    reply = cut_line('ME!', [PINE], [1, -2, -3], [-3, 1, 6])
    lower = cut_line('Santify', [PINE], [0, -1, -4, -1, -5, -4, -6], [-5, 2, -3, 4, -2, 4, 2])
    small_reply = cut_line('Me!', [RED], [0, -2, -5], [-4, 2, 6])
    cream_reply = cut_line('ME!', [CREAM], [1, 0, -2], [-2, 1, 4])
    designs = [
        ('woodcut', 492, 95, f'<g transform="translate(8 18)">{caps}</g>'
         f'<g transform="translate(352 15)">{reply}</g>'),
        ('paper-cut', 442, 106, f'<g transform="translate(8 15)">{lower}</g>'
         f'<g transform="translate(308 17) rotate(-5)">{small_reply}</g>'),
        ('poster', 366, 208, f'<g transform="translate(12 22)">{poster_trim()}<g transform="translate(12 24) rotate(-3)">{caps}</g>'
         f'<path fill="{PINE}" d="M60 105 L275 86 L268 155 L70 177Z"/>'
         f'<g transform="translate(101 105) rotate(-5) scale(1.03 .96)">{cream_reply}</g>'
         f'<path fill="{GOLD}" d="M39 116 L42 128 L55 131 L43 136 L40 148 L36 136 L24 133 L36 128Z '
         'M294 86 L297 95 L306 97 L298 101 L296 110 L292 101 L284 99 L292 95Z"/></g>'),
    ]
    for name, w, h, body in designs:
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" '
            f'role="img" aria-label="Santify Me!">{body}</svg>\n'
        )
        (OUT_DIR / f'wordmark-{name}.svg').write_text(svg)
        if name == 'poster':
            (OUT_DIR / 'wordmark.svg').write_text(svg)


if __name__ == "__main__":
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    wordmark_options()
    cut_wordmarks()
