import { tickConstruction } from "./utils/UIDraw";
import { _decorator, BlockInputEvents, Graphics, UITransform, view, Color, Component, EditBox, Node, NodePool, UIOpacity, Vec3 } from 'cc';
import { CraftSystem } from '../systems/CraftSystem';
import { LandBlock, LandSystem } from '../systems/LandSystem';
import { ItemCategory, ItemDef } from '../config/ItemConfig';
import { RecipeDef, WORKSHOPS } from '../config/RecipeConfig';
import { ImageCache } from '../utils/ImageCache';
import type { PanelName } from './mainui/core/MainUITypes';
import * as MainUIScene from './mainui/core/MainUIScene';
import * as MainUILand from './mainui/farm/MainUILand';
import * as MainUIPanels from './mainui/panels/MainUIPanels';
import type { InventorySlotSwap } from '../systems/InventorySystem';
import * as MainUIDialogs from './mainui/core/MainUIDialogs';
import * as MainUIEvents from './mainui/core/MainUIEvents';
import {
    applyUiIcon,
    createItemIcon,
    createLabel,
    getItemDisplayName,
    getRecipeDisplayName,
    seededRandom,
} from './utils/UIWidgetFactory';

const { ccclass } = _decorator;

@ccclass('MainUI')
export class MainUI extends Component {
    private topBar!: Node;
    private artBackground!: Node;
    private seasonEffectLayer!: Node;
    private seasonParticlePool = new NodePool();
    private activeSeasonParticles = new Set<Node>();
    private seasonVisualKey = '';
    private seasonEffectTimer = 0;
    private landRoot!: Node;
    private workshopRoot!: Node;
    private pastureRoot!: Node;
    private bubbleRoot!: Node;
    private dialogRoot!: Node;
    private panels: Partial<Record<PanelName, Node>> = {};

    private landTiles: Node[] = [];
    private pastureTiles: Node[] = [];
    private worldSwitchButton!: Node;
    private activeWorld: 'farm' | 'pasture' | 'workshop' = 'farm';
    private worldSwitching = false;
    private selectedSeedId: string | null = null;
    private activeBubbleLandId = -1;
    private activePastureSlotId = -1;
    private progressRefreshTimer = 0;
    private suppressNextLandExpandedRefresh = false;
    private taskDetailId?: string;
    private taskCategory: "main" | "daily" | "branch" | "special" = "main";
    private achievementCategory: "planting" | "crafting" | "growth" | "collection" = "planting";
    private achievementScrollOffset = 0;
    private selectedCraftRecipeId = '';
    private craftRecipeScrollOffset = 0;
    private craftArrowX?: number;
    private inventoryCategory: "all" | "seeds" | "materials" | "products" = "all";
    private inventoryScrollOffset = 0;
    private shopCategory: "seeds" | "tools" | "buildings" = "seeds";
    private shopScrollOffset = 0;
    private titleDialogCategory: 'level' | 'achievement' = 'level';
    private titleDialogSelectedId = '';
    private titleDialogScrollOffsets: Record<'level' | 'achievement', number> = { level: 0, achievement: 0 };
    private greenhouseSelectedSeedId = '';
    private activeGreenhouseBuildingSlotId = -1;
    private greenhouseDemolitionMode = false;
    private activeLivestockBuildingSlotId = -1;
    private demolitionMode = false;
    private shovelEntry!: Node;
    private shopEntry!: Node;

    private static readonly LAND_COLS = 3;
    private static readonly LAND_ROWS = 5;
    private static readonly TILE_SIZE = 68;
    private static readonly TILE_GAP = 18;
    private static readonly LAND_UNLOCK_DIAMOND = 10;
    private static readonly BOTTOM_NAV_HEIGHT = 66;

    private previewTools?: ReturnType<typeof MainUIScene.mountPreviewTools>;
    private farmGuide?: ReturnType<typeof MainUIScene.createFarmGuide>;
    start() {
        this.createBackground();
        this.createTopBar();
        this.createLandArea();
        this.createShovelEntry();
        this.createSeasonalEffectLayer();
        this.createBottomNav();
        this.createPanels();
        MainUIScene.createCatalogEntry(this);
        this.createDailySignInEntry();
        this.refreshBoostEntries();
        this.farmGuide = MainUIScene.createFarmGuide(this);
        this.createDialogRoot();
        this.createBubbleRoot();
        this.bindEvents();
        MainUIEvents.syncGameDay(this);
        this.refreshAll();
        this.previewTools = MainUIScene.mountPreviewTools(this);
    }

    lateUpdate(dt: number) {
        this.farmGuide?.update(dt);
    }

    update(dt: number) {
        this.updateSeasonPresentation(dt);
        tickConstruction(Date.now());
        this.progressRefreshTimer += dt;
        if (this.progressRefreshTimer < 0.16) return;
        this.progressRefreshTimer = 0;
        this.previewTools?.refresh();
        MainUIEvents.syncGameDay(this);

        // The tile array is indexed by slot, including locked slots.
        if (this.activeWorld === 'farm') {
            const land = LandSystem.getInstance();
            for (let id = 0; id < this.landTiles.length; id++) {
                const block = land.getBlock(id);
                if (block?.state === 'growing') this.updateGrowingProgress(id, block.progress);
            }
        }
        this.updateGreenhouseDialogProgress();
        this.updateLivestockDialogProgress();
        this.updateProductionSceneDialog();

        if (this.workshopRoot?.active) this.workshopRoot.emit("workshop-tick");
        if (this.panels.craft?.active && CraftSystem.getInstance().getActiveCraftCount() > 0) {
            this.updateCraftProgressViews();
        }
        this.layoutResponsiveFeaturePanels();
        this.refreshBoostEntries();
    }

    private pendingRoom?: Node;
    private warmGeneration = 0;

    private roomKeys(room: string | number) {
        const job = typeof room === "number"
            ? CraftSystem.getInstance().jobs(room).find(j => j.progress < 100) : undefined;
        return ImageCache.getInstance().roomIcons(room, !!job);
    }

    // Start only after the destination map is visible. Never enqueue the entire
    // region at once or compete with an interactive room request.
    private async warmRooms() {
        const generation = ++this.warmGeneration;
        const cache = ImageCache.getInstance();
        const rooms: (string | number)[] = this.activeWorld === "workshop"
            ? WORKSHOPS.filter(shop => CraftSystem.getInstance().workshopReady(shop.index)).map(shop => shop.index)
            : this.activeWorld === "pasture"
            ? LandSystem.getInstance().getBuildingSlots().filter(s => s.state === "occupied").map(s => s.buildingId || "")
            : [];
        const seen = new Set<string>();
        for (const room of rooms) {
            for (const name of this.roomKeys(room)) {
                if (!this.isValid || this.worldSwitching || this.pendingRoom || generation !== this.warmGeneration) return;
                if (seen.has(name)) continue;
                seen.add(name);
                if (!cache.getCachedUiIcon(name)) await cache.loadUiIcon(name, 12000, "background");
            }
        }
    }

    // Return synchronously on a warm hit. A cold entry leaves the current
    // view and navigation stack untouched until every required source exists.
    private deferRoom(room: string | number, enter: () => void): boolean {
        if (this.pendingRoom) return true;
        const cache = ImageCache.getInstance();
        const keys = this.roomKeys(room);
        if (keys.every(key => !!cache.getCachedUiIcon(key))) {
            this.previewTools?.room(room, "已缓存", 0);
            return false;
        }
        const began = Date.now();

        const origin = this.activeWorld;
        const mask = this.pendingRoom = new Node("RoomLoading");
        const size = view.getVisibleSize();
        mask.addComponent(UITransform).setContentSize(size.width, size.height);
        mask.addComponent(BlockInputEvents);
        this.node.addChild(mask);
        const cancel = () => {
            if (this.pendingRoom !== mask) return;
            this.pendingRoom = undefined;
            mask.active = false;
            mask.destroy();
        };
        mask.on(Node.EventType.TOUCH_END, () => {
            if (this.pendingRoom !== mask) return;
            cancel();
            this.previewTools?.room(room, "取消", Date.now()-began);
        });
        this.scheduleOnce(() => {
            if (this.pendingRoom !== mask || !mask.isValid) return;
            const g = mask.addComponent(Graphics);
            g.fillColor = new Color(40, 28, 14, 135);
            g.roundRect(-116, -21, 232, 42, 16);
            g.fill();
            mask.addChild(this.makeLabel("正在加载室内，轻触取消", 15, new Color(255, 250, 222), true, 0, 0, 220, 36));
        }, 0.18);
        void cache.prepareRoom(keys).catch(() => false).then(ready => {
            if (!this.isValid || this.pendingRoom !== mask) return;
            cancel();
            if (this.activeWorld !== origin || this.worldSwitching) return;
            if (!ready) {
                this.previewTools?.room(room, "失败", Date.now()-began);
                return this.toast("室内资源加载失败，请重新点击建筑");
            }
            const wait = Date.now()-began;
            enter();
            this.previewTools?.room(room, "加载", wait);
        });
        return true;
    }

    onDestroy() {
        this.warmGeneration++;
        this.pendingRoom = undefined;
        this.previewTools?.dispose();
        MainUIScene.disposeSeasonalEffects(this);
    }

    private createBackground() { return MainUIScene.createBackground(this); }
    private createSeasonalEffectLayer() { return MainUIScene.createSeasonalEffectLayer(this); }
    private updateSeasonPresentation(dt: number) { return MainUIScene.updateSeasonPresentation(this, dt); }
    private createTopBar() { return MainUIScene.createTopBar(this); }
    private createCurrencyArea(x?: number, width?: number, height?: number) { return MainUIScene.createCurrencyArea(this, x, width, height); }
    private createCurrencyEntry(parent: Node, icon: string, labelName: string, value: string, y: number, color: Color, iconSize?: number, pillW?: number, iconOffsetY?: number) {
        return MainUIScene.createCurrencyEntry(this, parent, icon, labelName, value, y, color, iconSize, pillW, iconOffsetY);
    }
    private createLandArea() { return MainUIScene.createLandArea(this); }
    private createShovelEntry() { return MainUIScene.createShovelEntry(this); }
    private setShovelMode(active: boolean) { return MainUIScene.setShovelMode(this, active); }
    private switchWorld(target?: 'farm' | 'pasture' | 'workshop', arrived?: () => void) { return MainUIScene.switchWorld(this, target, arrived); }
    private layoutLandArea() { return MainUIScene.layoutLandArea(this); }
    private getLandGridSize(): { width: number; height: number } { return MainUIScene.getLandGridSize(this); }
    private createBottomNav() { return MainUIScene.createBottomNav(this); }
    private createPanels() { return MainUIScene.createPanels(this); }
    private layoutResponsiveFeaturePanels() { return MainUIScene.layoutResponsiveFeaturePanels(this); }
    private pulseShopEntry() { return MainUIScene.pulseShopEntry(this); }
    private createDailySignInEntry() { return MainUIScene.createDailySignInEntry(this); }
    private refreshBoostEntries() { return MainUIScene.refreshBoostEntries(this); }
    private createPanel(title: string, w: number, h: number): Node { return MainUIScene.createPanel(this, title, w, h); }
    private closePanelWithAnimation(panel: Node) { return MainUIScene.closePanelWithAnimation(this, panel); }
    private createDialogRoot() { return MainUIScene.createDialogRoot(this); }
    private createBubbleRoot() { return MainUIScene.createBubbleRoot(this); }

    private refreshLand() { return MainUILand.refreshLand(this); }
    private refreshPasture() { return MainUILand.refreshPasture(this); }
    private refreshPastureSlot(slotId: number) { return MainUILand.refreshPastureSlot(this, slotId); }
    private createPastureTile(slot: LandBlock): Node { return MainUILand.createPastureTile(this, slot); }
    private getPasturePosition(index: number): { x: number; y: number } { return MainUILand.getPasturePosition(this, index); }
    private handlePastureClick(slotId: number) { return MainUILand.handlePastureClick(this, slotId); }
    private openBuildingBubble(slotId: number) { return MainUILand.openBuildingBubble(this, slotId); }
    private closeBuildingBubble() { return MainUILand.closeBuildingBubble(this); }
    private collectAllPastureProducts() { return MainUILand.collectAllPastureProducts(this); }
    private refreshLandBlock(blockId: number, animateStage = false) { return MainUILand.refreshLandBlock(this, blockId, animateStage); }
    private animateUnlockLand(index: number) { return MainUILand.animateUnlockLand(this, index); }
    private animateUnlockPasture(slotId: number) { return MainUILand.animateUnlockPasture(this, slotId); }
    private updateGrowingProgress(blockId: number, progress: number) { return MainUILand.updateGrowingProgress(this, blockId, progress); }
    private createLandTile(block: LandBlock): Node { return MainUILand.createLandTile(this, block); }
    private createLockedTile(index: number): Node { return MainUILand.createLockedTile(this, index); }
    private drawTileBase(tile: Node, color: Color, locked = false) { return MainUILand.drawTileBase(this, tile, color, locked); }
    private drawOccupiedMarker(tile: Node, block: LandBlock) { return MainUILand.drawOccupiedMarker(this, tile, block); }
    private animatePlanting(blockId: number) { return MainUILand.animatePlanting(this, blockId); }
    private getLandPosition(index: number): { x: number; y: number } { return MainUILand.getLandPosition(this, index); }
    private getNextLandUnlockLevel(index: number): number { return MainUILand.getNextLandUnlockLevel(this, index); }
    private handleLandClick(blockId: number) { return MainUILand.handleLandClick(this, blockId); }
    private handleLockedLandClick(index: number) { return MainUILand.handleLockedLandClick(this, index); }
    private harvestAllMatureCrops() { return MainUILand.harvestAllMatureCrops(this); }
    private plantCrop(blockId: number, cropId: string) { return MainUILand.plantCrop(this, blockId, cropId); }
    private plantUniversalSeed(blockId: number) { return MainUILand.plantUniversalSeed(this, blockId); }
    private placeBuilding(blockId: number, buildingId: string) { return MainUILand.placeBuilding(this, blockId, buildingId); }
    private handleOccupiedBuilding(blockId: number) { return MainUILand.handleOccupiedBuilding(this, blockId); }
    private refreshGreenhouseDialog() { return MainUILand.refreshGreenhouseDialog(this); }
    private updateGreenhouseDialogProgress() { return MainUILand.updateGreenhouseDialogProgress(this); }
    private refreshLivestockDialog() { return MainUILand.refreshLivestockDialog(this); }
    private updateLivestockDialogProgress() { return MainUILand.updateLivestockDialogProgress(this); }
    private updateProductionSceneDialog() { return MainUILand.updateProductionSceneDialog(this); }
    private ownedPlantableCrops(): ItemDef[] { return MainUILand.ownedPlantableCrops(this); }
    private openSeedBubble(blockId: number) { return MainUILand.openSeedBubble(this, blockId); }
    private closeSeedBubble() { return MainUILand.closeSeedBubble(this); }

    private showPanel(name: PanelName) { return MainUIPanels.showPanel(this, name); }
    private clearPanelBody(panel: Node): Node { return MainUIPanels.clearPanelBody(this, panel); }
    private renderInventoryPanel() { return MainUIPanels.renderInventoryPanel(this); }
    private refreshInventoryGrid(swap?: InventorySlotSwap) { return MainUIPanels.refreshInventoryGrid(this, swap); }
    private renderShopPanel() { return MainUIPanels.renderShopPanel(this); }
    private renderShopPanelScrollable() { return MainUIPanels.renderShopPanelScrollable(this); }
    private renderCraftPanel() { return MainUIPanels.renderCraftPanel(this); }
    private refreshCraftPanelDynamicSections() { return MainUIPanels.refreshCraftPanelDynamicSections(this); }
    private renderQuestPanel(enterDirection = 0) { return MainUIPanels.renderQuestPanel(this, enterDirection); }
    private renderTaskPanel() { return MainUIPanels.renderTaskPanel(this); }
    private refreshTaskCategoryContent() { return MainUIPanels.refreshTaskCategoryContent(this); }
    private renderDailySignInPanel() { return MainUIPanels.renderDailySignInPanel(this); }
    private renderAchievementPanel() { return MainUIPanels.renderAchievementPanel(this); }
    private refreshAchievementCategoryContent() { return MainUIPanels.refreshAchievementCategoryContent(this); }
    private renderTitlePanel() { return MainUIPanels.renderTitlePanel(this); }
    private buySeed(crop: ItemDef, startWorld?: Vec3) { return MainUIPanels.buySeed(this, crop, startWorld); }
    private getSeedBuyPrice(crop: ItemDef): number { return MainUIPanels.getSeedBuyPrice(this, crop); }
    private startCraft(recipeId: string) { return MainUIPanels.startCraft(this, recipeId); }
    private useInventoryTool(slotIndex: number) { return MainUIPanels.useInventoryTool(this, slotIndex); }
    private useSpecialItem(slotIndex: number) { return MainUIPanels.useSpecialItem(this, slotIndex); }

    private openSellDialog(slotIndex: number) { return MainUIDialogs.openSellDialog(this, slotIndex); }
    private applyEditBoxTextColor(editBox: EditBox, color: Color, placeholderColor: Color) {
        return MainUIDialogs.applyEditBoxTextColor(this, editBox, color, placeholderColor);
    }
    private showDialog(title: string, message: MainUIDialogs.DialogMessage, buttons: MainUIDialogs.DialogButtonOptions[], showMask = true, preserveExisting = false, compactButtons = false) {
        return MainUIDialogs.showDialog(this, title, message, buttons, showMask, preserveExisting, compactButtons);
    }
    private showTitleDialog(category?: 'level' | 'achievement') {
        return MainUIPanels.showTitlePanel(this, category);
    }
    private toast(text: string) { return MainUIDialogs.toast(this, text); }

    private bindEvents() { return MainUIEvents.bindEvents(this); }
    private refreshLevel() { MainUIEvents.refreshLevel(this); }
    private refreshAll() { return MainUIEvents.refreshAll(this); }
    private refreshTopBar() { return MainUIEvents.refreshTopBar(this); }
    private updateCraftProgressViews() { return MainUIEvents.updateCraftProgressViews(this); }

    private makeLabel(text: string, fontSize: number, color: Color, bold: boolean, x: number, y: number, w: number, h: number): Node {
        return createLabel(text, fontSize, color, bold, x, y, w, h);
    }
    private createItemIcon(itemId: string, size: number, trimTransparent = false): Node { return createItemIcon(itemId, size, trimTransparent); }
    private applyUiIcon(name: string, node: Node, tint?: number) { applyUiIcon(name, node, tint); }
    private itemName(itemId: string): string { return getItemDisplayName(itemId); }
    private recipeName(recipe: RecipeDef | undefined): string { return getRecipeDisplayName(recipe); }
    private categoryName(category: ItemCategory): string {
        switch (category) {
            case ItemCategory.CROP: return '农产品';
            case ItemCategory.PROCESSED: return '加工品';
            case ItemCategory.FOOD: return '料理';
            case ItemCategory.BUILDING: return '建筑';
            case ItemCategory.DECORATION: return '装饰';
            case ItemCategory.SPECIAL: return '特殊';
            case ItemCategory.TOOL: return '道具';
            case ItemCategory.AD_REWARD: return '广告';
            default: return '物品';
        }
    }
    private rng(seed: number, offset: number): number { return seededRandom(seed, offset); }
}
