const fs=require("node:fs"),path=require("node:path"),ts=require(process.argv[2]||"typescript");
const assert=require("node:assert/strict");
function config(file){
 const result={};
 new Function("exports",ts.transpile(fs.readFileSync("Web/assets/scripts/config/"+file+".ts","utf8"),{target:7,module:1}))(result);
 return result;
}
const {ITEM_DB:items}=config("ItemConfig");
const {WORKSHOPS,buildDeliveryOffers}=config("RecipeConfig");
const offers=buildDeliveryOffers(items);
const farms=["chickenCoop","barn","well","beehive","garden","fourSeasonGreenhouse"];
const facilitySource=fs.readFileSync("Web/assets/scripts/core/GameManager.ts","utf8");
const facilities=farms.map((id,i)=>({name:items[id].name,material:facilitySource.match(new RegExp("    "+id+": \\[.*?'(\\w+)'"))[1]}));
const menus=[
 ["日常","农场早餐",{bread:1,friedEgg:1,milk:1}],
 ["春","莓果下午茶",{strawberry:2,cookie:2}],
 ["夏","消暑野餐",{watermelonJuice:1,eggSandwich:1}],
 ["秋","果园茶点",{applePie:1,milk:1}],
 ["冬","暖冬餐盒",{garlicWinterRoll:1,friedEgg:1}]
];
const recipes={},goods={},seeds={};
for(const item of Object.values(items)) if(item.cropId) seeds[item.cropId]=item;
for(const shop of WORKSHOPS)for(const recipe of shop.recipes)recipes[recipe.product.itemId]={...recipe,shop:shop.name};
const dir="ArtSource/scene-icons/items",dirs=fs.readdirSync(dir);
function add(id){
 if(goods[id])return;
 const file=dirs.flatMap(d=>[path.join(dir,d,"item_"+id+".png"),path.join(dir,d,id,"item_"+id+".png")]).find(f=>fs.existsSync(f));
 assert(file,id);
 const seed=seeds[id];
 goods[id]={name:items[id].name,icon:"data:image/png;base64,"+fs.readFileSync(file).toString("base64"),seed:seed?(seed.buyPrice??Math.ceil(seed.sellPrice*1.2)):0,recipe:recipes[id]};
 for(const m of recipes[id]?.materials||[])add(m.itemId);
}
for(const f of facilities)add(f.material);
for(const [season,title,basket] of menus){
 for(const id of Object.keys(basket))add(id);
 const price=Object.entries(basket).reduce((v,[id,n])=>v+n*(offers.get(id)?.price??Math.ceil(items[id].sellPrice*1.15)),0);
 basket.reward=Math.ceil(price*1.1);
 console.log(season,title,basket.reward);
}
const template=fs.readFileSync("scripts/farm-planner.html","utf8");
const html=template.replace("/*DATA*/null",()=>JSON.stringify({goods,menus,facilities}));
fs.mkdirSync("artifacts",{recursive:true});
fs.writeFileSync("artifacts/Farm-Planner.html",html);
const root={innerHTML:""};
const code=html.split("<script>")[1].split("</script>")[0];
const test=new Function("document",code+"\nreturn {step,choose,reset,render,upgrade,ledger,stock,plan,deliver,selectTab,summary};")({getElementById:()=>root});
for(let i=0;i<menus.length;i++){
 test.reset();test.choose(i);
 let n=0;
 while(test.plan().length && n++<30)test.step();
 assert(n<30);
 test.deliver();test.deliver();
 assert.equal(test.summary().income,menus[i][2].reward);
 assert.equal(test.summary().orders,1);
 test.selectTab(2);assert(root.innerHTML.includes("净现金流"));
}
test.reset();test.selectTab(1);delete test.stock[facilities[0].material];test.upgrade(0);assert.equal(test.summary().expenses,0);
test.reset();test.selectTab(1);test.upgrade(0);assert.equal(test.summary().expenses,100);
test.upgrade(0);assert.equal(test.summary().expenses,100);
console.log("PASS five menus, one payout each, simulated facility and ledger");
