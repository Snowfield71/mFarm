import { goldPriceColor, quantityColor } from "../shared/QuantityColor";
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
import { setTextButtonVisual, type TextButtonSkin } from "../../utils/UIWidgetFactory";
import { Design, GameValues } from "../../../config/GameConfig";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { LandSystem } from "../../../systems/LandSystem";
import { CraftSystem } from "../../../systems/CraftSystem";
import {
  getItem,
  getPlantableCrops,
  ITEM_DB,
  ItemCategory,
  ItemDef,
} from "../../../config/ItemConfig";
import { confirmWorkshopPurchase } from "./MainUICraftPanel";
import { WORKSHOPS, getAllRecipes, getRecipe, RecipeDef } from "../../../config/RecipeConfig";
import { isSeasonAllowed } from "../../../config/SeasonConfig";
import {
  drawCatalogStyleProgress,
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
import { SEASONS } from "../../../config/SeasonConfig";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { bindCatalogPressFeedback, bindCategoryTabPressFeedback, clearCatalogPanelChrome, createCatalogCloseHitArea, drawCommonPanelBackground, drawRibbonTitle, setupCategoryTabVisual } from "./MainUICatalogPanel";
import { attachPanelScrollState, showPanel } from "./MainUIPanelCore";



export function renderShopPanel(ui: any) {
  renderMarketplacePanel(ui);
}

export function renderMarketplacePanel(ui: any) {
  const panel = ui.panels.shop!;
  const body = ui.clearPanelBody(panel);
  const gm = GameManager.getInstance();
  clearCatalogPanelChrome(panel);
  body.getComponent(UITransform)!.setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  const defaultClose = panel.getChildByName("Close");
  if (defaultClose) defaultClose.active = false;

  drawCommonPanelBackground(ui, body);
  drawRibbonTitle(ui, body, "\u597d\u7269\u96c6\u5e02");
  createCatalogCloseHitArea(ui, panel, body);

  const frame = new Node("MarketplaceGridFrame");
  frame.setPosition(0, -58);
  const frameShadow = new Node("MarketplaceGridFrameBottomShadow");
  frameShadow.addComponent(UITransform).setContentSize(300, 360);
  frameShadow.setPosition(0, -62);
  fillRoundRect(frameShadow, 300, 360, 13, new Color(111, 68, 38, 35));
  body.addChild(frameShadow);
  fillRoundRect(frame, 300, 360, 14, new Color(255, 253, 242, 242));
  strokeRoundRect(frame, 300, 360, 14, new Color(139, 91, 53, 220), 2.2);
  body.addChild(frame);
  drawMarketplaceTabs(ui, body);

  const items = getMarketplaceItems(ui.shopCategory);
  drawMarketplaceGrid(ui, body, gm, items);
}


export function showTitlePanel(
  ui: any,
  requestedCategory?: PlayerTitleCategory,
) {
  if (requestedCategory) ui.titleDialogCategory = requestedCategory;
  if (ui.panels.title?.active) {
    ui.renderTitlePanel();
    return;
  }
  showPanel(ui, "title");
}


export function renderTitlePanel(ui: any) {
  const panel = ui.panels.title!;
  const body = ui.clearPanelBody(panel);
  const gm = GameManager.getInstance();
  const category: PlayerTitleCategory = ui.titleDialogCategory || "level";
  const visibleTitles = PLAYER_TITLES.filter(
    (title) => title.category === category,
  );
  if (!visibleTitles.some((title) => title.id === ui.titleDialogSelectedId)) {
    const equipped = visibleTitles.find(
      (title) => title.id === gm.equippedTitleId,
    );
    const firstUnlocked = visibleTitles.find((title) =>
      gm.isPlayerTitleUnlocked(title),
    );
    ui.titleDialogSelectedId = equipped?.id || firstUnlocked?.id || "";
  }

  clearCatalogPanelChrome(panel);
  body.getComponent(UITransform)!.setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  const defaultClose = panel.getChildByName("Close");
  if (defaultClose) defaultClose.active = false;
  drawCommonPanelBackground(ui, body);
  drawRibbonTitle(ui, body, "我的称号");
  createCatalogCloseHitArea(ui, panel, body);

  const frameShadow = new Node("TitleListFrameBottomShadow");
  frameShadow.addComponent(UITransform).setContentSize(300, 360);
  frameShadow.setPosition(0, -62);
  fillRoundRect(frameShadow, 300, 360, 13, new Color(111, 68, 38, 35));
  body.addChild(frameShadow);
  const frame = new Node("TitleListFrame");
  frame.addComponent(UITransform).setContentSize(300, 360);
  frame.setPosition(0, -58);
  fillRoundRect(frame, 300, 360, 14, new Color(255, 253, 242, 242));
  strokeRoundRect(frame, 300, 360, 14, new Color(139, 91, 53, 220), 2.2);
  body.addChild(frame);

  drawTitleCategoryTabs(ui, body, category);

  const viewportH = 270;
  const viewport = new Node("TitleListViewport");
  viewport.addComponent(UITransform).setContentSize(278, viewportH);
  viewport.setPosition(0, 20);
  viewport.addComponent(Mask);
  frame.addChild(viewport);
  const rowH = 70;
  const gap = 8;
  const focus = visibleTitles.findIndex(t => t.id === ui.focusTitleId);
  ui.focusTitleId = undefined;
  if (focus >= 0) ui.titleDialogScrollOffsets[category] = focus * (rowH + gap);
  const topPadding = 4;
  const bottomPadding = 4;
  const contentH = Math.max(
    viewportH,
    visibleTitles.length * rowH +
      Math.max(0, visibleTitles.length - 1) * gap +
      topPadding +
      bottomPadding,
  );
  const content = new Node("TitleListContent");
  const contentTransform = content.addComponent(UITransform);
  contentTransform.setContentSize(278, contentH);
  contentTransform.setAnchorPoint(0.5, 1);
  content.setPosition(0, viewportH / 2);
  viewport.addChild(content);
  let y = -topPadding - rowH / 2;
  visibleTitles.forEach((title) => {
    const unlocked = gm.isPlayerTitleUnlocked(title);
    const selected = ui.titleDialogSelectedId === title.id;
    const row = new Node(`PlayerTitle_${title.id}`);
    row.addComponent(UITransform).setContentSize(270, rowH);
    row.setPosition(0, y);
    (row as any).__titleId = title.id;
    (row as any).__titleUnlocked = unlocked;
    updateTitleItemVisual(ui, row, selected);
    const name = ui.makeLabel(
      `【${title.fullName}】`,
      16,
      unlocked ? new Color(77, 40, 22) : new Color(130, 119, 105),
      true,
      -130,
      15,
      186,
      23,
    );
    name.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
    name.getComponent(Label)!.horizontalAlign = Label.HorizontalAlign.LEFT;
    row.addChild(name);
    const conditionText =
      title.condition.length > 16
        ? `${title.condition.slice(0, 15)}…`
        : title.condition;
    const condition = ui.makeLabel(
      conditionText,
      12,
      unlocked ? new Color(155, 105, 68) : new Color(145, 136, 123),
      false,
      -122,
      -6,
      165,
      19,
    );
    condition.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
    const conditionLabel = condition.getComponent(Label)!;
    conditionLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    conditionLabel.overflow = Label.Overflow.SHRINK;
    conditionLabel.enableWrapText = false;
    row.addChild(condition);
    const bonus = ui.makeLabel(
      `佩戴加成：${title.bonusText}`,
      10,
      unlocked ? new Color(74, 143, 67) : new Color(145, 136, 123),
      true,
      -122,
      -23,
      190,
      15,
    );
    bonus.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
    const bonusLabel = bonus.getComponent(Label)!;
    bonusLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    bonusLabel.overflow = Label.Overflow.SHRINK;
    bonusLabel.enableWrapText = false;
    row.addChild(bonus);
    const status = new Node("TitleStatusVisual");
    status.setPosition(90, 0);
    setTextButtonVisual(ui, status, unlocked ? "confirm" : "neutral", titleStatus(row), 68, 33, 13);
    row.addChild(status);
    row.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      if (!unlocked) {
        ui.toast(title.condition);
        return;
      }
      if (gm.claimPlayerTitle(title.id)) ui.toast(`已领取「${title.fullName}」，可点击佩戴`);
      ui.titleDialogSelectedId = title.id;
      refreshTitleItemVisuals(ui, content);
    });
    content.addChild(row);
    y -= rowH + gap;
  });
  const scroll = viewport.addComponent(ScrollView);
  scroll.horizontal = false;
  scroll.vertical = true;
  scroll.inertia = true;
  (scroll as any).elastic = false;
  scroll.content = content;
  const rememberOffset = () => {
    ui.titleDialogScrollOffsets[category] = scroll.getScrollOffset().y;
  };
  scroll.node.on(ScrollView.EventType.SCROLLING, rememberOffset);
  scroll.node.on(ScrollView.EventType.SCROLL_ENDED, rememberOffset);
  ui.scheduleOnce(() => {
    if (!viewport.isValid || !content.isValid) return;
    const maxOffset = Math.max(0, scroll.getMaxScrollOffset().y);
    const offset = Math.max(
      0,
      Math.min(ui.titleDialogScrollOffsets[category] || 0, maxOffset),
    );
    scroll.scrollToOffset(new Vec2(0, offset), 0);
  }, 0);

  const makeImageAction = (
    name: string,
    skin: TextButtonSkin,
    text: string,
    x: number,
    onTap: () => void,
  ) => {
    const art = new Node(`${name}Art`);
    art.setPosition(x, -149);
    setTextButtonVisual(ui, art, skin, text, 80, 40, 16);
    frame.addChild(art);
    const hit = new Node(name);
    hit.addComponent(UITransform).setContentSize(88, 40);
    hit.setPosition(x, -149);
    hit.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      tween(art)
        .to(0.07, { scale: new Vec3(0.94, 0.94, 1) })
        .to(0.1, { scale: Vec3.ONE })
        .call(onTap)
        .start();
    });
    frame.addChild(hit);
  };
  makeImageAction("EquipTitle", "rose", "佩戴", -52, () => {
    if (
      !ui.titleDialogSelectedId ||
      !gm.equipPlayerTitle(ui.titleDialogSelectedId)
    ) {
      ui.toast("请选择已解锁称号");
      return;
    }
    ui.toast("已佩戴，额外收益满 1 结算");
    ui.closePanelWithAnimation(panel);
  });
  makeImageAction("UnequipTitle", "amber", "卸下", 52, () => {
    gm.unequipPlayerTitle();
    ui.toast("已卸下称号");
    refreshTitleItemVisuals(ui, content);
  });
}


function titleStatus(row: Node) {
  const gm = GameManager.getInstance();
  const id = (row as any).__titleId;
  if (!(row as any).__titleUnlocked) return "未解锁";
  if (gm.equippedTitleId === id) return "已佩戴";
  return gm.claimedTitleIds.indexOf(id) >= 0 ? "已领取" : "领取";
}

export function updateTitleItemVisual(ui: any, row: Node, selected: boolean) {
  const unlocked = !!(row as any).__titleUnlocked;
  fillRoundRect(
    row,
    270,
    70,
    13,
    selected
      ? new Color(255, 238, 191, 255)
      : unlocked
        ? new Color(255, 253, 242, 252)
        : new Color(232, 228, 216, 245),
  );
  strokeRoundRect(
    row,
    270,
    70,
    13,
    selected
      ? new Color(202, 111, 45, 245)
      : new Color(139, 91, 53, unlocked ? 205 : 135),
    selected ? 2.2 : 1.5,
  );
  const status = row.getChildByName("TitleStatusVisual");
  if (status) {
    setTextButtonVisual(ui, status, unlocked ? "confirm" : "neutral", titleStatus(row), 68, 33, 13);
  }
}


export function refreshTitleItemVisuals(ui: any, content: Node) {
  content.children.forEach((row) => {
    updateTitleItemVisual(
      ui,
      row,
      (row as any).__titleId === ui.titleDialogSelectedId,
    );
  });
}


export function drawTitleCategoryTabs(
  ui: any,
  body: Node,
  category: PlayerTitleCategory,
) {
  const tabs: Array<{
    type: PlayerTitleCategory;
    text: string;
    x: number;
    image: string;
    icon: string;
  }> = [
    {
      type: "level",
      text: "等级成长",
      x: -57.5,
      image: "titleTabsLevel",
      icon: "titleCategoryLevel",
    },
    {
      type: "achievement",
      text: "成就限定",
      x: 56.5,
      image: "titleTabsAchievement",
      icon: "titleCategoryAchievement",
    },
  ];
  const selected = tabs.find((tab) => tab.type === category) || tabs[0];
  const baselineY = 126;
  const imageH = 60;
  const image = new Node("TitleCategoryTabsImage");
  image.addComponent(UITransform).setContentSize(360, imageH);
  image.setPosition(0, baselineY + imageH / 2 - 1);
  ui.applyUiIcon(selected.image, image);
  const visuals: Array<{ icon: Node; label: Node }> = [];
  tabs.forEach((tab, index) => {
    const icon = new Node(`TitleTabIcon_${index}`);
    const iconSize = index === 0 ? 27 : 26;
    icon.addComponent(UITransform).setContentSize(iconSize, iconSize);
    icon.setPosition(tab.x - 28, 0);
    ui.applyUiIcon(tab.icon, icon);
    image.addChild(icon);
    const label = ui.makeLabel(
      tab.text,
      13,
      new Color(67, 30, 14, 255),
      true,
      tab.x + 13,
      0,
      52,
      22,
    );
    label.getComponent(Label)!.horizontalAlign = Label.HorizontalAlign.LEFT;
    image.addChild(label);
    setupCategoryTabVisual(icon, label, tab.type === category);
    visuals.push({ icon, label });
  });
  body.addChild(image);
  tabs.forEach((tab, index) => {
    const hit = new Node(`TitleTabHit_${index}`);
    hit.addComponent(UITransform).setContentSize(112, imageH);
    hit.setPosition(tab.x, baselineY + imageH / 2);
    bindCategoryTabPressFeedback(
      hit,
      visuals[index].icon,
      visuals[index].label,
      tab.type === category,
    );
    hit.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      if (tab.type === category) return;
      ui.titleDialogScrollOffsets[tab.type] = 0;
      ui.titleDialogCategory = tab.type;
      ui.titleDialogSelectedId = "";
      ui.renderTitlePanel();
    });
    body.addChild(hit);
  });
}


export function drawMarketplaceTabs(ui: any, body: Node) {
  const tabs = [
    {
      id: "seeds",
      text: "\u79cd\u5b50",
      x: -114,
      image: "marketplaceTabsSeeds",
      icon: "marketplaceSeeds",
      iconSize: 29,
    },
    {
      id: "tools",
      text: "\u5de5\u5177",
      x: 0,
      image: "marketplaceTabsTools",
      icon: "marketplaceTools",
      iconSize: 30,
    },
    {
      id: "buildings",
      text: "\u5efa\u7b51",
      x: 114,
      image: "marketplaceTabsBuildings",
      icon: "marketplaceBuildings",
      iconSize: 30,
    },
  ];
  if (!ui.shopCategory) ui.shopCategory = "seeds";
  const selected = tabs.find((tab) => tab.id === ui.shopCategory) || tabs[0];
  const baselineY = 126;
  const imageH = 60;
  const image = new Node("MarketplaceCategoryTabsImage");
  image.addComponent(UITransform).setContentSize(360, imageH);
  image.setPosition(0, baselineY + imageH / 2 - 1);
  ui.applyUiIcon(selected.image, image);
  const tabVisuals: Array<{ icon: Node; label: Node }> = [];

  tabs.forEach((tab, index) => {
    const icon = new Node(`MarketplaceTabIcon_${index}`);
    icon.addComponent(UITransform).setContentSize(tab.iconSize, tab.iconSize);
    icon.setPosition(tab.x - 27, 0);
    ui.applyUiIcon(tab.icon, icon);
    image.addChild(icon);
    const label = ui.makeLabel(
      tab.text,
      14,
      new Color(67, 30, 14, 255),
      true,
      tab.x + 12,
      0,
      52,
      24,
    );
    label.getComponent(Label)!.horizontalAlign = Label.HorizontalAlign.LEFT;
    image.addChild(label);
    setupCategoryTabVisual(icon, label, tab.id === ui.shopCategory);
    tabVisuals.push({ icon, label });
  });
  body.addChild(image);

  tabs.forEach((tab, index) => {
    const hit = new Node(`MarketplaceTabHit_${index}`);
    hit.addComponent(UITransform).setContentSize(110, imageH);
    hit.setPosition(tab.x, baselineY + imageH / 2);
    bindCategoryTabPressFeedback(
      hit,
      tabVisuals[index].icon,
      tabVisuals[index].label,
      tab.id === ui.shopCategory,
    );
    hit.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      if (ui.shopCategory === tab.id) return;
      ui.shopCategory = tab.id;
      ui.shopScrollOffset = 0;
      ui.renderShopPanel();
    });
    body.addChild(hit);
  });
}


type MarketItem = ItemDef & { workshop?: typeof WORKSHOPS[number] };

export function getMarketplaceItems(category: string): MarketItem[] {
  if (category === "seeds") {
    return getPlantableCrops().sort((a, b) => {
      const seasonRankA = isSeasonAllowed(a.seasons) ? 0 : 1;
      const seasonRankB = isSeasonAllowed(b.seasons) ? 0 : 1;
      if (seasonRankA !== seasonRankB) return seasonRankA - seasonRankB;
      // Preserve the existing progression order inside both groups.
      return a.unlockLevel - b.unlockLevel;
    });
  }
  const items: MarketItem[] = [];
  for (const id in ITEM_DB) {
    if (!Object.prototype.hasOwnProperty.call(ITEM_DB, id)) continue;
    const item = ITEM_DB[id];
    const matchesCategory =
      category === "buildings"
        ? item.category === ItemCategory.BUILDING
        : item.category === ItemCategory.TOOL ||
          item.category === ItemCategory.DECORATION;
    if (matchesCategory) {
      items.push(item);
    }
  }
  items.sort((a, b) => a.unlockLevel - b.unlockLevel);
  if (category === "buildings") {
    const sites = WORKSHOPS.slice().sort((a, b) => a.level - b.level);
    for (const workshop of sites) {
      items.push({
        id: "workshop" + workshop.index, name: workshop.name, workshop,
        category: ItemCategory.BUILDING, description: "购买后在生产工坊自动扩建",
        sellPrice: 0, buyPrice: workshop.price, unlockLevel: workshop.level,
        rarity: 1, iconColor: "#ffdb90",
      });
    }
  }
  return items;
}


// Like the craft list, keep the full scroll range and lazily mount rows.
// Retain visited cards in this panel so returning to a row reuses its nodes.
export function marketplaceWindow(count: number, pitch: number, height: number, cols: number,
    mount: (index:number)=>Node, split=count, header=0) {
  const cache = new Map<number,Node>();
  let first = -1, last = -1;
  return (offset:number) => {
    const boundary = header + Math.ceil(split / cols) * pitch;
    const indexAt = (y:number, round:(n:number)=>number) => y < boundary
      ? Math.min(split, Math.max(0,round((y-header)/pitch))*cols)
      : split + Math.max(0,round((y-boundary-header)/pitch))*cols;
    const start = Math.max(0,indexAt(offset,Math.floor)-cols);
    const end = Math.min(count,indexAt(offset+height,Math.ceil)+cols);
    if (first === start && last === end) return;
    for (let i=first;i<last;i++) if (i<start || i>=end) cache.get(i)!.active=false;
    for (let i=start;i<end;i++) {
      if (!cache.has(i)) cache.set(i,mount(i));
      else if (i<first || i>=last) cache.get(i)!.active=true;
    }
    first=start;
    last=end;
  };
}

const marketplaceLevels = new WeakMap<Node, () => void>();

export function refreshMarketplaceLevel(ui: any) {
  const body = ui.panels.shop?.getChildByName("Body");
  if (body) marketplaceLevels.get(body)?.();
}

export function drawMarketplaceGrid(
  ui: any,
  body: Node,
  gm: GameManager,
  items: MarketItem[],
) {
  const viewportW = 284;
  const seeds = ui.shopCategory === "seeds";
  const viewportH = seeds ? 337 : 329;
  const viewportY = seeds ? -54 : -58;
  const viewport = new Node("MarketplaceViewport");
  viewport.addComponent(UITransform).setContentSize(viewportW, viewportH);
  viewport.setPosition(0, viewportY);
  viewport.addComponent(Mask);
  body.addChild(viewport);

  const cols = 3;
  const cellW = 86;
  const cellH = 136;
  const gapX = 8;
  const gapY = 9;
  const split = seeds ? items.filter(item => isSeasonAllowed(item.seasons)).length : items.length;
  const header = seeds ? 30 : 0;
  const firstRows = Math.ceil(split / cols);
  const rows = Math.max(1, firstRows + Math.ceil((items.length-split)/cols));
  const gridW = cols * cellW + (cols - 1) * gapX;
  const gridH = rows * cellH + Math.max(0, rows - 1) * gapY
    + header * (Number(split>0)+Number(items.length>split));
  const contentH = Math.max(viewportH, gridH + 16);
  const topPadding = seeds ? 2 : 8;
  const content = new Node("MarketplaceContent");
  content.addComponent(UITransform).setContentSize(viewportW, contentH);
  viewport.addChild(content);

  const scrollView = viewport.addComponent(ScrollView);
  scrollView.horizontal = false;
  scrollView.vertical = true;
  scrollView.inertia = true;
  (scrollView as any).elastic = false;
  scrollView.content = content;

  if (seeds) {
    const heading=(inSeason:boolean,top:number)=>{
      const y=contentH/2-topPadding-top-header/2+2;
      const label=ui.makeLabel(inSeason?"当季种子":"非当季种子",14,
        new Color(91,47,21),true,0,y,98,24);
      label.name=inSeason?"InSeason":"OffSeason";
      content.addChild(label);
      for(const side of [-1,1]){
        const rule=new Node("SeedSectionLine");
        rule.setPosition(side*92,y);
        fillRoundRect(rule,87,1.5,.75,new Color(207,165,98));
        content.addChild(rule);
      }
    };
    if(split) heading(true,0);
    if(split<items.length) heading(false,firstRows*(cellH+gapY)+(split?header:0));
  }
  const mounted = new Map<number, Node>();
  function renderItem(index: number, existing?: Node) {
    const item = items[index];
    const unlocked = item.unlockLevel <= gm.playerLevel;
    const shop = item.workshop;
    const owned = shop && CraftSystem.getInstance().ownsWorkshop(shop.index);
    const marketplaceName = shop ? shop.name : item.isCrop
      ? ui.itemName(item.id).replace(/(?:种子|种薯)$/u, "")
      : ui.itemName(item.id);
    const second = index >= split;
    const local = second ? index - split : index;
    const col = local % cols;
    const row = (second ? firstRows : 0) + Math.floor(local / cols);
    const above = header * (second && split ? 2 : 1);
    const card = existing ?? new Node(`MarketplaceItem_${item.id}`);
    if (existing) {
      for (const child of [...card.children]) { child.removeFromParent(); child.destroy(); }
    } else {
      card.addComponent(UITransform).setContentSize(cellW, cellH);
      mounted.set(index, card);
      content.addChild(card);
    }
    card.setPosition(
      -gridW / 2 + cellW / 2 + col * (cellW + gapX),
      contentH / 2 - topPadding - above - cellH / 2 - row * (cellH + gapY),
    );
    fillRoundRect(
      card,
      cellW,
      cellH,
      11,
      unlocked ? new Color(255, 250, 232, 248) : new Color(225, 216, 198, 225),
    );
    strokeRoundRect(card, cellW, cellH, 11, new Color(177, 119, 66, 195), 1.8);

    const iconPlate = new Node("MarketplaceIconPlate");
    iconPlate.setPosition(0, 32);
    fillRoundRect(iconPlate, 66, 60, 9, new Color(239, 207, 159, 215));
    const blueprint = item.category === ItemCategory.BUILDING;
    const icon = blueprint ? new Node("BuildingBlueprint") : ui.createItemIcon(item.id, 50, true);
    if (blueprint) {
      icon.addComponent(UITransform).setContentSize(58, 58);
      ui.applyUiIcon("blueprint_" + item.id, icon);
    }
    iconPlate.addChild(icon);
    if (unlocked && item.isCrop && item.seasons?.length) {
      const seasonIcons: Record<string, string> = {
        spring: "seasonSpring",
        summer: "seasonSummer",
        autumn: "seasonAutumn",
        winter: "seasonWinter",
      };
      const orderedSeasons = SEASONS.filter(
        (season) => item.seasons!.indexOf(season) >= 0,
      );
      const seasonStep = 18;
      const seasonRightX = 25;
      const seasonLeftX =
        seasonRightX - (orderedSeasons.length - 1) * seasonStep;
      orderedSeasons.forEach((season, seasonIndex) => {
        const seasonBadge = new Node(`MarketplaceSeason_${season}`);
        seasonBadge.addComponent(UITransform).setContentSize(20, 20);
        seasonBadge.setPosition(seasonLeftX + seasonIndex * seasonStep, 23);
        ui.applyUiIcon(seasonIcons[season], seasonBadge);
        iconPlate.addChild(seasonBadge);
      });
    }
    card.addChild(iconPlate);
    card.addChild(
      ui.makeLabel(
        blueprint ? marketplaceName + "蓝图" : unlocked ? marketplaceName : `Lv.${item.unlockLevel}`,
        12,
        new Color(65, 34, 21),
        true,
        0,
        owned && unlocked && shop?.price ? -14 : -7,
        82,
        18,
      ),
    );
    const price = shop ? shop.price : ui.getSeedBuyPrice(item);
    if (!owned || !unlocked || !price) card.addChild(
      ui.makeLabel(
        blueprint && !unlocked ? `Lv.${item.unlockLevel} 开放` : shop ? (!shop.price ? "免费" : `${price}金 · 含地块`) :
        item.id === "greenhouseCard" ? `${price}钻` : `${price}金`,
        10,
        blueprint && !unlocked ? new Color(113, 65, 26) :
          !price || item.id === "greenhouseCard" ? quantityColor() : goldPriceColor(),
        true,
        0,
        -22,
        76,
        16,
      ),
    );
    const buy = new Node("MarketplaceBuy");
    buy.addComponent(UITransform).setContentSize(78, 30);
    buy.setPosition(0, -49);
    const visual = new Node("MarketplaceBuyImage");
    const skin = !unlocked ? "neutral" : owned ? "confirm" : "rose";
    const end=owned ? CraftSystem.getInstance().workshopSite?.(shop.index)?.end : undefined;
    const caption = !unlocked ? "未解锁" : end===-1 ? "待放置" : end>Date.now() ? "建造中" : owned ? "已拥有" : "购买";
    setTextButtonVisual(ui, visual, skin, caption, 66, 34, 15);
    buy.addChild(visual);
    if (!owned || !unlocked) bindCatalogPressFeedback(buy, visual);
    if (!owned || !unlocked) {
      buy.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => {
        if (!shop) return ui.buySeed(item, buy.worldPosition.clone());
        confirmWorkshopPurchase(ui, shop.index, () => {
          ui.workshopRoot?.emit("workshop-tick");
          if (card.isValid && card.parent === content) renderItem(index, card);
        });
      });
    }
    card.addChild(buy);
    const opacity = card.getComponent(UIOpacity);
    if (opacity || !unlocked) (opacity ?? card.addComponent(UIOpacity)).opacity = unlocked ? 255 : 160;
    return card;
  }
  let level = gm.playerLevel;
  marketplaceLevels.set(body, () => {
    for (const [index, card] of mounted) {
      const threshold = items[index].unlockLevel;
      if ((threshold <= level) !== (threshold <= gm.playerLevel)) renderItem(index, card);
    }
    level = gm.playerLevel;
  });
  const ensureRows = marketplaceWindow(items.length,cellH+gapY,viewportH,cols,renderItem,split,header);
  const clampOffset = (value:number) => Math.max(0,Math.min(contentH-viewportH,value || 0));
  ensureRows(clampOffset(ui.shopScrollOffset));
  const onScroll = () => ensureRows(clampOffset(scrollView.getScrollOffset().y));
  scrollView.node.on(ScrollView.EventType.SCROLLING,onScroll);
  scrollView.node.on(ScrollView.EventType.SCROLL_ENDED,onScroll);

  attachPanelScrollState(
    ui,
    body,
    scrollView,
    content,
    contentH,
    viewportH,
    "shopScrollOffset",
    "Marketplace",
    150,
    viewportY,
    false,
  );
}


export function renderShopPanelScrollable(ui: any) {
  const panel = ui.panels.shop!;
  const body = ui.clearPanelBody(panel);
  const gm = GameManager.getInstance();
  const crops = getPlantableCrops()
    .filter((c) => c.unlockLevel <= gm.playerLevel + 5)
    .sort((a, b) =>
      a.unlockLevel === b.unlockLevel
        ? a.sellPrice - b.sellPrice
        : a.unlockLevel - b.unlockLevel,
    );

  const viewportH = 336;
  const viewport = new Node("ShopViewport");
  viewport.addComponent(UITransform).setContentSize(284, viewportH);
  viewport.setPosition(0, -4);
  viewport.addComponent(Mask);
  body.addChild(viewport);

  const rowH = 48;
  const gap = 6;
  const contentH = Math.max(viewportH, crops.length * (rowH + gap) - gap + 8);
  const content = new Node("ShopContent");
  content.addComponent(UITransform).setContentSize(274, contentH);
  content.setPosition(0, 0);
  viewport.addChild(content);

  const scrollView = viewport.addComponent(ScrollView);
  scrollView.horizontal = false;
  scrollView.vertical = true;
  scrollView.inertia = true;
  scrollView.content = content;

  crops.forEach((crop, index) => {
    const y = contentH / 2 - 4 - rowH / 2 - index * (rowH + gap);
    const row = new Node(`Shop_${crop.id}`);
    row.addComponent(UITransform).setContentSize(266, rowH);
    row.setPosition(-4, y);
    const unlocked = crop.unlockLevel <= gm.playerLevel;
    fillRoundRect(
      row,
      266,
      rowH,
      8,
      unlocked ? new Color(248, 252, 238, 245) : new Color(224, 228, 216, 232),
    );
    strokeRoundRect(row, 266, rowH, 8, new Color(154, 196, 138, 120), 1);

    const icon = ui.createItemIcon(crop.id, 34);
    icon.setPosition(-112, 0);
    row.addChild(icon);

    const name = ui.makeLabel(
      `${ui.itemName(crop.id)} Lv.${crop.unlockLevel}`,
      12,
      new Color(54, 72, 46),
      true,
      -52,
      8,
      124,
      16,
    );
    name.getComponent(Label)!.horizontalAlign = Label.HorizontalAlign.LEFT;
    row.addChild(name);

    const price = ui.getSeedBuyPrice(crop);
    const priceLabel = ui.makeLabel(
      `${price} 金`,
      10,
      goldPriceColor(),
      true,
      -52,
      -9,
      90,
      14,
    );
    priceLabel.getComponent(Label)!.horizontalAlign =
      Label.HorizontalAlign.LEFT;
    row.addChild(priceLabel);

    const buy = new Node("Buy");
    buy.addComponent(UITransform).setContentSize(58, 26);
    buy.setPosition(101, 0);
    fillRoundRect(
      buy,
      58,
      26,
      9,
      unlocked ? new Color(76, 188, 83) : new Color(165, 170, 160),
    );
    buy.addChild(
      ui.makeLabel(
        unlocked ? "购买" : "未解锁",
        11,
        new Color(255, 255, 255),
        true,
        0,
        0,
        54,
        22,
      ),
    );
    buy
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, () => ui.buySeed(crop));
    row.addChild(buy);
    content.addChild(row);
  });

  const track = new Node("ShopScrollTrack");
  track.setPosition(140, -4);
  fillRoundRect(track, 4, viewportH, 2, new Color(167, 192, 145, 100));
  body.addChild(track);

  const thumbH = Math.max(34, (viewportH * viewportH) / contentH);
  const thumb = new Node("ShopScrollThumb");
  thumb.setPosition(0, (viewportH - thumbH) / 2);
  fillRoundRect(thumb, 4, thumbH, 2, new Color(105, 174, 86, 210));
  track.addChild(thumb);

  const syncThumb = () => {
    if (!thumb.isValid) return;
    const maxOffset = scrollView.getMaxScrollOffset().y;
    if (maxOffset <= 0) return;
    const ratio = Math.max(
      0,
      Math.min(1, scrollView.getScrollOffset().y / maxOffset),
    );
    thumb.setPosition(
      0,
      (viewportH - thumbH) / 2 - ratio * (viewportH - thumbH),
    );
  };
  scrollView.node.on(ScrollView.EventType.SCROLLING, syncThumb);
  scrollView.node.on(ScrollView.EventType.SCROLL_ENDED, syncThumb);
  ui.scheduleOnce(() => {
    if (!viewport.isValid || !content.isValid) return;
    scrollView.scrollToTop(0);
    syncThumb();
  }, 0);
}


// Optional platform adapter. No entry is rendered until a rewarded video is
// ready. The adapter must resolve true only for a completed viewing.
type RewardedGold = { amount:number; ready:()=>boolean; watch:()=>Promise<boolean> };
const watching = new WeakSet<object>();

export function showGoldExchangeDialog(ui: any) {
  const gm = GameManager.getInstance();
  if (watching.has(ui) || ui.dialogRoot?.active) return;
  const ad: RewardedGold | undefined = ui.rewardedGold;
  const reward = ad?.amount ?? 0;
  const available = !!ad && Number.isSafeInteger(reward) && reward>0 && ad.ready();
  let used=false;
  const exchange = (diamonds:number,gold:number) => {
    if (used) return;
    used=true;
    if (!gm.spendDiamond(diamonds)) { ui.toast("钻石不足，先去出售作物或交付订单吧"); return; }
    gm.addGold(gold);
    ui.toast("兑换成功：金币 +"+gold);
  };
  const watch = async () => {
    if (used || !ad || !available || watching.has(ui)) return;
    used=true;
    watching.add(ui);
    try {
      if (!ad.ready()) { ui.toast("视频暂未准备好"); return; }
      const complete=await ad.watch();
      if (!ui.node?.isValid || gm !== GameManager.getInstance()) return;
      if (complete !== true) { ui.toast("未完整观看，本次未获得金币"); return; }
      gm.addGold(reward);
      ui.toast("观看完成：金币 +"+reward);
    } catch {
      if (ui.node?.isValid) ui.toast("视频暂不可用，请稍后再试");
    } finally {
      watching.delete(ui);
    }
  };
  const actions = [
    {text:"10 钻石换 1000 金币",cb:()=>exchange(10,1000)},
    {text:"30 钻石换 3500 金币",cb:()=>exchange(30,3500)},
  ];
  if (available) actions.unshift({text:"看视频领 "+reward+" 金币",cb:watch});
  actions.push({text:"稍后再说",cb:()=>{used=true;}});
  const height=actions.length*52+132;
  const title="金币不足";
  const buttons=actions.map((action,i)=>({
    ...action,skin:i===actions.length-1 ? "neutral" : "confirm",
    imageWidth:184,imageHeight:46,buttonY:height/2-134-i*52,
  }));
  ui.showDialog(title,"当前有 "+gm.diamond+" 钻石。也可以出售作物或交付订单赚取金币。",buttons);
  const panel:Node|undefined=ui.dialogRoot?.getChildByName("Dialog");
  if (!panel) return;
  panel.getComponent(UITransform)?.setContentSize(288,height);
  panel.getChildByName("DialogBackground")?.getComponent(UITransform)?.setContentSize(288,height);
  panel.children.find(n=>n.getComponent(Label)?.string===title)?.setPosition(0,height/2-34);
  const msg=panel.getChildByName("DialogMessage");
  msg?.setPosition(0,height/2-76);
  msg?.getComponent(UITransform)?.setContentSize(230,46);
  buttons.forEach(({buttonY},i)=>{
    panel.getChildByName("ButtonArt_"+i)?.setPosition(0,buttonY);
    panel.getChildByName("Button_"+i)?.setPosition(0,buttonY);
  });
}

export function buySeed(ui: any, crop: ItemDef, startWorld?: Vec3) {
  const gm = GameManager.getInstance();
  if (crop.unlockLevel > gm.playerLevel) {
    ui.toast(`Lv.${crop.unlockLevel} 解锁`);
    return;
  }
  // A second tap may arrive before the spotlight moves to the close button.
  if (crop.id === "chickenCoop" && gm.guideStep?.chapter === "place") {
    ui.toast("背包已有鸡舍，回牧场放置吧！");
    return;
  }
  if (crop.id === "greenhouseCard") {
    if (!gm.canBuySeasonalGreenhouseCard()) {
      ui.toast("本季温室卡已达限购数量");
      return;
    }
    if (!gm.spendDiamond(30)) {
      ui.toast("钻石不足");
      return;
    }
    InventorySystem.getInstance().addItem(crop.id, 1);
    const rewardAnimated = startWorld
      ? animateRewardsToInventory(
          ui,
          [{ icon: crop.id, iconType: "item", count: 1 }],
          startWorld,
        )
      : false;
    gm.markSeasonalGreenhouseCardPurchased();
    if (!rewardAnimated) ui.toast("购买 温室卡 x1");
    ui.refreshTopBar();
    return;
  }
  if (crop.id === "fourSeasonGreenhouse") {
    const inventory = InventorySystem.getInstance();
    const price = getSeedBuyPrice(ui, crop);
    if (!gm.spendGold(price,"采购",crop.id,1)) {
      showGoldExchangeDialog(ui);
      return;
    }
    inventory.addItem(crop.id, 1);
    const rewardAnimated = startWorld
      ? animateRewardsToInventory(
          ui,
          [{ icon: crop.id, iconType: "item", count: 1 }],
          startWorld,
        )
      : false;
    if (!rewardAnimated) ui.toast("恒温温室已放入背包");
    ui.refreshTopBar();
    return;
  }
  const price = ui.getSeedBuyPrice(crop);
  if (!gm.spendGold(price,crop.isCrop && crop.cropId ? "购种" : "采购",crop.cropId || crop.id,1)) {
    showGoldExchangeDialog(ui);
    return;
  }
  const added = InventorySystem.getInstance().addItem(crop.id, 1);
  if (!added && crop.id === "chickenCoop") {
    gm.addGold(price,"采购");
    ui.toast("鸡舍未放入背包，金币已退回");
    return;
  }
  if (added && crop.isCrop) gm.advanceGuide("buy");
  const rewardAnimated = startWorld
    ? animateRewardsToInventory(
        ui,
        [{ icon: crop.id, iconType: "item", count: 1 }],
        startWorld,
      )
    : false;
  if (!rewardAnimated) ui.toast(`购买 ${ui.itemName(crop.id)} x1`);
}


export function getSeedBuyPrice(_ui: any, crop: ItemDef): number {
  if (crop.buyPrice !== undefined) return crop.buyPrice;
  const fixedPrices: Record<string, number> = {
    speedTicket: 120,
    cropSpeedTicket: 100,
    pastureSpeedTicket: 100,
    doubleHarvestCard: 280,
    goldBoostCard: 280,
    universalSeed: 180,
    makeUpSignInCard: 200,
    greenhouseCard: 30,
    fourSeasonGreenhouse: 8000,
  };
  if (fixedPrices[crop.id] !== undefined) return fixedPrices[crop.id];
  return Math.max(crop.sellPrice, Math.ceil(crop.sellPrice * 1.2));
}


export function useInventoryTool(ui: any, slotIndex: number) {
  const slot = InventorySystem.getInstance().slots[slotIndex];
  const item = slot ? getItem(slot.itemId) : undefined;
  if (!item || item.category !== ItemCategory.TOOL) return;
  if (item.id === "greenhouseCard") {
    ui.toast("点农田空地，选择标记“需卡”的反季种子后确认使用");
    return;
  }
  if (item.id === "speedTicket") {
    ui.showPanel("craft");
    ui.toast(
      CraftSystem.getInstance().getActiveCraftCount() > 0
        ? "请在制作队列中选择加速"
        : "开始合成后可在制作队列中使用合成加速券",
    );
    return;
  }
  if (item.id === "pastureSpeedTicket") {
    ui.toast("请在牛棚、鸡舍、蜂窝或水井的生产加速面板使用牧场加速券");
    return;
  }
  if (item.id === "cropSpeedTicket") {
    ui.toast("请点击生长中的农作物使用农作物加速券");
    return;
  }
  if (item.id === "makeUpSignInCard") {
    ui.showPanel("signIn");
    ui.toast(
      GameManager.getInstance().getMissedDailySignInDay()
        ? "点击签到摘要右侧的补签按钮使用补签卡"
        : "当前没有需要补签的日期",
    );
    return;
  }
  if (!item.useFromBag) return;
  ui.showDialog(item.name, { itemId: item.id, held: slot.count, summary: [], detail: item.description }, [
    { text: "取消", skin: "neutral", cb: () => {} },
    {
      text: "使用", skin: "confirm",
      cb: () => {
        const result = GameManager.getInstance().useTool(item.id);
        ui.toast(result || "当前无法使用");
        if (ui.panels.craft?.active) ui.refreshCraftPanelDynamicSections();
      },
    },
  ]);
}


export function useSpecialItem(ui: any, slotIndex: number) {
  const inv = InventorySystem.getInstance();
  const slot = inv.slots[slotIndex];
  const item = slot && getItem(slot.itemId);
  if (!item?.bagAction || slot.count < 1) return;
  const gm = GameManager.getInstance();
  const actions: Record<string, () => string | null> = {
    mysteryBox: () => gm.openMysteryBox(slotIndex),
    luckyStar: () => gm.useLuckyStar(slotIndex),
    jade: () => gm.exchangeJade(slotIndex),
  };
  const use = actions[item.id];
  if (!use) return;
  let closed = false;
  ui.showDialog(item.name, { itemId: item.id, held: slot.count, summary: [], detail: item.description }, [
    { text: "取消", skin: "neutral", cb: () => { closed = true; } },
    {
      text: item.bagAction, skin: "confirm",
      cb: () => {
        if (closed) return;
        closed = true;
        if (inv.slots[slotIndex] !== slot) return ui.toast("背包已变化，请重新选择");
        const result = inv.runBatch(use);
        ui.toast(result || item.name + "数量不足");
      },
    },
  ]);
}
