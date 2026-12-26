/** Extracted from MainUILand.ts; preserves the original gameplay behavior. */
import {
  Button,
  Color,
  Graphics,
  Label,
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
import { setImageProgress, fillRect, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import {
  ENFORCE_FARM_SEASON_RESTRICTION,
  getSeasonInfo,
  isSeasonAllowed,
} from "../../../config/SeasonConfig";
import { animateItemToInventory } from "../shared/MainUIRewardAnimation";
import { barnPartnerName, mountBarnRoom, playBarnFeedFlight, refreshBarnRoom } from "./MainUIBarnRoom";
import { getChickenMemberPreview, mountChickenRoom, playChickenMemberArrival, refreshChickenRoom } from "./MainUIChickenRoom";
import { createFlowerOptionScroller, createSceneInteractionBadge, productionRatio, updateSceneInteractionBadge } from "./MainUIRoomControls";
import { FARM_BUILDING_CHICKEN_ROW_Y, FARM_BUILDING_CONTENT_HEIGHT, FARM_BUILDING_CONTENT_WIDTH, FARM_BUILDING_CONTENT_Y, FARM_BUILDING_DIALOG_CLOSE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE, FARM_BUILDING_DIALOG_HEIGHT, FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y, FARM_BUILDING_OPTION_ROW_Y, LIVESTOCK_FEEDS, LIVESTOCK_SCENES, SHOW_LEGACY_INTERIOR_CONTENT, attachSceneCloseArt, createFarmBuildingRoomTitle, isLivestockBuilding } from "../farm/MainUILandShared";



export function closeLivestockDialog(ui: any) {
  const dialog = ui.dialogRoot.getChildByName("LivestockDialog");
  if (!dialog || (dialog as any).__closing) return;
  (dialog as any).__closing = true;
  const dialogOpacity =
    dialog.getComponent(UIOpacity) || dialog.addComponent(UIOpacity);
  const mask = ui.dialogRoot.getChildByName("LivestockMask");
  const maskOpacity =
    mask?.getComponent(UIOpacity) || mask?.addComponent(UIOpacity);
  if (maskOpacity) {
    tween(maskOpacity).to(0.14, { opacity: 0 }, { easing: "quadIn" }).start();
  }
  tween(dialog)
    .to(0.14, { scale: new Vec3(0.88, 0.88, 1) }, { easing: "quadIn" })
    .start();
  tween(dialogOpacity)
    .to(0.14, { opacity: 0 }, { easing: "quadIn" })
    .call(() => {
      ui.dialogRoot.removeAllChildren();
      ui.dialogRoot.active = false;
      ui.activeLivestockBuildingSlotId = -1;
    })
    .start();
}


export function openLivestockDialog(ui: any, buildingSlotId: number) {
  const slot = LandSystem.getInstance().getBuildingSlot(buildingSlotId);
  if (!slot || !isLivestockBuilding(slot.buildingId)) return;
  const scene = LIVESTOCK_SCENES[slot.buildingId];
  ui.dialogRoot.removeAllChildren();
  ui.dialogRoot.active = true;
  ui.dialogRoot.setSiblingIndex(ui.node.children.length - 1);
  ui.activeLivestockBuildingSlotId = buildingSlotId;

  const vs = view.getVisibleSize();
  const mask = new Node("LivestockMask");
  mask.addComponent(UITransform).setContentSize(Design.WIDTH, vs.height);
  fillRect(mask, Design.WIDTH, vs.height, new Color(42, 35, 25, 145));
  const maskOpacity = mask.addComponent(UIOpacity);
  maskOpacity.opacity = 0;
  mask
    .addComponent(Button)
    .node.on(Node.EventType.TOUCH_END, () => closeLivestockDialog(ui));
  ui.dialogRoot.addChild(mask);
  tween(maskOpacity).to(0.16, { opacity: 255 }, { easing: "quadOut" }).start();

  const dialog = new Node("LivestockDialog");
  dialog.addComponent(UITransform).setContentSize(FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  // Keep the livestock scenes on the exact same modal Y axis as greenhouse.
  dialog.setPosition(FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y);
  const dialogOpacity = dialog.addComponent(UIOpacity);
  dialogOpacity.opacity = 0;
  dialog
    .addComponent(Button)
    .node.on(Node.EventType.TOUCH_END, (event: any) =>
      event?.stopPropagation?.(),
    );
  (dialog as any).__livestockBuildingId = slot.buildingId;
  ui.dialogRoot.addChild(dialog);

  if (slot.buildingId !== "chickenCoop") {
    const background = new Node("LivestockDialogBackground");
    background.addComponent(UITransform).setContentSize(FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
    ui.applyUiIcon(scene.background, background);
    dialog.addChild(background);
  }

  const titleRoot = createFarmBuildingRoomTitle(ui, "LivestockTitle", scene.title);
  dialog.addChild(titleRoot);

  const close = new Node("LivestockClose");
  close
    .addComponent(UITransform)
    .setContentSize(
      FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE,
      FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE,
    );
  close.setPosition(FARM_BUILDING_DIALOG_CLOSE.x, FARM_BUILDING_DIALOG_CLOSE.y);
  // The floral artwork stays clean; all livestock close symbols are rendered
  // by code in the same position and style as the greenhouse close symbol.
  attachSceneCloseArt(close);
  close.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    closeLivestockDialog(ui);
  });
  dialog.addChild(close);

  if (slot.buildingId === "barn") {
    mountBarnRoom(ui, dialog, buildingSlotId, (cowId, cowName) =>
      openChickenFeedDialog(ui, dialog, buildingSlotId, cowId, cowName),
    );
  } else if (slot.buildingId === "chickenCoop") {
    mountChickenRoom(ui, dialog, buildingSlotId, {
      collectAll: (source) => collectChickenRoomEggs(ui, dialog, buildingSlotId, source),
      collect: (id, source) => collectLivestockProduct(ui, buildingSlotId, id, source),
    });
    // Older saves may still have a pending first arrival. Never unlock
    // or reset the production clock when the room is closed mid-animation.
    const gm = GameManager.getInstance();
    if (gm.guideStep?.chapter === "egg")
      playChickenMemberArrival(dialog,0,()=>gm.beginGuideArrival(buildingSlotId));
  } else if (SHOW_LEGACY_INTERIOR_CONTENT) {
    const content = new Node("LivestockDialogContent");
    content.addComponent(UITransform).setContentSize(FARM_BUILDING_CONTENT_WIDTH, FARM_BUILDING_CONTENT_HEIGHT);
    content.setPosition(0, FARM_BUILDING_CONTENT_Y);
    dialog.addChild(content);
    renderLivestockDialogContent(ui, content);
  }
  // Keep title and close glyph above the dynamic content; this also makes the
  // shared greenhouse/livestock title baseline visually deterministic.
  titleRoot.setSiblingIndex(dialog.children.length - 1);
  if (slot.buildingId === "barn" || slot.buildingId === "chickenCoop")
    mountContracts(ui,dialog,buildingSlotId,slot.buildingId === "chickenCoop");
  close.setSiblingIndex(dialog.children.length - 1);

  dialog.setScale(new Vec3(0.88, 0.88, 1));
  tween(dialog).to(0.18, { scale: Vec3.ONE }, { easing: "backOut" }).start();
  tween(dialogOpacity)
    .to(0.14, { opacity: 255 }, { easing: "quadOut" })
    .start();
}


export function renderLivestockDialogContent(ui: any, content: Node) {
  [...content.children].forEach((child) => child.destroy());
  const buildingSlotId = ui.activeLivestockBuildingSlotId;
  const land = LandSystem.getInstance();
  const slot = land.getBuildingSlot(buildingSlotId);
  if (!slot || !isLivestockBuilding(slot.buildingId)) {
    closeLivestockDialog(ui);
    return;
  }
  const scene = LIVESTOCK_SCENES[slot.buildingId];
  const livestockSlots = land.getLivestockSlots(buildingSlotId);
  const selectedId = Math.max(
    0,
    Math.min(
      livestockSlots.length - 1,
      Number((content as any).__selectedLivestockSlotId || 0),
    ),
  );
  (content as any).__selectedLivestockSlotId = selectedId;
  (content as any).__livestockSignature = livestockSlots
    .map((productionSlot) => {
      if (slot.buildingId === "chickenCoop") {
        return `${Number(productionSlot.unlocked)}`;
      }
      const production = land.getLivestockSlotProduction(
        buildingSlotId,
        productionSlot.id,
      );
      return `${Number(productionSlot.unlocked)}${Number(
        !!production?.ready,
      )}:${Number(production?.producedCount || 0)}`;
    })
    .join("");
  (content as any).__livestockBuildingId = slot.buildingId;

  scene.hotspots.forEach((area, index) => {
    const productionSlot = livestockSlots[index];
    if (!productionSlot) return;
    const production = land.getLivestockSlotProduction(
      buildingSlotId,
      productionSlot.id,
    );
    if (productionSlot.unlocked && slot.buildingId !== "barn") {
      const sceneArt = new Node(`LivestockSceneArt_${productionSlot.id}`);
      const eggCount = Math.max(
        0,
        Math.min(5, Number(production?.producedCount || 0)),
      );
      sceneArt.addComponent(UITransform).setContentSize(92, 92);
      sceneArt.setPosition(area.x, area.y + 7);
      (sceneArt as any).__chickenEggCount = eggCount;
      ui.applyUiIcon(`chickenSceneNest${eggCount}`, sceneArt);
      content.addChild(sceneArt);
    }
    const hotspot = new Node(`LivestockAnimalHotspot_${index}`);
    hotspot.addComponent(UITransform).setContentSize(area.width, area.height);
    hotspot.setPosition(area.x, area.y);
    hotspot
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        if (!productionSlot.unlocked) {
          requestLivestockSlotUnlock(ui, buildingSlotId, productionSlot.id);
          return;
        }
        const current = land.getLivestockSlotProduction(
          buildingSlotId,
          productionSlot.id,
        );
        (content as any).__selectedLivestockSlotId = productionSlot.id;
        // A barn cow click only changes selection. Milking is an explicit
        // operation in the bottom panel, matching the reference interaction.
        if (current?.ready && slot.buildingId !== "barn") {
          collectLivestockProduct(
            ui,
            buildingSlotId,
            productionSlot.id,
            hotspot,
          );
          return;
        }
        if (slot.buildingId === "chickenCoop") {
          (content as any).__chickenFeedExpanded = true;
        }
        renderLivestockDialogContent(ui, content);
      });
    content.addChild(hotspot);
    if (slot.buildingId !== "barn") createSceneInteractionBadge(ui, content, {
      name: `LivestockSceneControl_${productionSlot.id}`,
      x: area.x,
      y: area.y - area.height / 2 + 8,
      width: slot.buildingId === "barn" ? 78 : 68,
      label: !productionSlot.unlocked
        ? "待雇佣"
        : production?.ready
          ? slot.buildingId === "barn"
            ? "收取牛奶"
            : "收取鸡蛋"
          : `${Math.round(productionRatio(production) * 100)}%`,
      ratio: productionRatio(production),
      ready: !!production?.ready,
      locked: !productionSlot.unlocked,
      onClick: () =>
        hotspot.emit(Node.EventType.TOUCH_END, { stopPropagation() {} }),
    });
  });

  const viewport = new Node("LivestockSlotViewport");
  const isBarn = false;
  const viewportWidth = 286;
  const viewportHeight = 88;
  viewport
    .addComponent(UITransform)
    .setContentSize(viewportWidth, viewportHeight);
  // Match the requested coop composition while preserving the existing card size.
  viewport.setPosition(0, FARM_BUILDING_CHICKEN_ROW_Y);
  viewport.addComponent(Mask);
  const scrollView = viewport.addComponent(ScrollView);
  scrollView.horizontal = true;
  scrollView.vertical = false;
  scrollView.inertia = true;
  (scrollView as any).elastic = false;
  (scrollView as any).cancelInnerEvents = true;
  content.addChild(viewport);

  const slotContent = new Node("LivestockSlotContent");
  const cellWidth = isBarn ? 82 : 88;
  const cellHeight = isBarn ? 76 : 82;
  const cellVisualWidth = isBarn ? 69 : 78;
  const cellVisualHeight = isBarn ? 74 : 78;
  const slotContentWidth = Math.max(
    viewportWidth,
    livestockSlots.length * cellWidth,
  );
  const totalSlotWidth = livestockSlots.length * cellWidth;
  slotContent
    .addComponent(UITransform)
    .setContentSize(slotContentWidth, viewportHeight);
  viewport.addChild(slotContent);
  scrollView.content = slotContent;

  livestockSlots.forEach((productionSlot, index) => {
    const production = land.getLivestockSlotProduction(
      buildingSlotId,
      productionSlot.id,
    );
    const cell = new Node(`LivestockProductionSlot_${productionSlot.id}`);
    cell.addComponent(UITransform).setContentSize(isBarn ? 71 : 82, cellHeight);
    cell.setPosition(
      -totalSlotWidth / 2 + cellWidth / 2 + index * cellWidth,
      0,
    );
    const cardBackground = new Node("CardBackground");
    cardBackground
      .addComponent(UITransform)
      .setContentSize(cellVisualWidth, cellVisualHeight);
    ui.applyUiIcon(
      !productionSlot.unlocked
        ? "interactionCardLockedBg"
        : productionSlot.id === selectedId
          ? "interactionCardSelectedBg"
          : "interactionCardBg",
      cardBackground,
    );
    cell.addChild(cardBackground);

    if (productionSlot.unlocked) {
      const slotArt = new Node("SlotArt");
      const slotArtSize = 68;
      slotArt
        .addComponent(UITransform)
        .setContentSize(slotArtSize, slotArtSize);
      slotArt.setPosition(0, 5);
      const eggCount = Math.max(
        0,
        Math.min(5, Number(production?.producedCount || 0)),
      );
      (slotArt as any).__chickenEggCount = eggCount;
      ui.applyUiIcon(`chickenNestSlot${eggCount}`, slotArt);
      cell.addChild(slotArt);
      const slotCaption = ui.makeLabel(
        eggCount > 0 ? `${eggCount}/5 可收获` : "生产中",
        9,
        eggCount > 0 ? new Color(184, 86, 28) : new Color(104, 76, 49),
        true,
        0,
        -24,
        70,
        13,
      );
      slotCaption.name = `LivestockSlotCaption_${productionSlot.id}`;
      cell.addChild(slotCaption);
      const progress = new Node(`ChickenEggProgress_${productionSlot.id}`);
      progress.addComponent(UITransform).setContentSize(52, 6);
      progress.setPosition(0, -35);
      drawChickenEggProgress(progress, production);
      cell.addChild(progress);
    } else {
      const preview = new Node("IncomingHenPreview");
      preview.addComponent(UITransform).setContentSize(27, 32);
      preview.setPosition(0, 4);
      ui.applyUiIcon(getChickenMemberPreview(productionSlot.id)?.art ?? "chickenEmptyStrawNest", preview);
      cell.addChild(preview);
      const lockArt = new Node("LockedSlotLock");
      lockArt.addComponent(UITransform).setContentSize(14, 14);
      lockArt.setPosition(29, 29);
      ui.applyUiIcon("chickenSlotLock", lockArt);
      cell.addChild(lockArt);
      cell.addChild(
        ui.makeLabel(
          "雇佣小鸡",
          10,
          new Color(98, 67, 43),
          true,
          -4,
          28,
          58,
          16,
        ),
      );
      cell.addChild(
        ui.makeLabel(
          `${land.getLivestockSlotUnlockCost(productionSlot.id)} 金`,
          9,
          new Color(113, 72, 35),
          true,
          0,
          -17,
          64,
          15,
        ),
      );
      cell.addChild(
        ui.makeLabel(
          "小鸡待雇佣",
          9,
          new Color(113, 72, 35),
          true,
          0,
          -32,
          68,
          14,
        ),
      );
    }
    cell
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        if (!productionSlot.unlocked) {
          requestLivestockSlotUnlock(ui, buildingSlotId, productionSlot.id);
          return;
        }
        (content as any).__selectedLivestockSlotId = productionSlot.id;
        if (production?.ready) {
          collectLivestockProduct(ui, buildingSlotId, productionSlot.id, cell);
          return;
        }
        (content as any).__chickenFeedExpanded = true;
        updateChickenSlotSelection(ui, content, productionSlot.id);
        renderChickenFeedPanel(ui, content, buildingSlotId);
      });
    slotContent.addChild(cell);
  });

  renderChickenFeedPanel(ui, content, buildingSlotId);
}


export function renderChickenFeedPanel(
  ui: any,
  content: Node,
  buildingSlotId: number,
) {
  [
    "ChickenFeedPromptPanel",
    "ChickenFeedPrompt",
    "ChickenFeedPanelBackground",
    "ChickenFeedViewport",
  ].forEach((name) => content.getChildByName(name)?.destroy());

  if (!(content as any).__chickenFeedExpanded) {
    const panel = new Node("ChickenFeedPromptPanel");
    panel.addComponent(UITransform).setContentSize(196, 34);
    panel.setPosition(0, FARM_BUILDING_OPTION_ROW_Y);
    ui.applyUiIcon("feedCardBg", panel);
    content.addChild(panel);
    const prompt = ui.makeLabel(
      "点击鸡窝展开喂养",
      11,
      new Color(122, 76, 41),
      true,
      0,
      FARM_BUILDING_OPTION_ROW_Y,
      240,
      24,
    );
    prompt.name = "ChickenFeedPrompt";
    content.addChild(prompt);
    return;
  }

  const inventory = InventorySystem.getInstance();
  const availableFeeds = LIVESTOCK_FEEDS.filter(
    (feed) => inventory.getItemCount(feed.itemId) > 0,
  );
  const feedScroller = createFlowerOptionScroller(ui, content, {
    panelName: "ChickenFeedPanelBackground",
    viewportName: "ChickenFeedViewport",
    contentName: "ChickenFeedContent",
    cellPrefix: "ChickenFeed",
    iconPrefix: "ChickenFeedIcon",
    panelY: FARM_BUILDING_OPTION_ROW_Y,
    items: availableFeeds.map((feed) => ({
      id: feed.itemId,
      iconKey: "",
      label: `${ui.itemName(feed.itemId)} ×${inventory.getItemCount(feed.itemId)}`,
      subLabel: `-${feed.seconds}秒`,
    })),
    selectedId: "",
    onSelect: (feedItemId) => {
      const livestockSlotId = Number(
        (content as any).__selectedLivestockSlotId || 0,
      );
      feedLivestockProduction(
        ui,
        buildingSlotId,
        livestockSlotId,
        feedItemId,
      );
    },
    scrollStateKey: "__chickenFeedScrollX",
    labelName: "ChickenFeedCount",
    createIcon: (itemId, size) => ui.createItemIcon(itemId, size),
  });
  if (availableFeeds.length === 0) {
    feedScroller.viewport.addChild(
      ui.makeLabel(
        "背包暂无可用饲料",
        11,
        new Color(137, 91, 55),
        true,
        0,
        0,
        220,
        24,
      ),
    );
  }
}


export function updateChickenSlotSelection(
  ui: any,
  content: Node,
  livestockSlotId: number,
) {
  (content as any).__selectedLivestockSlotId = livestockSlotId;
  const slotContent = content
    .getChildByName("LivestockSlotViewport")
    ?.getChildByName("LivestockSlotContent");
  slotContent?.children.forEach((cell) => {
    const id = Number(cell.name.replace("LivestockProductionSlot_", ""));
    if (!Number.isFinite(id)) return;
    const selected = id === livestockSlotId;
    const background = cell.getChildByName("CardBackground");
    if (background) {
      ui.applyUiIcon(
        selected ? "interactionCardSelectedBg" : "interactionCardBg",
        background,
      );
    }
  });
}


export function drawChickenEggProgress(progress: Node, production: any) {
  const eggCount = Math.max(
    0,
    Math.min(5, Number(production?.producedCount || 0)),
  );
  const interval = Math.max(1, Number(production?.duration || 1) / 5);
  const ratio =
    eggCount >= 5
      ? 1
      : Math.max(
          0,
          Math.min(1, 1 - Number(production?.remaining || interval) / interval),
        );
  setImageProgress(progress, 52, 6, ratio);
}


export function openChickenFeedDialog(
  ui: any,
  content: Node,
  buildingSlotId: number,
  livestockSlotId: number,
  animalName = "小鸡",
) {
  if (ui.dialogRoot.getChildByName("DialogOverlay")) return;
  const barnDialog: Node | null = ui.dialogRoot.getChildByName("LivestockDialog");
  let confirming = false;
  let foodOrigin: Vec3 | undefined;
  const feedIcons = new Map<string, Node>();
  const inventory = InventorySystem.getInstance();
  const availableFeeds = LIVESTOCK_FEEDS.filter(
    (feed) => inventory.getItemCount(feed.itemId) > 0,
  );
  let selectedFeedId = availableFeeds[0]?.itemId || "";
  const feedDialogTitle = `选择${animalName}饲料`;
  ui.showDialog(
    feedDialogTitle,
    availableFeeds.length > 0 ? "选择一种背包内现有农作物" : "背包暂无可用饲料",
    [
      {
        text: "稍后",
        skin: "neutral",
        buttonY: -80,
        cb: () => {},
      },
      {
        text: "喂养",
        skin: "confirm",
        buttonY: -80,
        cb: () => {
          if (confirming) return;
          confirming = true;
          if (!selectedFeedId) {
            ui.toast("背包暂无可用饲料");
            return;
          }
          if (barnDialog && (ui.dialogRoot.getChildByName("LivestockDialog") !== barnDialog ||
            !barnDialog.isValid || (barnDialog as any).__closing ||
            ui.activeLivestockBuildingSlotId !== buildingSlotId)) return;
          (content as any).__selectedLivestockSlotId = livestockSlotId;
          const seconds = feedLivestockProduction(ui, buildingSlotId, livestockSlotId, selectedFeedId);
          if (seconds > 0 && barnDialog) {
            playBarnFeedFlight(barnDialog, buildingSlotId, livestockSlotId, selectedFeedId, foodOrigin);
          }
        },
      },
    ],
    true,
    true,
    true,
  );

  const popup = ui.dialogRoot.getChildByName("DialogOverlay");
  if (!popup) return;
  popup.getComponent(UITransform)?.setContentSize(286, 232);
  popup
    .getChildByName("DialogBackground")
    ?.getComponent(UITransform)
    ?.setContentSize(286, 232);
  popup.children
    .find((child) => child.getComponent(Label)?.string === feedDialogTitle)
    ?.setPosition(0, 86);
  popup.getChildByName("DialogMessage")?.setPosition(0, 54);
  const viewport = new Node("ChickenFeedViewport");
  viewport.addComponent(UITransform).setContentSize(248, 82);
  viewport.setPosition(0, -5);
  viewport.addComponent(Mask);
  popup.addChild(viewport);
  const confirm = popup.getChildByName("Button_1");
  confirm?.on(Node.EventType.TOUCH_END, () => {
    const icon = feedIcons.get(selectedFeedId);
    const transform = viewport.getComponent(UITransform)!;
    if (icon?.isValid) {
      const world = icon.worldPosition.clone();
      const point = transform.convertToNodeSpaceAR(world);
      if (Math.abs(point.x) <= transform.width / 2 && Math.abs(point.y) <= transform.height / 2) {
        foodOrigin = world;
        return;
      }
    }
    foodOrigin = confirm.worldPosition.clone();
  });

  const cellWidth = 52;
  const contentWidth = Math.max(248, availableFeeds.length * cellWidth);
  const feedContent = new Node("ChickenFeedContent");
  feedContent.addComponent(UITransform).setContentSize(contentWidth, 82);
  viewport.addChild(feedContent);

  if (availableFeeds.length === 0) return;

  const selectedBorder = new Node("SelectedFeedBorder");
  selectedBorder.addComponent(UITransform).setContentSize(48, 76);
  strokeRoundRect(
    selectedBorder,
    48,
    76,
    10,
    new Color(205, 126, 42, 255),
    2.4,
  );
  const updateSelection = (index: number) => {
    selectedFeedId = availableFeeds[index].itemId;
    selectedBorder.setPosition(
      -contentWidth / 2 + cellWidth / 2 + index * cellWidth,
      0,
    );
  };

  availableFeeds.forEach((feed, index) => {
    const cell = new Node(`ChickenFeed_${feed.itemId}`);
    cell.addComponent(UITransform).setContentSize(48, 76);
    cell.setPosition(-contentWidth / 2 + cellWidth / 2 + index * cellWidth, 0);
    fillRoundRect(cell, 46, 74, 10, new Color(250, 241, 210, 245));
    strokeRoundRect(cell, 46, 74, 10, new Color(177, 129, 75, 210), 1.2);
    const icon: Node = ui.createItemIcon(feed.itemId, 35);
    feedIcons.set(feed.itemId, icon);
    icon.setPosition(0, 8);
    cell.addChild(icon);
    cell.addChild(
      ui.makeLabel(
        `−${feed.seconds}秒`,
        8,
        new Color(82, 49, 29),
        true,
        0,
        -25,
        42,
        12,
      ),
    );
    cell.addChild(
      ui.makeLabel(
        `x${inventory.getItemCount(feed.itemId)}`,
        8,
        new Color(126, 75, 38),
        true,
        15,
        23,
        26,
        12,
      ),
    );
    cell
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        updateSelection(index);
      });
    feedContent.addChild(cell);
  });
  feedContent.addChild(selectedBorder);
  updateSelection(0);

  if (contentWidth > 248) {
    const feedScroll = viewport.addComponent(ScrollView);
    feedScroll.horizontal = true;
    feedScroll.vertical = false;
    feedScroll.inertia = true;
    (feedScroll as any).elastic = false;
    feedScroll.content = feedContent;
  }
}


export function requestLivestockSlotUnlock(
  ui: any,
  buildingSlotId: number,
  livestockSlotId: number,
) {
  const land = LandSystem.getInstance();
  const cost = land.getLivestockSlotUnlockCost(livestockSlotId);
  const chicken = land.getBuildingSlot(buildingSlotId)?.buildingId === "chickenCoop";
  if (ui.dialogRoot.getChildByName("DialogOverlay")) return;
  const number = livestockSlotId + 1;
  if (chicken) {
    ui.dialogRoot.getChildByName("LivestockDialog")?.__partnerMenu?.(livestockSlotId);
    return;
  }
  const orderTip = "请按顺序解锁槽位";
  const commit = () => {
    const next = land.getLivestockSlots(buildingSlotId).find(slot => !slot.unlocked);
    if (next?.id !== livestockSlotId) {
      ui.toast(orderTip);
      return;
    }
    const gm = GameManager.getInstance();
    let shortage = false;
    const register = (delayMs: number) => {
      if (!gm.spendGold(cost)) {
        shortage = true;
        return false;
      }
      if (land.unlockLivestockSlot(buildingSlotId, livestockSlotId, delayMs)) return true;
      gm.addGold(cost);
      return false;
    };
    const dialog = ui.dialogRoot.getChildByName("LivestockDialog");
    const joined = register(0);
    if (!joined) {
      ui.toast(shortage ? "金币不足" : orderTip);
      return;
    }
    ui.refreshTopBar();
    ui.toast("栏位已永久解锁");
    ui.scheduleOnce(()=>{
      if (dialog?.isValid && ui.dialogRoot.getChildByName("LivestockDialog")===dialog)
        (dialog as any).__partnerMenu?.(livestockSlotId);
    },0);
  };
  ui.showDialog("扩建生产槽", "消耗 " + cost + " 金币解锁第 " + number + " 个生产槽", [
    { text: "稍后", skin: "neutral", cb: () => {} },
    { text: "解锁", skin: "confirm", cb: commit },
  ], true, true);
}

function mountContracts(ui:any, dialog:Node, slotId:number, chicken:boolean) {
  const land = LandSystem.getInstance(), gm = GameManager.getInstance();
  const slots = chicken ? 3 : 2;
  const current = () => dialog.isValid && !(dialog as any).__closing &&
    ui.dialogRoot.getChildByName("LivestockDialog") === dialog && ui.activeLivestockBuildingSlotId === slotId;
  const nameOf=(id:number)=>chicken ? getChickenMemberPreview(id)?.name || "小鸡" : barnPartnerName(id);
  function move() {
    if (gm.guideStep?.slotId === slotId || (dialog as any).__collecting) { ui.toast("请先完成当前操作"); return; }
    const tile = land.getBuildingSlots().find(b=>b.state==="empty" && land.isPastureSlotUnlocked(b.id));
    if (!tile) {ui.toast("暂无可用石板");return;}
    ui.showDialog("整栋移位","移到第 "+(tile.id+1)+" 块石板？合约、栏位和进度一同保留。",[
      {text:"取消",skin:"neutral",cb:()=>{}},
      {text:"移位",skin:"confirm",cb:()=>{
        if (current() && land.moveAnimalBuilding(slotId,tile.id)) closeLivestockDialog(ui);
      }},
    ],true,true);
  }
  function showChoices(title:string, body:string, choices:{text:string;cb:()=>void}[], paid=false) {
    const options=choices.map((choice,i)=>({
      ...choice,skin:paid || i===0 ? "confirm" : "neutral",imageWidth:146,imageHeight:48,
      buttonY:10-i*56,
    }));
    ui.showDialog(title,body,options,true,true);
    const popup:Node=ui.dialogRoot.getChildByName("DialogOverlay");
    if (!popup) return;
    popup.getComponent(UITransform)?.setContentSize(274,296);
    popup.getChildByName("DialogBackground")?.getComponent(UITransform)?.setContentSize(274,296);
    popup.children.find(n=>n.getComponent(Label)?.string===title)?.setPosition(0,114);
    const msg=popup.getChildByName("DialogMessage");
    msg?.setPosition(0,69);
    msg?.getComponent(UITransform)?.setContentSize(226,46);
    options.forEach(({buttonY},i)=>{
      popup.getChildByName("ButtonArt_"+i)?.setPosition(0,buttonY);
      popup.getChildByName("Button_"+i)?.setPosition(0,buttonY);
    });
  }
  // Actor and portrait hits belong to the room. No extra floating controls.
  (dialog as any).__partnerMenu=(id:number)=>{
    if (!current() || ui.dialogRoot.getChildByName("DialogOverlay")) return;
    const m=land.getLivestockSlots(slotId)[id];
    if (!m?.hiredUntil) { choose(id); return; }
    const minutes=Math.ceil((m.hiredUntil-Date.now())/60000);
    const status=minutes>0 ? "剩余 "+Math.floor(minutes/60)+" 小时 "+minutes%60+" 分钟" : "合约已到期，续约后继续生产";
    const later=(cb:()=>void)=>()=>ui.scheduleOnce(()=>{if(current()) cb();},0);
    showChoices(nameOf(id)+"的合约",status+"。提前续约会保留剩余时间。",[
      {text:"续约",cb:later(()=>choose(id))},
      {text:"全部续约",cb:later(()=>choose(-1))},
      {text:"整栋移位",cb:later(move)},
    ]);
  };
  function choose(id:number) {
    const m=land.getLivestockSlots(slotId)[id];
    if (!chicken && m && !m.unlocked) {requestLivestockSlotUnlock(ui,slotId,id);return;}
    const first=gm.animalQuote(slotId,id,1);
    if (!first) return;
    let spent=false;
    function commit(days:number,key:string) {
      if (!current() || spent) return;
      spent=true;
      const pay=()=>gm.hireAnimals(slotId,id,days,key);
      const arriving=chicken && m && !m.hiredUntil;
      const success=arriving ? playChickenMemberArrival(dialog,id,()=>{
        if (!pay()) return false;
        if (id===0) gm.beginGuideArrival(slotId);
        return true;
      }) : pay();
      if (!success) {
        const cost=gm.animalQuote(slotId,id,days)?.cost || 0;
        ui.toast(cost>gm.gold ? "还差 "+(cost-gm.gold)+" 金币，先回农场赚金币吧！" : "请稍后重新选择");
        return;
      }
      refreshLivestockDialog(ui);
      if (!arriving) {
        const actors=dialog.getChildByName("BarnActors");
        for(let i=0;i<slots;i++){
          if (id!==-1 && i!==id) continue;
          const actor=actors?.getChildByName("BarnCowActor_"+i) ||
            dialog.getChildByName("CoopActorsAndState")?.getChildByName("CoopHen_"+i);
          if (actor?.active) tween(actor).bindNodeState(true).to(.12,{angle:5}).to(.15,{angle:-4}).to(.12,{angle:0}).start();
        }
        ui.toast((m && !m.hiredUntil ? "伙伴已入住" : "续约成功")+"，伙伴们很开心！");
      }
    }
    const action=id===-1 || m.hiredUntil ? "续约" : "雇佣";
    const title=action+(id===-1 ? "全部 "+first.count+" 位伙伴" : nameOf(id));
    ui.showDialog(title,"时长 24 小时，费用 "+first.cost+" 金币。到期暂停生产，不自动扣费。",[
      {text:"取消",skin:"neutral",cb:()=>{}},
      {text:"确认"+action,skin:"confirm",cb:()=>commit(1,first.key)},
    ],true,true);
  }
}

export function feedLivestockProduction(
  ui: any,
  buildingSlotId: number,
  livestockSlotId: number,
  feedItemId: string,
): number {
  const land = LandSystem.getInstance();
  if (land.getBuildingSlot(buildingSlotId)?.buildingId !== "barn") return 0;
  const production = land.getLivestockSlotProduction(buildingSlotId, livestockSlotId);
  if (!production?.active) { ui.toast("请先雇佣或续约奶牛"); return 0; }
  if (production.ready) {
    ui.toast("当前产物已经可以收获");
    return 0;
  }
  if ((production.feedCount || 0) >= 3) {
    ui.toast("本轮最多投喂 3 次，请等待牛奶成熟");
    return 0;
  }
  const inventory = InventorySystem.getInstance();
  if (!inventory.hasItems(feedItemId, 1)) {
    ui.toast(`${ui.itemName(feedItemId)}不足`);
    return 0;
  }
  if (!inventory.removeItem(feedItemId, 1)) return 0;
  const seconds = land.feedLivestockSlot(
    buildingSlotId,
    livestockSlotId,
    feedItemId,
  );
  if (seconds <= 0) {
    inventory.addItem(feedItemId, 1);
    return 0;
  }
  refreshLivestockDialog(ui);
  ui.toast(`喂食成功，缩短 ${seconds} 秒`);
  return seconds;
}


function collectChickenRoomEggs(ui: any, dialog: Node, buildingSlotId: number, source: Node) {
  if (!dialog.isValid || (dialog as any).__closing || (dialog as any).__collecting) return;
  const land = LandSystem.getInstance();
  if (land.getBuildingSlot(buildingSlotId)?.buildingId !== "chickenCoop") return;
  const inventory = InventorySystem.getInstance();
  const chapter = GameManager.getInstance().guideStep;
  if (chapter?.chapter === "egg" && chapter.slotId === buildingSlotId) {
    const count = land.getLivestockSlots(buildingSlotId).reduce((sum, member) =>
      sum + (land.getLivestockSlotProduction(buildingSlotId, member.id)?.producedCount || 0), 0);
    if (count && !inventory.canAddItems([{itemId:"egg",count}])) {
      ui.toast("背包满啦！收起引导，腾出空间后再来收蛋。");
      return;
    }
  }
  const origin = source.worldPosition.clone();
  let total = 0;
  inventory.runBatch(() => {
    for (const slot of land.getLivestockSlots(buildingSlotId)) {
      const result = land.collectLivestockSlotProduct(buildingSlotId, slot.id);
      if (result) total += result.count;
    }
    if (total > 0) inventory.addItem("egg", total);
  });
  if (total && !animateItemToInventory(ui, "egg", total, origin)) ui.toast(`收取鸡蛋 ×${total}`);
}

export function collectLivestockProduct(
  ui: any,
  buildingSlotId: number,
  livestockSlotId: number,
  source: Node,
) {
  const dialog = ui.dialogRoot.getChildByName("LivestockDialog");
  if (!dialog || (dialog as any).__collecting) return;
  const production = LandSystem.getInstance().getLivestockSlotProduction(
    buildingSlotId,
    livestockSlotId,
  );
  if (!production?.ready) {
    refreshLivestockDialog(ui);
    return;
  }
  (dialog as any).__collecting = true;
  const rewardOrigin = source.worldPosition.clone();
  const feedback = new Node("LivestockTapFeedback");
  feedback.addComponent(UITransform).setContentSize(58, 58);
  feedback.setScale(new Vec3(0.42, 0.42, 1));
  const feedbackOpacity = feedback.addComponent(UIOpacity);
  const sparkle = feedback.addComponent(Graphics);
  sparkle.strokeColor = new Color(255, 240, 142, 245);
  sparkle.lineWidth = 3;
  sparkle.circle(0, 0, 20);
  sparkle.stroke();
  for (let index = 0; index < 8; index++) {
    const angle = (Math.PI * 2 * index) / 8;
    sparkle.moveTo(Math.cos(angle) * 24, Math.sin(angle) * 24);
    sparkle.lineTo(Math.cos(angle) * 29, Math.sin(angle) * 29);
  }
  sparkle.stroke();
  source.addChild(feedback);
  tween(feedbackOpacity).to(0.16, { opacity: 0 }, { easing: "quadIn" }).start();
  tween(feedback)
    .to(0.16, { scale: new Vec3(1.35, 1.35, 1) }, { easing: "quadOut" })
    .call(() => {
      const product = LandSystem.getInstance().collectLivestockSlotProduct(
        buildingSlotId,
        livestockSlotId,
      );
      if (!product) {
        (dialog as any).__collecting = false;
        refreshLivestockDialog(ui);
        return;
      }
      (dialog as any).__collecting = false;
      InventorySystem.getInstance().addItem(product.itemId, product.count);
      const rewardAnimated = animateItemToInventory(
        ui,
        product.itemId,
        product.count,
        rewardOrigin,
      );
      if (!rewardAnimated) {
        ui.toast(`收获 ${ui.itemName(product.itemId)} x${product.count}`);
      }
    })
    .start();
}


export function refreshLivestockDialog(ui: any) {
  if (!ui.dialogRoot?.active || ui.activeLivestockBuildingSlotId < 0) return;
  const dialog = ui.dialogRoot.getChildByName("LivestockDialog");
  if (dialog && (refreshBarnRoom(dialog) || refreshChickenRoom(dialog, true))) return;
  const content = dialog?.getChildByName("LivestockDialogContent");
  if (content) renderLivestockDialogContent(ui, content);
}


export function updateLivestockDialogProgress(ui: any) {
  if (!ui.dialogRoot?.active || ui.activeLivestockBuildingSlotId < 0) return;
  const dialog = ui.dialogRoot.getChildByName("LivestockDialog");
  if (dialog && refreshChickenRoom(dialog)) return;
  const now = Date.now();
  if (dialog && (dialog as any).__livestockBuildingId === "barn") {
    if (now - Number((dialog as any).__barnLastRefresh || 0) >= 500) {
      (dialog as any).__barnLastRefresh = now;
      refreshBarnRoom(dialog);
    }
    return;
  }
  const content = dialog?.getChildByName("LivestockDialogContent");
  if (!content) return;
  if (now - Number((content as any).__livestockLastRefresh || 0) < 500) return;
  (content as any).__livestockLastRefresh = now;
  const slot = LandSystem.getInstance().getBuildingSlot(
    ui.activeLivestockBuildingSlotId,
  );
  if (!slot || !isLivestockBuilding(slot.buildingId)) {
    closeLivestockDialog(ui);
    return;
  }
  const land = LandSystem.getInstance();
  const slots = land.getLivestockSlots(slot.id);
  const signature = slots
    .map((productionSlot) => {
      if (slot.buildingId === "chickenCoop") {
        return `${Number(productionSlot.unlocked)}`;
      }
      const production = land.getLivestockSlotProduction(
        slot.id,
        productionSlot.id,
      );
      return `${Number(productionSlot.unlocked)}${Number(
        !!production?.ready,
      )}:${Number(production?.producedCount || 0)}`;
    })
    .join("");
  if (
    (content as any).__livestockSignature !== signature ||
    (content as any).__livestockBuildingId !== slot.buildingId
  ) {
    renderLivestockDialogContent(ui, content);
    return;
  }
  slots.forEach((productionSlot) => {
    const production = land.getLivestockSlotProduction(
      slot.id,
      productionSlot.id,
    );
    updateSceneInteractionBadge(
      content.getChildByName(`LivestockSceneControl_${productionSlot.id}`),
      !productionSlot.unlocked
        ? "待雇佣"
        : production?.ready
          ? slot.buildingId === "barn"
            ? "收取牛奶"
            : "收取鸡蛋"
          : `${Math.round(productionRatio(production) * 100)}%`,
      productionRatio(production),
      !!production?.ready,
    );
  });
  const slotContent = content
    .getChildByName("LivestockSlotViewport")
    ?.getChildByName("LivestockSlotContent");
  slots.forEach((productionSlot) => {
    if (!productionSlot.unlocked) return;
    const production = land.getLivestockSlotProduction(
      slot.id,
      productionSlot.id,
    );
    const card = slotContent?.getChildByName(
      `LivestockProductionSlot_${productionSlot.id}`,
    );
    const eggCount = Math.max(
      0,
      Math.min(5, Number(production?.producedCount || 0)),
    );
    const slotArt = card?.getChildByName("SlotArt");
    if (slotArt && (slotArt as any).__chickenEggCount !== eggCount) {
      (slotArt as any).__chickenEggCount = eggCount;
      ui.applyUiIcon(`chickenNestSlot${eggCount}`, slotArt);
    }
    const sceneArt = content.getChildByName(
      `LivestockSceneArt_${productionSlot.id}`,
    );
    if (sceneArt && (sceneArt as any).__chickenEggCount !== eggCount) {
      (sceneArt as any).__chickenEggCount = eggCount;
      ui.applyUiIcon(`chickenSceneNest${eggCount}`, sceneArt);
    }
    const caption = card
      ?.getChildByName(`LivestockSlotCaption_${productionSlot.id}`)
      ?.getComponent(Label);
    if (caption) {
      caption.string = eggCount > 0 ? `${eggCount}/5 可收获` : "生产中";
    }
    const progress = card?.getChildByName(
      `ChickenEggProgress_${productionSlot.id}`,
    );
    if (progress) drawChickenEggProgress(progress, production);
  });
}
