using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public class WorkshopAtlas {
 // Generate independent stamps. All movement lives in workshopPieces.
 public static int Pieces(string source,string folder,int shop){
  int index=0;
  void save(Bitmap b){
   using(b)b.Save(folder+"/"+(index++).ToString("D2")+".png",ImageFormat.Png);
  }
  using(var grid=new Bitmap(source+"/grids/motion_"+shop+".png")){
   int width=new[]{0,404,176,496,292,248,296}[shop],height=new[]{0,320,248,440,480,412,440}[shop];
   Bitmap take(int n,int x,int y,int w,int h){
    return grid.Clone(new Rectangle(n*width%grid.Width+x,n*width/grid.Width*height+y,w,h),PixelFormat.Format32bppArgb);
   }
   if(shop==1||shop==4||shop==5){
    // Bottom-register the two burning poses; keep the flames inside the arch.
    int w=shop==1?171:shop==4?110:98,h=shop==1?90:shop==4?65:46;
    using(var wood=new Bitmap(source+"/animations/common/firewood-poses.png")){
     Rectangle[] rows={new Rectangle(295,42,660,267),new Rectangle(295,344,660,268),
      new Rectangle(302,618,644,306),new Rectangle(303,928,644,302)};
     for(int i=0;i<4;i++){
      var stamp=new Bitmap(w,h);
      using(var g=Graphics.FromImage(stamp)){
       g.InterpolationMode=InterpolationMode.HighQualityBicubic;
       g.PixelOffsetMode=PixelOffsetMode.Half;
       int drawHeight=i<2?(int)Math.Round(h*.86):h;
       paint(g,wood,rows[i],new Rectangle(0,h-drawHeight,w,drawHeight));
      }
      save(stamp);
     }
    }
   }
   if(shop==1){
    save(take(8,12,28,218,129));
    using(var light=take(8,48,97,146,63)){
     foreach(int frame in new[]{14,29}){
      var loaf=take(frame,48,97,146,63);
      for(int y=0;y<63;y++)for(int x=0;x<146;x++){
       var c=loaf.GetPixel(x,y);
       // Recover the crust and anti-aliased outline, excluding the oven glow.
       var bg=light.GetPixel(x,y);
       double alpha=c.A/255.0;
       double back=bg.A/255.0*(frame==14?1:1.185);
       double coverage=Math.Clamp((alpha-back)/(1-back),0,1);
       int ch(int v,int b)=>(int)Math.Clamp(Math.Round((v*alpha-b*back*(1-coverage))/Math.Max(.001,coverage)),0,255);
       loaf.SetPixel(x,y,coverage<.08?Color.FromArgb(0):Color.FromArgb((int)Math.Round(coverage*255),ch(c.R,bg.R),ch(c.G,bg.G),ch(c.B,bg.B)));
      }
      save(loaf);
     }
    }
    var peel=take(14,92,165,244,124);
    for(int y=0;y<124;y++)for(int x=0;x<244;x++)
     if(y>52 && x<105+(y-52)*1.4)peel.SetPixel(x,y,Color.FromArgb(0));
    save(peel);
   }
   if(shop==2){
    save(take(0,16,220,144,22)); // milk surface
    save(take(0,19,7,138,212)); // complete plunger
    save(take(0,16,229,144,13)); // front lip
   }
   if(shop==4)save(take(7,33,76,226,112));
   // Render only the part itself, at the original antialiasing scale.
   void render(Rectangle box,Action<Graphics> fn){
    using(var big=new Bitmap(box.Width*3,box.Height*3)){
     using(var g=Graphics.FromImage(big)){
      g.SmoothingMode=SmoothingMode.AntiAlias;g.InterpolationMode=InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode=PixelOffsetMode.Half;g.ScaleTransform(3,3);g.TranslateTransform(-box.X,-box.Y);
      fn(g);
     }
     var piece=new Bitmap(box.Width,box.Height);
     using(var g=Graphics.FromImage(piece)){
      g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.PixelOffsetMode=PixelOffsetMode.Half;
      g.DrawImage(big,0,0,box.Width,box.Height);
     }
     save(piece);
    }
   }
   if(shop==3){
    using(var closed=new Bitmap(source+"/animations/dessert/dessert-oven.png"))
    using(var opened=new Bitmap(source+"/animations/dessert/oven-open.png"))
    using(var tools=new Bitmap(source+"/animations/dessert/dough-peel.png")){
     render(new Rectangle(0,10,248,141),g=>dessert(g,closed,opened,tools,0,1,1));
     render(new Rectangle(32,23,168,88),g=>dessert(g,closed,opened,tools,0,1,2));
     render(new Rectangle(33,103,164,44),g=>dessert(g,closed,opened,tools,20,1,2));
     render(new Rectangle(38,44,155,63),g=>dessert(g,closed,opened,tools,32,1,3));
     render(new Rectangle(0,0,191,20),g=>paint(g,tools,new Rectangle(95,536,1580,264),new Rectangle(0,0,191,20)));
     render(new Rectangle(0,0,48,35),g=>paint(g,tools,new Rectangle(615,125,550,287),new Rectangle(0,0,48,35)));
     foreach(int frame in new[]{0,2,4,6,64})save(take(frame,108,280,209,118));
    }
   }
   if(shop==6){
    // The moving spindle slides through the stationary sleeve.
    render(new Rectangle(120,40,52,151),g=>shaft(g,46,0,true));
    render(new Rectangle(112,116,68,68),pressBearing);
    for(int j=0;j<4;j++){
     float phase=j/8f;
     render(new Rectangle(5,0,282,96),g=>{g.TranslateTransform(0,-24*phase);crank(g,phase,true);});
    }
    using(var master=new Bitmap(source+"/animations/drinks/press-parts.png"))
     render(new Rectangle(80,184,132,91),g=>paint(g,master,new Rectangle(554,646,413,293),new Rectangle(80,184,132,91)));
    using(var plate=new Bitmap(source+"/grids/press_base.png"))
    using(var mask=new Bitmap(source+"/grids/press_mask.png")){
     void wet(int n,int x,int y,int w,int h){
      var r=new Rectangle(n%4*296+x,n/4*440+y,w,h);
      save(plate.Clone(r,PixelFormat.Format32bppArgb));save(mask.Clone(r,PixelFormat.Format32bppArgb));
     }
     // The old frame also contains the raised wooden head. Restore the
     // unobstructed fruit surface so the moving head never exposes a cutout.
     using(var room=new Bitmap(source+"/../../../Server/assets/textures/ui/farm/workshops/rooms/room_6.png")){
      for(int y=253;y<=285;y++)for(int x=58;x<=236;x++){
       var c=room.GetPixel(x+188,y+434);
       plate.SetPixel(x,y,Color.FromArgb(0));
       mask.SetPixel(x,y,Color.FromArgb(0));
       if(c.R>185 && c.G>75 && c.B<125)
        splitInk(plate,mask,x,y,Color.FromArgb(c.B,c.B,c.B),(c.R-c.B)/255.0);
      }
     }
     wet(0,56,253,182,34);
     foreach(int n in new[]{4,6,8,11,16,19,21})wet(n,44,310,211,77);
     wet(15,139,384,24,16);
     save(take(0,129,400,44,40));
     wet(24,135,413,32,21);
    }
   }
   return index;
  }
 }

 static readonly Rectangle[] wood = {
  new Rectangle(48,175,558,312),new Rectangle(683,175,558,312),
  new Rectangle(47,743,558,312),new Rectangle(685,743,558,312)
 };
 static float ease(float t){ t=Math.Max(0,Math.Min(1,t));return t*t*(3-2*t); }
 static void paint(Graphics g, Bitmap image, Rectangle src, Rectangle dst,float opacity=1){
  if(opacity<=0)return;
  using(var attrs=new ImageAttributes()){
   var matrix=new ColorMatrix();matrix.Matrix33=Math.Min(1,opacity);
   attrs.SetColorMatrix(matrix);
   g.DrawImage(image,dst,src.X,src.Y,src.Width,src.Height,GraphicsUnit.Pixel,attrs);
  }
 }
 static void oven(Graphics g,Bitmap master,Bitmap logs,int frame){
  int n=frame==40?0:frame;
  firebox(g,logs,new Rectangle(40,219,169,86),n);
  // Keep the released dough and its shadow, without the departing peel.
  // The fire below continues on its independent eight-frame cycle.
  if(n>=16 && n<24){
   paint(g,master,new Rectangle(1212,960,404,159),new Rectangle(0,0,404,159));
  }else peel(g,master,n>=24?n-8:n);
 }
 static void kitchen(Graphics g,Bitmap master,Bitmap logs,int frame){
  // Keep the last 11 rows transparent so the coals cannot bleed into the next lid.
  bool simmer=frame>=16&&frame<32;
  int pose=frame<32||frame==48?16:frame%16;
  double t=(frame%16)*Math.PI/8;
  var state=g.Save();
  // Leave the mouth clear for the ingredient, then seat the lid before simmering.
  if(frame<8)g.TranslateTransform(-25*(1-ease(frame/7f)),-75*(1-ease(frame/7f)));
  if(simmer){
   // Rock on the lower rim, lifting only the opposite edge.
   float tilt=(float)Math.Sin(t);
   g.TranslateTransform(146+2.6f*tilt,162-2.1f*Math.Abs(tilt));
   g.RotateTransform(1.1f*tilt);
   g.TranslateTransform(-146,-162);
  }
  paint(g,master,new Rectangle(pose%4*292,pose/4*464,292,380),new Rectangle(0,0,292,380));
  g.Restore(state);
  coalBed(g,logs,new Rectangle(93,407,108,62),frame==48?0:frame);
 }
 static void jam(Graphics g,Bitmap master,Bitmap coal,int frame){
  // The stirrer and jam are separate transparent sprites selected by the recipe.
  coalBed(g,coal,new Rectangle(64,366,94,42),frame==24?0:frame);
 }
 // Project the bakery end-grain art onto each recessed hearth.
 // The upper tier recedes toward the back wall, the front row sits on the sill.
 static void coalBed(Graphics g,Bitmap logs,Rectangle dst,int frame){
  bool deep=dst.Width>100;
  int w=dst.Width*3,h=dst.Height*3;
  using(var projected=new Bitmap(w,h,PixelFormat.Format32bppArgb))
  using(var flat=new Bitmap(w,h,PixelFormat.Format32bppArgb)){
   using(var fg=Graphics.FromImage(flat)){
    fg.InterpolationMode=InterpolationMode.HighQualityBicubic;
    fg.PixelOffsetMode=PixelOffsetMode.Half;
    firebox(fg,logs,new Rectangle(0,0,w,h),frame);
   }
   for(int y=0;y<h;y++){
    float far=1-y/(float)h;
    float scale=1-(deep?.23f:.29f)*far;
    for(int x=0;x<w;x++){
     float u=(x-w*.5f)/scale;
     int sx=(int)(u+w*.5f),sy=y+(int)((deep?10:5)*u*u*4/(w*w));
     if(sx>=0&&sx<w&&sy<h)projected.SetPixel(x,y,flat.GetPixel(sx,sy));
    }
   }
   paint(g,projected,new Rectangle(0,0,w,h),dst);
  }
 }
 // Match the warm stationary stone while retaining engraved grooves, hub and flour.
 // A whole wheel per phase. The hopper and trough are fixed in room space.
 public static void Mill(string source,string output){
  using(var strip=new Bitmap(896,224))
  using(var target=Graphics.FromImage(strip)){
   target.InterpolationMode=InterpolationMode.HighQualityBicubic;
   target.PixelOffsetMode=PixelOffsetMode.Half;
   for(int n=0;n<4;n++)using(var cell=new Bitmap(896,896)){
    using(var g=Graphics.FromImage(cell))
    using(var face=new GraphicsPath()){
     g.SmoothingMode=SmoothingMode.AntiAlias;
     g.ScaleTransform(4,4);
     face.AddBezier(78,32,18,57,6,134,61,180);
     face.AddBezier(61,180,82,185,142,185,163,180);
     face.AddBezier(163,180,218,134,206,57,146,32);
     face.AddLine(146,32,137,53);face.AddLine(137,53,87,53);face.CloseFigure();
     shade(g,face,true,0xffe8c2,0xfbe2bd,0xf9dfba,0xf4d3a9);
     var fixedFrame=g.Save();
     g.SetClip(face);
     g.TranslateTransform(112,112);
     g.RotateTransform(n*15);
     // Repeat the stone grain with each sixth of a turn for a seamless loop.
     for(int arm=0;arm<6;arm++){
      for(int j=0;j<13;j++){
       double a=(j*17%53)*Math.PI/180;
       float r=37+(j*23)%49,sz=.65f+j%4*.36f;
       oval(g,r*(float)Math.Cos(a),r*(float)Math.Sin(a),sz,sz*.87f,j%3==0?0xffedca:0xeecda4);
      }
      using(var groove=new GraphicsPath()){
       groove.AddBezier(30,0,48,0,62,-16,92,-11);
       stroke(g,groove,3.6f,0xffefcf);
       stroke(g,groove,1.6f,0xdca978);
      }
      g.RotateTransform(60);
     }
     g.Restore(fixedFrame);
     // Bronze socket, bevel, four rounded wooden vanes and a brass pin.
     oval(g,112,114,33,33,0xd5a271);
     oval(g,112,112,32,32,0x6c3016);
     oval(g,112,111,29.5f,29.5f,0xd8873a);
     oval(g,112,113,28,28,0x98451d);
     g.TranslateTransform(112,112);
     var axle=g.Save();
     g.RotateTransform(n*22.5f+12);
     for(int k=0;k<4;k++){
      using(var vane=new GraphicsPath()){
       vane.AddBezier(-6,-4,-12,-15,-14,-25,0,-26);
       vane.AddBezier(0,-26,14,-25,12,-15,6,-4);
       vane.CloseFigure();
       shade(g,vane,true,0xffda70,0xffb22d,0xcd661e);
       stroke(g,vane,2.2f,0x713216);
       oval(g,-3,-20,2.5f,2,0xffedaa);
      }
      g.RotateTransform(90);
     }
     g.Restore(axle);
     oval(g,0,0,10.5f,10.5f,0x6d3014);
     oval(g,0,0,8,8,0xffbb36);
     oval(g,-2,-3,3,2.5f,0xffedab);
    }
    target.DrawImage(cell,new Rectangle(n*224,0,224,224),0,0,896,896,GraphicsUnit.Pixel);
   }
   strip.Save(output+"/mill_motion.png",ImageFormat.Png);
  }
 }
 static void firebox(Graphics g,Bitmap logs,Rectangle dst,int n){
  // All log states share the same seven centres and the same firebox silhouette.

  paint(g,logs,wood[0],dst);
  paint(g,logs,wood[1],dst,ease(n/5f));
  float heat=ease((n-3)/6f);
  paint(g,logs,wood[2],dst,heat*(.91f+.09f*(float)Math.Cos(n*Math.PI/4)));
  paint(g,logs,wood[3],dst,heat*(float)(.5+.49*Math.Sin(Math.PI*n/4)));
 }
 static void peel(Graphics g,Bitmap master,int n){
  // Frame 8 has clear separation between the loaded peel and the logs.
  // Translate that entire rigid pose for the approach, keeping the oven light fixed.
  if(n==6||n==7||n==8){
   paint(g,master,new Rectangle(n%4*404,n/4*320,404,153),new Rectangle(0,0,404,153));
   int dx=n==6?56:n==7?32:0,dy=n==6?38:n==7?23:0;
   var st=g.Save();
   g.TranslateTransform(dx,dy);
   using(var p=new GraphicsPath()){
    p.AddPolygon(new Point[]{new Point(0,154),new Point(404,154),new Point(404,320),
       new Point(300,320),new Point(198,218),new Point(148,218),new Point(125,214),new Point(115,211),new Point(0,211)});
    g.SetClip(p,CombineMode.Intersect);
    paint(g,master,new Rectangle(0,640,404,320),new Rectangle(0,0,404,320),n==6?.75f:1);
   }
   g.Restore(st);
  }else if(n==14||n==15){
   // The loaf has been released. Only the empty peel moves.
   paint(g,master,new Rectangle(n%4*404,n/4*320,404,159),new Rectangle(0,0,404,159));
   var st=g.Save();
   if(n==15)g.TranslateTransform(64,44);
   using(var p=new GraphicsPath()){
    p.AddPolygon(new Point[]{new Point(0,165),new Point(404,165),new Point(404,320),
       new Point(300,320),new Point(198,218),new Point(148,218),new Point(125,214),new Point(115,211),new Point(0,211)});
    g.SetClip(p,CombineMode.Intersect);
    paint(g,master,new Rectangle(808,960,404,320),new Rectangle(0,0,404,320),n==15?.62f:1);
   }
   g.Restore(st);
  }else{
   var st=g.Save();
   using(var p=new GraphicsPath()){
    p.AddPolygon(new Point[]{new Point(0,0),new Point(404,0),new Point(404,320),
      new Point(216,320),new Point(216,240),new Point(160,211),new Point(0,211)});
    g.SetClip(p,CombineMode.Intersect);
    paint(g,master,new Rectangle(n%4*404,n/4*320,404,320),new Rectangle(0,0,404,320));
   }
   g.Restore(st);
  }
 }
 // Atlas-local coordinates. Render occluding parts at 3x to keep curved edges smooth.
 static void clip(Graphics g,GraphicsPath p,Action draw){
  var st=g.Save();g.SetClip(p,CombineMode.Intersect);draw();g.Restore(st);
 }
 static void stroke(Graphics g,GraphicsPath p,float w,int rgb,int alpha=255){
  using(var pen=new Pen(Color.FromArgb(alpha,Color.FromArgb(rgb)),w)){
   pen.StartCap=pen.EndCap=LineCap.Round;pen.LineJoin=LineJoin.Round;g.DrawPath(pen,p);
  }
 }
 static void solid(Graphics g,GraphicsPath p,int rgb,int alpha=255){
  using(var brush=new SolidBrush(Color.FromArgb(alpha,Color.FromArgb(rgb))))g.FillPath(brush,p);
 }
 static void whisk(Graphics g,Bitmap original,int frame){
  double t=(frame%16)*Math.PI/16;
  using(var bowl=new GraphicsPath()){
   bowl.AddBezier(9,70,14,52,194,52,199,70);
   bowl.AddBezier(199,70,187,85,21,85,9,70);
   bowl.CloseFigure();
   clip(g,bowl,()=>{
    using(var cream=new LinearGradientBrush(new Point(0,56),new Point(0,84),Color.FromArgb(194,120,52),Color.FromArgb(255,230,172)))
     g.FillEllipse(cream,8,61,192,30);
    if(frame!=16)for(int j=0;j<3;j++){
     double angle=2*t+2*Math.PI*j/3;
     float c=(float)Math.Cos(angle),s=(float)Math.Sin(angle);
     using(var swirl=new GraphicsPath()){
      swirl.AddBezier(104+89*c,72+9*s,104-85*s,72+9*c,104-47*c,72-5*s,104,73);
      swirl.AddBezier(104,73,104-21*c,72-3*s,104-63*s,72+7*c,104+89*c,72+9*s);
      solid(g,swirl,0xffefc7);
     }
    }
   });
  }
  // Two orthogonal wire loops rotate about the same vertical spindle.
  // Their lower arcs disappear behind the surface of the cream.
  using(var submerged=new GraphicsPath()){
   submerged.AddLine(50,9,158,9);submerged.AddLine(158,9,158,70);
   submerged.AddBezier(158,70,121,77,90,74,50,71);submerged.CloseFigure();
   clip(g,submerged,()=>{
    for(int pass=0;pass<2;pass++)for(int j=0;j<4;j++){
     double turn=t+j*Math.PI/2;
     float radial=(float)Math.Cos(turn),depth=(float)Math.Sin(turn);
     if((depth>0?1:0)!=pass)continue;
     using(var wire=new GraphicsPath()){
      wire.AddBezier(104+7*radial,17,104+13*radial,31,104+39*radial,43,104+38*radial,67+depth*4);
      wire.AddBezier(104+38*radial,67+depth*4,104+37*radial,88,104+19*radial,94,104,95);
      stroke(g,wire,15,0x311b15);
      stroke(g,wire,9,depth<0?0x9b8880:0xbcaba2);
      var st=g.Save();g.TranslateTransform(-1.6f,0);stroke(g,wire,3,0xeee5df);g.Restore(st);
     }
    }
   });
  }
  if(frame!=16)using(var fold=new GraphicsPath()){
   fold.AddBezier(56,73,86,80,117,66+4*(float)Math.Sin(2*t),151,74);
   stroke(g,fold,4,0xffde9e);stroke(g,fold,1.7f,0xfff2ca);
  }
  // The entire original ferrule is in front of the wires. Follow its rounded underside.
  using(var socket=new GraphicsPath()){
   socket.AddLine(73,0,135,0);socket.AddLine(135,0,135,5);
   socket.AddBezier(135,5,134,8,125,9,120,9);
   socket.AddLine(120,9,120,19);
   socket.AddBezier(120,19,120,29,88,29,88,19);
   socket.AddLine(88,19,88,9);
   socket.AddBezier(88,9,80,9,74,7,73,4);socket.CloseFigure();
   clip(g,socket,()=>paint(g,original,new Rectangle(270,642,208,92),new Rectangle(0,0,208,92)));
  }
 }
 // Keep the complete bearing in the stationary plate. Only the thread holes
 // are open, so the travelling rod is always behind the curved front edge.
 static void repairFrame(Bitmap plate,Bitmap original){
  // Restore the arch shoulders up to the inside of the bearing.
  for(int y=111;y<=180;y++)for(int x=82;x<=209;x++){
   int px=188+x,py=434+y;
   if(x<124||x>169)plate.SetPixel(px,py,original.GetPixel(px,py));
   else if(y<128)plate.SetPixel(px,py,plate.GetPixel(px,434+110));
  }
  for(int y=21;y<=90;y++)for(int x=229;x<=255;x++){
   var a=plate.GetPixel(188+x,450);var b=plate.GetPixel(188+x,525);
   float t=ease((y-75)/16f);
   plate.SetPixel(188+x,434+y,Color.FromArgb((int)(a.R+(b.R-a.R)*t),
     (int)(a.G+(b.G-a.G)*t),(int)(a.B+(b.B-a.B)*t)));
  }
  // Clear the old broken rim up to the inner faces of the side posts.
  for(int x=50;x<=250;x++)for(int y=242;y<=270;y++)
   plate.SetPixel(188+x,434+y,plate.GetPixel(188+x,434+241));
 }
 const int ink=0x33170c;
 static void shade(Graphics g,GraphicsPath p,bool vertical,params int[] palette){
  var r=p.GetBounds();r.Inflate(.2f,.2f);
  using(var brush=new LinearGradientBrush(r,Color.White,Color.Black,vertical?90f:0f)){
   var stops=new ColorBlend(palette.Length);
   for(int i=0;i<palette.Length;i++){
    stops.Colors[i]=Color.FromArgb(255,Color.FromArgb(palette[i]));
    stops.Positions[i]=i/(float)(palette.Length-1);
   }
   brush.InterpolationColors=stops;g.FillPath(brush,p);
  }
 }
 static void oval(Graphics g,float x,float y,float rx,float ry,int fill,float border=0){
  using(var p=new GraphicsPath()){
   p.AddEllipse(x-rx,y-ry,rx*2,ry*2);solid(g,p,fill);
   if(border>0)stroke(g,p,border,ink);
  }
 }
 static void sleeve(Graphics g,float top,float bottom,float r){
  float l=146-r,h=146+r;
  using(var p=new GraphicsPath()){
   p.AddBezier(l,top,l,top+9,h,top+9,h,top);
   p.AddLine(h,top,h,bottom);p.AddBezier(h,bottom,h,bottom+9,l,bottom+9,l,bottom);p.CloseFigure();
   shade(g,p,false,0x644333,0xa9846b,0xf6ddc4,0xceaf95,0xa38470,0x80604c,0x543327);
   stroke(g,p,4.4f,ink);
   p.Reset();p.AddBezier(l+4,top+6,l+10,top+11,h-11,top+11,h-4,top+6);stroke(g,p,2.3f,0xffedd8);
  }
 }
 static void pressBearing(Graphics g){
  // Leave the bore open above the front lip so the thread passes into the frame.
  var state=g.Save();
  g.ExcludeClip(new Rectangle(129,115,34,14));
  oval(g,146,128,27,7,0xc6aa92,4);
  oval(g,146,128,22,5,ink);
  g.Restore(state);
  sleeve(g,128,170,27);
 }
 static void shaft(Graphics g,float cy,float k,bool movingOnly=false){
  using(var p=new GraphicsPath()){
   p.AddRectangle(new RectangleF(131,cy,30,132));
   shade(g,p,false,0x543323,0xe5c5a7,0x98745b,0x4a2a1b);
   stroke(g,p,4,ink);
   // Threads travel behind both lips of the stationary nut.
   for(float y=62+12*k;y<cy+126;y+=12){
    if(y<cy+11)continue;
    p.Reset();p.AddBezier(132,y+5,137,y+7,157,y,160,y-2);
    stroke(g,p,12,ink);stroke(g,p,6.5f,0xa5826a);
    p.Reset();p.AddBezier(134,y+4,139,y+4,149,y+1,153,y-1);stroke(g,p,2.7f,0xffebce);
   }
  }
  sleeve(g,cy+119,cy+137,17);
  if(!movingOnly)pressBearing(g);
 }
 static void arm(Graphics g,float x,float y,float dx,float dy,float radius){
  var st=g.Save();g.TranslateTransform(x,y);
  g.RotateTransform((float)(Math.Atan2(dy,dx)*180/Math.PI));
  float len=(float)Math.Sqrt(dx*dx+dy*dy);
  using(var p=new GraphicsPath()){
   p.AddLine(0,-12,len,-12);p.AddLine(len,-12,len,12);p.AddLine(len,12,0,12);
   p.AddBezier(0,12,-7,12,-7,-12,0,-12);p.CloseFigure();
   if(dx>=0)shade(g,p,true,0xe27a0c,0xffc04b,0xf1991d,0xac4f05);
   else shade(g,p,true,0xac4f05,0xf1991d,0xffc04b,0xe27a0c);
   stroke(g,p,4,ink);
   p.Reset();float hy=dx<0?6:-6;p.AddLine(2,hy,len,hy);stroke(g,p,2.6f,0xffdb78);
  }
  g.Restore(st);x+=dx;y+=dy;
  using(var p=new GraphicsPath()){
   p.AddEllipse(x-radius,y-radius,2*radius,2*radius);
   shade(g,p,true,0xffbe44,0xf3a023,0xcb6206,0x8b3902);stroke(g,p,4.4f,ink);
  }
  oval(g,x-3,y-4,radius*.75f,radius*.66f,0xec8e14);
  oval(g,x-5,y-9,10,6,0xffb733);oval(g,x-7,y-11,5,2.6f,0xffeb96);
 }
 static void crank(Graphics g,float k,bool handleOnly=false){
  float cy=46+24*k;
  double angle=k*2*Math.PI;
  float c=(float)Math.Cos(angle),s=(float)Math.Sin(angle);
  if(s<0){s=-s;c=-c;}
  if(!handleOnly)shaft(g,cy,k);
  arm(g,146,cy,-108*c,-19*s,24-3*s);
  oval(g,146,cy-21,24,7,0xc9a48a,4);
  oval(g,146,cy-21,18,3,0xf6e0c8);
  sleeve(g,cy-21,cy+20,24);
  // Front socket moves along the cylinder, not across a rectangular crop.
  float x=146+22*c,y=cy+4*s;
  oval(g,x,y,3+10*s,14,0x5a2e11,3);
  arm(g,x,y,86*c,15*s,24+3*s);
 }
 static void rim(Graphics g){
  using(var p=new GraphicsPath()){
   p.AddEllipse(47,248,200,52);
   shade(g,p,false,0x77523c,0xd3ad88,0xffe7cd,0xc59e80,0x805538);stroke(g,p,4,ink);
   p.Reset();p.AddEllipse(47,245,200,49);
   shade(g,p,true,0xffebcb,0xbb9270,0xffebcd);stroke(g,p,4,ink);
   p.Reset();p.AddEllipse(58,253,178,33);
   shade(g,p,true,0xec7910,0xffb623,0xff9513,0xe06907);stroke(g,p,3.7f,ink);
   p.Reset();p.AddBezier(73,268,79,263,90,263,99,262);stroke(g,p,3,0xffdf71);
   p.Reset();p.AddBezier(205,264,211,264,217,266,219,268);stroke(g,p,2.5f,0xffd054);
  }
 }
 // All three surfaces meet on the same arc. The tray floor extends into
 // the chute rather than closing across the spout.
 static void basketEdge(GraphicsPath p){
  p.AddBezier(55,318,68,345,224,345,239,318);
 }
 static void trough(GraphicsPath p){
  basketEdge(p);
  p.AddBezier(239,318,240,335,212,344,169,346);
  p.AddBezier(169,346,162,349,161,369,159,383);
  p.AddBezier(159,383,158,389,144,389,143,383);
  p.AddBezier(143,383,140,369,142,349,133,346);
  p.AddBezier(133,346,88,345,54,335,55,318);
  p.CloseFigure();
 }
 static void pressBase(Graphics g,Bitmap original){
  using(var p=new GraphicsPath()){
   // Underpaint past the edge of the old basket to eliminate exposed pixels.
   p.AddBezier(54,316,82,301,217,301,240,316);
   p.AddBezier(240,316,251,357,44,357,54,316);
   solid(g,p,0x381908);
   p.Reset();trough(p);
   shade(g,p,true,0x421808,0x803e0e,0x532408,0xbb956c,0xf3ceb0);
   stroke(g,p,2,0x39160b);
   p.Reset();basketEdge(p);
   p.AddLine(239,318,245,290);p.AddLine(245,290,49,290);p.CloseFigure();
   clip(g,p,()=>paint(g,original,new Rectangle(237,724,196,59),new Rectangle(49,290,196,51)));
   p.Reset();basketEdge(p);stroke(g,p,3.5f,0x32150b);
   // Front bevel turns down on both sides of the open outlet.
   p.Reset();p.AddBezier(62,330,77,343,114,346,132,347);
   p.AddBezier(132,347,141,349,138,371,142,384);
   p.StartFigure();p.AddBezier(237,328,225,341,196,345,170,347);
   p.AddBezier(170,347,162,349,164,371,160,384);
   stroke(g,p,2,0xffde9f);
  }
  rim(g);
 }
 static void drainage(Graphics g,Bitmap liquid,int n){
  float pool=ease((n-4)/4f)*(1-ease((n-15)/5f));
  float flow=ease((n-6)/4f)*(1-ease((n-19)/5f));
  int[] xs={74,94,121,152,183,209,228},ys={317,322,325,326,325,322,317};
  int[] land={333,338,342,343,341,337,332};
  int[] delays={3,1,2,0,1,3,2};
  // The liquid rises from the floor. A curved wave advances down the channel.
  if(pool>0||flow>0){
   using(var path=new GraphicsPath()){
    trough(path);
    clip(g,path,()=>{
     float top=345-9*pool+43*ease((n-18)/5f);
     float end=346+47*ease((n-6)/4f);
     using(var wave=new GraphicsPath()){
      wave.AddBezier(53,top-19,70,top+6,221,top+6,241,top-19);
      wave.AddLine(241,top-19,241,end-6);
      wave.AddLine(241,end-6,163,end-6);
      wave.AddBezier(163,end-6,161,end-1,155,end+1,151,end+1);
      wave.AddBezier(151,end+1,145,end+1,140,end-1,139,end-6);
      wave.AddLine(139,end-6,53,end-6);
      wave.CloseFigure();
      g.SetClip(wave,CombineMode.Intersect);
      shade(g,path,true,0xe67504,0xffb71d,0xff9908,0xffbf26);
      using(var shine=new GraphicsPath()){
       shine.AddBezier(143,349,146,359,142,378,148,385);
       stroke(g,shine,2.3f,0xffed86);
       // Short reflections travel inwards; no continuous ring across the outlet.
       for(int s=-1;s<=1;s+=2)for(int i=0;i<2;i++){
        float d=86-((n*6+i*36+(s+1)*5)%72);
        float x=150+s*d,y=344-.0017f*d*d;
        shine.Reset();shine.AddBezier(x,y,x-s*4,y+1,x-s*7,y+2,x-s*11,y+2);
        stroke(g,shine,1.55f,0xffec86);
       }
      }
     }
    });
   }
  }
  for(int j=0;j<xs.Length;j++){
   int delay=delays[j];
   float amount=ease((n-2-delay)/3f)*(1-ease((n-12-delay)/4f));
   if(amount<=0)continue;
   int x=xs[j],y=ys[j]+1;
   float tip=y+(land[j]-y)*Math.Min(1,amount*1.3f);
   float w=2+amount*(4+.8f*(float)Math.Sin(.82*n+2.1*j));
   float drift=(float)Math.Sin(n*.63+j*1.5);
   using(var jet=new GraphicsPath()){
    jet.AddBezier(x,y,x+drift,y+3,x-drift,tip-2,x+drift,tip);
    stroke(g,jet,w+1,0xb45505);
    stroke(g,jet,w-1,0xffae0b);
    stroke(g,jet,1.1f,0xffed87);
    if(tip>=land[j]-.1f){
     oval(g,x,tip,5,1.8f,0xffb213);
     oval(g,x-2,tip-.6f,1.7f,.65f,0xffec92);
    }
   }
  }
 }
 static void press(Graphics g,Bitmap master,Bitmap liquid,int frame){
  int n=frame==40?0:frame;
  float k=ease(n/8f)-ease((n-13)/8f);
  crank(g,k);
  using(var opening=new GraphicsPath()){
   opening.AddLine(60,160,234,160);opening.AddLine(234,160,234,269.5f);
   opening.AddBezier(234,269.5f,234,277.5f,195,284.15f,147,284.15f);
   opening.AddBezier(147,284.15f,99,284.15f,60,277.5f,60,269.5f);opening.CloseFigure();
   clip(g,opening,()=>paint(g,master,new Rectangle(554,646,413,293),new Rectangle(80,184+(int)Math.Round(k*24),132,91)));
  }
  drainage(g,liquid,n);
  float outT=ease((n-24)/5f),inT=ease((n-26)/5f);
  int left=131+(int)(outT*62);
  float level=ease((n-12)/11f);
  cup(g,liquid,left,level,1-outT);
  if(inT>0)cup(g,liquid,131-(int)(62*(1-inT)),0,inT);
  if(n<10||n>23)return;
  // Both banks turn over the lip at x=143 and 159. Carry the very same
  // gold down to the cup; gravity narrows it below the spillway.
  int end=431-(int)Math.Round(16*level);
  float tip=n==10?393:n==11?404:end;
  float r=n==10?2.4f:n==11?3.6f:n>=21?2:4.4f;
  float sway=(float)Math.Sin((n-11)*.95)*1.1f;
  if(n<=21){
   using(var fall=new GraphicsPath()){
    float neck=Math.Min(398,tip-2);
    fall.AddBezier(143,382,143,388,151-r+sway,390,151-r+sway,neck);
    float foot=n>=12?2.7f:r;
    float hit=tip-(n>=12?4:0);
    fall.AddBezier(151-r+sway,neck,151-r+sway,neck+1,151-foot,hit-2,151-foot,hit);
    if(n>=12){
     float a=6+2*(float)Math.Sin(n*1.4);
     fall.AddBezier(151-foot,hit,144,hit-a,139,hit-a+1,144,hit-1);
     fall.AddBezier(144,hit-1,146,tip+1,156,tip+1,158,hit-1);
     fall.AddBezier(158,hit-1,163,hit-10+a/2,158,hit-12+a/2,151+foot,hit);
    }else fall.AddBezier(151-r,tip,151-r,tip+3,151+r,tip+3,151+r,tip);
    fall.AddBezier(151+foot,hit,151+foot,hit-2,151+r+sway,neck+1,151+r+sway,neck);
    fall.AddBezier(151+r+sway,neck,151+r+sway,390,159,388,159,382);
    fall.CloseFigure();
    // Stroke the two banks and the splash, leaving the top open.
    using(var banks=(GraphicsPath)fall.Clone()){
     var types=banks.PathTypes;types[types.Length-1]&=0x7f;
     using(var open=new GraphicsPath(banks.PathPoints,types))stroke(g,open,1.6f,0x9a4905);
    }
    shade(g,fall,true,0xffba21,0xffb71c,0xffaf0b,0xffa505);
    using(var highlight=new GraphicsPath()){
     highlight.AddBezier(147,382,148,386,150-r*.55f+sway,389,151-r*.55f+sway,neck);
     stroke(g,highlight,1.8f,0xffed86);
     if(tip>408){
      highlight.Reset();
      highlight.AddBezier(151-r*.55f+sway,neck,149,403,149,tip-6,150,tip-3);
      stroke(g,highlight,1.4f,0xffdc55);
     }
    }
   }
  }else{
   int top=388+10*(n-22);
   paint(g,liquid,new Rectangle(1478,442,115,398),new Rectangle(146,top,10,end-top),1-(n-21)*.23f);
  }
  // The front half of the glass rim hides the middle of the falling stream.
  using(var lip=new GraphicsPath()){
   lip.AddBezier(132,406,139,411,163,411,170,406);
   lip.AddLine(170,406,170,409);
   lip.AddBezier(170,409,163,414,139,414,132,409);
   lip.CloseFigure();
   clip(g,lip,()=>paint(g,liquid,new Rectangle(98,48,286,319),new Rectangle(131,401,40,37)));
  }
 }
 static void cup(Graphics g,Bitmap sheet,int x,float level,float alpha){
  if(alpha<=0)return;
  var cupBox=new Rectangle(x,401,40,37);
  if(level>=.999f){
   paint(g,sheet,new Rectangle(1391,46,288,321),cupBox,alpha);
   return;
  }
  paint(g,sheet,new Rectangle(98,48,286,319),cupBox,alpha);
  if(level<=0)return;
  int h=4+(int)Math.Round(18*level),w=28+(int)Math.Round(5*level);
  paint(g,sheet,new Rectangle(1412,143,248,198),new Rectangle(x+20-w/2,434-h,w,h),alpha*Math.Min(1,level*8));
 }
 // Keep the animation canvas at 1:1. Only fit the margins and floor
 // between the original inner frame and the mill's shared controls.
 static void layoutRoom(Bitmap scene,string output,int id){
  int[] left={39,40,36,33,40,37,37},right={718,719,717,713,716,716,714};
  int[] crown={16,20,19,19,20,20,20};
  int[] sx={left[id],120,655,right[id]},dx={39,120,655,718};
  int[] sy={0,222+crown[id]-16,350,948,id<=3?990:1007};
  int[] dy={0,222,350,948,1009};
  using(var mill=new Bitmap(output+"/rooms/room_0.png"))
  using(var frame=new Bitmap(752,1359,PixelFormat.Format32bppArgb)){
   using(var g=Graphics.FromImage(frame)){
    g.CompositingMode=CompositingMode.SourceCopy;
    g.PixelOffsetMode=PixelOffsetMode.Half;
    g.InterpolationMode=InterpolationMode.HighQualityBicubic;
    g.DrawImage(mill,new Rectangle(0,0,752,1359),0,0,752,1359,GraphicsUnit.Pixel);
    for(int j=0;j<4;j++)for(int i=0;i<3;i++){
     int l=sx[i],r=sx[i+1],a=dx[i],b=dx[i+1];
     g.DrawImage(scene,Rectangle.FromLTRB(a,dy[j],b,dy[j+1]),l,sy[j],r-l,sy[j+1]-sy[j],GraphicsUnit.Pixel);
    }
   }
   // The title and flower corners end on the gold rail above the coloured arch.
   int[] rail={323,301,272,249,230,214,201,189,181,174,169,164,161,158,155,153,152,152};
   for(int x=39;x<718;x++){
    float d=Math.Max(0,Math.Min(rail.Length-1,(Math.Min(x,756-x)-30)/20f));
    int i=(int)d;
    int edge=(int)Math.Round(rail[i]+(rail[Math.Min(i+1,rail.Length-1)]-rail[i])*(d-i))-10;
    for(int y=0;y<edge+6;y++){
     var c=mill.GetPixel(x,y);
     if(y>=edge-2){
      var s=frame.GetPixel(x,y);
      float t=ease((y-edge+2)/8f);
      c=Color.FromArgb((int)(c.R+t*(s.R-c.R)),(int)(c.G+t*(s.G-c.G)),(int)(c.B+t*(s.B-c.B)));
     }
     frame.SetPixel(x,y,c);
    }
    for(int y=989;y<1009;y++){
     var a=frame.GetPixel(x,y);var b=mill.GetPixel(x,y);float t=ease((y-989)/20f);
     frame.SetPixel(x,y,Color.FromArgb((int)(a.R+t*(b.R-a.R)),(int)(a.G+t*(b.G-a.G)),(int)(a.B+t*(b.B-a.B))));
    }
   }
   frame.Save(output+"/rooms/room_"+id+".png",ImageFormat.Png);
  }
 }
 public static void LayoutStatic(string source,string output,int id){
  using(var b=new Bitmap(source+"/rooms/room_"+id+"-base.png")){
   // Use the intact rim from the original woodwork. Leave the centre
   // clear of the old handle so the churn can move independently.
   if(id==2)using(var wood=new Bitmap(source+"/rooms/original-2.png")){
    for(int x=267;x<=445;x++)for(int y=570;y<600;y++){
     float w=ease((Math.Abs(x-356)-38)/15f)*ease((600-y)/5f);
     if(w<=0)continue;
     var a=b.GetPixel(x,y);var c=wood.GetPixel(x,y);
     b.SetPixel(x,y,Color.FromArgb((int)(a.R+w*(c.R-a.R)),(int)(a.G+w*(c.G-a.G)),(int)(a.B+w*(c.B-a.B))));
    }
   }
   layoutRoom(b,output,id);
  }
 }
 static void plate(string source,string output,int id,Bitmap original){
  using(var b=new Bitmap(source+"/rooms/room_"+id+"-base.png")){
   if(id==6)repairFrame(b,original);
   using(var ctx=Graphics.FromImage(b)){
    ctx.SmoothingMode=SmoothingMode.AntiAlias;
    ctx.InterpolationMode=InterpolationMode.HighQualityBicubic;
    ctx.PixelOffsetMode=PixelOffsetMode.Half;
    if(id==3){
     ctx.TranslateTransform(270,642);
     // Keep the socket root at the mixer head; the rounded lower part is on the atlas.
     paint(ctx,original,new Rectangle(270,642,208,8),new Rectangle(0,0,208,8));
     using(var rim=new GraphicsPath()){
      rim.AddBezier(11,60,46,44,162,44,197,60);
      stroke(ctx,rim,5,0x32170d);
     }
    }else{
     // Restore the foot and adjacent floor from the intact source, outside the moving cell.
     var foot=new Rectangle(490,918,86,18);
     ctx.DrawImage(original,foot,foot,GraphicsUnit.Pixel);
     ctx.TranslateTransform(188,434);

     using(var band=new Bitmap(222*3,156*3)){
      using(var smooth=Graphics.FromImage(band)){
       smooth.SmoothingMode=SmoothingMode.AntiAlias;
       smooth.PixelOffsetMode=PixelOffsetMode.Half;
       smooth.ScaleTransform(3,3);
       smooth.TranslateTransform(-36,-238);
       pressBase(smooth,original);
      }
      ctx.DrawImage(band,new Rectangle(36,238,222,156),0,0,666,468,GraphicsUnit.Pixel);
     }
    }
   }
   layoutRoom(b,output,id);
  }
 }
 // Replace only the connected plaster. The arch, window and machinery
 // are bounded by dark ink and keep their original antialiased silhouettes.
 public static void Walls(string source,string output){
  using(var texture=new Bitmap(source+"/rooms/plaster.png"))
  using(var wall=new Bitmap(texture,752,830)){
   for(int id=0;id<7;id++){
    string path=output+"/rooms/room_"+id+".png";
    using(var frame=new Bitmap(752,1359,PixelFormat.Format32bppArgb)){
     using(var src=new Bitmap(id==0?source+"/rooms/room_0-base.png":path))
     using(var g=Graphics.FromImage(frame)){
      g.CompositingMode=CompositingMode.SourceCopy;g.DrawImage(src,new Rectangle(0,0,752,1359),0,0,752,1359,GraphicsUnit.Pixel);
     }
     var q=new System.Collections.Generic.Queue<int>();var seen=new bool[752*830];
     q.Enqueue(390*752+245);
     while(q.Count>0){
      int k=q.Dequeue(),x=k%752,y=k/752;
      if(x<53||x>694||y<225||y>=823||seen[k])continue;
      seen[k]=true;
      var c=frame.GetPixel(x,y);
      if(c.R<186||c.G<136||c.B<93||c.R-c.G>78||c.G-c.B>86)continue;
      var t=wall.GetPixel(x,y);
      double dark=23*Math.Pow((x-375)/322.0,2)+13*Math.Pow((y-535)/295.0,2);
      double w=ease((c.R-186)/38f);
      frame.SetPixel(x,y,Color.FromArgb(c.A,(int)(c.R+(t.R-dark-c.R)*w),(int)(c.G+(t.G-dark-c.G)*w),(int)(c.B+(t.B-dark-c.B)*w)));
      q.Enqueue(k+1);q.Enqueue(k-1);q.Enqueue(k+752);q.Enqueue(k-752);
     }
     if(id==0){
      for(int y=-41;y<=41;y++)for(int x=-41;x<=41;x++){
       double r=Math.Sqrt(x*x+y*y);
       if(r<32.7||Math.Abs(x)>36||Math.Abs(y)>36)continue;
       var c=frame.GetPixel(358+x,771+y);
       if(c.R<185&&r<34)continue;
       var b=frame.GetPixel(358+(int)(x*1.65),771+(int)(y*1.65));
       frame.SetPixel(358+x,771+y,b);
      }
     }
     frame.Save(path,ImageFormat.Png);
    }
   }
  }
 }
 // Local coordinates are relative to (162,330) on the dessert illustration.
 static void dessert(Graphics g,Bitmap closed,Bitmap opened,Bitmap tools,int n,int pieces=1,int layer=0){
  float door=n<16||n==64?0:n<32?Math.Min(ease((n-16)/4f),ease((31-n)/3f)):n<48?0:Math.Min(ease((n-48)/4f),ease((63-n)/4f));
  Rectangle box=new Rectangle(3,15,242,132);
  // Use the same recessed cavity and shelf at every hinge angle.
  if(layer==0||layer==1){
  paint(g,closed,new Rectangle(0,0,closed.Width,closed.Height),box);
  var hinge=g.Save();
  g.SetClip(new Rectangle(9,15,226,91),CombineMode.Intersect);
  paint(g,opened,new Rectangle(0,0,opened.Width,opened.Height),box);
  g.Restore(hinge);
  }
  if((layer==0||layer==3)&&n>=32&&n<48){
   using(var window=new GraphicsPath()){
    window.AddArc(43,49,28,28,180,90);window.AddArc(160,49,28,28,270,90);
    window.AddArc(160,80,28,20,0,90);window.AddArc(43,80,28,20,90,90);window.CloseFigure();
    int light=92+(int)(15*Math.Sin(n*Math.PI/8));
    using(var glow=new LinearGradientBrush(new Point(0,49),new Point(0,100),Color.FromArgb(light,135,40,3),Color.FromArgb(light,255,157,27)))g.FillPath(glow,window);
   }
   double t=(n-32)*Math.PI/4;
   using(var rim=new SolidBrush(Color.FromArgb(117,53,8)))g.FillEllipse(rim,62,87,111,15);
   using(var tray=new SolidBrush(Color.FromArgb(252,179,43)))g.FillEllipse(tray,63,87,109,12);
   using(var glint=new SolidBrush(Color.FromArgb(255,236,141)))for(int i=0;i<3;i++){
    double angle=t+i*Math.PI*2/3;
    g.FillEllipse(glint,114+(int)(49*Math.Cos(angle)),92+(int)(5*Math.Sin(angle)),7,2);
   }
  }
  if(layer==1||layer==3)return;
  // The open flap occupies x=35..195, y=105..145. Keep the paddle
  // entirely to its right during the lift, then slide above the hinge.
  float lift=ease((n-16)/4f);
  float insert=ease((n-20)/4f);
  float retract=ease((n-25)/3f);
  float headX=212+74*ease((n-16)/2f)-168*insert;
  float headY=357-279*lift+14*ease((n-23)/2f);
  if(layer==0&&n>=16&&n<28){
   int x=(int)Math.Round(headX+176*retract);
   int y=(int)Math.Round(headY-5*retract);
   if(x-52<195 && y+10>105 && y-10<145)
     throw new InvalidOperationException("Peel intersects the oven door at frame "+n);
   paint(g,tools,new Rectangle(95,536,1580,264),new Rectangle(x-52,y-10,191,20),1-retract);
  }
  if(layer==0&&n>=16&&n<40){
   float grow=ease((n-32)/7f);
   int h=(int)(23+12*grow);
   int y=(int)Math.Round(headY-4+6*ease((n-25)/2f));
   int width=pieces==1?48:39;
   for(int j=0;j<pieces;j++){
    int x=(int)Math.Round(headX+(j-(pieces-1)*.5)*46);
    paint(g,tools,new Rectangle(615,125,550,287),new Rectangle(x-width/2,y-h,width,h));
   }
  }
  // The pane rotates about its lower rail. Through it the walls and
  // tray remain visible, even when the heater is off.
  float hingeAngle=door*2.08f;
  float height=62*(float)Math.Cos(hingeAngle);
  if(height>1){
   var pane=g.Save();
   g.TranslateTransform(0,106-height);g.ScaleTransform(1,height/62);
   using(var glass=new GraphicsPath()){
    glass.AddArc(42,0,30,30,180,90);glass.AddArc(159,0,30,30,270,90);
    glass.AddArc(159,32,30,30,0,90);glass.AddArc(42,32,30,30,90,90);glass.CloseFigure();
    using(var tint=new LinearGradientBrush(new Rectangle(42,0,147,62),Color.FromArgb(70,158,188,208),Color.FromArgb(26,255,222,192),90f))g.FillPath(tint,glass);
    clip(g,glass,()=>{
     using(var gloss=new SolidBrush(Color.FromArgb(92,255,251,228))){
      g.FillPolygon(gloss,new Point[]{new Point(72,3),new Point(86,3),new Point(54,49),new Point(40,49)});
      g.FillPolygon(gloss,new Point[]{new Point(93,3),new Point(98,3),new Point(71,42),new Point(66,42)});
     }
     using(var line=new Pen(Color.FromArgb(106,255,221,185),1.6f))g.DrawLine(line,52,3,178,3);
    });
    stroke(g,glass,3.1f,0x4b1c0d);
   }
   using(var handle=new GraphicsPath()){
    handle.AddArc(76,-15,15,15,90,180);handle.AddArc(150,-15,15,15,270,180);handle.CloseFigure();
    clip(g,handle,()=>paint(g,closed,new Rectangle(582,109,601,74),new Rectangle(76,-15,89,15)));
    stroke(g,handle,1.6f,0x4b1c0d);
   }
   g.Restore(pane);
  }else if(height<0){
   paint(g,opened,new Rectangle(235,604,1170,270),new Rectangle(35,105,160,(int)(-height*1.28f)));
  }
 }
 // The splash follows the paddle at runtime. Keep the barrel clear.
 static void dairy(Graphics g,Bitmap master,int frame){
  int[] offset={0,2,8,16,26,36,44,49,51,49,44,36,26,16,8,2,22};
  int x0=frame%4*176,y0=frame/4*248;
  using(var cell=master.Clone(new Rectangle(x0,y0,176,248),PixelFormat.Format32bppArgb)){
   if(frame!=16){
    for(int y=150;y<223;y++)for(int x=19;x<156;x++){
     int rel=y-offset[frame];
     if(rel<194){
      cell.SetPixel(x,y,master.GetPixel(x,744+rel+26));
     }else if(rel<=217){
      var c=master.GetPixel(x,rel);
      // The lowest part of the wood is only exposed in the top pose.
      int l=0,r=0;
      if(x>=54&&x<=64&&rel<212){l=53;r=65;}
      if(x>=114&&x<=126&&rel<203){l=113;r=127;}
      if(x>=109&&x<=116&&rel>=214){l=108;r=117;}
      if(l!=0){
       // Follow the curvature of the carved highlight, sampling intact grain
       // on either side of each baked-in drop rather than mirroring a block.
       double w=(x-l)/(double)(r-l);
       double slope=rel<204?-.0035:-.0028;
       int u=rel+(int)Math.Round(slope*((l-88)*(l-88)-(x-88)*(x-88)));
       int v=rel+(int)Math.Round(slope*((r-88)*(r-88)-(x-88)*(x-88)));
       var left=master.GetPixel(l,u);var right=master.GetPixel(r,v);
       c=Color.FromArgb((int)(left.A*(1-w)+right.A*w),(int)(left.R*(1-w)+right.R*w),
          (int)(left.G*(1-w)+right.G*w),(int)(left.B*(1-w)+right.B*w));
      }
      if(y<220)cell.SetPixel(x,y,c);
     }else if(y<221)cell.SetPixel(x,y,Color.Transparent);
    }
   }
   paint(g,cell,new Rectangle(0,0,176,248),new Rectangle(0,0,176,248));
  }
 }
 public static void Pack(string source,string output,int id){
  int w=id==1?404:id==2?176:id==3?496:id==4?292:id==5?248:296,h=id==1?320:id==2?248:id==3?440:id==4?480:id==5?412:440;
  int count=id==1?40:id==3?64:id==4?48:id==5?24:id==2?16:32,cols=id==3||id==4?8:4;
  using(var opened=id==3?new Bitmap(source+"/animations/dessert/oven-open.png"):null)
  using(var tools=id==3?new Bitmap(source+"/animations/dessert/dough-peel.png"):null)
  using(var master=id==3?null:new Bitmap(source+(id==6?"/animations/drinks/press-parts.png":"/animations/masters/motion_"+id+"-master.png")))
  using(var original=id==1||id==2||id==4||id==5?null:new Bitmap(source+"/rooms/original-"+id+".png"))
  using(var art=id==2?null:id==3?new Bitmap(source+"/animations/dessert/dessert-oven.png"):new Bitmap(source+(id==1||id==4||id==5?"/animations/common/embers.png":"/animations/drinks/liquid.png")))
  using(var atlas=new Bitmap(w*cols,h*(count/cols+1),PixelFormat.Format32bppArgb)){
   if(id==3||id==6)plate(source,output,id,original);
   using(var target=Graphics.FromImage(atlas)){
    target.InterpolationMode=InterpolationMode.HighQualityBicubic;
    target.PixelOffsetMode=PixelOffsetMode.Half;
    for(int n=0;n<=count;n++){
     var dst=new Rectangle(n%cols*w,n/cols*h,w,h);
     if(id==1||id==4||id==5){
      var st=target.Save();target.TranslateTransform(dst.X,dst.Y);target.SetClip(new Rectangle(0,0,w,h));
      if(id==1)oven(target,master,art,n);else if(id==4)kitchen(target,master,art,n);else jam(target,master,art,n);target.Restore(st);continue;
     }
     using(var cell=new Bitmap(w*3,h*3,PixelFormat.Format32bppArgb)){
      using(var g=Graphics.FromImage(cell)){
       g.SmoothingMode=SmoothingMode.AntiAlias;
       g.InterpolationMode=InterpolationMode.HighQualityBicubic;
       g.PixelOffsetMode=PixelOffsetMode.Half;
       g.ScaleTransform(3,3);
       if(id==2)dairy(g,master,n);else if(id==3){
        var saved=g.Save();
        g.TranslateTransform(108,312);
        whisk(g,original,Math.Min(n,16));
        g.Restore(saved);
        dessert(g,art,opened,tools,n);
       }else press(g,master,art,n);
      }
      target.DrawImage(cell,dst,0,0,w*3,h*3,GraphicsUnit.Pixel);
     }
    }
   }
   if(id==4){
    // Scaled sprites can otherwise sample a neighbour's logs above the lid.
    for(int n=0;n<=count;n++)for(int k=0;k<w;k++)for(int pad=0;pad<4;pad++){
     int px=n%cols*w+k,py=n/cols*h;
     if(atlas.GetPixel(px,py+pad).A!=0||atlas.GetPixel(px,py+h-1-pad).A!=0)
      throw new InvalidOperationException("Kitchen frame "+n+" lost its transparent gutter");
    }
   }
   atlas.Save(output+"/motion_"+id+".png",ImageFormat.Png);
  }
 }
 // Pack copies of painted parts. The moving handle has no liquid or wall pixels.
 // Source-over: a white mask tinted by Sprite.color adds pigment. The
 // neutral plate retains the original highlights, opacity and occluding art.
 static void splitInk(Bitmap plate,Bitmap mask,int x,int y,Color neutral,double pigment){
  int a=neutral.A, m=Math.Min(a,(int)Math.Round(a*Math.Clamp(pigment,0,1)));
  int channel(int v)=>m==a?0:Math.Min(255,(int)Math.Round((double)v*a/(a-m)));
  int alpha=m==255?0:(int)Math.Round(255.0*(a-m)/(255-m));
  plate.SetPixel(x,y,Color.FromArgb(alpha,channel(neutral.R),channel(neutral.G),channel(neutral.B)));
  if(m>0)mask.SetPixel(x,y,Color.FromArgb(m,255,255,255));
 }
 public static void Press(string source,string output){
  using(var room=new Bitmap(output+"/rooms/room_6.png"))
  using(var plate=new Bitmap(source+"/grids/motion_6.png"))
  using(var mask=new Bitmap(plate.Width,plate.Height)){
   for(int n=0;n<32;n++){
    int ox=n%4*296,oy=n/4*440;
    for(int y=252;y<439;y++)for(int x=46;x<250;x++){
     int u=ox+x,v=oy+y;
     var c=plate.GetPixel(u,v);
     if(y<290){
      var s=room.GetPixel(x+188,y+434);
      if(s.R>185 && s.G>75 && s.B<125 && x>=58 && x<=236 && y>=253 && y<=285 && c.A<255){
       double a=c.A/255.0;
       int mix(int top)=>(int)Math.Round(top*a+s.B*(1-a));
       splitInk(plate,mask,u,v,Color.FromArgb(mix(c.R),mix(c.G),mix(c.B)),(s.R-s.B)*(1-a)/255);
      }
     }else if(y>=316 && c.A>0 && (y<401 || (c.R>c.B+55 && c.G>c.B+26))){
      splitInk(plate,mask,u,v,Color.FromArgb(c.A,c.B,c.B,c.B),(c.R-c.B)/255.0);
     }
    }
   }
   foreach(var image in new[]{plate,mask}){
    using(var draw=Graphics.FromImage(image)){
     for(int j=0;j<3;j++){
      int n=4+j*2,x=(j+1)*296;
      draw.DrawImage(image,x,3520,new Rectangle(n%4*296,n/4*440,296,304),GraphicsUnit.Pixel);
      draw.DrawImage(image,x,3824,new Rectangle(0,304,296,136),GraphicsUnit.Pixel);
     }
    }
   }
   plate.Save(source+"/grids/press_base.png",ImageFormat.Png);
   mask.Save(source+"/grids/press_mask.png",ImageFormat.Png);
  }
 }
 public static void Parts(string source,string output){
  using(var parts=new Bitmap(source+"/animations/common/process-parts.png"))
  using(var pan=new Bitmap(source+"/animations/kitchen/skillet.png"))
  using(var toolsPair=new Bitmap(source+"/animations/jam/jam-tools.png"))
  using(var kitchen=new Bitmap(output+"/rooms/room_4.png"))
  using(var jam=new Bitmap(output+"/rooms/room_5.png"))
  using(var sheet=new Bitmap(8*320,3*192))
  using(var g=Graphics.FromImage(sheet)){
   g.InterpolationMode=InterpolationMode.HighQualityBicubic;
   g.PixelOffsetMode=PixelOffsetMode.Half;
   Action<int,Bitmap,Rectangle> put=(i,b,r)=>paint(g,b,r,new Rectangle(i%8*320+3,i/8*192+3,314,186));
   Rectangle[] crops={new Rectangle(110,110,264,250),new Rectangle(547,123,232,220),new Rectangle(955,70,290,320),new Rectangle(1399,158,304,211),new Rectangle(59,623,327,118),new Rectangle(540,523,253,304),new Rectangle(953,484,304,351),new Rectangle(1367,565,355,230)};
   put(8,pan,new Rectangle(228,294,1356,335));
   using(var lid=new Bitmap(source+"/grids/motion_4.png"))
    put(23,lid,new Rectangle(30,6*480+79,232,108));
   // Match the existing plaster at every boundary. Only cover the pot and
   // handles; fade out inside intact wall pixels, with no rectangular edge.
   using(var texture=new Bitmap(source+"/rooms/plaster.png"))
   using(var wall=new Bitmap(texture,752,830))
   using(var clean=kitchen.Clone(new Rectangle(210,548,310,180),PixelFormat.Format32bppArgb)){
    for(int y=548;y<728;y++)for(int x=210;x<520;x++){
     float side=Math.Min(x-210,519-x);
     float a=ease(Math.Min(side,y-548)/7f)*ease((727-y)/3f);
     if(y>=657)a*=ease(Math.Min(x-243,485-x)/12f);
     if(y>=692){
      a*=ease(Math.Min(x-251,477-x)/7f);
      var edge=kitchen.GetPixel(253,y);
      clean.SetPixel(x-210,y-548,Color.FromArgb((int)(255*a),edge));
     }else{
      // Use the same world coordinates, light falloff and texture as Walls().
      var t=wall.GetPixel(x,y);
      double dark=23*Math.Pow((x-375)/322.0,2)+13*Math.Pow((y-535)/295.0,2);
      clean.SetPixel(x-210,y-548,Color.FromArgb((int)(255*a),(int)(t.R-dark),(int)(t.G-dark),(int)(t.B-dark)));
     }
    }
    put(9,clean,new Rectangle(0,0,310,180));
   }
   using(var texture=new Bitmap(source+"/rooms/plaster.png"))
   using(var wall=new Bitmap(texture,752,830))
   using(var clean=jam.Clone(new Rectangle(260,512,248,122),PixelFormat.Format32bppArgb))
{
    for(int y=512;y<634;y++)for(int x=260;x<508;x++){
     // Only replace the old wooden handle. Leave the window and the rim intact.
     float band=39-Math.Abs(x-(474-(y-535)*.78f));
     float a=ease(band/9f)*ease((y-514)/2f)*ease((631-y)/4f);
     var under=jam.GetPixel(744-x,y);
     if(y<578){
      var t=wall.GetPixel(x,y);
      double dark=23*Math.Pow((x-375)/322.0,2)+13*Math.Pow((y-535)/295.0,2);
      under=Color.FromArgb((int)(t.R-dark),(int)(t.G-dark),(int)(t.B-dark));
     }
     clean.SetPixel(x-260,y-512,Color.FromArgb((int)(255*a),under));
    }
    put(10,clean,new Rectangle(0,0,248,122));
    put(11,toolsPair,new Rectangle(211,112,506,644));
   }
   // Reuse the actual front lip above the egg, with the cooking surface cut out.
   using(var lip=pan.Clone(new Rectangle(228,294,1356,335),PixelFormat.Format32bppArgb)){
    for(int x=0;x<lip.Width;x++){
     double u=(x-509)/448.0;
     int edge=112+(int)(57*Math.Sqrt(Math.Max(0,1-u*u)));
     for(int y=0;y<edge;y++)lip.SetPixel(x,y,Color.Transparent);
    }
    put(22,lip,new Rectangle(0,0,lip.Width,lip.Height));
   }
   // Resample the neutral color and pigment coefficient together with the
   // source alpha, then separate the layers at their final resolution.
   {
    using(var b=parts.Clone(crops[4],PixelFormat.Format32bppArgb))
    using(var ink=new Bitmap(b.Width,b.Height)){
     for(int y=0;y<b.Height;y++)for(int x=0;x<b.Width;x++){
      var c=b.GetPixel(x,y);
      if(c.A==0)continue;
      int weight=Math.Max(0,c.R-c.G);
      b.SetPixel(x,y,Color.FromArgb(c.A,c.G,c.G,c.G));
      ink.SetPixel(x,y,Color.FromArgb(c.A,weight,weight,weight));
     }
     put(12,b,new Rectangle(0,0,b.Width,b.Height));
     put(13,ink,new Rectangle(0,0,b.Width,b.Height));
    }
    g.Flush();
    int ox=(12)%8*320+3,oy=(12)/8*192+3;
    using(var plate=new Bitmap(314,186))
    using(var mask=new Bitmap(314,186)){
     for(int y=0;y<186;y++)for(int x=0;x<314;x++){
      var c=sheet.GetPixel(ox+x,oy+y);
      var coeff=sheet.GetPixel(ox+320+x,oy+y);
      splitInk(plate,mask,x,y,c,coeff.R/255.0);
      sheet.SetPixel(ox+x,oy+y,plate.GetPixel(x,y));
      sheet.SetPixel(ox+320+x,oy+y,mask.GetPixel(x,y));
     }
    }
   }
   // Keep pigment beside its base. Other cells formerly held particle sprites.
   int[] ids={8,9,10,11,12,13,22,23};
   using(var compact=new Bitmap(1280,384)){
    // Avoid GDI+ interpolating the straight alpha mask during the copy.
    for(int i=0;i<ids.Length;i++)for(int y=0;y<192;y++)for(int x=0;x<320;x++)
     compact.SetPixel(i%4*320+x,i/4*192+y,sheet.GetPixel(ids[i]%8*320+x,ids[i]/8*192+y));
    compact.Save(output+"/animations/process_parts.png",ImageFormat.Png);
   }
  }
  Press(source,output);
 }
}
