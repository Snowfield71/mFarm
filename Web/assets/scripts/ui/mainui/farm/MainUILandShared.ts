/** Extracted from MainUILand.ts; preserves the original gameplay behavior. */
import {
  Button,
  Color,
  Graphics,
  Label,
  LabelOutline,
  Mask,
  Node,
  ScrollView,
  Tween,
  UIOpacity,
  UITransform,
  Vec2,
  Vec3,
  tween,
  view,
} from "cc";
import { Design, GameValues } from "../../../config/GameConfig";
import { EventManager } from "../../../core/EventManager";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { LandBlock, LandSystem } from "../../../systems/LandSystem";
import {
  getItem,
  getPlantableCrops,
  ITEM_DB,
  ItemCategory,
  ItemDef,
} from "../../../config/ItemConfig";
import {
  bindTaskStylePressFeedback,
  fillRect,
  fillRoundRect,
  strokeRoundRect,
} from "../../utils/UIDraw";
import {
  ENFORCE_FARM_SEASON_RESTRICTION,
  getSeasonInfo,
  isSeasonAllowed,
} from "../../../config/SeasonConfig";
import { animateItemToInventory } from "../shared/MainUIRewardAnimation";



export type LivestockBuildingId = "chickenCoop" | "barn";

export type ProductionSceneBuildingId = "garden" | "beehive";

export const FARM_BUILDING_SOURCE_WIDTH = 752;

export const FARM_BUILDING_SOURCE_HEIGHT = 1359;

export const FARM_BUILDING_DIALOG_WIDTH = 336;

export const FARM_BUILDING_DIALOG_HEIGHT = 602;

// Coordinates from the upper-left of every 752 x 1359 room image.
export const FARM_BUILDING_INTERIOR_CHROME = {
  title: { x: 376, y: 90 },
  flower: { x: 104, y: 123 },
  close: { x: 648, y: 123 },
} as const;

export const FARM_BUILDING_BOTTOM_PANEL_CENTER_SOURCE_Y = 1180;


export function interiorSourceXToDialog(sourceX: number): number {
  return (
    (sourceX - FARM_BUILDING_SOURCE_WIDTH / 2) *
    (FARM_BUILDING_DIALOG_WIDTH / FARM_BUILDING_SOURCE_WIDTH)
  );
}


export function interiorSourceYToDialog(sourceY: number): number {
  return (
    (FARM_BUILDING_SOURCE_HEIGHT / 2 - sourceY) *
    (FARM_BUILDING_DIALOG_HEIGHT / FARM_BUILDING_SOURCE_HEIGHT)
  );
}


export const FARM_BUILDING_DIALOG_TITLE_X = interiorSourceXToDialog(FARM_BUILDING_INTERIOR_CHROME.title.x);
export const FARM_BUILDING_DIALOG_TITLE_Y = interiorSourceYToDialog(FARM_BUILDING_INTERIOR_CHROME.title.y);
export const FARM_BUILDING_DIALOG_CLOSE = {
  x: interiorSourceXToDialog(FARM_BUILDING_INTERIOR_CHROME.close.x),
  y: interiorSourceYToDialog(FARM_BUILDING_INTERIOR_CHROME.close.y),
} as const;

/** Anchor all room titles at the measured centre of the blank plaque. */
export function createFarmBuildingRoomTitle(
  ui: {
    makeLabel(text: string, size: number, color: Color, bold: boolean, x: number, y: number, w: number, h: number): Node;
    applyUiIcon(name: string, node: Node): void;
  },
  name: string,
  text: string,
  level = 1,
): Node {
  const root = new Node(name);
  root.addComponent(UITransform).setContentSize(226, 48);
  root.setPosition(FARM_BUILDING_DIALOG_TITLE_X, FARM_BUILDING_DIALOG_TITLE_Y);
  const shadow = ui.makeLabel(text, 27, new Color(86, 40, 24, 150), true, 0, -3, 226, 48);
  shadow.getComponent(Label)!.lineHeight = 34;
  root.addChild(shadow);
  const face = ui.makeLabel(text, 27, new Color(88, 45, 24), true, 0, 0, 226, 48);
  face.getComponent(Label)!.lineHeight = 34;
  const outline = face.addComponent(LabelOutline);
  outline.color = new Color(255, 246, 225, 255);
  outline.width = 4;
  root.addChild(face);
  // The same fixed hit area works for the basic and wheat-trimmed flowers.
  const flower = new Node("FacilityFlower");
  const anchor = FARM_BUILDING_INTERIOR_CHROME.flower;
  flower.addComponent(UITransform).setContentSize(76, 76);
  flower.setPosition(interiorSourceXToDialog(anchor.x) - FARM_BUILDING_DIALOG_TITLE_X,
    interiorSourceYToDialog(anchor.y) - FARM_BUILDING_DIALOG_TITLE_Y);
  root.addChild(flower);
  const art = new Node("Petals");
  const size = art.addComponent(UITransform);
  flower.addChild(art);
  const paint = (lv: number) => {
    const max = lv === 5;
    size.setContentSize(max ? 105 : 82, 81);
    art.setPosition(max ? 3 : 0, 0);
    ui.applyUiIcon("facilityLevel" + lv, art);
    const existing = flower.getChildByName("GoldTrim");
    if (existing) existing.active = max;
    if (max && !existing) {
      const trim = new Node("GoldTrim");
      flower.addChild(trim);
      // Trace the inner highlight of the existing U-shaped border in room coordinates.
      trim.setPosition(-interiorSourceXToDialog(anchor.x), -interiorSourceYToDialog(anchor.y));
      const edge = trim.addComponent(Graphics);
      edge.lineWidth = 2;
      edge.strokeColor = new Color(255, 250, 152);
      edge.moveTo(-158, 207);
      edge.lineTo(-158, -269);
      edge.quadraticCurveTo(-158, -289, -138, -289);
      edge.lineTo(138, -289);
      edge.quadraticCurveTo(158, -289, 158, -269);
      edge.lineTo(158, 207);
      edge.stroke();
      for (const [x, y, side, delay] of [[-151, 276, 12, 0], [-84, 281, 15, 0.7],
        [-81, 224, 10, 1.4], [-153, -283, 15, 1.9], [153, -283, 15, 0.4]]) {
        const star = new Node("Glint");
        star.addComponent(UITransform).setContentSize(side, side);
        star.setPosition(x, y);
        trim.addChild(star);
        ui.applyUiIcon("facilityTwinkle", star);
        star.setScale(0, 0, 1);
        tween(star).delay(delay).then(tween<Node>()
          .to(0.35, { scale: new Vec3(1, 1, 1) })
          .to(0.5, { scale: new Vec3(0, 0, 1) }).delay(1.65).union().repeatForever()).start();
      }
    }
  };
  root.on("facility-level",paint);
  paint(level);
  return root;
}

// Animate the petals alone: the hit box, title and max-level trim stay registered.
export function bindUpgradeHint(plaque: Node, eligible: () => boolean) {
  const art=plaque.getChildByName("FacilityFlower")!.getChildByName("Petals")!;
  const bus=EventManager.getInstance();
  const events=["inventoryChanged","goldChanged","levelUp","pastureChanged"];
  let playing=false;
  const update=()=>{
    const ready=eligible();
    if(ready===playing)return;
    playing=ready;
    Tween.stopAllByTarget(art);
    art.setPosition(art.position.x,0);
    art.setScale(1,1,1);
    if(!ready)return;
    tween(art).bindNodeState(true).repeatForever(tween<Node>()
      .delay(.65)
      .to(.10,{scale:new Vec3(1.04,.94,1)})
      .to(.16,{position:new Vec3(0,5,0),scale:new Vec3(1.06,1.09,1)},{easing:"quadOut"})
      .to(.19,{position:new Vec3(0,0,0),scale:Vec3.ONE},{easing:"backOut"})
      .delay(1.45)).start();
  };
  for(const event of events)bus.on(event,update);
  plaque.on("facility-level",update);
  plaque.once(Node.EventType.NODE_DESTROYED,()=>{
    for(const event of events)bus.off(event,update);
  });
  update();
}

export const FARM_BUILDING_DIALOG_BOTTOM_PANEL_CENTER_Y = interiorSourceYToDialog(
  FARM_BUILDING_BOTTOM_PANEL_CENTER_SOURCE_Y,
);

// The flowerhouse and greenhouse lower cream recesses have different heights.
// Use their measured inner-fill centres rather than the generic action-panel
// baseline so each 98px horizontal seed viewport is vertically centred.
export const FLOWERHOUSE_SEED_PANEL_CENTER_Y = interiorSourceYToDialog(1164);

export const GREENHOUSE_SEED_PANEL_CENTER_Y = interiorSourceYToDialog(1179);

export const FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE = 76;

export const FARM_BUILDING_DIALOG_X = 0;
export const FARM_BUILDING_DIALOG_Y = 0;

export const SHOW_LEGACY_INTERIOR_CONTENT = false;

export const EXPANSION_BILLBOARD_SIZE = 56;

// All image-led building dialogs share one geometry contract. Dynamic barn
// layers use these same values so they cannot render at a different scale.
export const FARM_BUILDING_CONTENT_WIDTH = 320;

export const FARM_BUILDING_CONTENT_HEIGHT = 520;

/** Animate the room itself, leaving the full-screen input blocker in place. */
export function playRoomEntrance(dialog: Node, mask: Node) {
  const face = dialog.getComponent(UIOpacity) || dialog.addComponent(UIOpacity);
  const shade = mask.getComponent(UIOpacity) || mask.addComponent(UIOpacity);
  stopRoomEntrance(dialog, mask);
  face.opacity = shade.opacity = 0;
  dialog.setPosition(FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y - 18, 0);
  dialog.setScale(0.91, 0.91, 1);
  tween(shade).to(0.17, { opacity: 255 }, { easing: "quadOut" }).start();
  tween(face).to(0.18, { opacity: 255 }, { easing: "quadOut" }).start();
  tween(dialog)
    .to(0.22, {
      position: new Vec3(FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y, 0),
      scale: new Vec3(1.012, 1.012, 1),
    }, { easing: "cubicOut" })
    .to(0.1, { scale: Vec3.ONE }, { easing: "sineInOut" })
    .start();
}

export function stopRoomEntrance(dialog: Node, mask: Node | null) {
  Tween.stopAllByTarget(dialog);
  const face = dialog.getComponent(UIOpacity);
  const shade = mask?.getComponent(UIOpacity);
  if (face) Tween.stopAllByTarget(face);
  if (shade) Tween.stopAllByTarget(shade);
}

export function attachSceneCloseArt(close: Node, ui: { applyUiIcon(name: string, node: Node, tint?: number): void }) {
  const cross = new Node("SceneCloseCross");
  cross.addComponent(UITransform).setContentSize(26, 26);
  close.addChild(cross);
  ui.applyUiIcon("roomCloseCross", cross);
  bindTaskStylePressFeedback(close, cross, 0.78);
}


export type InteriorFillerScene =
  | "chickenCoop"
  | "barn"
  | "beehive"
  | "garden"
  | "greenhouse";


// The lower HUD follows each room's functional layout, not its header anchors.
export const FARM_BUILDING_CONTENT_Y = -9;

export const FARM_BUILDING_OPTION_ROW_Y = -224;

export const FARM_BUILDING_FLOWER_ROW_Y = -146;

export const FARM_BUILDING_HIVE_ROW_Y = -154;

export const FARM_BUILDING_CHICKEN_ROW_Y = -154;

export const FARM_BUILDING_BARN_ROW_Y = -148;


export const LIVESTOCK_FEEDS = [
  { itemId: "wheat", seconds: 30 },
  { itemId: "corn", seconds: 35 },
  { itemId: "carrot", seconds: 25 },
  { itemId: "beetroot", seconds: 45 },
  { itemId: "sweetPotato", seconds: 40 },
  { itemId: "pumpkin", seconds: 50 },
];


export const LIVESTOCK_SCENES: Record<
  LivestockBuildingId,
  {
    title: string;
    background: string;
    hotspots: Array<{ x: number; y: number; width: number; height: number }>;
  }
> = {
  chickenCoop: {
    title: "温馨鸡舍",
    background: "chickenCoopDialogBg",
    hotspots: [
      { x: -58, y: 52, width: 78, height: 82 },
      { x: 68, y: 8, width: 82, height: 86 },
      { x: 0, y: -38, width: 92, height: 76 },
    ],
  },
  barn: {
    title: "阳光牛棚",
    background: "barnDialogBg",
    hotspots: [
      // Measured from the completely redrawn 752 x 1359 barn master. The
      // wider hit areas follow each adult cow while staying clear of the
      // central aisle, so selection belongs to the animal that was tapped.
      { x: -72, y: 18, width: 130, height: 150 },
      { x: 74, y: 18, width: 130, height: 150 },
    ],
  },
};


export const PRODUCTION_SCENES: Record<
  ProductionSceneBuildingId,
  {
    title: string;
    background: string;
  }
> = {
  garden: {
    title: "缤纷花房",
    background: "flowerHouseDialogBg",
  },
  beehive: {
    title: "甜蜜蜂窝",
    background: "beehiveDialogBg",
  },
};


export function isLivestockBuilding(
  buildingId: string | undefined,
): buildingId is LivestockBuildingId {
  return buildingId === "chickenCoop" || buildingId === "barn";
}


export function isProductionSceneBuilding(
  buildingId: string | undefined,
): buildingId is ProductionSceneBuildingId {
  return buildingId === "garden" || buildingId === "beehive";
}
