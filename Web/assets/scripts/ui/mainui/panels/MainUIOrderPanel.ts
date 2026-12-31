import { quantityColor, goldPriceColor } from "../shared/QuantityColor";
import { sources } from "../../../core/FarmBusiness";
import { mountMeals, visitPastureSource } from "./MainUIBusiness";
import { Button, Color, Label, Node, UIOpacity, UITransform, Vec3, Tween, tween, view } from "cc";
import { Design } from "../../../config/GameConfig";
import { getPlantableCrops } from "../../../config/ItemConfig";
import { getAllRecipes } from "../../../config/RecipeConfig";
import { GameManager, ORDER_CHANGE_COST } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { fillRect, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { setTextButtonLabel, setTextButtonVisual } from "../../utils/UIWidgetFactory";
import { CATALOG_BACKGROUND_IMAGE_WIDTH, setupCategoryTabVisual, bindCategoryTabPressFeedback, clearCatalogPanelChrome, createCatalogCloseHitArea, drawCommonPanelBackground, drawRibbonTitle } from "./MainUICatalogPanel";

const ORDER_WIDTH = 318;
const updates = new WeakMap<Node, (reopen?: boolean) => void>();
type Order = ReturnType<GameManager["getFarmOrders"]>[number];
type Payment = keyof typeof ORDER_CHANGE_COST;
const bookmarkInk = new Color(161, 56, 33);
const brown = new Color(90, 45, 18);

function piece(parent: Node, name: string, x: number, y: number, w: number, h: number) {
  const n = new Node(name);
  n.addComponent(UITransform).setContentSize(w, h);
  n.setPosition(x, y);
  parent.addChild(n);
  return n;
}

function confirmChange(ui: any, order: Order, pay: (currency: Payment) => void) {
  const root: Node = ui.dialogRoot;
  root.removeAllChildren();
  root.active = true;
  const height = view.getVisibleSize().height;
  const mask = piece(root, "OrderMask", 0, 0, Design.WIDTH, height);
  fillRect(mask, Design.WIDTH, height, new Color(40, 21, 7, 145));
  const box = piece(root, "OrderChangeDialog", 0, 0, 278, 210);
  ui.applyUiIcon("inventorySellDialogBg", box);
  let closed = false;
  function dismiss() {
    if (closed || !root.active || root.getChildByName("OrderChangeDialog") !== box) return false;
    closed = true;
    root.active = false;
    return true;
  }
  mask.addComponent(Button).node.on(Node.EventType.TOUCH_END, dismiss);
  box.addChild(ui.makeLabel("更换订单", 20, brown, true, 0, 77, 170, 28));
  const close = piece(box, "Close", 110, 74, 38, 38);
  close.addChild(ui.makeLabel("×", 24, brown, true, 0, 0, 34, 34));
  close.addComponent(Button).node.on(Node.EventType.TOUCH_END, dismiss);
  const icon = ui.createItemIcon(order.itemId, 52, true);
  icon.setPosition(-71, 25);
  box.addChild(icon);
  box.addChild(ui.makeLabel(ui.itemName(order.itemId), 16, brown, true, 12, 25, 109, 28));
  box.addChild(ui.makeLabel(`×${order.count}`, 16, quantityColor(), true, 91, 25, 46, 28));
  box.addChild(ui.makeLabel("仅更换这一单", 13, brown, true, 0, -17, 200, 20));
  for (const currency of ["gold", "diamond"] as const) {
    const gold = currency === "gold";
    const btn = piece(box, currency, gold ? -59 : 59, -60, 108, 44);
    setTextButtonVisual(ui, btn, gold ? "amber" : "confirm", String(ORDER_CHANGE_COST[currency]), 108, 44, 17);
    btn.getChildByName("TextButtonLabel")?.setPosition(14, 1);
    ui.applyUiIcon(currency, piece(btn, "Currency", gold ? -20 : -12, 1, 24, 24));
    btn.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => {
      if (dismiss()) pay(currency);
    });
  }
}

function makeTicket(ui: any, panel: Node, body: Node, index: number) {
  const gm = GameManager.getInstance();
  const inv = InventorySystem.getInstance();
  const width = ORDER_WIDTH, height = 78;
  const card = piece(body, "Ticket" + index, 0, 78 - index * 86, width, height);
  fillRoundRect(card, width, height, 14, new Color(255,250,227));
  strokeRoundRect(card, width, height, 14, new Color(202,137,80), 1.5);
  const focus = piece(card,"TrackedOutline",0,0,width,height);
  fillRoundRect(focus,width,height,14,new Color(255,235,207));
  strokeRoundRect(focus,width,height,14,new Color(203,79,44),3);
  const face = piece(card, "Front", 0, 0, width, height);
  const swap = piece(face, "Swap", 20, -15, 36, 36);
  ui.applyUiIcon("orderSwap", piece(swap,"SwapIcon",0,0,25,25));
  fillRoundRect(piece(face,"ProductPaper",-120,0,60,60),60,60,12,new Color(249,232,185));
  const product = piece(face, "Product", -120, 0, 60, 60);
  const marker=piece(face,"TrackedBookmark",-142,23,22,30);
  ui.applyUiIcon("orderBookmark",marker);
  const paperFade = focus.addComponent(UIOpacity);
  const bookmarkFade = marker.addComponent(UIOpacity);
  function showBookmark(on:boolean, animate:boolean) {
    const scale = on ? 1 : .65;
    Tween.stopAllByTarget(marker);
    for(const fade of [paperFade,bookmarkFade]){
      Tween.stopAllByTarget(fade);
      const opacity = on ? 255 : 0;
      if(!animate){
        fade.node.active = on;
        fade.opacity = opacity;
        continue;
      }
      fade.node.active = true;
      tween(fade).bindNodeState(true)
        .to(on ? .18 : .14,{opacity},{easing:"sineInOut"})
        .call(()=>{fade.node.active=on}).start();
    }
    if(!animate) marker.setScale(scale,scale,1);
    else tween(marker).bindNodeState(true)
      .to(on ? .23 : .13,{scale:new Vec3(scale,scale,1)},{easing:on?"backOut":"quadIn"}).start();
  }
  const name = ui.makeLabel("", 15, brown, true, -44, 15, 80, 20);
  const amount = ui.makeLabel("", 14, brown, true, 21, 15, 48, 20);
  for (const node of [name,amount]) {
    const label = node.getComponent(Label)!;
    label.enableWrapText = false;
    label.overflow = Label.Overflow.SHRINK;
    node.getComponent(UITransform)!.setContentSize(node===name ? 80 : 48,20);
    face.addChild(node);
  }
  const coin = piece(face, "Coin", -72, -15, 20, 20);
  ui.applyUiIcon("gold", coin);
  const reward = ui.makeLabel("", 15, goldPriceColor(), true, -35, -15, 52, 20);
  face.addChild(reward);
  const action = piece(face, "Action", 101, 0, 98, 40);
  let current: Order | undefined;
  let busy = false;
  let lastTracked: boolean | undefined;
  let lastStock = -1;
  let lastReady: boolean | undefined;
  let lockedUntil = 0;

  function sync(order: Order) {
    if (busy) return;
    if (current?.id !== order.id) {
      current = order;
      lastStock = -1;
      lastReady = undefined;
      product.destroyAllChildren();
      product.addChild(ui.createItemIcon(order.itemId, 54, true));
      lastTracked = undefined;
      reward.getComponent(Label)!.string = String(order.gold);
    }
    const tracked = gm.trackedOrder?.id === order.id;
    if (lastTracked !== tracked) {
      showBookmark(tracked, lastTracked !== undefined);
      lastTracked = tracked;
      const label = name.getComponent(Label)!;
      label.string = ui.itemName(order.itemId);
      label.fontSize = Math.min(16, Math.floor(75 / label.string.length));
      label.color = tracked ? bookmarkInk : brown;
    }
    const owned = inv.getItemCount(order.itemId);
    const stock = Math.min(owned, order.count);
    if (stock === lastStock) return;
    lastStock = stock;
    const ready = stock === order.count;
    const label = amount.getComponent(Label)!;
    label.string = `${stock}/${order.count}`;
    label.color = ready ? new Color(37, 122, 43) : new Color(198, 55, 29);
    if (lastReady !== ready) {
      lastReady = ready;
      const craftable = getAllRecipes().some(r => r.product.itemId === order.itemId);
      const title = ready ? "交付" : craftable ? "去制作" : sources[order.itemId] ? "去牧场" : "去种植";
      setTextButtonVisual(ui, action, ready ? "confirm" : "amber", title, 98, 40, 15);
    }
  }

  function change(id: number, currency: Payment) {
    if (busy || current?.id !== id || !panel.active) return;
    busy = true;
    if (!gm.changeFarmOrder(id, currency)) {
      busy = false;
      ui.toast(gm.getFarmOrders()[index].id !== id ? "订单已更新" : currency === "gold" ? "金币不足" : "钻石不足");
      sync(gm.getFarmOrders()[index]);
      return;
    }
    // Persist first. Suppress inventory-driven redraws for just this ticket until the flip finishes.
    const edge = new Vec3(0, 1, 1);
    const flat = new Vec3(1, 1, 1);
    tween(swap)
      .to(0.4, { angle: -360 }, { easing: "sineInOut" })
      .call(() => {
        swap.angle = 0;
        tween(card)
          .to(0.16, { scale: edge }, { easing: "quadIn" })
          .call(() => { face.active = false; })
          .to(0.14, { scale: flat }, { easing: "quadOut" })
          .to(0.14, { scale: edge }, { easing: "quadIn" })
          .to(0.18, { scale: flat }, { easing: "backOut" })
          .call(() => {
            busy = false;
            sync(gm.getFarmOrders()[index]);
            face.active = true;
          }).start();
      }).start();
  }
  function track(toggle: boolean) {
    if (!current || busy || !panel.active || ui.dialogRoot.active) return;
    const cancel = gm.trackedOrder?.id === current.id;
    if (!toggle && gm.trackedOrder) return;
    if (!gm.trackOrder(cancel ? 0 : current.id)) return;
    refreshOrderPanel(ui);
    if (toggle) ui.toast(cancel ? "已取消标记" : "已标记" + ui.itemName(current.itemId));
  }
  product.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => track(true));
  swap.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => {
    if (!current || busy || !panel.active || ui.dialogRoot.active || Date.now() < lockedUntil) return;
    const order = current;
    if (!gm.canChangeFarmOrder(order.id)) {
      ui.toast("暂无其他商品可换，未扣费");
      return;
    }
    confirmChange(ui, order, currency => change(order.id, currency));
  });
  action.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => {
    if (busy || !panel.active || !current || ui.dialogRoot.active || Date.now() < lockedUntil) return;
    lockedUntil = Date.now() + 320;
    const order = current;
    if (inv.getItemCount(order.itemId) < order.count) {
      track(false);
      if (sources[order.itemId]) {
        visitPastureSource(ui, order.itemId);
        return;
      }
      const recipe = getAllRecipes().find(r => r.product.itemId === order.itemId);
      if (recipe) {
        ui.selectedCraftRecipeId = recipe.id;
        ui.showPanel("craft");
      } else {
        const seed = getPlantableCrops().find(s => s.cropId === order.itemId);
        if (!seed) return ui.toast("暂时无法获取" + ui.itemName(order.itemId));
        if (inv.getItemCount(seed.id) > 0) {
          ui.closePanelWithAnimation(panel);
          ui.scheduleOnce(() => {
            if (ui.activeWorld !== "farm") ui.switchWorld("farm");
            ui.toast("点击空地种植" + ui.itemName(order.itemId));
          }, 0.14);
          return;
        }
        ui.nextShopCategory = "seeds";
        ui.showPanel("shop");
        ui.toast("购买" + seed.name + "后到农田种植");
      }
      return;
    }
    // Inventory listeners run synchronously during settlement. Keep this ticket
    // on its old contents until it has folded away, even if another order changes.
    busy = true;
    const bonus = gm.starterOrderExp;
    const paid = gm.completeFarmOrder(order.id);
    if (!paid) {
      busy = false;
      sync(gm.getFarmOrders()[index]);
      ui.toast("请重新确认库存");
      return;
    }
    if (bonus) {
      refreshOrderPanel(ui);
      ui.toast("今日首单，经验 +" + bonus);
    }
    setTextButtonLabel(action, "已交付");
    const flat = new Vec3(1, 1, 1);
    tween(action)
      .to(0.08, { scale: new Vec3(0.9, 0.9, 1) }, { easing: "quadOut" })
      .call(() => {
        const visible = panel.active && animateRewardsToInventory(
          ui, [{ icon: "gold", count: paid }], coin.worldPosition.clone(),
          { hold: 0.24, duration: 0.54 },
        );
        if (panel.active && !visible) ui.toast(`交付成功，获得 ${paid} 金币`);
      })
      .to(0.14, { scale: flat }, { easing: "backOut" })
      .delay(0.26)
      .call(() => {
        tween(card)
          .to(0.16, { scale: new Vec3(0.1, 0, 1) }, { easing: "quadIn" })
          .call(() => {
            busy = false;
            lastReady = undefined;
            sync(gm.getFarmOrders()[index]);
            lockedUntil = Date.now() + 240;
          })
          .to(0.24, { scale: flat }, { easing: "backOut" })
          .start();
      }).start();
  });
  return sync;
}

export function refreshOrderPanel(ui: any) {
  const panel = ui.panels.orders;
  if (panel?.active) updates.get(panel)?.();
}

export function renderOrderPanel(ui: any) {
  const panel: Node = ui.panels.orders;
  if (updates.has(panel) && panel.getChildByName("Body")?.isValid) {
    updates.get(panel)?.(true);
    return;
  }
  const body: Node = ui.clearPanelBody(panel);
  clearCatalogPanelChrome(panel);
  const close = panel.getChildByName("Close");
  if (close) close.active = false;
  body.getComponent(UITransform)!.setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  drawCommonPanelBackground(ui, body);
  drawRibbonTitle(ui, body, "农场订单");
  createCatalogCloseHitArea(ui, panel, body);
  const board = piece(body, "OrderBoard", 0, 0, ORDER_WIDTH, 462);
  const meals = piece(body, "MealPage", 0, -55, ORDER_WIDTH, 346);
  fillRoundRect(meals,ORDER_WIDTH,346,14,new Color(255,250,227));
  strokeRoundRect(meals,ORDER_WIDTH,346,14,new Color(202,137,80),1.5);
  const art = piece(body,"OrderCategoryTabs",0,155,CATALOG_BACKGROUND_IMAGE_WIDTH,60);
  let selected = -1;
  let drawMeals: (()=>void) | undefined;
  function select(index:number) {
    if (index === selected || (selected >= 0 && ui.dialogRoot.active)) return;
    selected = index;
    board.active = index === 0;
    meals.active = index === 1;
    ui.applyUiIcon(index ? "orderTabsMeal" : "orderTabsSingle", art);
    tabs.forEach(({icon,label}, i) => setupCategoryTabVisual(icon,label,i===index));
    if (index) {
      if (!drawMeals) drawMeals = mountMeals(ui, meals, () => select(0), () => refreshOrderPanel(ui));
      drawMeals();
    }
  }
  const tabs = [0,1].map(i => {
    const tab = piece(art, i ? "MealOrders" : "SingleOrders", (i ? 1 : -1) * Design.WIDTH / 4, 0, Design.WIDTH / 2 - 4, 48);
    const icon = piece(tab, "Icon", -39, 0, 32, 32);
    ui.applyUiIcon(i ? "meal_breakfast" : "navOrder", icon);
    const label = ui.makeLabel(i ? "套餐订单" : "单品订单", 15, brown, true, 16, 0, 74, 23);
    tab.addChild(label);
    bindCategoryTabPressFeedback(tab, icon, label, () => i === selected);
    tab.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => select(i));
    return {icon,label};
  });
  select(0);
  const bonusHint = ui.makeLabel("", 13, brown, true, 0, -238, 236, 22);
  board.addChild(bonusHint);
  const hintFade = bonusHint.addComponent(UIOpacity);
  let latestHint: string | undefined;
  const tickets = [0,1,2,3].map(i => makeTicket(ui, panel, board, i));
  updates.set(panel, (reopen) => {
    if (reopen && meals.active) drawMeals?.();
    const gm = GameManager.getInstance();
    const orders = gm.getFarmOrders();
    const bonus = gm.starterOrderExp;
    const tracked=gm.trackedOrder;
    const missing=tracked ? tracked.count-InventorySystem.getInstance().getItemCount(tracked.itemId) : 0;
    const hint = tracked ? ui.itemName(tracked.itemId)+(missing>0?"  还缺 "+missing:"  可交付")+"    再点取消" : bonus ? "点商品标记  首单经验+" + bonus : "点商品标记，再点取消";
    if(latestHint !== hint || reopen){
      const instant = latestHint === undefined || reopen || !board.active;
      latestHint = hint;
      const apply = () => {
        const label = bonusHint.getComponent(Label)!;
        label.color = tracked ? bookmarkInk : brown;
        label.string = hint;
      };
      Tween.stopAllByTarget(hintFade);
      if(instant){
        apply();
        hintFade.opacity = 255;
      } else {
        tween(hintFade).bindNodeState(true)
          .to(.08,{opacity:0}).call(apply)
          .to(.14,{opacity:255},{easing:"sineOut"}).start();
      }
    }
    tickets.forEach((sync, i) => sync(orders[i]));
  });
  refreshOrderPanel(ui);
}
