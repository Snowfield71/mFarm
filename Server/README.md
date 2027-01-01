# 萌田农场 - 后端服务

[项目文档](../docs/README.md) ｜ [客户端预览](../Web/README.md) ｜ [资源管线](../docs/engineering/runtime-assets.md)

## 独立部署后端

前后端共用主分支。微信开发者工具导入 Web 的构建结果，服务器只构建 Server 目录。镜像包含 API 和 assets/textures。只改 Web 时无需更新服务。调整图集时，先发布兼容的服务端资源，验证图片后再发布客户端。替换同名图集前须确认旧客户端仍能使用原有裁切坐标。

准备外部 MySQL 和空数据库 moefarm，使用能建表和读写该库的专用账号。容器里的 127.0.0.1 指向容器本身，DATABASE_URL 需使用容器可访问的数据库地址。服务启动时执行内置建表脚本。升级前备份数据库。

在部署主机将 DATABASE_URL、JWT_SECRET、WX_APP_ID、WX_APP_SECRET 写入仓库外的 /etc/moefarm/server.env，按 .env.example 的变量名填写，限制为部署用户可读。JWT_SECRET 使用至少 32 字节随机值。发布构建会拒绝缺失的微信配置。不要把真实配置写进 Dockerfile、构建参数或 Git。

在仓库根目录执行以下命令。使用已审核提交的版本号保留可回滚镜像。

```sh
export FARM_VERSION=$(git rev-parse --short=12 HEAD)
docker compose --env-file /etc/moefarm/server.env -f Server/compose.yaml up -d --build --wait
curl -fsS http://127.0.0.1:3000/api/health
curl -fsS http://127.0.0.1:3000/assets/textures/ui/common/tabs/three_sections.png | cmp - Server/assets/textures/ui/common/tabs/three_sections.png
```

默认只监听主机回环端口 3000。由同机 HTTPS 反向代理转发 /api/ 和 /assets/，保留路径和版本查询参数。微信端需另外配置可访问的 HTTPS 地址和合法域名。验证登录、读档和图片加载后再切流。

回滚时将 FARM_VERSION 设为主机已保留的旧镜像标签，执行相同的 up 命令并把 --build 改为 --no-build。数据库不会自动回滚。

GitHub 的 Server image smoke test 在后端相关 PR、指定分支变更或手动运行时，用临时 MySQL 验证镜像、建表、健康检查和图片内容。该检查不发布镜像，不连接正式微信账号。

## 快速启动

以下命令在 `Server` 目录执行。已有 `.env` 时直接编辑，跳过复制步骤。

```bash
# 1. 配置环境变量
cp .env.example .env
# 编辑 .env，填写 MySQL DATABASE_URL、JWT_SECRET 和微信配置

# 2. 在 MySQL 中创建数据库
# CREATE DATABASE moefarm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

# 3. 运行
cargo run
```

启动后自动：
- 连接 MySQL 并执行数据库迁移
- 监听 `http://localhost:3000`
- 提供 API 接口和静态资源

当前阶段不强制依赖 Redis。玩家规模和并发较低时，MySQL 足以承担登录数据、存档与排行榜；后续需要登录会话集中管理、排行榜热点缓存、广告计数限流、分布式锁或多实例部署时再接入 Redis。

## API 文档

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/wx_login` | 微信登录 |
| POST | `/api/auth/refresh` | 刷新登录令牌 |
| POST | `/api/game/save` | 保存存档 |
| GET | `/api/game/load` | 读取存档 |
| POST | `/api/game/clear` | 清除存档 |
| GET | `/api/leaderboard` | 排行榜 |
| POST | `/api/leaderboard/update` | 更新排行榜成绩 |
| POST | `/api/ad/record` | 记录广告 |
| GET | `/api/ad/status` | 查询广告次数状态 |
| POST | `/api/share` | 记录分享 |
| GET | `/api/daily/check` | 查询每日状态 |
| GET | `/api/health` | 健康检查 |

分享和排行榜以微信登录取得稳定玩家身份为前置。广告接口保留服务端能力，客户端上线前另行验收。

## 静态资源目录

- `assets/textures/items/`：运行时物品、建筑图集和作物分页图集。
- `assets/textures/ui/`：运行时界面和头像资源。
- `../ArtSource/`：仅供美术编辑和图集制作，不由 `/assets` 发布。
- `tools/`：资源生成和审计；提交前运行 `python Server/tools/audit_static_assets.py --strict`（仓库根目录）。

## 图片访问

```
http://localhost:3000/assets/textures/items/Atlases/harvest/harvest_starter_sheet.png
http://localhost:3000/assets/textures/items/Atlases/seeds/seeds_starter_sheet.png
http://localhost:3000/assets/textures/items/Atlases/production/bakery_sheet.png
http://localhost:3000/assets/textures/items/Atlases/production/mill_sheet.png
```
