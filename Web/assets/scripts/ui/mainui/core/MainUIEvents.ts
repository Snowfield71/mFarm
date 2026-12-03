import {
  Color,
  Graphics,
  Label,
  Node,
  tween,
  UITransform,
  Vec3,
} from "cc";
import { GameManager } from "../../../core/GameManager";
import { EventManager } from "../../../core/EventManager";
import { CraftSystem } from "../../../systems/CraftSystem";
import { CurrencySystem } from "../../../systems/CurrencySystem";
import type { InventorySlotSwap } from "../../../systems/InventorySystem";
import { LandSystem, type WellWaterStored } from "../../../systems/LandSystem";
import { ownsUtilityWellSlot, presentUtilityWellWater } from "../rooms/MainUIUtilityRooms";
import { drawCatalogStyleProgress } from "../../utils/UIDraw";
import { getPlayerTitle } from "../../../config/TitleConfig";
import { getSeasonInfo, SEASON_LABELS } from "../../../config/SeasonConfig";
import { animateItemToInventory } from "../shared/MainUIRewardAnimation";

import { refreshPastureProductionMarker } from "../farm/MainUILandView";
import { updatePastureCollectAllButton } from "../farm/MainUILandActions";
import { queueAvatarFeedback } from "./MainUIScene";

function bindAvatarFeedback(ui: any, evt: EventManager) {
  const plant = () => queueAvatarFeedback(ui,"plant");
  const harvest = (data?: {cropType?:string}) => queueAvatarFeedback(ui,"harvest",data?.cropType);
  const explicitWellStorage = "storeReadyWellWater" in (LandSystem.getInstance() ?? {});
  const building = (data?: {buildingId?:string;itemId?:string}) => {
    if (data?.buildingId !== "well" || !explicitWellStorage) queueAvatarFeedback(ui,"harvest",data?.itemId);
  };
  const water = (data?: {itemId?:string}) => queueAvatarFeedback(ui,"harvest",data?.itemId);
  const craft = () => queueAvatarFeedback(ui,"craft");
  const reward = () => queueAvatarFeedback(ui,"reward");
  const signIn = (data?: {reward?:unknown}) => { if(data?.reward) reward(); };
  const level = () => queueAvatarFeedback(ui,"level");
  const subscriptions = [
    ["cropPlanted",plant], ["flowerHousePlanted",plant],
    ["cropHarvested", harvest], ["buildingCollected",building], ["wellWaterStored",water],
    ["craftCompleted",craft], ["taskRewardClaimed",reward], ["achievementClaimed",reward],
    ["dailySignInChanged",signIn], ["levelUp",level],
  ] as const;
  for (const [name,fn] of subscriptions) evt.on(name,fn);
  ui.node.once(Node.EventType.NODE_DESTROYED,()=>{
    for (const [name,fn] of subscriptions) evt.off(name,fn);
  });
}

export function bindEvents(ui: any) {
  const evt = EventManager.getInstance();
  bindAvatarFeedback(ui,evt);
  evt.on("goldChanged", () => ui.refreshTopBar());
  evt.on("diamondChanged", () => ui.refreshTopBar());
  evt.on("experienceChanged", () => ui.refreshTopBar());
  evt.on("levelUp", () => ui.refreshAll());
  evt.on("playerTitleChanged", () => ui.refreshTopBar());
  evt.on("inventoryChanged", (change?: InventorySlotSwap) => {
    if (ui.panels.inventory?.active) ui.refreshInventoryGrid(change);
    // Reordering does not affect catalog, tasks, or available boosts.
    if (change?.kind === "swap") return;
    const catalogUnlocked = GameManager.getInstance().getCatalogProgress().unlocked;
    if (
      ui.panels.quest?.active &&
      ui.catalogRenderedUnlocked !== catalogUnlocked
    ) {
      ui.renderQuestPanel();
    }
    updateTaskNavBadge(ui);
    ui.refreshBoostEntries();
  });
  evt.on("craftStarted", () => {
    if (ui.panels.craft?.active) ui.refreshCraftPanelDynamicSections();
  });
  evt.on("craftCompleted", (data: any) => {
    const craftBody = ui.panels.craft?.getChildByName("Body");
    const progressSection = craftBody?.children.find((child: Node) =>
      child.name.startsWith("Crafting_"),
    );
    const rewardAnimated =
      !!ui.panels.craft?.active &&
      !!progressSection &&
      animateItemToInventory(
        ui,
        data.recipe.product.itemId,
        data.recipe.product.count,
        progressSection.worldPosition.clone(),
      );
    if (!rewardAnimated) ui.toast(`${ui.recipeName(data.recipe)} 完成`);
    if (ui.panels.craft?.active) ui.refreshCraftPanelDynamicSections();
    updateTaskNavBadge(ui);
  });
  evt.on("achievementUnlocked", () => {
    if (ui.panels.achievement?.active) ui.refreshAchievementCategoryContent();
    updateAchievementEntryState(ui);
  });
  evt.on("achievementClaimed", () => updateAchievementEntryState(ui));
  evt.on("taskChanged", () => {
    if (ui.panels.task?.active) ui.refreshTaskCategoryContent();
    updateTaskNavBadge(ui);
  });
  evt.on("craftTablesChanged", () => {
    if (ui.panels.craft?.active) ui.renderCraftPanel();
  });
  evt.on("dailySignInChanged", () => {
    updateDailySignInEntryState(ui);
  });
  evt.on("cropMatured", (data: any) => {
    if (Number.isInteger(data.greenhouseSlotId)) {
      const buildingSlotId = Math.floor(data.greenhouseSlotId / 6);
      const activeDialog = ui.dialogRoot?.getChildByName("GreenhouseDialog");
      // The interior owns its pot-level update while open. Rebuilding the
      // exterior building tile behind the modal invalidates the whole canvas.
      // closeGreenhouseDialog performs one deferred exterior refresh instead.
      if (
        !activeDialog?.isValid ||
        ui.activeGreenhouseBuildingSlotId !== buildingSlotId
      ) {
        ui.refreshPastureSlot(buildingSlotId);
      }
      return;
    }
    ui.refreshLandBlock(data.blockId, true);
  });
  evt.on("wellWaterStored", (reward: WellWaterStored) => {
    if (presentUtilityWellWater(ui, reward) || ui.activeWorld !== "pasture") return;
    const tile = ui.pastureTiles.find((node: Node) => node.name === `Pasture_${reward.slotId}`);
    if (tile?.isValid) animateItemToInventory(ui, reward.itemId, reward.count, tile.worldPosition.clone());
  });
  // One exterior update per changed building, and one button update per frame,
  // even when several animals in the same building are collected together.
  const dirtyProductionSlots = new Set<number>();
  function queueProductionRefresh(data?: { slotId: number }) {
    if (!data || !Number.isInteger(data.slotId)) return;
    if (dirtyProductionSlots.size === 0) ui.scheduleOnce(flushProductionRefresh, 0);
    dirtyProductionSlots.add(data.slotId);
  }
  function flushProductionRefresh() {
    const changed = [...dirtyProductionSlots];
    dirtyProductionSlots.clear();
    const productionDialog = ui.dialogRoot?.getChildByName("ProductionSceneDialog");
    for (const slotId of changed) {
      if (ownsUtilityWellSlot(ui, slotId) ||
          (productionDialog?.isValid && ui.activeProductionBuildingSlotId === slotId)) continue;
      refreshPastureProductionMarker(ui, slotId);
      if (ui.activeLivestockBuildingSlotId === slotId) ui.refreshLivestockDialog();
    }
    updatePastureCollectAllButton(ui);
  }
  evt.on("buildingReady", queueProductionRefresh);
  evt.on("pastureProductionChanged", queueProductionRefresh);
  evt.on("pastureSlotChanged", (data: any) => {
    if (!Number.isInteger(data?.slotId) || ownsUtilityWellSlot(ui, data.slotId)) return;
    const activeDialog = ui.dialogRoot?.getChildByName("ProductionSceneDialog");
    // Flower-house pot mutations already patch their live room slot. Defer the
    // covered exterior building tile until the room closes so the modal and
    // every untouched pot retain their node identity.
    if (
      activeDialog?.isValid &&
      ui.activeProductionBuildingSlotId === data.slotId
    ) {
      return;
    }
    ui.refreshPastureSlot(data.slotId);
    if (ui.activeLivestockBuildingSlotId === data.slotId) {
      ui.refreshLivestockDialog();
    }
  });
  evt.on("pastureChanged", () => {
    if (ui.suppressNextPastureChangedRefresh) {
      ui.suppressNextPastureChangedRefresh = false;
      return;
    }
    ui.refreshPasture();
    ui.refreshLivestockDialog();
  });
  evt.on("landExpanded", () => {
    if (ui.suppressNextLandExpandedRefresh) {
      ui.suppressNextLandExpandedRefresh = false;
      return;
    }
    ui.refreshLand();
  });
}

export function refreshAll(ui: any) {
  ui.refreshTopBar();
  ui.refreshLand();
  if (ui.panels.inventory?.active) ui.renderInventoryPanel();
  if (ui.panels.shop?.active) ui.renderShopPanel();
  if (ui.panels.craft?.active) ui.renderCraftPanel();
  if (ui.panels.quest?.active) ui.renderQuestPanel();
  if (ui.panels.task?.active) ui.renderTaskPanel();
  if (ui.panels.signIn?.active) ui.renderDailySignInPanel();
  if (ui.panels.achievement?.active) ui.renderAchievementPanel();
  updateTaskNavBadge(ui);
  updateDailySignInEntryState(ui);
  updateAchievementEntryState(ui);
}

export function refreshTopBar(ui: any) {
  const gm = GameManager.getInstance();
  const level = ui.topBar
    .getChildByName("LevelBadge")
    ?.getChildByName("LevelText");
  const levelBadge = ui.topBar.getChildByName("LevelBadge");
  const equippedTitle = getPlayerTitle(gm.equippedTitleId);
  const sceneName = ui.activeWorld === "pasture" ? "牧场" : "农场";
  const seasonInfo = getSeasonInfo();
  const seasonLabel = ui.topBar.getChildByName("SeasonLabel");
  if (seasonLabel) {
    seasonLabel.getComponent(Label)!.string = `${SEASON_LABELS[seasonInfo.season]} · 第${seasonInfo.dayInSeason}天`;
  }
  if (level) {
    level.getComponent(Label)!.string = `Lv.${gm.playerLevel} ${sceneName}`;
    level.setPosition(0, equippedTitle ? 6 : 0);
  }
  const playerTitle = levelBadge?.getChildByName("PlayerTitleText");
  if (playerTitle) {
    playerTitle.active = !!equippedTitle;
    if (equippedTitle) playerTitle.getComponent(Label)!.string = `【${equippedTitle.fullName}】`;
  }
  const currencyArea = ui.topBar.getChildByName("CurrencyArea");
  const gold = findNode(currencyArea, "GoldDisplay");
  const diamond = findNode(currencyArea, "DiamondDisplay");
  const currencyLabels = [
    { node: gold, value: gm.gold },
    { node: diamond, value: gm.diamond },
  ]
    .filter((entry): entry is { node: Node; value: number } => !!entry.node)
    .map(({ node, value }) => {
      const label = node.getComponent(Label)!;
      label.string = CurrencySystem.getInstance().format(value);
      return { node, label };
    });
  if (currencyLabels.length > 0) {
    const sharedFontSize = Math.min(
      ...currencyLabels.map(({ node, label }) => currencyFontSize(node, label)),
    );
    currencyLabels.forEach(({ label }) => {
      label.fontSize = sharedFontSize;
      label.lineHeight = sharedFontSize + 4;
      label.horizontalAlign = Label.HorizontalAlign.CENTER;
      label.verticalAlign = Label.VerticalAlign.CENTER;
    });
  }
  const expText = ui.topBar.getChildByName("ExpBg")?.getChildByName("ExpText");
  if (expText)
    expText.getComponent(Label)!.string = `${gm.experience}/${gm.nextLevelExp}`;
  const fill = ui.topBar.getChildByName("ExpBg")?.getChildByName("ExpFill");
  if (fill) {
    const expBg = ui.topBar.getChildByName("ExpBg");
    const expW = expBg?.getComponent(UITransform)?.width || 100;
    const paddingX = 4;
    const innerW = Math.max(0, expW - paddingX * 2);
    const width = Math.max(
      0,
      Math.min(innerW, (innerW * gm.experience) / gm.nextLevelExp),
    );
    const visualWidth = width > 0 ? Math.min(innerW, Math.max(width, 18)) : 0;
    drawExpFill(fill, visualWidth);
    fill.setPosition(-expW / 2 + paddingX + visualWidth / 2, 0);
  }
}

function drawExpFill(node: Node, width: number) {
  const g = node.getComponent(Graphics) || node.addComponent(Graphics);
  g.clear();
  if (width <= 0) return;

  const height = 14;
  const radius = height / 2;
  g.fillColor = new Color(249, 213, 107, 255);
  g.roundRect(-width / 2, -height / 2, width, height, radius);
  g.fill();

  if (width > 8) {
    const warmW = width * 0.42;
    g.fillColor = new Color(246, 185, 59, 185);
    g.roundRect(width / 2 - warmW, -height / 2, warmW, height, radius);
    g.fill();
  }
}

function findNode(root: Node | null | undefined, name: string): Node | null {
  if (!root) return null;
  if (root.name === name) return root;
  for (const child of root.children) {
    const found = findNode(child, name);
    if (found) return found;
  }
  return null;
}

function currencyFontSize(node: Node, label: Label) {
  const width = node.getComponent(UITransform)?.width || 50;
  const units = Array.from(label.string).reduce((sum, char) => {
    if (/[\u4e00-\u9fff]/.test(char)) return sum + 1;
    if (char === ".") return sum + 0.32;
    if (/\d/.test(char)) return sum + 0.54;
    return sum + 0.62;
  }, 0);
  const fittedSize = Math.max(
    14,
    Math.min(18, Math.floor(width / Math.max(1, units))),
  );
  return fittedSize - 2;
}

function updateTaskNavBadge(ui: any) {
  const badge = ui.node
    .getChildByName("BottomNav")
    ?.getChildByName("Nav_task")
    ?.getChildByName("Badge");
  if (!badge) return;
  const quests = GameManager.getInstance().getTasks();
  badge.active = quests.some((q) => q.progress >= q.target && !q.claimed);
}

function updateDailySignInEntryState(ui: any) {
  const badge = ui.node
    .getChildByName("DailySignInEntry")
    ?.getChildByName("Badge");
  if (!badge) return;
  badge.active = GameManager.getInstance().isDailySignInClaimable();
}

function updateAchievementEntryState(ui: any) {
  const badge = ui.topBar
    ?.getChildByName("Avatar")
    ?.getChildByName("AchievementEntry")
    ?.getChildByName("Badge");
  if (!badge) return;
  const gm = GameManager.getInstance();
  badge.active = gm.achievements.some(
    (id) => gm.claimedAchievements.indexOf(id) < 0,
  );
}

export function updateCraftProgressViews(ui: any) {
  const body = ui.panels.craft?.getChildByName("Body");
  if (!body) return;

  const activeCrafts = CraftSystem.getInstance().getAllActiveCrafts();

  const arrowFill = body
    .getChildByName("CraftRecipeSection")
    ?.getChildByName("CraftRecipeArrow")
    ?.getChildByName("CraftArrowFillMask")
    ?.getChildByName("CraftArrowAnimatedFill");
  if (arrowFill && activeCrafts.length > 0) {
    const cycleMs = 4200;
    const fillMs = 4050;
    const elapsedInCycle =
      Math.max(0, Date.now() - activeCrafts[0].startTime) % cycleMs;
    const ratio = elapsedInCycle < fillMs ? elapsedInCycle / fillMs : 0;
    const eased = 0.5 - Math.cos(Math.PI * ratio) / 2;
    arrowFill.setScale(new Vec3(eased, 1, 1));
  }

  for (const process of activeCrafts) {
    const row = body.getChildByName(`Crafting_${process.craftId}`);
    if (!row) continue;
    const elapsedSeconds = Math.max(0, (Date.now() - process.startTime) / 1000);
    const progress = Math.max(
      0,
      Math.min(
        100,
        process.craftDuration > 0
          ? (elapsedSeconds / process.craftDuration) * 100
          : process.progress,
      ),
    );
    process.progress = progress;
    const displayProgress = Math.floor(progress);
    const barBg = row.getChildByName("CraftProgressBg");
    if (barBg && (barBg as any).craftProgressPercent !== displayProgress) {
      const barW = (barBg as any).craftProgressWidth || 124;
      drawCatalogStyleProgress(
        barBg,
        barW,
        progress / 100,
        new Color(220, 190, 153, 245),
        new Color(148, 210, 112, 245),
        "CraftProgressFill",
        "CraftProgressKnob",
        false,
      );
      (barBg as any).craftProgressPercent = displayProgress;
    }
    const text = row.getChildByName("CraftProgressText");
    if (text && text.getComponent(Label)!.string !== `${displayProgress}%`) {
      text.getComponent(Label)!.string = `${displayProgress}%`;
    }
  }
}
