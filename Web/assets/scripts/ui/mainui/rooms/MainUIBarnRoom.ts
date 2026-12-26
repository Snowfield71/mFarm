import { Button, Color, Graphics, Label, Node, UITransform, UIOpacity, Vec3, Tween, tween } from "cc";
import { InventorySystem } from "../../../systems/InventorySystem";
import { LandSystem } from "../../../systems/LandSystem";
import { setImageProgress, bindTaskStylePressFeedback, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import {
  FARM_BUILDING_DIALOG_HEIGHT,
  FARM_BUILDING_DIALOG_WIDTH,
  LIVESTOCK_FEEDS,
  interiorSourceXToDialog,
  interiorSourceYToDialog,
} from "../farm/MainUILandShared";
import { syncPartnerRest, drawBarnActionButtonSurface, drawLivestockPortrait, drawLivestockStatusCard, drawLivestockTimeChip, LIVESTOCK_HUD, productionRatio } from "./MainUIRoomControls";
import { animateItemToInventory } from "../shared/MainUIRewardAnimation";
import { showPastureProductionSpeedUp } from "../farm/MainUICropSpeedUp";

// Measured from the approved 752 × 1359 composition. Slot order and IDs stay unchanged.
const COWS = [
  { name: "哞哞", icon: "barnCowMoo", portrait: "barnCowMooPortrait", x: 168, headX: 234, mouthX: 248, mouthY: 718 },
  { name: "哒哒", icon: "barnCowDa", portrait: "barnCowDaPortrait", x: 584, headX: 521, mouthX: 505, mouthY: 718 },
] as const;
const SOURCE_W = 248;
const SOURCE_H = 242;
const SOURCE_Y = 703; // 242 px sprites have a shared hoof line at source y = 816.
const COW_HOTSPOT_Y = 720;
const COW_POINTER_Y = 582;
const MILK_ICON_X = -20;
// Measured inscribed rectangle of this barn's cream panel, in source pixels.
const BARN_HUD_SAFE = { left: 65, top: 1060, right: 687, bottom: 1300 } as const;
const CARD_W = 124;
const CARD_H = LIVESTOCK_HUD.cardHeight;
const BAR_W = 81;
const ACTION_W = LIVESTOCK_HUD.actionWidth;
const ACTION_H = LIVESTOCK_HUD.actionHeight;
const ACTION_ICON_X = -15;
const TEXT = new Color(93, 52, 30);
const MUTED = new Color(156, 111, 69);
const MILK_READY = new Color(163, 85, 27);
type CowProduction = (NonNullable<ReturnType<LandSystem["getLivestockSlotProduction"]>> & { cleanedThisCycle?: boolean }) | null;
type CowDetail = {
  timeChip: Node;
  clock: Node;
  milk: Node;
  value: Label;
  timeSaved: Label;
  feedValue: Label;
  wasReady?: boolean;
};
type CowView = {
  card: Node;
  medallion: Node;
  cleanMark: Node;
  grooming: CowGroomEffects;
  badge: Node;
  status: Label;
  track: Node;
  detail: CowDetail;
  key?: string;
  progressKey?: string;
};
type CowGroomEffects = { dirt: Node; brush: Node; shine: Node; puffs: Node[]; cleaning: boolean };
type ActionView = {
  surface: Node;
  highlighted?: boolean;
};
type BarnState = {
  ui: any;
  buildingSlotId: number;
  selected: number;
  views: CowView[];
  pointer: Node;
  feedLayer: Node;
  mouthAnchors: Node[];
  milkAction?: ActionView;
  collectAction?: ActionView;
  groomAction?: ActionView;
  busy: boolean;
};
const rooms = new WeakMap<Node, BarnState>();
const lastSelections = new WeakMap<object, Map<number, number>>();

function createNode(parent: Node, name: string, w: number, h: number, x = 0, y = 0) {
  const n = new Node(name);
  n.addComponent(UITransform).setContentSize(w, h);
  n.setPosition(x, y);
  parent.addChild(n);
  return n;
}

function onTap(node: Node, callback: () => void) {
  node.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    callback();
  });
}

function makeLabel(ui: any, parent: Node, text: string, size: number, x: number, y: number, w: number, h = 20) {
  const node: Node = ui.makeLabel(text, size, TEXT, true, x, y, w, h);
  parent.addChild(node);
  return node.getComponent(Label)!;
}

function paintOval(node: Node, rx: number, ry: number, fill: Color, outline?: Color, width = 1) {
  const g = node.getComponent(Graphics) || node.addComponent(Graphics);
  const path = () => rx === ry ? g.circle(0, 0, rx) : g.ellipse(0, 0, rx, ry);
  g.clear();
  g.fillColor = fill;
  path();
  g.fill();
  if (outline) {
    g.strokeColor = outline;
    g.lineWidth = width;
    path();
    g.stroke();
  }
}

const DUST_ALPHA = 155;
function createCowGroomEffects(ui: any, actor: Node, id: number): CowGroomEffects {
  // This is an actor effect: it remains behind the near rail, not in the HUD.
  const root = createNode(actor, `BarnCowGroomEffects_${id}`, 47, 40,
    id===0 ? -15 : 16, id===0 ? -9 : -11);
  const dirt = createNode(root,"CowCoatDust",25,21);
  ui.applyUiIcon(id===0 ? "barnGroomMudA" : "barnGroomMudB",dirt);
  dirt.addComponent(UIOpacity).opacity=DUST_ALPHA;
  const puffs = [-1,1].map((dir,i)=>{
    const puff=createNode(root,"DustPuff_"+i,19,16,dir*5,0);
    ui.applyUiIcon("barnGroomPuff",puff);
    puff.addComponent(UIOpacity);
    puff.active=false;
    return puff;
  });

  const brush = createNode(root, "GroomBrush", 26, 26);
  ui.applyUiIcon("barnGroomBrush", brush);
  brush.active = false;
  const shine = createNode(root, "GroomShine", 48, 38);
  ui.applyUiIcon("barnGroomSpark",shine);
  shine.active = false;
  return { dirt, brush, shine, puffs, cleaning:false };
}

function playCowGroomEffects(effect: CowGroomEffects) {
  const { brush, shine, dirt, puffs } = effect;
  effect.cleaning=true;
  dirt.active=true;
  const fade=dirt.getComponent(UIOpacity)!;
  Tween.stopAllByTarget(fade);
  fade.opacity=DUST_ALPHA;
  const stroke = 0.24;
  const passes = 3;
  const duration = 2 * passes * stroke;
  tween(fade).bindNodeState(true).delay(stroke).to(duration-stroke,{opacity:0}).call(()=>{
    effect.cleaning=false;
    dirt.active=false;
    fade.opacity=DUST_ALPHA;
  }).start();
  puffs.forEach((puff,i)=>{
    const dir=i===0?-1:1;
    const opacity=puff.getComponent(UIOpacity)!;
    Tween.stopAllByTarget(puff);
    Tween.stopAllByTarget(opacity);
    puff.active=true;
    puff.setPosition(dir*4,1);
    opacity.opacity=0;
    const delay = (i === 0 ? 1.5 : 4.5) * stroke;
    tween(opacity).bindNodeState(true).delay(delay).to(.08,{opacity:205}).to(.26,{opacity:0}).start();
    tween(puff).bindNodeState(true).delay(delay).to(.36,{position:new Vec3(dir*18,14,0)})
      .call(()=>{puff.active=false;}).start();
  });
  Tween.stopAllByTarget(brush);
  Tween.stopAllByTarget(shine);
  shine.active = false;
  brush.active = true;
  brush.setPosition(-14, 7);
  const scrub = tween(brush).bindNodeState(true);
  for (let i = 0; i < passes; i++) {
    const y = 5 - i * 4;
    scrub.to(stroke, { position: new Vec3(13, y - 2, 0) }, { easing: "sineInOut" })
      .to(stroke, { position: new Vec3(-13, y, 0) }, { easing: "sineInOut" });
  }
  scrub
    .call(() => {
      brush.active = false;
      shine.active = true;
      shine.setScale(0.45, 0.45, 1);
      tween(shine).bindNodeState(true)
        .to(0.16, { scale: Vec3.ONE }, { easing: "backOut" })
        .to(0.25, { scale: new Vec3(0.55, 0.55, 1) }, { easing: "sineIn" })
        .call(() => { shine.active = false; })
        .start();
    })
    .start();
}

function makeCowDetail(ui: any, hud: Node, id: number, x: number): CowDetail {
  // The tags sit directly beneath their own cow, not in a shared selection row.
  const detail = createNode(hud, `BarnCowDetail_${id}`, CARD_W, 16, x, LIVESTOCK_HUD.detailY);
  const timeChip = createNode(detail, "CowTimeChip", 59, 15, -30, 0);
  const clock = createNode(timeChip, "CowClockIcon", 10, 10, -20, 0);
  paintOval(clock, 5, 5, new Color(255, 248, 221), new Color(175, 116, 56));
  const clockHour = createNode(clock, "HourHand", 1.2, 3.4, 0, 1.1);
  const clockMinute = createNode(clock, "MinuteHand", 2.9, 1.2, 1.1, 0);
  fillRoundRect(clockHour, 1.2, 3.4, 0.55, TEXT);
  fillRoundRect(clockMinute, 2.9, 1.2, 0.55, TEXT);
  const milk = createNode(timeChip, "CowReadyMilkIcon", 16, 16, MILK_ICON_X, 0);
  ui.applyUiIcon("barnMilkBottle", milk);
  const value = makeLabel(ui, timeChip, "", 10, 6, 0, 36, 13);
  value.node.name = "CowTimeValue";
  const timeSaved = makeLabel(ui, timeChip, "", 10, 6, 0, 36, 13);
  timeSaved.node.name = "CowCleaningTimeSaved";
  timeSaved.color = new Color(159, 81, 32);
  timeSaved.node.active = false;

  const feedChip = createNode(detail, "CowFeedChip", 59, 15, 30, 0);
  fillRoundRect(feedChip, 59, 15, 7, new Color(235, 235, 190, 228));
  strokeRoundRect(feedChip, 59, 15, 7, new Color(184, 169, 108), 0.8);
  const forage = createNode(feedChip, "CowFeedWheat", 15, 15, -17, 0);
  ui.applyUiIcon("sceneBarnWheat",forage);
  const feedValue = makeLabel(ui,feedChip,"",10,8,0,34,14);
  return { timeChip, clock, milk, value, timeSaved, feedValue };
}

function updateCowDetail(detail: CowDetail, production: CowProduction) {
  const ready = !!production?.ready;
  if (detail.wasReady !== ready) {
    detail.wasReady = ready;
    detail.clock.active = !ready;
    detail.milk.active = ready;
    drawLivestockTimeChip(detail.timeChip, 59, ready);
    detail.value.color = ready ? MILK_READY : TEXT;
  }
  const remaining = Math.max(0, Math.ceil(production?.remaining ?? 0));
  const value = ready
    ? `×${production?.count ?? 0}`
    : !production?.active ? "—" : remaining < 60
      ? `${remaining}秒`
      : `${Math.floor(remaining / 60)}:${("0" + remaining % 60).slice(-2)}`;
  if (detail.value.string !== value) detail.value.string = value;

  const fed = production?.active ? Math.min(3,production.feedCount || 0)+"/3" : "—";
  if (detail.feedValue.string !== fed) detail.feedValue.string = fed;
}

function playCowTimeSaved(detail: CowDetail, seconds: number) {
  const delta = detail.timeSaved.node;
  const countdown = detail.value.node;
  Tween.stopAllByTarget(delta);
  Tween.stopAllByTarget(countdown);
  detail.timeSaved.string = `−${seconds}秒`;
  countdown.active = false;
  delta.active = true;
  delta.setPosition(6, 0);
  delta.setScale(0.72, 0.72, 1);
  tween(delta).bindNodeState(true)
    .to(0.16, { scale: new Vec3(1.14, 1.14, 1), position: new Vec3(6, 2, 0) }, { easing: "quadOut" })
    .to(0.13, { scale: Vec3.ONE, position: new Vec3(6, 0, 0) }, { easing: "sineInOut" })
    .delay(0.42)
    .call(() => {
      if (!delta.isValid || !countdown.isValid) return;
      delta.active = false;
      countdown.active = true;
      countdown.setScale(0.9, 0.9, 1);
      tween(countdown).bindNodeState(true)
        .to(0.18, { scale: Vec3.ONE }, { easing: "backOut" })
        .start();
    })
    .start();
}

function paintBarnAction(view: ActionView, highlighted: boolean) {
  if (view.highlighted === highlighted) return;
  view.highlighted = highlighted;
  drawBarnActionButtonSurface(view.surface, ACTION_W, ACTION_H, highlighted);
}

function isCurrent(dialog: Node, room: BarnState) {
  return dialog.isValid && !(dialog as any).__closing &&
    room.ui.activeLivestockBuildingSlotId === room.buildingSlotId &&
    room.ui.dialogRoot?.getChildByName("LivestockDialog") === dialog;
}

function getProduction(room: BarnState, cowId: number): CowProduction {
  return LandSystem.getInstance().getLivestockSlotProduction(room.buildingSlotId, cowId);
}

export function barnPartnerName(id:number) { return COWS[id]?.name || "奶牛"; }

export function mountBarnRoom(
  ui: any,
  dialog: Node,
  buildingSlotId: number,
  showFeed: (cowId: number, cowName: string) => void,
) {
  // Draw in this order. Foreground is artwork only and must not claim touches.
  const actors = createNode(dialog, "BarnActors", FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  // Walls bound the outside; the rear crossbars sit behind each cow.
  const rearFence = createNode(actors, "BarnRearFence", FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  ui.applyUiIcon("barnRearFence", rearFence);
  COWS.forEach((cow, id) => {
    const actor = createNode(actors, `BarnCowActor_${id}`,
      SOURCE_W * FARM_BUILDING_DIALOG_WIDTH / 752, SOURCE_H * FARM_BUILDING_DIALOG_HEIGHT / 1359,
      interiorSourceXToDialog(cow.x), interiorSourceYToDialog(SOURCE_Y));
    ui.applyUiIcon(cow.icon, actor);
    // The contact shadow sits on the bedding just below the hoof line.
    const hay = createNode(actors,"BarnHireHay_"+id,103,69,
      interiorSourceXToDialog(cow.x),interiorSourceYToDialog(750));
    ui.applyUiIcon("barnHireHay",hay);
    if (id===1) hay.setScale(-1,1,1);
  });
  const grooming = COWS.map((_, id) =>
    createCowGroomEffects(ui, actors.getChildByName("BarnCowActor_"+id)!, id));
  // This layer is deliberately below BarnForegroundOccluders.
  const feedLayer = createNode(actors, "BarnFeedFlights", FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  const mouthAnchors = COWS.map((cow, id) => createNode(
    feedLayer, `BarnCowMouth_${id}`, 1, 1,
    interiorSourceXToDialog(cow.mouthX), interiorSourceYToDialog(cow.mouthY),
  ));
  const foreground = createNode(dialog, "BarnForegroundOccluders", FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  ui.applyUiIcon("barnForegroundFence", foreground);

  const interactions = createNode(dialog, "BarnInteractions", FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  COWS.forEach((cow, id) => {
    const hotspot = createNode(interactions, `BarnCowHotspot_${id}`, 112, 91,
      interiorSourceXToDialog(cow.x), interiorSourceYToDialog(COW_HOTSPOT_Y));
    onTap(hotspot, () => {
      const state=getProduction(room,id);
      if (!state?.active && !state?.ready) (dialog as any).__partnerMenu(id);
      else selectCow(id);
    });
  });
  const pointer = createNode(interactions, "BarnSelectedCowPointer", 27, 35);
  // Selection moves the anchor. Production refreshes never move or restart the animated child.
  const hand = createNode(pointer, "BarnPointerFloatArt", 27, 35, 0, 4);
  ui.applyUiIcon("barnCowSelectionPointer", hand);
  const float = tween(hand).bindNodeState(true).repeatForever(
    tween(hand)
      .to(0.56, { position: new Vec3(0, -4, 0) }, { easing: "sineInOut" })
      .to(0.56, { position: new Vec3(0, 4, 0) }, { easing: "sineInOut" }),
  );
  float.start();
  const left = interiorSourceXToDialog(BARN_HUD_SAFE.left);
  const right = interiorSourceXToDialog(BARN_HUD_SAFE.right);
  const top = interiorSourceYToDialog(BARN_HUD_SAFE.top);
  const bottom = interiorSourceYToDialog(BARN_HUD_SAFE.bottom);
  const hud = createNode(dialog, "BarnHUD", right - left, top - bottom, (left + right) / 2, LIVESTOCK_HUD.y);
  const views = COWS.map((cow, id) => {
    const card = createNode(hud, `BarnCowStatus_${id}`, CARD_W, CARD_H, id === 0 ? -65 : 65, LIVESTOCK_HUD.cardY);
    const medallion = createNode(card, "PortraitMedallion", 26, 26, -45, 0);
    const portrait = createNode(medallion, "CowPortrait", 22, 21);
    ui.applyUiIcon(cow.portrait, portrait);
    onTap(medallion, () => (dialog as any).__partnerMenu(id));
    const cleanMark = createNode(card, "CowCleanMark", 8, 8, -35, -9);
    paintOval(cleanMark, 4, 4, new Color(141, 172, 93), new Color(93, 131, 64), 1);
    const check = cleanMark.getComponent(Graphics)!;
    check.strokeColor = new Color(255, 248, 221);
    check.lineWidth = 1.1;
    check.moveTo(-1.9, 0);
    check.lineTo(-0.55, -1.3);
    check.lineTo(1.9, 1.15);
    check.stroke();
    makeLabel(ui, card, cow.name, 12, -13, 6, 34, 15);
    const badge = createNode(card, "StatusBadge", 43, 14, 33, 6);
    const status = makeLabel(ui, badge, "", 9, 0, 0, 41, 13);
    const track = createNode(card, "ProgressTrack", BAR_W, 5, 15, -9);
    onTap(card, () => {
      if (room.selected===id || !getProduction(room,id)?.active) (dialog as any).__partnerMenu(id);
      else selectCow(id);
    });
    const detail = makeCowDetail(ui, hud, id, card.position.x);
    bindTaskStylePressFeedback(detail.timeChip);
    onTap(detail.timeChip, () => {
      if (!isCurrent(dialog, room)) return;
      const land = LandSystem.getInstance();
      const progress = () => land.getLivestockSpeedUpProgress(buildingSlotId, id);
      if (progress() === null) return;
      showPastureProductionSpeedUp(ui, {
        title: "加速产奶 · " + cow.name,
        progress: () => (progress() ?? 1) * 100,
        complete: () => isCurrent(dialog, room) && land.finishLivestockProduction(buildingSlotId, id),
        refresh: () => { refreshBarnRoom(dialog); },
        successText: "牛奶已备好，请手动挤奶",
      });
    });
    return { card, medallion, cleanMark, grooming: grooming[id], badge, status, track, detail };
  });
  const set = lastSelections.get(ui) || new Map<number, number>();
  lastSelections.set(ui, set);
  const room: BarnState = {
    ui, buildingSlotId, selected: set.get(buildingSlotId) ?? 0,
    pointer, views, feedLayer, mouthAnchors, busy: false,
  };
  rooms.set(dialog, room);
  const stopRoomLoops = () => {
    float.stop();
  };
  dialog.on(Node.EventType.PARENT_CHANGED, () => {
    if (!dialog.parent) stopRoomLoops();
  });
  dialog.once(Node.EventType.NODE_DESTROYED, stopRoomLoops);

  const addAction = (
    name: string, label: string, iconKey: string,
    x: number, callback: () => void,
  ) => {
    const n = createNode(hud, name, ACTION_W, ACTION_H, x, LIVESTOCK_HUD.actionY);
    const surface = createNode(n, "ActionSurface", ACTION_W, ACTION_H);
    const icon = createNode(surface, "ActionIcon", 22, 22, ACTION_ICON_X, 0);
    const view: ActionView = { surface };
    paintBarnAction(view, false);
    ui.applyUiIcon(iconKey, icon);
    makeLabel(ui, surface, label, 11, 10, 0, 30, 17);
    bindTaskStylePressFeedback(n, surface);
    onTap(n, () => { if (isCurrent(dialog, room)) callback(); });
    return view;
  };
  addAction("BarnFeed", "投喂", "sceneBarnWheat", -99, () => {
    const cow = room.selected;
    const p = getProduction(room, cow);
    if (!p?.active) { ui.toast("请先雇佣或续约奶牛"); return; }
    if (p.ready) { ui.toast("牛奶已可收获"); return; }
    if ((p.feedCount || 0) >= 3) { ui.toast("本轮已投喂 3 次"); return; }
    const stock = InventorySystem.getInstance();
    if (!LIVESTOCK_FEEDS.some((feed) => stock.hasItems(feed.itemId, 1))) {
      ui.toast("背包暂无可用饲料");
      return;
    }
    showFeed(cow, COWS[cow].name);
  });
  room.milkAction = addAction("BarnMilk", "挤奶", "barnMilkGrip", -33,
    () => collectBarnMilk(dialog, room, [room.selected]));
  room.collectAction = addAction("BarnCollectAll", "全收", "pastureCollect", 33,
    () => collectBarnMilk(dialog, room, [0, 1]));
  room.groomAction = addAction("BarnGroom", "清洁", "barnGroomBrush", 99, () => {
    const id = room.selected;
    if (room.views[id].grooming.cleaning) return;
    const land = LandSystem.getInstance();
    const seconds = land.groomLivestockCow(buildingSlotId, id);
    if (seconds <= 0) {
      const state = getProduction(room, id);
      ui.toast(state?.cleanedThisCycle ? `${COWS[id].name}本轮已经清洁`
        : state?.ready ? "请先收奶，下一轮再清洁" : "当前牛位不可清洁");
      return;
    }
    playCowGroomEffects(room.views[id].grooming);
    refreshBarnRoom(dialog);
    playCowTimeSaved(room.views[id].detail, seconds);
    ui.toast(`正在给${COWS[id].name}刷毛，产奶缩短 ${seconds} 秒`);
  });
  refreshBarnRoom(dialog);

  function selectCow(id: number) {
    if (!isCurrent(dialog, room) || room.selected === id) return;
    room.selected = id;
    set.set(buildingSlotId, id);
    refreshBarnRoom(dialog);
  }
}

function barnFeedPoint(start: Vec3, end: Vec3, t: number): Vec3 {
  const other = 1 - t;
  const controlX = start.x + (end.x - start.x) * 0.56;
  const controlY = Math.max(start.y, end.y) + 60;
  return new Vec3(
    other * other * start.x + 2 * other * t * controlX + t * t * end.x,
    other * other * start.y + 2 * other * t * controlY + t * t * end.y,
    0,
  );
}

export function playBarnFeedFlight(
  dialog: Node,
  buildingSlotId: number,
  cowId: number,
  itemId: string,
  worldOrigin?: Vec3,
): boolean {
  const room = rooms.get(dialog);
  if (!room || room.buildingSlotId !== buildingSlotId || !isCurrent(dialog, room)) return false;
  const mouth = room.mouthAnchors[cowId];
  if (!mouth?.isValid || !room.feedLayer.isValid) return false;
  const transform = room.feedLayer.getComponent(UITransform)!;
  const end = transform.convertToNodeSpaceAR(mouth.worldPosition);
  const start = worldOrigin
    ? transform.convertToNodeSpaceAR(worldOrigin)
    : new Vec3(0, end.y - 50, 0);
  const crop: Node = room.ui.createItemIcon(itemId, 34, true);
  crop.name = `BarnFeedCrop_${cowId}`;
  room.feedLayer.addChild(crop);
  crop.setPosition(start);
  crop.setScale(0.72, 0.72, 1);
  tween(crop).bindNodeState(true)
    .to(0.10, { scale: Vec3.ONE }, { easing: "quadOut" })
    .to(0.57, { scale: new Vec3(0.27, 0.27, 1) }, {
      easing: "sineInOut",
      onUpdate: (_target, ratio) => {
        if (crop.isValid) crop.setPosition(barnFeedPoint(start, end, ratio ?? 0));
      },
    })
    .call(() => {
      if (!crop.isValid) return;
      crop.setPosition(end);
      crop.destroy();
      if (!isCurrent(dialog, room)) return;
      const bite = createNode(room.feedLayer, "BarnFeedBite", 16, 12, end.x, end.y);
      [-4, 0, 4].forEach((x, i) => {
        const crumb = createNode(bite, `FeedCrumb_${i}`, 3, 3, x, i === 1 ? 4 : 0);
        paintOval(crumb, 1.5, 1.5, new Color(255, 225, 127));
      });
      tween(bite).bindNodeState(true)
        .to(0.18, { position: new Vec3(end.x, end.y + 9, 0), scale: new Vec3(0.45, 0.45, 1) })
        .call(() => bite.destroy())
        .start();
    })
    .start();
  return true;
}

export function refreshBarnRoom(dialog: Node): boolean {
  const room = rooms.get(dialog);
  if (!room) return false;
  if (!isCurrent(dialog, room)) return true;
  const selected = COWS[room.selected];
  const targetX = interiorSourceXToDialog(selected.headX);
  const targetY = interiorSourceYToDialog(COW_POINTER_Y);
  if (room.pointer.position.x !== targetX || room.pointer.position.y !== targetY) {
    room.pointer.setPosition(targetX, targetY);
  }
  let selectedProduction: CowProduction = null;
  let anyReady = false;
  room.views.forEach((view, index) => {
    const p = getProduction(room, index);
    const active = index === room.selected;
    updateCowDetail(view.detail, p);
    anyReady ||= !!p?.ready;
    if (active) selectedProduction = p;
    const clean = !!p?.cleanedThisCycle;
    view.cleanMark.active = clean;
    const actor = dialog.getChildByName("BarnActors")?.getChildByName("BarnCowActor_"+index);
    const hay = dialog.getChildByName("BarnActors")?.getChildByName("BarnHireHay_"+index);
    if (actor) {
      actor.active = !!p?.hiredUntil;
      syncPartnerRest(actor, !!p?.hiredUntil && !p.active, "cow", index === 0 ? 1 : -1);
    }
    if (hay) hay.active=!p?.hiredUntil;
    if (active) room.pointer.active=!!p?.hiredUntil;
    const expiring=!!p?.active && p.hiredUntil-Date.now()<21600000;
    view.grooming.dirt.active = !!p?.active && (!clean || view.grooming.cleaning);
    const key = [active,p?.ready,p?.active,!!p?.hiredUntil,expiring].join("/");
    if (view.key !== key) {
      view.key = key;
      drawLivestockStatusCard(view.card, CARD_W, active ? "selected" : "idle");
      drawLivestockPortrait(view.medallion, active);
      fillRoundRect(view.badge, 43, 14, 7, p?.ready ? new Color(250, 206, 113) : new Color(234, 235, 190));
      view.status.string = p?.ready ? "可收牛奶" : p?.active ? "产奶中" : p?.hiredUntil ? "休息中" : "待雇佣";
      view.status.color = expiring ? new Color(207,85,12) : p?.ready ? MILK_READY : MUTED;
    }
    const percent = Math.round(productionRatio(p) * 100);
    const progressKey = `${percent}/${Number(!!p?.ready)}`;
    if (view.progressKey === progressKey) return;
    view.progressKey = progressKey;
    setImageProgress(view.track, BAR_W, 5, percent / 100, p?.ready ? "gold" : "green", "ProgressFill");
  });
  const p = selectedProduction as CowProduction;
  if (room.milkAction) {
    // The single-milk button acts on the selected cow, not any ready cow.
    paintBarnAction(room.milkAction, !!p?.ready);
  }
  if (room.collectAction) paintBarnAction(room.collectAction, anyReady);
  if (room.groomAction) paintBarnAction(room.groomAction, !!p?.cleanedThisCycle);
  return true;
}

function collectBarnMilk(dialog: Node, room: BarnState, ids: number[]) {
  if (room.busy) return;
  const land = LandSystem.getInstance();
  const inventory = InventorySystem.getInstance();
  const ready: Array<{ id: number; itemId: string; count: number; origin: Vec3 }> = [];
  for (const id of ids) {
    const p = getProduction(room, id);
    if (p?.ready) ready.push({
      id, itemId: p.itemId, count: p.count,
      // Capture the ready badge's location before collecting resets it.
      origin: room.views[id].detail.milk.worldPosition.clone(),
    });
  }
  if (!ready.length) { room.ui.toast("暂时没有可收的牛奶"); return; }
  if (!inventory.canAddItems(ready)) { room.ui.toast("背包空间不足"); return; }
  room.busy = true;
  const rewards: Array<{ itemId: string; count: number; origin: Vec3 }> = [];
  try {
    inventory.runBatch(() => {
      for (const cow of ready) {
        const product = land.collectLivestockSlotProduct(room.buildingSlotId, cow.id);
        if (product && inventory.addItem(product.itemId, product.count)) {
          rewards.push({ ...product, origin: cow.origin });
        }
      }
    });
  } finally {
    room.busy = false;
  }
  refreshBarnRoom(dialog);
  let count = 0;
  let animated = false;
  for (const reward of rewards) {
    count += reward.count;
    animated = animateItemToInventory(room.ui, reward.itemId, reward.count, reward.origin) || animated;
  }
  if (count && !animated) room.ui.toast(`收获牛奶 ×${count}`);
}
