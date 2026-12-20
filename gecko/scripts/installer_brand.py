"""Generate Inno Setup art from Cuqui's existing logo and onboarding font.

Nothing generated here belongs in the browser payload or source tree.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "webui" / "public"

ORANGE = (238, 136, 60, 255)
BLUE = (56, 77, 139)
WARM = (218, 154, 99)


def fit_logo(logo: Image.Image, size: int) -> Image.Image:
    result = logo.crop(logo.getbbox())
    result.thumbnail((size, size), Image.Resampling.LANCZOS)
    return result


def centered(canvas: Image.Image, image: Image.Image, x: int, y: int) -> None:
    canvas.alpha_composite(image, (x - image.width // 2, y - image.height // 2))


def halo(canvas: Image.Image, x: int, y: int, radius: int, color: tuple[int, int, int], opacity: int) -> None:
    layer = Image.new("RGBA", canvas.size)
    draw = ImageDraw.Draw(layer)
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=(*color, opacity))
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(radius * 0.52)))


def generate(output: Path, public: Path = PUBLIC) -> None:
    output.mkdir(parents=True, exist_ok=True)
    with Image.open(public / "cuqui-icon.png") as source:
        logo = source.convert("RGBA")
    font_path = public / "italianno" / "Italianno-Regular.ttf"
    font = ImageFont.truetype(str(font_path), 158)

    # The same warm script lettering and mascot used by first-run setup.
    hero = Image.new("RGBA", (900, 420))
    halo(hero, 450, 137, 145, BLUE, 105)
    halo(hero, 425, 133, 93, WARM, 65)
    centered(hero, fit_logo(logo, 238), 450, 135)
    draw = ImageDraw.Draw(hero)
    left, top, right, bottom = draw.textbbox((0, 0), "Cuqui", font=font)
    draw.text((450 - (right - left) / 2 - left, 264 - top), "Cuqui", font=font, fill=ORANGE)
    hero.save(output / "installer-hero.png")

    mark = Image.new("RGBA", (512, 512))
    halo(mark, 256, 256, 170, BLUE, 95)
    centered(mark, fit_logo(logo, 366), 256, 256)
    mark.save(output / "installer-mark.png")

    # Native restart-required/error pages retain their original controls.
    side = Image.new("RGBA", (328, 628))
    halo(side, 164, 314, 110, BLUE, 110)
    centered(side, fit_logo(logo, 176), 164, 300)
    side.save(output / "installer-side.png")

    icon = Image.new("RGBA", (256, 256))
    centered(icon, fit_logo(logo, 238), 128, 128)
    icon.save(output / "cuqui-setup.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    generate(parser.parse_args().output)
