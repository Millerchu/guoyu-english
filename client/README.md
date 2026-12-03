# client/ — 客户端（Android App + H5）

uni-app（Vue 3 + TypeScript + Pinia）单套代码，同时输出 **Android APK** 与 **H5**。
儿童端与家长端页面都在这一套工程里，不拆两个仓库。

S11 在动物课「听一听、跟我说、认一认、完成页」上接入配对码、今日任务与端云同步；S12 补充「读一句（`pages/learn/read`）」与「课程小游戏（`pages/learn/game`）」，兼容旧三步快照与新五步快照。S13 支持麦克风不可用时听完示范后跳过该句录音。跳过计进度，补录成功才为该句预估星星。S16 增加首页长按揭示入口与家长中心（`pages/parent/index`），在线校验 4–6 位 PIN 获取 15 分钟内存家长会话，查看今日状态、确认星、S13 跳过录音及撤销设备，离线禁止新建家长会话。S17 增加最小学习日历（`pages/calendar/index`），按儿童时区整月展示 `daily_checkin` 完成日，不设独立签到按钮、连续天数徽章或时长累计。首页从本地进度和 Pull 投影回显已完成步骤、累计星星和今日贴纸，并为完成「跟我说」后仍有跳过句子的任务显示「补录跟读」。H5 用 IndexedDB + Cache Storage，Android 使用 SQLite 和原生录音适配。Android 尚无 APK 或设备验收结果。

S18 对新任务保存每次认一认选择，保持离线反馈，回网后由服务端判题。S19 在当天无任务或任务已完成时提供「自由复习」。H5 通过已安装的动物课资源包继续玩配对，离开页面后可续玩。完成复习只同步 `PRACTICE_FINISHED`，星星、每日步骤和打卡保持原值。

S24 从已配对设备的首页进入「自然拼读」（`pages/phonics/index`）。先听字母音，再从三个熟悉的动物词中选择，答对后可重听对应单词。H5 首次在线打开并校验整套素材后，可在已打开的应用内离线续练。练习进度按设备、儿童和内容版本保存在本机，属于独立的自由练习。

S25 从已配对设备的首页进入「我的奖励」（`pages/reward/index`），可查看累计星星、已确认和待确认星数，以及 3、7、14、30 天连续学习徽章。奖励页与首页共用 Pull 星数对账，离线显示本机预估和最近确认的徽章。连续学习天数以服务端计算的学习日为准，页面显示确认日期。

## 技术基线

| 项 | 选型 | 说明 |
| --- | --- | --- |
| 框架 | uni-app（Vue 3 语法） | 官方 `dcloudio/uni-preset-vue#vite-ts`。npm 包 `3.0.0-5020620260917001`，构建日志为 Compiler version 5.26（vue3） |
| 语言 | TypeScript | 不允许在业务代码里写 `any` 兜底 |
| 状态 | Pinia `2.1.7` | `src/stores/learning.ts` 管理学习进度，`src/stores/connection.ts` 管理配对与同步 |
| UI | 主题化自定义儿童组件 | 不直接套 Vant 默认皮肤。已落地 `src/styles/tokens.css` 与 `src/components/` |
| Node | `^18.0.0 \|\| >=20.0.0` | 与脚手架锁定的 Vite `5.2.8` 的 `engines` 相同 |
| 包管理 | npm | 锁文件是 `package-lock.json` |
| Android 最低版本 | Android 8.0（API 26） | `src/manifest.json` 已写 `minSdkVersion` 26。还没有 APK |
| 应用 ID | `com.guoyu.english` | 已写入 `src/manifest.json` 的 Android `packagename` |

## 当前目录

官方 CLI 把页面和配置放在 `src/`。不要再把 `pages.json`、`manifest.json` 挪到 `client/` 根目录。

```
client/
├── src/
│   ├── pages/
│   │   ├── index/index.vue       # 首页入口（读取已准备任务，不写死儿童身份）
│   │   └── learn/                # 听一听、跟我说、认一认、读一句、小游戏、完成页
│   ├── components/               # 进度头、糖果主按钮、保存状态提示
│   ├── learning/                 # animals-001 契约数据、已准备任务存储、学习流控制器
│   ├── stores/                   # Pinia 学习进度 store
│   ├── media/                    # 离线素材缓存、音频播放、30 秒录音与权限适配
│   ├── testing/                  # S10 测试入口专用初始化工具
│   ├── repositories/             # 仓储接口、IndexedDB、SQLite
│   ├── sync/                     # outbox 拆批、退避、逐条 ACK
│   ├── api/                      # /api/v1/sync 的类型和 HTTP 传输
│   ├── styles/tokens.css         # 色板、字号、间距、圆角、主按钮高度
│   ├── pages.json                # 注册首页、连接设备页与六张学习页
│   ├── manifest.json             # 应用名「果语」，Android 应用 ID
│   ├── App.vue
│   └── main.ts                   # Pinia
├── package.json
├── package-lock.json
└── tsconfig.json
```

家长今日概览页在 `src/pages/parent/index.vue`，最小学习日历页在 `src/pages/calendar/index.vue`。双端存储实现放在 `src/repositories/`。

## 页面路由

共享契约与 S12/S16/S17 已落地 `pages/index/index`、`pages/device/pair`、`pages/learn/listen`、`pages/learn/speak`、`pages/learn/recognize`、`pages/learn/read`、`pages/learn/game`、`pages/learn/complete`、`pages/calendar/index`、`pages/parent/index`，当前 `src/pages.json` 已全部注册。

tabBar、游戏入口仍有评审分歧，共享契约没有登记 tabBar。本阶段不放 tabBar，也不把下表其余行当成已经实现的页面。

下表仍是详设第 7 章的页面清单，供后续阶段对照。

| 路由 | 页面 | 对应原型 |
| --- | --- | --- |
| `pages/index/index` | 首页 / 今日 | 7.2 |
| `pages/device/pair` | 连接家庭设备 | S11 |
| `pages/today/today` | 今日学习任务分解 | 7.2 |
| `pages/learn/listen` | 听一听 | 5.1 ① |
| `pages/learn/speak` | 跟我说（录音+回放） | 7.3 |
| `pages/learn/recognize` | 认一认（听音选图） | 7.3 |
| `pages/learn/read` | 读一句 | 7.4 |
| `pages/learn/game` | 小游戏 | 7.4 |
| `pages/book/index` | 绘本馆 | 7.5 |
| `pages/book/detail` | 绘本点读 | 7.5 |
| `pages/phonics/index` | 自然拼读 | 7.6 |
| `pages/reward/index` | 奖励 | 7.6 |
| `pages/calendar/index` | 学习日历 / 月度打卡 | 7.8 |
| `pages/parent/index` | 家长中心 | 7.7 |
| `pages/parent/report` | 学习报告 | 7.7 |
| `pages/parent/settings` | 学习设置 / 设备管理 | 8.1、22.5 |

## 双端差异（唯一允许分叉的地方）

| 能力 | Android | H5 |
| --- | --- | --- |
| 本地存储 | SQLite（App 专用） | IndexedDB |
| 课程资源 | App 私有文件目录 + manifest | Cache Storage + IndexedDB 索引 |
| 录音 | 原生录音能力，`RECORD_AUDIO` 权限 | `getUserMedia` + `MediaRecorder`，**必须 HTTPS** |
| 离线启动 | 装完 APK 即可看已下载课程 | 必须先缓存 PWA shell，受浏览器策略限制 |
| 同步触发 | 启动 / 返回前台 / 网络恢复 / 手动 | 页面存活或下次打开，**不承诺后台自动** |
| 升级 | 需更新 APK | 刷新即生效 |

**别踩的坑**：用 `http://192.168.x.x` 打开的 H5 不属于安全上下文，`getUserMedia` 直接不可用，Service Worker 也起不来。这不是兼容性问题，是规范限制。要录音就上内网 HTTPS 域名。

## 端侧同步职责

客户端不是权威数据源。页面通过 `src/repositories/` 的五个方法访问，不直接打开 IndexedDB，也不直接发 HTTP。数据库打不开或事务失败时，方法会拒绝；读失败不会返回空列表冒充成功。失败反馈的 `saved` 固定为 `false`，文案不是「已保存」。

`saveLearningAction` 在同一事务里写进度、outbox 和预估星星（跟我说 `SPEAK_STAR`、读一句 `READ_STAR`、课程小游戏 `COURSE_GAME_STAR`）。听一听、认一认和跳过录音不写预估星星。同一奖励键只留一条 `PENDING` 预估，ACK 不删除它。`listOutbox` 只返回尚未确认的事件。`ACCEPTED` 和 `DUPLICATE` 在同一事务写入确认记录后再移出 outbox；`REJECTED` 留在本地并退出待推送队列，`eventId` 不变。`savePullPage` 先写变更，最后写游标；中途失败则整页回滚，旧游标还在。

Push 请求使用 `schemaVersion`、`streamEpoch` 和 `events`。重试沿用原 UUID、儿童 ID、UTC 发生时间和载荷。缺少归属或时间的旧事件保留在本机。单批最多 100 条、256 KiB。网络失败按 5 秒、15 秒、45 秒、最长 5 分钟退避，抖动不超过该档；`429` 优先使用 `Retry-After`。`DEVICE_REVOKED` 停止同步，不把队列改记到别的身份。事件字段见 [API v1](../docs/api/api-v1.md#同步)。

H5 数据库名是 `guoyu-english`。Android 请求的库路径是应用私有的 `_doc/guoyu-english.db`。`ANDROID_SQLITE_DEVICE_VERIFIED` 固定为 `false`：自动化测试用注入的 SQLite 执行同一条 SQL，没有 Android 真机、模拟器或 HBuilderX 打包结果。

H5 在线同步后为当天课程检查资源包版本。自由复习从已校验的包读取配对所需图音。资源文件进入独立的 Cache Storage 缓存，确认大小、MIME 和 SHA-256 后才发布该缓存。播放优先读取最新的完整版本，也兼容此前缓存的素材。包空间上限为 300 MiB，可查询浏览器配额时为现有数据预留 50 MiB 余量。原生资源包落盘、跨日预下载和 H5 离线冷启动属于后续验收。

客户端只做三件事：

1. **本地先写**：学习动作 → 同事务写本地状态 + outbox（不可拆，拆了就会丢记录）。
2. **Push**：批量上报，单批上限 100 条 / 256 KiB。每条按 `eventId` 独立返回 `ACCEPTED` / `DUPLICATE` / `REJECTED`。
3. **Pull**：按 `serverCursor` 增量拉取，**必须先把所有变更持久化成功，才能保存 nextCursor**。

重试退避：5s → 15s → 45s → 上限 5min，带随机抖动。收到 `429` 按 `Retry-After` 走；收到 `DEVICE_REVOKED` 立即停止同步，进家长重新绑定流程，不要拿别的儿童身份重试。

## 交互硬性约束

- 主按钮高度 ≥ 48dp，儿童端优先 56–64dp。
- 一屏一件事，主按钮唯一。
- 答错不出现红色「失败」文案，只用「再听一次」「再试试」。
- 进入页面不自动大声播放音频。
- 录音必须显式显示状态，并限制单次时长。
- 学习任务中返回要保留进度，不清空已完成步骤。
- 儿童端不展示服务器 IP、同步日志、管理按钮。

## 本地运行

在 `client/` 目录执行。Node 需满足 `package.json` 的 `engines.node`，即 `^18.0.0 || >=20.0.0`。

```bash
cd client
npm install
npm run type-check
npm run check:repository
npm run check:storage
npm run check:s10
npm run check:s12
npm run check:s15
npm run check:s16-s17
npm run check:s24
npm run dev:h5
npm run build:h5
```

`check:storage` 覆盖事务回滚、重试不换 `eventId`、Pull 中途失败不推进游标。它使用 Node 内置的 `node:sqlite` 和 `fake-indexeddb`，不能代替浏览器或 Android 真机。

`check:s15` 覆盖资源校验、下载中断、配额失败、已安装版本保留与目录分页。

`check:s24` 覆盖拼读接口参数、题目与素材引用检查，以及本机进度按设备、儿童与版本隔离。

本机 H5 开发服务器将 `/api/` 代理到 `GUOYU_DEV_API_ORIGIN`，默认是 `http://127.0.0.1:8080`。H5 发布包使用同源的 `/api/` 与 `/media/`。Android 构建时用 `VITE_GUOYU_SERVER_ORIGIN` 配置设备信任的 HTTPS 源地址。

家长通过[已实现的身份接口](../docs/api/api-v1.md#配对与任务)引导家庭、建档和生成配对码。学习页在首次在线领取当天任务后可使用本机缓存，供已打开的 H5 应用在服务不可达时学习。跨日领取、H5 冷启动离线与 Android 真机按后续验收计划验证。

`dev:h5` 启动开发服务器。`build:h5` 的页面在 `dist/build/h5/`。

没有 `dev:app` 脚本。Android 打包仍要 HBuilderX，本阶段没有 APK，也没有真机结果。

## 禁止提交

真实儿童录音、真实学习记录、`manifest.json` 里的签名证书路径与密码、NAS 内网地址、任何第三方 App 的课程文本/插画/配音/绘本扫描件。
