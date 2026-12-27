import { createFarmBuildingRoomTitle, attachSceneCloseArt,
  FARM_BUILDING_DIALOG_CLOSE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE,
  FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT,
  FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y,
  interiorSourceXToDialog, interiorSourceYToDialog } from "../farm/MainUILandShared";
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
import { showCropMaturityDialog } from "../farm/MainUICropSpeedUp";
import { pastryPose } from "./WorkshopPlayer";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { CraftSystem } from "../../../systems/CraftSystem";
import { WORKSHOPS, getRecipe, RecipeDef } from "../../../config/RecipeConfig";
import { setImageProgress, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import { bindCatalogPressFeedback, clearCatalogPanelChrome } from "./MainUICatalogPanel";

type Workshop = typeof WORKSHOPS[number];
type Job = ReturnType<CraftSystem["getAllActiveCrafts"]>[number];

function claimWorkshop(ui: any, index: number, source: Node) {
  const origin = source.worldPosition.clone();
  const products = CraftSystem.getInstance().collectReady(index);
  if (!products) return ui.toast("请检查背包空间");
  const flown = animateRewardsToInventory(ui, products.map(p => ({
    icon: p.itemId, iconType: "item" as const, count: p.count,
  })), origin);
  if (!flown) ui.toast(products.map(p => ui.itemName(p.itemId) + " ×" + p.count).join("、"));
}

function goWorkshop(ui: any, index: number, recipeId?: string) {
  if (ui.workshopIndex !== index) {
    ui.selectedCraftRecipeId = WORKSHOPS[index]?.recipes[0].id;
  }
  if (recipeId) {
    ui.selectedCraftRecipeId = recipeId;
    // Ingredient recipes may live in this same room. Reposition its strip too.
    const old = ui.panels.craft.getChildByName("Body");
    if (old) old.workshopKey = undefined;
  }
  ui.workshopIndex = index;
  ui.panels.craft.active = true;
  ui.workshopPage = "room";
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
  action: () => void, width = 82, height = 38) {
  const hit = place(parent, name, x, y, width, height);
  const visual = new Node(name + "Visual");
  setTextButtonVisual(ui, visual, "amber", title, width, height, 13);
  hit.addChild(visual);
  bindCatalogPressFeedback(hit, visual);
  tapWorkshop(hit, action);
  return visual;
}

function caption(ui: any, parent: Node, text: string, x: number, y: number, w: number, size = 12): Label {
  const n = ui.makeLabel(text || "0", size, new Color(91, 50, 26), true, x, y, w, size + 7);
  const label = n.getComponent(Label)!;
  label.enableWrapText = false;
  label.overflow = Label.Overflow.SHRINK;
  n.getComponent(UITransform)!.setContentSize(w, size + 7);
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
  ui.showDialog("购买" + shop.name + "蓝图", "花费 " + shop.price + " 金币扩建地块并永久开放？\n购买后剩余 " + (gm.gold - shop.price) + " 金币", [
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
    const building = place(site, "Building", 0, 3, 72, 72);
    ui.applyUiIcon("workshop" + index, building);
    let expanded: boolean | undefined;
    const paintPad = () => {
      if (padSeason) ui.applyUiIcon((expanded ? "workshopPad" : "workshopPlot") + padSeason, pad);
    };
    pads.push(paintPad);
    const plan = caption(ui, site, shop.name, 0, -9, 78, 12);
    const plate = place(site, "Nameplate", 0, -27, 70, 18);
    const title = caption(ui, plate, "", 0, 0, 68, 12);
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
      if (index === 0 && gm.guideStep?.action === "craft") return ui.showPanel("craft");
      goWorkshop(ui, index);
    });
    const collect = place(badge, "Collect", 0, 0, 40, 40);
    tapWorkshop(collect, () => {
      if (claim === undefined || ui.worldSwitching) return;
      claimWorkshop(ui, index, collect);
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
          plan.node.active = plate.active = !expanded;
          paintPad();
        }
        setLine(title, state === 3 ? "Lv." + shop.level + " 开放" :
          state === 4 ? "购买 " + shop.price + "金" : "");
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
  // Keep unused plots aligned to pasture rows. No job or purchase ID until a recipe is assigned.
  for (let index = WORKSHOPS.length; index < 12; index++) {
    const { x, y } = ui.getPasturePosition(index);
    const site = place(body, "ReservedPlot_" + index, x, y, 82, 84);
    const pad = place(site, "Pad", 0, 0, 96, 96);
    pads.push(() => { if (padSeason) ui.applyUiIcon("workshopPlot" + padSeason, pad); });
  }
  function refresh() {
    WORKSHOPS.forEach((shop, index) => {
      const jobs = craft.jobs(shop.index);
      const state = jobs.some(j => j.progress >= 100) ? 0 : jobs.length ? 1 : gm.playerLevel < shop.level ? 3 : craft.ownsWorkshop(index) ? 2 : 4;
      markers[index](jobs, state);
    });
  }
  return refresh;
}


// Bounds in the 752 x 1359 master. Split machines store their resting pose after the loop.
const WORKSHOP_MOTION = [
  [246, 659, 224, 224],
  [244, 586, 404, 320],
  [268, 370, 176, 248],
  [162, 330, 496, 440],
  [218, 424, 292, 464],
  [261, 484, 248, 412],
  [188, 434, 296, 440],
] as const;

export function workshopMotionSpec(index: number) {
  const prefix = index === 0 ? "millMotion" : "workshopMotion" + index + "_";
  // The bakery lights the oven and loads the dough once, then bakes in place.
  const count = index === 3 ? 64 : index === 4 ? 48 : index === 5 ? 24 : index === 2 ? 16 : 32;
  const loopStart = index === 4 ? 32 : index === 1 ? 16 : index === 5 ? 8 : 0;
  const fps = index === 0 ? 16 : index === 1 ? 8 : 12;
  return { rect: WORKSHOP_MOTION[index], prefix, count, loopStart, fps, cols: index === 0 || index === 3 || index === 4 ? 8 : 4 };
}

// Keep loading and removal at 12 fps even for long recipes. The two
// loops between those actions scale with the actual job clock.
function dessertFrame(job: Job, elapsed = job.craftDuration * job.progress / 100) {
  const tick = Math.floor(elapsed * 12);
  const start = Math.floor(job.craftDuration * .4 * 12);
  const end = job.craftDuration * 12 - 16;
  if (tick < start) return tick % 16;
  if (tick >= end) return Math.min(63, 48 + tick - end);
  if (tick < start + 16) return 16 + tick - start;
  const rise = Math.floor((end - start - 16) * .6);
  const baking = tick - start - 16;
  return baking < rise ? 32 + Math.floor(baking * 8 / rise) : 40 + Math.floor((baking - rise) / 2) % 8;
}

function bindWorkshopAnimation(ui: any, room: Node, index: number) {
  const { rect: [x, y, w, h], prefix, count, loopStart, fps } = workshopMotionSpec(index);
  const motion = place(room, "WorkshopMotion", interiorSourceXToDialog(x + w / 2),
    interiorSourceYToDialog(y + h / 2), w * FARM_BUILDING_DIALOG_WIDTH / 752,
    h * FARM_BUILDING_DIALOG_HEIGHT / 1359);
  const split = index !== 0;
  motion.active = split;
  if (split) ui.applyUiIcon(prefix + count, motion);
  let frame = 0;
  let loop: Tween<Node> | undefined;
  let activeId: number | undefined;
  let dessert: Job | undefined;
  let tray: Node | undefined;
  let previous = -1;
  function drawPastry(pose: number) {
    if (!dessert || previous === pose) return;
    previous = pose;
    ui.applyUiIcon(prefix + pose, motion);
    if (pose < 40) {
      if (tray) tray.active = false;
      return;
    }
    if (!tray) {
      const product = getRecipe(dessert.recipeId)!.product;
      tray = place(room, "OvenTray", 0, 0, 1, 1);
      for (let i = 0; i < Math.min(product.count, 2); i++)
        tray.addChild(ui.createItemIcon(product.itemId, 19, false));
    }
    tray.active = true;
    tray.children.forEach((piece, i) => {
      const p = pastryPose(pose, i, tray!.children.length);
      piece.setPosition(interiorSourceXToDialog(p.x), interiorSourceYToDialog(p.y));
      piece.setScale(p.scale, p.scale, 1);
    });
  }
  const advance = () => {
    if (dessert) {
      const elapsed = Math.max(0, (Date.now() - dessert.startTime) / 1000);
      drawPastry(dessertFrame(dessert, Number.isFinite(elapsed) ? elapsed : undefined));
      return;
    }
    ui.applyUiIcon(prefix + frame, motion);
    if (++frame === count) frame = loopStart;
  };
  return (running: boolean, job?: Job) => {
    dessert = index === 3 ? job : undefined;
    if (running === !!loop && activeId === job?.craftId) {
      if (dessert) advance();
      return;
    }
    activeId = job?.craftId;
    previous = -1;
    loop?.stop();
    loop = undefined;
    if (tray) { tray.removeFromParent(); tray.destroy(); tray = undefined; }
    motion.active = running || split;
    if (!running) {
      if (split) ui.applyUiIcon(prefix + count, motion);
      return;
    }
    const elapsed = job ? job.craftDuration * job.progress / 100 : 0;
    frame = index === 4 ? Math.min(loopStart, Math.floor(elapsed * fps)) : 0;
    advance();
    loop = tween(motion).bindNodeState(true)
      .repeatForever(tween<Node>().delay(1 / fps).call(advance)).start();
  };
}

// Only the recipe strip scrolls. Keep the cost, ingredients and action within
// the shared parchment (source y 1046..1292), independent of the room artwork.
// The card and its ingredients share one outline. Compute the shoulders
// in viewport space so the notch follows the card during a drag or inertia.
function drawRecipePanel(g: Graphics, center: number) {
  const edge = 134;
  const l = Math.max(-edge, center - 24), r = Math.min(edge, center + 24);
  const visible = r - l > 2;
  const left = visible ? Math.min(10, (l + edge) / 2) : 10;
  const right = visible ? Math.min(10, (edge - r) / 2) : 10;
  g.clear();
  g.fillColor = new Color(255, 227, 158);
  g.strokeColor = new Color(200, 111, 26);
  g.lineWidth = 2;
  g.moveTo(-edge, -36);
  if (left > 0) {
    g.lineTo(-edge, -left);
    g.quadraticCurveTo(-edge, 0, -edge + left, 0);
  }
  if (visible) {
    const radius = Math.min(11, (r - l) / 2);
    if (left > 0) {
      if (l - left > -edge + left) g.lineTo(l - left, 0);
      g.quadraticCurveTo(l, 0, l, left);
    }
    g.lineTo(l, 47 - radius);
    g.quadraticCurveTo(l, 47, l + radius, 47);
    if (r - radius > l + radius) g.lineTo(r - radius, 47);
    g.quadraticCurveTo(r, 47, r, 47 - radius);
    if (right > 0) {
      g.lineTo(r, right);
      g.quadraticCurveTo(r, 0, r + right, 0);
    }
  }
  if (right > 0) {
    if (!visible || r + right < edge - right) g.lineTo(edge - right, 0);
    g.quadraticCurveTo(edge, 0, edge, -right);
  }
  g.lineTo(edge, -36);
  g.quadraticCurveTo(edge, -47, edge - 11, -47);
  g.lineTo(-edge + 11, -47);
  g.quadraticCurveTo(-edge, -47, -edge, -36);
  g.close();
  g.fill();
  g.stroke();
}

function workshopRecipes(ui: any, room: Node, shop: Workshop, initial: RecipeDef,
  select: (recipe: RecipeDef) => void) {
  const list = shop.recipes;
  const pitch = 57, width = 270;
  const total = Math.max(width, (list.length - 1) * pitch + 50);
  const panel = place(room, "RecipePanel", 0, -217, width, 98).addComponent(Graphics);
  const viewport = place(room, "RecipeStrip", 0, -191, width, 50);
  const offset = Math.min(total - width, Math.max(0, list.indexOf(initial) * pitch + 50 - width));
  const content = place(viewport, "RecipeCards", (total - width) / 2 - offset, 0, total, 50);
  let selected = initial;
  const xAt = (index: number) => 25 + index * pitch - total / 2;
  const redraw = () => drawRecipePanel(panel, content.position.x + xAt(list.indexOf(selected)));
  let scroll: ScrollView | undefined;
  if (total > width) {
    viewport.addComponent(Mask);
    scroll = viewport.addComponent(ScrollView);
    scroll.horizontal = true;
    scroll.vertical = false;
    scroll.elastic = false;
    scroll.cancelInnerEvents = true;
    scroll.content = content;
    viewport.on(ScrollView.EventType.SCROLLING, redraw);
    viewport.on(ScrollView.EventType.SCROLL_ENDED, redraw);
  }
  const cards = list.map((recipe, i) => {
    const cell = place(content, "CraftRecipe_" + recipe.id, xAt(i), 0, 50, 48);
    const face = place(cell, "Card", 0, 0, 46, 42);
    const icon: Node = ui.createItemIcon(recipe.product.itemId, 33, true);
    cell.addChild(icon);
    const quantity = place(cell, "Yield", 12, -13, 22, 13);
    fillRoundRect(quantity, 22, 13, 5, new Color(251,211,127));
    caption(ui, quantity, "×" + recipe.product.count, 0, 0, 21, 10);
    const fade = icon.getComponent(UIOpacity) || icon.addComponent(UIOpacity);
    const level = caption(ui, cell, "Lv." + recipe.requiredLevel, 0, -11, 44, 11);
    const mark = place(cell, "Selected", 17, 14, 15, 15);
    fillRoundRect(mark, 15, 15, 7.5, new Color(229, 110, 16));
    const tick = mark.getComponent(Graphics)!;
    tick.strokeColor = new Color(255, 252, 229);
    tick.lineWidth = 2;
    tick.moveTo(-4, 0); tick.lineTo(-1, -3); tick.lineTo(4, 3); tick.stroke();
    tapWorkshop(cell, () => {
      if (GameManager.getInstance().playerLevel < recipe.requiredLevel) {
        ui.toast(ui.itemName(recipe.product.itemId) + "  Lv." + recipe.requiredLevel + " 解锁");
        return;
      }
      const cx = content.position.x + xAt(i);
      if (scroll && Math.abs(cx) > width / 2 - 25) {
        const target = Math.max(0, Math.min(total - width, i * pitch - (cx > 0 ? width - 50 : 0)));
        scroll.scrollToOffset(new Vec2(target, 0), .16);
      }
      select(recipe);
    });
    return (selected: RecipeDef, playerLevel: number) => {
      const locked = recipe.requiredLevel > playerLevel;
      const active = selected === recipe;
      quantity.active = !locked;
      face.active = !active;
      mark.active = active;
      level.node.active = locked;
      icon.setPosition(locked ? 0 : -2, locked ? 5 : 2);
      fade.opacity = locked ? 90 : 255;
      fillRoundRect(face, 46, 42, 10, new Color(255, 239, 207));
      strokeRoundRect(face, 46, 42, 10, new Color(205, 144, 71), 1.3);
    };
  });
  let previous: RecipeDef | undefined;
  let level = -1;
  return (choice: RecipeDef, next: number) => {
    selected = choice;
    if (previous === selected && level === next) return;
    previous = selected;
    level = next;
    cards.forEach(update => update(selected, next));
    redraw();
  };
}

function workshopSupplyHint(ui: any, itemId: string, required: number) {
  const producer = WORKSHOPS.find(s => s.recipes.some(r => r.product.itemId === itemId));
  const sourceRecipe = producer?.recipes.find(r => r.product.itemId === itemId);
  const buildings: Record<string, string> = {
    milk: "牛棚", egg: "鸡舍", honey: "蜂箱", water: "水井", flower: "花圃",
  };
  const destination = buildings[itemId] ? "pasture" : "farm";
  const source = producer ? producer.name : buildings[itemId] ? "牧场 " + buildings[itemId] : "农场种植";
  const have = InventorySystem.getInstance().getItemCount(itemId);
  const need = Math.max(0, required - have);
  const gm = GameManager.getInstance();
  const locked = producer && !CraftSystem.getInstance().ownsWorkshop(producer.index);
  const limit = sourceRecipe && sourceRecipe.requiredLevel > gm.playerLevel
    ? "Lv." + sourceRecipe.requiredLevel + " 解锁" : locked ? "需先购买工坊蓝图" :
      !producer && destination === "pasture" && !gm.pastureUnlocked ? "牧场尚未解锁" : "";
  const detail = "库存 " + have + " / 需要 " + required + (need ? "，还缺 " + need : "，已备齐") +
    "\n来源：" + source + (limit ? "\n" + limit : "");
  const close = { text: "返回", skin: "neutral", cb: () => {} };
  ui.showDialog(ui.itemName(itemId), detail, limit || ui.workshopPage === "guide" ? [close] : [
    close, { text: producer ? "查看配方" : destination === "pasture" ? "前往牧场" : "前往农场",
      skin: "confirm", cb: () => {
        if (producer && sourceRecipe) {
          goWorkshop(ui, producer.index, sourceRecipe.id);
        } else {
          ui.closePanelWithAnimation(ui.panels.craft);
          if (ui.activeWorld !== destination) ui.switchWorld(destination);
        }
      } },
  ]);
}

// Tabletop contact points on the 752 x 1359 illustrations, measured between the
// back edge and the front bevel. Keep the hit target independent of the art.
function floatProduct(icon: Node, x: number, base: number, high: boolean) {
  const low = new Vec3(x, base + 2, 0);
  const top = new Vec3(x, base + 7, 0);
  icon.setPosition(x, high ? top.y : low.y);
  return tween(icon).bindNodeState(true).repeatForever(
    tween<Node>().to(.8, { position: high ? low : top }, { easing: "sineInOut" })
      .to(.8, { position: high ? top : low }, { easing: "sineInOut" }),
  ).start();
}

const tableCenters = [[610,791],[636,777],[614,778],[609,777],[610,791],[610,791],[609,791]];
// Visible bottom as a percentage of the full item PNG. All remaining
// jars, glasses and upright products share the standard 8% bottom margin.
const productBases: Record<string, number> = {
  winterRoastPlatter: 79,
  butter: 81, autumnVegSoup: 81, cabbageRoll: 81,
  kaleSalad: 83,
  cornFlakes: 84, gingerVegStew: 84, garlicWinterRoll: 84,
  croissant: 85, applePie: 85, pasta: 85, greenEnergyBowl: 85, roastedBrusselsSprouts: 85,
  eggTart: 86, beetrootSalad: 86, turnipSoup: 86,
  cheese: 87, pie: 87, friedEgg: 87, leekSoup: 87,
  donut: 88, eggSandwich: 88, broccoliCheeseSoup: 88, gingerTea: 88,
  butterToast: 89, cookie: 89, carrotPuree: 89,
  cereal: 90, bread: 90, baguette: 90,
  honeyToast: 91, jamToast: 91, garlicBread: 91,
};

function setTableProduct(ui: any, output: Node, shop: Workshop, itemId: string, count: number, nextItem?: string) {
  const rear = count > 1 ? itemId : nextItem;
  const drink = shop.index === 6 || itemId === "ketchup";
  const plate = shop.index === 1 || shop.index === 2 || shop.index === 3 ||
    itemId === "friedEgg" || itemId === "eggSandwich";
  const size = rear ? 36 : plate ? 44 : drink ? 40 : 45;
  const radius = rear ? 26 : drink ? 18 : plate ? 23 : 22;
  const surface = place(output, "TableContact", 0, 0, 60, 16).addComponent(Graphics);
  function oval(x: number, y: number, rx: number, ry: number, color: Color) {
    surface.fillColor = color;
    surface.ellipse(x, y, rx, ry);
    surface.fill();
  }
  // Rear rim and cast shadow are behind the product. Keep the foot inside
  // the front rim, which occludes the lowest pixel of the illustrated item.
  const dark = new Color(95, 45, 16);
  const light = plate ? new Color(255, 251, 222) : new Color(255, 218, 134);
  oval(2, -2, radius + 3, 5.5, new Color(101, 43, 6, 70));
  oval(0, -1, radius, 5.8, dark);
  oval(0, 0, radius - 1.2, 5, plate ? new Color(230, 180, 117) : new Color(181, 93, 28));
  oval(0, 1, radius - 1, 4.6, light);
  oval(0, 1, radius - 3.5, 3.5, plate ? new Color(237, 204, 159) : new Color(205, 130, 53));
  oval(0, 0, radius - 5, 3, new Color(91, 34, 5, 135));
  function stand(id: string, x: number, foot: number) {
    const icon = ui.createItemIcon(id, size, false);
    output.addChild(icon);
    const loop = floatProduct(icon, x, size * ((productBases[id] || 92) / 100 - .5) + foot, x < 0);
    return { icon, loop };
  }
  if (rear) stand(rear, -9, 0);
  const first = stand(itemId, rear ? 9 : 0, -2);
  const lip = place(output, "ServingRim", 0, 0, 58, 12).addComponent(Graphics);
  lip.moveTo(-radius + 1, 1);
  lip.quadraticCurveTo(0, -5, radius - 1, 1);
  lip.quadraticCurveTo(0, -10, -radius + 1, 1);
  lip.close();
  lip.fillColor = light;
  lip.fill();

  const ticket = place(output, "ReadyTag", 0, -17, 76, 19);
  fillRoundRect(ticket, 76, 19, 8, new Color(255, 243, 194));
  strokeRoundRect(ticket, 76, 19, 8, new Color(133, 68, 18), 1.5);
  const seal = place(ticket, "Done", -29, 0, 13, 13);
  fillRoundRect(seal, 13, 13, 6.5, new Color(83, 148, 49));
  const check = seal.getComponent(Graphics)!;
  check.strokeColor = new Color(255, 255, 235);
  check.lineWidth = 1.8;
  check.moveTo(-3.5, 0); check.lineTo(-1, -2.5); check.lineTo(3.5, 2.5); check.stroke();
  const label = caption(ui, ticket, ui.itemName(itemId) + " ×" + count, 7, 0, 56, 11);
  return { first, label, size, radius };
}

function joinTablePair(ui: any, output: Node, table: ReturnType<typeof setTableProduct>,
                       firstId: string, secondId: string) {
  const first = table.first.icon;
  table.first.loop.stop();
  const second = ui.createItemIcon(secondId, 36, false);
  output.addChild(second);
  second.setSiblingIndex(2);
  const foot = (id: string) => 36 * ((productBases[id] || 92) / 100 - .5);
  const a = foot(firstId), b = foot(secondId) - 2;
  const ratio = 36 / table.size;
  for (const layer of [output.children[0], output.getChildByName("ServingRim")!]) {
    tween(layer).bindNodeState(true).to(.28, { scale: new Vec3(26 / table.radius, 1, 1) }).start();
  }
  tween(first).bindNodeState(true)
    .to(.36, { position: new Vec3(-9, a + 7, 0), scale: new Vec3(ratio, ratio, 1) }, { easing: "sineInOut" })
    .call(() => floatProduct(first, -9, a, true)).start();
  second.setPosition(48, b + 9);
  second.setScale(.55, .55, 1);
  tween(second).bindNodeState(true)
    .to(.16, { position: new Vec3(26, b + 16, 0), scale: new Vec3(.93,.93,1) }, { easing: "sineOut" })
    .to(.20, { position: new Vec3(9, b + 2, 0), scale: new Vec3(1,1,1) }, { easing: "sineInOut" })
    .call(() => floatProduct(second, 9, b, false)).start();
}

function drawWorkshopRoom(ui: any, body: Node, shop: Workshop) {
  const panel = ui.panels.craft;
  const dismiss = () => ui.closePanelWithAnimation(panel);
  const mask = place(body, "WorkshopMask", 0, 0, 0, 0);
  const paint = mask.addComponent(Graphics);
  const layout = () => {
    // Undo the bottom-aligned recipe panel transform only for the room.
    const { width, height } = view.getVisibleSize();
    const { x, y } = panel.scale;
    body.setScale(1 / x, 1 / y, 1);
    body.setPosition(-panel.position.x / x, -panel.position.y / y);
    mask.getComponent(UITransform)!.setContentSize(width, height);
    paint.clear();
    paint.fillColor = new Color(42, 35, 25, 145);
    paint.rect(-width / 2, -height / 2, width, height);
    paint.fill();
  };
  body.on("workshop-layout", layout);
  layout();
  tapWorkshop(mask, dismiss);
  const room = place(body, "WorkshopRoom", FARM_BUILDING_DIALOG_X, FARM_BUILDING_DIALOG_Y,
    FARM_BUILDING_DIALOG_WIDTH, FARM_BUILDING_DIALOG_HEIGHT);
  tapWorkshop(room, () => {});
  ui.applyUiIcon("workshopRoom" + shop.index, room);
  const animate = bindWorkshopAnimation(ui, room, shop.index);
  room.addChild(createFarmBuildingRoomTitle(ui, "WorkshopTitle", shop.name));
  const close = place(room, "WorkshopBack", FARM_BUILDING_DIALOG_CLOSE.x, FARM_BUILDING_DIALOG_CLOSE.y - 2,
    FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE, FARM_BUILDING_DIALOG_CLOSE_HIT_SIZE);
  attachSceneCloseArt(close);
  tapWorkshop(close, dismiss);
  const craft = CraftSystem.getInstance();
  const inv = InventorySystem.getInstance();
  const gm = GameManager.getInstance();
  let recipe = shop.recipes.find(r => r.id === ui.selectedCraftRecipeId && r.requiredLevel <= gm.playerLevel) || shop.recipes[0];
  ui.selectedCraftRecipeId = recipe.id;
  const ingredients = () => ui.toast(recipe.materials.map(m =>
    ui.itemName(m.itemId) + " " + inv.getItemCount(m.itemId) + "/" + m.count).join("  "));
  const start = () => startCraft(ui, recipe.id);
  tapWorkshop(place(room, "IngredientBin", -112, -26, 82, 148), ingredients);
  tapWorkshop(place(room, "Machine", 0, -6, 120, 205), start);
  const [tableX, tableY] = tableCenters[shop.index];
  const shelf = place(room, "OutputShelf", interiorSourceXToDialog(tableX),
    interiorSourceYToDialog(tableY) + 5, 78, 76);
  function collect() {
    const job = craft.jobs(shop.index).find(j => j.progress >= 100);
    if (job) {
      claimWorkshop(ui, shop.index, output.children[1] || shelf);
      if (room.isValid) refresh();
    }
    else ui.toast("加工完成后可在这里领取");
  }
  tapWorkshop(shelf, collect);
  const output = place(shelf, "Output", 0, -5, 58, 16);
  const updateCards = workshopRecipes(ui, room, shop, recipe, next => {
    recipe = next;
    ui.selectedCraftRecipeId = next.id;
    refresh();
  });

  const title = caption(ui, room, "", 82, -225, 94, 11);
  const supplies = place(room, "Ingredients", -48, -240, 162, 42);
  let shown: RecipeDef | undefined;
  let counts: Label[] = [];
  const missing = () => recipe.materials.find(m => inv.getItemCount(m.itemId) < m.count);
  function updateSupplies() {
    if (shown !== recipe) {
      shown = recipe;
      setLine(title, recipe.craftTime + "秒   " + recipe.cost + "金");
      for (const child of [...supplies.children]) { child.removeFromParent(); child.destroy(); }
      const n = recipe.materials.length;
      const step = Math.min(57, 162 / n);
      counts = recipe.materials.map((m, i) => {
        const slot = place(supplies, m.itemId, (i - (n - 1) / 2) * step, 0, step - 4, 42);
        const skin = place(slot, "MaterialSkin", 0, 0, step - 4, 42);
        ui.applyUiIcon("inventorySlotSkin", skin);
        const icon = ui.createItemIcon(m.itemId, 26, true);
        icon.setPosition(0, 6);
        slot.addChild(icon);
        tapWorkshop(slot, () => workshopSupplyHint(ui, m.itemId, m.count));
        const value = caption(ui, slot, "", 0, -15, step - 8, 10);
        return value;
      });
    }
    recipe.materials.forEach((m, i) => {
      const have = inv.getItemCount(m.itemId);
      const text = have + "/" + m.count;
      const label = counts[i];
      if (label.string === text) return;
      const enough = have >= m.count;
      setLine(label, text);
      label.color = enough ? new Color(102, 60, 30) : new Color(175, 48, 22);
    });
  }

  // Production, speed-up and the two waiting positions share the floor strip.
  const queue = place(room, "CraftProgressBg", 0, -133, 268, 33);
  const active = place(queue, "InProduction", -49, 0, 169, 32);
  fillRoundRect(active, 169, 32, 10, new Color(255, 243, 194));
  strokeRoundRect(active, 169, 32, 10, new Color(133, 68, 18), 1.6);
  const status = caption(ui, active, "", -23, 5, 111, 12);
  const motion = place(active, "Processing", -23, -7, 106, 7);
  const waitSlots = [0,1].map(i => {
    const slot = place(queue, "Waiting" + i, 67 + 44 * i, 0, 39, 32);
    fillRoundRect(slot, 39, 32, 9, new Color(255, 234, 177));
    strokeRoundRect(slot, 39, 32, 9, new Color(145, 80, 24), 1.5);
    const empty = caption(ui, slot, "空位", 0, 0, 32, 10);
    const art = place(slot, "WaitingItem", 0, 0, 26, 26);
    let shownId = -1;
    return (job: Job | undefined, reserved: boolean) => {
      const id = job?.craftId ?? (reserved ? -2 : -1);
      if (id === shownId) return;
      shownId = id;
      empty.node.active = !job;
      setLine(empty, reserved ? "待领" : "空位");
      for (const child of [...art.children]) { child.removeFromParent(); child.destroy(); }
      if (job) art.addChild(ui.createItemIcon(getRecipe(job.recipeId)!.product.itemId, 26, true));
    };
  });
  const orders = () => {
    const jobs = craft.jobs(shop.index);
    const finished = jobs.find(j => j.progress >= 100);
    const pending = jobs.filter(j => j.progress < 100);
    return { jobs, finished, running: pending[0], waiting: pending.slice(1) };
  };
  const speed = () => {
    const { running } = orders();
    if (running) speedDialog(ui, running);
  };
  tapWorkshop(active, speed);
  workshopButton(ui, queue, "Speed", "加速", 10, 0, speed, 49, 30);
  const action = workshopButton(ui, room, "CraftActionButton", shop.verb, 82, -247, () => {
    const { finished, running, jobs } = orders();
    if (finished) return collect();
    if (running && ui.workshopPage === "guide") return speedDialog(ui, running);
    if (jobs.length >= CraftSystem.QUEUE_LIMIT) return ui.toast("队列已满，请等待制作完成");
    const m = missing();
    if (m) return workshopSupplyHint(ui, m.itemId, m.count);
    if (gm.gold < recipe.cost) return ui.toast("还差 " + (recipe.cost - gm.gold) + " 金币");
    start();
  }, 94, 28);
  let lastId = "";
  let table: ReturnType<typeof setTableProduct> | undefined;
  let singleId: number | undefined;
  let lastPercent = -1;
  function refresh() {
    updateCards(recipe, gm.playerLevel);
    updateSupplies();
    const { jobs, finished, running, waiting } = orders();
    const ready = jobs.filter(job => job.progress >= 100);
    const id = ready.map(job => job.craftId).join("/");
    output.active = !!finished;
    if (id !== lastId) {
      const products = ready.map(job => getRecipe(job.recipeId)!.product);
      const product = products[0];
      const second = product?.count > 1 ? product.itemId : products[1]?.itemId;
      if (table && finished && singleId === finished.craftId && second) {
        joinTablePair(ui, output, table, product.itemId, second);
      } else if (!table || !finished || !lastId || !id.startsWith(lastId + "/")) {
        for (const child of [...output.children]) { child.removeFromParent(); child.destroy(); }
        table = finished ? setTableProduct(ui, output, shop, product.itemId, product.count, second) : undefined;
      }
      if (table) {
        const total = products.reduce((sum, p) => sum + p.count, 0);
        const same = products.every(p => p.itemId === product.itemId);
        setLine(table.label, same ? ui.itemName(product.itemId) + " ×" + total : "共 " + total + " 件");
      }
      singleId = second ? undefined : finished?.craftId;
      lastId = id;
    }
    animate(!!running, running);
    queue.active = !!running;
    const readyCount = jobs.length - waiting.length - (running ? 1 : 0);
    waitSlots.forEach((update, i) => update(waiting[i], i >= waitSlots.length - readyCount));
    const guide = ui.workshopPage === "guide";
    const speeding = !finished && !!running && guide;
    action.parent!.name = speeding ? "CraftFinishButton" : "CraftActionButton";
    action.name = speeding ? "CraftFinishVisual" : "CraftActionVisual";
    if (running) {
      const percent = Math.floor(running.progress);
      if (lastPercent !== percent) {
        lastPercent = percent;
        setImageProgress(motion, 106, 7, percent / 100, "green", "WorkshopFill");
      }
      const item = getRecipe(running.recipeId)!.product;
      const activity = shop.index === 3
        ? ["搅拌", "入炉", "烘烤", "出炉"][Math.floor(dessertFrame(running) / 16)]
        : ui.itemName(item.itemId);
      setLine(status, activity + "  " + seconds(running) + "秒");
    }
    setTextButtonLabel(action, finished ? (ready.length > 1 ? "全部领取" : "领取") : speeding ? "加速" :
      jobs.length >= CraftSystem.QUEUE_LIMIT ? "队列已满" :
      missing() ? "获取材料" : gm.gold < recipe.cost ? "金币不足" :
      running ? "加入队列" : shop.verb);
  }
  return refresh;
}

export function renderCraftPanel(ui: any) {
  const shop = WORKSHOPS[ui.workshopIndex || 0];
  workshopBody(ui, "room" + shop.index, body => drawWorkshopRoom(ui, body, shop));
}

export function refreshCraftPanelDynamicSections(ui: any) {
  ui.panels.craft?.getChildByName("Body")?.emit("workshop-tick");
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
      capacity: "制作队列已满",
    };
    ui.toast(messages[craft.getLastStartError()] || "无法开始加工");
    return;
  }
  const job = craft.jobs(ui.workshopIndex || 0).find(j => j.craftId === id);
  ui.toast(job && job.startTime > Date.now() ? "已加入制作队列" : "开始" + WORKSHOPS[ui.workshopIndex || 0].verb);
}

function speedDialog(ui: any, process: Job) {
    const recipe = getRecipe(process.recipeId)!;
    if (ui.dialogRoot.getChildByName("CropMaturityDialog") ||
        ui.dialogRoot.getChildByName("DialogOverlay")) return;
    const craft = CraftSystem.getInstance();
    const current = () => craft.getAllActiveCrafts().find(p => p.craftId === process.craftId);
    if (!current()) return;
    if (process.progress >= 100) {
      claimWorkshop(ui, ui.workshopIndex || 0, ui.panels.craft);
      ui.refreshCraftPanelDynamicSections();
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
