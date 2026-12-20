# Lays the black-and-white drumstick into the cleared centre of the QR (matrix.json from make-qr.mjs) → PNG + SVG.
#   python3 -I compose-qr.py [icon.png]
import json, sys, base64, io
from pathlib import Path
from PIL import Image, ImageDraw
here = Path(__file__).parent
d = json.load(open(here / 'matrix.json')); n = d['n']; rows = d['rows']
icon = Image.open(sys.argv[1] if len(sys.argv) > 1 else here / 'drumstick-bw.png').convert('L')
M, Q = 40, 4
size = (n + 2 * Q) * M
box = max(7, int(n * 0.26) | 1); b0 = (n - box) // 2
cleared = lambda x, y: b0 <= x < b0 + box and b0 <= y < b0 + box
img = Image.new('L', (size, size), 255); dr = ImageDraw.Draw(img)
for y in range(n):
    for x in range(n):
        if rows[y][x] and not cleared(x, y):
            dr.rectangle([(x + Q) * M, (y + Q) * M, (x + Q + 1) * M - 1, (y + Q + 1) * M - 1], fill=0)
inner = int(box * M * 0.86)
icon.thumbnail((inner, inner), Image.LANCZOS)
cx = (b0 + Q) * M + (box * M - icon.width) // 2; cy = (b0 + Q) * M + (box * M - icon.height) // 2
img.paste(icon, (cx, cy))
img.save(here / 'qr.png')
buf = io.BytesIO(); icon.save(buf, 'PNG'); b64 = base64.b64encode(buf.getvalue()).decode()
path = ''.join(f'M{x+Q} {y+Q}h1v1h-1z' for y in range(n) for x in range(n) if rows[y][x] and not cleared(x, y))
S = n + 2 * Q
(here / 'qr.svg').write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {S} {S}" width="1200" height="1200" shape-rendering="crispEdges">'
    f'<rect width="{S}" height="{S}" fill="#fff"/><path d="{path}" fill="#000"/>'
    f'<image x="{cx/M}" y="{cy/M}" width="{icon.width/M}" height="{icon.height/M}" href="data:image/png;base64,{b64}"/></svg>')
print('ok', img.size)
