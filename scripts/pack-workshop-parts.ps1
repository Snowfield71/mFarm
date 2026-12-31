$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dir=(Resolve-Path "$PSScriptRoot/../Server/assets/textures/ui/farm/workshops").Path
Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Collections.dll','System.Numerics.Vectors.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -Path "$PSScriptRoot/WorkshopAtlas.cs"
$source=(Resolve-Path "$PSScriptRoot/../ArtSource/ui/workshops").Path
$grids="$source/grids"
[WorkshopAtlas]::Mill($source,$grids)
[WorkshopAtlas]::Pack($source,$grids,2)
[WorkshopAtlas]::Pack($source,$grids,4)
[WorkshopAtlas]::Pack($source,$grids,5)
[WorkshopAtlas]::Parts($source,$dir)

& "$PSScriptRoot/pack-runtime.ps1"
