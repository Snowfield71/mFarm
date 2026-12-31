# 图片存放与归档规范

[文档首页](../README.md) ｜ [界面设计规范](ui-patterns.md) ｜ [原稿清单](../../ArtSource/README.md) ｜ [资源管线](../engineering/runtime-assets.md)

新增、替换、移动或删除图片时使用本页。**先确定图片归哪个功能维护，再确定制作阶段和打包方式。** 图片出现在哪个页面、由哪个入口打开，都不能单独决定它的归属。

## 1. 确定功能归属

1. 找到实际使用图片的面板、场景或物品，以及控制它显示和更新的代码。查看 [ImageCache.ts](../../Web/assets/scripts/utils/ImageCache.ts) 中的逻辑键、图集和裁片。先查已有素材能否复用。
2. 只有一个功能维护时，放到该功能的目录。主界面打开账本，账本入口仍归账本。套餐含工坊食物，整份套餐插画仍归订单。
3. 多处展示同一物品时，复用物品键。多个功能共用同一套控件时，才归入相应范围的 common。只在农场、牧场和工坊之间共用的资源用 farm/common，全局控件用 ui/common。
4. 一个功能有多种用途时，沿用同目录已有的 backgrounds、icons、dialogs、tabs、rooms、animations 等子目录。新功能没有合适位置时创建有明确用途的目录，并在下表登记。禁止用 misc、temp、new 或随手选一个大目录作为长期存放位置。

## 2. 区分原稿、发布图和预览

| 文件 | 放在哪里 | 如何使用 |
| --- | --- | --- |
| 可编辑母图、分层素材、动画网格 | `ArtSource/ui/<功能>/<用途>/` | 保留制作依据。工坊设备网格沿用 workshops/grids，分设备原稿在 workshops/animations 下 |
| 场景图标裁片 | `ArtSource/scene-icons/ui/` 下按功能存放 | 在 [groups.json](../../ArtSource/scene-icons/groups.json) 登记。键是发布图集路径，数组成员是原稿路径，不含扩展名 |
| 任务与成就图标 | `ArtSource/ui/runtime-icons/` 下按功能存放 | 以 [manifest.json](../../ArtSource/ui/runtime-icons/manifest.json) 的键和顺序重建图集，替换旧图时同时更新原稿 |
| 作物、建筑和角色原稿 | `ArtSource/crops/`、`ArtSource/buildings/`、`ArtSource/avatar/` | 按各自管线维护，见原稿清单 |
| 客户端实际加载的图片 | `Server/assets/textures/` | 只放运行时需要的正式图片。图集已经包含的裁片不再单独发布 |
| 比对图、临时合成、调试输出 | `artifacts/` 下按功能存放 | 用作文档依据的定稿可放到 docs/art 并从文档链接，预览不进入发布目录 |

原稿和发布图可以因打包而有不同的目录。比如集市入口原稿归 shop/icons，运行时随 HUD 图集加载。不要为追求目录一致拆开已有的共用图集。

## 3. 发布目录速查

以下路径相对 `Server/assets/textures/`。同一行列出多个目录时，按用途依次对应。

| 功能 | 目录 | 边界 |
| --- | --- | --- |
| 背包、图鉴、集市 | `ui/inventory/`、`ui/catalog/`、`ui/shop/` | 出售弹窗归 inventory/dialogs，图鉴卡片归 catalog，集市分类图标归 shop/icons |
| 经营账本 | `ui/ledger/` | 背景进 backgrounds，入口和概览图标进 icons |
| 农场订单 | `ui/orders/` | 订单板和含书签的部件图集归 orders，整份套餐图集进 meals |
| 成就与勋章墙 | `ui/achievement/` | 成就图标进 icons，勋章墙、槽位和勋章进 medal_wall |
| 任务、签到、教程 | `ui/task/`、`ui/signin/`、`ui/guide/` | 任务专属页签进 task/tabs，签到卡进 signin/cards，跨功能奖励特效归 common/status/rewards |
| 通用控件 | `ui/common/` | 页签、面板、按钮、季节图标分别进 tabs、panels、buttons、seasons |
| 农场、牧场、工坊 | `ui/farm/home/`、`ui/farm/pasture/`、`ui/farm/workshops/` | 区域背景、地块和操作图按场景归档。工坊室内、设备动画、生产队列分别进 rooms、animations、queue |
| 共用建筑 | `ui/farm/common/` | 蓝图进 buildings，施工帧进 buildings/construction，升级星星和箭头进 buildings/upgrade，八间原有室内场景按建筑放入 interior_scenes |
| 物品与作物生长 | `items/Atlases/`、`items/CropAtlases/` | 种子、收成、加工品等复用物品图集。生长阶段按现有季节和分页规则维护 |

## 4. 命名、打包和迁移

- 新文件优先使用小写英文和下划线，名称说明对象与用途，例如 `icon_ledger.png`、`ledger_summary.png`。同组状态、季节、帧号沿用现有顺序。保留已有动态编号、大小写和脚本约定。
- 大背景按场景独立加载。同屏、同生命周期的小图优先加入现有图集。先检查裁片透明边、相邻帧间距和目标尺寸，再决定是否新增图集。
- 新版替换旧版时，保证从原稿重打能恢复当前效果。不要只覆盖发布图。需要追溯的旧稿放所属功能的 retired 或 legacy，移出活动清单。
- 移动前列出旧路径、新路径、逻辑键、生成脚本和使用方。仅调整目录时保持逻辑键与裁片坐标稳定。检查字符串拼接、季节路径、预加载、预览脚本和测试，不能只按完整文件名搜索。
- 同步更新分组表、生成脚本的输入与输出、资源映射和文档。生成区由相应脚本维护。验证新路径后再移除旧副本和已空目录。

## 5. 提交前检查

从项目根目录执行。图片或路径变化时先更新版本表，再检查。

```powershell
node scripts/version-assets.cjs
node scripts/version-assets.cjs --check
python Server/tools/audit_static_assets.py --strict
```

改动场景图标时运行 `python scripts/check-icon-atlas.py`。改动任务、成就、工坊或施工图集时运行 `python scripts/check-runtime-atlas.py`。打包步骤和依赖见[资源管线](../engineering/runtime-assets.md)。

缺图、无引用发布图和命名规则已识别的归属错误均须为 0。严格审计只覆盖已登记的名称模式，新类别要人工核对所属功能，必要时补充 [misplaced_ui_images](../../Server/tools/audit_static_assets.py)。首次打开和再次进入受影响页面，检查显示、错帧、按压和复用情况。记录实际跑过的检查。
