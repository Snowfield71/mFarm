$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$src=(Resolve-Path ArtSource/ui/workshops/buildings).Path
$dst=(Resolve-Path Server/assets/textures/ui/farm/workshops).Path
$out=(Resolve-Path artifacts).Path
Add-Type -ReferencedAssemblies @([Drawing.Bitmap].Assembly.Location,[Drawing.Rectangle].Assembly.Location,[Drawing.Graphics].Assembly.Location,[Drawing.Imaging.ImageAttributes].Assembly.Location,'System.Drawing.dll','System.Runtime.dll','System.Private.Windows.Core.dll','System.Private.Windows.GdiPlus.dll') -TypeDefinition @'
using System;
using System.Drawing;
public class ShopPack {
 public static Rectangle Bounds(Bitmap b, int x, int y,int w,int h,int alpha){
 int l=x+w,t=y+h,r=x,d=y;
 for(int j=y;j<y+h;j++)for(int i=x;i<x+w;i++){
 if(b.GetPixel(i,j).A<alpha)continue;
 l=Math.Min(l,i);t=Math.Min(t,j);r=Math.Max(r,i);d=Math.Max(d,j);}
 return Rectangle.FromLTRB(l,t,r+1,d+1);
 }
}
'@
$sheet=[Drawing.Bitmap]::new("$dst/buildings/buildings.png")
$atlas=$sheet.Clone()
$g=[Drawing.Graphics]::FromImage($atlas)

$sheet.Dispose()
$g.InterpolationMode='HighQualityBicubic';$g.PixelOffsetMode='HighQuality'
function Add-WorkshopFrame($index,$file,$col=0,$row=0,$cols=1,$rows=1){
$b=[Drawing.Bitmap]::new("$src/$file.png")
$w=[int]($b.Width/$cols);$h=[int]($b.Height/$rows)
$left=$col*$w;$right=($col+1)*$w
if($index -eq 2){$left=1010}

$r=[ShopPack]::Bounds($b,$left,$row*$h,($right-$left),$h,100)
$k=[math]::Min($(if($index -eq 3){210}else{220})/$r.Width,239/$r.Height)
$tw=[int]($k*$r.Width);$th=[int]($k*$r.Height)
$dest=[Drawing.Rectangle]::new(256*$index+128-[int]($tw/2),242-$th,$tw,$th)
$g.CompositingMode='SourceCopy';$g.FillRectangle([Drawing.Brushes]::Transparent,($index*256),0,256,256)
$g.DrawImage($b,$dest,$r,[Drawing.GraphicsUnit]::Pixel)
$b.Dispose()
Write-Output "$index $r => $dest"
}
Add-WorkshopFrame 1 bakery-v2
Add-WorkshopFrame 2 shops-v2 2 1 3 2
Add-WorkshopFrame 3 cottages 0 0 2 2
Add-WorkshopFrame 4 cottages 1 0 2 2
Add-WorkshopFrame 5 cottages 0 1 2 2
Add-WorkshopFrame 6 cottages 1 1 2 2
$g.Dispose()
$atlas.Save("$out/workshop-candidate.png")
$small=[Drawing.Bitmap]::new($atlas,504,72);$small.Save("$out/workshop-72.png")
"$out/workshop-candidate.png";"$out/workshop-72.png"
$atlas.Dispose();$small.Dispose()
