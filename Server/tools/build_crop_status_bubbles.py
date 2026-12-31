"""Bake the crop status atlas from dedicated miniatures, not inventory icons."""
import argparse
from pathlib import Path
import re

from PIL import Image, ImageChops, ImageDraw, ImageFilter




SERVER = Path(__file__).resolve().parents[1]
ASSETS = SERVER / "assets/textures"
OUTPUT = ASSETS / "ui/farm/home/crops/crop_status_bubbles_sheet.png"
SCRIPTS = SERVER.parent / "Web/assets/scripts"
ITEM_CONFIG = SCRIPTS / "config/ItemConfig.ts"
IMAGE_CACHE = SCRIPTS / "utils/ImageCache.ts"
SIZE = (60, 56)
SCALE = 12
RASTER_SIZE = (120, 112)
COLS = 8
STRIDE = (128, 120)
INSET = 4
ID_START = "// BEGIN GENERATED CROP HARVEST BUBBLE IDS"
ID_END = "// END GENERATED CROP HARVEST BUBBLE IDS"


def make_skin(harvest: bool) -> Image.Image:
    mask = Image.new("L", tuple(side * SCALE for side in SIZE))
    draw = ImageDraw.Draw(mask)

    def px(x: float, y: float) -> tuple[int, int]:
        return round((x + 30) * SCALE), round((24 - y) * SCALE)

    if harvest:
        draw.ellipse((*px(-21, 21), *px(21, -21)), fill=255)
        tail = [(-17, -11), (-22, -23.8), (-21, -24.5), (-8, -18)]
    else:
        draw.rounded_rectangle((*px(-26, 19), *px(26, -19)), 14 * SCALE, fill=255)
        tail = [(-15, -15), (-17, -24.5), (-16, -25), (-5, -18)]
    draw.polygon([px(x, y) for x, y in tail], fill=255)

    # Merge the body and tail before stroking to avoid a seam across the tip.
    radius = round(0.6 * SCALE)
    border = mask.filter(ImageFilter.MaxFilter(2 * radius + 1))
    inside = mask.filter(ImageFilter.MinFilter(2 * radius + 1))
    shadow = Image.new("L", mask.size)
    shadow.paste(border, (0, round(2.8 * SCALE)))
    image = Image.new("RGBA", mask.size)
    image.paste((78, 105, 121, 66), mask=shadow)
    image.paste((90, 53, 33, 255), mask=border)
    # Lift the white face slightly to leave a blue crescent inside the
    # bottom outline. The tip inherits this highlight from the same mask.
    face = Image.new("L", mask.size)
    face.paste(inside, (0, -round(2.6 * SCALE)))
    image.paste((199, 229, 244, 255), mask=inside)
    image.paste((255, 253, 249, 255), mask=ImageChops.multiply(inside, face))
    return image.resize(RASTER_SIZE, Image.Resampling.LANCZOS)


# Source artwork layout is independent of seed ordering. Last two are alternates.
ICON_ROWS = (
    "wheat corn tomato carrot lettuce pumpkin",
    "banana strawberry apple cherry potato cucumber",
    "sweetPotato spinach pea asparagus rhubarb fennel",
    "artichoke eggplant sweetPepper watermelon okra peanut",
    "broccoli beetroot turnip celery ginger kale",
    "chineseCabbage garlic leek brusselsSprouts",
)


def get_crop_icons() -> dict[str, Image.Image]:
    definitions = re.findall(
        r"^  \w+: \{\n(.*?)^  \},", ITEM_CONFIG.read_text(encoding="utf-8-sig"),
        re.MULTILINE | re.DOTALL,
    )
    ids: list[str] = []
    for item in definitions:
        if re.search(r"^    isCrop: true,", item, re.MULTILINE):
            match = re.search(r'^    cropId: "(\w+)",', item, re.MULTILINE)
            if not match:
                raise ValueError("Plantable seed is missing cropId")
            ids.append(match[1])
    if not ids or len(ids) != len(set(ids)):
        raise ValueError("Expected distinct plantable crop IDs")
    source = SERVER.parent / "ArtSource/crops/harvest_bubble_icons.png"
    # Measured gutters in the hand-aligned source sheet, not uniform cell cuts.
    xs = (0, 216, 426, 626, 835, 1037, 1254)
    ys = (0, 232, 437, 647, 837, 1043, 1254)
    with Image.open(source) as sheet:
        if sheet.size != (xs[-1], ys[-1]) or sheet.mode != "RGBA":
            raise ValueError("Unexpected harvest icon source")
        icons = {
            crop: sheet.crop((xs[x], ys[y], xs[x + 1], ys[y + 1]))
            for y, row in enumerate(ICON_ROWS) for x, crop in enumerate(row.split())
        }
    if set(ids) != set(icons):
        raise ValueError(f"Unmatched crop icons: {set(ids) ^ set(icons)}")
    return {crop: icons[crop] for crop in ids}


def harvest_icon(icon: Image.Image) -> Image.Image:
    bounds = icon.getchannel("A").point(lambda a: 255 if a >= 80 else 0).getbbox()
    if not bounds:
        raise ValueError("Empty harvest icon")
    icon = icon.crop(bounds)
    icon.thumbnail((40, 38), Image.Resampling.LANCZOS)
    result = Image.new("RGBA", RASTER_SIZE)
    result.alpha_composite(icon, ((RASTER_SIZE[0] - icon.width) // 2, 34 - icon.height // 2))
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sample-dir", type=Path, help="preview three crops without writing the runtime atlas")
    args = parser.parse_args()
    cache = IMAGE_CACHE.read_text(encoding="utf-8")
    icons = get_crop_icons()
    growth, harvest = make_skin(False), make_skin(True)
    if args.sample_dir:
        args.sample_dir.mkdir(parents=True, exist_ok=True)
        growth.save(args.sample_dir / "growth.png")
        for crop in ("wheat", "corn", "tomato"):
            Image.alpha_composite(harvest, harvest_icon(icons[crop])).save(args.sample_dir / f"{crop}.png")
        return

    frames = [growth, harvest, *(harvest_icon(icon) for icon in icons.values())]
    rows = (len(frames) + COLS - 1) // COLS
    atlas = Image.new("RGBA", (COLS * STRIDE[0], rows * STRIDE[1]))
    for i, image in enumerate(frames):
        atlas.paste(image, ((i % COLS) * STRIDE[0] + INSET, (i // COLS) * STRIDE[1] + INSET))

    start, end = cache.index(ID_START) + len(ID_START), cache.index(ID_END)
    ids = "\n".join(f'  "{crop}",' for crop in icons)
    updated = f"{cache[:start]}\nconst CROP_HARVEST_BUBBLE_IDS = [\n{ids}\n];\n{cache[end:]}"
    atlas.save(OUTPUT, optimize=True)
    with IMAGE_CACHE.open("w", encoding="utf-8", newline="\n") as config:
        config.write(updated)
    print(f"{len(icons)} crop icons + growth and harvest skins; atlas {atlas.size}")


if __name__ == "__main__":
    main()
