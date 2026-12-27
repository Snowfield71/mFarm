$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$source = (Resolve-Path "$PSScriptRoot/../ArtSource/ui/workshops").Path
$textures = (Resolve-Path "$PSScriptRoot/../Server/assets/textures").Path
$dest = "$textures/ui/farm/workshops"
$market = [Drawing.Bitmap]::new("$source/market-awning.png")
$icon = [Drawing.Bitmap]::new(256,256)
$g = [Drawing.Graphics]::FromImage($icon)
$g.InterpolationMode = 'HighQualityBicubic'
$g.DrawImage($market,0,0,256,256)
$icon.Save("$textures/ui/common/entries/icon_entry_shop.png",[Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$market.Dispose()
$icon.Dispose()

# The master contains fifteen individually illustrated plans in catalog order.
$plans = [Drawing.Bitmap]::new("$source/plans.png")
$atlas = [Drawing.Bitmap]::new(1280,768)
$g = [Drawing.Graphics]::FromImage($atlas)
$g.InterpolationMode = 'HighQualityBicubic'
for ($i=0;$i -lt 15;$i++) {
    $col = $i%5
    $row = [int][Math]::Floor($i/5)
    $destRect = [Drawing.Rectangle]::new(($col*256+2),($row*256+2),252,252)
    $g.DrawImage($plans,$destRect,(20+$col*320),(12+$row*318),304,304,[Drawing.GraphicsUnit]::Pixel)
}
$atlas.Save("$dest/blueprints.png",[Drawing.Imaging.ImageFormat]::Png)
foreach ($object in $g,$atlas,$plans) { $object.Dispose() }
