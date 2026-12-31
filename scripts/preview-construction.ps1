$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=Split-Path $PSScriptRoot
$base="$root/Server/assets/textures"
$work="$base/ui/farm/workshops"
$items=[Drawing.Bitmap]::new("$base/items/Buildings/item_buildings_sheet.png")
$shops=[Drawing.Bitmap]::new("$work/buildings/buildings.png")
$wood=[Drawing.Bitmap]::new("$work/plots/workshop_pads.png")
$stone=[Drawing.Bitmap]::new("$base/ui/farm/pasture/pads/pasture_pad_spring_sheet.png")
$ids=@('barn','beehive','chickenCoop','fourSeasonGreenhouse','garden','house','warehouse','well')
$rows=Get-Content "$root/ArtSource/ui/farm/common/buildings/construction/registration.json" -Raw | ConvertFrom-Json
$all=[Drawing.Bitmap]::new(576,($rows.Count*96))
$g=[Drawing.Graphics]::FromImage($all)
$g.Clear([Drawing.Color]::FromArgb(156,207,97))
$g.InterpolationMode='HighQualityBicubic'
$g.PixelOffsetMode='HighQuality'
$y=0
foreach($row in $rows){
    $strip=[Drawing.Bitmap]::new("$base/ui/farm/common/buildings/construction/$($row.id).png")
    $k=$ids.IndexOf($row.id)
    if($k -lt 0){$k=[int]$row.id.Substring(8);$final=$shops;$pad=$wood;$dy=9}
    else{$final=$items;$pad=$stone;$dy=7}
    for($j=0;$j -lt 6;$j++){
        $g.DrawImage($pad,[Drawing.Rectangle]::new(($j*96),$y,96,96),0,0,512,512,[Drawing.GraphicsUnit]::Pixel)
        $rect=[Drawing.Rectangle]::new(($j*96+12),($y+$dy),72,72)
        if($j -eq 5){$g.DrawImage($final,$rect,($k*256),0,256,256,[Drawing.GraphicsUnit]::Pixel)}
        else{$g.DrawImage($strip,$rect,(2+148*$j),2,144,144,[Drawing.GraphicsUnit]::Pixel)}
    }
    $strip.Dispose()
    $y+=96
}
$g.Dispose()
New-Item -ItemType Directory -Force "$root/artifacts/atlas-review" | Out-Null
$all.Save("$root/artifacts/atlas-review/build-steps.png",[Drawing.Imaging.ImageFormat]::Png)
foreach($im in @($all,$stone,$wood,$shops,$items)){$im.Dispose()}
