// node scripts/check-workshop-player.cjs [typescript module path]
// Run the GUI handlers without Cocos. Real image alignment is checked separately.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require(process.argv[2] || "typescript");
const source = name => fs.readFileSync("Web/assets/scripts/" + name + ".ts", "utf8");
const compile = src => ts.transpile(src, { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS });
const config = {};
new Function("exports",compile(source("config/RecipeConfig")))(config);
const panels = "ui/mainui/panels/";
const craft = source(panels + "MainUICraftPanel");
const specs = {};
new Function("exports",compile(craft.slice(craft.indexOf("const WORKSHOP_MOTION ="),
  craft.indexOf("function bindWorkshopAnimation"))))(specs);
const packed = Object.fromEntries(Array.from(source('utils/ImageCache').matchAll(/^  (\w+): (\[\[.*\]\]),$/gm),m=>[m[1],JSON.parse(m[2])]));
assert.equal(Object.keys(packed).length,7);
const clips = config.WORKSHOPS.map(({index,name,recipes}) => ({
  ...specs.workshopMotionSpec(index), name, packed, room:"room", sheet:"sheet", 
  recipes: recipes.map(r => ({product:r.product.itemId,name:r.name,duration:r.craftTime,count:r.product.count}))
}));
const noop = () => {};
const ctx = new Proxy({}, {get: (obj,key) => obj[key] ?? noop});
const elements = new Map();
const get = key => {
  if (!elements.has(key)) elements.set(key, {
    options:key==="#mode" ? [{},{},{},{}] : [],selectedIndex:0,value:"1",
    add(option){this.options.push(option)},
    get length(){return this.options.length},set length(n){this.options.length=n},
    getContext:()=>ctx
  });
  return elements.get(key);
};
const host = {style:{},isConnected:true,attachShadow:()=>({querySelector:get}),remove:noop};
const document = {createElement:tag=>tag==="canvas"?{width:300,height:150,getContext:()=>ctx}:host,body:{appendChild:noop}};
let advance,sequence=0;const raf=new Map();
const api = {};
new Function("exports","document","window","Image","Option",compile(source(panels+"WorkshopPlayer")))(
  api,document,{setInterval:fn=>{advance=fn;return 1},clearInterval:noop,requestAnimationFrame(fn){raf.set(++sequence,fn);return sequence},cancelAnimationFrame(id){raf.delete(id)}},class {async decode(){}},class {});
async function verify(){
  const table=[];
  api.sugarPreview({sprite:(...args)=>table.push(args)},2);
  assert.deepEqual(table,[["food",590,757,81,81],["food",630,761,81,81]]);
  api.openWorkshopPlayer(clips);
  const room=get("#room"),mode=get("#mode"),recipe=get("#recipe"),jump=get("#highlight");
  let checked=0, before=0, after=0, short=0;
  const defaults=["flour","bread","cheese","cookie","friedEgg","ketchup","watermelonJuice"];
  for(const [i,clip] of clips.entries()){
    if(i){room.selectedIndex=i;room.onchange()}
    assert.equal(mode.selectedIndex,0);
    assert.equal(clip.recipes[recipe.selectedIndex].product,defaults[i]);
    for(const [j,r] of clip.recipes.entries()){
      recipe.selectedIndex=j;recipe.onchange();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(get("canvas").hidden,false);
      const total=clip.fps*r.duration, kept=[];
      for(let t=0;t<total;t++){
        const sample=api.workshopTick(i,r.product,r.duration,clip.fps,t);
        if(sample===t) kept.push(t);
        else assert.equal(sample,t-1);
        const brown=Math.floor(r.duration*.7*clip.fps);
        if(i===1 && (t<16 || (t>=brown && t<brown+8))) assert.equal(sample,t);
        if(i===3 && t>=Math.floor(r.duration*.4*clip.fps) && api.dessertFrame({craftDuration:r.duration},t/clip.fps)!==
          api.dessertFrame({craftDuration:r.duration},(t-1)/clip.fps)) assert.equal(sample,t);
        if(i===6 && t>=total-32) assert.equal(sample,t);
      }
      assert.equal(kept[0],0);
      assert.equal(kept.at(-1),total-1);
      if(i===0)assert.equal(kept.length,total);else assert(kept.length<total);
      before+=total; after+=kept.length;
      if(r.product==="sugar") kept.push(total);
      const preview=api.workshopPreviewTicks(i,r.product,r.duration,clip.fps,true);
      if(i===5){
        const target={ketchup:0xf94926,sugar:0xffdf8a,bananaSauce:0xffba22,jam:0xe73465,cherryJam:0x9d1438}[r.product];
        assert(target,r.product);
        let last=0,steps=0;
        for(const t of kept){
          if(t===total)continue;
          const time=t/clip.fps,layer=[];
          api.workshopEffects({vapor(){},sprite:(...a)=>layer.push(a)},5,r.product,time,r.duration,t,false);
          const row=layer.find(([id])=>id>=12&&id<=16);
          assert(row);
          const mix=row[6],sauce=api.sauceLayer(row[0],mix);
          if(time<=2){assert.equal(mix,0);assert.equal(sauce.rgb,0xffffff)}
          if(time>=5.2){assert.equal(mix,1);assert.equal(sauce.rgb,target)}
          if(mix>0&&mix<1){steps++;assert(preview.includes(t));assert(mix>last)}
          assert(mix>=last&&mix<=1);last=mix;
          assert.equal(sauce.water,1-mix);
          assert(!layer.some(([id])=>id===5||id>=17));
        }
        assert(steps>=12 && last===1);
        assert(api.workshopFeed(5,.7)&&!api.workshopFeed(5,.8));
        console.log("PASS water -> stir -> color",r.product,steps);
      }
      short+=preview.length;
      if(j===0 || r.product==="sugar") console.log(r.product,total,kept.length,preview.length);
      assert(preview.length<=kept.length);
      assert.equal(preview[0],0);
      assert.equal(preview.at(-1),kept.at(-1));
      assert(preview.every((t,k)=>kept.includes(t)&&(!k||preview[k-1]<t)));
      assert.equal(get("input").max,String(preview.length-1));
      get("#start").onclick();
      for(let f=0;f<preview.length;f++){
        const hold=f===preview.length-1 ? (r.product==="sugar"?10:1) : Math.min(2,preview[f+1]-preview[f]);
        for(let n=0;n<hold;n++){
          assert.equal(Number(get("input").value),f);
          advance();
        }
      }
      assert.equal(Number(get("input").value),0);
      jump.onclick();
      assert.equal(preview[Number(get("input").value)],Math.round(api.workshopHighlight(i,r.product,r.duration).time*clip.fps));
      mode.selectedIndex=3;mode.onchange();
      await new Promise(resolve=>setImmediate(resolve));
      assert.equal(get("input").max,String(kept.length-1));
      get("#start").onclick();
      for(let t=0,k=0;t<total;t++){
        if(t===kept[k+1]) k++;
        assert.equal(Number(get("input").value),k);
        advance();
      }
      if(r.product==="sugar"){
        assert.equal(Number(get("input").value),kept.length-1);
        for(let n=0;n<10;n++)advance();
      }
      assert.equal(Number(get("input").value),0);
      jump.onclick();
      const frame=Number(get("input").value);
      assert.equal(kept[frame],Math.round(api.workshopHighlight(i,r.product,r.duration).time*clip.fps));
      assert(frame>0 && frame<=Number(get("input").max));
      assert.equal(get("#play").textContent,"播放");
      if(r.product==="ketchup")assert.equal(jump.textContent,"跳到上色");
      mode.selectedIndex=0;mode.onchange();
      checked++;
    }
    mode.selectedIndex=1;mode.onchange();
    assert.equal(get("input").max,String(clip.count-1));
  }
  console.log("frames",before,after,short);
  console.log("PASS",clips.length,"room defaults, atlas comparison and",checked,"recipe highlights");
}
async function checkConstruction(){
  elements.clear();
  const draw=source('ui/utils/UIDraw');
  const motion={};
  new Function('exports',compile(draw.slice(draw.indexOf("const builds="),draw.indexOf("// Yard accents"))))(motion);
  const scene=source('ui/mainui/core/MainUIScene');
  const tools=scene.slice(scene.indexOf("export function mountPreviewTools"),scene.indexOf("function mountPerformanceMeter"));
  const buttons=[],make=()=>({style:{},append:noop,appendChild:noop,attachShadow:make,remove:noop,addEventListener:noop});
  const doc={body:make(),createElement(tag){const obj=make();if(tag==='button')buttons.push(obj);return obj}};
  const mocks={PREVIEW:true,DEV_FARM:true,document:doc,window:{addEventListener:noop,removeEventListener:noop},
    location:{search:''},GameManager:{getInstance:()=>({})},ImageCache:{getInstance:()=>({previewIcon:id=>id})},
    mountPerformanceMeter:()=>({button:make(),dispose:noop}),WORKSHOPS:config.WORKSHOPS,
    drawConstructionFrame:motion.drawConstructionFrame,openConstructionPlayer:api.openConstructionPlayer};
  const menu={};
  new Function("exports",...Object.keys(mocks),compile(tools))(menu,...Object.values(mocks));
  const toolbar=menu.mountPreviewTools({itemName:id=>id});
  const entry=buttons.find(btn=>btn.textContent==="建造动画");
  entry.onclick();
  const wait=()=>new Promise(resolve=>setImmediate(resolve));
  await wait();
  const slider=get("input"),building=get("#building");
  assert.equal(building.options.length,15);
  assert.equal(raf.size,1);
  slider.value="360";slider.oninput();
  assert.equal(raf.size,0);
  assert.equal(get("#play").textContent,"播放");
  get("#next").onclick();assert.equal(slider.value,"361");
  get("#prev").onclick();assert.equal(slider.value,"360");
  get("#time").selectedIndex=1;get("#time").onchange();
  assert.equal(slider.value,"60");assert.equal(slider.max,"120");
  for(let i=0;i<15;i++){building.selectedIndex=i;building.onchange()}
  await wait();
  assert.equal(slider.value,"60");assert.equal(raf.size,0);
  get("#speed").value="4";get("#speed").onchange();
  get("#play").onclick();
  const [id,advanceFrame]=raf.entries().next().value;
  raf.delete(id);advanceFrame(performance.now()+1500);
  assert.equal(slider.value,"120");assert.match(get("output").textContent,/建造完成/);
  get("#reset").onclick();assert.equal(slider.value,"0");
  assert.equal(raf.size,1);
  get("#exit").onclick();assert.equal(raf.size,0);
  toolbar.dispose();
  console.log("PASS construction GUI entry, 15 buildings, seek, step, duration, speed, replay and teardown");
}
verify().then(checkConstruction).catch(error=>{console.error(error);process.exitCode=1});
