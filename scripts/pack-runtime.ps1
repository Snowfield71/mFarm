$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dir=(Resolve-Path "$PSScriptRoot/../Server/assets/textures/ui/farm/workshops").Path
Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Linq.dll','System.Console.dll','System.Runtime.InteropServices.dll','System.Collections.dll','System.Numerics.Vectors.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -Path "$PSScriptRoot/RuntimeAtlas.cs"
New-Item -ItemType Directory -Force "$dir/animations" | Out-Null
$source="$PSScriptRoot/../ArtSource/ui/workshops/grids"
$cache="$PSScriptRoot/../Web/assets/scripts/utils/ImageCache.ts"
$layout=[ordered]@{}
$specs=@(@('motion_1',404,320,41),@('motion_2',176,248,17),@('motion_3',496,440,65),@('motion_4',292,480,49),@('motion_5',248,412,25),@('motion_6',296,440,33),@('mill_motion',224,224,32))
if($args[0] -eq 'sample'){
  [RuntimeAtlas]::Pack(@("$source/motion_1.png"),"$PSScriptRoot/../artifacts/bakery-sample.png",404,320,41,$true) | Set-Content "$PSScriptRoot/../artifacts/bakery-sample.json"
  return
}
if(!('WorkshopAtlas' -as [type])){
  Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Collections.dll','System.Numerics.Vectors.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -Path "$PSScriptRoot/WorkshopAtlas.cs"
}
foreach($id in 1..6){
  $folder="$PSScriptRoot/../artifacts/rig/$id"
  New-Item -ItemType Directory -Force $folder | Out-Null
  $count=[WorkshopAtlas]::Pieces((Resolve-Path "$source/..").Path,$folder,$id)
  $files=@(0..($count-1)|ForEach-Object {"$folder/$($_.ToString('D2')).png"})
  $dimensions=@($files|ForEach-Object {
    $b=[Drawing.Bitmap]::new($_)
    ,@($b.Width,$b.Height,1)
    $b.Dispose()
  })
  $layout["motion_$id"]=[RuntimeAtlas]::Pack($files,"$dir/animations/motion_$id.png",1,1,1,$false,$dimensions)
}
$timeline=[int[][]](,[int[]](0..31 | ForEach-Object {$_%4}))
$layout.mill_motion=[RuntimeAtlas]::Pack(@("$source/mill_motion.png"),"$dir/animations/mill_motion.png",224,224,32,$true,$null,4096,$timeline)
$ts=[IO.File]::ReadAllText($cache)
$entries=@()
$icons="$PSScriptRoot/../ArtSource/ui/runtime-icons"
$manifest=Get-Content "$icons/manifest.json" -Raw | ConvertFrom-Json -AsHashtable
foreach($folder in $manifest.Keys){
  $map=$manifest[$folder]
  $files=@($map.Values | ForEach-Object {"$icons/$folder/$_"})
  $sheet=($folder.Replace('/','_')+'_sheet')
  $rects=[RuntimeAtlas]::Pack($files,"$dir/../../$folder/$sheet.png",256,256,1,$false) | ConvertFrom-Json
  $j=0
  foreach($key in $map.Keys){
    $ts=$ts -replace "(?m)^(  ${key}: )`"[^`"]+`"",("`$1`"$folder/$sheet`"")
    $x,$y,$rest=$rects[$j++]
    $size=256
    if($key -eq "achievementCatalogAll"){ $x+=8; $y+=8; $size=240 }
    $entries+="UI_SHEET_FRAMES.$key = { x: $x, y: $y, width: $size, height: $size };"
  }
}
$lines=@('// BEGIN PACKED SHEETS')+$entries+@('const MOTION_RECTS: Record<string, number[][]> = {')
foreach($key in $layout.Keys){$lines+="  ${key}: $($layout[$key]),"}
$lines+=@('};','// END PACKED SHEETS')
$ts=[regex]::Replace($ts,'(?s)// BEGIN PACKED SHEETS.*?// END PACKED SHEETS',($lines -join "`n"))
[IO.File]::WriteAllText($cache,$ts)
$packedFiles=@($layout.Keys | ForEach-Object {"$dir/animations/$_.png"})
foreach($folder in $manifest.Keys){$packedFiles+="$dir/../../$folder/$($folder.Replace('/','_'))_sheet.png"}
$tinted=@("$dir/animations/motion_6.png","$dir/animations/mill_motion.png","$dir/animations/process_parts.png")
$tinted+=@($packedFiles | Where-Object {$_ -match '/motion_[1-5]\.png$'})
$other=@($packedFiles | Where-Object {$_ -notin $tinted})
node "$PSScriptRoot/optimize-png.cjs" @other
if($LASTEXITCODE){throw "Compression failed"}
node "$PSScriptRoot/optimize-png.cjs" --atlas @tinted
if($LASTEXITCODE){throw "Compression failed"}
python "$PSScriptRoot/check-runtime-atlas.py"
if($LASTEXITCODE){throw "Frame validation failed"}
node "$PSScriptRoot/version-assets.cjs"
if($LASTEXITCODE){throw "Asset version generation failed"}
