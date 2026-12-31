$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Linq.dll','System.Console.dll','System.Runtime.InteropServices.dll','System.Collections.dll','System.Numerics.Vectors.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -Path "$PSScriptRoot/RuntimeAtlas.cs"
$root=(Resolve-Path "$PSScriptRoot/..").Path
$source="$root/ArtSource/scene-icons"
$runtime="$root/Server/assets/textures"
if($args[0] -eq 'sample'){
  $files=@(Get-ChildItem "$source/ui/inventory/icons" -Filter 'icon_inventory_*.png' | Sort-Object Name | ForEach-Object {$_.FullName})
  New-Item -ItemType Directory -Force "$root/artifacts/scene-icons" | Out-Null
  [RuntimeAtlas]::Pack($files,"$root/artifacts/scene-icons/sample.png",256,256,1,$false,$null,2048) | Set-Content "$root/artifacts/scene-icons/sample.json"
  return
}
$groups=Get-Content "$source/groups.json" -Raw | ConvertFrom-Json -AsHashtable
$index=@()
foreach($sheet in $groups.Keys){
  $keys=$groups[$sheet]
  $files=@($keys | ForEach-Object {"$source/$_.png"})
  $sizes=@(foreach($file in $files){
    $img=[Drawing.Bitmap]::new($file)
    try { ,@($img.Width,$img.Height,1) } finally {$img.Dispose()}
  })
  $dest="$runtime/$sheet.png"
  New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
  $rects=[RuntimeAtlas]::Pack($files,$dest,1,1,1,$false,$sizes,2048) | ConvertFrom-Json
  $frames=[ordered]@{}
  for($n=0;$n -lt $keys.Count;$n++){ $frames[$keys[$n]]=$rects[$n][0..3] }
  $revision=(Get-FileHash -LiteralPath $dest).Hash.Substring(0,12)
  $record=[ordered]@{sheet=$sheet;version=$revision;frames=$frames}
  $index+=($record | ConvertTo-Json -Compress -Depth 6)
}
$cache="$root/Web/assets/scripts/utils/ImageCache.ts"
$text=[IO.File]::ReadAllText($cache)
$start=$text.IndexOf('// BEGIN SCENE ICONS')
$end=$text.IndexOf('// END SCENE ICONS')
if($start -lt 0 -or $end -le $start){throw 'Missing icon markers'}
$block="// BEGIN SCENE ICONS`nconst ICON_SHEETS: IconSheet[] = [`n  "+($index -join ",`n  ")+"`n];`n"
[IO.File]::WriteAllText($cache,$text.Substring(0,$start)+$block+$text.Substring($end))
$outputs=@($groups.Keys | ForEach-Object {"$runtime/$_.png"})
node "$PSScriptRoot/optimize-png.cjs" --atlas @outputs
if($LASTEXITCODE){throw "Compression failed"}
python "$PSScriptRoot/check-icon-atlas.py"
if($LASTEXITCODE){throw "Invalid icon atlas"}
node "$PSScriptRoot/version-assets.cjs"
if($LASTEXITCODE){throw "Asset version generation failed"}
