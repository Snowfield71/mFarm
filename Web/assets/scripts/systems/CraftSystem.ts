import { _decorator, Component } from 'cc';
import { GameValues } from '../config/GameConfig';
import { getRecipe, workshopFor, WORKSHOPS } from '../config/RecipeConfig';
import { InventorySystem } from './InventorySystem';
import { GameManager } from '../core/GameManager';
import { EventManager } from '../core/EventManager';
import { Logger } from '../utils/Logger';

const { ccclass } = _decorator;
const TAG = 'CraftSystem';

export interface CraftProcess {
    craftId: number;
    recipeId: string;
    startTime: number;
    craftDuration: number;
    progress: number;
    isComplete: boolean;
    manual?: boolean;
    bonus?: boolean;
}

export type CraftStartError = 'none' | 'recipe' | 'level' | 'materials' | 'gold' | 'capacity' | 'ownership';

@ccclass('CraftSystem')
export class CraftSystem extends Component {
    // Finished goods still occupy storage until claimed.
    static readonly QUEUE_LIMIT = 3;
    private static instance: CraftSystem;
    private activeCrafts: Map<number, CraftProcess> = new Map();
    private nextId = 0;
    private updateTimer = 0;
    private maxCraftTables = 1;
    private capacities: number[] = [];
    private ownedWorkshopIds = new Set<number>([0]);

    // Index remains the recipe/queue identity. Slot is only a map coordinate.
    // end = -1 means an unused blueprint, 0 means an existing completed room.
    private sites = new Map<number,{index:number;slot:number;end:number}>();
    workshopSite(index:number) { return this.sites.get(index); }
    workshopReady(index:number) {
        const site=this.sites.get(index);
        return this.ownsWorkshop(index) && (!site || (site.end>=0 && site.end<=Date.now()));
    }
    placeWorkshop(index:number,slot:number) {
        const site=this.sites.get(index);
        if (!site || site.end!==-1 || !Number.isInteger(slot) || slot<1 || slot>=12 ||
            Array.from(this.sites.values()).some(other=>other.slot===slot)) return false;
        site.slot=slot;
        site.end=Date.now()+30000;
        GameManager.getInstance().saveGame();
        return true;
    }

    private workshopLevels: number[] = [];
    private upgrading = false;

    workshopLevel(index: number) {
        return this.workshopReady(index) ? this.workshopLevels[index] || 1 : 0;
    }

    queueLimit(index: number) {
        return CraftSystem.QUEUE_LIMIT + (this.workshopLevel(index) >= 3 ? 1 : 0);
    }

    durationFor(index: number, seconds: number) {
        const level = this.workshopLevel(index);
        return Math.round(seconds * (level >= 4 ? 88 : level >= 2 ? 95 : 100)) / 100;
    }

    upgradeQuote(index: number) {
        const shop = WORKSHOPS[index], level = this.workshopLevel(index);
        if (!shop || !level || level >= 5) return undefined;
        const product = shop.recipes[0].product;
        return {
            level, required: shop.level + [1, 3, 6, 10][level - 1],
            gold: Math.max(80, shop.price) * Math.pow(2, level - 1),
            itemId: product.itemId, count: level,
            benefit: ['制作耗时减少 5%', '队列容量增加至 4 个', '制作耗时累计减少 12%', '每批有 10% 概率多产 1 件'][level - 1],
        };
    }

    upgradeWorkshop(index: number, expectedLevel: number): boolean {
        const quote = this.upgradeQuote(index);
        const gm = GameManager.getInstance(), inv = InventorySystem.getInstance();
        if (this.upgrading || !quote || quote.level !== expectedLevel || gm.playerLevel < quote.required ||
            gm.gold < quote.gold || !inv.hasItems(quote.itemId, quote.count)) return false;
        this.upgrading = true;
        try {
            return inv.runBatch(() => {
                if (!inv.removeItem(quote.itemId, quote.count)) return false;
                this.workshopLevels[index] = expectedLevel + 1;
                if (!gm.spendGold(quote.gold,"升级",WORKSHOPS[index].name)) {
                    this.workshopLevels[index] = expectedLevel;
                    inv.addItem(quote.itemId, quote.count);
                    return false;
                }
                gm.saveGame();
                return true;
            });
        } finally { this.upgrading = false; }
    }

    ownsWorkshop(index: number): boolean {
        return this.ownedWorkshopIds.has(index);
    }

    buyWorkshop(index: number): boolean {
        const shop = WORKSHOPS[index];
        const gm = GameManager.getInstance();
        if (!shop || this.ownsWorkshop(index) || gm.playerLevel < shop.level || gm.gold < shop.price) return false;
        // spendGold emits synchronously. Observers must see the new ownership too.
        this.ownedWorkshopIds.add(index);
        this.sites.set(index,{index,slot:-1,end:-1});
        if (!gm.spendGold(shop.price,"采购",shop.name)) {
            this.ownedWorkshopIds.delete(index);
            this.sites.delete(index);
            return false;
        }
        gm.saveGame();
        return true;
    }
    private lastStartError: CraftStartError = 'none';

    static getInstance(): CraftSystem { return CraftSystem.instance; }

    onLoad() {
        CraftSystem.instance = this;
    }

    loadFromSave(processes: CraftProcess[] = [], nextCraftId: number = 0, maxCraftTables: number = 1, capacities: number[] = [], ownedIds?: number[], levels: number[] = [], sites: {index:number;slot:number;end:number}[] = []) {
        // Only pre-purchase saves lack this field. Never infer ownership again after migration.
        const level = GameManager.getInstance().playerLevel;
        this.ownedWorkshopIds = new Set(WORKSHOPS.filter(shop =>
            shop.index === 0 || (ownedIds === undefined ? level >= shop.level : ownedIds.indexOf(shop.index) >= 0)
        ).map(shop => shop.index));
        this.sites.clear();
        const taken=new Set<number>([0]);
        this.sites.set(0,{index:0,slot:0,end:0});
        for (const index of this.ownedWorkshopIds) {
            if (!index) continue;
            const saved=Array.isArray(sites) && sites.find(s=>s?.index===index);
            if (saved && saved.end===-1) {
                this.sites.set(index,{index,slot:-1,end:-1});
                continue;
            }
            let slot=saved ? saved.slot : index;
            if (!Number.isInteger(slot) || slot<1 || slot>=12 || taken.has(slot)) {
                slot=1;
                while(taken.has(slot)) slot++;
            }
            taken.add(slot);
            const end=saved && Number.isSafeInteger(saved.end) && saved.end>0 ? saved.end : 0;
            this.sites.set(index,{index,slot,end});
        }
        this.workshopLevels = WORKSHOPS.map(({index}) => {
            const n = levels?.[index];
            return this.ownsWorkshop(index) && Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1;
        });
        this.activeCrafts.clear();
        let maxId = -1;
        for (const process of processes) {
            const recipe = process && getRecipe(process.recipeId);
            if (!recipe || process.isComplete) continue;
            const craftId = Number(process.craftId);
            if (!Number.isSafeInteger(craftId) || craftId < 0 || this.activeCrafts.has(craftId)) continue;
            maxId = Math.max(maxId, craftId);
            this.activeCrafts.set(craftId, {
                craftId,
                recipeId: process.recipeId,
                startTime: process.startTime || Date.now(),
                craftDuration: Number.isFinite(process.craftDuration) && process.craftDuration > 0 ? process.craftDuration : recipe.craftTime,
                progress: process.progress || 0,
                isComplete: false,
                bonus: process.bonus === true && process.manual === true && this.workshopLevel(workshopFor(recipe.id)?.index ?? -1) === 5,
                manual: process.manual === true && !!workshopFor(recipe.id),
            });
        }
        this.nextId = Math.max(Number.isSafeInteger(nextCraftId) ? nextCraftId : 0, maxId + 1);
        this.maxCraftTables = Math.max(1, Math.min(GameValues.MAX_CRAFT_TABLES, maxCraftTables || 1));
        this.capacities = WORKSHOPS.map((_, i) => {
            const n = capacities?.[i];
            return Number.isInteger(n) && n >= 1 && n <= GameValues.MAX_CRAFT_TABLES ? n : this.maxCraftTables;
        });
        this.updateCrafts();
        EventManager.getInstance().emit('craftRestored');
    }

    exportSave(): { activeCrafts: CraftProcess[]; nextCraftId: number; maxCraftTables: number; workshopTables: number[]; ownedWorkshopIds: number[]; workshopLevels: number[]; workshopSites: {index:number;slot:number;end:number}[] } {
        return {
            nextCraftId: this.nextId,
            maxCraftTables: this.maxCraftTables,
            workshopTables: this.capacities.slice(),
            workshopSites: Array.from(this.sites.values(),site=>({...site})),
            workshopLevels: WORKSHOPS.map(shop => this.workshopLevel(shop.index)),
            ownedWorkshopIds: Array.from(this.ownedWorkshopIds),
            activeCrafts: Array.from(this.activeCrafts.values())
                .filter(process => !process.isComplete)
                .map(process => ({ ...process })),
        };
    }

    update(dt: number) {
        this.updateTimer += dt;
        if (this.updateTimer < 0.2) return;
        this.updateTimer = 0;
        this.updateCrafts();
    }

    updateCrafts() {
        for (const [id, process] of this.activeCrafts.entries()) {
            if (process.isComplete) continue;
            const elapsed = Math.max(0, Date.now() - process.startTime) / 1000;
            process.progress = Math.min(100, (elapsed / process.craftDuration) * 100);
            if (process.progress >= 100 && !process.manual) this.completeCraft(id);
        }
    }

    jobs(index: number): CraftProcess[] {
        return this.getAllActiveCrafts().filter(job => workshopFor(job.recipeId)?.index === index);
    }

    collectReady(index: number, craftId?: number) {
        const ready = this.jobs(index).filter(job => job.manual && job.progress >= 100 &&
            (craftId === undefined || job.craftId === craftId));
        const totals = new Map<string, number>();
        for (const job of ready) {
            const product = getRecipe(job.recipeId)?.product;
            if (!product) return null;
            totals.set(product.itemId, (totals.get(product.itemId) || 0) + product.count + Number(!!job.bonus));
        }
        const products = Array.from(totals, ([itemId, count]) => ({ itemId, count }));
        if (!products.length || !InventorySystem.getInstance().canAddItems(products)) return null;
        // Reserve the entire batch before inventory changes can trigger another UI refresh.
        for (const job of ready) this.activeCrafts.delete(job.craftId);
        for (const job of ready) this.grantProduct(job.craftId, getRecipe(job.recipeId)!, true, job.bonus);
        return products;
    }

    collect(craftId: number): boolean {
        const job = this.activeCrafts.get(craftId);
        if (!job?.manual || job.isComplete || job.progress < 100) return false;
        const shop = workshopFor(job.recipeId);
        return !!shop && !!this.collectReady(shop.index, craftId);
    }

    startCraft(recipeId: string, manual = false): number {
        this.lastStartError = 'none';
        const recipe = getRecipe(recipeId);
        const shop = workshopFor(recipeId);
        if (!recipe || !shop) {
            this.lastStartError = 'recipe';
            return -1;
        }

        const inv = InventorySystem.getInstance();
        const gm = GameManager.getInstance();

        if (gm.playerLevel < recipe.requiredLevel) {
            this.lastStartError = 'level';
            return -1;
        }

        if (!this.workshopReady(shop.index)) {
            this.lastStartError = 'ownership';
            return -1;
        }
        const pending = this.jobs(shop.index);
        if (pending.length >= this.queueLimit(shop.index)) {
            this.lastStartError = 'capacity';
            return -1;
        }

        for (const material of recipe.materials) {
            if (!inv.hasItems(material.itemId, material.count)) {
                Logger.warn(TAG, `Not enough material: ${material.itemId}`);
                this.lastStartError = 'materials';
                return -1;
            }
        }

        if (gm.gold < recipe.cost) {
            this.lastStartError = 'gold';
            return -1;
        }

        if (recipe.cost > 0 && !gm.spendGold(recipe.cost,"加工",recipe.product.itemId,recipe.product.count)) {
            this.lastStartError = 'gold';
            return -1;
        }
        for (const material of recipe.materials) {
            inv.removeItem(material.itemId, material.count);
        }

        // Persist absolute start times so multiple jobs can finish while offline.
        const startTime = pending.reduce((time, job) =>
            Math.max(time, job.startTime + job.craftDuration * 1000), Date.now());
        const craftId = this.nextId++;
        this.activeCrafts.set(craftId, {
            craftId,
            recipeId,
            manual,
            startTime,
            craftDuration: this.durationFor(shop.index, recipe.craftTime),
            // Roll once at enqueue, never when inspecting or collecting a saved batch.
            bonus: manual && this.workshopLevel(shop.index) === 5 && Math.random() < .1,
            progress: 0,
            isComplete: false,
        });

        EventManager.getInstance().emit('craftStarted', { craftId, recipe });
        Logger.info(TAG, `Craft started: ${recipe.name}`);
        return craftId;
    }

    private completeCraft(craftId: number) {
        const process = this.activeCrafts.get(craftId);
        if (!process || process.isComplete) return;

        const recipe = getRecipe(process.recipeId);
        if (!recipe) return;

        process.isComplete = true;
        this.activeCrafts.delete(craftId);
        this.grantProduct(craftId, recipe, false);
    }

    private grantProduct(craftId: number, recipe: NonNullable<ReturnType<typeof getRecipe>>, batch: boolean, bonus = false) {
        InventorySystem.getInstance().addItem(recipe.product.itemId, recipe.product.count + Number(bonus));
        GameManager.getInstance().addExperience(recipe.exp);

        EventManager.getInstance().emit('craftCompleted', { craftId, recipe, batch });
        Logger.info(TAG, `Craft completed: ${recipe.name}`);
    }

    speedUpCraft(craftId: number): boolean {
        const job = this.activeCrafts.get(craftId);
        return !!job && this.accelerateCraft(craftId, job.craftDuration);
    }

    getActiveCraftCount(): number {
        let count = 0;
        for (const process of this.activeCrafts.values()) {
            if (!process.isComplete) count++;
        }
        return count;
    }

    getAllActiveCrafts(): CraftProcess[] {
        return Array.from(this.activeCrafts.values()).filter(process => !process.isComplete);
    }

    accelerateCraft(craftId: number, seconds: number): boolean {
        const process = this.activeCrafts.get(craftId);
        const now = Date.now();
        if (!process || process.isComplete || process.progress >= 100 || process.startTime > now ||
            !Number.isFinite(seconds) || seconds <= 0) return false;
        const end = process.startTime + process.craftDuration * 1000;
        const saved = Math.min(seconds * 1000, end - now);
        if (saved <= 0) return false;
        process.startTime -= saved;
        const shop = workshopFor(process.recipeId);
        if (shop) {
            // Old multi-table saves may have overlapping jobs. Keep their times
            // and put only the waiting orders immediately after the last one.
            const jobs = this.jobs(shop.index);
            let cursor = jobs.reduce((t, job) => job.startTime > now ? t :
                Math.max(t, job.startTime + job.craftDuration * 1000), now);
            for (const job of jobs) {
                if (job.startTime <= now) continue;
                job.startTime = cursor;
                cursor += job.craftDuration * 1000;
            }
        }
        this.updateCrafts();
        EventManager.getInstance().emit('craftAccelerated', { craftId, seconds: saved / 1000 });
        return true;
    }

    useSpeedTicket(craftId: number): boolean {
        const process = this.activeCrafts.get(craftId);
        if (!process || process.isComplete || process.progress >= 100) return false;
        const inventory = InventorySystem.getInstance();
        if (!inventory.hasItems('speedTicket', 1)) return false;
        if (!this.accelerateCraft(craftId, GameValues.SPEEDUP_DURATION)) return false;
        inventory.removeItem('speedTicket', 1);
        return true;
    }

    getMaxCraftTables(index = 0): number { return this.capacities[index] || this.maxCraftTables; }

    getLastStartError(): CraftStartError { return this.lastStartError; }
}
