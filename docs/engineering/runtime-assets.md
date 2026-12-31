# 运行时图片与工坊图集

[文档首页](../README.md) ｜ [原稿清单](../../ArtSource/README.md) ｜ [发布检查](launch-checklist.md)

## 发布图目录与室内加载

按[图片存放与归档规范](../art/image-storage.md)确定目录。新增图集时同步更新 ImageCache.ts、打包输出和版本表。仅调整图集发布位置时只改分组表的发布键。迁移原稿时同步修改分组成员和对应的逻辑路径引用。

| 相对 Server/assets/textures 的目录 | 用途 |
|---|---|
| ui/farm/home | backgrounds 四季背景、fields 田块、crops 作物气泡、entries 入口 |
| ui/farm/pasture | backgrounds 背景、pads 底座、actions 操作 |
| ui/farm/common/interior_scenes | 按八种建筑归档，每个子目录包含房间背景和部件图集 |
| ui/farm/workshops | backgrounds、plots、buildings、rooms、animations、queue 分别存放区域背景、地块、工坊外观、室内、动作和队列 |
| ui/farm/common/buildings | 牧场与工坊共用蓝图，construction 按建筑存放施工帧 |
| ui/orders | 订单板与标记部件，meals 存套餐图集 |
| ui/ledger | backgrounds 存账本底图，icons 存入口与概览 |
| ui/signin、ui/guide、ui/task | 签到卡、教程与任务专属图片分别归档 |
| ui/inventory | categories 存背包分类，dialogs 存出售弹窗图集 |
| items/Atlases | seeds 种子、harvest 收成、production 加工与牧场产物、supplies 道具与装饰 |
| items/CropAtlases | base 和四季各自分页 |
| ui/common | hud、tabs、buttons、navigation、panels 及按功能拆分的 status |

地图切换完毕后依次预取已放置或已拥有的建筑基础图片。进入房间时检查背景、设施、交互图集和正在生产的动画。冷缓存保留当前界面，点按可取消。缓存已就绪时直接进入。加载失败保留原场景，重新点击可以重试。切换配方的前进和返回记录在成功进入后更新。装饰、配方物品和未开工动画仍可按需加载。

## 目录与保留理由

- `Server/assets/textures/ui/<功能>/<用途>` 存放界面图。任务和成就的 32 张独立图迁至 `ArtSource/ui/runtime-icons`，清单按原逻辑键登记。客户端使用三张 `<功能>_<用途>_sheet.png`，减少 29 个路径。留一像素边缘扩展和一像素隔离。
- `Server/assets/textures/ui/farm/workshops` 存放工坊场景和动作。房间保留 752×1359 独立背景。磨坊停机显示背景，其余六间复用新增的 `equipment_idle_sheet.png`。生产时按配方选择动作、双盘或着色层。房间标题、关闭按钮、遮挡和操作热区沿用原配置。
- `ArtSource/ui/workshops/grids` 保留设备原网格和分层网格供重新打包及坐标对照。裁片元数据依次为 x、y、宽、高、左留白、上留白。裁掉完全透明边缘后用原尺寸和中心偏移复位，未删除逻辑时间点。工坊播放器和游戏共享裁片表。
- 物品图标、季节头像与各场景控件的原图保存在 [ArtSource/scene-icons](../../ArtSource/scene-icons/)。原逻辑路径继续作为索引，运行时只下载图集。工坊和地图离线工具直接读原稿，游戏内调试播放器读取图集裁片。
- 已检查目录元数据 UUID 和源码引用，清理空目录 `Web/assets/scripts/entities` 及配套 meta。未调整项目生成目录或第三方依赖。

## 按场景打包

[分组清单](../../ArtSource/scene-icons/groups.json)的键是发布路径，值为原稿路径列表，均省略 PNG 扩展名。每张图只属于一组。物品别名及 UI 引用同一原图时复用裁片。

| 用途 | 图集数 | 分组原则 |
|---|---:|---|
| 种子和收获物 | 10 | 起步作物和四组时令作物，种子与收获物分开。多季作物只存一份，分组不改变播种条件 |
| 生产和原料 | 8 | 磨坊、烘焙、甜品、厨房主食、汤品、饮品、牧场乳品和果酱原料 |
| 其他物品 | 4 | 道具、特殊奖励、装饰、花卉 |
| 公共界面 | 5 | 首屏入口、按钮、教学标记、季节头像、跨面板页签 |
| 场景操作 | 3 | 牧场操作、畜禽交互、工坊排队编号 |
| 面板 | 6 | 背包分类、出售弹窗、商店季节、任务奖励、称号、勋章墙 |

每张图集边长不超过 2048 像素。裁片按原图尺寸存储，边缘向外复制 1 像素并留 1 像素透明间隔。图片内容版本用于 URL 缓存更新。换季大背景、单间房屋、独立大面板、原有专用动画和客户端本地加载画面继续按原流程加载。

修改原图时保留其路径。在根目录用 PowerShell 7 运行 [pack-icons.ps1](../../scripts/pack-icons.ps1)，脚本会生成图集、更新 ImageCache.ts 中的 SCENE ICONS 区段、压缩并逐帧比对。新增图标还需登记物品或 UI 逻辑键。修改分组时先核查审计报告，再清理被替换的旧图集。

## 当前发布与加载性能

- 当前有 175 条运行时 PNG 路径。原四季田块和牧场底座两张合图迁入 ArtSource/ui/season-tiles，按季节拆成八张 512×1024 图。每张保留开放和锁定两行。单场景当季地块按 RGBA8 估算从 8 MiB 降到 2 MiB，不计 mipmap。已无调用且缺文件的旧 workshopTown 登记已去除。
- 首屏按季节选择背景和田块。四季预加载计划均为 9 张、83 个逻辑图标，春夏秋冬对应文件总量为 3,404,375、3,506,536、3,421,070、3,428,976 字节。冬季回环 HTTP 测试记录 9 次 GET，之前为 4,790,296 字节。本次统计不包括引擎、网页启动图、本地装饰、存档恢复和揭幕后请求。
- 预览和发布模板先显示内嵌缩略图。启动图解码后按 naturalWidth 和 naturalHeight 复制到独立画布，Cocos 只管理画布纹理，不能直接接管受 CSS 缩放的网页图片。无 DOM、图片未就绪或无法创建画布时走本地加载。完整加载画面首次绘制后至少展示 1.4 秒，网络等待与展示时间重叠。隐藏牧场跳过地块创建，换场景通过解锁检查后在云幕进入时请求目标背景及地块。
- 浏览器部署时可在模板预连接脚本前设置 window.__MOEFARM_ASSET_URL__，值为静态域名根地址，不带 /assets。未设置时沿用 API 服务地址。API 地址仍使用 window.__MOEFARM_SERVER_URL__。跨域静态服务须允许匿名跨域读取，保留 Timing-Allow-Origin 和 Range。CDN 缓存键必须包含 v 参数。
- 改动发布资源后在根目录运行 node scripts/version-assets.cjs，再运行 node scripts/version-assets.cjs --check，随后重新构建 Web。启动 Rust 后端时会一次性读取静态文件生成内容索引。部署应先更新静态目录并重启服务，再切换前端。版本与修改时间匹配时缓存一年，旧版或无版本 URL 要求重新验证，失败响应禁止存储。旧版客户端还在线时，发布端应保留其引用的原路径直到客户端更新。
- Rust 的 Range 检查使用测试字节验证 206 部分响应，不涉及音乐解码。当前发布目录没有音频。线上实际性能按发布清单实测，浏览器缓存命中和回环进程内复用分别记录。

## 加载口径

进度条统计 4 个本地装饰资源和按 URL 去重的首屏源图，图标数仅统计这批远程源图准备的逻辑键。工坊入口箭头常驻，场景和设备按需加载。揭幕日志另外记录加载尝试及浏览器已完成的 Resource Timing 条目。浏览器记录可能包含缓存命中，不等于服务器收到的请求数。失败回退也可能增加尝试次数。

每 15 秒检查一次临时纹理，连续闲置 60 秒后清理。仍绑定在有效 Sprite 上的图集会保留，含暂时隐藏的界面。物品图集、作物阶段、房间、工坊、成就、任务、图鉴和商店使用此策略。

## 工坊配方换色

- 鲜饮小屋三色果汁、果酱锅及勺子五种颜色共用各自动作。设备和高光放在底图，白色遮罩与底图同图集。运行时复用子节点，通过 Sprite.color 着色。每个需要换色的部件增加一个精灵。
- 新配方只改 WorkshopPlayer.ts 的 workshopTint 或 sauceLayer 及对应配方映射。外形、遮挡或节奏不同的动作继续独立维护。原稿变化后运行 ./scripts/pack-workshop-colors.ps1，重建压榨、磨盘、厨房和加工部件并重新打包。单独 pack-runtime.ps1 从源图和现有网格提取部件并打包。
- 鲜饮小屋的部件 7、9、11、13、15、17、19、21、23、26 各自紧跟一张着色遮罩。第 10 到 22 帧让水柱与出液口重叠 3 个源像素，第 23 帧仅保留落入杯中的尾流。逻辑姿态 32 为待机，33–35 为空压。加工部件逻辑编号 12、17 分别为锅内液体和勺子，13、18 为对应遮罩。已停机的压榨机使用共用待机图集。
- 换色阶段基线（关键帧调整前）共 6 张降至 3 张，4,577,918 → 1,921,855 字节。全部同时解码的 RGBA8 理论占用 78.86 → 30.32 MiB。单一配方的加载量和设备峰值需单独测量。当时全项目运行时 PNG 路径为 155 条。
- 本地保留旧图时可用 python scripts/check-tint-reference.py 与 artifacts/tint-baseline 对照。常规图集审计无需旧版。preview-runtime.ps1 生成 press-colors.png 供三色合成对照。

## 场景图集验收（换色前）

- 205 张独立图片合成 36 张图集，字节数从 14,159,034 降至 13,660,091。运行时 PNG 路径从 328 条降至 159 条，共 137,595,531 字节。缺图、未引用图、空目录均为 0。
- 冬季首屏本地 HTTP 回环测试仍准备 89 个逻辑图标，冷缓存请求从 23 次降至 9 次，共 4,790,296 字节。热缓存重复加载新增 0 次。单独加载本批全部图标共 36 次 GET。
- 全部裁片逐像素比对、边缘隔离和尺寸检查通过。背包分类 27、29、31 像素及队列编号 18 像素合成前后相同。使用模拟引擎对象，未覆盖 Cocos 实机。

## 前一轮工坊与启动优化记录

- 运行时 PNG 从 356 条路径、144055159 字节变为 328 条、138094474 字节。缺图、未引用图、空资源目录均为 0。
- 冬季预加载在本地回环 HTTP 服务上完成 23 次 GET，共 4852177 字节，89 个逻辑图标，热缓存新增 0 次。这里使用模拟的引擎对象，不含存档驱动的后续请求。
- 工坊动作加待机图从 11805485 字节降至 8701279 字节。458 个时间点引用 435 个独立画面。全部图集按 RGBA8 估算从 235.7 MiB 降至 139.4 MiB，不代表设备峰值。
- 七间工坊各一张 336×602 合成对照见 `artifacts/atlas-review/workshop_0.png` 至 `workshop_6.png`。每张从左至右为原网格、运行时部件合成、待机。甜品小屋中列演示双份。像素比对针对打包前后的独立部件。只对照房间与设备，未绘制运行时 HUD。交互为模拟，未在 Cocos 或手机上实测。

## 预览性能监控

在 Cocos 预览中选择「调试 → 性能监控」，或用 `?perf=1` 自动打开。`debug=0` 禁用调试入口。监控不修改存档。「重测」只清统计基线，不释放缓存。比较首次进入和再次进入时，请分别记录地图和室内的等待时间。

- 帧率、平均帧间隔和最慢帧来自引擎绘制事件，每秒汇总一次。超过 50 ms 的帧累计到重测。页面隐藏期间暂停采样。精简模式跳过场景遍历，关闭后移除监听。
- 绘制调用和三角形数是采样帧的设备计数。缓动只统计活跃节点上的 Tween，不包含其他对象和手动逐帧动画。
- 图片内存按缓存中不同纹理的宽 × 高 × 4 估算，峰值取详细模式的采样最大值。浏览器传输量仅含可见的纹理请求，缓存命中或跨域限制可能使字节不可见。加载命中率按显式加载调用计算，同步绘制查找和等待同一请求不计为命中。
- 导航至游戏启动来自浏览器时间轴。预载和揭幕均从 GameManager.start 起算，不要相加。地图计时包含转场到解除切换锁，室内只计等待必需图片的时间。
- 在本地图片检查命令的 TypeScript 模块路径后追加 `--slow-start`，例如 `node scripts/check-image-loading.cjs typescript --slow-start`。冬季首屏源图共用 9 Mbps 带宽，每次请求模拟 90 ms 延迟。测试使用本地 HTTP 和模拟引擎对象，不测真实 GPU、图片解码或整页首屏。

## 复验

在项目根目录使用 PowerShell 7。重新打包会写回运行时图和 ImageCache.ts，单独检查无需重打包。

```powershell
./scripts/pack-icons.ps1
python scripts/check-icon-atlas.py
./scripts/pack-season-tiles.ps1
./scripts/pack-runtime.ps1
./scripts/preview-runtime.ps1
python scripts/check-runtime-atlas.py
python Server/tools/audit_static_assets.py --strict
tsc --noEmit --skipLibCheck -p Web/tsconfig.json
node scripts/version-assets.cjs --check
node scripts/check-image-loading.cjs
node scripts/check-render-work.cjs
node scripts/check-startup.cjs
cargo test --manifest-path Server/Cargo.toml --bin moefarm-server
node scripts/check-workshop-world.cjs
node scripts/check-workshop-player.cjs
node scripts/check-item-loop.cjs
node scripts/check-playability.cjs
```

Node 检查脚本可将本地 TypeScript 模块路径作为第一项参数。生成新工坊美术后运行 `pack-workshop-motion.ps1` 会自动重打包。整库无损压缩命令为 `node scripts/optimize-png.cjs Server/assets`，仅保留 IDAT 变小且解压字节完全一致的结果。


## 工坊关键帧复用

- 制作时保留原稿和逻辑帧数。运行时只在一张图集中存储各层的独立画面。磨坊 32 拍按拍号对 4 取余，循环使用 4 张完整磨盘，16 FPS。轴心和外圈共同绘制。谷粒由代码按原料配色绘制，不再使用独立转轴和谷粒贴图。
- 默认只合并裁剪位置、尺寸和像素完全相同的帧。motion_3 和 motion_5 的工作帧另允许预乘颜色及透明度各通道最大误差分别为 3 和 11（满值 255），整帧各通道绝对差之和不超过 40 × 255。超限自动保留原帧。待机帧保持精确匹配。
- 磨坊重绘阶段工坊 animations 目录 10 个 PNG 共 7,301,555 → 6,427,685 字节。全部同时解码的 RGBA8 理论占用 98.33 → 88.97 MiB。按房间加载时的实际峰值另测。
- 工序部件图集为 4 列 3 行，物理顺序为 8、9、10、11、12、13、17、18、22、23、5，末格留空。仅厨房及果酱工坊加载。图集变动需同步检查 ImageCache.ts 和 WorkshopPlayer.ts 两端的逻辑编号。
- 七间工坊共用 workshopEffects，游戏由 Graphics 绘制，调试界面用 Canvas 绘制。原料颗粒、蒸汽、乳花、气泡和溅滴不单独占用贴图。传入 TypeScript 模块路径运行 preview-runtime.ps1 可在合成预览中包含磨坊谷粒。


### 六间工坊设备动画

运行 `./scripts/pack-runtime.ps1` 通过 `WorkshopAtlas.Pieces` 提取独立部件并生成图集和矩形表。部件编号按提取顺序分配。修改顺序时同步更新 `WorkshopPlayer.ts` 的 `workshopPieces` 和像素检查。游戏和调试器共用这套路径，坐标相对于设备左上角，旋转以部件中心为轴。设备节点按绘制顺序复用，停机时隐藏并恢复共用待机图。

| 建筑 | 部件数 | 动作 |
| --- | ---: | --- |
| 麦香烘房 | 8 | 炭火和炉光独立变化。面胚跟随铲头，落下后撤铲，按配方进度烤熟 |
| 乳品工坊 | 3 | 一根压杆往复升降，牛奶前缘遮住浸没部分 |
| 甜品小屋 | 11 | 炉门绕底边翻转，铲子送入一份或两份共用面胚，打蛋器切换关键姿态 |
| 田园厨房 | 5 | 锅盖独立升降和摇动，冷菜保留未点燃的木炭 |
| 果酱工坊 | 4 | 炭火循环，搅拌、酱料和装瓶沿用共用工序部件 |
| 鲜饮小屋 | 28 | 手柄、螺杆、套筒、压头分开。液流和杯内液面共用配方颜色 |

六间动作图集从 7 张合计 4,009,863 字节降至 6 张合计 514,177 字节。全部解码的 RGBA8 理论占用从 39.61 降至 3.86 MiB，不含磨坊、共用待机和工序图集。图集与前端坐标表需要同时发布。

### 室外建筑施工

8 栋牧场建筑和 7 栋工坊各有一张按需加载的施工图集。每张横排 5 帧，每帧 144 × 144 像素，四周各留 2 像素空白。显示尺寸为 72 × 72。完工时切回地图原图，锤子沿用 `entryHammer`。

母版和定位数据位于 `ArtSource/ui/farm/common/buildings/construction`。`registration.json` 每帧依次记录源图左、上、宽、高、目标宽、高，offset 表示水平偏移。运行 `scripts/pack-construction.ps1` 打包、压缩并更新静态资源版本。运行 `scripts/preview-construction.ps1` 在春季地台对照施工图与成品。

`UIDraw.ts` 的 `nails` 使用以建筑中心为原点、向上为正的坐标。施工按截止时间恢复，普通工期 30 秒，教学工期 5 秒，每秒最多刷新 24 次。用 `scripts/check-workshop-world.cjs` 检查节点复用和锤击轨迹，用 `scripts/check-image-loading.cjs` 检查纹理共享和请求数。

在 Cocos 浏览器预览右上角选择「调试 → 建造动画」。可切换牧场和工坊建筑、普通或教学工期、播放速度。拖动进度条后暂停，使用上一帧和下一帧检查锤击落点。预览采用春季地块，独立播放，不修改存档。
