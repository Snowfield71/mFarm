/**
 * 鍥剧墖鍔犺浇缂撳瓨绯荤粺
 *
 * 浠庡悗绔潤鎬佽祫婧愭湇鍔′笅杞界墿鍝?PNG锛屽苟缂撳瓨涓?SpriteFrame銆?
 * 鍓嶇閫氳繃 itemId 鑾峰彇鍥剧墖锛屼笉闇€瑕佸叧蹇冨叿浣?URL銆?
 *
 * 鍚庣鍥剧墖璺緞锛?assets/textures/items/{Category}/item_{itemId}.png
 */

import { SpriteFrame, Texture2D, ImageAsset, assetManager, Color, Rect, Size } from "cc";
import { ServerConfig } from "./ServerConfig";
import { resolveCropStageAtlasSource } from "../config/CropStageAtlasConfig";

const TAG = "[ImageCache]";
// Bump when item PNGs are replaced. This versions both remote URLs and local
// SpriteFrame cache keys so hot reloads cannot reuse stale artwork.
const BUILDING_ASSET_REVISION = "pasture-loading-shapes-01";
const ITEM_ASSET_REVISION = "20261212-oats-01";
// UI backgrounds are served from the same static server and are also cached
// by both the browser and this SpriteFrame cache. Version them independently
// so replacing a dialog PNG is visible without clearing site data.
const UI_ASSET_REVISION = "20261127-05";
const INTERIOR_SCENE_REVISION = "cartoon-barn-groom-05";
function isInteriorAsset(path: string): boolean {
  return /^farm\/(?:common\/interior_scenes|livestock|beehive|greenhouse|flowerhouse)\//.test(path);
}
const CROP_BUBBLE_ASSET_REVISION = "crop-bubbles-detached-icons-05";

// BEGIN GENERATED CROP HARVEST BUBBLE IDS
const CROP_HARVEST_BUBBLE_IDS = [
  "wheat",
  "corn",
  "tomato",
  "carrot",
  "lettuce",
  "pumpkin",
  "banana",
  "strawberry",
  "apple",
  "cherry",
  "potato",
  "cucumber",
  "sweetPotato",
  "spinach",
  "pea",
  "asparagus",
  "rhubarb",
  "fennel",
  "artichoke",
  "eggplant",
  "sweetPepper",
  "watermelon",
  "okra",
  "peanut",
  "broccoli",
  "beetroot",
  "turnip",
  "celery",
  "ginger",
  "kale",
  "chineseCabbage",
  "garlic",
  "leek",
  "brusselsSprouts",
];
// END GENERATED CROP HARVEST BUBBLE IDS

function getUiFrameRevision(iconName: string): string {
  const path = UI_ICON_MAP[iconName] || iconName;
  if (path === "farm/workshops/blueprints") return "drawn-plans-02";
  if (iconName === "entryShop") return "market-awning-06";
  if (path === "farm/workshops/mill_motion" || path.startsWith("farm/workshops/motion_")) return "workshop-parts-15";
  if (["entryFarmArrow", "entryPastureArrow", "entryWorkshopArrow", "achievementMedalWallEntry"].indexOf(iconName) >= 0)
    return "district-entries-04";
  if (path.startsWith("farm/workshops/bg_workshop_")) return "workshop-horizon-03";
  if (path.startsWith("farm/workshops/room_")) return "workshop-layers-13";
  if (path === "farm/workshops/buildings") return "workshop-silhouettes-03";
  if (path === "farm/workshops/town") return "north-lanes-04";
  if (path === "farm/home/bg_farm_sky_hills" || path === "farm/pasture/bg_pasture_fence") return "spring-two-views-04";
  if (path === "farm/common/interior_scenes/atlas_well" ||
      path === "farm/common/interior_scenes/rooms/scene_well") return "20261223-one-rope-01";
  if (path === "farm/common/interior_scenes/atlas_barn" ||
      path === "farm/common/interior_scenes/house_decor_sheet" ||
      /^farm\/common\/interior_scenes\/rooms\/scene_(barn|beehive|chicken_coop|flowerhouse|greenhouse|warehouse)$/.test(path)) return "20261223-room-fit-02";
  if (path === "farm/common/interior_scenes/atlas_warehouse") return "20261223-scroll-03";
  if (path === "catalog/catalog_unlock_sheet") return "catalog-painted-02";
  if (path === "farm/common/interior_scenes/atlas_flowerhouse" ||
      path === "farm/common/interior_scenes/atlas_greenhouse") return "20261213-planters-06";
  if (UI_ICON_MAP[iconName] === "farm/common/interior_scenes/atlas_chicken") return "20261223-hen-match-01";
  if (isInteriorAsset(UI_ICON_MAP[iconName] || iconName)) return INTERIOR_SCENE_REVISION;
  if (path === "common/navigation/tabbar_icons_seasons_sheet" || path === "common/navigation/icon_bag") return "20261223-rucksack-02";
  if (iconName === "catalog") return "nav-layers-02";
  if (UI_ICON_MAP[iconName] === "common/status/reward_currency_sheet") return "reward-flat-03";
  if (iconName === "achievementMedalWallOrnamentLeft" || iconName === "achievementMedalWallOrnamentRight") return "leaf-stars-01";
  if (path === "achievement/medal_wall/cabinet_sheet") return "door-out-02";
  if (path === "orders/order_board") return "pastel-planks-04";
  if (path === "catalog/catalog_bg") return "fold-rails-01";
  return iconName === "cropGrowthBubble" || iconName === "cropHarvestBubble" ||
    iconName.startsWith("cropHarvestIcon_")
    ? CROP_BUBBLE_ASSET_REVISION : UI_ASSET_REVISION;
}

/** 鐗╁搧 ID -> 闈欐€佽祫婧愬垎绫荤洰褰?*/
const CATEGORY_MAP: Record<string, string> = {
  // Vegetables
  wheat: "Vegetables/wheat",
  corn: "Vegetables/corn",
  tomato: "Vegetables/tomato",
  wheat_stage_1: "Vegetables/wheat",
  wheat_stage_2: "Vegetables/wheat",
  wheat_stage_3: "Vegetables/wheat",
  corn_stage_1: "Vegetables/corn",
  corn_stage_2: "Vegetables/corn",
  corn_stage_3: "Vegetables/corn",
  tomato_stage_1: "Vegetables/tomato",
  tomato_stage_2: "Vegetables/tomato",
  tomato_stage_3: "Vegetables/tomato",
  carrot_stage_1: "Vegetables/carrot",
  carrot_stage_2: "Vegetables/carrot",
  carrot_stage_3: "Vegetables/carrot",
  lettuce_stage_1: "Vegetables/lettuce",
  lettuce_stage_2: "Vegetables/lettuce",
  lettuce_stage_3: "Vegetables/lettuce",
  pumpkin_stage_1: "Vegetables/pumpkin",
  pumpkin_stage_2: "Vegetables/pumpkin",
  pumpkin_stage_3: "Vegetables/pumpkin",
  carrot: "Vegetables/carrot",
  pumpkin: "Vegetables/pumpkin",
  lettuce: "Vegetables/lettuce",
  potato: "Vegetables/potato",
  potato_stage_1: "Vegetables/potato",
  potato_stage_2: "Vegetables/potato",
  potato_stage_3: "Vegetables/potato",
  cucumber: "Vegetables/cucumber",
  cucumber_stage_1: "Vegetables/cucumber",
  cucumber_stage_2: "Vegetables/cucumber",
  cucumber_stage_3: "Vegetables/cucumber",
  sweetPotato: "Vegetables/sweetPotato",
  sweetPotato_stage_1: "Vegetables/sweetPotato",
  sweetPotato_stage_2: "Vegetables/sweetPotato",
  sweetPotato_stage_3: "Vegetables/sweetPotato",
  spinach: "Vegetables/spinach",
  spinach_stage_1: "Vegetables/spinach",
  spinach_stage_2: "Vegetables/spinach",
  spinach_stage_3: "Vegetables/spinach",
  pea: "Vegetables/pea",
  pea_stage_1: "Vegetables/pea",
  pea_stage_2: "Vegetables/pea",
  pea_stage_3: "Vegetables/pea",
  asparagus: "Vegetables/asparagus",
  asparagus_stage_1: "Vegetables/asparagus",
  asparagus_stage_2: "Vegetables/asparagus",
  asparagus_stage_3: "Vegetables/asparagus",
  rhubarb: "Vegetables/rhubarb",
  rhubarb_stage_1: "Vegetables/rhubarb",
  rhubarb_stage_2: "Vegetables/rhubarb",
  rhubarb_stage_3: "Vegetables/rhubarb",
  fennel: "Vegetables/fennel",
  fennel_stage_1: "Vegetables/fennel",
  fennel_stage_2: "Vegetables/fennel",
  fennel_stage_3: "Vegetables/fennel",
  artichoke: "Vegetables/artichoke",
  artichoke_stage_1: "Vegetables/artichoke",
  artichoke_stage_2: "Vegetables/artichoke",
  artichoke_stage_3: "Vegetables/artichoke",
  eggplant: "Vegetables/eggplant",
  eggplant_stage_1: "Vegetables/eggplant",
  eggplant_stage_2: "Vegetables/eggplant",
  eggplant_stage_3: "Vegetables/eggplant",
  sweetPepper: "Vegetables/sweetPepper",
  sweetPepper_stage_1: "Vegetables/sweetPepper",
  sweetPepper_stage_2: "Vegetables/sweetPepper",
  sweetPepper_stage_3: "Vegetables/sweetPepper",
  okra: "Vegetables/okra",
  okra_stage_1: "Vegetables/okra",
  okra_stage_2: "Vegetables/okra",
  okra_stage_3: "Vegetables/okra",
  peanut: "Vegetables/peanut",
  peanut_stage_1: "Vegetables/peanut",
  peanut_stage_2: "Vegetables/peanut",
  peanut_stage_3: "Vegetables/peanut",
  broccoli: "Vegetables/broccoli",
  broccoli_stage_1: "Vegetables/broccoli",
  broccoli_stage_2: "Vegetables/broccoli",
  broccoli_stage_3: "Vegetables/broccoli",
  beetroot: "Vegetables/beetroot",
  beetroot_stage_1: "Vegetables/beetroot",
  beetroot_stage_2: "Vegetables/beetroot",
  beetroot_stage_3: "Vegetables/beetroot",
  turnip: "Vegetables/turnip",
  turnip_stage_1: "Vegetables/turnip",
  turnip_stage_2: "Vegetables/turnip",
  turnip_stage_3: "Vegetables/turnip",
  celery: "Vegetables/celery",
  celery_stage_1: "Vegetables/celery",
  celery_stage_2: "Vegetables/celery",
  celery_stage_3: "Vegetables/celery",
  ginger: "Vegetables/ginger",
  ginger_stage_1: "Vegetables/ginger",
  ginger_stage_2: "Vegetables/ginger",
  ginger_stage_3: "Vegetables/ginger",
  kale: "Vegetables/kale",
  kale_stage_1: "Vegetables/kale",
  kale_stage_2: "Vegetables/kale",
  kale_stage_3: "Vegetables/kale",
  chineseCabbage: "Vegetables/chineseCabbage",
  chineseCabbage_stage_1: "Vegetables/chineseCabbage",
  chineseCabbage_stage_2: "Vegetables/chineseCabbage",
  chineseCabbage_stage_3: "Vegetables/chineseCabbage",
  garlic: "Vegetables/garlic",
  garlic_stage_1: "Vegetables/garlic",
  garlic_stage_2: "Vegetables/garlic",
  garlic_stage_3: "Vegetables/garlic",
  leek: "Vegetables/leek",
  leek_stage_1: "Vegetables/leek",
  leek_stage_2: "Vegetables/leek",
  leek_stage_3: "Vegetables/leek",
  brusselsSprouts: "Vegetables/brusselsSprouts",
  brusselsSprouts_stage_1: "Vegetables/brusselsSprouts",
  brusselsSprouts_stage_2: "Vegetables/brusselsSprouts",
  brusselsSprouts_stage_3: "Vegetables/brusselsSprouts",
  // Seed bags live beside their crop artwork. Item IDs remain unchanged so
  // inventories, shops, quests and saves do not need a data migration.
  seedWheat: "Vegetables/wheat",
  seedOatmeal: "Vegetables/oatmeal",
  oatmeal_stage_1: "Vegetables/oatmeal",
  oatmeal_stage_2: "Vegetables/oatmeal",
  oatmeal_stage_3: "Vegetables/oatmeal",
  seedCorn: "Vegetables/corn",
  seedTomato: "Vegetables/tomato",
  seedCarrot: "Vegetables/carrot",
  seedLettuce: "Vegetables/lettuce",
  seedPumpkin: "Vegetables/pumpkin",
  seedBanana: "Fruits/banana",
  seedStrawberry: "Fruits/strawberry",
  seedApple: "Fruits/apple",
  seedCherry: "Fruits/cherry",
  seedPotato: "Vegetables/potato",
  seedCucumber: "Vegetables/cucumber",
  seedSweetPotato: "Vegetables/sweetPotato",
  seedSpinach: "Vegetables/spinach",
  seedPea: "Vegetables/pea",
  seedAsparagus: "Vegetables/asparagus",
  seedRhubarb: "Vegetables/rhubarb",
  seedFennel: "Vegetables/fennel",
  seedArtichoke: "Vegetables/artichoke",
  seedEggplant: "Vegetables/eggplant",
  seedSweetPepper: "Vegetables/sweetPepper",
  seedWatermelon: "Fruits/watermelon",
  seedOkra: "Vegetables/okra",
  seedPeanut: "Vegetables/peanut",
  seedBroccoli: "Vegetables/broccoli",
  seedBeetroot: "Vegetables/beetroot",
  seedTurnip: "Vegetables/turnip",
  seedCelery: "Vegetables/celery",
  seedGinger: "Vegetables/ginger",
  seedKale: "Vegetables/kale",
  seedChineseCabbage: "Vegetables/chineseCabbage",
  seedGarlic: "Vegetables/garlic",
  seedLeek: "Vegetables/leek",
  seedBrusselsSprouts: "Vegetables/brusselsSprouts",
  // Fruits
  strawberry: "Fruits/strawberry",
  cherry: "Fruits/cherry",
  banana: "Fruits/banana",
  apple: "Fruits/apple",
  strawberry_stage_1: "Fruits/strawberry",
  strawberry_stage_2: "Fruits/strawberry",
  strawberry_stage_3: "Fruits/strawberry",
  cherry_stage_1: "Fruits/cherry",
  cherry_stage_2: "Fruits/cherry",
  cherry_stage_3: "Fruits/cherry",
  banana_stage_1: "Fruits/banana",
  banana_stage_2: "Fruits/banana",
  banana_stage_3: "Fruits/banana",
  apple_stage_1: "Fruits/apple",
  apple_stage_2: "Fruits/apple",
  apple_stage_3: "Fruits/apple",
  watermelon: "Fruits/watermelon",
  watermelon_stage_1: "Fruits/watermelon",
  watermelon_stage_2: "Fruits/watermelon",
  watermelon_stage_3: "Fruits/watermelon",
  // Processed
  flour: "Processed",
  butter: "Processed",
  honey: "Processed",
  milk: "Processed",
  sugar: "Processed",
  oatmeal: "Processed",
  bananaSauce: "Processed",
  cherryJam: "Processed",
  jam: "Processed",
  carrotPuree: "Processed",
  cheese: "Processed",
  ketchup: "Processed",
  water: "Processed",
  // Foods
  bread: "Foods",
  cake: "Foods",
  egg: "Foods",
  friedEgg: "Foods",
  eggSandwich: "Foods",
  eggTart: "Foods",
  croissant: "Foods",
  cupcake: "Foods",
  cookie: "Foods",
  pie: "Foods",
  strawberryCake: "Foods",
  baguette: "Foods",
  donut: "Foods",
  chocolateCake: "Foods",
  cereal: "Foods",
  cornFlakes: "Foods",
  pasta: "Foods",
  butterToast: "Foods",
  honeyToast: "Foods",
  jamToast: "Foods",
  applePie: "Foods",
  watermelonJuice: "Foods",
  broccoliCheeseSoup: "Foods",
  beetrootSalad: "Foods",
  turnipSoup: "Foods",
  celeryJuice: "Foods",
  gingerTea: "Foods",
  kaleSalad: "Foods",
  cabbageRoll: "Foods",
  garlicBread: "Foods",
  leekSoup: "Foods",
  roastedBrusselsSprouts: "Foods",
  autumnVegSoup: "Foods",
  gingerVegStew: "Foods",
  greenEnergyBowl: "Foods",
  garlicWinterRoll: "Foods",
  winterRoastPlatter: "Foods",
  // Buildings
  chickenCoop: "Buildings",
  barn: "Buildings",
  warehouse: "Buildings",
  house: "Buildings",
  well: "Buildings",
  garden: "Buildings",
  fourSeasonGreenhouse: "Buildings",
  beehive: "Buildings",
  // Decorations
  sunflower: "Decorations",
  tulip: "Decorations",
  rose: "Decorations",
  tree: "Decorations",
  palmTree: "Decorations",
  stone: "Decorations",
  log: "Decorations",
  fence: "Decorations",
  tent: "Decorations",
  pumpkinLantern: "Decorations",
  flower: "Decorations",
  // Special
  mysteryBox: "Special",
  luckyStar: "Special",
  jade: "Special",
  // Tools
  speedTicket: "Tools",
  cropSpeedTicket: "Tools",
  pastureSpeedTicket: "Tools",
  doubleHarvestCard: "Tools",
  goldBoostCard: "Tools",
  universalSeed: "Tools",
  makeUpSignInCard: "Tools",
  greenhouseCard: "Tools",
};

const ITEM_IMAGE_ID_MAP: Record<string, string> = {
  seedWheat: "wheat_seed",
  seedOatmeal: "oatmeal_seed",
  seedCorn: "corn_seed",
  seedTomato: "tomato_seed",
  seedCarrot: "carrot_seed",
  seedLettuce: "lettuce_seed",
  seedPumpkin: "pumpkin_seed",
  seedBanana: "banana_seed",
  seedStrawberry: "strawberry_seed",
  seedApple: "apple_seed",
  seedCherry: "cherry_seed",
  seedPotato: "potato_seed",
  seedCucumber: "cucumber_seed",
  seedSweetPotato: "sweetPotato_seed",
  seedSpinach: "spinach_seed",
  seedPea: "pea_seed",
  seedAsparagus: "asparagus_seed",
  seedRhubarb: "rhubarb_seed",
  seedFennel: "fennel_seed",
  seedArtichoke: "artichoke_seed",
  seedEggplant: "eggplant_seed",
  seedSweetPepper: "sweetPepper_seed",
  seedWatermelon: "watermelon_seed",
  seedOkra: "okra_seed",
  seedPeanut: "peanut_seed",
  seedBroccoli: "broccoli_seed",
  seedBeetroot: "beetroot_seed",
  seedTurnip: "turnip_seed",
  seedCelery: "celery_seed",
  seedGinger: "ginger_seed",
  seedKale: "kale_seed",
  seedChineseCabbage: "chineseCabbage_seed",
  seedGarlic: "garlic_seed",
  seedLeek: "leek_seed",
  seedBrusselsSprouts: "brusselsSprouts_seed",
};

function resolveItemImageId(itemId: string): string {
  return ITEM_IMAGE_ID_MAP[itemId] || itemId;
}

/** UI 鍥炬爣 -> 鏂囦欢鍚嶆槧灏?*/
const UI_ICON_MAP: Record<string, string> = {
  gold: "common/currency/icon_gold",
  diamond: "common/currency/icon_diamond",
  bag: "common/navigation/icon_bag",
  gear: "common/navigation/icon_gear",
  quest: "common/navigation/icon_quest",
  catalog: "common/navigation/icon_catalog",
  navBag: "common/navigation/tabbar_icons_seasons_sheet",
  workshopTown: "farm/workshops/town",
  bgWorkshopSpring: "farm/workshops/bg_workshop_spring",
  bgWorkshopSummer: "farm/workshops/bg_workshop_summer",
  bgWorkshopAutumn: "farm/workshops/bg_workshop_autumn",
  bgWorkshopWinter: "farm/workshops/bg_workshop_winter",
  workshopPlotSpring: "farm/workshops/workshop_plots",
  workshopPadSpring: "farm/workshops/workshop_pads",
  workshopPlotSummer: "farm/workshops/workshop_plots",
  workshopPadSummer: "farm/workshops/workshop_pads",
  workshopPlotAutumn: "farm/workshops/workshop_plots",
  workshopPadAutumn: "farm/workshops/workshop_pads",
  workshopPlotWinter: "farm/workshops/workshop_plots",
  workshopPadWinter: "farm/workshops/workshop_pads",
  workshop0: "farm/workshops/buildings",
  workshopMotion1_0: "farm/workshops/motion_1",
  workshopMotion2_0: "farm/workshops/motion_2",
  workshopMotion3_0: "farm/workshops/motion_3",
  workshopMotion4_0: "farm/workshops/motion_4",
  workshopMotion5_0: "farm/workshops/motion_5",
  workshopMotion6_0: "farm/workshops/motion_6",
  millMotion0: "farm/workshops/mill_motion",
  millMotion1: "farm/workshops/mill_motion",
  millMotion2: "farm/workshops/mill_motion",
  millMotion3: "farm/workshops/mill_motion",
  millMotion4: "farm/workshops/mill_motion",
  millMotion5: "farm/workshops/mill_motion",
  millMotion6: "farm/workshops/mill_motion",
  millMotion7: "farm/workshops/mill_motion",
  millMotion8: "farm/workshops/mill_motion",
  millMotion9: "farm/workshops/mill_motion",
  millMotion10: "farm/workshops/mill_motion",
  millMotion11: "farm/workshops/mill_motion",
  millMotion12: "farm/workshops/mill_motion",
  millMotion13: "farm/workshops/mill_motion",
  millMotion14: "farm/workshops/mill_motion",
  millMotion15: "farm/workshops/mill_motion",
  millMotion16: "farm/workshops/mill_motion",
  millMotion17: "farm/workshops/mill_motion",
  millMotion18: "farm/workshops/mill_motion",
  millMotion19: "farm/workshops/mill_motion",
  millMotion20: "farm/workshops/mill_motion",
  millMotion21: "farm/workshops/mill_motion",
  millMotion22: "farm/workshops/mill_motion",
  millMotion23: "farm/workshops/mill_motion",
  millMotion24: "farm/workshops/mill_motion",
  millMotion25: "farm/workshops/mill_motion",
  millMotion26: "farm/workshops/mill_motion",
  millMotion27: "farm/workshops/mill_motion",
  millMotion28: "farm/workshops/mill_motion",
  millMotion29: "farm/workshops/mill_motion",
  millMotion30: "farm/workshops/mill_motion",
  millMotion31: "farm/workshops/mill_motion",
  blueprint_barn: "farm/workshops/blueprints",
  blueprint_beehive: "farm/workshops/blueprints",
  blueprint_chickenCoop: "farm/workshops/blueprints",
  blueprint_fourSeasonGreenhouse: "farm/workshops/blueprints",
  blueprint_garden: "farm/workshops/blueprints",
  blueprint_house: "farm/workshops/blueprints",
  blueprint_warehouse: "farm/workshops/blueprints",
  blueprint_well: "farm/workshops/blueprints",
  blueprint_workshop0: "farm/workshops/blueprints",
  blueprint_workshop1: "farm/workshops/blueprints",
  blueprint_workshop2: "farm/workshops/blueprints",
  blueprint_workshop3: "farm/workshops/blueprints",
  blueprint_workshop4: "farm/workshops/blueprints",
  blueprint_workshop5: "farm/workshops/blueprints",
  blueprint_workshop6: "farm/workshops/blueprints",
  workshopRoom0: "farm/workshops/room_0",
  workshop1: "farm/workshops/buildings",
  workshopRoom1: "farm/workshops/room_1",
  workshop2: "farm/workshops/buildings",
  workshopRoom2: "farm/workshops/room_2",
  workshop3: "farm/workshops/buildings",
  workshopRoom3: "farm/workshops/room_3",
  workshop4: "farm/workshops/buildings",
  workshopRoom4: "farm/workshops/room_4",
  workshop5: "farm/workshops/buildings",
  workshopRoom5: "farm/workshops/room_5",
  workshop6: "farm/workshops/buildings",
  workshopRoom6: "farm/workshops/room_6",
  navTask: "common/navigation/tabbar_icons_seasons_sheet",
  orderBoard: "orders/order_board",
  orderRed: "orders/order_parts",
  orderYellow: "orders/order_parts",
  orderBlue: "orders/order_parts",
  orderGreen: "orders/order_parts",
  orderRabbit: "orders/order_parts",
  orderCow: "orders/order_parts",
  orderHen: "orders/order_parts",
  orderSheep: "orders/order_parts",
  orderSwap: "orders/order_parts",
  navOrder: "common/navigation/tabbar_icons_seasons_sheet",
  navSpring: "common/navigation/tabbar_icons_seasons_sheet",
  navSummer: "common/navigation/tabbar_icons_seasons_sheet",
  navAutumn: "common/navigation/tabbar_icons_seasons_sheet",
  navWinter: "common/navigation/tabbar_icons_seasons_sheet",
  entryShop: "common/entries/icon_entry_shop",
  entryHarvest: "common/entries/icon_entry_harvest",
  entryShovel: "farm/home/icon_shovel",
  entryHammer: "farm/pasture/icon_hammer",
  billboard: "farm/home/icon_billboard",
  pastureBillboard: "farm/pasture/icon_pasture_billboard",
  field: "farm/home/icon_field",
  inventorySlotSkin: "common/status/reward_currency_sheet",
  rewardDisc: "common/status/reward_currency_sheet",
  currencyPill: "common/status/reward_currency_sheet",
  progressTrack: "common/status/progress_sheet",
  progressGold: "common/status/progress_sheet",
  progressGreen: "common/status/progress_sheet",
  cropGrowthBubble: "farm/home/crop_status_bubbles_sheet",
  cropHarvestBubble: "farm/home/crop_status_bubbles_sheet",
  fieldSpring: "farm/home/field_states_seasons_sheet",
  fieldSummer: "farm/home/field_states_seasons_sheet",
  fieldAutumn: "farm/home/field_states_seasons_sheet",
  fieldWinter: "farm/home/field_states_seasons_sheet",
  lockedFieldSpring: "farm/home/field_states_seasons_sheet",
  lockedFieldSummer: "farm/home/field_states_seasons_sheet",
  lockedFieldAutumn: "farm/home/field_states_seasons_sheet",
  lockedFieldWinter: "farm/home/field_states_seasons_sheet",
  lockedPastureSpring: "farm/pasture/pasture_pad_states_seasons_sheet",
  lockedPastureSummer: "farm/pasture/pasture_pad_states_seasons_sheet",
  lockedPastureAutumn: "farm/pasture/pasture_pad_states_seasons_sheet",
  lockedPastureWinter: "farm/pasture/pasture_pad_states_seasons_sheet",
  boostStatusCloud: "common/status/bg_boost_cloud",
  seedSelectorBg: "farm/common/dialogs/bg_seed_selector",
  interactionCardBg: "farm/common/interior_scenes/atlas_flowerhouse",
  interactionCardSelectedBg: "common/buttons/btn_button_amber",
  interactionCardLockedBg: "common/panels/panel_bg",
  feedCardBg: "common/buttons/btn_button_peach",
  feedCardSelectedBg: "common/buttons/btn_button_amber",
  // Independently replaceable 752 × 1359 room backgrounds use common chrome anchors.
  greenhouseDialogBg: "farm/common/interior_scenes/rooms/scene_greenhouse",
  greenhousePot: "farm/common/interior_scenes/atlas_greenhouse",
  greenhouseTomatoMature: "farm/common/interior_scenes/atlas_greenhouse",
  barnMilkBottle: "farm/common/interior_scenes/atlas_barn",
  coopEgg: "farm/livestock/chicken/egg",
  greenhousePotReady: "farm/common/interior_scenes/atlas_greenhouse",
  greenhouseSlotUnlock: "farm/common/interior_scenes/atlas_greenhouse",
  chickenCoopDialogBg: "farm/common/interior_scenes/rooms/scene_chicken_coop",
  chickenCoopBackBand: "farm/common/interior_scenes/rooms/scene_chicken_coop",
  chickenCoopNestBand: "farm/common/interior_scenes/rooms/scene_chicken_coop",
  chickenCoopFrontBand: "farm/common/interior_scenes/rooms/scene_chicken_coop",
  barnDialogBg: "farm/common/interior_scenes/rooms/scene_barn",
  warehouseRoomBg: "farm/common/interior_scenes/rooms/scene_warehouse",
  warehouseStorageChest: "farm/common/interior_scenes/atlas_warehouse",
  warehouseStorageScroll: "farm/common/interior_scenes/atlas_warehouse",
  houseRoomBg: "farm/common/interior_scenes/rooms/scene_house",
  houseDecorFrame: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorRose: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorDaisy: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorShelf: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorShelfLip: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorEmptyPlaque: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorEditDot: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorChoice: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorChoiceSelected: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorClockHour: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorClockMinute: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorClockHub: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorWallClock: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorTeapot: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorCandle: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorCup: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorRug: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorSageRug: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorBook: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorDust: "farm/common/interior_scenes/house_decor_sheet",
  flowerRoomPot: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomPotReady: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand1: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand2: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand3: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand4: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand5: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand6: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerRoomExpand7: "farm/common/interior_scenes/atlas_flowerhouse",
  houseDecorTableFront: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorRugThumb: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorSageRugThumb: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorStoolFront: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorLamp: "farm/common/interior_scenes/house_decor_sheet",
  houseDecorVase: "farm/common/interior_scenes/house_decor_sheet",
  wellRoomBg: "farm/common/interior_scenes/rooms/scene_well",
  wellRopeFrame0: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame1: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame2: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame3: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame4: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame5: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame6: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame7: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame8: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame9: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame10: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame11: "farm/common/interior_scenes/atlas_well",
  wellRopeFrame12: "farm/common/interior_scenes/atlas_well",
  wellCrankPose0: "farm/common/interior_scenes/atlas_well",
  wellCrankPose1: "farm/common/interior_scenes/atlas_well",
  wellCrankPose2: "farm/common/interior_scenes/atlas_well",
  wellCrankPose3: "farm/common/interior_scenes/atlas_well",
  wellCrankPose4: "farm/common/interior_scenes/atlas_well",
  wellCrankPose5: "farm/common/interior_scenes/atlas_well",
  wellCrankPose6: "farm/common/interior_scenes/atlas_well",
  wellCrankPose7: "farm/common/interior_scenes/atlas_well",
  wellCrankPose8: "farm/common/interior_scenes/atlas_well",
  wellCrankPose9: "farm/common/interior_scenes/atlas_well",
  wellCrankPose10: "farm/common/interior_scenes/atlas_well",
  wellCrankPose11: "farm/common/interior_scenes/atlas_well",
  wellCrankPose12: "farm/common/interior_scenes/atlas_well",
  wellHoistBucket: "farm/common/interior_scenes/atlas_well",
  wellHudYieldCard: "farm/common/interior_scenes/atlas_well",
  wellHudTray: "farm/common/interior_scenes/atlas_well",
  wellHudTrack: "farm/common/interior_scenes/atlas_well",
  wellHudFill: "farm/common/interior_scenes/atlas_well",
  wellHudDrop: "farm/common/interior_scenes/atlas_well",
  wellHudClock: "farm/common/interior_scenes/atlas_well",
  wellHudArrow: "farm/common/interior_scenes/atlas_well",
  wellHudBolt: "farm/common/interior_scenes/atlas_well",
  wellHudCheck: "farm/common/interior_scenes/atlas_well",
  wellHudWarn: "farm/common/interior_scenes/atlas_well",
  wellHudCrank: "farm/common/interior_scenes/atlas_well",
  wellHudBucket: "farm/common/interior_scenes/atlas_well",
  barnHireHay: "farm/common/interior_scenes/barn_hire_hay",
  barnCowMoo: "farm/common/interior_scenes/atlas_barn",
  barnCowDa: "farm/common/interior_scenes/atlas_barn",
  barnForegroundFence: "farm/common/interior_scenes/atlas_barn",
  barnRearFence: "farm/common/interior_scenes/atlas_barn",
  barnCowSelectionPointer: "farm/common/interior_scenes/atlas_barn",
  barnMilkGrip: "farm/common/interior_scenes/atlas_barn",
  barnCowMooPortrait: "farm/common/interior_scenes/atlas_barn",
  barnCowDaPortrait: "farm/common/interior_scenes/atlas_barn",
  barnGroomMudA: "farm/common/interior_scenes/atlas_barn",
  barnGroomMudB: "farm/common/interior_scenes/atlas_barn",
  barnGroomPuff: "farm/common/interior_scenes/atlas_barn",
  barnGroomSpark: "farm/common/interior_scenes/atlas_barn",
  barnGroomBrush: "farm/common/interior_scenes/atlas_barn",
  flowerHouseDialogBg: "farm/common/interior_scenes/rooms/scene_flowerhouse",
  beehiveDialogBg: "farm/common/interior_scenes/rooms/scene_beehive",
  beehiveBackBand: "farm/common/interior_scenes/rooms/scene_beehive",
  beehiveFixtureBand: "farm/common/interior_scenes/rooms/scene_beehive",
  beehiveFrontBand: "farm/common/interior_scenes/rooms/scene_beehive",
  chickenSceneNest0: "farm/livestock/chicken/prop_chicken_empty_nest",
  chickenSceneNest1: "farm/livestock/chicken/egg",
  chickenSceneNest2: "farm/livestock/chicken/egg",
  chickenSceneNest3: "farm/livestock/chicken/egg",
  chickenSceneNest4: "farm/livestock/chicken/egg",
  chickenSceneNest5: "farm/livestock/chicken/egg",
  sceneChickenEggs: "../items/Foods/item_egg",
  sceneChickenChick: "farm/common/interior_scenes/atlas_chicken",
  sceneChickenExpand: "farm/pasture/icon_hammer",
  sceneChickenFeed: "../items/Vegetables/wheat/item_wheat",
  sceneBarnMilk: "../items/Processed/item_milk",
  sceneBarnHay: "../items/Vegetables/wheat/item_wheat",
  sceneBarnWheat: "../items/Vegetables/wheat/item_wheat",
  sceneBarnCowStatus: "farm/common/interior_scenes/atlas_barn",
  guideAway: "common/status/guide_away",
  guideCursor: "common/status/guide_cursor",
  guidePastureHand: "common/status/guide_pasture_hand",
  guidePortraitLedge: "common/status/guide_portrait_ledge",
  avatarMotionPose0: "avatar_motion/avatar_motion_sheet",
  avatarMotionPose1: "avatar_motion/avatar_motion_sheet",
  avatarMotionPose2: "avatar_motion/avatar_motion_sheet",
  avatarMotionPose3: "avatar_motion/avatar_motion_sheet",
  avatarMotionFace1: "avatar_motion/avatar_motion_sheet",
  avatarMotionFace2: "avatar_motion/avatar_motion_sheet",
  avatarMotionPose4: "avatar_motion/avatar_motion_sheet",
  avatarMotionPose5: "avatar_motion/avatar_motion_sheet",
  avatarMotionSparkle: "avatar_motion/avatar_motion_sheet",
  avatarMotionPose6: "avatar_motion/avatar_motion_sheet",
  avatarMotionFace3: "avatar_motion/avatar_motion_sheet",
  avatarMotionScarf: "avatar_motion/avatar_motion_sheet",
  avatarMotionOutfit0: "avatar_motion/avatar_motion_sheet",
  avatarMotionOutfit1: "avatar_motion/avatar_motion_sheet",
  avatarMotionOutfit2: "avatar_motion/avatar_motion_sheet",
  avatarMotionOutfit3: "avatar_motion/avatar_motion_sheet",
  beehiveLiquidStage1: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage2: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage3: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage4: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage5: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage6: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage7: "farm/common/interior_scenes/atlas_beehive",
  beehiveLiquidStage8: "farm/common/interior_scenes/atlas_beehive",
  beehiveBottleStage0: "farm/common/interior_scenes/atlas_beehive",
  beehiveBottleStage1: "farm/common/interior_scenes/atlas_beehive",
  beehiveBottleStage2: "farm/common/interior_scenes/atlas_beehive",
  beehiveHoneyDrop: "farm/common/interior_scenes/atlas_beehive",
  beehiveHoneyOverflow: "farm/common/interior_scenes/atlas_beehive",
  beehiveWorkerBee: "farm/common/interior_scenes/atlas_beehive",
  beehiveWaxSeal: "farm/common/interior_scenes/atlas_beehive",
  sceneBeehiveFlowers: "farm/common/interior_scenes/atlas_beehive",
  sceneGreenhouseSlotPlus: "farm/common/interior_scenes/atlas_greenhouse",
  sceneGreenhouseSlotPlus1: "farm/common/interior_scenes/atlas_greenhouse",
  sceneGreenhouseSlotPlus2: "farm/common/interior_scenes/atlas_greenhouse",
  sceneGreenhouseSlotPlus3: "farm/common/interior_scenes/atlas_greenhouse",
  sceneGreenhouseSlotPlus4: "farm/common/interior_scenes/atlas_greenhouse",
  sceneGreenhouseSlotPlus5: "farm/common/interior_scenes/atlas_greenhouse",
  beehiveSlotCardBg: "farm/common/interior_scenes/atlas_flowerhouse",
  beehiveBottomPanelBg: "common/panels/panel_bg",
  beehiveFeedSunflower: "farm/common/interior_scenes/atlas_beehive",
  beehiveFeedFlower: "farm/common/interior_scenes/atlas_beehive",
  beehiveFeedTulip: "farm/common/interior_scenes/atlas_beehive",
  beehiveFeedRose: "farm/common/interior_scenes/atlas_beehive",
  flowerSlotCardBg: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerSeedSunflower: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerSeedFlower: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerSeedTulip: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerSeedRose: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthSunflowerStage1: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthSunflowerStage2: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthSunflowerStage3: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthFlowerStage1: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthFlowerStage2: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthFlowerStage3: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthTulipStage1: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthTulipStage2: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthTulipStage3: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthRoseStage1: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthRoseStage2: "farm/common/interior_scenes/atlas_flowerhouse",
  flowerGrowthRoseStage3: "farm/common/interior_scenes/atlas_flowerhouse",
  chickenNestPaint0_0: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint0_1: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint0_2: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint0_3: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint0_4: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint0_5: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint1_0: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint1_1: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint1_2: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint1_3: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint1_4: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint1_5: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint2_0: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint2_1: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint2_2: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint2_3: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint2_4: "farm/common/interior_scenes/atlas_chicken",
  chickenNestPaint2_5: "farm/common/interior_scenes/atlas_chicken",
  chickenEmptyStrawNest: "farm/livestock/chicken/prop_chicken_empty_nest",
  chickenCollectAllBasket: "farm/livestock/chicken/icon_chicken_collect_all_basket",
  chickenSelectionPointer: "farm/common/interior_scenes/atlas_chicken",
  chickenHenWhite: "farm/common/interior_scenes/atlas_chicken",
  chickenHenBuff: "farm/common/interior_scenes/atlas_chicken",
  chickenHenRed: "farm/common/interior_scenes/atlas_chicken",
  chickenNestSlot0: "farm/livestock/chicken/prop_chicken_empty_nest",
  chickenNestSlot1: "farm/livestock/chicken/egg",
  chickenNestSlot2: "farm/livestock/chicken/egg",
  chickenNestSlot3: "farm/livestock/chicken/egg",
  chickenNestSlot4: "farm/livestock/chicken/egg",
  chickenNestSlot5: "farm/livestock/chicken/egg",
  chickenSlotLock: "farm/livestock/chicken/icon_chicken_slot_lock",
  avatarFarmgirlSpring: "../avatar/seasons/spring/avatar_farmgirl",
  avatarFarmgirlSummer: "../avatar/seasons/summer/avatar_farmgirl",
  avatarFarmgirlAutumn: "../avatar/seasons/autumn/avatar_farmgirl",
  avatarFarmgirlWinter: "../avatar/seasons/winter/avatar_farmgirl",
  bgFarmSkyHills: "farm/home/bg_farm_sky_hills",
  bgPastureFence: "farm/pasture/bg_pasture_fence",
  bgFarmSummer: "farm/home/bg_farm_summer",
  bgFarmAutumn: "farm/home/bg_farm_autumn",
  bgFarmWinter: "farm/home/bg_farm_winter",
  bgPastureSummer: "farm/pasture/bg_pasture_summer",
  bgPastureAutumn: "farm/pasture/bg_pasture_autumn",
  bgPastureWinter: "farm/pasture/bg_pasture_winter",
  buildingPadSpring: "farm/pasture/pasture_pad_states_seasons_sheet",
  buildingPadSummer: "farm/pasture/pasture_pad_states_seasons_sheet",
  buildingPadAutumn: "farm/pasture/pasture_pad_states_seasons_sheet",
  buildingPadWinter: "farm/pasture/pasture_pad_states_seasons_sheet",
  signFocusFront: "common/status/signin_focus_faces",
  signFocusBack: "common/status/signin_focus_faces",
  entryCalendar: "farm/home/entry_calendar_cow",
  entryPastureLevel: "farm/home/entry_calendar_cow",
  entryPastureArrow: "farm/pasture/icon_entry_pasture_arrow",
  entryFarmArrow: "farm/pasture/icon_entry_farm_arrow",
  entryWorkshopArrow: "farm/workshops/icon_entry_workshop_arrow",
  pastureCollect: "farm/pasture/icon_collect_pasture",
  catalogBg: "catalog/catalog_bg",
  catalogUnlockCard: "catalog/catalog_unlock_sheet",
  catalogStars0: "catalog/catalog_unlock_sheet",
  catalogStars1: "catalog/catalog_unlock_sheet",
  catalogStars2: "catalog/catalog_unlock_sheet",
  catalogStars3: "catalog/catalog_unlock_sheet",

  panelBg: "common/panels/panel_bg",
  taskMain: "task/icons/icon_task_main",
  taskDaily: "task/icons/icon_task_daily",
  taskBranch: "task/icons/icon_task_branch",
  taskSpecial: "task/icons/icon_task_special",
  taskTabsMain: "task/tabs/task_tabs_main",
  taskTabsDaily: "task/tabs/task_tabs_daily",
  taskTabsBranch: "task/tabs/task_tabs_branch",
  taskTabsSpecial: "task/tabs/task_tabs_special",
  inventoryAll: "inventory/icons/icon_inventory_all",
  inventorySeeds: "inventory/icons/icon_inventory_seeds",
  inventoryMaterials: "inventory/icons/icon_inventory_materials",
  inventoryProducts: "inventory/icons/icon_inventory_products",
  inventorySellDialogBg: "inventory/dialogs/bg_sell_dialog",
  inventorySellResultBg: "inventory/dialogs/bg_sell_result",
  dialogButtonNeutral: "common/buttons/btn_dialog_neutral",
  dialogButtonConfirm: "common/buttons/btn_dialog_confirm",
  buttonSkinRose: "common/buttons/btn_button_rose",
  buttonSkinAmber: "common/buttons/btn_button_amber",
  buttonSkinPeach: "common/buttons/btn_button_peach",
  btnSellMinus: "inventory/buttons/btn_sell_minus",
  btnSellPlus: "inventory/buttons/btn_sell_plus",
  marketplaceTabsSeeds: "shop/tabs/shop_tabs_categories_sheet",
  marketplaceTabsTools: "shop/tabs/shop_tabs_categories_sheet",
  marketplaceTabsBuildings: "shop/tabs/shop_tabs_categories_sheet",
  marketplaceSeeds: "shop/icons/icon_shop_categories_sheet",
  marketplaceTools: "shop/icons/icon_shop_categories_sheet",
  marketplaceBuildings: "shop/icons/icon_shop_categories_sheet",
  achievementFirstPlant: "achievement/icons/icon_achievement_first_plant",
  achievementPlant50: "achievement/icons/icon_achievement_plant_50",
  achievementGold100: "achievement/icons/icon_achievement_gold_100",
  achievementGold10000: "achievement/icons/icon_achievement_gold_10000",
  achievementDiamond50: "achievement/icons/icon_achievement_diamond_50",
  achievementLevel10: "achievement/icons/icon_achievement_level_10",
  achievementLevel20: "achievement/icons/icon_achievement_level_20",
  achievementFirstCraft: "achievement/icons/icon_achievement_first_craft",
  achievementCraft50: "achievement/icons/icon_achievement_craft_50",
  achievementRecipesAll: "achievement/icons/icon_achievement_recipes_all",
  achievementCatalog20: "achievement/icons/icon_achievement_catalog_20",
  achievementCatalogAll: "achievement/icons/icon_achievement_catalog_all",
  achievementCatalogAllLocked: "achievement/icons/icon_achievement_catalog_all_locked",
  achievementPastureFirst: "achievement/icons/icon_achievement_pasture_first",
  achievementPasture50: "achievement/icons/icon_achievement_pasture_50",
  achievementCategoryPlanting: "achievement/categories/icon_achievement_category_planting",
  achievementCategoryCrafting: "achievement/categories/icon_achievement_category_crafting",
  achievementCategoryGrowth: "achievement/categories/icon_achievement_category_growth",
  achievementCategoryCollection: "achievement/categories/icon_achievement_category_collection",
  emptyMedal: "achievement/medal_wall/empty_medal",
  medalCabinet0: "achievement/medal_wall/cabinet_sheet",
  medalCabinet1: "achievement/medal_wall/cabinet_sheet",
  medalCabinet2: "achievement/medal_wall/cabinet_sheet",
  medalCabinet3: "achievement/medal_wall/cabinet_sheet",
  achievementMedalWallEntry: "achievement/medal_wall/icon_medal_wall_entry",
  achievementMedalWallBg: "achievement/medal_wall/bg_medal_wall",
  achievementMedalSlot: "achievement/medal_wall/bg_medal_slot",
  achievementMedalWallOrnamentLeft:
    "achievement/medal_wall/ornament_medal_wall_left",
  achievementMedalWallOrnamentRight:
    "achievement/medal_wall/ornament_medal_wall_right",
  seasonSpring: "shop/seasons/icon_season_spring",
  seasonSummer: "shop/seasons/icon_season_summer",
  seasonAutumn: "shop/seasons/icon_season_autumn",
  seasonWinter: "shop/seasons/icon_season_winter",
  titleCategoryLevel: "title/categories/icon_title_category_level",
  titleCategoryAchievement: "title/categories/icon_title_category_achievement",
  titleTabsLevel: "title/categories/title_tabs_level",
  titleTabsAchievement: "title/categories/title_tabs_achievement",
  craftChefTools: "craft/icons/icon_chef_tools",
  task1: "task/icons/icon_task_1",
  task2: "task/icons/icon_task_2",
  task3: "task/icons/icon_task_3",
  task4: "task/icons/icon_task_4",
  task5: "task/icons/icon_task_5",
  task6: "task/icons/icon_task_6",
  task7: "task/icons/icon_task_7",
  task8: "task/icons/icon_task_8",
  task9: "task/icons/icon_task_9",
  rewardGold: "task/rewards/icon_reward_gold",
  rewardSeed: "task/rewards/icon_reward_seed",
};

type LoadPriority = "interactive" | "background";

type DownloadTask = {
  run: () => Promise<SpriteFrame | null>;
  resolve: (value: SpriteFrame | null) => void;
};

type SheetFrameDefinition = {
  cap?: number;
  x: number;
  y: number;
  width: number;
  height: number;
};

// Both pasture actions share one 512 x 256 texture. Equal 256 x 256 cells
// guarantee identical runtime scale, padding, and text baseline.
const BUILDING_SHEET_FRAMES: Record<string, SheetFrameDefinition> = {
  barn: { x: 0, y: 0, width: 256, height: 256 },
  beehive: { x: 256, y: 0, width: 256, height: 256 },
  chickenCoop: { x: 512, y: 0, width: 256, height: 256 },
  fourSeasonGreenhouse: { x: 768, y: 0, width: 256, height: 256 },
  garden: { x: 1024, y: 0, width: 256, height: 256 },
  house: { x: 1280, y: 0, width: 256, height: 256 },
  warehouse: { x: 1536, y: 0, width: 256, height: 256 },
  well: { x: 1792, y: 0, width: 256, height: 256 },
};

const UI_SHEET_FRAMES: Record<string, SheetFrameDefinition> = {
  signFocusFront: { x: 2, y: 2, width: 368, height: 504 },
  signFocusBack: { x: 374, y: 2, width: 368, height: 504 },
  entryCalendar: { x: 2, y: 4, width: 160, height: 160 },
  entryPastureLevel: { x: 168, y: 2, width: 180, height: 164 },
  catalogUnlockCard: { x: 0, y: 0, width: 300, height: 400 },
  catalogStars0: { x: 302, y: 0, width: 144, height: 144 },
  catalogStars1: { x: 464, y: 0, width: 144, height: 144 },
  catalogStars2: { x: 302, y: 148, width: 144, height: 144 },
  catalogStars3: { x: 464, y: 148, width: 144, height: 144 },
  beehiveWorkerBee: { x: 1781, y: 0, width: 256, height: 256 },
  beehiveFeedTulip: { x: 1391, y: 390, width: 373, height: 373 },
  beehiveFeedRose: { x: 1391, y: 0, width: 390, height: 390 },
  beehiveFeedFlower: { x: 956, y: 0, width: 435, height: 435 },
  sceneBeehiveFlowers: { x: 956, y: 0, width: 435, height: 435 },
  beehiveFeedSunflower: { x: 512, y: 0, width: 444, height: 444 },
  warehouseStorageChest: { x: 1183, y: 0, width: 320, height: 244 },
  warehouseStorageScroll: { x: 0, y: 0, width: 1024, height: 1096 },
  barnCowSelectionPointer: { x: 1504, y: 768, width: 96, height: 128 },
  barnCowDa: { x: 1760, y: 754, width: 248, height: 242 },
  barnCowMoo: { x: 1760, y: 512, width: 248, height: 242 },
  barnGroomMudA: { x: 1512, y: 1080, width: 112, height: 112 },
  barnGroomMudB: { x: 1636, y: 1080, width: 112, height: 112 },
  barnGroomPuff: { x: 1760, y: 1080, width: 112, height: 112 },
  barnGroomSpark: { x: 1884, y: 1080, width: 112, height: 112 },
  barnGroomBrush: { x: 1504, y: 512, width: 256, height: 256 },
  barnCowDaPortrait: { x: 1760, y: 256, width: 256, height: 256 },
  sceneBarnCowStatus: { x: 1504, y: 256, width: 256, height: 256 },
  barnCowMooPortrait: { x: 1504, y: 256, width: 256, height: 256 },
  barnMilkGrip: { x: 1760, y: 0, width: 256, height: 256 },
  barnMilkBottle: { x: 1504, y: 0, width: 256, height: 256 },
  barnRearFence: { x: 752, y: 0, width: 752, height: 1359 },
  barnForegroundFence: { x: 0, y: 0, width: 752, height: 1359 },
  sceneGreenhouseSlotPlus: { x: 1152, y: 192, width: 192, height: 72 },
  sceneGreenhouseSlotPlus1: { x: 1344, y: 192, width: 192, height: 72 },
  sceneGreenhouseSlotPlus2: { x: 1152, y: 264, width: 192, height: 72 },
  sceneGreenhouseSlotPlus3: { x: 1344, y: 264, width: 192, height: 72 },
  sceneGreenhouseSlotPlus4: { x: 1152, y: 336, width: 192, height: 72 },
  sceneGreenhouseSlotPlus5: { x: 1344, y: 336, width: 192, height: 72 },
  greenhouseSlotUnlock: { x: 1024, y: 0, width: 256, height: 192 },
  greenhousePotReady: { x: 768, y: 0, width: 256, height: 192 },
  greenhousePot: { x: 512, y: 0, width: 256, height: 192 },
  greenhouseTomatoMature: { x: 0, y: 0, width: 512, height: 512 },
  flowerRoomExpand: { x: 1536, y: 1104, width: 192, height: 72 },
  flowerRoomExpand1: { x: 1728, y: 1104, width: 192, height: 72 },
  flowerRoomExpand2: { x: 1536, y: 1176, width: 192, height: 72 },
  flowerRoomExpand3: { x: 1728, y: 1176, width: 192, height: 72 },
  flowerRoomExpand4: { x: 1536, y: 1248, width: 192, height: 72 },
  flowerRoomExpand5: { x: 1728, y: 1248, width: 192, height: 72 },
  flowerRoomExpand6: { x: 1536, y: 1320, width: 192, height: 72 },
  flowerRoomExpand7: { x: 1728, y: 1320, width: 192, height: 72 },
  flowerRoomPotReady: { x: 1792, y: 912, width: 256, height: 192 },
  flowerRoomPot: { x: 1536, y: 912, width: 256, height: 192 },
  flowerSeedRose: { x: 1792, y: 656, width: 256, height: 256 },
  flowerSeedTulip: { x: 1536, y: 656, width: 256, height: 256 },
  flowerSeedFlower: { x: 1792, y: 400, width: 256, height: 256 },
  flowerSeedSunflower: { x: 1536, y: 400, width: 256, height: 256 },
  flowerSlotCardBg: { x: 1536, y: 0, width: 272, height: 400 },
  beehiveSlotCardBg: { x: 1536, y: 0, width: 272, height: 400 },
  interactionCardBg: { x: 1536, y: 0, width: 272, height: 400 },
  houseDecorDust: { x: 390, y: 562, width: 160, height: 119 },
  navBag: { x: 0, y: 0, width: 256, height: 256 },
  // Center of the grass line in the 768x1376 sources is y=354 (winter 353).
  // Clip the same height in every season, retaining y=353 in frame coordinates.
  bgWorkshopSpring: { x: 0, y: 1, width: 768, height: 1375 },
  bgWorkshopSummer: { x: 0, y: 1, width: 768, height: 1375 },
  bgWorkshopAutumn: { x: 0, y: 1, width: 768, height: 1375 },
  bgWorkshopWinter: { x: 0, y: 0, width: 768, height: 1375 },
  workshopPlotSpring: { x: 0, y: 0, width: 512, height: 512 },
  millMotion0: { x: 0, y: 0, width: 224, height: 224 },
  millMotion1: { x: 224, y: 0, width: 224, height: 224 },
  millMotion2: { x: 448, y: 0, width: 224, height: 224 },
  millMotion3: { x: 672, y: 0, width: 224, height: 224 },
  millMotion4: { x: 896, y: 0, width: 224, height: 224 },
  millMotion5: { x: 1120, y: 0, width: 224, height: 224 },
  millMotion6: { x: 1344, y: 0, width: 224, height: 224 },
  millMotion7: { x: 1568, y: 0, width: 224, height: 224 },
  millMotion8: { x: 0, y: 224, width: 224, height: 224 },
  millMotion9: { x: 224, y: 224, width: 224, height: 224 },
  millMotion10: { x: 448, y: 224, width: 224, height: 224 },
  millMotion11: { x: 672, y: 224, width: 224, height: 224 },
  millMotion12: { x: 896, y: 224, width: 224, height: 224 },
  millMotion13: { x: 1120, y: 224, width: 224, height: 224 },
  millMotion14: { x: 1344, y: 224, width: 224, height: 224 },
  millMotion15: { x: 1568, y: 224, width: 224, height: 224 },
  millMotion16: { x: 0, y: 448, width: 224, height: 224 },
  millMotion17: { x: 224, y: 448, width: 224, height: 224 },
  millMotion18: { x: 448, y: 448, width: 224, height: 224 },
  millMotion19: { x: 672, y: 448, width: 224, height: 224 },
  millMotion20: { x: 896, y: 448, width: 224, height: 224 },
  millMotion21: { x: 1120, y: 448, width: 224, height: 224 },
  millMotion22: { x: 1344, y: 448, width: 224, height: 224 },
  millMotion23: { x: 1568, y: 448, width: 224, height: 224 },
  millMotion24: { x: 0, y: 672, width: 224, height: 224 },
  millMotion25: { x: 224, y: 672, width: 224, height: 224 },
  millMotion26: { x: 448, y: 672, width: 224, height: 224 },
  millMotion27: { x: 672, y: 672, width: 224, height: 224 },
  millMotion28: { x: 896, y: 672, width: 224, height: 224 },
  millMotion29: { x: 1120, y: 672, width: 224, height: 224 },
  millMotion30: { x: 1344, y: 672, width: 224, height: 224 },
  millMotion31: { x: 1568, y: 672, width: 224, height: 224 },
  blueprint_barn: { x: 0, y: 0, width: 256, height: 256 },
  blueprint_beehive: { x: 256, y: 0, width: 256, height: 256 },
  blueprint_chickenCoop: { x: 512, y: 0, width: 256, height: 256 },
  blueprint_fourSeasonGreenhouse: { x: 768, y: 0, width: 256, height: 256 },
  blueprint_garden: { x: 1024, y: 0, width: 256, height: 256 },
  blueprint_house: { x: 0, y: 256, width: 256, height: 256 },
  blueprint_warehouse: { x: 256, y: 256, width: 256, height: 256 },
  blueprint_well: { x: 512, y: 256, width: 256, height: 256 },
  blueprint_workshop0: { x: 768, y: 256, width: 256, height: 256 },
  blueprint_workshop1: { x: 1024, y: 256, width: 256, height: 256 },
  blueprint_workshop2: { x: 0, y: 512, width: 256, height: 256 },
  blueprint_workshop3: { x: 256, y: 512, width: 256, height: 256 },
  blueprint_workshop4: { x: 512, y: 512, width: 256, height: 256 },
  blueprint_workshop5: { x: 768, y: 512, width: 256, height: 256 },
  blueprint_workshop6: { x: 1024, y: 512, width: 256, height: 256 },
  workshopPadSpring: { x: 0, y: 0, width: 512, height: 512 },
  workshopPlotSummer: { x: 512, y: 0, width: 512, height: 512 },
  workshopPadSummer: { x: 512, y: 0, width: 512, height: 512 },
  workshopPlotAutumn: { x: 0, y: 512, width: 512, height: 512 },
  workshopPadAutumn: { x: 0, y: 512, width: 512, height: 512 },
  workshopPlotWinter: { x: 512, y: 512, width: 512, height: 512 },
  workshopPadWinter: { x: 512, y: 512, width: 512, height: 512 },
  workshop0: { x: 0, y: 0, width: 256, height: 256 },
  workshop1: { x: 256, y: 0, width: 256, height: 256 },
  workshop2: { x: 512, y: 0, width: 256, height: 256 },
  workshop3: { x: 768, y: 0, width: 256, height: 256 },
  workshop4: { x: 1024, y: 0, width: 256, height: 256 },
  workshop5: { x: 1280, y: 0, width: 256, height: 256 },
  workshop6: { x: 1536, y: 0, width: 256, height: 256 },
  navTask: { x: 512, y: 0, width: 256, height: 256 },
  orderRed: { x: 0, y: 0, width: 256, height: 256 },
  orderYellow: { x: 256, y: 0, width: 256, height: 256 },
  orderBlue: { x: 512, y: 0, width: 256, height: 256 },
  orderGreen: { x: 0, y: 256, width: 256, height: 256 },
  orderRabbit: { x: 256, y: 256, width: 256, height: 256 },
  orderCow: { x: 512, y: 256, width: 256, height: 256 },
  orderHen: { x: 0, y: 512, width: 256, height: 256 },
  orderSheep: { x: 256, y: 512, width: 256, height: 256 },
  orderSwap: { x: 512, y: 512, width: 256, height: 256 },
  navOrder: { x: 768, y: 0, width: 256, height: 256 },
  navSpring: { x: 0, y: 256, width: 256, height: 256 },
  navSummer: { x: 256, y: 256, width: 256, height: 256 },
  navAutumn: { x: 512, y: 256, width: 256, height: 256 },
  navWinter: { x: 768, y: 256, width: 256, height: 256 },
  marketplaceTabsSeeds: { x: 0, y: 0, width: 1086, height: 181 },
  marketplaceTabsTools: { x: 1086, y: 0, width: 1086, height: 181 },
  marketplaceTabsBuildings: { x: 2172, y: 0, width: 1086, height: 181 },
  marketplaceSeeds: { x: 0, y: 0, width: 256, height: 256 },
  marketplaceTools: { x: 256, y: 0, width: 256, height: 256 },
  marketplaceBuildings: { x: 512, y: 0, width: 256, height: 256 },
  inventorySlotSkin: { x: 8, y: 168, width: 128, height: 144 },
  rewardDisc: { x: 8, y: 8, width: 144, height: 144 },
  currencyPill: { x: 164, y: 32, width: 336, height: 96 },
  progressTrack: { x: 8, y: 4, width: 320, height: 40, cap: 24 },
  progressGold: { x: 8, y: 52, width: 320, height: 40, cap: 24 },
  progressGreen: { x: 8, y: 100, width: 320, height: 40, cap: 24 },
  cropGrowthBubble: cropStatusBubbleFrame(0),
  cropHarvestBubble: cropStatusBubbleFrame(1),
  fieldSpring: { x: 0, y: 0, width: 512, height: 512 },
  fieldSummer: { x: 512, y: 0, width: 512, height: 512 },
  fieldAutumn: { x: 1024, y: 0, width: 512, height: 512 },
  fieldWinter: { x: 1536, y: 0, width: 512, height: 512 },
  lockedFieldSpring: { x: 0, y: 512, width: 512, height: 512 },
  lockedFieldSummer: { x: 512, y: 512, width: 512, height: 512 },
  lockedFieldAutumn: { x: 1024, y: 512, width: 512, height: 512 },
  lockedFieldWinter: { x: 1536, y: 512, width: 512, height: 512 },
  buildingPadSpring: { x: 0, y: 0, width: 512, height: 512 },
  buildingPadSummer: { x: 512, y: 0, width: 512, height: 512 },
  buildingPadAutumn: { x: 1024, y: 0, width: 512, height: 512 },
  buildingPadWinter: { x: 1536, y: 0, width: 512, height: 512 },
  lockedPastureSpring: { x: 0, y: 512, width: 512, height: 512 },
  lockedPastureSummer: { x: 512, y: 512, width: 512, height: 512 },
  lockedPastureAutumn: { x: 1024, y: 512, width: 512, height: 512 },
  lockedPastureWinter: { x: 1536, y: 512, width: 512, height: 512 },
  chickenCoopBackBand: { x: 0, y: 0, width: 752, height: 650 },
  chickenCoopNestBand: { x: 0, y: 650, width: 752, height: 70 },
  chickenSelectionPointer: { x: 1072, y: 744, width: 96, height: 128 },
  chickenHenWhite: { x: 228, y: 676, width: 264, height: 264 },
  chickenHenBuff: { x: 500, y: 676, width: 264, height: 264 },
  chickenHenRed: { x: 772, y: 676, width: 264, height: 264 },
  sceneChickenChick: { x: 500, y: 676, width: 264, height: 264 },
  chickenNestPaint0_0: { x: 0, y: 0, width: 256, height: 224 },
  chickenNestPaint0_1: { x: 256, y: 0, width: 256, height: 224 },
  chickenNestPaint0_2: { x: 512, y: 0, width: 256, height: 224 },
  chickenNestPaint0_3: { x: 768, y: 0, width: 256, height: 224 },
  chickenNestPaint0_4: { x: 1024, y: 0, width: 256, height: 224 },
  chickenNestPaint0_5: { x: 1280, y: 0, width: 256, height: 224 },
  chickenNestPaint1_0: { x: 0, y: 224, width: 256, height: 224 },
  chickenNestPaint1_1: { x: 256, y: 224, width: 256, height: 224 },
  chickenNestPaint1_2: { x: 512, y: 224, width: 256, height: 224 },
  chickenNestPaint1_3: { x: 768, y: 224, width: 256, height: 224 },
  chickenNestPaint1_4: { x: 1024, y: 224, width: 256, height: 224 },
  chickenNestPaint1_5: { x: 1280, y: 224, width: 256, height: 224 },
  chickenNestPaint2_0: { x: 0, y: 448, width: 256, height: 224 },
  chickenNestPaint2_1: { x: 256, y: 448, width: 256, height: 224 },
  chickenNestPaint2_2: { x: 512, y: 448, width: 256, height: 224 },
  chickenNestPaint2_3: { x: 768, y: 448, width: 256, height: 224 },
  chickenNestPaint2_4: { x: 1024, y: 448, width: 256, height: 224 },
  chickenNestPaint2_5: { x: 1280, y: 448, width: 256, height: 224 },
  chickenCoopFrontBand: { x: 0, y: 720, width: 752, height: 639 },
  houseDecorFrame: { x: 6, y: 6, width: 148, height: 118 },
  houseDecorRose: { x: 160, y: 6, width: 148, height: 118 },
  houseDecorDaisy: { x: 314, y: 6, width: 148, height: 118 },
  houseDecorShelf: { x: 468, y: 21, width: 180, height: 88 },
  houseDecorShelfLip: { x: 654, y: 21, width: 180, height: 88 },
  houseDecorEmptyPlaque: { x: 544, y: 452, width: 76, height: 52 },
  houseDecorEditDot: { x: 626, y: 456, width: 44, height: 44 },
  houseDecorChoice: { x: 466, y: 294, width: 168, height: 106 },
  houseDecorChoiceSelected: { x: 640, y: 294, width: 168, height: 106 },
  houseDecorClockHour: { x: 420, y: 433, width: 34, height: 90 },
  houseDecorClockMinute: { x: 460, y: 418, width: 28, height: 120 },
  houseDecorClockHub: { x: 494, y: 456, width: 44, height: 44 },
  houseDecorWallClock: { x: 270, y: 406, width: 144, height: 144 },
  houseDecorTeapot: { x: 6, y: 417, width: 152, height: 121 },
  houseDecorCandle: { x: 164, y: 406, width: 100, height: 144 },
  houseDecorCup: { x: 442, y: 139, width: 152, height: 139 },
  houseDecorRug: { x: 6, y: 728, width: 672, height: 213 },
  houseDecorSageRug: { x: 6, y: 950, width: 672, height: 213 },
  houseDecorTableFront: { x: 6, y: 562, width: 224, height: 148 },
  houseDecorBook: { x: 236, y: 562, width: 140, height: 94 },
  houseDecorRugThumb: { x: 676, y: 411, width: 160, height: 63 },
  houseDecorSageRugThumb: { x: 676, y: 480, width: 159, height: 64 },
  houseDecorStoolFront: { x: 6, y: 130, width: 200, height: 158 },
  houseDecorLamp: { x: 600, y: 130, width: 153, height: 158 },
  houseDecorVase: { x: 759, y: 130, width: 111, height: 158 },
  wellRopeFrame0: { x: 4, y: 4, width: 180, height: 282 },
  wellRopeFrame1: { x: 192, y: 4, width: 180, height: 282 },
  wellRopeFrame2: { x: 380, y: 4, width: 180, height: 282 },
  wellRopeFrame3: { x: 568, y: 4, width: 180, height: 282 },
  wellRopeFrame4: { x: 4, y: 294, width: 180, height: 282 },
  wellRopeFrame5: { x: 192, y: 294, width: 180, height: 282 },
  wellRopeFrame6: { x: 380, y: 294, width: 180, height: 282 },
  wellRopeFrame7: { x: 568, y: 294, width: 180, height: 282 },
  wellRopeFrame8: { x: 4, y: 584, width: 180, height: 282 },
  wellRopeFrame9: { x: 192, y: 584, width: 180, height: 282 },
  wellRopeFrame10: { x: 380, y: 584, width: 180, height: 282 },
  wellRopeFrame11: { x: 568, y: 584, width: 180, height: 282 },
  wellRopeFrame12: { x: 4, y: 874, width: 180, height: 282 },
  wellCrankPose0: { x: 752, y: 0, width: 166, height: 184 },
  wellCrankPose1: { x: 918, y: 0, width: 166, height: 184 },
  wellCrankPose2: { x: 1084, y: 0, width: 166, height: 184 },
  wellCrankPose3: { x: 1250, y: 0, width: 166, height: 184 },
  wellCrankPose4: { x: 752, y: 184, width: 166, height: 184 },
  wellCrankPose5: { x: 918, y: 184, width: 166, height: 184 },
  wellCrankPose6: { x: 1084, y: 184, width: 166, height: 184 },
  wellCrankPose7: { x: 1250, y: 184, width: 166, height: 184 },
  wellCrankPose8: { x: 752, y: 368, width: 166, height: 184 },
  wellCrankPose9: { x: 918, y: 368, width: 166, height: 184 },
  wellCrankPose10: { x: 1084, y: 368, width: 166, height: 184 },
  wellCrankPose11: { x: 1250, y: 368, width: 166, height: 184 },
  wellCrankPose12: { x: 752, y: 552, width: 166, height: 184 },
  wellHoistBucket: { x: 1617, y: 183, width: 92, height: 98 },
  wellHudYieldCard: { x: 752, y: 736, width: 270, height: 300 },
  wellHudTray: { x: 1025, y: 736, width: 522, height: 294 },
  wellHudTrack: { x: 752, y: 1044, width: 462, height: 30 },
  wellHudFill: { x: 752, y: 1078, width: 450, height: 18 },
  wellHudDrop: { x: 752, y: 1097, width: 96, height: 96 },
  wellHudClock: { x: 850, y: 1097, width: 96, height: 96 },
  wellHudArrow: { x: 948, y: 1097, width: 96, height: 96 },
  wellHudBolt: { x: 1046, y: 1097, width: 96, height: 96 },
  wellHudCheck: { x: 1144, y: 1097, width: 96, height: 96 },
  wellHudWarn: { x: 1242, y: 1097, width: 96, height: 96 },
  wellHudCrank: { x: 1340, y: 1097, width: 96, height: 96 },
  wellHudBucket: { x: 1438, y: 1097, width: 96, height: 96 },
  beehiveBackBand: { x: 0, y: 0, width: 752, height: 327 },
  beehiveFixtureBand: { x: 0, y: 327, width: 752, height: 500 },
  beehiveFrontBand: { x: 0, y: 827, width: 752, height: 532 },
  medalCabinet0: { x: 0, y: 0, width: 320, height: 208 },
  medalCabinet1: { x: 320, y: 0, width: 320, height: 208 },
  medalCabinet2: { x: 0, y: 208, width: 320, height: 208 },
  medalCabinet3: { x: 320, y: 208, width: 320, height: 208 },
  avatarMotionPose0: { x: 0, y: 0, width: 192, height: 192 },
  avatarMotionPose1: { x: 192, y: 0, width: 192, height: 192 },
  avatarMotionPose2: { x: 384, y: 0, width: 192, height: 192 },
  avatarMotionPose3: { x: 576, y: 0, width: 192, height: 192 },
  avatarMotionFace1: { x: 0, y: 192, width: 192, height: 192 },
  avatarMotionFace2: { x: 192, y: 192, width: 192, height: 192 },
  avatarMotionPose4: { x: 384, y: 192, width: 192, height: 192 },
  avatarMotionPose5: { x: 576, y: 192, width: 192, height: 192 },
  avatarMotionSparkle: { x: 0, y: 576, width: 192, height: 192 },
  avatarMotionPose6: { x: 192, y: 576, width: 192, height: 192 },
  avatarMotionFace3: { x: 576, y: 576, width: 192, height: 192 },
  avatarMotionScarf: { x: 0, y: 768, width: 192, height: 192 },
  avatarMotionOutfit0: { x: 0, y: 384, width: 192, height: 192 },
  avatarMotionOutfit1: { x: 192, y: 384, width: 192, height: 192 },
  avatarMotionOutfit2: { x: 384, y: 384, width: 192, height: 192 },
  avatarMotionOutfit3: { x: 576, y: 384, width: 192, height: 192 },
  beehiveLiquidStage1: { x: 0, y: 0, width: 128, height: 128 },
  beehiveLiquidStage2: { x: 128, y: 0, width: 128, height: 128 },
  beehiveLiquidStage3: { x: 256, y: 0, width: 128, height: 128 },
  beehiveLiquidStage4: { x: 384, y: 0, width: 128, height: 128 },
  beehiveLiquidStage5: { x: 0, y: 128, width: 128, height: 128 },
  beehiveLiquidStage6: { x: 128, y: 128, width: 128, height: 128 },
  beehiveLiquidStage7: { x: 256, y: 128, width: 128, height: 128 },
  beehiveLiquidStage8: { x: 384, y: 128, width: 128, height: 128 },
  beehiveBottleStage0: { x: 0, y: 256, width: 128, height: 128 },
  beehiveBottleStage1: { x: 128, y: 256, width: 128, height: 128 },
  beehiveBottleStage2: { x: 256, y: 256, width: 128, height: 128 },
  beehiveHoneyDrop: { x: 384, y: 256, width: 128, height: 128 },
  beehiveWaxSeal: { x: 0, y: 384, width: 128, height: 128 },
  beehiveHoneyOverflow: { x: 128, y: 384, width: 128, height: 128 },
  // Each flower-house texture stores stages 1/2/3 in three 512 px cells.
  // The shared source cache downloads one sheet per flower, while the public
  // icon keys continue returning an independent 512 x 512 SpriteFrame.
  flowerGrowthSunflowerStage1: { x: 0, y: 0, width: 512, height: 512 },
  flowerGrowthSunflowerStage2: { x: 512, y: 0, width: 512, height: 512 },
  flowerGrowthSunflowerStage3: { x: 1024, y: 0, width: 512, height: 512 },
  flowerGrowthFlowerStage1: { x: 0, y: 512, width: 512, height: 512 },
  flowerGrowthFlowerStage2: { x: 512, y: 512, width: 512, height: 512 },
  flowerGrowthFlowerStage3: { x: 1024, y: 512, width: 512, height: 512 },
  flowerGrowthTulipStage1: { x: 0, y: 1024, width: 512, height: 512 },
  flowerGrowthTulipStage2: { x: 512, y: 1024, width: 512, height: 512 },
  flowerGrowthTulipStage3: { x: 1024, y: 1024, width: 512, height: 512 },
  flowerGrowthRoseStage1: { x: 0, y: 1536, width: 512, height: 512 },
  flowerGrowthRoseStage2: { x: 512, y: 1536, width: 512, height: 512 },
  flowerGrowthRoseStage3: { x: 1024, y: 1536, width: 512, height: 512 },
};

// The kitchen uses eight columns to keep its warmup and boiling frames below 4096px. All frames reuse the same texture.
[[404,320], [176,248], [496,440], [292,464], [248,412], [296,440]].forEach(([width,height], i) => {
  const cols = i === 2 || i === 3 ? 8 : 4;
  for (let frame = 0; frame < (i === 2 ? 65 : i === 3 ? 49 : i === 4 ? 25 : i === 1 ? 17 : 33); frame++) {
    const key = "workshopMotion" + (i + 1) + "_" + frame;
    UI_ICON_MAP[key] = UI_ICON_MAP["workshopMotion" + (i + 1) + "_0"];
    UI_SHEET_FRAMES[key] = {
      x: (frame % cols) * width, y: Math.floor(frame / cols) * height, width, height,
    };
  }
});


// Matches Server/tools/build_crop_status_bubbles.py; the first two frames
// are the shared growth and harvest skins.
function cropStatusBubbleFrame(index: number): SheetFrameDefinition {
  return { x: index % 8 * 128 + 4, y: Math.floor(index / 8) * 120 + 4, width: 120, height: 112 };
}

for (const [index, cropType] of CROP_HARVEST_BUBBLE_IDS.entries()) {
  const key = `cropHarvestIcon_${cropType}`;
  UI_ICON_MAP[key] = UI_ICON_MAP.cropHarvestBubble;
  const cell = cropStatusBubbleFrame(index + 2);
  // Crop around the miniature's center (60, 34), keeping a transparent gutter.
  UI_SHEET_FRAMES[key] = { x: cell.x + 36, y: cell.y + 12, width: 48, height: 44 };
}

export function getCropHarvestIconKey(cropType: string): string | null {
  const key = `cropHarvestIcon_${cropType}`;
  return UI_SHEET_FRAMES[key] ? key : null;
}

function extractSheetFrame(
  source: SpriteFrame,
  definition: SheetFrameDefinition | undefined,
): SpriteFrame {
  if (!definition) return source;
  const frame = new SpriteFrame();
  frame.texture = source.texture;
  frame.rect = new Rect(
    definition.x,
    definition.y,
    definition.width,
    definition.height,
  );
  frame.originalSize = new Size(definition.width, definition.height);
  if (definition.cap) {
    frame.insetLeft = definition.cap;
    frame.insetRight = definition.cap;
  }
  return frame;
}

type CropStageSheetDefinition = SheetFrameDefinition & {
  cropId: string;
  season?: "spring" | "summer" | "autumn" | "winter";
  sourceCategory?: string;
  sourceAssetId?: string;
};

function resolveCropStageSheet(
  imageId: string,
): CropStageSheetDefinition | null {
  const match = /^(.+)_stage_([123])(?:_(spring|summer|autumn|winter))?$/.exec(imageId);
  if (!match) return null;
  const stageIndex = Number(match[2]) - 1;
  const cropId = match[1];
  const season = match[3] as CropStageSheetDefinition["season"];
  const atlas = resolveCropStageAtlasSource(cropId, season);
  return {
    cropId,
    season,
    sourceCategory: atlas?.category,
    sourceAssetId: atlas?.assetId,
    x: stageIndex * 512,
    y: (atlas?.row || 0) * 512,
    width: 512,
    height: 512,
  };
}

const MAX_CONCURRENT_IMAGE_DOWNLOADS = 4;

export class ImageCache {
  private static instance: ImageCache;
  private cache: Map<string, SpriteFrame> = new Map();
  private pending: Map<string, Promise<SpriteFrame | null>> = new Map();
  private failed: Set<string> = new Set();
  private activeDownloads = 0;
  private interactiveQueue: DownloadTask[] = [];
  private backgroundQueue: DownloadTask[] = [];

  static getInstance(): ImageCache {
    if (!ImageCache.instance) ImageCache.instance = new ImageCache();
    return ImageCache.instance;
  }

  /** 鑾峰彇鐗╁搧鍥剧墖 URL */
  getItemUrl(itemId: string): string {
    const imageId = resolveItemImageId(itemId);
    if (BUILDING_SHEET_FRAMES[imageId]) {
      const url = ServerConfig.getItemImageUrl("Buildings", "buildings_sheet");
      return `${url}${url.includes("?") ? "&" : "?"}v=${BUILDING_ASSET_REVISION}`;
    }
    const stageSheet = resolveCropStageSheet(imageId);
    const stageCategoryId = stageSheet ? `${stageSheet.cropId}_stage_1` : imageId;
    const cat =
      stageSheet?.sourceCategory ||
      CATEGORY_MAP[itemId] || CATEGORY_MAP[imageId] || CATEGORY_MAP[stageCategoryId] || "Vegetables";
    const assetId = stageSheet?.sourceAssetId || (stageSheet
      ? `${stageSheet.cropId}_stages${stageSheet.season ? `_${stageSheet.season}` : ""}`
      : imageId);
    const url = ServerConfig.getItemImageUrl(cat, assetId);
    return `${url}${url.includes("?") ? "&" : "?"}v=${ITEM_ASSET_REVISION}`;
  }

  /** 鑾峰彇 UI 鍥炬爣 URL */
  getUiIconUrl(iconName: string): string {
    const filename = UI_ICON_MAP[iconName] || iconName;
    const url = filename.startsWith("../items/")
      ? `${ServerConfig.imageBaseUrl}/${filename.slice("../items/".length)}.png`
      : ServerConfig.getUiImageUrl(filename);
    const revision = filename.startsWith("common/buttons/btn_button_") ? "common-button-size-01" :
      filename === "avatar_motion/avatar_motion_sheet" ? "avatar-motion-hud-08" :
      filename === "farm/pasture/icon_hammer" ? "hammer-painted-01" : getUiFrameRevision(iconName);
    return `${url}${url.includes("?") ? "&" : "?"}v=${revision}`;
  }

  /** 鍔犺浇 UI 鍥炬爣锛屽甫缂撳瓨鍜屽苟鍙戝幓閲?*/
  async loadUiIcon(
    iconName: string,
    timeout = 8000,
    priority: LoadPriority = "interactive",
  ): Promise<SpriteFrame | null> {
    const revision = getUiFrameRevision(iconName);
    const cacheKey = `_ui_${iconName}@${revision}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    if (this.failed.has(cacheKey)) return null;

    const pending = this.pending.get(cacheKey);
    if (pending) return pending;

    const filename = UI_ICON_MAP[iconName] || iconName;
    const sourceCacheKey = `_ui_source_${filename}@${revision}`;
    let sourcePromise: Promise<SpriteFrame | null>;
    const sourceCached = this.cache.get(sourceCacheKey);
    if (sourceCached) {
      sourcePromise = Promise.resolve(sourceCached);
    } else {
      const sourcePending = this.pending.get(sourceCacheKey);
      if (sourcePending) {
        sourcePromise = sourcePending;
      } else {
        sourcePromise = this.enqueueDownload(
          this.getUiIconUrl(iconName),
          timeout,
          priority,
        )
          .then((source) => {
            if (source) this.cache.set(sourceCacheKey, source);
            this.pending.delete(sourceCacheKey);
            return source;
          })
          .catch(() => {
            this.pending.delete(sourceCacheKey);
            return null;
          });
        this.pending.set(sourceCacheKey, sourcePromise);
      }
    }

    const promise = sourcePromise
      .then((source) => {
        const iconFrame = source
          ? extractSheetFrame(source, UI_SHEET_FRAMES[iconName])
          : null;
        if (iconFrame) this.cache.set(cacheKey, iconFrame);
        else this.failed.add(cacheKey);
        this.pending.delete(cacheKey);
        return iconFrame;
      })
      .catch(() => {
        this.failed.add(cacheKey);
        this.pending.delete(cacheKey);
        return null;
      });
    this.pending.set(cacheKey, promise);
    return promise;
  }

  /** 寮傛鍔犺浇鐗╁搧鍥剧墖锛屽甫缂撳瓨鍜屽苟鍙戝幓閲?*/
  async preloadUiIcons(
    iconNames: string[],
    priority: LoadPriority = "interactive",
  ): Promise<number> {
    const results = await Promise.all(
      iconNames.map((name) => this.loadUiIcon(name, 8000, priority)),
    );
    return results.filter(Boolean).length;
  }

  async load(
    itemId: string,
    timeout = 8000,
    priority: LoadPriority = "interactive",
  ): Promise<SpriteFrame | null> {
    const cacheKey = this.getItemCacheKey(itemId);
    // 鍐呭瓨缂撳瓨
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    // 闃叉骞跺彂閲嶅璇锋眰
    const pending = this.pending.get(cacheKey);
    if (pending) return pending;

    const imageId = resolveItemImageId(itemId);
    const buildingFrame = BUILDING_SHEET_FRAMES[imageId];
    const stageSheet = resolveCropStageSheet(imageId);
    const url = this.getItemUrl(itemId);
    if (buildingFrame) {
      const sourceCacheKey = `_item_buildings_sheet@${BUILDING_ASSET_REVISION}`;
      let sourcePromise = this.pending.get(sourceCacheKey);
      if (!sourcePromise) {
        const cachedSource = this.cache.get(sourceCacheKey);
        sourcePromise = cachedSource
          ? Promise.resolve(cachedSource)
          : this.enqueueDownload(url, timeout, priority).then((source) => {
              if (source) this.cache.set(sourceCacheKey, source);
              this.pending.delete(sourceCacheKey);
              return source;
            });
        this.pending.set(sourceCacheKey, sourcePromise);
      }
      const framePromise = sourcePromise
        .then((source) => {
          const frame = source ? extractSheetFrame(source, buildingFrame) : null;
          if (frame) this.cache.set(cacheKey, frame);
          this.pending.delete(cacheKey);
          return frame;
        })
        .catch((err) => {
          console.warn(`${TAG} ${itemId} building sheet slice failed:`, err);
          this.pending.delete(cacheKey);
          return null;
        });
      this.pending.set(cacheKey, framePromise);
      return framePromise;
    }
    if (stageSheet) {
      const category =
        stageSheet.sourceCategory ||
        CATEGORY_MAP[itemId] ||
        CATEGORY_MAP[imageId] ||
        CATEGORY_MAP[`${stageSheet.cropId}_stage_1`] ||
        "Vegetables";
      const sourceAssetId = stageSheet.sourceAssetId ||
        `${stageSheet.cropId}_stages${stageSheet.season ? `_${stageSheet.season}` : ""}`;
      const sourceCacheKey =
        `_item_stage_sheet_${category}/${sourceAssetId}@${ITEM_ASSET_REVISION}`;
      let sourcePromise: Promise<SpriteFrame | null>;
      const sourceCached = this.cache.get(sourceCacheKey);
      if (sourceCached) {
        sourcePromise = Promise.resolve(sourceCached);
      } else {
        const sourcePending = this.pending.get(sourceCacheKey);
        if (sourcePending) {
          sourcePromise = sourcePending;
        } else {
          sourcePromise = this.enqueueDownload(url, timeout, priority)
            .then((source) => {
              if (source) this.cache.set(sourceCacheKey, source);
              this.pending.delete(sourceCacheKey);
              return source;
            })
            .catch((err) => {
              console.warn(`${TAG} ${stageSheet.cropId} 鍥鹃泦鍔犺浇澶辫触:`, err);
              this.pending.delete(sourceCacheKey);
              return null;
            });
          this.pending.set(sourceCacheKey, sourcePromise);
        }
      }

      const stagePromise = sourcePromise
        .then((source) => {
          const frame = source
            ? extractSheetFrame(source, stageSheet)
            : null;
          if (frame) this.cache.set(cacheKey, frame);
          this.pending.delete(cacheKey);
          return frame;
        })
        .catch((err) => {
          console.warn(`${TAG} ${itemId} 鍥鹃泦鍒囩墖澶辫触:`, err);
          this.pending.delete(cacheKey);
          return null;
        });
      this.pending.set(cacheKey, stagePromise);
      return stagePromise;
    }

    const promise = this.enqueueDownload(url, timeout, priority)
      .then((sf) => {
        if (sf) this.cache.set(cacheKey, sf);
        this.pending.delete(cacheKey);
        return sf;
      })
      .catch((err) => {
        console.warn(`${TAG} ${itemId} 鍔犺浇澶辫触:`, err);
        this.pending.delete(cacheKey);
        return null;
      });

    this.pending.set(cacheKey, promise);
    return promise;
  }

  /** 鎵归噺棰勫姞杞斤紝鍙姞杞藉凡鏄犲皠鍒伴潤鎬佽祫婧愮洰褰曠殑鐗╁搧 */
  async preload(
    itemIds: string[],
    priority: LoadPriority = "background",
  ): Promise<number> {
    // 鍙鍔犺浇 CATEGORY_MAP 涓瓨鍦ㄧ殑鐗╁搧銆?
    const realIds = itemIds.filter((id) => CATEGORY_MAP[id]);
    const results = await Promise.all(
      realIds.map((id) => this.load(id, 8000, priority)),
    );
    const loaded = results.filter(Boolean).length;
    return loaded;
  }

  /**
   * 鍚姩闃舵缁熶竴鍔犺浇鍏ㄩ儴闈欐€佸浘鐗囥€?
   *
   * 涓荤晫闈㈠垱寤哄悗鍙厑璁歌鍙栧唴瀛樼紦瀛橈紝涓嶅啀鍦ㄩ潰鏉挎墦寮€銆佽妭鐐瑰垱寤烘椂鍙戣捣鍥剧墖璇锋眰銆?
   * `completed` 琛ㄧず宸茬粡缁撴潫鐨勮姹傛暟锛堝寘鍚け璐ヨ姹傦級锛屽洜姝よ繘搴︿笉浼氳鍧忚祫婧愬崱姝汇€?
   */
  getPreloadAssetTotal(): number {
    return (
      new Set(Object.keys(CATEGORY_MAP)).size +
      new Set(Object.keys(UI_ICON_MAP)).size
    );
  }

  async preloadAllAssets(
    onProgress?: (completed: number, total: number) => void,
  ): Promise<{ items: number; ui: number; failed: number; total: number }> {
    const itemIds = Array.from(new Set(Object.keys(CATEGORY_MAP)));
    const uiNames = Array.from(new Set(Object.keys(UI_ICON_MAP)));
    const total = itemIds.length + uiNames.length;
    let completed = 0;
    let failed = 0;
    let loadedItems = 0;
    let loadedUi = 0;

    onProgress?.(0, total);
    const complete = (loaded: boolean) => {
      completed++;
      if (!loaded) failed++;
      onProgress?.(completed, total);
    };

    const itemJobs = itemIds.map(async (itemId) => {
      const spriteFrame = await this.load(itemId, 8000, "interactive");
      if (spriteFrame) loadedItems++;
      complete(!!spriteFrame);
    });
    const uiJobs = uiNames.map(async (name) => {
      const spriteFrame = await this.loadUiIcon(name, 8000, "interactive");
      if (spriteFrame) loadedUi++;
      complete(!!spriteFrame);
    });

    await Promise.all([...itemJobs, ...uiJobs]);
    return {
      items: loadedItems,
      ui: loadedUi,
      failed,
      total,
    };
  }

  getCachedItem(itemId: string): SpriteFrame | null {
    return this.cache.get(this.getItemCacheKey(itemId)) || null;
  }

  getCachedUiIcon(iconName: string): SpriteFrame | null {
    return this.cache.get(`_ui_${iconName}@${getUiFrameRevision(iconName)}`) || null;
  }

  /** 灏?SpriteFrame 搴旂敤鍒?Sprite 缁勪欢锛屽姞杞藉け璐ユ椂鍏佽澶栧眰鑷 fallback */
  static async applyToSprite(
    spriteComp: import("cc").Sprite,
    itemId: string,
    fallbackEmoji?: string,
  ): Promise<void> {
    const sf = ImageCache.getInstance().getCachedItem(itemId);
    if (sf) {
      spriteComp.spriteFrame = sf;
    } else if (fallbackEmoji) {
      // 鍔犺浇澶辫触鏃剁粰 Sprite 涓€涓伆鑹茬姸鎬侊紝澶栧眰鍙户缁樉绀烘枃鏈?emoji 鍏滃簳銆?
      spriteComp.color = new Color(200, 200, 200);
    }
  }

  /**
   * 涓嬭浇 PNG 骞跺垱寤?SpriteFrame
   *
   * 娴佺▼锛氫紭鍏?assetManager.loadRemote锛涘け璐ュ悗鐢?XHR -> Blob -> ImageBitmap -> Texture2D銆?
   */
  private async downloadSpriteFrame(
    url: string,
    timeout: number,
  ): Promise<SpriteFrame | null> {
    const remote = await this.loadRemoteSpriteFrame(url, timeout);
    if (remote) return remote;

    // 1. XHR 涓嬭浇 ArrayBuffer
    const buffer = await this.download(url, timeout);
    if (!buffer) return null;

    // 2. 鍒涘缓 ImageBitmap锛岄儴鍒嗗皬娓告垙鐜鍙兘涓嶆敮鎸併€?
    const blob = new Blob([buffer], { type: "image/png" });
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch {
      return null;
    }

    // 3. 鍒涘缓 Cocos 绾圭悊閾捐矾
    const imageAsset = new ImageAsset(bitmap as any);
    const texture = new Texture2D();
    texture.image = imageAsset;
    configureUiTexture(texture);

    const spriteFrame = new SpriteFrame();
    spriteFrame.texture = texture;

    return spriteFrame;
  }

  private enqueueDownload(
    url: string,
    timeout: number,
    priority: LoadPriority,
  ): Promise<SpriteFrame | null> {
    return new Promise((resolve) => {
      const task: DownloadTask = {
        run: () => this.downloadSpriteFrame(url, timeout),
        resolve,
      };
      if (priority === "interactive") this.interactiveQueue.push(task);
      else this.backgroundQueue.push(task);
      this.pumpDownloadQueue();
    });
  }

  private pumpDownloadQueue() {
    while (this.activeDownloads < MAX_CONCURRENT_IMAGE_DOWNLOADS) {
      const task = this.interactiveQueue.shift() || this.backgroundQueue.shift();
      if (!task) return;
      this.activeDownloads++;
      task.run()
        .then(task.resolve, () => task.resolve(null))
        .then(() => {
          this.activeDownloads--;
          this.pumpDownloadQueue();
        });
    }
  }

  private loadRemoteSpriteFrame(
    url: string,
    timeout: number,
  ): Promise<SpriteFrame | null> {
    return new Promise((resolve) => {
      let done = false;
      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        resolve(null);
      }, timeout);

      assetManager.loadRemote<ImageAsset>(
        url,
        { ext: ".png" },
        (err, imageAsset) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (err || !imageAsset) {
            resolve(null);
            return;
          }

          const texture = new Texture2D();
          texture.image = imageAsset;
          configureUiTexture(texture);
          const spriteFrame = new SpriteFrame();
          spriteFrame.texture = texture;
          resolve(spriteFrame);
        },
      );
    });
  }

  /** XHR 涓嬭浇浜岃繘鍒舵暟鎹?*/
  private download(url: string, timeout: number): Promise<ArrayBuffer | null> {
    return new Promise((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("GET", url, true);
      xhr.responseType = "arraybuffer";
      xhr.timeout = timeout;

      xhr.onload = () => {
        resolve(xhr.status === 200 ? (xhr.response as ArrayBuffer) : null);
      };
      xhr.onerror = () => resolve(null);
      xhr.ontimeout = () => resolve(null);
      xhr.send();
    });
  }

  /** 娓呯┖缂撳瓨 */
  clear() {
    this.cache.clear();
    this.pending.clear();
    this.failed.clear();
    this.interactiveQueue.length = 0;
    this.backgroundQueue.length = 0;
  }

  /** 宸茬紦瀛樻暟閲?*/
  get size(): number {
    return this.cache.size;
  }

  /** 妫€鏌ユ槸鍚﹀凡缂撳瓨 */
  has(itemId: string): boolean {
    return this.cache.has(this.getItemCacheKey(itemId));
  }

  private getItemCacheKey(itemId: string): string {
    return `${itemId}@${ITEM_ASSET_REVISION}`;
  }
}

function configureUiTexture(texture: Texture2D) {
  const runtimeTexture = texture as any;
  runtimeTexture.setFilters?.(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  runtimeTexture.setMipFilter?.(0);
}
