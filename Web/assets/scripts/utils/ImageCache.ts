/**
 * 鍥剧墖鍔犺浇缂撳瓨绯荤粺
 *
 * 浠庡悗绔潤鎬佽祫婧愭湇鍔′笅杞界墿鍝?PNG锛屽苟缂撳瓨涓?SpriteFrame銆?
 * 鍓嶇閫氳繃 itemId 鑾峰彇鍥剧墖锛屼笉闇€瑕佸叧蹇冨叿浣?URL銆?
 *
 * 鍚庣鍥剧墖璺緞锛?assets/textures/items/{Category}/item_{itemId}.png
 */

import { SpriteFrame, Texture2D, ImageAsset, assetManager, Color, Rect, Size, Vec2, Sprite } from "cc";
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
  if (/^farm\/workshops\/animations\/motion_[1-6]$/.test(path)) return "parts-01";
  if (path.startsWith("farm/workshops/animations/") && MOTION_RECTS[path.slice("farm/workshops/animations/".length)]) return "packed-motion-03";
  if (path === "farm/common/buildings/blueprints") return "drawn-plans-02";
  if (iconName === "entryShop") return "market-awning-06";
  if (path === "farm/workshops/animations/process_parts") return "workshop-motion-23";
  if (["entryFarmArrow", "entryPastureArrow", "entryWorkshopArrow", "achievementMedalWallEntry"].indexOf(iconName) >= 0)
    return "district-entries-04";
  if (path.startsWith("farm/workshops/backgrounds/bg_workshop_")) return "workshop-horizon-03";
  if (path.startsWith("farm/workshops/rooms/room_")) return "workshop-layers-13";
  if (path === "farm/workshops/buildings/buildings") return "workshop-silhouettes-03";
  if (path === "farm/home/backgrounds/bg_farm_sky_hills" || path === "farm/pasture/backgrounds/bg_pasture_fence") return "spring-two-views-04";
  if (path === "farm/common/interior_scenes/well/atlas_well" ||
      path === "farm/common/interior_scenes/well/scene_well") return "20261223-one-rope-01";
  if (path === "farm/common/interior_scenes/barn/atlas_barn" ||
      path === "farm/common/interior_scenes/house/house_decor_sheet" ||
      /^farm\/common\/interior_scenes\/\w+\/scene_(barn|beehive|chicken_coop|flowerhouse|greenhouse|warehouse)$/.test(path)) return "20261223-room-fit-02";
  if (path === "farm/common/interior_scenes/warehouse/atlas_warehouse") return "20261223-scroll-03";
  if (path === "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse" ||
      path === "farm/common/interior_scenes/greenhouse/atlas_greenhouse") return "20261213-planters-06";
  if (UI_ICON_MAP[iconName] === "farm/common/interior_scenes/chicken_coop/atlas_chicken") return "20261223-hen-match-01";
  if (isInteriorAsset(UI_ICON_MAP[iconName] || iconName)) return INTERIOR_SCENE_REVISION;
  if (path === "common/navigation/tabbar_icons_seasons_sheet" || path === "common/navigation/icon_bag") return "20261223-rucksack-02";
  if (iconName === "catalog") return "nav-layers-02";
  if (UI_ICON_MAP[iconName] === "common/status/rewards/reward_currency_sheet") return "reward-flat-03";
  if (iconName === "achievementMedalWallOrnamentLeft" || iconName === "achievementMedalWallOrnamentRight") return "leaf-stars-01";
  if (path === "achievement/medal_wall/cabinet_sheet") return "door-out-02";
  if (path === "orders/order_board") return "pastel-planks-04";
  if (path === "catalog/catalog_bg") return "separate-cards-02";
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
  bgWorkshopSpring: "farm/workshops/backgrounds/bg_workshop_spring",
  bgWorkshopSummer: "farm/workshops/backgrounds/bg_workshop_summer",
  bgWorkshopAutumn: "farm/workshops/backgrounds/bg_workshop_autumn",
  bgWorkshopWinter: "farm/workshops/backgrounds/bg_workshop_winter",
  workshopPlotSpring: "farm/workshops/plots/workshop_plots",
  workshopPadSpring: "farm/workshops/plots/workshop_pads",
  workshopPlotSummer: "farm/workshops/plots/workshop_plots",
  workshopPadSummer: "farm/workshops/plots/workshop_pads",
  workshopPlotAutumn: "farm/workshops/plots/workshop_plots",
  workshopPadAutumn: "farm/workshops/plots/workshop_pads",
  workshopPlotWinter: "farm/workshops/plots/workshop_plots",
  workshopPadWinter: "farm/workshops/plots/workshop_pads",
  construction_barn_0: "farm/common/buildings/construction/barn",
  construction_chickenCoop_0: "farm/common/buildings/construction/chickenCoop",
  construction_workshop6_0: "farm/common/buildings/construction/workshop6",
  construction_beehive_0: "farm/common/buildings/construction/beehive",
  construction_fourSeasonGreenhouse_0: "farm/common/buildings/construction/fourSeasonGreenhouse",
  construction_well_0: "farm/common/buildings/construction/well",
  construction_garden_0: "farm/common/buildings/construction/garden",
  construction_house_0: "farm/common/buildings/construction/house",
  construction_warehouse_0: "farm/common/buildings/construction/warehouse",
  construction_workshop0_0: "farm/common/buildings/construction/workshop0",
  construction_workshop1_0: "farm/common/buildings/construction/workshop1",
  construction_workshop2_0: "farm/common/buildings/construction/workshop2",
  construction_workshop3_0: "farm/common/buildings/construction/workshop3",
  construction_workshop4_0: "farm/common/buildings/construction/workshop4",
  construction_workshop5_0: "farm/common/buildings/construction/workshop5",
  entryLedger: "ledger/icons/icon_ledger",
  ledgerSummary: "ledger/icons/ledger_summary",
  facilityLevel1: "farm/common/interior_scenes/levels",
  facilityLevel2: "farm/common/interior_scenes/levels",
  facilityLevel3: "farm/common/interior_scenes/levels",
  facilityLevel4: "farm/common/interior_scenes/levels",
  facilityLevel5: "farm/common/interior_scenes/levels",
  facilityTwinkle: "farm/common/interior_scenes/levels",
  upgradeStarEarned: "farm/common/buildings/upgrade/upgrade_sheet",
  upgradeStarNext: "farm/common/buildings/upgrade/upgrade_sheet",
  upgradeStarEmpty: "farm/common/buildings/upgrade/upgrade_sheet",
  upgradeArrow: "farm/common/buildings/upgrade/upgrade_sheet",
  roomDaisy: "farm/common/interior_scenes/levels",
  roomCloseCross: "farm/common/interior_scenes/levels",
  ledgerPaper: "ledger/backgrounds/ledger",
  meal_breakfast: "orders/meals/meals_sheet",
  meal_tea: "orders/meals/meals_sheet",
  meal_picnic: "orders/meals/meals_sheet",
  meal_orchard: "orders/meals/meals_sheet",
  meal_lunch: "orders/meals/meals_sheet",
  meal_cup: "orders/meals/meals_sheet",
  meal_ice: "orders/meals/meals_sheet",
  meal_crisp: "orders/meals/meals_sheet",
  meal_soup: "orders/meals/meals_sheet",
  workshop0: "farm/workshops/buildings/buildings",
  workshopMotion1_0: "farm/workshops/animations/motion_1",
  workshopMotion2_0: "farm/workshops/animations/motion_2",
  workshopMotion3_0: "farm/workshops/animations/motion_3",
  workshopMotion4_0: "farm/workshops/animations/motion_4",
  processPart8: "farm/workshops/animations/process_parts",
  workshopMotion5_0: "farm/workshops/animations/motion_5",
  workshopMotion6_0: "farm/workshops/animations/motion_6",
  millMotion0: "farm/workshops/animations/mill_motion",
  millMotion1: "farm/workshops/animations/mill_motion",
  millMotion2: "farm/workshops/animations/mill_motion",
  millMotion3: "farm/workshops/animations/mill_motion",
  millMotion4: "farm/workshops/animations/mill_motion",
  millMotion5: "farm/workshops/animations/mill_motion",
  millMotion6: "farm/workshops/animations/mill_motion",
  millMotion7: "farm/workshops/animations/mill_motion",
  millMotion8: "farm/workshops/animations/mill_motion",
  millMotion9: "farm/workshops/animations/mill_motion",
  millMotion10: "farm/workshops/animations/mill_motion",
  millMotion11: "farm/workshops/animations/mill_motion",
  millMotion12: "farm/workshops/animations/mill_motion",
  millMotion13: "farm/workshops/animations/mill_motion",
  millMotion14: "farm/workshops/animations/mill_motion",
  millMotion15: "farm/workshops/animations/mill_motion",
  millMotion16: "farm/workshops/animations/mill_motion",
  millMotion17: "farm/workshops/animations/mill_motion",
  millMotion18: "farm/workshops/animations/mill_motion",
  millMotion19: "farm/workshops/animations/mill_motion",
  millMotion20: "farm/workshops/animations/mill_motion",
  millMotion21: "farm/workshops/animations/mill_motion",
  millMotion22: "farm/workshops/animations/mill_motion",
  millMotion23: "farm/workshops/animations/mill_motion",
  millMotion24: "farm/workshops/animations/mill_motion",
  millMotion25: "farm/workshops/animations/mill_motion",
  millMotion26: "farm/workshops/animations/mill_motion",
  millMotion27: "farm/workshops/animations/mill_motion",
  millMotion28: "farm/workshops/animations/mill_motion",
  millMotion29: "farm/workshops/animations/mill_motion",
  millMotion30: "farm/workshops/animations/mill_motion",
  millMotion31: "farm/workshops/animations/mill_motion",
  blueprint_barn: "farm/common/buildings/blueprints",
  blueprint_beehive: "farm/common/buildings/blueprints",
  blueprint_chickenCoop: "farm/common/buildings/blueprints",
  blueprint_fourSeasonGreenhouse: "farm/common/buildings/blueprints",
  blueprint_garden: "farm/common/buildings/blueprints",
  blueprint_house: "farm/common/buildings/blueprints",
  blueprint_warehouse: "farm/common/buildings/blueprints",
  blueprint_well: "farm/common/buildings/blueprints",
  blueprint_workshop0: "farm/common/buildings/blueprints",
  blueprint_workshop1: "farm/common/buildings/blueprints",
  blueprint_workshop2: "farm/common/buildings/blueprints",
  blueprint_workshop3: "farm/common/buildings/blueprints",
  blueprint_workshop4: "farm/common/buildings/blueprints",
  blueprint_workshop5: "farm/common/buildings/blueprints",
  blueprint_workshop6: "farm/common/buildings/blueprints",
  workshopQueue1: "farm/workshops/queue/queue_1",
  workshopQueue2: "farm/workshops/queue/queue_2",
  workshopRoom0: "farm/workshops/rooms/room_0",
  workshop1: "farm/workshops/buildings/buildings",
  workshopRoom1: "farm/workshops/rooms/room_1",
  workshop2: "farm/workshops/buildings/buildings",
  workshopRoom2: "farm/workshops/rooms/room_2",
  workshop3: "farm/workshops/buildings/buildings",
  workshopRoom3: "farm/workshops/rooms/room_3",
  workshop4: "farm/workshops/buildings/buildings",
  workshopRoom4: "farm/workshops/rooms/room_4",
  workshop5: "farm/workshops/buildings/buildings",
  workshopRoom5: "farm/workshops/rooms/room_5",
  workshop6: "farm/workshops/buildings/buildings",
  workshopRoom6: "farm/workshops/rooms/room_6",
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
  entryShop: "shop/icons/icon_entry_shop",
  entryHarvest: "farm/home/entries/icon_entry_harvest",
  entryShovel: "farm/home/tools/icon_shovel",
  entryHammer: "farm/pasture/actions/icon_hammer",
  billboard: "farm/home/entries/icon_billboard",
  pastureBillboard: "farm/pasture/actions/icon_pasture_billboard",
  field: "farm/home/fields/icon_field",
  inventorySlotSkin: "common/status/rewards/reward_currency_sheet",
  rewardDisc: "common/status/rewards/reward_currency_sheet",
  currencyPill: "common/status/rewards/reward_currency_sheet",
  progressTrack: "common/status/progress/progress_sheet",
  progressGold: "common/status/progress/progress_sheet",
  progressGreen: "common/status/progress/progress_sheet",
  cropGrowthBubble: "farm/home/crops/crop_status_bubbles_sheet",
  cropHarvestBubble: "farm/home/crops/crop_status_bubbles_sheet",
  fieldSpring: "farm/home/fields/field_spring_sheet",
  fieldSummer: "farm/home/fields/field_summer_sheet",
  fieldAutumn: "farm/home/fields/field_autumn_sheet",
  fieldWinter: "farm/home/fields/field_winter_sheet",
  lockedFieldSpring: "farm/home/fields/field_spring_sheet",
  lockedFieldSummer: "farm/home/fields/field_summer_sheet",
  lockedFieldAutumn: "farm/home/fields/field_autumn_sheet",
  lockedFieldWinter: "farm/home/fields/field_winter_sheet",
  lockedPastureSpring: "farm/pasture/pads/pasture_pad_spring_sheet",
  lockedPastureSummer: "farm/pasture/pads/pasture_pad_summer_sheet",
  lockedPastureAutumn: "farm/pasture/pads/pasture_pad_autumn_sheet",
  lockedPastureWinter: "farm/pasture/pads/pasture_pad_winter_sheet",
  boostStatusCloud: "common/status/boost/bg_boost_cloud",
  seedSelectorBg: "farm/common/dialogs/bg_seed_selector",
  interactionCardBg: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  interactionCardSelectedBg: "common/buttons/btn_button_amber",
  interactionCardLockedBg: "common/panels/panel_bg",
  feedCardBg: "common/buttons/btn_button_peach",
  feedCardSelectedBg: "common/buttons/btn_button_amber",
  // Independently replaceable 752 × 1359 room backgrounds use common chrome anchors.
  greenhouseDialogBg: "farm/common/interior_scenes/greenhouse/scene_greenhouse",
  greenhousePot: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  greenhouseTomatoMature: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  barnMilkBottle: "farm/common/interior_scenes/barn/atlas_barn",
  coopEgg: "farm/livestock/chicken/egg",
  greenhousePotReady: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  greenhouseSlotUnlock: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  chickenCoopDialogBg: "farm/common/interior_scenes/chicken_coop/scene_chicken_coop",
  chickenCoopBackBand: "farm/common/interior_scenes/chicken_coop/scene_chicken_coop",
  chickenCoopNestBand: "farm/common/interior_scenes/chicken_coop/scene_chicken_coop",
  chickenCoopFrontBand: "farm/common/interior_scenes/chicken_coop/scene_chicken_coop",
  barnDialogBg: "farm/common/interior_scenes/barn/scene_barn",
  warehouseRoomBg: "farm/common/interior_scenes/warehouse/scene_warehouse",
  warehouseStorageChest: "farm/common/interior_scenes/warehouse/atlas_warehouse",
  warehouseStorageScroll: "farm/common/interior_scenes/warehouse/atlas_warehouse",
  houseRoomBg: "farm/common/interior_scenes/house/scene_house",
  houseDecorFrame: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorRose: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorDaisy: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorShelf: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorShelfLip: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorEmptyPlaque: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorEditDot: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorChoice: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorChoiceSelected: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorClockHour: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorClockMinute: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorClockHub: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorWallClock: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorTeapot: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorCandle: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorCup: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorRug: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorSageRug: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorBook: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorDust: "farm/common/interior_scenes/house/house_decor_sheet",
  flowerRoomPot: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomPotReady: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand1: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand2: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand3: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand4: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand5: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand6: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerRoomExpand7: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  houseDecorTableFront: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorRugThumb: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorSageRugThumb: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorStoolFront: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorLamp: "farm/common/interior_scenes/house/house_decor_sheet",
  houseDecorVase: "farm/common/interior_scenes/house/house_decor_sheet",
  wellRoomBg: "farm/common/interior_scenes/well/scene_well",
  wellRopeFrame0: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame1: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame2: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame3: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame4: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame5: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame6: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame7: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame8: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame9: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame10: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame11: "farm/common/interior_scenes/well/atlas_well",
  wellRopeFrame12: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose0: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose1: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose2: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose3: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose4: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose5: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose6: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose7: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose8: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose9: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose10: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose11: "farm/common/interior_scenes/well/atlas_well",
  wellCrankPose12: "farm/common/interior_scenes/well/atlas_well",
  wellHoistBucket: "farm/common/interior_scenes/well/atlas_well",
  wellHudYieldCard: "farm/common/interior_scenes/well/atlas_well",
  wellHudTray: "farm/common/interior_scenes/well/atlas_well",
  wellHudTrack: "farm/common/interior_scenes/well/atlas_well",
  wellHudFill: "farm/common/interior_scenes/well/atlas_well",
  wellHudDrop: "farm/common/interior_scenes/well/atlas_well",
  wellHudClock: "farm/common/interior_scenes/well/atlas_well",
  wellHudArrow: "farm/common/interior_scenes/well/atlas_well",
  wellHudBolt: "farm/common/interior_scenes/well/atlas_well",
  wellHudCheck: "farm/common/interior_scenes/well/atlas_well",
  wellHudWarn: "farm/common/interior_scenes/well/atlas_well",
  wellHudCrank: "farm/common/interior_scenes/well/atlas_well",
  wellHudBucket: "farm/common/interior_scenes/well/atlas_well",
  barnHireHay: "farm/common/interior_scenes/barn/barn_hire_hay",
  barnCowMoo: "farm/common/interior_scenes/barn/atlas_barn",
  barnCowDa: "farm/common/interior_scenes/barn/atlas_barn",
  barnForegroundFence: "farm/common/interior_scenes/barn/atlas_barn",
  barnRearFence: "farm/common/interior_scenes/barn/atlas_barn",
  barnCowSelectionPointer: "farm/common/interior_scenes/barn/atlas_barn",
  barnMilkGrip: "farm/common/interior_scenes/barn/atlas_barn",
  barnCowMooPortrait: "farm/common/interior_scenes/barn/atlas_barn",
  barnCowDaPortrait: "farm/common/interior_scenes/barn/atlas_barn",
  barnGroomMudA: "farm/common/interior_scenes/barn/atlas_barn",
  barnGroomMudB: "farm/common/interior_scenes/barn/atlas_barn",
  barnGroomPuff: "farm/common/interior_scenes/barn/atlas_barn",
  barnGroomSpark: "farm/common/interior_scenes/barn/atlas_barn",
  barnGroomBrush: "farm/common/interior_scenes/barn/atlas_barn",
  flowerHouseDialogBg: "farm/common/interior_scenes/flowerhouse/scene_flowerhouse",
  beehiveDialogBg: "farm/common/interior_scenes/beehive/scene_beehive",
  beehiveBackBand: "farm/common/interior_scenes/beehive/scene_beehive",
  beehiveFixtureBand: "farm/common/interior_scenes/beehive/scene_beehive",
  beehiveFrontBand: "farm/common/interior_scenes/beehive/scene_beehive",
  chickenSceneNest0: "farm/livestock/chicken/prop_chicken_empty_nest",
  chickenSceneNest1: "farm/livestock/chicken/egg",
  chickenSceneNest2: "farm/livestock/chicken/egg",
  chickenSceneNest3: "farm/livestock/chicken/egg",
  chickenSceneNest4: "farm/livestock/chicken/egg",
  chickenSceneNest5: "farm/livestock/chicken/egg",
  sceneChickenEggs: "../items/Foods/item_egg",
  sceneChickenChick: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  sceneChickenExpand: "farm/pasture/actions/icon_hammer",
  sceneChickenFeed: "../items/Vegetables/wheat/item_wheat",
  sceneBarnMilk: "../items/Processed/item_milk",
  sceneBarnHay: "../items/Vegetables/wheat/item_wheat",
  sceneBarnWheat: "../items/Vegetables/wheat/item_wheat",
  sceneBarnCowStatus: "farm/common/interior_scenes/barn/atlas_barn",
  guideAway: "guide/icons/guide_away",
  guideCursor: "guide/icons/guide_cursor",
  guidePastureHand: "guide/icons/guide_pasture_hand",
  guidePortraitLedge: "guide/icons/guide_portrait_ledge",
  avatarMotionPose0: "common/status/avatars/avatar_motion_sheet",
  avatarMotionPose1: "common/status/avatars/avatar_motion_sheet",
  avatarMotionPose2: "common/status/avatars/avatar_motion_sheet",
  avatarMotionPose3: "common/status/avatars/avatar_motion_sheet",
  avatarMotionFace1: "common/status/avatars/avatar_motion_sheet",
  avatarMotionFace2: "common/status/avatars/avatar_motion_sheet",
  avatarMotionPose4: "common/status/avatars/avatar_motion_sheet",
  avatarMotionPose5: "common/status/avatars/avatar_motion_sheet",
  avatarMotionSparkle: "common/status/avatars/avatar_motion_sheet",
  avatarMotionPose6: "common/status/avatars/avatar_motion_sheet",
  avatarMotionFace3: "common/status/avatars/avatar_motion_sheet",
  avatarMotionScarf: "common/status/avatars/avatar_motion_sheet",
  avatarMotionOutfit0: "common/status/avatars/avatar_motion_sheet",
  avatarMotionOutfit1: "common/status/avatars/avatar_motion_sheet",
  avatarMotionOutfit2: "common/status/avatars/avatar_motion_sheet",
  avatarMotionOutfit3: "common/status/avatars/avatar_motion_sheet",
  beehiveLiquidStage1: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage2: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage3: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage4: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage5: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage6: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage7: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveLiquidStage8: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveBottleStage0: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveBottleStage1: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveBottleStage2: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveHoneyDrop: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveHoneyOverflow: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveWorkerBee: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveWaxSeal: "farm/common/interior_scenes/beehive/atlas_beehive",
  sceneBeehiveFlowers: "farm/common/interior_scenes/beehive/atlas_beehive",
  sceneGreenhouseSlotPlus: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  sceneGreenhouseSlotPlus1: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  sceneGreenhouseSlotPlus2: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  sceneGreenhouseSlotPlus3: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  sceneGreenhouseSlotPlus4: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  sceneGreenhouseSlotPlus5: "farm/common/interior_scenes/greenhouse/atlas_greenhouse",
  beehiveSlotCardBg: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  beehiveBottomPanelBg: "common/panels/panel_bg",
  beehiveFeedSunflower: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveFeedFlower: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveFeedTulip: "farm/common/interior_scenes/beehive/atlas_beehive",
  beehiveFeedRose: "farm/common/interior_scenes/beehive/atlas_beehive",
  flowerSlotCardBg: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerSeedSunflower: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerSeedFlower: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerSeedTulip: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerSeedRose: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthSunflowerStage1: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthSunflowerStage2: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthSunflowerStage3: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthFlowerStage1: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthFlowerStage2: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthFlowerStage3: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthTulipStage1: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthTulipStage2: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthTulipStage3: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthRoseStage1: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthRoseStage2: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  flowerGrowthRoseStage3: "farm/common/interior_scenes/flowerhouse/atlas_flowerhouse",
  chickenNestPaint0_0: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint0_1: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint0_2: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint0_3: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint0_4: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint0_5: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint1_0: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint1_1: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint1_2: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint1_3: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint1_4: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint1_5: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint2_0: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint2_1: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint2_2: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint2_3: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint2_4: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenNestPaint2_5: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenEmptyStrawNest: "farm/livestock/chicken/prop_chicken_empty_nest",
  chickenCollectAllBasket: "farm/livestock/chicken/icon_chicken_collect_all_basket",
  chickenSelectionPointer: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenHenWhite: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenHenBuff: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
  chickenHenRed: "farm/common/interior_scenes/chicken_coop/atlas_chicken",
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
  bgFarmSkyHills: "farm/home/backgrounds/bg_farm_sky_hills",
  bgPastureFence: "farm/pasture/backgrounds/bg_pasture_fence",
  bgFarmSummer: "farm/home/backgrounds/bg_farm_summer",
  bgFarmAutumn: "farm/home/backgrounds/bg_farm_autumn",
  bgFarmWinter: "farm/home/backgrounds/bg_farm_winter",
  bgPastureSummer: "farm/pasture/backgrounds/bg_pasture_summer",
  bgPastureAutumn: "farm/pasture/backgrounds/bg_pasture_autumn",
  bgPastureWinter: "farm/pasture/backgrounds/bg_pasture_winter",
  buildingPadSpring: "farm/pasture/pads/pasture_pad_spring_sheet",
  buildingPadSummer: "farm/pasture/pads/pasture_pad_summer_sheet",
  buildingPadAutumn: "farm/pasture/pads/pasture_pad_autumn_sheet",
  buildingPadWinter: "farm/pasture/pads/pasture_pad_winter_sheet",
  signFocusFront: "signin/cards/signin_focus_faces",
  signFocusBack: "signin/cards/signin_focus_faces",
  entryCalendar: "farm/home/entries/entry_calendar_cow",
  entryPastureLevel: "farm/home/entries/entry_calendar_cow",
  entryPastureArrow: "farm/common/navigation/icon_entry_pasture_arrow",
  entryFarmArrow: "farm/common/navigation/icon_entry_farm_arrow",
  entryWorkshopArrow: "farm/common/navigation/icon_entry_workshop_arrow",
  pastureCollect: "farm/pasture/actions/icon_collect_pasture",
  catalogBg: "catalog/catalog_bg",
  rewardStar: "common/status/rewards/reward_stars",
  rewardStars0: "common/status/rewards/reward_stars",
  rewardStars1: "common/status/rewards/reward_stars",
  rewardStars2: "common/status/rewards/reward_stars",
  rewardStars3: "common/status/rewards/reward_stars",

  panelBg: "common/panels/panel_bg",
  taskMain: "task/icons/task_icons_sheet",
  taskDaily: "task/icons/task_icons_sheet",
  taskBranch: "task/icons/task_icons_sheet",
  taskSpecial: "task/icons/task_icons_sheet",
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
  marketplaceTabsSeeds: "common/tabs/three_sections",
  marketplaceTabsTools: "common/tabs/three_sections",
  marketplaceTabsBuildings: "common/tabs/three_sections",
  marketplaceSeeds: "shop/icons/icon_shop_categories_sheet",
  marketplaceTools: "shop/icons/icon_shop_categories_sheet",
  marketplaceBuildings: "shop/icons/icon_shop_categories_sheet",
  achievementFirstMeal: "achievement/icons/meal_achievements",
  achievementSeasonChef: "achievement/icons/meal_achievements",
  orderTabsSingle: "common/tabs/two_sections",
  orderTabsMeal: "common/tabs/two_sections",
  ledgerToday: "common/tabs/three_sections",
  ledgerSeason: "common/tabs/three_sections",
  ledgerTotal: "common/tabs/three_sections",
  achievementFirstPlant: "achievement/icons/achievement_icons_sheet",
  achievementPlant50: "achievement/icons/achievement_icons_sheet",
  achievementGold100: "achievement/icons/achievement_icons_sheet",
  achievementGold10000: "achievement/icons/achievement_icons_sheet",
  achievementDiamond50: "achievement/icons/achievement_icons_sheet",
  achievementLevel10: "achievement/icons/achievement_icons_sheet",
  achievementLevel20: "achievement/icons/achievement_icons_sheet",
  achievementFirstCraft: "achievement/icons/achievement_icons_sheet",
  achievementCraft50: "achievement/icons/achievement_icons_sheet",
  achievementRecipesAll: "achievement/icons/achievement_icons_sheet",
  achievementCatalog20: "achievement/icons/achievement_icons_sheet",
  achievementCatalogAll: "achievement/icons/achievement_icons_sheet",
  orderBookmark: "orders/order_parts",
  catalogPaperCard: "catalog/catalog_card",
  achievementPastureFirst: "achievement/icons/achievement_icons_sheet",
  achievementPasture50: "achievement/icons/achievement_icons_sheet",
  achievementCategoryPlanting: "achievement/categories/achievement_categories_sheet",
  achievementCategoryCrafting: "achievement/categories/achievement_categories_sheet",
  achievementCategoryGrowth: "achievement/categories/achievement_categories_sheet",
  achievementCategoryCollection: "achievement/categories/achievement_categories_sheet",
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
  seasonSpring: "common/seasons/icon_season_spring",
  seasonSummer: "common/seasons/icon_season_summer",
  seasonAutumn: "common/seasons/icon_season_autumn",
  seasonWinter: "common/seasons/icon_season_winter",
  titleCategoryLevel: "title/categories/icon_title_category_level",
  titleCategoryAchievement: "title/categories/icon_title_category_achievement",
  titleTabsLevel: "title/categories/title_tabs_level",
  titleTabsAchievement: "title/categories/title_tabs_achievement",
  task1: "task/icons/task_icons_sheet",
  task2: "task/icons/task_icons_sheet",
  task3: "task/icons/task_icons_sheet",
  task4: "task/icons/task_icons_sheet",
  task5: "task/icons/task_icons_sheet",
  task6: "task/icons/task_icons_sheet",
  task7: "task/icons/task_icons_sheet",
  task8: "task/icons/task_icons_sheet",
  task9: "task/icons/task_icons_sheet",
  rewardGold: "task/rewards/icon_reward_gold",
  rewardSeed: "task/rewards/icon_reward_seed",
};

type LoadPriority = "interactive" | "background";

type DownloadTask = {
  url: string;
  run: () => Promise<SpriteFrame | null>;
  resolve: (value: SpriteFrame | null) => void;
};

type SheetFrameDefinition = {
  cap?: number;
  canvas?: [number, number, number, number];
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
  meal_breakfast: { x: 9, y: 9, width: 272, height: 267 },
  meal_tea: { x: 279, y: 9, width: 272, height: 267 },
  meal_picnic: { x: 551, y: 9, width: 272, height: 267 },
  meal_orchard: { x: 9, y: 269, width: 272, height: 267 },
  meal_lunch: { x: 279, y: 269, width: 272, height: 267 },
  meal_cup: { x: 551, y: 269, width: 272, height: 267 },
  meal_ice: { x: 9, y: 537, width: 272, height: 267 },
  meal_crisp: { x: 279, y: 537, width: 272, height: 267 },
  meal_soup: { x: 551, y: 537, width: 272, height: 267 },
  signFocusFront: { x: 2, y: 2, width: 368, height: 504 },
  facilityLevel1: { x: 4, y: 4, width: 192, height: 192 },
  facilityLevel2: { x: 204, y: 4, width: 192, height: 192 },
  facilityLevel3: { x: 404, y: 4, width: 192, height: 192 },
  facilityLevel4: { x: 604, y: 4, width: 192, height: 192 },
  facilityLevel5: { x: 804, y: 4, width: 252, height: 192 },
  facilityTwinkle: { x: 1060, y: 4, width: 56, height: 56 },
  upgradeStarEarned: { x: 4, y: 4, width: 72, height: 72 },
  upgradeStarNext: { x: 84, y: 4, width: 72, height: 72 },
  upgradeStarEmpty: { x: 4, y: 84, width: 72, height: 72 },
  upgradeArrow: { x: 84, y: 84, width: 72, height: 54 },
  roomDaisy: { x: 4, y: 204, width: 192, height: 192 },
  roomCloseCross: { x: 404, y: 204, width: 96, height: 96 },
  signFocusBack: { x: 374, y: 2, width: 368, height: 504 },
  entryCalendar: { x: 2, y: 4, width: 160, height: 160 },
  entryPastureLevel: { x: 168, y: 2, width: 180, height: 164 },
  rewardStar: { x: 1, y: 24, width: 80, height: 82 },
  rewardStars0: { x: 0, y: 0, width: 144, height: 144 },
  rewardStars1: { x: 162, y: 0, width: 144, height: 144 },
  rewardStars2: { x: 0, y: 148, width: 144, height: 144 },
  rewardStars3: { x: 162, y: 148, width: 144, height: 144 },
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
  orderBookmark: { x: 2, y: 770, width: 102, height: 140 },
  orderSwap: { x: 512, y: 512, width: 256, height: 256 },
  navOrder: { x: 768, y: 0, width: 256, height: 256 },
  navSpring: { x: 0, y: 256, width: 256, height: 256 },
  navSummer: { x: 256, y: 256, width: 256, height: 256 },
  navAutumn: { x: 512, y: 256, width: 256, height: 256 },
  navWinter: { x: 768, y: 256, width: 256, height: 256 },
  achievementFirstMeal: { x: 2, y: 2, width: 256, height: 256 },
  achievementSeasonChef: { x: 262, y: 2, width: 256, height: 256 },
  // Trim the long baseline outside the tabs, retaining the rounded shoulders.
  orderTabsSingle: { x: 177, y: 262, width: 730, height: 180 },
  orderTabsMeal: { x: 437, y: 2, width: 730, height: 180 },
  ledgerToday: { x: 26, y: 0, width: 1034, height: 181 },
  ledgerSeason: { x: 1112, y: 0, width: 1034, height: 181 },
  ledgerTotal: { x: 2198, y: 0, width: 1034, height: 181 },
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
  fieldSummer: { x: 0, y: 0, width: 512, height: 512 },
  fieldAutumn: { x: 0, y: 0, width: 512, height: 512 },
  fieldWinter: { x: 0, y: 0, width: 512, height: 512 },
  lockedFieldSpring: { x: 0, y: 512, width: 512, height: 512 },
  lockedFieldSummer: { x: 0, y: 512, width: 512, height: 512 },
  lockedFieldAutumn: { x: 0, y: 512, width: 512, height: 512 },
  lockedFieldWinter: { x: 0, y: 512, width: 512, height: 512 },
  buildingPadSpring: { x: 0, y: 0, width: 512, height: 512 },
  buildingPadSummer: { x: 0, y: 0, width: 512, height: 512 },
  buildingPadAutumn: { x: 0, y: 0, width: 512, height: 512 },
  buildingPadWinter: { x: 0, y: 0, width: 512, height: 512 },
  lockedPastureSpring: { x: 0, y: 512, width: 512, height: 512 },
  lockedPastureSummer: { x: 0, y: 512, width: 512, height: 512 },
  lockedPastureAutumn: { x: 0, y: 512, width: 512, height: 512 },
  lockedPastureWinter: { x: 0, y: 512, width: 512, height: 512 },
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

[8,9,10,11,12,13,22,23].forEach((n, cell) => {
  const key="processPart"+n;
  UI_ICON_MAP[key]=UI_ICON_MAP.processPart8;
  UI_SHEET_FRAMES[key]={x:cell%4*320+3,y:Math.floor(cell/4)*192+3,width:314,height:186};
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

type IconSheet = {
  sheet: string;
  version: string;
  frames: Record<string, [number,number,number,number]>;
};
type SceneIcon = { sheet: IconSheet; rect: SheetFrameDefinition; key: string };

// BEGIN SCENE ICONS
const ICON_SHEETS: IconSheet[] = [
  {"sheet":"items/Atlases/supplies/decor_sheet","version":"6E50C18B1B75","frames":{"items/Decorations/item_fence":[2,2,256,256],"items/Decorations/item_log":[2,262,256,256],"items/Decorations/item_palmTree":[2,522,256,256],"items/Decorations/item_pumpkinLantern":[2,782,256,256],"items/Decorations/item_stone":[2,1042,256,256],"items/Decorations/item_tent":[2,1302,256,256],"items/Decorations/item_tree":[2,1562,256,256]}},
  {"sheet":"items/Atlases/supplies/flowers_sheet","version":"81EE90962E57","frames":{"items/Decorations/item_flower":[2,2,512,512],"items/Decorations/item_rose":[2,518,256,256],"items/Decorations/item_sunflower":[262,518,256,256],"items/Decorations/item_tulip":[2,778,256,256]}},
  {"sheet":"items/Atlases/production/dessert_sheet","version":"DEA62C1013FB","frames":{"items/Foods/item_applePie":[2,2,256,256],"items/Foods/item_cake":[262,2,256,256],"items/Foods/item_chocolateCake":[522,2,256,256],"items/Foods/item_cookie":[2,262,256,256],"items/Foods/item_cupcake":[262,262,256,256],"items/Foods/item_donut":[522,262,256,256],"items/Foods/item_eggTart":[522,522,192,192],"items/Foods/item_pie":[2,522,256,256],"items/Foods/item_strawberryCake":[262,522,256,256]}},
  {"sheet":"items/Atlases/production/kitchen_soups_sheet","version":"B438D519B5DE","frames":{"items/Foods/item_autumnVegSoup":[2,2,256,256],"items/Foods/item_broccoliCheeseSoup":[262,2,256,256],"items/Foods/item_gingerVegStew":[2,262,256,256],"items/Foods/item_leekSoup":[262,262,256,256],"items/Foods/item_pasta":[2,522,256,256],"items/Foods/item_turnipSoup":[262,522,256,256]}},
  {"sheet":"items/Atlases/production/bakery_sheet","version":"C2216C247FB5","frames":{"items/Foods/item_baguette":[2,2,256,256],"items/Foods/item_bread":[2,262,256,256],"items/Foods/item_butterToast":[2,522,256,256],"items/Foods/item_croissant":[2,782,256,256],"items/Foods/item_garlicBread":[2,1042,256,256],"items/Foods/item_honeyToast":[2,1302,256,256],"items/Foods/item_jamToast":[2,1562,256,256]}},
  {"sheet":"items/Atlases/production/kitchen_meals_sheet","version":"0CE1E2CC23E7","frames":{"items/Foods/item_beetrootSalad":[2,2,256,256],"items/Foods/item_cabbageRoll":[262,2,256,256],"items/Foods/item_eggSandwich":[262,522,192,192],"items/Foods/item_friedEgg":[458,522,192,192],"items/Foods/item_garlicWinterRoll":[522,2,256,256],"items/Foods/item_greenEnergyBowl":[2,262,256,256],"items/Foods/item_kaleSalad":[262,262,256,256],"items/Foods/item_roastedBrusselsSprouts":[522,262,256,256],"items/Foods/item_winterRoastPlatter":[2,522,256,256]}},
  {"sheet":"items/Atlases/production/drinks_sheet","version":"3353537CE5EE","frames":{"items/Foods/item_celeryJuice":[2,2,256,256],"items/Foods/item_gingerTea":[2,262,256,256],"items/Foods/item_watermelonJuice":[2,522,256,256]}},
  {"sheet":"items/Atlases/production/mill_sheet","version":"2449EE451527","frames":{"items/Foods/item_cereal":[2,518,256,256],"items/Foods/item_cornFlakes":[2,2,512,512],"items/Processed/item_flour":[262,518,256,256],"items/Processed/item_oatmeal":[2,778,256,256]}},
  {"sheet":"items/Atlases/production/livestock_sheet","version":"8E2C13629DA5","frames":{"items/Foods/item_egg":[2,2,256,256],"items/Processed/item_butter":[262,2,256,256],"items/Processed/item_cheese":[2,262,256,256],"items/Processed/item_milk":[262,262,256,256]}},
  {"sheet":"items/Atlases/harvest/harvest_starter_sheet","version":"2892AFB398A1","frames":{"items/Fruits/apple/item_apple":[2,2,256,256],"items/Fruits/banana/item_banana":[262,2,256,256],"items/Fruits/cherry/item_cherry":[522,2,256,256],"items/Fruits/strawberry/item_strawberry":[2,262,256,256],"items/Vegetables/carrot/item_carrot":[262,262,256,256],"items/Vegetables/corn/item_corn":[522,262,256,256],"items/Vegetables/cucumber/item_cucumber":[2,522,256,256],"items/Vegetables/potato/item_potato":[262,522,256,256],"items/Vegetables/pumpkin/item_pumpkin":[522,522,256,256],"items/Vegetables/tomato/item_tomato":[2,782,256,256],"items/Vegetables/wheat/item_wheat":[262,782,256,256]}},
  {"sheet":"items/Atlases/seeds/seeds_starter_sheet","version":"28FDBCFFD21D","frames":{"items/Fruits/apple/item_apple_seed":[2,2,256,256],"items/Fruits/banana/item_banana_seed":[262,2,256,256],"items/Fruits/cherry/item_cherry_seed":[522,2,256,256],"items/Fruits/strawberry/item_strawberry_seed":[2,262,256,256],"items/Vegetables/carrot/item_carrot_seed":[262,262,256,256],"items/Vegetables/corn/item_corn_seed":[522,262,256,256],"items/Vegetables/cucumber/item_cucumber_seed":[2,522,256,256],"items/Vegetables/potato/item_potato_seed":[262,522,256,256],"items/Vegetables/pumpkin/item_pumpkin_seed":[522,522,256,256],"items/Vegetables/tomato/item_tomato_seed":[2,782,256,256],"items/Vegetables/wheat/item_wheat_seed":[262,782,256,256]}},
  {"sheet":"items/Atlases/harvest/harvest_summer_sheet","version":"C849F6BBFE50","frames":{"items/Fruits/watermelon/item_watermelon":[2,2,512,512],"items/Vegetables/eggplant/item_eggplant":[518,2,512,512],"items/Vegetables/okra/item_okra":[2,518,512,512],"items/Vegetables/peanut/item_peanut":[518,518,512,512],"items/Vegetables/sweetPepper/item_sweetPepper":[2,1034,512,512]}},
  {"sheet":"items/Atlases/seeds/seeds_summer_sheet","version":"ECE484BC4CC4","frames":{"items/Fruits/watermelon/item_watermelon_seed":[2,2,256,256],"items/Vegetables/eggplant/item_eggplant_seed":[2,262,256,256],"items/Vegetables/okra/item_okra_seed":[2,522,256,256],"items/Vegetables/peanut/item_peanut_seed":[2,782,256,256],"items/Vegetables/sweetPepper/item_sweetPepper_seed":[2,1042,256,256]}},
  {"sheet":"items/Atlases/production/preserves_sheet","version":"7E6504BBFA88","frames":{"items/Processed/item_bananaSauce":[2,2,256,256],"items/Processed/item_carrotPuree":[262,2,256,256],"items/Processed/item_cherryJam":[2,262,256,256],"items/Processed/item_honey":[262,262,256,256],"items/Processed/item_jam":[2,522,256,256],"items/Processed/item_ketchup":[262,522,256,256],"items/Processed/item_sugar":[2,782,256,256],"items/Processed/item_water":[262,782,256,256]}},
  {"sheet":"items/Atlases/supplies/gifts_sheet","version":"F2F1828D8235","frames":{"items/Special/item_jade":[2,2,256,256],"items/Special/item_luckyStar":[2,262,256,256],"items/Special/item_mysteryBox":[2,522,256,256]}},
  {"sheet":"items/Atlases/supplies/tools_sheet","version":"8656E79BE2A3","frames":{"items/Tools/item_cropSpeedTicket":[2,2,256,256],"items/Tools/item_doubleHarvestCard":[262,2,256,256],"items/Tools/item_goldBoostCard":[2,262,256,256],"items/Tools/item_greenhouseCard":[262,262,256,256],"items/Tools/item_makeUpSignInCard":[2,522,256,256],"items/Tools/item_pastureSpeedTicket":[262,522,256,256],"items/Tools/item_speedTicket":[2,782,256,256],"items/Tools/item_universalSeed":[262,782,256,256]}},
  {"sheet":"items/Atlases/harvest/harvest_spring_sheet","version":"6871B7BBD02F","frames":{"items/Vegetables/artichoke/item_artichoke":[2,2,512,512],"items/Vegetables/asparagus/item_asparagus":[518,2,512,512],"items/Vegetables/fennel/item_fennel":[2,518,512,512],"items/Vegetables/lettuce/item_lettuce":[518,518,512,512],"items/Vegetables/pea/item_pea":[2,1034,512,512],"items/Vegetables/rhubarb/item_rhubarb":[518,1034,512,512]}},
  {"sheet":"items/Atlases/seeds/seeds_spring_sheet","version":"4F9FAB530DC7","frames":{"items/Vegetables/artichoke/item_artichoke_seed":[2,2,256,256],"items/Vegetables/asparagus/item_asparagus_seed":[262,2,256,256],"items/Vegetables/fennel/item_fennel_seed":[2,262,256,256],"items/Vegetables/lettuce/item_lettuce_seed":[262,262,256,256],"items/Vegetables/pea/item_pea_seed":[2,522,256,256],"items/Vegetables/rhubarb/item_rhubarb_seed":[262,522,256,256]}},
  {"sheet":"items/Atlases/harvest/harvest_autumn_sheet","version":"571D0873D9EE","frames":{"items/Vegetables/beetroot/item_beetroot":[2,2,512,512],"items/Vegetables/broccoli/item_broccoli":[518,2,512,512],"items/Vegetables/celery/item_celery":[2,518,512,512],"items/Vegetables/ginger/item_ginger":[518,518,512,512],"items/Vegetables/sweetPotato/item_sweetPotato":[518,1034,256,256],"items/Vegetables/turnip/item_turnip":[2,1034,512,512]}},
  {"sheet":"items/Atlases/seeds/seeds_autumn_sheet","version":"D5E7B8026A8B","frames":{"items/Vegetables/beetroot/item_beetroot_seed":[2,2,256,256],"items/Vegetables/broccoli/item_broccoli_seed":[2,262,256,256],"items/Vegetables/celery/item_celery_seed":[2,522,256,256],"items/Vegetables/ginger/item_ginger_seed":[2,782,256,256],"items/Vegetables/oatmeal/item_oatmeal_seed":[2,1042,256,256],"items/Vegetables/sweetPotato/item_sweetPotato_seed":[2,1302,256,256],"items/Vegetables/turnip/item_turnip_seed":[2,1562,256,256]}},
  {"sheet":"items/Atlases/harvest/harvest_winter_sheet","version":"AD9F2633FE29","frames":{"items/Vegetables/brusselsSprouts/item_brusselsSprouts":[2,2,512,512],"items/Vegetables/chineseCabbage/item_chineseCabbage":[518,2,512,512],"items/Vegetables/garlic/item_garlic":[2,518,512,512],"items/Vegetables/kale/item_kale":[518,518,512,512],"items/Vegetables/leek/item_leek":[2,1034,512,512],"items/Vegetables/spinach/item_spinach":[518,1034,256,256]}},
  {"sheet":"items/Atlases/seeds/seeds_winter_sheet","version":"58F938F99968","frames":{"items/Vegetables/brusselsSprouts/item_brusselsSprouts_seed":[2,2,256,256],"items/Vegetables/chineseCabbage/item_chineseCabbage_seed":[262,2,256,256],"items/Vegetables/garlic/item_garlic_seed":[2,262,256,256],"items/Vegetables/kale/item_kale_seed":[262,262,256,256],"items/Vegetables/leek/item_leek_seed":[2,522,256,256],"items/Vegetables/spinach/item_spinach_seed":[262,522,256,256]}},
  {"sheet":"ui/common/hud/hud_sheet","version":"E2909F593D79","frames":{"ui/common/currency/icon_diamond":[2,2,256,256],"ui/common/currency/icon_gold":[262,2,256,256],"ui/farm/home/entries/icon_entry_harvest":[522,2,256,256],"ui/shop/icons/icon_entry_shop":[782,2,256,256],"ui/common/navigation/icon_bag":[2,262,256,256],"ui/common/navigation/icon_catalog":[262,262,256,256],"ui/common/navigation/icon_gear":[522,262,256,256],"ui/common/navigation/icon_quest":[782,262,256,256],"ui/farm/home/entries/icon_billboard":[2,522,256,256],"ui/farm/home/fields/icon_field":[262,522,256,256],"ui/farm/home/tools/icon_shovel":[522,522,256,256],"ui/farm/common/navigation/icon_entry_farm_arrow":[782,522,256,256],"ui/farm/common/navigation/icon_entry_pasture_arrow":[2,782,256,256],"ui/farm/common/navigation/icon_entry_workshop_arrow":[262,782,256,256],"ui/achievement/medal_wall/icon_medal_wall_entry":[522,782,256,256],"ui/title/categories/icon_title_category_level":[782,782,256,256]}},
  {"sheet":"ui/common/buttons/buttons_sheet","version":"51C0D76CF8E6","frames":{"ui/common/buttons/btn_button_amber":[2,2,256,124],"ui/common/buttons/btn_button_peach":[2,130,256,124],"ui/common/buttons/btn_button_rose":[2,258,256,124],"ui/common/buttons/btn_dialog_confirm":[2,386,256,124],"ui/common/buttons/btn_dialog_neutral":[2,514,256,124]}},
  {"sheet":"ui/guide/guide_sheet","version":"71738AE75DC9","frames":{"ui/guide/icons/guide_away":[2,2,220,220],"ui/guide/icons/guide_cursor":[166,226,120,120],"ui/guide/icons/guide_pasture_hand":[2,226,160,160],"ui/guide/icons/guide_portrait_ledge":[2,390,270,39]}},
  {"sheet":"ui/farm/pasture/actions/actions_sheet","version":"365F73BDF0F7","frames":{"ui/farm/pasture/actions/icon_collect_pasture":[2,2,256,256],"ui/farm/pasture/actions/icon_hammer":[2,262,256,256],"ui/farm/pasture/actions/icon_pasture_billboard":[2,522,256,256]}},
  {"sheet":"ui/farm/livestock/partners_sheet","version":"E1DB62611DA3","frames":{"ui/farm/livestock/chicken/egg":[2,2,256,256],"ui/farm/livestock/chicken/icon_chicken_collect_all_basket":[2,262,256,256],"ui/farm/livestock/chicken/icon_chicken_slot_lock":[198,732,64,64],"ui/farm/livestock/chicken/prop_chicken_empty_nest":[2,732,192,112],"ui/farm/common/interior_scenes/barn/barn_hire_hay":[2,522,309,206]}},
  {"sheet":"ui/farm/workshops/queue/queue_sheet","version":"50A0B33E4500","frames":{"ui/farm/workshops/queue/queue_1":[2,2,96,96],"ui/farm/workshops/queue/queue_2":[2,102,96,96]}},
  {"sheet":"ui/inventory/categories/categories_sheet","version":"58E0DC31C9E9","frames":{"ui/inventory/icons/icon_inventory_all":[2,2,256,256],"ui/inventory/icons/icon_inventory_materials":[262,2,256,256],"ui/inventory/icons/icon_inventory_products":[2,262,256,256],"ui/inventory/icons/icon_inventory_seeds":[262,262,256,256]}},
  {"sheet":"ui/inventory/dialogs/sell_sheet","version":"EDD840710AD1","frames":{"ui/inventory/buttons/btn_sell_minus":[2,426,256,256],"ui/inventory/buttons/btn_sell_plus":[262,426,256,256],"ui/inventory/dialogs/bg_sell_dialog":[2,2,600,420],"ui/inventory/dialogs/bg_sell_result":[2,686,512,144]}},
  {"sheet":"ui/common/seasons/season_sheet","version":"86EE92E4EA3E","frames":{"ui/common/seasons/icon_season_autumn":[2,2,96,96],"ui/common/seasons/icon_season_spring":[102,2,96,96],"ui/common/seasons/icon_season_summer":[2,102,96,96],"ui/common/seasons/icon_season_winter":[102,102,96,96]}},
  {"sheet":"ui/task/rewards/rewards_sheet","version":"80B3009EC459","frames":{"ui/task/rewards/icon_reward_gold":[2,2,256,256],"ui/task/rewards/icon_reward_seed":[2,262,256,256]}},
  {"sheet":"ui/task/tabs/task_tabs_sheet","version":"BA9BA906D9AC","frames":{"ui/task/tabs/task_tabs_branch":[2,2,1086,181],"ui/task/tabs/task_tabs_daily":[2,187,1086,181],"ui/task/tabs/task_tabs_main":[2,372,1086,181],"ui/task/tabs/task_tabs_special":[2,557,1086,181]}},
  {"sheet":"ui/common/tabs/two_sections","version":"B203630573E1","frames":{"ui/title/categories/title_tabs_achievement":[262,2,1080,180],"ui/title/categories/title_tabs_level":[2,262,1080,180],"ui/title/categories/icon_title_category_achievement":[2,2,256,256]}},
  {"sheet":"ui/achievement/medal_wall/medals_sheet","version":"A4D352CDBEC8","frames":{"ui/achievement/medal_wall/ornament_medal_wall_left":[166,2,432,144],"ui/achievement/medal_wall/ornament_medal_wall_right":[2,166,432,144],"ui/achievement/medal_wall/empty_medal":[2,2,160,160],"ui/achievement/medal_wall/bg_medal_slot":[438,166,128,128]}},
  {"sheet":"ui/common/status/avatars/portraits_sheet","version":"0D79C74D61D3","frames":{"avatar/seasons/autumn/avatar_farmgirl":[2,2,256,256],"avatar/seasons/spring/avatar_farmgirl":[262,2,256,256],"avatar/seasons/summer/avatar_farmgirl":[2,262,256,256],"avatar/seasons/winter/avatar_farmgirl":[262,262,256,256]}}
];
// END SCENE ICONS

// Keep original logical paths so UI aliases and item IDs share one frame.
const sceneIcons = new Map<string, SceneIcon>();
for (const sheet of ICON_SHEETS) {
  for (const path of Object.keys(sheet.frames)) {
    const [x,y,width,height] = sheet.frames[path];
    sceneIcons.set(path, { sheet, rect: { x,y,width,height }, key: path+"@"+sheet.version });
  }
}
function packedUi(name: string) {
  const path = UI_ICON_MAP[name] || name;
  return sceneIcons.get(path.startsWith("../") ? path.slice(3) : "ui/"+path);
}
function packedItem(item: string) {
  const id = resolveItemImageId(item);
  const category = CATEGORY_MAP[item] || CATEGORY_MAP[id];
  return category && sceneIcons.get("items/"+category+"/item_"+id);
}
function sheetUrl({sheet}: SceneIcon) {
  return assetUrl(ServerConfig.assetBaseUrl+"/assets/textures/"+sheet.sheet+".png",sheet.version);
}

// One lazy-loaded strip per building. The final state uses its existing world icon.
for(const first of Object.keys(UI_ICON_MAP)){
  if(!/^construction_\w+_0$/.test(first)) continue;
  for(let n=0;n<5;n++){
    const key=first.slice(0,-1)+n;
    UI_ICON_MAP[key]=UI_ICON_MAP[first];
    UI_SHEET_FRAMES[key]={x:2+n*148,y:2,width:144,height:144};
  }
}

// BEGIN PACKED SHEETS
UI_SHEET_FRAMES.task1 = { x: 2, y: 2, width: 256, height: 256 };
UI_SHEET_FRAMES.task2 = { x: 2, y: 262, width: 256, height: 256 };
UI_SHEET_FRAMES.task3 = { x: 2, y: 522, width: 256, height: 256 };
UI_SHEET_FRAMES.task4 = { x: 2, y: 782, width: 256, height: 256 };
UI_SHEET_FRAMES.task5 = { x: 2, y: 1042, width: 256, height: 256 };
UI_SHEET_FRAMES.task6 = { x: 2, y: 1302, width: 256, height: 256 };
UI_SHEET_FRAMES.task7 = { x: 2, y: 1562, width: 256, height: 256 };
UI_SHEET_FRAMES.task8 = { x: 2, y: 1822, width: 256, height: 256 };
UI_SHEET_FRAMES.task9 = { x: 2, y: 2082, width: 256, height: 256 };
UI_SHEET_FRAMES.taskBranch = { x: 2, y: 2342, width: 256, height: 256 };
UI_SHEET_FRAMES.taskDaily = { x: 2, y: 2602, width: 256, height: 256 };
UI_SHEET_FRAMES.taskMain = { x: 2, y: 2862, width: 256, height: 256 };
UI_SHEET_FRAMES.taskSpecial = { x: 2, y: 3122, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementCatalog20 = { x: 2, y: 2, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementCatalogAll = { x: 10, y: 270, width: 240, height: 240 };
UI_SHEET_FRAMES.achievementCraft50 = { x: 2, y: 522, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementDiamond50 = { x: 2, y: 782, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementFirstCraft = { x: 2, y: 1042, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementFirstPlant = { x: 2, y: 1302, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementGold100 = { x: 2, y: 1562, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementGold10000 = { x: 2, y: 1822, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementLevel10 = { x: 2, y: 2082, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementLevel20 = { x: 2, y: 2342, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementPasture50 = { x: 2, y: 2602, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementPastureFirst = { x: 2, y: 2862, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementPlant50 = { x: 2, y: 3122, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementRecipesAll = { x: 2, y: 3382, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementCategoryCollection = { x: 2, y: 2, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementCategoryCrafting = { x: 2, y: 262, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementCategoryGrowth = { x: 2, y: 522, width: 256, height: 256 };
UI_SHEET_FRAMES.achievementCategoryPlanting = { x: 2, y: 782, width: 256, height: 256 };
const MOTION_RECTS: Record<string, number[][]> = {
  motion_1: [[2,135,171,90,0,0],[177,135,171,90,0,0],[352,135,171,90,0,0],[2,229,171,90,0,0],[2,2,218,129,0,0],[177,229,146,63,0,0],[327,229,146,63,0,0],[224,2,244,124,0,0]],
  motion_2: [[2,218,144,22,0,0],[2,2,138,212,0,0],[2,244,144,13,0,0]],
  motion_3: [[2,2,248,141,0,0],[2,391,168,88,0,0],[2,483,164,44,0,0],[174,391,155,63,0,0],[222,483,191,20,0,0],[170,483,48,35,0,0],[254,2,209,118,0,0],[2,147,209,118,0,0],[215,147,209,118,0,0],[2,269,209,118,0,0],[215,269,209,118,0,0]],
  motion_4: [[2,118,110,65,0,0],[116,118,110,65,0,0],[2,187,110,65,0,0],[116,187,110,65,0,0],[2,2,226,112,0,0]],
  motion_5: [[2,2,98,46,0,0],[2,52,98,46,0,0],[2,102,98,46,0,0],[2,152,98,46,0,0]],
  motion_6: [[2,2,52,151,0,0],[2,676,68,68,0,0],[58,2,282,96,0,0],[344,2,282,96,0,0],[2,157,282,96,0,0],[288,157,282,96,0,0],[2,257,132,91,0,0],[122,676,182,34,0,0],[308,676,182,34,0,0],[138,257,211,77,0,0],[353,257,211,77,0,0],[2,352,211,77,0,0],[217,352,211,77,0,0],[432,352,211,77,0,0],[2,433,211,77,0,0],[217,433,211,77,0,0],[432,433,211,77,0,0],[2,514,211,77,0,0],[217,514,211,77,0,0],[432,514,211,77,0,0],[2,595,211,77,0,0],[217,595,211,77,0,0],[432,595,211,77,0,0],[566,676,24,16,0,0],[594,676,24,16,0,0],[74,676,44,40,0,0],[494,676,32,21,0,0],[530,676,32,21,0,0]],
  mill_motion: [[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32],[2,2,174,153,25,32],[2,159,174,153,25,32],[2,316,174,153,25,32],[2,473,174,153,25,32]],
};
// END PACKED SHEETS

for(let n=0;n<32;n++){
  const [x,y,width,height,l,t]=MOTION_RECTS.mill_motion[n];
  UI_SHEET_FRAMES["millMotion"+n]={x,y,width,height,canvas:[224,224,l,t]};
}
for(let i=0;i<6;i++){
  const prefix="workshopMotion"+(i+1)+"_";
  MOTION_RECTS["motion_"+(i+1)].forEach(([x,y,width,height],id)=>{
    UI_ICON_MAP[prefix+id]=UI_ICON_MAP[prefix+"0"];
    UI_SHEET_FRAMES[prefix+id]={x,y,width,height};
  });
}

// A repeated pose uses the same SpriteFrame, including its untrimmed canvas.
const workshopFrameKeys: Record<string,string> = Object.create(null);
for (const key of Object.keys(UI_SHEET_FRAMES)) {
  const path = UI_ICON_MAP[key];
  if (!path?.startsWith("farm/workshops/animations/")) continue;
  const { x,y,width,height,canvas } = UI_SHEET_FRAMES[key];
  if (canvas) workshopFrameKeys[key] = path + "#" + [x,y,width,height,...canvas].join(",");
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
  const [w,h,left,top] = definition.canvas || [definition.width,definition.height,0,0];
  frame.originalSize = new Size(w,h);
  if (definition.canvas) frame.offset = new Vec2(left + (definition.width-w)/2, (h-definition.height)/2-top);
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

// BEGIN ASSET VERSIONS
const assetVersions: Record<string,string> = {
  "textures/items/Atlases/harvest/harvest_autumn_sheet.png": "2dfd48059221e5a287397e0a",
  "textures/items/Atlases/harvest/harvest_spring_sheet.png": "bf8c4d404c2ad19d2d79cf26",
  "textures/items/Atlases/harvest/harvest_starter_sheet.png": "a16e70dfe988550bc74579b1",
  "textures/items/Atlases/harvest/harvest_summer_sheet.png": "af64deb13eb72352ec60d410",
  "textures/items/Atlases/harvest/harvest_winter_sheet.png": "3749d466fbc48c8f49e08378",
  "textures/items/Atlases/production/bakery_sheet.png": "fe47dd84c139d67be6535c7a",
  "textures/items/Atlases/production/dessert_sheet.png": "33e816e6b680c2717659cb24",
  "textures/items/Atlases/production/drinks_sheet.png": "b28f924fc245124492cd86a4",
  "textures/items/Atlases/production/kitchen_meals_sheet.png": "af30010c4262b7c9d2f99f1a",
  "textures/items/Atlases/production/kitchen_soups_sheet.png": "4aed3bbdda40376e9d5727c9",
  "textures/items/Atlases/production/livestock_sheet.png": "fea5590b01fb7048091cf729",
  "textures/items/Atlases/production/mill_sheet.png": "a99d093dc813a325963d08f2",
  "textures/items/Atlases/production/preserves_sheet.png": "7ff3cad6488879caa6a6d166",
  "textures/items/Atlases/seeds/seeds_autumn_sheet.png": "825cfe05409b6a3255bdc238",
  "textures/items/Atlases/seeds/seeds_spring_sheet.png": "68eadd682c19a611908157df",
  "textures/items/Atlases/seeds/seeds_starter_sheet.png": "e8c1575a16ddb9286cf2d9f7",
  "textures/items/Atlases/seeds/seeds_summer_sheet.png": "894211f6e2ef0315a2b58f02",
  "textures/items/Atlases/seeds/seeds_winter_sheet.png": "689fdfaacd2ba3246bb3d688",
  "textures/items/Atlases/supplies/decor_sheet.png": "a36b14d4745faef20d98c221",
  "textures/items/Atlases/supplies/flowers_sheet.png": "8eff389a7feae60cb0efad57",
  "textures/items/Atlases/supplies/gifts_sheet.png": "363c81c06745c5bdb8cd00d1",
  "textures/items/Atlases/supplies/tools_sheet.png": "87af04386eeefe45d5bfa07a",
  "textures/items/Buildings/item_buildings_sheet.png": "5344bdc30843ed90026f305b",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p0.png": "585da2920731ea06595fa604",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p1.png": "396dec0a93873984b43d0717",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p2.png": "ef19e979dedf45a90b64d46c",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p3.png": "5ca4124cb8026e933725a89a",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p4.png": "c56fcb510209b0936753fbc6",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p5.png": "0b6784c8a13695d1649fe11a",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p6.png": "f1254635a06e7461e126e7b2",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p7.png": "95bae28c47bb13668e1a9f59",
  "textures/items/CropAtlases/autumn/item_crop_stages_autumn_p8.png": "687d1e4e6bfd0a785d1df686",
  "textures/items/CropAtlases/base/item_crop_stages_base_p0.png": "0901b7e6f71ed82283573641",
  "textures/items/CropAtlases/base/item_crop_stages_base_p1.png": "200290d8a132ed92cf0a351f",
  "textures/items/CropAtlases/base/item_crop_stages_base_p2.png": "1915698f141ae4ca9f6feab8",
  "textures/items/CropAtlases/base/item_crop_stages_base_p3.png": "df88292acfc24b2af0602829",
  "textures/items/CropAtlases/base/item_crop_stages_base_p4.png": "568dff338cecbf4303aea320",
  "textures/items/CropAtlases/base/item_crop_stages_base_p5.png": "5f3b2f54fbff34fc9826e600",
  "textures/items/CropAtlases/base/item_crop_stages_base_p6.png": "82786d38ae95489cdd8b9fc5",
  "textures/items/CropAtlases/base/item_crop_stages_base_p7.png": "283409415cc1409168f86e17",
  "textures/items/CropAtlases/base/item_crop_stages_base_p8.png": "d6c5a4a6111b4ce698999dbd",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p0.png": "0901b7e6f71ed82283573641",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p1.png": "200290d8a132ed92cf0a351f",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p2.png": "1915698f141ae4ca9f6feab8",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p3.png": "df88292acfc24b2af0602829",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p4.png": "568dff338cecbf4303aea320",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p5.png": "5f3b2f54fbff34fc9826e600",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p6.png": "82786d38ae95489cdd8b9fc5",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p7.png": "283409415cc1409168f86e17",
  "textures/items/CropAtlases/spring/item_crop_stages_spring_p8.png": "d6c5a4a6111b4ce698999dbd",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p0.png": "3eac960c395b67b7c843d6cb",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p1.png": "990c8a7c79e0f49ae6efded5",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p2.png": "b531eda170165f3ed0c264da",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p3.png": "1cd65e4bfc2866d4dd22d432",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p4.png": "ca562c6e690ed01b99023e87",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p5.png": "b8d5af7e3e2543eee6eb1b16",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p6.png": "7adae93cb25e982a1e84556e",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p7.png": "e68a23cb58c5fbd38ffba538",
  "textures/items/CropAtlases/summer/item_crop_stages_summer_p8.png": "cf100d8922a751e473fece26",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p0.png": "e428936f0e244118200fa64c",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p1.png": "bb323c573f207a9343945e9f",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p2.png": "a3d73a82436131a902e26b37",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p3.png": "8c671ed8bffbb6898c83d229",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p4.png": "929a8da3d121b78a986a4937",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p5.png": "edbc0d0c7dab030681f83b9f",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p6.png": "a4c795182bb82704c3cba508",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p7.png": "5d27571001c3927bfede9316",
  "textures/items/CropAtlases/winter/item_crop_stages_winter_p8.png": "b58ca797fd389ae5cda061b4",
  "textures/ui/achievement/categories/achievement_categories_sheet.png": "79fa4a66c8c00bd75fa14663",
  "textures/ui/achievement/icons/achievement_icons_sheet.png": "7c10a26e73d9872e95322eda",
  "textures/ui/achievement/icons/meal_achievements.png": "5ce28158a9bed597e679bde4",
  "textures/ui/achievement/medal_wall/bg_medal_wall.png": "5887dc67797b25cbb954e358",
  "textures/ui/achievement/medal_wall/cabinet_sheet.png": "2ef91f29ccb77bd31aed02aa",
  "textures/ui/achievement/medal_wall/medals_sheet.png": "5415b7d960fad53e3d7b2ad3",
  "textures/ui/catalog/catalog_bg.png": "0d3105e348cf2089f09ac357",
  "textures/ui/catalog/catalog_card.png": "be9c0181ce545d8206c2652e",
  "textures/ui/common/buttons/buttons_sheet.png": "f7766a5b76bf7b03d84c3746",
  "textures/ui/common/hud/hud_sheet.png": "c617c8c812a28f3af0c88a19",
  "textures/ui/common/navigation/tabbar_icons_seasons_sheet.png": "ca7765eb9d898d446444426e",
  "textures/ui/common/panels/panel_bg.png": "afd0b003ea7fd3ffa0e67ee5",
  "textures/ui/common/seasons/season_sheet.png": "80f7cb19268985e3f6df9880",
  "textures/ui/common/status/avatars/avatar_motion_sheet.png": "5c025d1d32838012931b4ddf",
  "textures/ui/common/status/avatars/portraits_sheet.png": "f0d89f21b4801053556e8bab",
  "textures/ui/common/status/boost/bg_boost_cloud.png": "9f3adda25b7f82771811034d",
  "textures/ui/common/status/progress/progress_sheet.png": "21f521e78657821ab191e216",
  "textures/ui/common/status/rewards/reward_currency_sheet.png": "b99004dbb2d771272a86bcba",
  "textures/ui/common/status/rewards/reward_stars.png": "501e3d43aacb571cedb18717",
  "textures/ui/common/tabs/three_sections.png": "b3e30b24a3e3b89fd019f83e",
  "textures/ui/common/tabs/two_sections.png": "867d7830bfc150b2822bfeb5",
  "textures/ui/farm/common/buildings/blueprints.png": "f483d49ea9224442aaf80c48",
  "textures/ui/farm/common/buildings/construction/barn.png": "8ffa157e0fec6f5a9e8be5bc",
  "textures/ui/farm/common/buildings/construction/beehive.png": "15bbc3051dbb61a8b44076e3",
  "textures/ui/farm/common/buildings/construction/chickenCoop.png": "12618f057bfe04c5862257ae",
  "textures/ui/farm/common/buildings/construction/fourSeasonGreenhouse.png": "f575e10ce890103a154473a7",
  "textures/ui/farm/common/buildings/construction/garden.png": "dfb091ab5a8effac1f51a298",
  "textures/ui/farm/common/buildings/construction/house.png": "c03e3fc375ef6bd791934733",
  "textures/ui/farm/common/buildings/construction/warehouse.png": "39b797781063247dffedb3e3",
  "textures/ui/farm/common/buildings/construction/well.png": "41df7a6076ab92a06090cf46",
  "textures/ui/farm/common/buildings/construction/workshop0.png": "57087286fd8c5db0c04dd4e6",
  "textures/ui/farm/common/buildings/construction/workshop1.png": "c804732ad16fbf4d046cf16b",
  "textures/ui/farm/common/buildings/construction/workshop2.png": "490b00a30e02d4670dd1b03c",
  "textures/ui/farm/common/buildings/construction/workshop3.png": "4161fec5adef0b5acbfbbdc3",
  "textures/ui/farm/common/buildings/construction/workshop4.png": "ea84705f75df06b7ccebc951",
  "textures/ui/farm/common/buildings/construction/workshop5.png": "c5a55d5c57a8b3761245ca57",
  "textures/ui/farm/common/buildings/construction/workshop6.png": "aa7558d22ebd3f196874c04d",
  "textures/ui/farm/common/buildings/upgrade/upgrade_sheet.png": "1225b24266a12744b204dfbd",
  "textures/ui/farm/common/dialogs/bg_seed_selector.png": "82f0ed4ad1d49450b972b0d4",
  "textures/ui/farm/common/interior_scenes/barn/atlas_barn.png": "68919450fca15236063e32cc",
  "textures/ui/farm/common/interior_scenes/barn/scene_barn.png": "45299f860551d14f8bcc6034",
  "textures/ui/farm/common/interior_scenes/beehive/atlas_beehive.png": "289bcf8a2f1033274a3f5316",
  "textures/ui/farm/common/interior_scenes/beehive/scene_beehive.png": "2130839205489b0491cee8ba",
  "textures/ui/farm/common/interior_scenes/chicken_coop/atlas_chicken.png": "481ecf1e086a67240ce739be",
  "textures/ui/farm/common/interior_scenes/chicken_coop/scene_chicken_coop.png": "8633dc3ca0ea58265ab4a27f",
  "textures/ui/farm/common/interior_scenes/flowerhouse/atlas_flowerhouse.png": "fcf1fb6147f6ff16608c497d",
  "textures/ui/farm/common/interior_scenes/flowerhouse/scene_flowerhouse.png": "fb9ed617916da3aac22330b6",
  "textures/ui/farm/common/interior_scenes/greenhouse/atlas_greenhouse.png": "ac9204f88589082a7834cc68",
  "textures/ui/farm/common/interior_scenes/greenhouse/scene_greenhouse.png": "f59e954c6a8de643061ab3c3",
  "textures/ui/farm/common/interior_scenes/house/house_decor_sheet.png": "58b4afacbb6190e91c6bd9de",
  "textures/ui/farm/common/interior_scenes/house/scene_house.png": "56e6189cf4c1f87af0536dec",
  "textures/ui/farm/common/interior_scenes/levels.png": "cfa304c7f1ec9cc4503845e4",
  "textures/ui/farm/common/interior_scenes/warehouse/atlas_warehouse.png": "b5ce4debca44158126008426",
  "textures/ui/farm/common/interior_scenes/warehouse/scene_warehouse.png": "59cdf7fbaf1aa6616ee81b81",
  "textures/ui/farm/common/interior_scenes/well/atlas_well.png": "a26f4f03bad427bca19f2020",
  "textures/ui/farm/common/interior_scenes/well/scene_well.png": "0da6aa0e5071f9611633121c",
  "textures/ui/farm/home/backgrounds/bg_farm_autumn.png": "1e979817cbcb3a53321a1417",
  "textures/ui/farm/home/backgrounds/bg_farm_sky_hills.png": "f42c6061316b149fc1110d34",
  "textures/ui/farm/home/backgrounds/bg_farm_summer.png": "63e687c9ab0721e6a1bd04d2",
  "textures/ui/farm/home/backgrounds/bg_farm_winter.png": "0c0f62d9deb587142a4023a3",
  "textures/ui/farm/home/crops/crop_status_bubbles_sheet.png": "e696c6c0a3784b3e2cec4909",
  "textures/ui/farm/home/entries/entry_calendar_cow.png": "eb291026b2ff40f6231a314a",
  "textures/ui/farm/home/fields/field_autumn_sheet.png": "01d35404c92198e57a4aec22",
  "textures/ui/farm/home/fields/field_spring_sheet.png": "7478e00cf3a841ecbfc3dbc0",
  "textures/ui/farm/home/fields/field_summer_sheet.png": "e920b7686ca23b53079f3b64",
  "textures/ui/farm/home/fields/field_winter_sheet.png": "3dc4840937674117cb151cdc",
  "textures/ui/farm/livestock/partners_sheet.png": "3abde5f7f6390178d189e185",
  "textures/ui/farm/pasture/actions/actions_sheet.png": "b7ada72c968f0ce1c64dde3e",
  "textures/ui/farm/pasture/backgrounds/bg_pasture_autumn.png": "d2ce91003640eee0b66d5dc3",
  "textures/ui/farm/pasture/backgrounds/bg_pasture_fence.png": "583d2983f52fcd01e52dccbd",
  "textures/ui/farm/pasture/backgrounds/bg_pasture_summer.png": "e07bfb87a294bc58e6bebce7",
  "textures/ui/farm/pasture/backgrounds/bg_pasture_winter.png": "01cf1f3150ff646d8c7c8c93",
  "textures/ui/farm/pasture/pads/pasture_pad_autumn_sheet.png": "63c7cb24e3fa77b0ac18a7b3",
  "textures/ui/farm/pasture/pads/pasture_pad_spring_sheet.png": "da712a4a886b33e5faa8d661",
  "textures/ui/farm/pasture/pads/pasture_pad_summer_sheet.png": "d00e8d40915bb253461ba2f2",
  "textures/ui/farm/pasture/pads/pasture_pad_winter_sheet.png": "7fef5115a752c9150e242a51",
  "textures/ui/farm/workshops/animations/mill_motion.png": "773b68fc1085a7a0c6c5c5d1",
  "textures/ui/farm/workshops/animations/motion_1.png": "9de859fa743acdc35bd0fd2b",
  "textures/ui/farm/workshops/animations/motion_2.png": "ef61b5b62a8620f426a160cb",
  "textures/ui/farm/workshops/animations/motion_3.png": "62ec81af7bd4aad741b62c59",
  "textures/ui/farm/workshops/animations/motion_4.png": "c638590ef5da173e36d49a49",
  "textures/ui/farm/workshops/animations/motion_5.png": "64df54f5f2814fc778119f98",
  "textures/ui/farm/workshops/animations/motion_6.png": "6552900fc555d6729d6ce926",
  "textures/ui/farm/workshops/animations/process_parts.png": "2cc9d695e53b2d1140459339",
  "textures/ui/farm/workshops/backgrounds/bg_workshop_autumn.png": "0a1ca5579a899d74bc4b390f",
  "textures/ui/farm/workshops/backgrounds/bg_workshop_spring.png": "d3553771b86c8029b399af00",
  "textures/ui/farm/workshops/backgrounds/bg_workshop_summer.png": "58c70937a0142b60e6460766",
  "textures/ui/farm/workshops/backgrounds/bg_workshop_winter.png": "9cd6e1fde3929a55b5c595eb",
  "textures/ui/farm/workshops/buildings/buildings.png": "2cff550eff16bc159bc52688",
  "textures/ui/farm/workshops/plots/workshop_pads.png": "e7ad7d36541a43219825b9bc",
  "textures/ui/farm/workshops/plots/workshop_plots.png": "6a65ee6204cbd2508c62de7c",
  "textures/ui/farm/workshops/queue/queue_sheet.png": "36c871ccd5620d84da53d14c",
  "textures/ui/farm/workshops/rooms/room_0.png": "25b52d569adf33b3f9fef1b4",
  "textures/ui/farm/workshops/rooms/room_1.png": "de3d5b2cfdaeffc1c3bd1818",
  "textures/ui/farm/workshops/rooms/room_2.png": "3a44eb69edc8ca91b3eeeed2",
  "textures/ui/farm/workshops/rooms/room_3.png": "d2689a120daf4a7e252bc442",
  "textures/ui/farm/workshops/rooms/room_4.png": "679ed853cc7394d45744d9f5",
  "textures/ui/farm/workshops/rooms/room_5.png": "58f67edb08f3dd87acdc884b",
  "textures/ui/farm/workshops/rooms/room_6.png": "ad533eb580f3c97fe5f45940",
  "textures/ui/guide/guide_sheet.png": "07587f2a11902dbdbf09175e",
  "textures/ui/inventory/categories/categories_sheet.png": "c97ed2347f93c14ca34abf53",
  "textures/ui/inventory/dialogs/sell_sheet.png": "b177bcfbb349d398d767227f",
  "textures/ui/ledger/backgrounds/ledger.png": "ed8494989e9201cb24edc90b",
  "textures/ui/ledger/icons/icon_ledger.png": "5879885de47a0d2d2212a2f7",
  "textures/ui/ledger/icons/ledger_summary.png": "57087fbae9566445288dea54",
  "textures/ui/orders/meals/meals_sheet.png": "b88d04da7c559378ff6b4c89",
  "textures/ui/orders/order_board.png": "4448ab41e59d224f87463d36",
  "textures/ui/orders/order_parts.png": "2775ff53ab92ff45ccc8b455",
  "textures/ui/shop/icons/icon_shop_categories_sheet.png": "9b60c6e6634c671d01138791",
  "textures/ui/signin/cards/signin_focus_faces.png": "1af858e4ac5311bcea7ab7ef",
  "textures/ui/task/icons/task_icons_sheet.png": "138b487ffdb881c31c76f73e",
  "textures/ui/task/rewards/rewards_sheet.png": "eaabed6e262acff990c3b253",
  "textures/ui/task/tabs/task_tabs_sheet.png": "98daa9713742b2e11d04f13d"
};
// END ASSET VERSIONS
function assetUrl(url: string, fallback: string) {
  const path = url.slice(ServerConfig.assetBaseUrl.length + "/assets/".length);
  return url + "?v=" + (assetVersions[path] || fallback);
}
const MAX_CONCURRENT_IMAGE_DOWNLOADS = 4;

export class ImageCache {
  private static instance: ImageCache;
  private cache: Map<string, SpriteFrame> = new Map();
  private pending: Map<string, Promise<SpriteFrame | null>> = new Map();
  private sources = new Map<string, SpriteFrame>();
  private retryAfter = new Map<string, number>();
  private transient = new Map<Texture2D, { users: Set<Sprite>; touched: number }>();
  private sweepTimer?: ReturnType<typeof setTimeout>;
  private attempts = 0;
  private frameCalls = 0;
  private residentHits = 0;
  private evictedTextures = 0;

  // Count explicit loads, not synchronous lookups performed while drawing.
  previewMetrics() {
    const textures = new Set<Texture2D>();
    for (const frame of this.sources.values()) textures.add(frame.texture as Texture2D);
    let bytes = 0;
    for (const t of textures) bytes += t.width * t.height * 4;
    return {
      textures: textures.size, bytes, slices: this.cache.size, evicted: this.evictedTextures,
      attempts: this.attempts, active: this.activeDownloads,
      queued: this.interactiveQueue.length + this.backgroundQueue.length,
      calls: this.frameCalls, hits: this.residentHits,
    };
  }

  get requestAttempts() { return this.attempts; }
  get motionRects() { return MOTION_RECTS; }
  private activeDownloads = 0;
  private interactiveQueue: DownloadTask[] = [];
  private backgroundQueue: DownloadTask[] = [];

  static getInstance(): ImageCache {
    if (!ImageCache.instance) ImageCache.instance = new ImageCache();
    return ImageCache.instance;
  }

  /** 鑾峰彇鐗╁搧鍥剧墖 URL */
  getItemUrl(itemId: string): string {
    const icon = packedItem(itemId);
    if (icon) return sheetUrl(icon);
    const imageId = resolveItemImageId(itemId);
    if (BUILDING_SHEET_FRAMES[imageId]) {
      const url = ServerConfig.getItemImageUrl("Buildings", "buildings_sheet");
      return assetUrl(url, BUILDING_ASSET_REVISION);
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
    return assetUrl(url, ITEM_ASSET_REVISION);
  }

  /** 鑾峰彇 UI 鍥炬爣 URL */
  // The DOM preview needs a source rectangle as well as the texture URL.
  previewIcon(name: string, ui = false) {
    const icon = ui ? packedUi(name) : packedItem(name);
    const url = ui ? this.getUiIconUrl(name) : this.getItemUrl(name);
    const rect = icon?.rect || (ui ? UI_SHEET_FRAMES[name] : BUILDING_SHEET_FRAMES[name]);
    return rect ? { url, rect } : url;
  }

  getUiIconUrl(iconName: string): string {
    const icon = packedUi(iconName);
    if (icon) return sheetUrl(icon);
    const filename = UI_ICON_MAP[iconName] || iconName;
    const url = filename.startsWith("../items/")
      ? `${ServerConfig.imageBaseUrl}/${filename.slice("../items/".length)}.png`
      : ServerConfig.getUiImageUrl(filename);
    const revision = filename.startsWith("../items/") ? ITEM_ASSET_REVISION :
      filename.startsWith("common/buttons/btn_button_") ? "common-button-size-01" :
      filename === "common/status/avatars/avatar_motion_sheet" ? "avatar-motion-hud-08" :
      filename === "farm/pasture/actions/icon_hammer" ? "hammer-painted-01" : getUiFrameRevision(iconName);
    return assetUrl(url, revision);
  }

  /** 鍔犺浇 UI 鍥炬爣锛屽甫缂撳瓨鍜屽苟鍙戝幓閲?*/
  async loadUiIcon(
    iconName: string,
    timeout = 8000,
    priority: LoadPriority = "interactive",
  ): Promise<SpriteFrame | null> {
    if (!iconName?.trim()) return null;
    const key = this.uiKey(iconName);
    return this.frame(key, this.getUiIconUrl(iconName), packedUi(iconName)?.rect || UI_SHEET_FRAMES[iconName], timeout, priority);
  }

  private uiKey(name: string) { return packedUi(name)?.key || "_ui_" + (workshopFrameKeys[name] || name) + "@" + getUiFrameRevision(name); }

  // A source owns one texture, even when UI and item keys address the same file.
  private frame(key: string, url: string, rect: SheetFrameDefinition | undefined,
                timeout: number, priority: LoadPriority): Promise<SpriteFrame | null> {
    this.frameCalls++;
    const hit = this.cache.get(key);
    if (hit) { this.residentHits++; return Promise.resolve(hit); }
    // A tap can target an atlas that was originally queued by a prefetch.
    if (priority === "interactive" && this.backgroundQueue.length && this.pending.has(url)) {
      const i = this.backgroundQueue.findIndex(task => task.url === url);
      if (i >= 0) this.interactiveQueue.push(this.backgroundQueue.splice(i, 1)[0]);
    }
    const waiting = this.pending.get(key);
    if (waiting) return waiting;
    if (Date.now() < (this.retryAfter.get(url) || 0)) return Promise.resolve(null);
    const slice = (source: SpriteFrame | null) => {
      if (!source) return null;
      const frame = extractSheetFrame(source, rect);
      this.cache.set(key, frame);
      return frame;
    };
    const source = this.sources.get(url);
    if (source) { this.residentHits++; return Promise.resolve(slice(source)); }
    let download = this.pending.get(url);
    if (!download) {
      download = this.enqueueDownload(url, timeout, priority).then(sf => {
        this.pending.delete(url);
        if (!sf) {
          this.retryAfter.set(url, Date.now()+3000);
          return null;
        }
        this.retryAfter.delete(url);
        this.sources.set(url, sf);
        if (/\/farm\/(home\/(fields|backgrounds)\/|pasture\/(pads|backgrounds)\/)/.test(url) || url.indexOf("/items/CropAtlases/") >= 0 || url.indexOf("/items/Atlases/") >= 0 ||
            /\/ui\/(farm\/(workshops|common\/interior_scenes)|achievement|task|catalog|shop)\//.test(url)) {
          this.transient.set(sf.texture as Texture2D, { users: new Set(), touched: Date.now() });
          this.scheduleSweep();
        }
        return sf;
      });
      this.pending.set(url, download);
    }
    const result = download.then(slice).catch(error => {
      console.warn(TAG, key, error);
      return null;
    }).then(sf => { this.pending.delete(key); return sf; });
    this.pending.set(key, result);
    return result;
  }

  trackSprite(sprite: Sprite) {
    const entry = this.transient.get(sprite.spriteFrame?.texture as Texture2D);
    if (entry) {
      entry.users.add(sprite);
      entry.touched = Date.now();
    }
  }

  private scheduleSweep() {
    if (this.sweepTimer !== undefined || !this.transient.size) return;
    this.sweepTimer = setTimeout(() => {
      this.sweepTimer = undefined;
      this.releaseIdle();
      this.scheduleSweep();
    }, 15000);
  }

  // Keep hidden but live panels intact. Release all slices before their texture.
  releaseIdle(now = Date.now()) {
    const expired = new Set<Texture2D>();
    for (const [texture, entry] of this.transient) {
      for (const sprite of entry.users) {
        if (!sprite.isValid || sprite.spriteFrame?.texture !== texture) entry.users.delete(sprite);
      }
      if (entry.users.size) entry.touched = now;
      if (now-entry.touched < 60000) continue;
      expired.add(texture);
    }
    if (!expired.size) return;
    const frames = new Set<SpriteFrame>();
    for (const map of [this.cache, this.sources]) {
      for (const [key, sf] of map) if (expired.has(sf.texture as Texture2D)) {
        frames.add(sf);
        map.delete(key);
      }
    }
    for (const sf of frames) sf.destroy();
    for (const texture of expired) {
      this.evictedTextures++;
      this.transient.delete(texture);
      const image = texture.image;
      texture.destroy();
      if (image && !image.refCount) assetManager.releaseAsset(image);
    }
  }

  // One key per required source. Other slices become available synchronously
  // through getCachedUiIcon once its texture is resident.
  roomIcons(room: string | number, running = false): string[] {
    const keys = this.roomContentIcons(room, running);
    if (keys.length) keys.push("roomCloseCross");
    return keys;
  }

  private roomContentIcons(room: string | number, running: boolean): string[] {
    if (typeof room === "number") {
      const keys = ["workshopRoom" + room, "feedCardBg", "workshopQueue1"];
      if (room !== 0) keys.push("workshopMotion" + room + "_0");
      if (running) {
        if (room === 0) keys.push("millMotion0");
        if ([4,5].indexOf(room) >= 0) keys.push("processPart8");
      }
      return keys;
    }
    switch (room) {
      case "chickenCoop": return ["chickenCoopDialogBg", "sceneChickenChick", "chickenSlotLock", "feedCardBg"];
      case "barn": return ["barnDialogBg", "sceneBarnCowStatus", "chickenSlotLock", "feedCardBg"];
      case "fourSeasonGreenhouse": return ["greenhouseDialogBg", "greenhousePot", "feedCardBg"];
      case "garden": return ["flowerHouseDialogBg", "flowerRoomPot", "chickenSlotLock", "feedCardBg"];
      case "beehive": return ["beehiveDialogBg", "beehiveLiquidStage1", "beehiveSlotCardBg", "chickenSlotLock", "feedCardBg"];
      case "well": return ["wellRoomBg", "wellRopeFrame0", "feedCardBg"];
      case "warehouse": return ["warehouseRoomBg", "warehouseStorageChest", "inventorySlotSkin", "feedCardBg"];
      case "house": return ["houseRoomBg", "houseDecorFrame", "feedCardBg"];
      default: return [];
    }
  }

  async prepareRoom(keys: string[]) {
    const frames = await Promise.all(keys.map(name => {
      const url = this.getUiIconUrl(name);
      // A deliberate tap may immediately retry a failed background prefetch.
      this.retryAfter.delete(url);
      return this.loadUiIcon(name, 12000, "interactive");
    }));
    return frames.every(Boolean) && keys.every(name => !!this.getCachedUiIcon(name));
  }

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
    if (!itemId?.trim()) return null;
    const id = resolveItemImageId(itemId);
    return this.frame(this.getItemCacheKey(itemId), this.getItemUrl(itemId),
      packedItem(itemId)?.rect || BUILDING_SHEET_FRAMES[id] || resolveCropStageSheet(id), timeout, priority);
  }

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

  startupPlan(season: string) {
    const background = season === "spring" ? "bgFarmSkyHills" : "bgFarm" + season[0].toUpperCase() + season.slice(1);
    const groups = new Map<string, string[]>();
    for (const name of Object.keys(UI_ICON_MAP)) {
      const path = UI_ICON_MAP[name];
      if (path.startsWith("farm/home/fields/field_") && path !== "farm/home/fields/field_"+season+"_sheet") continue;
      if (!/^(common\/(currency|entries|navigation)|avatar_motion)\//.test(path) &&
          !(path.startsWith("farm/home/") && !name.startsWith("bgFarm")) &&
          [background, "currencyPill", "progressTrack", "progressGreen", "progressGold",
            "entryPastureArrow", "entryWorkshopArrow", "achievementMedalWallEntry", "titleCategoryLevel"].indexOf(name) < 0) continue;
      const url = this.getUiIconUrl(name);
      if (!groups.has(url)) groups.set(url, []);
      groups.get(url)!.push(name);
    }
    // Start the largest scene textures before the small HUD requests.
    const ordered = new Map(Array.from(groups).sort(([a],[b]) =>
      Number(/home\/(backgrounds|fields)\//.test(b)) - Number(/home\/(backgrounds|fields)\//.test(a))));
    return { groups: ordered, icons: Array.from(groups.values()).reduce((n,g)=>n+g.length,0) };
  }

  async preloadStartup(plan: ReturnType<ImageCache["startupPlan"]>, progress: (done: number) => void) {
    let completed = 0, failed = 0;
    const start = this.attempts;
    await Promise.all(Array.from(plan.groups.values(), async names => {
      // Only one asynchronous request per source. Its other slices are synchronous.
      if (!await this.loadUiIcon(names[0]) || !names.every(name => this.getCachedUiIcon(name))) failed++;
      progress(++completed);
    }));
    return { sources: completed, attempts: this.attempts-start, icons: plan.icons, failed };
  }

  getCachedItem(itemId: string): SpriteFrame | null {
    return this.cache.get(this.getItemCacheKey(itemId)) || null;
  }

  getCachedUiIcon(iconName: string): SpriteFrame | null {
    if (!iconName?.trim()) return null;
    const key = this.uiKey(iconName);
    const hit = this.cache.get(key);
    if (hit) return hit;
    // A new animation pose on a resident sheet can be applied in the same tick.
    const source = this.sources.get(this.getUiIconUrl(iconName));
    if (!source) return null;
    const frame = extractSheetFrame(source, packedUi(iconName)?.rect || UI_SHEET_FRAMES[iconName]);
    this.cache.set(key, frame);
    return frame;
  }

  /** 灏?SpriteFrame 搴旂敤鍒?Sprite 缁勪欢锛屽姞杞藉け璐ユ椂鍏佽澶栧眰鑷 fallback */
  static async applyToSprite(
    spriteComp: import("cc").Sprite,
    itemId: string,
    fallbackEmoji?: string,
  ): Promise<void> {
    const sf = await ImageCache.getInstance().load(itemId);
    if (!spriteComp.isValid) return;
    if (sf) {
      spriteComp.spriteFrame = sf;
      ImageCache.getInstance().trackSprite(spriteComp);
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
    this.attempts++;
    const remote = await this.loadRemoteSpriteFrame(url, timeout);
    if (remote) return remote;

    // 1. XHR 涓嬭浇 ArrayBuffer
    this.attempts++;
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
        url,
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
    this.sources.clear();
    this.retryAfter.clear();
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
    return packedItem(itemId)?.key || `${itemId}@${ITEM_ASSET_REVISION}`;
  }
}

function configureUiTexture(texture: Texture2D) {
  const runtimeTexture = texture as any;
  runtimeTexture.setFilters?.(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
  runtimeTexture.setMipFilter?.(0);
}
