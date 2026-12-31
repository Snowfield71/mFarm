import { openLedger } from "../panels/MainUIBusiness";
import { ImageCache } from "../../../utils/ImageCache";
import { WORKSHOPS } from "../../../config/RecipeConfig";
import { openConstructionPlayer, openProductionQueue, openWorkshopPlayer } from "../panels/WorkshopPlayer";
import { drawWorkshopHub, workshopMotionSpec } from "../panels/MainUICraftPanel";
import { updateBottomNavState } from "../panels/MainUIPanelCore";
import { ACHIEVEMENTS } from "../../../config/AchievementConfig";
import { PLAYER_TITLES } from "../../../config/TitleConfig";
import {
  director, Director,
  BlockInputEvents,
  Button,
  Color,
  Graphics,
  Label,
  LabelOutline,
  Node,
  NodePool,
  Tween,
  UIOpacity,
  UITransform,
  Vec3,
  tween,
  view,
} from "cc";
import { PREVIEW } from "cc/env";
import { Design, DEV_FARM } from "../../../config/GameConfig";
import { drawConstructionFrame, fillRoundRect, strokeRoundRect } from "../../utils/UIDraw";
import type { PanelName } from "./MainUITypes";
import { getSeasonInfo, SEASON_LABELS, Season } from "../../../config/SeasonConfig";
import { GameManager } from "../../../core/GameManager";
import { InventorySystem } from "../../../systems/InventorySystem";
import { LandSystem } from "../../../systems/LandSystem";
import { animateRewardsToInventory } from "../shared/MainUIRewardAnimation";
import { setTextButtonVisual, setTextButtonLabel } from "../../utils/UIWidgetFactory";

const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];
type ReactionFrame = readonly [number, number, number, number?, boolean?];
export type AvatarFeedback = "plant" | "harvest" | "craft" | "reward" | "level" | "welcome";
const REACTIONS: Record<AvatarFeedback, {rank: number; frames: readonly ReactionFrame[]}> = {
  welcome: { rank:5, frames:[[0,1,.10],[5,2,.18,5,true],[5,2,.70,1,true],[0,1,.20]] },
  plant: { rank:0, frames:[[0,1,.09],[0,3,.24],[0,0,.15]] },
  harvest: { rank:1, frames:[[0,1,.12],[6,1,.19],[6,1,.37],[0,1,.12]] },
  craft: { rank:2, frames:[[1,1,.11],[4,1,.12,1,true],[4,1,.32,0,true],[1,1,.12]] },
  reward: { rank:3, frames:[[0,1,.09],[5,2,.14,3,true],[5,2,.31,0,true],[0,1,.11]] },
  level: { rank:4, frames:[[0,1,.09],[5,2,.13,5,true],[5,2,.14,1,true],[5,2,.12,4,true],[5,2,.30,0,true],[0,1,.13]] },
};
const AVATAR_SPARKLE = { x: -.4, y: .22, size: .18 };
const AVATAR_HOLD_ITEM = { x: 0, y: -.215, size: .205 };
type Art = { body: Node; face: Node; outfit: Node; scarf: Node; size: number; star?: Node; heldItem?: Node; heldItemId?: string; baseY?: number; dy?: number; pose?: number; expression?: number; season?: Season };
type FeedbackRequest = { kind: AvatarFeedback; itemId?: string };
type Avatar = { art: Art; season: Season;
  pending?: FeedbackRequest; playing?: AvatarFeedback };
const avatars = new WeakMap<Node, Avatar>();

function child(parent: Node, name: string, x: number, y: number, w: number, h: number) {
  const node = new Node(name);
  node.setPosition(x, y);
  node.addComponent(UITransform).setContentSize(w, h);
  parent.addChild(node);
  return node;
}

function makeArt(root: Node, size: number): Art {
  const body = root;
  const face = child(root, "AvatarExpression", 0, 0, size, size);
  const outfit = child(root, "AvatarOutfit", 0, 0, size, size);
  const scarf = child(root, "AvatarScarf", 0, 0, size, size);
  scarf.active = false;
  return { body, face, outfit, scarf, size };
}

function paint(ui: any, art: Art, season: Season, pose: number, expression: number) {
  if (art.pose !== pose) {
    art.pose = pose;
    ui.applyUiIcon("avatarMotionPose" + pose, art.body);
  }
  if (art.season !== season) {
    art.season = season;
    ui.applyUiIcon("avatarMotionOutfit" + SEASONS.indexOf(season), art.outfit);
    art.scarf.active = season === "winter";
    if (art.scarf.active) ui.applyUiIcon("avatarMotionScarf", art.scarf);
  }
  if (art.expression !== expression) {
    art.expression = expression;
    art.face.active = expression !== 0;
    if (expression) ui.applyUiIcon("avatarMotionFace" + expression, art.face);
  }
}

function paintViews(ui: any, state: Avatar, pose: number, expression: number) {
  paint(ui, state.art, state.season, pose, expression);
}

function showHeldItem(ui: any, art: Art, itemId?: string) {
  if (itemId && itemId !== art.heldItemId) {
    art.heldItem?.destroy();
    const {x,y,size}=AVATAR_HOLD_ITEM;
    const icon: Node=ui.createItemIcon(itemId,size*art.size,true);
    icon.name="AvatarHeldItem";
    icon.setPosition(x*art.size,y*art.size);
    art.body.addChild(icon);
    art.heldItem=icon;
    art.heldItemId=itemId;
  }
  if(art.heldItem && art.heldItem.active!==!!itemId) art.heldItem.active=!!itemId;
}

function playReaction(ui: any, state: Avatar, kind: AvatarFeedback, itemId?:string) {
  const reaction = REACTIONS[kind];
  Tween.stopAllByTarget(state.art.body);
  const present = (pose: number, expression: number, dy: number, glitter: boolean) => {
    if(pose===6 && !itemId) pose=0;
    paintViews(ui, state, pose, expression);
    const art = state.art;
    if (!art.body.isValid) return;
    showHeldItem(ui,art,pose===6 ? itemId : undefined);
    if (dy !== (art.dy ?? 0)) {
      art.baseY ??= art.body.position.y;
      art.dy = dy;
      art.body.setPosition(art.body.position.x, art.baseY + dy);
    }
    if (glitter && !art.star) {
      const {x,y,size}=AVATAR_SPARKLE;
      art.star = child(art.body,"AvatarFeedbackSparkle",x*art.size,y*art.size,size*art.size,size*art.size);
      ui.applyUiIcon("avatarMotionSparkle",art.star);
    }
    if (art.star && art.star.active !== glitter) art.star.active = glitter;
  };
  const animation=tween(state.art.body).bindNodeState(true);
  for(const [pose, face, seconds, dy=0, star=false] of reaction.frames) {
    animation.call(()=>present(pose,face,dy,star)).delay(seconds);
  }
  animation.call(()=>{
    present(0,0,0,false);
    state.playing=undefined;
  }).start();
}

export function queueAvatarFeedback(ui: any,kind: AvatarFeedback,itemId?:string) {
  const image=ui.topBar?.getChildByName("Avatar")?.getChildByName("AvatarImage");
  const state=image && avatars.get(image);
  if(!state || !image.isValid || !image.active) return;
  if(state.playing && REACTIONS[kind].rank<=REACTIONS[state.playing].rank) return;
  const alreadyQueued=!!state.pending;
  if(!state.pending || REACTIONS[kind].rank>REACTIONS[state.pending.kind].rank ||
      (kind==="harvest" && state.pending.kind==="harvest" && !state.pending.itemId && itemId)) {
    state.pending={kind,itemId};
  }
  if(alreadyQueued) return;
  ui.scheduleOnce(()=>{
    const next=state.pending;
    state.pending=undefined;
    if(!next || !image.isValid || !image.active || state.playing === "welcome") return;
    state.playing=next.kind;
    playReaction(ui,state,next.kind,next.itemId);
  },.12);
}

function mountAvatarMotion(ui: any, image: Node, season: Season) {
  const state: Avatar = { art: makeArt(image, 88), season };
  avatars.set(image, state);
  paintViews(ui, state, 0, 0);
}

function updateAvatarMotionSeason(ui: any, image: Node, season: Season): boolean {
  const state = avatars.get(image);
  if (!state) return false;
  state.season = season;
  paintViews(ui, state, state.art.pose ?? 0, state.art.expression ?? 0);
  return true;
}

function getSeasonBackgroundIcon(world: "farm" | "pasture", season: Season): string {
  const backgrounds: Record<Season, { farm: string; pasture: string }> = {
    spring: { farm: "bgFarmSkyHills", pasture: "bgPastureFence" },
    summer: { farm: "bgFarmSummer", pasture: "bgPastureSummer" },
    autumn: { farm: "bgFarmAutumn", pasture: "bgPastureAutumn" },
    winter: { farm: "bgFarmWinter", pasture: "bgPastureWinter" },
  };
  return backgrounds[season][world];
}

const SEASON_SUFFIX: Record<Season, string> = {
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
};

function getSeasonAvatarIcon(season: Season): string {
  return `avatarFarmgirl${SEASON_SUFFIX[season]}`;
}

const NAV_DECOR: Record<string, [number, number]> = {
  inventory: [-1.75, 7.2], shop: [16, 16], task: [11, -11], orders: [12, -11],
};

function applySeasonCharacterAndNavArt(ui: any, season: Season) {
  const avatarImage = ui.topBar
    ?.getChildByName("Avatar")
    ?.getChildByName("AvatarImage");
  if (avatarImage && !updateAvatarMotionSeason(ui, avatarImage, season)) {
    ui.applyUiIcon(getSeasonAvatarIcon(season), avatarImage);
  }

  const nav = ui.node?.getChildByName("BottomNav");
  for (const panel of Object.keys(NAV_DECOR)) {
    const decor = nav?.getChildByName(`Nav_${panel}`)?.getChildByName("Icon")?.getChildByName("SeasonDecor");
    if (decor) ui.applyUiIcon(`nav${SEASON_SUFFIX[season]}`, decor);
  }
  const craftSeason = ui.panels.craft?.getChildByName("Body")?.getChildByName("CraftRecipeSection")?.getChildByName("CraftSeason");
  if (craftSeason) ui.applyUiIcon(`nav${SEASON_SUFFIX[season]}`, craftSeason);
}

const TOP_BAR_TEXT_STYLE = {
  title: new Color(88, 45, 24),
  secondary: new Color(126, 78, 43),
  outline: new Color(255, 246, 225),
};

function applySeasonTextStyle(ui: any, _season: Season) {
  const style = TOP_BAR_TEXT_STYLE;
  const title = ui.topBar?.getChildByName("FarmTitle");
  const seasonLabel = ui.topBar?.getChildByName("SeasonLabel");
  const level = ui.topBar
    ?.getChildByName("LevelBadge")
    ?.getChildByName("LevelText");
  const levelLabel = level?.getComponent(Label);
  if (levelLabel) levelLabel.color = new Color(88, 45, 24);
  level?.getComponent(LabelOutline)?.destroy();
  for (const [node, color, width] of [
    [title, style.title, 2],
    [seasonLabel, style.secondary, 1.2],
  ] as Array<[Node | null | undefined, Color, number]>) {
    if (!node?.isValid) continue;
    const label = node.getComponent(Label);
    if (label) label.color = color;
    const outline = node.getComponent(LabelOutline) ?? node.addComponent(LabelOutline);
    outline.color = style.outline;
    outline.width = width;
  }
}

export function createBackground(ui: any) {
  const vs = view.getVisibleSize();
  const artBg = new Node("ArtBackground");
  artBg.addComponent(UITransform).setContentSize(vs.width, vs.height);
  artBg.setPosition(0, 0);
  ui.applyUiIcon(getSeasonBackgroundIcon("farm", getSeasonInfo().season), artBg);
  ui.node.addChild(artBg);
  artBg.setSiblingIndex(ui.node.children.length - 1);
  ui.artBackground = artBg;
}

export function createSeasonalEffectLayer(ui: any) {
  const vs = view.getVisibleSize();
  const layer = new Node("SeasonalScreenEffects");
  layer.addComponent(UITransform).setContentSize(vs.width, vs.height);
  layer.setPosition(0, 0);
  ui.node.addChild(layer);
  ui.seasonEffectLayer = layer;
  // Particles must be visible from the physical top edge, including over the
  // top bar, while panels/dialogs created later remain above this layer.
  const topBarIndex = ui.topBar?.getSiblingIndex?.() ?? -1;
  if (topBarIndex >= 0) layer.setSiblingIndex(topBarIndex + 1);
  ui.seasonParticlePool = ui.seasonParticlePool || new NodePool();
  ui.activeSeasonParticles =
    ui.activeSeasonParticles || new Set<Node>();
  ui.seasonVisualKey = "";
  syncSeasonPresentation(ui, true);
}

function syncSeasonPresentation(ui: any, force = false) {
  const season = getSeasonInfo().season;
  const key = `${ui.activeWorld}:${season}`;
  if (!force && ui.seasonVisualKey === key) return season;
  const previousSeason = ui.seasonVisualKey
    ? ui.seasonVisualKey.split(":").pop()
    : "";
  ui.seasonVisualKey = key;
  ui.particleSeason = season;
  if (ui.activeWorld === "workshop") {
    ui.applyUiIcon("bgWorkshop" + SEASON_SUFFIX[season], ui.artBackground);
    ui.workshopRoot.emit("workshop-season", SEASON_SUFFIX[season]);
  } else {
    ui.applyUiIcon(getSeasonBackgroundIcon(ui.activeWorld, season), ui.artBackground);
  }
  applySeasonTextStyle(ui, season);
  applySeasonCharacterAndNavArt(ui, season);
  // Farm/pasture switches only replace the scene background. Existing seasonal
  // particles keep moving and are rebuilt only when the season changes.
  if (previousSeason !== season && ui.seasonEffectLayer?.isValid) {
    ui.seasonEffectTimer = 0;
    recycleAllSeasonParticles(ui);
    if (previousSeason) ui.refreshLand?.();
  }
  return season;
}

export function updateSeasonPresentation(ui: any, dt: number) {
  // World switching also synchronizes immediately. No need to re-evaluate
  // the real-world calendar or allocate a season key on every render frame.
  ui.seasonCheckIn = (ui.seasonCheckIn || 0) - dt;
  if (ui.seasonCheckIn <= 0 || !ui.particleSeason) {
    ui.particleSeason = syncSeasonPresentation(ui);
    ui.seasonCheckIn = 0.25;
  }
  if (!ui.seasonEffectLayer?.isValid) return;
  const season: Season = ui.particleSeason;
  ui.seasonEffectTimer += Math.min(dt, 0.25);
  const interval = season === "winter" ? 0.12 : season === "summer" ? 0.24 : season === "spring" ? 0.3 : 0.42;
  while (ui.seasonEffectTimer >= interval) {
    ui.seasonEffectTimer -= interval;
    spawnSeasonParticle(ui, season);
    if (season === "winter" && Math.random() > 0.48)
      spawnSeasonParticle(ui, season);
  }
}

function spawnSeasonParticle(ui: any, season: Season) {
  const layer = ui.seasonEffectLayer as Node;
  if (!layer?.isValid) return;
  const active = ui.activeSeasonParticles as Set<Node>;
  const activeCaps: Record<Season, number> = {
    spring: 24,
    summer: 22,
    autumn: 24,
    winter: 48,
  };
  if (active.size >= activeCaps[season]) return;
  const vs = view.getVisibleSize();
  const particleNames: Record<Season, string> = {
    spring: "SpringPetal",
    summer: "SummerPollen",
    autumn: "FallingLeaf",
    winter: "Snowflake",
  };
  const pool = ui.seasonParticlePool as NodePool;
  const particle = pool.size() > 0 ? pool.get()! : createSeasonParticleNode();
  particle.name = particleNames[season];
  particle.active = true;
  particle.angle = 0;
  (particle as any).__seasonParticleActive = true;
  active.add(particle);
  const startX = (Math.random() - 0.5) * (vs.width + 40);
  const startY = vs.height / 2 + 18;
  const driftRange =
    season === "winter" ? 75 : season === "summer" ? 55 : 130;
  const drift = (Math.random() - 0.5) * driftRange;
  const duration =
    season === "winter"
      ? 6.5 + Math.random() * 4
      : season === "summer"
        ? 7 + Math.random() * 4
        : 5 + Math.random() * 3;
  particle.setPosition(startX, startY);
  const opacity = particle.getComponent(UIOpacity)!;
  opacity.opacity = season === "summer" ? 175 : season === "winter" ? 205 : 225;
  // The pooled node keeps its own random drawing. Rebuild geometry only on a season change.
  if ((particle as any).__drawnSeason !== season) {
    (particle as any).__drawnSeason = season;
    const graphics = particle.getComponent(Graphics)!;
    graphics.clear();
    if (season === "winter") {
      const radius = 1.8 + Math.random() * 2.2;
      graphics.fillColor = new Color(255, 255, 255, 235);
      graphics.circle(0, 0, radius);
      graphics.fill();
    } else if (season === "autumn") {
      const colors = [
        new Color(226, 132, 45, 245),
        new Color(205, 94, 43, 245),
        new Color(235, 171, 55, 245),
        new Color(167, 112, 49, 245),
      ];
      graphics.fillColor = colors[Math.floor(Math.random() * colors.length)];
      graphics.ellipse(0, 0, 5.5, 2.8);
      graphics.fill();
      graphics.strokeColor = new Color(120, 74, 39, 210);
      graphics.lineWidth = 1;
      graphics.moveTo(-4, 0);
      graphics.lineTo(5, 0);
      graphics.stroke();
      particle.angle = Math.random() * 180;
    } else if (season === "spring") {
      const petalColors = [
        new Color(255, 187, 205, 238),
        new Color(255, 218, 227, 242),
        new Color(250, 244, 229, 235),
      ];
      graphics.fillColor =
        petalColors[Math.floor(Math.random() * petalColors.length)];
      graphics.ellipse(0, 0, 4.8, 2.5);
      graphics.fill();
      graphics.strokeColor = new Color(205, 126, 145, 155);
      graphics.lineWidth = 0.8;
      graphics.ellipse(0, 0, 4.8, 2.5);
      graphics.stroke();
      particle.angle = Math.random() * 180;
    } else {
      const radius = 1.3 + Math.random() * 1.8;
      graphics.fillColor =
        Math.random() > 0.35
          ? new Color(255, 229, 105, 215)
          : new Color(191, 231, 122, 205);
      graphics.circle(0, 0, radius);
      graphics.fill();
      graphics.strokeColor = new Color(255, 249, 194, 120);
      graphics.lineWidth = 1.2;
      graphics.circle(0, 0, radius + 1.4);
      graphics.stroke();
    }
  } else if (season === "autumn" || season === "spring") {
    particle.angle = Math.random() * 180;
  }
  layer.addChild(particle);
  const target = new Vec3(startX + drift, -vs.height / 2 - 24, 0);
  tween(particle)
    .to(duration, {
      position: target,
      angle:
        particle.angle +
        (season === "winter"
          ? 80
          : season === "summer"
            ? 120
            : 540 + Math.random() * 360),
    }, { easing: "linear" })
    .call(() => recycleSeasonParticle(ui, particle))
    .start();
  tween(opacity)
    .delay(duration * 0.72)
    .to(duration * 0.28, { opacity: 0 }, { easing: "quadIn" })
    .start();
}

const MAX_SEASON_PARTICLE_POOL = 56;

function createSeasonParticleNode(): Node {
  const particle = new Node("SeasonParticle");
  particle.addComponent(UITransform).setContentSize(18, 18);
  particle.addComponent(UIOpacity);
  particle.addComponent(Graphics);
  return particle;
}

function recycleSeasonParticle(ui: any, particle: Node) {
  if (!(particle as any).__seasonParticleActive) return;
  (particle as any).__seasonParticleActive = false;
  Tween.stopAllByTarget(particle);
  const opacity = particle.getComponent(UIOpacity);
  if (opacity) Tween.stopAllByTarget(opacity);
  (ui.activeSeasonParticles as Set<Node>)?.delete(particle);
  particle.removeFromParent();
  const pool = ui.seasonParticlePool as NodePool;
  if (pool?.size() < MAX_SEASON_PARTICLE_POOL) pool.put(particle);
  else particle.destroy();
}

function recycleAllSeasonParticles(ui: any) {
  const active = ui.activeSeasonParticles as Set<Node>;
  if (!active) return;
  [...active].forEach((particle) => recycleSeasonParticle(ui, particle));
}

export function disposeSeasonalEffects(ui: any) {
  recycleAllSeasonParticles(ui);
  const pool = ui.seasonParticlePool as NodePool;
  pool?.clear();
  ui.activeSeasonParticles?.clear?.();
}

// One non-modal guide for the whole session. Only game events advance the seven tasks.
type GuideStep = NonNullable<ReturnType<typeof GameManager.getInstance>["guideStep"]>;

export function createFarmGuide(ui: any) {
  const layer = new Node("FarmGuide");
  ui.node.addChild(layer);
  const space = layer.addComponent(UITransform);
  layer.active = false;
  const gm = GameManager.getInstance();
  const gifts = gm.starterGiftItems;
  let receiving = !!gifts?.length;
  let claimGift: (()=>void) | undefined;
  let flight = 0;
  let giftGuard: Node | undefined;
  const fade = layer.addComponent(UIOpacity);
  fade.opacity = 255;
  const giftTiming = {hold:.2, duration:.56};
  if (receiving) {
    const overlay = new Node("StarterGift");
    giftGuard = overlay;
    ui.node.addChild(overlay);
    layer.setSiblingIndex(ui.node.children.length - 1);
    const {width,height} = view.getVisibleSize();
    overlay.addComponent(UITransform).setContentSize(width,height);
    overlay.addComponent(BlockInputEvents);
    const dim = overlay.addComponent(Graphics);
    dim.fillColor = new Color(0,0,0,135);
    dim.rect(-width/2,-height/2,width,height);
    dim.fill();
    const panel = child(overlay,"StarterGiftPanel",0,Math.max(0,304-height/2),326,244);
    ui.applyUiIcon("inventorySellDialogBg",panel);
    panel.addChild(ui.makeLabel("新手礼包",20,new Color(102,53,25),true,0,85,240,30));
    gifts.forEach((item,index) => {
      const x = (index-(gifts.length-1)/2)*94;
      const slot = child(panel,"Gift_"+item.itemId,x,23,72,68);
      fillRoundRect(slot,72,68,14,new Color(255,252,231));
      strokeRoundRect(slot,72,68,14,new Color(224,173,102),2);
      slot.addChild(ui.createItemIcon(item.itemId,50,true));
      panel.addChild(ui.makeLabel(ui.itemName(item.itemId),12,new Color(100,63,33),true,x,-26,94,20));
      panel.addChild(ui.makeLabel("×"+item.count,14,new Color(57,121,54),true,x,-45,82,18));
    });
    const claim = child(panel,"ClaimStarterGift",0,-80,118,44);
    setTextButtonVisual(ui,claim,"confirm","领取",118,44,16);
    claimGift = () => {
      if (!receiving || !gm.claimStarterGift()) return;
      receiving = false;
      const start = panel.worldPosition.clone();
      // Keep the input blocker until the new spotlight is ready.
      panel.active = false;
      flight = giftTiming.hold + giftTiming.duration + (gifts.length-1)*.035 + .08;
      tween(overlay.addComponent(UIOpacity)).to(.22,{opacity:0}).start();
      tween(fade).to(.18,{opacity:0}).start();
      animateRewardsToInventory(ui,gifts.map(item=>({icon:item.itemId,iconType:"item",count:item.count})),
        start,giftTiming);
    };
    claim.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event:any)=>{
      event?.stopPropagation?.();
      claimGift?.();
    });
  }
  const avatar: Node = ui.topBar.getChildByName("Avatar");
  const image = avatar.getChildByName("AvatarImage")!;
  const sign = child(avatar, "GuideAway", 0, -4, 75, 75);
  ui.applyUiIcon("guideAway", sign);
  sign.setSiblingIndex(1);
  sign.addChild(ui.makeLabel("外出工作", 13, new Color(102, 53, 19), true, 0, -11, 68, 22));
  sign.active = false;
  let returning = false;
  function syncAvatar() {
    const away = !!GameManager.getInstance().guideStep?.action;
    if (away === sign.active) return;
    sign.active = away;
    image.active = false;
    returning = !away;
  }
  function returnAvatar(celebrate: boolean) {
    const state = avatars.get(image);
    returning = false;
    image.active = true;
    if (!state) return;
    state.pending = undefined;
    state.playing = "welcome";
    state.art.baseY = -12;
    image.setPosition(0, -52);
    const opacity = image.getComponent(UIOpacity)!;
    opacity.opacity = 0;
    tween(opacity).to(.25, {opacity:248}).start();
    tween(image).bindNodeState(true).to(.42, {position:new Vec3(0,-12,0)}, {easing:"backOut"})
      .call(() => {
        if (celebrate) playReaction(ui, state, "welcome");
        else if (!finishPending && !finishVisible) state.playing = undefined;
      }).start();
  }
  function startPlaying() {
    const state = avatars.get(image);
    if (!state || !finishVisible || started) return;
    started = true;
    image.setPosition(0,-12);
    playReaction(ui,state,"welcome");
  }
  const shade = new Node("GuideShade");
  layer.addChild(shade);
  const mask = shade.addComponent(Graphics);
  // Input always follows the new target, never the moving visual cutout.
  const guards = ["Top","Bottom","Left","Right"].map(side => {
    const guard = child(shade, "GuideBlock" + side, 0, 0, 1, 1);
    guard.addComponent(BlockInputEvents);
    return guard;
  });
  function strip(index: number, x: number, y: number, width: number, height: number) {
    const guard = guards[index];
    guard.active = width > 0 && height > 0;
    if (!guard.active) return;
    guard.setPosition(x + width / 2, y + height / 2);
    guard.getComponent(UITransform)!.setContentSize(width, height);
  }
  type Hole = { x:number; y:number; rx:number; ry:number };
  let lastHole = "", lastHit = "", frame = 0, lastFrame = -2;
  let drawn: Hole | undefined, from: Hole | undefined, focus: Node | undefined;
  let travel = 0;
  const glideDuration = .24;
  function spotlight(node: Node | undefined, dt: number, x:number, y:number, rx:number, ry = rx) {
    const {width,height} = view.getVisibleSize();
    const w = width/2, h = height/2;
    const hitKey = [x,y,rx,ry,width,height].join("/");
    if (lastHit !== hitKey) {
      lastHit = hitKey;
      const l = Math.max(-w,Math.min(w,x-rx)), r = Math.max(-w,Math.min(w,x+rx));
      const t = Math.max(-h,Math.min(h,y+ry)), b = Math.max(-h,Math.min(h,y-ry));
      strip(0,-w,t,width,h-t);
      strip(1,-w,-h,width,b+h);
      strip(2,-w,b,l+w,t-b);
      strip(3,r,b,w-r,t-b);
    }
    // Start from the last visible frame, including when a second tap interrupts.
    // A list scrolling under the same target should not restart the animation.
    if (!node || !focus || lastFrame !== frame-1) from = undefined;
    else if (node !== focus) {
      from = drawn && (drawn.x !== x || drawn.y !== y || drawn.rx !== rx || drawn.ry !== ry)
        ? {...drawn} : undefined;
      travel = 0;
    }
    focus = node;
    lastFrame = frame;
    if (from) {
      travel = Math.min(glideDuration,travel + dt);
      const t = travel/glideDuration;
      const k = t*t*(3-2*t);
      x = from.x + (x-from.x)*k;
      y = from.y + (y-from.y)*k;
      rx = from.rx + (rx-from.rx)*k;
      ry = from.ry + (ry-from.ry)*k;
      pointerOpacity.opacity = Math.round(255*Math.max(0,2*k-1));
      if (t >= 1) from = undefined;
    } else pointerOpacity.opacity = 255;
    const key = [x,y,rx,ry,width,height].join("/");
    if (key === lastHole) return;
    lastHole = key;
    drawn = {x,y,rx,ry};
    const left = Math.max(-w,Math.min(w,x-rx)), right = Math.max(-w,Math.min(w,x+rx));
    const top = Math.max(-h,Math.min(h,y+ry)), bottom = Math.max(-h,Math.min(h,y-ry));
    mask.clear();
    mask.fillColor = new Color(0,0,0,116);
    if (top<h) mask.rect(-w,top,width,h-top);
    if (bottom>-h) mask.rect(-w,-h,width,bottom+h);
    if (left>-w && top>bottom) mask.rect(-w,bottom,left+w,top-bottom);
    if (right<w && top>bottom) mask.rect(right,bottom,w-right,top-bottom);
    // Fill only the four outside wedges. Preserve the original target hitbox.
    const r = Math.min(12,(right-left)/3,(top-bottom)/3);
    if (r > 0) {
      for (const sx of [1,-1]) for (const sy of [1,-1]) {
        const cx = sx === 1 ? left : right, cy = sy === 1 ? bottom : top;
        mask.moveTo(cx,cy);
        for (let i=0;i<=8;i++) {
          const a = i*Math.PI/16;
          mask.lineTo(cx+sx*r*(1-Math.cos(a)),cy+sy*r*(1-Math.sin(a)));
        }
        mask.lineTo(cx,cy);
      }
    }
    mask.fill();
  }
  const card = child(layer, "GuideDialogue", 0, 0, 334, 152);
  ui.applyUiIcon("inventorySellDialogBg", card);
  function text(parent: Node, name: string, value: string, size: number, color: Color,
                x: number, y: number, w: number, h: number) {
    const node: Node = ui.makeLabel(value, size, color, true, x, y, w, h);
    node.name = name;
    parent.addChild(node);
    const label = node.getComponent(Label)!;
    label.overflow = Label.Overflow.CLAMP;
    node.getComponent(UITransform)!.setContentSize(w,h);
    return label;
  }
  const title = text(card, "GuideTitle", "", 16, new Color(107,49,18), -44, 48, 196, 24);
  const progress = text(card,"GuideCount","",14,new Color(92,103,36),24,48,60,24);
  progress.horizontalAlign = Label.HorizontalAlign.RIGHT;
  progress.node.active = false;
  function objective(value: string) {
    return value.replace(/^\d+\/7\s+/, "").replace(/ ›$/, "");
  }
  const body = text(card, "GuideText", "", 14, new Color(77,58,37), -44, -1, 196, 54);
  title.horizontalAlign = body.horizontalAlign = Label.HorizontalAlign.LEFT;
  body.verticalAlign = Label.VerticalAlign.TOP;
  body.enableWrapText = true;
  body.lineHeight = 18;
  body.overflow = Label.Overflow.CLAMP;
  const prompt = child(card,"GuidePrompt",0,-49,106,32);
  setTextButtonVisual(ui,prompt,"confirm","显示全文",106,32,13);
  const skip = child(card,"GuideSkip",-101,-49,82,32);
  setTextButtonVisual(ui,skip,"neutral","跳过引导",82,32,13);
  const socket = child(card, "GuidePortraitArea", 103, 2, 94, 94);
  const portrait = child(socket, "GuidePortrait", 0, 0, 94, 94);
  const mini = child(layer,"GuideReplay",0,0,110,38);
  setTextButtonVisual(ui,mini,"amber","小葵的提示 ›",110,38,13);

  const arrow = child(layer, "GuideCursor", 0, 0, 36, 36);
  ui.applyUiIcon("guideCursor", arrow);
  let handVisible = false;
  function useHand(hand: boolean) {
    if (handVisible === hand) return;
    handVisible = hand;
    ui.applyUiIcon(hand ? "guidePastureHand" : "guideCursor",arrow);
    const size = hand ? 42 : 36;
    arrow.getComponent(UITransform)!.setContentSize(size,size);
  }
  const pointerOpacity = arrow.addComponent(UIOpacity);
  pointerOpacity.opacity = 255;

  let step: GuideStep | null = null;
  let elapsed = 0, count = 0, collapsed = false, season = "", line = "";
  function reveal(n: number) {
    if (!step && !receiving) return;
    count = Math.min(n, line.length);
    body.string = line.slice(0, count);
    setTextButtonLabel(prompt,receiving ? "领取礼包" : count < line.length ? "显示全文" :
      step?.buildingId && !step.chapter ? "知道了" : "收起对话");
  }
  skip.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event.propagationStopped = true;
    if (step?.action === "shovel") setShovelMode(ui,false);
    GameManager.getInstance().skipGuide();
  });
  function readOrFold() {
    if (receiving) { reveal(line.length); return; }
    if (!step || flight > 0) return;
    if (count < line.length) reveal(line.length);
    else if (step.buildingId && !step.chapter) GameManager.getInstance().acknowledgeBuilding(step.buildingId);
    else collapsed = true;
  }
  card.on(Node.EventType.TOUCH_END,readOrFold);
  prompt.addComponent(Button).node.on(Node.EventType.TOUCH_END,(event:any)=>{
    event.propagationStopped = true;
    if (receiving) claimGift?.();
    else readOrFold();
  });
  mini.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event:any) => {
    event?.stopPropagation?.();
    collapsed = false;
  });

  // Resolve live nodes after panel redraws. Never retain a recycled inventory
  // cell or ticket as the next target, and never change the player's selection.
  function find(root: Node | null | undefined, name: string): Node | undefined {
    if (!root?.isValid || !root.activeInHierarchy) return;
    if (root.name === name) return root;
    for (const child of root.children) {
      const match = find(child, name);
      if (match) return match;
    }
  }
  type Hint = { node?: Node; message: string };
  // RewardFlight nodes share BubbleRoot with selectors. They are decoration,
  // not a popup, and must not interrupt the next step during a purchase/payout.
  function activeSelector(): Node | undefined {
    return ui.bubbleRoot?.children.find((n: Node) => n.isValid && n.activeInHierarchy &&
      (n.name === "SeedBubble" || n.name === "BuildingBubble"));
  }
  function panelHint(current: GuideStep): Hint | undefined {
    if (current.chapter) {
      if (ui.dialogRoot?.active) {
        if (ui.activeLivestockBuildingSlotId !== current.slotId) return;
        if (current.chapter !== "egg") return;
        const collect = find(ui.dialogRoot,"CoopCollect");
        if (collect?.getComponent(Button)?.interactable)
          return {node:collect,message:"点「收蛋」，收下第一枚鸡蛋吧！"};
        return;
      }
      const shop = ui.panels.shop;
      if (shop?.active && (current.chapter === "shop" || current.chapter === "place")) {
        if (current.chapter === "place")
          return {node:find(shop,"CatalogCloseHitArea") || find(shop,"Close"),message:"鸡舍已放进背包，关闭商城回牧场吧！"};
        const row = find(shop,"MarketplaceItem_chickenCoop");
        return {node:find(row,"MarketplaceBuy") || find(shop,"MarketplaceTabHit_2"),
          message:row ? "花 "+gm.coopPrice+" 金币买一座鸡舍，小鸡就有家啦！" : "打开建筑分类，找到鸡舍。"};
      }
      if (Object.keys(ui.panels).some(k=>ui.panels[k]?.active)) return;
      const selection = activeSelector();
      if (selection) {
        if (current.chapter !== "place" || selection.name !== "BuildingBubble") return;
        return {node:find(selection,"Building_chickenCoop"),
          message:"选中鸡舍，放下背包里的那一座。"};
      }
      if (ui.activeWorld !== "pasture") return {node:ui.worldSwitchButton,message:current.message};
      if (current.chapter === "shop")
        return {node:ui.shopEntry,message:"牧场可以养小鸡、收鸡蛋。先点商城，去买一座鸡舍吧！"};
      const node = ui.pastureTiles.find((n:Node)=>n.name==="Pasture_"+current.slotId);
      return {node,message:current.chapter === "place" ?
        "点亮着的石板，打开建筑选择界面。" : "小鸡已经下蛋啦！点鸡舍进去看看。"};
    }
    if (current.buildingId && ui.activeWorld === "pasture" && !ui.dialogRoot?.active &&
        !Object.keys(ui.panels).some(k=>ui.panels[k]?.active)) {
      const selector = activeSelector();
      if (selector) return {node:find(selector,"Building_"+current.buildingId),
        message:"点选"+current.title.replace(/^Lv\.\d+\s*|\s*›$/g,"")+"，放在刚才的空地上。"};
      if (!InventorySystem.getInstance().hasItems(current.buildingId,1))
        return {node:ui.shopEntry,message:current.message};
      const land = LandSystem.getInstance();
      const slot = land.getBuildingSlots().find(b=>b.state==="empty" && land.isPastureSlotUnlocked(b.id));
      const node = slot && ui.pastureTiles.find((tile:Node)=>tile.name==="Pasture_"+slot.id);
      return {node,message:node ? current.message : "牧场没有空位啦，先扩建一块空地吧。"};
    }
    if (!current.action) return;
    const action = current.action;
    const hint = (node: Node | undefined, message: string) => ({node, message});
    const dialog: Node = ui.dialogRoot;
    if (dialog?.active) {
      const ticket = find(dialog,"TicketMaturityCard");
      if (ticket && (current.waiting || action === "harvest"))
        return hint(ticket, current.waiting ? "点合成加速券，马上做好面粉！" : "点加速券催熟，马上收获小麦！");
      const sale = find(dialog, "GuideWheatSale");
      if (sale) return hint(find(sale, "SellArt") || find(sale, "Sell"), "只出售 1 份小麦。\n另外 3 份留给面粉，点出售吧！");
      const cancel = find(dialog,"CancelArt") || find(dialog,"Cancel");
      return hint(cancel, cancel ? "先取消这次出售，再按提示操作。" : "先处理当前弹窗，关掉后接着上一步。");
    }
    const selector = activeSelector();
    if (selector) {
      const seed = find(selector, "Seed_seedWheat");
      return seed && action === "plant" ? hint(seed, "选这袋小麦种子，种到刚才的空地里。") :
        hint(undefined, "点空白处收起选择框，再跟箭头走。");
    }
    const name = Object.keys(ui.panels).find(k => ui.panels[k]?.active);
    if (!name) {
      if (action === "craft") {
        if (ui.activeWorld === "workshop")
          return hint(ui.workshopRoot?.getChildByName("Workshop_0"), "点左上角的风车磨坊，研磨面粉。");
        return hint(ui.secondWorldButton, "点风车路牌，前往生产工坊。");
      }
      if (ui.activeWorld === "workshop" && !current.buildingId) return hint(ui.secondWorldButton, "点右侧木牌返回农场。");
      if (ui.activeWorld === "pasture") return hint(ui.worldSwitchButton, "先切回农场，接着做刚才那一步。");
      return;
    }
    const panel = ui.panels[name];
    const close = () => hint(find(panel,"WorkshopBack") || find(panel,"CatalogCloseHitArea") || find(panel,"Close"),
      "先关掉这个页面，再跟箭头走。\n" + objective(current.title).replace(/\s+\d+\/\d+$/, ""));
    if (action === "catalog" && name === "orders")
      return hint(close().node,"订单已交付！先关掉订单，再去看看新收录的面粉吧。");
    if (name === "quest")
      return hint(close().node,"收录完成！关掉图鉴，接着完成任务吧。");
    if (action === "sell" && name === "inventory") {
      const index = InventorySystem.getInstance().slots.findIndex(s => s?.itemId === "wheat" && s.count > 0);
      const cell = find(panel, "InventorySlot_" + index);
      return cell ? hint(cell, "点背包里的小麦，别选成种子哦！") :
        hint(find(panel,"InventoryTabHit_0"), "切到全部，找到收获的小麦。");
    }
    if (action === "buy" && name === "shop") {
      const row = find(panel,"MarketplaceItem_seedWheat") || find(panel,"Shop_seedWheat");
      return row ? hint(find(row,"MarketplaceBuy") || find(row,"Buy"), "点购买，买 1 袋小麦种子。") :
        hint(find(panel,"MarketplaceTabHit_0"), "切换到种子页，找到小麦种子。");
    }
    if (action === "craft" && name === "craft") {
      if (current.waiting) {
        const finish = InventorySystem.getInstance().hasItems("speedTicket",1) && find(panel,"CraftFinishButton");
        return finish ? hint(finish,"点一键完成，再用礼包里的合成加速券，不花钻石。") :
          hint(find(panel,"CraftProgressBg"),current.message);
      }
      return ui.selectedCraftRecipeId === "R001" ?
        hint(find(panel,"CraftActionButton"), "点研磨，用 3 份小麦和 20 金币制作面粉。") :
        hint(find(panel,"CraftRecipe_R001"), "先在配方列表中选中面粉。");
    }
    if (action === "deliver" && name === "orders") {
      const inv = InventorySystem.getInstance();
      const index = GameManager.getInstance().getFarmOrders().findIndex(o => inv.getItemCount(o.itemId) >= o.count);
      if (index >= 0) return hint(find(find(panel,"Ticket"+index),"Action"),"这张订单的货已经齐了，点交付吧！");
      return hint(close().node, "还缺货，先看订单需要什么，再回去加工吧！");
    }
    if (action === "claim" && name === "task") {
      const tasks = GameManager.getInstance().getTasks().filter(t=>!t.claimed && t.progress>=t.target);
      const task = tasks.find(t=>t.category==="daily") || tasks.find(t=>t.category===ui.taskCategory) || tasks[0];
      if (task) {
        if (task.category !== ui.taskCategory) {
          const tab = {main:0,daily:1,branch:2,special:3}[task.category];
          return hint(find(panel,"TaskTabHit_"+tab), task.category==="daily"
            ? "点「每日任务」，看看今天完成了哪些任务吧！" : "切换到有奖励的任务分类，找到领取按钮。");
        }
        const button = find(find(panel,"TaskCard_"+task.id),"TaskGoButton");
        if (button) return hint(find(button,"TaskGoButtonVisual") || button,"点「领取」，收下你的任务奖励吧！");
        return hint(undefined,"上下滑动任务列表，找到可以领取的任务。");
      }
    }
    return close();
  }

  function target(current: GuideStep): Node | undefined {
    if (current.buildingId) return InventorySystem.getInstance().hasItems(current.buildingId, 1)
      ? ui.worldSwitchButton : ui.shopEntry;
    if (current.action === "shovel") return ui.demolitionMode ? ui.landTiles[current.practicePlot!] : ui.shovelEntry;
    if (current.action === "catalog") return ui.node.getChildByName("CatalogEntry");
    if (current.action === "buy") return ui.shopEntry;
    if (current.action === "plant" || current.action === "harvest") {
      const blocks = LandSystem.getInstance().getAllBlocks();
      const find = (state: string) => blocks.find(b => b.state === state);
      const wheat = (state: string) => blocks.find(b => b.cropType === "wheat" && b.state === state);
      const plot = current.action === "plant" ? find("empty") ?? find("harvesting") ?? find("growing") :
        wheat("harvesting") ?? wheat("growing") ?? find("empty");
      return plot && ui.landTiles[plot.id];
    }
    const panels: Record<string, string> = { sell: "inventory", deliver: "orders", claim: "task" };
    return ui.node.getChildByName("BottomNav")?.getChildByName("Nav_" + panels[current.action!]);
  }

  let anchor: Node | undefined, inPanel = false;
  let pending: GuideStep | null | undefined;
  let surface: Node | undefined, selection = "", dockY: number | undefined;
  let bounceTime = 0;
  let finishPending = false, finishVisible = false, started = false;
  // Measure the target's own quad, not its decorative children or an enclosing
  // scroll viewport. Convert all corners to guide space, including nested scales.
  const artwork: Record<string,string> = {
    MarketplaceBuy:"MarketplaceBuyImage", CraftFinishButton:"CraftFinishVisual",
    CraftActionButton:"CraftActionVisual", TaskGoButton:"TaskGoButtonVisual",
  };
  const corner = new Vec3();
  function focusRect(target: Node, second?: Node) {
    let left=Infinity, right=-Infinity, bottom=Infinity, top=-Infinity;
    function include(node: Node) {
      const tr=node.getComponent(UITransform);
      if (!tr || tr.width<=0 || tr.height<=0) return;
      for(let i=0;i<4;i++) {
        corner.x=((i&1)-tr.anchorX)*tr.width;
        corner.y=((i>>1)-tr.anchorY)*tr.height;
        corner.z=0;
        tr.convertToWorldSpaceAR(corner,corner);
        space.convertToNodeSpaceAR(corner,corner);
        left=Math.min(left,corner.x); right=Math.max(right,corner.x);
        bottom=Math.min(bottom,corner.y); top=Math.max(top,corner.y);
      }
    }
    const skin=artwork[target.name] && target.getChildByName(artwork[target.name]);
    include(skin && skin.activeInHierarchy ? skin : target);
    if (second?.activeInHierarchy) include(second);
    if (!Number.isFinite(left)) return;
    return {x:(left+right)/2,y:(top+bottom)/2,rx:(right-left)/2,ry:(top-bottom)/2};
  }
  function guideTaskClose(task: Node, dt: number) {
    useHand(false);
    const close = find(task,"CatalogCloseHitArea") || find(task,"Close");
    layer.active = true;
    if (layer.getSiblingIndex() !== ui.node.children.length-1) layer.setSiblingIndex(ui.node.children.length-1);
    card.active = mini.active = false;
    shade.active = true;
    arrow.active = !!close && !(task as any).closing;
    if (!close || !arrow.active) { spotlight(undefined,dt,0,0,0); return; }
    const pos=focusRect(close);
    if (!pos) { arrow.active=false; spotlight(undefined,dt,0,0,0); return; }
    spotlight(close,dt,pos.x,pos.y,pos.rx,pos.ry);
    arrow.setScale(1,-1,1);
    arrow.setPosition(pos.x,pos.y-pos.ry-16);
  }

  // Multiple progress and inventory events may fire before the old tile or
  // popup is removed. Only present the final state of the frame.
  function commit(next: GuideStep | null) {
    syncAvatar();
    if (step?.action === "shovel" && next?.action !== "shovel" && ui.demolitionMode) setShovelMode(ui,false);
    if (next?.title === step?.title && next?.message === step?.message) return;
    const oldBuilding = step?.buildingId;
    step = next;
    if (!step) {
      layer.active = false;
      dockY = undefined;
      return;
    }
    const heading = objective(step.title);
    const quantity = !step.buildingId && heading.match(/\s+(\d+\/\d+)$/);
    progress.node.active = !!quantity;
    progress.string = quantity ? quantity[1] : "";
    title.string = step.chapter ? "第二章  "+heading : step.buildingId ? "牧场手册  "+heading :
      quantity ? heading.slice(0,-quantity[0].length) : heading;
    portrait.active = !step.buildingId;
    if (oldBuilding !== step.buildingId) {
      socket.getChildByName("GuideBuilding")?.destroy();
      if (step.buildingId) {
        const icon: Node = ui.createItemIcon(step.buildingId, 64, true);
        icon.name = "GuideBuilding";
        icon.setPosition(0, 2);
        socket.addChild(icon);
        if (step.chapter === "place") {
          icon.setScale(.35,.35,1);
          tween(icon).bindNodeState(true).to(.42,{scale:Vec3.ONE},{easing:"backOut"}).start();
        }
      }
    }
    collapsed = false;
  }

  function placeCard(half: number, targetY?: number, radius = 0) {
    const bottom = -half + 164, top = half - 212;
    // Keep the current dock across panels and steps unless it obstructs the
    // next action. Small screens can also use the margin above the bottom bar.
    if (dockY === undefined || Math.abs(dockY) > half - 80) dockY = bottom;
    if (targetY !== undefined && Math.abs(targetY - dockY) < 76 + radius + 3) {
      const options = [bottom, -half + 86, top, half - 86];
      const free = options.find(y => Math.abs(y - targetY) >= 76 + radius + 12);
      if (free !== undefined) dockY = free;
    }
    const y = card.position.y;
    if (y !== dockY) card.setPosition(0, dockY);
  }

  function update(dt: number) {
    frame++;
    if (receiving) {
      syncAvatar();
      if (!layer.active) {
        layer.active = card.active = true;
        skip.active = shade.active = mini.active = arrow.active = false;
        card.setPosition(0,-view.getVisibleSize().height/2+90);
        prompt.setPosition(-44,-49);
        title.string = "小葵  欢迎来到农场";
        line = "先领下新手礼包吧！种子和加速券会一起飞进背包。";
        ui.applyUiIcon(getSeasonAvatarIcon(getSeasonInfo().season),portrait);
      }
      elapsed += Math.min(dt,.1);
      reveal(Math.max(1,count,Math.floor(elapsed*24)));
      return;
    }
    if (flight > 0) {
      flight -= Math.min(dt,.1);
      if (flight > 0) return;
      giftGuard?.destroy();
      giftGuard = undefined;
      prompt.setPosition(0,-49);
      skip.active = true;
      line = "";
      fade.opacity = 0;
      layer.active = true;
      tween(fade).to(.32,{opacity:255},{easing:"quadOut"}).start();
      pending = gm.guideStep;
      if (!pending) layer.active = false;
    }
    const dirty = pending !== undefined;
    if (pending !== undefined) {
      commit(pending);
      pending = undefined;
    }
    if (finishPending) {
      syncAvatar();
      if (returning) returnAvatar(false);
      const task = ui.panels.task;
      if (task?.active && !ui.dialogRoot?.active) {
        guideTaskClose(task,dt);
        return;
      }
    }
    if (finishPending && (ui.dialogRoot?.active || Object.keys(ui.panels).some(k=>ui.panels[k]?.active))) {
      layer.active = false;
      return;
    }
    if (finishPending) {
      finishPending = false;
      finishVisible = true;
      layer.active = false;
      ui.showDialog("新手引导完成", "从播种到交付，你已经学会独立经营啦！接下来，种下你喜欢的作物吧。", [
        { text: "开始游戏", skin: "confirm", buttonY: -51, requireChoice:true, cb: startPlaying },
      ]);
    }
    if (finishVisible && ui.dialogRoot?.active) return;
    if (finishVisible) {
      finishVisible = false;
      surface = undefined;
      selection = "";
    }
    if (returning && !ui.dialogRoot?.active && !Object.keys(ui.panels).some(k=>ui.panels[k]?.active)) returnAvatar(true);
    if (!step) return;
    if (step.chapter === "shop" && ui.activeWorld === "pasture" && !ui.worldSwitching &&
        !ui.dialogRoot?.active && !Object.keys(ui.panels).some(k => ui.panels[k]?.active) &&
        gm.gold < gm.coopPrice) {
      layer.active = false;
      gm.deferCoopGuide();
      ui.showDialog("小葵的提示",
        "鸡舍需要 "+gm.coopPrice+" 金币，还差 "+(gm.coopPrice-gm.gold)+" 金币。回农场卖作物或交订单，攒够再来吧！", [
          {text:"稍后建造",skin:"neutral",cb:()=>{}},
          {text:"返回农场",skin:"confirm",cb:()=>switchWorld(ui,"farm")},
        ]);
      return;
    }
    if (step.buildingId && ui.worldSwitching) {
      layer.active = false;
      anchor = undefined;
      return;
    }
    if (ui.panels.quest?.active && ui.panels.quest.getChildByName("CatalogReveal")?.active) {
      layer.active = false;
      surface = undefined;
      anchor = undefined;
      return;
    }
    const panel = Object.keys(ui.panels).find(k => ui.panels[k]?.active);
    const root = ui.dialogRoot?.active ? ui.dialogRoot.children?.[ui.dialogRoot.children.length - 1] || ui.dialogRoot :
      activeSelector() || (panel && ui.panels[panel]);
    const key = [ui.activeWorld,ui.inventoryCategory,ui.shopCategory,ui.taskCategory,ui.selectedCraftRecipeId].join("/");
    if (dirty || surface !== root || selection !== key || !anchor?.isValid || !anchor.activeInHierarchy ||
        (!inPanel && (step.action === "shovel" || step.action === "harvest" || step.action === "plant"))) {
      surface = root;
      selection = key;
      const context = panelHint(step);
      inPanel = !!context;
      layer.active = inPanel || (ui.activeWorld !== "pasture" && !ui.dialogRoot?.active &&
        !activeSelector() && !Object.keys(ui.panels).some(key => ui.panels[key]?.active));
      if (!layer.active) {
        // The room stays mounted while the first hen walks in. Drop the
        // outside tile so the enabled action is resolved on the next frame.
        if (step.buildingId) anchor = undefined;
        return;
      }
      if (inPanel && layer.getSiblingIndex() !== ui.node.children.length - 1)
        layer.setSiblingIndex(ui.node.children.length - 1);
      anchor = context ? context.node : target(step);
      const message = context?.message ?? (step.action === "shovel" && ui.demolitionMode
        ? "点亮着的第 5 株小麦。铲除不返还种子，也不会收获作物哦！" : step.message);
      if (line !== message) {
        line = message;
        collapsed = false;
        elapsed = 0;
        reveal(1);
      }
      const nextSeason = getSeasonInfo().season;
      if (season !== nextSeason) {
        season = nextSeason;
        ui.applyUiIcon(getSeasonAvatarIcon(nextSeason), portrait);
      }
    }
    if (!layer.active) return;
    const half = view.getVisibleSize().height / 2;
    if (collapsed) mini.setPosition(0, half - 157);
    elapsed += Math.min(dt, .1);
    bounceTime += Math.min(dt, .1);
    const ticketPrompt = ui.dialogRoot?.active && anchor?.name === "TicketMaturityCard";
    card.active = !collapsed && !ticketPrompt;
    const waiting = step.waiting && panel === "craft" && !ui.dialogRoot?.active &&
      anchor?.name !== "CraftFinishButton";
    const hasTarget = !!anchor?.isValid && anchor.activeInHierarchy;
    shade.active = !collapsed && (!ui.dialogRoot?.active || (step.chapter === "egg" && anchor?.name === "CoopCollect")) && (!!waiting || hasTarget);
    mini.active = collapsed && !ticketPrompt;
    if (!collapsed && count < line.length) {
      const n = Math.floor(elapsed * 24);
      if (n > count) reveal(n);
    }
    arrow.active = hasTarget && !waiting;
    if (waiting && !collapsed) {
      // Keep the bar readable, not the paid finish button. The first frame
      // may precede creation of the dynamic progress section.
      const bar = hasTarget && anchor ? focusRect(anchor.getChildByName("ProgressTrackSkin") || anchor,
        find(ui.panels.craft,"CraftProgressText")) : undefined;
      if (bar) {
        spotlight(anchor,dt,bar.x,bar.y,bar.rx,bar.ry);
        placeCard(half,bar.y,bar.ry);
      } else {
        spotlight(undefined,dt,0,0,0);
        placeCard(half);
      }
      return;
    }
    if (!arrow.active || !anchor) {
      placeCard(half);
      return;
    }
    const pos = focusRect(anchor);
    if (!pos) {
      arrow.active=false;
      if (shade.active) spotlight(undefined,dt,0,0,0);
      return;
    }
    const {rx,ry} = pos;
    if (shade.active) spotlight(anchor,dt,pos.x,pos.y,rx,ry);
    else pointerOpacity.opacity = 255;
    if (!collapsed) placeCard(half, pos.y, ry);
    useHand(anchor === ui.worldSwitchButton && ui.activeWorld !== "pasture");
    if (handVisible) {
      arrow.setScale(1,1,1);
      arrow.setPosition(pos.x,pos.y+ry+21+4*(1+Math.cos(bounceTime*7)));
      return;
    }
    const bounce = 4 * Math.sin(bounceTime * 6);
    const below = pos.y + ry + 32 > half ||
      (!collapsed && card.position.y > pos.y && card.position.y - pos.y < ry + 112);
    arrow.setScale(1, below ? -1 : 1, 1);
    arrow.setPosition(pos.x, pos.y + (below ? -1 : 1) * (ry + 16 + bounce));
  }
  return {
    update,
    finish() { finishPending = true; },
    showingInstructions: () => layer.active && !collapsed && !!step?.action,
    allowsLand(id: number) {
      if (receiving || flight > 0 || finishPending || finishVisible) return false;
      if (step?.action === "shovel")
        return !!ui.demolitionMode && !inPanel && step.practicePlot === id && anchor === ui.landTiles[id];
      if (!step || !layer.active || collapsed) return true;
      // A seed selector can forward a touch to another plot on the next frame.
      if (activeSelector() || ui.dialogRoot?.active) return false;
      if (!shade.active) return true;
      return !inPanel && !!anchor?.isValid && anchor === ui.landTiles[id];
    },
    show(next: GuideStep | null) {
      pending = next;
    },
  };
}

export function createTopBar(ui: any) {
  const vs = view.getVisibleSize();
  const cardW = Design.WIDTH - 20;
  const cardH = 118;
  ui.topBar = new Node("TopBar");
  ui.topBar.setPosition(0, vs.height / 2 - 76);
  ui.topBar.addComponent(UITransform).setContentSize(Design.WIDTH, 144);

  const shadow = new Node("TopShadow");
  shadow.setPosition(0, -7);
  fillRoundRect(shadow, cardW, cardH, 24, new Color(78, 47, 28, 70));
  ui.topBar.addChild(shadow);

  const bg = new Node("Bg");
  drawTopCardBackground(bg, cardW, cardH, 24);
  ui.topBar.addChild(bg);

  const avatarLobe = new Node("AvatarLobe");
  avatarLobe.setPosition(-113, 7);
  drawAvatarLobe(avatarLobe);
  ui.topBar.addChild(avatarLobe);

  const avatar = new Node("Avatar");
  avatar.setPosition(-113, 7);
  const avatarImage = new Node("AvatarImage");
  avatarImage.addComponent(UITransform).setContentSize(88, 88);
  avatarImage.addComponent(UIOpacity).opacity = 248;
  avatarImage.setPosition(0, -12);
  avatar.addChild(avatarImage);
  ui.topBar.addChild(avatar);
  mountAvatarMotion(ui, avatarImage, getSeasonInfo().season);

  const achievementEntry = new Node("AchievementEntry");
  achievementEntry.addComponent(UITransform).setContentSize(80, 80);
  achievementEntry
    .addComponent(Button)
    .node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      ui.showPanel("achievement");
    });
  const achievementBadge = new Node("Badge");
  achievementBadge.setPosition(28, 28);
  achievementBadge.active = false;
  const achievementBadgeGraphics = achievementBadge.addComponent(Graphics);
  achievementBadgeGraphics.fillColor = new Color(247, 70, 66, 255);
  achievementBadgeGraphics.circle(0, 0, 6);
  achievementBadgeGraphics.fill();
  achievementBadgeGraphics.strokeColor = new Color(255, 245, 214, 255);
  achievementBadgeGraphics.lineWidth = 1.6;
  achievementBadgeGraphics.circle(0, 0, 6);
  achievementBadgeGraphics.stroke();
  achievementEntry.addChild(achievementBadge);
  avatar.addChild(achievementEntry);

  const title = ui.makeLabel(
    "萌田农场",
    24,
    new Color(88, 45, 24),
    true,
    0,
    20,
    150,
    34,
  );
  title.setPosition(-3, 22);
  title.getComponent(UITransform)?.setContentSize(160, 34);
  title.getComponent(Label)!.fontSize = 28;
  title.getComponent(Label)!.isBold = true;
  ui.topBar.addChild(title);

  const seasonInfo = getSeasonInfo();
  const seasonLabel = ui.makeLabel(
    `${SEASON_LABELS[seasonInfo.season]} 第${seasonInfo.dayInSeason}天`,
    10,
    new Color(126, 78, 43),
    true,
    -3,
    2,
    120,
    16,
  );
  title.name = "FarmTitle";
  seasonLabel.name = "SeasonLabel";
  ui.topBar.addChild(seasonLabel);

  const expW = 130;
  const expBg = new Node("ExpBg");
  expBg.setPosition(-2, -22);
  expBg.addComponent(UITransform).setContentSize(expW, 21);
  ui.topBar.addChild(expBg);

  const expText = ui.makeLabel(
    "",
    1,
    new Color(255, 255, 255, 0),
    false,
    0,
    0,
    1,
    1,
  );
  expText.name = "ExpText";
  expBg.addChild(expText);

  ui.createCurrencyArea(112, 96, 72);

  const levelBadge = new Node("LevelBadge");
  levelBadge.setPosition(-112, -52);
  levelBadge.addComponent(UITransform).setContentSize(90, 36);
  drawTopCardBackground(levelBadge, 90, 36, 16);
  ui.topBar.addChild(levelBadge);

  const socket = child(levelBadge, "MedalSocket", -27, 0, 30, 30);
  child(socket, "MedalArt", 0, 0, 30, 30);
  socket.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    ui.showPanel("achievement");
  });

  const level = ui.makeLabel("Lv.1", 13, new Color(88, 45, 24), true, 14, 7, 50, 15);
  level.name = "LevelText";
  const playerTitle = ui.makeLabel("农场", 12, new Color(88, 45, 24), true, 14, -7, 50, 14);
  playerTitle.name = "PlayerTitleText";
  for (const line of [level, playerTitle]) {
    const label = line.getComponent(Label)!;
    label.enableWrapText = false;
    // Fixed row height: a long title must never shrink the glyphs vertically.
    label.overflow = Label.Overflow.NONE;
    label.lineHeight = line === level ? 15 : 14;
    levelBadge.addChild(line);
  }
  levelBadge.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    ui.showTitleDialog();
  });

  ui.node.addChild(ui.topBar);
}

function drawTopCardBackground(parent: Node, w: number, h: number, radius: number) {
  fillRoundRect(parent, w, h, radius, new Color(248, 229, 184, 255));
  strokeRoundRect(parent, w, h, radius, new Color(116, 72, 43, 245), 3.2);
}

function drawAvatarLobe(parent: Node) {
  const g = parent.addComponent(Graphics);
  g.fillColor = new Color(92, 58, 38, 42);
  g.circle(2, -3, 38);
  g.fill();
  g.fillColor = new Color(239, 205, 162, 255);
  g.circle(0, 0, 36);
  g.fill();
  g.strokeColor = new Color(255, 255, 255, 245);
  g.lineWidth = 2.6;
  g.circle(0, 0, 36);
  g.stroke();
}

export function createCurrencyArea(ui: any, x = 109, width = 126, height = 42) {
  const holder = new Node("CurrencyArea");
  holder.setPosition(x, 0);
  holder.addComponent(UITransform).setContentSize(width, height);
  ui.topBar.addChild(holder);

  ui.createCurrencyEntry(
    holder,
    "gold",
    "GoldDisplay",
    "200",
    17,
    new Color(82, 42, 22),
    44,
    74,
  );
  ui.createCurrencyEntry(
    holder,
    "diamond",
    "DiamondDisplay",
    "50",
    -17,
    new Color(82, 42, 22),
    44,
    74,
    0,
  );
  holder.setSiblingIndex(ui.topBar.children.length - 1);
}

export function createCurrencyEntry(
  ui: any,
  parent: Node,
  icon: string,
  labelName: string,
  value: string,
  y: number,
  color: Color,
  iconSize = 32,
  pillW = 96,
  iconOffsetY = 0,
) {
  const pill = new Node(`${icon}Pill`);
  pill.setPosition(0, y);
  // Inset the left cap under the tapered gem; keep the right edge fixed.
  const inset = icon === "diamond" ? 6 : 0;
  const amountY = icon === "diamond" ? -1 : 0;
  const skin = child(pill, "CurrencyBackground", -3 + inset / 2, amountY, pillW + 8 - inset, 24);
  ui.applyUiIcon("currencyPill", skin);
  parent.addChild(pill);

  const iconNode = new Node(`${icon}Icon`);
  iconNode.addComponent(UITransform).setContentSize(iconSize, iconSize);
  const iconCenterX = -pillW / 2 + 5;
  // The painted centers sit above the center of both transparent 44px frames.
  iconNode.setPosition(iconCenterX, iconOffsetY - 2 * iconSize / 44);
  pill.addChild(iconNode);
  ui.applyUiIcon(icon, iconNode);

  // Keep the measured width independent of the previous balance.
  const textW = Math.max(52, pillW - 22);
  const textX = (pillW - textW) / 2 - 1;
  const label = new Node(labelName);
  label.setPosition(textX, amountY);
  label.addComponent(UITransform).setContentSize(textW, 24);
  const labelComponent = label.addComponent(Label);
  labelComponent.string = value;
  labelComponent.fontSize = 15;
  labelComponent.lineHeight = 20;
  labelComponent.color = color;
  labelComponent.isBold = true;
  labelComponent.verticalAlign = Label.VerticalAlign.CENTER;
  labelComponent.horizontalAlign = Label.HorizontalAlign.CENTER;
  labelComponent.overflow = Label.Overflow.SHRINK;
  label.getComponent(UITransform)!.setContentSize(textW, 24);
  labelComponent.enableWrapText = false;
  label.name = labelName;
  const labelCtor = Label as any;
  if (labelCtor.CacheMode?.NONE !== undefined) {
    (labelComponent as any).cacheMode = labelCtor.CacheMode.NONE;
  }
  pill.addChild(label);
}

export function createLandArea(ui: any) {
  ui.landRoot = new Node("LandRoot");
  const size = ui.getLandGridSize();
  ui.landRoot.addComponent(UITransform).setContentSize(size.width, size.height);
  ui.layoutLandArea();
  ui.node.addChild(ui.landRoot);

  ui.pastureRoot = new Node("PastureRoot");
  ui.pastureRoot
    .addComponent(UITransform)
    .setContentSize(size.width, size.height);
  ui.pastureRoot.active = false;
  ui.node.addChild(ui.pastureRoot);
  ui.workshopRoot = child(ui.node, "WorkshopRoot", 0, 0, 260, 260);
  ui.workshopRoot.active = false;
  ui.layoutLandArea();
  createWorldSwitchButton(ui, false);
  createWorldSwitchButton(ui, true);
  createHarvestAllButton(ui);
  createPastureCollectAllButton(ui);
}

function createHarvestAllButton(ui: any) {
  const button = new Node("HarvestAllButton");
  // Farm is the startup world. Keep the reserved action slot visible even
  // before the first land refresh determines whether anything is collectable.
  button.active = true;
  button.addComponent(UITransform).setContentSize(38, 46);
  button.setPosition(Design.WIDTH / 2 - 20, -16);
  addSideEntryBackground(button);
  drawDisabledSideActionCard(button);

  const harvestIcon = new Node("HarvestEntryIcon");
  harvestIcon.addComponent(UITransform).setContentSize(32, 32);
  ui.applyUiIcon("entryHarvest", harvestIcon);
  button.addChild(harvestIcon);

  const action = button.addComponent(Button);
  action.interactable = false;
  action.node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      tween(button)
        .to(0.06, { scale: new Vec3(0.92, 0.92, 1) }, { easing: "quadOut" })
        .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: "backOut" })
        .start();
      ui.harvestAllMatureCrops();
    });
  ui.node.addChild(button);
}

function addSideEntryBackground(owner: Node) {
  const old = owner.getChildByName("SideEntryBackground");
  old?.destroy();
  const background = new Node("SideEntryBackground");
  background.addComponent(UITransform).setContentSize(38, 46);
  background.setPosition(0, -1);
  owner.addChild(background);
  background.setSiblingIndex(0);
  return background;
}

function drawDisabledSideActionCard(owner: Node) {
  fillRoundRect(owner, 38, 46, 13, new Color(194, 197, 190, 255));
  strokeRoundRect(owner, 38, 46, 13, new Color(132, 137, 128, 230), 2);
}

/** Match the daily sign-in entry: a white outer card with a green icon tile. */
function addBoostQuickEntryBackground(owner: Node, tileColor: Color) {
  fillRoundRect(owner, 38, 46, 13, new Color(255, 255, 255, 255));
  strokeRoundRect(owner, 38, 46, 13, new Color(105, 174, 86, 180), 2);

  const tile = new Node("BoostQuickIconTile");
  tile.setPosition(0, -1);
  fillRoundRect(tile, 30, 32, 9, tileColor);
  owner.addChild(tile);
  return tile;
}

export function layoutLandArea(ui: any) {
  if (!ui.landRoot) return;

  const vs = view.getVisibleSize();
  const grid = ui.getLandGridSize();
  const grassTopY = vs.height * 0.21;
  const topLimit = grassTopY - 24;
  const navTop = -vs.height / 2 + 84;
  const bottomLimit = navTop + 10;
  const availableH = Math.max(240, topLimit - bottomLimit);
  const availableW = Math.max(Design.WIDTH - 42, 220);
  const scale = Math.min(1, availableW / grid.width, availableH / grid.height);
  const centerY = (topLimit + bottomLimit) / 2 + 5;

  // All worlds use one camera transform, even when only three rows are occupied.
  for (const root of [ui.landRoot, ui.pastureRoot, ui.workshopRoot]) {
    if (!root) continue;
    root.setPosition(0, centerY);
    root.setScale(new Vec3(scale, scale, 1));
  }
}

function createPastureCollectAllButton(ui: any) {
  const button = new Node("PastureCollectAllButton");
  button.active = ui.activeWorld === "pasture";
  button.addComponent(UITransform).setContentSize(38, 46);
  button.setPosition(Design.WIDTH / 2 - 20, -16);
  addSideEntryBackground(button);
  drawDisabledSideActionCard(button);
  const icon = new Node("PastureCollectIcon");
  icon.addComponent(UITransform).setContentSize(32, 32);
  ui.applyUiIcon("pastureCollect", icon);
  button.addChild(icon);
  const action = button.addComponent(Button);
  action.interactable = false;
  action.node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      tween(button)
        .to(0.06, { scale: new Vec3(0.92, 0.92, 1) }, { easing: "quadOut" })
        .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: "backOut" })
        .start();
      ui.collectAllPastureProducts();
    });
  ui.node.addChild(button);
}

type World = "farm" | "pasture" | "workshop";

export function worldRoutes(world: World): [World, World] {
  if (world === "farm") return ["workshop", "pasture"];
  if (world === "pasture") return ["farm", "workshop"];
  return ["pasture", "farm"];
}

function createWorldSwitchButton(ui: any, secondary: boolean) {
  const button = new Node(secondary ? "SecondWorldButton" : "WorldSwitchButton");
  button.addComponent(UITransform).setContentSize(38, 46);
  button.setPosition(Design.WIDTH / 2 - 20, 92);
  fillRoundRect(button, 38, 46, 13, new Color(255, 255, 255, 255));
  strokeRoundRect(button, 38, 46, 13, new Color(105, 174, 86, 180), 2);
  const glow = new Node("WorldSwitchGlow");
  glow.setPosition(0, -1);
  fillRoundRect(glow, 32, 36, 9, new Color(144, 210, 143, 255));
  button.addChild(glow);
  drawWorldSwitchArrow(ui, button, secondary, secondary ? "workshop" : "pasture");
  const lock = child(button,"PastureLock",0,0,38,46);
  ui.applyUiIcon("chickenSlotLock", child(lock, "LockIcon", 0, -16, 14, 14));
  lock.active = !secondary && !GameManager.getInstance().pastureUnlocked;
  button
    .addComponent(Button)
    .node.on(Node.EventType.TOUCH_END, (event: any) => {
      event?.stopPropagation?.();
      switchWorld(ui, worldRoutes(ui.activeWorld)[button.position.x < 0 ? 0 : 1]);
    });
  ui.node.addChild(button);
  if (secondary) { ui.secondWorldButton = button; return; }
  const marker = ui.createItemIcon("chickenCoop", 25, true);
  marker.name = "CoopReminder";
  marker.setPosition(-25,16);
  marker.active = false;
  button.addChild(marker);
  ui.worldSwitchButton = button;
}

function drawWorldSwitchArrow(ui: any, button: Node, pointsLeft: boolean, target: World) {
  const art = { farm: "entryFarmArrow", pasture: "entryPastureArrow", workshop: "entryWorkshopArrow" }[target];
  const arrow = button.getChildByName("Arrow") || child(button, "Arrow", 0, 0, 38, 38);
  const board = arrow.getChildByName("Board") || child(arrow, "Board", 0, 0, 37, 37);
  ui.applyUiIcon(art, board);
  board.setScale(pointsLeft ? -1 : 1, 1, 1);

}

export function switchWorld(ui: any, target?: World, arrived?: () => void) {
  if (ui.worldSwitching) return;
  const next: World =
    target || (ui.activeWorld === "farm" ? "pasture" : "farm");
  if (next === ui.activeWorld) return arrived?.();
  const gm = GameManager.getInstance();
  if (next === "pasture" && !gm.pastureUnlocked) {
    ui.toast(gm.playerLevel === 5 ? "小葵：再升一级，就能去牧场养小鸡啦！" : "牧场将在 Lv.6 开放");
    return;
  }
  ui.worldSwitching = true;
  const switchStart = Date.now();
  // Start the destination during curtain entry, after all unlock checks.
  const season = getSeasonInfo().season;
  const suffix = SEASON_SUFFIX[season];
  void ImageCache.getInstance().preloadUiIcons(next === "workshop"
    ? ["bgWorkshop" + suffix]
    : [getSeasonBackgroundIcon(next, season), (next === "farm" ? "field" : "buildingPad") + suffix]);
  ui.closeSeedBubble();
  ui.closeBuildingBubble();

  const vs = view.getVisibleSize();
  const cloudRoot = new Node("WorldCloudTransition");
  cloudRoot.addComponent(UITransform).setContentSize(vs.width, vs.height);
  ui.node.addChild(cloudRoot);
  const halfW = vs.width / 2 + 84;
  const left = createCloudCurtainHalf(
    "CloudLeft",
    halfW + 28,
    vs.height + 110,
    true,
  );
  const right = createCloudCurtainHalf(
    "CloudRight",
    halfW,
    vs.height + 70,
    false,
  );
  const coveredLeftX = -vs.width / 4 + 46;
  const coveredRightX = vs.width / 4 - 34;
  left.setPosition(-vs.width / 2 - halfW / 2, 0);
  right.setPosition(vs.width / 2 + halfW / 2, 0);
  cloudRoot.addChild(left);
  cloudRoot.addChild(right);

  const reveal = () => {
    ui.activeWorld = next;
    if (next === "pasture") gm.resumeCoopGuide();
    const toolIcon = ui.shovelEntry?.getChildByName("ShovelEntryIcon");
    if (toolIcon) ui.applyUiIcon(next === "pasture" ? "entryHammer" : "entryShovel", toolIcon);
    ui.landRoot.active = next === "farm";
    ui.pastureRoot.active = next === "pasture";
    ui.workshopRoot.active = next === "workshop";
    if (ui.workshopRoot.active) {
      if (!ui.workshopRoot.children.length) {
        ui.workshopRoot.on("workshop-tick", drawWorkshopHub(ui, ui.workshopRoot));
      }
      ui.workshopRoot.emit("workshop-tick");
    }
    ui.shovelEntry.active = next !== "workshop";
    syncSeasonPresentation(ui, true);
    const [leftTarget, rightTarget] = worldRoutes(next);
    const mainLeft = next !== "farm";
    drawWorldSwitchArrow(ui, ui.worldSwitchButton, mainLeft, mainLeft ? leftTarget : rightTarget);
    drawWorldSwitchArrow(ui, ui.secondWorldButton, !mainLeft, mainLeft ? rightTarget : leftTarget);
    clearBottomNavState(ui);
    layoutSideEntries(ui);
    const harvestAll = ui.node.getChildByName("HarvestAllButton");
    const pastureCollectAll = ui.node.getChildByName("PastureCollectAllButton");
    if (next === "workshop") {
      if (harvestAll) harvestAll.active = false;
      if (pastureCollectAll) pastureCollectAll.active = false;
    } else if (next === "pasture") {
      if (harvestAll) harvestAll.active = false;
      ui.refreshPasture();
    } else {
      if (pastureCollectAll) pastureCollectAll.active = false;
      ui.refreshLand();
    }
    ui.refreshTopBar();
  };
  tween(left)
    .to(
      0.31,
      { position: new Vec3(coveredLeftX, 7, 0) },
      { easing: "quadInOut" },
    )
    .call(reveal)
    .delay(0.18)
    .to(
      0.52,
      { position: new Vec3(-vs.width / 2 - halfW / 2 - 24, -9, 0) },
      { easing: "quadIn" },
    )
    .call(() => {
      cloudRoot.destroy();
      ui.worldSwitching = false;
      ui.previewTools?.world(next, Date.now()-switchStart);
      arrived?.();
      ui.warmRooms();
    })
    .start();
  tween(right)
    .to(
      0.39,
      { position: new Vec3(coveredRightX, -6, 0) },
      { easing: "sineInOut" },
    )
    .delay(0.12)
    .to(
      0.63,
      { position: new Vec3(vs.width / 2 + halfW / 2 + 18, 12, 0) },
      { easing: "quadIn" },
    )
    .start();
}

function createCloudCurtainHalf(
  name: string,
  width: number,
  height: number,
  leftSide: boolean,
): Node {
  const cloud = new Node(name);
  cloud.addComponent(UITransform).setContentSize(width, height);
  const g = cloud.addComponent(Graphics);
  g.fillColor = leftSide
    ? new Color(248, 253, 255, 255)
    : new Color(243, 250, 255, 255);
  g.rect(-width / 2, -height / 2, width, height);
  g.fill();
  const edgeX = leftSide ? width / 2 - 7 : -width / 2 + 9;
  const spacing = leftSide ? 47 : 55;
  const start = leftSide ? -height / 2 + 17 : -height / 2 + 38;
  for (let y = start, i = 0; y < height / 2; y += spacing, i++) {
    const radius = leftSide
      ? 25 + ((i * 7) % 4) * 5
      : 31 + ((i * 5 + 1) % 3) * 7;
    const offset = leftSide ? (i % 2) * 8 : -(i % 3) * 6;
    g.circle(edgeX + offset, y, radius);
    g.fill();
    if ((leftSide && i % 3 === 1) || (!leftSide && i % 2 === 0)) {
      g.circle(edgeX + (leftSide ? -18 : 20), y + radius * 0.72, radius * 0.62);
      g.fill();
    }
  }
  return cloud;
}

export function getLandGridSize(ui: any): { width: number; height: number } {
  return {
    width:
      ui.constructor.LAND_COLS * ui.constructor.TILE_SIZE +
      (ui.constructor.LAND_COLS - 1) * ui.constructor.TILE_GAP,
    height:
      ui.constructor.LAND_ROWS * ui.constructor.TILE_SIZE +
      (ui.constructor.LAND_ROWS - 1) * ui.constructor.TILE_GAP,
  };
}

export function createBottomNav(ui: any) {
  const vs = view.getVisibleSize();
  const navW = Design.WIDTH;
  const navH = 82;
  const nav = new Node("BottomNav");
  nav.setPosition(0, -vs.height / 2 + navH / 2);
  drawBottomNavBackground(nav, navW, navH);
  ui.node.addChild(nav);

  const buttons: Array<{ name: string; icon: string; panel: PanelName }> = [
    { name: "背包", icon: "navBag", panel: "inventory" },
    { name: "集市", icon: "entryShop", panel: "shop" },
    { name: "任务", icon: "navTask", panel: "task" },
    { name: "订单", icon: "navOrder", panel: "orders" },
  ];

  const slotW = navW / buttons.length;
  buttons.forEach((item, index) => {
    const itemX = -navW / 2 + slotW * index + slotW / 2;
    const itemY = 2;
    const shadow = new Node(`NavShadow_${item.panel}`);
    shadow.setPosition(itemX, itemY - 4);
    fillRoundRect(shadow, 76, 59, 13, new Color(104, 60, 35, 112));
    nav.addChild(shadow);

    const btn = new Node(`Nav_${item.panel}`);
    // All seasonal sprite-sheet cells use the same normalized 256×256 canvas,
    // so every tab item uses one shared size and baseline without compensation.
    const iconSize = 49.6;
    const iconY = 15.3;
    btn.addComponent(UITransform).setContentSize(76, 59);
    btn.setPosition(itemX, itemY);
    fillRoundRect(btn, 76, 59, 13, new Color(255, 247, 210, 255));
    strokeRoundRect(btn, 76, 59, 13, new Color(126, 78, 48, 225), 2.2);

    const icon = new Node("Icon");
    icon.addComponent(UITransform).setContentSize(iconSize, iconSize);
    icon.setPosition(0, iconY);
    (icon as any).__bottomNavBaseY = iconY;
    ui.applyUiIcon(item.icon, icon);
    const offset = NAV_DECOR[item.panel];
    if (offset) {
      const decor = new Node("SeasonDecor");
      // Pin the seasonal emblem to the green flap, clear of the brass clasp.
      const size = item.panel === "inventory" ? 13.6 : 16;
      decor.addComponent(UITransform).setContentSize(size, size);
      decor.setPosition(offset[0], offset[1]);
      ui.applyUiIcon(`nav${SEASON_SUFFIX[getSeasonInfo().season]}`, decor);
      icon.addChild(decor);
    }
    if (item.panel === "shop") ui.shopEntry = btn;
    btn.addChild(icon);

    const label = ui.makeLabel(
      item.name,
      14,
      new Color(88, 45, 24),
      true,
      0,
      -15,
      68,
      26,
    );
    label.name = "Label";
    btn.addChild(label);

    if (item.panel === "task") {
      const badge = new Node("Badge");
      badge.setPosition(28, 18);
      badge.active = false;
      const badgeGraphics = badge.addComponent(Graphics);
      badgeGraphics.fillColor = new Color(247, 70, 66, 255);
      badgeGraphics.circle(0, 0, 5.5);
      badgeGraphics.fill();
      badgeGraphics.strokeColor = new Color(255, 242, 211, 255);
      badgeGraphics.lineWidth = 1.5;
      badgeGraphics.circle(0, 0, 5.5);
      badgeGraphics.stroke();
      btn.addChild(badge);
    }

    btn.addComponent(Button).node.on(Node.EventType.TOUCH_END, () => {
      tween(btn)
        .to(0.06, { scale: new Vec3(0.92, 0.92, 1) }, { easing: "quadOut" })
        .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: "backOut" })
        .start();
      if (item.panel === "shop" && GameManager.getInstance().guideStep?.chapter === "shop")
        ui.nextShopCategory = "buildings";
      ui.showPanel(item.panel);
    });
    nav.addChild(btn);
    btn.setSiblingIndex(nav.children.length - 1);
  });
}

export function createPanels(ui: any) {
  ui.panels.inventory = ui.createPanel("储物背包", Design.WIDTH, 540);
  ui.panels.craft = ui.createPanel("生产工坊", Design.WIDTH, 540);
  ui.panels.shop = ui.createPanel("好物集市", Design.WIDTH, 540);
  ui.panels.orders = ui.createPanel("农场订单", Design.WIDTH, 540);
  ui.panels.quest = ui.createPanel("图鉴", Design.WIDTH, 540);
  ui.panels.task = ui.createPanel(
    "\u4eca\u65e5\u4efb\u52a1",
    Design.WIDTH,
    540,
  );
  ui.panels.signIn = ui.createPanel(
    "\u6bcf\u65e5\u7b7e\u5230",
    Design.WIDTH,
    540,
  );
  ui.panels.achievement = ui.createPanel(
    "\u6210\u5c31\u624b\u518c",
    Design.WIDTH,
    540,
  );
  ui.panels.title = ui.createPanel("\u6211\u7684\u79f0\u53f7", Design.WIDTH, 540);
  layoutResponsiveFeaturePanels(ui);
  for (const panel of [
    ui.panels.inventory,
    ui.panels.craft,
    ui.panels.shop,
    ui.panels.orders,
    ui.panels.quest,
    ui.panels.task,
    ui.panels.signIn,
    ui.panels.achievement,
    ui.panels.title,
  ]) {
    if (!panel) continue;
    panel.active = false;
    ui.node.addChild(panel);
  }
}

function drawBottomNavBackground(node: Node, w: number, h: number) {
  const graphics = node.getComponent(Graphics) || node.addComponent(Graphics);
  const left = -w / 2;
  const right = w / 2;
  const bottom = -h / 2;
  const top = h / 2;
  const radius = 18;
  const path = () => {
    graphics.moveTo(left, bottom);
    graphics.lineTo(left, top - radius);
    graphics.quadraticCurveTo(left, top, left + radius, top);
    graphics.lineTo(right - radius, top);
    graphics.quadraticCurveTo(right, top, right, top - radius);
    graphics.lineTo(right, bottom);
    graphics.close();
  };

  graphics.clear();
  graphics.fillColor = new Color(232, 164, 88, 250);
  path();
  graphics.fill();
  graphics.strokeColor = new Color(128, 78, 46, 220);
  graphics.lineWidth = 2.4;
  path();
  graphics.stroke();
}

export function layoutResponsiveFeaturePanels(ui: any) {
  const vs = view.getVisibleSize();
  const layoutKey = `${vs.width}x${vs.height}`;
  if (ui.featurePanelLayoutKey === layoutKey) return;
  ui.featurePanelLayoutKey = layoutKey;
  layoutSideEntries(ui);
  const panelH = 540;
  const bottomNavH = 82;
  const scale = vs.width / Design.WIDTH;
  const centerY = -vs.height / 2 + bottomNavH + (panelH * scale) / 2;
  for (const panel of [
    ui.panels.inventory,
    ui.panels.craft,
    ui.panels.shop,
    ui.panels.orders,
    ui.panels.quest,
    ui.panels.task,
    ui.panels.signIn,
    ui.panels.achievement,
    ui.panels.title,
  ]) {
    if (!panel) continue;
    panel.setPosition(0, centerY);
    panel.setScale(scale, scale, 1);
    if (panel === ui.panels.craft)
      panel.getChildByName("Body")?.emit("workshop-layout");
    if (panel === ui.panels.signIn)
      panel.getChildByName("Body")?.getChildByName("SignInShade")?.emit("sign-layout");
  }
  ui.dialogRoot?.getChildByName("BusinessFrame")?.emit("feature-layout");
}

function layoutSideEntries(ui: any) {
  const vs = view.getVisibleSize();
  const x = Design.WIDTH / 2 - 20;
  const topBoundary = ui.topBar?.isValid
    ? ui.topBar.position.y - 72
    : vs.height / 2 - 148;
  const bottomBoundary = -vs.height / 2 + 102;
  const gap = 54;
  const signY = 53;
  const centerY = Math.min((topBoundary + bottomBoundary) / 2, signY - 1.5 * gap);
  const actionName = ui.activeWorld === "pasture"
    ? "PastureCollectAllButton"
    : "HarvestAllButton";
  const slots: Array<[string, number]> = [
    [actionName, 0.5],
    ["ShovelEntry", -0.5],
  ];
  slots.forEach(([name, offset]) => {
    const node = ui.node.getChildByName(name);
    if (node) {
      node.setPosition(x, centerY + offset * gap);
    }
  });
  const primaryX = ui.activeWorld === "farm" ? x : -x;
  ui.worldSwitchButton?.setPosition(primaryX, signY);
  ui.secondWorldButton?.setPosition(-primaryX, signY);
  const hiddenAction = ui.node.getChildByName(
    ui.activeWorld === "pasture" ? "HarvestAllButton" : "PastureCollectAllButton",
  );
  if (hiddenAction) hiddenAction.setPosition(x, centerY + .5 * gap);
}

function raiseFeaturePanels(ui: any) {
  for (const panel of [
    ui.panels.inventory,
    ui.panels.craft,
    ui.panels.shop,
    ui.panels.orders,
    ui.panels.quest,
    ui.panels.task,
    ui.panels.signIn,
    ui.panels.achievement,
    ui.panels.title,
  ]) {
    if (panel) panel.setSiblingIndex(ui.node.children.length - 1);
  }
}

/** Draw attention to the shop without opening it. Repeated requests restart
 * the finite breathing cue, so the entry always responds immediately. */
export function pulseShopEntry(ui: any) {
  const entry: Node | undefined = ui.shopEntry;
  if (!entry?.isValid) return;
  Tween.stopAllByTarget(entry);
  entry.setScale(Vec3.ONE);
  tween(entry)
    .repeat(
      3,
      tween()
        .to(0.34, { scale: new Vec3(1.09, 1.09, 1) }, { easing: "sineInOut" })
        .to(0.34, { scale: Vec3.ONE }, { easing: "sineInOut" }),
    )
    .start();

}

export function createShovelEntry(ui: any) {
  const entry = new Node("ShovelEntry");
  entry.setPosition(Design.WIDTH / 2 - 20, -70);
  entry.addComponent(UITransform).setContentSize(38, 46);
  fillRoundRect(entry, 38, 46, 13, new Color(255, 255, 255, 255));
  strokeRoundRect(entry, 38, 46, 13, new Color(105, 174, 86, 180), 2);

  const utilityTile = new Node("UtilityTile");
  utilityTile.setPosition(0, -1);
  fillRoundRect(utilityTile, 30, 32, 9, new Color(144, 210, 143, 255));
  entry.addChild(utilityTile);

  const selectedGlow = new Node("SelectedGlow");
  selectedGlow.setPosition(0, -1);
  fillRoundRect(selectedGlow, 31, 35, 10, new Color(255, 211, 94, 210));
  strokeRoundRect(selectedGlow, 31, 35, 10, new Color(219, 128, 42, 235), 2);
  selectedGlow.active = false;
  entry.addChild(selectedGlow);

  const icon = new Node("ShovelEntryIcon");
  icon.addComponent(UITransform).setContentSize(31, 31);
  icon.setPosition(0, -1);
  ui.applyUiIcon(ui.activeWorld === "pasture" ? "entryHammer" : "entryShovel", icon);
  entry.addChild(icon);

  entry.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    const nextActive = !ui.demolitionMode;
    setShovelMode(ui, nextActive);
    tween(entry).stop();
    entry.setScale(new Vec3(0.91, 0.91, 1));
    tween(entry)
      .to(0.12, { scale: new Vec3(nextActive ? 1.08 : 1, nextActive ? 1.08 : 1, 1) }, { easing: "backOut" })
      .start();
    const tool = ui.activeWorld === "pasture" ? "锤子" : "铲子";
    ui.toast(nextActive ? `${tool}已选中，点击目标拆除` : `已退出${tool}模式`);
  });
  ui.shovelEntry = entry;
  ui.node.addChild(entry);
  layoutSideEntries(ui);
  raiseFeaturePanels(ui);
}

export function setShovelMode(ui: any, active: boolean) {
  ui.demolitionMode = active;
  ui.selectedSeedId = null;
  ui.closeSeedBubble?.();
  ui.closeBuildingBubble?.();
  const entry = ui.shovelEntry || ui.node.getChildByName("ShovelEntry");
  if (!entry) return;
  const glow = entry.getChildByName("SelectedGlow");
  if (glow) glow.active = active;
  entry.setScale(new Vec3(active ? 1.08 : 1, active ? 1.08 : 1, 1));
}

export function createPanel(
  ui: any,
  title: string,
  w: number,
  h: number,
): Node {
  const panel = new Node(`Panel_${title}`);
  panel.setPosition(0, -55);
  panel.addComponent(UITransform).setContentSize(w, h);
  fillRoundRect(panel, w, h, 14, new Color(255, 250, 230, 252));
  strokeRoundRect(panel, w, h, 14, new Color(124, 184, 105, 160), 2);
  panel.addComponent(Button);

  const close = new Node("Close");
  close.addComponent(UITransform).setContentSize(32, 32);
  close.setPosition(w / 2 - 24, h / 2 - 24);
  fillRoundRect(close, 28, 28, 14, new Color(232, 238, 219, 255));
  const x = ui.makeLabel("x", 18, new Color(92, 104, 82), true, 0, 1, 28, 28);
  close.addChild(x);
  close.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    closePanelWithAnimation(ui, panel);
  });
  panel.addChild(close);

  return panel;
}

export function closePanelWithAnimation(ui: any, panel: Node) {
  if ((panel as any).closing) return;
  (panel as any).closing = true;
  const originalScale = panel.scale.clone();
  const originalPosition = panel.position.clone();
  const opacity =
    panel.getComponent(UIOpacity) || panel.addComponent(UIOpacity);
  opacity.opacity = 255;
  tween(opacity).to(0.18, { opacity: 0 }, { easing: "quadIn" }).start();
  tween(panel)
    .to(
      0.07,
      { scale: new Vec3(originalScale.x * 1.02, originalScale.y * 1.02, 1) },
      { easing: "quadOut" },
    )
    .to(
      0.17,
      {
        position: new Vec3(
          originalPosition.x,
          originalPosition.y - 10,
          originalPosition.z,
        ),
        scale: new Vec3(originalScale.x * 0.88, originalScale.y * 0.88, 1),
      },
      { easing: "quadIn" },
    )
    .call(() => {
      panel.active = false;
      panel.setPosition(originalPosition);
      panel.setScale(originalScale);
      opacity.opacity = 255;
      (panel as any).closing = false;
      clearBottomNavState(ui);
    })
    .start();
}

function clearBottomNavState(ui: any) {
  const nav = ui.node.getChildByName("BottomNav");
  if (!nav) return;
  const panels: PanelName[] = ["inventory", "shop", "task", "orders"];
  for (const panel of panels) {
    const btn = nav.getChildByName(`Nav_${panel}`);
    if (!btn) continue;
    fillRoundRect(btn, 76, 59, 13, new Color(255, 247, 210, 255));
    strokeRoundRect(btn, 76, 59, 13, new Color(126, 78, 48, 225), 2.2);
    const icon = btn.getChildByName("Icon");
    if (icon) {
      icon.setScale(new Vec3(1, 1, 1));
      icon.setPosition(0, (icon as any).__bottomNavBaseY ?? icon.position.y);
    }
  }
}

export function createDialogRoot(ui: any) {
  ui.dialogRoot = new Node("DialogRoot");
  ui.dialogRoot.active = false;
  ui.node.addChild(ui.dialogRoot);
}

export function createBubbleRoot(ui: any) {
  ui.bubbleRoot = new Node("BubbleRoot");
  const visible = view.getVisibleSize();
  ui.bubbleRoot
    .addComponent(UITransform)
    .setContentSize(visible.width, visible.height);
  ui.node.addChild(ui.bubbleRoot);
}

export function createCatalogEntry(ui: any) {
  const entry = new Node("CatalogEntry");
  entry.setPosition(-Design.WIDTH / 2 + 20, -1);
  entry.addComponent(UITransform).setContentSize(38, 46);
  const tile = addBoostQuickEntryBackground(entry, new Color(161, 210, 113));
  const book = new Node("CatalogBook");
  book.addComponent(UITransform).setContentSize(31, 31);
  ui.applyUiIcon("catalog", book);
  tile.addChild(book);
  entry.addComponent(Button).node.on(Node.EventType.TOUCH_END, (event: any) => {
    event?.stopPropagation?.();
    ui.showPanel("quest");
  });
  ui.node.addChild(entry);
}

export function createDailySignInEntry(ui: any) {
  const launcher = child(ui.node,"MoreEntry",-Design.WIDTH / 2 + 20,-55,38,46);
  const tile = addBoostQuickEntryBackground(launcher,new Color(255,232,158));
  ["entryCalendar","achievementMedalWallEntry","titleCategoryLevel","entryLedger"].forEach((key,i) =>
    ui.applyUiIcon(key,child(tile,"Shortcut"+i,i%2?7:-7,i<2?7:-7,14,14)));
  function dot(entry:Node,x:number,y:number) {
    const badge = child(entry,"Badge",x,y,10,10);
    fillRoundRect(badge,10,10,5,new Color(240,69,48));
    strokeRoundRect(badge,10,10,5,new Color(255,249,210),1);
    badge.active=false;
  }
  dot(launcher,14,17);
  const size=view.getVisibleSize();
  const menu=child(ui.node,"MoreMenu",0,0,size.width,size.height);
  menu.active=false;
  const mask=child(menu,"Shade",0,0,size.width,size.height);
  fillRoundRect(mask,size.width,size.height,0,new Color(43,25,13,135));
  mask.addComponent(Button).node.on(Node.EventType.TOUCH_END,()=>{menu.active=false});
  const paper=child(menu,"Paper",0,0,312,238);
  ui.applyUiIcon("inventorySellDialogBg",paper);
  paper.addComponent(BlockInputEvents);
  paper.addChild(ui.makeLabel("更多功能",19,new Color(88,45,24),true,0,86,165,28));
  const close=child(menu,"Close",123,85,42,42);
  ui.applyUiIcon("roomCloseCross",child(close,"Cross",0,0,23,23));
  function press(target:Node, action:()=>void) {
    target.addComponent(Button).node.on(Node.EventType.TOUCH_END,(event:any)=>{
      event?.stopPropagation?.();
      if(!menu.active)return;
      menu.active=false;
      action();
    });
  }
  press(close,()=>{});
  function shortcut(name:string,title:string,i:number,key:string,action:()=>void,tool=false) {
    const entry=child(menu,name,(i%3-1)*90,i<3?30:-55,84,78);
    const icon=child(entry,"Icon",0,11,43,43);
    if(tool) icon.addChild(ui.createItemIcon(key,43,true));
    else ui.applyUiIcon(key,icon);
    entry.addChild(ui.makeLabel(title,13,new Color(91,48,25),true,0,-24,82,19));
    if(i<3)dot(entry,20,28);
    press(entry,action);
    return entry;
  }
  shortcut("DailySignInEntry","每日签到",0,"entryCalendar",()=>ui.showPanel("signIn"));
  shortcut("MedalEntry","成就",1,"achievementMedalWallEntry",()=>{
    const gm=GameManager.getInstance();
    const pending=ACHIEVEMENTS.find(a=>gm.achievements.indexOf(a.id)>=0&&gm.claimedAchievements.indexOf(a.id)<0);
    if (pending) ui.achievementCategory = pending.category;
    ui.showPanel("achievement");
  });
  shortcut("TitleEntry","称号",2,"titleCategoryLevel",()=>{
    const gm=GameManager.getInstance();
    const pending=PLAYER_TITLES.find(t=>gm.isPlayerTitleUnlocked(t)&&gm.claimedTitleIds.indexOf(t.id)<0);
    if(pending){ui.titleDialogSelectedId=pending.id;ui.focusTitleId=pending.id}
    ui.showTitleDialog(pending?.category);
  });
  shortcut("LedgerEntry","经营账本",3,"entryLedger",()=>openLedger(ui));
  const boosts=["doubleHarvestCard","goldBoostCard"].map((id,i)=>{
    const entry=shortcut("BoostQuick_"+id,i?"金币加倍":"双倍收获",4+i,id,()=>{
      const slot=InventorySystem.getInstance().slots.findIndex(s=>s?.itemId===id && s.count>0);
      if(slot<0){ui.toast("背包中暂无该道具");return}
      ui.useInventoryTool(slot);
    },true);
    const count=ui.makeLabel("",12,new Color(91,48,25),true,21,-6,42,17);
    const outline=count.addComponent(LabelOutline);
    outline.width=2;
    outline.color=new Color(255,247,222);
    entry.addChild(count);
    return {id,count:count.getComponent(Label)!};
  });
  launcher.addComponent(Button).node.on(Node.EventType.TOUCH_END,(event:any)=>{
    event?.stopPropagation?.();
    if(ui.dialogRoot?.active||ui.worldSwitching||menu.active)return;
    for(const {id,count} of boosts)count.string="×"+InventorySystem.getInstance().getItemCount(id);
    menu.active=true;
    if(ui.dialogRoot?.isValid)menu.setSiblingIndex(ui.dialogRoot.getSiblingIndex()-1);
  });
  raiseFeaturePanels(ui);
}

export function refreshBoostEntries(ui: any, changedBoostId?: string) {
  const gm = GameManager.getInstance();
  if (!gm) return;
  const key = gm.doubleHarvestCharges + "/" + gm.goldBoostCharges;
  if (ui.boostUiKey === key) return;
  ui.boostUiKey = key;
  const active = [
    { id: "doubleHarvestCard", count: gm.doubleHarvestCharges, text: "\u53cc\u500d\u6536\u83b7\u5269\u4f59" },
    { id: "goldBoostCard", count: gm.goldBoostCharges, text: "\u91d1\u5e01\u52a0\u500d\u5269\u4f59" },
  ].filter(item => item.count > 0);
  if (active.length === 0) {
    ui.node.getChildByName("BoostStatusRow")?.destroy();
    return;
  }

  let statusRoot = ui.node.getChildByName("BoostStatusRow");
  if (!statusRoot) {
    statusRoot = new Node("BoostStatusRow");
    ui.node.addChild(statusRoot);
  }
  const levelY = ui.topBar?.position.y ?? view.getVisibleSize().height / 2 - 76;
  // The two boost clouds keep their original lane, independent of plaque width.
  const firstCloudX = -81;
  statusRoot.setPosition(0, levelY - 99);

  const activeNames = new Set(active.map(item => `BoostStatus_${item.id}`));
  for (const child of [...statusRoot.children]) {
    if (child.name.startsWith("BoostStatus_") && !activeNames.has(child.name)) {
      child.name = `Removing_${child.name}`;
      Tween.stopAllByTarget(child);
      const opacity = child.getComponent(UIOpacity) || child.addComponent(UIOpacity);
      tween(opacity).to(0.16, { opacity: 0 }, { easing: "quadIn" }).start();
      tween(child)
        .to(0.16, { scale: new Vec3(0.86, 0.86, 1) }, { easing: "quadIn" })
        .call(() => child.destroy())
        .start();
    }
  }

  active.forEach((item, index) => {
    const cloudName = `BoostStatus_${item.id}`;
    let cloud = statusRoot!.getChildByName(cloudName);
    const shouldUpdate = !changedBoostId || changedBoostId === item.id || !cloud;
    const targetX = firstCloudX + index * 156;
    if (!cloud) {
      cloud = new Node(cloudName);
      cloud.addComponent(UITransform).setContentSize(152, 52);
      cloud.setPosition(targetX, 0);
      cloud.setScale(new Vec3(0.86, 0.86, 1));
      const opacity = cloud.addComponent(UIOpacity);
      opacity.opacity = 0;
      ui.applyUiIcon("boostStatusCloud", cloud);
      const icon = ui.createItemIcon(item.id, 30, true);
      icon.setPosition(-48, 0);
      cloud.addChild(icon);
      const label = ui.makeLabel("", 10, new Color(88, 51, 28), true, 23, 0, 108, 24);
      label.name = "BoostStatusText";
      cloud.addChild(label);
      statusRoot!.addChild(cloud);
      tween(opacity).to(0.2, { opacity: 255 }, { easing: "quadOut" }).start();
      tween(cloud)
        .to(0.22, { scale: Vec3.ONE }, { easing: "backOut" })
        .start();
    } else if (Math.abs(cloud.position.x - targetX) > 0.5) {
      Tween.stopAllByTarget(cloud);
      tween(cloud)
        .to(0.24, { position: new Vec3(targetX, 0, 0) }, { easing: "quadInOut" })
        .start();
    }
    if (shouldUpdate) {
      const label = cloud.getChildByName("BoostStatusText")?.getComponent(Label);
      if (label) label.string = `${item.text} ${item.count}\u6b21`;
    }
  });
  // During a right-shift overlap, keep the double-harvest cloud visible above
  // the moving gold cloud. Their final positions remain double-left/gold-right.
  const doubleCloud = statusRoot.getChildByName("BoostStatus_doubleHarvestCard");
  if (doubleCloud) doubleCloud.setSiblingIndex(statusRoot.children.length - 1);
  raiseFeaturePanels(ui);
}

// Outside the canvas so guide masks and scene transitions never intercept the tools.
export function mountPreviewTools(ui: any) {
  if (!PREVIEW || typeof document === "undefined" || !document.body ||
      new URLSearchParams(location.search).get("debug") === "0") return;
  const gm = GameManager.getInstance();
  const host = document.createElement("div");
  host.id = "farm-preview-tools";
  host.style.cssText = "position:fixed;top:6px;right:6px;z-index:2147483647;pointer-events:auto";
  const root = host.attachShadow({mode:"open"});
  const css = document.createElement("style");
  css.textContent = `
    *{box-sizing:border-box;font:600 13px/1.4 system-ui,sans-serif;color:#56361c}
    button{cursor:pointer;background:#fff6db;border:1px solid #d49751;border-radius:10px;padding:7px 5px;touch-action:manipulation}
    button:active{background:#ffd078}button:disabled{opacity:.45;cursor:default}
    #toggle{display:block;margin-left:auto;background:#315e45;color:white;border:1px solid #aed99d;padding:5px 11px;touch-action:none;user-select:none}
    section{margin-top:4px;width:min(242px,94vw);max-height:calc(100vh - 56px);overflow:auto;overscroll-behavior:contain;
      background:#fff0ca;border:2px solid #995e2e;border-radius:15px;box-shadow:0 4px 16px #48200845;padding:11px}
    strong,output,small{display:block}strong{font-size:15px}output{margin:6px 0;color:#346247;white-space:pre-line}
    div{display:grid;grid-template-columns:1fr 1fr;gap:6px}small{font-size:11px;margin-top:8px;color:#8b4726}
  `;
  const toggle = document.createElement("button");
  toggle.id = "toggle";
  toggle.title = "点击展开或收起，拖动换位置";
  const panel = document.createElement("section");
  panel.hidden = true;
  const heading = document.createElement("strong");
  heading.textContent = DEV_FARM ? "调试 · 开发档" : "调试 · 体验档";
  const stats = document.createElement("output");
  const grid = document.createElement("div");
  const note = document.createElement("small");
  note.textContent = "直接保存到当前档。重置签到不扣回奖励。";
  let closePlayer: (() => void) | undefined;
  const player = document.createElement("button");
  player.textContent = "工坊动画";
  player.onclick = () => {
    closePlayer?.();
    const cache = ImageCache.getInstance();
    closePlayer = openWorkshopPlayer(WORKSHOPS.map(({ name, index, recipes }) => {
      const spec = workshopMotionSpec(index);
      return { ...spec, packed: cache.motionRects, name, room: cache.getUiIconUrl("workshopRoom" + index),
        recipes: recipes.map(r => ({
          name: ui.itemName(r.product.itemId), product: r.product.itemId, duration: r.craftTime,
          material: r.materials[0].itemId, count: r.product.count, food: [3,4,5].indexOf(index) >= 0 ? cache.previewIcon(r.product.itemId) : undefined,
          garnish: index === 4 && r.materials[1] ? cache.previewIcon(r.materials[1].itemId) : undefined,
          ingredient: index === 4 || index === 5 ? cache.previewIcon(r.materials[0].itemId) : undefined,
        })),
        idle: index ? cache.getUiIconUrl(spec.prefix+spec.count) : undefined,
        parts: cache.getUiIconUrl("processPart8"),
        egg: index === 4 ? cache.previewIcon("friedEgg") : undefined,
        pastry: index === 3 ? cache.previewIcon("cookie") : undefined,
        sheet: cache.getUiIconUrl(spec.prefix + "0") };
    }));
  };
  const queue = document.createElement("button");
  queue.textContent = "生产队列";
  queue.onclick = () => {
    closePlayer?.();
    const cache = ImageCache.getInstance();
    closePlayer = openProductionQueue([cache.previewIcon("workshopQueue1", true), cache.previewIcon("workshopQueue2", true)]);
  };
  const construction = document.createElement("button");
  construction.textContent = "建造动画";
  construction.onclick = () => {
    closePlayer?.();
    const cache = ImageCache.getInstance();
    const pasture = ["chickenCoop","barn","beehive","fourSeasonGreenhouse","garden","house","warehouse","well"];
    const choices = [
      ...pasture.map(id => ({id,name:ui.itemName(id),art:cache.previewIcon(id),pasture:true})),
      ...WORKSHOPS.map(({name,index}) => ({id:"workshop"+index,name,art:cache.previewIcon("workshop"+index,true),pasture:false})),
    ];
    closePlayer = openConstructionPlayer(choices, key => cache.previewIcon(key,true), drawConstructionFrame);
  };
  const previews = document.createElement("div");
  const meter = mountPerformanceMeter(root, ui, gm);
  meter.button.addEventListener("click", () => {
    panel.hidden = true;
    toggle.textContent = "调试";
    clamp();
  });
  previews.append(player, queue, construction, meter.button);
  panel.append(heading,stats,grid,note,previews);
  root.append(css,toggle,panel);
  document.body.appendChild(host);

  type Action = Parameters<GameManager["previewAdjust"]>[0];
  const actions: [Action,string][] = [
    ["down","等级 −1"],["up","等级 +1"],["gold","金币 +1000"],["diamond","钻石 +100"],
    ["today","重签今天"],["week","重置整轮"],
  ];
  const buttons = new Map<Action,HTMLButtonElement>();
  let confirmWeek = false;
  function refresh() {
    if (panel.hidden) return;
    const ready = gm.isDailySignInClaimable();
    const text = `Lv.${gm.playerLevel}　签到第 ${gm.getDailySignInDisplayDay()} 天 · ${ready?"可领取":"已领取"}\n金币 ${gm.gold}　钻石 ${gm.diamond}`;
    if (stats.textContent !== text) stats.textContent = text;
    for (const [key,button] of buttons) {
      const disabled = !gm.hasLoaded || (key==="down" && gm.playerLevel<=1) || (key==="today" && ready);
      if (button.disabled !== disabled) button.disabled = disabled;
    }
  }
  for (const [key,label] of actions) {
    const button = document.createElement("button");
    buttons.set(key,button);
    button.textContent = label;
    button.onclick = () => {
      if (key==="week" && !confirmWeek) {
        confirmWeek = true;
        button.textContent = "确认重置？";
        return;
      }
      confirmWeek = false;
      buttons.get("week")!.textContent = "重置整轮";
      if (!gm.previewAdjust(key)) return;
      if (key==="down") ui.refreshLevel();
      if ((key==="today" || key==="week") && ui.panels.signIn?.active) ui.renderDailySignInPanel();
      refresh();
    };
    grid.appendChild(button);
  }
  function position(right: number, top: number) {
    host.style.right = Math.max(0,Math.min(right,window.innerWidth-host.offsetWidth))+"px";
    host.style.top = Math.max(0,Math.min(top,window.innerHeight-host.offsetHeight))+"px";
  }
  const clamp = () => position(parseFloat(host.style.right),parseFloat(host.style.top));
  let drag: {x:number;y:number;right:number;top:number} | undefined;
  let moved = false;
  toggle.textContent = "调试";
  toggle.onpointerdown = e => {
    moved = false;
    toggle.setPointerCapture(e.pointerId);
    drag = {x:e.clientX,y:e.clientY,right:parseFloat(host.style.right),top:host.offsetTop};
  };
  toggle.onpointermove = e => {
    if (!drag) return;
    const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
    if (!moved && Math.abs(dx)+Math.abs(dy)<5) return;
    moved = true;
    position(drag.right-dx,drag.top+dy);
  };
  toggle.onlostpointercapture = () => { drag=undefined; };
  toggle.onclick = () => {
    if (moved) { moved=false; return; }
    panel.hidden = !panel.hidden;
    toggle.textContent = panel.hidden ? "调试" : "收起";
    confirmWeek = false;
    buttons.get("week")!.textContent = "重置整轮";
    refresh();
    clamp();
  };
  window.addEventListener("resize",clamp);
  return {refresh,room:meter.room,world:meter.world,dispose() { meter.dispose(); closePlayer?.(); window.removeEventListener("resize",clamp);host.remove(); }};
}

// Preview only. Attach the frame listener only while the meter is visible.
function mountPerformanceMeter(root: ShadowRoot, ui: any, gm: GameManager) {
  const button = document.createElement("button");
  button.textContent = "性能监控";

  const box = document.createElement("aside");
  box.style.cssText = "position:fixed;left:6px;top:6px;pointer-events:none;background:#142c26ed;border:1px solid #81bc95;border-radius:12px;padding:9px 11px;width:min(245px,86vw);box-shadow:0 3px 10px #0003";
  const headline = document.createElement("b");
  headline.style.cssText = "font:700 14px system-ui;color:#ffdf92;font-variant-numeric:tabular-nums";
  const details = document.createElement("pre");
  details.style.cssText = "margin:6px 0 0;font:12px/1.6 system-ui;color:#e1ffec;white-space:pre-wrap;font-variant-numeric:tabular-nums";
  const actions = document.createElement("nav");
  actions.style.cssText = "display:flex;gap:6px;margin-top:7px;pointer-events:auto";
  const cache = ImageCache.getInstance();
  const maps: Record<string,string> = {farm:"农场",pasture:"牧场",workshop:"工坊"};
  const rooms: Record<string,string> = {chickenCoop:"鸡舍",barn:"牛棚",garden:"花房",
    fourSeasonGreenhouse:"温室",beehive:"蜂房",well:"水井",warehouse:"仓库",house:"住宅"};
  let roomText = "室内等待　—", worldText = "地图切换　—";
  let active = false, start = 0, last = 0, frames = 0, worst = 0, longFrames = 0;
  let peak = 0, baseAttempts = 0, baseHits = 0, baseCalls = 0, baseEvicted = 0, baseTime = 0;
  const mb = (bytes: number) => (bytes / 1048576).toFixed(1);
  function resetClock() {
    frames = worst = 0;
    start = last = performance.now();
  }
  function reset() {
    const m = cache.previewMetrics();
    baseAttempts=m.attempts; baseHits=m.hits; baseCalls=m.calls; baseEvicted=m.evicted;
    baseTime=performance.now();
    longFrames=peak=0;
    roomText="室内等待　—"; worldText="地图切换　—";
    headline.textContent="正在采样…";
    details.textContent="";
    resetClock();
  }
  function draw() {
    if(document.hidden) return;
    const now=performance.now(), elapsed=now-start, delta=now-last;
    last=now;
    frames++;
    worst=Math.max(worst,delta);
    if(delta>50) longFrames++;
    if(elapsed<1000) return;
    const fps=Math.round(frames*1000/elapsed);
    headline.textContent=fps+" FPS   ·   "+(elapsed/frames).toFixed(1)+" ms   ·   "+(maps[ui.activeWorld] || "场景");
    if (!details.hidden) {
      const device=director.root?.device;
      const scene=director.getScene();
      const stack:Node[]=scene ? [scene] : [];
      let nodes=0, tweens=0;
      while(stack.length) {
        const n=stack.pop()!;
        if(!n.activeInHierarchy) continue;
        nodes++;
        tweens+=Tween.getRunningCount(n);
        for(const child of n.children) stack.push(child);
      }
      const m=cache.previewMetrics(), calls=m.calls-baseCalls;
      peak=Math.max(peak,m.bytes);
      const hits=calls ? ((m.hits-baseHits)*100/calls).toFixed(1)+"%" : "—";
      let bytes=0, records=0;
      for(const e of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
        if(e.startTime<baseTime || e.name.indexOf("/assets/textures/")<0) continue;
        records++;
        bytes+=e.transferSize || 0;
      }
      const boot=gm.startupMetrics;
      details.textContent=[
        "最慢帧 "+Math.round(worst)+" ms   ·   累计 >50 ms "+longFrames+" 帧",
        "绘制调用 "+(device?.numDrawCalls ?? "—")+"   ·   三角形 "+(device?.numTris ?? "—"),
        "活跃节点 "+nodes+"   ·   节点缓动 "+tweens,
        "图片缓存 "+m.textures+" 张   ·   切片 "+m.slices,
        "估算 "+mb(m.bytes)+" MiB   ·   峰值 "+mb(peak)+" MiB",
        "加载尝试 "+(m.attempts-baseAttempts)+"   ·   缓存命中 "+hits,
        "下载中 "+m.active+"   ·   排队 "+m.queued+"   ·   回收 "+(m.evicted-baseEvicted),
        "浏览器记录 "+records+"   ·   传输 "+(bytes ? mb(bytes)+" MiB" : "—"),
        boot ? "首屏源图 "+boot.sources+" 张   ·   失败 "+boot.failed : "首屏统计中…",
        boot?.startMs ? "导航至游戏启动 "+boot.startMs+" ms" : "",
        boot ? "预载 "+boot.preloadMs+" ms   ·   揭幕 "+(boot.revealMs || "…")+" ms" : "",
        worldText,roomText
      ].filter(Boolean).join("\n");
    }
    frames=worst=0;
    start=now;
  }
  function setActive(value:boolean) {
    if(active===value) return;
    active=value;
    button.textContent=value ? "关闭性能监控" : "性能监控";
    if(value) {
      root.appendChild(box);
      headline.textContent="正在采样…";
      details.textContent="";
      resetClock();
      director.on(Director.EVENT_AFTER_DRAW,draw);
      document.addEventListener("visibilitychange",resetClock);
    } else {
      director.off(Director.EVENT_AFTER_DRAW,draw);
      document.removeEventListener("visibilitychange",resetClock);
      box.remove();
    }
  }
  function action(label:string,run:()=>void) {
    const el=document.createElement("button");
    el.style.cssText="flex:1;padding:3px;font-size:12px";
    el.textContent=label;
    el.onclick=run;
    actions.appendChild(el);
    return el;
  }
  const fold=action("精简",()=>{
    details.hidden=!details.hidden;
    fold.textContent=details.hidden?"展开":"精简";
  });
  action("重测",reset);
  action("关闭",()=>setActive(false));
  box.append(headline,details,actions);
  button.onclick=()=>setActive(!active);
  if(new URLSearchParams(location.search).get("perf")==="1") setActive(true);
  return {
    button,
    world(id:string,ms:number) { worldText="切换至"+(maps[id]||id)+"　"+ms+" ms"; },
    room(id:string|number,status:string,ms:number) {
      const name=typeof id==="number" ? WORKSHOPS[id]?.name : rooms[id] || id;
      roomText=(name || "工坊")+" · "+status+"　"+ms+" ms";
    },
    dispose() { setActive(false); }
  };
}
