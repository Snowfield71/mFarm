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
import { getAllRecipes, getRecipe, RecipeDef } from "../../../config/RecipeConfig";
import { isSeasonAllowed } from "../../../config/SeasonConfig";
import {
  bindTaskStylePressFeedback,
  drawCatalogStyleProgress,
  drawTaskStyleCloseGlyph,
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



export const CATALOG_CATEGORY_ORDER = new Map<ItemCategory, number>([
  [ItemCategory.CROP, 0],
  [ItemCategory.PROCESSED, 1],
  [ItemCategory.FOOD, 2],
  [ItemCategory.BUILDING, 3],
  [ItemCategory.DECORATION, 4],
  [ItemCategory.TOOL, 5],
  [ItemCategory.SPECIAL, 6],
  [ItemCategory.AD_REWARD, 7],
]);


export const CATALOG_CONFIG_ORDER = new Map<string, number>(
  Object.keys(ITEM_DB).map((id, index) => [id, index]),
);


export const CATALOG_CROP_ORDER = new Map<string, number>(
  Object.keys(ITEM_DB)
    .map((id) => ITEM_DB[id])
    .filter((item) => item.category === ItemCategory.CROP && !item.isCrop)
    .map((item, index) => [item.id, index]),
);


export function compareCatalogItems(a: ItemDef, b: ItemDef): number {
  const categoryA = CATALOG_CATEGORY_ORDER.get(a.category) ?? 99;
  const categoryB = CATALOG_CATEGORY_ORDER.get(b.category) ?? 99;
  if (categoryA !== categoryB) return categoryA - categoryB;

  if (a.category === ItemCategory.CROP && b.category === ItemCategory.CROP) {
    const cropA = a.isCrop ? a.cropId || a.id : a.id;
    const cropB = b.isCrop ? b.cropId || b.id : b.id;
    const cropOrderA = CATALOG_CROP_ORDER.get(cropA) ?? 999;
    const cropOrderB = CATALOG_CROP_ORDER.get(cropB) ?? 999;
    if (cropOrderA !== cropOrderB) return cropOrderA - cropOrderB;
    // Keep each harvested crop immediately before its matching seed bag.
    if (!!a.isCrop !== !!b.isCrop) return a.isCrop ? 1 : -1;
  }

  if (a.unlockLevel !== b.unlockLevel) return a.unlockLevel - b.unlockLevel;
  if (a.rarity !== b.rarity) return a.rarity - b.rarity;
  return (
    (CATALOG_CONFIG_ORDER.get(a.id) ?? 9999) -
    (CATALOG_CONFIG_ORDER.get(b.id) ?? 9999)
  );
}


// Only panel entry starts a reveal. Refreshes and page turns keep the same overlay.
export function showCatalogDiscoveries(ui: any) {
  const gm = GameManager.getInstance();
  const panel: Node = ui.panels.quest;
  if (panel.getChildByName("CatalogReveal") || !gm.catalogPending.length) return;
  const ids = gm.catalogPending.slice();
  if (gm.guideStep?.action === "catalog") {
    for (const id of ["wheat","flour"]) {
      const index = ids.indexOf(id);
      if (index >= 0) ids.unshift(...ids.splice(index,1));
    }
  }
  const overlay = new Node("CatalogReveal");
  const {width,height} = view.getVisibleSize();
  // The book sits below the HUD. The dimmer and its touch rect belong at screen center.
  overlay.setPosition(-panel.position.x,-panel.position.y);
  overlay.addComponent(UITransform).setContentSize(width,height);
  // Keep the live book intact, without its old title, counters or icons behind the reveal.
  const body = panel.getChildByName("Body");
  if (body) body.active = false;
  drawPanelImageBackground(ui,overlay,"catalogBg","RevealBackground");
  const dim = new Node("RevealShade");
  overlay.addChild(dim);
  const shade = dim.addComponent(Graphics);
  shade.fillColor = new Color(28,15,6,187);
  shade.rect(-width/2,-height/2,width,height);
  shade.fill();
  panel.addChild(overlay);
  const cream = new Color(255,244,199);
  overlay.addChild(ui.makeLabel("图鉴新收录",24,cream,true,0,222,300,40));
  const hint = ui.makeLabel("",15,cream,true,0,-199,310,40);
  hint.name = "ContinueDiscoveries";
  overlay.addChild(hint);
  const skip = ui.makeLabel("全部已读",14,cream,true,0,-241,142,40);
  skip.name = "ReadAllDiscoveries";
  overlay.addChild(skip);
  // Button consumes TOUCH_END. Its own click event does not rely on bubbling.
  hint.addComponent(Button).node.on(Button.EventType.CLICK,()=>advance(false));
  skip.addComponent(Button).node.on(Button.EventType.CLICK,()=>advance(true));
  let queued: boolean | undefined;
  let closed = false;
  let group: Node;
  let batch: string[];
  let ready = false;
  function present() {
    ready = false;
    batch = ids.splice(0,4);
    skip.active = ids.length > 0;
    const twoRows = batch.length > 2;
    group = new Node("NewCards");
    overlay.addChild(group);
    const single = batch.length === 1;
    const w = single ? 156 : 108;
    const h = w*4/3;
    batch.forEach((id,i) => {
      const card = new Node("NewCard_"+id);
      group.addChild(card);
      card.addComponent(UITransform).setContentSize(w,h);
      card.setPosition(single || (batch.length===3 && i===2) ? 0 : i%2 ? 64 : -64,
        !twoRows ? 0 : i<2 ? 80 : -80);
      ui.applyUiIcon("catalogUnlockCard",card);
      const icon = ui.createItemIcon(id,Math.round(w*.68),true);
      icon.setPosition(0,h*.15);
      card.addChild(icon);
      const name = ui.makeLabel(ui.itemName(id),single?21:15,new Color(88,45,24),true,0,-h*.335,w*.82,h*.17);
      const label = name.getComponent(Label)!;
      label.enableWrapText = false;
      label.overflow = Label.Overflow.SHRINK;
      card.addChild(name);
      const opacity = card.addComponent(UIOpacity);
      opacity.opacity = 0;
      tween(opacity).delay(i*.14).to(.24,{opacity:255},{easing:"quadOut"})
        .call(()=>{
          if (closed || i !== batch.length-1) return;
          ready = true;
          if (queued !== undefined) {
            const all = queued;
            queued = undefined;
            advance(all);
          }
        }).start();
    });
    // Four clusters for the whole layout, not four more on every card.
    const edgeX = single ? 92 : 132, edgeY = twoRows ? 162 : h/2+10;
    for (let k=0;k<4;k++) {
      const stars = new Node("Stars"+k);
      stars.addComponent(UITransform).setContentSize(40,40);
      const sx = (k%2?1:-1)*(batch.length===3 && k>=2 ? 68 : edgeX);
      stars.setPosition(sx,(k<2?1:-1)*edgeY);
      group.addChild(stars);
      ui.applyUiIcon("catalogStars"+k,stars);
      const light = stars.addComponent(UIOpacity);
      light.opacity = 0;
      const period = .63 + k*.08;
      tween(stars).bindNodeState(true).delay(.14*(batch.length-1)+.18+k*.11)
        .repeatForever(tween<Node>()
          .to(period,{}, {onUpdate:(_,r)=>{light.opacity=Math.round(255*r);}})
          .to(period,{}, {onUpdate:(_,r)=>{light.opacity=Math.round(255*(1-r));}})
        ).start();
    }
    hint.getComponent(Label)!.string = ids.length ? "点击继续查看　还有 "+ids.length+" 件" : "点击继续";
  }
  function advance(all: boolean) {
    if (closed || !overlay.isValid) return;
    if (!ready) {
      // A tap during the staggered entrance advances once, not once per tap.
      if (queued === undefined) queued = all;
      return;
    }
    ready = false;
    // Only acknowledge the snapshot shown on entry, not items earned meanwhile.
    gm.acknowledgeCatalog(all ? batch.concat(ids) : batch);
    group.active = false;
    if (!all && ids.length) {
      group.removeFromParent();
      group.destroy();
      present();
    } else {
      closed = true;
      const current = panel.getChildByName("Body");
      if (current) current.active = true;
      overlay.active = false;
      overlay.removeFromParent();
      overlay.destroy();
    }
  }
  overlay.addComponent(Button).node.on(Button.EventType.CLICK,()=>advance(false));
  present();
}

export function renderQuestPanel(ui: any, _enterDirection = 0) {
  const panel = ui.panels.quest!;
  const body = ui.clearPanelBody(panel);
  const gm = GameManager.getInstance();
  clearCatalogPanelChrome(panel);
  body.getComponent(UITransform)!.setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  const close = panel.getChildByName("Close");
  if (close) close.active = false;

  const items: ItemDef[] = [];
  for (const id in ITEM_DB) {
    if (Object.prototype.hasOwnProperty.call(ITEM_DB, id))
      items.push(ITEM_DB[id]);
  }
  items.sort(compareCatalogItems);

  const progress = gm.getCatalogProgress();
  ui.catalogRenderedUnlocked = progress.unlocked;
  const pageSize = 9;
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const previousCatalogPage = Number.isInteger(ui.catalogRenderedPage)
    ? ui.catalogRenderedPage
    : ui.catalogPage || 0;
  ui.catalogPage = Math.max(0, Math.min(pageCount - 1, ui.catalogPage || 0));

  drawCatalogBackground(ui, body, ui.catalogPage, previousCatalogPage);
  drawRibbonTitle(ui, body, "物品图鉴");

  const pageItems = items.slice(
    ui.catalogPage * pageSize,
    ui.catalogPage * pageSize + pageSize,
  );
  pageItems.forEach((item, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const card = createCatalogCard(ui, gm, item);
    card.setPosition(CATALOG_CARD_COLUMN_X[col], CATALOG_CARD_ROW_Y[row]);
    body.addChild(card);
  });

  drawCatalogProgress(
    ui,
    body,
    progress.unlocked,
    progress.total,
    ui.catalogPage,
    pageCount,
    previousCatalogPage,
  );
  ui.catalogRenderedPage = ui.catalogPage;
  createCatalogCloseHitArea(ui, panel, body);
  createCatalogPageTurnHitArea(ui, body, ui.catalogPage, pageCount);
  const reveal = panel.getChildByName("CatalogReveal");
  if (reveal) {
    body.active = false;
    reveal.setSiblingIndex(panel.children.length-1);
  }
}


export function clearCatalogPanelChrome(panel: Node) {
  const graphics = panel.getComponents(Graphics);
  graphics.forEach((g) => g.clear());
}


export function drawCatalogBackground(
  ui: any,
  body: Node,
  pageIndex: number,
  previousPageIndex: number,
) {
  drawPanelImageBackground(ui, body, "catalogBg", "CatalogImageBackground");
  if (pageIndex <= 0) return;
  const arrow = drawCatalogPrevArrow(body);
  if (previousPageIndex !== 0) return;
  arrow.active = false;
  ui.scheduleOnce(() => {
    if (!body.isValid || !arrow.isValid) return;
    arrow.active = true;
    arrow.setScale(new Vec3(0.72, 0.72, 1));
    tween(arrow).to(0.12, { scale: Vec3.ONE }, { easing: "backOut" }).start();
  }, 0.25);
}


export function drawCommonPanelBackground(ui: any, body: Node) {
  drawPanelImageBackground(ui, body, "panelBg", "CommonPanelImageBackground");
}


export const CATALOG_BACKGROUND_IMAGE_WIDTH = Design.WIDTH + 10;

export const CATALOG_BACKGROUND_IMAGE_HEIGHT = 540;

export const CATALOG_BACKGROUND_IMAGE_X = 0;

export const CATALOG_BACKGROUND_IMAGE_Y = 0;

export const CATALOG_CARD_COLUMN_X = [-111, -1, 109] as const;

export const CATALOG_CARD_ROW_Y = [107, -32, -171] as const;

export const CATALOG_ICON_Y = 20;

export const CATALOG_NAME_Y = -45;


export function drawPanelImageBackground(
  ui: any,
  body: Node,
  iconName: string,
  nodeName: string,
) {
  const bg = new Node(nodeName);
  bg.addComponent(UITransform).setContentSize(
    CATALOG_BACKGROUND_IMAGE_WIDTH,
    CATALOG_BACKGROUND_IMAGE_HEIGHT,
  );
  bg.setPosition(CATALOG_BACKGROUND_IMAGE_X, CATALOG_BACKGROUND_IMAGE_Y);
  ui.applyUiIcon(iconName, bg);
  body.addChild(bg);
}


export function drawRibbonTitle(
  ui: any,
  parent: Node,
  title: string,
  x = 0,
  y = 228,
  width = 210,
  height = 48,
) {
  const root = new Node("RibbonTitle");
  root.setPosition(x, y);
  root.addComponent(UITransform).setContentSize(width, height);

  const shadow = ui.makeLabel(
    title,
    30,
    new Color(86, 40, 24, 150),
    true,
    2,
    -3,
    width,
    height,
  );
  shadow.getComponent(Label)!.lineHeight = 36;
  root.addChild(shadow);

  const label = ui.makeLabel(
    title,
    30,
    new Color(88, 45, 24),
    true,
    0,
    0,
    width,
    height,
  );
  const labelComp = label.getComponent(Label)!;
  labelComp.horizontalAlign = Label.HorizontalAlign.CENTER;
  labelComp.verticalAlign = Label.VerticalAlign.CENTER;
  labelComp.lineHeight = 36;
  const outline = label.addComponent(LabelOutline);
  outline.color = new Color(255, 246, 225, 255);
  outline.width = 4;
  root.addChild(label);

  parent.addChild(root);
  return root;
}


export const CATALOG_PREV_ARROW_X = -104;

export const CATALOG_PREV_ARROW_Y = -251;

export const CATALOG_PROGRESS_X = 7;

export const CATALOG_HOME_PROGRESS_X = -21;

export const CATALOG_PROGRESS_WIDTH = 148;

export const CATALOG_HOME_PROGRESS_WIDTH = 204;

export const CATALOG_PROGRESS_TEXT_X = 111;


export function drawCatalogPrevArrow(body: Node): Node {
  const arrow = new Node("CatalogPrevPageArrow");
  arrow.setPosition(CATALOG_PREV_ARROW_X, CATALOG_PREV_ARROW_Y);
  const g = arrow.addComponent(Graphics);
  g.fillColor = new Color(255, 182, 79, 255);
  g.strokeColor = new Color(132, 72, 32, 255);
  g.lineWidth = 2.4;
  g.moveTo(-18, 0);
  g.quadraticCurveTo(-18, 2, -16, 4);
  g.lineTo(-7, 13);
  g.quadraticCurveTo(-5, 15, -3, 14);
  g.quadraticCurveTo(-1, 13, -1, 10);
  g.lineTo(-1, 6);
  g.lineTo(15, 6);
  g.quadraticCurveTo(19, 6, 19, 2);
  g.lineTo(19, -2);
  g.quadraticCurveTo(19, -6, 15, -6);
  g.lineTo(-1, -6);
  g.lineTo(-1, -10);
  g.quadraticCurveTo(-1, -13, -3, -14);
  g.quadraticCurveTo(-5, -15, -7, -13);
  g.lineTo(-16, -4);
  g.quadraticCurveTo(-18, -2, -18, 0);
  g.close();
  g.fill();
  g.stroke();
  body.addChild(arrow);
  return arrow;
}


// 192-high dialog, 50-high button: keep 20 px below the hit area.
const CATALOG_ACTION_Y = -51;
const catalogLevels = new WeakMap<Node, () => void>();
export function refreshCatalogLevel(ui: any) {
  const body: Node | undefined = ui.panels.quest?.getChildByName("Body");
  body?.children.forEach(card => catalogLevels.get(card)?.());
}

const updateHint = new WeakMap<Node, () => void>();

export function refreshCatalogHints(ui: any) {
  const panel = ui.panels.quest;
  if (!panel?.active) return;
  const body: Node | undefined = panel.getChildByName("Body");
  body?.children.forEach(card => updateHint.get(card)?.());
}

// Decoration only: the full card remains the touch target.
function mountCatalogHint(card: Node, gm: GameManager, id: string) {
  const hint = new Node("GrowthHint");
  hint.setPosition(36, 53);
  hint.addComponent(UITransform).setContentSize(20, 20);
  card.addChild(hint);
  const g = hint.addComponent(Graphics);
  let previous: boolean | undefined;
  const refresh = () => {
    const info = gm.facilityInfo(id);
    const ready = !!info?.placed && info.level < 5 && gm.gold >= info.cost &&
      InventorySystem.getInstance().hasItems(info.material, info.amount);
    if (previous === ready) return;
    previous = ready;
    g.clear();
    const ink = ready ? new Color(56, 100, 44) : new Color(168, 96, 33);
    g.fillColor = ready ? new Color(132, 187, 57) : new Color(255, 241, 191);
    g.strokeColor = ink;
    g.lineWidth = 1.5;
    g.circle(0, 0, 9);
    g.fill();
    g.circle(0, 0, 9);
    g.stroke();
    if (ready) {
      g.strokeColor = Color.WHITE;
      g.lineWidth = 2.3;
      g.moveTo(-4, 0);
      g.lineTo(0, 4);
      g.lineTo(4, 0);
      g.moveTo(0, 4);
      g.lineTo(0, -5);
      g.stroke();
    } else {
      g.fillColor = ink;
      g.circle(0, 3.6, 1.25);
      g.fill();
      g.rect(-1, -4.5, 2, 6);
      g.fill();
    }
  };
  refresh();
  if (gm.facilityInfo(id)) updateHint.set(card, refresh);
  return refresh;
}

export function createCatalogCard(ui: any, gm: GameManager, item: ItemDef): Node {
  const discovered = gm.hasDiscoveredItem(item.id);
  const displayUnlockLevel = item.unlockLevel;
  // An item earned early is already discovered, regardless of shop level.
  const levelUnlocked = discovered || displayUnlockLevel <= gm.playerLevel;
  const card = new Node(`CatalogCard_${item.id}`);
  card.addComponent(UITransform).setContentSize(100, 132);

  const icon = ui.createItemIcon(item.id, item.id === "pasta" ? 64 : 70, true);
  const iconOffsetX =
    item.id === "pasta"
      ? 3
      : item.id === "palmTree" || item.id === "fence"
        ? 3
        : 0;
  icon.setPosition(iconOffsetX, CATALOG_ICON_Y);
  if (!discovered) {
    const opacity = icon.addComponent(UIOpacity);
    opacity.opacity = levelUnlocked ? 120 : 72;
  }
  card.addChild(icon);

  const name = ui.makeLabel(
    ui.itemName(item.id),
    15,
    new Color(88, 45, 24),
    true,
    0,
    CATALOG_NAME_Y,
    96,
    24,
  );
  const nameLabel = name.getComponent(Label)!;
  nameLabel.enableWrapText = false;
  nameLabel.overflow = Label.Overflow.SHRINK;
  nameLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
  nameLabel.verticalAlign = Label.VerticalAlign.CENTER;
  nameLabel.lineHeight = 18;
  card.addChild(name);

  if (!discovered || !levelUnlocked) {
    const lockFrame = getCatalogLockFrame();
    const lock = new Node("LockShade");
    lock.addComponent(UITransform).setContentSize(lockFrame.w, lockFrame.h);
    lock.setPosition(lockFrame.x, lockFrame.y);
    fillRoundRect(lock, lockFrame.w, lockFrame.h, 9, new Color(80, 68, 54, 38));
    {
      const badge =
        ui.makeLabel(
          `Lv.${displayUnlockLevel}`,
          11,
          new Color(255, 248, 218),
          true,
          0,
          0,
          46,
          16,
        );
      badge.active = !levelUnlocked;
      lock.addChild(badge);
      catalogLevels.set(card, () => {
        const locked = displayUnlockLevel > gm.playerLevel;
        if (badge.active === locked) return;
        badge.active = locked;
        icon.getComponent(UIOpacity)!.opacity = locked ? 72 : 120;
      });
    }
    card.addChild(lock);
  }

  // Collectible records and shared building upgrades live on the existing card.
  const crop = item.category === ItemCategory.CROP && !item.isCrop &&
    getPlantableCrops().some(seed => seed.cropId === item.id);
  const facility = gm.facilityInfo(item.id);
  if (discovered && (crop || facility || item.bagAction)) {
    const refresh = mountCatalogHint(card, gm, item.id);
    card.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => {
      const close = { text: "知道了", buttonY: CATALOG_ACTION_Y, skin: "neutral", cb: () => {} };
      const info = gm.facilityInfo(item.id);
      if (info) {
        const title = item.name + " Lv." + info.level;
        if (!info.placed || info.level >= 5) {
          ui.showDialog(title, "同类建筑共享增产 " + info.bonus + "%\n" +
            (info.level >= 5 ? "已满级" : "先到牧场放置该建筑"), [close]);
          return;
        }
        const material = ui.itemName(info.material);
        const owned = InventorySystem.getInstance().getItemCount(info.material);
        ui.showDialog(title, "同类增产 " + info.bonus + "% → " + (info.bonus + 5) +
          "%\n" + info.cost + " 金币 · " + material + " " + owned + "/" + info.amount, [
          { text: "取消", buttonY: CATALOG_ACTION_Y, skin: "neutral", cb: () => {} },
          { text: "升级", buttonY: CATALOG_ACTION_Y, skin: "confirm", cb: () => {
            if (!gm.upgradeFacility(item.id, info.level)) {
              ui.toast("请检查金币、背包材料和建筑状态");
              return;
            }
            if (card.isValid) refresh();
            ui.toast(item.name + "已升至 Lv." + (info.level + 1));
          } },
        ]);
      } else if (crop) {
        const rec = gm.cropRecord(item.id);
        const market = () => {
          const offers = gm.marketOffers();
          const text = Object.keys(offers).map(id => ui.itemName(id) + " +" + offers[id] + "%");
          ui.showDialog("今日行情 · 直卖", text.slice(0, 2).join("　") + "\n" + (text[2] || "") + "　零点更新", [close]);
        };
        ui.showDialog(item.name + " · " + rec.title,
          "收获 " + rec.count + (rec.next ? "/" + rec.next : " · 满级") + "　最高 " + rec.best +
          "\n当季和熟练度提高优质率", [close,
          { text: "今日行情", buttonY: CATALOG_ACTION_Y, skin: "confirm", cb: market },
        ]);
      } else {
        const seal = gm.sealInfo(item.id);
        if (!seal) return;
        const rate = item.id === "jade" ? "0.01%" : item.id === "mysteryBox" ? "0.1%" : "0.5%";
        const collect = () => {
          ui.showDialog(seal.name + " · " + gm.sealCount + "/3",
            "消耗1个" + item.name + "，永久收藏\n集齐三枚解锁「奇珍鉴赏家」", [
              { text: "取消", buttonY: CATALOG_ACTION_Y, skin: "neutral", cb: () => {} },
              { text: "确认兑换", buttonY: CATALOG_ACTION_Y, skin: "confirm", cb: () => {
                ui.toast(gm.exchangeSeal(item.id) ? "已收藏" + seal.name : "已收藏或背包数量不足");
              } },
            ]);
        };
        const action = { text: "兑换印记", buttonY: CATALOG_ACTION_Y, skin: "confirm", cb: collect };
        ui.showDialog(item.name + " · 掉落 " + gm.dropCount(item.id) + " 次",
          "农田每180秒基础概率 " + rate + "\n背包可" + item.bagAction + " · " +
          (seal.owned ? seal.name + "已收藏" : "印记 " + gm.sealCount + "/3"),
          seal.owned ? [close] : [close, action]);
      }
    });
  }
  return card;
}


export function getCatalogLockFrame() {
  return {
    w: 96,
    h: 128,
    x: 0,
    y: 0,
  };
}


export function drawCatalogProgress(
  ui: any,
  body: Node,
  unlocked: number,
  total: number,
  pageIndex: number,
  _pageCount: number,
  previousPageIndex: number,
) {
  const ratio = total > 0 ? Math.max(0, Math.min(1, unlocked / total)) : 0;
  const isHomePage = pageIndex === 0;
  const trackW = isHomePage
    ? CATALOG_HOME_PROGRESS_WIDTH
    : CATALOG_PROGRESS_WIDTH;
  const trackX = isHomePage ? CATALOG_HOME_PROGRESS_X : CATALOG_PROGRESS_X;
  const track = new Node("CatalogProgressTrack");
  drawCatalogStyleProgress(
    track,
    trackW,
    ratio,
    "gold",
  );
  body.addChild(track);
  const previousWasHome = previousPageIndex === 0;
  if (previousPageIndex !== pageIndex) {
    const initialW = previousWasHome
      ? CATALOG_HOME_PROGRESS_WIDTH
      : CATALOG_PROGRESS_WIDTH;
    const initialX = previousWasHome
      ? CATALOG_HOME_PROGRESS_X
      : CATALOG_PROGRESS_X;
    track.setPosition(initialX, CATALOG_PREV_ARROW_Y);
    track.setScale(new Vec3(initialW / trackW, 1, 1));
    tween(track)
      .to(
        0.24,
        {
          position: new Vec3(trackX, CATALOG_PREV_ARROW_Y, 0),
          scale: Vec3.ONE,
        },
        { easing: "quadOut" },
      )
      .start();
  } else {
    track.setPosition(trackX, CATALOG_PREV_ARROW_Y);
  }

  body.addChild(
    ui.makeLabel(
      `${unlocked}/${total}`,
      18,
      new Color(88, 45, 24),
      true,
      CATALOG_PROGRESS_TEXT_X,
      CATALOG_PREV_ARROW_Y,
      70,
      24,
    ),
  );
}


export function createCatalogCloseHitArea(ui: any, panel: Node, body: Node) {
  const close = new Node("CatalogCloseHitArea");
  close.addComponent(UITransform).setContentSize(54, 54);
  close.setPosition(148, 212);
  drawTaskStyleCloseGlyph(close.addComponent(Graphics));
  bindCatalogPressFeedback(close);
  close.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    ui.closePanelWithAnimation(panel);
  });
  body.addChild(close);
}


export function createCatalogPageTurnHitArea(
  ui: any,
  body: Node,
  pageIndex: number,
  pageCount: number,
) {
  if (pageIndex > 0) {
    const prev = new Node("CatalogPrevPageHitArea");
    prev.addComponent(UITransform).setContentSize(74, 64);
    prev.setPosition(CATALOG_PREV_ARROW_X, CATALOG_PREV_ARROW_Y);
    const arrow = body.getChildByName("CatalogPrevPageArrow") || prev;
    bindCatalogPressFeedback(prev, arrow);
    prev
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        ui.catalogPage = Math.max(0, pageIndex - 1);
        ui.renderQuestPanel();
      });
    body.addChild(prev);
  }

  if (pageCount > 1 && pageIndex < pageCount - 1) {
    const next = new Node("CatalogNextPageHitArea");
    next.addComponent(UITransform).setContentSize(74, 64);
    next.setPosition(168, -228);
    next
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
        if (pageIndex >= pageCount - 1) return;
        ui.catalogPage = Math.min(pageCount - 1, pageIndex + 1);
        ui.renderQuestPanel();
      });
    body.addChild(next);
  } else if (pageCount > 1) {
    const nextBlocker = new Node("CatalogNextPageBlocker");
    nextBlocker.addComponent(UITransform).setContentSize(74, 64);
    nextBlocker.setPosition(168, -228);
    nextBlocker
      .addComponent(Button)
      .node.on(Node.EventType.TOUCH_END, (event: any) => {
        event?.stopPropagation?.();
      });
    body.addChild(nextBlocker);
  }
}


export function bindCatalogPressFeedback(hitArea: Node, visual: Node = hitArea) {
  bindTaskStylePressFeedback(hitArea, visual);
}


export function setupCategoryTabVisual(icon: Node, label: Node, selected: boolean) {
  const targetScale = selected ? 1.08 : 1;
  const targetOpacity = selected ? 255 : 205;
  const iconOpacity =
    icon.getComponent(UIOpacity) || icon.addComponent(UIOpacity);
  const labelOpacity =
    label.getComponent(UIOpacity) || label.addComponent(UIOpacity);
  iconOpacity.opacity = targetOpacity;
  labelOpacity.opacity = targetOpacity;

  if (!selected) {
    icon.setScale(new Vec3(1, 1, 1));
    label.setScale(new Vec3(1, 1, 1));
    return;
  }

  icon.setScale(new Vec3(0.94, 0.94, 1));
  label.setScale(new Vec3(0.94, 0.94, 1));
  tween(icon)
    .to(
      0.18,
      { scale: new Vec3(targetScale, targetScale, 1) },
      { easing: "backOut" },
    )
    .start();
  tween(label)
    .to(
      0.18,
      { scale: new Vec3(targetScale, targetScale, 1) },
      { easing: "backOut" },
    )
    .start();
}


export function bindCategoryTabPressFeedback(
  hitArea: Node,
  icon: Node,
  label: Node,
  selected: boolean,
) {
  const targetScale = selected ? 1.08 : 1;
  const pressScale = targetScale * 0.9;
  const animateScale = (scale: number, duration: number, easing: any) => {
    for (const visual of [icon, label]) {
      if (!visual.isValid) continue;
      tween(visual).stop();
      tween(visual)
        .to(duration, { scale: new Vec3(scale, scale, 1) }, { easing })
        .start();
    }
  };
  hitArea.on(Node.EventType.TOUCH_START, () => {
    animateScale(pressScale, 0.06, "quadOut");
  });
  const restore = () => animateScale(targetScale, 0.14, "backOut");
  hitArea.on(Node.EventType.TOUCH_END, restore);
  hitArea.on(Node.EventType.TOUCH_CANCEL, restore);
}
