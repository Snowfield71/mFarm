// The original tabletop key remains the first socket in existing saves.
export const HOUSE_TABLE_SLOTS = ["tabletop", "tabletop2", "tabletop3"] as const;
export const HOUSE_SLOTS = ["wall", "table", "cabinet", "chair", "rug", "plant", ...HOUSE_TABLE_SLOTS, "display", "displayLeft", "displayRight", "sill", "windowWall"] as const;
export type HouseSlot = typeof HOUSE_SLOTS[number];

export const HOUSE_DECOR = [
  { id: "wallShelf", name: "原木陈列架", slot: "cabinet", icon: "houseDecorShelf", starter: true, activeInRoom: true },
  { id: "wallClock", name: "暖木挂钟", slot: "windowWall", icon: "houseDecorWallClock", starter: true, activeInRoom: true },
  { id: "redBook", name: "红皮书", slot: "tabletop", icon: "houseDecorBook", starter: true, activeInRoom: true },
  { id: "teaTable", name: "原木小桌", slot: "table", icon: "houseDecorTableFront", starter: true, activeInRoom: true },
  { id: "diningChair", name: "原木圆凳", slot: "chair", icon: "houseDecorStoolFront", starter: true, activeInRoom: true },
  { id: "wovenRug", name: "麦穗编织毯", slot: "rug", icon: "houseDecorRug", starter: true, activeInRoom: true },
  { id: "windowPlant", name: "窗边小盆栽", slot: "plant", icon: "houseDecorPlant", building: "garden" },
  { id: "warmLamp", name: "暖光台灯", slot: "tabletop", icon: "houseDecorLamp", starter: true, activeInRoom: true },
  { id: "sunflowerFrame", name: "向日葵", slot: "wall", icon: "houseDecorFrame", starter: true, crop: true, activeInRoom: true },
  { id: "oakCabinet", name: "暖木矮柜", slot: "cabinet", icon: "houseDecorCabinet", pasture: true },
  { id: "wildflowerVase", name: "野花陶瓶", slot: "tabletop", icon: "houseDecorVase", building: "garden", activeInRoom: true },
  { id: "roseFrame", name: "玫瑰", slot: "wall", icon: "houseDecorRose", starter: true, activeInRoom: true },
  { id: "daisyFrame", name: "小雏菊", slot: "wall", icon: "houseDecorDaisy", starter: true, activeInRoom: true },
  { id: "sillGreenery", name: "窗台绿植", slot: "sill", icon: "houseDecorSillPlant", starter: true },
  { id: "sillWildflowers", name: "窗台野花", slot: "sill", icon: "houseDecorVase", building: "garden" },
  { id: "wheatMedallion", name: "麦穗壁饰", slot: "windowWall", icon: "houseDecorWheatMedallion", crop: true },
  { id: "sunMedallion", name: "暖阳壁饰", slot: "windowWall", icon: "houseDecorSunMedallion", starter: true },
  { id: "flowerCup", name: "花纹茶杯", slot: "tabletop", icon: "houseDecorCup", starter: true, activeInRoom: true },
  { id: "sageRug", name: "鼠尾草编织毯", slot: "rug", icon: "houseDecorSageRug", starter: true, activeInRoom: true },
  { id: "firstWell", name: "迷你水桶", slot: "display", icon: "wellHoistBucket", building: "well" },
  { id: "shelfTeapot", name: "陶瓷茶壶", slot: "display", icon: "houseDecorTeapot", starter: true, activeInRoom: true },
  { id: "shelfCandle", name: "木座蜡烛", slot: "display", icon: "houseDecorCandle", starter: true, activeInRoom: true },
  { id: "firstFlowers", name: "花房花束", slot: "display", icon: "houseDecorVase", building: "garden" },
  { id: "firstMilk", name: "初次挤奶", slot: "display", itemIcon: "milk", building: "barn" },
  { id: "firstHoney", name: "初次收蜜", slot: "display", itemIcon: "honey", building: "beehive" },
  { id: "firstEggs", name: "初次收蛋", slot: "display", icon: "houseDecorEggs", roomSize: [32, 23], building: "chickenCoop" },
] as const;

// Leave previous Beta IDs in the save catalog. Opt into the supported
// surfaces here instead of hard-coding the IDs in the room.
export const HOUSE_PROTOTYPE_DECOR = HOUSE_DECOR.filter(item => "activeInRoom" in item);

export const HOUSE_DISPLAY_SLOTS = ["displayLeft", "display", "displayRight"] as const;
export type HouseEditSlot = "table" | "chair" | "cabinet" | "windowWall" | "wall" | "rug" | typeof HOUSE_TABLE_SLOTS[number] | typeof HOUSE_DISPLAY_SLOTS[number];
export function houseDecorSlotKind(slot: HouseSlot): HouseSlot {
  if (slot === "tabletop2" || slot === "tabletop3") return "tabletop";
  return slot === "displayLeft" || slot === "displayRight" ? "display" : slot;
}

export function getHouseDecorChoices(slot: HouseEditSlot, owned: ReadonlySet<string>, canRemove: boolean, layout: HouseLayout) {
  const kind = houseDecorSlotKind(slot);
  const sockets = kind === "tabletop" ? HOUSE_TABLE_SLOTS : kind === "display" ? HOUSE_DISPLAY_SLOTS : [];
  const items: (HouseDecor | undefined)[] = HOUSE_PROTOTYPE_DECOR.filter(item =>
    item.slot === kind && owned.has(item.id) &&
      !sockets.some(position => position !== slot && layout[position] === item.id));
  if (canRemove) items.push(undefined);
  return items;
}

export type HouseDecor = typeof HOUSE_DECOR[number];
export type HouseLayout = Partial<Record<HouseSlot, HouseDecor["id"]>>;
export const HOUSE_SUPPORT: Partial<Record<HouseSlot, HouseSlot>> = {};

export function isHouseSlotAvailable(layout: HouseLayout, slot: HouseSlot): boolean {
  const support = HOUSE_SUPPORT[slot];
  return !support || !!layout[support];
}

export function normalizeHouseLayout(source: unknown, owned?: ReadonlySet<string>): HouseLayout {
  const result: HouseLayout = {};
  if (!source || typeof source !== "object") return result;
  const values = source as Record<string, unknown>;
  for (const slot of HOUSE_SLOTS) {
    const decor = HOUSE_DECOR.find(item => item.slot === houseDecorSlotKind(slot) && item.id === values[slot]);
    const duplicate = decor && HOUSE_SLOTS.some(key => result[key] === decor.id);
    if (decor && !duplicate && (!owned || owned.has(decor.id)) && isHouseSlotAvailable(result, slot)) {
      result[slot] = decor.id;
    }
  }
  return result;
}
