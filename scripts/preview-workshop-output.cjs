const fs=require("fs"),ts=require(process.argv[2]);
const src="Web/assets/scripts/", base="Server/assets/textures/";
const read=file=>fs.readFileSync(src+file+".ts","utf8");
const compile=s=>ts.transpile(s,{target:7,module:1});
const cfg={};
new Function("exports",compile(read("config/RecipeConfig")))(cfg);
const items={};
new Function("exports",compile(read("config/ItemConfig")))(items);
const code=read("ui/mainui/panels/MainUICraftPanel");
const render=code.slice(code.indexOf("const tableCenters"),code.indexOf("function drawWorkshopRoom"));
const png=p=>"data:image/png;base64,"+fs.readFileSync(p).toString("base64");
const itemsRoot="ArtSource/scene-icons/items/";
const dirs=fs.readdirSync(itemsRoot);
const root=base+"ui/farm/workshops/";
const data=cfg.WORKSHOPS.map(shop=>({
 name:shop.name,index:shop.index,bg:png(root+"rooms/room_"+shop.index+".png"),
 products:shop.recipes.map(({product:{itemId:id,count}})=>{
  const file=dirs.map(d=>itemsRoot+d+"/item_"+id+".png").find(f=>fs.existsSync(f));
  return {id,count,name:items.ITEM_DB[id].name,art:png(file)};
 })
}));
function run(data,motion,inkSource){
 const $=id=>document.getElementById(id),room=$("room"),item=$("item"),ctx=$("stage").getContext("2d");
 const pic=src=>{const img=new Image();img.src=src;return img};
 const sheet=pic(motion),mask=pic(inkSource),ink=document.createElement("canvas");
 ink.width=296;ink.height=152;
 const coat=ink.getContext("2d");
 let generation=0, redraw,joinedAt=0;
 const pair=$("pair");
 function replay(){joinedAt=performance.now()+750}
 replay();
 function floatProduct(icon,x,base,high){
   const dt=performance.now()-joinedAt;
   if(pair.checked && dt>=0 && dt<360){
     const t=dt/360,e=(1-Math.cos(Math.PI*t))/2;
     if(high)icon.setPosition(-9*e,base+3+4*e,1.2-.2*e);
     else {
       const f=dt<160?Math.sin(Math.PI*dt/320):(1-Math.cos(Math.PI*(dt-160)/200))/2;
       icon.setPosition(dt<160?48-22*f:26-17*f,base+(dt<160?9+7*f:16-14*f),dt<160?.55+.38*f:.93+.07*f);
     }
     return;
   }
   const wave=Math.cos((dt-360)*Math.PI/800);
   icon.setPosition(x,base+4.5+(high?2.5:-2.5)*wave);
 }
 function animate(){redraw?.();requestAnimationFrame(animate)}
 animate();
 function drawProduct(shop,product,img){
  class Color{constructor(r,g,b,a=255){this.css="rgba("+[r,g,b,a/255].join(",")+")"}}
  const Graphics={};
  function place(parent,name,x,y){
   let l=parent.x+x,b=parent.y-y;
   const pen={
    ellipse:(x,y,w,h)=>{ctx.beginPath();ctx.ellipse(l+x,b-y,w,h,0,0,Math.PI*2)},
    moveTo:(x,y)=>{ctx.beginPath();ctx.moveTo(l+x,b-y)},
    lineTo:(x,y)=>ctx.lineTo(l+x,b-y),
    quadraticCurveTo:(x,y,u,v)=>ctx.quadraticCurveTo(l+x,b-y,l+u,b-v),
    fill(){ctx.fillStyle=this.fillColor.css;ctx.fill()},
    close:()=>ctx.closePath(),
    stroke(){ctx.strokeStyle=this.strokeColor.css;ctx.lineWidth=this.lineWidth;ctx.stroke()}
   };
   return {x:l,y:b,addComponent:()=>pen,getComponent:()=>pen};
  }
  function fillRoundRect(n,w,h,r,c){
   ctx.beginPath();ctx.roundRect(n.x-w/2,n.y-h/2,w,h,r);ctx.fillStyle=c.css;ctx.fill()
  }
  function strokeRoundRect(n,w,h,r,c,l){ctx.strokeStyle=c.css;ctx.lineWidth=l;ctx.stroke()}
  function caption(ui,n,s,x,y,w,size){
   ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="bold "+size+"px sans-serif";
   ctx.fillStyle="#5b321a";ctx.fillText(s,n.x+x,n.y-y,w)
  }
  const ui={itemName:()=>product.name,createItemIcon:(id,size)=>({setPosition(x,y,k=1){const w=size*k;ctx.drawImage(img,x-w/2,-y-w/2,w,w)}})};
  /* INSERT_TABLE_RENDERER */
  const [x,y]=tableCenters[shop.index];
  ctx.drawImage(shop.img,x-125,y-147,250,232,0,0,750,696);
  ctx.save();ctx.translate(375,441);ctx.scale(752*3/336,1359*3/602);
  setTableProduct(ui,{x:0,y:0,addChild(){}},shop,product.id,1,pair.checked && performance.now()>=joinedAt?product.id:undefined);ctx.restore()
 }
 async function update(){
  const id=++generation,shop=data[room.selectedIndex],p=shop.products[item.selectedIndex];
  shop.img??=pic(shop.bg);p.img??=pic(p.art);
  await Promise.all([shop.img.decode(),p.img.decode()]);
  if(id===generation)redraw=()=>drawProduct(shop,p,p.img)
 }
 data.forEach(s=>room.add(new Option(s.name)));
 room.onchange=()=>{item.length=0;data[room.selectedIndex].products.forEach(p=>item.add(new Option(p.name)));update();replay()};
 pair.onchange=replay;$("replay").onclick=()=>{pair.checked=true;replay()};item.onchange=()=>{update();replay()};room.selectedIndex=6;room.onchange();
 const slider=$("frame"),c=$("press").getContext("2d");
 let playing=true;
 function show(f){
  slider.value=f;$("counter").textContent=(f+1)+" / 32";
  c.drawImage(data[6].img,188,722,296,152,0,0,888,456);
  const x=f%4*296,y=Math.floor(f/4)*440+288;
  c.drawImage(sheet,x,y,296,152,0,0,888,456);
  coat.globalCompositeOperation="copy";
  coat.drawImage(mask,x,y,296,152,0,0,296,152);
  coat.globalCompositeOperation="source-in";
  coat.fillStyle=$("flavor").value;
  coat.fillRect(0,0,296,152);
  c.drawImage(ink,0,0,888,456);
 }
 function play(on){playing=on;$("toggle").textContent=on?"暂停":"播放"}
 $("toggle").onclick=()=>play(!playing);
 slider.oninput=()=>{play(false);show(+slider.value)};
 $("flavor").onchange=()=>show(+slider.value);
 Promise.all([mask.decode(),sheet.decode(),data[6].img.decode()]).then(()=>{show(0);setInterval(()=>{if(playing)show((+slider.value+1)%32)},1000/12)})
}
const html=`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>工坊 · 成品与压榨预览</title>
<style>*{box-sizing:border-box}body{margin:0;background:#203e34;color:#583315;font:16px system-ui}main{max-width:920px;margin:5vh auto;display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));padding:16px}article{background:#fff2d5;border-radius:20px;padding:18px}canvas{display:block;width:100%;border-radius:12px;margin-top:18px}nav{display:flex;gap:8px;align-items:center}select,button{border:1px solid #c47b2a;border-radius:9px;background:#ffdfa0;padding:8px;font:inherit;color:inherit}select,input{min-width:0;flex:1}h2{font-size:19px;margin:0 0 14px}input{accent-color:#bb5b1f}</style>
<main><article><h2>桌上成品</h2><nav><select id=room aria-label=工坊></select><select id=item aria-label=成品></select><label><input type=checkbox id=pair checked style="width:auto">双份</label><button id=replay>重播飞入</button></nav><canvas id=stage width=750 height=696></canvas></article><article><h2>鲜饮小屋 · 压榨与出汁</h2><nav><select id=flavor aria-label=果汁色><option value="#fbb02c">橙黄</option><option value="#f44152">红</option><option value="#8dc537">绿</option></select><button id=toggle>暂停</button><input id=frame type=range min=0 max=31 value=0 aria-label=帧><output id=counter></output></nav><canvas id=press width=888 height=456></canvas></article></main>`;
const script="("+run.toString().replace("/* INSERT_TABLE_RENDERER */",compile(render))+")("+JSON.stringify(data)+","+["press_base","press_mask"].map(name=>JSON.stringify(png("ArtSource/ui/workshops/grids/"+name+".png"))).join(",")+")";
new Function(script);
fs.writeFileSync(process.argv[3],html+"<script>"+script+"</script>");

