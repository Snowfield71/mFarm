import { getPlantableCrops, ITEM_DB } from "../config/ItemConfig";
import { getAllRecipes, workshopFor } from "../config/RecipeConfig";
import { getSeasonInfo, isSeasonAllowed, Season } from "../config/SeasonConfig";

type Menu = { id: string; name: string; season?: Season; goods: Record<string, number>; special?: boolean };
export const MENUS: Menu[] = [
  { id: "breakfast", name: "农场早餐", goods: { bread: 1, friedEgg: 1, milk: 1 } },
  { id: "tea", season: "spring", name: "莓果下午茶", goods: { strawberry: 2, cookie: 2 } },
  { id: "picnic", season: "summer", name: "消暑野餐", goods: { watermelonJuice: 1, eggSandwich: 1 } },
  { id: "orchard", season: "autumn", name: "果园茶点", goods: { applePie: 1, milk: 1 } },
  { id: "lunch", season: "winter", name: "暖冬餐盒", goods: { garlicWinterRoll: 1, friedEgg: 1 } },
  // These are assembled to order, never stocked or offered as ordinary goods.
  { id: "cup", season: "spring", special: true, name: "草莓奶杯", goods: { strawberry: 3, milk: 1 } },
  { id: "ice", season: "summer", special: true, name: "西瓜冰沙", goods: { watermelon: 3, water: 1 } },
  { id: "crisp", season: "autumn", special: true, name: "苹果酥", goods: { apple: 2, flour: 1, butter: 1 } },
  { id: "soup", season: "winter", special: true, name: "蒜香热汤", goods: { garlic: 2, milk: 1, water: 1 } },
];
export type Kind = "出售"|"订单"|"套餐"|"奖励"|"购种"|"采购"|"加工"|"升级"|"续养"|"扩建"|"换单"|"种植"|"收获";
type Totals = { sales?: Record<string,number>; cash: Partial<Record<Kind,number>>; crops: Record<string,number[]>; orders: number };
const empty = (): Totals => ({ sales:{}, cash: {}, crops: {}, orders: 0 });
type Entry = { time: number; kind: Kind; cash: number; id: string; n: number };
const day = (time: number) => Math.floor((time + 28800000) / 86400000);
export function newBusiness() {
  return { total: empty(), days: {} as Record<number,Totals>, recent: [] as Entry[],
    active: "", finished: [] as string[], lastDay: -1, seasons: [] as Season[], completed: 0 };
}
export type Business = ReturnType<typeof newBusiness>;
function merge(to: Totals, from: Totals) {
  for (const k of Object.keys(from.cash)) to.cash[k] = (to.cash[k] || 0) + from.cash[k];
  to.orders += from.orders;
  if(from.sales){
    const sales=to.sales ||= {};
    for(const id of Object.keys(from.sales)) sales[id]=(sales[id]||0)+from.sales[id];
  }
  for (const id of Object.keys(from.crops)) {
    const row = to.crops[id] ||= [0,0,0,0,0];
    from.crops[id].forEach((v,i) => row[i] += v);
  }
}
export function record(b: Business, kind: Kind, cash: number, id = "", n = 0, time = Date.now()) {
  const d = day(time), delta = empty();
  if (!b.days[d]) {
    b.days[d] = empty();
    for (const k of Object.keys(b.days)) if (+k < d-27) delete b.days[k];
  }
  if (kind === "种植" || kind === "收获" || kind === "购种")
    delta.crops[id] = kind === "种植" ? [n,0,0,0,0] : kind === "收获" ? [0,n,0,0,0] : [0,0,1,n,-cash];
  if (kind === "订单" || kind === "套餐") delta.orders++;
  if ((kind==="出售" || kind==="订单") && cash>0 && ITEM_DB[id]) delta.sales![id]=cash;
  if (cash) delta.cash[kind] = cash;
  merge(b.total,delta);
  merge(b.days[d],delta);
  if (cash) {
    b.recent.unshift({time,kind,cash,id,n});
    b.recent.length = Math.min(200,b.recent.length);
  }
}
export function report(b: Business, period: number, now = Date.now()) {
  const d = day(now), start = period === 0 ? d : period === 1 ? d-getSeasonInfo(now).dayInSeason+1 : -Infinity;
  const totals = empty();
  if (period === 2) merge(totals,b.total);
  else for (let i=start;i<=d;i++) if (b.days[i]) merge(totals,b.days[i]);
  return { ...totals, hasRecords:Object.keys(b.days).some(k=>+k>=start && +k<=d), recent: b.recent.filter(e => day(e.time)>=Math.max(start,d-27) && day(e.time)<=d) };
}

export const sources: Record<string,string> = { milk:"barn", egg:"chickenCoop", water:"well", honey:"beehive" };
const recipes = getAllRecipes();
const seeds = getPlantableCrops();
export type Need = { id: string; count: number; reason: string; job?: string };
export function requirements(menu: Menu, level: number, stock: (id:string)=>number,
    placed: (id:string)=>boolean, owns: (index:number)=>boolean, jobs: Record<string,string>, now = Date.now()) {
  const left: Record<string,number> = {}, needs: Need[] = [];
  function take(id: string, n: number) {
    left[id] ??= stock(id);
    const used = Math.min(n,left[id]);
    left[id] -= used;
    return n-used;
  }
  function expand(id: string, count: number) {
    if (!count) return;
    const recipe = recipes.find(r => r.product.itemId === id);
    const seed = seeds.find(s => s.cropId === id);
    const min = recipe?.requiredLevel ?? seed?.unlockLevel ?? ITEM_DB[id].unlockLevel;
    let reason = level < min ? "Lv." + min + " 解锁" : "";
    if (recipe) {
      const shop = workshopFor(recipe.id)!;
      if (!owns(shop.index)) reason ||= "需建成" + shop.name;
      if (!reason && !jobs[id]) {
        const batches = Math.ceil(count / recipe.product.count);
        left[id] += batches * recipe.product.count - count;
        for (const m of recipe.materials) expand(m.itemId,take(m.itemId,m.count*batches));
      }
    } else if (seed) {
      if (!isSeasonAllowed(seed.seasons,now) && !placed("fourSeasonGreenhouse")) reason ||= "非当季，需温室";
    } else if (!placed(sources[id])) reason ||= "需放置" + (ITEM_DB[sources[id]]?.name || ITEM_DB[id].name);
    needs.push({id,count,reason,job:jobs[id]});
  }
  const pending = Object.keys(menu.goods).map(id=>({id,n:take(id,menu.goods[id])}));
  pending.forEach(({id,n})=>expand(id,n));
  return needs;
}
export function available(b: Business, now = Date.now()) {
  const season = getSeasonInfo(now).season;
  return MENUS.filter(m=> b.active ? m.id===b.active :
    (!m.season || m.season===season) && (b.lastDay!==day(now) || b.finished.indexOf(m.id)<0));
}
