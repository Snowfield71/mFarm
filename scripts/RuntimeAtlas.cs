using System;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Linq;

// Preserve the original canvas and registration point. Only remove fully clear edges.
public static class RuntimeAtlas {
    class Cell {
        public int x,y,w,h,left,top;
        public int[] pixels;
        public string Rect() => $"[{x},{y},{w},{h},{left},{top}]";
    }
    static int[] Read(Bitmap b) {
        var data=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
        var a=new int[b.Width*b.Height];
        Marshal.Copy(data.Scan0,a,0,a.Length);
        b.UnlockBits(data);
        return a;
    }
    // Compare visible colors, since near-transparent edge RGB can vary sharply.
    // Limit both peak error and accumulated error. Never approximate idle frames.
    static bool Close(int[] a,int[] b,int tolerance) {
        int budget=40*255*255;
        for(int i=0;i<a.Length;i++){
            if(a[i]==b[i])continue;
            int aa=(int)((uint)a[i]>>24),ab=(int)((uint)b[i]>>24);
            int alpha=Math.Abs(aa-ab);
            if(alpha>tolerance)return false;
            budget-=alpha*255;
            for(int shift=0;shift<24;shift+=8){
                int diff=Math.Abs(((a[i]>>shift)&255)*aa-((b[i]>>shift)&255)*ab);
                if(diff>tolerance*255 || (budget-=diff)<0)return false;
            }
        }
        return true;
    }
    public static string Pack(string[] files,string output,int w,int h,int count,bool trim, int[][] idle=null, int maxEdge=4096, int[][] timeline=null, int tolerance=0, int[] cuts=null, int minWidth=0) {
        var cells=new List<List<Cell>>();
        var unique=new List<Cell>();
        if(timeline!=null && (idle!=null || timeline.Length!=files.Length))throw new ArgumentException("Invalid timeline");
        int index=0;
        foreach(var file in files) using(var b=new Bitmap(file)) {
            if(idle!=null) {
                var spec=idle[index++];
                w=spec[0]; h=spec[1]; count=spec[2];
            }
            var sequence=timeline==null?null:timeline[index++];
            int capacity=(b.Width/w)*(b.Height/h);
            if(b.Width%w!=0 || b.Height%h!=0 || (sequence==null ? capacity<count :
                sequence.Length==0 || sequence.Any(n=>n<0 || n>=capacity))) throw new Exception(file);
            var pixels=Read(b);
            for(int step=idle==null?0:count-1;step<(sequence?.Length??count);step++) {
                int n=sequence==null?step:sequence[step];
                int start=n*w%b.Width+n/(b.Width/w)*h*b.Width;
                // Only the equipment layer splits. Pigment keeps its original registration.
                int cut=cuts!=null && cells.Count<cuts.Length ? cuts[cells.Count] : 0;
                var pieces=new List<Cell>();
                cells.Add(pieces);
                if(cut!=0) {
                    if(cut<1 || cut>=h)throw new ArgumentException(file);
                    for(int j=cut-1;j<=cut;j++)for(int i=0;i<w;i++)
                        if((pixels[start+j*b.Width+i]>>24)!=0)throw new Exception($"Cut crosses artwork: {file} {step}");
                }
                for(int part=0;part<(cut>0?2:1);part++){
                    // Reuse rocking poses independently of the fire below.
                    if(part==1)start=step*w%b.Width+step/(b.Width/w)*h*b.Width;
                    int l=w,t=h,r=-1,d=-1;
                    for(int j=part==0?0:cut;j<(part==0 && cut>0?cut:h);j++) for(int i=0;i<w;i++) {
                        if(trim && (pixels[start+j*b.Width+i]>>24)==0)continue;
                        l=Math.Min(l,i);r=Math.Max(r,i);t=Math.Min(t,j);d=Math.Max(d,j);
                    }
                    if(r<0) l=t=r=d=0;
                    var c=new Cell{left=l,top=t,w=r-l+1,h=d-t+1};
                    c.pixels=new int[c.w*c.h];
                    for(int j=0;j<c.h;j++) Array.Copy(pixels,start+(j+t)*b.Width+l,c.pixels,j*c.w,c.w);
                    var same=unique.Find(o=>o.left==l && o.top==t && o.w==c.w && o.h==c.h &&
                        (tolerance>0 && n<count-1 ? Close(o.pixels,c.pixels,tolerance) : o.pixels.SequenceEqual(c.pixels)));
                    if(same==null) unique.Add(c);
                    pieces.Add(same??c);
                }
            }
        }
        int area=int.MaxValue,width=0,height=0;
        var sorted=unique.OrderByDescending(o=>o.h).ToList();
        for(int limit=sorted.Max(o=>o.w)+4;limit<=maxEdge;limit+=8) {
            int x=0,y=0,row=0,right=0;
            foreach(var c in sorted) {
                if(x+c.w+4>limit){y+=row;row=x=0;}
                row=Math.Max(row,c.h+4);
                x+=c.w+4;right=Math.Max(right,x);
            }
            // Prefer adjacent similar poses on a single scanline for PNG backreferences.
            if(right<minWidth)continue;
            if(y+row<=maxEdge && (right*(y+row)<area || (maxEdge<4096 && right*(y+row)==area && Math.Abs(right-y-row)<Math.Abs(width-height)))){width=right;height=y+row;area=width*height;}
        }
        if(width==0)throw new Exception(output);
        var dst=new int[area];
        int a=0,bottom=0,rh=0;
        foreach(var c in sorted) {
            if(a+c.w+4>width){bottom+=rh;rh=a=0;}
            c.x=a+2;c.y=bottom+2;
            // Extrude one texel for linear sampling, plus one clear texel.
            for(int j=-1;j<=c.h;j++) for(int i=-1;i<=c.w;i++)
                dst[(c.y+j)*width+c.x+i]=c.pixels[Math.Clamp(j,0,c.h-1)*c.w+Math.Clamp(i,0,c.w-1)];
            a+=c.w+4;rh=Math.Max(rh,c.h+4);
        }
        using(var bitmap=new Bitmap(width,height)) {
            var data=bitmap.LockBits(new Rectangle(0,0,width,height),ImageLockMode.WriteOnly,PixelFormat.Format32bppArgb);
            Marshal.Copy(dst,0,data.Scan0,area);
            bitmap.UnlockBits(data);
            bitmap.Save(output,ImageFormat.Png);
        }
        using(var check=new Bitmap(output)) if(!Read(check).SequenceEqual(dst))throw new Exception("PNG roundtrip failed");
        Console.WriteLine($"{Path.GetFileName(output)} {cells.Count} -> {unique.Count}, {width}x{height}");
        return "["+string.Join(",",cells.Select(parts=>"["+string.Join(",",parts.Select(c=>c.Rect().Trim('[',']')))+"]"))+"]";
    }
}
