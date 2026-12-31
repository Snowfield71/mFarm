/** Run from project root with node scripts/check-workshop-world.cjs [typescript module path]. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require(process.argv[2] || "typescript");
const root = "Web/assets/scripts/ui/mainui/";
function extract(file, start, end) {
  const source = fs.readFileSync(root + file + ".ts", "utf8");
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert(from >= 0 && to > from, start);
  return source.slice(from,to).replace(/function paintMachine\([^{]+{/, "$& motion.testPose=pose;").replace(/export function /g,"function ");
}
const scene = "core/MainUIScene", craft = "panels/MainUICraftPanel";
const code = extract("panels/WorkshopPlayer","export function pastryPose","// Preview only.") + extract("farm/MainUILandView","export function getPasturePosition","export function handlePastureClick") +
  extract(scene,"export function layoutLandArea","function createPastureCollectAllButton") +
  extract(scene,"type World =", "function createCloudCurtainHalf") +
  extract(scene,"function layoutSideEntries", "function raiseFeaturePanels") +
  extract(scene,"export function createDailySignInEntry", "export function refreshBoostEntries") +
  extract(craft,"function claimWorkshop","function workshopBody") +
  extract(craft,"export function confirmWorkshopPurchase","export function renderCraftPanel");
const nil = () => {};
class Node {
  static EventType = {TOUCH_END:"tap"};
  constructor(name) { Object.assign(this,{name,active:true,children:[],events:{},position:{x:0,y:0}}); }
  addChild(n) { this.children.push(n); n.parent=this; }
  removeFromParent(){ this.parent.children=this.parent.children.filter(n=>n!==this); }
  destroy(){this.active=false;}
  get worldPosition(){return {clone:()=>this.position}}
  setSiblingIndex(i){const p=this.parent;this.removeFromParent();p.children.splice(i,0,this);this.parent=p;}
  getChildByName(name){return this.children.find(n=>n.name===name);}
  addComponent(type){
    if(type?.EventType?.SCROLLING)return {stopAutoScroll:nil,scrollToOffset:pos=>this.offset=pos.x};
    if(type===env.Graphics) return {node:this,clear:nil,fill:nil,circle:nil,ellipse:nil,close:nil,quadraticCurveTo:nil,moveTo:nil,lineTo:nil,stroke:nil,rect:(...args)=>this.rect=args};
    return this.label={node:this,setContentSize:(w,h)=>this.size=[w,h]};
  }
  getComponent(type){if(type?.EventType?.SCROLLING)return {stopAutoScroll:nil,scrollToOffset:pos=>this.offset=pos.x};
    if(type===env.Graphics)return this.addComponent(type);return this.label || this.addComponent();}
  setPosition(x,y){this.position={x,y};}
  setScale(x,y){this.scale={x,y};}
  once(k,f){this.events[k]=f;}
  on(k,f){const prior=this.events[k];this.events[k]=prior?(...args)=>{prior(...args);f(...args)}:f;}
  emit(k,...args){this.events[k]?.(...args);}
}
const gm={playerLevel:1,pastureUnlocked:false,resumeCoopGuide:nil};
let jobs=[],claims=0;
const owned=new Set([0]);
const jobsApi={upgradeQuote:()=>undefined,ownsWorkshop:i=>owned.has(i),buyWorkshop(i){owned.add(i);return true;},workshopLevel:()=>1,queueLimit:()=>3,durationFor:(_,n)=>n,getMaxCraftTables:()=>1,jobs:i=>i===0?jobs:[],collectReady(){claims++;jobs=[];return [{itemId:"flour",count:1}];}};
const chain={to(){return this;},delay(){return this;},call(fn){fn();return this;},start:nil};
const layout=Object.fromEntries(Array.from(fs.readFileSync('Web/assets/scripts/utils/ImageCache.ts','utf8').matchAll(/^  (\w+): (\[\[.*\]\]),$/gm),m=>[m[1],JSON.parse(m[2])]));
const construction=extract("../utils/UIDraw","const builds=","// Yard accents");
class TestGraphics {static LineCap={ROUND:1}}
const buildAPI=new Function("Node","UITransform","Graphics","Color",ts.transpile(construction.replace(/export function/g,"function"),{target:ts.ScriptTarget.ES2020})+";return {mountConstruction,tickConstruction,constructionPose}")(Node,class{},TestGraphics,class{});
const flights=[];const env={...buildAPI,quantityColor:()=>new env.Color(),BlockInputEvents:class{},Mask:class{},animateRewardsToInventory:(_,items)=>{flights.push(items);return true},GameValues:{MAX_CRAFT_TABLES:5},Graphics:TestGraphics,FARM_BUILDING_DIALOG_WIDTH:336,FARM_BUILDING_DIALOG_HEIGHT:602,
  FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE:40,FARM_BUILDING_DIALOG_X:0,FARM_BUILDING_DIALOG_Y:0,
  interiorSourceXToDialog:x=>(x-376)*336/752,interiorSourceYToDialog:y=>(679.5-y)*602/1359,
  attachSceneCloseArt:nil,FARM_BUILDING_DIALOG_CLOSE:{x:130,y:250},InventorySystem:{getInstance:()=>({getItemCount:()=>3})},Node,Button:class{},UITransform:class{},Color:class{},Label:{Overflow:{},HorizontalAlign:{}},LabelOutline:class{},
  UIOpacity:class{},Vec3:class{constructor(x,y){this.x=x;this.y=y}},Design:{WIDTH:360},view:{getVisibleSize:()=>({width:360,height:640})},
  GameManager:{getInstance:()=>gm},CraftSystem:{getInstance:()=>jobsApi},tween:()=>chain,
  WORKSHOPS:Array.from({length:7},(_,index)=>({index,price:100,name:String(index),level:index+1,recipes:[{id:index,requiredLevel:1,product:{itemId:"flour",count:1},cost:20,craftTime:10,materials:[{itemId:"wheat",count:3}]}]})),
  addBoostQuickEntryBackground:()=>new Node("Tile"),raiseFeaturePanels:nil,PLAYER_TITLES:[],
  child:(n,k,x,y,w,h)=>{const c=new Node(k);c.setPosition(x,y);c.size=[w,h];n.addChild(c);return c;},createCloudCurtainHalf:k=>new Node(k),
  getSeasonInfo:()=>({season:"winter"}),SEASON_SUFFIX:{winter:"Winter"},
  getSeasonBackgroundIcon:world=>world==="farm"?"bgFarmWinter":"bgPastureWinter",
  ImageCache:{getInstance:()=>({preloadUiIcons:keys=>assert(keys.every(k=>k.endsWith("Winter")))})},
  clearBottomNavState:nil,syncSeasonPresentation:nil,fillRoundRect:nil,strokeRoundRect:nil,
  setTextButtonVisual:nil,bindCatalogPressFeedback:nil,setTextButtonLabel:(n,t)=>n.text=t,
  getRecipe:()=>({product:{itemId:"flour"}}),setImageProgress:nil};
const header = extract("farm/MainUILandShared","export const FARM_BUILDING_SOURCE_WIDTH",
  "export const FARM_BUILDING_DIALOG_BOTTOM_PANEL_CENTER_Y").replace(/export const /g,"const ");
const hintBus={callbacks:new Map(),on(k,fn){this.callbacks.set(k,fn)},off(k){this.callbacks.delete(k)}};
const headerScope = {Node,EventManager:{getInstance:()=>hintBus},Tween:{stopAllByTarget:n=>n.bouncing=false}, Graphics:env.Graphics, UITransform:env.UITransform, Color:env.Color, Label:env.Label,
  LabelOutline:env.LabelOutline, Vec3:env.Vec3, tween:n=>({...chain,bindNodeState(){return this},then(){return this},union(){return this},repeatForever(){if(n)n.bouncing=true;return this}})};
Object.assign(env,new Function(...Object.keys(headerScope),
  ts.transpile(header,{target:ts.ScriptTarget.ES2020})+";return {createFarmBuildingRoomTitle,bindUpgradeHint}")(...Object.values(headerScope)));
const entrances=[];
const motionScope={
  FARM_BUILDING_DIALOG_X:0,FARM_BUILDING_DIALOG_Y:0,UIOpacity:env.UIOpacity,Vec3:env.Vec3,
  Tween:{stopAllByTarget(target){target.pending=[]}},
  tween:target=>({to(duration,props){target.pending.push({duration,props});return this},start:nil})
};
const entranceCode=extract("farm/MainUILandShared","export function playRoomEntrance","export function attachSceneCloseArt");
const motion=new Function(...Object.keys(motionScope),ts.transpile(entranceCode,{target:7})+
  ";return {playRoomEntrance,stopRoomEntrance}")(...Object.values(motionScope));
env.playRoomEntrance=(room,mask)=>{entrances.push(room);motion.playRoomEntrance(room,mask)};
// Ready badges reuse the icon until the actual harvest changes.
{
  const markerCode = extract("farm/MainUILandView", "function syncPastureProductionMarker", "export function refreshPastureProductionMarker");
  let output = { ready: true, itemId: "egg" };
  const pots = [{state:"harvesting",cropType:"wheat"},{state:"harvesting",cropType:"corn"}];
  const land = {getBuildingProduction:()=>output,getGreenhouseBlocksForBuilding:()=>pots};
  const scope = {...env, LandSystem:{getInstance:()=>land}};
  const sync = new Function(...Object.keys(scope),ts.transpile(markerCode,{target:ts.ScriptTarget.ES2020})+
    ";return syncPastureProductionMarker")(...Object.values(scope));
  const tile = new Node("test"), block = {id:1,buildingId:"chickenCoop"};
  const refresh = () => sync({createItemIcon:id=>new Node(id)},tile,block);
  refresh();
  const badge = tile.getChildByName("BuildingReady"), egg = badge.children[0];
  assert(egg.name==="egg");
  refresh();
  assert(badge.children[0]===egg);
  output.ready=false;
  refresh();
  assert(!badge.active);
  output=null;
  block.buildingId="fourSeasonGreenhouse";
  refresh();
  assert(badge.active && badge.children[0].name==="wheat");
  pots.shift();
  refresh();
  assert(badge.children.length===1 && badge.children[0].name==="corn");
  pots.shift();
  refresh();
  assert(!badge.active);
}
const api=new Function(...Object.keys(env),ts.transpile(code,{target:ts.ScriptTarget.ES2020})+
  ';return {layoutLandArea,getPasturePosition,drawWorkshopRoom,createWorldSwitchButton,createDailySignInEntry,layoutSideEntries,switchWorld}')(...Object.values(env));
const ui={getLandGridSize:()=>({width:240,height:412}),getPasturePosition:i=>api.getPasturePosition(ui,i),node:new Node("root"),activeWorld:"farm",panels:{craft:Object.assign(new Node("craft"),{active:false})},makeLabel:text=>{const n=new Node("label");n.addComponent().string=text;return n;},
  deferRoom:()=>false,warmRooms:nil,closeSeedBubble:nil,closeBuildingBubble:nil,refreshTopBar:nil,refreshLand:nil,refreshPasture:nil,
  itemName:id=>id,closePanelWithAnimation:p=>p.active=false,renderCraftPanel:nil,applyUiIcon:(k,n,tint)=>{n.sprite=k;n.tint=tint},createItemIcon:()=>new Node("item"),toast:nil};
{
  const title=env.createFarmBuildingRoomTitle(ui,"LivestockTitle","温馨鸡舍",1);
  const flower=title.getChildByName("FacilityFlower");
  for (const level of [1,2,3,4,5,5]) {
    title.emit("facility-level",level);
    assert.equal(flower.getChildByName("Petals").sprite,"facilityLevel"+level);
    assert.equal(flower.children.filter(n=>n.name==="GoldTrim").length,level===5?1:0);
    assert.equal(title.children[0].label.string,"温馨鸡舍");
  }
  const guide=env.createFarmBuildingRoomTitle(ui,"Guide","磨坊");
  assert.equal(guide.getChildByName("FacilityFlower").getChildByName("Petals").sprite,"facilityLevel1");
  const close=new Node("WorkshopBack");
  const feedback=extract("../utils/UIDraw","export function bindTaskStylePressFeedback","export function fillRect");
  const attach=extract("farm/MainUILandShared","export function attachSceneCloseArt","export type InteriorFillerScene");
  const scope={Node,UITransform:env.UITransform,Vec3:env.Vec3,tween:node=>({
    stop:nil,to(_,props){node.scale=props.scale;return this},start:nil
  })};
  Node.EventType.TOUCH_START="press";
  Node.EventType.TOUCH_CANCEL="cancel";
  env.Vec3.ONE=new env.Vec3(1,1);
  new Function(...Object.keys(scope),ts.transpile(feedback+attach,{target:ts.ScriptTarget.ES2020})+
    ";return attachSceneCloseArt")(...Object.values(scope))(close,ui);
  const art=close.getChildByName("SceneCloseArt");
  assert(!art);
  const cross=close.getChildByName("SceneCloseCross");
  assert.deepEqual(cross.size,[26,26]);
  assert.equal(cross.tint,undefined);
  assert.equal(cross.sprite,"roomCloseCross");
  for (const release of ["cancel","tap"]) {
    close.emit("press");
    assert.equal(cross.scale.x,0.78);
    close.emit(release);
    assert.equal(cross.scale.x,1);
  }
  console.log("PASS five flower levels, stable title, max trim, guide and close-button press");
}
// Construction uses a unique five-frame strip and a pivoting tool.
for(const key of ["barn","beehive","chickenCoop","fourSeasonGreenhouse","garden","house","warehouse","well",
    ...Array.from({length:7},(_,j)=>"workshop"+j)]){
  const frame=new Node("Construction");
  frame.activeInHierarchy=frame.isValid=true;
  const duration=key==="chickenCoop"?5000:30000;
  const end=Date.now()+duration;
  buildAPI.mountConstruction(ui,frame,end,duration,key);
  const [works,whole,dust]=frame.children;
  const grip=works.getChildByName("Grip");
  const nodes=works.children.slice();
  const visible=()=>Number(works.sprite.split("_").pop());
  assert.equal(works.sprite,"construction_"+key+"_0");
  assert.equal(grip.children[0].sprite,"entryHammer");
  assert.equal(nodes.length,1);
  const seen=new Set();
  let last=visible(), strikes=0;
  frame.activeInHierarchy=false;
  buildAPI.tickConstruction(end-duration*.6);
  assert.equal(visible(),last);
  frame.activeInHierarchy=true;
  for(let ms=0;ms<duration;ms+=42){
    const p=ms/duration;
    buildAPI.tickConstruction(end-duration+ms);
    assert(visible()>=last && visible()<=4);
    last=visible();seen.add(works.sprite);
    assert(works.active!==whole.active);
    if(p<.94)assert(!whole.active);
    if(p>.96)assert(whole.active);
    if(works.active && grip.active && Math.abs(grip.angle)===41){
      const {hitX,hitY,side}=buildAPI.constructionPose(p,duration===5000,key);
      const rad=grip.angle*Math.PI/180;
      const dx=-side*172*26/256,dy=104*26/256;
      assert(Math.abs(grip.position.x+dx*Math.cos(rad)-dy*Math.sin(rad)-hitX)<.5);
      assert(Math.abs(grip.position.y+dx*Math.sin(rad)+dy*Math.cos(rad)-hitY)<.5);
      strikes++;
    }
  }
  assert(strikes>0 && last===4 && seen.size===5);
  buildAPI.tickConstruction(end);
  assert(!works.active && whole.active && whole.scale.x===1);
  assert(nodes.every((n,j)=>n===works.children[j]));
  assert.equal(frame.children[2],dust);
  const resumed=new Node("Resume");
  buildAPI.mountConstruction(ui,resumed,Date.now()+duration*.25,duration,key);
  assert.equal(resumed.children[0].sprite,"construction_"+key+"_4");
  resumed.isValid=false;
}
console.log("PASS 15 construction sites, hammer contacts, resume, stable nodes and completion");
for(const key of ["landRoot","pastureRoot","workshopRoot","shovelEntry"]) ui[key]=new Node(key);
for(const height of [592,640,780,896]){
  env.view.getVisibleSize=()=>({width:360,height});
  api.layoutLandArea(ui);
  for(const root of [ui.landRoot,ui.pastureRoot]){
    assert.deepEqual(root.position,ui.workshopRoot.position);
    assert.deepEqual(root.scale,ui.workshopRoot.scale);
  }
}
for(const side of [false,true])api.createWorldSwitchButton(ui,side);
api.layoutSideEntries(ui);
// Late creation after the first layout must not cover the workshop sign.
api.createDailySignInEntry(ui);
const more=ui.node.getChildByName("MoreMenu"), title=more.getChildByName("TitleEntry"), medal=more.getChildByName("MedalEntry");
function checkShortcuts(){
  assert.equal(more.getChildByName("TitleEntry"),title);
  assert.equal(more.getChildByName("MedalEntry"),medal);
  assert(!ui.node.getChildByName("TitleEntry"));
}
checkShortcuts();
let titleOpens=0;
ui.showTitleDialog=()=>titleOpens++;
ui.node.getChildByName("MoreEntry").emit("tap");
title.emit("tap");
assert.equal(titleOpens,1);
assert.equal(ui.activeWorld,"farm");
for(const height of [592,640,780,896]){
  env.view.getVisibleSize=()=>({width:360,height});
  api.layoutSideEntries(ui);
  checkShortcuts();
}
function travel(left,next){
  const sign=[ui.worldSwitchButton,ui.secondWorldButton].find(n=>(n.position.x<0)===left);
  const arrow=sign.getChildByName("Arrow"), board=arrow.getChildByName("Board");
  const target=next===ui.activeWorld?"pasture":next;
  assert.equal(board.sprite,{farm:"entryFarmArrow",pasture:"entryPastureArrow",workshop:"entryWorkshopArrow"}[target]);
  assert.equal(arrow.children.length,1);
  assert.equal(board.scale.x,left?-1:1);
  sign.emit("tap");
  checkShortcuts();
  assert.equal(titleOpens,1);
  assert.equal(sign.getChildByName("Arrow"),arrow);
  assert.equal(arrow.getChildByName("Board"),board);
  assert.equal(ui.activeWorld,next);
}
travel(false,"farm");travel(true,"workshop");travel(true,"workshop");
const town=ui.workshopRoot, original=town.children.filter(n=>n.name.startsWith("Workshop_"));
assert.equal(town.children.length,12);
const reserve=town.children.slice(7);
reserve.forEach((site,i)=>{
  assert.equal(site.name,"ReservedPlot_"+(7+i));
  assert.deepEqual(site.position,ui.getPasturePosition(7+i));
  assert(site.events.tap);
});
town.on("verify-reserve",season=>reserve.forEach((site,i)=>{
  assert.equal(town.children[7+i],site);
  assert.equal(site.getChildByName("Pad").sprite,"workshopPlot"+season);
}));
assert.equal(original.filter(n=>n.name.startsWith("Workshop_")).length,7);
const mill=town.getChildByName("Workshop_0"), bakery=town.getChildByName("Workshop_1");
bakery.emit("tap");assert(!ui.panels.craft.active);
gm.pastureUnlocked=true;gm.playerLevel=20;
for(const [left,next] of [[false,"farm"],[false,"pasture"],[false,"workshop"],[true,"pasture"],[true,"farm"],[true,"workshop"]]) travel(left,next);
const badge=mill.getChildByName("Badge");
jobs=[{craftId:1,progress:50,craftDuration:10,recipeId:"R001"}];
town.emit("workshop-tick");assert(mill.getChildByName("Progress").active);
jobs[0].progress=100;town.emit("workshop-tick");
assert(!town.children.some(n=>n.name.startsWith("Filter")));
const grid = [[-92,144],[0,144],[92,144],[-92,48],[0,48],[92,48],[-92,-48]];
original.forEach((site,i)=>{
  assert.deepEqual([site.position.x,site.position.y],grid[i]);
  assert.equal(site.getChildByName("Building").sprite,"workshop"+i);
});
const pads=original.map(n=>n.getChildByName("Pad"));
const buildings=original.map(n=>n.getChildByName("Building"));
assert.equal(new Set(original.map(n=>JSON.stringify(n.position))).size,7);
for(const season of ["Spring","Summer","Autumn","Winter"]){
  town.emit("workshop-season",season);
  town.emit("verify-reserve",season);
  original.forEach((site,i)=>{
    assert.equal(site.getChildByName("Pad"),pads[i]);
    assert.equal(pads[i].sprite,(i?"workshopPlot":"workshopPad")+season);
    assert.equal(site.getChildByName("Building"),buildings[i]);
  });
}
const button=badge.getChildByName("Collect");assert(button.active);
button.emit("tap");button.emit("tap");assert.equal(claims,1);assert.equal(flights.length,1);assert(!badge.active);
original.forEach((n,i)=>assert.equal(town.children[i],n));
{
  const sites=[{index:0,slot:0,end:0},{index:1,slot:-1,end:-1},{index:2,slot:-1,end:-1}];
  const savedRoot=ui.dialogRoot;
  ui.dialogRoot=new Node("Dialogs");
  ui.dialogRoot.removeAllChildren=function(){this.children=[]};
  ui.dialogRoot.active=false;
  owned.add(1);owned.add(2);
  jobsApi.workshopSite=i=>sites[i];
  jobsApi.placeWorkshop=(i,slot)=>Object.assign(sites[i],{slot,end:Date.now()+30000});
  town.emit("workshop-tick");
  reserve[4].emit("tap");
  const picker=ui.dialogRoot.getChildByName("PlanPicker").getChildByName("Plans");
  assert(picker.getChildByName("Plan2"));
  picker.getChildByName("Plan1").emit("tap");
  assert.equal(sites[1].slot,11);
  assert.equal(sites[2].end,-1);
  assert.deepEqual(bakery.position,ui.getPasturePosition(11));
  assert(bakery.getChildByName("Construction").active && !buildings[1].active);
  const frame=bakery.getChildByName("Construction");
  frame.activeInHierarchy=frame.isValid=true;
  const works=frame.getChildByName("Works"),whole=frame.getChildByName("Complete");
  assert(works.active && !whole.active && whole.sprite==="workshop1");
  assert(!bakery.getChildByName("Badge").active);
  assert.deepEqual(frame.position,buildings[1].position);
  const nodes=frame.children.slice();
  buildAPI.tickConstruction(sites[1].end-13100);
  assert(works.active && !whole.active);
  assert.equal(works.sprite,"construction_workshop1_3");
  buildAPI.tickConstruction(sites[1].end);
  assert(whole.active && !works.active);
  assert(nodes.every((node,j)=>frame.children[j]===node));
  sites[1].end=Date.now();
  town.emit("workshop-tick");
  assert(!bakery.getChildByName("Construction").active && buildings[1].active);
  owned.delete(1);owned.delete(2);
  delete jobsApi.workshopSite;delete jobsApi.placeWorkshop;
  ui.dialogRoot=savedRoot;
  town.emit("workshop-tick");
  console.log("PASS two blueprints, last plot, timber construction and completed building");
}
let buttons;
ui.showDialog=(_title,_text,actions)=>buttons=actions;
gm.gold=50;bakery.emit("tap");assert(!buttons);
gm.gold=150;bakery.emit("tap");buttons[0].cb();assert(!owned.has(1));
bakery.emit("tap");buttons[1].cb();assert(owned.has(1));
assert.equal(pads[1].sprite,"workshopPadWinter");
assert.equal(pads[2].sprite,"workshopPlotWinter");
assert(buildings[1].active && !buildings[2].active);
original.forEach((site,i)=>assert.equal(site.getChildByName("Pad"),pads[i]));assert(!ui.panels.craft.active);
bakery.emit("tap");assert.equal(ui.workshopIndex,1);assert.equal(ui.workshopPage,"room");
assert(!mill.getChildByName("Nameplate").active);
assert(!bakery.getChildByName("Nameplate").active);
assert(original[2].getChildByName("Nameplate").active);
const body=new Node("Body");
Object.assign(ui.panels.craft,{position:{x:0,y:32},scale:{x:1,y:1}});
const refresh=api.drawWorkshopRoom(ui,body,env.WORKSHOPS[1]);
refresh();
const room=body.getChildByName("WorkshopRoom");
const mask=body.getChildByName("WorkshopMask");
assert.deepEqual(body.children,[mask,room]);
assert.deepEqual(room.size,[336,602]);
body.emit("workshop-enter");
assert.equal(room.scale.x,0.91);
assert.equal(room.position.y,-18);
assert.equal(mask.label.opacity,0);
motion.stopRoomEntrance(room,mask);
assert.equal(room.pending.length+room.label.pending.length+mask.label.pending.length,0);
body.emit("workshop-enter");
for (const target of [room,room.label,mask.label]) {
  for (const step of target.pending) Object.assign(target,step.props);
}
assert.equal(room.scale.x,1);
assert.equal(room.position.y,0);
assert.equal(room.label.opacity,255);
assert.equal(mask.label.opacity,255);
assert(!room.getChildByName("WorkshopBack").getChildByName("FlowerCenter"));
for(const [width,height] of [[360,640],[360,896],[405,812]]){
  const k=width/360, y=-height/2+82+270*k;
  Object.assign(ui.panels.craft,{position:{x:0,y},scale:{x:k,y:k}});
  env.view.getVisibleSize=()=>({width,height});
  body.emit("workshop-layout");
  refresh();
  assert.equal(body.position.y*k+y,0);
  assert.equal(body.scale.x*k,1);
  assert.deepEqual(mask.rect,[-width/2,-height/2,width,height]);
  assert.equal(body.children[0],mask);
  assert.equal(body.children[1],room);
}
assert.deepEqual(entrances,[room,room]);
console.log("PASS room entrance, interrupted close, replay and no restart on refresh");
room.emit("tap");assert(ui.panels.craft.active);
mask.emit("tap");assert(!ui.panels.craft.active);
ui.panels.craft.active=true;
const wheat=room.getChildByName("Ingredients").getChildByName("wheat");
assert.equal(wheat.getChildByName("Owned").label.string,"3");
assert.equal(wheat.getChildByName("Required").label.string,"/3");
room.getChildByName("WorkshopBack").emit("tap");
assert.equal(ui.panels.craft.active,false);
assert.equal(ui.activeWorld,"workshop");
original.forEach((n,i)=>assert.equal(town.children[i],n));
// Drive the animator with the same tick repeatedly, then complete the job.
let nextFrame, starts=0, stops=0;
const clock = () => ({
  bindNodeState(value){assert(value);return this}, delay(){return this},
  call(fn){nextFrame=fn;return this}, repeatForever(){return this},
  start(){starts++;return this}, stop(){stops++}
});
const ovenPose=new Function(ts.transpile(extract("panels/WorkshopPlayer","export function pastryPose","// Preview only."),{target:ts.ScriptTarget.ES2020})+";return pastryPose")();
for(let frame=0;frame<=64;frame++){
  const pose=ovenPose(frame,0,2);
  assert.equal(!!pose,frame>=40&&frame<56);
  if(pose)assert(pose.x<350 && pose.y<450);
}
const animationScope={...env,tween:clock};
const bindAnimation=new Function(...Object.keys(animationScope),ts.transpile(code,{target:ts.ScriptTarget.ES2020})+
  ";return bindWorkshopAnimation")(...Object.values(animationScope));
for(let i=0;i<7;i++){
  const holder=new Node("Room");
  const play=bindAnimation(ui,holder,i), sprite=holder.children[0];
  const split=[1,2,3,4,5,6].includes(i);
  play(false);assert.equal(sprite.active,split);
  const idlePress=()=>sprite.children.filter(c=>c.active).slice(0,3).map(c=>c.sprite);
  const raised=idlePress();
  if(i===6){
    assert.deepEqual(raised.map(s=>Number(s.split("_")[1])),[0,1,2]);
    play(false);assert.deepEqual(idlePress(),raised);
  }
  play(true);
  const count=i===1?40:i===3?64:i===4?48:i===5?24:i===2?16:32, keys=new Set(), first=sprite.sprite;
  const pool=new Map();
  const parts=()=>sprite.children.flatMap(c=>c.name==="MilkClip"?c.children:[c]).filter(c=>c.name.startsWith("Part"));
  for(let j=0;j<count*2;j++){
    play(true);keys.add(sprite.testPose);
    if(split){
      assert(!sprite.getChildByName("Rest"));
      assert(parts().some(n=>n.active));
      for(const n of parts()){
        if(pool.has(n.name))assert.equal(n,pool.get(n.name));
        else {assert(j<count);pool.set(n.name,n);}
        if(n.active)assert(layout["motion_"+i][Number(n.sprite.split("_")[1])]);
      }
    }else assert.equal(sprite.sprite,"millMotion"+(j%32));
    nextFrame();
    if(j===count-1)assert.equal(sprite.testPose,i===1||i===4?32:i===5?8:0);
  }
  assert.equal(keys.size,count);
  play(false);play(false);assert.equal(sprite.active,split);
  if(i===6)assert.deepEqual(idlePress(),raised);
  if(split){
    assert(!sprite.getChildByName("Rest"));
    assert(parts().some(n=>n.active));
  }
  assert.equal(holder.children.length,1);assert.equal(sprite,holder.children[0]);
}
assert.equal(starts,7);assert.equal(stops,7);
console.log("PASS 12 sites and 7 animation loops, stable nodes, stop on completion");
// Run the real room handlers with each configured shop and its full recipe list.
{
  const cfg={};
  new Function("exports",ts.transpile(fs.readFileSync("Web/assets/scripts/config/RecipeConfig.ts","utf8"),
    {target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}))(cfg);
  const poseApi=new Function(...Object.keys(env),ts.transpile(code,{target:ts.ScriptTarget.ES2020})+
    ";return {workshopMotionSpec,workshopPose,workshopPieces,kitchenGroup,workshopEffects,workshopFeed,workshopTint,sauceLayer}")(...Object.values(env));
  const stampsAt=(i,id,t,d=12)=>{
    const pose=poseApi.workshopPose(i,id,t,d,poseApi.workshopMotionSpec(i));
    const ids=[];
    poseApi.workshopEffects({sprite:key=>ids.push(key),vapor:(pts,a,rgb)=>ids.push(rgb?"splash":"steam")},i,id,t,d,pose,false);
    return ids;
  };
  assert.equal(stampsAt(0,"flour",2).length,18);
  assert.deepEqual(stampsAt(0,"flour",12),[]);
  for(const [m,color] of [["wheat",0xffce50],["corn",0xff9720],["oatmeal",0xeaba80]]){
    const grain=t=>{
      const trace=[];
      poseApi.workshopEffects({vapor:(pts,a,rgb)=>trace.push([pts,a,rgb]),sprite:()=>assert.fail()},0,"flour",t,12,0,false,m);
      return trace;
    };
    assert.deepEqual(grain(0),grain(2));
    assert.equal(grain(.25).filter(g=>g[2]===color).length,12);
  }
  assert.deepEqual(["wheat","corn","oatmeal"].map(m=>poseApi.workshopTint(0,"",m)),[0xffce50,0xff9720,0xeaba80]);
  const splash=stampsAt(2,"butter",.5);
  assert(splash.length>1 && splash.every(id=>id==="splash"));
  assert.equal(stampsAt(2,"cheese",10).length,4);
  assert.deepEqual(stampsAt(4,"friedEgg",0),[9,23]);
  assert(!stampsAt(1,"bread",8.5).includes("steam"));
  assert(stampsAt(1,"bread",10).includes("steam"));
  assert.deepEqual(stampsAt(3,"cookie",7),[]);
  assert.deepEqual(stampsAt(4,"friedEgg",3).slice(0,4),[9,8,"egg",22]);
  const kitchen=poseApi.workshopMotionSpec(4);
  for(let k=0;k<8;k++)assert.equal(poseApi.workshopPose(4,"carrotPuree",k/12,12,kitchen),7-k);
  for(let k=8;k<20;k++){
    assert.equal(poseApi.workshopPose(4,"carrotPuree",k/12,12,kitchen),0);
    assert(stampsAt(4,"carrotPuree",k/12).includes("ingredient"));
  }
  for(let k=0;k<8;k++)assert.equal(poseApi.workshopPose(4,"carrotPuree",(20+k)/12,12,kitchen),k);
  for(let k=0;k<=180;k++) assert(!stampsAt(5,"sugar",k/12,15).includes("food"));
  assert(stampsAt(5,"jam",3).includes(11));
  assert(stampsAt(5,"jam",11).includes(11));
  for(let k=0;k<=144;k++){
    const ids=stampsAt(5,"jam",k/12);
    assert(!ids.includes(5)&&!ids.includes(20));
    assert(!ids.includes(0));
  }
  for(const i of [0,6])assert.equal(poseApi.workshopFeed(i,.4),undefined);
  for(let n=0;n<32;n++){
    const parts=new Map();
    poseApi.workshopPieces(6,n,false,false,(id,x,y,w,h)=>parts.set(id,{x,y,w,h}));
    const jet=parts.get(23);
    assert.equal(!!jet,n>=10 && n<=23);
    if(n<10 || n>22)continue;
    const trough=[15,17,19,21].map(id=>parts.get(id)).find(Boolean);
    assert(trough && trough.y+trough.h-jet.y>=3,"unjoined juice at "+n);
    assert.equal(jet.x+jet.w/2,151);
    if(n>=13)assert(jet.y+jet.h>=parts.get(26).y,"stream ends above juice at "+n);
  }
  let frames=0;
  for(const shop of cfg.WORKSHOPS)for(const r of shop.recipes){
    const spec=poseApi.workshopMotionSpec(shop.index);
    const point=(x,y)=>assert(x>0 && x<752 && y>220 && y<922,r.id+" "+[x,y]);
    const brush={
      sprite(id,x,y,w,h,a=1){
        point(x,y);assert(w>0&&h>0&&a>=0&&a<=1);
        assert(typeof id==="number"?id>=0&&id<24:["food","ingredient","egg","garnish"].includes(id));
      },
      vapor(points,opacity){
        assert(opacity>=0&&opacity<=1);
        for(let j=0;j<points.length;j+=2)point(points[j],points[j+1]);
      }
    };
    let fills=0,previous=-1,dry=new Set();
    for(let k=0;k<r.craftTime*spec.fps;k++){
      const time=k/spec.fps;
      const pose=poseApi.workshopPose(shop.index,r.product.itemId,time,r.craftTime,spec);
      assert(Number.isInteger(pose)&&pose>=0&&pose<spec.count+(shop.index===4?1:shop.index===6?4:0));
      if(shop.index){
        const ids=[];
        const open=shop.index===4 && poseApi.kitchenGroup(r.product.itemId)!=="炖煮";
        poseApi.workshopPieces(shop.index,pose,r.product.count>1,open,(id,x,y,w,h,alpha=1,angle=0,tint=false)=>{
          assert(layout["motion_"+shop.index][id],r.id);
          assert([x,y,w,h,alpha,angle].every(Number.isFinite) && w>0 && h>0 && alpha>=0 && alpha<=1);
          if(tint)assert.equal(ids.at(-1),id-1);
          ids.push(id);
        });
        if(shop.index===3 && pose>=16 && pose<40)assert.equal(ids.filter(id=>id===5).length,Math.min(2,r.product.count));
        if(open)assert(!ids.includes(4));
        if(shop.index===6 && pose>=33)assert(!ids.some(id=>id>=9 && id!==25));
      }
      if(shop.index===6){
        if(time<r.craftTime-spec.count/spec.fps){
          assert([0,2,33,34,35].includes(pose));dry.add(pose);
        }
        if(pose===12 && previous===11)fills++;
        previous=pose;
      }
      const input=poseApi.workshopFeed(shop.index,time);
      if(input){point(input.x,input.y);assert(time<.8)}
      for(const busy of [false,true])poseApi.workshopEffects(brush,shop.index,r.product.itemId,time,r.craftTime,pose,busy);
      frames++;
    }
    if(shop.index===6){assert.equal(fills,1);assert.equal(dry.size,5);}
  }
  console.log("PASS",frames,"recipe frame indices and effect bounds, occupied and clear shelf");
  const faded=[],removed=[],moves=new Map(),pending=new Map();
  let deferMaterials=false;
  let ripple;
  const transitions=new Map(),queueFrames=[];
  let level=1,stock=100,capacity=1,orders=[],selected,sped,received;
  const scope={...env,Vec2:class{constructor(x,y){this.x=x;this.y=y}},WORKSHOPS:cfg.WORKSHOPS,getRecipe:cfg.getRecipe,Mask:class{},ScrollView:{EventType:{SCROLLING:"scroll",SCROLL_ENDED:"end"}},
    GameManager:{getInstance:()=>({gold:5000,playerLevel:99,pastureUnlocked:true})},
    CraftSystem:{QUEUE_LIMIT:3,getInstance:()=>({ownsWorkshop:()=>true,jobs:()=>orders,workshopLevel:()=>level,queueLimit:()=>level>=3?4:3,upgradeQuote:()=>({level,gold:80,count:1,itemId:"flour",required:2,benefit:"5%"}),upgradeWorkshop:(_,n)=>n===level&&++level,durationFor:(_,n)=>level>1?n*.95:n,getMaxCraftTables:()=>capacity,collectReady:id=>{received=id;return [{itemId:"flour",count:1}]}})},
    InventorySystem:{getInstance:()=>({getItemCount:()=>stock})},
    startCraft:(_,id)=>selected=id,speedDialog:(_,job)=>sped=job.craftId,
    tween:target=>({...clock(),moves:[],
      call(fn){
        if(deferMaterials && (target?.node||target)?.parent?.name==="Ingredients")pending.set(this,fn);
        else if(target)fn();else nextFrame=fn;
        return this;
      },
      stop(){pending.delete(this)},
      update(seconds,fn){
        if(!target){assert.equal(seconds,1.6);ripple=t=>fn(undefined,t);return this;}
        if(target.name==="InProduction"){
          for(const t of [0,.2,.4,.62,.8,1]){
            fn(target,t);
            const [a,b,c]=["QueueArrow","QueueToken1","QueueToken2"].map(k=>target.getChildByName(k));
            queueFrames.push([a.position.x,b.position.x,a.label.opacity,b.label.opacity,c.label.opacity]);
          }
          return this;
        }
        const sample=t=>{
          fn(target,t);
          const owned=target.parent.getChildByName("Owned");
          return {size:target.scale.x,x:owned.position.x,y:owned.position.y,font:owned.scale.x};
        };
        transitions.set(target,[sample(0),sample(.5),sample(1)]);
        return this;
      },
      to(seconds,props,opts){
        if(seconds===.18 && props.opacity===255)faded.push(target.node.name);
        if(seconds===.12 && props.opacity===0)removed.push(target.node.name);
        if(target?.parent?.name==="Ingredients" && props.position){
          if(!moves.has(target))moves.set(target,[]);
          moves.get(target).push(props.position.x);
          target.setPosition(props.position.x,props.position.y);
        }
        this.moves.push({seconds,props,opts});return this},
      repeatForever(sequence){if(target){target.motion=sequence.moves;target.arrival=this.moves;}return this}
    })};
  const draw=new Function(...Object.keys(scope),ts.transpile(code,{target:ts.ScriptTarget.ES2020})+
    ";return drawWorkshopRoom")(...Object.values(scope));
  for(const shop of cfg.WORKSHOPS){
    const host=new Node("Body"), local={...ui,selectedCraftRecipeId:shop.recipes[0].id};
    const tick=draw(local,host,shop);
    tick();
    const room=host.getChildByName("WorkshopRoom");
    const strip=room.getChildByName("RecipeStrip").children[0];
    const action=room.getChildByName("CraftActionButton");
    assert.equal(strip.children.length,shop.recipes.length);
    assert.equal(strip.position.x+strip.children[0].position.x,-101.25);
    const visible=strip.children.filter(cell=>Math.abs(strip.position.x+cell.position.x)<135+30);
    assert.equal(visible.length,Math.min(shop.recipes.length,4));
    for(const cell of visible)assert(Math.abs(strip.position.x+cell.position.x)+30<=135);
    assert(!room.getChildByName("RecipeDivider") && !room.getChildByName("Recipes"));
    assert(!strip.children[0].getChildByName("Card").active);
    assert(room.getChildByName("RecipePanel"));
    assert.equal(strip.size[0]>270,shop.recipes.length>4);
    assert(!room.getChildByName("KitchenFilter"));
    if(shop.index===4)assert.equal(strip.children.length,16);
    const last=shop.recipes[shop.recipes.length-1];
    strip.children[strip.children.length-1].emit("tap");
    assert(!room.getChildByName("WorkshopPopup"));
    assert.equal(local.selectedCraftRecipeId,last.id);
    assert(strip.children[0].getChildByName("Card").active);
    assert(!strip.children[strip.children.length-1].getChildByName("Card").active);
    if(shop.recipes.length>4)assert.equal(strip.parent.offset,strip.size[0]-270);
    assert.equal(room.getChildByName("Ingredients").children.length,last.materials.length);
    const costs=room.getChildByName("RecipeCosts");
    const supplies=room.getChildByName("Ingredients");
    assert.equal(costs.getChildByName("wellHudClock").getChildByName("label").label.string,last.craftTime+"秒");
    assert.equal(costs.getChildByName("gold").getChildByName("label").label.string,String(last.cost));
    assert.equal(costs.getChildByName("wellHudClock").position.y,10);
    assert.equal(costs.getChildByName("gold").position.y,-10);
    assert.deepEqual(action.position,room.getChildByName("ActionSocket").position);
    stock=0;tick();assert.equal(action.children[0].text,"获取材料");
    assert(!room.getChildByName("CraftTableUpgradeButton"));
    let dialog;
    local.showDialog=(name,detail,buttons)=>dialog={name,detail,buttons};
    action.emit("tap");
    assert.equal(dialog.name,last.materials[0].itemId);
    for(const m of last.materials){
      room.getChildByName("Ingredients").getChildByName(m.itemId).emit("tap");
      assert(!room.getChildByName("Ingredients").getChildByName(m.itemId).getChildByName("MaterialSkin"));
      assert.equal(dialog.name,m.itemId);
      assert.equal(dialog.buttons.length,2);
      assert.deepEqual(dialog.detail.summary.map(s=>s.text),["库存 0","所需 "+m.count,"还缺 "+m.count]);
      assert(dialog.detail.detail.startsWith("来源："));
    }
    stock=100;tick();action.emit("tap");assert.equal(selected,last.id);
    orders=[{recipeId:shop.index===4?"R040":last.id,craftId:shop.index,progress:50,craftDuration:10}];
    tick();assert.equal(action.children[0].text,"加入队列");
    if(shop.index===3){
      const motion=room.getChildByName("WorkshopMotion");
      for (const [pct,lo,hi] of [[12,0,15],[40,16,16],[60,32,39],[81,40,47],[95,48,55],[99,48,55]]) {
        orders[0].progress=pct;tick();
        const pose=motion.testPose;
        assert(pose>=lo&&pose<=hi);
        assert.equal(!!room.getChildByName("OvenTray")?.active,pct>=81);
      }
    }
    if(shop.index===4){

      for(const [progress,min,max] of [[0,7,7],[30,8,15],[40,16,16],[55,16,31],[80,32,32],[98,32,47]]){
        orders[0].progress=progress;tick();
        const pose=room.getChildByName("WorkshopMotion").testPose;
        assert(pose>=min&&pose<=max);
      }
    }
    if(shop.index===4){
      orders[0]={...orders[0],recipeId:last.id,craftId:104,progress:50};
      tick();assert(!room.getChildByName("WorkshopMotion").children.some(n=>n.active && n.sprite==="workshopMotion4_4"));
      const fx=room.getChildByName("ProcessEffects");
      const before=fx.children.filter(c=>c.active);
      assert(before.some(c=>c.sprite==="processPart8"));
      orders[0].progress=53;tick();
      assert.deepEqual(fx.children.filter(c=>c.active).map(c=>before.indexOf(c)),before.map((_,i)=>i));
      assert.equal(room.getChildByName("ProcessEffects"),fx);
      assert.equal(room.getChildByName("RecipeStrip").children[0],strip);
      assert.equal(room.getChildByName("CraftActionButton"),action);
    }
    if(shop.index===1){
      for(const [progress,lo,hi] of [[0,0,0],[18,14,14],[20,16,23],[69,16,23],[70,24,24],[80,32,39],[99,32,39]]){
        orders[0].progress=progress;tick();
        const frame=room.getChildByName("WorkshopMotion").testPose;
        assert(frame>=lo && frame<=hi);
      }
    }
    const progress=room.getChildByName("CraftProgressBg");
    progress.getChildByName("Speed").emit("tap");assert.equal(sped,orders[0].craftId);
    const active=progress.getChildByName("InProduction");
    const a=active.getChildByName("QueueArrow"),one=active.getChildByName("QueueToken1"),two=active.getChildByName("QueueToken2");
    assert.equal(one.getChildByName("QueueBadge").sprite,"workshopQueue1");
    assert.equal(two.getChildByName("QueueBadge").sprite,"workshopQueue2");
    const text=active.getChildByName("ProductionText");
    assert(!a.active && !one.active && !two.active);
    const glyphs=[...text.children];
    assert.equal(glyphs[glyphs.length-1].label.string,"秒");
    const xs=glyphs.map(g=>g.position.x);
    for(let i=0;i<=40;i++){
      ripple(i/40);
      assert.deepEqual(glyphs.map(g=>g.position.x),xs);
      assert(glyphs.every(g=>Math.abs(g.position.y)<=2.4));
    }
    assert.notEqual(glyphs[0].position.y,glyphs[1].position.y);
    assert.deepEqual(active.size,[268,38]);
    const originalProgress=orders[0].progress;
    const displayed=()=>text.children.filter(n=>n.active).map(n=>n.label.string).join("");
    orders[0].progress=0;tick();assert(displayed().endsWith("10秒"));
    ripple(.25);
    orders[0].progress=10;tick();assert(displayed().endsWith("9秒"));
    assert.equal(text.children[0].position.y,2.4);
    orders[0].progress=originalProgress;tick();
    assert(!progress.getChildByName("Waiting0"));
    queueFrames.length=0;
    orders.push({recipeId:last.id,craftId:100,progress:0,craftDuration:10});
    tick();tick();
    glyphs.forEach((g,i)=>assert.equal(text.children[i],g));
    assert.equal(queueFrames.length,6);
    assert.deepEqual(queueFrames[1],[61,61,255,0,0]);
    assert(queueFrames[2][0]<61 && queueFrames[2][0]>44);
    assert.deepEqual(queueFrames[3],[44,61,255,0,0]);
    assert(queueFrames[4][3]>0 && queueFrames[4][3]<255);
    assert(a.active && one.active && !two.active);
    queueFrames.length=0;
    orders.push({recipeId:last.id,craftId:101,progress:0,craftDuration:10});
    tick();assert.equal(action.children[0].text,"队列已满");
    assert(queueFrames[2][0]<44 && queueFrames[2][0]>22);
    assert(Math.abs(queueFrames[2][1]-queueFrames[2][0]-17)<.001);
    assert.equal(queueFrames[2][4],0);
    assert.deepEqual(queueFrames[5],[22,39,255,255,255]);
    let hint;
    local.toast=msg=>hint=msg;
    two.emit("tap");
    const details=room.getChildByName("WorkshopPopup").getChildByName("Sheet");
    const lines=()=>details.children.map(n=>n.label?.string).join(" ");
    assert(lines().includes(last.product.itemId));
    const delay=10+Math.ceil((100-orders[0].progress)/10);
    assert(lines().includes(delay+" 秒后开始"));
    assert(lines().includes((delay+10)+" 秒后完成"));

    orders[0].progress=100;tick();assert(progress.active);
    const landed=room.getChildByName("OutputShelf").getChildByName("Output").children[1];
    assert.deepEqual(landed.arrival.map(step=>step.seconds),[.18,.12]);
    assert(landed.arrival[0].props.position.y<landed.arrival[1].props.position.y);
    tick();
    assert.equal(room.getChildByName("OutputShelf").getChildByName("Output").children[1],landed);
    assert(one.active && !two.active);
    if(shop.index===3){
      assert(!room.getChildByName("OvenTray"));
      assert(room.getChildByName("OutputShelf").getChildByName("Output").active);
    }
    assert.equal(action.children[0].text,"领取");
    if(shop.index===4)assert(room.getChildByName("WorkshopMotion").children.some(n=>n.active && n.sprite.startsWith("workshopMotion4_")));
    orders[1].progress=100;tick();
    assert(!a.active && !one.active && !two.active);
    assert.equal(action.children[0].text,"全部领取");
    assert(lines().includes("正在生产"));
    details.getChildByName("Dismiss").emit("tap");
    const flightCount=flights.length;
    room.getChildByName("OutputShelf").emit("tap");
    const shelfSheet=room.getChildByName("WorkshopPopup").getChildByName("Sheet");
    assert(shelfSheet.getChildByName("CollectAll"));
    assert.equal(flights.length,flightCount);
    const keep=shelfSheet.getChildByName("Collect100");
    orders[2].progress=100;tick();
    assert(shelfSheet.getChildByName("Collect101"));
    assert.equal(shelfSheet.getChildByName("Collect100"),keep);
    keep.emit("tap");
    assert.equal(flights.length,flightCount+1);
    orders.length=1;
    orders[0].progress=100;tick();assert.equal(action.children[0].text,"领取");
    action.emit("tap");assert.equal(received,shop.index);
    const shelf=room.getChildByName("OutputShelf"),output=shelf.getChildByName("Output");
    const contactY=679.5-(shelf.position.y+output.position.y)*1359/602;
    assert(contactY>=[789,776,777,776,789,789,789][shop.index]);
    assert(contactY<=[799,788,788,788,799,799,799][shop.index]);
    for(const recipe of shop.recipes){
      orders=[{craftId:1000+Number(recipe.id.slice(1)),recipeId:recipe.id,progress:100}];
      tick();
      assert(output.active && output.getChildByName("TableContact"));
      assert(!room.getChildByName("CraftProgressBg").active);
      assert(output.getChildByName("ReadyTag"));
      const stacked=recipe.product.count>1;
      assert.equal(output.children[stacked?3:2].name,"ServingRim");
      assert.equal(output.children.length,stacked?5:4);
      const icon=output.children[1];
      assert(icon.position.y>=9 && icon.position.y<=24);
      const travel=node=>{
        const [out,back]=node.motion;
        assert.equal(out.seconds+back.seconds,1.6);
        assert.equal(out.opts.easing,"sineInOut");
        assert.equal(back.props.position.y,node.position.y);
        return Math.round((out.props.position.y-node.position.y)*1000)/1000;
      };
      assert.equal(travel(icon),stacked?-5:5);
      tick();assert.equal(icon,output.children[1]);
      orders.push({...orders[0],craftId:99999});
      tick();assert.equal(output.children.length,5);
      assert.equal(output.children[1],icon);
      assert(output.children[1].position.x<0 && output.children[2].position.x>0);
      assert.equal(travel(output.children[1]),-5);
      assert.equal(travel(output.children[2]),5);
      orders.pop();tick();assert.equal(output.children.length,stacked?5:4);
    }
    orders=[];capacity=1;tick();assert(!room.getChildByName("CraftProgressBg").active);
    const title=room.getChildByName("WorkshopTitle");
    const upgrade=title.getChildByName("FacilityFlower"),original=[...strip.children],choice=local.selectedCraftRecipeId;
    assert(title.position.y+upgrade.position.y-upgrade.size[1]/2 > 181+15);
    assert.equal(upgrade.getChildByName("Petals").sprite,"facilityLevel1");
    const offset=strip.position.x;
    const petals=upgrade.getChildByName("Petals");
    const savedStock=stock;
    stock=0;hintBus.callbacks.get("inventoryChanged")();
    assert(!petals.bouncing);
    room.isValid=true;
    upgrade.emit("tap");
    const sheet=room.getChildByName("WorkshopPopup").getChildByName("Sheet");
    assert.equal(sheet.getChildByName("UpgradePaper").sprite,"inventorySellDialogBg");
    assert.equal(sheet.getChildByName("UpgradeArrow").sprite,"upgradeArrow");
    assert.deepEqual([0,1,2,3,4].map(i=>sheet.getChildByName("UpgradeStar"+i).sprite),
      ["upgradeStarEarned","upgradeStarNext","upgradeStarEmpty","upgradeStarEmpty","upgradeStarEmpty"]);
    assert(sheet.getChildByName("Requirements") && sheet.getChildByName("Benefit"));
    const query=sheet.getChildByName("ConfirmUpgrade");
    const notices=[];
    local.toast=text=>notices.push(text);
    query.emit("tap");assert.equal(level,1);assert.equal(notices.length,1);
    stock=savedStock;hintBus.callbacks.get("inventoryChanged")();
    assert(petals.bouncing);
    query.emit("tap");assert.equal(level,1);
    assert(!room.getChildByName("WorkshopPopup"));
    for(const expected of [2,3]){
      upgrade.emit("tap");
      const button=room.getChildByName("WorkshopPopup").getChildByName("Sheet").getChildByName("ConfirmUpgrade");
      button.emit("tap");button.emit("tap");
      assert.equal(upgrade.getChildByName("Petals").sprite,"facilityLevel"+expected);
      assert.equal(level,expected);
      assert.equal(local.selectedCraftRecipeId,choice);
      assert.equal(strip.position.x,offset);
      original.forEach((n,i)=>assert.equal(n,strip.children[i]));
    }
    orders=Array.from({length:4},(_,j)=>({recipeId:last.id,craftId:200+j,progress:0,craftDuration:10}));
    tick();
    assert(active.getChildByName("QueueToken3").active);
    assert.equal(action.children[0].text,"队列已满");
    orders.forEach(j=>j.progress=100);tick();
    shelf.emit("tap");
    const full=room.getChildByName("WorkshopPopup").getChildByName("Sheet");
    assert(full.getChildByName("Collect203"));
    assert(full.getChildByName("CollectAll").position.y<full.getChildByName("Collect203").position.y-34);
    full.getChildByName("Dismiss").emit("tap");
    level=1;orders=[];tick();
    assert(!output.active && !output.children.length);
    for(const from of strip.children)for(const [index,to] of strip.children.entries()){
      from.emit("tap");
      const before=new Map(supplies.children.map(node=>[node.name,{
        node,art:node.getChildByName("MaterialArt"),x:node.position.x
      }]));
      faded.length=removed.length=0;moves.clear();transitions.clear();
      to.emit("tap");tick();
      const materials=shop.recipes[index].materials;
      assert.deepEqual(faded,materials.map(m=>m.itemId).filter(id=>!before.has(id)));
      const kept=[...before.keys()].filter(id=>materials.some(m=>m.itemId===id))
        .sort((a,b)=>before.get(a).x-before.get(b).x);
      assert.deepEqual(removed,[...before.keys()].filter(id=>!kept.includes(id)));
      const positions=n=>n===1?[0]:n===2?[-23,23]:[-39,0,39];
      const ends=materials.length===1?[-39]:positions(materials.length);
      assert.deepEqual(supplies.children.map(n=>n.position.x).sort((a,b)=>a-b),ends);
      faded.forEach((id,i)=>assert.equal(supplies.getChildByName(id).position.x,ends[kept.length+i]));
      assert.equal(new Set(supplies.children.map(n=>n.position.x)).size,materials.length);
      for(const m of materials){
        const slot=supplies.getChildByName(m.itemId),prev=before.get(m.itemId);
        if(prev){
          assert.equal(slot,prev.node);
          assert.equal(slot.getChildByName("MaterialArt"),prev.art);
          if(before.size===1 && materials.length>1){
            const [start,mid,end]=transitions.get(prev.art);
            assert.equal(start.size,1.23);
            assert.equal(end.size,1);
            for(const key of ["size","x","y","font"])assert(start[key]>mid[key] && mid[key]>end[key]);
          }
          const i=kept.indexOf(m.itemId);
          if(removed.length||faded.length)assert.deepEqual(moves.get(slot),[positions(kept.length)[i],ends[i]]);
          else assert.equal(slot.position.x,prev.x);
        }
        assert.equal(slot.getChildByName("MaterialName").active,materials.length===1);
        if(materials.length===1)assert.equal(slot.position.x,-39,m.itemId);
        const owned=slot.getChildByName("Owned"),required=slot.getChildByName("Required");
        assert.equal(owned.position.y,materials.length===1?0:-14);
        assert.equal(required.position.y,owned.position.y);
        if(materials.length===1)assert.equal(slot.getChildByName("MaterialArt").position.y,0);
        assert(owned.label.fontSize>required.label.fontSize);
        assert.equal(owned.label.string,String(stock));
        assert.equal(required.label.string,"/"+m.count);
      }
    }
    // Switch back while the old icons are still fading out.
    strip.children[0].emit("tap");
    const first=shop.recipes[0].materials;
    const initial=first.map(m=>supplies.getChildByName(m.itemId));
    deferMaterials=true;
    strip.children[strip.children.length-1].emit("tap");
    strip.children[0].emit("tap");
    deferMaterials=false;
    for(const finish of pending.values())finish();
    pending.clear();
    tick();
    assert.equal(supplies.children.length,first.length);
    first.forEach((m,i)=>assert.equal(supplies.getChildByName(m.itemId),initial[i]));
  }
  // Cross-room sourcing restores the original card and its exact position.
  let page,dialog;
  const screen={...ui,workshopPage:"room",workshopIndex:4,selectedCraftRecipeId:"R040",
    panels:{craft:Object.assign(new Node("craft"),{scale:{x:1,y:1}})},
    showDialog:(_,detail,buttons)=>dialog={detail,buttons},
    renderCraftPanel(){
      const body=new Node("Body");
      const refresh=draw(this,body,cfg.WORKSHOPS[this.workshopIndex]);
      page=body.getChildByName("WorkshopRoom");
      refresh();
    }};
  screen.renderCraftPanel();
  const recipes=page.getChildByName("RecipeStrip");
  recipes.children[0].setPosition(57,0);recipes.emit("scroll");
  const origin={...screen.workshopLocation};
  for(const id of ["cheese","butter"]){
    page.getChildByName("Ingredients").getChildByName(id).emit("tap");
    dialog.buttons[1].cb();
    assert.equal(screen.workshopIndex,2);
    assert.equal(cfg.getRecipe(screen.selectedCraftRecipeId).product.itemId,id);
  }
  page.getChildByName("PreviousRecipe").emit("tap");
  assert.equal(cfg.getRecipe(screen.selectedCraftRecipeId).product.itemId,"cheese");
  page.getChildByName("PreviousRecipe").emit("tap");
  assert.deepEqual(screen.workshopLocation,origin);
  assert.equal(page.getChildByName("RecipeStrip").children[0].position.x,57);
  assert.equal(screen.selectedCraftRecipeId,"R040");
  assert.equal(page.getChildByName("PreviousRecipe"),undefined);
  console.log("PASS kitchen -> cheese -> butter -> cheese -> kitchen: offset and selected recipe");
  console.log("PASS 7 workshop footers: select, shortages, start, speed, spare capacity and collect");
}
console.log("PASS 6 directions, locked routes and shop, progress, no filters, seasonal pads, double claim, room entry/status/return,",original.length,"stable map nodes");

// Drive the actual shop grid without changing the local player's save.
const marketCode = extract("panels/MainUIShopPanel", "export function getMarketplaceItems", "export function renderShopPanelScrollable")
  + extract(craft, "export function confirmWorkshopPurchase", "export function drawWorkshopHub");
const scope = {...env, isSeasonAllowed:seasons=>seasons.includes("winter"),SEASONS:["winter","summer"], goldPriceColor:()=>new env.Color(), Mask:class{}, ScrollView:{EventType:{}}, ItemCategory:{BUILDING:1},
  ITEM_DB:{coop:{category:1,id:"coop",unlockLevel:1}}, attachPanelScrollState:nil};
const market=new Function(...Object.keys(scope),ts.transpile(marketCode,{target:ts.ScriptTarget.ES2020})+
  ";return {getMarketplaceItems,drawMarketplaceGrid}")(...Object.values(scope));
const goods=market.getMarketplaceItems("buildings");
assert.equal(goods.length,8);
assert.equal(market.getMarketplaceItems("tools").length,0);
Node.prototype.isValid=true;
ui.shopScrollOffset=70;
ui.getSeedBuyPrice=()=>10;
const store=new Node("Shop");
market.drawMarketplaceGrid(ui,store,gm,goods);
const list=store.children[0].children[0], cards=[...list.children], previews=cards.map(c=>c.children[0]);
const target=list.getChildByName("MarketplaceItem_workshop2");
const purchase=target.getChildByName("MarketplaceBuy");
let count=0;
jobsApi.buyWorkshop=i=>{count++;owned.add(i);return true;};
buttons=null;
purchase.emit("tap");
buttons[1].cb();buttons[1].cb();
assert.equal(count,1);
assert.equal(ui.shopScrollOffset,70);
assert.equal(pads[2].sprite,"workshopPadWinter");
assert(buildings[2].active);
assert(!target.getChildByName("MarketplaceBuy").events.tap);
cards.forEach((c,i)=>{
  assert.equal(list.children[i],c);
  if(c!==target) assert.equal(c.children[0],previews[i]);
});
console.log("PASS workshop shop: one purchase, map update, scroll, stable cards and sibling previews");

{
const seedShop = new Node("Seeds");
const seeds=Array.from({length:9},(_,i)=>({id:"seed"+i,isCrop:true,unlockLevel:1,seasons:[i<4?"winter":"summer"]}));
market.drawMarketplaceGrid({...ui,shopCategory:"seeds",shopScrollOffset:0,
  makeLabel:(text,size,color,bold,x,y)=>{const n=ui.makeLabel(text);n.setPosition(x,y);return n;}},seedShop,gm,seeds);
const grid=seedShop.children[0].children[0];
const getSeed=i=>grid.getChildByName("MarketplaceItem_seed"+i);
assert(grid.getChildByName("InSeason").position.y>getSeed(0).position.y);
assert(getSeed(3).position.y>grid.getChildByName("OffSeason").position.y);
assert(grid.getChildByName("OffSeason").position.y>getSeed(4).position.y);
assert.equal(getSeed(0).position.x,getSeed(4).position.x);
assert(getSeed(3).position.y-getSeed(4).position.y>=166);
console.log("PASS season divider, partial seed row and fresh column");
}
