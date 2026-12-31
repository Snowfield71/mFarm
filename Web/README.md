# 萌田农场客户端

[文档首页](../docs/README.md) ｜ [玩法总览](../docs/gameplay/game-design.md) ｜ [技术架构](../docs/engineering/technical-architecture.md)

## 本地预览

1. 按[后端说明](../Server/README.md)启动资源服务。确认本机 3000 端口可访问 `/assets/textures/items/Atlases/harvest/harvest_starter_sheet.png`。
2. 用 Cocos Creator 3.8.8 打开 `Web`，等待导入完成。打开已有主场景，点击预览。
3. 核对浏览器控制台的首屏源图数、加载尝试和逻辑图标。切换工坊和牧场时检查是否按场景请求资源。

## 档位

| 预览入口 | 初始等级 | 金币 | 钻石 | 存档键 |
|---|---:|---:|---:|---|
| 普通新档 | 1 | 300 | 0 | `MoeFarm_Play_v1` |
| Creator 预览带 `profile=dev` | 99 | 10,000,000 | 10,000,000 | `MoeFarm_SaveData` |

已有参数时用 `&profile=dev` 追加。`debug=0` 可隐藏预览调试入口。切换档位不会自动清空旧进度。调试工具的操作会写入当前档。

## 修改后

在仓库根目录运行 `tsc --noEmit --skipLibCheck -p Web/tsconfig.json`。若缺少 `Web/temp/tsconfig.cocos.json`，先让 Creator 完成项目导入。针对具体改动选择[发布检查](../docs/engineering/launch-checklist.md)。
