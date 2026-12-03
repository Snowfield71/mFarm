import { HOUSE_DECOR, normalizeHouseLayout, type HouseLayout } from "../config/HouseDecorConfig";
import { _decorator, Component, Node, ResolutionPolicy, resources, SpriteFrame, view } from 'cc';
import { DataManager, SaveData } from './DataManager';
import { EventManager } from './EventManager';
import { GameValues, Design } from '../config/GameConfig';
import { getPlantableCrops, ITEM_DB, ItemCategory } from '../config/ItemConfig';
import { getSeasonInfo, Season } from '../config/SeasonConfig';
import { getAllRecipes } from '../config/RecipeConfig';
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

// Keep every theme-dependent loading-screen value together. Seasonal variants
// can provide another object with their own artwork and subject-bottom metric.
const ACTIVE_LOADING_THEME = {
    artworkPath: 'loading/bg_loading_farm/spriteFrame',
    panelPath: 'loading/loading_panel/spriteFrame',
    progressFillPath: 'loading/loading_progress_fill_v3/spriteFrame',
    titlePath: 'loading/game_title/spriteFrame',
    subjectBottomFromTop: 727 / 1280,
} as const;

function localDateKey(date: Date): string {
    const year = date.getFullYear();
    const monthValue = date.getMonth() + 1;
    const dayValue = date.getDate();
    const month = monthValue < 10 ? `0${monthValue}` : `${monthValue}`;
    const day = dayValue < 10 ? `0${dayValue}` : `${dayValue}`;
    return `${year}-${month}-${day}`;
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
    nextLevelExp: number = Math.floor(GameValues.EXP_PER_LEVEL * Math.pow(GameValues.EXP_GROWTH_RATE, GameValues.INITIAL_LEVEL - 1));
    totalPlayTime: number = 0;
    unlockedRecipes: string[] = getAllRecipes()
        .filter(recipe => recipe.requiredLevel <= GameValues.INITIAL_LEVEL)
        .map(recipe => recipe.id);
    discoveredItems: string[] = [];
    completedQuests: string[] = [];
    dailyQuestProgress: Record<string, number> = {};
    claimedDailyQuests: string[] = [];
    lastQuestDate: string = '';
    taskProgress: Record<string, number> = {};
    claimedTasks: string[] = [];
    dailySignInDay: number = 0;
    lastDailySignInDate: string = '';
    doubleHarvestCharges: number = 0;
    goldBoostCharges: number = 0;
    totalCraftCount: number = 0;
    totalPastureCollectCount: number = 0;
    equippedTitleId: string = '';
    achievements: string[] = [];
    claimedAchievements: string[] = [];
    seasonalPlanting: Record<string, string[]> = {};
    seasonRuleBreaks: Record<string, number> = {};
    seasonalGreenhouseCardPurchaseKey: string = '';
    seasonCompliantTitleUnlocked: boolean = false;
    seasonalNativePlantCount: number = 0;
    seasonalCrossSeasonPlantCount: number = 0;
    hasLoaded: boolean = false;
    private saveQueued = false;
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
        const minimumLoadingScreenMs = 750;
        // 延迟一帧初始化，确保所有子管理器 start 已调用
        this.scheduleOnce(async () => {
            this.loadGameData();
            this.bindProgressEvents();
            const imageCache = ImageCache.getInstance();
            const loadingUiAssetTotal = 4;
            const preloadAssetTotal = imageCache.getPreloadAssetTotal();
            let loadingUiCompleted = 0;
            let preloadCompleted = 0;
            let reportedPreloadTotal = preloadAssetTotal;
            const refreshLoadingProgress = () => {
                loadingScreen.setProgress(
                    loadingUiCompleted + preloadCompleted,
                    loadingUiAssetTotal + reportedPreloadTotal,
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
                    apply(await loadSpriteFrame(path));
                } catch (error) {
                    Logger.warn(TAG, `应用加载界面素材失败，继续场景预加载：${path}`, error);
                } finally {
                    loadingUiCompleted += 1;
                    refreshLoadingProgress();
                }
            };

            // 装饰图与实际场景图片并行请求；任意装饰图失败或超时都不能阻断主流程。
            const loadingUiPromise = Promise.all([
                loadAndApplyLoadingAsset(
                    ACTIVE_LOADING_THEME.artworkPath,
                    loadingScreen.setArtwork,
                ),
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
            const preloadPromise = imageCache.preloadAllAssets((completed, total) => {
                preloadCompleted = completed;
                reportedPreloadTotal = total;
                refreshLoadingProgress();
            });
            const [, loaded] = await Promise.all([loadingUiPromise, preloadPromise]);
            Logger.info(
                TAG,
                `🖼️ 全部图片请求完成：物品 ${loaded.items}，UI ${loaded.ui}，失败 ${loaded.failed}`,
            );
            const remainingDisplayMs =
                minimumLoadingScreenMs - (Date.now() - loadingStartedAt);
            if (remainingDisplayMs > 0) {
                await new Promise<void>((resolve) => {
                    this.scheduleOnce(resolve, remainingDisplayMs / 1000);
                });
            }
            this.createMainUI();
            // MainUI is appended after the loading node. Keep the loading
            // screen above it for the initialization frame; finish() then
            // creates an even higher cloud curtain and reveals MainUI only
            // after the curtains fully overlap.
            if (loadingScreen.node.isValid) {
                loadingScreen.node.setSiblingIndex(this.node.children.length - 1);
            }
            await new Promise<void>((resolve) => this.scheduleOnce(resolve, 0));
            await loadingScreen.finish();
            this.hasLoaded = true;
            if (this.pendingGreenhouseUnlockMigration) {
                this.pendingGreenhouseUnlockMigration = false;
                this.saveGame();
            }
            Logger.info(TAG, '✅ 萌田农场启动完成');
        }, 0.15);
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
    loadGameData() {
        const saveData = this.dataManager.loadGame();
        if (saveData) {
            this.playerLevel = Math.max(
                saveData.playerLevel || GameValues.INITIAL_LEVEL,
                GameValues.INITIAL_LEVEL,
            );
            this.gold = Math.max(saveData.gold ?? GameValues.INITIAL_GOLD, GameValues.INITIAL_GOLD);
            this.diamond = Math.max(
                saveData.diamond ?? GameValues.INITIAL_DIAMOND,
                GameValues.INITIAL_DIAMOND,
            );
            this.experience = saveData.experience || 0;
            const allRecipes = getAllRecipes();
            const validRecipeIds = new Set(allRecipes.map(recipe => recipe.id));
            this.unlockedRecipes = Array.from(new Set([
                ...(saveData.unlockedRecipes || []).filter(id => validRecipeIds.has(id)),
                ...allRecipes
                    .filter(recipe => recipe.requiredLevel <= this.playerLevel)
                    .map(recipe => recipe.id),
            ]));
            this.discoveredItems = saveData.discoveredItems || [];
            this.completedQuests = saveData.completedQuests || [];
            this.dailyQuestProgress = saveData.dailyQuestProgress || {};
            this.claimedDailyQuests = saveData.claimedDailyQuests || [];
            this.lastQuestDate = saveData.lastQuestDate || '';
            this.taskProgress = saveData.taskProgress || { ...this.dailyQuestProgress };
            this.claimedTasks = saveData.claimedTasks || [...this.claimedDailyQuests];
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
            this.totalPlayTime = saveData.totalPlayTime || 0;
            this.nextLevelExp = Math.floor(GameValues.EXP_PER_LEVEL * Math.pow(GameValues.EXP_GROWTH_RATE, this.playerLevel - 1));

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
            this.pendingGreenhouseUnlockMigration = resetGreenhouseUnlocks;
            CraftSystem.getInstance().loadFromSave(
                saveData.activeCrafts || [],
                saveData.nextCraftId || 0,
                saveData.maxCraftTables || 1,
            );
            Logger.info(TAG, '📂 存档加载完成', `等级:${this.playerLevel}`);
        } else {
            // Missing local save always means a fresh game. Reset explicitly
            // before MainUI renders so pasture returns to its four starter pads.
            LandSystem.getInstance().reset(GameValues.INITIAL_LAND);
        }
        const savedDecor = new Set(Array.isArray(saveData?.unlockedHouseDecor) ? saveData.unlockedHouseDecor : []);
        this.unlockedHouseDecor = new Set(HOUSE_DECOR.filter(decor => "starter" in decor || savedDecor.has(decor.id)).map(decor => decor.id));
        // Old saves retain credit for collections recorded on existing buildings.
        if ((saveData?.totalPastureCollectCount || 0) > 0) this.unlockHouseDecorFor("pasture");
        for (const slot of LandSystem.getInstance().getBuildingSlots()) {
            if ((slot.buildingCollectCount || 0) > 0) this.unlockHouseDecorFor("pasture", slot.buildingId);
        }
        this.ensureDailyQuests();
        this.syncDiscoveredItems();
        this.evaluateAchievements();
        this.eventManager.emit('gameDataLoaded');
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
            unlockedRecipes: this.unlockedRecipes,
            discoveredItems: this.discoveredItems,
            totalPlayTime: Math.floor(this.totalPlayTime),
            lastLoginDate: new Date().toISOString().split('T')[0],
            completedQuests: this.completedQuests,
            dailyQuestProgress: this.dailyQuestProgress,
            claimedDailyQuests: this.claimedDailyQuests,
            lastQuestDate: this.lastQuestDate,
            taskProgress: this.taskProgress,
            claimedTasks: this.claimedTasks,
            dailySignInDay: this.dailySignInDay,
            lastDailySignInDate: this.lastDailySignInDate,
            doubleHarvestCharges: this.doubleHarvestCharges,
            goldBoostCharges: this.goldBoostCharges,
            totalCraftCount: this.totalCraftCount,
            totalPastureCollectCount: this.totalPastureCollectCount,
            equippedTitleId: this.equippedTitleId,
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
        this.dataManager.saveGame(data);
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
        this.nextLevelExp = Math.floor(this.nextLevelExp * GameValues.EXP_GROWTH_RATE);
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
    addGold(amount: number) { this.gold += amount; this.eventManager.emit('goldChanged', this.gold); }
    spendGold(amount: number): boolean {
        if (this.gold >= amount) { this.gold -= amount; this.eventManager.emit('goldChanged', this.gold); return true; }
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
        evt.on('inventoryChanged', () => {
            this.syncDiscoveredItems();
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('cropPlanted', (data: any) => {
            this.advanceTaskProgress('cropPlanted', data);
            this.recordSeasonalPlanting(data);
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('cropRemoved', () => this.requestSave());
        evt.on('cropHarvested', (data: any) => { this.unlockHouseDecorFor('crop'); this.advanceTaskProgress('cropHarvested', data); this.evaluateAchievements(); this.requestSave(); });
        evt.on('craftStarted', () => this.requestSave());
        evt.on('craftCompleted', (data: any) => {
            this.totalCraftCount++;
            this.advanceTaskProgress('craftCompleted', data);
            this.evaluateAchievements();
            this.requestSave();
        });
        evt.on('itemSold', (data: any) => { this.advanceTaskProgress('itemSold', data); this.requestSave(); });
        evt.on('landExpanded', (data: any) => { this.advanceTaskProgress('landExpanded', data); this.evaluateAchievements(); this.requestSave(); });
        evt.on('pastureExpanded', () => this.requestSave());
        evt.on('livestockGroomed', () => this.requestSave());
        evt.on('beehiveBottled', () => this.requestSave());
        evt.on('buildingCollected', (data?: { buildingId?: string }) => {
            this.unlockHouseDecorFor('pasture', data?.buildingId);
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

    private syncDiscoveredItems() {
        const seen = new Set(this.discoveredItems);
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
        this.discoveredItems = Array.from(seen);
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
        const inv = InventorySystem.getInstance();
        if (land.getTotalPlantCount() >= 1) this.addAchievement('first_plant');
        if (land.getTotalPlantCount() >= 50) this.addAchievement('plant_50');
        if (this.gold >= 100) this.addAchievement('gold_100');
        if (this.gold >= 10000) this.addAchievement('gold_10000');
        if (this.diamond >= 50) this.addAchievement('diamond_50');
        if (this.playerLevel >= 10) this.addAchievement('level_10');
        if (this.playerLevel >= 20) this.addAchievement('level_20');
        if (CraftSystem.getInstance().getAllActiveCrafts().length > 0 || inv.getItemCount('flour') > 0) {
            this.addAchievement('first_craft');
        }
        if (this.totalCraftCount >= 50) this.addAchievement('craft_50');
        if (this.unlockedRecipes.length >= getAllRecipes().length) this.addAchievement('recipes_all');
        if (this.discoveredItems.length >= 20) this.addAchievement('catalog_20');
        if (this.discoveredItems.length >= this.getCatalogProgress().total) this.addAchievement('catalog_all');
        if (this.totalPastureCollectCount >= 1) this.addAchievement('pasture_first');
        if (this.totalPastureCollectCount >= 50) this.addAchievement('pasture_50');
        const currentSeason = getSeasonInfo().season;
        const seasonalAchievement = ACHIEVEMENTS.find(item => item.seasonal && item.season === currentSeason);
        if (seasonalAchievement) {
            const progress = this.getSeasonalPlantingProgress(currentSeason);
            if (progress.target > 0 && progress.current >= progress.target) {
                this.addAchievement(seasonalAchievement.id);
                if (this.hasKeptCurrentSeasonRules()) this.seasonCompliantTitleUnlocked = true;
            }
        }
    }

    private todayString(): string {
        const now = new Date();
        const month = (`0${now.getMonth() + 1}`).slice(-2);
        const day = (`0${now.getDate()}`).slice(-2);
        return `${now.getFullYear()}-${month}-${day}`;
    }

    private ensureDailyQuests() {
        const today = this.todayString();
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
        if (definition.reward.type === 'gold') this.addGold(definition.reward.count);
        else if (definition.reward.type === 'diamond') this.addDiamond(definition.reward.count);
        else if (definition.reward.itemId) InventorySystem.getInstance().addItem(definition.reward.itemId, definition.reward.count);
        this.claimedAchievements.push(id);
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

    equipPlayerTitle(id: string): boolean {
        const title = getPlayerTitle(id);
        if (!title || !this.isPlayerTitleUnlocked(title)) return false;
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
        return this.lastDailySignInDate !== localDateKey(new Date());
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
        this.lastDailySignInDate = localDateKey(new Date());
        this.eventManager.emit('dailySignInChanged', { day, reward: grantedReward });
        this.requestSave();
        return grantedReward;
    }

    getMissedDailySignInDay(): number | null {
        if (!this.lastDailySignInDate || this.dailySignInDay <= 0 || this.dailySignInDay >= 7) return null;
        if (this.lastDailySignInDate === localDateKey(new Date()) || this.isYesterday(this.lastDailySignInDate)) return null;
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
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        this.lastDailySignInDate = localDateKey(yesterday);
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
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        return dateKey === localDateKey(yesterday);
    }

    useTool(itemId: string): string | null {
        const inventory = InventorySystem.getInstance();
        if (!inventory.hasItems(itemId, 1)) return null;

        if (itemId === 'speedTicket') {
            return CraftSystem.getInstance().getActiveCraftCount() > 0
                ? '请在合成工坊的制作队列中使用合成加速券'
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

    openMysteryBox(): string | null {
        const inventory = InventorySystem.getInstance();
        if (!inventory.hasItems('mysteryBox', 1)) return null;
        inventory.removeItem('mysteryBox', 1);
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

    useLuckyStar(): string | null {
        const inventory = InventorySystem.getInstance();
        if (!inventory.hasItems('luckyStar', 1)) return null;
        inventory.removeItem('luckyStar', 1);
        if (Math.random() < 0.65) {
            const gold = 600 + Math.floor(Math.random() * 5) * 100;
            this.addGold(gold);
            return `幸运祈愿获得金币 x${gold}`;
        }
        const diamonds = 8 + Math.floor(Math.random() * 5);
        this.addDiamond(diamonds);
        return `幸运祈愿获得钻石 x${diamonds}`;
    }

    exchangeJade(): string | null {
        const inventory = InventorySystem.getInstance();
        if (!inventory.hasItems('jade', 1)) return null;
        inventory.removeItem('jade', 1);
        this.addDiamond(20);
        return '翡翠兑换获得钻石 x20';
    }

    consumeHarvestMultiplier(): number {
        const titleBonus = getPlayerTitle(this.equippedTitleId)?.yieldBonus || 0;
        const cardMultiplier = this.doubleHarvestCharges > 0 ? 2 : 1;
        if (cardMultiplier > 1) this.doubleHarvestCharges--;
        this.requestSave();
        return cardMultiplier * (1 + titleBonus);
    }

    applySaleGold(baseGold: number): number {
        const titleBonus = getPlayerTitle(this.equippedTitleId)?.goldBonus || 0;
        const hasCard = this.goldBoostCharges > 0;
        const multiplier = (hasCard ? 2 : 1) * (1 + titleBonus);
        if (hasCard) this.goldBoostCharges--;
        const awarded = Math.round(Math.max(0, baseGold) * multiplier);
        this.addGold(awarded);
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
        if (event === 'itemSold') return data?.itemId;
        return undefined;
    }

    private advanceTaskProgress(event: TaskEvent, data?: any) {
        this.ensureDailyQuests();
        const eventItemId = this.taskEventItemId(event, data);
        let changed = false;
        let dailyChanged = false;
        for (const task of TASK_DEFINITIONS) {
            if (task.trigger.event !== event || this.claimedTasks.indexOf(task.id) >= 0) continue;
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

        for (const reward of task.rewards) {
            if (reward.type === 'gold') this.addGold(reward.count);
            else if (reward.type === 'diamond') this.addDiamond(reward.count);
            else if (reward.itemId) inventory.addItem(reward.itemId, reward.count);
        }
        this.claimedTasks.push(id);
        this.completedQuests.push(
            task.category === 'daily' ? `${this.lastQuestDate}:${id}` : id,
        );
        this.syncLegacyDailyTaskState();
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
