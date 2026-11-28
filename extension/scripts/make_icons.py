"""Draw the toolbar and store icons (16/32/48/128 px) into public/icons/.

A dark rounded square with one line of "text" and the amber underline the extension draws
under a matched phrase.
Drawn at 8x and downsampled. Needs Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public" / "icons"
BG, LINE, MARK = (29, 29, 31), (255, 255, 255), (245, 166, 35)


def draw(size: int) -> Image.Image:
    s = size * 8
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.22, fill=BG)
    x0, x1 = s * 0.22, s * 0.78
    text, under = s * 0.18, s * 0.07
    d.rounded_rectangle([x0, s * 0.36, x1, s * 0.36 + text], radius=text / 2, fill=LINE)
    d.rounded_rectangle([x0, s * 0.59, x1, s * 0.59 + under], radius=under / 2, fill=MARK)
    return im.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for n in (16, 32, 48, 128):
        draw(n).save(OUT / f"icon-{n}.png")
