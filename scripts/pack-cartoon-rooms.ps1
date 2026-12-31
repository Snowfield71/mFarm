param([switch]$Sample, [string]$OutputDir)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$root=(Resolve-Path "$PSScriptRoot/..").Path
$src="$root/ArtSource/ui/interior/cartoon"
$farm="$root/ArtSource/ui/interior/parts"
if(!$OutputDir){$OutputDir="$root/artifacts/room-live"}
$out="$OutputDir/packed"
[void][IO.Directory]::CreateDirectory($out)
$rooms='common/interior_scenes/rooms'
$in='common/interior_scenes'
function readpng($file){ [Drawing.Bitmap]::new($file) }
function canvas($w,$h){[Drawing.Bitmap]::new($w,$h)}
function put($b,$img,$x,$y,$w,$h,$sx=0,$sy=0,$sw=$img.Width,$sh=$img.Height){
 $g=[Drawing.Graphics]::FromImage($b)
 $g.InterpolationMode='HighQualityBicubic'
 $g.PixelOffsetMode='Half'
 $g.DrawImage($img,[Drawing.Rectangle]::new($x,$y,$w,$h),[int]$sx,[int]$sy,[int]$sw,[int]$sh,[Drawing.GraphicsUnit]::Pixel)
 $g.Dispose()
}
function cut($img,$x,$y,$w,$h){$b=canvas $w $h;put $b $img 0 0 $w $h $x $y $w $h;return $b}
function save($b,$name){
 $path="$out/$name.png";[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($path))
 $b.Save($path,[Drawing.Imaging.ImageFormat]::Png)
}
function clearbox($b,$x,$y,$w,$h){
 $g=[Drawing.Graphics]::FromImage($b);$g.CompositingMode='SourceCopy'
 $g.FillRectangle([Drawing.Brushes]::Transparent,$x,$y,$w,$h);$g.Dispose()
}
function frame($b,$sprite,$x,$y,$w,$h){
 $scale=[math]::Min($w/$sprite.Width,$h/$sprite.Height)
 $dw=[int]($sprite.Width*$scale);$dh=[int]($sprite.Height*$scale)
 put $b $sprite ($x+($w-$dw)/2) ($y+$h-$dh) $dw $dh
}
$bits=readpng "$src/placement.png"
$material=readpng "$src/materials.png"
$shadow=cut $material 88 712 732 101
$decor=readpng "$src/furniture.png"
$sheet=readpng "$src/rooms.png";$animals=readpng "$src/actors-shaded.png";$props=readpng "$src/props.png"
$A=@();$P=@()
foreach($j in 0..2){foreach($i in 0..2){$A+=cut $animals ($i*418) ($j*418) 418 418}}
foreach($j in 0..3){foreach($i in 0..3){$P+=cut $props (@(0,314,624,936)[$i]) (@(0,326,619,929)[$j]) (@(314,310,312,318)[$i]) (@(326,293,310,325)[$j])}}
# Copy straight-alpha bytes so premultiplication does not alter translucent edges.
function copyCell($dest,$cell,$x,$y){
 $format=[Drawing.Imaging.PixelFormat]::Format32bppArgb
 $s=$cell.LockBits([Drawing.Rectangle]::new(0,0,$cell.Width,$cell.Height),'ReadOnly',$format)
 $t=$dest.LockBits([Drawing.Rectangle]::new($x,$y,$cell.Width,$cell.Height),'WriteOnly',$format)
 try{
  $row=[byte[]]::new($cell.Width*4)
  for($r=0;$r -lt $cell.Height;$r++){
   [Runtime.InteropServices.Marshal]::Copy([IntPtr]::Add($s.Scan0,$r*$s.Stride),$row,0,$row.Length)
   [Runtime.InteropServices.Marshal]::Copy($row,0,[IntPtr]::Add($t.Scan0,$r*$t.Stride),$row.Length)
  }
 }finally{$cell.UnlockBits($s);$dest.UnlockBits($t)}
}
# Extract the outer silhouette only. Stop at the first dark ink on each scanline.
function room($i){
 $tile=cut $sheet (@(0,331,663,994)[$i%4]) ([math]::Floor($i/4)*594) 332 594
 foreach($x in 0..331){
  foreach($y in 0..90){if($tile.GetPixel($x,$y).G -lt 108){break};$tile.SetPixel($x,$y,[Drawing.Color]::Transparent)}
  foreach($y in 593..550){$pixel=$tile.GetPixel($x,$y);if($pixel.A -gt 128 -and $pixel.G -lt 108){break};$tile.SetPixel($x,$y,[Drawing.Color]::Transparent)}
 }
 foreach($y in 0..593){foreach($range in (0..15),(331..316)){foreach($x in $range){
  if($tile.GetPixel($x,$y).G -lt 108){break};$tile.SetPixel($x,$y,[Drawing.Color]::Transparent)
 }}}
 $raw=canvas 752 1359;put $raw $tile 0 0 752 1359
 # Normalize just the outer crown and foot. Keep the inner field and flower centres fixed.
 $b=canvas 752 1359
 $top=@(11,11,14,11,14,14,14,14)[$i]
 put $b $raw 0 17 752 26 0 $top 752 (43-$top)
 put $b $raw 0 43 752 1257 0 43 752 1257
 put $b $raw 0 1300 752 46 0 1300 752 50
 return $b
}
$barn=room 0
save $barn "$in/barn/scene_barn"
$front=canvas 752 1359
foreach($x in 33,460){put $front $barn $x 852 257 109 $x 852 257 109}
$rear=canvas 752 1359;put $rear $barn 227 573 297 152 227 573 297 152
save $rear 'livestock/barn/rear_barn_fence'
save $front 'livestock/barn/foreground_barn_fence'
$test=canvas 752 1359;put $test $barn 0 0 752 1359
foreach($i in 0,1){
 $id=@('moo','da')[$i]
 $cow=canvas 248 242
 # A shared hoof baseline; the soft shadow follows the cow, not the pen.
 put $cow $A[$i] 0 1 248 239
 save $cow "livestock/barn/actor_barn_$id"
 $portrait=canvas 256 256;put $portrait $A[$i] 12 18 232 224 (@(176,45)[$i]) 41 222 214
 save $portrait "livestock/barn/portrait_barn_$id"
 put $test $cow (@(44,460)[$i]) 582 248 242
}
put $test $front 0 0 752 1359
$check=canvas 336 602;put $check $test 0 0 336 602
$check.Save("$OutputDir/barn.png",[Drawing.Imaging.ImageFormat]::Png)
if($Sample){return}

# Keep the gold rim. Only the contiguous recessed brown area inside it
# is below the green-channel threshold, including its dark bevel.
function paintBenches($panel,$kind){
 $green=$kind -eq 'greenhouse'
 $fill=if($green){[Drawing.Color]::FromArgb(177,207,42)}else{[Drawing.Color]::FromArgb(255,154,32)}
 $placements=Get-Content "$root/Web/assets/scripts/ui/mainui/rooms/MainUIPlantRooms.ts" -Raw
 $key=if($green){'sceneGreenhouseSlotPlus'}else{'flowerRoomExpand'}
 $slots=[regex]::Matches($placements,'x: ([\d.]+), centerY: (\d+), potWidth: (\d+), [^\n]*badge: "'+$key)
 if($slots.Count -ne $(if($green){6}else{8})){throw "Check bench anchors: $kind"}
 $pen=[Drawing.Pen]::new([Drawing.Color]::FloralWhite,4)
 foreach($slot in $slots){
  $cx=[double]$slot.Groups[1].Value
  $cy=[int]$slot.Groups[2].Value
  $w=[double]$slot.Groups[3].Value*752/336*0.87
  $h=$w*0.55
  $top=$bottom=$cy
  while($panel.GetPixel([int]$cx,($top-1)).G -lt 161){$top--}
  while($panel.GetPixel([int]$cx,($bottom+1)).G -lt 161){$bottom++}
  if($bottom-$top -notin 40..80){throw "Check bench height: $kind/$cx"}
  foreach($y in $top..$bottom){
   if($panel.GetPixel([int]$cx,$y).G -ge 161){continue}
   foreach($step in -1,1){
    $x=[int]$cx
    if($step -eq 1){$x++}
    while($panel.GetPixel($x,$y).G -lt 161){
     if([math]::Abs($x-$cx) -gt 110){throw "Missing bench rim $cx/$y"}
     $panel.SetPixel($x,$y,$fill)
     $x+=$step
    }
   }
  }
  $g=[Drawing.Graphics]::FromImage($panel)
  $g.SmoothingMode='AntiAlias'
  $g.DrawEllipse($pen,[single]($cx-$w/2),[single]($cy-$h/2),[single]$w,[single]$h)
  $g.Dispose()
 }
 $pen.Dispose()
}
. "$PSScriptRoot/room-header.ps1"
$roomHeader=readpng "$src/room-header.png"
$master=canvas 3008 2718
$map=Get-Content "$src/../pasture_rooms_master.json" -Raw|ConvertFrom-Json
$names='barn','chicken_coop','beehive','house','flowerhouse','greenhouse','warehouse','well'
foreach($i in 0..7){
 $name='scene_'+$names[$i];$b=room $i
 if($i -eq 3){
  # Preserve the approved chrome, replace only the interior inside the jambs.
  $empty=readpng "$src/empty-house.png"
  $interior=canvas 675 683
  put $interior $empty 0 0 675 683 49 423 838 852
  # Feather the transition on the plain wall, away from the door/window.
  foreach($v in 0..99){
   foreach($u in 0..674){
    $c=$interior.GetPixel($u,$v)
    $interior.SetPixel($u,$v,[Drawing.Color]::FromArgb([int]($v*2.55),$c))
   }
  }
  put $b $interior 39 339 675 683
  $empty.Dispose()
 }
 if($i -eq 7){
  # The coil and the first turn dropping out of it are one painted piece.
  # Its open end [341,362) at y=618 is also the moving strand's registration.
  $winding=readpng "$src/well-winding.png"
  # Fade the outermost sky/axle pixels only. Keep the splice fully opaque.
  $coil=cut $winding 426 168 888 562
  foreach($u in 0..887){
   foreach($v in 0..561){
    $edge=[math]::Min([math]::Min($u,887-$u),$v)
    if($u -lt 405 -or $u -gt 518){$edge=[math]::Min($edge,561-$v)}
    if($edge -ge 22){continue}
    $coil.SetPixel($u,$v,[Drawing.Color]::FromArgb([int](255*$edge/22),$coil.GetPixel($u,$v)))
   }
  }
  put $b $coil 264 512 168 106
 }
 if($i -in 4,5){paintBenches $b $names[$i]}
 Set-RoomHeader $b $roomHeader
 save $b "$in/$($names[$i])/$name"
 $pos=$map.frames."$name.png";copyCell $master $b $pos.x $pos.y


 if($i -eq 7){$well=$b}
}
$roomHeader.Dispose()
$master.Save("$OutputDir/pasture_rooms_master.png",[Drawing.Imaging.ImageFormat]::Png)
$states=readpng "$src/states.png"
$egg=cut $states 890 886 266 328
$chicken='livestock/chicken'
$nestShade=canvas 244 41
put $nestShade $shadow 0 0 244 41
foreach($v in 0..40){foreach($u in 0..243){
 $color=$nestShade.GetPixel($u,$v)
 $nestShade.SetPixel($u,$v,[Drawing.Color]::FromArgb([int]($color.A*0.58),$color))
}}
# Each source is six COMPLETE paintings. Register the crown and wing
# independently of the eggs; auto-trimming each frame would shift the bird.
$standing=canvas 816 272
foreach($id in 0..2){
 $color=@('white','buff','red')[$id]
 put $standing $A[3+$id] (272*$id+4) 4 264 264
 $hens=readpng "$src/brood-$color.png"
 $strip=canvas 1536 224
 foreach($count in 0..5){
  $col=$count%3;$row=[int][math]::Floor($count/3)
  $sx=@(52,78,54)[$id]+$col*@(512,497,512)[$id]
  $sy=@(65,53,86)[$id]+$row*@(512,506,512)[$id]
  $sw=@(408,398,404)[$id];$sh=@(400,410,380)[$id]
  put $strip $nestShade ($count*256+6) 190 244 33
  put $strip $hens ($count*256+12) 2 232 216 $sx $sy $sw $sh
 }
 save $strip "$chicken/hen_${color}_poses"
 $strip.Dispose();$hens.Dispose()
}
save $standing "$chicken/standing"
$b=canvas 256 256;put $b $A[2] 0 0 256 256;save $b 'beehive/actor_bee_worker'
$b=canvas 256 256;put $b $P[3] -3 -6 262 262;save $b "$chicken/icon_chicken_collect_all_basket"
$b=canvas 256 256;frame $b $egg 12 8 232 240;save $b "$chicken/egg"
$b=canvas 256 256;frame $b (cut $props 385 57 170 260) 12 8 232 240;save $b 'livestock/barn/milk'
# Maintain original liquid / seal / overflow frame coordinates.
$b=readpng "$farm/beehive/hive_honey_states.png"
clearbox $b 0 0 512 512
# Clip borderless texture to a flat-top hexagon. No second honeycomb outline.
# 2 texel gutters, same silhouette for sealed, filling, and full states.
foreach($k in 0..8){
 $cell=canvas 128 128
 $isWax=$k -eq 8
 $level=if($isWax){2}else{[int](2+124*(7-$k)/8)}
 $sx=if($isWax){1042}else{164}
 put $cell $material 0 0 128 128 $sx 68 562 507
 if($level -gt 2){put $cell $material 0 $level 128 10 942 685 772 63}
 foreach($v in 0..127){
  $inset=[int](2+31*[math]::Abs(($v-63.5)/61.5))
  if($v -lt $level -or $v -gt 125){clearbox $cell 0 $v 128 1;continue}
  clearbox $cell 0 $v $inset 1
  clearbox $cell (128-$inset) $v $inset 1
 }
 $x=128*($k%4);$y=if($isWax){384}else{128*[math]::Floor($k/4)}
 put $b $cell $x $y 128 128
}
# A single connected honey film at the bottom; the two drips clear the next row.
put $b $material 154 487 76 22 928 674 800 157
foreach($i in 0..2){put $b $states (128*$i+6) 262 116 116 (70+400*$i) 458 312 313}
frame $b (cut $props 990 364 191 240) 389 261 118 118
save $b 'beehive/hive_honey_states'
foreach($i in 0,1){
 $b=canvas 256 192
 put $b $states 23 10 209 172 (70+400*$i) 63 316 304
 save $b (@('greenhouse/pot_greenhouse','greenhouse/pot_greenhouse_ready')[$i])
}
# Each flower retains its existing intermediate development sprite.
$flowers=@((cut $props 54 633 228 284),(cut $props 344 638 257 271),(cut $states 89 844 261 375),(cut $states 474 844 303 375))
foreach($i in 0..3){
 $type=@('sunflower','tulip','rose','flower')[$i];$key="flowerhouse/growth/flower_${type}_stages_sheet"
 $b=readpng "$farm/$key.png"
 clearbox $b 0 0 512 512;clearbox $b 1024 0 512 512
 frame $b (cut $props 645 688 256 187) 115 227 282 255
 frame $b $flowers[$i] 1054 45 452 440
 save $b $key
}
$b=canvas 512 512;frame $b (cut $props 947 639 276 279) 36 43 440 442;save $b 'greenhouse/tomato_mature'
$b=canvas 320 244;put $b $props 0 0 320 244 638 984 282 217;save $b "$in/prop_warehouse_storage_chest"
$b=readpng "$farm/$in/well_hoist_sheet.png"
# Resolve the spool, moving strand, bucket and stone edge together before
# texture filtering. Each 112x252 crop has a 4px matching background gutter.
clearbox $b 0 0 338 180
clearbox $b 201 183 92 98;put $b $props 205 183 84 98 965 942 239 282
save $b "$in/well_hoist_sheet"
$poses=canvas 752 1359
$strand=canvas 21 136
foreach($j in 0..7){put $strand $winding 0 ($j*17) 21 17 832 730 111 89}
foreach($i in 0..12){
 $pose=cut $well 291 552 120 260
 # Continue the 21px painted end at x=341..361 without double outlining it.
 $len=132-10*$i
 put $pose $strand 50 66 21 $len 0 0 21 $len
 if($i -gt 0){
  $top=742-10*$i
  put $pose $b 14 ($top-552) 92 98 201 183 92 98
  foreach($x in 305..396){
   $lip=[int](776-0.0014*($x-351)*($x-351))
   for($y=$lip;$y -lt [math]::Min(812,$top+98);$y++){
    $pose.SetPixel(($x-291),($y-552),$well.GetPixel($x,$y))
   }
  }
 }
 copyCell $poses $pose (120*($i%6)) (260*[math]::Floor($i/6))
 $pose.Dispose()
}
save $poses "$rooms/scene_well_front"
# Keep the live hands, hub, and existing controls; rebuild the furniture from source.
$base=readpng "$farm/$in/house_decor_sheet.png"
$b=canvas 876 722
put $b $base 0 0 876 556 0 0 876 556
$base.Dispose()
function furniture($x,$y,$w,$h,$sx,$sy,$sw,$sh){
 clearbox $b $x $y $w $h
 put $b $decor $x $y $w $h $sx $sy $sw $sh
}
furniture 6 6 148 118 24 35 269 250
furniture 160 6 148 118 339 35 269 250
furniture 314 6 148 118 655 35 269 250
furniture 270 406 144 144 972 32 260 263
furniture 6 417 152 121 23 353 276 242
furniture 164 406 100 144 369 353 210 243
furniture 442 139 152 139 675 367 246 227
furniture 600 130 153 158 993 332 221 284
furniture 759 130 111 158 38 646 245 286
foreach($k in 0,1){
 $x=468+186*$k
 clearbox $b $x 21 180 88
 if(!$k){put $b $decor ($x+3) 59 174 49 326 736 293 98}
 else{put $b $decor ($x+3) 71 174 20 326 753 293 34}
 $sx=638+317*$k
 furniture (6+230*$k) 311 224 71 $sx 705 298 150
 furniture 676 (411+69*$k) (160-$k) (63+$k) $sx 705 298 150
}
clearbox $b 6 130 200 158
put $b $shadow 6 259 200 29
put $b $decor 6 130 200 151 44 997 228 196
clearbox $b 212 183 224 51
put $b $bits 6 562 224 148 57 248 554 186
put $b $bits 390 562 160 119 200 739 340 255
furniture 236 562 140 94 664 1014 245 163
save $b "$in/house/house_decor_sheet"

# Keep the existing per-slot atlas rectangles and runtime touch bounds.
$flowers=readpng "$src/planter-flowers.png"
foreach($kind in 'flowerhouse','greenhouse'){
 $green=$kind -eq 'greenhouse'
 $count=if($green){6}else{8}
 $sx=if($green){38}else{925}
 $tiles=canvas 384 (36*$count)
 foreach($index in 0..($count-1)){
  put $tiles $flowers (192*($index%2)+4) (72*[math]::Floor($index/2)+2) 184 68 $sx 41 810 810
 }
 save $tiles "$kind/slot_badges"
 $tiles.Dispose()
}
$flowers.Dispose()
# Keep chicken HUD icons separate from the hen pose atlas. Egg and basket
# are already exported above; the nest and lock use their original PNGs.
foreach($key in 'prop_chicken_empty_nest','icon_chicken_slot_lock'){
 Copy-Item -LiteralPath "$farm/$chicken/$key.png" -Destination "$out/$chicken/$key.png" -Force
}
# Backgrounds remain independent 752x1359 panels.
$layout=Get-Content "$src/../atlas-layout.json" -Raw | ConvertFrom-Json
foreach($atlas in $layout.PSObject.Properties){
 $b=canvas ([int]$atlas.Value.width) ([int]$atlas.Value.height)
 foreach($part in $atlas.Value.parts.PSObject.Properties){
  $rect=$part.Value
  $file=$part.Name+'.png'
  $path=if(Test-Path -LiteralPath "$out/$file"){"$out/$file"}else{"$farm/$file"}
  $image=readpng $path
  if($image.Width -ne $rect.w -or $image.Height -ne $rect.h){throw "Unexpected size: $file"}
  copyCell $b $image ([int]$rect.x) ([int]$rect.y)
  $image.Dispose()
 }
 save $b $atlas.Name
 $b.Dispose()
}
