import {
  BlockInputEvents,
  Button,
  Color,
  Graphics,
  Label,
  LabelOutline,
  Node,
  UITransform,
  Vec3,
  tween,
  view,
} from "cc";
import { Design, GameValues } from "../../../config/GameConfig";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import {
  bindTaskStylePressFeedback,
  drawCatalogStyleProgress,
  fillRect,
  fillRoundRect,
  strokeRoundRect,
} from "../../utils/UIDraw";

const CROP_SPEED_TICKET_ID = "cropSpeedTicket";
export const PASTURE_SPEED_TICKET_ID = "pastureSpeedTicket";

type CropMaturityDialogOptions = {
  title: string;
  progress: () => number;
  complete: () => boolean;
  refresh: () => void;
  successText: string;
  preserveExisting?: boolean;
  progressLabel?: string;
  prompt?: string;
  diamondAction?: string;
  finishedText?: string;
  diamondOnly?: boolean;
  ticketOnly?: boolean;
  ticketId?: string;
  ticketAction?: string;
  ticketMissingText?: string;
  progressTone?: "green" | "gold";
  isFinished?: () => boolean;
  /** Optional system-owned ticket action, including its own deduction. */
  useTicket?: () => boolean;
};

type MaturityPayment = "diamond" | "ticket";

function formatResourceCount(value: number): string {
  if (value < 10_000) return `${value}`;
  const valueInTenThousands = Math.floor(value / 1_000) / 10;
  return `${valueInTenThousands.toFixed(1).replace(/\.0$/, "")}万`;
}

function addOutlinedLabel(
  ui: any,
  parent: Node,
  text: string,
  size: number,
  color: Color,
  x: number,
  y: number,
  width: number,
  height: number,
  outlineColor = new Color(255, 249, 229, 255),
  outlineWidth = 2,
) {
  const node = ui.makeLabel(text, size, color, true, x, y, width, height);
  const outline = node.addComponent(LabelOutline);
  outline.color = outlineColor;
  outline.width = outlineWidth;
  parent.addChild(node);
  return node;
}

/** Shared two-resource maturity chooser for farm, greenhouse and flower house. */
export function showCropMaturityDialog(
  ui: any,
  options: CropMaturityDialogOptions,
) {
  const preserveExisting = options.preserveExisting ?? false;
  const diamondCost = GameValues.SPEEDUP_DIAMOND;
  const progressCaption = options.progressLabel ?? "生长进度";
  const ticketId = options.ticketId ?? CROP_SPEED_TICKET_ID;
  let closing = false;
  if (!preserveExisting) ui.dialogRoot.removeAllChildren();
  ui.dialogRoot.active = true;

  const vs = view.getVisibleSize();
  const blocker = new Node("CropMaturityMask");
  blocker.addComponent(UITransform).setContentSize(Design.WIDTH, vs.height);
  fillRect(blocker, Design.WIDTH, vs.height, new Color(26, 20, 14, 138));
  ui.dialogRoot.addChild(blocker);

  const panel = new Node("CropMaturityDialog");
  panel.addComponent(UITransform).setContentSize(318, 252);
  panel.addComponent(BlockInputEvents);
  ui.dialogRoot.addChild(panel);

  const shadow = new Node("PanelShadow");
  shadow.addComponent(UITransform).setContentSize(318, 252);
  shadow.setPosition(0, -5);
  fillRoundRect(shadow, 318, 252, 25, new Color(67, 38, 21, 110));
  panel.addChild(shadow);

  const frame = new Node("PanelFrame");
  frame.addComponent(UITransform).setContentSize(318, 252);
  fillRoundRect(frame, 318, 252, 25, new Color(159, 88, 39, 255));
  strokeRoundRect(
    frame,
    318,
    252,
    25,
    new Color(91, 47, 25, 255),
    2,
  );
  panel.addChild(frame);

  const surface = new Node("PanelSurface");
  surface.addComponent(UITransform).setContentSize(308, 242);
  fillRoundRect(surface, 308, 242, 21, new Color(255, 247, 220, 255));
  strokeRoundRect(
    surface,
    308,
    242,
    21,
    new Color(255, 215, 139, 255),
    2,
  );
  panel.addChild(surface);

  const header = new Node("HeaderBand");
  header.addComponent(UITransform).setContentSize(260, 43);
  header.setPosition(-6, 92);
  fillRoundRect(header, 260, 43, 15, new Color(255, 226, 158, 255));
  strokeRoundRect(
    header,
    260,
    43,
    15,
    new Color(229, 166, 73, 255),
    1.5,
  );
  panel.addChild(header);

  addOutlinedLabel(
    ui,
    panel,
    options.title,
    20,
    new Color(110, 56, 28, 255),
    -6,
    92,
    204,
    30,
  );

  const progressLabel = ui.makeLabel(
    progressCaption + " 0%",
    14,
    new Color(101, 83, 53, 255),
    true,
    0,
    54,
    250,
    25,
  );
  panel.addChild(progressLabel);

  const progressTrack = new Node("ProgressTrack");
  progressTrack.addComponent(UITransform).setContentSize(252, 13);
  progressTrack.setPosition(0, 35);
  drawCatalogStyleProgress(
    progressTrack,
    252,
    0,
    options.progressTone ?? "green",
    "CropMaturityProgressFill",
    "CropMaturityProgressKnob",
    false,
  );
  panel.addChild(progressTrack);

  const prompt = ui.makeLabel(
    options.ticketOnly ? "新手引导：请使用加速券，不消耗钻石" :
      options.prompt ?? "选择钻石或加速券，立即完成本次生长",
    13,
    new Color(126, 96, 60, 255),
    false,
    0,
    12,
    270,
    24,
  );
  panel.addChild(prompt);

  const createOptionCard = (
    name: string,
    x: number,
    iconKey: string,
    title: string,
    costText: string,
    payment: MaturityPayment,
  ) => {
    const card = new Node(name);
    card.addComponent(UITransform).setContentSize(134, 84);
    card.setPosition(x, -54);
    panel.addChild(card);

    const icon =
      payment === "ticket"
        ? ui.createItemIcon(ticketId, 34, true)
        : new Node(`${name}Icon`);
    if (payment !== "ticket") {
      icon.addComponent(UITransform).setContentSize(34, 34);
      ui.applyUiIcon(iconKey, icon);
    }
    icon.name = `${name}Icon`;
    icon.setPosition(-43, 10);
    card.addChild(icon);

    const titleNode = addOutlinedLabel(
      ui,
      card,
      title,
      14,
      new Color(82, 62, 42, 255),
      18,
      21,
      88,
      24,
      new Color(255, 255, 244, 255),
      1,
    );
    const costNode = ui.makeLabel(
      costText,
      12,
      new Color(91, 75, 54, 255),
      true,
      18,
      -2,
      88,
      22,
    );
    card.addChild(costNode);
    const statusNode = ui.makeLabel(
      "",
      11,
      new Color(92, 126, 79, 255),
      false,
      0,
      -28,
      118,
      20,
    );
    card.addChild(statusNode);

    card.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      if (closing || (options.ticketOnly && payment !== "ticket")) return;
      closing = true;
      tween(card)
        .to(0.07, { scale: new Vec3(0.94, 0.94, 1) }, { easing: "quadOut" })
        .to(0.1, { scale: Vec3.ONE }, { easing: "backOut" })
        .call(() => {
          dismiss();
          finish(payment);
        })
        .start();
    });
    return { card, titleNode, statusNode };
  };

  const diamondCard = createOptionCard(
    "DiamondMaturityCard",
    options.diamondOnly ? 0 : -71,
    "diamond",
    options.diamondAction ?? "钻石催熟",
    `消耗 ${diamondCost} 钻石`,
    "diamond",
  );
  const ticketCard = options.diamondOnly ? null : createOptionCard(
    "TicketMaturityCard",
    71,
    ticketId,
    options.ticketAction ?? "加速券催熟",
    "消耗 1 张",
    "ticket",
  );

  const close = new Node("CloseButton");
  close.addComponent(UITransform).setContentSize(44, 44);
  close.setPosition(136, 101);
  const closeGraphics = close.addComponent(Graphics);
  closeGraphics.strokeColor = new Color(132, 72, 32, 255);
  closeGraphics.lineWidth = 4;
  closeGraphics.moveTo(-7.5, 7.5);
  closeGraphics.lineTo(7.5, -7.5);
  closeGraphics.moveTo(7.5, 7.5);
  closeGraphics.lineTo(-7.5, -7.5);
  closeGraphics.stroke();
  close.active = !options.ticketOnly;
  if (options.ticketOnly) diamondCard.card.getComponent(Button)!.interactable = false;
  bindTaskStylePressFeedback(close);
  close.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    dismiss();
  });
  panel.addChild(close);

  function dismiss() {
    ui.unschedule(refreshStatus);
    if (panel.isValid) panel.destroy();
    if (blocker.isValid) blocker.destroy();
    if (!preserveExisting) ui.dialogRoot.active = false;
  }

  function finish(payment: MaturityPayment) {
    if (options.isFinished?.() || (options.ticketOnly && payment !== "ticket")) return;
    const inventory = InventorySystem.getInstance();
    const game = GameManager.getInstance();
    if (payment === "diamond" && game.diamond < diamondCost) {
      ui.toast(options.diamondOnly || options.useTicket ? "钻石不足" : "钻石不足，还不能使用钻石催熟");
      return;
    }
    if (
      payment === "ticket" &&
      !inventory.hasItems(ticketId, 1)
    ) {
      ui.toast(options.ticketMissingText ?? "加速券不足，请先获取农作物加速券");
      return;
    }
    if (payment === "ticket" && options.useTicket) {
      if (!options.useTicket()) {
        ui.toast(options.finishedText ?? "当前无法使用加速券");
        return;
      }
      options.refresh();
      if (!options.isFinished?.()) ui.toast(`制作时间减少${GameValues.SPEEDUP_DURATION}秒`);
      return;
    }
    if (!options.complete()) {
      ui.toast(options.finishedText ?? "该植物已经结束生长，无需再次加速");
      return;
    }
    if (payment === "diamond") {
      game.spendDiamond(diamondCost);
      ui.refreshTopBar();
    } else {
      inventory.removeItem(ticketId, 1);
    }
    options.refresh();
    ui.toast(options.successText);
  }

  function refreshCard(
    card: ReturnType<typeof createOptionCard>,
    available: boolean,
    status: string,
    fill: Color,
    stroke: Color,
  ) {
    const graphics = card.card.getComponent(Graphics) || card.card.addComponent(Graphics);
    graphics.clear();
    fillRoundRect(
      card.card,
      134,
      84,
      15,
      available ? fill : new Color(231, 225, 207, 255),
    );
    strokeRoundRect(
      card.card,
      134,
      84,
      15,
      available ? stroke : new Color(167, 151, 124, 255),
      1.5,
    );
    card.statusNode.getComponent(Label)!.string = status;
    card.statusNode.getComponent(Label)!.color = available
      ? new Color(84, 119, 72, 255)
      : new Color(185, 86, 60, 255);
    card.titleNode.getComponent(Label)!.color = available
      ? new Color(82, 62, 42, 255)
      : new Color(127, 116, 98, 255);
  }

  function refreshStatus() {
    if (!panel.isValid) {
      ui.unschedule(refreshStatus);
      return;
    }
    const inventory = InventorySystem.getInstance();
    const game = GameManager.getInstance();
    if (options.isFinished?.()) {
      if (!closing) dismiss();
      return;
    }
    const progress = Math.max(0, Math.min(100, options.progress()));
    progressLabel.getComponent(Label)!.string = `${progressCaption} ${Math.floor(progress)}%`;

    drawCatalogStyleProgress(
      progressTrack,
      252,
      progress / 100,
      options.progressTone ?? "green",
      "CropMaturityProgressFill",
      "CropMaturityProgressKnob",
      false,
    );

    const ticketCount = inventory.getItemCount(ticketId);
    refreshCard(
      diamondCard,
      !options.ticketOnly && game.diamond >= diamondCost,
      options.ticketOnly ? "引导中不可用" : game.diamond >= diamondCost
        ? `持有 ${formatResourceCount(game.diamond)} 钻石`
        : "钻石不足",
      new Color(226, 247, 255, 255),
      new Color(80, 163, 194, 255),
    );
    if (ticketCard) refreshCard(
      ticketCard,
      ticketCount >= 1,
      ticketCount >= 1
        ? `持有 ${formatResourceCount(ticketCount)} 张`
        : "当前没有加速券",
      new Color(232, 250, 220, 255),
      new Color(103, 171, 79, 255),
    );
  }

  if (options.ticketOnly) blocker.addComponent(BlockInputEvents);
  else blocker.addComponent(Button).node.on(Node.EventType.TOUCH_END, dismiss);
  refreshStatus();
  ui.schedule(refreshStatus, 0.16);
  panel.setScale(0.88, 0.88, 1);
  tween(panel)
    .to(0.18, { scale: Vec3.ONE }, { easing: "backOut" })
    .start();
}

export function showPastureProductionSpeedUp(ui: any, options: CropMaturityDialogOptions) {
  if (ui.dialogRoot.getChildByName("CropMaturityDialog") ||
      ui.dialogRoot.getChildByName("DialogOverlay")) return;
  showCropMaturityDialog(ui, {
    preserveExisting: true,
    progressLabel: "生产进度",
    prompt: "使用钻石或牧场加速券，立即完成",
    diamondAction: "钻石加速",
    ticketAction: "牧场加速券",
    finishedText: "该生产已完成或当前无法加速",
    ...options,
    ticketId: PASTURE_SPEED_TICKET_ID,
    ticketMissingText: "牧场加速券不足，可到集市工具区购买",
  });
}
