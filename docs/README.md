# 萌田农场文档首页

[返回项目](../README.md) ｜ [启动客户端](../Web/README.md) ｜ [启动服务端](../Server/README.md)

## 按问题查找

| 想了解什么 | 从这里开始 |
|---|---|
| 新手第一单、场景切换、工坊排队和订单 | [玩法总览](gameplay/game-design.md) |
| 作物能在哪一季种、需要多久 | [四季与作物表](gameplay/season-system.md) |
| 哪座工坊能制作、材料和成本是多少 | [工坊与配方表](gameplay/items-and-recipes.md) |
| 牧场雇佣、花蜜、温室、仓库、住宅和水井 | [八间室内玩法](gameplay/indoor-gameplay.md) |
| 数据存在哪里、改功能该找哪个模块 | [技术架构](engineering/technical-architecture.md) |
| 图片归哪个目录、原稿与图集如何同步 | [图片存放与归档规范](art/image-storage.md) |
| 新界面用什么布局、颜色、控件和交互 | [界面设计与复用规范](art/ui-patterns.md) |
| 哪些素材可以清理、如何重打图集和测量加载 | [资源管线](engineering/runtime-assets.md) ｜ [美术原稿](../ArtSource/README.md) |
| 开发改动要验证什么 | [开发硬性要求](development-gates.md) ｜ [发布检查](engineering/launch-checklist.md) |
| 如何复用美术和校验画面 | [美术入口](art/art-design.md) ｜ [建筑外观](house-design-skill.md) ｜ [采光对照](interior-lighting.md) |

## 规划与历史

[世界地图与访客设计](world-atlas/world-design.md)、[空间母版](world-atlas/README.md) 和[接入进度](world-atlas/world-checklist.md)用于后续规划。三区路牌切换已经实现，世界总图与访客服务仍待接入。

[历史归档](archive/README.md)保留旧版设计、专题测试和交接记录。查当前行为请用上表。

## 维护方式

玩法变更时同步修改对应主题。改动种子或配方后在仓库根目录运行 `node scripts/gameplay-docs.cjs`，也可在脚本名后传入 TypeScript 模块路径。提交前加 `--check` 核对，再运行 `python scripts/check_repository.py` 检查链接。原料表和配方表由脚本生成，需修改说明文字时同步调整生成脚本。代码与旧记录冲突时，先查当前分支的配置和调用点。
