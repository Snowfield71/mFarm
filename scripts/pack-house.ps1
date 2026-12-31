param([Parameter(Mandatory)][string]$OutputFile,[switch]$Sample)
# Repack complete painted objects. No separate shadow layer or runtime tint.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot/..").Path
$src="$root/ArtSource/ui/interior/house"
$frames=@{}
$cache=Get-Content "$root/Web/assets/scripts/utils/ImageCache.ts" -Raw
foreach($match in [regex]::Matches($cache,'(?m)^  (houseDecor\w+): \{ x: (\d+), y: (\d+), width: (\d+), height: (\d+)')){
 $groups=$match.Groups
 $frames[$groups[1].Value]=@{x=[int]$groups[2].Value;y=[int]$groups[3].Value;width=[int]$groups[4].Value;height=[int]$groups[5].Value}
}
$sheet=[Drawing.Bitmap]::new("$src/controls.png")
$g=[Drawing.Graphics]::FromImage($sheet)
$g.InterpolationMode='HighQualityBicubic'
$g.PixelOffsetMode='Half'
$g.CompositingMode='SourceCopy'
function place($key,$x,$y,$w,$h,$top=0,$height=0) {
 $f=$frames."houseDecor$key"
 if(!$f){throw $key}
 if(!$height){$height=$f.height}
 $dst=[Drawing.Rectangle]::new($f.x,($f.y+$top),$f.width,$height)
 $g.DrawImage($page,$dst,$x,$y,$w,$h,[Drawing.GraphicsUnit]::Pixel)
}
$page=[Drawing.Bitmap]::new("$src/furniture.png")
place TableFront 34 124 372 212
place Cup 63 482 308 265
if(!$Sample){
 place StoolFront 462 86 305 251
 place Book 861 111 330 222
 place Teapot 461 467 331 277
 place Candle 890 441 277 316
 place Lamp 75 848 289 345
 place Vase 494 829 264 365
 # Shared registration: only the front edge can occlude the ornaments.
 place Shelf 821 957 407 145 23 65
 place ShelfLip 821 997 407 27 41 12
 $page.Dispose()
 $page=[Drawing.Bitmap]::new("$src/wall-floor.png")
 place Frame 55 90 410 376
 place Rose 557 90 410 376
 place Daisy 1062 90 410 376
 place WallClock 71 544 389 389
 place Rug 524 665 466 185
 place SageRug 1030 665 466 185
 place RugThumb 524 665 466 185
 place SageRugThumb 1030 665 466 185
}
$page.Dispose()
$g.Dispose()
$sheet.Save($OutputFile,[Drawing.Imaging.ImageFormat]::Png)
$sheet.Dispose()
