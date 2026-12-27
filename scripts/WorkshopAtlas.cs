using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public class WorkshopAtlas {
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
  int n=frame==32?0:frame;
  firebox(g,logs,new Rectangle(40,219,169,86),n);
  peel(g,master,n);
 }
 static void kitchen(Graphics g,Bitmap master,Bitmap logs,int frame){
  int pose=frame<32||frame==48?16:frame%16;
  paint(g,master,new Rectangle(pose%4*292,pose/4*464,292,380),new Rectangle(0,0,292,380));
  coalBed(g,logs,new Rectangle(93,407,108,62),frame==48?0:frame);
 }
 static void jam(Graphics g,Bitmap master,Bitmap coal,int frame){
  if(frame!=24){
   int pose=frame%16;
   paint(g,master,new Rectangle(pose%4*248,pose/4*152,248,152),new Rectangle(0,0,248,152));
  }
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
 public static void Mill(string source,string output){
  using(var sheet=new Bitmap(source+"/mill-master.png")){
   for(int y=0;y<sheet.Height;y++)for(int x=0;x<sheet.Width;x++){
    int dx=x%224-112,dy=y%224-112;
    if(dx*dx+dy*dy<35*35)continue;
    Color c=sheet.GetPixel(x,y);
    if(c.A==0||c.B<155||c.B>217||c.R<241)continue;
    double k=Math.Max(0,Math.Min(1,(c.G-218)/18.0));
    sheet.SetPixel(x,y,Color.FromArgb(c.A,c.R-(int)Math.Round(5*k),c.G-(int)Math.Round(17*k),c.B-(int)Math.Round(25*k)));
   }
   sheet.Save(output+"/mill_motion.png",ImageFormat.Png);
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
 static void shaft(Graphics g,float cy,float k){
  oval(g,146,128,27,7,0xdcc1a6,4);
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
  sleeve(g,128,170,27);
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
 static void crank(Graphics g,float k){
  float cy=46+24*k;
  double angle=k*2*Math.PI;
  float c=(float)Math.Cos(angle),s=(float)Math.Sin(angle);
  if(s<0){s=-s;c=-c;}
  shaft(g,cy,k);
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
  int n=frame==32?0:frame;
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
  // Meniscus rolls over the front lip before the stream separates.
  if(n<=21){
   using(var lipFlow=new GraphicsPath()){
    lipFlow.AddBezier(151,383,151,386,151,388,151,390);
    stroke(g,lipFlow,n>=12&&n<=20?7:4,0xffb31a);
    stroke(g,lipFlow,1.3f,0xffec87);
   }
  }
  int end=432-(int)Math.Round(15*level);
  // The outlet, far glass rim, falling stream and near glass rim overlap in depth order.
  if(n<=11)
    paint(g,liquid,new Rectangle(146,483,192,330),new Rectangle(147,n==10?386:395,9,n==10?12:15));
  else if(n<=13)
    paint(g,liquid,new Rectangle(597,442,129,397),new Rectangle(145,386,12,end-386));
  else if(n<=20){
    // Carry the thin core through the glass, behind the front lip.
    using(var core=new GraphicsPath()){
     core.AddBezier(151,386,154,398,148,404,151,end-2);
     stroke(g,core,4.5f,0xffaa11);
    }
    int width=19+(n%3)*2;
    paint(g,liquid,new Rectangle(953,442,263,400),new Rectangle(151-width/2,384,width,end-383));
  }else{
    int top=386+4*(n-21);
    paint(g,liquid,new Rectangle(1478,442,115,398),new Rectangle(146,top,10,end-top),1-(n-21)*.27f);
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
  using(var mill=new Bitmap(output+"/room_0.png"))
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
   frame.Save(output+"/room_"+id+".png",ImageFormat.Png);
  }
 }
 public static void LayoutStatic(string source,string output,int id){
  using(var b=new Bitmap(source+"/room_"+id+"-base.png")){
   // Use the intact rim from the original woodwork. Leave the centre
   // clear of the old handle so the churn can move independently.
   if(id==2)using(var wood=new Bitmap(source+"/original-2.png")){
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
  using(var b=new Bitmap(source+"/room_"+id+"-base.png")){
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
  using(var texture=new Bitmap(source+"/plaster.png"))
  using(var wall=new Bitmap(texture,752,830)){
   for(int id=0;id<7;id++){
    string path=output+"/room_"+id+".png";
    using(var frame=new Bitmap(752,1359,PixelFormat.Format32bppArgb)){
     using(var src=new Bitmap(id==0?source+"/room_0-base.png":path))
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
 static void dessert(Graphics g,Bitmap closed,Bitmap opened,Bitmap tools,int n){
  float door=n<16||n==64?0:n<32?Math.Min(ease((n-16)/4f),ease((31-n)/4f)):n<48?0:Math.Min(ease((n-48)/4f),ease((63-n)/4f));
  Rectangle box=new Rectangle(3,15,242,132);
  paint(g,closed,new Rectangle(0,0,closed.Width,closed.Height),box);
  if(door>0){
   // The upper frame stays put. The glass pivots around the lower hinge.
   var hinge=g.Save();
   if(door<1)g.SetClip(new Rectangle(0,0,242,106),CombineMode.Intersect);
   paint(g,opened,new Rectangle(0,0,opened.Width,opened.Height),box);
   g.Restore(hinge);
  }
  if(n>=32&&n<48){
   using(var window=new GraphicsPath()){
    window.AddArc(43,49,28,28,180,90);window.AddArc(160,49,28,28,270,90);
    window.AddArc(160,80,28,20,0,90);window.AddArc(43,80,28,20,90,90);window.CloseFigure();
    int light=155+(int)(20*Math.Sin(n*Math.PI/8));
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
  float enter=ease((n-16)/9f),exit=ease((n-55)/8f);
  if(n>=16&&n<=30||n>=50&&n<=63){
   float withdraw=ease((n-25)/5f),reach=ease((55-n)/5f);
   float x=n<32?118+94*(1-enter)+145*withdraw:118+130*reach+329*exit;
   float y=n<32?94+270*(1-enter)+90*withdraw:94+79*reach+344*exit;
   int w=191;
   float opacity=n<32?1-withdraw:1-reach;
   if(n>61)opacity*=ease((63-n)/2f);
   paint(g,tools,new Rectangle(95,536,1580,264),new Rectangle((int)x-w*27/100,(int)y-10,w,23),opacity);
  }
  if(n>=16&&n<40){
   float grow=ease((n-32)/7f);
   int x=(int)(118+94*(1-enter)),y=(int)(94+270*(1-enter));
   int h=(int)(23+12*grow);
   paint(g,tools,new Rectangle(615,125,550,287),new Rectangle(x-24,y-h,48,h));
  }
  if(door>0&&door<1){
   int flap=(int)(77*Math.Cos(door*Math.PI*.75));
   if(flap>0){
    // Only the frame and handle cover the pastry; the glass is transparent.
    int top=106-flap;
    paint(g,closed,new Rectangle(266,100,1120,114),new Rectangle(39,top,153,Math.Max(2,flap/4)));
    using(var border=new Pen(Color.FromArgb(88,30,12),2))g.DrawRectangle(border,42,top+flap/5,145,flap*4/5);
   }else paint(g,opened,new Rectangle(235,604,1170,270),new Rectangle(35,105,160,(int)(-flap*.71)));
  }
 }
 public static void Pack(string source,string output,int id){
  int w=id==1?404:id==3?496:id==4?292:id==5?248:296,h=id==1?320:id==3?440:id==4?464:id==5?412:440;
  int count=id==3?64:id==4?48:id==5?24:id==2?16:32,cols=id==3||id==4?8:4;
  using(var opened=id==3?new Bitmap(source+"/oven-open.png"):null)
  using(var tools=id==3?new Bitmap(source+"/dough-peel.png"):null)
  using(var master=id==3?null:new Bitmap(source+(id==6?"/press-parts.png":"/motion_"+id+"-master.png")))
  using(var original=id==1||id==4||id==5?null:new Bitmap(source+"/original-"+id+".png"))
  using(var art=id==3?new Bitmap(source+"/dessert-oven.png"):new Bitmap(source+(id==1||id==4||id==5?"/embers.png":"/liquid.png")))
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
       if(id==3){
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
   atlas.Save(output+"/motion_"+id+".png",ImageFormat.Png);
  }
 }
}
