# 萌田农场（Moefarm）

[![CI](https://github.com/Snowfield71/mFarm/actions/workflows/ci.yml/badge.svg)](https://github.com/Snowfield71/mFarm/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**[项目文档首页](docs/README.md)** ｜ [玩法总览](docs/gameplay/game-design.md) ｜ [客户端](Web/README.md) ｜ [服务端](Server/README.md)

萌田农场是竖屏经营游戏。玩家在农场种植作物，在牧场经营建筑，到七座工坊加工，再通过订单或出售获得金币。底部入口依次为背包、集市、任务和订单。

## 快速开始

1. 按[服务端说明](Server/README.md)配置 MySQL 和本地环境，在 `Server` 目录运行 `cargo run`。
2. 使用 Cocos Creator 3.8.8 打开 `Web`，导入完成后预览主场景。普通档从 1 级开始，详见[客户端档位](Web/README.md)。
3. 开发前阅读[协作规则](AGENTS.md)。从仓库根目录运行 `python scripts/check_repository.py` 检查结构和链接。完整检查用 `.\scripts\check.ps1` 或 `bash scripts/check.sh`。

## 目录用途

| 位置 | 用途 | 清理原则 |
|---|---|---|
| [Web](Web/) | Cocos 客户端和工程配置 | 保留场景、源码、资源及元数据 |
| [Server](Server/) | Rust 后端、数据库迁移及运行时图片 | 调整资源后运行严格审计 |
| [ArtSource](ArtSource/README.md) | 可编辑原稿、工坊网格、作物和图标清单 | 打包输入，不随游戏发布 |
| [scripts](scripts/) | 构建、检查、图集与文档生成 | CI 和本地开发共用 |
| [docs](docs/README.md) | 当前规则、规划、历史记录 | 从文档首页进入 |
| [skills](skills/) | 室内与角色专项制作规则 | 保留工具识别的原路径 |
| `artifacts/` | 本地验证、回滚材料与历史样本 | Git 忽略，按用途清理。先保留独有的原稿、补丁和验收证据 |
| `原型图/` | 本地大型参考图 | Git 忽略，不参与运行时加载 |

## 参与贡献

提交 Issue 或 Pull Request 前，请阅读 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)。安全问题请按 [`SECURITY.md`](SECURITY.md) 的流程私下报告。

## 许可证

项目代码以 [MIT License](LICENSE) 发布。第三方素材及其授权以资源目录内的声明为准；贡献者应确保提交内容具有可再分发权利。
