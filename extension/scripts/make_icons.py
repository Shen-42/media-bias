"""Draw the toolbar and store icons (16/32/48/128 px) into public/icons/.

A rounded square with three text lines, the middle one highlighted: a labeled sentence.
Drawn at 8x and downsampled. Needs Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
BG, LINE, MARK = (32, 52, 84), (214, 222, 235), (255, 196, 61)


def draw(size: int) -> Image.Image:
    s = size * 8
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.22, fill=BG)
    h, x0, x1 = s * 0.12, s * 0.2, s * 0.8
    for y, color, end in ((0.24, LINE, x1), (0.44, MARK, x1), (0.64, LINE, s * 0.6)):
        d.rounded_rectangle([x0, s * y, end, s * y + h], radius=h / 2, fill=color)
    return im.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for n in (16, 32, 48, 128):
        draw(n).save(OUT / f"icon-{n}.png")
