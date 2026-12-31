# 客户端、存档与服务端

[文档首页](../README.md) ｜ [客户端启动](../../Web/README.md) ｜ [后端启动与接口](../../Server/README.md) ｜ [资源管线](runtime-assets.md)

## 从入口找到代码

客户端使用 Cocos Creator 3.8.8 和 TypeScript，竖屏设计尺寸为 360×640，室内弹窗按 336×602 验收。以下路径以 [Web/assets/scripts](../../Web/assets/scripts/) 为根。

| 问题 | 首先查看 | 关键边界 |
|---|---|---|
| 启动或换档 | [GameConfig](../../Web/assets/scripts/config/GameConfig.ts)、[GameManager](../../Web/assets/scripts/core/GameManager.ts) | 选择档位，恢复进度，准备首屏，再创建主界面 |
| 读写和恢复 | [DataManager](../../Web/assets/scripts/core/DataManager.ts) | 当前存档、上一个有效版本和恢复提示 |
| 场景入口 | [MainUIScene](../../Web/assets/scripts/ui/mainui/core/MainUIScene.ts) | 三区切换，底栏映射为 inventory、shop、task、orders |
| 地块与牧场 | [LandSystem](../../Web/assets/scripts/systems/LandSystem.ts) | 田地、牧场位置、合约、温室与建筑状态 |
| 生产与领取 | [CraftSystem](../../Web/assets/scripts/systems/CraftSystem.ts)、[工坊面板](../../Web/assets/scripts/ui/mainui/panels/MainUICraftPanel.ts) | 开工检查、工坊归属、绝对时间和整批容量校验 |
| 背包与订单 | [InventorySystem](../../Web/assets/scripts/systems/InventorySystem.ts)、[订单面板](../../Web/assets/scripts/ui/mainui/panels/MainUIOrderPanel.ts) | 背包负责库存，GameManager 管理订单编号、历史和结算 |
| 图片异常 | [ImageCache](../../Web/assets/scripts/utils/ImageCache.ts)、[UIWidgetFactory](../../Web/assets/scripts/ui/utils/UIWidgetFactory.ts) | URL 去重、裁片、加载队列、过期回调和闲置释放 |

## 存档检查

普通档使用 `MoeFarm_Play_v1`。只有 Creator 预览且地址带 `profile=dev` 时才使用 `MoeFarm_SaveData`。本地存储按档位保留 `:previous` 备份。当前档读取异常时先核查恢复提示及备份，避免直接清空。

订单使用 `farmOrders`，兼容旧的 `farmOrder`。工坊保留 `ownedWorkshopIds`、`activeCrafts`、`nextCraftId` 和旧容量相关字段。新作业上限由 `CraftSystem.QUEUE_LIMIT` 判断。旧字段不能用来推断当前并行数。订单号、生产作业号和建筑槽位分别标识各自对象。

## 联调边界

Rust/Axum 后端使用 MySQL，静态图片由 `/assets` 提供。客户端通过 [ServerConfig](../../Web/assets/scripts/utils/ServerConfig.ts) 解析资源地址，可由 `__MOEFARM_SERVER_URL__` 覆盖。当前经营和订单仍在客户端结算。服务端已有登录、存档、排行榜等路由，完整联机同步、访客权限和远端订单结算需另外验收。

局部交互沿用已有节点。回归时记录变更前后的非目标节点、选择和滚动位置。图集与图片加载的复验步骤见[运行时资源](runtime-assets.md)。
