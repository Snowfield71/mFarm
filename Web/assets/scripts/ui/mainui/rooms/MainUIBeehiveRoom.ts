import { quantityColor } from "../shared/QuantityColor";
import { Button, Color, Label, Mask, Node, ScrollView, Sprite, Tween, tween, UITransform, Vec3 } from "cc";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { LandSystem } from "../../../systems/LandSystem";
import { bindTaskStylePressFeedback, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import { setTextButtonVisual } from "../../utils/UIWidgetFactory";
import { FARM_BUILDING_DIALOG_HEIGHT, FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_SOURCE_HEIGHT, interiorSourceXToDialog, interiorSourceYToDialog } from "../farm/MainUILandShared";
import { animateItemToInventory } from "../shared/MainUIRewardAnimation";
import { BEEHIVE_FEED_ICONS, FLOWER_HOUSE_FLOWERS } from "./MainUIRoomControls";

const INK = new Color(98, 54, 29);
// Measured centers of the built-in recesses, not a regular HUD grid.
// Centres of the nine inner openings, in 752 x 1359 source pixels.
const MOUTHS = [
  [268, 418], [406, 419], [545, 418],
  [267, 556], [405, 557], [546, 554],
  [269, 696], [405, 696], [548, 697],
] as const;
const FILL_WIDTH = 54;
const FILL_HEIGHT = 46;
const LANDING = [94, 788] as const;
const BACK_END = 327;
const FRONT_TOP = 827;
// Center of the clear shelf gap: basket inner edge x=292, barrel inner edge x=490.
const BOTTLE_STATION = [390, 962] as const;
const BOTTLE_MOUTH_Y = 32;
const HONEY_DRIPS = [
  { size: 0.86, remainingStage: 8 },
  { size: 1, remainingStage: 5 },
  { size: 0.76, remainingStage: 2 },
] as const;
const FLOWER_PREP = [204, 930] as const;
const LIQUID_FRAMES = 8;
const FLOWER_CARD_W = 64;
const FLOWER_CARD_H = 72;
const FLOWER_CARD_STEP = 70;
const FLOWER_VIEW_W = 280;
const FLOWER_VIEW_H = 76;
const NO_TINT = new Color(255, 255, 255);
const LOCKED_WAX = new Color(157, 130, 91);
type Cell = {
  id: number; root: Node; graphic: Node; worker: Node; wax: Node; overflow: Node;
  key?: string; liquidStep?: number; transferStep?: number;
};
type Flower = { id: string; button: Node; count: Label; key?: string };
type Hive = {
  ui: any; dialog: Node; buildingId: number; nextTick: number; selected: string;
  cells: Cell[]; flowers: Flower[]; caption: Label; flights: Node; pouring: number;
  nectarViewport: Node; nectarEmpty: Node; visibleFlowersKey?: string;
  transferLayer: Node; bottle: Node; bottleArt: Node; bottleStatus: Node; bottleKey?: string; speedUp: (slotId: number) => void;
};
const rooms = new WeakMap<Node, Hive>();

function node(parent: Node, name: string, w: number, h: number, x: number, y: number) {
  const root = new Node(name);
  root.addComponent(UITransform).setContentSize(w, h);
  root.setPosition(x, y);
  parent.addChild(root);
  return root;
}

function label(ui: any, parent: Node, words: string, size: number, x: number, y: number, width: number) {
  const n: Node = ui.makeLabel(words, size, INK, true, x, y, width, 15);
  parent.addChild(n);
  return n.getComponent(Label)!;
}

function bind(root: Node, callback: () => void) {
  root.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    callback();
  });
}

function mountBand(ui: any, dialog: Node, name: string, icon: string, top: number, bottom: number) {
  const band = node(dialog, name, FARM_BUILDING_DIALOG_WIDTH,
    (bottom - top) * FARM_BUILDING_DIALOG_HEIGHT / FARM_BUILDING_SOURCE_HEIGHT,
    0, interiorSourceYToDialog((top + bottom) / 2));
  ui.applyUiIcon(icon, band);
}

function getNectarFlightStart(room: Hive, flowerId: string) {
  const button = room.flowers.find(f => f.id === flowerId)?.button;
  const icon = button?.active ? button.getChildByName("NectarArt") : null;
  const transform = room.flights.getComponent(UITransform)!;
  return icon ? transform.convertToNodeSpaceAR(icon.worldPosition)
    : new Vec3(interiorSourceXToDialog(FLOWER_PREP[0]), interiorSourceYToDialog(FLOWER_PREP[1]) - 45);
}

function deliverNectar(room: Hive, cell: Cell, flowerId: string, start: Vec3) {
  const flowerX = interiorSourceXToDialog(FLOWER_PREP[0]);
  const flowerY = interiorSourceYToDialog(FLOWER_PREP[1]);
  const flower = node(room.flights, "ChosenNectarFlower", 22, 22, start.x, start.y);
  room.ui.applyUiIcon(BEEHIVE_FEED_ICONS[flowerId], flower);
  tween(flower).bindNodeState(true)
    .to(0.30, { position: new Vec3(flowerX, flowerY, 0) }, { easing: "sineOut" })
    .call(() => {
      if (!current(room)) { flower.destroy(); return; }
      const fromX = interiorSourceXToDialog(LANDING[0]);
      const fromY = interiorSourceYToDialog(LANDING[1]);
      const target = cell.root.position;
      const bee = node(room.flights, "NectarBeeFlight", 25, 25, fromX, fromY);
      room.ui.applyUiIcon("beehiveWorkerBee", bee);
      const nectar = node(bee, "CarriedNectar", 9, 12, 5, -8);
      room.ui.applyUiIcon("beehiveHoneyDrop", nectar);
      nectar.active = false;
      tween(bee).bindNodeState(true)
        .to(0.24, { position: new Vec3(flowerX - 6, flowerY + 8, 0) }, { easing: "quadOut" })
        .delay(0.12)
        .call(() => { if (flower.isValid) flower.destroy(); nectar.active = true; })
        .to(0.26, { position: new Vec3(flowerX + 14, flowerY + 65, 0) }, { easing: "sineInOut" })
        .to(0.34, { position: new Vec3(target.x, target.y + 4, 0), scale: new Vec3(0.55, 0.55, 1) }, { easing: "sineInOut" })
        .call(() => {
          if (bee.isValid) bee.destroy();
          if (current(room)) refreshBeehiveRoom(room.dialog, true);
        })
        .start();
    })
    .start();
}

function paintChamberLiquid(room: Hive, cell: Cell, step: number) {
  if (cell.liquidStep === step) return;
  cell.liquidStep = step;
  cell.graphic.active = step > 0;
  if (step > 0) room.ui.applyUiIcon("beehiveLiquidStage" + step, cell.graphic);
}

function animateHoneyTransfer(room: Hive, cell: Cell) {
  const from = cell.root.position, to = room.bottle.position;
  const rimY = from.y - 23;
  const mouthY = to.y + BOTTLE_MOUTH_Y;
  const approachY = mouthY + 33;
  const drop = node(room.transferLayer, "HoneyTransferDrop", 11, 14, from.x, rimY);
  room.ui.applyUiIcon("beehiveHoneyDrop", drop);
  drop.setScale(0, 0, 1);
  // Reuse one sprite across the whole pour; only the last drip settles the bottle UI.
  const pour = tween(drop).bindNodeState(true);
  HONEY_DRIPS.forEach(({ size, remainingStage }, i) => {
    if (i > 0) pour.delay(0.065);
    pour.call(() => {
      cell.transferStep = remainingStage;
      paintChamberLiquid(room, cell, remainingStage);
      drop.setPosition(from.x, rimY);
      drop.setScale(0.62 * size, 0.72 * size, 1);
    })
      .to(0.085, { scale: new Vec3(0.85 * size, 1.12 * size, 1) }, { easing: "sineIn" })
      .to(0.21, { position: new Vec3(to.x, approachY, 0) }, { easing: "sineInOut" })
      .to(0.11, { position: new Vec3(to.x, mouthY, 0), scale: new Vec3(0.62 * size, size, 1) }, { easing: "quadIn" })
      .to(0.04, { scale: new Vec3(0, 0, 1) });
  });
  pour.call(() => {
    if (drop.isValid) drop.destroy();
    cell.transferStep = undefined;
    room.pouring = Math.max(0, room.pouring - 1);
    if (current(room)) refreshBeehiveRoom(room.dialog, true);
  }).start();
}

function updateWorker(cell: Cell, working: boolean) {
  const bee = cell.worker;
  if (bee.active === working) return;
  Tween.stopAllByTarget(bee);
  bee.active = working;
  if (!working) return;
  const side = cell.id % 3 === 2 ? -1 : 1;
  bee.setPosition(-18 * side, 9);
  tween(bee).bindNodeState(true).repeatForever(tween<Node>()
    .to(0.43, { position: new Vec3(-9 * side, 20, 0) }, { easing: "sineInOut" })
    .to(0.47, { position: new Vec3(14 * side, 15, 0) }, { easing: "sineInOut" })
    .to(0.42, { position: new Vec3(18 * side, 4, 0) }, { easing: "sineInOut" })
    .to(0.55, { position: new Vec3(-18 * side, 9, 0) }, { easing: "sineInOut" })
    .delay(0.10 + (cell.id % 3) * 0.10))
    .start();
}

function current(room: Hive) {
  return room.dialog.isValid && !(room.dialog as any).__closing
    && room.ui.dialogRoot.getChildByName("ProductionSceneDialog") === room.dialog
    && LandSystem.getInstance().getBuildingSlot(room.buildingId)?.buildingId === "beehive";
}

function getAvailableFlower(id: string) {
  return InventorySystem.getInstance().getItemCount(id) > 0;
}

function openCell(room: Hive, cell: Cell) {
  if (!current(room) || cell.transferStep !== undefined || room.ui.dialogRoot.getChildByName("DialogOverlay") ||
      room.ui.dialogRoot.getChildByName("CropMaturityDialog")) return;
  const { ui, buildingId } = room;
  const land = LandSystem.getInstance();
  const inventory = InventorySystem.getInstance();
  const slots = land.getBeehiveSlots(buildingId);
  const slot = slots.find(s => s.id === cell.id);
  if (!slot) return;
  if (!slot.unlocked) {
    if (slots.find(s => !s.unlocked)?.id !== slot.id) {
      ui.toast("请先开通前一格蜂巢");
      return;
    }
    const cost = land.getBeehiveSlotUnlockCost(slot.id);
    const buttonY = -52;
    ui.showDialog("开通蜂巢", "第 " + (slot.id + 1) + " 格需要 " + cost + " 金币", [
      { text: "稍后", skin: "neutral", buttonY, cb: () => {} },
      { text: "开通", skin: "confirm", buttonY, cb: () => {
        if (!current(room) || land.getBeehiveSlots(buildingId).find(s => !s.unlocked)?.id !== slot.id) return;
        const gm = GameManager.getInstance();
        if (!gm.spendGold(cost)) {
          ui.toast("金币不足");
          return;
        }
        if (!land.unlockBeehiveSlot(buildingId, slot.id)) gm.addGold(cost,"扩建");
        refreshBeehiveRoom(room.dialog, true);
      } },
    ], true, true, true);
    return;
  }
  const production = land.getBeehiveSlotProduction(buildingId, slot.id);
  if (production?.ready) {
    // The model emits refresh events synchronously when it reserves a bottle slot.
    cell.transferStep = HONEY_DRIPS[0].remainingStage;
    room.pouring++;
    if (!land.transferBeehiveSlot(buildingId, slot.id)) {
      cell.transferStep = undefined;
      room.pouring--;
      if (land.getBeehiveBottle(buildingId)?.ready) ui.toast("收蜜瓶已满，先点击瓶子收取");
      return;
    }
    animateHoneyTransfer(room, cell);
  } else if (production) {
    if (!production.isDelivering) room.speedUp(slot.id);
  } else {
    const flower = room.selected;
    if (!flower || !getAvailableFlower(flower)) {
      ui.toast("需要先在花房收获鲜花，再选择蜜源");
      return;
    }
    // A stock event can hide or move this card when the last flower is used.
    const flightStart = getNectarFlightStart(room, flower);
    let started = false;
    inventory.runBatch(() => {
      if (!inventory.removeItem(flower, 1)) return;
      started = land.feedBeehiveSlot(buildingId, slot.id, flower);
      if (!started) inventory.addItem(flower, 1);
    });
    if (started) {
      deliverNectar(room, cell, flower, flightStart);
      ui.toast(ui.itemName(flower) + "已放入采蜜格");
    }
  }
  refreshBeehiveRoom(room.dialog, true);
}

export function mountBeehiveRoom(
  ui: any, dialog: Node, buildingId: number, speedUp: (id: number) => void, visitFlowerHouse: () => void,
) {
  mountBand(ui, dialog, "HiveArchitectureBack", "beehiveBackBand", 0, BACK_END);
  mountBand(ui, dialog, "HiveFunctionalSet", "beehiveFixtureBand", BACK_END, FRONT_TOP);
  const actors = node(dialog, "HiveChambers", 336, 602, 0, 0);
  mountBand(ui, dialog, "HiveForegroundOccluders", "beehiveFrontBand", FRONT_TOP, FARM_BUILDING_SOURCE_HEIGHT);
  const flights = node(dialog, "HiveNectarFlights", 336, 602, 0, 0);
  const transferLayer = node(dialog, "HiveHoneyTransfers", 336, 602, 0, 0);
  const bottle = node(dialog, "HiveCollectionBottle", 74, 74,
    interiorSourceXToDialog(BOTTLE_STATION[0]), interiorSourceYToDialog(BOTTLE_STATION[1]));
  bottle.getComponent(UITransform)!.setAnchorPoint(0.5, 0.38);
  const bottleArt = node(bottle, "BottleArt", 72, 68, 0, 12);
  const bottleStatus = node(bottle, "BottleStatus", 76, 23, 0, -21);
  const hud = node(dialog, "HiveNectarShelf", 284, 108, 0, -221);
  const stripWidth = FLOWER_CARD_W + (FLOWER_HOUSE_FLOWERS.length - 1) * FLOWER_CARD_STEP;
  const viewport = node(hud, "HiveNectarViewport", FLOWER_VIEW_W, FLOWER_VIEW_H, 0, 8);
  viewport.addComponent(Mask);
  const content = node(viewport, "HiveNectarContent", Math.max(stripWidth, FLOWER_VIEW_W), FLOWER_VIEW_H, -FLOWER_VIEW_W / 2, 0);
  content.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
  const scroll = viewport.addComponent(ScrollView);
  scroll.content = content;
  scroll.horizontal = true;
  scroll.vertical = false;
  scroll.inertia = true;
  scroll.cancelInnerEvents = true;
  scroll.enabled = stripWidth > FLOWER_VIEW_W;
  const caption = label(ui, hud, "", 10, 0, -40, 271);
  caption.node.name = "NectarContextText";
  const empty = node(hud, "HiveNectarEmpty", FLOWER_VIEW_W, 86, 0, 8);
  label(ui, empty, "背包里还没有鲜花", 13, 0, 25, 242);
  label(ui, empty, "去花房收获鲜花后，就能回来采蜜", 11, 0, 7, 250);
  const visit = node(empty, "HiveVisitFlowerHouse", 114, 34, 0, -22);
  const visitArt = node(visit, "Art", 114, 34, 0, 0);
  setTextButtonVisual(ui, visitArt, "confirm", "前往花房", 114, 34, 13);
  empty.active = false;
  const selected = FLOWER_HOUSE_FLOWERS.indexOf(ui.beehiveSelectedFlowerId) >= 0 ? ui.beehiveSelectedFlowerId : "";
  const room: Hive = { ui, dialog, buildingId, nextTick: 0, selected, cells: [], flowers: [], caption, flights, nectarViewport: viewport, nectarEmpty: empty, pouring: 0, transferLayer, bottle, bottleArt, bottleStatus, speedUp };
  rooms.set(dialog, room);
  bind(visit, () => {
    if (!current(room) || !room.nectarEmpty.active ||
        ui.dialogRoot.getChildByName("DialogOverlay") ||
        ui.dialogRoot.getChildByName("CropMaturityDialog")) return;
    visitFlowerHouse();
  });
  bindTaskStylePressFeedback(visit, visitArt);
  bind(bottle, () => {
    if (!current(room) || ui.dialogRoot.getChildByName("DialogOverlay")) return;
    if (room.pouring > 0) {
      ui.toast("蜂蜜正在倒入瓶中");
      return;
    }
    const product = LandSystem.getInstance().collectBeehiveBottle(buildingId);
    if (!product) {
      ui.toast("先把满格蜂蜜倒入收蜜瓶");
      return;
    }
    InventorySystem.getInstance().addItem(product.itemId, product.count);
    if (!animateItemToInventory(ui, product.itemId, product.count, bottleArt.worldPosition.clone())) {
      ui.toast("收取瓶装蜂蜜 ×" + product.count);
    }
    refreshBeehiveRoom(dialog, true);
  });
  bindTaskStylePressFeedback(bottle, bottleArt);
  room.cells = LandSystem.getInstance().getBeehiveSlots(buildingId).map((slot, i) => {
    const [sourceX, sourceY] = MOUTHS[i];
    const root = node(actors, "HiveChamber_" + slot.id, 55, 51,
      interiorSourceXToDialog(sourceX), interiorSourceYToDialog(sourceY));
    const graphic = node(root, "ChamberLiquid", FILL_WIDTH, FILL_HEIGHT, 0, 0);
    graphic.active = false;
    const worker = node(root, "HiveWorker_" + slot.id, 17, 17, 0, 0);
    ui.applyUiIcon("beehiveWorkerBee", worker);
    worker.active = false;
    const wax = node(root, "HiveWaxSeal", FILL_WIDTH, FILL_HEIGHT, 0, 0);
    ui.applyUiIcon("beehiveWaxSeal", wax);
    wax.active = false;
    // The overflow sprite is transparent except for the lower lip.
    // The chamber remains the only hit target.
    const overflow = node(root, "HiveHoneyOverflow", 68, 64, 0, 0);
    ui.applyUiIcon("beehiveHoneyOverflow", overflow);
    overflow.active = false;
    const cell: Cell = { id: slot.id, root, graphic, worker, wax, overflow };
    bind(root, () => openCell(room, cell));
    bindTaskStylePressFeedback(root, wax);
    return cell;
  });
  dialog.on(Node.EventType.PARENT_CHANGED, () => {
    if (!dialog.parent) room.cells.forEach(cell => updateWorker(cell, false));
  });
  room.flowers = FLOWER_HOUSE_FLOWERS.map(id => {
    const button = node(content, "HiveNectar_" + id, FLOWER_CARD_W, FLOWER_CARD_H, 0, 0);
    button.active = false;
    const icon = node(button, "NectarArt", 37, 37, 0, 11);
    ui.applyUiIcon(BEEHIVE_FEED_ICONS[id], icon);
    const flower = { id, button, count: label(ui, button, "", 10, 0, -20, 62) };
    bind(button, () => {
      if (!current(room) || !button.active || !getAvailableFlower(id)) return;
      room.selected = id;
      refreshBeehiveRoom(dialog, true);
    });
    bindTaskStylePressFeedback(button);
    return flower;
  });
  refreshBeehiveRoom(dialog, true);

}

export function refreshBeehiveRoom(dialog: Node, immediate = false): boolean {
  const room = rooms.get(dialog);
  if (!room) return false;
  if (!current(room)) return true;
  const now = Date.now();
  if (!immediate && now < room.nextTick) return true;
  room.nextTick = now + 500;
  const land = LandSystem.getInstance();
  const inventory = InventorySystem.getInstance();
  const slots = land.getBeehiveSlots(room.buildingId);
  const nextLocked = slots.find(s => !s.unlocked)?.id;
  const bottle = land.getBeehiveBottle(room.buildingId);
  if (!bottle) return true;
  const shownFill = Math.max(0, bottle.fill - room.pouring);
  const shownReady = shownFill >= bottle.capacity;
  const bottleKey = shownFill + ":" + bottle.capacity + ":" + (room.pouring > 0);
  if (room.bottleKey !== bottleKey) {
    room.bottleKey = bottleKey;
    const level = shownReady ? 2 : shownFill > 0 ? 1 : 0;
    room.ui.applyUiIcon("beehiveBottleStage" + level, room.bottleArt);
    const status = room.pouring > 0 ? "装瓶中" : shownReady ? "点击收蜜" : "收蜜 " + shownFill + "/" + bottle.capacity;
    setTextButtonVisual(room.ui, room.bottleStatus, shownReady ? "confirm" : "amber", status, 76, 23, 12);
  }
  const stocks = room.flowers.map(f => inventory.getItemCount(f.id));
  const owned = room.flowers.filter((_, i) => stocks[i] > 0);
  const ownedKey = owned.map(f => f.id).join(",");
  if (room.visibleFlowersKey !== ownedKey) {
    room.visibleFlowersKey = ownedKey;
    if (room.nectarViewport.active !== !!owned.length) room.nectarViewport.active = !!owned.length;
    if (room.nectarEmpty.active === !!owned.length) room.nectarEmpty.active = !owned.length;
    const width = FLOWER_CARD_W + (owned.length - 1) * FLOWER_CARD_STEP;
    const firstX = Math.max(0, (FLOWER_VIEW_W - width) / 2) + FLOWER_CARD_W / 2;
    room.flowers.forEach(f => {
      const index = owned.indexOf(f);
      if (f.button.active !== (index >= 0)) f.button.active = index >= 0;
      if (index >= 0) {
        const x = firstX + index * FLOWER_CARD_STEP;
        if (f.button.position.x !== x) f.button.setPosition(x, 0);
      }
    });
  }
  if (!owned.some(f => f.id === room.selected)) room.selected = owned[0]?.id ?? "";
  room.ui.beehiveSelectedFlowerId = room.selected;
  const note = room.selected
    ? "已选" + room.ui.itemName(room.selected) + " · 点空蜂格采蜜" : "";
  const showCaption = !!note;
  if (room.caption.node.active !== showCaption) room.caption.node.active = showCaption;
  if (room.caption.string !== note) room.caption.string = note;
  room.flowers.forEach((f, i) => {
    const stock = stocks[i];
    if (stock <= 0) return;
    const active = room.selected === f.id;
    const key = stock + ":" + active;
    if (f.key === key) return;
    f.key = key;
    fillRoundRect(f.button, FLOWER_CARD_W, FLOWER_CARD_H, 8, new Color(255, active ? 222 : 241, active ? 150 : 201));
    strokeRoundRect(f.button, FLOWER_CARD_W, FLOWER_CARD_H, 8, active ? new Color(173, 100, 42) : new Color(192, 151, 94), active ? 1.6 : 1);
    f.count.color = quantityColor();
    f.count.string = room.ui.itemName(f.id) + " ×" + stock;
  });
  room.cells.forEach(c => {
    const slot = slots.find(s => s.id === c.id);
    if (!slot) return;
    const production = land.getBeehiveSlotProduction(room.buildingId, c.id);
    updateWorker(c, !!production && !production.ready && !production.isDelivering);
    const style = !slot.unlocked ? c.id === nextLocked ? "unlock" : "locked"
      : production?.ready ? "ready" : production?.isDelivering ? "delivering" : production ? "busy" : "empty";
    if (c.key !== style) {
      c.key = style;
      c.wax.active = style === "unlock" || style === "locked";
      const waxSprite = c.wax.getComponent(Sprite);
      if (waxSprite) waxSprite.color = style === "unlock" ? NO_TINT : LOCKED_WAX;
      c.overflow.active = style === "ready";
    }
    const progress = style === "ready" || style === "busy" ? production?.progress ?? 0 : 0;
    const step = production?.ready ? LIQUID_FRAMES : progress > 0
      ? Math.min(LIQUID_FRAMES - 1, Math.ceil(progress * LIQUID_FRAMES)) : 0;
    paintChamberLiquid(room, c, c.transferStep ?? step);
  });
  return true;
}
