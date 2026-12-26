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
  drawTaskStyleCloseGlyph,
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
  close: { x: 660, y: 114 },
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
  ui: { makeLabel(text: string, size: number, color: Color, bold: boolean, x: number, y: number, w: number, h: number): Node },
  name: string,
  text: string,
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
  return root;
}

export const FARM_BUILDING_DIALOG_BOTTOM_PANEL_CENTER_Y = interiorSourceYToDialog(
  FARM_BUILDING_BOTTOM_PANEL_CENTER_SOURCE_Y,
);

// The flowerhouse and greenhouse lower cream recesses have different heights.
// Use their measured inner-fill centres rather than the generic action-panel
// baseline so each 98px horizontal seed viewport is vertically centred.
export const FLOWERHOUSE_SEED_PANEL_CENTER_Y = interiorSourceYToDialog(1164);

export const GREENHOUSE_SEED_PANEL_CENTER_Y = interiorSourceYToDialog(1179);

export const FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE = 40;

export const FARM_BUILDING_DIALOG_X = 0;
export const FARM_BUILDING_DIALOG_Y = 0;

export const SHOW_LEGACY_INTERIOR_CONTENT = false;

export const EXPANSION_BILLBOARD_SIZE = 56;

// All image-led building dialogs share one geometry contract. Dynamic barn
// layers use these same values so they cannot render at a different scale.
export const FARM_BUILDING_CONTENT_WIDTH = 320;

export const FARM_BUILDING_CONTENT_HEIGHT = 520;

export function attachSceneCloseArt(close: Node) {
  const art = new Node("SceneCloseArt");
  art.addComponent(UITransform).setContentSize(26, 26);
  // All rooms share the house flower. Lower the glyph 2 dialog pixels;
  // the 40 px touch target stays at the shared (660, 114) anchor.
  art.setPosition(interiorSourceXToDialog(656) - FARM_BUILDING_DIALOG_CLOSE.x,
    interiorSourceYToDialog(116) - FARM_BUILDING_DIALOG_CLOSE.y - 2);
  drawTaskStyleCloseGlyph(art.addComponent(Graphics));
  close.addChild(art);
  bindTaskStylePressFeedback(close, art);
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
