import { Button, Color, Label, Node, UITransform, Vec3, tween, view } from "cc";
import { Design } from "../../../config/GameConfig";
import { getPlantableCrops } from "../../../config/ItemConfig";
import { getAllRecipes } from "../../../config/RecipeConfig";
import { GameManager, ORDER_CHANGE_COST } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { fillRect } from "../../utils/UIDraw";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { setTextButtonLabel, setTextButtonVisual } from "../../utils/UIWidgetFactory";
import { clearCatalogPanelChrome, createCatalogCloseHitArea, drawCommonPanelBackground, drawRibbonTitle } from "./MainUICatalogPanel";

const updates = new WeakMap<Node, () => void>();
const papers = ["orderRed", "orderYellow", "orderBlue", "orderGreen"];
const customers = ["orderRabbit", "orderCow", "orderHen", "orderSheep"];
type Order = ReturnType<GameManager["getFarmOrders"]>[number];
type Payment = keyof typeof ORDER_CHANGE_COST;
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
  box.addChild(ui.makeLabel(`${ui.itemName(order.itemId)} ×${order.count}`, 16, brown, true, 36, 25, 157, 28));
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
  // Fit the 2×2 grid inside the cork (board-local y: 183 to -201).
  const width = 132, height = 180, gapX = 8, gapY = 10;
  const x = (index % 2 ? 1 : -1) * (width + gapX) / 2;
  const y = -9 + (index < 2 ? 1 : -1) * (height + gapY) / 2;
  const card = piece(body, "Ticket" + index, x, y, width, height);
  ui.applyUiIcon(papers[index], card);
  const face = piece(card, "Front", 0, 0, width, height);
  ui.applyUiIcon(customers[index], piece(face, "Customer", -40, 49, 34, 34));
  const swap = piece(face, "Swap", 40, 49, 34, 34);
  ui.applyUiIcon("orderSwap", swap);
  const product = piece(face, "Product", 0, 20, 54, 54);
  const name = ui.makeLabel("", 15, brown, true, -17, -16, 76, 20);
  const amount = ui.makeLabel("", 16, brown, true, 40, -16, 36, 20);
  face.addChild(name);
  face.addChild(amount);
  const coin = piece(face, "Coin", -23, -36, 19, 19);
  ui.applyUiIcon("gold", coin);
  const reward = ui.makeLabel("", 17, brown, true, 14, -36, 56, 20);
  face.addChild(reward);
  const action = piece(face, "Action", 0, -62, 104, 34);
  let current: Order | undefined;
  let busy = false;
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
      const label = name.getComponent(Label)!;
      label.string = ui.itemName(order.itemId);
      label.fontSize = Math.min(16, Math.floor(75 / label.string.length));
      reward.getComponent(Label)!.string = String(order.gold);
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
      const title = ready ? "交付" : craftable ? "去制作" : order.itemId === "egg" ? "去牧场" : "去种植";
      setTextButtonVisual(ui, action, ready ? "confirm" : "amber", title, 104, 34, 16);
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
      if (order.itemId === "egg") {
        ui.closePanelWithAnimation(panel);
        ui.scheduleOnce(() => {
          if (ui.activeWorld !== "pasture") ui.switchWorld("pasture");
          ui.toast("到鸡舍收蛋，没建鸡舍可去商城购买");
        }, 0.14);
        return;
      }
      const recipe = getAllRecipes().find(r => r.product.itemId === order.itemId);
      if (recipe) {
        ui.selectedCraftRecipeId = recipe.id;
        ui.showPanel("craft");
      } else {
        const seed = getPlantableCrops().find(s => s.cropId === order.itemId);
        if (seed && inv.getItemCount(seed.id) > 0) {
          ui.closePanelWithAnimation(panel);
          ui.scheduleOnce(() => {
            if (ui.activeWorld !== "farm") ui.switchWorld("farm");
            ui.toast("点击空地种植" + ui.itemName(order.itemId));
          }, 0.14);
          return;
        }
        ui.nextShopCategory = "seeds";
        ui.showPanel("shop");
        ui.toast("购买" + ui.itemName(order.itemId) + "种子后到农田种植");
      }
      return;
    }
    // Inventory listeners run synchronously during settlement. Keep this ticket
    // on its old contents until it has folded away, even if another order changes.
    busy = true;
    const paid = gm.completeFarmOrder(order.id);
    if (!paid) {
      busy = false;
      sync(gm.getFarmOrders()[index]);
      ui.toast("请重新确认库存");
      return;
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
    refreshOrderPanel(ui);
    return;
  }
  const body: Node = ui.clearPanelBody(panel);
  clearCatalogPanelChrome(panel);
  const close = panel.getChildByName("Close");
  if (close) close.active = false;
  body.getComponent(UITransform)!.setContentSize(Design.WIDTH, 540);
  body.setPosition(0, 0);
  drawCommonPanelBackground(ui, body);
  // The footer leaves start at y=-239. Keep the ticket flip local to each card.
  const boardTop = 196;
  const boardBottom = -230;
  const scale = (boardTop - boardBottom) / 464;
  const board = piece(body, "OrderBoard", 0, (boardTop + boardBottom) / 2, 360 * 732 / 672, 464);
  board.setScale(scale, scale, 1);
  ui.applyUiIcon("orderBoard", board);
  drawRibbonTitle(ui, body, "农场订单");
  createCatalogCloseHitArea(ui, panel, body);
  const tickets = papers.map((_, i) => makeTicket(ui, panel, board, i));
  updates.set(panel, () => {
    const orders = GameManager.getInstance().getFarmOrders();
    tickets.forEach((sync, i) => sync(orders[i]));
  });
  refreshOrderPanel(ui);
}
