import { Button, Color, Graphics, Label, Node, tween, UITransform, Vec3 } from "cc";
import { LandSystem } from "../../../systems/LandSystem";
import { showPastureProductionSpeedUp } from "../farm/MainUICropSpeedUp";
import { setImageProgress, bindTaskStylePressFeedback, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import { FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT, FARM_BUILDING_SOURCE_HEIGHT, interiorSourceXToDialog, interiorSourceYToDialog } from "../farm/MainUILandShared";
import { syncPartnerRest, drawBarnActionButtonSurface, drawLivestockPortrait, drawLivestockStatusCard, drawLivestockTimeChip, LIVESTOCK_HUD } from "./MainUIRoomControls";

const NESTS = [
  { x: 187, floorY: 730, name: "小白", art: "chickenHenWhite" },
  { x: 377, floorY: 730, name: "小麦", art: "chickenHenBuff" },
  { x: 568, floorY: 730, name: "栗栗", art: "chickenHenRed" },
] as const;

export function getChickenMemberPreview(id: number): (typeof NESTS)[number] | undefined {
  return NESTS[id];
}

const AMBER = new Color(109, 60, 29);
const READY = new Color(163, 85, 27);
const MUTED = new Color(156, 111, 69);
const BAR_W = 55;
const TIME_W = 46;
const ACTION_H = LIVESTOCK_HUD.actionHeight;
const EGG_CAPACITY = 5; // Existing chicken cycle is five installments, not five eggs per tap.
const WIDTH = FARM_BUILDING_DIALOG_WIDTH;
const HEIGHT = FARM_BUILDING_DIALOG_HEIGHT;
const CARD_W = 88;
const CARD_STEP = 94;
// Keep the ends of the action row aligned with the three status cards.
const HUD_W = CARD_W + 2 * CARD_STEP;
const ACTION_GAP = 12;
const ACTION_W = (HUD_W - ACTION_GAP) / 2;
const ACTION_X = (ACTION_W + ACTION_GAP) / 2;
const COOP_FUNCTIONAL_TOP = 650;
const COOP_FOREGROUND_TOP = 720;
const STANDING_SIZE = 80;
const HEN_FOOT_OFFSET = 35;
// Waiting feet sit on the boards, behind the two floor troughs.
const WAITING_FOOT_Y = [415, 415, 413] as const;
const floorActorY = (footY: number) => HEIGHT / 2 - footY + HEN_FOOT_OFFSET;
// Keep the egg row just inside the front straw lip at y=332 for every count.
const BROODING_DISPLAY_CENTER_Y = 298.5;
const BROODING_DISPLAY_W = 76;
const BROODING_DISPLAY_H = 67;

type Production = ReturnType<LandSystem["getLivestockSlotProduction"]>;
type Actions = {
  collectAll: (source: Node) => void;
  collect: (id: number, source: Node) => void;
};
type NestView = {
  anchor: Node; hen: Node; henTap: Node; nestX: number; occupiedX: number; nestY: number;
  card: Node; medallion: Node; portrait: Node; emptyNest: Node; name: Label; badge: Node;
  status: Label; timeChip: Node; detail: Label; price: Label; clock: Node; eggIcon: Node; tally: Label;
  progress: Node; signature?: string; styleKey?: string; clutchCount?: number; isBrooding?: boolean;
};
type Action = { root: Node; hit: Button; surface: Node; label: Label; key?: string };
type Coop = { ui: any; buildingId: number; controls: Actions; views: NestView[]; selected: number;
  pointer: Node; collectAll: Action; collect: Action; nextRefresh: number;
  actors: Node; arrivalLayer: Node; arrivingId?: number };
const rooms = new WeakMap<Node, Coop>();

function node(parent: Node, name: string, w: number, h: number, x = 0, y = 0) {
  const n = new Node(name);
  n.addComponent(UITransform).setContentSize(w, h);
  n.setPosition(x, y);
  parent.addChild(n);
  return n;
}

function art(ui: any, parent: Node, name: string, key: string, w: number, h: number, x = 0, y = 0) {
  const n = node(parent, name, w, h, x, y);
  ui.applyUiIcon(key, n);
  return n;
}

function text(ui: any, parent: Node, name: string, words: string, size: number, x: number, y: number, w: number) {
  const n: Node = ui.makeLabel(words, size, AMBER, true, x, y, w, 15);
  n.name = name;
  parent.addChild(n);
  return n.getComponent(Label)!;
}

function tap(n: Node, callback: () => void) {
  const button = n.addComponent(Button);
  n.on(Node.EventType.TOUCH_END, (e: any) => {
    e?.stopPropagation?.();
    if (button.interactable) callback();
  });
  return button;
}

function addAction(ui: any, hud: Node, name: string, icon: Node, x: number, y: number, onTap: () => void): Action {
  const root = node(hud, name, ACTION_W, ACTION_H, x, y);
  const surface = node(root, "ActionSurface", ACTION_W, ACTION_H);
  icon.setPosition(-22, 0);
  surface.addChild(icon);
  const label = text(ui, surface, "Caption", "", 11, 15, 0, 60);
  const hit = tap(root, onTap);
  bindTaskStylePressFeedback(root, surface);
  return { root, hit, surface, label };
}

function setAction(action: Action, caption: string, enabled: boolean, ready: boolean) {
  const key = caption + ":" + enabled + ":" + ready;
  if (action.key === key) return;
  action.key = key;
  action.label.string = caption;
  action.label.color = enabled ? AMBER : MUTED;
  action.hit.interactable = enabled;
  drawBarnActionButtonSurface(action.surface, ACTION_W, ACTION_H, ready);
}

function slotState(room: Coop, id: number): Production {
  if (room.arrivingId === id) return null;
  return LandSystem.getInstance().getLivestockSlotProduction(room.buildingId, id);
}

function syncNestPaint(ui: any, nest: Pick<NestView, "hen" | "clutchCount">, id: number, count: number) {
  const next = Math.max(0, Math.min(EGG_CAPACITY, count));
  if (nest.clutchCount === next) return;
  nest.clutchCount = next;
  ui.applyUiIcon(`chickenNestPaint${id}_${next}`, nest.hen);
}

function updateCard(room: Coop, id: number, state: Production) {
  const v = room.views[id];
  const count = state?.producedCount || 0;
  const seconds = state?.remaining || 0;
  const selected = room.selected === id;
  const arriving = room.arrivingId === id;
  const waiting = !!state && !state.hiredUntil;
  const canJoin = waiting;
  const expiring = !!state?.active && state.hiredUntil - Date.now() < 21600000;
  const ready = !!state?.ready;
  const styleKey = [!!state, selected, canJoin, ready, arriving, expiring, state?.active, !!state?.hiredUntil].join(":");
  if (v.styleKey !== styleKey) {
    v.styleKey = styleKey;
    // The floor is the invitation state, never a production state.
    const showHen = !!state?.hiredUntil || canJoin || arriving;
    if (v.hen.active !== showHen) v.hen.active = showHen;
    v.henTap.active = canJoin;
    if (showHen && !arriving) {
      const brooding = !!state?.hiredUntil;
      const layer = brooding ? room.actors : room.arrivalLayer;
      const x = brooding ? v.occupiedX : v.nestX;
      const y = brooding ? HEIGHT / 2 - BROODING_DISPLAY_CENTER_Y : floorActorY(WAITING_FOOT_Y[id]);
      // Change pose only on entry/exit, independent of clutch size or timers.
      if (v.isBrooding !== brooding) {
        v.isBrooding = brooding;
        v.hen.getComponent(UITransform)!.setContentSize(
          brooding ? BROODING_DISPLAY_W : STANDING_SIZE,
          brooding ? BROODING_DISPLAY_H : STANDING_SIZE,
        );
        if (!brooding) {
          v.clutchCount = undefined;
          room.ui.applyUiIcon(NESTS[id].art, v.hen);
        }
      }
      if (v.hen.parent !== layer) v.hen.setParent(layer);
      if (v.hen.position.x !== x || v.hen.position.y !== y) v.hen.setPosition(x, y);
    }

    const showPortrait = showHen;
    if (v.portrait.active !== showPortrait) v.portrait.active = showPortrait;
    if (v.emptyNest.active === showPortrait) v.emptyNest.active = !showPortrait;
    v.timeChip.active = !!state?.hiredUntil;
    v.price.node.active = !state?.hiredUntil;
    drawLivestockTimeChip(v.timeChip, TIME_W, ready);
    v.eggIcon.active = !!state?.hiredUntil;
    if (v.tally.node.parent) v.tally.node.parent.active = !!state?.hiredUntil;
    drawLivestockStatusCard(v.card, CARD_W, !state ? "locked" : selected ? "selected" : "idle");
    drawLivestockPortrait(v.medallion, selected && !!state);
    v.name.string = NESTS[id].name;
    v.status.string = arriving ? "入住中" : canJoin ? "可雇佣" : ready ? "可收蛋" : state?.active ? "产蛋中" : "休息中";
    v.status.color = expiring ? new Color(207,85,12) : ready ? READY : MUTED;
    fillRoundRect(v.badge, 33, 14, 7, ready ? new Color(250, 206, 113) :
      canJoin ? new Color(250, 226, 177) : state ? new Color(234, 235, 190) : new Color(233, 219, 191));
  }

  const key = [styleKey, count, seconds].join(":");
  if (v.signature === key) return;
  v.signature = key;
  syncPartnerRest(v.hen, !arriving && !!state?.hiredUntil && !state.active, "hen", id === 2 ? -1 : 1);
  if (state?.hiredUntil) syncNestPaint(room.ui, v, id, count);
  if (state?.hiredUntil) {
    const full = count >= EGG_CAPACITY;
    v.clock.active = !full && state.active;
    v.detail.string = full ? "已满" : !state.active ? "—" : seconds < 60 ? seconds + " 秒" :
      Math.floor(seconds/60)+":"+("0"+seconds%60).slice(-2);
    v.detail.node.setPosition(full ? 0 : 6, 0);
    v.detail.color = ready ? READY : AMBER;
  } else {
    v.price.string = arriving ? NESTS[id].name + "正在入住" : "点击雇佣";
  }
  v.tally.string = state ? count + "/" + EGG_CAPACITY : "";
  const ratio = !state ? 0 : count === EGG_CAPACITY ? 1
    : 1 - seconds / (state.duration / EGG_CAPACITY);
  setImageProgress(v.progress, BAR_W, 5, ratio, ready ? "gold" : "green", "ProgressFill");
}

function handleSelectCard(dialog: Node, room: Coop, id: number) {
  if (!dialog.isValid || (dialog as any).__closing) return;
  const state = slotState(room,id);
  if (room.arrivingId !== undefined || !state) return;
  if (!state.hiredUntil) { (dialog as any).__partnerMenu(id); return; }
  room.selected = id;
  refreshChickenRoom(dialog, true);
}

function architectureBand(ui: any, dialog: Node, name: string, key: string, top: number, bottom: number) {
  // Adjacent bands share source edges; the front band masks the actor feet.
  return art(ui, dialog, name, key, WIDTH, HEIGHT * (bottom - top) / FARM_BUILDING_SOURCE_HEIGHT,
    0, interiorSourceYToDialog((top + bottom) / 2));
}

export function mountChickenRoom(ui: any, dialog: Node, buildingId: number, controls: Actions) {
  architectureBand(ui, dialog, "CoopArchitectureBack", "chickenCoopBackBand", 0, COOP_FUNCTIONAL_TOP);
  architectureBand(ui, dialog, "CoopFunctionalSet", "chickenCoopNestBand", COOP_FUNCTIONAL_TOP, COOP_FOREGROUND_TOP);
  architectureBand(ui, dialog, "CoopForegroundOccluders", "chickenCoopFrontBand", COOP_FOREGROUND_TOP, FARM_BUILDING_SOURCE_HEIGHT);
  // The approved frames already include the lip cut, so don't clip them twice.
  const actors = node(dialog, "CoopActorsAndState", WIDTH, HEIGHT);
  const arrivalLayer = node(dialog, "CoopArrivalFloor", WIDTH, HEIGHT);
  const markers = node(dialog, "CoopInteractionMarkers", WIDTH, HEIGHT);
  const hud = node(dialog, "CoopInteractionAndHUD", HUD_W, 106, 0, LIVESTOCK_HUD.y);
  const pointer = node(markers, "CoopSelectedPointer", 15, 18);
  const cursor = art(ui, pointer, "CoopPointerArt", "chickenSelectionPointer", 15, 18);
  tween(cursor).bindNodeState(true).repeatForever(tween<Node>()
    .to(0.48, { position: new Vec3(0, 4, 0) }, { easing: "sineInOut" })
    .to(0.48, { position: Vec3.ZERO }, { easing: "sineInOut" })).start();
  const views = NESTS.map((nest, id) => {
    const x = interiorSourceXToDialog(nest.x);
    const y = interiorSourceYToDialog(nest.floorY);
    const nestY = y + HEN_FOOT_OFFSET;
    const occupiedX = x;
    const hen = art(ui, actors, `CoopHen_${id}`, nest.art, STANDING_SIZE, STANDING_SIZE, occupiedX, nestY);
    const eggOrigin = node(markers, `CoopEggOrigin_${id}`, 1, 1, x, interiorSourceYToDialog(708));
    const henTap = node(markers, `CoopHenTap_${id}`, 50, 52, x, floorActorY(WAITING_FOOT_Y[id]));
    henTap.active = false;
    tap(henTap, () => {
      if (henTap.active) handleSelectCard(dialog, room, id);
    });
    const anchor = node(markers, `CoopNestTap_${id}`, 82, 76, x, y + 24);
    tap(anchor, () => {
      if ((dialog as any).__closing) return;
      const state = slotState(room, id);
      handleSelectCard(dialog, room, id);
      if (state?.ready) room.controls.collect(id, eggOrigin);
      else if (state?.hiredUntil && !state.active) (dialog as any).__partnerMenu(id);
    });
    const cx = (id - 1) * CARD_STEP;
    const card = node(hud, "CoopCard_" + id, CARD_W, LIVESTOCK_HUD.cardHeight, cx, LIVESTOCK_HUD.cardY);
    const medallion = node(card, "PortraitMedallion", 26, 26, -28, 0);
    const portrait = art(ui, medallion, "HenPortrait", nest.art, 23, 23);
    const emptyNest = art(ui, medallion, "EmptyNest", "chickenEmptyStrawNest", 22, 13);
    tap(medallion, () => {
      if (room.arrivingId !== undefined) return;
      if (slotState(room,id)) (dialog as any).__partnerMenu(id);
      else handleSelectCard(dialog,room,id);
    });
    const name = text(ui, card, "HenName", "", 9, -5, 6, 25);
    const badge = node(card, "StatusBadge", 33, 14, 25, 6);
    const status = text(ui, badge, "Status", "", 8, 0, 0, 33);
    const track = node(card, "ProgressTrack", BAR_W, 5, 12, -9);
    const progress = track;
    tap(card, () => {
      if (room.arrivingId !== undefined) return;
      const state=slotState(room,id);
      if (state?.hiredUntil && (room.selected===id || !state.active)) {
        (dialog as any).__partnerMenu(id);
      } else handleSelectCard(dialog,room,id);
    });
    bindTaskStylePressFeedback(card);

    const detailRow = node(hud, "CoopDetail_" + id, 84, 15, cx, LIVESTOCK_HUD.detailY);
    const price = text(ui, detailRow, "CoopExpansionPrice", "", 9, 0, 0, CARD_W);
    const time = node(detailRow, "TimeChip", TIME_W, 15, -18, 0);
    const clock = node(time, "ClockIcon", 10, 10, -15, 0);
    const icon = clock.addComponent(Graphics);
    icon.fillColor = new Color(255, 248, 221);
    icon.circle(0, 0, 4.5);
    icon.fill();
    icon.strokeColor = MUTED;
    icon.lineWidth = 0.8;
    icon.circle(0, 0, 4.5);
    icon.stroke();
    icon.moveTo(0, 2);
    icon.lineTo(0, 0);
    icon.lineTo(2, 0);
    icon.stroke();
    const detail = text(ui, time, "TimeValue", "", 9, 6, 0, 46);
    bindTaskStylePressFeedback(time);
    tap(time, () => {
      const current = () => dialog.isValid && !(dialog as any).__closing &&
        ui.dialogRoot.getChildByName("LivestockDialog") === dialog;
      const land = LandSystem.getInstance();
      const progress = () => land.getLivestockSpeedUpProgress(buildingId, id);
      if (!current() || progress() === null) return;
      showPastureProductionSpeedUp(ui, {
        title: "加速下枚蛋 · " + nest.name,
        progress: () => (progress() ?? 1) * 100,
        complete: () => current() && land.finishLivestockProduction(buildingId, id),
        refresh: () => { refreshChickenRoom(dialog, true); },
        successText: "已加速产生下一枚蛋",
      });
    });
    const tallyChip = node(detailRow, "EggChip", 32, 15, 24, 0);
    fillRoundRect(tallyChip, 32, 15, 7, new Color(235, 235, 190, 228));
    strokeRoundRect(tallyChip, 32, 15, 7, new Color(184, 169, 108), 0.8);
    const eggIcon = art(ui, tallyChip, "ReadyEgg", "coopEgg", 10, 10, -9, 0);
    const tally = text(ui, tallyChip, "EggValue", "", 9, 5, 0, 19);
    return { anchor: eggOrigin, hen, henTap, nestX: x, occupiedX, nestY, card, medallion, portrait, emptyNest,
      name, badge, status, timeChip: time, detail, price, clock, eggIcon, tally, progress };
  });
  const eggBasket = new Node("CoopCollectAllBasket");
  eggBasket.addComponent(UITransform).setContentSize(24, 22);
  ui.applyUiIcon("chickenCollectAllBasket", eggBasket);
  const collectAll = addAction(ui, hud, "CoopCollectAll", eggBasket, ACTION_X, LIVESTOCK_HUD.actionY, () => {
    room.controls.collectAll(collectAll.root);
  });
  const singleEgg = new Node("CollectEgg");
  singleEgg.addComponent(UITransform).setContentSize(19, 19);
  ui.applyUiIcon("coopEgg", singleEgg);
  const collect = addAction(ui, hud, "CoopCollect", singleEgg, -ACTION_X, LIVESTOCK_HUD.actionY, () => {
    if (slotState(room, room.selected)?.ready) room.controls.collect(room.selected, views[room.selected].anchor);
  });
  const room: Coop = { ui, buildingId, controls, views, selected: 0, pointer, collectAll, collect, nextRefresh: 0, actors, arrivalLayer };
  rooms.set(dialog, room);
  refreshChickenRoom(dialog, true);
}

// Short approach from the waiting spot directly in front of this nest.
const walkSteps = [[0.16, 402], [0.17, 388], [0.14, 377]] as const;
const jumpRise = 0.24;
const jumpFall = 0.19;

export function playChickenMemberArrival(dialog: Node | null, id: number, register: (delayMs: number) => boolean): boolean {
  const room = dialog && rooms.get(dialog);
  const nest = getChickenMemberPreview(id);
  if (!dialog || !room || !nest || !dialog.isValid || (dialog as any).__closing ||
      room.arrivingId !== undefined ||
      room.ui.dialogRoot.getChildByName("LivestockDialog") !== dialog) return false;
  room.arrivingId = id; // Land emits a synchronous slot refresh on unlock.
  const travel = walkSteps.reduce((sum, [duration]) => sum + duration, jumpRise + jumpFall);
  // Persist a short fallback start time before moving, so closing mid-entry
  // never loses a paid member or requires replaying an animation.
  if (!register(Math.ceil(travel * 1000) + 220)) {
    room.arrivingId = undefined;
    refreshChickenRoom(dialog, true);
    return false;
  }
  refreshChickenRoom(dialog, true);
  const { hen: actor, nestX, occupiedX, nestY } = room.views[id];
  const movement = tween(actor).bindNodeState(true);
  walkSteps.forEach(([duration, footY], index) => {
    movement.to(duration, {
      position: new Vec3(nestX, floorActorY(footY) + (index % 2 ? 0 : 2), 0),
      angle: index % 2 ? 2 : -2,
    }, { easing: "sineInOut" });
  });
  movement
    .to(jumpRise, { position: new Vec3(occupiedX, nestY + 26, 0), angle: 0 }, { easing: "quadOut" })
    .call(() => {
      if (actor.isValid) actor.setParent(room.actors);
    })
    .to(jumpFall, { position: new Vec3(occupiedX, nestY, 0) }, { easing: "quadIn" })
    .call(() => {
      if (!actor.isValid || !dialog.isValid || (dialog as any).__closing ||
          room.ui.dialogRoot.getChildByName("LivestockDialog") !== dialog) return;
      room.arrivingId = undefined;
      LandSystem.getInstance().startChickenMemberProduction(room.buildingId, id);
      refreshChickenRoom(dialog, true);
      room.ui.toast(nest.name + "已入住");
    })
    .start();
  return true;
}

export function refreshChickenRoom(dialog: Node, immediate = false): boolean {
  const room = rooms.get(dialog);
  if (!room) return false;
  if (!dialog.isValid || (dialog as any).__closing) return true;
  const now = Date.now();
  if (!immediate && now < room.nextRefresh) return true;
  room.nextRefresh = now + 500;
  room.views.forEach((_, id) => updateCard(room, id, slotState(room, id)));
  const nest = NESTS[room.selected];
  const state = slotState(room, room.selected);
  room.pointer.active = !!state?.hiredUntil;
  const x = interiorSourceXToDialog(nest.x);
  const y = interiorSourceYToDialog(nest.floorY) + 71;
  if (room.pointer.position.x !== x || room.pointer.position.y !== y) room.pointer.setPosition(x, y);
  const anyReady = room.views.some((_, id) => !!slotState(room, id)?.ready);
  setAction(room.collectAll, "全窝收蛋", anyReady, anyReady);
  const count = state?.producedCount || 0;
  setAction(room.collect, "收蛋", count > 0, count > 0);
  return true;
}
