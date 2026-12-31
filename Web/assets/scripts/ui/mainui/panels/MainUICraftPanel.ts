import { quantityColor } from "../shared/QuantityColor";
import { bindUpgradeHint, createFarmBuildingRoomTitle, attachSceneCloseArt, playRoomEntrance,
  FARM_BUILDING_DIALOG_CLOSE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE,
  FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT,
  FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y,
  interiorSourceXToDialog, interiorSourceYToDialog } from "../farm/MainUILandShared";
/** Extracted from MainUIPanels.ts; preserves the original UI behavior. */
import {
  Button,
  Color,
  Graphics,
  Label,
  LabelOutline,
  Mask,
  Node,
  ScrollView,
  UIOpacity,
  UITransform,
  Vec2,
  Vec3,
  Tween,
  tween,
  view,
} from "cc";
import { setTextButtonLabel, setTextButtonVisual } from "../../utils/UIWidgetFactory";
import { Design, GameValues } from "../../../config/GameConfig";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { showCropMaturityDialog } from "../farm/MainUICropSpeedUp";
import { workshopPieces, pastryPose, productionGlyphs, productionWave, queuePose, dessertFrame, kitchenGroup, workshopTint, sauceLayer, workshopTick, workshopPose, workshopEffects, workshopFeed } from "./WorkshopPlayer";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { CraftSystem } from "../../../systems/CraftSystem";
import { WORKSHOPS, getRecipe, RecipeDef } from "../../../config/RecipeConfig";
import { mountConstruction, decorateBuilding, setImageProgress, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import { bindCatalogPressFeedback, clearCatalogPanelChrome } from "./MainUICatalogPanel";

type Workshop = typeof WORKSHOPS[number];
type Job = ReturnType<CraftSystem["getAllActiveCrafts"]>[number];

function claimWorkshop(ui: any, index: number, source: Node, craftId?: number) {
  const origin = source.worldPosition.clone();
  const products = CraftSystem.getInstance().collectReady(index, craftId);
  if (!products) return ui.toast("请检查背包空间");
  const flown = animateRewardsToInventory(ui, products.map(p => ({
    icon: p.itemId, iconType: "item" as const, count: p.count,
  })), origin);
  if (!flown) ui.toast(products.map(p => ui.itemName(p.itemId) + " ×" + p.count).join("、"));
}

interface WorkshopLocation {
  index: number;
  recipeId: string;
  offset: number;
}

export function goWorkshop(ui: any, index: number, recipeId?: string, restore?: WorkshopLocation) {
  const craft=CraftSystem.getInstance();
  if (craft.workshopReady && !craft.workshopReady(index)) {
    const site=craft.workshopSite(index);
    return ui.toast(!site?"先购买工坊蓝图":site.end<0?"到工坊空地放置蓝图":"工坊还在建造中");
  }
  if (ui.deferRoom(index, () => goWorkshop(ui, index, recipeId, restore))) return;
  const entering = !ui.panels.craft.active || ui.workshopIndex !== index || ui.workshopPage !== "room";
  if (!recipeId) ui.workshopTrail = [];
  else if (restore) ui.workshopTrail.pop();
  else if (ui.workshopLocation) (ui.workshopTrail ??= []).push({ ...ui.workshopLocation });
  ui.workshopLocation = restore;

  if (ui.workshopIndex !== index) {
    ui.selectedCraftRecipeId = WORKSHOPS[index]?.recipes[0].id;
  }
  if (recipeId) {
    ui.selectedCraftRecipeId = recipeId;
    // Ingredient recipes may live in this same room. Reposition its strip too.
    const old = ui.panels.craft.getChildByName("Body");
    if (old) old.workshopKey = undefined;
  }
  ui.workshopIndex = index;
  ui.panels.craft.active = true;
  ui.workshopPage = "room";
  ui.renderCraftPanel();
  if (entering) ui.panels.craft.getChildByName("Body")?.emit("workshop-enter");
}

function place(parent: Node, name: string, x: number, y: number, width: number, height: number) {
  const n = new Node(name);
  n.addComponent(UITransform).setContentSize(width, height);
  n.setPosition(x, y);
  parent.addChild(n);
  return n;
}

function tapWorkshop(node: Node, action: () => void) {
  node.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    action();
  });
}

function workshopButton(ui: any, parent: Node, name: string, title: string, x: number, y: number,
  action: () => void, width = 82, height = 38) {
  const hit = place(parent, name, x, y, width, height);
  const visual = new Node(name + "Visual");
  setTextButtonVisual(ui, visual, "amber", title, width, height, 13);
  hit.addChild(visual);
  bindCatalogPressFeedback(hit, visual);
  tapWorkshop(hit, action);
  return visual;
}

function caption(ui: any, parent: Node, text: string, x: number, y: number, w: number, size = 12, color = new Color(91, 50, 26)): Label {
  const n = ui.makeLabel(text || "0", size, color, true, x, y, w, size + 7);
  const label = n.getComponent(Label)!;
  label.enableWrapText = false;
  label.overflow = Label.Overflow.SHRINK;
  n.getComponent(UITransform)!.setContentSize(w, size + 7);
  parent.addChild(n);
  return label;
}

function setLine(label: Label, value: string) {
  if (label.string !== value) label.string = value;
}

function seconds(job: Job) {
  return Math.ceil(job.craftDuration * (100 - job.progress) / 100);
}

function workshopBody(ui: any, key: string, build: (body: Node) => () => void) {
  const panel = ui.panels.craft;
  const old = panel.getChildByName("Body");
  if (old?.isValid && old.workshopKey === key) {
    old.emit("workshop-tick");
    return;
  }
  const body = ui.clearPanelBody(panel);
  body.workshopKey = key;
  clearCatalogPanelChrome(panel);
  body.getComponent(UITransform).setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  const close = panel.getChildByName("Close");
  if (close) close.active = false;
  const refresh = build(body);
  body.on("workshop-tick", refresh);
  refresh();
}

export function confirmWorkshopPurchase(ui: any, index: number, refresh: () => void) {
  const shop = WORKSHOPS[index];
  const gm = GameManager.getInstance();
  const craft = CraftSystem.getInstance();
  if (gm.playerLevel < shop.level) return ui.toast("Lv." + shop.level + " 开放" + shop.name);
  if (craft.ownsWorkshop(index)) return;
  if (ui.dialogRoot?.active) return;
  const missing = shop.price - gm.gold;
  if (missing > 0) return ui.toast("购买" + shop.name + "还差 " + missing + " 金币");
  ui.showDialog("购买" + shop.name + "蓝图", "花费 " + shop.price + " 金币购买蓝图，选空地放置后开始建造。\n购买后剩余 " + (gm.gold - shop.price) + " 金币", [
    { text: "取消", skin: "neutral", cb: () => {} },
    { text: "确认购买", skin: "confirm", cb: () => {
      if (craft.ownsWorkshop(index)) return;
      if (!craft.buyWorkshop(index)) return ui.toast("暂时无法购买，请检查等级和金币");
      refresh();
      ui.toast(shop.name + "蓝图已购，点击工坊空地放置");
    } },
  ]);
}

export function drawWorkshopHub(ui: any, body: Node) {
  const craft = CraftSystem.getInstance();
  const gm = GameManager.getInstance();
  // Occupy the first seven pasture grid coordinates in recipe order.
  const pads: Array<() => void> = [];
  let padSeason = "";
  body.on("workshop-season", (suffix: string) => {
    if (suffix === padSeason) return;
    padSeason = suffix;
    for (const paint of pads) paint();
  });
  // Keep the seven room nodes stable when a blueprint is placed on another pad.
  const plots:Node[]=[];
  const position:number[]=[];
  const pending=()=>WORKSHOPS.filter(s=>craft.workshopSite?.(s.index)?.end===-1);
  function selectPlan(slot:number) {
    const choices=pending();
    if (!choices.length) return ui.toast("先在集市购买工坊蓝图");
    const root:Node=ui.dialogRoot;
    if(root.active) return;
    root.removeAllChildren();
    root.active=true;
    const size=view.getVisibleSize();
    const shade=place(root,"PlanPicker",0,0,size.width,size.height);
    fillRoundRect(shade,size.width,size.height,0,new Color(48,25,10,148));
    const close=()=>{shade.destroy();root.active=false;};
    tapWorkshop(shade,close);
    const h=choices.length>3?274:184;
    const panel=place(shade,"Plans",0,0,300,h);
    fillRoundRect(panel,300,h,18,new Color(255,243,207));
    strokeRoundRect(panel,300,h,18,new Color(139,73,22),2);
    tapWorkshop(panel,()=>{});
    caption(ui,panel,"第 "+(slot+1)+" 块地 · 选择蓝图",0,h/2-25,232,17);
    const dismiss=place(panel,"Cancel",126,h/2-24,40,40);
    caption(ui,dismiss,"×",0,0,34,23);
    tapWorkshop(dismiss,close);
    choices.forEach((choice,i)=>{
      const cols=Math.min(3,choices.length-3*Math.floor(i/3));
      const card=place(panel,"Plan"+choice.index,(i%3-(cols-1)/2)*92,h/2-88-90*Math.floor(i/3),84,83);
      fillRoundRect(card,84,83,10,new Color(245,222,174));
      ui.applyUiIcon("blueprint_workshop"+choice.index,place(card,"Blueprint",0,10,54,54));
      caption(ui,card,choice.name,0,-27,82,12);
      tapWorkshop(card,()=>{
        close();
        if(!craft.placeWorkshop(choice.index,slot)) return ui.toast("空地或蓝图已使用");
        refresh();
        ui.toast(choice.name+"开始建造");
      });
    });
    caption(ui,panel,"点击蓝图放置 · 无需再付费",0,24-h/2,286,13);
  }
  const markers = WORKSHOPS.map((shop,index) => {
    const { x, y } = ui.getPasturePosition(index);
    const site = place(body, "Workshop_" + index, x, y, 82, 84);
    plots.push(site);
    const pad = place(site, "Pad", 0, 0, 96, 96);
    const building = place(site, "Building", 0, 3, 72, 72);
    ui.applyUiIcon("workshop" + index, building);
    let expanded: boolean | undefined;
    const paintPad = () => {
      if (padSeason) ui.applyUiIcon((expanded ? "workshopPad" : "workshopPlot") + padSeason, pad);
    };
    pads.push(paintPad);
    const plan = caption(ui, site, shop.name, 0, -9, 78, 12);
    const plate = place(site, "Nameplate", 0, -27, 70, 18);
    const title = caption(ui, plate, "", 0, 0, 68, 12);
    const edge = title.node.addComponent(LabelOutline);
    edge.width = 2;
    edge.color = new Color(255,248,223);
    const bubbleX = x < 0 ? -19 : 19;
    const badge = place(site, "Badge", bubbleX, 23, 40, 40);
    const lock = place(badge, "Locked", 0, 0, 22, 22);
    ui.applyUiIcon("chickenSlotLock", lock);
    const timer = caption(ui, badge, "00:00", 0, 0, 48, 12);
    const bar = place(site, "Progress", bubbleX, 10, 46, 7);
    let state = -1, percent = -1, paintedLevel=1;
    let icon: Node | undefined, lastRecipe = "";
    let claim: number | undefined;
    tapWorkshop(site, () => {
      if (ui.worldSwitching || ui.panels.craft.closing) return;
      const siteInfo=craft.workshopSite?.(index);
      if (siteInfo && siteInfo.end>Date.now()) return ui.toast(shop.name+"建造中");
      if ((!siteInfo || siteInfo.end<0) && pending().length) return selectPlan(position[index]);
      if (!craft.ownsWorkshop(index) || gm.playerLevel < shop.level)
        return confirmWorkshopPurchase(ui, index, refresh);
      if (index === 0 && gm.guideStep?.action === "craft") return ui.showPanel("craft");
      goWorkshop(ui, index);
    });
    const collect = place(badge, "Collect", 0, 0, 40, 40);
    tapWorkshop(collect, () => {
      if (claim === undefined || ui.worldSwitching) return;
      claimWorkshop(ui, index, collect);
      refresh();
    });
    return (jobs: Job[], next: number) => {
      const ready = jobs.find(j => j.progress >= 100);
      const job = ready || jobs[0];
      claim = ready?.craftId;
      const level=next<3?craft.workshopLevel(index):1;
      if(level!==paintedLevel){
        paintedLevel=level;
        decorateBuilding(ui,building,level);
      }
      if (state !== next) {
        state = next;
        const built=state<3 || state===6;
        if (expanded !== built) {
          expanded = built;
          plan.node.active = plate.active = !expanded;
          paintPad();
        }
        building.active = state<3;
        if (state===6 && !site.getChildByName("Construction")) {
          const frame=place(site,"Construction",0,3,72,72);
          mountConstruction(ui,frame,craft.workshopSite(index)!.end,30000,"workshop"+index);
          frame.setSiblingIndex(2);
        }
        const frame=site.getChildByName("Construction");
        if (frame && state!==6) { frame.active=false; frame.destroy(); }
        plan.node.active=plate.active=!built;
        setLine(plan,state===5?"放置蓝图":shop.name);
        setLine(title, state===5?"点击选址":state === 3 ? "Lv." + shop.level + " 开放" :
          state === 4 ? "购买 " + shop.price + "金" : "");
        badge.active = state===0 || state===1 || state===3;
        collect.active = state === 0;
        lock.active = state === 3;
        badge.setPosition(state === 3 ? 0 : bubbleX, state === 3 ? 16 : 23);
        bar.active = state === 1;
        timer.node.active=state===1;
        if (badge.active) {
          const w = timer.node.active ? 48 : 32, h = timer.node.active ? 21 : 32;
          fillRoundRect(badge,w,h,h/2,state === 0 ? new Color(255,228,130) : new Color(255,251,229));
          strokeRoundRect(badge,w,h,h/2,new Color(179,112,45),1);
        }
      }
      const recipe = ready?.recipeId || "";
      if (recipe !== lastRecipe) {
        lastRecipe = recipe;
        icon?.destroy();
        icon = recipe ? ui.createItemIcon(getRecipe(recipe)!.product.itemId, 25, true) : undefined;
        if (icon) collect.addChild(icon);
      }
      if (state === 1) {
        const left = Math.max(0, seconds(job));
        setLine(timer, (left < 600 ? "0" : "") + Math.floor(left/60) + ":" + ("0" + left%60).slice(-2));
        if (percent !== Math.floor(job.progress)) {
          percent = Math.floor(job.progress);
          setImageProgress(bar,46,7,percent/100,"green","WorkshopFill");
        }
      }
    };
  });
  // Keep unused plots aligned to pasture rows. No job or purchase ID until a recipe is assigned.
  for (let index = WORKSHOPS.length; index < 12; index++) {
    const { x, y } = ui.getPasturePosition(index);
    const site = place(body, "ReservedPlot_" + index, x, y, 82, 84);
    plots.push(site);
    tapWorkshop(site,()=>{ if(!ui.worldSwitching) selectPlan(position[index]); });
    const pad = place(site, "Pad", 0, 0, 96, 96);
    pads.push(() => { if (padSeason) ui.applyUiIcon("workshopPlot" + padSeason, pad); });
  }
  let layout="";
  function refresh() {
    const sites=WORKSHOPS.map(s=>craft.workshopSite?.(s.index));
    const key=sites.map(s=>s?.slot??-1).join(",");
    if (layout!==key) {
      layout=key;
      const used=new Set(sites.map(s=>s?.slot??-1));
      const free=plots.map((_,i)=>i).filter(i=>!used.has(i));
      plots.forEach((plot,i)=>{
        const slot=sites[i]?.slot??-1;
        position[i]=slot>=0?slot:free.shift()!;
        const {x,y}=ui.getPasturePosition(position[i]);
        plot.setPosition(x,y);
      });
    }
    const selecting=sites.some(s=>s?.end===-1);
    WORKSHOPS.forEach((shop, index) => {
      const jobs = craft.jobs(shop.index);
      const site=sites[index];
      const state = site && site.end>Date.now()?6:selecting && (!site || site.slot<0)?5:jobs.some(j => j.progress >= 100) ? 0 : jobs.length ? 1 : gm.playerLevel < shop.level ? 3 : craft.ownsWorkshop(index) ? 2 : 4;
      markers[index](jobs, state);
    });
  }
  return refresh;
}


// Bounds in the 752 x 1359 master. Split machines store their resting pose after the loop.
const WORKSHOP_MOTION = [
  [246, 659, 224, 224],
  [244, 586, 404, 320],
  [268, 370, 176, 248],
  [162, 330, 496, 440],
  [218, 424, 292, 480],
  [261, 484, 248, 412],
  [188, 434, 296, 440],
] as const;

export function workshopMotionSpec(index: number) {
  const prefix = index === 0 ? "millMotion" : "workshopMotion" + index + "_";
  // The bakery lights the oven and loads the dough once, then bakes in place.
  const count = index === 1 ? 40 : index === 3 ? 64 : index === 4 ? 48 : index === 5 ? 24 : index === 2 ? 16 : 32;
  const loopStart = index === 4 || index === 1 ? 32 : index === 5 ? 8 : 0;
  const fps = index === 0 ? 16 : index === 1 ? 8 : 12;
  return { rect: WORKSHOP_MOTION[index], prefix, count, loopStart, fps, cols: index === 0 || index === 3 || index === 4 ? 8 : 4 };
}

function bindWorkshopAnimation(ui: any, room: Node, index: number) {
  const spec = workshopMotionSpec(index);
  const { rect: [x, y, w, h], prefix, count, loopStart, fps } = spec;
  const motion = place(room, "WorkshopMotion", interiorSourceXToDialog(x + w / 2),
    interiorSourceYToDialog(y + h / 2), w * FARM_BUILDING_DIALOG_WIDTH / 752,
    h * FARM_BUILDING_DIALOG_HEIGHT / 1359);
  const sx=FARM_BUILDING_DIALOG_WIDTH/752, sy=FARM_BUILDING_DIALOG_HEIGHT/1359;
  const split=index!==0;
  motion.active=split;
  let kitchenOpen=false;
  const layers: {node:Node,opacity:UIOpacity,icon:string,color:number}[]=[];
  function paintMachine(pose:number, job?:Job, pair=false, heatTick=pose) {
    if(!split){ui.applyUiIcon(prefix+pose,motion);return;}
    let used=0;
    const recipe=index===6 && job?getRecipe(job.recipeId):undefined;
    const color=index===6?workshopTint(index,recipe?.product.itemId,recipe?.materials[0].itemId):0xffffff;
    workshopPieces(index,pose,pair,kitchenOpen,
      (id,left,top,width,height,alpha=1,angle=0,tint=false)=>{
        // The plunger is always the second layer. Clip its stroke at the milk surface.
        const clip=index===2 && id===1;
        const limit=clip?229:h;
        let layer=layers[used];
        if(!layer){
          const parent=clip?place(motion,"MilkClip",0,(h-limit)*sy/2,w*sx,limit*sy):motion;
          if(clip)parent.addComponent(Mask);
          const node=place(parent,"Part"+used,0,0,1,1);
          layer={node,opacity:node.addComponent(UIOpacity),icon:"",color:0};
          layers.push(layer);
        }
        used++;
        const {node,opacity}=layer;
        node.active=true;
        node.setPosition((left+width/2-w/2)*sx,(limit/2-top-height/2)*sy);
        node.setScale(width*sx,height*sy,1);
        node.angle=-angle;
        opacity.opacity=Math.round(alpha*255);
        const icon=prefix+id, rgb=tint?color:0xffffff;
        if(layer.icon!==icon || layer.color!==rgb){
          ui.applyUiIcon(icon,node,rgb);
          layer.icon=icon;
          layer.color=rgb;
        }
      },heatTick);
    for(let j=used;j<layers.length;j++)layers[j].node.active=false;
  }
  let frame = 0;
  let loop: Tween<Node> | undefined;
  let activeId: number | undefined;
  let dessert: Job | undefined;
  let closing = false;
  let queuedJob: Job | undefined;
  let tray: Node | undefined;
  let previous = -1;
  let order: Job | undefined;
  let effects: Node | undefined, input: Node | undefined;
  let shelfBusy = false;
  let vapor: Graphics | undefined;
  const stamps = new Map<string, Node>();
  function drawEffects(job: Job, elapsed: number, pose: number) {
    const recipe = getRecipe(job.recipeId)!;
    if (!effects) {
      effects = place(room, "ProcessEffects", 0, 0, 752, 1359);
      effects.setSiblingIndex(1);
      effects.setScale(FARM_BUILDING_DIALOG_WIDTH / 752, FARM_BUILDING_DIALOG_HEIGHT / 1359, 1);
    }
    effects.active = true;
    const layer = effects;
    vapor?.clear();
    let used = 0;
    const brush = {
      vapor(points: number[], opacity: number, rgb=0xfff9e9) {
        if (!vapor) vapor = place(layer, "Steam", 0, 0, 752, 1359).addComponent(Graphics);
        vapor.fillColor = new Color(rgb>>16,(rgb>>8)&255,rgb&255,Math.round(255*opacity));
        vapor.moveTo(points[0]-376,679.5-points[1]);
        for (let i=2;i<points.length;i+=2) vapor.lineTo(points[i]-376,679.5-points[i+1]);
        vapor.close();
        vapor.fill();
      },
      sprite(id: number | string, x: number, y: number, w: number, h: number, alpha = 1, mix = 1) {
        const sauce = typeof id === "number" ? sauceLayer(id,mix) : undefined;
        const icon = typeof id === "number" ? "processPart"+(sauce?.base ?? id) : id === "egg" ? "friedEgg" :
          id === "food" ? recipe.product.itemId : recipe.materials[id === "garnish" ? 1 : 0].itemId;
        const key = used + "_" + icon;
        let n = stamps.get(key);
        if (!n) {
          if (typeof id === "number") {
            n = place(layer, key, 0, 0, 100, 100);
            ui.applyUiIcon(icon, n);
          } else {
            n = ui.createItemIcon(icon, 100, false) as Node;
            layer.addChild(n);
          }
          n.addComponent(UIOpacity);
          stamps.set(key, n);
        }
        if (sauce) {
          const ink = n.getChildByName("Pigment") || place(n, "Pigment", 0, 0, 100, 100);
          const mask = "processPart"+(sauce.base+1);
          ui.applyUiIcon(mask, ink, sauce.rgb);
          // A second pass of the same white mask brightens the neutral plate.
          let water = n.getChildByName("Water");
          if (!water && sauce.water > 0) {
            water = place(n, "Water", 0, 0, 100, 100);
            water.addComponent(UIOpacity);
            ui.applyUiIcon(mask, water);
          }
          if (water) {
            water.active = sauce.water > 0;
            water.getComponent(UIOpacity)!.opacity = Math.round(sauce.water * 255);
          }
        }
        if (layer.children[used] !== n) n.setSiblingIndex(used);
        used++;
        n.active = true;
        n.setPosition(x-376,679.5-y);
        n.setScale(w/100,h/100,1);
        n.getComponent(UIOpacity)!.opacity = Math.round(alpha*255);
      },
    };
    workshopEffects(brush, index, recipe.product.itemId, elapsed, job.craftDuration, pose, shelfBusy, recipe.materials[0].itemId);
    for (let k=used;k<layer.children.length;k++) {
      const child = layer.children[k];
      if (child !== input && child !== vapor?.node) child.active = false;
    }
    const feed = workshopFeed(index, elapsed);
    if (input) input.active = !!feed;
    if (!feed) return;
    if (!input) {
      input = ui.createItemIcon(recipe.materials[0].itemId, 44, true) as Node;
      effects.addChild(input);
    }
    input.active = true;
    input.setPosition(feed.x - 376, 679.5 - feed.y);
    input.setScale(feed.size / 44, feed.size / 44, 1);
  }
  function drawPastry(pose: number) {
    if (!dessert || previous === pose) return;
    previous = pose;
    const pair = getRecipe(dessert.recipeId)!.product.count > 1 && pose>=16 && pose<40;
    paintMachine(pose,dessert,pair);
    if (!pastryPose(pose, 0, 1)) {
      if (tray) tray.active = false;
      return;
    }
    if (!tray) {
      const product = getRecipe(dessert.recipeId)!.product;
      tray = place(room, "OvenTray", 0, 0, 1, 1);
      tray.setSiblingIndex(1);
      for (let i = 0; i < Math.min(product.count, 2); i++)
        tray.addChild(ui.createItemIcon(product.itemId, 19, false));
    }
    tray.active = true;
    tray.children.forEach((piece, i) => {
      const p = pastryPose(pose, i, tray!.children.length)!;
      piece.setPosition(interiorSourceXToDialog(p.x), interiorSourceYToDialog(p.y));
      piece.setScale(p.scale, p.scale, 1);
    });
  }
  let lastTick = -1;
  const advance = () => {
    if (order) {
      const now = (Date.now() - order.startTime) / 1000;
      const duration = order.craftDuration;
      const time = Math.max(0, Math.min(duration, Number.isFinite(now) ? now : duration * order.progress / 100));
      const product = getRecipe(order.recipeId)!.product.itemId;
      const tick = workshopTick(index, product, duration, fps, Math.floor(time * fps));
      if (lastTick === tick) return;
      lastTick = tick;
      const elapsed = tick / fps;
      const pose = workshopPose(index, product, elapsed, duration, spec);
      if (dessert) drawPastry(pose);
      else if (previous !== pose || (index===4 && pose!==count)) {
        paintMachine(pose, order, false, index===4 ? tick : pose);
        previous = pose;
      }
      // Skip empty effects layers during the dry stroke and closed oven.
      if (index === 6 && (pose < 9 || pose > 21) || index === 3 && (pose < 50 || pose > 59)) {
        if (effects) effects.active = false;
      } else drawEffects(order, elapsed, pose);
      return;
    }
    paintMachine(frame);
    if (++frame === count) frame = loopStart;
  };
  function sync(running: boolean, job?: Job, occupied = false) {
    shelfBusy = occupied;
    // The real ready order appears on the table at completion. Only then
    // play the empty oven closing, also when another order starts immediately.
    if (closing) { queuedJob = job; return; }
    if (activeId !== job?.craftId) {
      if (effects) effects.active = false;
      if (input) { input.removeFromParent(); input.destroy(); input = undefined; }
    }
    order = job;
    if (dessert && dessert.craftId !== job?.craftId) {
      closing = true;
      queuedJob = job;
      dessert = undefined;
      activeId = undefined;
      loop?.stop();
      loop = undefined;
      if (tray) { tray.removeFromParent(); tray.destroy(); tray = undefined; }
      paintMachine(56);
      const shut = tween(motion).bindNodeState(true);
      for (let n = 57; n <= 63; n++)
        shut.delay(1 / fps).call(() => paintMachine(n));
      shut.call(() => {
        closing = false;
        if (queuedJob) sync(true, queuedJob, shelfBusy);
        else paintMachine(count);
      }).start();
      return;
    }
    dessert = index === 3 ? job : undefined;
    // A freshly opened idle room still needs its first set of machine parts.
    if (running === !!loop && activeId === job?.craftId && (!split || layers.length > 0)) {
      if (order) advance();
      return;
    }
    if (index === 4) kitchenOpen=!!job && kitchenGroup(getRecipe(job.recipeId)!.product.itemId) !== "炖煮";
    activeId = job?.craftId;
    previous = -1;
    lastTick = -1;
    loop?.stop();
    loop = undefined;
    if (tray) { tray.removeFromParent(); tray.destroy(); tray = undefined; }
    motion.active = running || split;
    if (!running) {
      if (split) paintMachine(count);
      return;
    }
    frame = 0;
    advance();
    loop = tween(motion).bindNodeState(true)
      .repeatForever(tween<Node>().delay(1 / fps).call(advance)).start();
  }
  return sync;
}

// Only the recipe strip scrolls. Keep the cost, ingredients and action within
// the shared parchment (source y 1046..1292), independent of the room artwork.
// The card and its ingredients share one outline. Compute the shoulders
// in viewport space so the notch follows the card during a drag or inertia.
function drawRecipePanel(g: Graphics, center: number) {
  const edge = 134;
  const l = Math.max(-edge, center - 30), r = Math.min(edge, center + 30);
  const visible = r - l > 2;
  const left = visible ? Math.min(10, (l + edge) / 2) : 10;
  const right = visible ? Math.min(10, (edge - r) / 2) : 10;
  g.clear();
  g.fillColor = new Color(255, 238, 195);
  g.strokeColor = new Color(200, 111, 26);
  g.lineWidth = 2;
  g.moveTo(-edge, -36);
  if (left > 0) {
    g.lineTo(-edge, -left);
    g.quadraticCurveTo(-edge, 0, -edge + left, 0);
  }
  if (visible) {
    const radius = Math.min(11, (r - l) / 2);
    if (left > 0) {
      if (l - left > -edge + left) g.lineTo(l - left, 0);
      g.quadraticCurveTo(l, 0, l, left);
    }
    g.lineTo(l, 47 - radius);
    g.quadraticCurveTo(l, 47, l + radius, 47);
    if (r - radius > l + radius) g.lineTo(r - radius, 47);
    g.quadraticCurveTo(r, 47, r, 47 - radius);
    if (right > 0) {
      g.lineTo(r, right);
      g.quadraticCurveTo(r, 0, r + right, 0);
    }
  }
  if (right > 0) {
    if (!visible || r + right < edge - right) g.lineTo(edge - right, 0);
    g.quadraticCurveTo(edge, 0, edge, -right);
  }
  g.lineTo(edge, -36);
  g.quadraticCurveTo(edge, -47, edge - 11, -47);
  g.lineTo(-edge + 11, -47);
  g.quadraticCurveTo(-edge, -47, -edge, -36);
  g.close();
  g.fill();
  g.stroke();
}

function workshopPopup(ui: any, room: Node, title: string, height: number, framed=false) {
  const shade = place(room, "WorkshopPopup", 0, 0, 336, 602);
  fillRoundRect(shade, 336, 602, 20, new Color(45, 25, 10, 105));
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    shade.removeFromParent();
    shade.destroy();
  }
  tapWorkshop(shade, close);
  const panel = place(shade, "Sheet", 0, 0, 284, height);
  if(framed)ui.applyUiIcon("inventorySellDialogBg",place(panel,"UpgradePaper",0,0,284,height));
  else {
    fillRoundRect(panel, 284, height, 16, new Color(255, 243, 207));
    strokeRoundRect(panel, 284, height, 16, new Color(139, 73, 22), 2);
  }
  tapWorkshop(panel, () => {});
  const y = height / 2 - 26;
  caption(ui, panel, title, 0, y, 180, framed?19:16);
  const dismiss = place(panel,"Dismiss",113,y,40,40);
  const x = place(dismiss,"PopupCross",0,0,22,22);
  ui.applyUiIcon("roomCloseCross", x);
  bindCatalogPressFeedback(dismiss,x);
  tapWorkshop(dismiss,close);
  return { panel, close };
}

function workshopRecipes(ui: any, room: Node, shop: Workshop, initial: RecipeDef,
  select: (recipe: RecipeDef) => void) {
  const list = shop.recipes;
  const restored: WorkshopLocation | undefined = ui.workshopLocation;
  const saved = restored?.index === shop.index && restored.recipeId === initial.id ? restored : undefined;
  const location: WorkshopLocation = ui.workshopLocation = {
    index: shop.index, recipeId: initial.id, offset: 0,
  };
  const width = 270, pitch = width / 4;
  const total = Math.max(width, list.length * pitch);
  const panel = place(room, "RecipePanel", 0, -217, width, 98).addComponent(Graphics);
  const viewport = place(room, "RecipeStrip", 0, -191, width, 50);
  const offset = Math.min(total - width, Math.max(0, saved?.offset ?? ((list.indexOf(initial)+1)*pitch-width)));
  const content = place(viewport, "RecipeCards", (total - width) / 2 - offset, 0, total, 50);
  let selected = initial;
  const xAt = (index: number) => (index + .5) * pitch - total / 2;
  const redraw = () => {
    location.offset = Math.max(0, Math.min(total - width, (total - width) / 2 - content.position.x));
    location.recipeId = selected.id;
    drawRecipePanel(panel, content.position.x + xAt(list.indexOf(selected)));
  };
  let scroll: ScrollView | undefined;
  if (total > width) {
    viewport.addComponent(Mask);
    scroll = viewport.addComponent(ScrollView);
    scroll.horizontal = true;
    scroll.vertical = false;
    scroll.elastic = false;
    scroll.cancelInnerEvents = true;
    scroll.content = content;
    viewport.on(ScrollView.EventType.SCROLLING, redraw);
    viewport.on(ScrollView.EventType.SCROLL_ENDED, redraw);
  }
  const cards = list.map((recipe, i) => {
    const cell = place(content, "CraftRecipe_" + recipe.id, xAt(i), 0, pitch, 48);
    const face = place(cell, "Card", 0, 0, 60, 42);
    const icon: Node = ui.createItemIcon(recipe.product.itemId, 33, true);
    cell.addChild(icon);
    const quantity = place(cell, "Yield", 18, -13, 22, 13);
    fillRoundRect(quantity, 22, 13, 5, new Color(251,211,127));
    caption(ui, quantity, "×" + recipe.product.count, 0, 0, 21, 10, quantityColor());
    const fade = icon.getComponent(UIOpacity) || icon.addComponent(UIOpacity);
    const level = caption(ui, cell, "Lv." + recipe.requiredLevel, 0, -11, 44, 11);
    const mark = place(cell, "Selected", 22, 14, 15, 15);
    fillRoundRect(mark, 15, 15, 7.5, new Color(229, 110, 16));
    const tick = mark.getComponent(Graphics)!;
    tick.strokeColor = new Color(255, 252, 229);
    tick.lineWidth = 2;
    tick.moveTo(-4, 0); tick.lineTo(-1, -3); tick.lineTo(4, 3); tick.stroke();
    tapWorkshop(cell, () => {
      if (GameManager.getInstance().playerLevel < recipe.requiredLevel) {
        ui.toast(ui.itemName(recipe.product.itemId) + "  Lv." + recipe.requiredLevel + " 解锁");
        return;
      }
      const slot = list.indexOf(recipe);
      const cx = content.position.x + xAt(slot);
      if (scroll && Math.abs(cx) > (width - pitch) / 2) {
        const target = Math.max(0, Math.min(total - width, slot * pitch - (cx > 0 ? width - pitch : 0)));
        scroll.scrollToOffset(new Vec2(target, 0), .16);
      }
      select(recipe);
    });
    return (selected: RecipeDef, playerLevel: number) => {
      const locked = recipe.requiredLevel > playerLevel;
      const active = selected === recipe;
      quantity.active = !locked;
      face.active = !active;
      mark.active = active;
      level.node.active = locked;
      icon.setPosition(locked ? 0 : -2, locked ? 5 : 2);
      fade.opacity = locked ? 90 : 255;
      fillRoundRect(face, 60, 42, 10, new Color(255, 239, 207));
      strokeRoundRect(face, 60, 42, 10, new Color(205, 144, 71), 1.3);
    };
  });
  let previous: RecipeDef | undefined;
  let level = -1;
  return (choice: RecipeDef, next: number) => {
    selected = choice;
    if (previous === selected && level === next) return;
    previous = selected;
    level = next;
    cards.forEach(update => update(selected, next));
    redraw();
  };
}

function workshopSupplyHint(ui: any, itemId: string, required: number) {
  const producer = WORKSHOPS.find(s => s.recipes.some(r => r.product.itemId === itemId));
  const sourceRecipe = producer?.recipes.find(r => r.product.itemId === itemId);
  const buildings: Record<string, string> = {
    milk: "牛棚", egg: "鸡舍", honey: "蜂箱", water: "水井", flower: "花圃",
  };
  const destination = buildings[itemId] ? "pasture" : "farm";
  const source = producer ? producer.name : buildings[itemId] ? "牧场 " + buildings[itemId] : "农场种植";
  const have = InventorySystem.getInstance().getItemCount(itemId);
  const need = Math.max(0, required - have);
  const gm = GameManager.getInstance();
  const locked = producer && !CraftSystem.getInstance().ownsWorkshop(producer.index);
  const limit = sourceRecipe && sourceRecipe.requiredLevel > gm.playerLevel
    ? "Lv." + sourceRecipe.requiredLevel + " 解锁" : locked ? "需先购买工坊蓝图" :
      !producer && destination === "pasture" && !gm.pastureUnlocked ? "牧场尚未解锁" : "";
  const detail = {
    summary: [
      { text: "库存 " + have, color: new Color(16, 105, 106) },
      { text: "所需 " + required, color: new Color(150, 80, 12) },
      { text: need ? "还缺 " + need : "已备齐", color: need ? new Color(193, 47, 29) : new Color(51, 119, 43) },
    ],
    detail: "来源：" + source + (limit ? "\n" + limit : ""),
  };
  const close = { text: "返回", skin: "neutral", cb: () => {} };
  ui.showDialog(ui.itemName(itemId), detail, limit || ui.workshopPage === "guide" ? [close] : [
    close, { text: producer ? "查看配方" : destination === "pasture" ? "前往牧场" : "前往农场",
      skin: "confirm", cb: () => {
        if (producer && sourceRecipe) {
          goWorkshop(ui, producer.index, sourceRecipe.id);
        } else {
          ui.closePanelWithAnimation(ui.panels.craft);
          if (ui.activeWorld !== destination) ui.switchWorld(destination);
        }
      } },
  ]);
}

// Tabletop contact points on the 752 x 1359 illustrations, measured between the
// back edge and the front bevel. Keep the hit target independent of the art.
function floatProduct(icon: Node, x: number, base: number, high: boolean, land = false) {
  const low = new Vec3(x, base + 2, 0);
  const top = new Vec3(x, base + 7, 0);
  const rest = high ? top : low;
  const sequence = tween(icon).bindNodeState(true);
  icon.setPosition(x, rest.y);
  if (land) {
    icon.setPosition(x - 12, base + 14);
    sequence.to(.18, { position: new Vec3(x, base, 0) }, { easing: "sineIn" })
      .to(.12, { position: rest }, { easing: "sineOut" });
  }
  return sequence.repeatForever(
    tween<Node>().to(.8, { position: high ? low : top }, { easing: "sineInOut" })
      .to(.8, { position: high ? top : low }, { easing: "sineInOut" }),
  ).start();
}

const tableCenters = [[610,791],[636,777],[614,778],[609,777],[610,791],[610,791],[609,791]];
// Visible bottom as a percentage of the full item PNG. All remaining
// jars, glasses and upright products share the standard 8% bottom margin.
const productBases: Record<string, number> = {
  winterRoastPlatter: 79,
  butter: 81, autumnVegSoup: 81, cabbageRoll: 81,
  kaleSalad: 83,
  cornFlakes: 84, gingerVegStew: 84, garlicWinterRoll: 84,
  croissant: 85, applePie: 85, pasta: 85, greenEnergyBowl: 85, roastedBrusselsSprouts: 85,
  eggTart: 86, beetrootSalad: 86, turnipSoup: 86,
  cheese: 87, pie: 87, friedEgg: 87, leekSoup: 87,
  donut: 88, eggSandwich: 88, broccoliCheeseSoup: 88, gingerTea: 88,
  butterToast: 89, cookie: 89, carrotPuree: 89,
  cereal: 90, bread: 90, baguette: 90,
  honeyToast: 91, jamToast: 91, garlicBread: 91,
};

function setTableProduct(ui: any, output: Node, shop: Workshop, itemId: string, count: number, nextItem?: string, land = false) {
  const rear = count > 1 ? itemId : nextItem;
  const drink = shop.index === 6 || itemId === "ketchup";
  const plate = shop.index === 1 || shop.index === 2 || shop.index === 3 ||
    itemId === "friedEgg" || itemId === "eggSandwich";
  const size = rear ? 36 : plate ? 44 : drink ? 40 : 45;
  const radius = rear ? 26 : drink ? 18 : plate ? 23 : 22;
  const surface = place(output, "TableContact", 0, 0, 60, 16).addComponent(Graphics);
  function oval(x: number, y: number, rx: number, ry: number, color: Color) {
    surface.fillColor = color;
    surface.ellipse(x, y, rx, ry);
    surface.fill();
  }
  // Rear rim and cast shadow are behind the product. Keep the foot inside
  // the front rim, which occludes the lowest pixel of the illustrated item.
  const dark = new Color(95, 45, 16);
  const light = plate ? new Color(255, 251, 222) : new Color(255, 218, 134);
  oval(2, -2, radius + 3, 5.5, new Color(101, 43, 6, 70));
  oval(0, -1, radius, 5.8, dark);
  oval(0, 0, radius - 1.2, 5, plate ? new Color(230, 180, 117) : new Color(181, 93, 28));
  oval(0, 1, radius - 1, 4.6, light);
  oval(0, 1, radius - 3.5, 3.5, plate ? new Color(237, 204, 159) : new Color(205, 130, 53));
  oval(0, 0, radius - 5, 3, new Color(91, 34, 5, 135));
  function stand(id: string, x: number, foot: number) {
    const icon = ui.createItemIcon(id, size, false);
    output.addChild(icon);
    const loop = floatProduct(icon, x, size * ((productBases[id] || 92) / 100 - .5) + foot, x < 0, land);
    return { icon, loop };
  }
  if (rear) stand(rear, -9, 0);
  const first = stand(itemId, rear ? 9 : 0, -2);
  const lip = place(output, "ServingRim", 0, 0, 58, 12).addComponent(Graphics);
  lip.moveTo(-radius + 1, 1);
  lip.quadraticCurveTo(0, -5, radius - 1, 1);
  lip.quadraticCurveTo(0, -10, -radius + 1, 1);
  lip.close();
  lip.fillColor = light;
  lip.fill();

  const ticket = place(output, "ReadyTag", 0, -17, 76, 19);
  fillRoundRect(ticket, 76, 19, 8, new Color(255, 243, 194));
  strokeRoundRect(ticket, 76, 19, 8, new Color(133, 68, 18), 1.5);
  const seal = place(ticket, "Done", -29, 0, 13, 13);
  fillRoundRect(seal, 13, 13, 6.5, new Color(83, 148, 49));
  const check = seal.getComponent(Graphics)!;
  check.strokeColor = new Color(255, 255, 235);
  check.lineWidth = 1.8;
  check.moveTo(-3.5, 0); check.lineTo(-1, -2.5); check.lineTo(3.5, 2.5); check.stroke();
  const label = caption(ui, ticket, ui.itemName(itemId) + " ×" + count, 7, 0, 56, 11, quantityColor());
  return { first, label, size, radius };
}

function joinTablePair(ui: any, output: Node, table: ReturnType<typeof setTableProduct>,
                       firstId: string, secondId: string) {
  const first = table.first.icon;
  table.first.loop.stop();
  const second = ui.createItemIcon(secondId, 36, false);
  output.addChild(second);
  second.setSiblingIndex(2);
  const foot = (id: string) => 36 * ((productBases[id] || 92) / 100 - .5);
  const a = foot(firstId), b = foot(secondId) - 2;
  const ratio = 36 / table.size;
  for (const layer of [output.children[0], output.getChildByName("ServingRim")!]) {
    tween(layer).bindNodeState(true).to(.28, { scale: new Vec3(26 / table.radius, 1, 1) }).start();
  }
  tween(first).bindNodeState(true)
    .to(.36, { position: new Vec3(-9, a + 7, 0), scale: new Vec3(ratio, ratio, 1) }, { easing: "sineInOut" })
    .call(() => floatProduct(first, -9, a, true)).start();
  second.setPosition(48, b + 9);
  second.setScale(.55, .55, 1);
  tween(second).bindNodeState(true)
    .to(.16, { position: new Vec3(26, b + 16, 0), scale: new Vec3(.93,.93,1) }, { easing: "sineOut" })
    .to(.20, { position: new Vec3(9, b + 2, 0), scale: new Vec3(1,1,1) }, { easing: "sineInOut" })
    .call(() => floatProduct(second, 9, b, false)).start();
}

// The third waiting slot becomes available at workshop level three.
function workshopQueue(ui: any, active: Node, inspect: (index: number) => void) {
  const line = place(active, "ProductionText", -26, 7, 132, 17);
  const glyphs: Label[] = [];
  const green = new Color(14, 103, 89), brown = new Color(91, 50, 26);
  let wave: Tween<Node> | undefined;
  let cycle = 0;
  function ripple(phase: number) {
    cycle = phase;
    glyphs.forEach(({node}, i) => {
      if (node.active) node.setPosition(node.position.x, productionWave(phase, i));
    });
  }
  const arrow = place(active, "QueueArrow", 61, 7, 10, 13);
  const ink = arrow.addComponent(Graphics);
  ink.strokeColor = new Color(135, 76, 27);
  ink.lineWidth = 2;
  ink.moveTo(-2, 3.5);
  ink.lineTo(1.5, 0);
  ink.lineTo(-2, -3.5);
  ink.stroke();
  const arrowAlpha = arrow.addComponent(UIOpacity);
  const tokens = [0, 1, 2].map(i => {
    const node = place(active, "QueueToken" + (i + 1), 61, 7, 22, 21);
    const badge = place(node, "QueueBadge", 0, 0, 18, 18);
    if (i === 2) setTextButtonVisual(ui, badge, "amber", "3", 20, 20, 12);
    else ui.applyUiIcon(i ? "workshopQueue2" : "workshopQueue1", badge);
    tapWorkshop(node, () => inspect(i));
    return { node, alpha: node.addComponent(UIOpacity) };
  });

  // Each unit of the timeline reveals one more ticket. Reversing or extending
  // it mid-animation continues from the actual displayed position.
  let stage = 0;
  let target = 0;
  let animation: Tween<Node> | undefined;
  function paint(value: number) {
    stage = value;
    const pose = queuePose(value);
    line.setPosition(pose.text, 7);
    arrow.active = value > 0;
    arrowAlpha.opacity = Math.round(255 * pose.arrowAlpha);
    arrow.setPosition(pose.arrow, 7);
    tokens.forEach(({node, alpha}, i) => {
      node.setPosition(pose.x[i], 7);
      alpha.opacity = Math.round(255 * pose.opacity[i]);
      node.active = alpha.opacity > 0;
    });
  }
  paint(0);
  function sync(count: number, running: boolean) {
    if (running && !wave) {
      wave = tween(line).bindNodeState(true).repeatForever(
        tween<Node>().update(1.6, (_, ratio) => ripple(ratio))
      ).start();
    } else if (!running && wave) {
      wave.stop();
      wave = undefined;
    }
    const next = Math.min(count, tokens.length);
    if (target === next && running) return;
    animation?.stop();
    target = next;
    if (!running || next === stage) return paint(next);
    const from = stage;
    const duration = Math.abs(next - from) * (next > from ? .36 : .2);
    animation = tween(active).bindNodeState(true)
      .update(duration, (_, ratio) => paint(from + (next - from) * ratio))
      .call(() => paint(next)).start();
  }
  let lastActivity = "", lastTime = -1;
  function describe(activity: string, remaining: number) {
    if (activity === lastActivity && remaining === lastTime) return;
    lastActivity = activity;
    lastTime = remaining;
    const layout = productionGlyphs(activity, remaining);
    layout.forEach(({char, time, x}, i) => {
      const label = glyphs[i] ?? (glyphs[i] = caption(ui, line, char, x, 0, 16));
      label.node.name = "ProductionGlyph" + i;
      label.node.active = true;
      label.color = time ? green : brown;
      setLine(label, char);
      label.node.setPosition(x, productionWave(cycle, i));
    });
    for (let i = layout.length; i < glyphs.length; i++) glyphs[i].node.active = false;
  }
  return { sync, describe };
}

function drawWorkshopRoom(ui: any, body: Node, shop: Workshop) {
  const panel = ui.panels.craft;
  const back = () => {
    const previous = ui.workshopTrail?.[ui.workshopTrail.length - 1];
    if (previous) goWorkshop(ui, previous.index, previous.recipeId, previous);
    else ui.closePanelWithAnimation(panel);
  };
  const dismiss = () => {
    ui.workshopTrail = [];
    ui.workshopLocation = undefined;
    ui.closePanelWithAnimation(panel);
  };
  const mask = place(body, "WorkshopMask", 0, 0, 0, 0);
  const paint = mask.addComponent(Graphics);
  const layout = () => {
    // Undo the bottom-aligned recipe panel transform only for the room.
    const { width, height } = view.getVisibleSize();
    const { x, y } = panel.scale;
    body.setScale(1 / x, 1 / y, 1);
    body.setPosition(-panel.position.x / x, -panel.position.y / y);
    mask.getComponent(UITransform)!.setContentSize(width, height);
    paint.clear();
    paint.fillColor = new Color(42, 35, 25, 145);
    paint.rect(-width / 2, -height / 2, width, height);
    paint.fill();
  };
  body.on("workshop-layout", layout);
  layout();
  tapWorkshop(mask, dismiss);
  const room = place(body, "WorkshopRoom", FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y,
    FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  tapWorkshop(room, () => {});
  body.on("workshop-enter", () => playRoomEntrance(room, mask));
  ui.applyUiIcon("workshopRoom" + shop.index, room);
  const animate = bindWorkshopAnimation(ui, room, shop.index);
  const plaque=createFarmBuildingRoomTitle(ui, "WorkshopTitle", shop.name,
    CraftSystem.getInstance().workshopLevel(shop.index));
  room.addChild(plaque);
  const close = place(room, "WorkshopBack", FARM_BUILDING_DIALOG_CLOSE.x, FARM_BUILDING_DIALOG_CLOSE.y,
    FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE);
  attachSceneCloseArt(close, ui);
  tapWorkshop(close, dismiss);
  if (ui.workshopPage !== "guide" && ui.workshopTrail?.length) {
    workshopButton(ui, room, "PreviousRecipe", "返回配方", -92, 181, back, 80, 30);
  }
  const craft = CraftSystem.getInstance();
  const inv = InventorySystem.getInstance();
  const gm = GameManager.getInstance();
  let recipe = shop.recipes.find(r => r.id === ui.selectedCraftRecipeId && r.requiredLevel <= gm.playerLevel) || shop.recipes[0];
  ui.selectedCraftRecipeId = recipe.id;
  const ingredients = () => ui.toast(recipe.materials.map(m =>
    ui.itemName(m.itemId) + " " + inv.getItemCount(m.itemId) + "/" + m.count).join("  "));
  const start = () => startCraft(ui, recipe.id);
  const batchProduct = (job: Job) => {
    const product = getRecipe(job.recipeId)!.product;
    return job.bonus ? { ...product, count: product.count + 1 } : product;
  };
  if (ui.workshopPage !== "guide") {
    const flower = plaque.getChildByName("FacilityFlower")!;
    const upgradeIssue=(quote:ReturnType<CraftSystem["upgradeQuote"]>)=>{
      if(!quote)return "已满级";
      if(gm.playerLevel<quote.required)return "农场达到 Lv."+quote.required+" 后可升级";
      if(gm.gold<quote.gold)return "还差 "+(quote.gold-gm.gold)+" 金币";
      const missing=quote.count-inv.getItemCount(quote.itemId);
      return missing>0 ? "还缺"+ui.itemName(quote.itemId)+" ×"+missing : "";
    };
    bindUpgradeHint(plaque,()=>!upgradeIssue(craft.upgradeQuote(shop.index)));
    tapWorkshop(flower,()=>{
      if (room.getChildByName("WorkshopPopup")) return;
      const quote = craft.upgradeQuote(shop.index);
      if (!quote) return ui.toast("已满级，耗时减少 12%，每批有 10% 概率多产 1 件");
      const menu=workshopPopup(ui,room,shop.name+"升级",390,true);
      const {panel}=menu;
      const {level,gold,count,itemId,required}=quote;
      const green=quantityColor(), red=new Color(172,56,32), amber=new Color(166,72,8);
      const muted=new Color(129,83,47);
      const band=(name:string,y:number,h:number,color:Color)=>{
        fillRoundRect(place(panel,name,0,y,244,h),244,h,10,color);
      };
      band("UpgradePreview",101,80,new Color(255,247,213));
      ui.applyUiIcon("workshop"+shop.index,place(panel,"Building",-80,102,69,69));
      caption(ui,panel,"Lv."+level,-3,115,54,18);
      ui.applyUiIcon("upgradeArrow",place(panel,"UpgradeArrow",34,115,24,18));
      caption(ui,panel,"Lv."+(level+1),77,115,61,22,green);
      for(let i=0;i<5;i++){
        const key=i<level?"upgradeStarEarned":i===level?"upgradeStarNext":"upgradeStarEmpty";
        ui.applyUiIcon(key,place(panel,"UpgradeStar"+i,-9+i*23,86,21,21));
      }
      band("Benefit",38,34,new Color(219,236,178));
      caption(ui,panel,quote.benefit,0,38,234,16,green);
      caption(ui,panel,"已排队的生产任务保持原有效果",0,7,244,12,muted);
      band("Requirements",-65,108,new Color(255,245,214));
      const row=(y:number,name:string,owned:number,need:number,icon:Node,price=false)=>{
        icon.setPosition(-99,y);
        panel.addChild(icon);
        caption(ui,panel,name,-39,y,82,14).horizontalAlign=Label.HorizontalAlign.LEFT;
        caption(ui,panel,owned+" / "+need,57,y,100,15,owned<need?red:price?amber:green)
          .horizontalAlign=Label.HorizontalAlign.RIGHT;
      };
      const badge=(key:string)=>{
        const n=new Node(key);
        n.addComponent(UITransform).setContentSize(25,25);
        ui.applyUiIcon(key,n);
        return n;
      };
      row(-30,"农场等级",gm.playerLevel,required,badge("field"));
      row(-65,"金币",gm.gold,gold,badge("gold"),true);
      row(-100,ui.itemName(itemId),inv.getItemCount(itemId),count,ui.createItemIcon(itemId,29,true));
      for(const y of [-47,-82])fillRoundRect(place(panel,"Rule",0,y,213,1),213,1,0,new Color(227,194,140));
      const action=(name:string,x:number,text:string,skin:"neutral"|"confirm"|"amber",onTap:()=>void)=>{
        const hit=place(panel,name,x,-151,111,42);
        const visual=new Node(name+"Face");
        hit.addChild(visual);
        setTextButtonVisual(ui,visual,skin,text,111,42,16);
        bindCatalogPressFeedback(hit,visual);
        tapWorkshop(hit,onTap);
      };
      action("CancelUpgrade",-60,"取消","neutral",menu.close);
      const issue=upgradeIssue(quote);
      action("ConfirmUpgrade",60,issue?"查看缺口":"确认升级",issue?"amber":"confirm",()=>{
        if (!menu.panel.parent?.parent || !room.isValid) return;
        const reason=upgradeIssue(craft.upgradeQuote(shop.index));
        if(reason)return ui.toast(reason);
        // A shortage query must never spend stock if an inventory event arrived meanwhile.
        if(issue){
          menu.close();
          return ui.toast("条件已满足，请重新打开确认升级");
        }
        if (!craft.upgradeWorkshop(shop.index, level)) return ui.toast("升级条件已变化，请重新查看");
        menu.close();
        plaque.emit("facility-level",level+1);
        refresh();
        ui.toast(shop.name + "已升至 Lv." + (level + 1));
      });
    });
  }
  tapWorkshop(place(room, "IngredientBin", -112, -26, 82, 148), ingredients);
  tapWorkshop(place(room, "Machine", 0, -6, 120, 205), start);
  const [tableX, tableY] = tableCenters[shop.index];
  const shelf = place(room, "OutputShelf", interiorSourceXToDialog(tableX),
    interiorSourceYToDialog(tableY) + 5, 78, 76);
  const output = place(shelf, "Output", 0, -5, 58, 16);
  const receive = (id?: number) => {
    const ready = craft.jobs(shop.index).some(j => j.progress >= 100 && (id === undefined || j.craftId === id));
    if (!ready) return ui.toast("加工完成后可在这里领取");
    const slot = id === undefined ? 0 : craft.jobs(shop.index)
      .filter(j => j.progress >= 100).findIndex(j => j.craftId === id);
    const product = output.children[1];
    const other = output.children[2];
    claimWorkshop(ui, shop.index, slot === 1 && other && other.name !== "ServingRim" ? other : product || shelf, id);
    if (room.isValid) refresh();
  };
  let updateShelf: (() => void) | undefined;
  function inspectShelf() {
    const ready = craft.jobs(shop.index).filter(j => j.progress >= 100);
    if (ready.length < 2) return receive();
    const menu = workshopPopup(ui, room, "成品领取", 306);
    const shown = new Set<number>();
    updateShelf = () => {
      if (!menu.panel.parent?.parent) { updateShelf = undefined; return; }
      const jobs = craft.jobs(shop.index).filter(j => j.progress >= 100);
      for (const job of jobs) {
        if (shown.has(job.craftId)) continue;
        const { itemId, count } = batchProduct(job);
        const y = 75 - 50 * shown.size;
        shown.add(job.craftId);
        const icon = ui.createItemIcon(itemId, 36, true);
        menu.panel.addChild(icon);
        icon.setPosition(-106, y);
        caption(ui, menu.panel, ui.itemName(itemId) + " ×" + count, -13, y, 137, 13, quantityColor());
        workshopButton(ui, menu.panel, "Collect" + job.craftId, "领取", 92, y,
          () => { menu.close(); receive(job.craftId); }, 68, 33);
      }
    };
    updateShelf();
    workshopButton(ui, menu.panel, "CollectAll", "全部领取", 0, -125,
      () => { menu.close(); receive(); }, 112, 34);
  }
  tapWorkshop(shelf, inspectShelf);
  const updateCards = workshopRecipes(ui, room, shop, recipe, next => {
    recipe = next;
    ui.selectedCraftRecipeId = next.id;
    refresh();
  });

  // Material positions are relative to the centre of the ingredient area.
  const supplies = place(room, "Ingredients", -73, -240, 118, 44);
  const divider = place(room, "RecipeDividerLine", -12, -240, 1.4, 32);
  fillRoundRect(divider, 1.4, 32, .7, new Color(220, 159, 79));
  const costs = place(room, "RecipeCosts", 20, -240, 60, 42);
  function costRow(key: string, y: number) {
    const row = place(costs, key, 0, y, 60, 20);
    const icon = place(row, "Icon", -17, 0, 17, 17);
    ui.applyUiIcon(key, icon);
    return caption(ui, row, "", 9, 0, 34, 12);
  }
  const time = costRow("wellHudClock", 10);
  const gold = costRow("gold", -10);
  const socket = place(room, "ActionSocket", 89, -240, 84, 38);
  fillRoundRect(socket, 84, 38, 13, new Color(175, 89, 21));
  fillRoundRect(place(socket, "Recess", 0, -1, 81, 35), 81, 35, 12, new Color(235, 159, 63));

  function addIngredient(itemId: string, x: number) {
    const slot = place(supplies, itemId, x, 0, 38, 44);
    const art = place(slot, "MaterialArt", 0, 6, 26, 26);
    art.addChild(ui.createItemIcon(itemId, 26, true));
    const owned = caption(ui, slot, "", 0, 0, 18, 12);
    owned.node.name = "Owned";
    owned.horizontalAlign = Label.HorizontalAlign.RIGHT;
    const required = caption(ui, slot, "", 0, 0, 20, 11);
    required.node.name = "Required";
    required.horizontalAlign = Label.HorizontalAlign.LEFT;
    required.isBold = false;
    required.color = new Color(104, 59, 30);
    const name = caption(ui, slot, ui.itemName(itemId), 0, 0, 38, 12);
    name.node.name = "MaterialName";
    tapWorkshop(slot, () => {
      const current = recipe.materials.find(m => m.itemId === itemId);
      if (current) {
        workshopSupplyHint(ui, itemId, current.count);
      }
    });
    const opacity = slot.addComponent(UIOpacity);
    let fade: Tween<UIOpacity> | undefined;
    let move: Tween<Node> | undefined;
    let resize: Tween<Node> | undefined;
    const nameOpacity = name.node.addComponent(UIOpacity);
    function stop() {
      fade?.stop();
      move?.stop();
      resize?.stop();
    }
    let leaving = false;
    function leave() {
      if (leaving) return;
      leaving = true;
      stop();
      slot.getComponent(Button)!.interactable = false;
      fade = tween(opacity).to(.12, { opacity: 0 }, { easing: "sineIn" }).call(() => {
        ingredientsById.delete(itemId);
        slot.removeFromParent();
        slot.destroy();
      }).start();
    }
    function enter(delay: number) {
      opacity.opacity = 0;
      fade = tween(opacity).delay(delay).to(.18, { opacity: 255 }, { easing: "sineOut" }).start();
    }
    name.node.setPosition(34, 0);
    owned.fontSize = 16;
    required.fontSize = 13;
    for (const label of [owned, required]) {
      label.lineHeight = 19;
      label.node.getComponent(UITransform)!.setContentSize(22, 22);
    }
    // 0 is the single-material row, 1 the compact icon with counts below.
    let compact = 0;
    function layout(t: number) {
      compact = t;
      nameOpacity.opacity = Math.round(255 * Math.max(0, 1 - 3 * t));
      name.node.active = nameOpacity.opacity > 0;
      const scale = 1 + .23 * (1 - t);
      art.setScale(scale, scale, 1);
      art.setPosition(0, 6 * t);
      // Dip below the icon before closing the horizontal gap.
      const y = 14 * ((1 - t) ** 2 - 1);
      const split = 78 * (1 - t);
      const left = 1 - t * (1 - 12 / 16);
      const right = 1 - t * (1 - 11 / 13);
      owned.node.setScale(left, left, 1);
      required.node.setScale(right, right, 1);
      owned.node.setPosition(split - 11 * left - 1, y);
      required.node.setPosition(split + 11 * right, y);
    }
    function transitionLayout(single: boolean) {
      const from = compact;
      const to = single ? 0 : 1;
      if (from === to) return;
      // Keep the current fraction on interruption so a quick reversal is continuous.
      resize = tween(art).bindNodeState(true).delay(single ? .15 : 0)
        .update(single ? .17 : .22, (_, ratio) => {
          const t = (1 - Math.cos(Math.PI * ratio)) / 2;
          layout(from + (to - from) * t);
        }).call(() => layout(to)).start();
    }
    function reposition(center: number, end: number, single: boolean) {
      stop();
      leaving = false;
      slot.getComponent(Button)!.interactable = true;
      opacity.opacity = 255;
      transitionLayout(single);
      move = tween(slot).bindNodeState(true)
        .to(.15, { position: new Vec3(center, 0, 0) }, { easing: "sineInOut" })
        .to(.17, { position: new Vec3(end, 0, 0) }, { easing: "sineInOut" })
        .start();
    }
    return { slot, owned, required, layout, enter, leave, reposition, get leaving() { return leaving; } };
  }
  const ingredientsById = new Map<string, ReturnType<typeof addIngredient>>();
  const shortage = new Color(195, 50, 25);
  const enough = new Color(46, 115, 53);
  function materialX(index: number, count: number) {
    return (index - (count - 1) / 2) * (count === 2 ? 46 : 39);
  }
  let shown: RecipeDef | undefined;
  const missing = () => recipe.materials.find(m => inv.getItemCount(m.itemId) < m.count);
  tapWorkshop(supplies, () => {
    if (recipe.materials.length === 1) {
      const m = recipe.materials[0];
      workshopSupplyHint(ui, m.itemId, m.count);
    }
  });
  function updateSupplies() {
    setLine(time, craft.durationFor(shop.index, recipe.craftTime) + "秒");
    if (shown !== recipe) {
      setLine(gold, String(recipe.cost));
      const next = new Set(recipe.materials.map(m => m.itemId));
      const shared = [...ingredientsById].filter(([id]) => next.has(id))
        .sort((a, b) => a[1].slot.position.x - b[1].slot.position.x);
      const added = recipe.materials.filter(m => !ingredientsById.has(m.itemId));
      const n = recipe.materials.length;
      const changed = added.length || shown?.materials.length !== n || shared.some(([, entry]) => entry.leaving);
      for (const [id, entry] of ingredientsById) {
        if (!next.has(id)) entry.leave();
      }
      const destination = (i: number) => n === 1 ? -39 : materialX(i, n);
      if (changed) shared.forEach(([, entry], i) => {
        entry.reposition(materialX(i, shared.length), destination(i), n === 1);
      });
      added.forEach((m, i) => {
        const entry = addIngredient(m.itemId, destination(shared.length + i));
        ingredientsById.set(m.itemId, entry);
        entry.layout(n === 1 ? 0 : 1);
        if (shown) entry.enter(shared.length ? .22 : .12);
      });
      shown = recipe;
    }
    for (const m of recipe.materials) {
      const have = inv.getItemCount(m.itemId);
      const { owned, required } = ingredientsById.get(m.itemId)!;
      setLine(owned, String(have));
      setLine(required, "/" + m.count);
      owned.color = have >= m.count ? enough : shortage;
    }
  }

  const queue = place(room, "CraftProgressBg", 0, -133, 268, 38);
  const active = place(queue, "InProduction", 0, 0, 268, 38);
  fillRoundRect(active, 268, 38, 10, new Color(255, 243, 194));
  strokeRoundRect(active, 268, 38, 10, new Color(133, 68, 18), 1.6);
  const motion = place(active, "Processing", -26, -11, 197, 7);
  const orders = () => {
    const jobs = craft.jobs(shop.index);
    const finished = jobs.find(j => j.progress >= 100);
    const pending = jobs.filter(j => j.progress < 100);
    return { jobs, finished, running: pending[0], waiting: pending.slice(1) };
  };
  const speed = () => {
    const { running } = orders();
    if (running) speedDialog(ui, running);
  };
  let updateDetail: (() => void) | undefined;
  const strip = workshopQueue(ui, active, index => {
    const job = orders().waiting[index];
    if (!job) return;
    const { itemId, count } = batchProduct(job);
    const menu = workshopPopup(ui, room, "生产队列", 188);
    const icon = ui.createItemIcon(itemId, 46, true);
    menu.panel.addChild(icon);
    icon.setPosition(-88, -12);
    caption(ui, menu.panel, ui.itemName(itemId) + " ×" + count, 26, 22, 162, 15, quantityColor());
    const start = caption(ui, menu.panel, "", 26, -10, 170, 13);
    const end = caption(ui, menu.panel, "", 26, -38, 170, 13);
    end.color = new Color(14, 103, 89);
    updateDetail = () => {
      if (!menu.panel.parent?.parent) { updateDetail = undefined; return; }
      const pending = orders().jobs.filter(j => j.progress < 100);
      const position = pending.findIndex(j => j.craftId === job.craftId);
      const now = Date.now();
      const current = pending[position];
      const scheduled = current && Number.isFinite(current.startTime);
      const duration = scheduled ? Math.max(0, Math.ceil((current.startTime - now) / 1000)) :
        pending.slice(0, position).reduce((sum, j) => sum + seconds(j), 0);
      const finish = scheduled ? Math.max(0, Math.ceil((current.startTime + current.craftDuration * 1000 - now) / 1000)) :
        current ? duration + seconds(current) : 0;
      setLine(start, position < 0 ? "已完成" : position === 0 ? "正在生产" : "预计 " + duration + " 秒后开始");
      setLine(end, position < 0 ? "可在成品台领取" : "预计 " + finish + " 秒后完成");
    };
    updateDetail();
  });
  tapWorkshop(active, speed);
  workshopButton(ui, queue, "Speed", "加速", 105, 0, speed, 49, 30);
  const action = workshopButton(ui, room, "CraftActionButton", shop.verb, 89, -240, () => {
    const { finished, running, jobs } = orders();
    if (finished) return receive();
    if (running && ui.workshopPage === "guide") return speedDialog(ui, running);
    if (jobs.length >= craft.queueLimit(shop.index)) return ui.toast("队列已满，请等待制作完成");
    const m = missing();
    if (m) return workshopSupplyHint(ui, m.itemId, m.count);
    if (gm.gold < recipe.cost) return ui.toast("还差 " + (recipe.cost - gm.gold) + " 金币");
    start();
  }, 78, 32);
  let lastId = "";
  let producing: number | undefined;
  let table: ReturnType<typeof setTableProduct> | undefined;
  let singleId: number | undefined;
  let lastPercent = -1;
  function refresh() {
    updateCards(recipe, gm.playerLevel);
    updateSupplies();
    const { jobs, finished, running, waiting } = orders();
    const ready = jobs.filter(job => job.progress >= 100);
    const id = ready.map(job => job.craftId).join("/");
    output.active = !!finished;
    if (id !== lastId) {
      const products = ready.map(batchProduct);
      const product = products[0];
      const second = product?.count > 1 ? product.itemId : products[1]?.itemId;
      if (table && finished && singleId === finished.craftId && second) {
        joinTablePair(ui, output, table, product.itemId, second);
      } else if (!table || !finished || !lastId || !id.startsWith(lastId + "/")) {
        for (const child of [...output.children]) { child.removeFromParent(); child.destroy(); }
        table = finished ? setTableProduct(ui, output, shop, product.itemId, product.count, second, producing === finished.craftId) : undefined;
      }
      if (table) {
        const total = products.reduce((sum, p) => sum + p.count, 0);
        const same = products.every(p => p.itemId === product.itemId);
        setLine(table.label, same ? ui.itemName(product.itemId) + " ×" + total : "共 " + total + " 件");
      }
      singleId = second ? undefined : finished?.craftId;
      lastId = id;
    }
    producing = running?.craftId;
    animate(!!running, running, !!finished);
    queue.active = !!running;
    strip.sync(waiting.length, !!running);
    updateDetail?.();
    updateShelf?.();
    const guide = ui.workshopPage === "guide";
    const speeding = !finished && !!running && guide;
    action.parent!.name = speeding ? "CraftFinishButton" : "CraftActionButton";
    action.name = speeding ? "CraftFinishVisual" : "CraftActionVisual";
    if (running) {
      const percent = Math.floor(running.progress);
      if (lastPercent !== percent) {
        lastPercent = percent;
        setImageProgress(motion, 197, 7, percent / 100, "green", "WorkshopFill");
      }
      const item = getRecipe(running.recipeId)!.product;
      const activity = shop.index === 3
        ? ["搅拌", "入炉", "烘烤", "出炉"][Math.floor(dessertFrame(running) / 16)]
        : ui.itemName(item.itemId);
      strip.describe(activity, seconds(running));
    }
    setTextButtonLabel(action, finished ? (ready.length > 1 ? "全部领取" : "领取") : speeding ? "加速" :
      jobs.length >= craft.queueLimit(shop.index) ? "队列已满" :
      missing() ? "获取材料" : gm.gold < recipe.cost ? "金币不足" :
      running ? "加入队列" : shop.verb);
  }
  return refresh;
}

export function renderCraftPanel(ui: any) {
  const shop = WORKSHOPS[ui.workshopIndex || 0];
  workshopBody(ui, (ui.workshopPage === "guide" ? "guide" : "room") + shop.index, body => drawWorkshopRoom(ui, body, shop));
}

export function refreshCraftPanelDynamicSections(ui: any) {
  ui.panels.craft?.getChildByName("Body")?.emit("workshop-tick");
}

export function startCraft(ui: any, recipeId: string) {
  const craft = CraftSystem.getInstance();
  const id = craft.startCraft(recipeId, ui.workshopPage !== "guide");
  if (id < 0) {
    const messages: Record<string, string> = {
      recipe: "配方不存在",
      level: "等级不足",
      materials: "材料不足",
      gold: "金币不足",
      ownership: "请先购买对应工坊",
      capacity: "制作队列已满",
    };
    ui.toast(messages[craft.getLastStartError()] || "无法开始加工");
    return;
  }
  const job = craft.jobs(ui.workshopIndex || 0).find(j => j.craftId === id);
  ui.toast(job && job.startTime > Date.now() ? "已加入制作队列" : "开始" + WORKSHOPS[ui.workshopIndex || 0].verb);
}

function speedDialog(ui: any, process: Job) {
    const recipe = getRecipe(process.recipeId)!;
    if (ui.dialogRoot.getChildByName("CropMaturityDialog") ||
        ui.dialogRoot.getChildByName("DialogOverlay")) return;
    const craft = CraftSystem.getInstance();
    const current = () => craft.getAllActiveCrafts().find(p => p.craftId === process.craftId);
    if (!current()) return;
    if (process.progress >= 100) {
      claimWorkshop(ui, ui.workshopIndex || 0, ui.panels.craft);
      ui.refreshCraftPanelDynamicSections();
      return;
    }
    const ticketOnly = process.recipeId === "R001" && !!GameManager.getInstance().guideStep?.waiting;
    if (ticketOnly && !InventorySystem.getInstance().hasItems("speedTicket", 1)) return;
    showCropMaturityDialog(ui, {
      title: "一键完成",
      ticketOnly,
      progressLabel: ui.recipeName(recipe),
      progress: () => current()?.progress ?? 100,
      isFinished: () => !current() || process.progress >= 100,
      progressTone: "gold",
      prompt: `钻石立即完成，合成加速券减少${GameValues.SPEEDUP_DURATION}秒`,
      diamondAction: "立即完成",
      ticketId: "speedTicket",
      ticketAction: `减${GameValues.SPEEDUP_DURATION}秒`,
      ticketMissingText: "合成加速券不足，可到集市工具区购买",
      useTicket: () => craft.useSpeedTicket(process.craftId),
      complete: () => craft.speedUpCraft(process.craftId),
      finishedText: "该制作已完成",
      successText: "制作完成",
      refresh: () => {
        // Completion already refreshes the queue through craftCompleted.
        if (current()) ui.updateCraftProgressViews();
      },
    });
}
