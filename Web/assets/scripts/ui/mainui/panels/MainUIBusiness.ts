import { Label, tween, Vec3, BlockInputEvents, Graphics, Color, Node, UITransform, view } from "cc";
import { GameManager } from "../../../core/GameManager";
import { available, report, sources } from "../../../core/FarmBusiness";
import { getPlantableCrops, ITEM_DB } from "../../../config/ItemConfig";
import { getAllRecipes, workshopFor } from "../../../config/RecipeConfig";
import { getSeasonInfo, SEASON_LENGTH_DAYS, isSeasonAllowed, SEASON_LABELS } from "../../../config/SeasonConfig";
import { LandSystem } from "../../../systems/LandSystem";
import { InventorySystem } from "../../../systems/InventorySystem";
import { setTextButtonVisual } from "../../utils/UIWidgetFactory";
import { fillRect } from "../../utils/UIDraw";

import { bindPageSwipe, CATALOG_BACKGROUND_IMAGE_WIDTH, setupCategoryTabVisual, bindCategoryTabPressFeedback, createPanelClose, drawCommonPanelBackground, drawRibbonTitle } from "./MainUICatalogPanel";
import { bindUpgradeHint } from "../farm/MainUILandShared";
import { goWorkshop } from "./MainUICraftPanel";

const ink = new Color(91,47,21), green = new Color(29,105,70), red = new Color(163,61,34);
function part(parent:Node,name:string,x:number,y:number,w:number,h:number) {
  const node = new Node(name);
  node.addComponent(UITransform).setContentSize(w,h);
  node.setPosition(x,y);
  parent.addChild(node);
  return node;
}
const cream=new Color(255,248,219),gold=new Color(255,213,118),rule=new Color(218,177,111);
function box(g:Graphics,x:number,y:number,w:number,h:number,r:number,fill:Color,edge?:Color,thick=1){
  g.fillColor=fill;
  g.roundRect(x-w/2,y-h/2,w,h,r);
  g.fill();
  if(edge){
    g.lineWidth=thick;g.strokeColor=edge;
    g.roundRect(x-w/2,y-h/2,w,h,r);g.stroke();
  }
}
function sheet(ui:any,title:string,nested=false) {
  const root:Node = ui.dialogRoot;
  if (!nested) { root.removeAllChildren(); root.active = true; }
  const ledger=title==="经营账本";
  let container=root;
  if(!ledger){
    const size=view.getVisibleSize();
    container=part(root,"BusinessMask",0,0,size.width,size.height);
    fillRect(container,size.width,size.height,new Color(48,25,10,155));
    container.addComponent(BlockInputEvents);
  }
  const frame = part(container,"BusinessFrame",0,0,360,540);
  if(ledger){
    frame.addComponent(BlockInputEvents);
    const align=()=>{
      const anchor=ui.panels.achievement;
      frame.setPosition(0,anchor.position.y);
      frame.setScale(anchor.scale.x,anchor.scale.y,1);
    };
    frame.on("feature-layout",align);
    frame.on("close-ledger",close);
    align();
  }
  drawCommonPanelBackground(ui,frame);
  drawRibbonTitle(ui,frame,title);
  function close() {
    const target=ledger?frame:container;
    target.active = false;
    target.destroy();
    if (!nested) root.active = false;
  }
  const cross = createPanelClose(ui, frame, "Close");
  cross.on(Node.EventType.TOUCH_END,close);
  if(!ledger){
    const paper=part(frame,"Binding",0,0,336,480).addComponent(Graphics);
    const cover=new Color(104,154,172);
    box(paper,0,-22,333,439,19,cover,ink,2);
    box(paper,0,-23,319,424,14,new Color(236,191,124),ink,1.5);
    box(paper,0,-19,319,422,14,cream,new Color(145,88,46),1.3);
    for(let i=-3;i<=3;i++) for(const side of [-1,1]) box(paper,side*152,i*57-17,4,31,2,cover);
  }
  return pageControls(ui, frame, close, ledger);
}

function pageControls(ui:any, frame:Node, close:()=>void, ledger=false, embedded=false) {
  const root = part(frame,"Page",0,0,320,400);
  let body=part(root,"PageContent",0,0,320,400);
  let g=body.addComponent(Graphics);
  function field(x:number,y:number,w:number,h:number,color=gold,r=9){box(g,x,y,w,h,r,color)}
  function badge(name:string,x:number,y:number,size:number){
    const n=part(body,name,x,y,size,size);
    ui.applyUiIcon(name,n);
    return n;
  }
  function clear() {
    for (const child of root.children.slice()) { child.active=false; child.removeFromParent(); child.destroy(); }
    body=part(root,"PageContent",0,0,320,400);
    g=body.addComponent(Graphics);
  }
  function label(text:string,y:number,size=15,color=ink,x=0,width=295) {
    body.addChild(ui.makeLabel(text,size,color,true,x,y,width,26));
  }
  function icon(id:string,x:number,y:number,size:number) {
    const node=ui.createItemIcon(id,size,true);
    node.setPosition(x,y);
    body.addChild(node);
    return node;
  }
  function button(text:string,x:number,y:number,w:number,cb:()=>void,active=true) {
    const btn=part(body,"Action_"+text,x,y,w,36);
    if(text==="‹" || text==="›"){
      field(x,y,29,27,new Color(247,213,150),8);
      btn.addChild(ui.makeLabel(text,22,ink,true,0,0,28,27));
    } else if (embedded || ledger) {
      setTextButtonVisual(ui,btn,active?"confirm":"amber",text,w,39,15);
    } else {
      const tone=active?new Color(175,214,108):new Color(255,215,147);
      box(g,x,y-2,w,36,15,active?new Color(99,146,71):new Color(210,141,74),ink,1.6);
      box(g,x,y+1,w-2,32,14,tone);
      box(g,x,y+13,w-31,2,1,new Color(255,251,204));
    }
    if (!embedded && !ledger) btn.addChild(ui.makeLabel(text,15,active?green:ink,true,0,0,w,26));
    btn.on(Node.EventType.TOUCH_END,(ev:any)=>{
      ev.propagationStopped=true;
      if(btn.activeInHierarchy) cb();
    });
    return btn;
  }
  function pager(page:number,pages:number,move:(next:number)=>void,
                 cy:number,height:number,render:(index:number)=>void) {
    const turn=bindPageSwipe(body,page,pages,next=>{
      page=next;
      updateFooter();
      move(next);
    },cy,height,ledger?320:338,(layer,index)=>{
      const outer=body, inkLayer=g;
      body=layer;
      g=layer.addComponent(Graphics);
      try { render(index); } finally { body=outer; g=inkLayer; }
    },ui);
    if(pages<=1)return;
    const dotY=ledger?-216:-178;
    const half=pages>7?39:pages*7.5;
    const dots=part(body,"PageIndicator",0,dotY,half*2,24).addComponent(Graphics);
    const counter=pages>7 ? ui.makeLabel("",13,ink,true,0,dotY,78,26) : null;
    if(counter)body.addChild(counter);
    const arrows=[-1,1].map(dir=>{
      const hit=part(body,dir<0?"PageBack":"PageForward",dir*(half+25),dotY,42,32);
      hit.addChild(ui.makeLabel(dir<0?"‹":"›",22,green,true,0,0,32,28));
      hit.on(Node.EventType.TOUCH_END,(ev:any)=>{
        ev.propagationStopped=true;
        turn(page+dir);
      });
      return hit;
    });
    function updateFooter(){
      arrows[0].active=page>0;
      arrows[1].active=page<pages-1;
      if(counter){
        counter.getComponent(Label).string=(page+1)+" / "+pages;
        return;
      }
      dots.clear();
      for(let i=0;i<pages;i++){
        const x=(i-(pages-1)/2)*15;
        box(dots,x,0,i===page?14:7,7,3.5,i===page?green:new Color(210,171,107));
      }
    }
    updateFooter();
  }
  return {close,clear,label,icon,button,pager,field,badge,body:root};
}

export function mountFacility(ui:any,plaque:Node,id:string) {
  const gm=GameManager.getInstance();
  const eligible=()=>{
    const info=gm.facilityInfo(id);
    return !!info?.placed && info.level<5 && gm.gold>=info.cost &&
      InventorySystem.getInstance().getItemCount(info.material)>=info.amount;
  };
  if(gm.facilityInfo(id))bindUpgradeHint(plaque,eligible);
  plaque.getChildByName("FacilityFlower")!.on(Node.EventType.TOUCH_END,(event:any)=>{
    event.propagationStopped=true;
    if(ui.dialogRoot.getChildByName("BusinessMask")) return;
    const info=gm.facilityInfo(id);
    if (!info && (id === "house" || id === "warehouse")) {
      const land = LandSystem.getInstance();
      const detail = sheet(ui, "建筑等级", true);
      detail.icon(id, 0, 115, 92);
      detail.label(ui.itemName(id) + "  Lv.1", 41, 20);
      detail.field(0, -12, 276, 42, new Color(213,232,165));
      detail.label(id === "house"
        ? "收获经验合计  +" + land.getHarvestExperience(0)
        : "牧场生产耗时合计  −" + Math.round((1 - land.getBuildingProductionMultiplier()) * 100) + "%",
        -12, 17, green);
      detail.label(id === "house" ? "每座小屋增加 1 点收获经验" : "每座仓库缩短 10%，最多缩短 30%", -63, 14);
      detail.label("基础建筑，加成随已建数量叠加", -94, 14);
      detail.button("知道了", 0, -154, 126, detail.close);
      return;
    }
    if (!info) return;
    const s=sheet(ui,"设施升级",true);
    s.field(0,112,277,116,new Color(237,225,175),15);
    s.icon(id,-78,115,91);
    s.label(ui.itemName(id),142,19,ink,49,160);
    if(info.level<5){
      s.label("Lv."+info.level,111,16,ink,9,55);
      s.badge("upgradeArrow",49,111,24).getComponent(UITransform)!.setContentSize(24,18);
      s.label("Lv."+(info.level+1),111,17,green,89,55);
    }else s.label("Lv.5   已满级",111,16,green,49,158);
    for(let i=0;i<5;i++)s.badge(i<info.level?"upgradeStarEarned":i===info.level?"upgradeStarNext":"upgradeStarEmpty",3+i*23,81,21);
    s.field(0,20,275,38,new Color(213,232,165));
    if(info.level<5){
      s.label("增产  "+info.bonus+"%",20,17,green,-51,105);
      s.badge("upgradeArrow",13,20,24).getComponent(UITransform)!.setContentSize(24,18);
      s.label((info.bonus+5)+"%",20,18,green,64,70);
    }else s.label("增产  "+info.bonus+"%   已满级",20,18,green);
    s.label("同类设施共享等级，增产余量累计",-202,13);
    if(info.level===5){s.button("知道了",0,-128,127,s.close);return}
    const have=InventorySystem.getInstance().getItemCount(info.material);
    s.badge("gold",-108,-44,34);
    s.icon(info.material,-108,-95,37);
    s.field(0,-69,250,1,rule,0);
    s.label("金币",-44,15,ink,-44,82);
    s.label(ui.itemName(info.material),-95,15,ink,-44,82);
    s.label(gm.gold+" / "+info.cost,-44,16,gm.gold>=info.cost?green:red,66,126);
    s.label(have+" / "+info.amount,-95,16,have>=info.amount?green:red,66,126);
    s.button("返回",-68,-151,104,s.close,false);
    s.button("确认升级",61,-151,126,()=>{
      if(!eligible() || !gm.upgradeFacility(id,info.level))return ui.toast("请确认材料、金币和设施等级");
      s.close();
      plaque.emit("facility-level",info.level+1);
      ui.toast(ui.itemName(id)+"已升至 Lv."+(info.level+1));
    });
  });
}

export function openLedger(ui:any) {
  const gm=GameManager.getInstance(), s=sheet(ui,"经营账本");
  let period=0,tab=0,page=0;
  const width=CATALOG_BACKGROUND_IMAGE_WIDTH;
  const rail=part(s.body.parent!,"Periods",0,155,width,60);
  const season=getSeasonInfo(Date.now()).season;
  const icons=["entryCalendar","season"+season[0].toUpperCase()+season.slice(1),"entryLedger"];
  const periods=["今日","本季","累计"].map((t,i)=>{
    const hit=part(rail,"Action_"+t,(i-1)*width/3,0,width/3-2,48);
    const icon=part(hit,"Icon",-22,0,29,29);
    ui.applyUiIcon(icons[i],icon);
    const label=ui.makeLabel(t,14,ink,true,14,0,43,22);
    hit.addChild(label);
    bindCategoryTabPressFeedback(hit,icon,label,()=>period===i);
    hit.on(Node.EventType.TOUCH_END,(event:any)=>{
      event.propagationStopped=true;
      if(period===i)return;
      period=i;
      if(tab===3 && i!==1)tab=0;
      page=0;
      updatePeriods();
      draw();
    });
    return {icon,label};
  });
  function updatePeriods(){
    ui.applyUiIcon(["ledgerToday","ledgerSeason","ledgerTotal"][period],rail);
    periods.forEach(({icon,label},i)=>setupCategoryTabVisual(icon,label,i===period));
  }
  updatePeriods();
  function draw() {
    s.clear();
    const now=Date.now();
    const date=tab===3 && page===1 ? now-getSeasonInfo(now).dayInSeason*86400000 : now;
    const data=report(gm.business,period,date);
    const tabs=[["概览","gold"],["种植","inventorySeeds"],["明细","quest"]];
    if(period===1) tabs.push(["季报","ledgerSummary"]);
    const step=312/tabs.length;
    const sections=part(s.body,"LedgerSections",0,106,316,38);
    const railInk=sections.addComponent(Graphics);
    box(railInk,0,0,316,34,7,new Color(248,220,177),new Color(187,132,75),1.2);
    tabs.forEach(([name,image],i)=>{
      const x=(i-(tabs.length-1)/2)*step, current=i===tab;
      const hit=part(sections,"Action_"+name,x,0,step,36);
      if(current) box(railInk,x,0,step-2,31,6,new Color(255,245,211),new Color(177,118,54),1.2);
      else if(i && i-1!==tab) box(railInk,x-step/2,0,1,20,.5,rule);
      const size=[27,23,34,23][i]; // Compensate for transparent margins in the HUD atlas.
      const art=part(hit,"SectionIcon",-17,0,size,size);
      ui.applyUiIcon(image,art);
      const label=ui.makeLabel(name,14,current?green:ink,true,13,0,34,23);
      hit.addChild(label);
      bindCategoryTabPressFeedback(hit,art,label,()=>tab===i);
      hit.on(Node.EventType.TOUCH_END,(ev:any)=>{
        ev.propagationStopped=true;
        if(tab===i)return;
        tab=i;page=0;draw();
      });
    });
    const move=(i:number)=>{page=i};
    if (!tab) {
      const c=data.cash;
      const income=(c.出售||0)+(c.订单||0)+(c.套餐||0);
      const cost=-(c.购种||0)-(c.采购||0)-(c.加工||0)-(c.升级||0)-(c.续养||0)-(c.扩建||0)-(c.换单||0);
      const net=income-cost;
      const amount=(n:number)=>(n>0?"+":"")+n;
      const muted=new Color(137,100,67);
      const stripe=new Color(255,249,224,182);
      // Keep the operating balance separate from grants and exchanges.
      s.badge("ledgerSummary",-109,40,78);
      s.label(["今日","本季","累计"][period]+"经营净收入",59,14,ink,33,186);
      s.label(amount(net),26,28,net<0?red:green,33,204);
      s.field(0,-2,310,1,rule,0);
      s.field(0,-104,1,187,rule,0);
      const column=(x:number,title:string,total:number,color:Color,bg:Color)=>{
        s.field(x,-25,146,32,bg,8);
        s.label(title,-25,14,ink,x-46,40);
        s.label(String(total),-25,16,color,x+20,95);
      };
      column(-80,"收入",income,green,new Color(212,232,175));
      column(80,"支出",cost,red,new Color(253,213,178));
      const line=(x:number,i:number,name:string,value:number,color:Color)=>{
        const y=-57-i*23;
        if(i%2===0)s.field(x,y,146,22,stripe,4);
        s.label(name,y,13,ink,x-39,65);
        s.label(value?String(value):"–",y,14,value?color:muted,x+31,77);
      };
      line(-80,0,"直卖",c.出售||0,green);
      line(-80,1,"单品订单",c.订单||0,green);
      line(-80,2,"套餐订单",c.套餐||0,green);
      (["购种","采购","加工","升级","续养","扩建","换单"] as const).forEach((key,i)=>
        line(80,i,key,Math.abs(c[key]||0),red));
      s.field(-80,-122,139,1,rule,0);
      s.label("完成订单",-144,13,ink,-118,68);
      s.label(data.orders+" 单",-144,15,green,-49,72);
      s.label("奖励兑换",-174,13,ink,-118,68);
      s.label(amount(c.奖励||0),-174,14,new Color(165,80,13),-49,77);
      s.label("奖励与兑换不计入经营净收入",-222,12,muted);
    } else if(tab===3){
      const season=getSeasonInfo(date);
      const prev=report(gm.business,1,date-SEASON_LENGTH_DAYS*86400000);
      const revenue=c=>(c.出售||0)+(c.订单||0)+(c.套餐||0);
      const income=revenue(data.cash), diff=income-revenue(prev.cash);
      const cost=Object.keys(data.cash).reduce((sum,k)=>sum-Math.min(0,data.cash[k]),0);
      const crops=Object.keys(data.crops).filter(id=>data.crops[id][0]>0)
        .sort((a,b)=>data.crops[b][0]-data.crops[a][0]);
      const sales=data.sales||{};
      const best=Object.keys(sales).sort((a,b)=>sales[b]-sales[a])[0];
      const harvest=Object.keys(data.crops).reduce((n,id)=>n+data.crops[id][1],0);
      const top=crops[0];
      s.label(SEASON_LABELS[season.season]+"经营回顾 · 第 "+season.dayInSeason+" 天",61,16,green);
      if(!data.hasRecords) s.label("这一季还没有经营记录",-34);
      else {
        const rows=[
          ["播种最多",top?ui.itemName(top)+" × "+data.crops[top][0]:"暂无"],
          ["收获与交付",harvest+" 份  ·  "+data.orders+" 单"],
          ["畅销单品",best?ui.itemName(best)+"  "+sales[best]+" 金":"暂无"],
          ["经营收支","+"+income+"   −"+cost],
          ["经营净收入",String(income-cost)],
          ["收入较上季同期",prev.hasRecords?(diff>=0?"+":"")+diff+" 金":"暂无记录"]
        ];
        rows.forEach(([name,value],i)=>{
          const y=20-i*30;
          if(i%2===0)s.field(0,y,304,30,new Color(255,249,226,180),5);
          s.label(name,y,13,ink,-86,121);
          s.label(value,y,15,(i===4 && income<cost)||(i===5 && prev.hasRecords && diff<0)?red:green,63,165);
        });
      }
      s.button(page?"查看本季":"回顾上季",0,-170,125,()=>{move(1-page);draw()});
    } else if (tab===1) {
      const crops=getPlantableCrops().filter(seed=>seed.cropId).sort((a,b)=>a.unlockLevel-b.unlockLevel);
      const xs=[-111,-50,-8,34,76,127];
      const muted=new Color(147,115,84),ochre=new Color(147,81,18);
      const colors=[ink,green,green,ochre,ochre,red];
      // A two-row ruled header: each tint spans exactly the columns it owns.
      s.field(0,53,314,54,new Color(235,196,136),7);
      s.field(-114,53,82,50,new Color(255,233,184),5);
      s.field(-29,53,84,50,new Color(227,239,198),4);
      s.field(85,53,140,50,new Color(255,234,196),5);
      s.field(-29,65,84,26,new Color(193,221,152),4);
      s.field(85,65,140,26,new Color(251,206,129),4);
      s.badge("entryHarvest",-114,64,26);
      s.label("作物",40,13,ink,-114,72);
      s.badge("field",-51,65,21);
      s.label("农田",65,13,green,-17,46);
      s.badge("inventorySeeds",50,65,21);
      s.label("种子采购",65,13,ochre,96,77);
      for(const x of [-29,55,98]) s.field(x,40,1,14,rule,0);
      ["播种","收获","次数","粒数","花费"].forEach((t,i)=>s.label(t,40,12,colors[i+1],xs[i+1],42));
      s.pager(page,Math.ceil(crops.length/7),move,-85,218,index=>{
        crops.slice(index*7,index*7+7).forEach(({cropId:id},i)=>{
          const y=8-i*31;
          if(i%2===0)s.field(0,y,314,30,new Color(255,249,226,185),5);
          const row=[...(data.crops[id!]||[0,0,0,0,0])];
          if(period===2) row[0]=LandSystem.getInstance().getPlantCount(id!);
          s.icon(id!,-143,y,23);
          s.label(ui.itemName(id),y,12,ink,-102,54);
          row.forEach((v,j)=>s.label(v?String(v):"–",y,13,v?colors[j+1]:muted,xs[j+1],j===4?54:40));
        });
      });
    } else {
      if(!data.recent.length) {
        s.badge("ledgerSummary",0,3,85);
        s.label("这段时间还没有金币流水",-65,15,ink);
      } else {
        s.label("交易时间",64,13,ink,-108,93);
        s.label("收支项目",64,13,ink,7,127);
        s.label("金币",64,13,ink,117,78);
        s.pager(page,Math.ceil(data.recent.length/7),move,-65,226,index=>{
          data.recent.slice(index*7,index*7+7).forEach((e,i)=>{
            const time=new Date(e.time+28800000).toISOString();
            const y=31-i*32;
            if(i%2===0)s.field(0,y,314,31,new Color(255,249,226,185),5);
            s.label(period?time.slice(5,10)+" "+time.slice(11,16):time.slice(11,16),y,12,new Color(129,86,53),-108,91);
            s.label(e.kind+" "+(ITEM_DB[e.id]?.name||e.id)+(e.n?" ×"+e.n:""),y,13,ink,7,136);
            s.label((e.cash>0?"+":"")+e.cash,y,14,e.cash<0?red:green,117,74);
          });
        });
      }
    }
    if(tab===3)s.label("单品含出售和普通订单",-215,12,ink);
    if(tab===2)s.label("近 28 天，最多 200 笔",-188,11,ink);
  }
  draw();
}

// Both order pages use the same pasture destinations. Never collect well water on navigation.
export function visitPastureSource(ui:any, id:string) {
  const building=sources[id];
  if (!building) return;
  ui.closePanelWithAnimation(ui.panels.orders);
  ui.scheduleOnce(()=>ui.switchWorld("pasture",()=>{
    if(ui.dialogRoot.active) return;
    const land=LandSystem.getInstance();
    const slots=land.getBuildingSlots().filter(slot=>slot.buildingId===building);
    const slot=slots.find(s=>building==="beehive"
      ? land.getBeehiveBottle(s.id)?.ready : land.getBuildingProduction(s.id)?.ready) || slots[0];
    if (!slot) return ui.toast("请先在牧场放置"+ui.itemName(building));
    if (building==="well") return ui.toast("点击水井收取清水");
    ui.handleOccupiedBuilding(slot.id);
  }),.15);
}

function visit(ui:any,id:string) {
  if(sources[id]) return visitPastureSource(ui,id);
  const recipe=getAllRecipes().find(r=>r.product.itemId===id);
  if (recipe) {
    ui.panels.orders.active=false;
    ui.workshopLocation=undefined;
    ui.workshopTrail=[];
    goWorkshop(ui,workshopFor(recipe.id)!.index,recipe.id);
    return;
  }
  const seed=getPlantableCrops().find(s=>s.cropId===id);
  if(seed && !InventorySystem.getInstance().getItemCount(seed.id)) {
    ui.nextShopCategory="seeds";
    ui.showPanel("shop");
    ui.toast("购买"+seed.name);
    return;
  }
  const greenhouse=seed && !isSeasonAllowed(seed.seasons);
  const world=seed && !greenhouse?"farm":"pasture";
  ui.closePanelWithAnimation(ui.panels.orders);
  ui.scheduleOnce(()=>{
    ui.switchWorld(world,()=>{
      if (ui.dialogRoot.active) return;
      if (greenhouse) {
        const slot=LandSystem.getInstance().getBuildingSlots().find(s=>s.buildingId==="fourSeasonGreenhouse");
        if (slot) {
          ui.greenhouseSelectedSeedId=seed.id;
          ui.handleOccupiedBuilding(slot.id);
        } else ui.toast("反季种植需要恒温温室");
        return;
      }
      if (seed) ui.toast("种植"+ui.itemName(id));
    });
  },.15);
}

export function mountMeals(ui:any, host:Node, close:()=>void, refresh:()=>void) {
  const gm=GameManager.getInstance(), s=pageControls(ui,host,close,false,true);
  s.body.setScale(.9,.9,1);
  let page=0,step=0;
  const guests:Record<string,string[]>={
    breakfast:["orderHen","今天想吃一份热腾腾的早餐！"],
    tea:["orderRabbit","饼干配草莓，刚好够两个人吃。"],
    picnic:["orderSheep","野餐时，最想喝一杯西瓜汁！"],
    orchard:["orderCow","香甜的苹果派配牛奶，真好！"],
    lunch:["orderHen","给我带一份暖暖的冬日餐盒吧。"],
    cup:["orderCow","我喜欢奶香浓一点的草莓杯。"],
    ice:["orderSheep","天气真热，来一杯冰沙吧！"],
    crisp:["orderRabbit","能烤一份酥脆的苹果酥吗？"],
    soup:["orderCow","想喝一碗加了牛奶的蒜香汤。"]
  };
  function serve(id:string){
    const plan=gm.mealPlan(id);
    if(!plan||plan.needs.length)return draw();
    const guest=guests[id];
    s.clear();
    s.badge(guest[0],-80,145,58);
    s.label(plan.menu.name,145,20,ink,31,173);
    const dish=s.badge("meal_"+id,0,-30,205);
    dish.setScale(.68,.68,1);
    tween(dish).to(.38,{position:new Vec3(0,7,0),scale:Vec3.ONE},{easing:"backOut"}).start();
    s.label("整份交付  +"+plan.reward+" 金币",-108,16,green);
    s.button("返回",-77,-158,102,draw,false);
    s.button("打包交付",60,-158,135,()=>{
      const pay=gm.deliverMeal(id);
      if(!pay){ui.toast("食材有变化，请重新确认");draw();return}
      refresh();page=step=0;s.clear();
      s.badge(guest[0],0,108,90);
      s.label("谢谢！这正是我想要的。",31,18);
      s.badge("gold",-61,-26,41);
      s.label("+"+pay+" 金币",-26,20,green,24,128);
      s.button("查看菜单",0,-130,136,draw);
    });
  }
  function draw() {
    s.clear();
    const menus=available(gm.business);
    if(!menus.length) {
      s.label("今日套餐已全部交付",24,20,green);
      s.label("明天再来看看新菜单",-13);
      s.button("返回订单",0,-100,120,s.close);
      return;
    }
    page=Math.min(page,menus.length-1);
    s.pager(page,menus.length,i=>{page=i;step=0},10,346,index=>{
      drawTicket(menus[index],index===page ? step : 0);
    });
    if(gm.business.active)s.label("跨季保留订单，取消不会扣除食材",-174,12);
  }
  function drawTicket(menu:ReturnType<typeof available>[number],selected:number) {
    const plan=gm.mealPlan(menu.id);
    if(!plan) return;
    const active=!!gm.business.active, blocked=plan.needs.find(n=>n.reason);
    const guest=guests[menu.id];
    s.field(0,151,330,61,new Color(255,226,167),14);
    s.badge(guest[0],-129,151,52);
    s.label((menu.season?SEASON_LABELS[menu.season]:"日常")+"　"+menu.name,163,18,ink,27,255);
    s.label(guest[1],138,14,ink,27,255);
    s.badge("meal_"+menu.id,-78,38,174);
    const ids=Object.keys(menu.goods);
    ids.forEach((id,i)=>{
      const x=88,y=38+((ids.length-1)/2-i)*45;
      const n=menu.goods[id],have=InventorySystem.getInstance().getItemCount(id);
      s.field(x,y,154,38,new Color(253,235,195),9);
      s.label(ui.itemName(id),y,14,ink,60,95);
      s.label(have+"/"+n,y,14,have>=n?green:red,134,57);
    });
    // The ticket separates the dish from outstanding ingredients and payment.
    const needs=plan.needs;
    selected=Math.min(selected,Math.max(0,needs.length-1));
    const need=needs[selected];
    s.field(0,-102,330,120,new Color(250,225,178),12);
    s.field(0,-102,326,116,new Color(255,242,207),10);
    for(let x=-148;x<=148;x+=12) s.field(x,-85,7,1.5,new Color(204,152,83),.75);
    if(need){
      s.field(-111,-64,74,27,new Color(252,211,165),7);
      s.label(need.job||"还缺",-64,13,red,-111,70);
      s.icon(need.id,-51,-64,30);
      s.label(ui.itemName(need.id)+" ×"+need.count,-64,14,ink,23,116);
      if(needs.length>1){
        const cycle=(d:number)=>{step=(selected+d+needs.length)%needs.length;draw()};
        s.button("‹",94,-64,30,()=>cycle(-1),false);
        s.button("›",132,-64,30,()=>cycle(1),false);
      }
    }else{
      s.badge("entryHarvest",-59,-64,28);
      s.label("食材已备齐",-64,16,green,14,120);
    }
    s.badge("gold",-127,-107,32);
    s.label(plan.reward+" 金币",-107,18,new Color(151,73,12),-53,114);
    s.field(86,-107,119,26,new Color(216,233,168),9);
    s.label("含 10% 加成",-107,14,green,86,114);
    const actionY=-139;
    if (!active) {
      if (blocked) {
        s.badge("chickenSlotLock",-123,actionY,22);
        s.label(ui.itemName(blocked.id)+" · "+blocked.reason,actionY,14,red,14,249);
      }
      else s.button("接下这单",0,actionY,140,()=>{
        if(!gm.trackMeal(menu.id)) ui.toast("菜单有变化，请重新确认");
        refresh(); page=step=0; draw();
      });
    } else {
      s.button("取消接单",-73,actionY,120,()=>{gm.trackMeal("");refresh();page=step=0;draw()},false);
      s.button(need?(need.job==="待领取"?"前往领取":need.job?"查看队列":"前往获取"):menu.special?"准备小食":"开始装盘",70,actionY,130,()=>{
        if (need) {
          if (need.reason) return ui.toast(need.reason);
          s.close();visit(ui,need.id);return;
        }
        serve(menu.id);
      });
    }
  }
  return draw;
}
