# 美术源文件（不随服务发布）

`Server/assets/` 只发布运行时资源。本目录保留还要编辑或用于制作图集的源文件，不在 `/assets` 下。

| 目录 | 内容 | 运行时文件 |
| --- | --- | --- |
| `crops/items/` | 已进入分页图集的单作物三阶段源图、季节派生图和生成清单，沿用物品分类 | `Server/assets/textures/items/CropAtlases/` |
| `buildings/` | 建筑独立原图 | `Server/assets/textures/items/Buildings/item_buildings_sheet.png` |
| `ui/task/tabs/` | 任务页签可编辑 SVG | `Server/assets/textures/ui/task/tabs/` 中的 PNG |

`ui/interior/legacy/` 保存退休的两张室内图集及各自 JSON，仅供追溯；现行运行时背景维护在 `Server/assets/textures/ui/farm/common/interior_scenes/rooms/`，每间独立 PNG。

`ui/interior/pasture_rooms_master.png` 是八间室内背景的 4 × 2 对齐母图，按同名 JSON 的 752 × 1359 固定格裁回运行时 PNG。标题与右上角 × 由客户端叠加，不画到母图中；水井前沿等遮挡层单独维护。

卡通版源图在 `ui/interior/cartoon/`。从项目根执行 `pwsh -File scripts/pack-cartoon-rooms.ps1`，在 `artifacts/room-live/` 生成对齐母图和 `packed/`（相对运行时 `ui/farm/` 的路径）。脚本沿用现有图集未更改的帧；原始概念图的第二排顺序与母图不同，以 JSON 映射为准。

修改已入图集的作物源稿后，按 `CropStageAtlasConfig.ts` 的页、行同步更新对应运行时图集；仅修改源稿不会改变游戏画面。未进入图集的作物仍从运行时单作物阶段图读取。
