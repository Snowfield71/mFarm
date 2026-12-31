// Run from the repository root. Real loopback HTTP, simulated Cocos texture objects.
const fs=require('fs'), http=require('http'), assert=require('assert/strict');
const ts=require(process.argv[2] || 'typescript');
const requests=[], released=[];
class Asset { destroy(){this.destroyed=true} }
class Texture2D extends Asset { static Filter={LINEAR:1} }
class Rect { constructor(x,y,width,height){Object.assign(this,{x,y,width,height})} }
const cc={SpriteFrame:Asset,Texture2D,Rect,Size:Rect,Vec2:Rect,assetManager:{
  releaseAsset(image){released.push(image)},
  loadRemote(url,options,done){
    http.get(url,res=>{
      res.resume();
      res.on('end',()=>done(res.statusCode!==200,{url,refCount:0}));
    }).on('error',done);
  }
}};
function load(name,modules={}){
  let src=fs.readFileSync('Web/assets/scripts/'+name+'.ts','utf8');
  if(name==='utils/ImageCache') src+='\nexport { UI_ICON_MAP, CATEGORY_MAP, ICON_SHEETS, packedUi, packedItem };';
  const out={};
  new Function('exports','require',ts.transpile(src,{target:7,module:1}))(out,k=>modules[k]||cc);
  return out;
}
// Optional startup-only shared link. Shape the actual local PNG responses,
// leaving the normal correctness and cancellation tests unthrottled.
let shaped=process.argv.includes("--slow-start"), availableAt=0;
const server=http.createServer((req,res)=>{
  const path=new URL(req.url,'http://localhost').pathname;
  if(!/^\/assets\/textures\/[\w/.-]+\.png$/.test(path)||path.includes('..')) return res.writeHead(400).end();
  requests.push(path);
  if(shaped){
    const data=fs.readFileSync('Server'+path);
    const start=Math.max(availableAt,performance.now()+90);
    availableAt=start+data.length*8/9000;
    res.setHeader("Content-Length",data.length);
    setTimeout(()=>res.end(data),Math.ceil(availableAt-performance.now()));
    return;
  }
  fs.createReadStream('Server'+path).on('error',()=>res.writeHead(404).end()).pipe(res);
});
async function run(){
  globalThis.__MOEFARM_SERVER_URL__='http://127.0.0.1:'+server.address().port;
  const {ImageCache,UI_ICON_MAP,CATEGORY_MAP,ICON_SHEETS,packedUi,packedItem}=load('utils/ImageCache',{'./ServerConfig':load('utils/ServerConfig'),
    '../config/CropStageAtlasConfig':load('config/CropStageAtlasConfig')});
  const cache=ImageCache.getInstance();
  for (const season of ["spring","summer","autumn","winter"]) {
    const plan=cache.startupPlan(season);
    const urls=[...plan.groups.keys()];
    assert.equal(urls.filter(url=>url.includes("/home/fields/field_")).length,1);
    assert(urls.some(url=>url.includes("/field_"+season+"_sheet.png")));
    assert(!urls.some(url=>url.includes("/pasture/pads/pasture_pad_")));
    assert(urls.every(url=>/[?]v=[0-9a-f]{24}$/.test(url)));
    const field="field"+season[0].toUpperCase()+season.slice(1);
    const locked="lockedField"+field.slice(5);
    const pad="buildingPad"+field.slice(5);
    assert.equal(cache.getUiIconUrl(field),cache.getUiIconUrl(locked));
    assert(cache.getUiIconUrl(pad).includes("/pasture_pad_"+season+"_sheet.png"));
    console.log(season,urls.length,urls.reduce((sum,url)=>sum+fs.statSync('Server'+new URL(url).pathname).size,0));
  }
  for(const keys of [UI_ICON_MAP,CATEGORY_MAP]){
    for(const key of Object.keys(keys)){
      const url=keys===UI_ICON_MAP?cache.getUiIconUrl(key):cache.getItemUrl(key);
      assert(fs.statSync("Server"+new URL(url).pathname).size>0,key);
    }
  }
  for(const key of ["","  ",null,undefined]){
    assert.equal(await cache.loadUiIcon(key),null);
    assert.equal(await cache.load(key),null);
  }
  assert.equal(requests.length,0);
  console.log("PASS registered URLs nonempty, blank identifiers skipped");
  const plan=cache.startupPlan('winter');
  let progress=0;
  const begin=performance.now();
  const cold=await cache.preloadStartup(plan,n=>assert.equal(n,++progress));
  assert.equal(cold.failed,0);
  assert.equal(cold.sources,requests.length);
  assert.equal(cold.sources,new Set(requests).size);
  assert.equal(requests.filter(p=>/workshops\/(?!icon_entry)/.test(p)).length,0);
  assert.equal(requests.filter(p=>p.includes('/bg_farm_')).length,1);
  console.log('cold',cold,'HTTP GET',requests.length,'bytes',requests.reduce((n,p)=>n+fs.statSync('Server'+p).size,0));
  if(shaped)console.log("9 Mbps, 90 ms latency, remote PNG preload",Math.round(performance.now()-begin),"ms");
  shaped=false;
  const initial=cache.previewMetrics();
  assert.equal(initial.textures,cold.sources);
  assert.equal(initial.attempts,cold.attempts);
  const warm=await cache.preloadStartup(plan,()=>{});
  assert.equal(warm.attempts,0);
  const resident=cache.previewMetrics();
  assert.equal(resident.calls-initial.calls,cold.sources);
  assert.equal(resident.hits-initial.hits,cold.sources);
  const loadUi=k=>cache.loadUiIcon(k);
  const [item,ui]=await Promise.all([cache.load('milk'),loadUi('sceneBarnMilk')]);
  assert(item && item===ui);
  const idle=await loadUi('workshopMotion1_0');
  assert(requests.at(-1).endsWith('motion_1.png'));
  const before=requests.length;
  const frames=await Promise.all(Array.from({length:8},(_,i)=>loadUi('workshopMotion1_'+i)));
  assert.equal(requests.length,before);
  assert(frames.every(f=>f.texture===frames[0].texture));
  assert.equal(idle.texture,frames[0].texture);
  const crops = await Promise.all([1,2,3].map(n=>cache.load('wheat_stage_'+n+'_winter')));
  assert(crops.every(sf=>sf.texture===crops[0].texture));
  const plant={spriteFrame:crops[1],isValid:true};
  cache.trackSprite(plant);
  const user={spriteFrame:frames[0],isValid:true};
  cache.trackSprite(user);
  cache.releaseIdle(Date.now()+61000);
  assert(!frames[0].destroyed && !idle.destroyed);
  assert(!crops[0].destroyed);
  plant.spriteFrame=null;
  user.isValid=false;
  cache.releaseIdle(Date.now()+125000);
  assert(cache.previewMetrics().evicted>0);
  assert(crops.every(sf=>sf.destroyed));
  assert(frames[0].destroyed && frames[0].texture.destroyed);
  assert.notEqual((await loadUi('workshopMotion1_0')).texture,frames[0].texture);
  const factory=load('ui/utils/UIWidgetFactory',{'../../utils/ImageCache':{ImageCache}});
  cc.Sprite={SizeMode:{CUSTOM:1}};
  const sprite={isValid:true},node={isValid:true,getComponent:()=>sprite};
  factory.applyUiIcon('task1',node);
  factory.applyUiIcon('gold',node);
  await loadUi('task1');
  assert.equal(sprite.spriteFrame,cache.getCachedUiIcon('gold'));
  cc.Color=class {constructor(r,g,b){Object.assign(this,{r,g,b})}};
  cc.Color.WHITE=new cc.Color(255,255,255);
  for(const rgb of [0xf44152,0x8dc537,0xfbb02c]){
    factory.applyUiIcon('gold',node,rgb);
    assert.deepEqual(sprite.color,new cc.Color(rgb>>16,rgb>>8&255,rgb&255));
  }
  factory.applyUiIcon('gold',node);
  assert.equal(sprite.color,cc.Color.WHITE);
  console.log('PASS warm 0, shared UI/item, idle vs working, eviction, re-entry and stale UI');
  const tested=new Set(), textures=new Map();
  const testStart=requests.length;
  const other=new ImageCache();
  for(const ui of [true,false]){
    const keys=Object.keys(ui?UI_ICON_MAP:CATEGORY_MAP);
    await Promise.all(keys.map(async key=>{
      const def=ui?packedUi(key):packedItem(key);
      if(!def)return;
      const source=def.key.split('@')[0];
      const frame=await (ui?other.loadUiIcon(key):other.load(key));
      assert(frame,key);
      const [x,y,w,h]=def.sheet.frames[source];
      assert.deepEqual([frame.rect.x,frame.rect.y,frame.rect.width,frame.rect.height],[x,y,w,h],key);
      assert.equal(frame.texture.image.url.split('?')[0],globalThis.__MOEFARM_SERVER_URL__+'/assets/textures/'+def.sheet.sheet+'.png');
      if(textures.has(def.sheet.sheet)) assert.equal(textures.get(def.sheet.sheet),frame.texture);
      textures.set(def.sheet.sheet,frame.texture);
      tested.add(source);
    }));
  }
  assert.equal(tested.size,ICON_SHEETS.reduce((n,s)=>n+Object.keys(s.frames).length,0));
  assert.equal(requests.length-testStart,ICON_SHEETS.length);
  console.log("PASS",tested.size,"sources,",textures.size,"HTTP GETs and shared textures");
  for(const [prefix,count] of [["millMotion",32],["workshopMotion6_",28]]){
    const before=requests.length;
    for(let i=0;i<count;i++){
      if(prefix!=="millMotion" && (i<7 || i===25 || i===8 || i===27 || (i>8 && i%2===0)))continue;
      if(prefix==="millMotion"){
        const base=await other.loadUiIcon(prefix+i);
        assert(base && base.texture===(await other.loadUiIcon(prefix+i%4)).texture);
        continue;
      }
      const [base,ink]=await Promise.all([other.loadUiIcon(prefix+i),other.loadUiIcon(prefix+(i+1))]);
      assert(base&&ink&&base.texture===ink.texture,prefix+i);
      assert.deepEqual(base.originalSize,ink.originalSize);
    }
    assert.equal(requests.length-before,1);
  }
  const construction=new ImageCache();
  for(const [key,x,width] of [["construction_barn_0",2,144],["construction_workshop6_4",594,144],["workshop6",1536,256],["chickenCoop",512,256],["buildingPadSpring",0,512]]){
    const asset=construction.previewIcon(key,key!=="chickenCoop");
    assert.equal(asset.rect.x,x,key);assert.equal(asset.rect.width,width,key);
  }
  const strips=Object.keys(UI_ICON_MAP).filter(k=>/^construction_\w+_0$/.test(k));
  assert.equal(strips.length,15);
  for(const first of strips){
    const baseline=requests.length;
    const keys=Array.from({length:5},(_,n)=>first.slice(0,-1)+n);
    const frames=await Promise.all(keys.map(k=>construction.loadUiIcon(k)));
    assert(frames.every(f=>f && f.texture===frames[0].texture));
    assert.equal(new Set(frames).size,5);
    assert.equal(requests.length-baseline,1);
  }
  console.log("PASS 15 construction strips, one GET per five frames");
  const machines=new ImageCache();
  for(const path of ["motion_1","motion_2","motion_3","motion_4","motion_5","motion_6"]){
    const names=Object.keys(UI_ICON_MAP).filter(key=>UI_ICON_MAP[key]==="farm/workshops/animations/"+path);
    const before=requests.length;
    const frames=await Promise.all(names.map(key=>machines.loadUiIcon(key)));
    assert(names.length && frames.every(f=>f&&f.texture===frames[0].texture),path);
    assert.equal(requests.length-before,1,path);
    assert.equal(names.length,[8,3,11,5,4,28][Number(path.at(-1))-1]);
    for(const key of names)assert.equal(await machines.loadUiIcon(key),machines.getCachedUiIcon(key));
  }
  console.log("PASS shared SpriteFrames, one GET per sheet across all layers and masks");
  const queue=new ImageCache(), started=[], pending=[];
  queue.downloadSpriteFrame=url=>new Promise(resolve=>{
    started.push(url);pending.push(()=>resolve(null));
  });
  const batch=["gold","navBag","currencyPill","progressTrack","fieldSpring","fieldSummer","fieldAutumn"]
    .map(name=>queue.loadUiIcon(name,8000,"background"));
  batch.push(queue.loadUiIcon("lockedFieldAutumn"));
  assert.equal(started.length,4);
  pending.shift()();
  await new Promise(resolve=>setImmediate(resolve));
  assert(started[4].includes("field_autumn"));
  while(pending.length){
    pending.shift()();
    await new Promise(resolve=>setImmediate(resolve));
  }
  await Promise.all(batch);
  assert.equal(started.length,7);
  console.log("PASS interaction promotes queued atlas without duplicate GET");
  await verifyRooms(ImageCache);
  clearTimeout(other.sweepTimer);
  clearTimeout(cache.sweepTimer);
}
async function verifyRooms(ImageCache){
  const roomCache=new ImageCache();
  const pasture=["chickenCoop","barn","garden","fourSeasonGreenhouse","beehive","well","warehouse","house"];
  const workshops=[0,1,2,3,4,5,6];
  const all=[...pasture,...workshops];
  for(const room of all){
    const keys=roomCache.roomIcons(room,true);
    assert(keys.length>=2);
    const before=requests.length;
    assert(await roomCache.prepareRoom(keys),String(room));
    for(const icon of ["roomCloseCross","roomDaisy","facilityLevel1","facilityLevel5"])
      assert(roomCache.getCachedUiIcon(icon),room+" missing "+icon);
    assert(keys.every(key=>roomCache.getCachedUiIcon(key)));
    const count=requests.length;
    assert.equal(count-before,new Set(requests.slice(before)).size);
    assert(await roomCache.prepareRoom(keys));
    assert.equal(requests.length,count);
  }
  console.log("PASS all 15 interiors, cold GETs and resident reuse");
  roomCache.releaseIdle(Date.now()+61000);
  for(const room of all)assert(!roomCache.getCachedUiIcon(roomCache.roomIcons(room)[0]));
  const src=fs.readFileSync("Web/assets/scripts/ui/MainUI.ts","utf8");
  const methods=src.slice(src.indexOf("    private pendingRoom"),src.indexOf("    onDestroy()"));
  const code=ts.transpile("class Entry {"+methods+"}",{target:7});
  let current,notify=0,entered=0;
  class Node {
    static EventType={TOUCH_END:"touch"};
    constructor(){this.isValid=true}
    addComponent(){return {setContentSize(){},roundRect(){},fill(){}}}
    on(event,fn){this.cancel=fn}
    destroy(){this.isValid=false}
    addChild(){}
  }
  const mocks={ImageCache:{getInstance:()=>roomCache},Node,UITransform:class{},Graphics:class{},Color:class{},
    LandSystem:{getInstance:()=>({getBuildingSlots:()=>[{state:"occupied",buildingId:"house"},{state:"empty",buildingId:"well"}]})},
    WORKSHOPS:workshops.map(index=>({index})),getRecipe:()=>({product:{count:2}}),
    CraftSystem:{getInstance:()=>({ownsWorkshop:i=>i===2||i===3,workshopReady:i=>i===3,jobs:i=>i===3?[{recipeId:"test",progress:45}]:[]})},
    BlockInputEvents:class{},view:{getVisibleSize:()=>({width:336,height:602})}};
  const Entry=new Function(...Object.keys(mocks),code+";return Entry")(...Object.values(mocks));
  const host=Object.assign(new Entry(),{node:{addChild:n=>current=n},activeWorld:"pasture",isValid:true,
    scheduleOnce:fn=>fn(),makeLabel:()=>new Node(),toast(){notify++}});
  await host.warmRooms();
  assert(roomCache.getCachedUiIcon("houseRoomBg"));
  assert(!roomCache.getCachedUiIcon("wellRoomBg"));
  host.activeWorld="workshop";
  await host.warmRooms();
  assert(roomCache.getCachedUiIcon("workshopRoom3"));
  assert(roomCache.getCachedUiIcon("workshopMotion3_0"));
  assert(!roomCache.getCachedUiIcon("workshopRoom2"));
  host.activeWorld="pasture";
  const attempt=()=>host.deferRoom("barn",()=>entered++);
  const real=roomCache.prepareRoom.bind(roomCache);
  let done;
  roomCache.prepareRoom=()=>new Promise(resolve=>done=resolve);
  assert(attempt());const mask=current;
  assert(attempt());assert.equal(current,mask);assert.equal(entered,0);
  mask.cancel();done(true);await new Promise(setImmediate);
  assert.equal(entered,0);assert(!mask.isValid);
  assert(attempt());done(false);await new Promise(setImmediate);
  assert.equal(entered,0);assert.equal(notify,1);
  assert(attempt());host.activeWorld="farm";done(true);await new Promise(setImmediate);
  assert.equal(entered,0);
  host.activeWorld="pasture";
  let loaded;
  roomCache.prepareRoom=keys=>loaded=real(keys);
  assert(attempt());assert.equal(entered,0);
  assert(await loaded);await new Promise(setImmediate);
  assert.equal(entered,1);assert(!attempt());assert(!current.isValid);
  console.log("PASS cache eviction, double click, cancel, failure, stale callback and retry");
  clearTimeout(roomCache.sweepTimer);
}
server.listen(0,'127.0.0.1',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
  server.close();process.exit(process.exitCode||0);
}));
