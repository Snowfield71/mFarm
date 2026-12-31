import { quantityColor } from "../shared/QuantityColor";
import {
  Color,
  Graphics,
  Label,
  Node,
  UIOpacity,
  UITransform,
  Vec3,
  Tween,
  tween,
  view,
} from "cc";

export type RewardFlightData = {
  icon: string;
  iconType?: "ui" | "item";
  count: number;
};

type RewardDestination = "inventory" | "gold" | "diamond";

function getRewardDestination(reward: RewardFlightData): RewardDestination {
  const icon = reward.icon.toLowerCase();
  if (icon === "gold" || icon === "rewardgold") return "gold";
  if (icon === "diamond" || icon === "rewarddiamond") return "diamond";
  return "inventory";
}

function getRewardTarget(ui: any, destination: RewardDestination): Node | null {
  if (destination === "inventory") {
    return (
      ui.node
        .getChildByName("BottomNav")
        ?.getChildByName("Nav_inventory")
        ?.getChildByName("Icon") || null
    );
  }
  const currencyArea = ui.topBar?.getChildByName("CurrencyArea");
  const pillName = destination === "gold" ? "goldPill" : "diamondPill";
  return currencyArea?.getChildByName(pillName) || null;
}

function playDestinationSquash(icon: Node) {
  if (!icon.isValid) return;
  const restingScale = icon.scale.clone();
  Tween.stopAllByTarget(icon);
  icon.setScale(restingScale);
  tween(icon)
    .to(0.07, {
      scale: new Vec3(restingScale.x * 1.16, restingScale.y * 0.78, restingScale.z),
    }, { easing: "quadOut" })
    .to(0.1, {
      scale: new Vec3(restingScale.x * 0.92, restingScale.y * 1.12, restingScale.z),
    }, { easing: "quadOut" })
    .to(0.16, { scale: restingScale }, { easing: "backOut" })
    .start();
}

// Detach the displayed miniature before the harvested tile is refreshed.
export function animateCropIconToInventory(ui: any, blockId: number): boolean {
  const tile: Node | undefined = ui.landTiles.find((n: Node) => n.name === `Land_${blockId}`);
  const icon = tile?.getChildByName("CropHarvestBubble")?.getChildByName("CropHarvestIcon");
  const target = getRewardTarget(ui, "inventory");
  const root: Node = ui.node;
  if (!icon?.isValid || !target?.isValid || !root?.isValid) return false;

  // Keep the original world position and scale, including the responsive farm scale.
  icon.setParent(root, true);
  const start = icon.position.clone();
  const end = new Vec3();
  root.inverseTransformPoint(end, target.worldPosition);
  const scale = icon.scale.clone();
  const controlX = start.x + (end.x - start.x) * 0.25;
  const controlY = Math.max(start.y, end.y) + 54;
  ui.__rewardAnimationToastSuppressUntil = Date.now() + 600;
  tween(icon)
    .to(0.64, {}, {
      onUpdate: (_, ratio) => {
        const t = ratio ?? 0;
        const u = 1 - t;
        icon.setPosition(
          u * u * start.x + 2 * u * t * controlX + t * t * end.x,
          u * u * start.y + 2 * u * t * controlY + t * t * end.y,
          start.z,
        );
        const factor = 1 + 0.55 * Math.sin(Math.PI * t) - 0.6 * t * t;
        icon.setScale(scale.x * factor, scale.y * factor, scale.z);
      },
    })
    .call(() => {
      icon.destroy();
      playDestinationSquash(target);
    })
    .start();
  return true;
}

// Presentation only. The caller has already settled the reward.
// Static geometry: animate transforms, never redraw paths every frame.
function revealSpecial(bubble: Node, id: string, hold: number) {
  const star = id === "luckyStar";
  const jade = id === "jade";
  if ((!star && !jade && id !== "mysteryBox") || hold < 0.25) return;

  const tint = star ? new Color(255, 175, 22) : jade
    ? new Color(21, 206, 148) : new Color(166, 89, 255);
  const light = star ? new Color(255, 252, 174) : jade
    ? new Color(193, 255, 233) : new Color(252, 224, 255);
  const layer = (name: string) => {
    const node = new Node(name);
    node.addComponent(UITransform).setContentSize(96, 96);
    bubble.addChild(node);
    const opacity = node.addComponent(UIOpacity);
    const g = node.addComponent(Graphics);
    return { node, g, opacity };
  };
  const halo = layer("RareHalo");
  const g = halo.g;
  for (const radius of [37, 32, 28, 25]) {
    g.fillColor = new Color(tint.r, tint.g, tint.b, 55);
    g.circle(0, 0, radius);
    g.fill();
  }
  if (jade) {
    for (const w of [23, 15, 7]) {
      g.fillColor = new Color(93, 255, 194, 105);
      g.moveTo(-w, -18);
      g.lineTo(-w * 0.8, 52);
      g.lineTo(0, 78 - w);
      g.lineTo(w * 0.8, 52);
      g.lineTo(w, -18);
      g.close();
      g.fill();
    }
  }
  g.strokeColor = light;
  g.lineWidth = 1.6;
  g.circle(0, 0, 26);
  g.stroke();
  halo.node.setSiblingIndex(0);

  const sparks = layer("RareSparkles");
  const pen = sparks.g;
  const n = star ? 7 : jade ? 10 : 8;
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n + 0.24;
    const radius = i % 2 ? 35 : 29;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    const size = i % 2 ? 4 : 7;
    for (const border of [1.35, 1]) {
      pen.fillColor = border === 1 ? light : tint;
      for (let j = 0; j < 8; j++) {
        const angle = j * Math.PI / 4;
        const r = size * border * (j % 2 ? 0.28 : 1);
        const px = x + Math.cos(angle) * r * 0.76;
        const py = y + Math.sin(angle) * r;
        if (j === 0) pen.moveTo(px, py);
        else pen.lineTo(px, py);
      }
      pen.close();
      pen.fill();
    }
  }

  const duration = Math.min(hold, star ? 0.68 : jade ? 1 : 0.86);
  const origin = bubble.position.clone();
  // End exactly at the ordinary flight origin before the Bézier takes over.
  tween(halo.node).to(duration, {}, {
    onUpdate: (_, ratio) => {
      const t = ratio ?? 0;
      const fade = Math.min(1, (1 - t) * 3);
      const rise = Math.sin(Math.PI * t);
      const lift = star ? 12 * rise : jade ? 18 * rise
        : Math.abs(Math.sin(2 * Math.PI * t)) * (19 - 14 * t);
      bubble.setPosition(origin.x, origin.y + lift, origin.z);
      sparks.node.angle = (star ? 48 : jade ? -16 : 28) * t;
      const zoom = 0.84 + 0.34 * t;
      sparks.node.setScale(zoom, zoom, 1);
      sparks.opacity.opacity = Math.round(255 * fade);
      halo.opacity.opacity = Math.round(255 * fade);
      if (jade) halo.node.setScale(1, 0.52 + 0.48 * rise, 1);
    },
  }).call(() => {
    halo.node.destroy();
    sparks.node.destroy();
  }).start();
}

export function animateRewardsToInventory(
  ui: any,
  rewards: RewardFlightData[],
  startWorld: Vec3,
  timing = { hold: 1, duration: 0.78 },
): boolean {
  const root: Node | undefined = ui.bubbleRoot;
  if (!root || !root.isValid || rewards.length === 0) return false;

  const visibleRewards = rewards
    .slice(0, 12)
    .map((reward) => ({
      reward,
      target: getRewardTarget(ui, getRewardDestination(reward)),
    }))
    .filter((entry): entry is { reward: RewardFlightData; target: Node } =>
      Boolean(entry.target?.isValid),
    );
  if (visibleRewards.length === 0) return false;

  // A visible flight already communicates what was received. Suppress the
  // generic top toast emitted by the same successful action.
  ui.__rewardAnimationToastSuppressUntil = Date.now() + 600;

  root.active = true;
  root.setSiblingIndex(ui.node.children.length - 1);
  const rootTransform =
    root.getComponent(UITransform) || root.addComponent(UITransform);
  const visible = view.getVisibleSize();
  rootTransform.setContentSize(visible.width, visible.height);

  const start = rootTransform.convertToNodeSpaceAR(startWorld);
  const lastFlightForTarget = new Map<Node, number>();
  visibleRewards.forEach((entry, index) =>
    lastFlightForTarget.set(entry.target, index),
  );

  visibleRewards.forEach(({ reward, target: targetNode }, index) => {
    const target = rootTransform.convertToNodeSpaceAR(targetNode.worldPosition);
    const bubble = new Node(`RewardFlight_${index}`);
    bubble.addComponent(UITransform).setContentSize(48, 48);
    const col = index % 4;
    const row = Math.floor(index / 4);
    const spreadX =
      (col - (Math.min(4, visibleRewards.length) - 1) / 2) * 42;
    const spreadY = row * 44;
    const origin = new Vec3(start.x + spreadX, start.y + 30 + spreadY, 0);
    bubble.setPosition(origin);
    bubble.setScale(new Vec3(0.15, 0.15, 1));
    const disc = new Node("RewardDisc");
    disc.addComponent(UITransform).setContentSize(46, 46);
    ui.applyUiIcon("rewardDisc", disc);
    bubble.addChild(disc);

    const icon =
      reward.iconType === "item"
        ? ui.createItemIcon(reward.icon, 30, true)
        : new Node("RewardFlightIcon");
    if (reward.iconType !== "item") {
      icon.addComponent(UITransform).setContentSize(30, 30);
      ui.applyUiIcon(reward.icon, icon);
    }
    icon.setPosition(0, 5);
    bubble.addChild(icon);
    const count: Node = ui.makeLabel(
      `x${reward.count}`, 9, quantityColor(), true, 0, -15, 26, 11,
    );
    const label = count.getComponent(Label)!;
    label.enableWrapText = false;
    label.overflow = Label.Overflow.SHRINK;
    bubble.addChild(count);
    const opacity = bubble.addComponent(UIOpacity);
    root.addChild(bubble);
    if (reward.iconType === "item") revealSpecial(bubble, reward.icon, timing.hold);

    tween(bubble)
      .to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: "backOut" })
      .start();

    const state = { t: 0 };
    const control = new Vec3(
      origin.x + (target.x - origin.x) * 0.32 - 42 - index * 2,
      Math.max(origin.y, target.y) + 82 + row * 12,
      0,
    );
    tween(state)
      .delay(timing.hold + index * 0.035)
      .to(
        timing.duration,
        { t: 1 },
        {
          easing: "quadIn",
          onUpdate: () => {
            if (!bubble.isValid) return;
            const t = state.t;
            const oneMinusT = 1 - t;
            bubble.setPosition(
              oneMinusT * oneMinusT * origin.x +
                2 * oneMinusT * t * control.x +
                t * t * target.x,
              oneMinusT * oneMinusT * origin.y +
                2 * oneMinusT * t * control.y +
                t * t * target.y,
            );
            const scale = Math.max(0.28, 1 - t * 0.72);
            bubble.setScale(new Vec3(scale, scale, 1));
            opacity.opacity = Math.round(255 * Math.min(1, (1 - t) * 1.8));
          },
        },
      )
      .call(() => {
        if (bubble.isValid) bubble.destroy();
        if (lastFlightForTarget.get(targetNode) === index) {
          playDestinationSquash(targetNode);
        }
      })
      .start();
  });
  return true;
}

export function animateItemToInventory(
  ui: any,
  itemId: string,
  count: number,
  startWorld: Vec3,
): boolean {
  return animateRewardsToInventory(
    ui,
    [{ icon: itemId, iconType: "item", count }],
    startWorld,
  );
}
