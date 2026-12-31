// Run production functions with counted engine adapters. No GPU or real frame timing.
const assert = require("node:assert/strict"), fs=require("node:fs");
const ts=require(process.argv[2] || "typescript");
const ui="Web/assets/scripts/ui/";
const src=fs.readFileSync(ui+"mainui/core/MainUIScene.ts","utf8");
function extract(start,end,environment,expose) {
  const a=src.indexOf(start), b=src.indexOf(end,a+1);
  assert(a>=0 && b>a);
  const body=src.slice(a,b).replace(/export function /g,"function ");
  return new Function(...Object.keys(environment),ts.transpile(body,{target:7})+";return "+expose)(...Object.values(environment));
}
let height=602, writes=0, checks=0, draws=0, spawns=0;
const view={getVisibleSize:()=>({width:336,height})};
const side={setPosition(){writes++}};
const hud={node:{getChildByName:()=>side},panels:{},activeWorld:"farm",worldSwitchButton:side,secondWorldButton:side};
const layout=extract("export function layoutResponsiveFeaturePanels","function raiseFeaturePanels",{view,Design:{WIDTH:336}},"layoutResponsiveFeaturePanels");
layout(hud);
const first=writes;
assert(first>0);
for(let i=0;i<360;i++)layout(hud);
assert.equal(writes,first);
height++;
layout(hud);
assert.equal(writes,first*2);
console.log("PASS 360 unchanged layouts: 0 position writes, resize:",first);
const graphics={clear(){draws++},circle(){},fill(){}};
const particle={getComponent:key=>key==="g"?graphics:{},setPosition(){}};
const tween=()=>({to(){return this},call(){return this},delay(){return this},start(){}});
const env={view,Graphics:"g",UIOpacity:"o",Color:class{},Vec3:class{},tween,
  getSeasonInfo(){checks++;return {season:"winter"}}};
const update=extract("function syncSeasonPresentation","function createSeasonParticleNode",env,"updateSeasonPresentation");
const scene={seasonVisualKey:"farm:winter",activeWorld:"farm",seasonEffectTimer:0,
  activeSeasonParticles:new Set(),seasonParticlePool:{size:()=>1,get:()=>particle},
  seasonEffectLayer:{isValid:true,addChild(n){assert.equal(n,particle);spawns++}}};
for(let i=0;i<600;i++)update(scene,1/60);
assert(checks<=41 && checks>=35);
assert.equal(draws,1);
assert(spawns>=80);
const count=spawns;
update(scene,60);
assert(spawns-count<=6);
console.log("PASS 600 ticks:",checks,"calendar checks,",count,"reuses, 1 geometry build, bounded resume");
const main=fs.readFileSync(ui+"MainUI.ts","utf8");
const loop=main.slice(main.indexOf("    update(dt:"),main.indexOf("    onDestroy()"));
let reads=0, updates=0, constructionTicks=0;
const land={getBlock(id){reads++;return {state:id%2?"empty":"growing",progress:50}}};
const run=new Function("LandSystem","MainUIEvents","tickConstruction",ts.transpile("class Run {"+loop+"}",{target:7})+";return Run.prototype.update")({getInstance:()=>land},{syncGameDay(){}},()=>constructionTicks++);
const nil=()=>{};
const host={activeWorld:"farm",progressRefreshTimer:0,panels:{},landTiles:Array(16),
  updateSeasonPresentation:nil,updateGrowingProgress(){updates++},updateGreenhouseDialogProgress:nil,
  updateLivestockDialogProgress:nil,updateProductionSceneDialog:nil,layoutResponsiveFeaturePanels:nil,refreshBoostEntries:nil};
for(const world of ["farm","workshop","pasture","farm"]){host.activeWorld=world;run.call(host,.17)}
assert.equal(constructionTicks,4);assert.equal(reads,32);assert.equal(updates,16);
console.log("PASS hidden farm: 0 tile scans, re-entry updates all growing tiles");

const loading=fs.readFileSync(ui+"GameLoadingScreen.ts","utf8");
const code=loading.slice(loading.indexOf("    let startupTexture:"),loading.indexOf("    const destroy ="));
let freed=0, layoutChanges=0;
const image={src:"startup-loading.png",complete:false,width:336,height:602,naturalWidth:720,naturalHeight:1280};
class Resource {
  constructor(source){this.source=source}
  destroy(){if(this.source===image)this.source.src="";freed++}
}
const artwork={};
let copies=0,context=null;
const canvas={getContext:()=>context};
const mocks={root:{isValid:true},document:{getElementById:()=>image,createElement:t=>{
  assert.equal(t,"canvas");return canvas;
}},artwork,ImageAsset:Resource,Texture2D:Resource,SpriteFrame:Resource,
  updateLayout:()=>layoutChanges++,checkArtwork:nil};
const startup=new Function(...Object.keys(mocks),ts.transpile(code,{target:7})+
  ";return {useStartupImage,releaseStartupImage}")(...Object.values(mocks));
assert(!startup.useStartupImage());
image.complete=true;
assert(!startup.useStartupImage()); // no 2D context, fall back to local sprite
context={drawImage(el,x,y){assert.equal(el,image);assert.equal(x+y,0);copies++}};
assert(startup.useStartupImage());
assert.equal(copies,1);
const sourcePixels=artwork.spriteFrame.texture.image.source;
assert.notEqual(sourcePixels,image);
image.width=390;image.height=844;
assert.deepEqual([sourcePixels.width,sourcePixels.height],[720,1280]);
assert.equal(layoutChanges,1);
startup.releaseStartupImage();startup.releaseStartupImage();
assert.equal(freed,3);
assert.equal(canvas.width*canvas.height,0);
assert.equal(image.src,"startup-loading.png");
for(const platform of ["desktop","mobile"]){
  const local=fs.readFileSync("Web/assets/resources/loading/bg_loading_farm.png");
  assert(local.equals(fs.readFileSync("Web/build-templates/web-"+platform+"/startup-loading.png")));
}
console.log("PASS native startup pixels, DOM src intact, fallback and texture cleanup");
const landSrc=fs.readFileSync(ui+"mainui/farm/MainUILandView.ts","utf8");
const pastureCode=landSrc.slice(landSrc.indexOf("export function refreshPasture("),landSrc.indexOf("export function createPastureTile("));
const pasture=new Function(ts.transpile(pastureCode.replace(/export function /g,"function "),{target:7})+
  ";return {refreshPasture,refreshPastureSlot}")();
const hidden={pastureRoot:{active:false}};
pasture.refreshPasture(hidden);
pasture.refreshPastureSlot(hidden,1);
console.log("PASS invisible pasture skips full and slot construction");

// Simulated engine events. A closed meter must do no per-frame work.
{
  const listeners=new Map();
  const make=()=>({style:{},children:[],append(...nodes){this.children.push(...nodes)},
    appendChild(n){this.append(n)},remove(){this.removed=true}});
  const doc={createElement:make,addEventListener:(k,f)=>listeners.set(k,f),removeEventListener:k=>listeners.delete(k)};
  let clock=0, reads=0;
  const director={on:(k,f)=>listeners.set(k,f),off:k=>listeners.delete(k),
    root:{device:{numDrawCalls:32,numTris:670}},
    getScene:()=>({activeInHierarchy:true,children:[{activeInHierarchy:false}]})};
  const cache={previewMetrics(){reads++;return {hits:4,calls:5,attempts:9,active:0,queued:0,bytes:2097152,
    slices:83,textures:9,evicted:0}}};
  const env={document:doc,location:{search:""},performance:{now:()=>clock,getEntriesByType:()=>[]},
    ImageCache:{getInstance:()=>cache},director,Director:{EVENT_AFTER_DRAW:"draw"},Tween:{getRunningCount:()=>2},
    WORKSHOPS:[{name:"磨坊"}]};
  const code=src.slice(src.indexOf("function mountPerformanceMeter("));
  const mount=new Function(...Object.keys(env),ts.transpile(code,{target:7})+";return mountPerformanceMeter")(...Object.values(env));
  const root=make(),meter=mount(root,{activeWorld:"farm"},{startupMetrics:{preloadMs:302,revealMs:925,sources:9,failed:0}});
  assert.equal(listeners.size,0);
  meter.button.onclick();
  const [header,details,actions]=root.children[0].children;
  meter.world("pasture",1020);meter.room(0,"加载",246);
  for(let i=1;i<=60;i++){clock=1000*i/60;listeners.get("draw")()}
  assert.match(header.textContent,/60 FPS/);
  for(const word of ["80.0%","2.0 MiB","活跃节点 1","绘制调用 32","磨坊 · 加载","1020 ms","925 ms"])assert(details.textContent.includes(word),word);
  actions.children[0].onclick();
  clock+=1100;listeners.get("draw")();assert.equal(reads,1);
  actions.children[0].onclick();actions.children[1].onclick();
  clock+=5000;listeners.get("visibilitychange")();
  for(let i=0;i<50;i++){clock+=20;listeners.get("draw")()}
  assert.match(details.textContent,/累计 >50 ms 0 帧/);
  assert(!details.textContent.includes("1020 ms"));
  actions.children[2].onclick();assert.equal(listeners.size,0);
  meter.button.onclick();meter.dispose();assert.equal(listeners.size,0);
  console.log("PASS preview meter timing, navigation, reset, collapsed cost, close and disposal");
}
