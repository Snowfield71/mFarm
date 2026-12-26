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
}

export type CraftStartError = 'none' | 'recipe' | 'level' | 'materials' | 'gold' | 'capacity' | 'ownership';

@ccclass('CraftSystem')
export class CraftSystem extends Component {
    private static instance: CraftSystem;
    private activeCrafts: Map<number, CraftProcess> = new Map();
    private nextId = 0;
    private updateTimer = 0;
    private maxCraftTables = 1;
    private capacities: number[] = [];
    private ownedWorkshopIds = new Set<number>([0]);

    ownsWorkshop(index: number): boolean {
        return this.ownedWorkshopIds.has(index);
    }

    buyWorkshop(index: number): boolean {
        const shop = WORKSHOPS[index];
        const gm = GameManager.getInstance();
        if (!shop || this.ownsWorkshop(index) || gm.playerLevel < shop.level || gm.gold < shop.price) return false;
        // spendGold emits synchronously. Observers must see the new ownership too.
        this.ownedWorkshopIds.add(index);
        if (!gm.spendGold(shop.price)) {
            this.ownedWorkshopIds.delete(index);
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

    loadFromSave(processes: CraftProcess[] = [], nextCraftId: number = 0, maxCraftTables: number = 1, capacities: number[] = [], ownedIds?: number[]) {
        // Only pre-purchase saves lack this field. Never infer ownership again after migration.
        const level = GameManager.getInstance().playerLevel;
        this.ownedWorkshopIds = new Set(WORKSHOPS.filter(shop =>
            shop.index === 0 || (ownedIds === undefined ? level >= shop.level : ownedIds.indexOf(shop.index) >= 0)
        ).map(shop => shop.index));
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

    exportSave(): { activeCrafts: CraftProcess[]; nextCraftId: number; maxCraftTables: number; workshopTables: number[]; ownedWorkshopIds: number[] } {
        return {
            nextCraftId: this.nextId,
            maxCraftTables: this.maxCraftTables,
            workshopTables: this.capacities.slice(),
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

    collect(craftId: number): boolean {
        const job = this.activeCrafts.get(craftId);
        if (!job?.manual || job.isComplete || job.progress < 100) return false;
        this.completeCraft(craftId);
        return !this.activeCrafts.has(craftId);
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

        if (!this.ownsWorkshop(shop.index)) {
            this.lastStartError = 'ownership';
            return -1;
        }
        if (this.jobs(shop.index).length >= this.getMaxCraftTables(shop.index)) {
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

        if (recipe.cost > 0 && !gm.spendGold(recipe.cost)) {
            this.lastStartError = 'gold';
            return -1;
        }
        for (const material of recipe.materials) {
            inv.removeItem(material.itemId, material.count);
        }

        const craftId = this.nextId++;
        this.activeCrafts.set(craftId, {
            craftId,
            recipeId,
            manual,
            startTime: Date.now(),
            craftDuration: recipe.craftTime,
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
        InventorySystem.getInstance().addItem(recipe.product.itemId, recipe.product.count);
        GameManager.getInstance().addExperience(recipe.exp);

        this.activeCrafts.delete(craftId);
        EventManager.getInstance().emit('craftCompleted', { craftId, recipe });
        Logger.info(TAG, `Craft completed: ${recipe.name}`);
    }

    speedUpCraft(craftId: number): boolean {
        const process = this.activeCrafts.get(craftId);
        if (!process || process.isComplete || process.progress >= 100) return false;
        process.progress = 100;
        if (process.manual) {
            process.startTime = Date.now() - process.craftDuration * 1000;
            EventManager.getInstance().emit('craftAccelerated', { craftId });
        } else this.completeCraft(craftId);
        return true;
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
        if (!process || process.isComplete || process.progress >= 100 || seconds <= 0) return false;
        process.startTime -= seconds * 1000;
        this.updateCrafts();
        EventManager.getInstance().emit('craftAccelerated', { craftId, seconds });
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

    getCraftTableUpgradeCost(index = 0): number {
        return GameValues.CRAFT_TABLE_COST * this.getMaxCraftTables(index);
    }

    upgradeMaxTables(index = 0): boolean {
        if (!WORKSHOPS[index] || !this.ownsWorkshop(index) || this.getMaxCraftTables(index) >= GameValues.MAX_CRAFT_TABLES) return false;
        const gm = GameManager.getInstance();
        if (gm.playerLevel < WORKSHOPS[index].level || !gm.spendGold(this.getCraftTableUpgradeCost(index))) return false;
        this.capacities[index] = this.getMaxCraftTables(index) + 1;
        EventManager.getInstance().emit('craftTablesChanged', this.capacities[index]);
        return true;
    }
}
