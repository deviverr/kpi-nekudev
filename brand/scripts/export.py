"""Build web icons from brand/export/*.png (run after the Aseprite export). Requires Pillow."""
from PIL import Image
import json, os

B = os.path.join(os.path.dirname(__file__), '..', 'export')
P = os.path.join(os.path.dirname(__file__), '..', '..', 'public')
BG = (18, 19, 22, 255)

def on_bg(src, size, pad=0):
    im = Image.open(src).convert('RGBA')
    inner = size - 2 * pad
    im = im.resize((inner, inner), Image.NEAREST)
    out = Image.new('RGBA', (size, size), BG)
    out.alpha_composite(im, (pad, pad))
    return out

logo32 = Image.open(os.path.join(B, 'logo-32.png')).convert('RGBA')
# favicon.ico (16 + 32)
logo32.save(os.path.join(P, 'favicon.ico'), sizes=[(16, 16), (32, 32)])
on_bg(os.path.join(B, 'logo-32.png'), 180, 18).convert('RGB').save(os.path.join(P, 'apple-touch-icon.png'))
Image.open(os.path.join(B, 'logo-192.png')).save(os.path.join(P, 'icon-192.png'))
Image.open(os.path.join(B, 'logo-512.png')).save(os.path.join(P, 'icon-512.png'))
on_bg(os.path.join(B, 'logo-32.png'), 512, 96).save(os.path.join(P, 'icon-maskable-512.png'))

# SVG: one <rect> per horizontal run of same-colour pixels.
w, h = logo32.size
rects = []
for y in range(h):
    x = 0
    while x < w:
        c = logo32.getpixel((x, y))
        if c[3] == 0:
            x += 1; continue
        x0 = x
        while x < w and logo32.getpixel((x, y)) == c: x += 1
        rects.append(f'<rect x="{x0}" y="{y}" width="{x - x0}" height="1" fill="#{c[0]:02x}{c[1]:02x}{c[2]:02x}"/>')
svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" shape-rendering="crispEdges">' + ''.join(rects) + '</svg>\n'
open(os.path.join(P, 'icon.svg'), 'w').write(svg)
open(os.path.join(B, 'logo.svg'), 'w').write(svg)

# Sprite sheet for the site.
os.makedirs(os.path.join(P, 'cat'), exist_ok=True)
Image.open(os.path.join(B, 'cwat-sheet.png')).save(os.path.join(P, 'cat', 'cwat.png'), optimize=True)
print('icons ok,', len(rects), 'svg rects')
