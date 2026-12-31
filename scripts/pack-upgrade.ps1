$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = (Resolve-Path "$PSScriptRoot/..").Path
$name = "farm/common/buildings/upgrade/upgrade_sheet.png"
$dest = "$root/Server/assets/textures/ui/$name"
New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
$source = [Drawing.Bitmap]::new("$root/ArtSource/ui/$name")
$sheet = [Drawing.Bitmap]::new(160,160)
$g = [Drawing.Graphics]::FromImage($sheet)
try {
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.PixelOffsetMode = 'HighQuality'
    $g.CompositingMode = 'SourceCopy'
    # Centre each silhouette independently. Leave transparent gutters for bilinear sampling.
    $cells = @(@(313,325,540,540),@(938,325,540,540),@(311,945,540,540),@(932,967,560,420))
    if ($source.Width -ne 1254 -or $source.Height -ne 1254) { throw "Check upgrade sheet registration" }
    for ($i=0;$i -lt 4;$i++) {
        $x,$y,$w,$h = $cells[$i]
        $target = [Drawing.Rectangle]::new((4+80*($i%2)),(4+80*[math]::Floor($i/2)),72,(72*$h/$w))
        $g.DrawImage($source,$target,($x-$w/2),($y-$h/2),$w,$h,[Drawing.GraphicsUnit]::Pixel)
    }
    $sheet.Save($dest,[Drawing.Imaging.ImageFormat]::Png)
} finally {
    $g.Dispose()
    $source.Dispose()
    $sheet.Dispose()
}
