# 果语 · Guoyu English

面向儿童的家庭英语启蒙学习系统。通过主题课程、绘本点读、录音跟读和成长奖励，让英语练习融入日常生活。

**核心原则：NAS 局域网服务端为主，外出离线学习，回家自动同步。**

> 当前阶段：**S29 家庭局域网验收进行中**。S01–S28 已合入主分支，应用尚未正式发布。详细进度见 [开发计划](docs/roadmap.md)。

## 功能与验收进度

| 模块 | 当前状态 |
| --- | --- |
| 主题课程 | 已实现动物、颜色、数字课。每日任务包括听一听、跟我说、认一认、读一句和小游戏。 |
| 绘本与自然拼读 | 已实现《小猫找家》绘本点读和首组自然拼读练习。 |
| 成长奖励与家长中心 | 已实现星星、每日贴纸、连续学习徽章、学习日历以及家长周报、月报。 |
| Android App | S28 已合入本地 SQLite、离线资源校验、原生录音与回放；尚无已验收的可安装 APK。 |

### S29 已验证

- Android 手机使用家庭 NAS 的隔离 HTTPS 测试入口，完成配对、离线学习及实录回放。回网后，21 条学习事件同步到服务端，确认 11 颗星和 1 张每日贴纸。
- 已完成 NAS 隔离环境的备份与恢复演练，恢复后核对了学习和奖励数据。正式实例的定期备份尚未验收。
- 主分支已包含 47 段 Kokoro v2 示范音频，家庭 NAS 上的新版音频部署与实测尚未确认。

### S29 待验收

- 手机完全断网后，从关闭状态重新打开 H5，确认能进入已下载课程。
- 仅恢复 Wi-Fi、不刷新页面或手动同步，确认自动同步能触发并记录耗时。
- 验证平板 HTTPS 访问及录音，完成 Android APK 打包和原生 SQLite、录音、离线冷启动的真机测试。

测试环境、结果和限制见 [S29 家庭局域网验收记录](docs/testing/20261206-S29-家庭局域网验收.md)。

## 技术方案

| 层次 | 设计基线 |
| --- | --- |
| 客户端 | uni-app、Vue 3、TypeScript，一套代码输出 Android App 和 H5 |
| 服务端 | Java 17、Spring Boot 3.x，模块化单体 |
| 数据库 | PostgreSQL 16+；使用 Flyway 管理迁移 |
| Android 本地存储 | SQLite、App 私有文件目录 |
| H5 本地存储 | IndexedDB、Cache Storage |
| 家庭部署 | NAS、Docker Compose、Nginx / 可信 HTTPS 入口 |

Android APK 安装在手机或平板上；H5、后端及数据库运行在 NAS。家庭版首版不引入 Nacos、Seata、消息队列等额外基础设施。

学习行为在本地形成待同步事件，服务端按事件标识去重、计算学习进度和奖励，并通过增量接口回传。服务端保存权威数据，客户端保留离线资源及待确认记录。

回家自动同步在应用启动、回到前台、网络恢复或手动触发时执行；应用被系统终止后，不保证即时后台同步。H5 录音和 Service Worker 通常需要设备信任的 HTTPS 安全上下文。

## 仓库结构

采用单仓库管理，前后端仍可独立开发、构建和发布。

| 路径 | 用途 |
| --- | --- |
| [client/](client/README.md) | Android / H5 共用客户端及端侧适配目录 |
| [server/](server/README.md) | Spring Boot 后端及业务模块目录 |
| [deploy/](deploy/README.md) | NAS Docker Compose、环境变量和反向代理配置 |
| [docs/](docs/README.md) | 设计文档、接口、数据库和开发规范 |
| [media-samples/](media-samples/README.md) | 自制或取得授权的演示素材 |

## 设计资料

当前有效详设为 **《果语（Guoyu English）详细设计 V1.9》**（2026-10-23，产品支持部）。第 23 章是唯一持久化模型，第 24 章是唯一接口契约。V1.7、V1.8 只作归档。功能交付和验收状态以开发计划与验收记录为准。

- [Word 详细设计 V1.9](docs/设计文档/guoyu-english-detailed-design-v1.9.docx)
- [V1.9 修订对照与已确认决策](docs/20261023-详细设计V1.9修订对照.md)
- [开发计划](docs/roadmap.md)：按阶段开 PR 的实施切片。
- [文档索引](docs/README.md)

仓库里没有详设 PDF、独立参考 SQL 或 V1.7 Compose 示例文件。正式迁移仍以 `server/src/main/resources/db/migration` 里已经存在的脚本为准。本机和 NAS 部署说明见 [deploy/](deploy/README.md)。

## 开始参与开发

```bash
git clone https://github.com/Millerchu/guoyu-english.git
cd guoyu-english
```

1. 先阅读 [V1.9 详细设计](docs/设计文档/guoyu-english-detailed-design-v1.9.docx) 和 [开发计划](docs/roadmap.md)。本机拉起数据库、服务和网页入口的命令在 [开发指南](docs/development.md)。
2. 使用 IDEA 打开仓库，后端代码位于 `server/`；客户端可使用 HBuilderX 或兼容 uni-app 的开发环境维护。
3. 从主分支最新代码开始，查阅开发计划和当前验收记录；按阶段提交 PR，调整依赖时同步更新锁文件。

## 开发约定

- Java 基础包名为 `com.guoyu.english`，遵循《阿里巴巴 Java 开发手册》的代码与注释规范。
- 采用短期功能分支，通过 Pull Request 合并到 `main`；提交说明清楚描述目的。
- 客户端页面通过仓储接口访问数据，由平台适配层处理 SQLite / IndexedDB 等差异。
- 不提交真实儿童档案、录音、学习记录、数据库备份、家庭 NAS 地址或密钥；环境配置从示例复制后在本地填写。
- 自制素材与第三方内容分开记录来源。引入第三方代码前核实许可证，文档中的调研不等于已引入相应代码。

## 许可证

项目许可证尚未确定，目前未授予额外开源使用许可。参考项目的许可证不适用于本仓库原创内容。

---

文档维护：Miller Chu
