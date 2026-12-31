# Materialize the same first-paint layer in Creator preview and both Web targets.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot/..").Path
$source="$root/Web/assets/resources/loading/bg_loading_farm.png"
$art=[Drawing.Bitmap]::new($source)
$thumb=[Drawing.Bitmap]::new($art,225,400)
$stream=[IO.MemoryStream]::new()
try {
  $thumb.Save($stream,[Drawing.Imaging.ImageFormat]::Jpeg)
  $encoded=[Convert]::ToBase64String($stream.ToArray())
} finally {$stream.Dispose();$art.Dispose();$thumb.Dispose()}
$shell=(Get-Content "$PSScriptRoot/startup-shell.html" -Raw).Replace('BOOT_THUMB',$encoded)
foreach($dir in 'preview-template','build-templates/web-mobile','build-templates/web-desktop'){
  $page="$root/Web/$dir/index.ejs"
  $template=[IO.File]::ReadAllText($page)
  $pattern='(?s)<!-- BEGIN FARM BOOT -->.*?<!-- END FARM BOOT -->'
  if($template -notmatch $pattern){throw "Missing boot markers in $page"}
  $result=[regex]::Replace($template,$pattern,{"<!-- BEGIN FARM BOOT -->`n$shell<!-- END FARM BOOT -->"})
  [IO.File]::WriteAllText($page,$result)
  if((Get-FileHash $source).Hash -ne (Get-FileHash "$root/Web/$dir/startup-loading.png" -ErrorAction SilentlyContinue).Hash){
    Copy-Item -LiteralPath $source -Destination "$root/Web/$dir/startup-loading.png"
  }
}
