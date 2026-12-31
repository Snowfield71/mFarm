$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dir=(Resolve-Path "$PSScriptRoot/../Server/assets/textures/ui/farm/workshops").Path
Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Collections.dll','System.Numerics.Vectors.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -Path "$PSScriptRoot/WorkshopAtlas.cs"
$source=(Resolve-Path "$PSScriptRoot/../ArtSource/ui/workshops").Path
Copy-Item -LiteralPath "$source/rooms/room_0-base.png" -Destination "$dir/rooms/room_0.png" -Force
$grids="$source/grids"
[WorkshopAtlas]::Mill($source,$grids)
foreach($id in 1,2,3,4,5,6){[WorkshopAtlas]::Pack($source,$grids,$id)}

foreach($id in 1,2,4,5){[WorkshopAtlas]::LayoutStatic($source,$dir,$id)}
[WorkshopAtlas]::Walls($source,$dir)
[WorkshopAtlas]::Parts($source,$dir)
. "$PSScriptRoot/room-header.ps1"
Update-RoomHeaders (Get-ChildItem "$dir/rooms/room_*.png").FullName

& "$PSScriptRoot/pack-runtime.ps1"
