/* Run from repository root: node scripts/check-item-loop.cjs [path-to-typescript] */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require(process.argv[2] || 'typescript');
const events = [];
const modules = {
  cc: { _decorator: { ccclass: () => c => c }, Component: class {} },
  EventManager: { EventManager: { getInstance: () => ({emit: e => events.push(e)}) } },
  GameConfig: { GameValues: { MAX_STACK: 99 } },
  Logger: { Logger: {info() {}, warn() {}} },
};
function load(path) {
  const source = fs.readFileSync('Web/assets/scripts/' + path + '.ts', 'utf8');
  const code = ts.transpileModule(source, {compilerOptions: {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, experimentalDecorators: true,
  }}).outputText;
  const exports = {};
  new Function('exports', 'require', code)(exports, id => modules[id.split('/').pop()] || {});
  return modules[path.split('/').pop()] = exports;
}
const { ITEM_DB: items } = load('config/ItemConfig');
const { getAllRecipes, buildDeliveryOffers } = load('config/RecipeConfig');
load('config/TaskConfig');
const { InventorySystem } = load('systems/InventorySystem');
const business = load('core/FarmBusiness');
const { GameManager } = load('core/GameManager');
const inv = InventorySystem.instance = new InventorySystem();
const gm = Object.assign(Object.create(GameManager.prototype), {
  business: business.newBusiness(),
  gold: 0, playerLevel: 99, taskProgress: {}, claimedTasks: [], requestSave() {}, goldBoostCharges: 1,
});
const offers = buildDeliveryOffers(items);
GameManager.getInstance = () => gm;
// Exercise the actual order page builder with a minimal Cocos node adapter.
class Node {
  constructor(name){ this.name=name;this.children=[];this.active=true;this.isValid=true; }
  getChildByName(name){return this.children.find(n=>n.name===name)}
  addChild(n){this.children.push(n);n.parent=this}
  removeFromParent(){this.parent.children=this.parent.children.filter(n=>n!==this)}
  destroy(){this.isValid=false}
  removeAllChildren(){this.children=[]}
  destroyAllChildren(){this.children=[]}
  get worldPosition(){return {clone:()=>this.name}}
  setScale(x,y,z){this.scale={x,y,z}}
  setPosition(x,y){this.x=x;this.y=y}
  setContentSize(w,h){this.w=w;this.h=h}
  addComponent(){return {node:this,setContentSize:this.setContentSize.bind(this)}}
  getComponent(){return this}
  on(key,fn){this[key]=fn}
}
Node.EventType={TOUCH_END:'tap'};
const steps=[], effects=new Map();
const finishEffects=()=>{for(const actions of effects.values())for(const f of actions)f();effects.clear()};
function tween(node) {
  let queue=steps;
  return {bindNodeState(){queue=[];effects.set(node,queue);return this},delay(){return this},
    to(seconds,props){queue.push(()=>Object.assign(node,props));return this},
    call(cb){queue.push(cb);return this},start(){}};
}
Object.assign(modules.cc,{Node,Color:class{},tween,Tween:{stopAllByTarget:n=>effects.delete(n)},UIOpacity:class{},Vec3:class{constructor(x,y,z){Object.assign(this,{x,y,z})}},
  view:{getVisibleSize:()=>({height:780})}});
modules.GameConfig.Design={WIDTH:336};
modules.cc.Label={Overflow:{SHRINK:2}};
let mealsRendered=0;
let pastureSlots=[];
modules.LandSystem={LandSystem:{getInstance:()=>({getBuildingSlots:()=>pastureSlots,getBeehiveBottle:id=>({ready:id===22}),getBuildingProduction:()=>null})}};
modules.MainUIBusiness={...load('ui/mainui/panels/MainUIBusiness'),mountMeals:()=>()=>{mealsRendered++}};
modules.MainUICatalogPanel={CATALOG_BACKGROUND_IMAGE_WIDTH:346,setupCategoryTabVisual(){},bindCategoryTabPressFeedback(){},clearCatalogPanelChrome(){},createCatalogCloseHitArea(){},drawCommonPanelBackground(){},drawRibbonTitle(){}};
modules.UIDraw={fillRect(){},fillRoundRect(){},strokeRoundRect(){},setImageProgress(n,w,h,ratio){n.ratio=ratio}};
const flights=[];
modules.MainUIRewardAnimation={animateRewardsToInventory(ui,rewards,origin){
  flights.push({rewards,origin});return true;
}};
modules.UIWidgetFactory={setTextButtonLabel(n,text){n.text=text},setTextButtonVisual(ui,n,skin,text){n.text=text}};
load('ui/mainui/shared/QuantityColor');
const orders=load('ui/mainui/panels/MainUIOrderPanel');
const inventoryPanel={};
const panel=new Node('orders');
const ui={dialogRoot:new Node('DialogRoot'),panels:{inventory:inventoryPanel,orders:panel},itemName:id=>items[id].name,
  clearPanelBody(p){const n=new Node('Body');p.addChild(n);return n},
  applyUiIcon(){},makeLabel(str,size,color,bold,x,y){const n=new Node('Label');n.string=str;n.setPosition(x,y);return n},
  createItemIcon:id=>new Node(id),toast(){},showPanel(name){assert.equal(name,'craft');this.rendered=this.selectedCraftRecipeId}};
ui.dialogRoot.active=false;
gm.farmOrders=[{id:15,itemId:'bread',count:3}];
gm.diamond=0;
inv.slots=[{itemId:'bread',count:2},{itemId:'bread',count:1},{itemId:'cake',count:2}];
orders.renderOrderPanel(ui);
const body=panel.getChildByName('Body');
const board=body.getChildByName('OrderBoard');
const tabs=body.getChildByName('OrderCategoryTabs');
const mealPage=body.getChildByName('MealPage');
assert(board.active&&!mealPage.active);
assert.equal(tabs.w,modules.GameConfig.Design.WIDTH+10);
assert.equal(board.w,mealPage.w);
const mealTab=tabs.getChildByName('MealOrders');
mealTab.tap();
assert(!board.active&&mealPage.active&&!ui.dialogRoot.active);
assert.equal(mealsRendered,1);
orders.renderOrderPanel(ui);assert.equal(mealsRendered,2);
tabs.getChildByName('SingleOrders').tap();
assert.equal(tabs.getChildByName('MealOrders'),mealTab);
assert(board.active&&!mealPage.active);
const front=i=>board.getChildByName('Ticket'+i).getChildByName('Front');
const item=i=>front(i).getChildByName('Product').children[0];
const cards=[0,1,2,3].map(i=>board.getChildByName('Ticket'+i));
cards.forEach((card,i)=>{
  assert.ok(Math.abs(card.x)+card.w/2<=164);
  assert.ok(card.y+card.h/2<tabs.y-tabs.h/2 && card.y-card.h/2>=-224);
  for(const key of ['Swap','Product','Coin','Action']){
    const child=front(i).getChildByName(key);
    assert.ok(Math.abs(child.x)+child.w/2<=card.w/2-5,key);
    assert.ok(Math.abs(child.y)+child.h/2<=card.h/2-4,key);
  }
  if(i) assert.equal(cards[i-1].y-card.y-card.h,8);
});
const dialog=()=>ui.dialogRoot.getChildByName('OrderChangeDialog');
const initial=gm.getFarmOrders();
assert.equal(initial.length,4);
assert.equal(initial[0].id,15);
assert.equal(new Set(initial.map(o=>o.itemId)).size,4);
const iconsBefore=cards.map((_,i)=>item(i));
assert.equal(orders.mountOrderTracker,undefined);
const pin=front(0).getChildByName('Product');
pin.tap();
assert(front(0).getChildByName('TrackedBookmark').active);
assert(cards[0].getChildByName('TrackedOutline').active);
assert.equal(effects.size,4);
finishEffects();
assert.equal(front(0).getChildByName("TrackedBookmark").scale.x,1);
assert(board.children.some(n=>n.string?.includes('可交付')));
pin.tap();
assert(!gm.trackedOrder);
assert(front(0).getChildByName('TrackedBookmark').active);
pin.tap();pin.tap();
finishEffects();
assert(!front(0).getChildByName('TrackedBookmark').active);
assert(!cards[0].getChildByName('TrackedOutline').active);
front(1).getChildByName('Product').tap();
assert.equal(gm.trackedOrder.id,initial[1].id);
iconsBefore.forEach((icon,i)=>assert.equal(item(i),icon));
console.log('PASS order panel tracking, cancel and switch without a top bar tracker');
const stable=[item(0),item(2),item(3)];
const swap=front(1).getChildByName('Swap');
swap.tap(); dialog().getChildByName('Close').tap();
assert.deepEqual(gm.getFarmOrders(),initial);
for(const kind of ['gold','diamond']){
  swap.tap(); dialog().getChildByName(kind).tap();
  assert.deepEqual(gm.getFarmOrders(),initial);
  assert.equal(steps.length,0);
}
gm.gold=100;gm.diamond=1;
for(const kind of ['gold','diamond']){
  const old=item(1);
  const oldId=gm.getFarmOrders()[1].id;
  swap.tap();
  const pay=dialog().getChildByName(kind);
  pay.tap();pay.tap();swap.tap();
  assert.equal(ui.dialogRoot.active,false);
  assert.equal(gm[kind],0);
  assert.equal(gm.changeFarmOrder(oldId,kind),false);
  orders.refreshOrderPanel(ui);
  assert.equal(item(1),old);
  assert.equal(steps.length,2);
  steps.shift()();
  assert.equal(swap.angle,-360);
  steps.shift()();
  assert.equal(swap.angle,0);
  const card=board.getChildByName('Ticket1');
  for(const x of [0,1,0,1]){
    steps.shift()();
    assert.equal(card.scale.x,x);
    assert.equal(card.scale.y,1);
    if(!x && front(1).active) steps.shift()();
    assert.equal(front(1).active,false);
    assert.equal(item(1),old);
  }
  steps.shift()();
  assert.equal(steps.length,0);
  assert.equal(front(1).active,true);
  assert.notEqual(item(1),old);
  [0,2,3].forEach((i,j)=>assert.equal(item(i),stable[j]));
  assert.equal(panel.getChildByName('Body'),body);
}
assert(!gm.trackedOrder);
pin.tap();
assert.equal(gm.trackedOrder.id,15);
const action=front(0).getChildByName('Action');
assert.equal(action.text,'交付');
const previous=item(0);
const neighbors=[item(1),item(2),item(3)];
action.tap();action.tap();assert(!gm.trackedOrder);
orders.refreshOrderPanel(ui);
assert.equal(action.text,'已交付');
assert.equal(item(0),previous);
assert.equal(flights.length,0);
steps.shift()();steps.shift()();
assert.deepEqual(flights,[{rewards:[{icon:'gold',count:initial[0].gold}],origin:'Coin'}]);
assert.equal(item(0),previous);
while(steps.length) steps.shift()();
assert.notEqual(item(0),previous);
assert.notEqual(action.text,'已交付');
assert.equal(cards[0].scale.y,1);
neighbors.forEach((icon,i)=>assert.equal(item(i+1),icon));
console.log('PASS: delivered label, single gold flight, deferred replacement, stable neighbors');
assert.equal(gm.gold,initial[0].gold);
assert.equal(inv.getItemCount('bread'),0);
assert.equal(gm.completeFarmOrder(initial[0].id),0);
assert.equal(inv.getItemCount('cake'),2);
assert.equal(events.filter(e=>e==='inventoryChanged').length,1);
assert.equal(ui.panels.inventory,inventoryPanel);
const saved=gm.getFarmOrders();
gm.farmOrders=JSON.parse(JSON.stringify(gm.farmOrders));
gm.lastQuestDate='yesterday';
gm.ensureDailyQuests();
assert.deepEqual(gm.getFarmOrders(),saved);
inv.slots=[];
orders.refreshOrderPanel(ui);
assert.equal(gm.completeFarmOrder(saved[1].id),0);
front(1).getChildByName('Action').tap();
assert.equal(modules.RecipeConfig.getRecipe(ui.rendered).product.itemId,saved[1].itemId);
const seen=new Set(saved.map(o=>o.itemId));
gm.gold=10000;
for(let i=0;i<offers.size;i++){
  assert.ok(gm.changeFarmOrder(gm.getFarmOrders()[0].id,'gold'));
  seen.add(gm.getFarmOrders()[0].itemId);
}
assert.deepEqual([...seen].sort(),[...offers.keys(),'egg'].sort());
gm.farmOrders=[{id:50001,itemId:'egg',count:2}];
inv.slots=[];let world='',eggClosed=false;
ui.activeWorld='farm';ui.switchWorld=(w,cb)=>{world=w;cb?.()};ui.scheduleOnce=cb=>cb();
ui.closePanelWithAnimation=p=>eggClosed=p===panel;
orders.refreshOrderPanel(ui);
const timeBeforeEgg=Date.now;Date.now=()=>timeBeforeEgg()+1000;
assert.equal(front(0).getChildByName('Action').text,'去牧场');
front(0).getChildByName('Action').tap();Date.now=timeBeforeEgg;
assert(eggClosed);assert.equal(world,'pasture');
gm.farmOrders=[{id:50002,itemId:"honey",count:2}];
pastureSlots=[{id:21,buildingId:"beehive"},{id:22,buildingId:"beehive"}];
let openedHive=0;ui.handleOccupiedBuilding=id=>openedHive=id;
orders.refreshOrderPanel(ui);
Date.now=()=>timeBeforeEgg()+2000;
front(0).getChildByName("Product").tap();
assert.equal(gm.trackedOrder?.id,50002);
assert.equal(front(0).getChildByName("Action").text,"去牧场");
front(0).getChildByName("Action").tap();
assert.equal(openedHive,22);
pastureSlots=[];let message='';ui.toast=t=>message=t;
modules.MainUIBusiness.visitPastureSource(ui,'honey');
assert.match(message,/牧场/);
Date.now=timeBeforeEgg;gm.trackOrder(0);
console.log('PASS egg and tracked honey routes, ready hive and no hive');
assert.equal(gm.goldBoostCharges,1);
gm.playerLevel=1;
const starter=gm.getFarmOrders();
assert.deepEqual(starter.map(o=>o.itemId).sort(),['corn','flour','tomato','wheat']);
assert.equal(new Set(starter.map(o=>o.id)).size,4);
gm.diamond=2;
const balances=[gm.gold,gm.diamond];
for(const kind of ['gold','diamond']) assert.equal(gm.changeFarmOrder(starter[0].id,kind),false);
assert.deepEqual([gm.gold,gm.diamond],balances);
assert.deepEqual(gm.getFarmOrders(),starter);
orders.refreshOrderPanel(ui);
const actualNow=Date.now;Date.now=()=>actualNow()+3000; // End prior ticket's debounce window.
const cornIndex=starter.findIndex(o=>o.itemId==='corn');
assert.equal(front(cornIndex).getChildByName('Action').text,'去种植');
front(cornIndex).getChildByName('Swap').tap();
assert.equal(ui.dialogRoot.active,false);
const shops=[];ui.showPanel=name=>shops.push(name);
front(cornIndex).getChildByName('Action').tap();
const wheatIndex=starter.findIndex(o=>o.itemId==='wheat');
inv.slots=[{itemId:'seedWheat',count:1}];
let closed=false;ui.closePanelWithAnimation=p=>{closed=p===panel};
ui.scheduleOnce=cb=>cb();ui.activeWorld='farm';
front(wheatIndex).getChildByName('Action').tap();
assert(closed);
Date.now=actualNow;
assert.deepEqual(shops,['shop']);assert.equal(ui.nextShopCategory,'seeds');
for(let i=0;i<4;i++){
  const next=gm.getFarmOrders()[0];
  inv.slots=[{itemId:next.itemId,count:next.count}];
  assert.ok(gm.completeFarmOrder(next.id)>0);
  assert.notEqual(gm.getFarmOrders()[0].itemId,next.itemId);
}
console.log('PASS: four slots, both currencies, cancel, insufficient funds, stale ID, spin then flip, 3 unchanged icons');
gm.advanceTaskProgress('buildingCollected',{itemId:'egg',count:5});
assert.equal(gm.taskProgress.branch_collect_honey,0);
gm.advanceTaskProgress('buildingCollected',{itemId:'honey',count:1});
assert.equal(gm.taskProgress.branch_collect_honey,1);
gm.advanceTaskProgress('craftCompleted',{recipe:{product:{itemId:'honey'}}});
assert.equal(gm.taskProgress.branch_collect_honey,2);
// Legacy R005 still contributes the hive delivery price but cannot be crafted.
assert(offers.has('honey'));
assert(!getAllRecipes().some(r=>r.product.itemId==='honey'));
assert.equal(offers.size,getAllRecipes().length+1);
for (const r of getAllRecipes()) {
  const cost = r.materials.reduce((v,m)=>v+m.count*(offers.get(m.itemId)?.price ??
    Math.max(items[m.itemId].sellPrice,items[m.itemId].buyPrice || 0)),r.cost);
  assert.ok(offers.get(r.product.itemId).price*r.product.count > cost,r.id);
}

const shop=load('ui/mainui/panels/MainUIShopPanel');
const goods=shop.getMarketplaceItems('tools');
assert.ok(!goods.some(i=>['sugar','oatmeal'].includes(i.id)));
assert.equal(items.seedOatmeal.cropId,'oatmeal');
assert.equal(items.oatmeal.harvestCount,2);
const {CraftSystem}=load('systems/CraftSystem');
const craft=new CraftSystem();
craft.maxCraftTables=1;
gm.addExperience=()=>{};
gm.spendGold=n=>{gm.gold-=n;return true};
gm.playerLevel=8;
gm.gold=1000;
craft.loadFromSave([],0,1,[],[0]);
gm.saveGame=()=>{};
assert(craft.buyWorkshop(modules.RecipeConfig.workshopFor('R007').index));
const jamIndex=modules.RecipeConfig.workshopFor('R007').index;
assert(craft.placeWorkshop(jamIndex,3));
assert(!craft.workshopReady(jamIndex));
craft.workshopSite(jamIndex).end=Date.now();
assert(craft.workshopReady(jamIndex));
inv.slots=[{itemId:'beetroot',count:2},{itemId:'oatmeal',count:2},{itemId:'milk',count:1}];
for(const [recipe,product,n] of [['R007','sugar',2],['R016','cereal',1]]) {
  const id=craft.startCraft(recipe);
  assert.ok(id>=0);
  assert.ok(craft.speedUpCraft(id));
  assert.equal(inv.getItemCount(product),n);
}
assert.equal(inv.getItemCount('beetroot')+inv.getItemCount('oatmeal'),0);
console.log('PASS: sugar, cereal, honey, orders, replay, rollover, inventory, margin:',seen.size);

// Manual workshop orders must survive capacity failures and repeated taps.
{
  const saved=inv.slots;
  inv.slots=[{itemId:"wheat",count:99}];
  const first=craft.startCraft("R001",true),second=craft.startCraft("R001",true);
  assert(first>=0&&second>first);
  assert.equal(craft.collectReady(0,first),null);
  for(const job of craft.jobs(0)) job.progress=100;
  const capacity=inv.canAddItems;
  inv.canAddItems=()=>false;
  assert.equal(craft.collectReady(0,second),null);
  assert.equal(craft.jobs(0).length,2);
  inv.canAddItems=capacity;
  const amount=modules.RecipeConfig.getRecipe("R001").product.count;
  assert.equal(craft.collectReady(0,second)[0].count,amount);
  assert.equal(craft.collectReady(0,second),null);
  assert.equal(craft.jobs(0)[0].craftId,first);
  assert.equal(craft.collectReady(0)[0].count,amount);
  assert.equal(inv.getItemCount("flour"),2*amount);
  assert.equal(craft.collectReady(0),null);
  inv.slots=saved;
  console.log("PASS: selective collection, capacity failure, duplicate claim, collect remainder");
}

// Drive the actual bag cell handler and confirmation callbacks; no Cocos renderer.
{
  const cc=modules.cc;
  cc.Label={Overflow:{SHRINK:1}};
  cc.ScrollView={EventType:{SCROLLING:'scroll',SCROLL_ENDED:'end'}};
  Node.EventType.TOUCH_START='start';
  Node.EventType.TOUCH_CANCEL='cancel';
  Node.EventType.TOUCH_MOVE='move';
  Object.defineProperty(Node.prototype,'position',{get(){return {clone:()=>({x:this.x,y:this.y})}}});
  Node.prototype.addChild=function(child){child.parent=this;this.children.push(child)};
  Node.prototype.removeFromParent=function(){this.parent.children=this.parent.children.filter(n=>n!==this)};
  Node.prototype.setParent=function(p){this.removeFromParent();p.addChild(this)};
  Node.prototype.destroy=function(){this.isValid=false};
  Node.prototype.addComponent=function(){return {node:this,setContentSize:this.setContentSize.bind(this),getScrollOffset:()=>({y:25})}};
  const bag=load('ui/mainui/panels/MainUIPanelCore');
  const panel=new Node('bag'), body=new Node('Body');panel.addChild(body);
  let dialog, refreshes=0;
  const screen={...ui,panels:{inventory:panel},inventoryCategory:'all',inventoryScrollOffset:25,
    scheduleOnce(){},showDialog(title,message,buttons){dialog=buttons},
    useSpecialItem:i=>shop.useSpecialItem(screen,i)};
  const oldRandom=Math.random;
  const oldBus=modules.EventManager.EventManager.getInstance;
  modules.EventManager.EventManager.getInstance=()=>({emit(key,swap){
    if(key==='inventoryChanged'){refreshes++;bag.refreshInventoryGrid(screen,swap)}
  }});
  try{
    gm.gold=gm.diamond=0;
    inv.slots=['jade','mysteryBox','luckyStar','jade','wheat','doubleHarvestCard','goldBoostCard','universalSeed',
      'greenhouseCard','cropSpeedTicket','pastureSpeedTicket','makeUpSignInCard',...Array(12).fill('wheat')]
      .map((itemId,i)=>({itemId,count:i===3?2:1}));
    bag.drawInventoryGridContent(screen,body,inv);
    const view=body.getChildByName('InventoryViewport'),grid=view.getChildByName('InventoryContent');
    const cell=i=>grid.getChildByName('InventorySlot_'+i);
    const neighbor=cell(4);
    const tagAt=i=>cell(i).getChildByName('InventorySlotItem').getChildByName('BagUsable');
    for(const i of [0,1,2,3,5,6,7]) assert.equal(tagAt(i).children[0].name,'BagUseHand');
    for(const i of [4,8,9,10,11]) assert(!tagAt(i));
    const badge=tagAt(1);
    assert.equal(badge.x+badge.w/2,cell(1).w/2);
    assert.equal(badge.y+badge.h/2,cell(1).h/2);
    function tap(i,action){
      const layer=cell(i).getChildByName('InventorySlotItem');
      assert.equal(tagAt(i).children[0].name,'BagUseHand');
      assert.equal(layer.children[0].x,0);
      assert.equal(layer.getChildByName('BagCount').x,0);
      dialog=null;cell(i).tap();assert.equal(dialog[1].text,action);
      return dialog[1].cb;
    }
    const cancelled=tap(3,'兑换');dialog[0].cb();cancelled();
    assert.equal(refreshes,0);
    const redeem=tap(3,'兑换');redeem();redeem();
    assert.equal(inv.slots[3].count,1);assert.equal(inv.slots[0].itemId,'jade');
    assert.equal(gm.diamond,20);assert.equal(refreshes,1);
    Math.random=()=>0;
    tap(2,'祈愿')();assert.equal(gm.gold,600);
    assert.equal(cell(3),neighbor);
    const stale=tap(1,'开启');assert(inv.swapSlots(0,1));stale();
    assert.equal(inv.getItemCount('mysteryBox'),1);
    const before=refreshes;
    tap(0,'开启')();assert.equal(refreshes,before+1);
    assert.equal(inv.getItemCount('jade'),3);
    assert.equal(cell(2),neighbor);assert.equal(screen.inventoryScrollOffset,25);
    assert.equal(body.getChildByName('InventoryViewport'),view);
    assert.equal(view.getChildByName('InventoryContent'),grid);
    for(const [roll,match] of [[0.02,/幸运星/],[0.2,/金币/],[0.5,/钻石/],[0.9,/种子/]]){
      inv.addItem('mysteryBox',1);Math.random=()=>roll;
      assert.match(inv.runBatch(()=>gm.openMysteryBox()),match);
      assert.equal(gm.openMysteryBox(),null);
    }
    assert.match(gm.useLuckyStar(),/钻石/);assert.equal(gm.useLuckyStar(),null);
    console.log('PASS: special bag actions; cancel, replay, moved stack, 5 box outcomes, 2 star outcomes, jade +20; single refresh, stable neighbor, grid and scroll');
  } finally { Math.random=oldRandom;modules.EventManager.EventManager.getInstance=oldBus; }
}

// Exercise the shared dialog builder; emulate an auto-sized label before layout.
{
  modules.cc.Label={Overflow:{SHRINK:2}};
  const {showDialog}=load('ui/mainui/core/MainUIDialogs');
  const root=new Node('Root');
  let tick;
  const screen={dialogRoot:root,applyUiIcon(){},schedule(fn){tick=fn},
    makeLabel(string,fontSize,color,bold,x,y){
      return Object.assign(new Node('Label'),{string,fontSize,x,y,w:string.length*fontSize});
    }};
  modules.cc.RichText={HorizontalAlign:{CENTER:1}};
  let colored;
  const originalAdd=Node.prototype.addComponent;
  Node.prototype.addComponent=function(c){
    const component=originalAdd.call(this,c);
    if(c===modules.cc.RichText)colored=component;
    return component;
  };
  screen.createItemIcon=id=>new Node(id);
  showDialog(screen,items.mysteryBox.name,{itemId:'mysteryBox',held:12,summary:[],detail:items.mysteryBox.description},[]);
  assert.match(colored.string,/#135E45><b>1</);
  assert.match(colored.string,/#934325><b>翡翠</);
  assert.match(colored.string,/#A64808><b>金币</);
  const useDialog=root.getChildByName('Dialog');
  const held=useDialog.getChildByName('HeldCount'), icon=useDialog.getChildByName('mysteryBox');
  assert.equal(held.string,'×12');
  assert(held.x>icon.x && held.y<icon.y);
  showDialog(screen,'小麦',{itemId:'wheat',catalogSubtitle:'最高品质 优良',summary:[
    {text:'收获 3 次'},{text:'目标 50 次'}],detail:'再收获 47 次可提升熟练度'},[
    {text:'知道了',skin:'neutral',cb(){}},{text:'今日行情',skin:'confirm',cb(){}}
  ]);
  const detail=root.getChildByName('Dialog');
  assert.equal(detail.getChildByName('CatalogMetrics').children.length,3);
  assert.equal(detail.getChildByName('Button_1').y,-80);
  assert.equal(detail.getChildByName('ButtonArt_1').y,-80);
  Node.prototype.addComponent=originalAdd;
  let current=items.mysteryBox;
  showDialog(screen,current.name,()=>current.description,[
    {text:'取消',skin:'neutral',cb(){}},{text:'开启',skin:'confirm',cb(){}}
  ]);
  const panel=root.getChildByName('Dialog'),message=panel.getChildByName('DialogMessage');
  const buttons=[0,1].map(i=>panel.getChildByName('ButtonArt_'+i));
  for(current of [items.mysteryBox,items.luckyStar,items.jade]){
    tick();
    assert.equal(message.enableWrapText,true);
    assert.equal(message.overflow,modules.cc.Label.Overflow.SHRINK);
    assert.equal(message.string,current.description);
    assert.equal(message.w,230);assert(message.h>=3*message.lineHeight);
    assert.equal(message.fontSize,13);
    assert.equal(panel.getChildByName('DialogMessage'),message);
    buttons.forEach((button,i)=>{
      assert.equal(panel.getChildByName('ButtonArt_'+i),button);
      const hit=panel.getChildByName('Button_'+i);
      assert.equal(button.y,-51);
      assert.deepEqual([hit.x,hit.y,hit.w,hit.h],[button.x,button.y,button.w,button.h]);
      assert.equal(panel.h/2+button.y-button.h/2,20);
      assert(button.y+button.h/2<message.y-message.h/2);
    });
  }
  console.log('PASS: dialog wrapping, 3 descriptions, stable message and buttons');
}


// Real inventory and craft process, including serialized pending and finished jobs.
{
  const shops=modules.RecipeConfig.WORKSHOPS;
  const oldRandom=Math.random,oldNow=Date.now;
  let now=1770000000000;
  Date.now=()=>now;
  try {
    const system=new CraftSystem();
    gm.playerLevel=99;
    system.loadFromSave([],0,1,[],[0],[99]);
    assert.equal(system.workshopLevel(0),1);
    assert.equal(system.workshopLevel(1),0);
    assert(!system.upgradeWorkshop(1,1));
    system.loadFromSave([],0,1,[],shops.map(s=>s.index));
    for(const shop of shops){
      const i=shop.index,recipe=shop.recipes[0];
      gm.gold=100000;
      inv.slots=recipe.materials.map(m=>({itemId:m.itemId,count:50}));
      const first=system.startCraft(recipe.id,true);
      assert(first>=0);
      const start=system.jobs(i)[0].startTime;
      for(let level=1;level<=4;level++){
        const q=system.upgradeQuote(i),gold=gm.gold;
        assert(!system.upgradeWorkshop(i,level));
        assert.equal(gm.gold,gold);
        assert(inv.addItem(q.itemId,q.count));
        gm.playerLevel=q.required-1;
        assert(!system.upgradeWorkshop(i,level));
        gm.playerLevel=99;
        gm.gold=q.gold-1;
        assert(!system.upgradeWorkshop(i,level));
        assert.equal(inv.getItemCount(q.itemId),q.count);
        gm.gold=gold;
        assert(system.upgradeWorkshop(i,level));
        assert(!system.upgradeWorkshop(i,level));
        assert.equal(gm.gold,gold-q.gold);
        assert.equal(inv.getItemCount(q.itemId),0);
        assert.equal(system.queueLimit(i),level>=2?4:3);
        assert.equal(system.durationFor(i,10),level>=3?8.8:9.5);
      }
      assert(!system.upgradeWorkshop(i,5));
      assert.equal(system.jobs(i)[0].craftDuration,recipe.craftTime);
      assert.equal(system.jobs(i)[0].startTime,start);
      Math.random=()=>0;
      const extra=system.startCraft(recipe.id,true);
      Math.random=()=>.9;
      assert(system.startCraft(recipe.id,true)>=0);
      assert(system.startCraft(recipe.id,true)>=0);
      assert.equal(system.startCraft(recipe.id,true),-1);
      assert.equal(system.getLastStartError(),'capacity');
      const save=JSON.parse(JSON.stringify(system.exportSave()));
      now+=10000000;
      system.loadFromSave(save.activeCrafts,save.nextCraftId,1,save.workshopTables,save.ownedWorkshopIds,save.workshopLevels);
      system.updateCrafts();
      assert.equal(system.workshopLevel(i),5);
      assert.equal(system.jobs(i).length,4);
      assert.equal(system.jobs(i).filter(j=>j.bonus).length,1);
      const can=inv.canAddItems;
      inv.canAddItems=()=>false;
      assert(!system.collect(extra));
      assert.equal(system.collectReady(i),null);
      assert.equal(system.jobs(i).length,4);
      inv.canAddItems=can;
      assert.equal(system.collectReady(i,extra)[0].count,recipe.product.count+1);
      assert.equal(system.collectReady(i,extra),null);
      assert.equal(system.collectReady(i)[0].count,3*recipe.product.count);
      assert.equal(inv.getItemCount(recipe.product.itemId),4*recipe.product.count+1);
    }
    console.log('PASS 7 workshops: four upgrades, atomic cost, 4-slot queue, offline bonus, capacity, single and batch');
  } finally {Math.random=oldRandom;Date.now=oldNow;}
}
