using namespace System.Windows
using namespace System.Windows.Media
using namespace System.Windows.Media.Imaging
Add-Type -AssemblyName PresentationCore
$ErrorActionPreference='Stop'
$d=$PSScriptRoot
$tex="Server/assets/textures"
function asset($file){[BitmapFrame]::Create([uri](Resolve-Path "$tex/$file.png").Path)}
function brush($hex){[SolidColorBrush]::new([ColorConverter]::ConvertFromString("#$hex"))}
function pic($im,$x,$y,$w,$h){$dc.DrawImage($im,[Rect]::new($x,$y,$w,$h))}
function box($x,$y,$w,$h,$r,$col,$edge){$pen=$null;if($edge){$pen=[Pen]::new((brush $edge),1)};$dc.DrawRoundedRectangle((brush $col),$pen,[Rect]::new($x,$y,$w,$h),$r,$r)}
function txt($s,$x,$y,$sz,$color='60371F',$align='Center',$stroke=0){
 $f=[FormattedText]::new($s,[cultureinfo]'zh-CN',[FlowDirection]::LeftToRight,[Typeface]::new('Microsoft YaHei UI Bold'),$sz,(brush $color),1.0)
 $f.TextAlignment=$align
 $pt=[Point]::new($x,($y-$f.Height/2))
 if($stroke){$p=[Pen]::new((brush 'FFF6E1'),$stroke);$p.LineJoin='Round';$dc.DrawGeometry($null,$p,$f.BuildGeometry($pt))}
 $dc.DrawText($f,$pt)
}
function btn($label,$x,$y,$w,$h,$skin){
 pic (asset "ui/common/buttons/btn_button_$skin") ($x-$w/2) ($y-$h/2) $w $h
 txt $label $x ($y-1) 16 '60341E' Center 3
}
$v=[DrawingVisual]::new();$dc=$v.RenderOpen()
foreach($f in 'spring'){
 $a=[BitmapFrame]::Create([uri](Resolve-Path "$d/$f.png").Path)
 "$f $($a.PixelWidth) $($a.PixelHeight)"
 $v=[DrawingVisual]::new();$dc=$v.RenderOpen()
 pic $a 0 0 360 (360*$a.PixelHeight/$a.PixelWidth)
 $dc.Close()
 $b=[RenderTargetBitmap]::new(360,645,96,96,[PixelFormats]::Pbgra32)
 $b.Render($v);$enc=[PngBitmapEncoder]::new();$enc.Frames.Add([BitmapFrame]::Create($b));$s=[IO.File]::Create("$d/$f-view.png");$enc.Save($s);$s.Close()
}


