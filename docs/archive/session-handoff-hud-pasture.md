> 历史快照，仅供追溯。现行规则见[文档首页](../README.md)。

# 萌田农场｜会话交接：货币、兑换与牧场

> 下个会话可直接使用：请先读本文、[项目规则](../../AGENTS.md)、[开发门槛](../development-gates.md) 和 [上线清单](launch-checklist.md) 对应段落。优先处理我最新的验收反馈；没有新反馈时，继续 B6 鸡舍、牛棚生命周期未覆盖项。只修改项目文件和运行必要的脚本，不操作浏览器、不操控桌面，我自己验收。不要重复跑已通过且与改动无关的检查。

## 当前停在哪里

最新三项已写入工作区，逻辑检查已过，**等待玩家视觉验收**，不是待重新实现的需求。若有截图，先对照下表定位，不要重做整个界面。

| 项目 | 已实现及原因 | 玩家重点验收 |
|---|---|---|
| GUI 调级后货币变字号 | 原刷新逻辑按文字实测宽度反算字号，两个余额还共用较小值。现用独立 52×24 文本框、基准 15px，只更新变化的金额，过长时各自缩小。 | 余额不变时 1→6→99→1 级不跳字；单独增加金币，钻石不变；长金额恢复短金额后检查对齐。 |
| 金币不足弹窗 | 保留 10 钻石换 1000 金币、30 换 3500 和“稍后再说”。复用确认、取消图片底板，运行时加字，三个 184×46 按钮竖排，图片和热区一起定位。 | 从商城余额不足触发；核对边距、热区、钻石不足、取消、连点只扣一次。不能把牧场引导的余额不足暂挂逻辑覆盖掉。 |
| 牛身清洁 | 原泥渍像斜向划痕。已重制两张泥渍，缩到 25×21、透明度 155/255，挂到各自牛节点，更新牛棚图集和缓存版本。 | 两头牛静止、移动时泥渍贴合身体，不遮脸、不悬空；清洁后淡出、闪光、重进状态。 |

**广告只是预留接口**：商城读取可选的 ui.rewardedGold（amount、ready、watch）。未就绪隐藏入口；设计为完整观看返回 true 才发奖。没有接入微信 SDK，没有实测广告奖励，不模拟免费发金币。后续接入时补测中断、失败、重复回调和切档。

### 精确入口与证据

代码根目录 [Web/assets/scripts/ui/mainui](../../Web/assets/scripts/ui/mainui/)：

- [MainUIScene.ts](../../Web/assets/scripts/ui/mainui/core/MainUIScene.ts) 的 createCurrencyEntry；[MainUIEvents.ts](../../Web/assets/scripts/ui/mainui/core/MainUIEvents.ts) 的 refreshTopBar。
- [MainUIShopPanel.ts](../../Web/assets/scripts/ui/mainui/panels/MainUIShopPanel.ts) 的 showGoldExchangeDialog。复用 [MainUIDialogs.ts](../../Web/assets/scripts/ui/mainui/core/MainUIDialogs.ts)；最后一轮未全局修改共用弹窗。
- [MainUIBarnRoom.ts](../../Web/assets/scripts/ui/mainui/rooms/MainUIBarnRoom.ts) 的 createCowGroomEffects；[ImageCache.ts](../../Web/assets/scripts/utils/ImageCache.ts)。源图 ArtSource/ui/interior/parts/livestock/barn/groomMudA.png、groomMudB.png；运行图 Server/assets/textures/ui/farm/common/interior_scenes/atlas_barn.png。
- 本轮验证记录（本地记录 `artifacts/hud-balance/verification.txt`）｜泥渍对比，左旧右新，仅合成预览（本地记录 `artifacts/hud-balance/compare.png`）｜修改包（本地记录 `artifacts/hud-balance/modified.zip`）｜差异（本地记录 `artifacts/hud-balance/changes.patch`）｜回滚脚本（本地记录 `artifacts/hud-balance/rollback.py`）。这些产物只覆盖本轮 10 个文件，不是全项目备份。回滚只在临时副本验证，未回退工作区。
- 验证范围：可玩性脚本、物品循环、TypeScript 检查、静态资源审计均通过，缺失 PNG 0。新增回归使用模拟节点和余额刷新片段，验证字号、节点身份、按钮参数、单次扣款和广告入口条件；不等于真实 GUI 点击、设备渲染或视频观看验收。

## 已定稿的行为，避免回退

- 农场新手引导：保留游戏名，小葵对话、流式文字、图片指引、遮罩聚焦；礼包飞入背包，种植、铲除教学、加速、收获、面粉合成、交单、图鉴、任务收尾需连续。不要把图鉴插在合成与交单之间。领取每日奖励后人物归位，关闭任务中心再显示开始游戏。历史视觉要求以玩家反馈为准，勿当作全部真机通过。
- 签到：原卡不动，遮罩中央独立卡片翻转，成功后先盖章、坠星，再撤遮罩。GUI 可调等级、货币、重置签到。只用正式体验地址验收，不分手机和电脑重复测试。
- 牧场：Lv.5 预告、Lv.6 提示和手指指向木牌。商城花 120 金币买鸡舍，关商城→石板→背包选鸡舍→入住→收蛋。缺钱可暂挂，攒够后续接。鸡舍本身不免费；新放置鸡舍、牛棚的首只伙伴赠送。
- 鸡窝不再单独花钱开通，旧档空窝开放但不补发合约。保留站立鸡；雇佣指定鸡入住时其他鸡不能消失。鸡 30 金、牛 60 金，统一 24 小时，到期停产、存量可领，可单只或整栋续约。牛棚空位用带阴影的干草捆，不用虚影或悬浮按钮。
- 鸡蛋基础 5 分钟一枚、5 枚满窝，引导即时首蛋，旧档进度按比例转换。Lv.6 起鸡蛋订单，Lv.6/8/10 对应煎蛋、鸡蛋三明治、蛋挞。参考 直接雇佣（本地记录 `artifacts/hen-direct/verification.txt`）、鸡蛋循环（本地记录 `artifacts/egg-menu/verification.txt`）。代码看 [鸡舍](../../Web/assets/scripts/ui/mainui/rooms/MainUIChickenRoom.ts)、[共用畜牧房间](../../Web/assets/scripts/ui/mainui/rooms/MainUILivestockRooms.ts)、[GameManager](../../Web/assets/scripts/core/GameManager.ts)。

## 接下来按优先级推进

1. 玩家反馈优先。无新反馈时先查清单 B6 表格和已有用例，仅补缺口：鸡舍入住中退出重进、合约到期和待收产物，牛棚乳制品交付、多栋独立性、移位和拆除归属。检查旧档、重复点击、离线跨过合约终点。局部操作用节点身份或刷新次数证明非目标节点稳定。
2. B5 时间和存档已有逻辑模拟，保留旧档迁移和保护，不重建。真机反复切后台、强杀、存储耗尽恢复仍待玩家完成。B6 其余建筑按清单逐项推进，不因首轮生产链通过而整体打勾。
3. C 阶段已有首轮 60 天模拟。优先补算新版雇佣费、鸡蛋产量、订单和加工消耗的净收益与积压，再扩每天登录 1/3/8 次、观察第 1/3/7/14/30/60/90/180 天。跟踪单一最优策略、真人首局与次日、建筑回本、稀有掉落、满级消耗和收集目标。C5～C7 是交接补充目标，以清单实际编号为准。
4. 暂缓大规模资源清理、图集重组、分批加载、微信适配和后端。每阶段更新清单，明确区分逻辑模拟、合成预览与玩家实测。

## 环境和协作

- 项目：C:/Users/qiuhuangzz/Desktop/farm cocos，Cocos Creator 3.8.8，最终微信小游戏；当前纯前端本地存档。[正式体验](http://localhost:7456/) 与 [99 级开发档](http://localhost:7456/?profile=dev) 隔离。不要清空玩家存档。
- 本次整理时 Git HEAD 为 3111ec6，工作区已有大量未提交变更。以当前文件为准，禁止覆盖其他改动，不要直接重放补丁或全量回滚。未确认本轮已提交或推送，用户明确要求后再处理 Git。
- 室内场景先读 [室内 Skill](../../skills/moefarm-indoor-scenes/SKILL.md)，人物分层先读 [人物 Skill](../../skills/moefarm-avatar-assembly/SKILL.md)。尽量复用现有素材和脚本；不全仓扫描、不重复汇报。
- 按改动选择命令，在项目根目录 PowerShell 执行；NODE_PATH 为上次本机路径，仅在脚本找不到 TypeScript 时使用：

~~~powershell
$env:NODE_PATH="C:/Users/qiuhuangzz/AppData/Local/pnpm/global/5/.pnpm/typescript@5.8.3/node_modules"
node scripts/check-playability.cjs
node scripts/check-item-loop.cjs
tsc --noEmit --skipLibCheck -p Web/tsconfig.json
python Server/tools/audit_static_assets.py
~~~
