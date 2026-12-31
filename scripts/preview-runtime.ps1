# At target size: original grid / packed working pose / reused idle pose.
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot/..").Path
$ui="$root/Server/assets/textures/ui/farm/workshops"
$src="$root/ArtSource/ui/workshops/grids"
$ts=Get-Content "$root/Web/assets/scripts/utils/ImageCache.ts" -Raw
$frames=@(@(246,659,224,224,7),@(244,586,404,320,25),@(268,370,176,248,4),@(162,330,496,440,29),@(218,424,292,480,13),@(261,484,248,412,9),@(188,434,296,440,24))
New-Item "$root/artifacts/atlas-review" -ItemType Directory -Force | Out-Null
# Optionally use the actual runtime brush for the two working wheel poses.
$grain=$null
if($args[0]){
  $grain=node -e '
    const ts=require(process.argv[1]),api={};
    const code=require("fs").readFileSync(process.argv[2],"utf8");
    new Function("exports",ts.transpile(code,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(api);
    const trace=[];
    api.workshopEffects({vapor:(points,a,rgb)=>trace.push({points,a,rgb})},0,"flour",7/16,10,7,false,"wheat");
    console.log(JSON.stringify(trace));
  ' $args[0] "$root/Web/assets/scripts/ui/mainui/panels/WorkshopPlayer.ts" | ConvertFrom-Json
  if(!$grain){throw "No grain geometry"}
}
$module=if($args[0]){$args[0]}else{'typescript'}
$poses=node -e '
  const api={},ts=require(process.argv[1]);
  new Function("exports",ts.transpile(require("fs").readFileSync(process.argv[2],"utf8"),{module:1,target:7}))(api);
  console.log(JSON.stringify(JSON.parse(process.argv[3]).map((cell,i)=>{
    return [cell[4],[32,40,16,64,48,24,32,32][i]].map(n=>{const trace=[];api.workshopPieces(Math.min(i,6),n,true,false,(...a)=>trace.push(a));return trace});
  })));
' $module "$root/Web/assets/scripts/ui/mainui/panels/WorkshopPlayer.ts" (ConvertTo-Json -Compress -InputObject ($frames+@(,@(188,434,296,440,18)))) | ConvertFrom-Json
if(!$poses){throw 'Pass the TypeScript module path for runtime animation previews'}
foreach($pass in 0..7){
  $colors=$pass -eq 7
  $i=[Math]::Min(6,$pass)
  $name=if($i){"motion_$i"}else{"mill_motion"}
  $rects=[regex]::Match($ts,"(?m)^  ${name}: (.*),").Groups[1].Value | ConvertFrom-Json
  $bg=[Drawing.Bitmap]::new("$ui/rooms/room_$i.png")
  $grid=if($i -eq 6){"press_base"}else{$name}
  $old=[Drawing.Bitmap]::new("$src/$grid.png")
  $mask=$null
  if($i -eq 6){$mask=[Drawing.Bitmap]::new("$src/press_mask.png")}
  $new=[Drawing.Bitmap]::new("$ui/animations/$name.png")
  $x,$y,$w,$h,$n=$frames[$i]
  $result=[Drawing.Bitmap]::new(1008,602)
  $g=[Drawing.Graphics]::FromImage($result)
  $g.Clear([Drawing.Color]::FromArgb(48,64,49))
  foreach($j in 0..2){
    $layer=[Drawing.Bitmap]::new(752,1359,[Drawing.Imaging.PixelFormat]::Format32bppPArgb)
    $pen=[Drawing.Graphics]::FromImage($layer)
    $pen.DrawImageUnscaled($bg,0,0)
    if($colors){$n=18}
    if(!$colors -and $j -eq 0){
      $sx=$n*$w%$old.Width
      $sy=[int][Math]::Floor($n*$w/$old.Width)*$h
      if(!$i){$sx=($n%4)*$w;$sy=0}
      $pen.DrawImage($old,[Drawing.Rectangle]::new($x,$y,$w,$h),$sx,$sy,$w,$h,[Drawing.GraphicsUnit]::Pixel)
    }elseif($i){
      $rgb=if($colors){@(0xf44152,0x8dc537,0xfbb02c)[$j]}else{0xf44152}
      $stateIndex=if(!$colors -and $j -eq 2){1}else{0}
      foreach($stamp in $poses[$pass][$stateIndex]){
        $idx,$l,$t,$pw,$ph,$alpha,$angle,$tint=$stamp
        $a,$b,$cw,$ch,$unused=$rects[$idx]
        $matrix=[Drawing.Imaging.ColorMatrix]::new()
        if($null -ne $alpha){$matrix.Matrix33=$alpha}
        if($tint){
          $matrix.Matrix00=($rgb -shr 16)/255
          $matrix.Matrix11=(($rgb -shr 8) -band 255)/255
          $matrix.Matrix22=($rgb -band 255)/255
        }
        $attrs=[Drawing.Imaging.ImageAttributes]::new()
        $attrs.SetColorMatrix($matrix)
        $state=$pen.Save()
        if($i -eq 2 -and $idx -eq 1){$pen.SetClip([Drawing.Rectangle]::new(0,0,752,599))}
        $pen.TranslateTransform(($x+$l+$pw/2),($y+$t+$ph/2))
        $pen.RotateTransform([float]$angle)
        $pen.DrawImage($new,[Drawing.Rectangle]::new((-$pw/2),(-$ph/2),$pw,$ph),$a,$b,$cw,$ch,[Drawing.GraphicsUnit]::Pixel,$attrs)
        $pen.Restore($state)
        $attrs.Dispose()
      }
    }elseif($j -eq 1 -or $i){
      $img=$new;$cell=$rects[$n]
      for($part=0;$part -lt $cell.Count;$part+=6){
        $a,$b,$cw,$ch,$l,$t=$cell[$part..($part+5)]
        $pen.DrawImage($img,[Drawing.Rectangle]::new(($x+$l),($y+$t),$cw,$ch),$a,$b,$cw,$ch,[Drawing.GraphicsUnit]::Pixel)
      }
    }
    if($mask -and !$colors -and $j -eq 0){
      $rgb=if($colors){@(0xf44152,0x8dc537,0xfbb02c)[$j]}elseif($i){0xf44152}else{0xffce50}
      $matrix=[Drawing.Imaging.ColorMatrix]::new()
      $matrix.Matrix00=($rgb -shr 16)/255
      $matrix.Matrix11=(($rgb -shr 8) -band 255)/255
      $matrix.Matrix22=($rgb -band 255)/255
      $attrs=[Drawing.Imaging.ImageAttributes]::new()
      $attrs.SetColorMatrix($matrix)
      $img=$mask
      $a,$b,$cw,$ch,$l,$t=$sx,$sy,$w,$h,0,0
      $pen.DrawImage($img,[Drawing.Rectangle]::new(($x+$l),($y+$t),$cw,$ch),$a,$b,$cw,$ch,[Drawing.GraphicsUnit]::Pixel,$attrs)
      $attrs.Dispose()
    }
    if(!$i -and $j -lt 2 -and $grain){
      $pen.SmoothingMode=[Drawing.Drawing2D.SmoothingMode]::AntiAlias
      foreach($flake in $grain){
        $points=for($k=0;$k -lt $flake.points.Count;$k+=2){
          [Drawing.PointF]::new($flake.points[$k],$flake.points[$k+1])
        }
        $brush=[Drawing.SolidBrush]::new([Drawing.Color]::FromArgb([int](255*$flake.a),[Drawing.Color]::FromArgb([int]$flake.rgb)))
        $pen.FillPolygon($brush,[Drawing.PointF[]]$points)
        $brush.Dispose()
      }
    }
    $pen.Dispose()
    $scaled=[Drawing.Bitmap]::new($layer,336,602)
    $g.DrawImageUnscaled($scaled,($j*336),0)
    $scaled.Dispose()
    $layer.Dispose()
  }
  $g.Dispose()
  if($mask){$mask.Dispose()}
  $out=if($colors){"press-colors"}else{"workshop_$i"}
  $result.Save("$root/artifacts/atlas-review/$out.png",[Drawing.Imaging.ImageFormat]::Png)
  $result.Dispose();$old.Dispose();$new.Dispose();$bg.Dispose()
}
