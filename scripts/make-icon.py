"""Draws scripts/organizeme.ico: the letters OM on the leather cover of the book.

Run it with: python scripts/make-icon.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

COVER, EDGE, PAPER, STITCH = '#5A3B2A', '#3B2619', '#FBF5E8', '#C9A77C'
SIZE = 1024
out = Path(__file__).with_name('organizeme.ico')

img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
d = ImageDraw.Draw(img)
pad, radius = 48, 190
d.rounded_rectangle([pad, pad, SIZE - pad, SIZE - pad], radius, fill=EDGE)
d.rounded_rectangle([pad + 28, pad + 28, SIZE - pad - 28, SIZE - pad - 28], radius - 20, fill=COVER)
# the stitching of the cover
d.rounded_rectangle([pad + 78, pad + 78, SIZE - pad - 78, SIZE - pad - 78], radius - 60, outline=STITCH, width=10)

font = ImageFont.truetype('C:/Windows/Fonts/georgiab.ttf', 340)
text = 'OM'
box = d.textbbox((0, 0), text, font=font)
x = (SIZE - (box[2] - box[0])) / 2 - box[0]
y = (SIZE - (box[3] - box[1])) / 2 - box[1]
d.text((x, y), text, font=font, fill=PAPER)

img.save(out, sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)])
print('wrote', out)
