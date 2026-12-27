$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dir=(Resolve-Path "$PSScriptRoot/../Server/assets/textures/ui/farm/workshops").Path
Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Collections.dll','System.Numerics.Vectors.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -Path "$PSScriptRoot/WorkshopAtlas.cs"
$source=(Resolve-Path "$PSScriptRoot/../ArtSource/ui/workshops").Path
Copy-Item -LiteralPath "$source/room_0-base.png" -Destination "$dir/room_0.png" -Force
[WorkshopAtlas]::Mill($source,$dir)
foreach($id in 1,3,4,5,6){[WorkshopAtlas]::Pack($source,$dir,$id)}

foreach($id in 1,2,4,5){[WorkshopAtlas]::LayoutStatic($source,$dir,$id)}
[WorkshopAtlas]::Walls($source,$dir)
