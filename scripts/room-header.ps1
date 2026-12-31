# The shared header ends inside the dark arch outline. Keep the original
# roof, including its seasonal colours, outside that outline.
function Set-RoomHeader([Drawing.Bitmap]$Room, [Drawing.Bitmap]$Header, [switch]$LowArch) {
    if ($Room.Width -ne 752 -or $Room.Height -ne 1359 -or
        $Header.Width -ne 752 -or $Header.Height -ne 350) {
        throw "Unexpected room or header dimensions"
    }
    $graphics = [Drawing.Graphics]::FromImage($Room)
    try {
        # Clear the old silhouette at the outside edges. Transparent pixels
        # inside the arch belong to the room and must survive the composite.
        $graphics.CompositingMode = 'SourceCopy'
        # Keep the entire curved gold band in one piece. Only the two
        # straight jambs fade into the scene, below the arch.
        $inside = [Drawing.Rectangle]::new(24,140,704,181)
        $feet = [Drawing.Rectangle]::new(0,321,752,29)
        $graphics.ExcludeClip($inside)
        $graphics.ExcludeClip($feet)
        $offset = if ($LowArch) { 6 } else { 0 }
        $graphics.DrawImageUnscaled($Header,0,0)
        $graphics.ResetClip()
        $graphics.SetClip($inside)
        $graphics.SetClip($feet,[Drawing.Drawing2D.CombineMode]::Union)
        $graphics.CompositingMode = 'SourceOver'
        # Kitchen, preserves and juice have a lower tile boundary. Move only
        # the inner arch, keeping the studs and the outside frame registered.
        if ($LowArch) {
            $graphics.SetClip([Drawing.Rectangle]::new(24,112,704,28),[Drawing.Drawing2D.CombineMode]::Union)
            foreach ($side in 0,688) {
                $corner = [Drawing.Rectangle]::new($side,112,64,108)
                $graphics.ExcludeClip($corner)
            }
        }
        $graphics.DrawImageUnscaled($Header,0,$offset)
        if ($LowArch) {
            $graphics.SetClip([Drawing.Rectangle]::new(24,140,40,80))
            $graphics.SetClip([Drawing.Rectangle]::new(688,140,40,80),[Drawing.Drawing2D.CombineMode]::Union)
            $graphics.DrawImageUnscaled($Header,0,0)
        }
    } finally {
        $graphics.Dispose()
    }
}

function Update-RoomHeaders([string[]]$Paths) {
    $header = [Drawing.Bitmap]::new("$PSScriptRoot/../ArtSource/ui/interior/cartoon/room-header.png")
    try {
        foreach ($path in $Paths) {
            $stream = [IO.MemoryStream]::new([IO.File]::ReadAllBytes($path))
            try {
                $room = [Drawing.Bitmap]::new($stream)
                try {
                    Set-RoomHeader $room $header -LowArch:([IO.Path]::GetFileName($path) -match '^room_[456]\.png$')
                    $room.Save($path,[Drawing.Imaging.ImageFormat]::Png)
                } finally { $room.Dispose() }
            } finally { $stream.Dispose() }
        }
    } finally { $header.Dispose() }
}
