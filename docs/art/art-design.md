# 美术制作入口

[文档首页](../README.md) ｜ [原稿目录](../../ArtSource/README.md) ｜ [打包与资源检查](../engineering/runtime-assets.md)

## 先选母版

界面先查[界面设计与复用规范](ui-patterns.md)，沿用相应的组件、资源和配色。图片制作和迁移先查[图片存放与归档规范](image-storage.md)。

| 任务 | 制作依据 | 首个验收样本 |
|---|---|---|
| 牧场建筑外观 | [建筑设计约定](../house-design-skill.md) | 72 px 同屏检查轮廓、视角和接地点 |
| 室内及交互 | [室内制作规则](../../skills/moefarm-indoor-scenes/SKILL.md)、[采光对照](../interior-lighting.md)、[玩法分工](../gameplay/indoor-gameplay.md) | 752×1359 原始坐标，336×602 验收实际遮挡和热区 |
| 主界面角色 | [人物分层与换装](../../skills/moefarm-avatar-assembly/SKILL.md) | 先回装首帧，再制作其他动作和服装 |
| 工坊 | [建筑外观原稿](../../ArtSource/ui/workshops/exteriors.md)、[设备与动画图集](../engineering/runtime-assets.md) | 房间背景、待机、工作帧、成品桌分别核对 |
| 作物和物品 | [作物清单](../gameplay/season-system.md)、[物品配置](../../Web/assets/scripts/config/ItemConfig.ts) | 对比三个生长阶段的根部锚点、透明边缘和邻帧 |
| 界面按钮 | [开发硬性要求](../development-gates.md) | 复用无字皮肤并在运行时加字，检查最长文案和按压态 |

画面沿用暖色手绘、深棕细轮廓、左上方光照和柔和材质。先用现有画面在游戏显示尺寸下比对。保留原稿和已通过的样本，确认比例、轮廓、脚点及亮暗背景边缘后再扩展同组资源。

## 交付

原稿归入 `ArtSource`，运行时图片进入 `Server/assets/textures`，可再生成的本地对照放入 `artifacts`。修改文件名或裁片时同时更新映射、工具和审计。交付标明合成预览、逻辑模拟、浏览器或真机验证的实际范围。

旧提示词和历史图片说明保存在[美术历史稿](../archive/art-design.md)。其中的旧目录、整张室内母图加载方式和控件布局已被现行规则替代。
