#!/usr/bin/env python3
"""ARCLATCH — deterministic screenshot post-processing (Rev 1).

Replaces the pngquant step Gemini prescribed (pngquant is not installed
and apt has no package for it) with an equivalent deterministic pipeline
built on Pillow, which is installed:

  quantize <in.png> <out.png>
      256-color perceptual palette via libimagequant (the same engine as
      pngquant — Pillow here is compiled with it, verified via
      PIL.features.check('libimagequant')) + Floyd-Steinberg dither,
      then oxipng -o max --strip all. Fully deterministic: same input
      bytes -> same output bytes. Rev 6 used Pillow MEDIANCUT + FS
      dither (~80-105 KiB), but that risks speckle/grain noise across
      smooth gradients (sunlight, lantern glow, soft shadows) and
      accent-color palette starvation (256 slots mostly eaten by beige
      gravel, brown loam, parchment). libimagequant allocates the palette
      perceptually, so accent colours survive and gradients stay clean;
      with 150+ KiB of unused budget per frame we no longer squeeze to
      ~100 KiB — expect ~160-225 KiB after oxipng.

  jpeg444 <in.png> <out.jpg> <quality>
      4:4:4 chroma-preserved JPEG (subsampling=0) — no 4:2:0 softening
      of thin hotbar icons / serif numerals / dark outlines on the cover.
      Used only if the quantized PNG still exceeds the 215 KiB soft target.

Usage is from scripts/capture.mjs (execFileSync). Prints the output size
in bytes on stdout so the caller can gate on it.
"""
import os
import subprocess
import sys

OXIPNG = '/home/hatch/bin/oxipng'


def quantize(src, dst):
    from PIL import Image
    im = Image.open(src).convert('RGB')
    q = im.quantize(colors=256, method=Image.Quantize.LIBIMAGEQUANT,
                    dither=Image.Dither.FLOYDSTEINBERG)
    q.save(dst, optimize=True)
    subprocess.run([OXIPNG, '-o', 'max', '--strip', 'all', dst],
                   check=True, capture_output=True)
    print(os.path.getsize(dst))


def jpeg444(src, dst, quality):
    from PIL import Image
    im = Image.open(src).convert('RGB')
    im.save(dst, 'JPEG', quality=int(quality), subsampling=0, optimize=True)
    print(os.path.getsize(dst))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'quantize':
        quantize(sys.argv[2], sys.argv[3])
    elif cmd == 'jpeg444':
        jpeg444(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        raise SystemExit(f'unknown command {cmd}')
