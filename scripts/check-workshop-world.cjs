/** Run from project root with node scripts/check-workshop-world.cjs [typescript module path]. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require(process.argv[2] || "typescript");
const root = "Web/assets/scripts/ui/mainui/";
function extract(file, start, end) {
  const source = fs.readFileSync(root + file + ".ts", "utf8");
  const from = source.indexOf(start), to = source.indexOf(end, from);
  assert(from >= 0 && to > from, start);
  return source.slice(from,to).replace(/export function /g,"function ");
}
const scene = "core/MainUIScene", craft = "panels/MainUICraftPanel";
const code = extract("farm/MainUILandView","export function getPasturePosition","export function handlePastureClick") +
  extract(scene,"export function layoutLandArea","function createPastureCollectAllButton") +
  extract(scene,"type World =", "function createCloudCurtainHalf") +
  extract(scene,"function layoutSideEntries", "function raiseFeaturePanels") +
  extract(craft,"function goWorkshop","function workshopBody") +
  extract(craft,"export function confirmWorkshopPurchase","const craftViews");
const nil = () => {};
class Node {
  static EventType = {TOUCH_END:"tap"};
  constructor(name) { Object.assign(this,{name,active:true,children:[],events:{},position:{x:0,y:0}}); }
  addChild(n) { this.children.push(n); n.parent=this; }
  removeFromParent(){ this.parent.children=this.parent.children.filter(n=>n!==this); }
  destroy(){this.active=false;}
  getChildByName(name){return this.children.find(n=>n.name===name);}
  addComponent(){return this.label={node:this,setContentSize:nil};}
  getComponent(){return this.label || this.addComponent();}
  setPosition(x,y){this.position={x,y};}
  setScale(x,y){this.scale={x,y};}
  on(k,f){this.events[k]=f;}
  emit(k,...args){this.events[k]?.(...args);}
}
const gm={playerLevel:1,pastureUnlocked:false,resumeCoopGuide:nil};
let jobs=[],claims=0;
const owned=new Set([0]);
const jobsApi={ownsWorkshop:i=>owned.has(i),buyWorkshop(i){owned.add(i);return true;},getMaxCraftTables:()=>1,jobs:i=>i===0?jobs:[],collect(){claims++;jobs=[];return true;}};
const chain={to(){return this;},delay(){return this;},call(fn){fn();return this;},start:nil};
const env={createFarmBuildingRoomTitle:()=>new Node("title"),attachSceneCloseArt:nil,FARM_BUILDING_DIALOG_CLOSE:{x:130,y:250},InventorySystem:{getInstance:()=>({getItemCount:()=>3})},Node,Button:class{},UITransform:class{},Color:class{},Label:{Overflow:{}},LabelOutline:class{},
  UIOpacity:class{},Vec3:class{constructor(x,y){this.x=x;this.y=y}},Design:{WIDTH:360},view:{getVisibleSize:()=>({width:360,height:640})},
  GameManager:{getInstance:()=>gm},CraftSystem:{getInstance:()=>jobsApi},tween:()=>chain,
  WORKSHOPS:Array.from({length:7},(_,index)=>({index,price:100,name:String(index),level:index+1,recipes:[{id:index,requiredLevel:1,product:{itemId:"flour",count:1},cost:20,craftTime:10,materials:[{itemId:"wheat",count:3}]}]})),
  child:(n,k)=>{const c=new Node(k);n.addChild(c);return c;},createCloudCurtainHalf:k=>new Node(k),
  clearBottomNavState:nil,syncSeasonPresentation:nil,fillRoundRect:nil,strokeRoundRect:nil,
  setTextButtonVisual:nil,bindCatalogPressFeedback:nil,setTextButtonLabel:(n,t)=>n.text=t,
  getRecipe:()=>({product:{itemId:"flour"}}),setImageProgress:nil};
const api=new Function(...Object.keys(env),ts.transpile(code,{target:ts.ScriptTarget.ES2020})+
  ';return {layoutLandArea,getPasturePosition,drawWorkshopRoom,createWorldSwitchButton,layoutSideEntries,switchWorld}')(...Object.values(env));
const ui={getLandGridSize:()=>({width:240,height:412}),getPasturePosition:i=>api.getPasturePosition(ui,i),node:new Node("root"),activeWorld:"farm",panels:{craft:{}},makeLabel:()=>new Node("label"),
  closeSeedBubble:nil,closeBuildingBubble:nil,refreshTopBar:nil,refreshLand:nil,refreshPasture:nil,
  itemName:id=>id,closePanelWithAnimation:p=>p.active=false,renderCraftPanel:nil,applyUiIcon:(k,n)=>n.sprite=k,createItemIcon:()=>new Node("item"),toast:nil};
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
function travel(left,next){
  const sign=[ui.worldSwitchButton,ui.secondWorldButton].find(n=>(n.position.x<0)===left);
  const arrow=sign.getChildByName("Arrow"), board=arrow.getChildByName("Board");
  const target=next===ui.activeWorld?"pasture":next;
  assert.equal(board.sprite,{farm:"entryFarmArrow",pasture:"entryPastureArrow",workshop:"entryWorkshopArrow"}[target]);
  assert.equal(arrow.children.length,1);
  assert.equal(board.scale.x,left?-1:1);
  sign.emit("tap");
  assert.equal(sign.getChildByName("Arrow"),arrow);
  assert.equal(arrow.getChildByName("Board"),board);
  assert.equal(ui.activeWorld,next);
}
travel(false,"farm");travel(true,"workshop");travel(true,"workshop");
const town=ui.workshopRoot, original=[...town.children];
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
  original.forEach((site,i)=>{
    assert.equal(site.getChildByName("Pad"),pads[i]);
    assert.equal(pads[i].sprite,(i?"workshopPlot":"workshopPad")+season);
    assert.equal(site.getChildByName("Building"),buildings[i]);
  });
}
const button=badge.getChildByName("Collect");assert(button.active);
button.emit("tap");button.emit("tap");assert.equal(claims,1);assert(!badge.active);
original.forEach((n,i)=>assert.equal(town.children[i],n));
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
const body=new Node("Body");
const refresh=api.drawWorkshopRoom(ui,body,env.WORKSHOPS[1]);
refresh();
const room=body.getChildByName("WorkshopRoom");
assert(room.children.some(n=>n.label?.string==="wheat 3/3"));
room.getChildByName("WorkshopBack").emit("tap");
assert.equal(ui.panels.craft.active,false);
assert.equal(ui.activeWorld,"workshop");
original.forEach((n,i)=>assert.equal(town.children[i],n));
console.log("PASS 6 directions, locked routes and shop, progress, no filters, seasonal pads, double claim, room entry/status/return,",original.length,"stable map nodes");

// Drive the actual shop grid without changing the local player's save.
const marketCode = extract("panels/MainUIShopPanel", "export function getMarketplaceItems", "export function renderShopPanelScrollable")
  + extract(craft, "export function confirmWorkshopPurchase", "export function drawWorkshopHub");
const scope = {...env, Mask:class{}, ScrollView:{EventType:{}}, ItemCategory:{BUILDING:1},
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
