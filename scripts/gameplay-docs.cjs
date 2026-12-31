// From the repository root: node scripts/gameplay-docs.cjs [typescript module] [--check]
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
function compiler() {
  const override = process.argv.slice(2).find(s => !s.startsWith("--"));
  if (override) return require(override);
  try { return require("typescript"); } catch (e) {
    if (e.code !== "MODULE_NOT_FOUND") throw e;
  }
  // A global pnpm install exposes tsc on PATH without exposing its module to Node.
  for (const dir of (process.env.PATH || "").split(path.delimiter)) {
    if (!dir || !fs.existsSync(path.join(dir,process.platform==="win32"?"tsc.cmd":"tsc"))) continue;
    const root = path.join(dir,"global");
    const dirs = [dir,path.resolve(dir,"../lib")];
    if (fs.existsSync(root)) dirs.push(...fs.readdirSync(root).filter(v=>/^\d+$/.test(v)).map(v=>path.join(root,v)));
    for (const base of dirs) {
      const pkg = path.resolve(base,"node_modules/typescript");
      if (fs.existsSync(path.join(pkg,"package.json"))) return require(pkg);
    }
  }
  throw Error("Pass the TypeScript module path as the first argument.");
}
const ts = compiler();
function config(name) {
  const source = fs.readFileSync("Web/assets/scripts/config/" + name + ".ts","utf8");
  const mod = {};
  new Function("exports", ts.transpile(source, {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS}))(mod);
  return mod;
}
const {ITEM_DB: items} = config("ItemConfig");
const {WORKSHOPS: shops, getAllRecipes} = config("RecipeConfig");
const recipes = shops.flatMap(shop => shop.recipes);
const seeds = Object.values(items).filter(it => it.cropId).sort((a,b)=>a.unlockLevel-b.unlockLevel);
const seasons = {spring:"春",summer:"夏",autumn:"秋",winter:"冬"};
const names = ({itemId,count}) => items[itemId].name + " ×" + count;
const row = (...values) => "| " + values.join(" | ") + " |";
assert.equal(new Set(recipes.map(r=>r.id)).size, recipes.length);
assert.deepEqual(recipes.map(r=>r.id).sort(),getAllRecipes().map(r=>r.id).sort());
function emit(file, lines) {
  const path = "docs/gameplay/" + file + ".md";
  const next = lines.join("\n")+"\n";
  if (process.argv.includes("--check")) {
    assert(fs.readFileSync(path,"utf8").replace(/\r\n/g,"\n") === next, path+" needs regeneration");
  } else fs.writeFileSync(path,next);
}
emit("items-and-recipes",[
  "# 工坊与配方速查","",
  "[玩法总览](game-design.md) · [作物来源](season-system.md) · [牧场产出](indoor-gameplay.md)","",
  "按解锁等级查工坊，再按配方编号核对备料。表中金币为单次加工费，经验和产出均按整次计算。","",
  "## 工坊购置","",
  row("工坊","开放等级","购置金币","配方数"),"|---|---:|---:|---:|",
  ...[...shops].sort((a,b)=>a.level-b.level).map(s=>row(s.name,s.level,s.price || "初始拥有",s.recipes.length)),
  "","## 原料从哪里来","",
  "- 面粉用小麦研磨。糖用甜菜根熬制。燕麦通过种植取得，保留原有 oatmeal 物品编号。",
  "- 鸡蛋来自鸡舍，牛奶来自牛棚。花房产花，蜂窝用花采蜜，装满收蜜瓶后领取。旧蜂蜜配方 R005 仅用于历史兼容。",
  "- 先检查背包。仓库里的材料需先取出，或使用货架补料功能。配方的等级、所属工坊、库存、金币和队列空位分别检查。",
  "",...shops.flatMap(s=>["## "+s.name,"",row("编号","等级","投入","产出","金币","秒","经验"),"|---|---:|---|---|---:|---:|---:|",
    ...s.recipes.map(r=>row(r.id,r.requiredLevel,r.materials.map(names).join("、"),names(r.product),r.cost,r.craftTime,r.exp)),""]),
  "共 "+recipes.length+" 条可制作配方。数据由 [配置生成脚本](../../scripts/gameplay-docs.cjs)读取 [RecipeConfig.ts](../../Web/assets/scripts/config/RecipeConfig.ts) 和 [ItemConfig.ts](../../Web/assets/scripts/config/ItemConfig.ts) 生成。"
]);
emit("season-system",[
  "# 四季与作物速查","",
  "[玩法总览](game-design.md) · [工坊配方](items-and-recipes.md) · [牧场室内](indoor-gameplay.md)","",
  "## 选地与选种","",
  "每季 7 天，依次为春、夏、秋、冬。北京时间 2026 年 1 月 5 日零点为第一轮春季起点。换季按自然时间计算。","",
  "| 种植位置 | 可种范围 | 使用条件 |","|---|---|---|",
  "| 普通农田 | 当季与全年作物 | 选择空地和对应种子 |",
  "| 已用时令温室卡的田 | 使用后 7 天内可以跨季播种 | 8 级开放，每季限购 1 张，30 钻石。可从反季种子提示确认使用 |",
  "| 牧场恒温温室 | 当季及反季作物 | 15 级，8000 金币购入后从背包放置，每栋初始开放 1 盆 |","",
  "## 种子清单","",
  "按种子开放等级排列。生长时间和单次产量取基础配置，未计算道具或增益。","",
  row("作物","等级","季节","生长秒数","基础产量"),"|---|---:|---|---:|---:|",
  ...seeds.map(s=>row(items[s.cropId].name,s.unlockLevel,s.seasons?.length && s.seasons.length<4?s.seasons.map(k=>seasons[k]).join("、"):"全年",s.growthTime,items[s.cropId].harvestCount??1)),
  "","共 "+seeds.length+" 种种子。作物表由 [配置生成脚本](../../scripts/gameplay-docs.cjs)读取 [ItemConfig.ts](../../Web/assets/scripts/config/ItemConfig.ts) 生成。季节判定见 [SeasonConfig.ts](../../Web/assets/scripts/config/SeasonConfig.ts)。"
]);
console.log("Gameplay tables",seeds.length,"seeds",shops.length,"workshops",recipes.length,"recipes");
