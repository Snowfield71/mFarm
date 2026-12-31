"""Read-only pixel checks for packed artwork and original registration."""
import json, re
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
ui = root / "Server/assets/textures/ui"
src = root / "ArtSource/ui"
ts = (root / "Web/assets/scripts/utils/ImageCache.ts").read_text(encoding="utf8")
for folder, names in json.loads((src/"runtime-icons/manifest.json").read_text()).items():
    for key, name in names.items():
        path = re.search(rf'^  {key}: "([^"]+)"', ts, re.M)[1]
        x,y = map(int,re.search(rf'UI_SHEET_FRAMES\.{key} = {{ x: (\d+), y: (\d+)',ts).groups())
        if key=="achievementCatalogAll":
            x-=8
            y-=8
        with Image.open(ui/(path+".png")) as atlas, Image.open(src/"runtime-icons"/folder/name) as original:
            assert original.size==(256,256) and original.tobytes()==atlas.crop((x,y,x+256,y+256)).tobytes(), key
base=ui/"farm/workshops/animations"
for i,count in enumerate([8,3,11,5,4,28,32],1):
    name=f"motion_{i}" if i<7 else "mill_motion"
    rows=json.loads(re.search(rf"^  {name}: (.*),$",ts,re.M)[1])
    assert len(rows)==count
    with Image.open(base/(name+".png")) as atlas:
        if i==7: assert len(set(map(tuple,rows)))==4
        for k,(x,y,w,h,l,t) in enumerate(rows):
            assert x>=2 and y>=2 and x+w+2<=atlas.width and y+h+2<=atlas.height
            if i==7:
                a=k%4*224+l
                with Image.open(src/"workshops/grids/mill_motion.png") as grid:
                    original=grid.crop((a,t,a+w,t+h))
            else:
                assert l==t==0
                original=Image.open(root/f"artifacts/rig/{i}/{k:02}.png")
            assert original.size==(w,h) and atlas.crop((x,y,x+w,y+h)).tobytes()==original.tobytes(),(i,k)
with Image.open(base/"process_parts.png") as parts:
    assert parts.size==(1280,384)
    for k in range(8):
        x,y=k%4*320,k//4*192
        assert parts.crop((x,y,x+320,y+192)).getbbox(),k
print("PASS 59 parts, mill and 8 cooking layers")
for base in ("home/fields/field","pasture/pads/pasture_pad"):
    with Image.open(src/"season-tiles"/(Path(base).name+"_states_seasons_sheet.png")) as master:
        for column,season in enumerate(("spring","summer","autumn","winter")):
            with Image.open(ui/f"farm/{base}_{season}_sheet.png") as sheet:
                assert sheet.size==(512,1024)
                original=master.crop((column*512,0,(column+1)*512,1024))
                assert original.convert("RGBA").tobytes()==sheet.convert("RGBA").tobytes(), (base,season)
print("PASS 16 seasonal states, exact RGBA")

# Inspect the full hammer contact path, including the spaces between strikes.
draw=(root/"Web/assets/scripts/ui/utils/UIDraw.ts").read_text(encoding="utf8")
sites=json.loads((src/"farm/common/buildings/construction/registration.json").read_text())
assert len({site["id"] for site in sites})==15
for site in sites:
    key=site["id"]
    path=f"farm/common/buildings/construction/{key}"
    assert f'construction_{key}_0: "{path}"' in ts
    nails=json.loads(re.search(rf"^    {key}:(\[\[.*?\]\]),$",draw,re.M)[1])
    assert len(nails)==len(site["frames"])==5
    with Image.open(ui/(path+".png")) as strip:
        assert strip.size==(740,148)
        alpha=strip.getchannel("A")
        states=set()
        for n,(x,y) in enumerate(nails):
            start=148*n
            frame=alpha.crop((start,0,start+148,148))
            l,t,r,b=frame.getbbox()
            assert l>=2 and t>=2 and r<=146 and 136<=b<=139,(key,n,l,t,r,b)
            states.add(frame.tobytes())
            for offset in range(17):
                u=74+2*x+(-offset if x>0 else offset)
                assert frame.getpixel((u,74-2*y))>140,(key,n,u)
        assert len(states)==5,key
print("PASS 75 construction frames, gutters, baseline, hammer contact")
