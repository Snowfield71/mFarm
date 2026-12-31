// Run from repository root: node scripts/check-playability.cjs [typescript module path]
// Headless: virtual time, no UI, network, persistence or real player data.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const ts = require(process.argv[2] || 'typescript');
const events = { emit() {} };
const mods = {
  cc: { _decorator: {ccclass: () => type => type}, Component: class {} },
  EventManager: {EventManager: {getInstance: () => events}},
  Logger: {Logger: {info() {}, warn() {}}},
};
function load(path) {
  const source = fs.readFileSync('Web/assets/scripts/' + path + '.ts', 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions: {
    target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, experimentalDecorators: true,
  }});
  const out = mods[path.split('/').pop()] ||= {};
  new Function('exports','require',outputText)(out, id => mods[id.split('/').pop()] ||= {});
  return mods[path.split('/').pop()] = out;
}
global.location = {search:'?profile=dev'};
mods.env = {PREVIEW:true};
const dev = load('config/GameConfig');
assert.equal(dev.FARM_SAVE_KEY,'MoeFarm_SaveData');
assert.equal(dev.GameValues.INITIAL_LEVEL,99);
mods.env.PREVIEW=false;
assert.equal(load('config/GameConfig').FARM_SAVE_KEY,'MoeFarm_Play_v1');
delete global.location;
const {GameValues: game} = load('config/GameConfig');
console.log('PASS: preview-only legacy profile; release uses playtest storage');
const {ITEM_DB, getPlantableCrops} = load('config/ItemConfig');
const {SEASONS, SEASON_CYCLE_START_UTC, SEASON_LENGTH_DAYS} = load('config/SeasonConfig');
load('config/RecipeConfig');
load('config/TaskConfig');
load('config/HouseDecorConfig');
const {InventorySystem} = load('systems/InventorySystem');
const {LandSystem} = load('systems/LandSystem');
const {DataManager} = load('core/DataManager');
load('config/AchievementConfig');
load('config/TitleConfig');
const business = load('core/FarmBusiness');
{
  const book=business.newBusiness();
  delete book.total.sales;
  const now=Date.now();
  assert.equal(business.report(book,1,now).hasRecords,false);
  business.record(book,"出售",12,"wheat",2,now);
  business.record(book,"订单",20,"wheat",2,now);
  business.record(book,"套餐",100,"breakfast",1,now);
  assert.equal(business.report(book,1,now).sales.wheat,32);
  assert.equal(business.report(book,1,now).hasRecords,true);
  assert.equal(business.report(book,1,now-7*86400000).hasRecords,false);
}
const {GameManager} = load('core/GameManager');
const inv = new InventorySystem();
inv.onLoad();

const seeds = getPlantableCrops().filter(s => s.cropId);
console.log('defaults', game.INITIAL_LEVEL,game.INITIAL_GOLD,game.INITIAL_DIAMOND);
const levels = load('systems/LevelSystem');
const levelSystem = new levels.LevelSystem();
console.log('land capacity', [1,...Object.keys(game.LAND_UNLOCK).map(Number)].map(l=>[l,levelSystem.getMaxLandBlocks(l)]));
const realNow = Date.now;
try {
  for (const [i,season] of SEASONS.entries()) {
    let now = SEASON_CYCLE_START_UTC + i * SEASON_LENGTH_DAYS * 86400000;
    Date.now = () => now;
    const plantable = [];
    for (const seed of seeds) {
      const land = new LandSystem();
      land.reset();
      if (!land.plantCrop(0,seed.id)) continue;
      assert(!land.plantCrop(0,seed.id));
      assert.equal(land.harvestCrop(0),null);
      now += 1000 * (seed.growthTime + 1);
      land.update(1);
      assert.equal(land.harvestCrop(0),seed.cropId);
      assert.equal(land.harvestCrop(0),null);
      plantable.push(seed);
    }
    for (const id of ['wheat','corn','tomato']) assert(plantable.some(s=>s.unlockLevel<=1 && s.cropId===id));
    console.log(season, 'outdoor',plantable.length, '/',seeds.length,
      'level1',plantable.filter(s=>s.unlockLevel<=1).map(s=>s.cropId).join(',')||'-',
      'wheat',plantable.some(s=>s.cropId==='wheat'));
  }
} finally { Date.now = realNow; }
function fresh(level) {
  inv.slots = [];
  const gm = Object.assign(new GameManager(), {
    playerLevel:level, gold:1000, diamond:0, farmOrders:[], requestSave(){},
  });
  GameManager.getInstance = () => gm;
  return gm;
}
// Empty inventory: provide exact demand. Stocked: restore three units per eligible product after each turn.
function simulate(level, rotate, stocked = false) {
  const gm = fresh(level);
  const log = [];
  if (stocked) inv.slots = gm.orderPool().map(itemId=>({itemId,count:3}));
  for(let i=0;i<40;i++){
    const order = gm.getFarmOrders()[rotate ? i%4 : 0];
    if (!stocked) inv.slots = [{itemId:order.itemId,count:order.count}];
    const inventoryBefore = inv.getItemCount(order.itemId);
    const before = gm.gold;
    assert.equal(gm.completeFarmOrder(order.id), order.gold);
    assert.equal(gm.completeFarmOrder(order.id),0);
    assert.equal(gm.gold-before,order.gold);
    assert.equal(inv.getItemCount(order.itemId),inventoryBefore-order.count);
    if (stocked) inv.addItem(order.itemId,order.count);
    log.push(order.itemId);
  }
  return {unique:new Set(log).size, repeat:log.slice(1).filter((id,i)=>id===log[i]).length,
    period:log.findIndex((_,i)=>i>0 && i<=20 && log.slice(i).every((id,j)=>id===log[j]))};
}
console.log('level pool initial singleSlot(unique/repeats/period) roundRobin(unique/repeats/period) stockedRotation(unique/repeats/period) paidChange');
for(const level of [1,2,3,5,8,12,15,20,25,99]){
  const gm = fresh(level);
  const orders = gm.getFarmOrders();
  const first = orders[0];
  const before = gm.gold;
  const paid = gm.changeFarmOrder(first.id,'gold');
  const next = gm.getFarmOrders()[0];
  if (level <= 2) {
    assert(!paid);assert.equal(gm.gold,before);assert.deepEqual(gm.getFarmOrders(),orders);
    assert.equal(new Set(orders.map(o=>o.itemId)).size,4);
  }
  const single = simulate(level,false);
  assert(single.unique >= 3 && single.repeat === 0);
  const fmt = r => [r.unique,r.repeat,r.period].join('/');
  console.log(level,gm.orderPool().length,
    orders.map(o=>o.itemId).join(','),fmt(single),fmt(simulate(level,true)),fmt(simulate(level,true,true)),
    paid ? [before-gm.gold,first.itemId,first.count,next.itemId,next.count].join('/') : 'refused');
}

// Sample one path at level 1. The adapter supplies UI transfer steps, not items or rewards.
const shop = load('ui/mainui/panels/MainUIShopPanel');
{
  const list=shop.getMarketplaceItems('seeds'),mounted=new Map();
  const ensure=shop.marketplaceWindow(list.length,145,329,3,i=>{
    assert(!mounted.has(i));const n={active:true};mounted.set(i,n);return n;
  });
  ensure(0);const first=mounted.get(0),initial=mounted.size;
  assert.equal(initial,12);assert(list.slice(0,12).some(x=>x.id==='seedWheat'));
  const end=Math.ceil(list.length/3)*145+7-329;
  for(let y=0;y<=end;y+=31){
    ensure(y);
    assert([...mounted.values()].filter(n=>n.active).length<=18);
    for(let i=Math.floor(y/145)*3;i<Math.min(list.length,Math.ceil((y+329)/145)*3);i++)assert(mounted.get(i).active);
  }
  ensure(end);assert(!first.active&&mounted.get(list.length-1).active);
  ensure(0);assert.equal(mounted.get(0),first);assert(first.active);
  for (const split of [1,2,4,12,17,list.length]) {
    const records=new Map();
    const loadRows=shop.marketplaceWindow(list.length,145,329,3,i=>{
      const card={active:true};records.set(i,card);return card;
    },split,30);
    const pos=i=>i<split?30+Math.floor(i/3)*145:60+(Math.ceil(split/3)+Math.floor((i-split)/3))*145;
    for(let y=0;y<pos(list.length-1)+136-329;y+=19) {
      loadRows(y);
      list.forEach((_,i)=>{if(pos(i)<y+329&&pos(i)+136>y)assert(records.get(i)?.active)});
    }
  }
  console.log('PASS shop:',list.length,'seed cards ->',initial,'initial; fast scroll, last row and original node reuse');
}
const {CraftSystem} = load('systems/CraftSystem');
// Exercise actual save/load in memory without writing to browser storage.
const storage = new Map([['MoeFarm_SaveData','legacy']]);
global.localStorage = {getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
assert.equal(game.INITIAL_LEVEL,1);
const data = new DataManager();data.onLoad();
new LandSystem().onLoad();new CraftSystem().onLoad();
const player = new GameManager();GameManager.getInstance=()=>player;
player.requestSave=()=>{};inv.slots=[];player.loadGameData();
assert.equal(inv.getItemCount('seedWheat'),0);
player.saveGame();player.loadGameData();assert.equal(inv.getItemCount('seedWheat'),0);
assert(player.claimStarterGift());assert(!player.claimStarterGift());assert.equal(inv.getItemCount('speedTicket'),1);
assert.equal(inv.getItemCount('seedWheat'),10);
player.taskProgress.main_plant_wheat=10;
assert(player.claimTask('main_plant_wheat'));
assert(!player.claimTask('main_plant_wheat'));
assert.equal(inv.getItemCount('seedCorn'),5);
inv.removeItem('seedWheat',10);
for(const remaining of [0,1]){
  player.gold=player.diamond=remaining;player.saveGame();
  player.gold=player.diamond=1000;player.loadGameData();
  assert.equal(player.gold,remaining);assert.equal(player.diamond,remaining);
  assert.equal(inv.getItemCount('seedWheat'),0);
}
assert.equal(storage.get('MoeFarm_SaveData'),'legacy');
console.log('PASS: fresh seeds once, balances 0/1, separate legacy save');
const gm = fresh(1);
gm.addExperience = () => {};
const ui = {getSeedBuyPrice: item => shop.getSeedBuyPrice(null,item), itemName: id => id, toast() {}};
const land = new LandSystem();
land.reset();
const craft = new CraftSystem();
craft.maxCraftTables = 1;
let now = SEASON_CYCLE_START_UTC;
try {
  Date.now = () => now;
  const start = gm.gold;
  const order = gm.getFarmOrders().find(o=>o.itemId==='flour');
  if(order && order.count === 1){
    for(const tile of [0,1,2]){
      shop.buySeed(ui,ITEM_DB.seedWheat);
      assert(inv.removeItem('seedWheat',1));
      assert(land.plantCrop(tile,'seedWheat'));
    }
    const spent = start-gm.gold;
    now += ITEM_DB.seedWheat.growthTime*1000;
    land.update(1);
    for(const tile of [0,1,2]){
      const crop = land.harvestCrop(tile);
      assert.equal(crop,'wheat');
      assert(inv.addItem(crop,ITEM_DB[crop].harvestCount));
    }
    assert(craft.startCraft('R001')>=0);
    const fee = start-spent-gm.gold;
    now += mods.RecipeConfig.getRecipe('R001').craftTime*1000;
    craft.update(1);
    assert.equal(inv.getItemCount('flour'),1);
    assert.equal(gm.completeFarmOrder(order.id),order.gold);
    assert.equal(inv.getItemCount('flour'),0);
    console.log('spring flour: seedCost, fee, reward, net, elapsedSec',spent,fee,order.gold,gm.gold-start,(now-SEASON_CYCLE_START_UTC)/1000);
  } else console.log('SKIP spring flour: starter orders changed');
} finally { Date.now = realNow; }

// A fixed policy, not a forecast: harvest one field per visit, fulfil at most
// one flour order, sell the rest, pay for unlocked plots. No ads, sign-ins or swaps.
// A single visit, nine plots, one accessible order per day. No ad or sign-in income.
function starterWeek(bonus) {
  storage.delete('MoeFarm_Play_v1');
  storage.delete('MoeFarm_Play_v1:previous');
  inv.slots=[];
  let time=SEASON_CYCLE_START_UTC;
  Date.now=()=>time;
  const farm=new GameManager();
  GameManager.getInstance=()=>farm;
  farm.requestSave=()=>{};
  const plots=new LandSystem(); plots.onLoad();
  const mill=new CraftSystem(); mill.onLoad();
  farm.loadGameData();assert(farm.claimStarterGift());
  const levels=[],cash=[],products=[];
  for(let day=0;day<7;day++){
    time=SEASON_CYCLE_START_UTC+day*86400000;
    const orders=farm.getFarmOrders();
    const order=day===0?orders.find(o=>o.itemId==='flour'):orders.find(o=>['wheat','corn','tomato'].includes(o.itemId));
    assert(order, 'day '+(day+1)+' lacks a starter order: '+orders.map(o=>o.itemId));
    products.push(order.itemId);
    const seed=seeds.find(s=>s.cropId===(day===0?'wheat':order.itemId));
    assert(farm.trackOrder(order.id));
    farm.saveGame();farm.loadGameData();
    assert.equal(farm.trackedOrder.id,order.id);
    assert.equal(farm.completeFarmOrder(order.id),0);
    assert.equal(farm.starterOrderExp,65);
    for(let i=0;i<9;i++){
      if(!inv.getItemCount(seed.id))shop.buySeed(ui,seed);
      assert(inv.removeItem(seed.id,1));
      assert(plots.plantCrop(i,seed.id));
    }
    time+=seed.growthTime*1000;plots.update(1);
    for(let i=0;i<9;i++){
      assert.equal(plots.harvestCrop(i),seed.cropId);
      assert(inv.addItem(seed.cropId,farm.harvestAmount(seed.cropId,'farm')));
      farm.addExperience(plots.getHarvestExperience());
    }
    if(day===0){assert(mill.startCraft('R001')>=0);time+=10000;mill.update(1);}
    if(!bonus) farm.lastStarterOrderDate=new Date(time+28800000).toISOString().slice(0,10);
    assert.equal(farm.completeFarmOrder(order.id),order.gold);
    assert.equal(farm.completeFarmOrder(order.id),0);
    assert(!farm.trackedOrder);
    assert(inv.sellItem(seed.cropId,inv.getItemCount(seed.cropId),gold=>farm.applySaleGold(gold)));
    farm.saveGame();farm.loadGameData();
    assert.equal(farm.starterOrderExp,0);
    assert(!farm.trackedOrder);
    levels.push(farm.playerLevel);cash.push(farm.gold);
  }
  console.log('starter week',bonus,products.join(','),levels.join(','),cash.join(','));
  if(bonus){
    time+=86400000;
    assert(farm.pastureUnlocked && farm.gold>=farm.coopPrice);
    assert.equal(farm.starterOrderExp,0);
  }
}
try {starterWeek(false);starterWeek(true);} finally {Date.now=realNow;}

function seasonRun(visits, seedId) {
  storage.delete('MoeFarm_Play_v1');
  inv.slots=[];
  const farm = new GameManager();
  GameManager.getInstance=()=>farm;
  farm.requestSave=()=>{};
  const plots = new LandSystem(); plots.onLoad();
  const mill = new CraftSystem(); mill.onLoad();
  farm.loadGameData();farm.claimStarterGift();
  const seed=ITEM_DB[seedId], product=ITEM_DB[seed.cropId];
  let time=SEASON_CYCLE_START_UTC, orders=0, wait=0, tiles=0, costs=0, fees=0;
  Date.now=()=>time;
  for(let day=1;day<=180;day++){
    for(let visit=0;visit<visits;visit++){
      time=SEASON_CYCLE_START_UTC+((day-1)+visit/visits)*86400000;
      const limit=levelSystem.getMaxLandBlocks(farm.playerLevel);
      let n=plots.getUnlockedCount();
      while(n<limit && farm.gold>=game.LAND_UNLOCK_GOLD[n-game.INITIAL_LAND]+(n+1)*ui.getSeedBuyPrice(seed)){
        assert(farm.spendGold(game.LAND_UNLOCK_GOLD[n-game.INITIAL_LAND]));plots.expandBlocks(++n);
      }
      for(let k=0;k<n;k++){
        if(!inv.getItemCount(seedId)){
          const before=farm.gold;
          shop.buySeed(ui,seed);
          costs+=before-farm.gold;
        }
        assert(inv.removeItem(seedId,1));
        assert(plots.plantCrop(k,seedId));
        tiles++;
      }
      wait+=seed.growthTime;time+=seed.growthTime*1000;plots.update(1);
      for(let k=0;k<n;k++){
        assert.equal(plots.harvestCrop(k),product.id);
        assert(inv.addItem(product.id,farm.harvestAmount(product.id,'farm')));
        farm.addExperience(plots.getHarvestExperience());
      }
      const offer=seedId==='seedWheat' && farm.getFarmOrders().find(o=>o.itemId==='flour'&&o.count===1);
      if(offer){
        const before=farm.gold;
        assert(mill.startCraft('R001')>=0);
        fees+=before-farm.gold;
        const seconds=mods.RecipeConfig.getRecipe('R001').craftTime;
        wait+=seconds;time+=seconds*1000;mill.update(1);
        assert(farm.completeFarmOrder(offer.id)>0); orders++;
      }
      assert(inv.sellItem(product.id,inv.getItemCount(product.id),gold=>farm.applySaleGold(gold)));
    }
    if([1,3,7,14,15,30,60,90,180].includes(day)){
      const stock=inv.getNonEmptySlots();
      const net=farm.gold+stock.reduce((v,s)=>v+ITEM_DB[s.itemId].sellPrice*s.count,0);
      console.log([seedId,visits,day,farm.playerLevel,net,plots.getAllBlocks().length,stock.length,orders,wait,costs,fees,tiles].join(','));
    }
  }
}
try {
  console.log('seed,visits,day,level,assets,plots,slots,orders,waitSec,seedCost,fees,tiles');
  for(const seed of ['seedWheat','seedCorn','seedTomato']) for(const visits of [1,3,8]) seasonRun(visits,seed);
} finally { Date.now=realNow; }

load('ui/mainui/shared/QuantityColor');
const actions=load('ui/mainui/farm/MainUILandActions');
const {refreshGuide}=load('ui/mainui/core/MainUIEvents');
const {EventManager}=load('core/EventManager');
const bus=new EventManager();bus.onLoad();
function hire(game,id,member=0,days=1){
  const quote=game.animalQuote(id,member,days);
  assert(quote);assert(game.hireAnimals(id,member,days,quote.key));
  assert(!game.hireAnimals(id,member,days,quote.key),'stale contract charged twice');
}
function startGame(){
  storage.delete('MoeFarm_Play_v1');
  bus.clear(); inv.slots=[];
  new LandSystem().onLoad(); new CraftSystem().onLoad();
  const game=new GameManager();
  GameManager.getInstance=()=>game;
  game.requestSave=()=>{};game.loadGameData();game.bindProgressEvents();assert(game.claimStarterGift());
  return game;
}
try {
  let clock=SEASON_CYCLE_START_UTC;
  Date.now=()=>clock;
  {
    const game=startGame();
    game.saveGame();
    const legacy=JSON.parse(storage.get('MoeFarm_Play_v1'));
    delete legacy.business;
    storage.set('MoeFarm_Play_v1',JSON.stringify(legacy));
    game.loadGameData();
    assert.equal(game.business.completed,0);
    assert.equal(game.trackMeal('breakfast'),false);
    const price=ui.getSeedBuyPrice(ITEM_DB.seedWheat);
    shop.buySeed(ui,ITEM_DB.seedWheat);
    assert.deepEqual(business.report(game.business,0).crops.wheat,[0,0,1,1,price]);
    const needs=business.requirements(business.MENUS[0],99,id=>id==='milk'?1:0,()=>true,()=>true,{});
    assert.equal(needs.find(m=>m.id==='milk').count,2);
    assert.equal(needs.find(m=>m.id==='wheat').count,6);
    assert.equal(game.trackMeal('ice'),false);
    for (const [i,season] of SEASONS.entries()) {
      clock=SEASON_CYCLE_START_UTC+i*7*86400000;
      const menus=business.available(game.business).filter(m=>m.season===season);
      assert.equal(menus.length,2);
      for (const menu of menus) {
        assert(game.mealPlan(menu.id));
        for(const [id,n] of Object.entries(menu.goods)) assert(inv.addItem(id,n));
        assert(game.trackMeal(menu.id));
        if(menu.special) clock+=7*86400000;
        game.saveGame();game.loadGameData();
        assert.equal(game.business.active,menu.id);
        const gold=game.gold;
        const pay=game.deliverMeal(menu.id);
        assert(pay>0);
        assert.equal(game.deliverMeal(menu.id),0);
        assert.equal(game.gold,gold+pay);
        assert.equal(game.trackMeal(menu.id),false);
      }
    }
    assert(game.achievements.indexOf('first_meal')>=0);
    assert(game.achievements.indexOf('season_chef')>=0);
    assert.equal(business.report(game.business,2).orders,8);
    assert.equal(business.report(game.business,1).orders,1);
    assert.equal(business.report(game.business,0).crops.wheat,undefined);
    game.saveGame();game.loadGameData();
    assert.equal(game.business.completed,8);
    assert(game.isPlayerTitleUnlocked(mods.TitleConfig.getPlayerTitle('four_season_chef')));
    const breakfast=business.MENUS.find(m=>m.id==='breakfast');
    for(const [id,n] of Object.entries(breakfast.goods)) assert(inv.addItem(id,n));
    assert(game.trackMeal('breakfast'));
    const before=game.gold;
    assert(inv.removeItem('milk',inv.getItemCount('milk')));
    assert.equal(game.deliverMeal('breakfast'),0);
    assert.equal(game.gold,before);
    assert(inv.hasItems('bread',1));
    assert(inv.addItem('milk',1));
    assert.equal(game.deliverMeal('breakfast'),397);
    assert.equal(game.gold,before+397);
    assert.equal(game.business.completed,9);
    clock=SEASON_CYCLE_START_UTC;
    console.log('PASS business: legacy, seed cost, stock reservation, four seasons, rollover, reload, one payout, medals');
  }
  // Starter crops pay for the next seed. A slower crop can pay more per
  // visit but should not exceed wheat's throughput by more than 20%.
  const rates=['seedWheat','seedCorn','seedTomato'].map(id=>{
    const seed=ITEM_DB[id], crop=ITEM_DB[seed.cropId];
    const margin=crop.sellPrice*crop.harvestCount-ui.getSeedBuyPrice(seed);
    assert(margin>0);
    return margin*60/seed.growthTime;
  });
  assert(Math.max(...rates)<=Math.min(...rates)*1.2);
  console.log('PASS: starter net per plot-minute',rates);
  {
    const player=startGame(),land=LandSystem.getInstance(),mill=CraftSystem.getInstance();
    let finishes=0;bus.on('guideCompleted',()=>finishes++);
    assert.equal(inv.getItemCount('cropSpeedTicket'),4);
    const sow=id=>{assert(inv.removeItem('seedWheat',1));assert(land.plantCrop(id,'seedWheat'))};
    for(let i=0;i<4;i++){
      assert.equal(player.guideStep.action,'plant');
      assert(player.guideStep.title.includes(i+'/5'));sow(i);
      if(i===0){player.saveGame();player.loadGameData();assert.equal(player.guideStep.action,'plant')}
    }
    assert.match(player.guideStep.title,/4\/5/);
    player.saveGame();
    const preShovel=JSON.parse(storage.get('MoeFarm_Play_v1'));
    delete preShovel.guideShovel;
    storage.set('MoeFarm_Play_v1',JSON.stringify(preShovel));player.loadGameData();
    console.log('A6 migrated 4 crops, claimed gift, missing shovel field ->',player.guideStep.action,player.guideStep.title);
    assert.equal(player.guideStep.action,'plant');assert.match(player.guideStep.title,/4\/5/);
    assert.equal(inv.getItemCount('seedWheat'),6);assert(!player.claimStarterGift());
    sow(4);assert.equal(player.guideStep.action,'shovel');assert.equal(player.guideStep.practicePlot,4);
    player.saveGame();player.loadGameData();assert.equal(player.guideStep.practicePlot,4);
    const demo={demolitionMode:true,landTiles:[],closeSeedBubble(){},refreshLandBlock(){},toast(){},setShovelMode(on){this.demolitionMode=on}};
    actions.handleLandClick(demo,0);assert.equal(land.getBlock(0).cropType,'wheat');
    actions.handleLandClick(demo,4);assert.equal(land.getBlock(4).state,'empty');assert(!demo.demolitionMode);
    assert.equal(land.getAllBlocks().filter(b=>b.cropType==='wheat').length,4);
    assert.equal(inv.getItemCount('seedWheat'),5);assert.equal(inv.getItemCount('wheat'),0);
    player.saveGame();player.loadGameData();assert.equal(player.guideStep.action,'harvest');
    const finishedDemo=JSON.parse(storage.get('MoeFarm_Play_v1'));
    assert.equal(finishedDemo.guideShovel,-2);
    delete finishedDemo.guideShovel;
    storage.set('MoeFarm_Play_v1',JSON.stringify(finishedDemo));player.loadGameData();
    assert.equal(player.guideStep.action,'harvest');
    console.log('PASS A6 shovel: 5 planted, reload, reject plot 0, remove only extra plot 4, 4 wheat remain, no refund, no repeat');
    const speed=mods.MainUICropSpeedUp,originalSpeed=speed.showCropMaturityDialog;
    let opts;
    const guided={farmGuide:{showingInstructions:()=>true,allowsLand:()=>true}};
    const plantedAt=clock;
    try {
      speed.showCropMaturityDialog=(_,o)=>{opts=o};
      player.diamond=1;actions.handleLandClick(guided,0);assert(opts.ticketOnly);
      const history=player.guideDone;
      player.guideDone=null;actions.handleLandClick({},0);assert(!opts.ticketOnly);
      player.guideDone=history;player.diamond=0;
    for(let i=0;i<4;i++){
      assert.equal(player.guideStep.action,'harvest');
      assert.match(player.guideStep.message,/加速券/);
      actions.handleLandClick(guided,i);
      assert(opts.ticketOnly);assert.equal(inv.getItemCount('cropSpeedTicket'),4-i);
      assert(opts.useTicket());assert(!opts.useTicket());
      assert.equal(inv.getItemCount('cropSpeedTicket'),3-i);
      assert(!player.useGuideTicket(i));
      assert.equal(land.getBlock(i).state,'harvesting');
      if(i===0){player.saveGame();player.loadGameData();assert.equal(inv.getItemCount('cropSpeedTicket'),3)}
      assert.equal(land.harvestCrop(i),'wheat');inv.addItem('wheat',1);
    } }finally{speed.showCropMaturityDialog=originalSpeed}
    assert.equal(clock,plantedAt);assert.equal(player.diamond,0);
    console.log('PASS A6 starter coupons: 4 immediate maturities, no time advance, 0 diamonds, no double debit or regrant on reload');
    assert.equal(player.guideStep.action,'sell');
    assert(player.catalogPending.includes('wheat'));
    player.saveGame();player.loadGameData();assert(player.catalogPending.includes('wheat'));
    player.acknowledgeCatalog(['wheat']);player.saveGame();player.loadGameData();
    assert(!player.catalogPending.includes('wheat')&&player.hasDiscoveredItem('wheat'));
    assert(inv.sellItem('wheat',1,g=>player.applySaleGold(g)));assert.equal(inv.getItemCount('wheat'),3);
    assert.equal(player.guideStep.action,'buy');shop.buySeed(ui,ITEM_DB.seedWheat);
    assert.equal(player.guideStep.action,'craft');assert(mill.startCraft('R001')>=0);
    assert(player.guideStep.waiting);
    const craftId=mill.getAllActiveCrafts()[0].craftId;
    assert(mill.useSpeedTicket(craftId));assert(!mill.useSpeedTicket(craftId));
    assert.equal(inv.getItemCount('speedTicket'),0);assert.equal(inv.getItemCount('flour'),1);
    assert.equal(player.guideStep.action,'deliver');
    const ticket=player.getFarmOrders().find(o=>o.itemId==='flour'&&o.count===1);
    assert(player.completeFarmOrder(ticket.id)>0);
    assert.equal(inv.getItemCount('flour'),0);assert.equal(player.guideStep.action,'catalog');
    player.saveGame();player.loadGameData();assert.equal(player.guideStep.action,'catalog');
    player.acknowledgeCatalog(['flour']);assert.notEqual(player.guideStep.action,'catalog');
    console.log('PASS guide: flour crafted -> delivered without interruption -> book after reload with 0 flour -> tasks');
    for(let i=0;i<5;i++)sow(i);
    assert.equal(player.guideStep.action,'claim');assert(player.claimTask('main_plant_wheat'));
    assert(!player.guideStep?.action);
    player.advanceGuide('claim');player.saveGame();player.loadGameData();
    assert.equal(finishes,1);assert.equal(inv.getItemCount('cropSpeedTicket'),0);
    const partial=startGame(),partialLand=LandSystem.getInstance();
    for(const id of [0,1,2,3]){assert(partialLand.plantCrop(id,'seedWheat'));inv.removeItem('seedWheat',1)}
    clock+=31000;partialLand.update(1);
    assert.equal(partialLand.harvestCrop(0),'wheat');inv.addItem('wheat',1);
    partial.saveGame();const oldPartial=JSON.parse(storage.get('MoeFarm_Play_v1'));delete oldPartial.guideShovel;
    storage.set('MoeFarm_Play_v1',JSON.stringify(oldPartial));partial.loadGameData();
    assert.equal(partial.guideStep.action,'plant');
    assert(partialLand.plantCrop(0,'seedWheat'));inv.removeItem('seedWheat',1);
    assert.equal(partial.guideStep.practicePlot,0);assert(partialLand.removeCrop(0));
    assert.equal(partial.guideStep.action,'harvest');
    assert.equal(inv.getItemCount('wheat'),1);
    console.log('PASS old save partial: 1 harvested + 3 on field -> extra on plot 0 -> remove -> resume');
    const legacy=startGame();
    for(const action of ['plant','harvest','sell','buy'])legacy.advanceGuide(action);
    legacy.saveGame();legacy.loadGameData();
    assert.equal(legacy.guideStep.action,'plant');assert.match(legacy.guideStep.title,/0\/3/);
    const old=JSON.parse(storage.get('MoeFarm_Play_v1'));
    old.inventory=old.inventory.filter(s=>!['cropSpeedTicket','speedTicket'].includes(s.itemId));delete old.starterGift;
    delete old.guideTicketBalance;old.guideDone=['plant'];
    storage.set('MoeFarm_Play_v1',JSON.stringify(old));legacy.loadGameData();assert(legacy.claimStarterGift());assert.equal(inv.getItemCount('seedWheat'),10);
    assert.equal(inv.getItemCount('cropSpeedTicket'),4);
    legacy.saveGame();legacy.loadGameData();assert.equal(inv.getItemCount('cropSpeedTicket'),4);
    old.guideDone=null;storage.set('MoeFarm_Play_v1',JSON.stringify(old));legacy.loadGameData();
    assert.equal(inv.getItemCount('cropSpeedTicket'),0);
    console.log('PASS A6 starter gift migration: old first steps once, skipped save untouched');
    console.log('PASS A6: four sow, four collect, sell one, three to flour, deliver, ten planted, claim; short old save resumes');
  }
  const f=startGame(), field=LandSystem.getInstance();
  const label={}, nodes={FarmGuide:{},FarmTitle:{active:true},SeasonLabel:{}};
  const originals={...nodes};
  let refreshes=0, dialog, updated=[];
  const screen={...ui,topBar:{getChildByName:key=>nodes[key]},
    farmGuide:{show(step){nodes.FarmGuide.active=!!step;label.string=step?.title;assert(nodes.FarmTitle.active)}},
    ownedPlantableCrops:()=>actions.ownedPlantableCrops(screen),
    showDialog:(title,msg,buttons)=>dialog=buttons,
    refreshLandBlock:id=>updated.push(id),animatePlanting(){},closeSeedBubble(){},pulseShopEntry(){}};
  const render=()=>{refreshes++;refreshGuide(screen)};
  bus.on('guideChanged',render);render();
  assert.match(label.string,/1\/7/);
  const offer=id=>{dialog=null;actions.openSeedBubble(screen,id);return dialog?.[1].cb};
  inv.slots=[];f.gold=0;
  f.saveGame();f.loadGameData();
  const stale=offer(1),accept=offer(0);
  accept();accept();stale();
  assert.deepEqual(updated,[0]);
  assert.equal(inv.getItemCount('seedWheat'),0);
  assert.equal(offer(1),undefined);
  assert.match(label.string,/2\/7/);
  f.saveGame();f.loadGameData();
  assert.match(f.guideStep.title,/2\/7/);
  assert.equal(offer(1),undefined);
  clock+=30000;field.update(1);
  assert.equal(field.harvestCrop(0),'wheat');inv.addItem('wheat',1);
  assert.equal(offer(1),undefined);
  assert(inv.sellItem('wheat',1,g=>f.applySaleGold(g)));assert.equal(f.gold,10);
  assert.equal(offer(1),undefined);
  shop.buySeed(screen,ITEM_DB.seedWheat);assert.equal(f.gold,5);
  assert(inv.removeItem('seedWheat',1));assert(field.plantCrop(0,'seedWheat'));
  assert.match(label.string,/0\/3/); // The fifth step needs wheat, not an empty workshop.
  assert.equal(f.guideStep.action,'harvest');
  assert.equal(refreshes,5);
  console.log('PASS: recovery 0 -> wheat -> 10 -> 5 + replanted, replay and stale dialog blocked; reload persists');
  const order=f.getFarmOrders().find(o=>o.itemId==='flour');
  assert.equal(f.completeFarmOrder(order.id),0);
  for(let i=1;i<=9;i++){
    clock+=30000;field.update(1);
    assert.equal(field.harvestCrop(0),'wheat');inv.addItem('wheat',1);
    if(i===9)break;
    if(f.gold<5)assert(inv.sellItem('wheat',1,g=>f.applySaleGold(g)));
    shop.buySeed(screen,ITEM_DB.seedWheat);
    assert(inv.removeItem('seedWheat',1));assert(field.plantCrop(0,'seedWheat'));
  }
  assert(f.claimTask('main_plant_wheat'));assert.equal(inv.getItemCount('cookie'),0);
  assert(CraftSystem.getInstance().startCraft('R001')>=0);
  clock+=10000;CraftSystem.getInstance().update(1);
  assert.match(label.string,/6\/7/);
  assert.equal(f.completeFarmOrder(order.id),order.gold);
  assert.equal(f.guideStep,null);assert.equal(nodes.FarmGuide.active,false);assert(nodes.FarmTitle.active);
  for(const key in nodes)assert.equal(nodes[key],originals[key]);
  assert.equal(refreshes,8);
  f.addExperience(4000);const threshold=f.nextLevelExp;
  f.saveGame();f.loadGameData();assert.equal(f.guideStep.buildingId,'chickenCoop');assert.equal(f.nextLevelExp,threshold);
  refreshGuide(screen);assert.match(label.string,/鸡舍/);
  inv.addItem('chickenCoop',1);assert.match(f.guideStep.message,/背包/);
  const tile=field.getBuildingSlots().find(s=>s.state==='empty'&&field.isPastureSlotUnlocked(s.id)).id;
  assert(field.occupyBuildingSlot(tile,'chickenCoop'));
  assert.equal(refreshes,9);assert.match(label.string,/牛棚/);
  f.acknowledgeBuilding('chickenCoop');assert.equal(refreshes,9);
  screen.activeWorld='pasture';refreshGuide(screen);assert(nodes.FarmGuide.active);assert.match(label.string,/牛棚/);
  screen.activeWorld='farm';refreshGuide(screen);assert(nodes.FarmGuide.active);
  for(const key in nodes)assert.equal(nodes[key],originals[key]);
  const guide=startGame(),plots=LandSystem.getInstance();
  assert(plots.occupyBuildingSlot(tile,'barn'));
  assert.match(guide.guideStep.title,/1\/7/);
  for(const key of ['plant','harvest','sell','buy','craft','deliver','claim'])guide.advanceGuide(key);
  const seen=[];
  for(let level=1;level<=18;level++){
    if(level>1)guide.addExperience(guide.nextLevelExp-guide.experience);
    while(guide.guideStep){
      const {buildingId:id,title,message}=guide.guideStep;
      assert.equal(ITEM_DB[id].unlockLevel,level);
      assert(!seen.includes(id));seen.push(id);
      assert(title.length<=16);assert(message.split('\n').every(line=>line.length<=17));
      guide.saveGame();guide.loadGameData();assert.equal(guide.guideStep.buildingId,id);
      guide.acknowledgeBuilding(id);guide.acknowledgeBuilding(id);
    }
    guide.saveGame();guide.loadGameData();assert.equal(guide.guideStep,null);
  }
  assert.deepEqual(seen,['chickenCoop','warehouse','house','well','garden','fourSeasonGreenhouse','beehive']);
  console.log('PASS A6: early barn, gap levels, two Lv15 tips, stale dialog, reload, pasture visibility, stable header');
  const chapter=startGame();
  for(const key of ['plant','harvest','sell','buy','craft','deliver','claim'])chapter.advanceGuide(key);
  while(chapter.playerLevel<5)chapter.addExperience(chapter.nextLevelExp-chapter.experience);
  assert(!chapter.pastureUnlocked&&!chapter.guideStep);
  chapter.addExperience(chapter.nextLevelExp-chapter.experience);
  assert(chapter.pastureUnlocked);assert.equal(chapter.guideStep.chapter,'shop');
  const coopSlot=chapter.guideStep.slotId, chapterLand=LandSystem.getInstance(), balance=chapter.gold;
  const coopPrice=ui.getSeedBuyPrice(ITEM_DB.chickenCoop);
  assert.equal(coopPrice,120);
  chapter.gold=coopPrice-1;chapter.deferCoopGuide();chapter.saveGame();chapter.loadGameData();
  assert(chapter.coopDeferred&&!chapter.coopReminder);assert.equal(chapter.guideStep,null);
  chapter.resumeCoopGuide();assert.equal(chapter.guideStep,null);
  const marker={active:false};let notices=0;
  const reminderUI={activeWorld:'farm',farmGuide:{show(step){assert.equal(step,null)}},
    worldSwitchButton:{getChildByName:key=>key==='CoopReminder'?marker:null},toast(){notices++}};
  refreshGuide(reminderUI);assert(!marker.active);
  chapter.addGold(1);refreshGuide(reminderUI);refreshGuide(reminderUI);
  assert(marker.active);assert.equal(notices,1);assert(chapter.coopReminder);assert.equal(chapter.guideStep,null);
  chapter.spendGold(1);refreshGuide(reminderUI);assert(!marker.active);assert(!chapter.coopReminder);chapter.addGold(1);
  chapter.resumeCoopGuide();assert.equal(chapter.guideStep.chapter,'shop');
  assert(!chapter.placeGuideCoop(coopSlot,'buy'));assert(!chapter.placeGuideCoop(coopSlot,'bag'));
  assert.equal(chapter.gold,120);
  shop.buySeed(ui,ITEM_DB.chickenCoop);shop.buySeed(ui,ITEM_DB.chickenCoop);
  assert.equal(chapter.gold,0);assert.equal(inv.getItemCount('chickenCoop'),1);
  chapter.saveGame();chapter.loadGameData();assert.equal(chapter.guideStep.chapter,'place');
  assert(!chapter.placeGuideCoop(coopSlot+1,'bag'));
  const occupy=chapterLand.beginConstruction;chapterLand.beginConstruction=()=>false;
  assert(!chapter.placeGuideCoop(coopSlot,'bag'));assert.equal(inv.getItemCount('chickenCoop'),1);
  chapterLand.beginConstruction=occupy;
  assert(chapter.placeGuideCoop(coopSlot,'bag'));assert(!chapter.placeGuideCoop(coopSlot,'bag'));
  assert.equal(chapter.gold,0);assert.equal(inv.getItemCount('chickenCoop'),0);
  assert(chapter.guideStep.waiting);
  assert(!chapterLand.getBuildingProduction(coopSlot));
  chapter.saveGame(); clock+=4999; chapter.loadGameData();
  assert(chapterLand.getBuildingSlot(coopSlot).construction);
  clock++; chapterLand.finishConstruction();
  assert.equal(chapter.guideStep.chapter,'egg');
  assert(chapterLand.getLivestockSlotProduction(coopSlot,0).active);
  assert.equal(chapter.gold,0);
  assert.equal(chapter.animalQuote(coopSlot,0,1).cost,30);
  chapter.saveGame();
  const oldPending=JSON.parse(storage.get('MoeFarm_Play_v1'));
  oldPending.buildingSlots.find(s=>s.id===coopSlot).livestockSlots[0].hiredUntil=0;
  storage.set('MoeFarm_Play_v1',JSON.stringify(oldPending));chapter.loadGameData();
  assert.equal(chapter.gold,0);assert.equal(chapter.guideStep.chapter,'egg');
  assert.equal(chapterLand.getLivestockSlots(coopSlot)[0].hiredUntil,clock+86400000);
  assert(chapter.beginGuideArrival(coopSlot));assert(!chapter.beginGuideArrival(coopSlot));
  chapter.saveGame();chapter.loadGameData();assert(!chapter.beginGuideArrival(coopSlot));
  assert.equal(chapter.guideStep.chapter,'egg');assert.equal(chapter.guideStep.slotId,coopSlot);
  assert.equal(chapterLand.getLivestockSlotProduction(coopSlot,0).producedCount,1);
  let finishes=0;bus.on('pastureChapterComplete',()=>finishes++);
  assert.equal(chapterLand.collectLivestockSlotProduct(coopSlot,0).count,1);
  assert(!chapterLand.collectLivestockSlotProduct(coopSlot,0));assert.equal(finishes,1);
  chapter.saveGame();chapter.loadGameData();assert.equal(chapter.guideStep,null);
  chapter.addExperience(chapter.nextLevelExp-chapter.experience);
  assert.equal(chapter.guideStep.buildingId,'barn');
  console.log('PASS chapter: Lv5 lock, Lv6 defer/save/resume at 120, shop only, inventory rollback, no duplicate, saved first egg, completion once, Lv7 barn');
  {
    const testFarm=startGame();testFarm.skipGuide();
    const oldOn=bus.on,oldToast=mods.MainUIDialogs.showStyledToast,oldNode=mods.cc.Node;
    const notices=[],pending=[],handlers={};
    mods.cc.Node={EventType:{NODE_DESTROYED:'destroy'}};
    mods.MainUIDialogs.showStyledToast=(_,text,id)=>notices.push([text,id]);
    bus.on=(name,fn)=>{handlers[name]=fn};
    try {
      mods.MainUIEvents.bindEvents({node:{isValid:true,once(){}},refreshLevel(){},scheduleOnce(fn){pending.push(fn)}});
      bus.on=oldOn;bus.on('levelUp',handlers.levelUp);
      while(testFarm.playerLevel<5)testFarm.addExperience(testFarm.nextLevelExp-testFarm.experience);
      assert.equal(pending.length,0);
      testFarm.addExperience(testFarm.nextLevelExp-testFarm.experience);
      assert.equal(pending.length,1);pending.shift()();
      assert.equal(notices[0][1],'PastureUnlocked');assert.match(notices[0][0],/牧场已解锁.*前往牧场/s);
      testFarm.addExperience(testFarm.nextLevelExp-testFarm.experience);
      assert.equal(pending.length,0);assert.equal(notices.length,1);
      console.log('PASS Lv6 unlock notice: real level event, guide skipped, no notices at Lv5 or Lv7');
    } finally {bus.on=oldOn;mods.MainUIDialogs.showStyledToast=oldToast;mods.cc.Node=oldNode;}
  }
  const skip=startGame();skip.skipGuide();skip.addExperience(4000);skip.saveGame();skip.loadGameData();
  assert.equal(skip.guideStep.chapter,'shop');
  skip.skipGuide();assert.equal(skip.guideStep.buildingId,'barn');
  skip.saveGame();skip.loadGameData();assert.equal(skip.guideStep.buildingId,'barn');
  const migrated=JSON.parse(storage.get('MoeFarm_Play_v1'));migrated.guideDone=null;migrated.playerLevel=6;
  storage.set('MoeFarm_Play_v1',JSON.stringify(migrated));skip.loadGameData();
  assert.equal(skip.guideStep.chapter,'shop');const goldBeforeCoop=skip.gold;
  inv.addItem('chickenCoop',1);assert(!skip.placeGuideCoop(skip.guideStep.slotId,'buy'));
  assert(skip.placeGuideCoop(skip.guideStep.slotId,'bag'));
  clock+=5000;LandSystem.getInstance().finishConstruction();
  assert.equal(skip.gold,goldBeforeCoop);assert.equal(inv.getItemCount('chickenCoop'),0);
  skip.skipGuide();assert.equal(skip.guideStep,null);skip.saveGame();skip.loadGameData();
  assert.equal(skip.guideStep,null);
  skip.addExperience(skip.nextLevelExp-skip.experience);assert.equal(skip.guideStep.buildingId,'barn');
  console.log('PASS scoped skip: Lv6 old null restored, coop once, skip egg persists, Lv7 barn');
  const old=JSON.parse(storage.get('MoeFarm_Play_v1'));delete old.guideDone;
  storage.set('MoeFarm_Play_v1',JSON.stringify(old));skip.loadGameData();assert.equal(skip.guideStep,null);
  console.log('PASS: guide real events, early claim, 8 renders incl initial, same header nodes, finish/skip/legacy and XP reload');
} finally {Date.now=realNow;}

{
  const day=86400000;let now=SEASON_CYCLE_START_UTC;Date.now=()=>now;
  try {
    const farm=startGame(), land=LandSystem.getInstance();farm.gold=3000;
    const [coop,barn,dest]=land.getBuildingSlots().filter(b=>land.isPastureSlotUnlocked(b.id)).map(b=>b.id);
    assert(land.occupyBuildingSlot(coop,'chickenCoop'));assert(land.occupyBuildingSlot(barn,'barn'));
    assert.equal(farm.gold,3000);
    for (const id of [coop,barn]){
      const slots=land.getLivestockSlots(id);
      assert.equal(slots[0].hiredUntil,now+day);assert(!slots[1].hiredUntil);
    }
    now+=day;
    for (const id of [coop,barn]) {
      assert(land.collectLivestockSlotProduct(id,0));assert(!land.getBuildingProduction(id));
    }
    assert(!land.feedLivestockSlot(barn,0,'wheat'));assert(!land.finishLivestockProduction(coop,0));
    assert.equal(farm.animalQuote(coop,1,1).cost,30);assert(!farm.animalQuote(coop,0,2));
    assert(!farm.animalQuote(coop,0,3));assert(!farm.animalQuote(barn,0,7));
    assert.equal(farm.animalQuote(coop,0,1).cost,30);assert.equal(farm.animalQuote(barn,0,1).cost,60);
    hire(farm,coop);hire(farm,barn);hire(farm,barn,1);
    const end=now+day;now=end-12000;
    assert.equal(land.collectLivestockSlotProduct(coop,0).count,5);
    farm.saveGame();now+=7*day;farm.loadGameData();
    const state=()=>land.getLivestockSlotProduction(coop,0);
    assert(!state().active&&!state().ready);assert.equal(state().remaining,288);
    assert(!land.groomLivestockCow(barn,0));assert(!land.getLivestockSpeedUpProgress(coop,0));
    assert(land.collectLivestockSlotProduct(barn,0));assert(!land.collectLivestockSlotProduct(barn,0));
    hire(farm,coop);assert.equal(state().remaining,288);now+=288000;assert.equal(state().producedCount,1);
    const q=farm.animalQuote(barn,-1,1);assert.equal(q.cost,120);
    const saved=farm.gold;farm.gold=119;assert(!farm.hireAnimals(barn,-1,1,q.key));
    assert.equal(farm.gold,119);farm.gold=saved;hire(farm,barn,-1,1);
    assert.equal(farm.gold,saved-120);assert(!land.getLivestockSlotProduction(barn,0).ready);
    assert(land.getLivestockSlotProduction(barn,1).ready);
    const until=state().hiredUntil;hire(farm,coop,0,1);assert.equal(state().hiredUntil,until+day);
    assert(land.moveAnimalBuilding(coop,dest));farm.saveGame();farm.loadGameData();
    assert.equal(land.getLivestockSlots(dest)[0].hiredUntil,until+day);
    const key='MoeFarm_Play_v1',old=JSON.parse(storage.get(key));delete old.firstHenHired;
    for(const b of old.buildingSlots) for(const m of b.livestockSlots||[]){delete m.hiredUntil;if(b.id===dest && m.id>0)m.unlocked=false;}
    storage.set(key,JSON.stringify(old));farm.loadGameData();const grace=now+7*day;
    assert.equal(land.getLivestockSlots(dest)[0].hiredUntil,grace);
    assert.equal(land.getLivestockSlots(dest)[1].hiredUntil,0);assert(land.getLivestockSlots(dest)[1].unlocked);
    now+=day;farm.loadGameData();assert.equal(land.getLivestockSlots(dest)[0].hiredUntil,grace);
    const v1=JSON.parse(storage.get(key)),hen=v1.buildingSlots.find(b=>b.id===dest).livestockSlots[0];
    delete hen.eggClockV2;hen.lastCollectTime=now-75000;
    storage.set(key,JSON.stringify(v1));farm.loadGameData();
    for(let i=0;i<2;i++){
      const converted=land.getLivestockSlotProduction(dest,0);
      assert.equal(converted.producedCount,2);assert.equal(converted.remaining,150);
      farm.loadGameData();
    }
    console.log('PASS egg migration: old 75s -> two eggs + half interval on two loads');
    console.log('PASS contracts: prices, idle, stale clicks, expired collect, 7d offline frozen 12s, resume, early and bulk, move, legacy grace once');
  } finally {Date.now=realNow}
}
// Growth regression: deterministic rolls are injected only in this harness.
{
  let clock=SEASON_CYCLE_START_UTC;
  Date.now=()=>clock;
  const noop=()=>{};
  const place=(land,id)=>{
    const pad=land.getBuildingSlots().find(s=>s.state==='empty'&&land.isPastureSlotUnlocked(s.id));
    assert(land.occupyBuildingSlot(pad.id,id));return pad.id;
  };
  try {
    {
      const player=startGame(), plots=LandSystem.getInstance();
      const index=plots.getNextUnlockBlockId(), before=plots.getUnlockedCount();
      let buttons;
      const screen={constructor:{LAND_COLS:3,LAND_ROWS:5},getNextLandUnlockLevel:()=>1,itemName:id=>id,
        toast:noop,refreshTopBar:noop,animateUnlockLand:noop,
        showDialog:(_,msg,options)=>{assert(msg.includes(String(game.LAND_UNLOCK_GOLD[plots.getUnlockedCount()-before])));buttons=options}};
      player.gold=0;
      actions.handleLockedLandClick(screen,index);buttons[1].cb();
      assert.equal(plots.getUnlockedCount(),before);
      player.gold=300;
      actions.handleLockedLandClick(screen,index);buttons[0].cb();
      assert.equal(player.gold,300);assert.equal(plots.getUnlockedCount(),before);
      actions.handleLockedLandClick(screen,index);buttons[1].cb();buttons[1].cb();
      assert.equal(plots.getUnlockedCount(),before+1);assert.equal(player.gold,300-game.LAND_UNLOCK_GOLD[0]);
      player.gold=5000;
      for(let i=1;i<game.MAX_LAND-before;i++){
        const gold=player.gold;
        assert(game.LAND_UNLOCK_GOLD[i]>game.LAND_UNLOCK_GOLD[i-1]);
        actions.handleLockedLandClick(screen,plots.getNextUnlockBlockId());buttons[1].cb();
        assert.equal(player.gold,gold-game.LAND_UNLOCK_GOLD[i]);
      }
      const well=place(plots,'well'), stored=inv.getItemCount('water');
      const rooms=load('ui/mainui/rooms/MainUIProductionRooms');
      const shared=mods.MainUILandShared, original=shared.isLivestockBuilding;
      shared.isLivestockBuilding=()=>false;
      clock+=1501000;
      const batch=plots.getBuildingProduction(well).count;assert(batch>0);
      rooms.handleOccupiedBuilding(screen,well);
      assert.equal(inv.getItemCount('water'),stored+batch);
      screen.pastureTiles=[];
      actions.collectAllPastureProducts(screen);
      assert.equal(inv.getItemCount('water'),stored+batch);
      clock+=1501000;
      actions.collectAllPastureProducts(screen);actions.collectAllPastureProducts(screen);
      assert.equal(inv.getItemCount('water'),stored+2*batch);
      shared.isLivestockBuilding=original;
      console.log('PASS paid land confirmation, single and bulk well storage');
    }
    const farm=startGame(), field=LandSystem.getInstance();
    Object.assign(mods.MainUILandView,{animateHarvest:(ui,id,n,cb)=>cb(),updateHarvestAllButton:noop});
    mods.MainUIRewardAnimation.animateCropIconToInventory=()=>true;
    const screen={refreshLand:noop,refreshTopBar:noop,toast:noop};
    for(let i=0;i<3;i++)assert(field.plantCrop(i,'seedWheat'));
    clock+=31000;field.update(1);
    farm.doubleHarvestCharges=1;
    const draws=[0,0,0.00005,0.02,0.0005,0.9];
    const next=farm.growthRoll;
    farm.growthRoll=()=>draws.shift();
    actions.harvestAllMatureCrops(screen);
    actions.harvestAllMatureCrops(screen);
    assert.equal(draws.length,0);
    assert.equal(farm.cropRecord('wheat').count,3);
    assert.equal(inv.getItemCount('wheat'),4);
    for(const item of ['luckyStar','jade','mysteryBox'])assert.equal(farm.dropCount(item),1);
    assert.equal(farm.cropRecord('wheat').best,'传说');
    farm.growthRoll=next;
    const oldPremium=inv.premiumShare('wheat',4);
    assert.equal(oldPremium,45);
    assert(inv.depositWarehouse('wheat',2));farm.saveGame();
    const savedRng=farm.growthRoll();farm.loadGameData();
    assert.equal(farm.growthRoll(),savedRng);assert.equal(farm.dropCount('jade'),1);
    assert.equal(farm.cropRecord('wheat').count,3);
    assert(inv.withdrawWarehouse([{itemId:'wheat',count:2}]));
    assert.equal(inv.premiumShare('wheat',4),oldPremium);
    const quote=inv.premiumShare('wheat',1);
    let paid=0;
    assert(inv.sellSlotItem(inv.slots.findIndex(s=>s.itemId==='wheat'),1,v=>paid=v));
    assert.equal(paid,10+quote);
    assert(CraftSystem.getInstance().startCraft('R001')>=0);
    assert.equal(inv.premiumShare('wheat',3),0);
    farm.growthRoll=()=>0;clock+=11000;CraftSystem.getInstance().update(1);CraftSystem.getInstance().update(1);
    assert.equal(farm.dropCount('jade'),2);
    console.log('PASS: sweep x3, repeated tap, double charge, all rare outcomes, highest grade, warehouse/save/RNG, sale and flour consume premium, craft once');
    const glass=place(field,'fourSeasonGreenhouse');
    const slot=field.getGreenhouseBlocksForBuilding(glass).find(s=>s.greenhouseUnlocked);
    assert(field.plantGreenhouseCrop(slot.id,'seedWheat'));
    clock+=31000;field.update(1);
    assert.equal(field.harvestGreenhouseCrop(slot.id),'wheat');
    farm.storeHarvest('wheat','greenhouse');
    assert.equal(field.harvestGreenhouseCrop(slot.id),null);
    assert.equal(farm.cropRecord('wheat').count,4);
    assert.equal(farm.dropCount('jade'),3);
    const check=startGame(),plots=LandSystem.getInstance();
    check.growthRoll=()=>0;
    const chicken=place(plots,'chickenCoop'),barn=place(plots,'barn'),garden=place(plots,'garden'),well=place(plots,'well');
    hire(check,chicken);hire(check,barn);
    assert(plots.plantFlowerHouseSlot(garden,0,'flower'));
    clock+=1501000;
    assert(plots.collectLivestockSlotProduct(chicken,0));assert.equal(check.dropCount('jade'),5);
    assert(plots.collectLivestockSlotProduct(barn,0));assert(plots.collectFlowerHouseSlot(garden,0));
    assert(plots.storeReadyWellWater(well));assert(!plots.storeReadyWellWater(well));
    assert.equal(check.dropCount('jade'),8);
    assert(!check.upgradeFacility('beehive',1));
    check.gold=100;assert(!check.upgradeFacility('barn',1));assert.equal(check.gold,100);
    inv.addItem('wheat',20);check.gold=99;assert(!check.upgradeFacility('barn',1));
    assert.equal(inv.getItemCount('wheat'),20);check.gold=1500;
    for(let level=1;level<=4;level++){
      assert(check.upgradeFacility('barn',level));
      assert(!check.upgradeFacility('barn',level));
    }
    assert(!check.upgradeFacility('barn',5));assert.equal(check.gold,0);
    assert.equal(check.business.total.cash.升级,-1500);
    assert.equal(inv.getItemCount('wheat'),0);
    for(let i=0;i<5;i++){
      clock+=151000;
      const product=plots.collectLivestockSlotProduct(barn,0);
      inv.addItem(product.itemId,product.count);
      if(i===1){check.saveGame();check.loadGameData()}
    }
    assert.equal(inv.getItemCount('milk'),12);assert.equal(check.facilityInfo('barn').level,5);
    const hiveGame=startGame(),hiveLand=LandSystem.getInstance(),hive=place(hiveLand,'beehive');
    hiveGame.growthRoll=()=>0;
    hiveLand.getBuildingSlot(hive).beehiveBottleFill=hiveLand.getBeehiveBottle(hive).capacity;
    assert(hiveLand.collectBeehiveBottle(hive));assert(!hiveLand.collectBeehiveBottle(hive));
    assert.equal(hiveGame.dropCount('jade'),1);
    console.log('PASS: greenhouse, chicken 5 intervals, barn, garden, well, honey bottle; upgrade failures, stale level, cap, carry after reload: 10 milk + 2');
    class Card {
      setContentSize(width,height){this.width=width;this.height=height}
      constructor(name){this.name=name;this.children=[];this.isValid=true}
      setPosition(x,y){this.x=x;this.y=y}
      addChild(n){this.children.push(n)}
      addComponent(t){return t===mods.cc.Graphics ? (this.art=new t()) : {node:this,setContentSize:this.setContentSize.bind(this)}}
      getComponent(){return this}
      on(key,fn){this[key]=fn}
    }
    Card.EventType={TOUCH_END:'tap'};
    Object.assign(mods.cc,{Node:Card,Label:{HorizontalAlign:{CENTER:1},VerticalAlign:{CENTER:1}},Color:class{}});
    mods.cc.Graphics=class {
      clear(){this.arrow=false;this.redraws=(this.redraws||0)+1}
      circle(){} fill(){} stroke(){} rect(){} moveTo(){} lineTo(){this.arrow=true}
    };
    mods.cc.Label.Overflow={SHRINK:1};
    const catalog=load('ui/mainui/panels/MainUICatalogPanel');
    hiveGame.syncDiscoveredItems();
    let choices;
    const cardUI={applyUiIcon:(key,n)=>n.image=key,itemName:id=>ITEM_DB[id].name,catalogLevel:()=>1,createItemIcon:id=>new Card(id),
      makeLabel:(string,size,color,bold,x,y)=>Object.assign(new Card('label'),{string,x,y}),
      showDialog:(title,msg,buttons)=>choices=buttons,toast:noop};
    const oldTween=mods.cc.tween,oldView=mods.cc.view,oldVec=mods.cc.Vec3;
    Object.assign(Card.prototype,{setScale:noop,getChildByName(name){return this.children.find(c=>c.name===name&&c.isValid)},
      removeFromParent:noop,destroy(){this.isValid=false}});
    mods.cc.view={getVisibleSize:()=>({width:360,height:645})};mods.cc.Vec3={ONE:{}};
    const oldButton=mods.cc.Button;
    mods.cc.Button=class {static EventType={CLICK:'click'}};
    const fades=[];
    const delays=[];let pulses=0;
    mods.cc.tween=target=>({bindNodeState(){return this},delay(t){if(target?.node?.name?.startsWith("NewCard_"))delays.push(t);return this},
      repeatForever(){pulses++;return this},to(){return this},call(f){fades.push(f);return this},start:noop});
    const q=new Card('quest'),persist=new Card('Body');q.addChild(persist);
    q.position={x:0,y:-55};
    let iconsCreated=0;
    const source={...cardUI,createItemIcon:id=>{iconsCreated++;return new Card(id)},panels:{quest:q},applyUiIcon:(key,n)=>n.artKey=key};
    const backlog=hiveGame.catalogPending;
    hiveGame.catalogPending=['seedWheat','wheat','flour','speedTicket','cropSpeedTicket'];
    catalog.showCatalogDiscoveries(source);catalog.showCatalogDiscoveries(source);
    const pop=q.getChildByName('CatalogReveal'),cards=pop.getChildByName('NewCards');
    assert.equal(persist.active,false);assert.equal(cards.children.length,8);assert.equal(q.children.length,2);
    assert.equal(pop.y+q.position.y,0);assert.deepEqual(delays.map(x=>Math.round(x*100)),[0,14,28,42]);
    assert.equal(pulses,4);assert.deepEqual(cards.children.slice(4).map(n=>n.artKey),[0,1,2,3].map(i=>'rewardStars'+i));
    assert.deepEqual(cards.children.slice(0,4).map(n=>[n.x,n.y]),[[-64,80],[64,80],[-64,-80],[64,-80]]);
    for(const c of cards.children.slice(0,4)){
      assert.equal(c.artKey,'catalogPaperCard');assert.equal(c.children.length,2);
      assert.equal(c.children[1].string,ITEM_DB[c.children[0].name].name);

    }
    const continueHint=pop.getChildByName('ContinueDiscoveries'),readAll=pop.getChildByName('ReadAllDiscoveries');
    assert.equal(continueHint.string,'点击继续查看　还有 1 件');assert.equal(continueHint.y,-199);assert.equal(readAll.y,-241);
    continueHint.click({propagationStopped:true});continueHint.click({propagationStopped:true});
    assert.equal(hiveGame.catalogPending.length,5);
    fades.splice(0).forEach(f=>f());
    assert.equal(hiveGame.catalogPending.length,1);assert(!readAll.active);
    assert.equal(continueHint.string,'点击继续');assert.equal(pop.getChildByName('ContinueDiscoveries'),continueHint);
    fades.splice(0).forEach(f=>f());assert(pop.isValid);
    continueHint.click({propagationStopped:true});continueHint.click();
    console.log('PASS catalog controls: stopped touch, two early clicks coalesced, 4+1, same continue node, last click closes, y=-199/-241');
    assert(!pop.isValid&&persist.active&&q.children[0]===persist);catalog.showCatalogDiscoveries(source);assert.equal(q.children.length,2);
    iconsCreated=0;
    const allIds=Object.keys(ITEM_DB);hiveGame.catalogPending=allIds.slice(0,-1);
    const last=allIds[allIds.length-1],total=hiveGame.catalogPending.length;
    const oldGuide=Object.getOwnPropertyDescriptor(hiveGame,'guideStep');
    Object.defineProperty(hiveGame,'guideStep',{configurable:true,value:{action:'catalog'}});
    catalog.showCatalogDiscoveries(source);
    if(oldGuide) Object.defineProperty(hiveGame,'guideStep',oldGuide);else delete hiveGame.guideStep;
    const many=q.getChildByName('CatalogReveal');
    assert.equal(iconsCreated,4);assert.equal(many.getChildByName('NewCards').children[0].name,'NewCard_flour');
    hiveGame.catalogPending.push(last);
    fades.splice(0).forEach(f=>f());
    many.getChildByName('ReadAllDiscoveries').click({propagationStopped:true});
    mods.cc.Button=oldButton;
    assert.deepEqual(hiveGame.catalogPending,[last]);assert.equal(iconsCreated,4);
    assert(!many.isValid&&persist.active);
    console.log('PASS backlog:',total,'pending -> 4 icons, 4 shared pulses, 0/140/280/420ms; read-all preserves later discovery; overlay y=0');
    hiveGame.catalogPending=backlog;Object.assign(mods.cc,{view:oldView,tween:oldTween,Vec3:oldVec});
    console.log('PASS catalog reveal: 5 items 4+1, four star frames, names/icons, no repeat, unchanged Body');
    const card=catalog.createCatalogCard(cardUI,hiveGame,ITEM_DB.beehive);
    assert.equal(card.getChildByName("CardPaper").image,"catalogPaperCard");
    const children=card.children.slice();
    const hint=card.children.find(n=>n.name==='GrowthHint');
    assert.equal(hint.art.arrow,false);
    const panel={panels:{quest:{active:true,getChildByName:()=>({children:[card]})}},catalogPage:4};
    hiveGame.gold=100;catalog.refreshCatalogHints(panel);
    assert.equal(hint.art.redraws,1);
    inv.addItem('tomato',2);catalog.refreshCatalogHints(panel);
    assert.equal(hint.art.arrow,true);
    card.tap();choices[1].cb();choices[1].cb();
    assert.equal(hint.art.arrow,false);assert.equal(panel.catalogPage,4);
    assert.equal(hiveGame.gold,0);assert.equal(hiveGame.facilityInfo('beehive').level,2);
    assert.equal(children.length,card.children.length);
    children.forEach((n,i)=>assert.equal(card.children[i],n));
    // Exercise the actual skin and touch geometry, not only the card config.
    mods.cc.view={getVisibleSize:()=>({height:602})};
    mods.cc.Vec3=class {};
    mods.cc.tween=()=>({to(){return this},start:noop});
    mods.UIDraw.fillRect=noop;
    const dialogs=load('ui/mainui/core/MainUIDialogs');
    function checkDialog(buttons,market){
      const dialogRoot=new Card('dialogs');
      dialogRoot.removeAllChildren=noop;
      dialogs.showDialog({...cardUI,dialogRoot,applyUiIcon:noop},'测试','第一行\\n第二行',buttons);
      const dialog=dialogRoot.children.find(n=>n.name==='Dialog');
      buttons.forEach((_,i)=>{
        const art=dialog.children.find(n=>n.name==='ButtonArt_'+i);
        const hit=dialog.children.find(n=>n.name==='Button_'+i);
        assert.equal(art.y,market?-88:-51);
        assert.equal(hit.y,art.y);assert.equal(hit.x,art.x);
        assert.equal((market?125:96)+art.y-25,market?12:20);
      });
    }
    checkDialog(choices);
    for(const id of ['wheat','jade','beehive']){
      if(!hiveGame.hasDiscoveredItem(id))hiveGame.discoveredItems.push(id);
      const sample=id==='beehive'?card:catalog.createCatalogCard(cardUI,hiveGame,ITEM_DB[id]);
      assert.deepEqual(sample.children.filter(n=>n.name==='label').map(n=>n.y),[-45]);
      let title,body;cardUI.showDialog=(t,m,buttons)=>{checkDialog(buttons,m?.market?m:null);title=t;body=m;choices=buttons};sample.tap();
      if(id==='jade'){assert.match(body.summary[0].text,/掉落 1 次/);assert.match(body.detail,/兑换/)}
      if(id==='wheat'){
        assert.equal(title,ITEM_DB.wheat.name);assert.match(body.summary[0].text,/收获/);assert.match(body.summary[1].text,/目标|满级/);choices[1].cb();assert.match(title,/行情/);assert(body.market.some(e=>e.bonus===10));
      }
      if(id==='jade'){
        choices[1].cb();assert.match(body,/消耗1个翡翠/);
        choices[0].cb();assert.equal(hiveGame.sealCount,0);
        sample.tap();choices[1].cb();choices[1].cb();choices[1].cb();
        assert.equal(hiveGame.sealCount,1);sample.tap();assert.match(body.detail,/已收藏/);
      }
      if(id==='beehive')assert.match(title,/Lv.2/);
    }
    console.log('PASS: catalog single/pair art and touch Y=-51; bottom clearance 20');
    console.log('PASS: one centered name per card, detail counters, info -> ready -> info, page unchanged');
    // Execute the bag's real sell button and max-quantity callback.
    mods.UIWidgetFactory.setTextButtonVisual=noop;
    mods.UIDraw.fillRoundRect=mods.UIDraw.strokeRoundRect=noop;
    mods.cc.Label.HorizontalAlign.LEFT=2;
    mods.cc.Vec3.ONE={};
    mods.cc.tween=()=>({to(){return this},delay(){return this},call(fn){this.fn=fn;return this},start(){this.fn?.()}});
    Card.prototype.addChild=function(n){n.parent=this;this.children.push(n)};
    Card.prototype.destroy=function(){this.isValid=false};
    Card.prototype.setScale=noop;
    const root=new Card('root');root.removeAllChildren=()=>{root.children=[]};
    const hot=Object.keys(hiveGame.marketOffers()).find(k=>hiveGame.marketOffers()[k]===10);
    inv.addItem(hot,2);
    const si=inv.slots.findIndex(s=>s.itemId===hot);
    const value=hiveGame.saleQuote(hot,inv.slots[si].count);
    const balance=hiveGame.gold;
    dialogs.openSellDialog({...cardUI,dialogRoot:root,node:new Card('UI'),applyUiIcon:noop,applyEditBoxTextColor:noop},si);
    const sell=root.children.find(n=>n.name==='SellDialog');
    assert(sell.children.some(n=>n.string==='今日 +10%'));
    const controls=['Minus','Plus','Max'].map(id=>sell.children.find(n=>n.name===id));
    assert(controls.every(n=>n.y===controls[0].y && n.width===48 && n.height===36));
    controls[2].tap();
    assert(sell.children.some(n=>n.string==='合计 '+value+' 金'));
    const button=sell.children.find(n=>n.name==='Sell');
    button.tap();button.tap();
    assert.equal(hiveGame.gold-balance,value);
    console.log('PASS: actual sell dialog max quote, payout once, duplicate tap ignored');
    const feedback=mods.MainUIEvents;
    const queued=[], flights=[];
    mods.MainUIRewardAnimation.animateRewardsToInventory=(_,rewards)=>{flights.push(rewards);return true};
    feedback.bindGrowthFeedback({node:{isValid:true,worldPosition:{clone:()=>({})}},scheduleOnce:fn=>queued.push(fn)},bus);
    for(const id of ['jade','luckyStar','mysteryBox','jade'])bus.emit('farmRareDrop',{id});
    assert.equal(queued.length,1);queued[0]();
    assert.equal(flights.length,1);assert.deepEqual(flights[0].map(r=>r.count),[2,1,1]);
    console.log('PASS: sweep batches four rare drops into one flight group');
    console.log('PASS: catalog upgrade kept card/icon/name/hint identities; no duplicate spend');
  } finally {Date.now=realNow}
}
// Fixed 15 plots per visit: compare quality and drops at identical production.
// This isolates harvest value, not the player's level, login or building income.
for(const visits of [1,3,8]){
  const player=startGame();
  bus.clear();
  player.growth.rng=20261215;
  let bonus=0;
  for(let day=1;day<=180;day++){
    for(let visit=0;visit<visits;visit++){
      for(let tile=0;tile<15;tile++)player.storeHarvest('tomato','farm',tile);
      assert(inv.sellItem('tomato',30,g=>bonus+=g-450));
    }
    if([30,60,180].includes(day)){
      const rec=player.cropRecord('tomato');
      assert.equal(rec.count,15*day*visits);
      assert.equal(rec.rank,[50,200,500,1000].filter(v=>v<=rec.count).length);
      console.log('growth visits/day, day, harvests, rank, premium, stars, boxes, jade:',
        visits,day,rec.count,rec.title,bonus,...['luckyStar','mysteryBox','jade'].map(id=>player.dropCount(id)));
    }
  }
}

// Isolate selection: keep one SKU stocked; supply only the exact missing demand.
function oneStock(level) {
  const farm=fresh(level);
  inv.slots=[{itemId:'flour',count:90}];
  const history=[];
  for(let i=0;i<40;i++){
    const [order,...neighbors]=farm.getFarmOrders();
    if(order.itemId!=='flour')assert(inv.addItem(order.itemId,order.count));
    assert.equal(farm.completeFarmOrder(order.id),order.gold);
    if(order.itemId==='flour')inv.addItem('flour',order.count);
    assert.deepEqual(farm.getFarmOrders().slice(1),neighbors);
    history.push(order.itemId);
    if(i===9)farm.farmOrders=JSON.parse(JSON.stringify(farm.farmOrders));
    assert(farm.farmOrders[0].recent.length<=8);
  }
  const m=Math.min(...history.slice(9).map((_,i)=>new Set(history.slice(i,i+10)).size));
  console.log('one-stock level, minimum distinct in 10, first ten:',level,m,history.slice(0,10).join(','));
  return m;
}
for(const level of [3,5,8,25])assert(oneStock(level)>=3);

// Direct-sale prices must match their preview even with quality and boosts.
{
  let now=Date.parse('2026-12-15T23:59:59+08:00');
  Date.now=()=>now;
  try {
    const p=startGame();
    const yesterday=p.marketDay(), prices=p.marketOffers(), board=p.getFarmOrders();
    const id=Object.keys(prices).find(key=>prices[key]===10);
    inv.addItem(id,5);
    const i=inv.slots.findIndex(s=>s.itemId===id);
    p.goldBoostCharges=1;
    const old=p.saleQuote(id,5);
    now+=1000;
    assert.equal(p.marketDay(),yesterday+1);
    assert.equal(p.sellQuotedSlot(i,id,5,yesterday,old),0);
    assert.equal(inv.getItemCount(id),5);assert.equal(p.goldBoostCharges,1);
    assert.deepEqual(p.getFarmOrders(),board);
    assert(!p.claimPlayerTitle('rare_appraiser'));
    assert(!p.equipMedal('rare_album'));
    assert(!p.equipPlayerTitle('rare_appraiser'));
    assert(!p.exchangeSeal('jade'));assert(!p.exchangeSeal('wheat'));
    for(const key of ['luckyStar','mysteryBox','jade']){
      inv.addItem(key,2);
      assert(p.exchangeSeal(key));assert(!p.exchangeSeal(key));
      assert.equal(inv.getItemCount(key),1);
      p.saveGame();p.loadGameData();
    }
    assert.equal(p.sealCount,3);
    assert(p.claimAchievement('rare_album'));assert(!p.claimAchievement('rare_album'));
    assert(p.equipMedal('rare_album'));
    assert(p.claimPlayerTitle('rare_appraiser'));
    assert(!p.claimPlayerTitle('rare_appraiser'));
    assert(p.equipPlayerTitle('rare_appraiser'));
    p.saveGame();p.loadGameData();
    assert.equal(p.equippedMedalId,'rare_album');
    assert.equal(p.equippedTitleId,'rare_appraiser');
    assert(!p.claimPlayerTitle('rare_appraiser'));
    assert(p.equipMedal(''));p.saveGame();p.loadGameData();
    assert.equal(p.equippedMedalId,'');
    console.log('PASS honors: claim once, wear/save, unequip/save');
    assert.equal(p.applyTitleYield('milk',100,'pasture'),108);
    assert.equal(p.applyTitleYield('wheat',100,'crop'),100);
    const hot=Object.keys(p.marketOffers()).find(key=>p.marketOffers()[key]===10);
    inv.addItem(hot,10);inv.addPremium(hot,20);
    const slot=inv.slots.findIndex(s=>s.itemId===hot);
    const total=p.saleQuote(hot,10);
    assert.equal(total,Math.floor((ITEM_DB[hot].sellPrice*10+20)*1.1*2*1.08));
    const before=p.gold;
    assert.equal(p.sellQuotedSlot(slot,hot,10,p.marketDay(),total+1),0);
    assert.equal(p.sellQuotedSlot(slot,hot,10,p.marketDay(),total),total);
    assert.equal(p.gold-before,total);assert.equal(p.goldBoostCharges,0);
    assert.equal(p.sellQuotedSlot(slot,hot,10,p.marketDay(),total),0);
    p.growth.crops.wheat={count:999,best:1};
    assert(!p.equipPlayerTitle('harvest_expert'));
    p.storeHarvest('wheat','farm');assert(p.equipPlayerTitle('harvest_expert'));
    assert.equal(p.applyTitleYield('wheat',100,'crop'),110);
    assert.equal(p.saleAmount(100),105);
    p.saveGame();p.loadGameData();
    assert.equal(p.equippedTitleId,'harvest_expert');
    assert(p.claimAchievement('crop_master'));assert(!p.claimAchievement('crop_master'));
    const taskUI=load('ui/mainui/panels/MainUITaskPanels');
    for(const key of ['rare_album','crop_master']){
      const def=mods.AchievementConfig.ACHIEVEMENTS.find(a=>a.id===key);
      assert.equal(taskUI.getAchievementProgress(p,def,false).current,def.target);
    }
    console.log('PASS: midnight stale quote, unchanged orders, exact premium/market/boost/title payment, seals, achievement replays and equipped title reload');
  } finally {Date.now=realNow}
}

// Paired 15-plot tomato policy: same harvests, immediate sale, no order, no title.
// Counterfactual base includes quality and seed costs. Drops are not cashed out.
for(const visits of [1,3,8]){
  const totals={};
  for(const seed of [20261215,334421,858593]){
    const p=startGame();bus.clear();p.growth.rng=seed;
    let base=0,extra=0;
    for(let day=1;day<=180;day++){
      const key=p.marketDay(SEASON_CYCLE_START_UTC)+day-1;
      for(let visit=0;visit<visits;visit++){
        for(let tile=0;tile<15;tile++)p.storeHarvest('tomato','farm',tile);
        const cost=15*ui.getSeedBuyPrice(ITEM_DB.seedTomato);
        assert(inv.sellItem('tomato',30,v=>{
          base+=v-cost;
          extra+=p.applySaleGold(v,'tomato',key)-v;
        }));
      }
      if([30,60,180].includes(day)){
        const row=totals[day]||={base:0,extra:0};
        row.base+=base;row.extra+=extra;
      }
    }
  }
  for(const [day,row] of Object.entries(totals)){
    assert(row.extra>0&&row.extra<row.base*.08);
    console.log('market visits,day,netBefore,netAfter,delta%',visits,day,
      Math.round(row.base/3),Math.round((row.base+row.extra)/3),(100*row.extra/row.base).toFixed(2));
  }
}

// Startup and transition boundaries, using memory-only storage and the real event bus.
{
  load('config/DailySignInConfig');
  const key='MoeFarm_Play_v1', day=86400000;
  let now=SEASON_CYCLE_START_UTC+7*day-1000;
  Date.now=()=>now;
  const restart=()=>{
    bus.clear();inv.slots=[];inv.start();
    new LandSystem().onLoad();new CraftSystem().onLoad();
    const player=new GameManager();GameManager.getInstance=()=>player;
    player.restoreSession();player.claimStarterGift();return player;
  };
  try {
    storage.delete(key);
    const p=restart(), field=LandSystem.getInstance();
    assert.deepEqual(inv.slots,[{itemId:'seedWheat',count:10},{itemId:'cropSpeedTicket',count:4},{itemId:'speedTicket',count:1}]);
    const seasons=mods.SeasonConfig;
    assert.equal(new Date(now+1000).toISOString(),'2026-01-11T16:00:00.000Z');
    assert.equal(seasons.getSeasonInfo().season,'spring');
    p.playerLevel=30;p.gold=5000;
    const spring=seeds.find(s=>s.seasons.includes('spring')&&!s.seasons.includes('summer'));
    const off=seeds.find(s=>!s.seasons.includes('spring'));
    const board=p.getFarmOrders();
    inv.addItem(spring.id,2);inv.addItem(off.id,3);
    const screen={...ui,closeSeedBubble(){},refreshLandBlock(){},animatePlanting(){},showDialog:(t,m,b)=>buttons=b};
    let buttons;
    assert(!actions.ownedPlantableCrops(screen,0).some(s=>s.id===off.id));
    inv.addItem('greenhouseCard',1);
    assert(actions.ownedPlantableCrops(screen,0).some(s=>s.id===off.id));
    actions.plantCrop(screen,0,off.id);assert(buttons);
    const stale=buttons[1].cb;
    inv.removeItem('greenhouseCard',1);stale();assert(!field.isGreenhouseActive(0));
    inv.addItem('greenhouseCard',1);actions.plantCrop(screen,0,off.id);
    const accept=buttons[1].cb;accept();accept();
    assert.equal(inv.getItemCount('greenhouseCard'),0);
    assert.equal(inv.getItemCount(off.id),2);
    assert(field.isGreenhouseActive(0));assert(field.removeCrop(0));
    assert(actions.ownedPlantableCrops(screen,0).some(s=>s.id===off.id));
    assert(field.plantCrop(1,spring.id));assert(p.claimDailySignIn());
    assert(!p.claimDailySignIn());
    const seasonDate=p.lastQuestDate;
    let top=0,sign=0,tasks=0;
    const calendar={node:{getChildByName:()=>null},panels:{signIn:{active:true},task:{active:true}},
      refreshTopBar(){top++},renderDailySignInPanel(){sign++},refreshTaskCategoryContent(){tasks++}};
    mods.MainUIEvents.syncGameDay(calendar);
    now+=1000;assert.equal(seasons.getSeasonInfo().season,'summer');
    assert(p.isDailySignInClaimable());p.getTasks();assert.notEqual(p.lastQuestDate,seasonDate);
    assert.equal(p.lastQuestDate,'2026-01-12');
    mods.MainUIEvents.syncGameDay(calendar);mods.MainUIEvents.syncGameDay(calendar);
    assert.deepEqual([top,sign,tasks],[1,1,1]);
    assert(!field.plantCrop(2,spring.id));assert.equal(field.getLastPlantError(),'season');
    p.saveGame();now+=3600000;p.loadGameData();
    assert.equal(field.harvestCrop(1),spring.cropId);assert.equal(field.harvestCrop(1),null);
    assert.deepEqual(p.getFarmOrders(),board);
    now=field.getBlock(0).greenhouseUntil-1;
    assert(field.plantCrop(0,spring.id));now+=day;field.update(1);
    assert(!field.isGreenhouseActive(0));assert.equal(field.harvestCrop(0),spring.cropId);
    assert(field.plantCrop(0,'seedWheat'));assert(field.speedUpCrop(0));
    assert(!field.speedUpCrop(0));assert.equal(field.harvestCrop(0),'wheat');
    console.log('PASS B1: actual startup, stale/duplicate card, protected seeds, expiry, shovel, speedup, seasonal harvest, orders and UTC+8 midnight');
    const q=startGame();
    inv.loadFromSave([{itemId:'wheat',count:247},{itemId:'tomato',count:2}]);
    assert.deepEqual(inv.slots.map(s=>s.count),[99,99,49,2]);
    assert(!inv.canAddItems([{itemId:'wheat',count:1.5}]));
    assert(!inv.removeItem('wheat',NaN));assert(!inv.swapSlots(0,0));
    assert(inv.swapSlots(0,3));assert(inv.depositWarehouse('wheat',245));
    assert.deepEqual(inv.warehouseRecipeNeeds([{itemId:'wheat',count:3}]),[{itemId:'wheat',count:1}]);
    assert(!inv.withdrawWarehouse([{itemId:'wheat',count:200},{itemId:'wheat',count:46}]));
    assert(inv.withdrawWarehouse([{itemId:'wheat',count:245}]));
    let paid=0;assert(inv.sellItem('wheat',238,v=>paid=v));
    assert.equal(paid,2380);assert.equal(inv.getItemCount('wheat'),9);
    console.log('PASS B2: 247 -> 99/99/49, swap, cross-stack deposit, duplicate demand, exact withdrawal, sale');
    const mill=CraftSystem.getInstance();mill.loadFromSave([],0,3);
    q.gold=19;assert.equal(mill.startCraft('R001'),-1);assert.equal(q.gold,19);
    q.gold=100;for(let n=0;n<3;n++)assert.equal(mill.startCraft('R001'),n);
    assert.equal(mill.startCraft('R001'),-1);assert.equal(mill.getLastStartError(),'capacity');
    assert.equal(q.gold,40);assert.equal(inv.getItemCount('wheat'),0);
    now+=5000;mill.updateCrafts();
    assert.deepEqual(mill.jobs(0).map(j=>j.progress),[50,0,0]);
    q.saveGame();
    const mid=restart();
    assert.deepEqual(CraftSystem.getInstance().jobs(0).map(j=>j.progress),[50,0,0]);
    now+=10000;
    CraftSystem.getInstance().updateCrafts();
    assert.deepEqual(CraftSystem.getInstance().jobs(0).map(j=>j.progress),[50,0]);
    mid.saveGame();now+=7*day;
    const restored=restart();
    assert.equal(restored.totalCraftCount,3);assert.equal(inv.getItemCount('flour'),3);
    assert.equal(restored.experience,3*mods.RecipeConfig.getRecipe('R001').exp);
    assert.equal(CraftSystem.getInstance().getActiveCraftCount(),0);
    restored.saveGame();const again=restart();
    assert.equal(again.totalCraftCount,3);assert.equal(inv.getItemCount('flour'),3);
    console.log('PASS B3: fee failure, three sequential crafts, queue limit, 7-day return, event and experience exactly once after second boot');
    assert.deepEqual([1,5,8,12,16,20,25].map(l=>levelSystem.getMaxLandBlocks(l)),[9,10,11,13,15,15,15]);
    assert.equal(Object.values(game.LAND_UNLOCK).reduce((a,b)=>a+b,game.INITIAL_LAND),game.MAX_LAND);
    const land=LandSystem.getInstance();land.expandBlocks(99);
    assert.equal(land.getAllBlocks().length,15);assert.equal(new Set(land.getAllBlocks().map(b=>b.id)).size,15);
    console.log('PASS B4: all unlock levels, 15 distinct plots, no phantom expansion');
    const pad=land.getBuildingSlots().find(s=>s.state==='empty'&&land.isPastureSlotUnlocked(s.id)).id;
    assert(land.occupyBuildingSlot(pad,'garden'));assert(land.plantFlowerHouseSlot(pad,0,'flower'));
    assert(!land.clearBuildingSlot(pad));now+=day;assert(land.collectFlowerHouseSlot(pad,0));assert(land.clearBuildingSlot(pad));
    assert(land.occupyBuildingSlot(pad,'beehive'));assert(land.feedBeehiveSlot(pad,0,'flower'));
    assert(!land.clearBuildingSlot(pad));now+=day;assert(land.transferBeehiveSlot(pad,0));assert(!land.clearBuildingSlot(pad));
    const put=land.getBuildingSlots().find(s=>s.state==='empty'&&land.isPastureSlotUnlocked(s.id)).id;
    assert(land.occupyBuildingSlot(put,'warehouse'));assert(inv.depositWarehouse('flour',1));
    assert(!land.clearBuildingSlot(put));assert(inv.withdrawWarehouse([{itemId:'flour',count:1}]));assert(land.clearBuildingSlot(put));
    for(const id of ['well','barn','chickenCoop']){
      assert(land.occupyBuildingSlot(put,id));
      if(id!=='well'){
        assert(land.getLivestockSlotProduction(put,0).active,id);
        assert.equal(land.removalBlockReason(put),'');
        assert(land.clearBuildingSlot(put),id);
        assert.equal(land.getBuildingSlot(put).state,'empty');
        assert(!land.getBuildingSlot(put).livestockSlots?.length);
        assert(land.occupyBuildingSlot(put,id));
      }
      now+=day;assert(!land.clearBuildingSlot(put));
      if(id==='well')assert(land.storeReadyWellWater(put));
      else while(land.collectBuildingProduct(put)){}
      assert(land.clearBuildingSlot(put));
    }
    console.log('PASS B6: active hires allow demolition, blocked removal during planting, hive feeding and partial bottle, warehouse stock and ready livestock/well');
    again.gold=431;again.saveGame();again.gold=432;again.saveGame();
    const latest=storage.get(key);
    const warn=console.warn,err=console.error,write=localStorage.setItem;
    try {
      console.error=console.warn=()=>{};
      localStorage.setItem=()=>{throw Error('quota')};
      assert(!data.saveGame({...JSON.parse(latest),gold:789}));
      assert.equal(storage.get(key),latest);
    } finally {localStorage.setItem=write;console.error=err;console.warn=warn}
    storage.set(key,'{');assert.equal(data.loadGame().gold,431);
    assert(data.recoveryNotice);
    storage.set(key+':previous','{}');assert.equal(data.loadGame(),null);
    assert(!data.saveGame(JSON.parse(latest)));assert.equal(storage.get(key),'{');
    storage.set(key,latest);assert.equal(data.loadGame().gold,432);
    storage.delete(key);assert(!data.saveGame(JSON.parse(latest)));assert(!storage.has(key));
    console.log('PASS B5: previous-good recovery, damaged pair not overwritten, external clear respected');
    // Real purchase and placement, with a headless screen. For room buttons
    // simulate only the inventory handoff, not gestures or animations.
    const freshFarm=()=>{
      storage.delete(key);storage.delete(key+':previous');
      new DataManager().onLoad();inv.loadWarehouseStock([]);
      const farm=restart();farm.playerLevel=30;farm.gold=1000000;
      farm.growthRoll=()=>0.99999;
      return farm;
    };
    {
      const farm=freshFarm();
      farm.gold=0;farm.getFarmOrders();farm.saveGame();
      const legacy=JSON.parse(storage.get(key));
      legacy.farmOrder=legacy.farmOrders[0];delete legacy.farmOrders;delete legacy.saveVersion;
      storage.set(key,JSON.stringify(legacy));
      const migrated=restart();
      assert.equal(migrated.gold,0);assert(migrated.pendingOfflineSave);
      assert.deepEqual(migrated.farmOrders,[legacy.farmOrder]);
      migrated.saveGame();
      const current=storage.get(key), dm=DataManager.getInstance();
      assert.equal(JSON.parse(current).saveVersion,1);
      assert.deepEqual(JSON.parse(storage.get(key+':previous')),legacy);
      storage.set(key,JSON.stringify({...legacy,pastureUnlockedSlots:'invalid',gold:42}));
      assert.equal(dm.loadGame().gold,0);assert(dm.recoveryNotice);
      const future=JSON.stringify({...legacy,saveVersion:2});
      storage.set(key,future);assert(!dm.saveGame(legacy));
      assert.equal(dm.loadGame(),null);assert(!dm.saveGame(legacy));assert.equal(storage.get(key),future);
      assert.equal(storage.get('MoeFarm_SaveData'),'legacy');
      console.log('PASS B5: v0 single ticket and zero balance -> v1, original backup, newer save locked, dev untouched');
    }
    mods.MainUILandView.clearSelectedPasture=()=>{};
    const buyPlace=id=>{
      const world=LandSystem.getInstance(),farm=GameManager.getInstance();
      const tile=world.getBuildingSlots().find(s=>s.state==='empty'&&world.isPastureSlotUnlocked(s.id));
      assert(tile,id);
      const item=ITEM_DB[id],cash=farm.gold,stock=inv.getItemCount(id);
      shop.buySeed({...ui,refreshTopBar(){}},item);
      assert.equal(farm.gold,cash-ui.getSeedBuyPrice(item),id);
      assert.equal(inv.getItemCount(id),stock+1,id);
      actions.placeBuilding({...ui,pastureTiles:[]},tile.id,id);
      assert(world.getBuildingSlot(tile.id).construction);
      assert(!world.clearBuildingSlot(tile.id));
      assert(!world.beginConstruction(tile.id,id));
      now+=30000;world.finishConstruction();
      assert.equal(world.getBuildingSlot(tile.id).buildingId,id);
      assert.equal(inv.getItemCount(id),stock);
      return tile.id;
    };
    // Compare a suspended live session with a cold boot from identical bytes.
    for(const hours of [1,24,168]){
      now=SEASON_CYCLE_START_UTC+7*day-31000;
      const farm=freshFarm(),world=LandSystem.getInstance();
      const hive=buyPlace('beehive');
      inv.addItem('flower',1);assert(inv.removeItem('flower',1));
      assert(world.feedBeehiveSlot(hive,0,'flower'));
      assert(inv.removeItem('seedWheat',1));assert(world.plantCrop(0,'seedWheat'));
      inv.addItem('wheat',3);assert(CraftSystem.getInstance().startCraft('R001')>=0);
      assert(farm.claimDailySignIn());
      const before=farm.lastQuestDate;
      const dm=DataManager.getInstance();
      mods.cc.game=new (require('node:events').EventEmitter)();
      mods.cc.Game={EVENT_HIDE:'hide',EVENT_SHOW:'show'};
      global.window={gameManager:farm,addEventListener(){},removeEventListener(){}};
      farm.hasLoaded=true;farm.scheduleOnce=()=>{};
      dm.onLoad();
      mods.cc.game.emit('hide');
      const snapshot=storage.get(key);
      now+=hours*3600000;
      for(let n=0;n<10;n++){
        mods.cc.game.emit('show');mods.cc.game.emit('hide');
      }
      dm.onDestroy();assert.equal(mods.cc.game.listenerCount('show'),0);
      delete global.window;delete mods.cc.game;delete mods.cc.Game;
      function check(player){
        const land=LandSystem.getInstance();
        assert.notEqual(player.lastQuestDate,before);assert(player.isDailySignInClaimable());
        assert.equal(player.totalCraftCount,1);assert.equal(inv.getItemCount('flour'),1);
        assert.equal(CraftSystem.getInstance().getActiveCraftCount(),0);
        assert.equal(land.harvestCrop(0),'wheat');assert(!land.harvestCrop(0));
        assert(land.transferBeehiveSlot(hive,0));assert(!land.transferBeehiveSlot(hive,0));
        return [player.gold,player.experience,player.lastQuestDate,land.getBeehiveBottle(hive).fill];
      }
      farm.hasLoaded=false;
      const live=check(farm);
      assert.deepEqual(check(restart()),live);
      storage.set(key,snapshot);
      const cold=restart();assert.deepEqual(check(cold),live);
      cold.saveGame();const saved=restart();
      assert.equal(saved.totalCraftCount,1);assert.equal(inv.getItemCount('flour'),1);
      assert(!LandSystem.getInstance().harvestCrop(0));
      assert.equal(LandSystem.getInstance().getBeehiveBottle(hive).fill,1);
      console.log('PASS B5/B6: hours, 10 cycles vs cold boot, crop/hive/craft, balance/xp/date/fill',hours,live);
    }
    {
      const farm=freshFarm(),world=LandSystem.getInstance();
      const coop=buyPlace('chickenCoop');
      const next=world.getLivestockSlots(coop)[2];assert(next.unlocked);
      const arrival=now, cash=farm.gold;hire(farm,coop,next.id);
      assert.equal(farm.gold,cash-30);assert(!world.getLivestockSlots(coop)[1].hiredUntil);
      farm.saveGame();now+=500;restart();
      const loaded=LandSystem.getInstance();
      assert.equal(loaded.getLivestockSlots(coop)[next.id].lastCollectTime,arrival);
      assert(!loaded.getLivestockSlotProduction(coop,next.id).ready);
      const a=buyPlace('fourSeasonGreenhouse'),b=buyPlace('fourSeasonGreenhouse');
      const pot=id=>loaded.getGreenhouseBlocksForBuilding(id)[1];
      assert(loaded.unlockGreenhouseSlot(pot(a).id));
      assert(!loaded.isGreenhouseSlotUnlocked(pot(b).id));
      GameManager.getInstance().saveGame();restart();
      const reloaded=LandSystem.getInstance();
      assert(reloaded.isGreenhouseSlotUnlocked(pot(a).id));
      assert(!reloaded.isGreenhouseSlotUnlocked(pot(b).id));
      console.log('PASS B6: delayed chicken arrival preserved, two greenhouse unlocks isolated');
    }
    {
      const farm=freshFarm(),world=LandSystem.getInstance();
      const rooms=load('ui/mainui/rooms/MainUIPlantRooms');
      const garden=buyPlace('garden'),glass=buyPlace('fourSeasonGreenhouse');
      let options,refreshes=0,charges=0;
      const screen={activeGreenhouseBuildingSlotId:glass,dialogRoot:{getChildByName:()=>null},
        showDialog:(t,m,b)=>options=b,toast(){},refreshTopBar(){refreshes++}};
      const spend=farm.spendGold.bind(farm);
      farm.spendGold=n=>{charges++;return spend(n)};
      function exercise(open,cost,done){
        const start=farm.gold,initial=refreshes;
        open();options[0].cb();options[1].cb();
        assert(!done());assert.equal(farm.gold,start);
        farm.gold=cost-1;open();options[1].cb();assert(!done());assert.equal(farm.gold,cost-1);
        farm.gold=start;charges=0;open();const stale=options[1].cb;
        open();options[1].cb();options[1].cb();stale();
        assert(done());assert.equal(charges,1);assert.equal(farm.gold,start-cost);
        assert.equal(refreshes,initial+1);
      }
      for(const s of world.getFlowerHouseSlots(garden).filter(s=>!s.unlocked))
        exercise(()=>rooms.handleFlowerHouseSlotUnlock(screen,garden,s.id),world.getFlowerHouseSlotUnlockCost(s.id),
          ()=>world.getFlowerHouseSlots(garden)[s.id].unlocked);
      for(const s of world.getGreenhouseBlocksForBuilding(glass).filter(s=>!s.greenhouseUnlocked))
        exercise(()=>rooms.handleGreenhouseSlotUnlock(screen,s.id),world.getGreenhouseSlotUnlockCost(s.id),
          ()=>world.isGreenhouseSlotUnlocked(s.id));
      assert.equal(refreshes,12);
      console.log('PASS B6: 12 pot dialogs, cancel, short gold, duplicate and stale callbacks, one charge and HUD refresh each');
    }
    {
      freshFarm();const world=LandSystem.getInstance();
      for(const ratio of [0.9,0.8,0.7,0.7]){
        buyPlace('warehouse');assert.equal(world.getBuildingProductionMultiplier(),ratio);
      }
      console.log('PASS B6: warehouse 1..4 duration 90/80/70/70%');
    }
    {
      const farm=freshFarm();
      const offers=mods.RecipeConfig.buildDeliveryOffers(ITEM_DB);
      const margins=mods.RecipeConfig.getAllRecipes().map(r=>{
        const revenue=r.product.count*ITEM_DB[r.product.itemId].sellPrice;
        const net=revenue-r.cost-r.materials.reduce((n,m)=>n+ITEM_DB[m.itemId].sellPrice*m.count,0);
        const delivery=net-revenue+offers.get(r.product.itemId).price*r.product.count;
        assert(Number.isFinite(net) && delivery>0);return [r.id,net,delivery];
      });
      console.log('C4 recipe, direct margin, order margin vs base materials and fee',JSON.stringify(margins));
      farm.growthRoll=()=>0.007;
      farm.growth.drySeconds=0;farm.rollDrop('farm',180);assert.equal(farm.dropCount('luckyStar'),0);
      farm.growth.drySeconds=54000;farm.rollDrop('farm',180);
      assert.equal(farm.dropCount('luckyStar'),1);assert.equal(farm.growth.drySeconds,0);
      farm.growthRoll=()=>0.99;farm.growth.drySeconds=54000;farm.rollDrop('farm',180);
      assert.equal(farm.growth.drySeconds,54000);assert.equal(farm.dropCount('luckyStar'),1);
      console.log('PASS C5: soft pity threshold, cap, miss at cap and reset');
      farm.playerLevel=99;farm.diamond=90;farm.saveGame();
      const late=restart(),cash=late.gold;
      late.addExperience(late.nextLevelExp);
      console.log('C6 level after one full XP bar from Lv99',late.playerLevel);
      for(let i=0;i<180;i++){
        const ticket=late.getFarmOrders()[0],currency=i%2?'gold':'diamond';
        assert(late.changeFarmOrder(ticket.id,currency));
        assert(!late.changeFarmOrder(ticket.id,currency));
      }
      assert.equal(late.gold,cash-9000);assert.equal(late.diamond,0);
      assert(!late.changeFarmOrder(late.getFarmOrders()[0].id,'diamond'));
      console.log('PASS C6: 180 optional rerolls, 9000 gold and 90 diamonds, stale and empty balance blocked');
    }
    {
      const {WORKSHOPS,getAllRecipes}=mods.RecipeConfig;
      const ids=WORKSHOPS.flatMap(shop=>shop.recipes.map(r=>r.id));
      assert.equal(WORKSHOPS.length,7);
      assert.equal(new Set(ids).size,45);
      assert.deepEqual(ids.sort(),getAllRecipes().map(r=>r.id).sort());
      const oldNow=now;
      let farm=freshFarm(),mill=CraftSystem.getInstance();
      inv.addItem('wheat',6);inv.addItem('flour',2);inv.addItem('butter',1);
      assert(mill.ownsWorkshop(0));assert(!mill.buyWorkshop(0));
      assert.equal(mill.startCraft('R010',true),-1);assert.equal(mill.getLastStartError(),'ownership');
      assert.equal(mill.getMaxCraftTables(1),1);assert.equal(inv.getItemCount('butter'),1);
      const price=WORKSHOPS[1].price;
      farm.playerLevel=6;assert(!mill.buyWorkshop(1));
      farm.playerLevel=7;farm.gold=price-1;assert(!mill.buyWorkshop(1));
      assert.equal(farm.gold,price-1);farm.gold=1000;
      assert(mill.buyWorkshop(1));assert(!mill.buyWorkshop(1));assert.equal(farm.gold,1000-price);
      farm=restart();mill=CraftSystem.getInstance();
      assert(mill.ownsWorkshop(1));assert(!mill.ownsWorkshop(2));assert.equal(farm.gold,1000-price);
      assert(!mill.workshopReady(1));assert(!mill.placeWorkshop(1,0));
      assert(mill.placeWorkshop(1,11));assert(!mill.placeWorkshop(1,3));
      assert.equal(mill.startCraft('R010',true),-1);
      assert(!mill.upgradeQuote(1));
      now+=29999;farm=restart();mill=CraftSystem.getInstance();
      assert(!mill.workshopReady(1));assert.equal(mill.workshopSite(1).slot,11);
      now++;assert(mill.workshopReady(1));
      const a=mill.startCraft('R001',true),b=mill.startCraft('R010',true);
      assert(a>=0&&b>=0);assert(!mill.collect(a));
      const c=mill.startCraft('R001',true);
      assert(c>=0);
      assert.equal(mill.jobs(0)[1].startTime,mill.jobs(0)[0].startTime+10000);
      assert.equal(mill.jobs(1)[0].startTime,mill.jobs(0)[0].startTime);
      assert(!mill.speedUpCraft(c));assert(!mill.accelerateCraft(c,5));
      now+=3000;mill.updateCrafts();
      assert.equal(mill.jobs(0)[1].progress,0);
      assert(mill.accelerateCraft(a,2));
      assert.equal(mill.jobs(0)[1].startTime,now+5000);
      assert(mill.speedUpCraft(a));assert.equal(mill.jobs(0)[1].startTime,now);
      now+=2000;mill.updateCrafts();assert.equal(mill.jobs(0)[1].progress,20);
      assert.equal(mill.startCraft('R005'),-1);
      // Legacy saves retain previously purchased capacity without an upgrade action.
      const saved=mill.exportSave();
      mill.loadFromSave(saved.activeCrafts,saved.nextCraftId,1,[2,1],saved.ownedWorkshopIds);
      assert.equal(mill.getMaxCraftTables(1),1);
      farm.saveGame();now+=31000;farm=restart();mill=CraftSystem.getInstance();
      assert.equal(mill.getMaxCraftTables(0),2);assert.equal(inv.getItemCount('bread'),0);
      assert(mill.collect(b));assert(!mill.collect(b));const flour=inv.getItemCount('flour');
      assert.deepEqual(mill.collectReady(0),[{itemId:'flour',count:2}]);
      assert.equal(inv.getItemCount('flour'),flour+2);
      assert(!mill.collectReady(0));assert(!mill.collect(a));assert(!mill.collect(c));
      assert.equal(inv.getItemCount('bread'),1);
      farm.saveGame();farm=restart();assert.equal(CraftSystem.getInstance().getActiveCraftCount(),0);
      now=oldNow;
      const oldSave=JSON.parse(storage.get(key));
      delete oldSave.ownedWorkshopIds;
      delete oldSave.workshopLevels;
      oldSave.playerLevel=7;storage.set(key,JSON.stringify(oldSave));
      farm=restart();mill=CraftSystem.getInstance();
      for(const shop of WORKSHOPS) assert.equal(mill.ownsWorkshop(shop.index),shop.level<=7);
      assert.equal(farm.gold,oldSave.gold);
      farm.playerLevel=30;farm.saveGame();farm=restart();mill=CraftSystem.getInstance();
      assert(!mill.ownsWorkshop(3));assert(mill.ownsWorkshop(2));
      for(const shop of WORKSHOPS) if(shop.level>7) assert(mill.buyWorkshop(shop.index));
      assert.equal(mill.workshopLevel(0),1);
      const startGold=farm.gold,startFlour=inv.getItemCount('flour');
      assert(startFlour>0 && mill.upgradeWorkshop(0,1));
      farm=restart();mill=CraftSystem.getInstance();
      assert.equal(mill.workshopLevel(0),2);
      assert.equal(mill.workshopLevel(1),1);
      assert.equal(farm.gold,startGold-80);
      assert.equal(inv.getItemCount('flour'),startFlour-1);
      assert(!mill.upgradeWorkshop(0,1));
      console.log('PASS persisted workshop upgrade, cost and old saves');
      console.log('PASS workshop purchase: free mill, level, funds, single debit, reload, legacy migration');
      console.log('PASS workshops: 45 recipes, independent capacity, offline collection once, hive exclusion');
    }
    const make=id=>{
      const recipe=mods.RecipeConfig.getRecipe(id),mill=CraftSystem.getInstance();
      const station=mods.RecipeConfig.workshopFor(id).index;
      if(!mill.ownsWorkshop(station))assert(mill.buyWorkshop(station));
      if(!mill.workshopReady(station)){assert(mill.placeWorkshop(station,station));now+=30000;}
      const stock=inv.getItemCount(recipe.product.itemId);
      const inputs=recipe.materials.map(m=>inv.getItemCount(m.itemId));
      assert(mill.startCraft(id)>=0,id+': '+mill.getLastStartError());
      recipe.materials.forEach((m,i)=>assert.equal(inv.getItemCount(m.itemId),inputs[i]-m.count));
      now+=(recipe.craftTime+1)*1000;mill.update(1);mill.update(1);
      assert.equal(inv.getItemCount(recipe.product.itemId),stock+recipe.product.count);
    };
    {
      const farm=freshFarm(),world=LandSystem.getInstance();
      const water=buyPlace('well'),duration=world.getBuildingProduction(water).duration;
      const store=buyPlace('warehouse');
      assert.equal(world.getBuildingProduction(water).duration,duration*0.9);
      now+=duration*1000;
      assert(world.storeReadyWellWater(water));assert(!world.storeReadyWellWater(water));
      assert(inv.depositWarehouse('water',2));farm.saveGame();
      assert.equal(restart().playerLevel,30);const loaded=LandSystem.getInstance();
      assert(!loaded.storeReadyWellWater(water));assert(!loaded.clearBuildingSlot(store));
      inv.addItem('celery',5);
      const needed=inv.warehouseRecipeNeeds(mods.RecipeConfig.getRecipe('R043').materials);
      assert.deepEqual(needed,[{itemId:'water',count:2}]);
      assert(inv.withdrawWarehouse(needed));make('R043');
      assert(loaded.clearBuildingSlot(store));now+=duration*1000;
      assert(loaded.storeReadyWellWater(water));assert.equal(inv.getItemCount('water'),2);
      console.log('PASS B6 water: well -> warehouse -> restart -> withdraw shortage -> juice -> refill');
    }
    {
      const farm=freshFarm();farm.playerLevel=5;
      assert(!farm.orderPool().includes('egg'));
      farm.playerLevel=6;assert(farm.orderPool().includes('egg'));
      farm.playerLevel=30;assert(farm.orderPool().includes('egg'));
      inv.addItem('egg',8);inv.addItem('bread',1);inv.addItem('milk',1);inv.addItem('flour',1);
      for(const [id,item,level] of [['R059','friedEgg',6],['R060','eggSandwich',8],['R061','eggTart',10]]){
        assert.equal(mods.RecipeConfig.getRecipe(id).requiredLevel,level);make(id);assert.equal(inv.getItemCount(item),1);
      }
      assert.equal(inv.getItemCount('egg'),2);
      farm.farmOrders=[{id:913,itemId:'egg',count:2}];
      assert.equal(farm.getFarmOrders()[0].gold,58);
      assert.equal(farm.completeFarmOrder(913),58);assert.equal(farm.completeFarmOrder(913),0);
      assert.equal(inv.getItemCount('egg'),0);
      console.log('PASS eggs: 6/8/10 craft chain, raw orders Lv6 and later, 29 gold per egg');
    }
    const pack=product=>{
      assert(product);inv.addItem(product.itemId,product.count);
    };
    {
      freshFarm();const world=LandSystem.getInstance();
      const barn=buyPlace('barn'),coop=buyPlace('chickenCoop');
      hire(GameManager.getInstance(),barn,0,1);hire(GameManager.getInstance(),coop);
      inv.addItem('wheat',1);assert(inv.removeItem('wheat',1));
      assert(world.feedLivestockSlot(barn,0,'wheat')>0);
      assert(world.groomLivestockCow(barn,0)>0);
      assert.equal(world.groomLivestockCow(barn,0),0);
      now+=299999;assert(!world.getLivestockSlotProduction(coop,0).ready);
      now++;pack(world.collectLivestockSlotProduct(coop,0));
      assert.equal(inv.getItemCount('egg'),1);
      now+=1500000;pack(world.collectLivestockSlotProduct(coop,0));
      assert.equal(inv.getItemCount('egg'),6);
      pack(world.collectLivestockSlotProduct(barn,0));
      assert(!world.collectLivestockSlotProduct(barn,0));
      make('R002');inv.addItem('flour',3);make('R020');
      assert.equal(inv.getItemCount('egg'),4);
      assert.equal(inv.getItemCount('butter'),0);
      now+=day;pack(world.collectLivestockSlotProduct(barn,0));make('R002');
      const dairy=GameManager.getInstance();
      dairy.farmOrders=[{id:123,itemId:'butter',count:1}];
      const ticket=dairy.getFarmOrders()[0];assert.equal(ticket.itemId,'butter');
      const cash=dairy.gold;
      assert.equal(dairy.completeFarmOrder(ticket.id),ticket.gold);
      assert.equal(dairy.completeFarmOrder(ticket.id),0);
      assert.equal(dairy.gold,cash+ticket.gold);assert.equal(inv.getItemCount('butter'),0);
      console.log('PASS B6: milk -> butter -> fixed dairy order paid once',ticket.gold);
      console.log('PASS B6 livestock: feed, groom, milk -> butter, repeat eggs -> cake');
    }
    {
      const farm=freshFarm(),world=LandSystem.getInstance();
      const garden=buyPlace('garden'),hive=buyPlace('beehive');
      assert(world.getPlacementEffectText('garden').includes(String(world.getFlowerHouseSlots(garden).length)));
      assert(!world.unlockFlowerHouseSlot(garden,2));
      assert(world.unlockFlowerHouseSlot(garden,1));
      for(const i of [0,1])assert(world.plantFlowerHouseSlot(garden,i,'flower'));
      now+=day;
      for(const i of [0,1]){
        pack(world.collectFlowerHouseSlot(garden,i));
        assert(inv.removeItem('flower',1));assert(world.feedBeehiveSlot(hive,i,'flower'));
      }
      now+=day;
      assert(world.transferBeehiveSlot(hive,0));assert(!world.collectBeehiveBottle(hive));
      farm.saveGame();const loaded=restart(),field=LandSystem.getInstance();
      assert.equal(field.getBeehiveBottle(hive).fill,1);
      assert(field.transferBeehiveSlot(hive,1));pack(field.collectBeehiveBottle(hive));
      assert(!field.collectBeehiveBottle(hive));assert.equal(loaded.taskProgress.branch_collect_honey,1);
      inv.addItem('bread',1);make('R014');
      console.log('PASS B6 flowers: expansion -> flowers -> two chambers -> reload partial -> honey task -> toast');
    }
    {
      const farm=freshFarm(),world=LandSystem.getInstance();
      const glass=buyPlace('fourSeasonGreenhouse'),home=buyPlace('house');
      const pots=world.getGreenhouseBlocksForBuilding(glass);
      const pot=pots.find(b=>!b.greenhouseUnlocked);
      assert(world.unlockGreenhouseSlot(pot.id));assert(!world.unlockGreenhouseSlot(pot.id));
      const seed=seeds.find(s=>!s.seasons.includes(seasons.getSeasonInfo().season));
      inv.addItem(seed.id,1);assert(inv.removeItem(seed.id,1));
      assert(world.plantGreenhouseCrop(pot.id,seed.id));
      const layout={table:'teaTable',tabletop:'redBook',cabinet:'wallShelf',display:'shelfTeapot'};
      assert(farm.setHouseLayout(home,{...layout,displayLeft:'shelfTeapot'}));
      assert.deepEqual(world.getBuildingSlot(home).houseLayout,layout);
      assert.equal(world.getHarvestExperience(),6);
      assert(farm.needsUtilityLesson('house') && farm.needsUtilityLesson('warehouse'));
      farm.finishUtilityLesson('warehouse');
      const three={...layout,tabletop2:'warmLamp',tabletop3:'flowerCup'};
      assert(farm.setHouseLayout(home,three));
      farm.saveGame();now+=7*day;
      const loaded=restart(),field=LandSystem.getInstance();field.update(1);
      assert(!loaded.needsUtilityLesson('warehouse') && loaded.needsUtilityLesson('house'));
      assert.deepEqual(field.getBuildingSlot(home).houseLayout,three);
      assert(loaded.setHouseLayout(home,{...layout,tabletop2:'redBook'}));
      assert.deepEqual(field.getBuildingSlot(home).houseLayout,layout);
      assert(loaded.setHouseLayout(home,{...layout,tabletop:'warmLamp'}));
      assert.equal(field.getBuildingSlot(home).houseLayout.tabletop,'warmLamp');
      assert(loaded.setHouseLayout(home,{}));loaded.saveGame();
      assert.equal(field.harvestGreenhouseCrop(pot.id),seed.cropId);
      loaded.storeHarvest(seed.cropId,'greenhouse');
      assert(inv.getItemCount(seed.cropId)>0);
      assert(!field.harvestGreenhouseCrop(pot.id));
      loaded.saveGame();restart();assert.deepEqual(LandSystem.getInstance().getBuildingSlot(home).houseLayout,{});
      console.log('PASS B6 house/greenhouse: layout, duplicate display, replace, clear, reload; expand, off-season, next season harvest');
    }
    // B4/A4: use the same synchronous event bus as reward listeners.
    {
      freshFarm();const farm=restart();
      inv.addItem('flour',1);farm.evaluateAchievements();
      const flour=farm.achievements.includes('first_craft');
      inv.removeItem('flour',1);inv.addItem('wheat',3);farm.gold=5000;
      const mill=CraftSystem.getInstance();
      assert(mill.startCraft('R001')>=0);farm.evaluateAchievements();
      const queued=farm.achievements.includes('first_craft');
      now+=60000;mill.update(1);
      assert(farm.achievements.includes('first_craft'));
      let nestedTask,nestedMedal;
      bus.on('goldChanged',()=>{
        if(nestedTask===undefined){nestedTask=false;nestedTask=farm.claimTask('main_plant_wheat');}
      });
      farm.taskProgress.main_plant_wheat=10;
      assert(farm.claimTask('main_plant_wheat'));
      bus.on('goldChanged',()=>{
        if(nestedMedal===undefined){nestedMedal=false;nestedMedal=farm.claimAchievement('first_craft');}
      });
      assert(farm.claimAchievement('first_craft'));
      farm.saveGame();
      const legacy=JSON.parse(storage.get(key));
      legacy.unlockedRecipes=mods.RecipeConfig.getAllRecipes().map(r=>r.id);
      delete legacy.claimedTasks;
      storage.set(key,JSON.stringify(legacy));
      const after=restart();
      const result={flour,queued,nestedTask,nestedMedal,
        premature:after.achievements.includes('recipes_all'),
        legacyRepeat:after.claimTask('main_plant_wheat')};
      console.log('B4 regression flags',JSON.stringify(result));
      assert.deepEqual(result,{flour:false,queued:false,nestedTask:false,nestedMedal:false,premature:false,legacyRepeat:false});
      assert(after.achievements.includes('first_craft'));assert(!after.claimAchievement('first_craft'));
    }
    {
      freshFarm();let farm=restart();
      farm.gold=1000000;
      const recipes=mods.RecipeConfig.getAllRecipes();
      const buildings=Object.values(ITEM_DB).filter(x=>x.category===mods.ItemConfig.ItemCategory.BUILDING);
      const max=Math.max(20,...recipes.map(r=>r.requiredLevel),...seeds.concat(buildings).map(x=>x.unlockLevel));
      const ids=rows=>rows.map(r=>r.id).sort();
      for(let level=1;level<=max;level++){
        if(level>1)farm.addExperience(farm.nextLevelExp-farm.experience);
        assert.equal(farm.playerLevel,level);
        assert.deepEqual([...farm.unlockedRecipes].sort(),ids(recipes.filter(r=>r.requiredLevel<=level)));
        assert.deepEqual(ids(levelSystem.getAvailableSeeds(level)),ids(seeds.filter(s=>s.unlockLevel<=level)));
        for(const item of buildings.filter(x=>x.unlockLevel===level+1)){
          const before=inv.getItemCount(item.id);
          shop.buySeed({...ui,refreshTopBar(){}},item);assert.equal(inv.getItemCount(item.id),before);
        }
        for(const item of buildings.filter(x=>x.unlockLevel===level)){
          const before=inv.getItemCount(item.id);
          shop.buySeed({...ui,refreshTopBar(){}},item);assert.equal(inv.getItemCount(item.id),before+1,item.id);
        }
        for(const threshold of [10,20])assert.equal(farm.achievements.includes('level_'+threshold),level>=threshold);
        assert.equal(farm.achievements.includes('recipes_all'),recipes.every(r=>r.requiredLevel<=level));
        farm.saveGame();farm=restart();assert.equal(farm.playerLevel,level);
      }
      console.log('PASS B4 levels',max,'recipes',recipes.length,'seeds',seeds.length,'buildings',buildings.length);
      const tasks=mods.TaskConfig.TASK_DEFINITIONS;
      for(const task of tasks){
        assert(['farm','shop','craft','inventory'].includes(task.action));
        const {event,itemId}=task.trigger;
        const payload={count:1,itemId,cropType:itemId,recipe:{product:{itemId}}};
        for(let i=0;i<=task.target;i++)farm.advanceTaskProgress(event,payload);
        const cash=farm.gold,bag=task.rewards.filter(r=>r.type==='item');
        const counts=bag.map(r=>inv.getItemCount(r.itemId));
        assert(farm.claimTask(task.id),task.id);assert(!farm.claimTask(task.id));
        assert.equal(farm.gold,cash+task.rewards.filter(r=>r.type==='gold').reduce((n,r)=>n+r.count,0));
        bag.forEach((r,i)=>assert.equal(inv.getItemCount(r.itemId),counts[i]+r.count));
      }
      farm.saveGame();farm=restart();assert(farm.getTasks().every(t=>t.claimed));
      const old=JSON.parse(storage.get(key));delete old.claimedTasks;delete old.claimedDailyQuests;
      storage.set(key,JSON.stringify(old));farm=restart();assert(farm.getTasks().every(t=>t.claimed));
      now+=day;assert(farm.getTasks().every(t=>t.category==='daily'?!t.claimed&&t.progress===0:t.claimed));
      console.log('PASS A4 reward and daily rollover',tasks.length);
    }
  } finally {Date.now=realNow}
}
// Node-level regression using the actual guide, avatar painter and tween callbacks.
{
  const scene=fs.readFileSync('Web/assets/scripts/ui/mainui/core/MainUIScene.ts','utf8');
  const out={};
  class N {
    static EventType={TOUCH_END:'tap'};
    constructor(name){Object.assign(this,{name,children:[],active:true,isValid:true,activeInHierarchy:true,data:new Map()})}
    addChild(n){n.parent=this;this.children.push(n)}
    removeFromParent(){this.parent.children=this.parent.children.filter(n=>n!==this)}
    getChildByName(name){return this.children.find(n=>n.name===name)}
    addComponent(T){const value=new T();value.node=this;this.data.set(T,value);return value}
    getComponent(T){
      if(T===Transform&&!this.data.has(T)&&this.worldPosition){
        const sizes={CatalogCloseHitArea:[54,54],Seed_seedWheat:[48,48],CraftProgressBg:[164,12],CraftProgressText:[40,18],TaskGoButton:[52,25]};
        this.addComponent(T).setContentSize(...(sizes[this.name]||[80,80]));
      }
      return this.data.get(T)
    }
    setPosition(x,y){this.position={x,y}}
    setScale(x,y){this.sy=y} setSiblingIndex(){}
    getSiblingIndex(){return 0}
    on(k,fn){this[k]=fn}
    destroy(){this.isValid=false}
  }
  class Transform{anchorX=.5;anchorY=.5;setContentSize(w,h){this.w=this.width=w;this.h=this.height=h}convertToNodeSpaceAR(p){return p}
    convertToWorldSpaceAR(p,out={}){const w=this.node.worldPosition,k=this.node.factor||1;return Object.assign(out,{x:w.x+p.x*k,y:w.y+p.y*k})}}
  class Label{static HorizontalAlign={LEFT:1};static VerticalAlign={TOP:1};static Overflow={CLAMP:1}}
  class Graphics{constructor(){this.clear()}clear(){this.rects=[];this.corners=0}rect(...r){this.rects.push(r)}fill(){}stroke(){}moveTo(){this.corners++}lineTo(){}}
  const finishStars=[];
  const cc={Node:N,Label,Graphics,BlockInputEvents:class{},Color:class{constructor(...rgba){this.rgba=rgba}},UIOpacity:class{},UITransform:Transform,
    Vec3:class{constructor(x,y){this.x=x;this.y=y}},view:{getVisibleSize:()=>({width:360,height:645})},
    Tween:{stopAllByTarget(){}},tween:n=>({steps:[],repeatForever(seq){if(n){n.loop=seq;seq.bindTarget(n)}return this},bindTarget(node){n=node},bindNodeState(){return this},
      to(t,v){this.steps.push(()=>{
        if(n.name?.startsWith('SignInSpark')&&v.position){
          (n.fallPath??=[]).push(v.position.y);
        }
        Object.assign(n,v)
      });return this},
      delay(){return this},call(f){this.steps.push(f);return this},
      start(){if(n?.name?.startsWith('SignInSpark'))finishStars.push(()=>this.steps.forEach(f=>f()));
        else for(const f of this.steps)f()}})};
  const icons=[],farm={guideStep:{action:'plant',title:'1/7 点空地种小麦 ›',message:'你好呀，我是小葵！'}};
  const deps={cc,LandSystem:{LandSystem:{getInstance:()=>({getAllBlocks:()=>[{state:'empty',id:0}]})}},GameManager:{getInstance:()=>farm},UIDraw:{fillRoundRect(n,w,h,r,c){n.fillSpec=[w,h,r,...c.rgba]},strokeRoundRect(){}}};
  cc.Button=class{};cc.LabelOutline=class{};
  const flights=[];
  deps.ImageCache={ImageCache:{getInstance:()=>({previewMetrics(){assert.fail('closed meter sampled metrics')}})}};
  deps.UIWidgetFactory={setTextButtonVisual(_,node,skin,text){node.skin=skin;node.caption=text},
    setTextButtonLabel(node,text){node.caption=text}};
  deps.MainUIRewardAnimation={animateRewardsToInventory:(_,items)=>flights.push(items)};
  const moduleText=ts.transpileModule(scene+'\nexport { mountAvatarMotion, createWorldSwitchButton };',{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  new Function('require','exports',moduleText)(id=>{
    const key=id.split('/').pop();
    return key==='GameManager'?{GameManager:deps.GameManager}:deps[key]||mods[key]||{};
  },out);
  const root=new N('root'),avatar=new N('Avatar'),image=new N('AvatarImage'),top=new N('top');
  const ui={node:root,topBar:top,panels:{task:{active:false}},landTiles:Array.from({length:15},()=>Object.assign(new N('tile'),{worldPosition:{x:-86,y:55}})),
    applyUiIcon(k,n){n.icon=k;icons.push(k)},makeLabel(s,size,color,bold,x,y){const n=new N('text');n.setPosition(x,y);n.addComponent(Transform);n.addComponent(Label).string=s;return n}};
  avatar.addChild(image);top.addChild(avatar);image.addComponent(cc.UIOpacity);
  image.setPosition(0,-12);out.mountAvatarMotion(ui,image,'summer');
  const guide=out.createFarmGuide(ui),layer=root.getChildByName('FarmGuide'),card=layer.getChildByName('GuideDialogue');
  const sign=avatar.getChildByName('GuideAway'),body=card.getChildByName('GuideText');
  guide.show(farm.guideStep);guide.update(.1);
  assert(sign.active&&!image.active&&card.active);assert.equal(sign.icon,'guideAway');
  assert.equal(body.getComponent(Label).string,'你好');assert.equal(body.getComponent(Transform).w,196);
  const socket=card.getChildByName('GuidePortraitArea'),portrait=socket.getChildByName('GuidePortrait');
  assert(!socket.getChildByName('GuidePortraitBackdrop'));assert.deepEqual(socket.children,[portrait]);
  assert(!socket.getChildByName('GuidePortraitLedge'));assert.equal(portrait.getComponent(Transform).w,94);
  assert.equal(card.getChildByName('GuideTitle').position.y-12-(body.position.y+27),10);
  assert.equal(card.getChildByName('GuidePrompt').skin,'confirm');
  assert.equal(card.getChildByName('GuideSkip').skin,'neutral');
  const dock=card.position.y;
  let hides=0,shown=true;
  Object.defineProperty(layer,'active',{get:()=>shown,set:v=>{if(!v)hides++;shown=v}});
  const shade=layer.getChildByName('GuideShade'),cursor=layer.getChildByName('GuideCursor');
  assert.equal(cursor.icon,'guideCursor');assert(!cursor.getComponent(Graphics));
  const guards=shade.children.slice();
  assert.equal(guards.length,4);
  function blocked(x,y){
    return shade.active && guards.some(g=>{
      const t=g.getComponent(Transform);
      return g.active&&g.getComponent(cc.BlockInputEvents)&&Math.abs(g.position.x-x)<=t.w/2&&Math.abs(g.position.y-y)<=t.h/2;
    });
  }
  assert.equal(shade.getComponent(Graphics).rects.length,4);assert.equal(shade.getComponent(Graphics).corners,4);
  assert(guide.allowsLand(0));assert(!blocked(-86,55));
  for(const [x,y] of [[0,55],[-86,-31],[-140,55],[-86,150]])assert(blocked(x,y));
  for(let i=1;i<15;i++)assert(!guide.allowsLand(i));
  ui.farmGuide=guide;
  actions.handleLandClick(ui,1);actions.handleLockedLandClick(ui,14);
  const tile=ui.landTiles[0];
  ui.landTiles[0]=Object.assign(new N('replacement'),{worldPosition:{x:0,y:-31}});
  function drawnHole(){
    const [top,bottom,left,right]=shade.getComponent(Graphics).rects;
    const l=left[0]+left[2],r=right[0],b=bottom[1]+bottom[3],t=top[1];
    return [(l+r)/2,(b+t)/2,r-l,t-b].map(x=>Math.round(x*1000)/1000);
  }
  tile.isValid=false;guide.update(.01);
  assert(blocked(-86,55)&&!blocked(0,-31));assert.equal(cursor.getComponent(cc.UIOpacity).opacity,0);
  guide.update(.11);assert.deepEqual(drawnHole(),[-43,12,80,80]);
  assert(blocked(-43,12),'intermediate plot remains blocked');
  guide.update(.12);assert.deepEqual(drawnHole(),[0,-31,80,80]);
  assert.equal(cursor.getComponent(cc.UIOpacity).opacity,255);
  const stableMask=shade.getComponent(Graphics).rects;guide.update(.016);
  assert.strictEqual(shade.getComponent(Graphics).rects,stableMask);
  console.log('PASS visual glide 240ms: halfway (-43,12) blocked, destination only, no idle redraw');
  assert(!blocked(0,-31)&&blocked(-86,55));assert(guide.allowsLand(0));
  guards.forEach((g,i)=>assert.equal(g,shade.children[i]));
  guide.show({...farm.guideStep});card.tap();assert.equal(body.getComponent(Label).string,farm.guideStep.message);
  card.tap();guide.update(.1);assert(!card.active&&!layer.getChildByName('GuideShade').active);
  assert(guide.allowsLand(1)&&!blocked(-86,55));
  const replay=layer.getChildByName('GuideReplay');assert.equal(replay.skin,'amber');assert(!replay.getComponent(Graphics));
  replay.tap();guide.update(.1);assert(card.active);
  const panel=ui.panels.task=new N('task'),close=new N('CatalogCloseHitArea');
  close.worldPosition={x:140,y:160};panel.addChild(close);guide.update(.1);card.tap();
  assert(layer.active&&body.getComponent(Label).string.includes('关掉'));
  assert.equal(layer.getChildByName('GuideCursor').position.x,140);
  panel.active=false;
  const bubble=ui.bubbleRoot=new N('bubble'),seed=new N('Seed_seedWheat');
  const selector=new N('SeedBubble');bubble.addChild(selector);
  seed.worldPosition={x:-45,y:75};selector.addChild(seed);guide.update(.001);card.tap();
  assert(layer.active&&body.getComponent(Label).string.includes('种子'));
  assert.equal(layer.getChildByName('GuideCursor').position.x,-45);
  assert(!guide.allowsLand(0)&&!guide.allowsLand(1));assert(blocked(0,55)&&!blocked(-45,75));
  console.log('PASS A6 input: 4 reused blockers, target only, 14 other plots denied, replacement, fold, seed mask and PNG cursor');
  bubble.children=[];guide.update(.001);card.tap();assert.equal(body.getComponent(Label).string,farm.guideStep.message);
  assert.equal(card.position.y,dock);
  guide.show(null);
  guide.show({action:'harvest',title:'中间状态',message:'不应显示'});
  guide.show({...farm.guideStep,title:'下一格',message:'再种一株小麦'});
  guide.update(.001);
  assert.equal(card.getChildByName('GuideTitle').getComponent(Label).string,'下一格');
  assert.equal(body.getComponent(Label).string,'再');assert(shade.active&&cursor.active);
  assert.equal(hides,0);assert.equal(card.position.y,dock);
  assert.equal(socket.getChildByName('GuidePortrait'),portrait);
  console.log('PASS A6 frame: popup open/close within 1ms tick, final step only, 0 layer hides, same dock, 10px title gap, unframed portrait and action buttons, first glyph + shade + arrow together');
  assert.equal(layer.getChildByName('GuideDialogue'),card);
  console.log('PASS A6: unrelated panel -> close, seed bubble -> wheat, back to field, same dialogue node');
  const savedSlots=inv.slots;
  inv.slots=[{itemId:'wheat',count:4}];
  farm.getFarmOrders=()=>[{itemId:'flour',count:1}];
  farm.getTasks=()=>[{id:'main_plant_wheat',category:'main',progress:10,target:10}];
  ui.taskCategory='main';
  let x=20;
  for(const [action,name,path] of [
    ['sell','inventory','InventorySlot_0'],['sell','dialog','GuideWheatSale/Sell'],
    ['buy','shop','MarketplaceItem_seedWheat/MarketplaceBuy'],
    ['craft','craft','CraftRecipe_R001'],['craft','craft','CraftActionButton'],
    ['deliver','orders','Ticket0/Action'],['claim','task','TaskCard_main_plant_wheat/TaskGoButton'],
  ]){
    if(action==='deliver')inv.slots=[{itemId:'flour',count:1}];
    if(path==='CraftActionButton')ui.selectedCraftRecipeId='R001';
    const page=new N(name);
    if(name==='dialog')ui.dialogRoot=page;else ui.panels[name]=page;
    let button=page;
    for(const id of path.split('/')){const n=new N(id);button.addChild(n);button=n}
    button.worldPosition={x:++x,y:-72};
    farm.guideStep={action,title:name,message:'继续'};
    guide.show(farm.guideStep);guide.update(.11);
    assert(layer.active&&card.active,path);
    assert.equal(layer.getChildByName('GuideCursor').position.x,x,path);
    assert.equal(layer.getChildByName('GuideDialogue'),card);
    if(name==='shop'||name==='orders'){
      const exit=new N('CatalogCloseHitArea');exit.worldPosition={x:148,y:150};page.addChild(exit);
      bubble.addChild(new N('RewardFlight_0'));
      farm.guideStep={action:name==='shop'?'craft':'claim',title:'下一步',message:'下一步'};
      guide.show(farm.guideStep);guide.update(.001);
      assert(shade.active&&cursor.active);assert.equal(cursor.position.x,148);
      assert(!blocked(148,150));assert(blocked(0,0));bubble.children=[];
    }
    if(path==='CraftActionButton'){
      farm.guideStep={...farm.guideStep,waiting:true,title:'面粉制作中'};
      guide.show(farm.guideStep);guide.update(.001);
      assert(shade.active&&blocked(0,40)&&!cursor.active);
      const bar=new N('CraftProgressBg');bar.worldPosition={x:-45,y:-40};page.addChild(bar);
      const pct=new N('CraftProgressText');pct.worldPosition={x:61,y:-40};page.addChild(pct);
      guide.update(.001);assert(shade.active&&!blocked(-45,-40)&&!blocked(61,-40)&&blocked(-45,-75)&&!cursor.active);
      inv.slots.push({itemId:'speedTicket',count:1});
      const finish=new N('CraftFinishButton');finish.worldPosition={x:36,y:-72};page.addChild(finish);
      guide.show(farm.guideStep);guide.update(.001);assert(cursor.active&&cursor.position.x===36);
      ui.dialogRoot.active=true;const ticket=new N('TicketMaturityCard');ticket.worldPosition={x:71,y:-54};
      ui.dialogRoot.addChild(ticket);guide.update(.001);assert(cursor.active&&cursor.position.x===71&&!card.active);ui.dialogRoot.active=false;
    }
    page.active=false;
  }
  inv.slots=savedSlots;
  // Exercise the real daily tab artwork coordinates and a scrolled claim visual.
  const rewardTasks=[{id:'main_plant_wheat',category:'main',progress:10,target:10},
    {id:'plant_5',category:'daily',progress:5,target:5}];
  farm.getTasks=category=>rewardTasks.filter(t=>!category||t.category===category);
  const tabsModule={};
  const taskSource=fs.readFileSync('Web/assets/scripts/ui/mainui/panels/MainUITaskPanels.ts','utf8');
  new Function('require','exports',ts.transpileModule(taskSource,{compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(id=>{
    const name=id.split('/').pop();
    if(name==='MainUICatalogPanel')return {bindCatalogPressFeedback(){},clearCatalogPanelChrome(){},drawCommonPanelBackground(){},drawRibbonTitle(){},createCatalogCloseHitArea(){},setupCategoryTabVisual(){},bindCategoryTabPressFeedback(){}};
    return name==='GameManager'?{GameManager:deps.GameManager}:deps[name]||mods[name]||{};
  },tabsModule);
  Graphics.prototype.circle=()=>{};
  Graphics.prototype.roundRect=()=>{};
  cc.Button.EventType={CLICK:'click'};
  let attempts=0;
  Object.assign(farm,{dailySignInDay:0,getMissedDailySignInDay:()=>null,isDailySignInClaimable:()=>!farm.dailySignInDay,
    getDailySignInDisplayDay:()=>1,claimDailySignIn(){attempts++;this.dailySignInDay=1;return {day:1,type:'gold',count:500,label:'金币'}}});
  const bookBody=new N('body');bookBody.addComponent(Transform);
  const signUI={...ui,panels:{signIn:new N('signIn')},clearPanelBody:()=>bookBody,createItemIcon:id=>new N(id)};
  const signPanel=signUI.panels.signIn;
  signPanel.position={x:0,y:29.5};signPanel.scale={x:1,y:1};
  const previewBody=new N('body');previewBody.addComponent(Transform);
  tabsModule.renderDailySignInPanel({...signUI,clearPanelBody:()=>previewBody});
  const preview=previewBody.getChildByName('SignInShade');
  assert(!preview.getChildByName('SignInTodayHit').getComponent(cc.Button));
  preview.tap();
  assert(!preview.isValid&&!previewBody.getChildByName('SignInShade'));
  assert.equal(attempts,0);
  assert(previewBody.getChildByName('DailySignInClaimButton').active);
  console.log('PASS sign dismissal without claim');
  const deferredClaim=previewBody.getChildByName('DailySignInClaimButton');
  deferredClaim.worldPosition={clone:()=>({x:0,y:-178})};
  deferredClaim.click();deferredClaim.click();assert.equal(attempts,1);assert.equal(flights.length,1);
  assert(previewBody.getChildByName('SignInDay_1').getChildByName('ClaimedMark'));
  const deferredRain=signUI.node.getChildByName('SignInRain');
  assert(deferredRain && finishStars.length>=24 && finishStars.length<=36);
  finishStars.splice(0).forEach(f=>f());
  assert(!deferredRain.isValid);
  farm.dailySignInDay=0;attempts=0;flights.length=0;
  tabsModule.renderDailySignInPanel(signUI);
  const todayNode=bookBody.getChildByName('SignInDay_1'),otherDay=bookBody.getChildByName('SignInDay_2');
  const signShade=bookBody.getChildByName('SignInShade'),signHit=signShade.getChildByName('SignInTodayHit');
  const centerCard=signHit.getChildByName('SignInFocusCard');
  assert.deepEqual(todayNode.position,{x:-120,y:58});assert(!todayNode.loop&&!todayNode.getChildByName('SignInBack'));
  assert(bookBody.children.indexOf(bookBody.getChildByName('SignInSummary'))<bookBody.children.indexOf(signShade));
  assert(bookBody.children.indexOf(bookBody.getChildByName('SignInFooterHint'))<bookBody.children.indexOf(signShade));
  assert(bookBody.children.indexOf(bookBody.getChildByName('DailySignInClaimButton'))>bookBody.children.indexOf(signShade));
  assert.equal(signShade.position.y,-29.5);assert(signShade.getComponent(cc.BlockInputEvents));
  const oldSize=cc.view.getVisibleSize;
  cc.view.getVisibleSize=()=>({width:324,height:756});
  signPanel.scale={x:.9,y:.9};signPanel.position.y=-53;signShade['sign-layout']();
  assert.deepEqual(signShade.getComponent(Graphics).rects,[[-180,-420,360,840]]);
  assert.equal(Math.round(signShade.position.y*.9-53),0);
  cc.view.getVisibleSize=oldSize;signPanel.scale={x:1,y:1};signPanel.position.y=29.5;signShade['sign-layout']();
  assert.deepEqual(signHit.position,{x:0,y:0});assert.deepEqual(centerCard.position,signHit.position);
  assert(signShade.active&&centerCard.getChildByName('SignInBack')&&!otherDay.getChildByName('SignInBack'));
  assert.deepEqual(signShade.getComponent(Graphics).rects,[[-180,-322.5,360,645]]);
  const back=centerCard.getChildByName('SignInBack'),front=centerCard.getChildByName('SignInFront');
  assert.equal(front.icon,'signFocusFront');assert.equal(back.icon,'signFocusBack');
  assert(!centerCard.getComponent(Graphics)&&!centerCard.getChildByName('CurrentDayGlow'));
  assert.equal(front.getChildByName('RewardIcon').icon,'gold');
  const seq=centerCard.loop.steps;assert.equal(seq.length,6);
  seq[0]();seq[1]();assert.equal(centerCard.scale.x,.025);assert(back.active&&!front.active);
  seq[2]();seq[3]();seq[4]();seq[5]();assert(!back.active);
  assert.equal(signHit.getComponent(Transform).width,138);
  assert.equal(signHit.getComponent(Transform).height,189);assert(!otherDay.loop);
  assert(front.active);
  console.log('PASS focus artwork: 138x189 independent front/back, only one visible, live gold reward');
  console.log('PASS sign flip: full shade, front/back, steady hit width, only today');
  signHit.worldPosition={clone:()=>({x:0,y:0})};
  assert(!signHit.getComponent(cc.Button));
  assert.equal(signShade.getComponent(cc.UIOpacity).opacity,255);
  bookBody.getChildByName('DailySignInClaimButton').click();
  const overlay=signUI.node.getChildByName('SignInRain');
  assert(overlay && !overlay.getComponent(cc.BlockInputEvents));
  assert(!signShade.active&&!signShade.isValid);
  assert(finishStars.length>=24 && finishStars.length<=36);
  signPanel.active=false;
  finishStars.slice(1).forEach(f=>f());assert(overlay.active && overlay.isValid);
  finishStars[0]();assert(!overlay.isValid);
  signPanel.active=true;
  console.log('PASS sign: independent rain survives panel close and releases after final star');
  bookBody.getChildByName('DailySignInClaimButton').click();
  assert.equal(attempts,1);assert.equal(flights.length,1);flights.length=0;
  assert.equal(bookBody.getChildByName('SignInDay_2'),otherDay);
  assert(bookBody.getChildByName('SignInDay_1').getChildByName('ClaimedMark'));
  assert(bookBody.getChildByName('SignInSummary').children[1].getComponent(Label).string.includes('签到成功'));
  assert(icons.includes('rewardStar'));
  const rain=overlay.children.filter(n=>n.name.startsWith('SignInSpark'));
  assert.equal(rain.length,finishStars.length);
  assert.equal(new Set(rain.map(n=>n.position.x)).size,rain.length);
  const xs=rain.map(n=>n.position.x).sort((a,b)=>a-b);
  assert(new Set(xs.slice(1).map((x,i)=>Math.round(x-xs[i]))).size>3);
  assert(new Set(rain.map(n=>n.position.y)).size>10);
  assert(new Set(rain.map(n=>n.angle)).size>10);
  for(const n of rain){
    const [floor,high,land,low,rest]=n.fallPath;
    assert(floor < -280 && floor > -323);
    assert(high>low && low>floor);
    assert.equal(floor,land);assert.equal(land,rest);
  }
  console.log('PASS sign: two bounces, distinct landing positions, group fade');
  console.log('PASS sign: explicit claim button, one claim, one flight, stamp, stars, sibling identity');
  farm.pastureUnlocked=false;
  const switchUI={...ui,node:new N('switchUI'),createItemIcon:id=>new N(id)};out.createWorldSwitchButton(switchUI);
  const lock=switchUI.worldSwitchButton.getChildByName('PastureLock');
  const pastureBoard=switchUI.worldSwitchButton.getChildByName('Arrow');
  assert(lock.active && pastureBoard.active);
  assert.equal(pastureBoard.getChildByName('Board').icon,'entryPastureArrow');
  assert.equal(pastureBoard.children.length,1);
  assert.equal(lock.getChildByName("LockIcon").icon,"chickenSlotLock");
  const greenTile=switchUI.worldSwitchButton.getChildByName('WorldSwitchGlow');
  farm.pastureUnlocked=true;
  const unlocked={...ui,node:new N('unlocked'),createItemIcon:id=>new N(id)};out.createWorldSwitchButton(unlocked);
  assert(!unlocked.worldSwitchButton.getChildByName('PastureLock').active);
  assert.equal(unlocked.worldSwitchButton.getChildByName('Arrow').getChildByName('Board').icon,'entryPastureArrow');
  assert(unlocked.worldSwitchButton.getChildByName('Arrow').active);
  const unlockedTile=unlocked.worldSwitchButton.getChildByName('WorldSwitchGlow');
  assert(unlockedTile.active);assert.deepEqual(unlockedTile.fillSpec,greenTile.fillSpec);
  console.log('PASS pasture icon: wordless cow sign and separate lock');
  let opened='';
  const savedInventory=inv.slots;inv.slots=[{itemId:'goldBoostCard',count:2}];
  const signEntryUI={...ui,dialogRoot:{active:false},worldSwitching:false,node:new N('entries'),panels:{},showPanel:name=>opened=name,
    useInventoryTool:slot=>opened=slot,createItemIcon:id=>new N(id)};
  out.createDailySignInEntry(signEntryUI);
  const menu=signEntryUI.node.getChildByName('MoreMenu'),launcher=signEntryUI.node.getChildByName('MoreEntry');
  assert(!menu.active && launcher.getChildByName('Badge'));
  for(const id of ['DailySignInEntry','TitleEntry','MedalEntry','LedgerEntry']){
    assert(!signEntryUI.node.getChildByName(id));assert(menu.getChildByName(id));
  }
  launcher.tap();assert(menu.active);
  const signEntry=menu.getChildByName('DailySignInEntry');
  assert(signEntry.getChildByName('Badge'));assert.equal(signEntry.getChildByName('Icon').icon,'entryCalendar');
  signEntry.tap();assert.equal(opened,'signIn');assert(!menu.active);
  launcher.tap();menu.getChildByName('BoostQuick_goldBoostCard').tap();assert.equal(opened,0);
  launcher.tap();menu.getChildByName('Close').tap();assert(!menu.active);
  inv.slots=savedInventory;
  console.log('PASS More menu: sign in, boost slot, close and stable shortcuts');
  const tasks=ui.panels.task=new N('task');
  ui.taskCategory='main';tabsModule.drawTaskCategoryTabs(ui,tasks);
  const daily=tasks.getChildByName('TaskTabHit_1');
  assert.deepEqual(daily.position,{x:-36,y:155});
  daily.worldPosition={x:daily.position.x,y:daily.position.y-55};
  farm.guideStep={action:'claim',title:'领奖',message:'领取任务奖励'};
  guide.show(farm.guideStep);guide.update(.01);
  assert.equal(cursor.position.x,-36);assert(!blocked(-76,100)&&!blocked(4,100)&&blocked(10,100)&&blocked(-36,128));
  guide.update(.24);assert.deepEqual(drawnHole(),[-36,100,82,46]);
  ui.taskCategory='daily';
  const dailyCard=new N('TaskCard_plant_5'),claimHit=new N('TaskGoButton'),skin=new N('TaskGoButtonVisual');
  tasks.addChild(dailyCard);dailyCard.addChild(claimHit);claimHit.addChild(skin);
  skin.addComponent(Transform).setContentSize(52,25);skin.worldPosition={x:112,y:20};
  guide.update(.016);assert(cursor.position.x===112&&!blocked(112,20)&&!blocked(137,32)&&blocked(112,-1)&&blocked(82,20));
  guide.update(.104);assert.deepEqual(drawnHole(),[38,60,67,35.5]);
  guide.update(.12);assert.deepEqual(drawnHole(),[112,20,52,25]);
  skin.worldPosition.y=-41;guide.update(.016);
  assert.deepEqual(drawnHole(),[112,-41,52,25]);
  skin.factor=.8;guide.update(.016);assert.deepEqual(drawnHole(),[112,-41,41.6,20]);skin.factor=1;
  console.log('PASS tab -> claim: 82x46 -> 67x35.5 -> 52x25, scroll stays attached');
  assert(!blocked(112,-41)&&blocked(112,20));assert.equal(layer.getChildByName('GuideDialogue'),card);
  tasks.active=false;
  console.log('PASS A6 daily: actual tab -36/100, opening 82x46 -> claim 52x25, scaled 41.6x20, follows 61px scroll, same dialogue');
  const shovel=ui.shovelEntry=new N('ShovelEntry');shovel.worldPosition={x:160,y:-101};
  farm.guideStep={action:'shovel',practicePlot:4,title:'练习铲子',message:'点铲子'};
  guide.show(farm.guideStep);guide.update(.01);assert.equal(cursor.position.x,160);assert(!guide.allowsLand(4));
  ui.demolitionMode=true;guide.update(.01);assert(guide.allowsLand(4)&&!guide.allowsLand(3));
  ui.demolitionMode=false;
  console.log('PASS rounded mask: four wedges + 4 reused guards; shovel entry -> exact practice plot');
  console.log('PASS A6 panel targets: wheat slot, sale, buy seed, flour recipe/start, ready order, reward; same card');
  const book=new N('CatalogEntry');book.worldPosition={x:-160,y:-1};root.addChild(book);
  farm.guideStep={action:'catalog',title:'收集图鉴',message:'去图鉴'};farm.catalogPending=['wheat','flour'];
  guide.show(farm.guideStep);guide.update(.01);assert(cursor.active&&cursor.position.x===-160&&!blocked(-160,-1));
  const quest=ui.panels.quest=new N('quest'),reveal=new N('CatalogReveal');
  quest.addChild(reveal);guide.update(.01);assert(!layer.active);
  const quit=new N('CatalogCloseHitArea');quit.worldPosition={x:148,y:212};quest.addChild(quit);
  reveal.active=false;farm.catalogPending=[];farm.guideStep={action:'claim',title:'任务',message:'领奖'};
  guide.show(farm.guideStep);guide.update(.01);
  assert(layer.active&&cursor.position.x===148);quest.active=false;guide.update(.01);
  assert.equal(card,layer.getChildByName('GuideDialogue'));
  console.log('PASS catalog guide: after delivery -> book -> unobstructed reveal -> catalog close; same dialogue; no task close tip');
  let finishButton,shownCount=0;
  ui.showDialog=(title,msg,buttons)=>{
    assert.equal(title,'新手引导完成');shownCount++;finishButton=buttons[0];ui.dialogRoot.active=true;
  };
  ui.closePanelWithAnimation=p=>p.active=false;
  const closeTask=new N('CatalogCloseHitArea');closeTask.worldPosition={x:138,y:226};
  ui.panels.task.addChild(closeTask);
  const smiles=()=>icons.filter(k=>k==='avatarMotionPose5').length;
  const beforeSmile=smiles();
  ui.panels.task.active=true;farm.guideStep=null;guide.show(null);guide.finish();guide.update(.1);
  assert(layer.active&&image.active&&!sign.active&&!card.active);
  assert(cursor.active&&cursor.position.x===138&&!blocked(138,226)&&blocked(0,0));
  assert(!layer.getChildByName('GuideCloseTip'));assert.equal(cursor.sy,-1);assert.equal(cursor.position.y,183);
  ui.panels.task.closing=true;guide.update(.1);assert(!cursor.active);
  assert.equal(shownCount,0);assert.equal(smiles(),beforeSmile);
  ui.panels.task.active=false;guide.update(.001);assert.equal(finishButton.buttonY,-51);assert.equal(finishButton.text,'开始游戏');
  assert(finishButton.requireChoice);assert.equal(smiles(),beforeSmile);
  finishButton.cb();assert(smiles()>beforeSmile);const once=smiles();finishButton.cb();assert.equal(smiles(),once);
  ui.dialogRoot.active=false;guide.update(.1);
  assert.equal(shownCount,1);assert(!ui.panels.task.active);
  console.log('PASS A6: reward flights do not hide guide after shop/order, flour progress spotlight and load fallback, one completion prompt -> play');
  assert(guide.allowsLand(1));
  assert(!sign.active&&image.active);assert(icons.includes('avatarMotionPose5')&&icons.includes('avatarMotionFace2'));
  assert.equal(image.icon,'avatarMotionPose0');assert.equal(image.position.y,-12);
  assert.equal(image.getChildByName('AvatarExpression').active,false);
  const count=icons.length;guide.show(null);guide.update(.1);assert.equal(icons.length,count);
  assert.equal(avatar.getChildByName('AvatarImage'),image);
  ui.createItemIcon=id=>new N(id);
  const focusTarget=(name,x,y,w,h)=>{
    const n=new N(name);n.worldPosition={x,y};n.addComponent(Transform).setContentSize(w,h);return n;
  };
  ui.worldSwitchButton=focusTarget('WorldSwitchButton',156,92,38,46);
  ui.pastureTiles=[focusTarget('Pasture_2',0,48,82,82)];
  ui.activeWorld='farm';ui.dialogRoot.active=false;
  const chapterStep={chapter:'place',slotId:2,buildingId:'chickenCoop',title:'鸡舍解锁',message:'去牧场'};
  guide.show(chapterStep);guide.update(.25);assert.deepEqual(drawnHole(),[156,92,38,46]);
  assert.equal(cursor.icon,'guidePastureHand');assert.equal(cursor.position.x,156);assert(cursor.position.y>=136);
  ui.worldSwitching=true;guide.update(.01);assert(!layer.active);
  ui.worldSwitching=false;ui.activeWorld='pasture';guide.update(.25);
  assert.deepEqual(drawnHole(),[0,48,82,82]);assert.equal(cursor.icon,'guideCursor');
  const dialogBefore=ui.showDialog;
  let deferred=0,choices;
  Object.assign(farm,{gold:119,coopPrice:120,deferCoopGuide(){deferred++;guide.show(null)}});
  ui.showDialog=(title,msg,opts)=>{assert.match(msg,/还差 1 金币/);choices=opts};
  guide.show({...chapterStep,chapter:'shop',title:'购买鸡舍'});guide.update(.25);
  assert.deepEqual(choices.map(b=>b.text),['稍后建造','返回农场']);
  choices[0].cb();guide.update(.25);assert.equal(deferred,1);assert(!layer.active);
  assert.equal(ui.activeWorld,'pasture');ui.showDialog=dialogBefore;farm.gold=120;
  console.log('PASS coop defer: short by 1, both options, later releases mask; reminder tested on farm');
  ui.shopEntry=focusTarget('ShopEntry',158,40,38,46);
  guide.show({...chapterStep,chapter:'shop',title:'购买鸡舍'});guide.update(.25);
  assert.deepEqual(drawnHole(),[158,40,38,46]);
  const store=new N('shop'),rowCoop=new N('MarketplaceItem_chickenCoop');
  ui.panels.shop=store;store.addChild(rowCoop);
  rowCoop.addChild(focusTarget('MarketplaceBuy',-106,16,78,30));
  store.addChild(focusTarget('Close',146,230,40,40));
  guide.update(.25);assert.deepEqual(drawnHole(),[-106,16,78,30]);
  guide.show(chapterStep);guide.update(.25);assert.deepEqual(drawnHole(),[146,230,40,40]);
  store.active=false;guide.update(.25);assert.deepEqual(drawnHole(),[0,48,82,82]);
  console.log('PASS coop spotlight: shop entry -> buy -> close -> slab');
  const picker=new N('BuildingBubble'),pick=focusTarget('Building_chickenCoop',-70,154,58,58);
  ui.bubbleRoot.addChild(picker);picker.addChild(pick);guide.update(.25);
  assert.deepEqual(drawnHole(),[-70,154,58,58]);assert(layer.active&&shade.active);
  picker.removeFromParent();guide.update(.25);assert.deepEqual(drawnHole(),[0,48,82,82]);
  guide.show({...chapterStep,chapter:'egg',title:'收取第一枚鸡蛋'});guide.update(.25);
  const collectEgg=focusTarget('CoopCollect',-72,-142,132,32);
  const collectAll=focusTarget('CoopCollectAll',72,-142,132,32);
  collectAll.addComponent(cc.Button).interactable=true;
  const collectHit=collectEgg.addComponent(cc.Button);collectHit.interactable=false;
  ui.activeLivestockBuildingSlotId=2;
  ui.dialogRoot=new N('dialog');ui.dialogRoot.addChild(collectAll);ui.dialogRoot.addChild(collectEgg);
  guide.update(.1);assert(!layer.active);
  collectHit.interactable=true;ui.activeLivestockBuildingSlotId=3;
  guide.update(.1);assert(!layer.active);
  ui.activeLivestockBuildingSlotId=2;guide.update(.25);
  assert(layer.active&&shade.active);assert.deepEqual(drawnHole(),[-72,-142,132,32]);
  assert.equal(ui.dialogRoot.getChildByName('CoopCollectAll'),collectAll);
  assert.equal(layer.getChildByName('GuideDialogue'),card);
  console.log('PASS first egg: wait for single, ignore other coop, left CoopCollect 132x32, same dialogue and bulk button');
  guide.show(null);guide.update(.016);ui.dialogRoot.active=false;ui.activeWorld='farm';
  inv.slots=[];ui.activeWorld='pasture';ui.shopEntry=focusTarget('ShopEntry',158,40,38,46);
  guide.show({buildingId:'barn',title:'Lv.7 牛棚 ›',message:'商城买入后，点牧场空地放置。'});
  guide.update(.25);assert(layer.active);assert.deepEqual(drawnHole(),[158,40,38,46]);
  guide.show(null);guide.update(.016);ui.activeWorld='farm';
  console.log('PASS pasture: Lv6 down hand -> tile arrow -> Lv7 shop spotlight in pasture');
  console.log('PASS chapter UI: entry, clouds, tile, no early tap hint, collect button spotlight');
  farm.starterGiftItems=['seedWheat','cropSpeedTicket','speedTicket'].map((itemId,i)=>({itemId,count:[10,4,1][i]}));
  let claims=0;farm.claimStarterGift=()=>++claims===1;
  ui.createItemIcon=id=>new N(id);ui.itemName=id=>id;
  farm.guideStep={action:'plant',title:'1/7 种小麦',message:'点亮着的田地'};
  const opening=out.createFarmGuide(ui);
  const openingLayer=root.children.filter(n=>n.name==='FarmGuide').pop();
  const dialogue=openingLayer.getChildByName('GuideDialogue');
  opening.show(farm.guideStep);opening.update(.1);
  assert(openingLayer.active&&dialogue.active&&dialogue.position.y===-232.5);
  assert(!opening.allowsLand(0));dialogue.tap();assert.equal(dialogue.getChildByName('GuidePrompt').position.x,-44);
  assert.match(dialogue.getChildByName('GuideText').getComponent(Label).string,/新手礼包/);
  const gift=root.getChildByName('StarterGift'),box=gift.getChildByName('StarterGiftPanel');
  assert(gift.active&&gift.getComponent(cc.BlockInputEvents));assert.equal(claims,0);
  box.worldPosition={clone:()=>({x:0,y:0})};
  const claim=box.getChildByName('ClaimStarterGift');
  const giftButton=dialogue.getChildByName('GuidePrompt');
  assert.equal(giftButton.caption,'领取礼包');giftButton.tap({});claim.tap();
  assert(!box.active&&claims===1);
  for(let i=0;i<8;i++)opening.update(.1);
  assert(!opening.allowsLand(0)&&gift.isValid&&openingLayer.getComponent(cc.UIOpacity).opacity===0);
  opening.update(.1);opening.update(.1);
  assert(!gift.isValid&&openingLayer.active&&openingLayer.getComponent(cc.UIOpacity).opacity===255);
  assert.equal(dialogue,openingLayer.getChildByName('GuideDialogue'));assert(opening.allowsLand(0));
  assert(openingLayer.getChildByName('GuideShade').active);
  console.log('PASS A6 transition: same bottom dialogue, no tap during flight, spotlight after flight; return before close, close target only, happy only after Start');
  assert.deepEqual(flights.map(items=>items.map(x=>x.count)),[[10,4,1]]);
  console.log('PASS A6 gift: modal, double tap -> 1 claim, 1 flight batch; ticket-only crop and flour targets; task closed before completion, button +14');
  console.log('PASS A6 guide: single portrait, sign, spotlight, typewriter, full, fold, replay, panel delay, hands up + happy, idle same node once');

  // Exercise the actual UI sow order (plant then debit), not just a synthetic step.
  // Exercise the actual preview controls with a minimal browser host.
  {
    const debugGame=startGame(), devBefore=storage.get('MoeFarm_SaveData');
    deps.GameManager.getInstance=()=>debugGame;
    const previous=mods.env.PREVIEW;
    let host,resize,rerenders=0,levelRefreshes=0;
    const elem=()=>({style:{},children:[],offsetHeight:250,offsetWidth:242,offsetTop:6,
      append(...nodes){this.children.push(...nodes)},appendChild(n){this.children.push(n)},
      addEventListener(k,fn){this['on'+k]=fn},
      attachShadow(){return this.shadow=elem()},remove(){this.removed=true},setPointerCapture(){}});
    global.document={body:{appendChild(n){host=n}},createElement:elem};
    global.window={innerWidth:360,innerHeight:645,addEventListener(k,fn){resize=fn},
      removeEventListener(k,fn){assert.equal(resize,fn);resize=null}};
    global.location={search:''};
    const toolsUI={panels:{signIn:{active:true}},refreshAll(){assert.fail('level change rebuilt the UI')},refreshLevel(){levelRefreshes++},renderDailySignInPanel(){rerenders++}};
    try {
      mods.env.PREVIEW=false;debugGame.hasLoaded=true;
      assert.equal(out.mountPreviewTools(toolsUI),undefined);assert(!debugGame.previewAdjust('gold'));
      mods.env.PREVIEW=true;global.location.search='?debug=0';
      assert.equal(out.mountPreviewTools(toolsUI),undefined);assert(!host);
      global.location.search='';
      const tools=out.mountPreviewTools(toolsUI);
      const [,toggle,panel]=host.shadow.children;
      const [down,up,gold,diamond,today,week]=panel.children[2].children;
      assert(panel.hidden);toggle.onclick();assert(!panel.hidden&&down.disabled&&today.disabled);
      assert.equal(debugGame.playerLevel,1);const cost=debugGame.nextLevelExp;
      up.onclick();assert.equal(debugGame.playerLevel,2);assert(!down.disabled);
      down.onclick();assert.equal(debugGame.playerLevel,1);assert.equal(debugGame.nextLevelExp,cost);
      assert.equal(levelRefreshes,1);assert(!debugGame.previewAdjust('down'));
      assert.deepEqual(debugGame.unlockedRecipes,mods.RecipeConfig.getAllRecipes().filter(r=>r.requiredLevel<=1).map(r=>r.id));
      const oldGold=debugGame.gold,oldDiamond=debugGame.diamond;
      gold.onclick();diamond.onclick();assert.equal(debugGame.gold,oldGold+1000);assert.equal(debugGame.diamond,oldDiamond+100);
      debugGame.dailySignInDay=4;
      debugGame.lastDailySignInDate=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
      tools.refresh();assert(!today.disabled);today.onclick();assert(today.disabled);
      assert.equal(debugGame.getDailySignInDisplayDay(),4);assert(debugGame.claimDailySignIn());
      week.onclick();assert.equal(debugGame.dailySignInDay,4);week.onclick();assert.equal(debugGame.dailySignInDay,0);
      assert.equal(debugGame.getDailySignInDisplayDay(),1);assert.equal(rerenders,2);
      up.onclick();debugGame.saveGame();debugGame.loadGameData();
      assert.equal(debugGame.playerLevel,2);assert.equal(debugGame.lastDailySignInDate,'');
      assert.equal(storage.get('MoeFarm_SaveData'),devBefore);
      toggle.onclick();assert(panel.hidden);tools.dispose();assert(host.removed&&!resize);
      console.log('PASS preview GUI: release off, debug=0 hidden, +/- level and recipes, balances, replay day 4, reset week, reload, dev save untouched, cleanup');
    } finally {
      mods.env.PREVIEW=previous;delete global.window;delete global.document;delete global.location;
    }
  }
  {
    const game=startGame();game.skipGuide();
    while(game.playerLevel<6)game.addExperience(game.nextLevelExp-game.experience);
    const id=game.guideStep.slotId,world=LandSystem.getInstance(),before=game.gold;
    const local={MainUILandActions:{},MainUILandView:{},cc:{...cc,Mask:class{}},UIDraw:{...deps.UIDraw,fillRect(){}}};
    for(const key of ['MainUILandActions','MainUILandView']){
      const code=fs.readFileSync('Web/assets/scripts/ui/mainui/farm/'+key+'.ts','utf8');
      new Function('require','exports',ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)
        (path=>local[path.split('/').pop()]||mods[path.split('/').pop()]||{}, local[key]);
    }
    shop.buySeed({getSeedBuyPrice:item=>shop.getSeedBuyPrice(null,item),itemName:id=>id,toast(){}},ITEM_DB.chickenCoop);
    assert.equal(game.guideStep.chapter,'place');
    const sheet=new N('bubbles');sheet.removeAllChildren=()=>{sheet.children=[]};
    const sim={...ui,bubbleRoot:sheet,pastureTiles:[new N('Pasture_'+id)],activePastureSlotId:-1,
      pastureRoot:{position:{y:0},scale:{y:1}},dialogRoot:{active:false},toast(){},
      showDialog(){assert.fail('no inline sale')}};
    local.MainUILandView.handlePastureClick(sim,id);
    const menu=sheet.getChildByName('BuildingBubble');
    const cell=menu.getChildByName('BuildingViewport').getChildByName('BuildingContent').getChildByName('Building_chickenCoop');
    assert(cell);assert.equal(world.getBuildingSlot(id).state,'empty');assert.equal(game.gold,before-120);
    assert.equal(sheet.getChildByName('BuildingBubble'),menu);
    cell.tap();cell.tap();
    const deadline=world.getBuildingSlot(id).construction.end;
    const oldTime=Date.now;
    Date.now=()=>deadline;
    world.finishConstruction();
    assert.equal(world.getBuildingSlot(id).buildingId,'chickenCoop');assert.equal(game.gold,before-120);
    assert.equal(sim.activePastureSlotId,-1);assert.equal(game.guideStep.chapter,'egg');
    assert.equal(world.getLivestockSlotProduction(id,0).producedCount,1);
    Date.now=oldTime;
    console.log('PASS coop picker: shop -> slab -> inventory selector -> free first hen -> egg, no duplicate building charge');
  }
  {
    const gm=startGame(),land=LandSystem.getInstance();gm.gold=2000;
    const mount={},mod={cc,GameManager:{GameManager},LandSystem:{LandSystem},
      MainUIBarnRoom:{refreshBarnRoom:()=>true,barnPartnerName:()=> '哞哞'},
      MainUIChickenRoom:{getChickenMemberPreview:()=>({name:'小白'}),playChickenMemberArrival:(dialog,id,register)=>register(0)}};
    const source=fs.readFileSync('Web/assets/scripts/ui/mainui/rooms/MainUILivestockRooms.ts','utf8');
    new Function('require','exports',ts.transpileModule(source+';export {mountContracts};',
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)
      (path=>mod[path.split('/').pop()]||{},mount);
    for (const [id,kind,price] of [[0,'chickenCoop',30],[1,'barn',60]]) {
      assert(land.occupyBuildingSlot(id,kind));
      const shell=new N('root'), room=new N('LivestockDialog');shell.addChild(room);
      let choices;
      const screen={...ui,makeLabel:(s)=>{const n=new N('label');n.addComponent(Label).string=s;return n},
        applyUiIcon(){},dialogRoot:shell,activeLivestockBuildingSlotId:id,toast(){},scheduleOnce:fn=>fn(),
        showDialog(title,body,buttons){
          choices=buttons;
          if(buttons.length===2){assert(title.includes(id?'哞哞':'小白')||title.includes('全部'));assert(body.includes('24 小时')&&body.includes(price+' 金币'));return;}
          const popup=new N('DialogOverlay');shell.addChild(popup);popup.addComponent(Transform);
          buttons.forEach((b,i)=>{
            assert(['confirm','neutral'].includes(b.skin));
            for(const prefix of ['ButtonArt_','Button_']) popup.addChild(new N(prefix+i));
            const cb=b.cb;b.cb=()=>{popup.removeFromParent();cb()};
          });
        }};
      mount.mountContracts(screen,room,id,kind==='chickenCoop');
      assert.equal(room.children.length,0);const gold=gm.gold;
      const menu=room.__partnerMenu;
      menu(0);assert.deepEqual(choices.map(b=>b.text),['续约','全部续约','整栋移位']);
      const popup=shell.getChildByName('DialogOverlay');
      choices.forEach((b,i)=>{
        const art=popup.getChildByName('ButtonArt_'+i),hit=popup.getChildByName('Button_'+i);
        assert.deepEqual(art.position,hit.position);assert.equal(art.position.x,0);
        assert(b.imageWidth<=234 && Math.abs(art.position.y)+b.imageHeight/2<=128);
        if(i)assert(choices[i-1].buttonY-b.buttonY>b.imageHeight);
      });
      choices[0].cb();assert.equal(choices[1].text,'确认续约');choices[0].cb();assert.equal(gm.gold,gold);
      menu(0);choices[0].cb();choices[1].cb();choices[1].cb();assert.equal(gm.gold,gold-price);
      menu(0);choices[1].cb();choices[1].cb();assert.equal(gm.gold,gold-price*2);
      assert.equal(room.__partnerMenu,menu);
      assert(!land.getLivestockSlots(id)[1].hiredUntil);
    }
    const no=()=>{}, chicken={};
    Object.assign(mod,{MainUILandShared:{FARM_BUILDING_DIALOG_HEIGHT:602},
      MainUIRoomControls:{syncPartnerRest:no,LIVESTOCK_HUD:{actionHeight:32},drawLivestockPortrait:no,drawLivestockStatusCard:no,drawLivestockTimeChip:no},
      UIDraw:{fillRoundRect:no,setImageProgress:no}});
    const code=fs.readFileSync('Web/assets/scripts/ui/mainui/rooms/MainUIChickenRoom.ts','utf8');
    new Function('require','exports',ts.transpileModule(code+';export {updateCard,handleSelectCard};',
      {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)
      (path=>mod[path.split('/').pop()]||{},chicken);
    const hen=new N('standing');hen.setPosition(0,0);hen.addComponent(Transform);
    hen.setParent=n=>hen.parent=n;
    const v={hen,nestX:0,henTap:{},portrait:{},emptyNest:{},timeChip:{},price:{node:{}},eggIcon:{},
      tally:{node:{}},name:{},status:{},progress:{},badge:{}};
    let chosen=-1;
    const room={ui:{applyUiIcon:(icon,n)=>n.icon=icon},buildingId:0,selected:0,arrivalLayer:{},views:[null,v]};
    const state=land.getLivestockSlotProduction(0,1);
    chicken.updateCard(room,1,state);
    assert.equal(v.status.string,'可雇佣');
    assert(hen.active&&v.henTap.active&&hen.parent===room.arrivalLayer);assert.equal(hen.icon,'chickenHenBuff');
    const dialog=new N('dialog');dialog.__partnerMenu=id=>chosen=id;
    room.arrivingId=2;chicken.updateCard(room,1,state);
    chicken.handleSelectCard(dialog,room,1);assert.equal(chosen,-1);
    assert(hen.active&&hen.parent===room.arrivalLayer&&v.hen===hen);
    room.arrivingId=undefined;chicken.updateCard(room,1,state);
    chicken.handleSelectCard(dialog,room,1);assert.equal(chosen,1);
    assert.equal(gm.animalQuote(0,1,1).cost,30);
    console.log('PASS direct hire: no slot fee, slot 2 before 1, other hen stays visible on arrival, no concurrent charge');
    console.log('PASS contract UI: named 24h confirm/cancel, three stacked skin buttons in bounds, aligned hits, hire wording, free first animal both rooms, no top buttons, standing hen art + hire, single and bulk renewal, no duplicate payment');
  }
  {
    const game=startGame();game.diamond=50;
    let options;
    const mock={toast(){},showDialog:(title,msg,buttons)=>{options=buttons}};
    const before=game.gold;
    shop.showGoldExchangeDialog(mock);
    assert.equal(options.length,3);
    options.forEach((b,i)=>{
      assert(b.skin && b.imageWidth<=288 && Math.abs(b.buttonY)+b.imageHeight/2<=144);
      if(i) assert(options[i-1].buttonY-b.buttonY>=b.imageHeight);
    });
    options[0].cb();options[0].cb();
    assert.equal(game.gold,before+1000);assert.equal(game.diamond,40);
    mock.rewardedGold={amount:100,ready:()=>false};
    shop.showGoldExchangeDialog(mock);assert.equal(options.length,3);
    mock.rewardedGold.ready=()=>true;
    shop.showGoldExchangeDialog(mock);assert.equal(options.length,4);
    options[3].cb();assert.equal(game.gold,before+1000);
    const holder=new N('CurrencyArea');
    out.createCurrencyEntry({applyUiIcon(){}},holder,'gold','GoldDisplay','0',17,new cc.Color(),44,74);
    const entry=holder.children[0].getChildByName('GoldDisplay');
    assert.equal(entry.getComponent(Label).fontSize,15);
    assert.equal(entry.getComponent(Transform).width,52);
    out.createCurrencyEntry({applyUiIcon(){}},holder,'diamond','DiamondDisplay','0',-17,new cc.Color(),44,74);
    const gem=holder.children[1].getChildByName('DiamondDisplay');
    const events=fs.readFileSync('Web/assets/scripts/ui/mainui/core/MainUIEvents.ts','utf8');
    const update=new Function('gold','diamond','gm','CurrencySystem','Label',ts.transpileModule(
      events.slice(events.indexOf('  const money = CurrencySystem.getInstance();',events.indexOf('"DiamondDisplay"')),events.indexOf('  const expText =',events.indexOf('"DiamondDisplay"'))),
      {compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText);
    for(const level of [1,6,99,1]){
      update(entry,gem,{playerLevel:level,gold:300,diamond:0},{getInstance:()=>({format:String})},Label);
      assert.equal(entry.getComponent(Label).string,'300');
      assert.equal(gem.getComponent(Label).fontSize,15);
      assert.equal(entry.getComponent(Label).fontSize,15);
      assert.strictEqual(holder.children[0].getChildByName('GoldDisplay'),entry);
    }
    console.log('PASS HUD: fixed currency width + font, stacked image actions in bounds, single debit, conditional video entry');
  }
  const noop=()=>{},live=startGame();
  deps.GameManager.getInstance=()=>live;
  deps.LandSystem.LandSystem.getInstance=()=>LandSystem.getInstance();
  const session={...ui,node:new N('play'),panels:{},activeWorld:'farm',dialogRoot:new N('dialogs'),
    bubbleRoot:new N('bubbles'),closeSeedBubble:noop,toast:noop,animatePlanting:noop,
    refreshLandBlock(id){this.landTiles[id].isValid=false;this.landTiles[id]=tileFor(id)},
    setShovelMode(on){out.setShovelMode(this,on)}};
  const tileFor=id=>Object.assign(new N('Land_'+id),{worldPosition:{x:90*(id%3-1),y:80-90*Math.floor(id/3)}});
  session.landTiles=Array.from({length:9},(_,i)=>tileFor(i));
  session.dialogRoot.active=false;session.topBar.setPosition(0,250);
  cc.tween=(()=>{const tw=cc.tween;return n=>Object.assign(tw(n),{stop:noop})})();
  out.createShovelEntry(session);
  session.shovelEntry.worldPosition=session.shovelEntry.position;
  const lesson=session.farmGuide=out.createFarmGuide(session);
  for(const key of ['cropPlanted','cropRemoved','inventoryChanged','guideChanged'])
    bus.on(key,()=>refreshGuide(session));
  refreshGuide(session);lesson.update(.016);
  for(let i=0;i<5;i++){
    assert.equal(live.guideStep.action,'plant');
    assert(live.guideStep.title.includes(i+'/5'));
    const guideCard=session.node.getChildByName('FarmGuide').getChildByName('GuideDialogue');
    assert.equal(guideCard.getChildByName('GuideTitle').getComponent(Label).string,'种小麦');
    assert.equal(guideCard.getChildByName('GuideCount').getComponent(Label).string,i+'/5');
    assert(lesson.allowsLand(i),'plot '+i);
    actions.plantCrop(session,i,'seedWheat');lesson.update(.016);
  }
  assert.equal(live.guideStep.action,'shovel');
  assert(!session.node.getChildByName('FarmGuide').getChildByName('GuideDialogue').getChildByName('GuideCount').active);
  console.log('PASS title: single objective, separate 0/5..4/5; count hidden for shovel');
  const arrow=session.node.getChildByName('FarmGuide').getChildByName('GuideCursor');
  assert(arrow.active&&arrow.position.x===session.shovelEntry.position.x);
  session.shovelEntry.tap({});lesson.update(.016);
  assert(session.demolitionMode&&lesson.allowsLand(4)&&!lesson.allowsLand(0));
  actions.handleLandClick(session,4);lesson.update(.016);
  assert(!session.demolitionMode&&live.guideStep.action==='harvest');
  assert.equal(LandSystem.getInstance().getAllBlocks().filter(b=>b.cropType==='wheat').length,4);
  console.log('PASS real UI handlers with mock nodes: sow 0/5 through 4/5 -> shovel click -> remove fifth -> harvest four');
}
{
  // Exercise the actual ledger and menu handlers in isolation from the save.
  class PageNode {
    constructor(name){Object.assign(this,{name,isValid:true,activeInHierarchy:true,children:[]});}
    setPosition(x,y){this.position={x,y}} setScale(){} removeAllChildren(){this.children=[]}
    addChild(n){this.children.push(n);n.parent=this}
    getComponent(){return this.components[0]}
    addComponent(){const c={setContentSize(){},roundRect(){},fill(){},stroke(){},clear(){}};(this.components??=[]).push(c);return c}
    removeFromParent(){this.parent.children=this.parent.children.filter(c=>c!==this)}
    setSiblingIndex(i){const a=this.parent.children;a.splice(a.indexOf(this),1);a.splice(i,0,this)}
    destroy(){}
    on(name,fn){(this.events??={})[name]=fn;if(name==="tap")this.tap=()=>fn({})}
    worldScale={x:1,y:1};
    drag(x,y=0,cancel=false){
      this.events.start({getUILocation:()=>({x:0,y:0})});
      this.events.move({getUILocation:()=>({x,y})});
      this.events[cancel?"cancel":"tap"]({getUILocation:()=>({x,y})});
    }
    find(name){if(this.name===name)return this;for(const child of this.children){const n=child.find(name);if(n)return n}}
  }
  PageNode.EventType={TOUCH_END:"tap",TOUCH_START:"start",TOUCH_MOVE:"move",TOUCH_CANCEL:"cancel"};
  const noop=()=>{},root=new PageNode("root");
  const ui={panels:{achievement:{position:{y:-63},scale:{x:1,y:1}}},dialogRoot:root,scheduleOnce:fn=>fn(),createItemIcon:id=>new PageNode("Crop_"+id),makeLabel:text=>new PageNode(text),applyUiIcon:(name,n)=>n.image=name,itemName:id=>id};
  const gm={business:business.newBusiness(),mealPlan:id=>({menu:business.MENUS.find(m=>m.id===id),needs:[],reward:1})};
  const catalogSource=fs.readFileSync("Web/assets/scripts/ui/mainui/panels/MainUICatalogPanel.ts","utf8");
  const closeSource=catalogSource.slice(catalogSource.indexOf("export function createPanelClose("),
    catalogSource.indexOf("export function createCatalogCloseHitArea(")).replace("export function","function");
  const createPanelClose=new Function("Node","UITransform","bindTaskStylePressFeedback",
    ts.transpile(closeSource,{target:ts.ScriptTarget.ES2020})+";return createPanelClose")(PageNode,class{},noop);
  const swipeSource=catalogSource.slice(catalogSource.indexOf("export function bindPageSwipe"),catalogSource.indexOf("export function renderQuestPanel")).replace("export function","function");
  let animated=0;
  const bindPageSwipe=new Function("Node","UITransform","Mask","UIOpacity","tween","Vec3",
    ts.transpile(swipeSource,{target:ts.ScriptTarget.ES2020})+";return bindPageSwipe")(PageNode,class{},class{},class{},
    n=>({bindNodeState(){return this},to(t,p){this.end=p.position;return this},call(cb){this.done=cb;return this},
      start(){n.setPosition(this.end.x,0);animated++;this.done()}}),class{constructor(x){this.x=x}});
  const tasks=[], built=[], host=new PageNode("host");
  bindPageSwipe(host,0,7,noop,0,220,320,(_,i)=>built.push(i),{scheduleOnce:fn=>tasks.push(fn)});
  const viewport=host.find("SwipeViewport");
  viewport.isValid=true;
  const flush=()=>tasks.splice(0).forEach(fn=>fn());
  for(let i=1;i<7;i++){
    flush();
    const before=built.length;
    viewport.drag(-190);
    assert.equal(built.length,before,"no page construction during warmed swipe or release");
    assert(viewport.find("SwipeTrack").children.length<=3);
    for(const layer of viewport.find("SwipeTrack").children)assert.equal(layer.components[0].opacity,layer.name==="CurrentPage"?255:0);
  }
  assert.deepEqual(built,[0,1,2,3,4,5,6]);
  animated=0;
  const mock={cc:{Node:PageNode,Color:class{},view:{getVisibleSize:()=>({width:360,height:720})}},
    GameManager:{GameManager:{getInstance:()=>gm}},InventorySystem:{InventorySystem:{getInstance:()=>({getItemCount:()=>1})}},
    UIWidgetFactory:{setTextButtonVisual:noop},UIDraw:{fillRect:noop},MainUICatalogPanel:{bindPageSwipe,CATALOG_BACKGROUND_IMAGE_WIDTH:370,setupCategoryTabVisual:noop,bindCategoryTabPressFeedback:noop,createPanelClose,drawCommonPanelBackground:noop,drawRibbonTitle:noop}};
  const panel={};
  const src=fs.readFileSync("Web/assets/scripts/ui/mainui/panels/MainUIBusiness.ts","utf8");
  new Function("exports","require",ts.transpile(src,{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}))(panel,id=>{
    const key=id.split("/").pop();return mock[key]||mods[key]||{};
  });
  panel.openLedger(ui);
  assert.equal(root.find("BusinessFrame").position.y,-63);
  ui.panels.achievement.position.y=29.5;
  assert(!root.find("BusinessMask"));
  root.find("BusinessFrame").events["feature-layout"]();
  assert.equal(root.find("BusinessFrame").position.y,29.5);
  assert.equal(root.find("PanelCloseCross").image,"roomCloseCross");
  assert(!root.find("LedgerCover"));
  assert.equal(root.find("ledgerSummary").image,"ledgerSummary");
  assert.equal(root.find("LedgerSections").children.length,3);
  assert.equal(root.find("Action_种植").find("SectionIcon").image,"inventorySeeds");
  const periods=root.find("Periods");
  assert.equal(periods.image,"ledgerToday");
  root.find("Action_本季").tap();
  assert.equal(root.find("Periods"),periods);
  assert.equal(periods.image,"ledgerSeason");
  assert.equal(root.find("LedgerSections").children.length,4);
  root.find("Action_季报").tap();
  root.find("Action_累计").tap();
  assert(!root.find("Action_季报"));
  assert(root.find("ledgerSummary"));
  root.find("Action_本季").tap();
  root.find("Action_种植").tap();
  assert(root.find("Crop_wheat"));
  assert(root.find("wheat"));
  root.find("SwipeViewport").drag(90);
  root.find("SwipeViewport").drag(-12);
  root.find("SwipeViewport").drag(-50,80);
  assert(root.find("wheat"));
  const rows=root.find("SwipeViewport");
  const header=root.find("农田"),firstPage=rows.find("CurrentPage");
  assert(!rows.find("农田") && root.find("农田"));
  rows.events.start({getUILocation:()=>({x:0,y:0})});
  rows.events.move({getUILocation:()=>({x:-139,y:0})});
  assert.equal(rows.find("SwipeTrack").position.x,-139);
  const incoming=rows.find("AdjacentPage");
  assert.equal(incoming.position.x,320);
  assert.equal(incoming.components[0].opacity,255);
  assert.equal(rows.position.y,-85);
  const release={};
  rows.events.tap(release);
  assert(release.propagationStopped);
  assert(!root.find("CurrentPage").find("wheat"));
  assert.equal(root.find("SwipeViewport"),rows);
  assert.equal(root.find("CurrentPage"),incoming);
  assert.equal(root.find("农田"),header);
  assert.equal(rows.find("SwipeTrack").position.x,0);
  root.find("SwipeViewport").drag(120);
  assert.equal(root.find("CurrentPage"),firstPage);
  assert(animated>=4);
  root.find("SwipeViewport").drag(-30,0,true);
  assert(root.find("CurrentPage").find("wheat"));
  root.find("SwipeViewport").drag(-300,0,true);
  assert(!root.find("CurrentPage").find("wheat"));
  root.find("SwipeViewport").drag(65,0,true);
  assert(root.find("CurrentPage").find("wheat"));
  assert(root.find("wheat"));
  const map=fs.readFileSync("Web/assets/scripts/utils/ImageCache.ts","utf8");
  root.removeAllChildren();
  panel.mountMeals(ui,root,noop,noop)();
  const menus=business.available(gm.business);
  if(menus.length>1){
    root.find("SwipeViewport").drag(-120);
    assert(root.find("CurrentPage").find("meal_"+menus[1].id));
    root.find("SwipeViewport").drag(120);
    assert(root.find("CurrentPage").find("meal_"+menus[0].id));
  }
  for(const menu of business.MENUS){
    gm.business.active=menu.id;
    root.removeAllChildren();
    panel.mountMeals(ui,root,noop,noop)();
    const key="meal_"+menu.id;
    assert.equal(root.find(key).image,key);
    assert(map.includes(key+': "orders/meals/meals_sheet"')&&map.includes(key+': { x:'));
  }
  console.log("PASS ledger period, crop tab, swipe forward/back, all nine plated menus");
}
