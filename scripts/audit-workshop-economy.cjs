const fs=require('fs'),ts=require(process.argv[2]||'typescript'),assert=require('node:assert/strict');
function config(name){
  const src=fs.readFileSync('Web/assets/scripts/config/'+name+'.ts','utf8'),out={};
  new Function('exports',ts.transpile(src,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}))(out);
  return out;
}
const {ITEM_DB:items}=config('ItemConfig'),{WORKSHOPS,buildDeliveryOffers}=config('RecipeConfig');
const offers=buildDeliveryOffers(items);
const report=[
  '# 工坊加工收益与升级成本',
  '',
  '按每批计算，金额单位为金币。普通出售差额等于成品基础售价收入减原料基础售价和加工费。订单余量按加工中间品的订单价计成本，基础材料取买入价和卖出价的较大值。两列不含时令溢价、品质、道具、随机增产、等待时间或动物续约费。',
  '',
  '蓝图回本批数假设该商品能连续接单，每批产物全部交付，向上取整。它衡量的是收回购买价的理论批数。实际回本还要考虑订单轮换与原料供应。',
  '',
  '| 工坊 | 配方 | 每批产量 | 耗时（秒） | 加工费 | 普通出售差额 | 订单余量 | 蓝图回本批数 |',
  '|---|---|---:|---:|---:|---:|---:|---:|'
];
let losses=0,total=0;
for(const shop of WORKSHOPS){
  const data=shop.recipes.map(r=>{
    const {itemId,count}=r.product;
    const sale=count*items[itemId].sellPrice-r.materials.reduce((s,m)=>s+items[m.itemId].sellPrice*m.count,r.cost);
    const margin=count*offers.get(itemId).price-r.materials.reduce((s,m)=>s+m.count*(offers.get(m.itemId)?.price??Math.max(items[m.itemId].sellPrice,items[m.itemId].buyPrice||0)),r.cost);
    assert(margin>0,r.id);
    const batches=Math.ceil(shop.price/margin);
    report.push('| '+[shop.name,items[itemId].name,count,r.craftTime,r.cost,sale,margin,batches].join(' | ')+' |');
    total++;
    if(sale<0)losses++;
    return {itemId,sale,margin,batches};
  });
  const range=k=>[Math.min(...data.map(d=>d[k])),Math.max(...data.map(d=>d[k]))].join('~');
  console.log(shop.index,shop.name,shop.level,shop.price,data.length,range('sale'),range('margin'),range('batches'),JSON.stringify(data[0]),data.filter(d=>d.sale<0).length);
  if(process.argv.includes('--details'))console.table(data);
}

report.splice(2,0,'共 '+total+' 个工坊配方，订单余量均为正。普通出售差额为负的有 '+losses+' 个。负数表示直接卖出原料更划算，不能据此推断种植到出售的总收益为负。','');
if(process.argv.includes('--write')) fs.writeFileSync('docs/gameplay/workshop-economy.md',report.join('\n')+'\n');
