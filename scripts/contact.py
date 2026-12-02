#!/usr/bin/env python3
"""ARCLATCH — judge-layout contact-sheet preview.

Builds the judge's view of the 4 screenshots: the cover fitted inside
768x480 on top, the other three in a row beneath it, each in a 256x160
cell, never enlarged. Used by scripts/capture.mjs to self-audit thumbnail
legibility before calling Gemini.

Usage: contact.py <cover.png> <shot2.png> <shot3.png> <shot4.png> <out.jpg>
"""
import sys
from PIL import Image

COVER_W, COVER_H = 768, 480
CELL_W, CELL_H = 256, 160

def fit(im, w, h):
    im = im.copy()
    im.thumbnail((w, h), Image.LANCZOS)
    return im

def main():
    cover, s2, s3, s4, out = sys.argv[1:6]
    sheet = Image.new('RGB', (COVER_W, COVER_H + CELL_H), (11, 14, 20))
    c = fit(Image.open(cover).convert('RGB'), COVER_W, COVER_H)
    sheet.paste(c, ((COVER_W - c.width) // 2, (COVER_H - c.height) // 2))
    for i, path in enumerate((s2, s3, s4)):
        cell = fit(Image.open(path).convert('RGB'), CELL_W, CELL_H)
        sheet.paste(cell, (i * CELL_W + (CELL_W - cell.width) // 2,
                          COVER_H + (CELL_H - cell.height) // 2))
    sheet.save(out, 'JPEG', quality=88)
    print(out)

if __name__ == '__main__':
    main()
