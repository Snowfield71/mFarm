import { available, MENUS, newBusiness, record as logBusiness, requirements, type Kind } from './FarmBusiness';
import { HOUSE_DECOR, normalizeHouseLayout, type HouseLayout } from "../config/HouseDecorConfig";
import { _decorator, Component, Node, ResolutionPolicy, resources, SpriteFrame, view } from 'cc';
import { DataManager, SaveData, type FarmGrowth, type FarmOrder } from './DataManager';
import { EventManager } from './EventManager';
import { PREVIEW } from 'cc/env';
import { GameValues, Design, DEV_FARM } from '../config/GameConfig';
import { getPlantableCrops, ITEM_DB, ItemCategory } from '../config/ItemConfig';
import { isSeasonAllowed, getSeasonInfo, Season } from '../config/SeasonConfig';
import { buildDeliveryOffers, getAllRecipes, getRecipe } from '../config/RecipeConfig';
import { getPlayerTitle, PlayerTitleDefinition } from '../config/TitleConfig';
import { Logger } from '../utils/Logger';
import { ImageCache } from '../utils/ImageCache';
import { InventorySystem } from '../systems/InventorySystem';
import { LandSystem } from '../systems/LandSystem';
import { CraftSystem } from '../systems/CraftSystem';
import { CurrencySystem } from '../systems/CurrencySystem';
import { LevelSystem } from '../systems/LevelSystem';
import { MainUI } from '../ui/MainUI';
import { createGameLoadingScreen } from '../ui/GameLoadingScreen';
import { TASK_DEFINITIONS, TaskCategory, TaskEvent, getTaskDefinition } from '../config/TaskConfig';
import { DAILY_SIGN_IN_REWARDS, DailySignInReward } from '../config/DailySignInConfig';
import { ACHIEVEMENTS } from '../config/AchievementConfig';

const { ccclass } = _decorator;
const TAG = 'GameManager';

// Per 180 seconds of base production, not per tap or output unit.
// Columns: production seconds, star / box / jade weights, upgrade material.
const FACILITIES: Record<string, [number, number, number, number, string]> = {
    chickenCoop: [300, 1.2, 1, 0.7, 'corn'],
    barn: [150, 1, 1.3, 1, 'wheat'],
    well: [140, 0.7, 1, 2, 'flour'],
    beehive: [180, 1, 1.3, 1.2, 'tomato'],
    garden: [150, 1.2, 1.2, 1, 'water'],
    fourSeasonGreenhouse: [180, 1, 1.4, 0.8, 'flour'],
};
const MASTERY = [0, 50, 200, 500, 1000];
const RANK = ['初学', '熟练', '精通', '专家', '大师'];
const GRADE = ['普通', '优良', '精良', '完美', '传说'];
const PREMIUM = [0, 20, 50, 100, 200];
function newGrowth(): FarmGrowth {
    return { rng: Math.floor(Math.random() * 0xffffffff) || 1, drySeconds: 0,
        drops: {}, crops: {}, levels: {}, carry: {}, premiums: {} };
}

// Use the same threshold after a reload as in uninterrupted play.
function levelCost(level: number): number {
    return Math.floor(GameValues.EXP_PER_LEVEL * Math.pow(GameValues.EXP_GROWTH_RATE, level - 1));
}

const GUIDE = [
    ['plant', '种下 5 株小麦', '先种 5 株小麦。用 1 株练习铲除，剩下 4 株用来出售和做面粉。'],
    ['harvest', '收齐 4 份小麦', '小麦约 30 秒成熟。收齐 4 份再去背包，卖 1 份，留 3 份。'],
    ['sell', '卖 1 份小麦', '打开背包，点小麦，只卖 1 份。剩下 3 份用来做面粉。'],
    ['buy', '买一袋种子', '到商城的种子页买一袋小麦种子，继续种植。'],
    ['craft', '研磨面粉', '在风车磨坊用 3 份小麦和 20 金币制作面粉，等待加工完成。'],
    ['deliver', '交付一笔订单', '打开订单，交付面粉或其他符合要求的货物。先看需求再生产。'],
    ['claim', '领取任务奖励', '打开任务领取奖励。若第一条主线还未完成，累计种下 10 株小麦。'],
] as const;
type GuideAction = typeof GUIDE[number][0];
// IDs and levels come from the same table as the building shop.
const BUILDING_TIPS: Record<string, string> = {
    chickenCoop: '鸡蛋能煎、能交订单，满窝记得收。',
    barn: '喂牛、清洁可加速，牛奶能做黄油。',
    warehouse: '存放材料，还能缩短牧场生产时间。',
    house: '摆放家具，收获作物还有额外经验。',
    well: '摇动井柄打水，井水能做果汁。',
    garden: '种花收花，为蜂窝准备花材。',
    fourSeasonGreenhouse: '不受季节限制，全年都能种植。',
    beehive: '投入花材，装满一瓶再收蜂蜜。',
};
const GUIDE_BUILDINGS = Object.keys(BUILDING_TIPS).map(id => ITEM_DB[id])
    .sort((a, b) => a.unlockLevel - b.unlockLevel);
const DELIVERY_OFFERS = buildDeliveryOffers(ITEM_DB);
// Starter deliveries pay a small premium over a normal sale. Keep accepted tickets after level 8.
const STARTER_PRODUCE = new Set(['wheat', 'corn', 'tomato']);
// Raw eggs stay eligible after starter crops rotate out.
DELIVERY_OFFERS.set('egg', {level: ITEM_DB.egg.unlockLevel, price: Math.ceil(ITEM_DB.egg.sellPrice * 1.15)});
for (const key of STARTER_PRODUCE) {
    const item = ITEM_DB[key];
    DELIVERY_OFFERS.set(key, { level: item.unlockLevel, price: Math.ceil(item.sellPrice * 1.15) });
}
export const ORDER_CHANGE_COST = { gold: 100, diamond: 1 } as const;


// Keep every theme-dependent loading-screen value together. Seasonal variants
// can provide another object with their own artwork and subject-bottom metric.
const ACTIVE_LOADING_THEME = {
    artworkPath: 'loading/bg_loading_farm/spriteFrame',
    panelPath: 'loading/loading_panel/spriteFrame',
    progressFillPath: 'loading/loading_progress_fill_v3/spriteFrame',
    titlePath: 'loading/game_title/spriteFrame',
    subjectBottomFromTop: 727 / 1280,
} as const;

// Calendar boundaries follow the market and season, independent of device timezone.
function gameDateKey(offsetDays = 0): string {
    return new Date(Date.now() + 8 * 3600000 + offsetDays * 86400000).toISOString().slice(0, 10);
}

/**
 * 🎮 游戏主管理器
 * 
 * 【重要】这是游戏的唯一入口脚本。
 * 只需将此脚本拖到 Canvas 节点上即可运行整个游戏。
 * 它会自动创建所有子系统和 UI。
 */
@ccclass('GameManager')
export class GameManager extends Component {
    private static instance: GameManager;
    private static readonly GREENHOUSE_UNLOCK_DATA_VERSION = 1;

    // 玩家数据
    playerLevel: number = GameValues.INITIAL_LEVEL;
    experience: number = 0;
    gold: number = GameValues.INITIAL_GOLD;
    diamond: number = GameValues.INITIAL_DIAMOND;
    nextLevelExp: number = levelCost(GameValues.INITIAL_LEVEL);
    totalPlayTime: number = 0;
    unlockedRecipes: string[] = getAllRecipes()
        .filter(recipe => recipe.requiredLevel <= GameValues.INITIAL_LEVEL)
        .map(recipe => recipe.id);
    discoveredItems: string[] = [];
    catalogPending: string[] = [];

    acknowledgeCatalog(ids: readonly string[]) {
        const seen = new Set(ids);
        const remaining = this.catalogPending.filter(id => !seen.has(id));
        if (remaining.length === this.catalogPending.length) return;
        this.catalogPending = remaining;
        this.requestSave();
        this.eventManager.emit('guideChanged');
    }
    completedQuests: string[] = [];
    dailyQuestProgress: Record<string, number> = {};
    claimedDailyQuests: string[] = [];
    lastQuestDate: string = '';
    taskProgress: Record<string, number> = {};
    claimedTasks: string[] = [];
    private farmOrders: FarmOrder[] = [];
    private trackedOrderId = 0;
    private lastStarterOrderDate = '';

    get trackedOrder() {
        return this.trackedOrderId ? this.farmOrders.find(o => o.id === this.trackedOrderId) : undefined;
    }

    trackOrder(id: number) {
        if (id && !this.farmOrders.some(o => o.id === id)) return false;
        if (id !== this.trackedOrderId) {
            this.trackedOrderId = id;
            this.requestSave();
        }
        return true;
    }

    get starterOrderExp() {
        return this.playerLevel < ITEM_DB.chickenCoop.unlockLevel && this.lastStarterOrderDate !== gameDateKey() ? 65 : 0;
    }
    dailySignInDay: number = 0;
    lastDailySignInDate: string = '';
    doubleHarvestCharges: number = 0;
    goldBoostCharges: number = 0;
    totalCraftCount: number = 0;
    totalPastureCollectCount: number = 0;
    equippedTitleId: string = '';
    equippedMedalId = '';
    claimedTitleIds: string[] = [];
    // Hundredths of one unit. Never transfer crop credit between different products.
    private growth = newGrowth();
    business = newBusiness();

    mealPlan(id: string) {
        const menu = available(this.business).find(m => m.id === id);
        if (!menu) return;
        const inv = InventorySystem.getInstance(), craft = CraftSystem.getInstance();
        const jobs: Record<string,string> = {};
        for (const job of craft.getAllActiveCrafts()) {
            const item = getRecipe(job.recipeId)?.product.itemId;
            if (item) jobs[item] = job.progress >= 100 ? "待领取" : jobs[item] || "制作中";
        }
        const needs = requirements(menu,this.playerLevel,key=>inv.getItemCount(key),
            key=>!!this.facilityInfo(key)?.placed,index=>craft.workshopReady(index),jobs);
        const price = Object.keys(menu.goods).reduce((sum,key)=>sum+menu.goods[key]*
            (DELIVERY_OFFERS.get(key)?.price ?? Math.ceil(ITEM_DB[key].sellPrice*1.15)),0);
        return { menu, needs, reward: Math.ceil(price*1.1) };
    }

    trackMeal(id: string) {
        if (id) {
            const plan = this.mealPlan(id);
            if (!plan || plan.needs.some(n=>n.reason)) return false;
        }
        this.business.active = id;
        this.requestSave();
        return true;
    }

    deliverMeal(id: string) {
        const b = this.business;
        if (!id || b.active !== id) return 0;
        const plan = this.mealPlan(id);
        if (!plan || plan.needs.length) return 0;
        const { menu, reward } = plan, inv = InventorySystem.getInstance();
        return inv.runBatch(()=>{
            b.active = "";
            const today = this.marketDay();
            if (b.lastDay !== today) { b.lastDay = today; b.finished = []; }
            b.finished.push(id);
            for (const key of Object.keys(menu.goods)) inv.removeItem(key,menu.goods[key]);
            b.completed++;
            if (menu.season && b.seasons.indexOf(menu.season)<0) b.seasons.push(menu.season);
            this.addGold(reward,"套餐",menu.name,1);
            if (b.completed === 1) this.addAchievement("first_meal");
            if (b.seasons.length === 4) this.addAchievement("season_chef");
            this.requestSave();
            return reward;
        });
    }

    // Persist the next draw with the harvest. Reopening the same saved state
    // produces the same result; presentation never draws from this stream.
    private growthRoll() {
        let x = this.growth.rng || 1;
        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;
        this.growth.rng = x >>> 0;
        return this.growth.rng / 4294967296;
    }

    private rollDrop(source: string, seconds: number, blockId?: number) {
        if (!(seconds > 0)) return;
        const config = FACILITIES[source];
        const weight = Math.min(180, seconds) / 180;
        const pity = Math.min(2, 1 + Math.max(0, this.growth.drySeconds / 180 - 150) / 150);
        const star = 0.005 * (config ? config[1] : 1) * pity;
        const box = 0.001 * (config ? config[2] : 1);
        const jade = 0.0001 * (config ? config[3] : 1);
        const roll = this.growthRoll() / weight;
        const id = roll < jade ? 'jade' : roll < jade + box ? 'mysteryBox'
            : roll < jade + box + star ? 'luckyStar' : '';
        if (!id) {
            this.growth.drySeconds = Math.min(54000, this.growth.drySeconds + weight * 180);
            return;
        }
        this.growth.drySeconds = 0;
        this.growth.drops[id] = (this.growth.drops[id] || 0) + 1;
        InventorySystem.getInstance().addItem(id, 1);
        this.eventManager.emit('farmRareDrop', { id, blockId });
    }

    dropCount(id: string) { return this.growth.drops[id] || 0; }

    cropRecord(id: string) {
        const { count, best } = this.growth.crops[id] || { count: 0, best: 0 };
        const rank = MASTERY.filter(n => count >= n).length - 1;
        return { count, rank, title: RANK[rank], next: MASTERY[rank + 1], best: count ? GRADE[best] : '暂无' };
    }

    private extraYield(building: string, id: string, count: number) {
        const level = this.growth.levels[building] || 1;
        if (level <= 1) return 0;
        const key = building + ':' + id;
        const points = (this.growth.carry[key] || 0) + count * (level - 1) * 5;
        this.growth.carry[key] = points % 100;
        return Math.floor(points / 100);
    }

    // Only called after LandSystem has consumed a mature plot.
    storeHarvest(id: string, source: 'farm' | 'greenhouse', blockId?: number) {
        const inv = InventorySystem.getInstance();
        const seed = getPlantableCrops().find(item => item.cropId === id);
        const indoor = source === 'greenhouse';
        const building = 'fourSeasonGreenhouse';
        const base = this.harvestAmount(id, source);
        const count = base + (indoor ? this.extraYield(building, id, base) : 0);
        inv.runBatch(() => {
            this.rollDrop(indoor ? building : source, seed?.growthTime || 30, blockId);
            const record = this.growth.crops[id] || (this.growth.crops[id] = { count: 0, best: 0 });
            logBusiness(this.business,"收获",0,id,count);
            record.count++;
            if (record.count === 1000) this.addAchievement('crop_master');
            const info = this.cropRecord(id);
            const seasonal = isSeasonAllowed(seed?.seasons);
            const chance = (seasonal ? 0.09 : 0.06) + info.rank * 0.02;
            const roll = this.growthRoll() / chance;
            const grade = roll < 0.01 ? 4 : roll < 0.06 ? 3 : roll < 0.26 ? 2 : roll < 1 ? 1 : 0;
            record.best = Math.max(record.best, grade);
            inv.addItem(id, count);
            const premium = Math.round(ITEM_DB[id].sellPrice * count * PREMIUM[grade] / 100);
            if (premium) inv.addPremium(id, premium);
            if (grade || MASTERY.indexOf(record.count) >= 0)
                this.eventManager.emit('farmQuality', { id, grade, label: GRADE[grade], rank: info.title, premium });
        });
        this.requestSave();
        return count;
    }

    private settleBuilding(data: { buildingId: string; itemId: string; count: number; baseCount?: number; baseSeconds?: number }) {
        const { buildingId, itemId, count } = data;
        const spec = FACILITIES[buildingId];
        if (!spec || !itemId || !(count > 0)) return;
        const inv = InventorySystem.getInstance();
        inv.runBatch(() => {
            // Each egg represents one interval, even if collected as a full nest.
            const cycles = buildingId === 'chickenCoop' ? data.baseCount || 1 : 1;
            for (let i = 0; i < cycles; i++)
                this.rollDrop(buildingId, data.baseSeconds || spec[0]);
            const extra = this.extraYield(buildingId, itemId, count);
            if (extra) {
                inv.addItem(itemId, extra);
                this.eventManager.emit('facilityBonus', { id: itemId, count: extra });
            }
        });
    }

    facilityInfo(id: string) {
        const spec = FACILITIES[id];
        if (!spec) return null;
        const level = this.growth.levels[id] || 1;
        const placed = LandSystem.getInstance().getBuildingSlots().some(slot => slot.buildingId === id);
        return { level, placed, material: spec[4], cost: [0, 100, 200, 400, 800][level],
            amount: level * 2, bonus: (level - 1) * 5 };
    }

    upgradeFacility(id: string, expected: number): boolean {
        const info = this.facilityInfo(id);
        const inv = InventorySystem.getInstance();
        if (!info?.placed || info.level !== expected || info.level >= 5 ||
            this.gold < info.cost || !inv.hasItems(info.material, info.amount)) return false;
        return inv.runBatch(() => {
            if (!inv.removeItem(info.material, info.amount)) return false;
            this.growth.levels[id] = expected + 1;
            this.spendGold(info.cost,"升级",id);
            this.eventManager.emit("pastureChanged");
            this.requestSave();
            return true;
        });
    }

    private firstHenHired = false;
    private guideDone: string[] | null = null;
    private utilityLessons = new Set<"warehouse" | "house">();

    needsUtilityLesson(room: "warehouse" | "house") {
        return !this.utilityLessons.has(room);
    }

    finishUtilityLesson(room: "warehouse" | "house") {
        if (!this.needsUtilityLesson(room)) return;
        this.utilityLessons.add(room);
        this.requestSave();
    }
    private guideTicketBalance = 0;
    // -1: waiting for the fifth sowing; -2: practiced; >=0: exact practice plot.
    private guideShovel?: number;
    private starterGift: SaveData['starterGift'] = 'claimed';

    get starterGiftItems() {
        const items: {itemId: string; count: number}[] = [];
        if (this.starterGift === 'full') items.push({itemId:'seedWheat',count:10});
        if (this.starterGift === 'full' || this.starterGift === 'tickets')
            items.push({itemId:'cropSpeedTicket',count:4});
        if (this.starterGift !== 'claimed') items.push({itemId:'speedTicket',count:1});
        return items;
    }

    claimStarterGift(): boolean {
        const items = this.starterGiftItems;
        const inv = InventorySystem.getInstance();
        if (!items.length || !inv.canAddItems(items)) return false;
        // Commit the claim before the batch publishes inventoryChanged.
        this.starterGift = 'claimed';
        inv.runBatch(() => {
            for (const item of items) {
                inv.addItem(item.itemId, item.count);
                if (item.itemId === 'cropSpeedTicket') this.guideTicketBalance = item.count;
            }
        });
        if (this.hasLoaded) this.saveGame();
        else this.pendingOfflineSave = true;
        this.eventManager.emit('guideChanged');
        return true;
    }

    // Only invoked after explicit ticket confirmation. Gift balance tracks the free portion.
    useGuideTicket(blockId: number): boolean {
        const land = LandSystem.getInstance(), block = land.getBlock(blockId);
        if (block?.state !== 'growing' ||
            block.cropType !== 'wheat' || this.guideStep?.action !== 'harvest') return false;
        const inv = InventorySystem.getInstance();
        return inv.runBatch(() => {
            if (!inv.removeItem('cropSpeedTicket', 1)) return false;
            const previous = this.guideTicketBalance;
            this.guideTicketBalance = Math.max(0, previous - 1);
            if (!land.speedUpCrop(blockId)) {
                this.guideTicketBalance = previous;
                inv.addItem('cropSpeedTicket', 1);
                return false;
            }
            this.requestSave();
            return true;
        });
    }

    get pastureUnlocked() {
        // A returning farmer with buildings keeps access even on a low-level save.
        return this.playerLevel >= ITEM_DB.chickenCoop.unlockLevel ||
            LandSystem.getInstance().getBuildingSlots().some(s => !!s.buildingId);
    }

    beginGuideArrival(slotId: number): boolean {
        const step = this.guideStep;
        if (!this.guideDone || step?.chapter !== 'egg' || step.slotId !== slotId ||
            this.guideDone.indexOf('pasture:arrival') >= 0) return false;
        this.guideDone.push('pasture:arrival');
        this.requestSave();
        return true;
    }

    // -1 renews all previously hired partners in this building, not empty stalls.
    animalQuote(slotId: number, member: number, days: number) {
        const land = LandSystem.getInstance();
        const slot = land.getBuildingSlot(slotId);
        if (!slot || (slot.buildingId !== 'barn' && slot.buildingId !== 'chickenCoop') ||
            days !== 1) return null;
        const chicken = slot.buildingId === 'chickenCoop';
        const targets = slot.livestockSlots?.filter(m => m.unlocked &&
            (member === -1 ? !!m.hiredUntil : m.id === member));
        if (!targets?.length) return null;
        const cost = (chicken ? 30 : 60) * targets.length;
        const key = [slotId,slot.buildingId,slot.buildingPlacedTime,member,days,cost,
            ...targets.map(m => m.id+':'+m.hiredUntil)].join('/');
        return {cost,key,count:targets.length};
    }

    hireAnimals(slotId: number, member: number, days: number, key: string): boolean {
        const quote = this.animalQuote(slotId,member,days);
        if (!quote || key !== quote.key || this.gold < quote.cost) return false;
        const land = LandSystem.getInstance();
        const slot = land.getBuildingSlot(slotId)!;
        const now = Date.now();
        // Commit the whole batch before publishing any synchronous UI/save events.
        for (const m of slot.livestockSlots!) {
            if (!m.unlocked || !(member === -1 ? !!m.hiredUntil : m.id === member)) continue;
            const end = m.hiredUntil || 0;
            if (!end) m.lastCollectTime = now;
            else if (end < now) m.lastCollectTime += now - end;
            m.hiredUntil = Math.max(now,end) + days * 86400000;
        }
        this.gold -= quote.cost;
        logBusiness(this.business,"续养",-quote.cost);
        this.eventManager.emit('goldChanged',this.gold);
        this.eventManager.emit('pastureSlotChanged',{slotId});
        this.eventManager.emit('guideChanged');
        this.requestSave();
        return true;
    }

    get coopPrice() { return ITEM_DB.chickenCoop.buyPrice!; }

    get coopDeferred() {
        return !!this.guideDone && this.guideDone.indexOf('pasture:deferred') >= 0 &&
            this.guideDone.indexOf('building:chickenCoop') < 0;
    }

    get coopReminder() {
        return this.coopDeferred && this.pastureUnlocked && this.gold >= this.coopPrice &&
            !InventorySystem.getInstance().hasItems('chickenCoop',1);
    }

    deferCoopGuide() {
        if (this.guideStep?.chapter !== 'shop' || this.gold >= this.coopPrice) return;
        this.guideDone!.push('pasture:deferred');
        this.eventManager.emit('guideChanged');
        this.requestSave();
    }

    resumeCoopGuide() {
        if (!this.coopDeferred || !(this.coopReminder || InventorySystem.getInstance().hasItems('chickenCoop',1))) return;
        this.guideDone!.splice(this.guideDone!.indexOf('pasture:deferred'),1);
        this.eventManager.emit('guideChanged');
        this.requestSave();
    }

    placeGuideCoop(slotId: number, source: 'bag'): boolean {
        const step = this.guideStep;
        if (!this.guideDone || step?.chapter !== 'place' || step.slotId !== slotId) return false;
        const land = LandSystem.getInstance();
        const inv = InventorySystem.getInstance();
        if (source !== 'bag' || !inv.removeItem('chickenCoop',1)) return false;
        // Reserve before the synchronous slot event.
        const token = 'pasture:egg:' + slotId;
        this.guideDone.push(token);
        if (!land.beginConstruction(slotId,'chickenCoop',true)) {
            this.guideDone.splice(this.guideDone.indexOf(token),1);
            inv.addItem('chickenCoop',1);
            return false;
        }
        this.eventManager.emit('guideChanged');
        this.requestSave();
        return true;
    }

    get guideStep(): { chapter?: 'shop' | 'place' | 'egg'; slotId?: number; title: string; message: string; buildingId?: string; action?: GuideAction | 'catalog' | 'shovel'; practicePlot?: number; waiting?: boolean } | null {
        const done = this.guideDone;
        if (!done) return null;
        const i = GUIDE.findIndex(([key]) => done.indexOf(key) < 0);
        if (i < 0) {
            const egg = done.find(key => typeof key === 'string' && key.startsWith('pasture:egg:'));
            if (egg && this.playerLevel >= ITEM_DB.chickenCoop.unlockLevel) {
                const slotId = Number(egg.split(':')[2]);
                const coop = LandSystem.getInstance().getBuildingSlot(slotId);
                if (coop?.construction) return { title:'建造鸡舍', message:'木架搭好了，完工后就可以收蛋。', buildingId:'chickenCoop', slotId, waiting:true };
                if (coop?.buildingId === 'chickenCoop' && !coop.buildingCollectCount)
                    return { chapter:'egg', slotId, buildingId:'chickenCoop', title:'收取第一枚鸡蛋',
                        message:'回到牧场，去鸡舍收蛋吧！' };
            }
            const item = GUIDE_BUILDINGS.find(b => b.unlockLevel <= this.playerLevel &&
                done.indexOf('building:' + b.id) < 0);
            if (!item || LandSystem.getInstance().getBuildingSlots().some(s=>s.construction?.id===item.id)) return null;
            const owned = InventorySystem.getInstance().hasItems(item.id, 1);
            if (item.id === 'chickenCoop') {
                const land = LandSystem.getInstance();
                const tile = land.getBuildingSlots().find(s => s.state === 'empty' && land.isPastureSlotUnlocked(s.id));
                if (!owned && this.coopDeferred) return null;
                if (tile && !owned) return { chapter:'shop', slotId:tile.id, buildingId:item.id,
                    title:'购买鸡舍', message:'点奶牛木牌，去牧场建鸡舍吧！' };
                if (tile) return { chapter:'place', slotId:tile.id, buildingId:item.id,
                    title:'鸡舍解锁', message:'背包已有鸡舍，点木牌去牧场！' };
            }
            const route = owned ? '背包里已有，点牧场空地放置。' : '商城买入后，点牧场空地放置。';
            return {
                title: `Lv.${item.unlockLevel}  ${item.name} ›`,
                message: route + '\n' + BUILDING_TIPS[item.id],
                buildingId: item.id,
            };
        }
        // Earlier saves recorded the first sow/harvest as complete. Re-evaluate
        // what is actually available instead of rewriting the player's history.
        const inv = InventorySystem.getInstance();
        const land = LandSystem.getInstance();
        const wheat = inv.getItemCount('wheat');
        const seedCost = ITEM_DB.seedWheat.buyPrice ?? Math.ceil(ITEM_DB.seedWheat.sellPrice * 1.2);
        const sold = done.indexOf('sell') >= 0;
        const pending = CraftSystem.getInstance()?.getAllActiveCrafts().some(p => p.recipeId === 'R001');
        const step = (n: number, action: GuideAction, title: string, message: string, waiting = false) =>
            ({ action, title: `${n}/7 ${title} ›`, message, waiting });
        if (i <= 4 && done.indexOf('craft') < 0 && !pending) {
            const need = sold ? 3 : 4;
            const crops = land.getAllBlocks().filter(b => b.cropType === 'wheat' &&
                (b.state === 'growing' || b.state === 'harvesting'));
            const planted = crops.length;
            const total = wheat + planted;
            const seeds = inv.getItemCount('seedWheat');
            if (!sold && i <= 2) {
                if (this.guideShovel === -1 && total <= 4 && seeds >= 5-total &&
                    land.getAllBlocks().some(b => b.state === 'empty')) {
                    const text = total === 0 ? GUIDE[0][2] : total === 4
                        ? '再点亮着的空地种第 5 株，接下来用它练习铲子。'
                        : '还差 '+(5-total)+' 株。第 5 株用来练习铲除。';
                    return step(1,'plant',`种小麦 ${total}/5`,text);
                }
                if (total >= 5 && crops.some(b => b.id === this.guideShovel))
                    return {action:'shovel', practicePlot:this.guideShovel, title:'1/7 练习使用铲子',
                        message:'种错了怎么办？点右边的铲子，试着铲掉多种的那株小麦。'};
            }
            if (total < need && seeds && land.getAllBlocks().some(b => b.state === 'empty')) {
                return step(1, 'plant', `种小麦 ${total}/${need}`, total === 0 && !sold ? "先种 4 株小麦，卖 1 份，再用 3 份做面粉。" :
                    `再种 ${need-total} 株小麦吧！\n${sold ? '凑齐 3 份就能做面粉。' : '卖 1 份，留 3 份做面粉。'}`);
            }
            if (wheat < need && planted > 0) {
                const tickets = inv.getItemCount('cropSpeedTicket');
                const tip = crops.some(b => b.state === 'harvesting') ? '小麦成熟啦！点亮着的麦穗，把它收进背包吧。'
                    : tickets > 0 ? `点亮着的小麦，再选加速券催熟。还剩 ${tickets} 张，不花钻石。`
                    : '小麦约 30 秒成熟。成熟后点麦穗收获吧！';
                return step(sold && i === 4 ? 5 : 2, 'harvest', `收小麦 ${wheat}/${need}`,
                    tip);
            }
            if (wheat < need && !seeds && this.gold >= seedCost) {
                return step(i+1, 'buy', '补买小麦种子', `还差 ${need-wheat} 份小麦，去商城补买种子吧！`);
            }
            if (wheat < need && !wheat) return step(1, 'plant', '继续种小麦', '先收获腾出空地，再点空地补种小麦。');
        }
        if (i === 4 && pending) return step(5, 'craft', '面粉制作中', '面粉正在加工，完成后就能交订单啦！', true);
        // Optional interlude: delivery stays adjacent to crafting. The discovery
        // queue survives consumption of the flour and is the only completion flag.
        if (i === 6 && this.catalogPending.indexOf('flour') >= 0) {
            return { action:'catalog', title:'收集图鉴',
                message:'订单送到啦！点左边的图鉴，看看刚做好的面粉吧。' };
        }
        if (i === 6) {
            const count = this.taskProgress.main_plant_wheat || 0;
            if (count < 10 && !this.getTasks().some(t => !t.claimed && t.progress >= t.target)) {
                if (!inv.getItemCount('seedWheat') && this.gold >= seedCost)
                    return step(7,'buy','补买小麦种子','再买些小麦种子，完成种植任务吧！');
                return step(7,'plant',`种植任务 ${count}/10`,`再种 ${10-count} 株小麦，就能领取主线奖励啦！`);
            }
        }
        const [action, title, message] = GUIDE[i];
        return { action, title: `${i+1}/${GUIDE.length} ${title} ›`, message };
    }

    advanceGuide(action: GuideAction) {
        if (!this.guideDone || this.guideDone.indexOf(action) >= 0) return;
        this.guideDone.push(action);
        // A gap between building unlocks is not a permanent opt-out.
        this.eventManager.emit('guideChanged');
        if (GUIDE.every(([key]) => this.guideDone!.indexOf(key) >= 0))
            this.eventManager.emit('guideCompleted');
        this.requestSave();
    }

    acknowledgeBuilding(id: string) {
        if (this.guideStep?.buildingId === id) this.recordBuildingGuide(id);
    }

    private recordBuildingGuide(id: string) {
        const key = 'building:' + id;
        if (!this.guideDone || !BUILDING_TIPS[id] || this.guideDone.indexOf(key) >= 0) return;
        const visible = this.guideStep?.buildingId === id;
        this.guideDone.push(key);
        if (visible) this.eventManager.emit('guideChanged');
        this.requestSave();
    }

    skipGuide() {
        const done = this.guideDone;
        if (!done) return;
        // Skipping the crop lesson must not opt out of every future unlock.
        const current = this.guideStep;
        if (current?.buildingId) {
            const key = 'building:' + current.buildingId;
            if (done.indexOf(key)<0) done.push(key);
            if (current.chapter === 'egg') {
                const egg = done.indexOf('pasture:egg:' + current.slotId);
                if (egg >= 0) done.splice(egg, 1);
            }
        } else {
            for (const [action] of GUIDE) if (done.indexOf(action)<0) done.push(action);
        }
        this.guideShovel = undefined;
        this.eventManager.emit('guideChanged');
        this.requestSave();
    }

    private titleRemainders: Record<string, number> = {};
    achievements: string[] = [];
    claimedAchievements: string[] = [];
    seasonalPlanting: Record<string, string[]> = {};
    seasonRuleBreaks: Record<string, number> = {};
    seasonalGreenhouseCardPurchaseKey: string = '';
    seasonCompliantTitleUnlocked: boolean = false;
    seasonalNativePlantCount: number = 0;
    seasonalCrossSeasonPlantCount: number = 0;
    hasLoaded: boolean = false;
    startupMetrics?: { preloadMs: number; revealMs: number; sources: number; failed: number; startMs: number };
    private saveQueued = false;
    private saveFailureShown = false;
    private pendingOfflineSave = false;
    private pendingGreenhouseUnlockMigration = false;

    static getInstance(): GameManager {
        return GameManager.instance;
    }
    get dataManager(): DataManager { return DataManager.getInstance(); }
    get eventManager(): EventManager { return EventManager.getInstance(); }

    onLoad() {
        GameManager.instance = this;
        (window as any).gameManager = this;

        // 1. 设置设计分辨率
        view.resizeWithBrowserSize(true);
        view.setDesignResolutionSize(Design.WIDTH, Design.HEIGHT, ResolutionPolicy.FIXED_WIDTH);

        // 2. 创建所有管理器节点
        this.createSubNodes();

        Logger.info(TAG, '🎮 萌田农场初始化中...');
    }

    start() {
        const loadingScreen = createGameLoadingScreen(this.node, {
            subjectBottomFromTop: ACTIVE_LOADING_THEME.subjectBottomFromTop,
        });
        const loadingStartedAt = Date.now();
        const startMs = typeof performance !== "undefined" && performance.now ? Math.round(performance.now()) : 0;
        // 延迟一帧初始化，确保所有子管理器 start 已调用
        this.scheduleOnce(async () => {
            this.restoreSession();
            const imageCache = ImageCache.getInstance();
            const loadingUiAssetTotal = 4;
            const timing = typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function' && typeof performance.now === 'function'
                ? performance : undefined;
            const resourceStart = timing?.now() ?? 0;
            const initialAttempts = imageCache.requestAttempts;
            const startup = imageCache.startupPlan(getSeasonInfo().season);
            let revealing = false;
            let loadingUiCompleted = 0;
            let preloadCompleted = 0;
            const refreshLoadingProgress = () => {
                loadingScreen.setProgress(
                    loadingUiCompleted + preloadCompleted,
                    loadingUiAssetTotal + startup.groups.size,
                    startup.icons,
                );
            };
            refreshLoadingProgress();

            const loadSpriteFrame = (path: string, timeoutMs = 3000) =>
                new Promise<SpriteFrame | null>((resolve) => {
                    let settled = false;
                    const finish = (spriteFrame: SpriteFrame | null) => {
                        if (settled) return;
                        settled = true;
                        clearTimeout(timeoutId);
                        resolve(spriteFrame);
                    };
                    const timeoutId = setTimeout(() => {
                        Logger.warn(TAG, `加载界面素材超时，跳过但继续预加载：${path}`);
                        finish(null);
                    }, timeoutMs);
                    resources.load(
                        path,
                        SpriteFrame,
                        (error, spriteFrame) => {
                            if (error) {
                                Logger.warn(TAG, `加载界面素材失败，跳过但继续预加载：${path}`);
                            }
                            finish(error ? null : spriteFrame);
                        },
                    );
                });

            const loadAndApplyLoadingAsset = async (
                path: string,
                apply: (spriteFrame: SpriteFrame | null) => void,
            ) => {
                try {
                    const frame = await loadSpriteFrame(path);
                    if (!revealing) apply(frame);
                } catch (error) {
                    Logger.warn(TAG, `应用加载界面素材失败，继续场景预加载：${path}`, error);
                } finally {
                    if (revealing) return;
                    loadingUiCompleted += 1;
                    refreshLoadingProgress();
                }
            };

            // 装饰图与实际场景图片并行请求；任意装饰图失败或超时都不能阻断主流程。
            if (loadingScreen.useStartupImage()) {
                loadingUiCompleted++;
                refreshLoadingProgress();
            } else {
                void loadAndApplyLoadingAsset(ACTIVE_LOADING_THEME.artworkPath, loadingScreen.setArtwork);
            }
            void Promise.all([
                loadAndApplyLoadingAsset(
                    ACTIVE_LOADING_THEME.panelPath,
                    loadingScreen.setPanelArtwork,
                ),
                loadAndApplyLoadingAsset(
                    ACTIVE_LOADING_THEME.progressFillPath,
                    loadingScreen.setProgressArtwork,
                ),
                loadAndApplyLoadingAsset(
                    ACTIVE_LOADING_THEME.titlePath,
                    loadingScreen.setTitleArtwork,
                ),
            ]);
            const preloadPromise = imageCache.preloadStartup(startup, (completed) => {
                preloadCompleted = completed;
                refreshLoadingProgress();
            });
            const loaded = await preloadPromise;
            this.startupMetrics = { startMs, preloadMs: Date.now()-loadingStartedAt,
                revealMs: 0, sources: loaded.sources, failed: loaded.failed };
            Logger.info(
                TAG,
                `🖼️ 首屏远程源图 ${loaded.sources}，加载尝试 ${loaded.attempts}，逻辑图标 ${loaded.icons}，失败 ${loaded.failed}`,
            );
            Logger.info(TAG, `首屏远程预加载完成于启动后 ${Date.now()-loadingStartedAt} ms`);
            this.createMainUI();
            // MainUI is appended after the loading node. Keep the loading
            // screen above it for the initialization frame; finish() then
            // creates an even higher cloud curtain and reveals MainUI only
            // after the curtains fully overlap.
            if (loadingScreen.node.isValid) {
                loadingScreen.node.setSiblingIndex(this.node.children.length - 1);
            }
            await Promise.all([
                new Promise<void>(resolve => this.scheduleOnce(resolve, 0)),
                loadingScreen.waitForReveal(),
            ]);
            revealing = true;
            await loadingScreen.finish();
            this.startupMetrics.revealMs = Date.now()-loadingStartedAt;
            // Resource Timing includes browser cache hits. Count only completed PNG entries
            // from this startup window, separately from loader calls and local decorations.
            if (timing) {
                const entries = timing.getEntriesByType('resource').filter(e =>
                    e.startTime >= resourceStart && e.name.indexOf('/assets/textures/') >= 0 &&
                    /\.png(?:\?|$)/i.test(e.name));
                const urls = new Set(entries.map(e => e.name));
                const bytes = entries.reduce((n,e) => n + ((e as PerformanceResourceTiming).transferSize || 0), 0);
                Logger.info(TAG, `首屏揭幕耗时 ${Date.now()-loadingStartedAt} ms，浏览器报告图片传输 ${bytes} B（缓存或不可见条目可能为零）`);
                Logger.info(TAG, `首屏揭幕时，远程图片加载尝试 ${imageCache.requestAttempts - initialAttempts}，浏览器已完成记录 ${entries.length}，不同 URL ${urls.size}（含缓存）`);
            }
            this.hasLoaded = true;
            if (this.dataManager.recoveryNotice)
                this.eventManager.emit('saveNotice', this.dataManager.recoveryNotice);
            if (this.pendingGreenhouseUnlockMigration || this.pendingOfflineSave) {
                this.pendingOfflineSave = false;
                this.pendingGreenhouseUnlockMigration = false;
                this.saveGame();
            }
            Logger.info(TAG, '✅ 萌田农场启动完成');
        }, 0);
    }

    /** 创建所有子系统节点 */
    private createSubNodes() {
        const nodes: Array<{ name: string; ctor: typeof Component }> = [
            { name: 'EventManager', ctor: EventManager },
            { name: 'DataManager', ctor: DataManager },
            { name: 'InventorySystem', ctor: InventorySystem },
            { name: 'LandSystem', ctor: LandSystem },
            { name: 'CraftSystem', ctor: CraftSystem },
            { name: 'CurrencySystem', ctor: CurrencySystem },
            { name: 'LevelSystem', ctor: LevelSystem },
        ];

        for (const { name, ctor } of nodes) {
            const node = new Node(name);
            node.addComponent(ctor);
            this.node.addChild(node);
        }
    }

    /** 创建主游戏 UI */
    private createMainUI() {
        const mainUINode = new Node('MainUI');
        this.node.addChild(mainUINode);
        mainUINode.addComponent(MainUI);
    }

    update(dt: number) {
        this.totalPlayTime += dt;
    }

    /** 加载存档 */
    private restoreSession() {
        // Offline crafts may finish synchronously inside loadFromSave.
        this.bindProgressEvents();
        this.loadGameData();
    }

    loadGameData() {
        const saveData = this.dataManager.loadGame();
        this.firstHenHired = saveData?.firstHenHired === true;
        this.utilityLessons = new Set(Array.isArray(saveData?.utilityLessons)
            ? saveData.utilityLessons.filter(id => id === "warehouse" || id === "house") : []);
        // Existing saves without a guide are returning players, not new starts.
        this.guideDone = DEV_FARM ? null : !saveData ? [] :
            Array.isArray(saveData.guideDone) ? [...saveData.guideDone] :
            // Old explicit skips used null. Keep the farm done and restore only building lessons.
            saveData.guideDone === null ? GUIDE.map(([action]) => action) : null;
        this.titleRemainders = { ...saveData?.titleRemainders };
        this.business = { ...newBusiness(), ...saveData?.business };
        if (!MENUS.some(m=>m.id===this.business.active)) this.business.active = "";
        this.growth = { ...newGrowth(), ...saveData?.growth };
        this.collectedSeals = Array.isArray(saveData?.collectedSeals)
            ? Array.from(new Set(saveData.collectedSeals.filter(id => !!this.sealInfo(id)))) : [];
        LandSystem.getInstance().pastureYield = (itemId, count) =>
            this.applyTitleYield(itemId, count, 'pasture');
        this.discoveredItems = [];
        this.catalogPending = [];
        if (saveData) {
            this.playerLevel = Math.max(1, saveData.playerLevel ?? GameValues.INITIAL_LEVEL);
            this.gold = Math.max(0, saveData.gold ?? GameValues.INITIAL_GOLD);
            this.diamond = Math.max(0, saveData.diamond ?? GameValues.INITIAL_DIAMOND);
            this.experience = saveData.experience || 0;
            // Recipe access is level-based, just like the workshop and startCraft.
            this.unlockedRecipes = getAllRecipes()
                .filter(recipe => recipe.requiredLevel <= this.playerLevel)
                .map(recipe => recipe.id);
            this.discoveredItems = saveData.discoveredItems || [];
            this.completedQuests = saveData.completedQuests || [];
            this.dailyQuestProgress = saveData.dailyQuestProgress || {};
            this.claimedDailyQuests = saveData.claimedDailyQuests || [];
            this.lastQuestDate = saveData.lastQuestDate || '';
            if (!saveData.saveVersion) this.pendingOfflineSave = true;
            this.farmOrders = Array.isArray(saveData.farmOrders) ? saveData.farmOrders.slice(0, 4) : [];
            this.taskProgress = saveData.taskProgress || { ...this.dailyQuestProgress };
            // Older saves only recorded permanent claims and dated daily claims in history.
            const history = new Set(this.completedQuests);
            this.claimedTasks = TASK_DEFINITIONS.filter(task =>
                (saveData.claimedTasks || []).indexOf(task.id) >= 0 ||
                (task.category === 'daily'
                    ? this.claimedDailyQuests.indexOf(task.id) >= 0 || history.has(this.lastQuestDate + ':' + task.id)
                    : history.has(task.id))
            ).map(task => task.id);
            this.lastStarterOrderDate = saveData.lastStarterOrderDate || '';
            this.trackedOrderId = 0;
            if (saveData.trackedOrderId && this.farmOrders.some(o => o?.id === saveData.trackedOrderId)) {
                this.getFarmOrders();
                if (this.farmOrders.some(o => o.id === saveData.trackedOrderId)) this.trackedOrderId = saveData.trackedOrderId;
            }
            this.dailySignInDay = Math.max(0, Math.min(7, saveData.dailySignInDay || 0));
            this.lastDailySignInDate = saveData.lastDailySignInDate || '';
            this.doubleHarvestCharges = Math.max(0, saveData.doubleHarvestCharges || 0);
            this.goldBoostCharges = Math.max(0, saveData.goldBoostCharges || 0);
            this.totalCraftCount = saveData.totalCraftCount || 0;
            this.totalPastureCollectCount = Math.max(0, saveData.totalPastureCollectCount || 0);
            this.achievements = saveData.achievements || [];
            this.claimedAchievements = saveData.claimedAchievements || [];
            this.seasonalPlanting = saveData.seasonalPlanting || {};
            this.seasonRuleBreaks = saveData.seasonRuleBreaks || {};
            this.seasonalGreenhouseCardPurchaseKey = saveData.seasonalGreenhouseCardPurchaseKey || '';
            this.seasonCompliantTitleUnlocked = !!saveData.seasonCompliantTitleUnlocked;
            this.seasonalNativePlantCount = Math.max(0, saveData.seasonalNativePlantCount || 0);
            this.seasonalCrossSeasonPlantCount = Math.max(0, saveData.seasonalCrossSeasonPlantCount || 0);
            this.equippedTitleId = saveData.equippedTitleId || '';
            const equippedTitle = getPlayerTitle(this.equippedTitleId);
            if (!equippedTitle || !this.isPlayerTitleUnlocked(equippedTitle)) this.equippedTitleId = '';
            this.claimedTitleIds = Array.from(new Set([...(saveData.claimedTitleIds || []), this.equippedTitleId]))
                .filter(id => !!id && !!getPlayerTitle(id));
            const medal = saveData.equippedMedalId ?? this.claimedAchievements[0];
            this.equippedMedalId = this.claimedAchievements.indexOf(medal) >= 0 && ACHIEVEMENTS.some(a => a.id === medal) ? medal : '';
            this.totalPlayTime = saveData.totalPlayTime || 0;
            this.nextLevelExp = levelCost(this.playerLevel);

            InventorySystem.getInstance().loadFromSave(saveData.inventory || []);
            InventorySystem.getInstance().loadWarehouseStock(saveData.warehouseStock);
            const resetGreenhouseUnlocks =
                (saveData.greenhouseUnlockDataVersion || 0)
                < GameManager.GREENHOUSE_UNLOCK_DATA_VERSION;
            LandSystem.getInstance().loadFromSave(
                saveData.landBlocks || [],
                saveData.plantCounts || {},
                saveData.buildingSlots || [],
                saveData.pastureUnlockedSlots,
                saveData.greenhouseBlocks || [],
                resetGreenhouseUnlocks,
            );
            LandSystem.getInstance().finishConstruction();
            this.pendingGreenhouseUnlockMigration = resetGreenhouseUnlocks;
            if (this.guideDone) {
                for (const slot of LandSystem.getInstance().getBuildingSlots()) {
                    if (slot.buildingId) this.recordBuildingGuide(slot.buildingId);
                }
            }
            this.ensureDailyQuests();
            CraftSystem.getInstance().loadFromSave(
                saveData.activeCrafts || [],
                saveData.nextCraftId || 0,
                saveData.maxCraftTables || 1,
                saveData.workshopTables,
                saveData.ownedWorkshopIds,
                saveData.workshopLevels,
                saveData.workshopSites,
            );
            if (saveData.ownedWorkshopIds === undefined) this.pendingOfflineSave = true;
            Logger.info(TAG, '📂 存档加载完成', `等级:${this.playerLevel}`);
        } else {
            // Missing local save always means a fresh game. Reset explicitly
            // before MainUI renders so pasture returns to its four starter pads.
            LandSystem.getInstance().reset(GameValues.INITIAL_LAND);
        }
        const inv = InventorySystem.getInstance();
        const practice = saveData?.guideShovel;
        const land = LandSystem.getInstance();
        this.guideShovel = undefined;
        if (this.guideDone && this.guideDone.indexOf('sell') < 0 && this.guideDone.indexOf('craft') < 0) {
            if (typeof practice === 'number' && Number.isInteger(practice) && practice >= 0 &&
                land.getBlock(practice)?.cropType === 'wheat') {
                this.guideShovel = practice;
            } else if (practice === -1 || practice == null) {
                // Older saves also omitted the marker after successful removal.
                this.guideShovel = practice == null && land.getPlantCount('wheat') >= 5 ? -2 : -1;
            } else this.guideShovel = -2;
        }
        const balance = saveData?.guideTicketBalance;
        this.guideTicketBalance = typeof balance === 'number' && Number.isInteger(balance)
            ? Math.max(0, Math.min(4, balance, inv.getItemCount('cropSpeedTicket'))) : 0;
        // Old saves already received seeds. Only offer the missing starter tickets.
        this.starterGift = 'claimed';
        if (this.guideDone && !DEV_FARM) {
            if (!saveData) this.starterGift = 'full';
            else if (saveData.starterGift === 'full' || saveData.starterGift === 'tickets' ||
                     saveData.starterGift === 'craft') this.starterGift = saveData.starterGift;
            else if (saveData.starterGift === undefined && this.guideDone.indexOf('craft') < 0) {
                this.starterGift = balance === undefined && this.guideDone.indexOf('harvest') < 0 &&
                    this.guideDone.indexOf('sell') < 0 ? 'tickets' : 'craft';
            }
        }
        inv.loadPremiums(this.growth.premiums);
        const savedDecor = new Set(Array.isArray(saveData?.unlockedHouseDecor) ? saveData.unlockedHouseDecor : []);
        this.unlockedHouseDecor = new Set(HOUSE_DECOR.filter(decor => "starter" in decor || savedDecor.has(decor.id)).map(decor => decor.id));
        // Old saves retain credit for collections recorded on existing buildings.
        if ((saveData?.totalPastureCollectCount || 0) > 0) this.unlockHouseDecorFor("pasture");
        for (const slot of LandSystem.getInstance().getBuildingSlots()) {
            if ((slot.buildingCollectCount || 0) > 0) this.unlockHouseDecorFor("pasture", slot.buildingId);
        }
        this.ensureDailyQuests();
        // Backfill existing collections silently; only replay explicitly pending cards.
        this.syncDiscoveredItems(false);
        const pending = saveData?.catalogPending;
        this.catalogPending = Array.isArray(pending) ? this.discoveredItems.filter(id =>
            pending.indexOf(id) >= 0 && Object.prototype.hasOwnProperty.call(ITEM_DB,id)) : [];
        this.evaluateAchievements();
        const pasture = LandSystem.getInstance();
        // Only repair a pending lesson from the former paid-first-hen version.
        const pendingHen = this.guideDone?.find(k => typeof k === 'string' && k.startsWith('pasture:egg:'));
        const coop = pendingHen && pasture.getBuildingSlot(Number(pendingHen.split(':')[2]));
        const starter = coop && coop.buildingId === 'chickenCoop' && coop.livestockSlots?.[0];
        if (starter && starter.hiredUntil === 0 && !starter.collectCount && coop) {
            starter.lastCollectTime = Date.now();
            starter.hiredUntil = starter.lastCollectTime + 86400000;
            pasture.finishLivestockProduction(coop.id,0);
            this.saveGame();
        }
        if (pasture.migratedContracts) {
            if (pasture.getBuildingSlots().some(b => b.buildingId === 'chickenCoop')) this.firstHenHired = true;
            this.saveGame();
        }
        this.eventManager.emit('gameDataLoaded');
    }

    resumeSession() {
        if (!this.hasLoaded) return;
        const previousDay = this.lastQuestDate;
        const crafts = this.totalCraftCount;
        this.ensureDailyQuests();
        LandSystem.getInstance().updateGrowth();
        CraftSystem.getInstance().updateCrafts();
        if (previousDay !== this.lastQuestDate || crafts !== this.totalCraftCount) this.saveGame();
    }

    /** 保存游戏 */
    saveGame() {
        this.syncDiscoveredItems();
        this.evaluateAchievements();
        const inventorySave = InventorySystem.getInstance().exportSave();
        const landSave = LandSystem.getInstance().exportSave();
        const craftSave = CraftSystem.getInstance().exportSave();
        const data: SaveData = {
            playerLevel: this.playerLevel,
            gold: this.gold,
            diamond: this.diamond,
            experience: this.experience,
            landBlocks: landSave.blocks,
            buildingSlots: landSave.buildingSlots,
            unlockedHouseDecor: [...this.unlockedHouseDecor],
            greenhouseBlocks: landSave.greenhouseBlocks,
            greenhouseUnlockDataVersion: GameManager.GREENHOUSE_UNLOCK_DATA_VERSION,
            pastureUnlockedSlots: landSave.pastureUnlockedSlots,
            plantCounts: landSave.plantCounts,
            inventory: inventorySave.slots,
            warehouseStock: InventorySystem.getInstance().getWarehouseStock(),
            activeCrafts: craftSave.activeCrafts,
            nextCraftId: craftSave.nextCraftId,
            maxCraftTables: craftSave.maxCraftTables,
            workshopTables: craftSave.workshopTables,
            workshopLevels: craftSave.workshopLevels,
            workshopSites: craftSave.workshopSites,
            ownedWorkshopIds: craftSave.ownedWorkshopIds,
            unlockedRecipes: this.unlockedRecipes,
            discoveredItems: this.discoveredItems,
            catalogPending: this.catalogPending,
            totalPlayTime: Math.floor(this.totalPlayTime),
            lastLoginDate: gameDateKey(),
            completedQuests: this.completedQuests,
            dailyQuestProgress: this.dailyQuestProgress,
            claimedDailyQuests: this.claimedDailyQuests,
            lastQuestDate: this.lastQuestDate,
            farmOrders: this.farmOrders.slice(),
            trackedOrderId: this.trackedOrderId,
            lastStarterOrderDate: this.lastStarterOrderDate,
            taskProgress: this.taskProgress,
            claimedTasks: this.claimedTasks,
            dailySignInDay: this.dailySignInDay,
            lastDailySignInDate: this.lastDailySignInDate,
            doubleHarvestCharges: this.doubleHarvestCharges,
            goldBoostCharges: this.goldBoostCharges,
            totalCraftCount: this.totalCraftCount,
            totalPastureCollectCount: this.totalPastureCollectCount,
            equippedTitleId: this.equippedTitleId,
            claimedTitleIds: this.claimedTitleIds,
            equippedMedalId: this.equippedMedalId,
            business: this.business,
            growth: { ...this.growth, premiums: InventorySystem.getInstance().exportPremiums() },
            collectedSeals: this.collectedSeals.slice(),
            firstHenHired: this.firstHenHired,
            guideDone: this.guideDone,
            utilityLessons: [...this.utilityLessons],
            guideTicketBalance: this.guideTicketBalance,
            guideShovel: this.guideShovel,
            starterGift: this.starterGift,
            titleRemainders: { ...this.titleRemainders },
            achievements: this.achievements,
            claimedAchievements: this.claimedAchievements,
            seasonalPlanting: this.seasonalPlanting,
            seasonRuleBreaks: this.seasonRuleBreaks,
            seasonalGreenhouseCardPurchaseKey: this.seasonalGreenhouseCardPurchaseKey,
            seasonCompliantTitleUnlocked: this.seasonCompliantTitleUnlocked,
            seasonalNativePlantCount: this.seasonalNativePlantCount,
            seasonalCrossSeasonPlantCount: this.seasonalCrossSeasonPlantCount,
            timestamp: Date.now(),
        };
        const saved = this.dataManager.saveGame(data);
        if (!saved && !this.saveFailureShown && !this.dataManager.recoveryNotice) {
            this.eventManager.emit('saveNotice', '存档未写入，请检查存储空间');
        }
        this.saveFailureShown = !saved;
    }

    // Creator browser preview only. Use ordinary events and the current profile's save queue.
    previewAdjust(action: 'up' | 'down' | 'gold' | 'diamond' | 'today' | 'week'): boolean {
        if (!PREVIEW || !this.hasLoaded) return false;
        switch (action) {
            case 'up':
                if (!Number.isSafeInteger(levelCost(this.playerLevel + 1))) return false;
                this.addExperience(this.nextLevelExp - this.experience);
                break;
            case 'down':
                if (this.playerLevel <= 1) return false;
                this.playerLevel--;
                this.experience = 0;
                this.nextLevelExp = levelCost(this.playerLevel);
                this.unlockedRecipes = getAllRecipes()
                    .filter(recipe => recipe.requiredLevel <= this.playerLevel)
                    .map(recipe => recipe.id);
                // Downgrading must not award level-up tasks or replay the animation.
                this.eventManager.emit('experienceChanged', { current: 0, next: this.nextLevelExp });
                break;
            case 'gold': this.addGold(1000); break;
            case 'diamond': this.addDiamond(100); break;
            case 'today':
                if (this.isDailySignInClaimable()) return false;
                this.dailySignInDay = Math.max(0, this.dailySignInDay - 1);
                this.lastDailySignInDate = this.dailySignInDay ? gameDateKey(-1) : '';
                this.eventManager.emit('dailySignInChanged', { reset: true });
                break;
            case 'week':
                this.dailySignInDay = 0;
                this.lastDailySignInDate = '';
                this.eventManager.emit('dailySignInChanged', { reset: true });
                break;
            default: return false;
        }
        this.requestSave();
        return true;
    }

    // ===== 经验/等级 =====
    addExperience(amount: number) {
        this.experience += amount;
        while (this.experience >= this.nextLevelExp) this.levelUp();
        this.eventManager.emit('experienceChanged', { current: this.experience, next: this.nextLevelExp });
    }

    private levelUp() {
        this.playerLevel++;
        this.experience -= this.nextLevelExp;
        this.nextLevelExp = levelCost(this.playerLevel);
        const newRecipes = getAllRecipes().filter(
            r => r.requiredLevel <= this.playerLevel && this.unlockedRecipes.indexOf(r.id) === -1
        );
        for (const r of newRecipes) {
            if (this.unlockedRecipes.indexOf(r.id) === -1) this.unlockedRecipes.push(r.id);
        }
        this.eventManager.emit('levelUp', { newLevel: this.playerLevel });
        Logger.info(TAG, `🎉 升级! Lv.${this.playerLevel}`);
    }

    // ===== 货币 =====
    addGold(amount: number, kind: Kind = "奖励", id = "", n = 0) {
        logBusiness(this.business,kind,amount,id,n);
        this.gold += amount;
        this.eventManager.emit('goldChanged', this.gold);
    }
    spendGold(amount: number, kind: Kind = "扩建", id = "", n = 0): boolean {
        if (this.gold >= amount) {
            logBusiness(this.business,kind,-amount,id,n);
            this.gold -= amount;
            this.eventManager.emit('goldChanged', this.gold);
            return true;
        }
        return false;
    }
    addDiamond(amount: number) { this.diamond += amount; this.eventManager.emit('diamondChanged', this.diamond); }
    spendDiamond(amount: number): boolean {
        if (this.diamond >= amount) { this.diamond -= amount; this.eventManager.emit('diamondChanged', this.diamond); return true; }
        return false;
    }

    private unlockedHouseDecor = new Set<string>();

    getUnlockedHouseDecor(): ReadonlySet<string> {
        return new Set(this.unlockedHouseDecor);
    }

    setHouseLayout(slotId: number, proposal: HouseLayout): boolean {
        const layout = normalizeHouseLayout(proposal, this.unlockedHouseDecor);
        if (!LandSystem.getInstance().setHouseLayout(slotId, layout)) return false;
        this.requestSave();
        return true;
    }

    private unlockHouseDecorFor(source: "crop" | "pasture", buildingId?: string) {
        for (const decor of HOUSE_DECOR) {
            if ((source === "crop" && "crop" in decor) ||
                (source === "pasture" && ("pasture" in decor || ("building" in decor && decor.building === buildingId)))) {
                this.unlockedHouseDecor.add(decor.id);
            }
        }
    }

    private bindProgressEvents() {
        const evt = this.eventManager;
        evt.on('cropPlanted', (data: any) => {
            if (this.guideShovel === -1 && this.guideDone && data?.cropType === 'wheat' &&
                data.greenhouseSlotId == null && this.guideDone.indexOf('sell') < 0 &&
                InventorySystem.getInstance().getItemCount('wheat') + LandSystem.getInstance().getAllBlocks()
                    .filter(b => b.cropType === 'wheat').length === 5) this.guideShovel = data.blockId;
            this.advanceGuide('plant');
        });
        evt.on('cropHarvested', () => this.advanceGuide('harvest'));
        evt.on('itemSold', () => this.advanceGuide('sell'));
        evt.on('craftCompleted', () => this.advanceGuide('craft'));
        evt.on('taskRewardClaimed', () => this.advanceGuide('claim'));
        evt.on('inventoryChanged', () => {
            if (this.guideTicketBalance) this.guideTicketBalance = Math.min(
                this.guideTicketBalance, InventorySystem.getInstance().getItemCount('cropSpeedTicket'));
            this.syncDiscoveredItems();
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('cropPlanted', (data: any) => {
            logBusiness(this.business,"种植",0,data.cropType,1);
            this.advanceTaskProgress('cropPlanted', data);
            this.recordSeasonalPlanting(data);
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('cropRemoved', (data: any) => {
            if (data?.blockId != null && data.blockId === this.guideShovel) {
                this.guideShovel = -2;
                this.eventManager.emit('guideChanged');
            }
            this.requestSave();
        });
        evt.on('cropHarvested', (data: any) => { this.unlockHouseDecorFor('crop'); this.advanceTaskProgress('cropHarvested', data); this.evaluateAchievements(); this.requestSave(); });
        evt.on('craftStarted', () => this.requestSave());
        evt.on('craftAccelerated', () => this.requestSave());
        evt.on('craftCompleted', (data: any) => {
            this.rollDrop("craft", data?.recipe?.craftTime || 0);
            if (!this.hasLoaded) this.pendingOfflineSave = true;
            this.totalCraftCount++;
            this.advanceTaskProgress('craftCompleted', data);
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('itemSold', (data: any) => { this.advanceTaskProgress('itemSold', data); this.requestSave(); });
        evt.on('landExpanded', (data: any) => { this.advanceTaskProgress('landExpanded', data); this.evaluateAchievements(); this.requestSave(); });
        evt.on('pastureExpanded', () => this.requestSave());
        evt.on('pastureChanged', () => this.requestSave());
        evt.on('pastureSlotChanged', (data) => {
            const id = LandSystem.getInstance().getBuildingSlot(data?.slotId)?.buildingId;
            if (id) this.recordBuildingGuide(id);
            this.requestSave();
        });
        evt.on('greenhouseChanged', () => this.requestSave());
        evt.on('livestockGroomed', () => this.requestSave());
        evt.on('beehiveBottled', () => this.requestSave());
        evt.on('buildingCollected', (data) => {
            if (data) this.settleBuilding(data);
            if (this.guideDone && data?.buildingId === 'chickenCoop' && data.itemId === 'egg' && data.count > 0) {
                const index = this.guideDone.indexOf('pasture:egg:' + data.slotId);
                if (index >= 0) {
                    this.guideDone.splice(index,1);
                    this.eventManager.emit('guideChanged');
                    this.eventManager.emit('pastureChapterComplete');
                }
            }
            this.unlockHouseDecorFor('pasture', data?.buildingId);
            if (data?.buildingId === 'beehive') this.advanceTaskProgress('buildingCollected', data);
            this.totalPastureCollectCount++;
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('goldChanged', () => { this.evaluateAchievements(); this.requestSave(); });
        evt.on('diamondChanged', () => { this.evaluateAchievements(); this.requestSave(); });
        evt.on('experienceChanged', () => this.requestSave());
        evt.on('levelUp', (data: any) => { this.advanceTaskProgress('levelUp', data); this.evaluateAchievements(); this.requestSave(); });
    }

    private requestSave() {
        if (!this.hasLoaded || this.saveQueued) return;
        this.saveQueued = true;
        this.scheduleOnce(() => {
            this.saveQueued = false;
            this.saveGame();
        }, 0.5);
    }

    private syncDiscoveredItems(notify = true) {
        const seen = new Set(this.discoveredItems);
        const previousCount = seen.size;
        for (const slot of InventorySystem.getInstance().getNonEmptySlots()) {
            if (slot.itemId) seen.add(slot.itemId);
        }
        for (const block of LandSystem.getInstance().getAllBlocks()) {
            if (block.cropType) seen.add(block.cropType);
        }
        for (const block of LandSystem.getInstance().getGreenhouseBlocks()) {
            if (block.cropType) seen.add(block.cropType);
        }
        for (const slot of LandSystem.getInstance().getBuildingSlots()) {
            if (slot.buildingId) seen.add(slot.buildingId);
        }
        const items = Array.from(seen);
        if (notify) {
            for (const id of items.slice(previousCount)) {
                if (Object.prototype.hasOwnProperty.call(ITEM_DB,id)) this.catalogPending.push(id);
            }
        }
        this.discoveredItems = items;
    }

    hasDiscoveredItem(itemId: string): boolean {
        return this.discoveredItems.indexOf(itemId) >= 0;
    }

    getCatalogProgress(): { unlocked: number; total: number } {
        let total = 0;
        for (const id in ITEM_DB) {
            if (Object.prototype.hasOwnProperty.call(ITEM_DB, id)) total++;
        }
        const unlocked = this.discoveredItems.filter(id => !!ITEM_DB[id]).length;
        return { unlocked, total };
    }

    private currentSeasonKey(): string {
        const info = getSeasonInfo();
        return `${info.cycle}:${info.season}`;
    }

    private recordSeasonalPlanting(data: any) {
        const cropType = data?.cropType as string | undefined;
        if (!cropType) return;
        const info = getSeasonInfo();
        const crop = ITEM_DB[cropType];
        const isNativeSeason = !!crop?.seasons?.length && crop.seasons.indexOf(info.season) >= 0;
        const key = this.currentSeasonKey();
        if (!isNativeSeason) {
            this.seasonalCrossSeasonPlantCount++;
            this.seasonRuleBreaks[key] = (this.seasonRuleBreaks[key] || 0) + 1;
            return;
        }
        this.seasonalNativePlantCount++;
        const planted = new Set(this.seasonalPlanting[key] || []);
        planted.add(cropType);
        this.seasonalPlanting[key] = Array.from(planted);
    }

    getSeasonalPlantingProgress(season: Season): { current: number; target: number } {
        const targets = Object.keys(ITEM_DB).filter(id => {
            const item = ITEM_DB[id];
            return item.category === ItemCategory.CROP && !item.isCrop && item.seasons?.indexOf(season) >= 0;
        });
        const info = getSeasonInfo();
        const planted = info.season === season
            ? new Set(this.seasonalPlanting[this.currentSeasonKey()] || [])
            : new Set<string>();
        return { current: targets.filter(id => planted.has(id)).length, target: targets.length };
    }

    hasKeptCurrentSeasonRules(): boolean {
        return (this.seasonRuleBreaks[this.currentSeasonKey()] || 0) === 0;
    }

    canBuySeasonalGreenhouseCard(): boolean {
        return this.seasonalGreenhouseCardPurchaseKey !== this.currentSeasonKey();
    }

    markSeasonalGreenhouseCardPurchased() {
        this.seasonalGreenhouseCardPurchaseKey = this.currentSeasonKey();
        this.requestSave();
    }

    private addAchievement(id: string) {
        if (this.achievements.indexOf(id) >= 0) return;
        this.achievements.push(id);
        this.eventManager.emit('achievementUnlocked', id);
    }

    private evaluateAchievements() {
        const land = LandSystem.getInstance();
        if (land.getTotalPlantCount() >= 1) this.addAchievement('first_plant');
        if (land.getTotalPlantCount() >= 50) this.addAchievement('plant_50');
        if (this.gold >= 100) this.addAchievement('gold_100');
        if (this.gold >= 10000) this.addAchievement('gold_10000');
        if (this.diamond >= 50) this.addAchievement('diamond_50');
        if (this.playerLevel >= 10) this.addAchievement('level_10');
        if (this.playerLevel >= 20) this.addAchievement('level_20');
        if (this.totalCraftCount >= 1) this.addAchievement('first_craft');
        if (this.totalCraftCount >= 50) this.addAchievement('craft_50');
        if (this.unlockedRecipes.length >= getAllRecipes().length) this.addAchievement('recipes_all');
        if (this.discoveredItems.length >= 20) this.addAchievement('catalog_20');
        if (this.discoveredItems.length >= this.getCatalogProgress().total) this.addAchievement('catalog_all');
        if (this.totalPastureCollectCount >= 1) this.addAchievement('pasture_first');
        if (this.sealCount === 3) this.addAchievement('rare_album');
        if (this.bestHarvestCount >= 1000) this.addAchievement('crop_master');
        if (this.totalPastureCollectCount >= 50) this.addAchievement('pasture_50');
        const currentSeason = getSeasonInfo().season;
        const seasonalAchievement = ACHIEVEMENTS.find(item => item.seasonal && item.season === currentSeason);
        if (seasonalAchievement) {
            const progress = this.getSeasonalPlantingProgress(currentSeason);
            if (progress.target > 0 && progress.current >= progress.target) {
                this.addAchievement(seasonalAchievement.id);
                if (!this.seasonCompliantTitleUnlocked && this.hasKeptCurrentSeasonRules()) {
                    this.seasonCompliantTitleUnlocked = true;
                    this.eventManager.emit('seasonTitleUnlocked');
                }
            }
        }
    }

    private ensureDailyQuests() {
        const today = gameDateKey();
        if (this.lastQuestDate !== today) {
            this.lastQuestDate = today;
            const dailyIds = new Set(
                TASK_DEFINITIONS.filter(task => task.category === 'daily').map(task => task.id),
            );
            for (const id of dailyIds) this.taskProgress[id] = 0;
            this.claimedTasks = this.claimedTasks.filter(id => !dailyIds.has(id));
        }
        for (const task of TASK_DEFINITIONS) {
            if (this.taskProgress[task.id] === undefined) this.taskProgress[task.id] = 0;
        }
        this.syncLegacyDailyTaskState();
    }

    claimAchievement(id: string): boolean {
        const definition = ACHIEVEMENTS.find(item => item.id === id);
        if (!definition || this.achievements.indexOf(id) < 0) return false;
        if (this.claimedAchievements.indexOf(id) >= 0) return false;
        if (definition.reward.type === 'item' && (!definition.reward.itemId ||
            !InventorySystem.getInstance().canAddItems([{ itemId: definition.reward.itemId, count: definition.reward.count }]))) return false;
        // Currency and inventory notifications can synchronously re-enter the claim handler.
        this.claimedAchievements.push(id);
        if (this.claimedAchievements.length === 1) this.equippedMedalId = id;
        if (definition.reward.type === 'gold') this.addGold(definition.reward.count);
        else if (definition.reward.type === 'diamond') this.addDiamond(definition.reward.count);
        else if (definition.reward.itemId) InventorySystem.getInstance().addItem(definition.reward.itemId, definition.reward.count);
        this.eventManager.emit('achievementClaimed', id);
        this.requestSave();
        return true;
    }

    isPlayerTitleUnlocked(title: PlayerTitleDefinition): boolean {
        if (title.requiredLevel !== undefined) return this.playerLevel >= title.requiredLevel;
        if (title.achievementId) return this.achievements.indexOf(title.achievementId) >= 0;
        if (title.seasonCompliant) return this.seasonCompliantTitleUnlocked;
        return false;
    }

    equipMedal(id: string): boolean {
        if (id && (this.claimedAchievements.indexOf(id) < 0 || !ACHIEVEMENTS.some(a => a.id === id))) return false;
        this.equippedMedalId = id;
        this.eventManager.emit('medalChanged', id);
        this.requestSave();
        return true;
    }

    claimPlayerTitle(id: string): boolean {
        const title = getPlayerTitle(id);
        if (!title || !this.isPlayerTitleUnlocked(title) || this.claimedTitleIds.indexOf(id) >= 0) return false;
        this.claimedTitleIds.push(id);
        this.eventManager.emit('titleClaimed', id);
        this.requestSave();
        return true;
    }

    equipPlayerTitle(id: string): boolean {
        const title = getPlayerTitle(id);
        if (!title || !this.isPlayerTitleUnlocked(title)) return false;
        if (this.claimedTitleIds.indexOf(id) < 0) this.claimedTitleIds.push(id);
        this.equippedTitleId = id;
        this.eventManager.emit('playerTitleChanged', id);
        this.requestSave();
        return true;
    }

    unequipPlayerTitle() {
        if (!this.equippedTitleId) return;
        this.equippedTitleId = '';
        this.eventManager.emit('playerTitleChanged', '');
        this.requestSave();
    }

    isDailySignInClaimable(): boolean {
        return this.lastDailySignInDate !== gameDateKey();
    }

    getDailySignInDisplayDay(): number {
        if (!this.isDailySignInClaimable()) return Math.max(1, this.dailySignInDay);
        if (this.isYesterday(this.lastDailySignInDate) && this.dailySignInDay < 7) {
            return this.dailySignInDay + 1;
        }
        // Keep a missed reward available for the make-up card, but move today's
        // claim target to the following day instead of highlighting the missed day.
        const missedDay = this.getMissedDailySignInDay();
        if (missedDay) return missedDay >= 7 ? 1 : missedDay + 1;
        return 1;
    }

    claimDailySignIn(): DailySignInReward | null {
        if (!this.isDailySignInClaimable()) return null;
        const day = this.getDailySignInDisplayDay();
        const reward = DAILY_SIGN_IN_REWARDS[day - 1];
        if (!reward) return null;

        const grantedReward = this.grantDailySignInReward(reward);

        this.dailySignInDay = day;
        this.lastDailySignInDate = gameDateKey();
        this.eventManager.emit('dailySignInChanged', { day, reward: grantedReward });
        this.requestSave();
        return grantedReward;
    }

    getMissedDailySignInDay(): number | null {
        if (!this.lastDailySignInDate || this.dailySignInDay <= 0 || this.dailySignInDay >= 7) return null;
        if (this.lastDailySignInDate === gameDateKey() || this.isYesterday(this.lastDailySignInDate)) return null;
        return this.dailySignInDay + 1;
    }

    claimMissedDailySignIn(): DailySignInReward | null {
        const day = this.getMissedDailySignInDay();
        const inventory = InventorySystem.getInstance();
        if (!day || !inventory.hasItems('makeUpSignInCard', 1)) return null;
        const reward = DAILY_SIGN_IN_REWARDS[day - 1];
        if (!reward) return null;

        inventory.removeItem('makeUpSignInCard', 1);
        const grantedReward = this.grantDailySignInReward(reward);
        this.dailySignInDay = day;
        this.lastDailySignInDate = gameDateKey(-1);
        this.eventManager.emit('dailySignInChanged', { day, reward: grantedReward, makeUp: true });
        this.requestSave();
        return grantedReward;
    }

    private grantDailySignInReward(reward: DailySignInReward): DailySignInReward {
        if (reward.type === 'randomTool') {
            const harvest = Math.random() < 0.5;
            const itemId = harvest ? 'doubleHarvestCard' : 'speedTicket';
            const count = harvest ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 3);
            const label = harvest ? '双倍收获卡' : '合成加速券';
            InventorySystem.getInstance().addItem(itemId, count);
            return { day: reward.day, type: 'item', itemId, count, label };
        }
        if (reward.type === 'gold') this.addGold(reward.count);
        else if (reward.type === 'diamond') this.addDiamond(reward.count);
        else if (reward.itemId) InventorySystem.getInstance().addItem(reward.itemId, reward.count);
        return reward;
    }

    private isYesterday(dateKey: string): boolean {
        return dateKey === gameDateKey(-1);
    }

    useTool(itemId: string): string | null {
        const inventory = InventorySystem.getInstance();
        if (!inventory.hasItems(itemId, 1)) return null;

        if (itemId === 'speedTicket') {
            return CraftSystem.getInstance().getActiveCraftCount() > 0
                ? '请在风车磨坊的制作队列中使用合成加速券'
                : '开始合成后，可在制作队列中使用合成加速券';
        }
        if (itemId === 'pastureSpeedTicket') {
            return '请在牛棚、鸡舍、蜂窝或水井的生产加速面板使用牧场加速券';
        }
        if (itemId === 'cropSpeedTicket') {
            return '请点击农场或温室中生长中的作物使用农作物加速券';
        }
        if (itemId === 'doubleHarvestCard') {
            inventory.removeItem(itemId, 1);
            this.doubleHarvestCharges++;
            this.requestSave();
            return '下一次收获数量翻倍';
        }
        if (itemId === 'goldBoostCard') {
            inventory.removeItem(itemId, 1);
            this.goldBoostCharges++;
            this.requestSave();
            return '下一次出售金币翻倍';
        }
        if (itemId === 'universalSeed') {
            const seeds = getPlantableCrops().filter(item => item.unlockLevel <= this.playerLevel);
            if (seeds.length === 0) return '当前没有可获得的种子';
            const seed = seeds[Math.floor(Math.random() * seeds.length)];
            inventory.runBatch(() => {
                inventory.removeItem(itemId, 1);
                inventory.addItem(seed.id, 1);
            });
            return `获得 ${seed.name} x1`;
        }
        return null;
    }

    private consumeSpecial(id: string, index?: number) {
        const inv = InventorySystem.getInstance();
        if (index === undefined) return inv.removeItem(id, 1);
        return inv.slots[index]?.itemId === id && inv.removeFromSlot(index, 1);
    }

    openMysteryBox(slotIndex?: number): string | null {
        const inventory = InventorySystem.getInstance();
        if (!this.consumeSpecial('mysteryBox', slotIndex)) return null;
        const roll = Math.random();
        // High-grade materials remain deliberately scarce. The task system is
        // their reliable long-term source; mystery boxes are only a rare bonus.
        if (roll < 0.01) {
            inventory.addItem('jade', 1);
            return '神秘礼盒开出翡翠 x1';
        }
        if (roll < 0.05) {
            inventory.addItem('luckyStar', 1);
            return '神秘礼盒开出幸运星 x1';
        }
        if (roll < 0.45) {
            const gold = 400 + Math.floor(Math.random() * 5) * 100;
            this.addGold(gold);
            return `礼盒开出金币 x${gold}`;
        }
        if (roll < 0.7) {
            const diamonds = 8 + Math.floor(Math.random() * 5);
            this.addDiamond(diamonds);
            return `礼盒开出钻石 x${diamonds}`;
        }
        const seeds = getPlantableCrops().filter(item => item.unlockLevel <= this.playerLevel);
        const seed = seeds[Math.floor(Math.random() * seeds.length)];
        if (!seed) {
            this.addGold(500);
            return '礼盒开出金币 x500';
        }
        inventory.addItem(seed.id, 5);
        return `礼盒开出${seed.name} x5`;
    }

    useLuckyStar(slotIndex?: number): string | null {
        if (!this.consumeSpecial('luckyStar', slotIndex)) return null;
        if (Math.random() < 0.65) {
            const gold = 600 + Math.floor(Math.random() * 5) * 100;
            this.addGold(gold);
            return `幸运祈愿获得金币 x${gold}`;
        }
        const diamonds = 8 + Math.floor(Math.random() * 5);
        this.addDiamond(diamonds);
        return `幸运祈愿获得钻石 x${diamonds}`;
    }

    exchangeJade(slotIndex?: number): string | null {
        if (!this.consumeSpecial('jade', slotIndex)) return null;
        this.addDiamond(20);
        return '翡翠兑换获得钻石 x20';
    }

    private titleAmount(key: string, base: number, rate: number, commit: boolean) {
        if (!rate || base <= 0) return base;
        const saved = this.titleRemainders[key];
        const credit = Number.isInteger(saved) && saved > 0 && saved < 100 ? saved : 0;
        const points = credit + base * Math.round(rate * 100);
        if (commit) {
            this.titleRemainders[key] = points % 100;
            this.requestSave();
        }
        return base + Math.floor(points / 100);
    }

    private applyTitleYield(itemId: string, count: number, source: 'crop' | 'pasture') {
        const title = getPlayerTitle(this.equippedTitleId);
        const rate = source === 'crop' ? title?.yieldBonus : title?.pastureBonus;
        return this.titleAmount(source + ':' + itemId, count, rate || 0, true);
    }

    harvestAmount(cropId: string, source: 'farm' | 'greenhouse'): number {
        const doubled = source === 'farm' && this.doubleHarvestCharges > 0;
        if (doubled) {
            this.doubleHarvestCharges--;
            this.requestSave();
        }
        const base = (ITEM_DB[cropId]?.harvestCount ?? 1) * (doubled ? 2 : 1);
        return this.applyTitleYield(cropId, base, 'crop');
    }

    private orderPool() {
        return Array.from(DELIVERY_OFFERS.keys()).filter(key =>
            DELIVERY_OFFERS.get(key)!.level <= this.playerLevel &&
            (this.playerLevel < 8 || !STARTER_PRODUCE.has(key)));
    }

    canChangeFarmOrder(id: number) {
        const pool = this.orderPool();
        return this.farmOrders.some(order => order.id === id) && pool.length > 4 &&
            pool.some(key => !this.farmOrders.some(order => order.itemId === key));
    }

    private nextFarmOrder(index: number, paid = false, delivered = false): FarmOrder {
        const inv = InventorySystem.getInstance();
        const pool = this.orderPool();
        const previous = this.farmOrders[index];
        const start = previous ? pool.indexOf(previous.itemId) + 1 : 0;
        const rotated = pool.slice(start).concat(pool.slice(0, start));
        const available = rotated.filter(key => !this.farmOrders.some(o => o?.itemId === key));
        // Rotate all four starter products instead of bouncing between the same two.
        const rotateStarter = !paid && previous && pool.length === 4 && pool.indexOf(previous.itemId) >= 0;
        const alternatives = rotated.filter(key => key !== previous?.itemId);
        const choices = available.length ? available : (alternatives.length ? alternatives : rotated);
        // Each slot remembers only successful deliveries. Prefer stock among
        // unseen products, then reuse the least recently delivered candidate.
        const history = Array.isArray(previous?.recent) ? previous.recent.slice(-8) : [];
        const recent = delivered && previous ? history.concat(previous.itemId).slice(-8) : history;
        // Keep the tutorial flour ticket intact. Only constrain replacements,
        // never rewrite other tickets or charge for an unavailable building.
        const needsCrop = previous && this.playerLevel < ITEM_DB.chickenCoop.unlockLevel &&
            !this.farmOrders.some((o, slot) => slot !== index && STARTER_PRODUCE.has(o?.itemId));
        let candidates = needsCrop ? choices.filter(key => STARTER_PRODUCE.has(key)) : choices;
        if (!candidates.length) candidates = choices;
        if (delivered && !rotateStarter && candidates.length > 1) {
            const oldest = Math.min(...candidates.map(key => recent.lastIndexOf(key)));
            candidates = candidates.filter(key => recent.lastIndexOf(key) === oldest);
        }
        const itemId = rotateStarter && !needsCrop ? rotated[0] :
            ((!paid && candidates.find(key => inv.getItemCount(key) > 0)) || candidates[0]);
        let count = Math.max(1, Math.min(3, inv.getItemCount(itemId)));
        if (previous?.itemId === itemId && previous.count === count) count = count % 3 + 1;
        const id = 1 + this.farmOrders.reduce((max, o) => Number.isSafeInteger(o?.id) ? Math.max(max, o.id) : max, 0);
        return recent.length ? { id, itemId, count, recent } : { id, itemId, count };
    }

    getFarmOrders() {
        let changed = false;
        const seen = new Set<number>();
        for (let i = 0; i < 4; i++) {
            const o = this.farmOrders[i];
            if (!o || !Number.isSafeInteger(o.id) || o.id < 1 || seen.has(o.id) ||
                !Number.isInteger(o.count) || o.count < 1 || o.count > 3 ||
                (DELIVERY_OFFERS.get(o.itemId)?.level ?? Infinity) > this.playerLevel) {
                this.farmOrders[i] = this.nextFarmOrder(i);
                changed = true;
            }
            seen.add(this.farmOrders[i].id);
        }
        if (changed) this.requestSave();
        return this.farmOrders.map(o => ({ id: o.id, itemId: o.itemId, count: o.count, gold: DELIVERY_OFFERS.get(o.itemId)!.price * o.count }));
    }

    changeFarmOrder(id: number, currency: keyof typeof ORDER_CHANGE_COST) {
        const index = this.farmOrders.findIndex(o => o.id === id);
        if (index < 0 || (currency !== "gold" && currency !== "diamond")) return false;
        if (!this.canChangeFarmOrder(id)) return false;
        const next = this.nextFarmOrder(index, true);
        const cost = ORDER_CHANGE_COST[currency];
        if (this[currency] < cost) return false;
        // Publish both changes before currency listeners can save or re-enter.
        if (this.trackedOrderId === id) this.trackedOrderId = 0;
        this.farmOrders[index] = next;
        if (currency === "gold") this.spendGold(cost,"换单");
        else this.spendDiamond(cost);
        this.requestSave();
        return true;
    }

    completeFarmOrder(id: number): number {
        const index = this.farmOrders.findIndex(o => o.id === id);
        if (index < 0) return 0;
        const order = this.farmOrders[index];
        const inv = InventorySystem.getInstance();
        return inv.runBatch(() => {
            if (!inv.removeItem(order.itemId, order.count)) return 0;
            const gold = DELIVERY_OFFERS.get(order.itemId)!.price * order.count;
            if (this.trackedOrderId === id) this.trackedOrderId = 0;
            this.farmOrders[index] = this.nextFarmOrder(index, false, true);
            const bonus = this.starterOrderExp;
            if (bonus) {
                this.lastStarterOrderDate = gameDateKey();
                this.addExperience(bonus);
            }
            this.addGold(gold,"订单",order.itemId,order.count);
            this.advanceGuide('deliver');
            this.requestSave();
            return gold;
        });
    }

    // Calendar day at UTC+8. Only direct produce sales participate.
    marketDay(now = Date.now()) {
        return Math.floor((now + 8 * 3600000) / 86400000);
    }

    marketOffers(day = this.marketDay()) {
        const staples = ['wheat', 'corn', 'tomato'];
        const livestock = ['egg', 'milk', 'honey', 'water'];
        const seasonal = getPlantableCrops()
            .filter(seed => seed.cropId && staples.indexOf(seed.cropId) < 0 &&
                isSeasonAllowed(seed.seasons, day * 86400000))
            .map(seed => seed.cropId!);
        const offers: Record<string, number> = {
            [staples[day % staples.length]]: 10,
            [livestock[day % livestock.length]]: 15,
        };
        if (seasonal.length) offers[seasonal[day % seasonal.length]] = 20;
        return offers;
    }

    saleQuote(id: string, count: number, day = this.marketDay()) {
        const base = ITEM_DB[id]?.sellPrice || 0;
        const premium = InventorySystem.getInstance().premiumShare(id, count);
        return this.saleAmount(base * count + premium, false, id, day);
    }

    sellQuotedSlot(index: number, id: string, count: number, day: number, expected: number) {
        const inv = InventorySystem.getInstance();
        if (inv.slots[index]?.itemId !== id || !Number.isSafeInteger(count) || count <= 0 ||
            day !== this.marketDay() || expected !== this.saleQuote(id, count, day)) return 0;
        return inv.runBatch(() => {
            let paid = 0;
            inv.sellSlotItem(index, count, amount => { paid = this.applySaleGold(amount, id, day, count); });
            return paid;
        });
    }

    private collectedSeals: string[] = [];

    sealInfo(id: string) {
        const types = new Map([['luckyStar', '星愿印记'], ['mysteryBox', '奇遇印记'], ['jade', '翠光印记']]);
        const name = types.get(id);
        return name ? { name, owned: this.collectedSeals.indexOf(id) >= 0 } : null;
    }

    get sealCount() { return this.collectedSeals.length; }

    exchangeSeal(id: string) {
        const seal = this.sealInfo(id);
        if (!seal || seal.owned) return false;
        const inv = InventorySystem.getInstance();
        return inv.runBatch(() => {
            if (!inv.removeItem(id, 1)) return false;
            this.collectedSeals.push(id);
            if (this.sealCount === 3) this.addAchievement('rare_album');
            this.requestSave();
            return true;
        });
    }

    get bestHarvestCount() {
        return Object.keys(this.growth.crops).reduce((best, key) =>
            Math.max(best, this.growth.crops[key].count), 0);
    }

    saleAmount(baseGold: number, commit = false, itemId = '', day = this.marketDay()): number {
        const percent = itemId ? this.marketOffers(day)[itemId] || 0 : 0;
        const priced = this.titleAmount('market:' + itemId, Math.max(0, baseGold), percent / 100, commit);
        const base = priced * (this.goldBoostCharges > 0 ? 2 : 1);
        const rate = getPlayerTitle(this.equippedTitleId)?.goldBonus || 0;
        return this.titleAmount('sale', base, rate, commit);
    }

    applySaleGold(baseGold: number, itemId = '', day = this.marketDay(), count = 0): number {
        const awarded = this.saleAmount(baseGold, true, itemId, day);
        if (this.goldBoostCharges > 0 && baseGold > 0) this.goldBoostCharges--;
        this.addGold(awarded,"出售",itemId,count);
        this.requestSave();
        return awarded;
    }

    private syncLegacyDailyTaskState() {
        const dailyIds = TASK_DEFINITIONS
            .filter(task => task.category === 'daily')
            .map(task => task.id);
        this.dailyQuestProgress = {};
        for (const id of dailyIds) this.dailyQuestProgress[id] = this.taskProgress[id] || 0;
        this.claimedDailyQuests = this.claimedTasks.filter(id => dailyIds.indexOf(id) >= 0);
    }

    private taskEventItemId(event: TaskEvent, data: any): string | undefined {
        if (event === 'cropPlanted' || event === 'cropHarvested') return data?.cropType;
        if (event === 'craftCompleted') return data?.recipe?.product?.itemId;
        if (event === 'itemSold' || event === 'buildingCollected') return data?.itemId;
        return undefined;
    }

    private advanceTaskProgress(event: TaskEvent, data?: any) {
        this.ensureDailyQuests();
        const eventItemId = this.taskEventItemId(event, data);
        let changed = false;
        let dailyChanged = false;
        for (const task of TASK_DEFINITIONS) {
            if ((task.trigger.event !== event && task.trigger.alternateEvent !== event) || this.claimedTasks.indexOf(task.id) >= 0) continue;
            if (task.trigger.itemId && task.trigger.itemId !== eventItemId) continue;
            const amount = task.trigger.useEventCount ? Math.max(1, Number(data?.count) || 1) : 1;
            const current = this.taskProgress[task.id] || 0;
            const next = Math.min(task.target, current + amount);
            if (next === current) continue;
            this.taskProgress[task.id] = next;
            changed = true;
            if (task.category === 'daily') dailyChanged = true;
        }
        if (!changed) return;
        this.syncLegacyDailyTaskState();
        this.eventManager.emit('taskChanged');
        if (dailyChanged) this.eventManager.emit('dailyQuestChanged');
    }

    getTasks(category?: TaskCategory) {
        this.ensureDailyQuests();
        return TASK_DEFINITIONS
            .filter(task => !category || task.category === category)
            .map(task => ({
                ...task,
                progress: Math.min(this.taskProgress[task.id] || 0, task.target),
                claimed: this.claimedTasks.indexOf(task.id) >= 0,
            }));
    }

    getDailyQuests() {
        return this.getTasks('daily');
    }

    claimTask(id: string): boolean {
        this.ensureDailyQuests();
        const task = getTaskDefinition(id);
        if (!task || this.claimedTasks.indexOf(id) >= 0) return false;
        if ((this.taskProgress[id] || 0) < task.target) return false;
        const itemRewards = task.rewards
            .filter(reward => reward.type === 'item' && reward.itemId)
            .map(reward => ({ itemId: reward.itemId!, count: reward.count }));
        const inventory = InventorySystem.getInstance();
        if (!inventory.canAddItems(itemRewards)) return false;

        this.claimedTasks.push(id);
        this.completedQuests.push(
            task.category === 'daily' ? `${this.lastQuestDate}:${id}` : id,
        );
        this.syncLegacyDailyTaskState();
        for (const reward of task.rewards) {
            if (reward.type === 'gold') this.addGold(reward.count);
            else if (reward.type === 'diamond') this.addDiamond(reward.count);
            else if (reward.itemId) inventory.addItem(reward.itemId, reward.count);
        }
        this.eventManager.emit('taskChanged', id);
        this.eventManager.emit('taskRewardClaimed', { id });
        if (task.category === 'daily') this.eventManager.emit('dailyQuestChanged', id);
        this.requestSave();
        return true;
    }

    claimDailyQuest(id: string): boolean {
        return this.claimTask(id);
    }
}
