import { createFarmBuildingRoomTitle, attachSceneCloseArt, FARM_BUILDING_DIALOG_CLOSE } from "../farm/MainUILandShared";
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
import { LandSystem } from "../../../systems/LandSystem";
import { showCropMaturityDialog } from "../farm/MainUICropSpeedUp";
import { CraftSystem } from "../../../systems/CraftSystem";
import {
  getItem,
  getPlantableCrops,
  ITEM_DB,
  ItemCategory,
  ItemDef,
} from "../../../config/ItemConfig";
import { WORKSHOPS, getRecipe, RecipeDef } from "../../../config/RecipeConfig";
import { isSeasonAllowed } from "../../../config/SeasonConfig";
import {
  setImageProgress,
  fillRoundRect,
  strokeRoundRect,
} from "../../utils/UIDraw";
import type { PanelName } from "../core/MainUITypes";
import {
  DAILY_SIGN_IN_REWARDS,
  DailySignInReward,
} from "../../../config/DailySignInConfig";
import {
  ACHIEVEMENTS,
  AchievementCategory,
  AchievementDefinition,
} from "../../../config/AchievementConfig";
import {
  getTaskCategoryLabel,
  TaskAction,
  TaskCategory,
} from "../../../config/TaskConfig";
import { PLAYER_TITLES, PlayerTitleCategory } from "../../../config/TitleConfig";
import { SEASONS, getSeasonInfo } from "../../../config/SeasonConfig";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { bindCatalogPressFeedback, clearCatalogPanelChrome, createCatalogCloseHitArea, drawCommonPanelBackground, drawRibbonTitle } from "./MainUICatalogPanel";



type Workshop = typeof WORKSHOPS[number];
type Job = ReturnType<CraftSystem["getAllActiveCrafts"]>[number];

function goWorkshop(ui: any, page: "room" | "recipes", index = ui.workshopIndex, recipeId?: string) {
  if (ui.workshopIndex !== index) {
    ui.craftRecipeScrollOffset = 0;
    ui.selectedCraftRecipeId = WORKSHOPS[index]?.recipes[0].id;
  }
  if (recipeId) ui.selectedCraftRecipeId = recipeId;
  ui.workshopIndex = index;
  ui.panels.craft.active = true;
  ui.workshopPage = page;
  ui.renderCraftPanel();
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
  action: () => void, width = 82) {
  const hit = place(parent, name, x, y, width, 38);
  const visual = new Node(name + "Visual");
  setTextButtonVisual(ui, visual, "amber", title, width, 38, 13);
  hit.addChild(visual);
  bindCatalogPressFeedback(hit, visual);
  tapWorkshop(hit, action);
  return visual;
}

function caption(ui: any, parent: Node, text: string, x: number, y: number, w: number, size = 12): Label {
  const n = ui.makeLabel(text, size, new Color(91, 50, 26), true, x, y, w, size + 7);
  const label = n.getComponent(Label)!;
  label.enableWrapText = false;
  label.overflow = Label.Overflow.SHRINK;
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
  ui.showDialog("购买" + shop.name, "花费 " + shop.price + " 金币扩建地块并永久开放？\n购买后剩余 " + (gm.gold - shop.price) + " 金币", [
    { text: "取消", skin: "neutral", cb: () => {} },
    { text: "确认购买", skin: "confirm", cb: () => {
      if (craft.ownsWorkshop(index)) return;
      if (!craft.buyWorkshop(index)) return ui.toast("暂时无法购买，请检查等级和金币");
      refresh();
      ui.toast(shop.name + "已开放");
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
  const markers = WORKSHOPS.map((shop,index) => {
    const { x, y } = ui.getPasturePosition(index);
    const site = place(body, "Workshop_" + index, x, y, 82, 84);
    const pad = place(site, "Pad", 0, 0, 96, 96);
    const building = place(site, "Building", 0, 9, 72, 72);
    ui.applyUiIcon("workshop" + index, building);
    let expanded: boolean | undefined;
    const paintPad = () => {
      if (padSeason) ui.applyUiIcon((expanded ? "workshopPad" : "workshopPlot") + padSeason, pad);
    };
    pads.push(paintPad);
    const plan = caption(ui, site, shop.name, 0, -9, 78, 12);
    const plate = place(site, "Nameplate", 0, -27, 70, 18);
    const title = caption(ui, plate, shop.name, 0, 0, 68, 12);
    const edge = title.node.addComponent(LabelOutline);
    edge.width = 2;
    edge.color = new Color(255,248,223);
    const bubbleX = x < 0 ? -19 : 19;
    const badge = place(site, "Badge", bubbleX, 23, 40, 40);
    const lock = place(badge, "Locked", 0, 0, 22, 22);
    ui.applyUiIcon("chickenSlotLock", lock);
    const timer = caption(ui, badge, "00:00", 0, 0, 48, 12);
    const bar = place(site, "Progress", bubbleX, 10, 46, 7);
    let state = -1, percent = -1;
    let icon: Node | undefined, lastRecipe = "";
    let claim: number | undefined;
    tapWorkshop(site, () => {
      if (ui.worldSwitching || ui.panels.craft.closing) return;
      if (!craft.ownsWorkshop(index) || gm.playerLevel < shop.level)
        return confirmWorkshopPurchase(ui, index, refresh);
      goWorkshop(ui, "room", index);
    });
    const collect = place(badge, "Collect", 0, 0, 40, 40);
    tapWorkshop(collect, () => {
      if (claim === undefined || ui.worldSwitching) return;
      if (!craft.collect(claim)) ui.toast("请检查背包空间");
      refresh();
    });
    return (jobs: Job[], next: number) => {
      const ready = jobs.find(j => j.progress >= 100);
      const job = ready || jobs[0];
      claim = ready?.craftId;
      if (state !== next) {
        state = next;
        if (expanded !== (state < 3)) {
          expanded = state < 3;
          building.active = expanded;
          plan.node.active = !expanded;
          paintPad();
        }
        setLine(title, state === 3 ? "Lv." + shop.level + " 开放" :
          state === 4 ? "购买 " + shop.price + "金" : shop.name);
        badge.active = state !== 2 && state !== 4;
        collect.active = state === 0;
        lock.active = state === 3;
        badge.setPosition(state === 3 ? 0 : bubbleX, state === 3 ? 16 : 23);
        bar.active = timer.node.active = state === 1;
        if (badge.active) {
          const w = state === 1 ? 48 : 32, h = state === 1 ? 21 : 32;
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
  function refresh() {
    WORKSHOPS.forEach((shop, index) => {
      const jobs = craft.jobs(shop.index);
      const state = jobs.some(j => j.progress >= 100) ? 0 : jobs.length ? 1 : gm.playerLevel < shop.level ? 3 : craft.ownsWorkshop(index) ? 2 : 4;
      markers[index](jobs, state);
    });
  }
  return refresh;
}


function drawWorkshopRoom(ui: any, body: Node, shop: Workshop) {
  // Keep the same source grid as the pasture interiors; fit inside a 540px panel.
  const room = place(body, "WorkshopRoom", 0, 0, 336, 602);
  room.setScale(.89, .89, 1);
  ui.applyUiIcon("workshopRoom" + shop.index, room);
  room.addChild(createFarmBuildingRoomTitle(ui, "WorkshopTitle", shop.name));
  const close = place(room, "WorkshopBack", FARM_BUILDING_DIALOG_CLOSE.x, FARM_BUILDING_DIALOG_CLOSE.y, 40, 40);
  attachSceneCloseArt(close);
  tapWorkshop(close, () => ui.closePanelWithAnimation(ui.panels.craft));
  const craft = CraftSystem.getInstance();
  const inv = InventorySystem.getInstance();
  const recipe = shop.recipes.find(r => r.id === ui.selectedCraftRecipeId && r.requiredLevel <= GameManager.getInstance().playerLevel) || shop.recipes[0];
  ui.selectedCraftRecipeId = recipe.id;
  const choose = () => goWorkshop(ui, "recipes");
  const start = () => startCraft(ui, recipe.id);
  tapWorkshop(place(room, "IngredientBin", -112, -26, 82, 148), choose);
  tapWorkshop(place(room, "Machine", 0, -6, 120, 205), start);
  const shelfX = [106,110,108,106,104,106,104][shop.index];
  const shelf = place(room, "OutputShelf", shelfX, -10, 74, 92);
  const ready = () => craft.jobs(shop.index).find(job => job.progress >= 100);
  function collect() {
    const job = ready();
    if (job) craft.collect(job.craftId);
    else ui.toast("加工完成后在这里领取");
  }
  tapWorkshop(shelf, collect);
  const output = place(shelf, "Output", 0, -4, 52, 52);
  const status = caption(ui, room, "", 0, -178, 284, 13);
  const details = caption(ui, room, "", 0, -202, 286, 12);
  const product = recipe.product;
  caption(ui, room, ui.itemName(product.itemId) + " ×" + product.count + "    " + recipe.cost + "金    " + recipe.craftTime + "秒", 0, -226, 280);
  workshopButton(ui, room, "Recipes", "选配方", -92, -254, choose);
  workshopButton(ui, room, "Produce", shop.verb, 0, -254, start);
  let current: Job | undefined;
  const action = workshopButton(ui, room, "CollectOrSpeed", "收取", 92, -254, () => {
    if (ready() || !current) collect();
    else speedDialog(ui, current);
  });
  const motion = place(room, "Processing", 0, -126, 175, 12);
  let lastId = -1;
  let lastPercent = -1;
  return () => {
    const jobs = craft.jobs(shop.index);
    const finished = jobs.find(j => j.progress >= 100);
    const running = jobs.find(j => j.progress < 100);
    current = finished || running;
    const id = current?.craftId ?? -1;
    if (id !== lastId || output.active !== !!finished) {
      output.active = !!finished;
      for (const child of [...output.children]) { child.removeFromParent(); child.destroy(); }
      if (finished) {
        const icon = ui.createItemIcon(getRecipe(finished.recipeId)!.product.itemId, 50, true);
        output.addChild(icon);
        tween(icon).bindNodeState(true).to(.22, {scale: new Vec3(1.12,1.12,1)}).to(.18,{scale: Vec3.ONE}).start();
      }
      lastId = id;
    }
    motion.active = !!running;
    const percent = Math.floor(running?.progress || 0);
    if (running && lastPercent !== percent) {
      lastPercent = percent;
      setImageProgress(motion, 175, 12, percent / 100, "gold", "WorkshopFill");
    }
    setTextButtonLabel(action, finished ? "领取" : running ? "加速" : "收取");
    const state = current ? ui.itemName(getRecipe(current.recipeId)!.product.itemId) +
      (finished ? " 可领取" : " 还需" + seconds(current) + "秒") : "点击原料选配方";
    setLine(status, state + "    " + jobs.length + "/" + craft.getMaxCraftTables(shop.index));
    setLine(details, recipe.materials.map(m => ui.itemName(m.itemId) + " " + inv.getItemCount(m.itemId) + "/" + m.count).join("  "));
  };
}

const craftViews = new WeakMap<Node, {
  recipeKey?: string;
  queueKey?: string;
  updateLevel: (next: number) => void;
  station: number;
  tables: number;
  select: (id: string) => void;
}>();

export function renderCraftPanel(ui: any) {
  const panel = ui.panels.craft!;
  const gm = GameManager.getInstance();
  const craft = CraftSystem.getInstance();
  const shop = WORKSHOPS[ui.workshopIndex || 0];
  if (ui.workshopPage === "room") return workshopBody(ui, "room" + shop.index, body => drawWorkshopRoom(ui, body, shop));
  if (ui.workshopPage !== "recipes" && ui.workshopPage !== "guide")
    return;
  const allRecipes = shop.recipes;
  const unlockedRecipeIds = new Set<string>(gm.unlockedRecipes || []);
  const unlockedRecipes = allRecipes.filter(
    (recipe) =>
      recipe.requiredLevel <= gm.playerLevel &&
      unlockedRecipeIds.has(recipe.id),
  );

  if (
    !ui.selectedCraftRecipeId ||
    !unlockedRecipes.some((recipe) => recipe.id === ui.selectedCraftRecipeId)
  ) {
    ui.selectedCraftRecipeId = unlockedRecipes[0]?.id || "";
  }
  const selected = unlockedRecipes.find(
    (recipe) => recipe.id === ui.selectedCraftRecipeId,
  );
  const existing = panel.getChildByName("Body");
  const cached = existing && craftViews.get(existing);
  if (selected && cached && existing.isValid &&
      cached.station === shop.index && cached.tables === craft.getMaxCraftTables(ui.workshopIndex || 0)) {
    cached.updateLevel(gm.playerLevel);
    cached.select(selected.id);
    refreshCraftPanelDynamicSections(ui);
    return;
  }
  const body = ui.clearPanelBody(panel);
  clearCatalogPanelChrome(panel);
  body.getComponent(UITransform)!.setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  const defaultClose = panel.getChildByName("Close");
  if (defaultClose) defaultClose.active = false;

  drawCommonPanelBackground(ui, body);
  drawRibbonTitle(ui, body, shop.name);
  if (ui.workshopPage !== "guide") workshopButton(ui, body, "ToRoom", "返回", -126, 202, () => goWorkshop(ui, "room"), 64);
  createCatalogCloseHitArea(ui, panel, body);

  if (!selected) return;

  drawCraftOperationsSection(ui, body, allRecipes, selected, gm.playerLevel);
  refreshCraftPanelDynamicSections(ui);
}


export function refreshCraftPanelDynamicSections(ui: any) {
  const body = ui.panels.craft?.getChildByName("Body");
  if (!body) return;

  if (ui.workshopPage === "room") {
    body.emit("workshop-tick");
    return;
  }
  const cache = craftViews.get(body);
  const recipe = getRecipe(ui.selectedCraftRecipeId);
  const inv = InventorySystem.getInstance();
  const active = CraftSystem.getInstance().jobs(ui.workshopIndex || 0);
  const recipeKey = [recipe?.id, getSeasonInfo().season, active.length > 0,
    ...(recipe?.materials || []).map(m => inv.getItemCount(m.itemId) >= m.count)].join(":");
  const queueKey = active.map(p => p.craftId).join(",");
  const recipeChanged = cache?.recipeKey !== recipeKey;
  const queueChanged = cache?.queueKey !== queueKey;
  if (recipeChanged || queueChanged) {
    for (const child of [...body.children]) {
      const remove = (recipeChanged && child.name.startsWith("CraftRecipeSection")) ||
        (queueChanged && (child.name.startsWith("CraftingEmpty") || child.name.startsWith("Crafting_")));
      if (!remove) continue;
      child.removeFromParent();
      child.destroy();
    }
    if (recipeChanged && recipe) drawCraftRecipeSection(ui, body, recipe, inv);
    if (queueChanged) drawCraftProgressSection(ui, body, active);
    if (cache) {
      cache.recipeKey = recipeKey;
      cache.queueKey = queueKey;
    }
  }
  if (active.length) ui.updateCraftProgressViews();
}


export function drawCraftSectionFrame(
  ui: any,
  parent: Node,
  name: string,
  title: string,
  y: number,
  h: number,
) {
  const shadow = new Node(`${name}BottomShadow`);
  shadow.addComponent(UITransform).setContentSize(300, h);
  shadow.setPosition(0, y - 4);
  fillRoundRect(shadow, 300, h, 13, new Color(111, 68, 38, 35));
  parent.addChild(shadow);

  const section = new Node(name);
  section.addComponent(UITransform).setContentSize(300, h);
  section.setPosition(0, y);
  fillRoundRect(section, 300, h, 14, new Color(255, 253, 242, 246));
  const headingW = Math.max(92, title.length * 21 + 18);
  const halfW = 150;
  const halfH = h / 2;
  const radius = 14;
  const gapHalf = headingW / 2 + 8;
  const border = section.getComponent(Graphics)!;
  border.strokeColor = new Color(139, 91, 53, 225);
  border.lineWidth = 2.2;
  border.moveTo(-gapHalf, halfH);
  border.lineTo(-halfW + radius, halfH);
  border.quadraticCurveTo(-halfW, halfH, -halfW, halfH - radius);
  border.lineTo(-halfW, -halfH + radius);
  border.quadraticCurveTo(-halfW, -halfH, -halfW + radius, -halfH);
  border.lineTo(halfW - radius, -halfH);
  border.quadraticCurveTo(halfW, -halfH, halfW, -halfH + radius);
  border.lineTo(halfW, halfH - radius);
  border.quadraticCurveTo(halfW, halfH, halfW - radius, halfH);
  border.lineTo(gapHalf, halfH);
  border.stroke();

  const headingBg = new Node("SectionHeadingBackground");
  headingBg.setPosition(0, halfH);
  const headingGraphics = headingBg.addComponent(Graphics);
  const headingHalfW = headingW / 2;
  const headingHalfH = 14;
  const headingRadius = 9;
  headingGraphics.fillColor = new Color(255, 253, 242, 246);
  headingGraphics.moveTo(-headingHalfW, -headingHalfH);
  headingGraphics.lineTo(-headingHalfW, headingHalfH - headingRadius);
  headingGraphics.quadraticCurveTo(
    -headingHalfW,
    headingHalfH,
    -headingHalfW + headingRadius,
    headingHalfH,
  );
  headingGraphics.lineTo(headingHalfW - headingRadius, headingHalfH);
  headingGraphics.quadraticCurveTo(
    headingHalfW,
    headingHalfH,
    headingHalfW,
    headingHalfH - headingRadius,
  );
  headingGraphics.lineTo(headingHalfW, -headingHalfH);
  headingGraphics.close();
  headingGraphics.fill();
  section.addChild(headingBg);

  const heading = ui.makeLabel(
    title,
    20,
    new Color(63, 31, 20),
    true,
    0,
    halfH,
    headingW,
    28,
  );
  heading.name = "SectionHeading";
  section.addChild(heading);
  parent.addChild(section);
  return section;
}


export function drawCraftRecipeSection(
  ui: any,
  body: Node,
  recipe: RecipeDef,
  inv: InventorySystem,
) {
  const section = drawCraftSectionFrame(
    ui,
    body,
    "CraftRecipeSection",
    "\u5236\u4f5c\u914d\u65b9",
    102,
    120,
  );
  const badge = new Node("CraftSeason");
  badge.setPosition(105, 60);
  badge.addComponent(UITransform).setContentSize(30, 30);
  const season = getSeasonInfo().season;
  ui.applyUiIcon(`nav${season[0].toUpperCase()}${season.slice(1)}`, badge);
  section.addChild(badge);
  const materialCount = recipe.materials.length;
  const materialGap = materialCount >= 3 ? 44 : 54;
  const materialCenterX =
    materialCount >= 3 ? -80 : materialCount === 2 ? -94 : -100;
  const materialStartX =
    materialCenterX - ((materialCount - 1) * materialGap) / 2;
  const materialCardSize =
    materialCount >= 3 ? 42 : materialCount === 2 ? 46 : 50;
  const materialIconSize = 36;

  recipe.materials.forEach((material, index) => {
    const x = materialStartX + index * materialGap;
    const owned = inv.getItemCount(material.itemId);
    const enough = owned >= material.count;
    const plate = new Node(`CraftMaterial_${material.itemId}`);
    plate.setPosition(x, 14);
    fillRoundRect(
      plate,
      materialCardSize,
      materialCardSize,
      9,
      enough ? new Color(238, 207, 161, 205) : new Color(211, 205, 190, 190),
    );
    const icon = ui.createItemIcon(material.itemId, materialIconSize, true);
    plate.addChild(icon);
    section.addChild(plate);
    section.addChild(
      ui.makeLabel(
        ui.itemName(material.itemId),
        materialCount >= 3 ? 8 : 10,
        enough ? new Color(65, 36, 22) : new Color(164, 72, 54),
        true,
        x,
        -20,
        materialCount >= 3 ? 42 : 52,
        16,
      ),
    );
  });

  const arrow = new Node("CraftRecipeArrow");
  const rightmostMaterialCenter =
    materialStartX + (materialCount - 1) * materialGap;
  const materialGroupRight = rightmostMaterialCenter + materialCardSize / 2;
  const productGroupLeft = 105 - 58 / 2;
  const targetArrowX = Math.round((materialGroupRight + productGroupLeft) / 2);
  const startArrowX =
    typeof ui.craftArrowX === "number" ? ui.craftArrowX : targetArrowX;
  arrow.setPosition(startArrowX, 14);
  arrow.addComponent(UITransform).setContentSize(58, 58);
  drawAnimatedCraftArrow(
    arrow,
    CraftSystem.getInstance().jobs(ui.workshopIndex || 0).length > 0,
  );
  section.addChild(arrow);
  if (startArrowX !== targetArrowX) {
    tween(arrow)
      .to(
        0.24,
        { position: new Vec3(targetArrowX, 14, 0) },
        { easing: "sineOut" },
      )
      .start();
  }
  ui.craftArrowX = targetArrowX;

  const productPlate = new Node("CraftProduct");
  productPlate.setPosition(105, 14);
  fillRoundRect(productPlate, 58, 58, 10, new Color(234, 197, 148, 210));
  const productIcon = ui.createItemIcon(recipe.product.itemId, 44, true);
  productPlate.addChild(productIcon);
  section.addChild(productPlate);
  section.addChild(
    ui.makeLabel(
      `${ui.itemName(recipe.product.itemId)} x${recipe.product.count}`,
      10,
      new Color(65, 36, 22),
      true,
      105,
      -23,
      68,
      16,
    ),
  );

  const requirement =
    recipe.materials
      .map((material) => `${ui.itemName(material.itemId)} x${material.count}`)
      .join("、") + (recipe.cost > 0 ? ` 和 ${recipe.cost}金币` : "");
  const requirementPrefix = ui.makeLabel(
    "\u9700\u8981\uff1a",
    12,
    new Color(68, 36, 22),
    true,
    -120,
    -46,
    48,
    20,
  );
  requirementPrefix.getComponent(Label)!.horizontalAlign =
    Label.HorizontalAlign.LEFT;
  section.addChild(requirementPrefix);

  const requirementLabel = ui.makeLabel(
    requirement,
    12,
    new Color(68, 36, 22),
    true,
    10,
    -46,
    210,
    20,
  );
  requirementLabel.getComponent(Label)!.horizontalAlign =
    Label.HorizontalAlign.LEFT;
  requirementLabel.getComponent(Label)!.overflow = Label.Overflow.SHRINK;
  requirementLabel.getComponent(Label)!.enableWrapText = false;
  section.addChild(requirementLabel);
}


export function traceCraftArrow(graphics: Graphics) {
  graphics.moveTo(-20, -11);
  graphics.quadraticCurveTo(-25, -11, -25, -6);
  graphics.lineTo(-25, 6);
  graphics.quadraticCurveTo(-25, 11, -20, 11);
  graphics.lineTo(-4, 11);
  graphics.lineTo(-4, 20);
  graphics.quadraticCurveTo(-4, 24, 0, 24);
  graphics.quadraticCurveTo(2, 24, 4, 22);
  graphics.lineTo(26, 3);
  graphics.quadraticCurveTo(29, 0, 26, -3);
  graphics.lineTo(4, -22);
  graphics.quadraticCurveTo(2, -24, 0, -24);
  graphics.quadraticCurveTo(-4, -24, -4, -20);
  graphics.lineTo(-4, -11);
  graphics.close();
}


export function drawAnimatedCraftArrow(root: Node, active: boolean) {
  const base = new Node("CraftArrowBase");
  const baseGraphics = base.addComponent(Graphics);
  baseGraphics.fillColor = new Color(255, 244, 218, 255);
  traceCraftArrow(baseGraphics);
  baseGraphics.fill();
  root.addChild(base);

  const maskNode = new Node("CraftArrowFillMask");
  maskNode.addComponent(UITransform).setContentSize(58, 58);
  const maskGraphics = maskNode.addComponent(Graphics);
  maskGraphics.fillColor = new Color(255, 255, 255, 255);
  traceCraftArrow(maskGraphics);
  maskGraphics.fill();
  const mask = maskNode.addComponent(Mask);
  mask.type = Mask.Type.GRAPHICS_STENCIL;

  const fill = new Node("CraftArrowAnimatedFill");
  const fillTransform = fill.addComponent(UITransform);
  fillTransform.setContentSize(58, 58);
  fillTransform.setAnchorPoint(0, 0.5);
  fill.setPosition(-29, 0);
  const fillGraphics = fill.addComponent(Graphics);
  fillGraphics.fillColor = new Color(245, 177, 74, 235);
  fillGraphics.rect(0, -29, 58, 58);
  fillGraphics.fill();
  fill.setScale(new Vec3(0, 1, 1));
  fill.active = active;
  maskNode.addChild(fill);
  root.addChild(maskNode);

  const outline = new Node("CraftArrowOutline");
  const outlineGraphics = outline.addComponent(Graphics);
  outlineGraphics.strokeColor = new Color(139, 91, 53, 255);
  outlineGraphics.lineWidth = 3;
  outlineGraphics.lineJoin = Graphics.LineJoin.ROUND;
  traceCraftArrow(outlineGraphics);
  outlineGraphics.stroke();
  root.addChild(outline);
}


export function drawCraftProgressSection(
  ui: any,
  body: Node,
  active: ReturnType<CraftSystem["getAllActiveCrafts"]>,
) {
  const process = active[0];
  const recipe = process ? getRecipe(process.recipeId) : undefined;
  const section = drawCraftSectionFrame(
    ui,
    body,
    process ? `Crafting_${process.craftId}` : "CraftingEmpty",
    "\u5236\u4f5c\u8fdb\u7a0b",
    -20,
    92,
  );
  if (!process || !recipe) {
    section.addChild(
      ui.makeLabel(
        "当前没有加工任务",
        14,
        new Color(112, 88, 68),
        true,
        0,
        -4,
        200,
        26,
      ),
    );
    drawCraftChefIcon(ui, section, 112, -2);
    return;
  }

  const progress = Math.max(0, Math.min(100, process.progress));
  const barW = 164;
  const bar = new Node("CraftProgressBg");
  bar.setPosition(-45, 7);
  (bar as any).craftProgressWidth = barW;
  (bar as any).craftProgressPercent = Math.floor(progress);
  setImageProgress(bar, barW, 12, progress / 100, "gold", "CraftProgressFill");
  section.addChild(bar);

  const progressText = ui.makeLabel(
    `${Math.floor(progress)}%`,
    12,
    new Color(106, 63, 30),
    true,
    61,
    7,
    40,
    18,
  );
  progressText.name = "CraftProgressText";
  section.addChild(progressText);
  section.addChild(
    ui.makeLabel(
      `\u8fdb\u884c\u4e2d\uff1a${ui.recipeName(recipe)}`,
      11,
      new Color(78, 54, 38),
      true,
      -73,
      -24,
      116,
      16,
    ),
  );
  drawCraftChefIcon(ui, section, 112, -2);

  const finishButton = new Node("CraftFinishButton");
  finishButton.addComponent(UITransform).setContentSize(88, 32);
  finishButton.setPosition(36, -23);
  const visual = new Node("CraftFinishVisual");
  setTextButtonVisual(ui, visual, "amber", process.progress >= 100 ? "领取" : "一键完成", 88, 30, 12);
  finishButton.addChild(visual);
  bindCatalogPressFeedback(finishButton, visual);
  finishButton.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    speedDialog(ui, process);
  });
  section.addChild(finishButton);

  if (active.length > 1) {
    section.addChild(
      ui.makeLabel(
        `+${active.length - 1}`,
        10,
        new Color(92, 62, 42),
        true,
        124,
        -24,
        28,
        16,
      ),
    );
  }
}


export function drawCraftChefIcon(ui: any, parent: Node, x: number, y: number) {
  const root = new Node("CraftChefIcon");
  root.setPosition(x, y);
  root.addComponent(UITransform).setContentSize(58, 58);
  ui.applyUiIcon("craftChefTools", root);
  parent.addChild(root);
}


export function drawCraftOperationsSection(
  ui: any,
  body: Node,
  recipes: RecipeDef[],
  selected: RecipeDef,
  playerLevel: number,
) {
  const section = drawCraftSectionFrame(
    ui,
    body,
    "CraftOperationsSection",
    "\u53ef\u7528\u914d\u65b9\u4e0e\u64cd\u4f5c",
    -160,
    156,
  );
  const viewport = new Node("CraftRecipeGridViewport");
  viewport.addComponent(UITransform).setContentSize(174, 112);
  viewport.setPosition(-56, -4);
  viewport.addComponent(Mask);
  section.addChild(viewport);

  const cellW = 52;
  const cellH = 62;
  const gapX = 4;
  const gapY = 4;
  const cols = 3;
  const rows = Math.ceil(recipes.length / cols);
  const contentH = Math.max(112, rows * cellH + Math.max(0, rows - 1) * gapY);
  const content = new Node("CraftRecipeGridContent");
  content.addComponent(UITransform).setContentSize(174, contentH);
  const maxScrollOffset = Math.max(0, contentH - 112);
  const restoredScrollOffset = Math.max(
    0,
    Math.min(ui.craftRecipeScrollOffset || 0, maxScrollOffset),
  );
  content.setPosition(0, -maxScrollOffset / 2 + restoredScrollOffset);
  viewport.addChild(content);

  const cells = new Map<number, Node>();
  let selectedId = selected.id;
  function paint(cell: Node, recipe: RecipeDef) {
    const unlocked = recipe.requiredLevel <= playerLevel;
    const isSelected = recipe.id === selectedId;
    fillRoundRect(
      cell,
      cellW,
      cellH,
      9,
      isSelected
        ? new Color(255, 235, 176, 255)
        : new Color(234, 197, 148, unlocked ? 205 : 135),
    );
    strokeRoundRect(
      cell,
      cellW,
      cellH,
      9,
      isSelected ? new Color(173, 118, 55, 255) : new Color(207, 170, 115, 150),
      isSelected ? 2.4 : 1,
    );
  }
  const levelUpdates = new Map<number, (available: boolean) => void>();
  function updateLevel(next: number) {
    if (playerLevel === next) return;
    const previous = playerLevel;
    playerLevel = next;
    levelUpdates.forEach((update, index) => {
      const threshold = recipes[index].requiredLevel;
      if ((threshold <= previous) !== (threshold <= next)) update(threshold <= next);
    });
  }
  function addCell(index: number) {
    const recipe = recipes[index];
    const unlocked = recipe.requiredLevel <= playerLevel;
    const col = index % cols;
    const row = Math.floor(index / cols);
    const cell = new Node(`CraftRecipe_${recipe.id}`);
    cell.addComponent(UITransform).setContentSize(cellW, cellH);
    cell.setPosition(
      -56 + col * (cellW + gapX),
      contentH / 2 - cellH / 2 - row * (cellH + gapY),
    );
    paint(cell, recipe);
    const iconHost = new Node("CraftRecipeIconHost");
    iconHost.addComponent(UITransform).setContentSize(34, 34);
    iconHost.setPosition(0, 8);
    iconHost.addChild(ui.createItemIcon(recipe.product.itemId, 34, true));
    cell.addChild(iconHost);
    const recipeName: Node = ui.makeLabel(
        unlocked
          ? ui.itemName(recipe.product.itemId)
          : `Lv.${recipe.requiredLevel}`,
        9,
        unlocked ? new Color(65, 36, 22) : new Color(115, 105, 92),
        true,
        0,
        -22,
        48,
        14,
      );
    cell.addChild(recipeName);
    const caption = recipeName.getComponent(Label)!;
    const opacity = cell.addComponent(UIOpacity);
    opacity.opacity = unlocked ? 255 : 145;
    levelUpdates.set(index, available => {
      paint(cell, recipe);
      opacity.opacity = available ? 255 : 145;
      caption.string = available ? ui.itemName(recipe.product.itemId) : `Lv.${recipe.requiredLevel}`;
      caption.color = available ? new Color(65, 36, 22) : new Color(115, 105, 92);
    });
    bindCatalogPressFeedback(cell);
    cell
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        if (recipe.requiredLevel > playerLevel) {
          ui.toast(`Lv.${recipe.requiredLevel} \u89e3\u9501`);
          return;
        }
        ui.craftRecipeScrollOffset = scrollView.getScrollOffset().y;
        if (recipe.id === selectedId) return;
        ui.selectedCraftRecipeId = recipe.id;
        select(recipe.id);
        refreshCraftPanelDynamicSections(ui);
      });
    cells.set(index, cell);
    content.addChild(cell);
  }
  function select(id: string) {
    if (id === selectedId) return;
    const previous = selectedId;
    selectedId = id;
    cells.forEach((cell, index) => {
      if (recipes[index].id === previous || recipes[index].id === id) paint(cell, recipes[index]);
    });
  }

  const scrollView = viewport.addComponent(ScrollView);
  scrollView.horizontal = false;
  scrollView.vertical = true;
  scrollView.inertia = true;
  (scrollView as any).elastic = false;
  scrollView.content = content;
  // The content keeps the full scroll range. Build only visible rows + one buffer.
  const ensureRows = (offset: number) => {
    const pitch = cellH + gapY;
    const first = Math.max(0, Math.floor(offset / pitch) - 1) * cols;
    const end = Math.min(recipes.length, (Math.ceil((offset + 112) / pitch) + 1) * cols);
    for (let index = first; index < end; index++) {
      if (!cells.has(index)) addCell(index);
    }
  };
  ensureRows(restoredScrollOffset);
  const rememberScroll = () => {
    ui.craftRecipeScrollOffset = scrollView.getScrollOffset().y;
    ensureRows(Math.max(0, scrollView.getScrollOffset().y));
  };
  scrollView.node.on(ScrollView.EventType.SCROLLING, rememberScroll);
  scrollView.node.on(ScrollView.EventType.SCROLL_ENDED, rememberScroll);
  ui.scheduleOnce(() => {
    if (!viewport.isValid || !content.isValid) return;
    const max = Math.max(0, scrollView.getMaxScrollOffset().y);
    scrollView.scrollToOffset(
      new Vec2(0, Math.max(0, Math.min(ui.craftRecipeScrollOffset || 0, max))),
      0,
    );
    ensureRows(Math.max(0, scrollView.getScrollOffset().y));
  }, 0);

  const startButton = createCraftActionButton(ui, 96, -4, () =>
    ui.startCraft(selectedId),
  );
  section.addChild(startButton);

  const craft = CraftSystem.getInstance();
  const tableButton = new Node("CraftTableUpgradeButton");
  tableButton.addComponent(UITransform).setContentSize(104, 24);
  tableButton.setPosition(96, 38);
  const atMax = craft.getMaxCraftTables(ui.workshopIndex || 0) >= GameValues.MAX_CRAFT_TABLES;
  const tableVisual = new Node("UpgradeVisual");
  setTextButtonVisual(ui, tableVisual, atMax ? "neutral" : "amber",
    atMax ? "工位已满级" : "扩建 " + craft.getCraftTableUpgradeCost(ui.workshopIndex || 0) + "金", 104, 30, 11);
  tableButton.addChild(tableVisual);
  if (!atMax) {
    bindCatalogPressFeedback(tableButton);
    tableButton
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        if (!craft.upgradeMaxTables(ui.workshopIndex || 0)) {
          ui.toast("金币不足");
          return;
        }
        ui.toast(`制作队列扩充至 ${craft.getMaxCraftTables(ui.workshopIndex || 0)} 个`);
      });
  }
  section.addChild(tableButton);
  craftViews.set(body, { updateLevel, station: ui.workshopIndex || 0, tables: craft.getMaxCraftTables(ui.workshopIndex || 0), select });
}


export function createCraftActionButton(
  ui: any,
  x: number,
  y: number,
  action: () => void,
) {
  const button = new Node("CraftActionButton");
  const buttonW = 94;
  const buttonH = 40;
  button.addComponent(UITransform).setContentSize(buttonW, buttonH);
  button.setPosition(x, y);
  const visual = new Node("CraftActionVisual");
  setTextButtonVisual(ui, visual, "rose", WORKSHOPS[ui.workshopIndex || 0].verb, 89, 44, 17);
  button.addChild(visual);
  bindCatalogPressFeedback(button, visual);
  button
    .addComponent(Button)
    .node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      action();
    });
  return button;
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
      capacity: "制作队列已占满",
    };
    ui.toast(messages[craft.getLastStartError()] || "无法开始加工");
    return;
  }
  if (ui.workshopPage === "recipes") goWorkshop(ui, "room");
  ui.toast("开始" + WORKSHOPS[ui.workshopIndex || 0].verb);
}

function speedDialog(ui: any, process: Job) {
    const recipe = getRecipe(process.recipeId)!;
    if (ui.dialogRoot.getChildByName("CropMaturityDialog") ||
        ui.dialogRoot.getChildByName("DialogOverlay")) return;
    const craft = CraftSystem.getInstance();
    const current = () => craft.getAllActiveCrafts().find(p => p.craftId === process.craftId);
    if (!current()) return;
    if (process.progress >= 100) {
      craft.collect(process.craftId);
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
