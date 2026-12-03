import { BlockInputEvents, Button, Color, Graphics, Label, LabelOutline, Mask, Node, ScrollView, Tween, tween, UIOpacity, UITransform, Vec2, Vec3, view } from "cc";
import { Design } from "../../../config/GameConfig";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { getAllRecipes } from "../../../config/RecipeConfig";
import { inventorySlotMatchesCategory, mountTextInventoryCategoryTabs, type InventoryCategory } from "../panels/MainUIPanelCore";
import { getItem } from "../../../config/ItemConfig";
import {
  HOUSE_PROTOTYPE_DECOR, HOUSE_DISPLAY_SLOTS, houseDecorSlotKind, getHouseDecorChoices, normalizeHouseLayout, type HouseDecor, type HouseEditSlot,
} from "../../../config/HouseDecorConfig";
import { LandSystem, WELL_HOIST_TURNS, type WellWaterStored } from "../../../systems/LandSystem";
import { fillRect, fillRoundRect, strokeRoundRect, bindTaskStylePressFeedback } from "../../utils/UIDraw";
import { setTextButtonLabel, setTextButtonVisual, type TextButtonSkin } from "../../utils/UIWidgetFactory";
import { showPastureProductionSpeedUp } from "../farm/MainUICropSpeedUp";
import {
  FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT, FARM_BUILDING_SOURCE_WIDTH, FARM_BUILDING_SOURCE_HEIGHT,
  FARM_BUILDING_DIALOG_CLOSE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE,
  attachSceneCloseArt, createFarmBuildingRoomTitle, interiorSourceXToDialog, interiorSourceYToDialog,
} from "../farm/MainUILandShared";
import { animateItemToInventory } from "../shared/MainUIRewardAnimation";

const ROOMS = {
  warehouse: { title: "牧场仓库", background: "warehouseRoomBg" },
  house: { title: "温馨小屋", background: "houseRoomBg" },
  well: { title: "清泉水井", background: "wellRoomBg" },
} as const;

type UtilityRoomId = keyof typeof ROOMS;
type Room = {
  ui: any;
  hud: Node;
  land: LandSystem;
  slotId: number;
  current(): boolean;
  close(next?: () => void): void;
};

const INK = new Color(99, 54, 27);
const SOFT = new Color(137, 93, 53);
const DOCK_Y = interiorSourceYToDialog(1178);

export function isUtilityRoomBuilding(id?: string): id is UtilityRoomId {
  return !!id && Object.prototype.hasOwnProperty.call(ROOMS, id);
}

function label(ui: any, parent: Node, text: string, size: number, x: number, y: number, width: number, color = INK): Label {
  const node: Node = ui.makeLabel(text, size, color, true, x, y, width, size + 8);
  parent.addChild(node);
  return node.getComponent(Label)!;
}

function updateLabel(label: Label, value: string) {
  if (label.string !== value) label.string = value;
}

function card(parent: Node, name: string, y: number, w: number, h: number) {
  const node = new Node(name);
  node.setPosition(0, y);
  node.addComponent(UITransform).setContentSize(w, h);
  fillRoundRect(node, w, h, 12, new Color(255, 238, 200, 246));
  strokeRoundRect(node, w, h, 12, new Color(137, 77, 36, 226), 1.8);
  parent.addChild(node);
  return node;
}

function action(room: Room, parent: Node, name: string, x: number, y: number, width: number,
  text: string, skin: TextButtonSkin, callback: () => void) {
  const hit = new Node(name);
  hit.setPosition(x, y);
  hit.addComponent(UITransform).setContentSize(width, 36);
  const art = new Node("Art");
  setTextButtonVisual(room.ui, art, skin, text, width, 34, 13);
  hit.addChild(art);
  bindTaskStylePressFeedback(hit, art);
  const button = hit.addComponent(Button);
  hit.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    if (room.current() && button.interactable &&
        !room.ui.dialogRoot.getChildByName("CropMaturityDialog")) callback();
  });
  parent.addChild(hit);
  return { hit, art, button };
}

const utilityWellSlots = new WeakMap<Node, number>();
const utilityWellRewards = new WeakMap<Node, (reward: WellWaterStored) => void>();

export function presentUtilityWellWater(ui: any, reward: WellWaterStored): boolean {
  if (!ownsUtilityWellSlot(ui, reward.slotId)) return false;
  const dialog = ui.dialogRoot.getChildByName("UtilityRoomDialog") as Node;
  const present = utilityWellRewards.get(dialog);
  if (!present) return false;
  present(reward);
  return true;
}

export function ownsUtilityWellSlot(ui: any, slotId: number) {
  const dialog: Node | null = ui.dialogRoot?.getChildByName("UtilityRoomDialog");
  return Number.isInteger(slotId) && !!ui.dialogRoot?.active && !!dialog?.isValid && utilityWellSlots.get(dialog) === slotId;
}

export function openUtilityRoom(ui: any, slotId: number, id: UtilityRoomId, visit: (id: number) => void) {
  const land = LandSystem.getInstance();
  if (land.getBuildingSlot(slotId)?.buildingId !== id) return;
  ui.dialogRoot.removeAllChildren();
  ui.dialogRoot.active = true;
  ui.dialogRoot.setSiblingIndex(ui.node.children.length - 1);

  const blocker = new Node("UtilityRoomMask");
  const screen = view.getVisibleSize();
  blocker.addComponent(UITransform).setContentSize(Design.WIDTH, screen.height);
  fillRect(blocker, Design.WIDTH, screen.height, new Color(42, 35, 25, 145));
  ui.dialogRoot.addChild(blocker);

  const dialog = new Node("UtilityRoomDialog");
  dialog.addComponent(UITransform).setContentSize(FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  dialog.addComponent(Button);
  dialog.on(Node.EventType.TOUCH_END, (event: any) => event?.stopPropagation?.());
  ui.dialogRoot.addChild(dialog);
  if (id === "well") utilityWellSlots.set(dialog, slotId);
  const background = new Node("UtilityRoomBackground");
  background.addComponent(UITransform).setContentSize(FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  ui.applyUiIcon(ROOMS[id].background, background);
  dialog.addChild(background);

  const actors = new Node("UtilityRoomActors");
  dialog.addChild(actors);
  if (id === "well") {
    const rim = new Node("WellForegroundRim");
    rim.addComponent(UITransform).setContentSize(FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
    ui.applyUiIcon("wellRoomForeground", rim);
    dialog.addChild(rim);
  }
  const hud = new Node("UtilityRoomHUD");
  dialog.addChild(hud);
  let closed = false;
  let refresh = () => {};
  const attached = () => dialog.isValid && ui.dialogRoot.active &&
    ui.dialogRoot.getChildByName(dialog.name) === dialog;
  const stop = () => { closed = true; ui.unschedule(tick); };
  const close = (next?: () => void) => {
    if (closed || !attached() || ui.dialogRoot.getChildByName("CropMaturityDialog")) return;
    stop();
    blocker.destroy();
    dialog.destroy();
    ui.dialogRoot.active = false;
    if (id === "well") {
      utilityWellSlots.delete(dialog);
      utilityWellRewards.delete(dialog);
      ui.refreshPastureSlot(slotId);
    }
    next?.();
  };
  const room: Room = {
    ui, hud, land, slotId,
    current: () => !closed && attached() && land.getBuildingSlot(slotId)?.buildingId === id,
    close,
  };
  function tick() {
    if (!attached()) { stop(); return; }
    if (!room.current()) { close(); return; }
    refresh();
  }
  blocker.addComponent(Button);
  blocker.on(Node.EventType.TOUCH_END, () => close());

  if (id === "warehouse") refresh = mountWarehouse(room);
  else if (id === "house") refresh = mountHouse(room, actors);
  else refresh = mountWell(room, actors);

  dialog.addChild(createFarmBuildingRoomTitle(ui, "UtilityRoomTitle", ROOMS[id].title));
  const cross = new Node("UtilityRoomClose");
  cross.addComponent(UITransform).setContentSize(FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE);
  cross.setPosition(FARM_BUILDING_DIALOG_CLOSE.x, FARM_BUILDING_DIALOG_CLOSE.y);
  attachSceneCloseArt(cross);
  cross.addComponent(Button);
  cross.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    close();
  });
  dialog.addChild(cross);
  tick();
  if (!closed) ui.schedule(tick, 0.5);
}

function mountWarehouse(room: Room) {
  const { ui, hud } = room;
  const inventory = InventorySystem.getInstance();
  let category: InventoryCategory = "all";
  let selected = "", amount = 1, takeAll = false, recipeIndex = 0, prepMode = false;
  const recipes = getAllRecipes().filter(recipe => recipe.requiredLevel <= GameManager.getInstance().playerLevel);
  const dock = new Node("WarehouseDock");
  dock.setPosition(0, DOCK_Y);
  hud.addChild(dock);

  const window = new Node("WarehouseStorageWindow");
  const shownY = 15, tuckedY = 3;
  let showing = false;
  window.setPosition(0, tuckedY);
  const opacity = window.addComponent(UIOpacity);
  opacity.opacity = 0;
  window.addComponent(UITransform).setContentSize(294, 306);
  window.addComponent(Button);
  window.on(Node.EventType.TOUCH_END, (event: any) => event?.stopPropagation?.());
  hud.addChild(window);
  const paper = new Node("StoragePaper");
  paper.addComponent(UITransform).setContentSize(294, 306);
  window.addChild(paper);
  const scrollArt = new Node("WarehouseScrollParchment");
  scrollArt.addComponent(UITransform).setContentSize(294, 294 * 1226 / 1183);
  scrollArt.setPosition(0, 0);
  ui.applyUiIcon("warehouseStorageScroll", scrollArt);
  paper.addChild(scrollArt);
  // Keep the scroll view mounted. The shield stays below the ribbon hit area.
  const shield = new Node("WarehouseStorageTransitionShield");
  shield.addComponent(UITransform).setContentSize(294, 306);
  shield.addComponent(BlockInputEvents);
  shield.active = false;
  window.addChild(shield);

  function transitionStorage(visible: boolean) {
    showing = visible;
    Tween.stopAllByTarget(window);
    window.active = true;
    shield.active = true;
    floor.active = visible;
    syncChestHand(false);
    tween(window).bindNodeState(true)
      .to(visible ? 0.18 : 0.15, { position: new Vec3(0, visible ? shownY : tuckedY, 0) }, {
        easing: visible ? "sineOut" : "sineIn",
        onUpdate: () => { opacity.opacity = Math.round(255 * (window.position.y - tuckedY) / (shownY - tuckedY)); },
      })
      .call(() => {
        if (!room.current()) return;
        opacity.opacity = visible ? 255 : 0;
        shield.active = false;
        if (!visible) {
          window.active = false;
          prepMode = false;
          syncChestHand(true);
        }
      })
      .start();
  }

  function open(prep: boolean) {
    if (!room.current() || (showing && prepMode === prep)) return;
    prepMode = prep;
    if (!showing) transitionStorage(true);
    refresh();
  }
  // A physical chest is the storage entry. The separate table remains for recipes.
  const chest = new Node("WarehouseChest");
  chest.setPosition(63 - 168, 301 - 379);
  chest.addComponent(UITransform).setContentSize(76, 68);
  const shadow = new Node("WarehouseChestContactShadow");
  shadow.setPosition(0, -21);
  chest.addChild(shadow);
  fillRoundRect(shadow, 61, 8, 4, new Color(103, 55, 22, 85));
  const chestArt = new Node("WarehouseChestArt");
  chestArt.addComponent(UITransform).setContentSize(68, 52);
  chestArt.setPosition(0, 4);
  ui.applyUiIcon("warehouseStorageChest", chestArt);
  chest.addChild(chestArt);
  bindTaskStylePressFeedback(chest, chestArt);
  chest.addComponent(Button);
  chest.on(Node.EventType.TOUCH_END, (event: any) => { event?.stopPropagation?.(); open(false); });
  hud.addChild(chest);
  const chestHand = new Node("WarehouseChestHand");
  chestHand.addComponent(UITransform).setContentSize(22, 29);
  chestHand.setPosition(0, 44);
  chestHand.active = false;
  ui.applyUiIcon("barnCowSelectionPointer", chestHand);
  chest.addChild(chestHand);
  function syncChestHand(show: boolean) {
    if (chestHand.active === show) return;
    Tween.stopAllByTarget(chestHand);
    chestHand.active = show;
    if (!show) return;
    chestHand.setPosition(0, 44);
    tween(chestHand).bindNodeState(true).repeatForever(tween(chestHand)
      .to(0.48, { position: new Vec3(0, 39, 0) }, { easing: "sineInOut" })
      .to(0.48, { position: new Vec3(0, 44, 0) }, { easing: "sineInOut" })
      .delay(0.28)).start();
  }

  const table = new Node("WarehouseSortingTable");
  table.setPosition(286 - 168, 301 - 325);
  table.addComponent(UITransform).setContentSize(61, 62);
  table.addComponent(Button);
  table.on(Node.EventType.TOUCH_END, (event: any) => { event?.stopPropagation?.(); open(true); });
  hud.addChild(table);
  window.setSiblingIndex(hud.children.length - 1);
  window.active = false;
  const floor = new Node("WarehouseFloorToggle");
  floor.setPosition(0, 301 - 447);
  floor.addComponent(UITransform).setContentSize(210, 22);
  floor.addComponent(Button);
  floor.active = false;
  syncChestHand(true);
  function collapseStorage() {
    if (room.current() && showing) transitionStorage(false);
  }
  floor.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    collapseStorage();
  });
  hud.addChild(floor);

  // The ribbon is painted in the PNG. Only its touch area is a runtime node.
  const ribbon = new Node("WarehouseScrollRibbonHit");
  ribbon.setPosition(126, -139);
  ribbon.addComponent(UITransform).setContentSize(38, 34);
  ribbon.addComponent(Button);
  ribbon.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    if (!ui.dialogRoot.getChildByName("CropMaturityDialog")) collapseStorage();
  });
  window.addChild(ribbon);
  // Match the parchment face (~275 px), not the rolled ends or the inset grid.
  const categoryUI = mountTextInventoryCategoryTabs(ui, paper, 275, 104, key => {
    if (!room.current()) return;
    category = key; selected = ""; amount = 1; takeAll = false;
    refresh(); strip.scroll.scrollToLeft(0); grid.scroll.scrollToTop(0);
  });

  type StockRow = { itemId: string; bag: number; stored: number };
  function bagCountPreview(item: StockRow) {
    const compact = (n: number) => n > 999 ? "999+" : String(n);
    if (item.itemId !== selected) return "包 " + compact(item.bag);
    const deposit = takeAll ? item.bag : amount;
    const withdraw = takeAll ? item.stored : amount;
    const down = deposit > 0 && deposit <= item.bag ? "↓" + compact(item.bag - deposit) : "";
    const up = withdraw > 0 && withdraw <= item.stored ? "↑" + compact(item.bag + withdraw) : "";
    return [down, up].filter(Boolean).join(" · ") || "包 " + compact(item.bag);
  }
  function makeScroller(parent: Node, name: string, width: number, height: number, y: number, horizontal: boolean) {
    const viewport = new Node(name);
    viewport.setPosition(0,y);
    viewport.addComponent(UITransform).setContentSize(width,height);
    viewport.addComponent(Mask);
    parent.addChild(viewport);
    const content = new Node(name + "Content");
    const size = content.addComponent(UITransform);
    size.setAnchorPoint(0, 1);
    size.setContentSize(width,height);
    content.setPosition(-width/2,height/2);
    viewport.addChild(content);
    const scroll = viewport.addComponent(ScrollView);
    scroll.horizontal = horizontal; scroll.vertical = !horizontal;
    scroll.inertia = true; scroll.cancelInnerEvents = true; scroll.content = content;
    const tiles = new Map<string,{node:Node; index:number; count:Label; face:Node; band?:Node; edge?:Node; selected?:boolean}>();
    let w = width, h = height;
    function update(items: StockRow[]) {
      const visible = new Set(items.map(item=>item.itemId));
      for (const [id,tile] of tiles) if (!visible.has(id)) { tile.node.destroy(); tiles.delete(id); }
      const nextW = horizontal ? Math.max(width,items.length * 94) : width;
      const nextH = horizontal ? height : Math.max(height,Math.ceil(items.length/4)*61);
      if (nextW !== w || nextH !== h) { w=nextW;h=nextH;size.setContentSize(w,h); }
      items.forEach((item,i)=>{
        let tile = tiles.get(item.itemId);
        if (!tile) {
          const node = new Node(name+"Item_"+item.itemId);
          node.addComponent(UITransform).setContentSize(horizontal ? 92 : 61, horizontal ? 46 : 56);
          content.addChild(node);
          const face = new Node("Face"); node.addChild(face);
          const band = horizontal ? new Node("FlowerPriceColor") : undefined;
          const edge = horizontal ? new Node("WarehouseCardOutline") : undefined;
          if (band) { band.setPosition(-29.25, 0); node.addChild(band); }
          if (edge) node.addChild(edge);
          const icon: Node = ui.createItemIcon(item.itemId,horizontal ? 24 : 28);
          icon.setPosition(horizontal ? -28 : 0, horizontal ? 0 : 10); node.addChild(icon);
          label(ui,node,getItem(item.itemId)?.name || item.itemId,10,horizontal ? 16 : 0,horizontal ? 9 : -6,horizontal ? 57 : 59);
          const count = label(ui,node,"",10,horizontal ? 16 : 0,horizontal ? -8 : -20,horizontal ? 57 : 59,SOFT);
          node.addComponent(Button);
          node.on(Node.EventType.TOUCH_END,(event:any)=>{
            event?.stopPropagation?.();
            if (!room.current()) return;
            selected=item.itemId; amount=1; takeAll=false; refresh();
          });
          tile = {node,index:-1,count,face,band,edge};tiles.set(item.itemId,tile);
        }
        if (tile.index !== i) {
          tile.index=i;
          tile.node.setPosition(horizontal ? 47+i*94 : 32.5+i%4*65, horizontal ? -24 : -30-Math.floor(i/4)*61);
        }
        const chosen = selected===item.itemId;
        if (tile.selected !== chosen) {
          tile.selected=chosen;
          const fill = horizontal ? (chosen ? new Color(255,241,196) : new Color(255,235,196,250))
            : (chosen ? new Color(255,224,155) : new Color(243,214,174));
          const edge = horizontal ? (chosen ? new Color(220,111,29) : new Color(208,137,66))
            : (chosen ? new Color(164,98,37) : new Color(191,143,90));
          fillRoundRect(tile.face,horizontal ? 91 : 60,horizontal ? 44 : 55,8,fill);
          strokeRoundRect(tile.edge || tile.face,horizontal ? 91 : 60,horizontal ? 44 : 55,8,edge,chosen ? 1.8 : 1.2);
          if (tile.band) {
            const paint = tile.band.getComponent(Graphics) || tile.band.addComponent(Graphics);
            paint.clear();
            paint.fillColor = chosen ? new Color(255,220,139) : new Color(255,224,157);
            paint.roundRect(-16.25, -22, 32.5, 44, 8);
            paint.fill();
            paint.rect(0, -22, 16.25, 44);
            paint.fill();
          }
        }
        updateLabel(tile.count, horizontal ? bagCountPreview(item) : "× " + item.stored);
      });
    }
    return {viewport,scroll,update, preview(item: StockRow) {
      const tile = tiles.get(item.itemId);
      if (horizontal && tile) updateLabel(tile.count, bagCountPreview(item));
    }};
  }
  const grid=makeScroller(paper,"WarehouseStorageGrid",260,188,-15,false);
  const strip=makeScroller(dock,"WarehouseStockStrip",282,48,21,true);
  const empty = label(ui,dock,"",11,0,22,232,SOFT);
  const controlsY = -30;
  function makeQuantityStepper(name: string, x: number, caption: string, delta: number) {
    let held = false;
    let elapsed = 0;
    const adjust = () => { takeAll = false; amount += delta; refreshTransferControls(); };
    const control = action(room, dock, name, x, controlsY, 37, caption, "neutral", () => {
      if (!held) adjust();
    });
    const stop = () => ui.unschedule(repeat);
    function repeat(dt = 0.075) {
      if (!room.current() || !control.hit.isValid || !control.button.interactable) { stop(); return; }
      elapsed += dt;
      if (elapsed < 0.33) return;
      held = true;
      adjust();
    }
    control.hit.on(Node.EventType.TOUCH_START, () => {
      stop();
      held = false;
      elapsed = 0;
      if (room.current() && control.button.interactable) ui.schedule(repeat, 0.075);
    });
    // The action's TOUCH_END handler runs first; a long press must not add a tap.
    control.hit.on(Node.EventType.TOUCH_END, stop);
    control.hit.on(Node.EventType.TOUCH_CANCEL, stop);
    return control;
  }
  const minus = makeQuantityStepper("Less", -118, "−", -1);
  const plus = makeQuantityStepper("More", -78, "+", 1);
  const all = action(room,dock,"All",-35,controlsY,47,"全部","neutral",()=>{takeAll=true;refreshTransferControls();});
  const take = action(room,dock,"TakeStock",31,controlsY,64,"取出","confirm",()=>move(false));
  const store = action(room,dock,"StoreStock",102,controlsY,64,"存入","rose",()=>move(true));
  function move(deposit: boolean) {
    const row=currentRows.find(r=>r.itemId===selected);
    const available=deposit ? row?.bag : row?.stored;
    const count=takeAll ? available || 0 : amount;
    if (!available || count<1 || count>available) return;
    const ok=deposit ? inventory.depositWarehouse(selected,count) : inventory.withdrawWarehouse([{itemId:selected,count}]);
    ui.toast(ok ? (deposit ? "已存入仓库" : "已取回背包") : "库存或背包空间不足");
    if (ok) {amount=1;takeAll=false;}
    refresh();
  }
  const prepTitle=label(ui,paper,"",16,0,105,247);
  const prepLines=Array.from({length:5},(_,i)=>label(ui,paper,"",12,0,74-i*25,242,SOFT));
  const prev=action(room,paper,"RecipePrevious",-94,-83,56,"上个","neutral",()=>{recipeIndex--;refresh();});
  const next=action(room,paper,"RecipeNext",94,-83,56,"下个","neutral",()=>{recipeIndex++;refresh();});
  const prepare=action(room,paper,"PrepareRecipe",0,-83,107,"补齐材料","confirm",()=>{
    const recipe=recipes[recipeIndex];
    if (!recipe) return;
    ui.toast(inventory.withdrawWarehouse(inventory.warehouseRecipeNeeds(recipe.materials)) ? "缺少材料已入包" : "仓库材料不足");
    refresh();
  });
  let currentRows:StockRow[]=[];
  function refreshTransferControls() {
    const item = currentRows.find(row => row.itemId === selected);
    const max = Math.max(item?.stored || 0, item?.bag || 0);
    amount = Math.max(1, Math.min(amount, max));
    minus.button.interactable = !!item && (amount > 1 || takeAll);
    plus.button.interactable = !!item && (amount < max || takeAll);
    all.button.interactable = !!item && !takeAll;
    take.button.interactable = !!item?.stored && (takeAll || amount <= item.stored);
    store.button.interactable = !!item?.bag && (takeAll || amount <= item.bag);
    const suffix = !item ? "" : takeAll ? "全部" : amount > 9999 ? "×9999+" : "×" + amount;
    setTextButtonLabel(take.art, "取出" + (item?.stored ? suffix : ""));
    setTextButtonLabel(store.art, "存入" + (item?.bag ? suffix : ""));
    if (item) strip.preview(item);
  }
  function refresh() {
    const rows=new Map<string,StockRow>();
    for (const row of inventory.getWarehouseStock()) rows.set(row.itemId,{itemId:row.itemId,stored:row.count,bag:0});
    for (const row of inventory.getNonEmptySlots()) {
      if (!inventory.canWarehouseItem(row.itemId)) continue;
      const prior=rows.get(row.itemId) || {itemId:row.itemId,stored:0,bag:0};
      prior.bag+=row.count; rows.set(row.itemId,prior);
    }
    currentRows=Array.from(rows.values()).filter(row=>inventorySlotMatchesCategory(row.itemId,category));
    if (!currentRows.some(row=>row.itemId===selected)) selected="";
    strip.update(currentRows);
    if (showing && !prepMode) grid.update(currentRows.filter(item => item.stored > 0));
    updateLabel(empty,currentRows.length?"":"当前分类没有物品");
    refreshTransferControls();
    if (!showing) return;
    if (categoryUI.root.active === prepMode) categoryUI.root.active = !prepMode;
    if (!prepMode) categoryUI.select(category);
    if(grid.viewport.active===prepMode) grid.viewport.active=!prepMode;
    for (const node of [prev.hit,next.hit,prepare.hit,prepTitle.node,...prepLines.map(l=>l.node)]) {
      if(node.active!==prepMode) node.active=prepMode;
    }
    if (!prepMode) return;
    recipeIndex=Math.max(0,Math.min(recipeIndex,recipes.length-1));
    const recipe=recipes[recipeIndex];
    const needs=recipe ? inventory.warehouseRecipeNeeds(recipe.materials) : [];
    updateLabel(prepTitle,recipe ? recipe.name+"  "+(recipeIndex+1)+"/"+recipes.length : "暂无可用配方");
    prepLines.forEach((line,i)=>updateLabel(line,needs.slice(i*2,i*2+2).map(n=>(getItem(n.itemId)?.name||n.itemId)+" ×"+n.count).join("  ·  ") || (i===0 && recipe && !needs.length?"背包材料已齐":"")));
    prev.button.interactable=recipeIndex>0;
    next.button.interactable=recipeIndex+1<recipes.length;
    prepare.button.interactable=!!needs.length && needs.every(n=>(rows.get(n.itemId)?.stored||0)>=n.count) && inventory.canAddItems(needs);
  }
  return refresh;
}

// Positions and layer edges copied from the approved 336 × 602 mockup.
const HOUSE_PICTURE = { x: 169, y: 206.5, w: 74, h: 59 };
const HOUSE_SHELF = { x: 169, y: 268, w: 90, h: 44 };
const HOUSE_SHELF_SURFACE_Y = 269;
const HOUSE_EDIT_SLOTS: readonly HouseEditSlot[] = ["wall", ...HOUSE_DISPLAY_SLOTS, "tabletop", "rug"];
const HOUSE_DEFAULT_DECOR: Partial<Record<HouseEditSlot, HouseDecor["id"]>> = {
  wall: "sunflowerFrame", tabletop: "flowerCup", rug: "wovenRug",
};
const HOUSE_EDIT_POINTS = {
  wall: { center: [169, 207], hit: [100, 61], dot: [210, 191] },
  displayLeft:  { center: [145, 260], hit: [24, 42], dot: [145, 246] },
  display:      { center: [169, 260], hit: [24, 42], dot: [169, 246] },
  displayRight: { center: [193, 260], hit: [24, 42], dot: [193, 246] },
  tabletop: { center: [234, 302], hit: [70, 38], dot: [257, 302] },
  rug: { center: [168, 398], hit: [196, 39], dot: [253, 398] },
} as const;

function mountHouse(room: Room, actors: Node) {
  const { ui, hud, land, slotId } = room;
  const game = GameManager.getInstance();
  const owned = game.getUnlockedHouseDecor();
  let committed = normalizeHouseLayout(land.getBuildingSlot(slotId)?.houseLayout, owned);
  let editing: HouseEditSlot | undefined;
  let selection: HouseDecor["id"] | undefined;
  const visuals = new Map<HouseEditSlot, Map<HouseDecor["id"], Node>>();
  const mounts = new Map<HouseEditSlot, Node>();

  function icon(parent: Node, name: string, key: string, w: number, h: number): Node {
    const node = new Node(name);
    node.addComponent(UITransform).setContentSize(w, h);
    ui.applyUiIcon(key, node);
    parent.addChild(node);
    return node;
  }
  function at(node: Node, x: number, y: number) {
    node.setPosition(x - FARM_BUILDING_DIALOG_WIDTH / 2, FARM_BUILDING_DIALOG_HEIGHT / 2 - y);
  }
  function artFor(parent: Node, item: HouseDecor, w: number, h: number): Node {
    if ("icon" in item) return icon(parent, item.icon, item.icon, w, h);
    const node = ui.createItemIcon(item.itemIcon, Math.min(w, h), true);
    parent.addChild(node);
    return node;
  }

  function mount(slot: HouseEditSlot, parent: Node, name: string) {
    const node = new Node(name);
    parent.addChild(node);
    mounts.set(slot, node);
    visuals.set(slot, new Map());
    return node;
  }
  const clock = icon(actors, "HouseWallClock", "houseDecorWallClock", 35, 35);
  at(clock, 267, 176);
  function makeClockHand(name: string, key: string, w: number, h: number) {
    const pivot = new Node(name);
    clock.addChild(pivot);
    const art = icon(pivot, "Art", key, w, h);
    art.setPosition(0, h / 2 - 1);
    return pivot;
  }
  const hourHand = makeClockHand("HouseClockHour", "houseDecorClockHour", 3.4, 9);
  const minuteHand = makeClockHand("HouseClockMinute", "houseDecorClockMinute", 2.8, 12);
  icon(clock, "HouseClockHub", "houseDecorClockHub", 4.8, 4.8);
  function syncClock() {
    const now = new Date();
    const minutes = now.getMinutes() + now.getSeconds() / 60;
    const hourAngle = -((now.getHours() % 12) * 30 + minutes * 0.5);
    const minuteAngle = -minutes * 6;
    if (hourHand.angle !== hourAngle) hourHand.angle = hourAngle;
    if (minuteHand.angle !== minuteAngle) minuteHand.angle = minuteAngle;
  }

  const rug = mount("rug", actors, "HouseRugMount");
  at(rug, 163.5, 387.5);
  // Both the table apron/legs and the stool must occlude the rug independently.
  at(icon(actors, "HouseTableFront", "houseDecorTableFront", 181, 41), 167.5, 345.5);
  at(icon(actors, "HouseStoolFront", "houseDecorStoolFront", 76, 60), 166, 363);
  const table = mount("tabletop", actors, "HouseTabletopSocket");
  at(table, 232, 314);
  const wall = mount("wall", actors, "HousePictureMount");
  at(wall, HOUSE_PICTURE.x, HOUSE_PICTURE.y);
  const shelf = new Node("HouseWallShelf");
  actors.addChild(shelf);
  at(shelf, HOUSE_SHELF.x, HOUSE_SHELF.y);
  icon(shelf, "HouseShelfBack", "houseDecorShelf", HOUSE_SHELF.w, HOUSE_SHELF.h);
  for (const [index, slot] of HOUSE_DISPLAY_SLOTS.entries()) {
    const node = mount(slot, shelf, slot === "display" ? "HouseShelfSocket" : `HouseShelfSocket_${slot}`);
    node.setPosition((index - 1) * 24, HOUSE_SHELF.y - HOUSE_SHELF_SURFACE_Y);
  }
  function ensureVisual(slot: HouseEditSlot, id: HouseDecor["id"] | undefined) {
    const cache = visuals.get(slot)!;
    if (!id || cache.has(id)) return;
    const item = HOUSE_PROTOTYPE_DECOR.find(entry => entry.id === id);
    if (!item) return;
    const kind = houseDecorSlotKind(slot);
    const [w, h] = kind === "wall" ? [74, 59] : kind === "rug" ? [199, 63] :
      kind === "tabletop" ? id === "flowerCup" ? [34, 30] : id === "warmLamp" ? [39, 44] : [35, 47] :
      id === "shelfTeapot" ? [23, 19] : id === "shelfCandle" ? [14, 22] : [20, 23];
    const node = artFor(mounts.get(slot)!, item, w, h);
    if (kind === "display" || kind === "tabletop") node.setPosition(0, ("itemIcon" in item ? Math.min(w, h) : h) / 2 - 1);
    cache.set(id, node);
  }
  icon(shelf, "HouseShelfLip", "houseDecorShelfLip", HOUSE_SHELF.w, HOUSE_SHELF.h);

  const hotspots = HOUSE_EDIT_SLOTS.map(slot => {
    const pos = HOUSE_EDIT_POINTS[slot];
    const hit = new Node(`HouseSlot_${slot}`);
    hit.addComponent(UITransform).setContentSize(pos.hit[0], pos.hit[1]);
    at(hit, pos.center[0], pos.center[1]);
    hit.addComponent(Button);
    hud.addChild(hit);
    // A transparent PNG atlas frame; the hit node is deliberately not drawn.
    const small = houseDecorSlotKind(slot) === "display";
    const dot = icon(hit, "HouseEditDot", "houseDecorEditDot", small ? 15 : 22, small ? 15 : 22);
    dot.setPosition(pos.dot[0] - pos.center[0], pos.center[1] - pos.dot[1]);
    // Keep the locator at the same anchor; selection is a lift of the marker,
    // not a box over the preview art or an additional touch target.
    const pinSize = small ? 18 : 25;
    const pin = icon(hit, `HouseActivePin_${slot}`, "houseDecorEditDot", pinSize, pinSize);
    const pinX = pos.dot[0] - pos.center[0];
    const pinY = pos.center[1] - pos.dot[1] + 1;
    pin.setPosition(pinX, pinY);
    pin.active = false;
    bindTaskStylePressFeedback(hit, dot);
    hit.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      openEditor(slot);
    });
    return { slot, dot, pin, pinX, pinY };
  });

  const dock = new Node("HouseDecorDock");
  dock.setPosition(0, DOCK_Y);
  hud.addChild(dock);
  const overview = new Node("HouseOverview");
  dock.addChild(overview);
  label(ui, overview, "我的小屋", 16, 0, 35, 230);
  const idleTip = label(ui, overview, "布置你的小屋", 11, 0, 11, 260, SOFT);
  label(ui, overview, "点场景里的圆形标记，预览或更换摆设", 13, 0, -16, 272, SOFT);
  const picker = new Node("HouseDecorPicker");
  picker.active = false;
  dock.addChild(picker);
  const title = label(ui, picker, "", 14, -86, 47, 116);
  const previewHint = label(ui, picker, "", 10, 92, 47, 116, SOFT);
  const viewportWidth = 268;
  const viewportHeight = 54;
  const cardWidth = 84;
  const cardStep = 91;
  const viewport = new Node("HouseDecorViewport");
  viewport.setPosition(0, 10);
  viewport.addComponent(UITransform).setContentSize(viewportWidth, viewportHeight);
  viewport.addComponent(Mask);
  picker.addChild(viewport);

  const rows = new Node("HouseDecorChoices");
  const rowSize = rows.addComponent(UITransform);
  rowSize.setAnchorPoint(0, 0.5);
  rowSize.setContentSize(viewportWidth, viewportHeight);
  rows.setPosition(-viewportWidth / 2, 0);
  viewport.addChild(rows);
  const scroll = viewport.addComponent(ScrollView);
  scroll.content = rows;
  scroll.horizontal = true;
  scroll.vertical = false;
  scroll.inertia = true;
  scroll.cancelInnerEvents = true;

  let contentWidth = viewportWidth;
  const empty = label(ui, picker, "还没有适合这里的摆设", 12, 0, 6, 270, SOFT);
  const cancel = action(room, picker, "HouseDecorLater", -60, -36, 96, "稍后", "neutral", () => finish(false));
  const apply = action(room, picker, "HouseDecorApply", 60, -36, 96, "应用", "confirm", () => {
    if (!editing || selection === visibleId(editing)) return;
    // Spread the complete saved layout so the prototype appearance does not
    // discard furniture unlocked or placed in earlier betas.
    const proposal = { ...committed, [editing]: selection };
    if (!game.setHouseLayout(slotId, proposal)) return;
    committed = normalizeHouseLayout(proposal, owned);
    finish(true);
  });
  let choices: Array<{ id: HouseDecor["id"] | undefined; highlight: Node }> = [];

  function visibleId(slot: HouseEditSlot) {
    const saved = committed[slot];
    if (saved && HOUSE_PROTOTYPE_DECOR.some(item => item.slot === houseDecorSlotKind(slot) && item.id === saved)) return saved;
    return HOUSE_DEFAULT_DECOR[slot];
  }
  function syncScene() {
    for (const slot of HOUSE_EDIT_SLOTS) {
      const id = editing === slot ? selection : visibleId(slot);
      ensureVisual(slot, id);
      for (const [key, node] of visuals.get(slot)!) {
        if (node.active !== (id === key)) node.active = id === key;
      }
    }
    for (const { slot, dot, pin, pinX, pinY } of hotspots) {
      if (dot.active !== !editing) dot.active = !editing;
      const selected = slot === editing;
      if (pin.active === selected) continue;
      Tween.stopAllByTarget(pin);
      pin.active = selected;
      pin.setPosition(pinX, pinY);
      if (selected) {
        tween(pin).bindNodeState(true).repeatForever(tween<Node>()
          .to(0.58, { position: new Vec3(pinX, pinY + 3, 0) }, { easing: "sineInOut" })
          .to(0.58, { position: new Vec3(pinX, pinY, 0) }, { easing: "sineInOut" }))
          .start();
      }
    }
  }
  function syncPicker() {
    if (!editing) return;
    for (const { id, highlight } of choices) {
      const selected = id === selection;
      if (highlight.active !== selected) highlight.active = selected;
    }
    const changed = selection !== visibleId(editing);
    apply.button.interactable = changed;
    updateLabel(previewHint, changed ? "预览中" : houseDecorSlotKind(editing) === "display" ? ["陈列位 · 左", "陈列位 · 中", "陈列位 · 右"][HOUSE_DISPLAY_SLOTS.indexOf(editing as typeof HOUSE_DISPLAY_SLOTS[number])] : "");
  }
  function openEditor(slot: HouseEditSlot) {
    if (!room.current() || editing === slot) return;
    editing = slot;
    selection = visibleId(slot);
    showPicker();
    syncScene();
  }
  function showPicker() {
    if (!editing) return;
    const slot = editing;
    const items = getHouseDecorChoices(slot, owned, !!visibleId(slot), committed);
    const selectedIndex = items.findIndex(item => item?.id === selection);
    overview.active = false;
    picker.active = true;
    updateLabel(title, slot === "wall" ? "更换挂画" : slot === "rug" ? "更换地毯" : slot === "tabletop" ? "桌面摆设" : "布置陈列架");
    setTextButtonLabel(apply.art, houseDecorSlotKind(slot) === "display" ? "摆上架" : "应用");

    const stripWidth = items.length ? (items.length - 1) * cardStep + cardWidth : 0;
    contentWidth = Math.max(viewportWidth, stripWidth);
    rowSize.setContentSize(contentWidth, viewportHeight);
    scroll.enabled = stripWidth > viewportWidth;
    viewport.active = items.length > 0;
    rows.removeAllChildren();
    choices = items.map((item, i) => {
      const hit = new Node(item ? `HouseDecorChoice_${item.id}` : "HouseDecorChoiceRemove");
      hit.setPosition((contentWidth - stripWidth) / 2 + cardWidth / 2 + i * cardStep, 0);
      hit.addComponent(UITransform).setContentSize(cardWidth, 51);
      icon(hit, "HouseChoiceCard", "houseDecorChoice", 84, 53);
      const highlight = icon(hit, "HouseChoiceHighlight", "houseDecorChoiceSelected", 84, 53);
      highlight.active = false;
      if (item && slot === "rug") {
        const thumbnail = item.id === "sageRug" ? "houseDecorSageRugThumb" : "houseDecorRugThumb";
        icon(hit, "HouseRugThumbnail", thumbnail, 48, 19).setPosition(0, 6);
      } else if (item) artFor(hit, item, slot === "wall" ? 43 : 23, slot === "wall" ? 29 : 24).setPosition(0, 6);
      else label(ui, hit, "−", 17, 0, 6, 25);
      label(ui, hit, item?.name || "收起摆设", 10, 0, -15, 79);
      hit.addComponent(Button);
      hit.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        if (!room.current() || editing !== slot) return;
        selection = item?.id;
        syncScene();
        syncPicker();
      });
      rows.addChild(hit);
      return { id: item?.id, highlight };
    });
    scroll.stopAutoScroll();
    rows.setPosition(-viewportWidth / 2, 0);
    if (scroll.enabled) {
      const maxOffset = contentWidth - viewportWidth;
      const selectedOffset = selectedIndex < 0 ? 0 : selectedIndex * cardStep + cardWidth - viewportWidth;
      scroll.scrollToOffset(new Vec2(Math.min(maxOffset, Math.max(0, selectedOffset)), 0), 0);
    }
    empty.node.active = !choices.length;
    syncPicker();
  }
  function finish(saved: boolean) {
    editing = undefined;
    selection = undefined;
    picker.active = false;
    overview.active = true;
    updateLabel(idleTip, saved ? "已保存布置" : "布置你的小屋");
    syncScene();
  }
  syncScene();
  return syncClock;
}

const WELL_HOIST = {
  rope: { x: 323, top: 560, width: 26, height: 180, bottom: 738, steps: 12, pullPerStep: 10 },
  crank: { x: 536, y: 427, width: 166, height: 184, poses: 12 },
  bucket: { width: 92, height: 98, overlap: 3 },
} as const;

function mountWell(room: Room, actors: Node) {
  const { ui, hud, land, slotId } = room;
  const { rope, crank, bucket } = WELL_HOIST;
  const roomX = interiorSourceXToDialog;
  const roomY = interiorSourceYToDialog;
  const w = (value: number) => value * FARM_BUILDING_DIALOG_WIDTH / FARM_BUILDING_SOURCE_WIDTH;
  const h = (value: number) => value * FARM_BUILDING_DIALOG_HEIGHT / FARM_BUILDING_SOURCE_HEIGHT;
  const addArt = (parent: Node, name: string, key: string, width: number, height: number, x = 0, y = 0) => {
    const art = new Node(name);
    art.addComponent(UITransform).setContentSize(w(width), h(height));
    art.setPosition(x, y);
    ui.applyUiIcon(key, art);
    parent.addChild(art);
    return art;
  };
  const line = addArt(actors, "WellRope", "wellRopeFrame0", rope.width, rope.height,
    roomX(rope.x), roomY(rope.top + rope.height / 2));
  const pail = addArt(actors, "WellBucketSprite", "wellHoistBucket", bucket.width, bucket.height);
  pail.active = false;
  // A pose is the whole original crank, never three independently sampled parts.
  const crankArt = addArt(actors, "WellCrankSprite", "wellCrankPose0", crank.width, crank.height,
    roomX(crank.x + crank.width / 2), roomY(crank.y + crank.height / 2));
  const travel = new Node("WellCrankTravel");
  actors.addChild(travel);

  type HoistPhase = "lowered" | "raising" | "raised" | "lowering";
  let phase: HoistPhase = "lowered";
  let paintedFrame = 0;
  let paintedCrank = 0;
  let turns = 0;
  let lastTurnReduction = 0;
  let blockedUntil = 0;
  let collectionPending = false;
  let queuedTurn = false;

  const dock = new Node("WellDock");
  dock.setPosition(0, DOCK_Y);
  hud.addChild(dock);
  const skin = (parent: Node, name: string, key: string, width: number, height: number, x = 0, y = 0) => {
    const art = new Node(name);
    art.addComponent(UITransform).setContentSize(width, height);
    art.setPosition(x, y);
    ui.applyUiIcon(key, art);
    parent.addChild(art);
    return art;
  };
  const yieldCard = skin(dock, "WellYieldCard", "wellHudYieldCard", 90, 100, -91);
  const water: Node = ui.createItemIcon("water", 34);
  water.setPosition(0, 21);
  yieldCard.addChild(water);
  label(ui, yieldCard, "本轮井水", 12, 0, -12, 82, SOFT);
  const yieldCount = label(ui, yieldCard, "", 16, 0, -32, 78);
  const tray = skin(dock, "WellControlTray", "wellHudTray", 174, 98, 51);
  skin(tray, "WellStatusDrop", "wellHudDrop", 20, 20, -63, 32);
  const status = label(ui, tray, "", 14, -29, 32, 55);
  skin(tray, "WellTimerIcon", "wellHudClock", 17, 17, 17, 32);
  const detail = label(ui, tray, "", 12, 48, 32, 53, SOFT);
  const track = skin(tray, "WellProgressTrack", "wellHudTrack", 154, 10, 0, 13);
  const slider = new Node("WellProgressAnchor");
  let meterTarget: number | undefined;
  slider.setPosition(-75, 0);
  track.addChild(slider);
  skin(slider, "WellProgressFill", "wellHudFill", 150, 6, 75);
  const actionRowY = -18;
  const flow = new Node("WellIconFlow");
  flow.setPosition(-34, actionRowY);
  tray.addChild(flow);
  skin(flow, "WellFlowCrank", "wellHudCrank", 32, 32, -30, 1);
  skin(flow, "WellFlowArrow", "wellHudArrow", 17, 17, 0, 1);
  skin(flow, "WellFlowClock", "wellHudClock", 23, 23, 27, 1);
  const saved = label(ui, flow, "", 10, 27, -15, 47, SOFT);

  const inputAllowed = () => room.current() && !ui.dialogRoot.getChildByName("CropMaturityDialog");
  const speed = action(room, dock, "WellSpeedUp", 96, actionRowY, 63, "", "confirm", () => {
    const state = land.getBuildingProduction(slotId);
    if (!state || state.ready || phase !== "lowered" || Date.now() < blockedUntil) return;
    showPastureProductionSpeedUp(ui, {
      title: "加速水井",
      progress: () => {
        const current = land.getBuildingProduction(slotId);
        return current ? 100 * (1 - current.remaining / current.duration) : 0;
      },
      complete: () => room.current() && land.finishWellProduction(slotId),
      refresh,
      successText: "井水已满，摇满五圈后点水桶",
    });
    refresh(); // Hide the scene cue immediately under the acceleration dialog.
  });

  skin(speed.art, "WellSpeedBolt", "wellHudBolt", 20, 20, -14, 1);
  const speedCaption = label(ui, speed.art, "加速", 12, 9, 0, 34, new Color(255, 249, 223));
  const speedStroke = speedCaption.node.addComponent(LabelOutline);
  speedStroke.color = new Color(76, 43, 24);
  speedStroke.width = 1.5;

  const crankHit = new Node("WellCrankHit");
  crankHit.setPosition(roomX(crank.x + crank.width / 2), roomY(crank.y + crank.height / 2));
  crankHit.addComponent(UITransform).setContentSize(72, 80);
  const crankButton = crankHit.addComponent(Button);
  crankHit.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    if (!inputAllowed()) return;
    if (phase === "lowering") { queuedTurn = true; return; }
    if (phase !== "lowered") return;
    startCrankTurn();
  });
  hud.addChild(crankHit);
  const bucketHit = new Node("WellBucketHit");
  bucketHit.setPosition(roomX(rope.x), roomY(rope.bottom - rope.steps * rope.pullPerStep + bucket.height / 2 - bucket.overlap));
  bucketHit.addComponent(UITransform).setContentSize(w(bucket.width), h(bucket.height));
  const bucketButton = bucketHit.addComponent(Button);
  bucketHit.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    if (inputAllowed() && bucketButton.interactable) collectRaisedBucket();
  });
  bucketHit.active = false;
  hud.addChild(bucketHit);

  // The crank sprite is at its lower resting pose whenever the cue is shown.
  // These decorative children intentionally have no touch listeners.
  const cue = new Node("WellCrankCue");
  cue.setPosition(roomX(655), roomY(584));
  cue.active = false;
  hud.addChild(cue);
  const hand = skin(cue, "WellCrankHand", "barnCowSelectionPointer", 22, 29, 0, 26);
  function syncCrankCue(show: boolean) {
    if (cue.active === show) return;
    Tween.stopAllByTarget(hand);
    cue.active = show;
    if (!show) return;
    hand.setPosition(0, 26);
    tween(hand).bindNodeState(true).repeatForever(tween(hand)
      .to(0.48, { position: new Vec3(0, 21, 0) }, { easing: "sineInOut" })
      .to(0.48, { position: new Vec3(0, 26, 0) }, { easing: "sineInOut" })
      .delay(0.28)).start();
  }

  function startCrankTurn() {
    const state = land.getBuildingProduction(slotId);
    if (!state || !inputAllowed() || phase !== "lowered") return;
    phase = "raising";
    // A full reservoir (natural or sped up) does not shorten the physical lift.
    const nextTurn = turns + 1;
    animateHoist(nextTurn / WELL_HOIST_TURNS, 0.54, () => {
      turns = nextTurn;
      const finalTurn = turns >= WELL_HOIST_TURNS;
      lastTurnReduction = land.shortenWellFillOnCrank(slotId, finalTurn);
      phase = finalTurn ? "raised" : "lowered";
      paintPose();
      refresh();
    });
    refresh();
  }

  function collectRaisedBucket() {
    if (!room.current() || phase !== "raised" || collectionPending) return;
    const state = land.getBuildingProduction(slotId);
    if (!state?.ready) { lower(); return; }
    collectionPending = true;
    if (!land.storeReadyWellWater(slotId)) {
      collectionPending = false;
      ui.toast("背包空间不足");
      refresh();
    }
  }

  const wellDialog = ui.dialogRoot.getChildByName("UtilityRoomDialog") as Node;
  utilityWellRewards.set(wellDialog, reward => {
    if (!room.current()) return;
    const origin = pail.worldPosition.clone();
    blockedUntil = Date.now() + 500;
    lastTurnReduction = 0;
    const deliver = () => {
      if (!room.current()) return;
      lower(true);
      if (!animateItemToInventory(ui, reward.itemId, reward.count, origin)) {
        ui.toast("井水入包 ×" + reward.count);
      }
    };
    if (phase === "raised") {
      // The water was already stored atomically. The hold is visual only.
      collectionPending = true;
      refresh();
      ui.scheduleOnce(deliver, 0.22);
    } else if (turns > 0 || phase === "raising" || phase === "lowering") {
      deliver();
    } else {
      if (!animateItemToInventory(ui, reward.itemId, reward.count, origin)) ui.toast("井水入包 ×" + reward.count);
      refresh();
    }
  });

  function paintPose() {
    const progress = Math.max(0, Math.min(1, travel.position.x));
    const cycle = Math.max(0, Math.min(1, travel.position.y));
    const swing = phase === "raising"
      ? Math.round((1 - Math.cos(cycle * 2 * Math.PI)) * crank.poses / 2) : 0;
    if (swing !== paintedCrank) {
      ui.applyUiIcon("wellCrankPose" + swing, crankArt);
      paintedCrank = swing;
    }
    const frame = Math.round(progress * rope.steps);
    if (frame !== paintedFrame) {
      ui.applyUiIcon("wellRopeFrame" + frame, line);
      paintedFrame = frame;
    }
    const x = roomX(rope.x);
    const y = roomY(rope.bottom - frame * rope.pullPerStep + bucket.height / 2 - bucket.overlap);
    pail.setPosition(x, y);
    pail.active = (phase === "raising" || phase === "raised" || phase === "lowered") && frame > 0;
  }

  function animateHoist(progress: number, duration: number, done: () => void) {
    Tween.stopAllByTarget(travel);
    travel.setPosition(travel.position.x, 0, 0);
    tween(travel).bindNodeState(true)
      .to(duration, { position: new Vec3(progress, 1, 0) }, {
        easing: "sineInOut",
        onUpdate: () => { if (room.current()) paintPose(); },
      })
      .call(() => {
        if (!room.current()) return;
        paintPose();
        done();
      }).start();
  }

  function lower(alreadyDisarmed = false) {
    if (phase === "lowering" && !alreadyDisarmed) return;
    phase = "lowering";
    collectionPending = false;
    paintPose();
    animateHoist(0, 0.38, () => {
      turns = 0;
      lastTurnReduction = 0;
      phase = "lowered";
      const repeat = queuedTurn;
      queuedTurn = false;
      if (repeat) startCrankTurn();
      else refresh();
    });
    refresh();
  }

  function refresh() {
    const state = land.getBuildingProduction(slotId);
    if (!state) return;
    const showingRaisedBucket = phase === "raised";
    const filling = !state.ready && !showingRaisedBucket;
    // The tray, instructional icons and button never relayout or swap skins.
    // Display the completed bucket's full gauge until its reward flight starts.
    const ratio = filling ? Math.max(0, Math.min(1, 1 - state.remaining / state.duration)) : 1;
    if (meterTarget !== ratio) {
      const initialOrReset = meterTarget === undefined || ratio < meterTarget;
      meterTarget = ratio;
      Tween.stopAllByTarget(slider);
      if (initialOrReset) slider.setScale(ratio, 1, 1);
      else tween(slider).bindNodeState(true)
        .to(0.30, { scale: new Vec3(ratio, 1, 1) }, { easing: "quadOut" })
        .start();
    }
    const canCrank = phase === "lowered" || phase === "lowering";
    if (crankButton.interactable !== canCrank) crankButton.interactable = canCrank;
    const canCollect = showingRaisedBucket && !collectionPending;
    if (bucketHit.active !== canCollect) bucketHit.active = canCollect;
    if (bucketButton.interactable !== canCollect) bucketButton.interactable = canCollect;
    const cueX = canCollect ? bucketHit.position.x : roomX(655);
    const cueY = canCollect ? bucketHit.position.y + 20 : roomY(584);
    if (cue.position.x !== cueX || cue.position.y !== cueY) cue.setPosition(cueX, cueY);
    syncCrankCue(inputAllowed() && (phase === "lowered" || canCollect));
    const canSpeed = filling && phase === "lowered";
    if (speed.button.interactable !== canSpeed) speed.button.interactable = canSpeed;

    updateLabel(status, phase === "raised" ? (collectionPending ? "入包" : "点水桶")
      : phase === "lowering" ? "复位" : state.ready ? "提桶" : "蓄水");
    updateLabel(yieldCount, "× " + state.count);
    updateLabel(detail, filling ? state.remaining + " 秒" : showingRaisedBucket ? "已满" : turns + "/" + WELL_HOIST_TURNS + " 圈");
    updateLabel(saved, filling && lastTurnReduction > 0 ? "−" + lastTurnReduction + " 秒" : "");
  }
  paintPose();
  return refresh;
}
