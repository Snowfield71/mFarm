import { setTextButtonLabel } from "../../utils/UIWidgetFactory";
import { ACHIEVEMENTS } from "../../../config/AchievementConfig";
import { PLAYER_TITLES } from "../../../config/TitleConfig";
import {
  Color,
  Label,
  Node,
  tween,
  UITransform,
  Vec3,
} from "cc";
import { refreshMarketplaceLevel } from "../panels/MainUIShopPanel";
import { refreshCatalogHints, refreshCatalogLevel } from "../panels/MainUICatalogPanel";
import { refreshOrderPanel } from "../panels/MainUIOrderPanel";
import { ITEM_DB } from "../../../config/ItemConfig";
import { GameManager } from "../../../core/GameManager";
import { EventManager } from "../../../core/EventManager";
import { CraftSystem } from "../../../systems/CraftSystem";
import { CurrencySystem } from "../../../systems/CurrencySystem";
import type { InventorySlotSwap } from "../../../systems/InventorySystem";
import { LandSystem, type WellWaterStored } from "../../../systems/LandSystem";
import { ownsUtilityWellSlot, presentUtilityWellWater } from "../rooms/MainUIUtilityRooms";
import { setImageProgress } from "../../utils/UIDraw";
import { getPlayerTitle } from "../../../config/TitleConfig";
import { getSeasonInfo, SEASON_LABELS } from "../../../config/SeasonConfig";
import { showStyledToast } from "./MainUIDialogs";
import { animateRewardsToInventory, animateItemToInventory } from "../shared/MainUIRewardAnimation";

import { refreshPastureProductionMarker } from "../farm/MainUILandView";
import { updatePastureCollectAllButton } from "../farm/MainUILandActions";
import { queueAvatarFeedback } from "./MainUIScene";

function bindAvatarFeedback(ui: any, evt: EventManager) {
  const plant = () => queueAvatarFeedback(ui,"plant");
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
    ["buildingCollected",building], ["wellWaterStored",water],
    ["craftCompleted",craft], ["taskRewardClaimed",reward], ["achievementClaimed",reward],
    ["dailySignInChanged",signIn], ["levelUp",level],
  ] as const;
  for (const [name,fn] of subscriptions) evt.on(name,fn);
  ui.node.once(Node.EventType.NODE_DESTROYED,()=>{
    for (const [name,fn] of subscriptions) evt.off(name,fn);
  });
}

export function refreshGuide(ui: any) {
  if (!ui.farmGuide) return;
  const gm = GameManager.getInstance();
  const marker = ui.worldSwitchButton?.getChildByName("CoopReminder");
  if (marker) {
    const ready = gm.coopReminder && ui.activeWorld === "farm";
    if (ready && !marker.active) ui.toast("小葵：金币攒够啦，可以去牧场买鸡舍了！");
    marker.active = ready;
  }
  ui.farmGuide.show(gm.guideStep);
}

// Coalesce a sweep into one summary and at most three distinct flights.
// Wait until normal crop bubbles finish their synchronous cleanup.
export function bindGrowthFeedback(ui: any, evt: EventManager) {
  const drops = new Map<string, number>();
  let anchor: Vec3 | undefined;
  let waiting = false;
  let best = -1;
  let line = "";
  let premium = 0;
  let extras = 0;
  function flush() {
    const items = Array.from(drops, ([icon, count]) => ({ icon, count, iconType: "item" as const }));
    const origin = anchor;
    const message = line + (premium ? " · 溢价 +" + premium + "金" : "") +
      (extras ? (line ? " / " : "") + "建筑增产 +" + extras : "");
    drops.clear();
    anchor = undefined;
    line = "";
    best = -1;
    premium = extras = 0;
    waiting = false;
    if (!ui.node?.isValid) return;
    if (items.length) {
      if (!animateRewardsToInventory(ui, items, origin || ui.node.worldPosition.clone()))
        showStyledToast(ui, items.map(r => ui.itemName(r.icon) + " ×" + r.count).join("、"));
    } else if (message) showStyledToast(ui, message, "GrowthToast");
  }
  function queue() {
    if (!waiting) ui.scheduleOnce(flush, 0);
    waiting = true;
  }
  evt.on("farmRareDrop", ({ id, blockId }) => {
    drops.set(id, (drops.get(id) || 0) + 1);
    const tile = ui.landTiles?.find((n: Node) => n.name === "Land_" + blockId);
    if (!anchor && tile?.isValid) anchor = tile.worldPosition.clone();
    queue();
  });
  evt.on("farmQuality", data => {
    premium += data.premium;
    if (data.grade > best) {
      best = data.grade;
      line = ui.itemName(data.id) + " · " + (best ? data.label : data.rank);
    }
    queue();
  });
  evt.on("facilityBonus", data => { extras += data.count; queue(); });
}

export function syncGameDay(ui: any) {
  const day = GameManager.getInstance().marketDay();
  if (ui.displayedGameDay === day) return;
  const first = ui.displayedGameDay === undefined;
  ui.displayedGameDay = day;
  if (first) return;
  ui.refreshTopBar();
  updateDailySignInEntryState(ui);
  updateTaskNavBadge(ui);
  if (ui.panels.signIn?.active) ui.renderDailySignInPanel();
  if (ui.panels.task?.active) ui.refreshTaskCategoryContent();
}

export function bindEvents(ui: any) {
  const evt = EventManager.getInstance();
  evt.on("saveNotice", (message: string) => showStyledToast(ui, message, "SaveNotice", 3));
  bindGrowthFeedback(ui, evt);
  bindAvatarFeedback(ui,evt);
  evt.on("guideChanged", () => refreshGuide(ui));
  evt.on("pastureChapterComplete", () => {
    ui.toast("第二章完成！首枚鸡蛋已收好，满 5 枚记得再来收哦！");
  });
  evt.on("guideCompleted", () => ui.farmGuide?.finish());
  for (const event of ["cropPlanted", "cropRemoved", "craftStarted", "craftCompleted", "inventoryChanged"]) {
    evt.on(event, () => refreshGuide(ui));
  }
  evt.on("goldChanged", () => {
    ui.refreshTopBar();
    refreshCatalogHints(ui);
    if (GameManager.getInstance().coopDeferred) refreshGuide(ui);
  });
  evt.on("diamondChanged", () => ui.refreshTopBar());
  evt.on("experienceChanged", () => ui.refreshTopBar());
  // Batch unlocks from the same harvest; let inventory flights finish first.
  const medalIds = new Set<string>();
  const titleIds = new Set<string>();
  let scheduled = false;
  function notifyHonors(id?: string, level?: number, season = false) {
    if (!ui.node?.getChildByName?.("MedalEntry")) return;
    if (id) medalIds.add(id);
    for (const t of PLAYER_TITLES) {
      if ((level && t.requiredLevel === level) || (id && t.achievementId === id) || (season && t.seasonCompliant))
        titleIds.add(t.id);
    }
    if (scheduled || (!medalIds.size && !titleIds.size)) return;
    scheduled = true;
    ui.scheduleOnce(() => {
      scheduled = false;
      if (!ui.node.isValid) return;
      const gm = GameManager.getInstance();
      updateAchievementEntryState(ui);
      const medals = ACHIEVEMENTS.filter(a => medalIds.has(a.id) && gm.claimedAchievements.indexOf(a.id) < 0);
      const titles = PLAYER_TITLES.filter(t => titleIds.has(t.id) && gm.claimedTitleIds.indexOf(t.id) < 0);
      medalIds.clear();
      titleIds.clear();
      const lines: string[] = [];
      if (medals.length) lines.push("勋章「" + medals[0].title + "」" + (medals.length > 1 ? "等" : ""));
      if (titles.length) lines.push("称号「" + titles[0].fullName + "」" + (titles.length > 1 ? "等" : ""));
      if (lines.length) showStyledToast(ui, lines.map(line => line + " → 左侧领取").join("\n"), "HonorNotice", 2.6);
    }, 1.4);
  }
  evt.on("seasonTitleUnlocked", () => notifyHonors(undefined, undefined, true));
  evt.on("levelUp", (data: {newLevel:number}) => {
    notifyHonors(undefined, data.newLevel);
    ui.refreshLevel();
    if (data.newLevel !== ITEM_DB.chickenCoop.unlockLevel) return;
    // Let the HUD and chapter spotlight settle. Reward flights suppress ordinary toasts.
    ui.scheduleOnce(() => {
      if (ui.node.isValid && GameManager.getInstance().pastureUnlocked)
        showStyledToast(ui,"牧场已解锁！\n点击右侧奶牛路牌前往牧场","PastureUnlocked",2.8);
    },.35);
  });
  evt.on("playerTitleChanged", () => {
    ui.refreshTopBar();
    updateAchievementEntryState(ui);
  });
  evt.on("inventoryChanged", (change?: InventorySlotSwap) => {
    if (ui.panels.inventory?.active) ui.refreshInventoryGrid(change);
    // Reordering does not affect catalog, tasks, or available boosts.
    if (change?.kind === "swap") return;
    refreshOrderPanel(ui);
    const catalogUnlocked = GameManager.getInstance().getCatalogProgress().unlocked;
    if (
      ui.panels.quest?.active &&
      ui.catalogRenderedUnlocked !== catalogUnlocked
    ) {
      ui.renderQuestPanel();
    } else refreshCatalogHints(ui);
    updateTaskNavBadge(ui);
    ui.refreshBoostEntries();
  });
  evt.on("craftStarted", () => {
    if (ui.panels.craft?.active) ui.refreshCraftPanelDynamicSections();
  });
  evt.on("craftCompleted", (data: any) => {
    const craftBody = ui.panels.craft?.getChildByName("Body");
    const progressSection = craftBody?.children.find((child: Node) =>
      child.name === `Crafting_${data.craftId}`,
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
  evt.on("achievementUnlocked", (id: string) => {
    notifyHonors(id);
    if (ui.panels.achievement?.active) ui.refreshAchievementCategoryContent();
    updateAchievementEntryState(ui);
  });
  for (const name of ["achievementClaimed", "titleClaimed", "medalChanged"])
    evt.on(name, () => updateAchievementEntryState(ui));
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
    refreshGuide(ui);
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

// XP, tasks and achievements have their own events. A level change is not a
// world reload: land tiles, open dialogs and unrelated panels stay mounted.
export function refreshLevel(ui: any) {
  ui.refreshTopBar();
  if (ui.panels.shop?.active) refreshMarketplaceLevel(ui);
  if (ui.panels.quest?.active) refreshCatalogLevel(ui);
  if (ui.panels.achievement?.active) ui.refreshAchievementCategoryContent();
  if (ui.panels.craft?.active) ui.renderCraftPanel();
}

export function refreshAll(ui: any) {
  ui.refreshTopBar();
  ui.refreshLand();
  if (ui.panels.inventory?.active) ui.renderInventoryPanel();
  if (ui.panels.shop?.active) ui.renderShopPanel();
  if (ui.panels.craft?.active) ui.renderCraftPanel();
  refreshOrderPanel(ui);
  if (ui.panels.quest?.active) ui.renderQuestPanel();
  if (ui.panels.task?.active) ui.renderTaskPanel();
  if (ui.panels.signIn?.active) ui.renderDailySignInPanel();
  if (ui.panels.achievement?.active) ui.renderAchievementPanel();
  updateTaskNavBadge(ui);
  updateDailySignInEntryState(ui);
  updateAchievementEntryState(ui);
}

export function refreshTopBar(ui: any) {
  refreshGuide(ui);
  const lock = ui.worldSwitchButton?.getChildByName("PastureLock");
  if (lock) {
    lock.active = ui.activeWorld !== "pasture" && !GameManager.getInstance().pastureUnlocked;
    ui.worldSwitchButton.getChildByName("Arrow")?.setPosition(0, lock.active ? 4 : 0);
  }
  const gm = GameManager.getInstance();
  updateIdentityRows(ui, gm);
  const seasonInfo = getSeasonInfo();
  const seasonLabel = ui.topBar.getChildByName("SeasonLabel");
  if (seasonLabel) {
    seasonLabel.getComponent(Label)!.string = `${SEASON_LABELS[seasonInfo.season]} 第${seasonInfo.dayInSeason}天`;
  }
  const currencyArea = ui.topBar.getChildByName("CurrencyArea");
  const gold = findNode(currencyArea, "GoldDisplay");
  const diamond = findNode(currencyArea, "DiamondDisplay");
  // Only update the changed value. The label owns its fixed layout and
  // may shrink independently for unusually long compact numbers.
  const money = CurrencySystem.getInstance();
  for (const [node, value] of [[gold,gm.gold],[diamond,gm.diamond]] as const) {
    const label = node?.getComponent(Label);
    if (!label) continue;
    const text = money.format(value);
    if (label.string !== text) label.string = text;
  }
  const expText = ui.topBar.getChildByName("ExpBg")?.getChildByName("ExpText");
  if (expText)
    expText.getComponent(Label)!.string = `${gm.experience}/${gm.nextLevelExp}`;
  const expBg = ui.topBar.getChildByName("ExpBg");
  if (expBg) {
    const width = expBg.getComponent(UITransform)!.width;
    setImageProgress(expBg, width, 21, gm.experience / gm.nextLevelExp, "gold", "ExpFill");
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

function updateIdentityRows(ui: any, gm: GameManager) {
  const plate = ui.topBar.getChildByName("LevelBadge");
  const level = plate?.getChildByName("LevelText")?.getComponent(Label);
  const title = plate?.getChildByName("PlayerTitleText")?.getComponent(Label);
  if (level) level.string = `Lv.${gm.playerLevel}`;
  if (title) {
    const text = getPlayerTitle(gm.equippedTitleId)?.fullName ||
      (ui.activeWorld === "workshop" ? "工坊" : ui.activeWorld === "pasture" ? "牧场" : "农场");
    if (title.string !== text) {
      title.string = text;
      // Fit five-character titles into the same 50px lane without reducing height.
      title.node.setScale(Math.min(1, 50 / (title.fontSize * text.length)), 1, 1);
    }
  }
}

function updateAchievementEntryState(ui: any) {
  const badge = ui.topBar
    ?.getChildByName("Avatar")
    ?.getChildByName("AchievementEntry")
    ?.getChildByName("Badge");
  const gm = GameManager.getInstance();
  const socket = ui.topBar?.getChildByName("LevelBadge")?.getChildByName("MedalSocket");
  const medal = socket?.getChildByName("MedalArt");
  if (medal) {
    const art = ACHIEVEMENTS.find(a => a.id === gm.equippedMedalId)?.icon || "emptyMedal";
    if ((medal as any).__uiIconRequest !== art) ui.applyUiIcon(art, medal);
  }
  const titles = ui.node?.getChildByName?.("TitleEntry")?.getChildByName("Badge");
  if (titles) titles.active = PLAYER_TITLES.some(t => gm.isPlayerTitleUnlocked(t) && gm.claimedTitleIds.indexOf(t.id) < 0);
  const medals = ui.node?.getChildByName?.("MedalEntry")?.getChildByName("Badge");
  if (badge) badge.active = false;
  if (medals) medals.active = gm.achievements.some(
    (id) => gm.claimedAchievements.indexOf(id) < 0,
  );
}

export function updateCraftProgressViews(ui: any) {
  const body = ui.panels.craft?.getChildByName("Body");
  if (!body) return;

  if (ui.workshopPage === "room") {
    body.emit("workshop-tick");
    return;
  }
  const activeCrafts = CraftSystem.getInstance().jobs(ui.workshopIndex || 0);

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
      const barW = (barBg as any).craftProgressWidth;
      setImageProgress(barBg, barW, 12, progress / 100, "gold", "CraftProgressFill");
      (barBg as any).craftProgressPercent = displayProgress;
      if (displayProgress === 100) {
        const visual = row.getChildByName("CraftFinishButton")?.getChildByName("CraftFinishVisual");
        if (visual) setTextButtonLabel(visual, "领取");
      }
    }
    const text = row.getChildByName("CraftProgressText");
    if (text && text.getComponent(Label)!.string !== `${displayProgress}%`) {
      text.getComponent(Label)!.string = `${displayProgress}%`;
    }
  }
}
