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
const code = extract("panels/WorkshopPlayer","export function pastryPose","// Preview only.") + extract("farm/MainUILandView","export function getPasturePosition","export function handlePastureClick") +
  extract(scene,"export function layoutLandArea","function createPastureCollectAllButton") +
  extract(scene,"type World =", "function createCloudCurtainHalf") +
  extract(scene,"function layoutSideEntries", "function raiseFeaturePanels") +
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
    if(type?.EventType?.SCROLLING)return {scrollToOffset:pos=>this.offset=pos.x};
    if(type===env.Graphics) return {clear:nil,fill:nil,circle:nil,ellipse:nil,close:nil,quadraticCurveTo:nil,moveTo:nil,lineTo:nil,stroke:nil,rect:(...args)=>this.rect=args};
    return this.label={node:this,setContentSize:(w,h)=>this.size=[w,h]};
  }
  getComponent(type){if(type?.EventType?.SCROLLING)return {scrollToOffset:pos=>this.offset=pos.x};
    if(type===env.Graphics)return this.addComponent(type);return this.label || this.addComponent();}
  setPosition(x,y){this.position={x,y};}
  setScale(x,y){this.scale={x,y};}
  on(k,f){this.events[k]=f;}
  emit(k,...args){this.events[k]?.(...args);}
}
const gm={playerLevel:1,pastureUnlocked:false,resumeCoopGuide:nil};
let jobs=[],claims=0;
const owned=new Set([0]);
const jobsApi={ownsWorkshop:i=>owned.has(i),buyWorkshop(i){owned.add(i);return true;},getMaxCraftTables:()=>1,jobs:i=>i===0?jobs:[],collectReady(){claims++;jobs=[];return [{itemId:"flour",count:1}];}};
const chain={to(){return this;},delay(){return this;},call(fn){fn();return this;},start:nil};
const flights=[];const env={animateRewardsToInventory:(_,items)=>{flights.push(items);return true},GameValues:{MAX_CRAFT_TABLES:5},Graphics:class{},FARM_BUILDING_DIALOG_WIDTH:336,FARM_BUILDING_DIALOG_HEIGHT:602,
  FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE:40,FARM_BUILDING_DIALOG_X:0,FARM_BUILDING_DIALOG_Y:0,
  interiorSourceXToDialog:x=>(x-376)*336/752,interiorSourceYToDialog:y=>(679.5-y)*602/1359,
  createFarmBuildingRoomTitle:()=>new Node("title"),attachSceneCloseArt:nil,FARM_BUILDING_DIALOG_CLOSE:{x:130,y:250},InventorySystem:{getInstance:()=>({getItemCount:()=>3})},Node,Button:class{},UITransform:class{},Color:class{},Label:{Overflow:{}},LabelOutline:class{},
  UIOpacity:class{},Vec3:class{constructor(x,y){this.x=x;this.y=y}},Design:{WIDTH:360},view:{getVisibleSize:()=>({width:360,height:640})},
  GameManager:{getInstance:()=>gm},CraftSystem:{getInstance:()=>jobsApi},tween:()=>chain,
  WORKSHOPS:Array.from({length:7},(_,index)=>({index,price:100,name:String(index),level:index+1,recipes:[{id:index,requiredLevel:1,product:{itemId:"flour",count:1},cost:20,craftTime:10,materials:[{itemId:"wheat",count:3}]}]})),
  child:(n,k)=>{const c=new Node(k);n.addChild(c);return c;},createCloudCurtainHalf:k=>new Node(k),
  clearBottomNavState:nil,syncSeasonPresentation:nil,fillRoundRect:nil,strokeRoundRect:nil,
  setTextButtonVisual:nil,bindCatalogPressFeedback:nil,setTextButtonLabel:(n,t)=>n.text=t,
  getRecipe:()=>({product:{itemId:"flour"}}),setImageProgress:nil};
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
const town=ui.workshopRoot, original=town.children.filter(n=>n.name.startsWith("Workshop_"));
assert.equal(town.children.length,12);
const reserve=town.children.slice(7);
reserve.forEach((site,i)=>{
  assert.equal(site.name,"ReservedPlot_"+(7+i));
  assert.deepEqual(site.position,ui.getPasturePosition(7+i));
  assert(!site.events.tap);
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
room.emit("tap");assert(ui.panels.craft.active);
mask.emit("tap");assert(!ui.panels.craft.active);
ui.panels.craft.active=true;
assert.equal(room.getChildByName("Ingredients").getChildByName("wheat").getChildByName("label").label.string,"3/3");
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
const animationScope={...env,tween:clock};
const bindAnimation=new Function(...Object.keys(animationScope),ts.transpile(code,{target:ts.ScriptTarget.ES2020})+
  ";return bindWorkshopAnimation")(...Object.values(animationScope));
for(let i=0;i<7;i++){
  const holder=new Node("Room");
  const play=bindAnimation(ui,holder,i), sprite=holder.children[0];
  const split=[1,2,3,4,5,6].includes(i);
  play(false);assert.equal(sprite.active,split);play(true);
  const count=i===3?64:i===4?48:i===5?24:i===2?16:32, keys=new Set(), first=sprite.sprite;
  for(let j=0;j<count;j++){play(true);keys.add(sprite.sprite);nextFrame();}
  assert.equal(keys.size,count);assert.equal(sprite.sprite,i===1?"workshopMotion"+i+"_16":i===4?"workshopMotion4_32":i===5?"workshopMotion5_8":first);
  if(i===1){
    for(let j=0;j<48;j++){assert.equal(sprite.sprite,"workshopMotion1_"+(16+j%16));nextFrame();}
  }
  play(false);play(false);assert.equal(sprite.active,split);
  if(split)assert.equal(sprite.sprite,"workshopMotion"+i+"_"+count);
  assert.equal(holder.children.length,1);assert.equal(sprite,holder.children[0]);
}
assert.equal(starts,7);assert.equal(stops,7);
console.log("PASS 12 sites and 7 animation loops, stable nodes, stop on completion");
// Run the real room handlers with each configured shop and its full recipe list.
{
  const cfg={};
  new Function("exports",ts.transpile(fs.readFileSync("Web/assets/scripts/config/RecipeConfig.ts","utf8"),
    {target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}))(cfg);
  let stock=100,capacity=1,orders=[],selected,sped,received;
  const scope={...env,Vec2:class{constructor(x,y){this.x=x;this.y=y}},WORKSHOPS:cfg.WORKSHOPS,getRecipe:cfg.getRecipe,Mask:class{},ScrollView:{EventType:{SCROLLING:"scroll",SCROLL_ENDED:"end"}},
    GameManager:{getInstance:()=>({gold:5000,playerLevel:99,pastureUnlocked:true})},
    CraftSystem:{QUEUE_LIMIT:3,getInstance:()=>({ownsWorkshop:()=>true,jobs:()=>orders,getMaxCraftTables:()=>capacity,collectReady:id=>{received=id;return [{itemId:"flour",count:1}]}})},
    InventorySystem:{getInstance:()=>({getItemCount:()=>stock})},
    startCraft:(_,id)=>selected=id,speedDialog:(_,job)=>sped=job.craftId,
    tween:target=>({...clock(),moves:[],
      call(fn){if(target)fn();else nextFrame=fn;return this},
      to(seconds,props,opts){this.moves.push({seconds,props,opts});return this},
      repeatForever(sequence){if(target)target.motion=sequence.moves;return this}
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
    assert.equal(strip.position.x+strip.children[0].position.x,-110);
    assert(!room.getChildByName("RecipeDivider") && !room.getChildByName("Recipes"));
    assert(!strip.children[0].getChildByName("Card").active);
    assert(room.getChildByName("RecipePanel"));
    assert.equal(strip.size[0]>270,shop.recipes.length>4);
    const last=shop.recipes[shop.recipes.length-1];
    strip.children[strip.children.length-1].emit("tap");
    assert.equal(local.selectedCraftRecipeId,last.id);
    assert(strip.children[0].getChildByName("Card").active);
    assert(!strip.children[strip.children.length-1].getChildByName("Card").active);
    if(shop.recipes.length>4)assert.equal(strip.parent.offset,strip.size[0]-270);
    assert.equal(room.getChildByName("Ingredients").children.length,last.materials.length);
    stock=0;tick();assert.equal(action.children[0].text,"获取材料");
    assert(!room.getChildByName("CraftTableUpgradeButton"));
    let dialog;
    local.showDialog=(name,detail,buttons)=>dialog={name,detail,buttons};
    action.emit("tap");
    assert.equal(dialog.name,last.materials[0].itemId);
    for(const m of last.materials){
      room.getChildByName("Ingredients").getChildByName(m.itemId).emit("tap");
      assert.equal(room.getChildByName("Ingredients").getChildByName(m.itemId).getChildByName("MaterialSkin").sprite,"inventorySlotSkin");
      assert.equal(dialog.name,m.itemId);
      assert.equal(dialog.buttons.length,2);
      assert(dialog.detail.includes("还缺 "+m.count));
    }
    stock=100;tick();action.emit("tap");assert.equal(selected,last.id);
    orders=[{recipeId:last.id,craftId:shop.index,progress:50,craftDuration:10}];
    tick();assert.equal(action.children[0].text,"加入队列");
    if(shop.index===3){
      const motion=room.getChildByName("WorkshopMotion");
      for (const [pct,lo,hi] of [[12,0,15],[40,16,16],[60,32,39],[81,40,47],[95,48,63]]) {
        orders[0].progress=pct;tick();
        const pose=Number(motion.sprite.split("_")[1]);
        assert(pose>=lo&&pose<=hi);
        assert.equal(!!room.getChildByName("OvenTray")?.active,pct>=81);
      }
    }
    if(shop.index===4)assert.equal(room.getChildByName("WorkshopMotion").sprite,"workshopMotion4_32");
    const progress=room.getChildByName("CraftProgressBg");
    progress.getChildByName("Speed").emit("tap");assert.equal(sped,shop.index);
    orders.push({recipeId:last.id,craftId:100,progress:0,craftDuration:10},
                {recipeId:last.id,craftId:101,progress:0,craftDuration:10});
    tick();assert.equal(action.children[0].text,"队列已满");
    assert(progress.getChildByName("Waiting1").getChildByName("WaitingItem").children.length);
    orders[0].progress=100;tick();assert(progress.active);
    assert.equal(action.children[0].text,"领取");
    if(shop.index===4)assert.equal(room.getChildByName("WorkshopMotion").sprite,"workshopMotion4_0");
    orders[1].progress=100;tick();
    assert.equal(action.children[0].text,"全部领取");
    const flightCount=flights.length;
    room.getChildByName("OutputShelf").emit("tap");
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
    assert(!output.active && !output.children.length);
  }
  console.log("PASS 7 workshop footers: select, shortages, start, speed, spare capacity and collect");
}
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
