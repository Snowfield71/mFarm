import { _decorator, Component } from 'cc';
import { DEV_FARM, GameValues } from '../config/GameConfig';
import { getItem, getPlantableCrops, ItemCategory } from '../config/ItemConfig';
import { EventManager } from '../core/EventManager';
import { Logger } from '../utils/Logger';

const { ccclass } = _decorator;
const TAG = 'InventorySystem';

export interface InventorySlot {
    itemId: string;
    count: number;
}

export interface InventorySlotSwap {
    kind: 'swap';
    firstIndex: number;
    secondIndex: number;
}

@ccclass('InventorySystem')
export class InventorySystem extends Component {
    private static instance: InventorySystem;
    slots: InventorySlot[] = [];
    // Price premium is pooled across the bag and warehouse for each crop.
    // Transfer preserves it; spending or selling retires the proportional share.
    private premiums: Record<string, number> = {};

    loadPremiums(values: Record<string, number> = {}) {
        this.premiums = {};
        for (const id of Object.keys(values)) {
            const total = this.getItemCount(id) + (this.warehouseStock.get(id) || 0);
            const cap = 2 * total * (getItem(id)?.sellPrice || 0);
            if (Number.isSafeInteger(values[id]) && values[id] > 0 && cap > 0)
                this.premiums[id] = Math.min(cap, values[id]);
        }
    }

    exportPremiums() { return { ...this.premiums }; }

    addPremium(id: string, value: number) {
        this.premiums[id] = (this.premiums[id] || 0) + value;
    }

    premiumShare(id: string, count: number) {
        if (!this.premiums[id]) return 0;
        const total = this.getItemCount(id) + (this.warehouseStock.get(id) || 0);
        return total > 0 ? Math.round(this.premiums[id] * Math.min(count, total) / total) : 0;
    }

    private retirePremium(id: string, count: number) {
        if (!this.premiums[id]) return;
        this.premiums[id] -= this.premiumShare(id, count);
        if (!this.premiums[id]) delete this.premiums[id];
    }

    private warehouseStock = new Map<string, number>();

    canWarehouseItem(itemId: string): boolean {
        const category = getItem(itemId)?.category;
        return category === ItemCategory.CROP || category === ItemCategory.PROCESSED || category === ItemCategory.FOOD;
    }

    loadWarehouseStock(slots: InventorySlot[] = []) {
        this.warehouseStock.clear();
        for (const { itemId, count } of slots) {
            if (!this.canWarehouseItem(itemId) || !Number.isSafeInteger(count) || count <= 0) continue;
            this.warehouseStock.set(itemId, Math.min(Number.MAX_SAFE_INTEGER, (this.warehouseStock.get(itemId) || 0) + count));
        }
    }

    getWarehouseStock(): InventorySlot[] {
        return Array.from(this.warehouseStock, ([itemId, count]) => ({ itemId, count }));
    }

    depositWarehouse(itemId: string, count: number): boolean {
        if (!this.canWarehouseItem(itemId) || !Number.isSafeInteger(count) || count <= 0) return false;
        const total = (this.warehouseStock.get(itemId) || 0) + count;
        if (!Number.isSafeInteger(total)) return false;
        return this.runBatch(() => {
            if (!this.removeItem(itemId, count, true)) return false;
            this.warehouseStock.set(itemId, total);
            return true;
        });
    }

    withdrawWarehouse(items: InventorySlot[]): boolean {
        if (!items.length) return false;
        const totals = new Map<string, number>();
        for (const { itemId, count } of items) {
            if (!Number.isSafeInteger(count) || count <= 0 || !this.canWarehouseItem(itemId)) return false;
            totals.set(itemId, (totals.get(itemId) || 0) + count);
        }
        const rows = Array.from(totals, ([itemId, count]) => ({ itemId, count }));
        if (rows.some(({ itemId, count }) => count > (this.warehouseStock.get(itemId) || 0)) || !this.canAddItems(rows)) return false;
        return this.runBatch(() => {
            for (const { itemId, count } of rows) {
                const left = this.warehouseStock.get(itemId)! - count;
                if (left) this.warehouseStock.set(itemId, left);
                else this.warehouseStock.delete(itemId);
                this.addItem(itemId, count);
            }
            return true;
        });
    }

    warehouseRecipeNeeds(materials: InventorySlot[]): InventorySlot[] {
        const totals = new Map<string, number>();
        for (const { itemId, count } of materials) totals.set(itemId, (totals.get(itemId) || 0) + count);
        return Array.from(totals, ([itemId, count]) => ({ itemId, count: count - this.getItemCount(itemId) }))
            .filter(row => row.count > 0);
    }

    private batchDepth = 0;
    private batchChanged = false;

    static getInstance(): InventorySystem { return InventorySystem.instance; }
    onLoad() { InventorySystem.instance = this; }

    start() {
        if (DEV_FARM) this.initSlots();
    }

    private initSlots() {
        this.slots = getPlantableCrops()
            .filter(crop => crop.unlockLevel <= 1)
            .map(crop => ({ itemId: crop.id, count: 3 }));
    }

    loadFromSave(slots: InventorySlot[] = []) {
        // Dynamic bag: preserve slot order and split oversized legacy stacks.
        this.slots = [];
        for (const source of slots) {
            if (!source || typeof source.itemId !== 'string') continue;
            const itemId = source.itemId.startsWith('offSeasonSeed')
                ? 'seed' + source.itemId.slice('offSeasonSeed'.length) : source.itemId;
            if (!getItem(itemId) || !Number.isSafeInteger(source.count) || source.count <= 0) continue;
            for (let left = source.count; left > 0; left -= GameValues.MAX_STACK) {
                this.slots.push({ itemId, count: Math.min(left, GameValues.MAX_STACK) });
            }
        }
        this.emitChanged();
    }

    exportSave(): { slots: InventorySlot[] } {
        this.compactSlots();
        return {
            slots: this.slots.map(slot => ({ itemId: slot.itemId, count: slot.count })),
        };
    }

    canAddItems(items: Array<{ itemId: string; count: number }>): boolean {
        return items.every(item => !!getItem(item.itemId) && Number.isSafeInteger(item.count) && item.count > 0);
    }

    addItem(itemId: string, count: number = 1): boolean {
        let remaining = count;
        const def = getItem(itemId);
        if (!def || !Number.isSafeInteger(count) || count <= 0) {
            Logger.warn(TAG, `Unknown item: ${itemId}`);
            return false;
        }

        for (const slot of this.slots) {
            if (slot.itemId !== itemId || slot.count >= GameValues.MAX_STACK) continue;
            const added = Math.min(remaining, GameValues.MAX_STACK - slot.count);
            slot.count += added;
            remaining -= added;
            if (remaining === 0) break;
        }

        while (remaining > 0) {
            const added = Math.min(remaining, GameValues.MAX_STACK);
            this.slots.push({ itemId, count: added });
            remaining -= added;
        }

        this.emitChanged();
        return true;
    }

    removeItem(itemId: string, count: number = 1, transfer = false): boolean {
        if (!Number.isSafeInteger(count) || count <= 0 || this.getItemCount(itemId) < count) {
            Logger.warn(TAG, `Insufficient item: ${itemId}`);
            return false;
        }

        if (!transfer) this.retirePremium(itemId, count);
        let remaining = count;
        for (const slot of this.slots) {
            if (slot.itemId !== itemId) continue;
            const removed = Math.min(remaining, slot.count);
            slot.count -= removed;
            remaining -= removed;
            if (remaining === 0) break;
        }
        this.compactSlots();
        this.emitChanged();
        return true;
    }

    removeFromSlot(slotIndex: number, count: number = 1): boolean {
        const slot = this.slots[slotIndex];
        if (!slot || !slot.itemId || !Number.isSafeInteger(count) || count <= 0 || slot.count < count) return false;
        this.retirePremium(slot.itemId, count);
        slot.count -= count;
        this.compactSlots();
        this.emitChanged();
        return true;
    }

    runBatch<T>(operation: () => T): T {
        this.batchDepth++;
        try {
            return operation();
        } finally {
            this.batchDepth--;
            if (this.batchDepth === 0 && this.batchChanged) {
                this.batchChanged = false;
                EventManager.getInstance().emit('inventoryChanged');
            }
        }
    }

    private emitChanged(change?: InventorySlotSwap) {
        if (this.batchDepth > 0) {
            this.batchChanged = true;
            return;
        }
        const events = EventManager.getInstance();
        if (change) events.emit('inventoryChanged', change);
        else events.emit('inventoryChanged');
    }

    private compactSlots() {
        this.slots = this.slots.filter(slot => slot.itemId && slot.count > 0);
    }

    getItemCount(itemId: string): number {
        return this.slots
            .filter(slot => slot.itemId === itemId)
            .reduce((sum, slot) => sum + slot.count, 0);
    }

    hasItems(itemId: string, count: number): boolean {
        return this.getItemCount(itemId) >= count;
    }

    getNonEmptySlots(): InventorySlot[] {
        this.compactSlots();
        return this.slots.map(slot => ({ ...slot }));
    }

    moveSlot(fromIndex: number, toIndex: number): boolean {
        if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= this.slots.length || toIndex >= this.slots.length) return false;
        const [slot] = this.slots.splice(fromIndex, 1);
        this.slots.splice(toIndex, 0, slot);
        this.emitChanged();
        return true;
    }

    swapSlots(firstIndex: number, secondIndex: number): boolean {
        if (
            firstIndex === secondIndex
            || firstIndex < 0
            || secondIndex < 0
            || firstIndex >= this.slots.length
            || secondIndex >= this.slots.length
        ) return false;
        [this.slots[firstIndex], this.slots[secondIndex]] = [
            this.slots[secondIndex],
            this.slots[firstIndex],
        ];
        this.emitChanged({ kind: 'swap', firstIndex, secondIndex });
        return true;
    }

    sellItem(itemId: string, count: number, goldCallback: (price: number) => void): boolean {
        const def = getItem(itemId);
        const premium = this.premiumShare(itemId, count);
        if (!def || def.sellPrice <= 0 || !this.removeItem(itemId, count)) return false;
        const total = def.sellPrice * count + premium;
        goldCallback(total);
        EventManager.getInstance().emit('itemSold', { itemId, count, gold: total });
        Logger.info(TAG, `Sold ${itemId} x${count} for ${total} gold`);
        return true;
    }

    sellSlotItem(slotIndex: number, count: number, goldCallback: (price: number) => void): boolean {
        const slot = this.slots[slotIndex];
        if (!slot || !slot.itemId || count <= 0 || count > slot.count) return false;
        const def = getItem(slot.itemId);
        if (!def || def.sellPrice <= 0) return false;

        const itemId = slot.itemId;
        const premium = this.premiumShare(itemId, count);
        if (!this.removeFromSlot(slotIndex, count)) return false;
        const total = def.sellPrice * count + premium;
        goldCallback(total);
        EventManager.getInstance().emit('itemSold', { itemId, count, gold: total });
        Logger.info(TAG, `Sold ${itemId} x${count} for ${total} gold`);
        return true;
    }
}
