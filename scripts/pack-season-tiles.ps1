# Split the two rows together. The active season needs both locked and open cells.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot/..").Path
$files=@()
foreach($base in 'home/fields/field','pasture/pads/pasture_pad'){
  $atlas=[Drawing.Bitmap]::new("$root/ArtSource/ui/season-tiles/$([IO.Path]::GetFileName($base))_states_seasons_sheet.png")
  try {
    if($atlas.Width -ne 2048 -or $atlas.Height -ne 1024){throw "Unexpected tile grid"}
    $col=0
    foreach($season in 'spring','summer','autumn','winter'){
      $tile=$atlas.Clone([Drawing.Rectangle]::new(($col*512),0,512,1024),$atlas.PixelFormat)
      $file="$root/Server/assets/textures/ui/farm/${base}_${season}_sheet.png"
      [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($file))|Out-Null
      try {$tile.Save($file,[Drawing.Imaging.ImageFormat]::Png)} finally {$tile.Dispose()}
      $files+=$file
      $col++
      if($args[0] -eq 'sample'){break}
    }
  } finally {$atlas.Dispose()}
  if($args[0] -eq 'sample'){break}
}
node "$PSScriptRoot/optimize-png.cjs" --atlas @files
if($LASTEXITCODE){throw 'Compression failed'}
node "$PSScriptRoot/version-assets.cjs"
if($LASTEXITCODE){throw "Asset version generation failed"}
