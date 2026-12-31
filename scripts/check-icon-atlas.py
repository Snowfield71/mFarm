"""Check every packed icon, including transparent margins and sampling gutters."""
import json
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = root / "ArtSource/scene-icons"
runtime = root / "Server/assets/textures"
groups = json.loads((source / "groups.json").read_text())
ts = (root / "Web/assets/scripts/utils/ImageCache.ts").read_text(encoding="utf-8-sig")
records = json.loads(ts.split("const ICON_SHEETS: IconSheet[] = ", 1)[1].split(";\n// END SCENE ICONS", 1)[0])
seen = set()
before = after = 0
assert [r["sheet"] for r in records] == list(groups)
for record in records:
    sheet = record["sheet"]
    file = runtime / (sheet + ".png")
    after += file.stat().st_size
    assert list(record["frames"]) == groups[sheet]
    with Image.open(file) as atlas:
        assert max(atlas.size) <= 2048
        occupied = set()
        for name, (x, y, w, h) in record["frames"].items():
            assert name not in seen, name
            seen.add(name)
            original = source / (name + ".png")
            before += original.stat().st_size
            assert 2 <= x <= atlas.width-w-2 and 2 <= y <= atlas.height-h-2
            with Image.open(original) as img:
                rgba = img.convert("RGBA")
                assert rgba.size == (w,h) and rgba.getchannel("A").getbbox(), name
                assert rgba.tobytes() == atlas.crop((x,y,x+w,y+h)).tobytes(), name
            for a,b,c,d in [(x-1,y,x,y+h),(x+w,y,x+w+1,y+h),(x,y-1,x+w,y),(x,y+h,x+w,y+h+1)]:
                dx,dy = int(a<x)-int(a==x+w),int(b<y)-int(b==y+h)
                assert atlas.crop((a,b,c,d)).tobytes() == atlas.crop((a+dx,b+dy,c+dx,d+dy)).tobytes(), name
            for a,b,c,d in occupied:
                assert (a,b,c,d)==(x,y,w,h) or x+w+4<=a or a+c+4<=x or y+h+4<=b or b+d+4<=y, name
            occupied.add((x,y,w,h))
print(f"PASS {len(seen)} icons in {len(records)} sheets. PNG bytes {before} -> {after}")
