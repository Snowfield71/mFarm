# 美术源文件（不随服务发布）

[项目文档](../docs/README.md) ｜ [图片存放与归档规范](../docs/art/image-storage.md) ｜ [运行时打包](../docs/engineering/runtime-assets.md)

`Server/assets/` 只发布运行时资源。本目录保留还要编辑或用于制作图集的源文件，不在 `/assets` 下。

| 目录 | 内容 | 运行时文件 |
| --- | --- | --- |
| `crops/items/` | 已进入分页图集的单作物三阶段源图、季节派生图和生成清单，沿用物品分类 | `Server/assets/textures/items/CropAtlases/` |
| `buildings/` | 建筑独立原图 | `Server/assets/textures/items/Buildings/item_buildings_sheet.png` |
| [scene-icons](scene-icons/groups.json) | 物品与场景图标原稿，按原始相对路径保存 | `items/Atlases/` 和各 UI 场景图集，运行 `scripts/pack-icons.ps1` 重建 |
| `ui/season-tiles/` | 四季农田和牧场底座原图 | scripts/pack-season-tiles.ps1 按列拆为当季双状态图 |
| `ui/runtime-icons/` | 任务与成就图标及 manifest.json | 任务和成就的三张图集 |
| `ui/ledger/backgrounds/`、`scene-icons/ui/ledger/icons/` | 经营账本底图与入口 | `ui/ledger/` |
| `ui/orders/` | 订单板、标记和角色，套餐原稿放在 meals 子目录 | `ui/orders/` |
| `ui/shop/icons/` | 集市门店与入口原稿，pack-market.ps1 导出图标后用 pack-icons.ps1 合图 | 共用 HUD 图集 |
| `ui/farm/common/` | navigation 存区域路牌，buildings 存蓝图、施工分组和注册表 | HUD 图集及 `ui/farm/common/buildings/` |
| `ui/workshops/` | backgrounds、buildings、plots、rooms、queue 各自维护，animations 下按设备或共用部件归档 | `ui/farm/workshops/` |
| `ui/workshops/grids/` | 设备动作网格及压榨、谷粒共用的底图和白色遮罩。用 scripts/pack-workshop-colors.ps1 重建，配方颜色在 WorkshopPlayer.ts 维护 | 工坊动作及设备待机图集 |
| `ui/task/tabs/` | 任务页签可编辑 SVG | 先导出到 `scene-icons/ui/task/tabs/`，再打入 `ui/task/tabs/task_tabs_sheet.png` |

`ui/interior/legacy/` 保存退休的两张室内图集及各自 JSON，仅供追溯；现行运行时背景维护在 `Server/assets/textures/ui/farm/common/interior_scenes/rooms/`，每间独立 PNG。

`ui/interior/pasture_rooms_master.png` 是八间室内背景的 4 × 2 对齐母图，按同名 JSON 的 752 × 1359 固定格裁回运行时 PNG。标题与右上角 × 由客户端叠加，不画到母图中；水井前沿等遮挡层单独维护。

卡通版源图在 `ui/interior/cartoon/`。从项目根执行 `pwsh -File scripts/pack-cartoon-rooms.ps1`，在 `artifacts/room-live/` 生成对齐母图和 `packed/`（相对运行时 `ui/farm/` 的路径）。脚本沿用现有图集未更改的帧；原始概念图的第二排顺序与母图不同，以 JSON 映射为准。

修改已入图集的作物源稿后，按 `CropStageAtlasConfig.ts` 的页、行同步更新对应运行时图集；仅修改源稿不会改变游戏画面。未进入图集的作物仍从运行时单作物阶段图读取。

磨坊工作帧由 `scripts/WorkshopAtlas.cs` 中的 Mill 绘制。运行 `./scripts/pack-workshop-colors.ps1` 生成 4 格完整磨盘并打包。旧 mill-master.png 仅供造型参考。谷粒由 WorkshopPlayer.ts 按材料配色绘制。详见 [运行时资源](../docs/engineering/runtime-assets.md)。
