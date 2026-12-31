$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=Split-Path $PSScriptRoot
$src="$root/ArtSource/ui/farm/common/buildings/construction"
$dest="$root/Server/assets/textures/ui/farm/common/buildings/construction"
[void][IO.Directory]::CreateDirectory($dest)
$rows=Get-Content "$src/registration.json" -Raw | ConvertFrom-Json
foreach($row in $rows){
    $master=[Drawing.Bitmap]::new("$src/group$($row.group).png")
    $sheet=[Drawing.Bitmap]::new(740,148)
    $g=[Drawing.Graphics]::FromImage($sheet)
    $g.InterpolationMode='HighQualityBicubic'
    $g.PixelOffsetMode='HighQuality'
    $n=0
    foreach($cell in $row.frames){
        $x,$y,$w,$h,$width,$height=$cell
        $rect=[Drawing.Rectangle]::new((74+$row.offset+148*$n-[Math]::Floor($width/2)),(138-$height),$width,$height)
        $g.DrawImage($master,$rect,$x,$y,$w,$h,[Drawing.GraphicsUnit]::Pixel)
        $n++
    }
    $g.Dispose()
    $sheet.Save("$dest/$($row.id).png",[Drawing.Imaging.ImageFormat]::Png)
    $master.Dispose()
    $sheet.Dispose()
}
node "$root/scripts/optimize-png.cjs" --atlas $dest
if($LASTEXITCODE){throw 'PNG optimization failed'}
Push-Location $root
try {
    node scripts/version-assets.cjs
    if($LASTEXITCODE){throw 'Version generation failed'}
} finally { Pop-Location }
