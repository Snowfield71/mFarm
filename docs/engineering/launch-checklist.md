# 发布前检查

[文档首页](../README.md) ｜ [开发验收要求](../development-gates.md) ｜ [历史测试明细](../archive/launch-checklist.md)

## 已有自动检查

| 检查 | 覆盖范围 |
|---|---|
| `python scripts/check_repository.py` | 文档入口、路径、链接和清单 |
| `node scripts/gameplay-docs.cjs --check` | 配置与作物、工坊、配方表一致 |
| `tsc --noEmit --skipLibCheck -p Web/tsconfig.json` | 已由 Creator 导入的客户端类型检查 |
| `node scripts/check-playability.cjs` | 新档引导、进度、存档与模拟节点 |
| `node scripts/check-item-loop.cjs` | 原料链、订单换单、背包和重复领取 |
| `node scripts/check-workshop-world.cjs` 和 `node scripts/check-workshop-player.cjs` | 工坊状态、配方播放、生产与领取 |
| `node scripts/version-assets.cjs --check` | 核对前端版本表和服务端发布字节 |
| `node scripts/check-render-work.cjs` | 模拟布局写入、隐藏场景、粒子复用和启动图释放 |
| `cargo test --manifest-path Server/Cargo.toml --bin moefarm-server` | 本地 HTTP 缓存、条件请求、分段响应和错误响应 |
| [资源检查](runtime-assets.md) | 缺图、裁片、HTTP 回环请求与缓存行为 |

检查脚本可在第一个参数接收 TypeScript 模块路径。表中列出的是覆盖范围，发布决定还需要以下实测。

## 待验收

- [ ] 普通新档和旧档各跑一次第一笔面粉订单。中途退出并恢复，确认礼包、铲除、扣料和领奖各执行一次。
- [ ] 依次走完鸡舍购买和放置、首蛋、续约、牛棚挤奶、蜂窝灌瓶、水井提桶。验证到期、移位、拆除拦截和满背包。
- [ ] 七座工坊各完成一轮生产。复核原料不足、队列满、离线完成、单领、全领、连续点击和退回后重进。
- [ ] 对照四季场景和温室。验证换季、时令卡过期、限购、跨季进度与花盆解锁。
- [ ] 记录冷启动、热启动和弱网下的实际请求、传输字节、可操作时间和峰值内存。反复切换房间并等待闲置回收，检查纹理残留和空白帧。
- [ ] 验证退出、切后台、强制结束、存储不足和备份恢复。用实际玩家存档副本验证升级，隔离开发档。
- [ ] 真人试玩记录首日目标理解、重复订单、金币消耗和建筑回本。分开记录模拟值和玩家反馈。
- [ ] 微信体验包核对配置、HTTPS 域名、存储与网络适配、安全区、连续触控、设置、反馈和隐私入口。

每次记录构建版本、设备、测试档位、步骤、预期、实际结果与证据。世界总图和访客系统另见[规划清单](../world-atlas/world-checklist.md)。
