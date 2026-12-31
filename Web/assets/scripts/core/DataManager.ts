import { _decorator, Component, game, Game } from 'cc';
import { FARM_SAVE_KEY } from '../config/GameConfig';
const { ccclass } = _decorator;

export interface FarmOrder { id: number; itemId: string; count: number; recent?: string[] }

export interface FarmGrowth {
    rng: number;
    drySeconds: number;
    drops: Record<string, number>;
    crops: Record<string, { count: number; best: number }>;
    levels: Record<string, number>;
    carry: Record<string, number>;
    premiums: Record<string, number>;
}

export const SAVE_VERSION = 1;
export interface SaveData {
    saveVersion?: number;
    business?: import("./FarmBusiness").Business;
    growth?: FarmGrowth;
    collectedSeals?: string[];
    playerLevel: number;
    gold: number;
    diamond: number;
    experience: number;
    landBlocks: any[];
    buildingSlots?: any[];
    unlockedHouseDecor?: string[];
    greenhouseBlocks?: any[];
    greenhouseUnlockDataVersion?: number;
    pastureUnlockedSlots?: number[];
    plantCounts?: Record<string, number>;
    warehouseStock?: Array<{ itemId: string; count: number }>;
    inventory: Array<{ itemId: string; count: number }>;
    activeCrafts?: any[];
    nextCraftId?: number;
    maxCraftTables?: number;
    workshopTables?: number[];
    workshopLevels?: number[];
    workshopSites?: { index:number; slot:number; end:number }[];
    ownedWorkshopIds?: number[];
    unlockedRecipes: string[];
    discoveredItems?: string[];
    catalogPending?: string[];
    totalPlayTime: number;
    lastLoginDate: string;
    completedQuests: string[];
    dailyQuestProgress?: Record<string, number>;
    claimedDailyQuests?: string[];
    lastQuestDate?: string;
    taskProgress?: Record<string, number>;
    claimedTasks?: string[];
    farmOrder?: FarmOrder; // legacy single ticket
    farmOrders?: FarmOrder[];
    trackedOrderId?: number;
    lastStarterOrderDate?: string;
    dailySignInDay?: number;
    lastDailySignInDate?: string;
    doubleHarvestCharges?: number;
    goldBoostCharges?: number;
    totalCraftCount?: number;
    totalPastureCollectCount?: number;
    equippedTitleId?: string;
    equippedMedalId?: string;
    claimedTitleIds?: string[];
    firstHenHired?: boolean;
    guideDone?: string[] | null;
    utilityLessons?: ("warehouse" | "house")[];
    guideTicketBalance?: number;
    guideShovel?: number;
    starterGift?: 'full' | 'tickets' | 'craft' | 'claimed';
    titleRemainders?: Record<string, number>;
    achievements: string[];
    claimedAchievements?: string[];
    seasonalPlanting?: Record<string, string[]>;
    seasonRuleBreaks?: Record<string, number>;
    seasonalGreenhouseCardPurchaseKey?: string;
    seasonCompliantTitleUnlocked?: boolean;
    seasonalNativePlantCount?: number;
    seasonalCrossSeasonPlantCount?: number;
    adState?: any;
    timestamp: number;
}

/**
 * 数据管理器 - 负责存档的本地持久化
 */
@ccclass('DataManager')
export class DataManager extends Component {
    private static instance: DataManager;
    private readonly SAVE_KEY = FARM_SAVE_KEY;
    private readonly AUTO_SAVE_INTERVAL = 60000; // 60秒
    private autoSaveTimer?: ReturnType<typeof setInterval>;
    private saveWasPresentAtLoad = false;
    private saveWrittenThisSession = false;
    private externalClearDetected = false;
    private readonly handlePageExit = () => this.flushGameSave();
    private readonly handleResume = () => {
        if (typeof window !== 'undefined') (window as any).gameManager?.resumeSession();
    };
    private readonly handleVisibilityChange = () => {
        if (typeof document !== 'undefined' && document.hidden) this.flushGameSave();
    };

    static getInstance(): DataManager {
        return DataManager.instance;
    }

    onLoad() {
        DataManager.instance = this;
        game?.on(Game.EVENT_HIDE, this.handlePageExit);
        game?.on(Game.EVENT_SHOW, this.handleResume);
        if (typeof window !== 'undefined') {
            window.addEventListener('beforeunload', this.handlePageExit);
            window.addEventListener('pagehide', this.handlePageExit);
        }
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.handleVisibilityChange);
        }
    }

    onDestroy() {
        game?.off(Game.EVENT_HIDE, this.handlePageExit);
        game?.off(Game.EVENT_SHOW, this.handleResume);
        if (this.autoSaveTimer) clearInterval(this.autoSaveTimer);
        if (typeof window !== 'undefined') {
            window.removeEventListener('beforeunload', this.handlePageExit);
            window.removeEventListener('pagehide', this.handlePageExit);
        }
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.handleVisibilityChange);
        }
    }

    start() {
        this.startAutoSave();
    }

    private readonly backupKey = FARM_SAVE_KEY + ':previous';
    private unreadable = false;
    private lastGood: string | null = null;
    recoveryNotice = '';

    private parseSave(text: string | null): SaveData | 'future' | null {
        if (!text) return null;
        try {
            const data = JSON.parse(text);
            if (data?.saveVersion > SAVE_VERSION) return 'future';
            if (data?.saveVersion !== undefined && data.saveVersion !== 0 && data.saveVersion !== SAVE_VERSION) return null;
            if (!data || !Array.isArray(data.inventory) || !Array.isArray(data.landBlocks)) return null;
            if (data.inventory.some((s: any) => !s || typeof s.itemId !== 'string' ||
                !Number.isSafeInteger(s.count) || s.count < 0 || s.count > 1000000)) return null;
            for (const key of ['unlockedRecipes', 'ownedWorkshopIds', 'activeCrafts', 'buildingSlots', 'greenhouseBlocks',
                'warehouseStock', 'pastureUnlockedSlots', 'achievements', 'claimedAchievements', 'claimedTitleIds',
                'claimedTasks', 'claimedDailyQuests', 'discoveredItems', 'completedQuests']) {
                if (data[key] != null && !Array.isArray(data[key])) return null;
            }
            if (!data.saveVersion && data.farmOrder && !data.farmOrders) data.farmOrders = [data.farmOrder];
            return data;
        } catch { return null; }
    }

    saveGame(data: SaveData): boolean {
        if (this.unreadable || this.externalClearDetected) return false;
        try {
            const previous = localStorage.getItem(this.SAVE_KEY);
            if ((this.saveWasPresentAtLoad || this.saveWrittenThisSession) && previous === null) {
                this.externalClearDetected = true;
                return false;
            }
            const prior = previous === this.lastGood ? true : this.parseSave(previous);
            if (prior === 'future' || (data.saveVersion ?? 0) > SAVE_VERSION) return false;
            const json = JSON.stringify({ ...data, saveVersion: SAVE_VERSION });
            if (previous === json) return true;
            // Never rotate damaged bytes over a usable recovery point.
            if (previous && prior) {
                try { localStorage.setItem(this.backupKey, previous); }
                catch { console.warn('备份空间不足，保留现有恢复点'); }
            }
            localStorage.setItem(this.SAVE_KEY, json);
            this.lastGood = json;
            this.saveWrittenThisSession = true;
            return true;
        } catch (error) {
            console.error('保存失败:', error);
            return false;
        }
    }

    loadGame(): SaveData | null {
        this.recoveryNotice = '';
        this.unreadable = false;
        this.lastGood = null;
        try {
            const text = localStorage.getItem(this.SAVE_KEY);
            this.saveWasPresentAtLoad = text !== null;
            this.saveWrittenThisSession = false;
            // An intentionally removed main key is a reset, not a rollback.
            if (text === null) return null;
            const primary = this.parseSave(text);
            if (primary === 'future') return this.blockFutureSave();
            if (primary) {
                this.lastGood = text;
                return primary;
            }
            const fallback = this.parseSave(localStorage.getItem(this.backupKey));
            if (fallback === 'future') return this.blockFutureSave();
            if (fallback) {
                this.recoveryNotice = '存档异常，已恢复至上次备份';
                return fallback;
            }
        } catch (error) { console.error('加载失败:', error); }
        this.unreadable = true;
        this.recoveryNotice = '存档读取异常，当前为临时试玩，不覆盖旧档';
        return null;
    }

    private blockFutureSave(): null {
        this.unreadable = true;
        this.recoveryNotice = '存档版本较新，请更新游戏。当前试玩不会覆盖存档';
        return null;
    }

    /** 清除存档 */
    clearGame() {
        this.externalClearDetected = true;
        localStorage.removeItem(this.SAVE_KEY);
        localStorage.removeItem(this.backupKey);
    }

    private startAutoSave() {
        this.autoSaveTimer = setInterval(() => this.flushGameSave(), this.AUTO_SAVE_INTERVAL);
    }

    private flushGameSave() {
        const gm = typeof window !== 'undefined' ? (window as any).gameManager : undefined;
        if (gm?.hasLoaded && typeof gm.saveGame === 'function') gm.saveGame();
    }
}
