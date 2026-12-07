# 第三方软件、外部参考与素材来源声明（THIRD_PARTY_NOTICES）

- 更新日期：2026-12-07
- 适用范围：果语（Guoyu English）主干 S01–S28 及 v2 神经语音升级，对应 [V1.9 详细设计](设计文档/guoyu-english-detailed-design-v1.9.docx) 第 21.4、21.5 节与 [开发计划](roadmap.md)
- 结论：仓库仅通过包管理器锁定宽松开源协议（Apache-2.0、MIT、BSD、PostgreSQL）的运行时依赖；GPL/AGPL 外部项目仅作业务或交互思路参考，未移植源码；所有入库演示图像与示范音频均为自制或维护端离线合成，不含第三方受版权保护的教材、插画、商业配音或真实儿童数据。
- 声明性质：本文件用于工程合规核查与来源追溯，不替代正式法律意见。后续对外公开仓库或分发构建产物时，须随附相应依赖的原始版权与许可证文本。

---

## 1. 客户端依赖（`client/package.json` / `package-lock.json`）

| 组件 / 包名 | 上游仓库或主页 URL | 锁定版本 / Commit SHA | 许可证 | 用途 | 含媒体素材 |
| --- | --- | --- | --- | --- | --- |
| `@dcloudio/uni-*`、`@dcloudio/vite-plugin-uni` | https://github.com/dcloudio/uni-app | `3.0.0-5020620260917001` | Apache-2.0 | H5 与 Android App 跨端框架、页面路由与构建插件 | 否 |
| `vue`、`@vue/runtime-core`、`@vue/tsconfig` | https://github.com/vuejs/core | `^3.4.21`（锁文件锁定） | MIT | 视图层响应式运行时与组件渲染 | 否 |
| `pinia` | https://github.com/vuejs/pinia | `2.1.7` | MIT | 客户端学习进度、连接与同步状态管理 | 否 |
| `vue-i18n` | https://github.com/intlify/vue-i18n | `^9.1.9`（锁文件锁定） | MIT | uni-app 预设模板国际化基础依赖 | 否 |
| `@noble/hashes` | https://github.com/paulmillr/noble-hashes | `1.8.0`（上游对应 `32f700f38ec49d7e6b2ab687904d6b2d7d60d80a`） | MIT | H5 与 Android 资源包逐文件 SHA-256 完整性校验 | 否 |
| `vite` | https://github.com/vitejs/vite | `5.2.8` | MIT | 开发服务器与前端打包构建（仅开发构建） | 否 |
| `typescript`、`vue-tsc` | https://github.com/microsoft/TypeScript / https://github.com/vuejs/language-tools | `^4.9.4` / `^1.0.24` | Apache-2.0 / MIT | 静态类型检查（仅开发构建） | 否 |
| `fake-indexeddb` | https://github.com/dumbmatter/fakeIndexedDB | `^6.2.5`（锁文件锁定） | Apache-2.0 | Node 环境下模拟 IndexedDB 执行仓储与事务回归测试（仅开发测试） | 否 |

> 注：Android 离线打包 APK 时，若接入 DCloud Android 离线 SDK，须另行遵守 DCloud 官方 SDK 协议与平台 AppKey 规范，当前仓库不包含离线 SDK 二进制包。

---

## 2. 服务端依赖（`server/pom.xml`）

| 组件 / 坐标 | 上游仓库或主页 URL | 锁定版本 | 许可证 | 用途 | 含媒体素材 |
| --- | --- | --- | --- | --- | --- |
| `org.springframework.boot:spring-boot-starter-*` | https://github.com/spring-projects/spring-boot | `3.5.16` | Apache-2.0 | Web MVC、JDBC 数据访问、事务管理与测试框架 | 否 |
| `org.springframework.security:spring-security-crypto` | https://github.com/spring-projects/spring-security | 随 Spring Boot `3.5.16` 管理（`6.5.11`） | Apache-2.0 | 家长 PIN 码 Argon2id 哈希与安全随机数工具 | 否 |
| `org.bouncycastle:bcprov-jdk18on` | https://github.com/bcgit/bc-java | `1.80.2` | MIT（Bouncy Castle License） | Argon2id 底层密码学原语支持 | 否 |
| `com.baomidou:mybatis-plus-spring-boot3-starter` | https://github.com/baomidou/mybatis-plus | `3.5.18` | Apache-2.0 | SQL 映射与持久化数据访问 | 否 |
| `org.flywaydb:flyway-core`、`flyway-database-postgresql` | https://github.com/flyway/flyway | 随 Spring Boot `3.5.16` 管理 | Apache-2.0 | PostgreSQL 数据库版本化迁移（`V1`–`V13`） | 否 |
| `org.postgresql:postgresql` | https://github.com/pgjdbc/pgjdbc | 随 Spring Boot `3.5.16` 管理 | BSD-2-Clause | PostgreSQL JDBC 驱动 | 否 |
| `org.testcontainers:junit-jupiter`、`postgresql` | https://github.com/testcontainers/testcontainers-java | 随 Spring Boot `3.5.16` 管理 | MIT | 容器化 PostgreSQL 16 集成测试（仅 `test` 作用域） | 否 |
| Maven Wrapper（`mvnw`） | https://github.com/apache/maven-wrapper | Maven `3.9.16` | Apache-2.0 | 统一服务端构建入口 | 否 |

---

## 3. 容器镜像与命令行工具（`deploy/`、`media-samples/tools/`）

| 工具 / 基础镜像 | 上游主页 URL | 版本 / 镜像标签 | 许可证 | 调用方式与边界 | 含媒体素材 |
| --- | --- | --- | --- | --- | --- |
| PostgreSQL 容器镜像 | https://www.postgresql.org/ | `postgres:16.15-alpine` | PostgreSQL License | Compose 独立数据库容器，不向宿主机暴露 5432 | 否 |
| Eclipse Temurin JRE / Maven 构建镜像 | https://adoptium.net/ | `eclipse-temurin:17.0.20.1_1-jre-alpine` / `maven:3.9.16-eclipse-temurin-17` | GPL-2.0-with-classpath-exception / Apache-2.0 | 服务端编译与容器内 Java 17 运行时 | 否 |
| Nginx / Node 构建镜像 | https://nginx.org/ / https://nodejs.org/ | `nginx:1.30.6-alpine` / `node:20.20.2-bookworm` | BSD-2-Clause / MIT | H5 静态资源托管、`/api/` 反代与 `/media/` 只读挂载 | 否 |
| FFmpeg / FFprobe | https://ffmpeg.org/ | Alpine `apk` 包 / 维护端本地安装 | LGPL-2.1+ / GPL-2.0+（视编译选项） | 服务端通过独立子进程调用 `ffprobe` 校验私有录音容器与时长；维护端合成示范音时转码 MP3。未链接或修改 FFmpeg 源码 | 否 |
| `espeak-ng` | https://github.com/espeak-ng/espeak-ng | 维护端本地安装（不进运行镜像） | GPL-3.0+ | 仅维护端脚本命令行调用生成 v1 离线英文示范 MP3，不进入服务端或客户端分发产物 | 否 |
| `Kokoro-82M` / `kokoro-js` | https://github.com/hexgrad/kokoro / https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX | `v1.0` / `kokoro-js 1.2.1`（维护端离线执行，不进运行镜像） | Apache-2.0 | 仅维护端脚本 `media-samples/tools/generate_kokoro_v2.mjs` 离线推理生成 v2 慢速英文示范 MP3，不进入服务端或客户端运行时依赖 | 否 |

---

## 4. 外部开源项目设计参考（未移植代码、未导入素材）

依据 [V1.9 详细设计](设计文档/guoyu-english-detailed-design-v1.9.docx) 第 21.2、21.5 节登记：

| 项目名称 | 仓库 URL | 核查快照 / Commit SHA | 许可证 | 采用边界说明 | 含媒体素材 |
| --- | --- | --- | --- | --- | --- |
| `ChinaTextbookStudyFree` | https://github.com/wangzhangwu/ChinaTextbookStudyFree（详见详设 21.5 核查记录） | `b984ba6001a2e9ca4a858699e211e585cdc0d3f3`（2026-10-22 `main`） | 代码 MIT；教材文本与插图归原权利人 | 仅借鉴课程/题目/音频拆分 Schema、自然播放 `ended` 完成判定、资源包逐文件 SHA-256 校验与测试思路。**未复制上游源码，未导入任何 PEP 教材、图片、音频或题目数据** | 否（严禁导入） |
| `kid-english-reading` | https://github.com/qqhhhh/kid-english-reading | `v0.7.3`（2026-10-21 调研） | MIT | 仅参考儿童词句跟读与家长控制业务流程，未复制 React/Express 源码 | 否 |
| `LibreLingo` | https://github.com/LibreLingoCommunity/LibreLingo | 2026-10-21 调研快照 | AGPL-3.0 | 仅参考交互题型思路；遵守许可证隔离要求，**不移植任何代码与课程素材** | 否 |
| `AnkiDroid` | https://github.com/ankidroid/Anki-Android | 2026-10-21 调研快照 | GPL-3.0 | 仅参考间隔复习概念；遵守许可证隔离要求，**不移植任何代码** | 否 |

---

## 5. 仓库内演示媒体素材来源汇总（`media-samples/`）

代码开源许可证不自动覆盖媒体资产。仓库内所有课程图片、示范音频、绘本与自然拼读文件均按目录维护独立 `MANIFEST.md` 与 SHA-256 校验值：

| 素材集合 | 清单文件 | 类型与数量 | 来源标识 | 授权与限制说明 |
| --- | --- | --- | --- | --- |
| 动物课插图（`animals-001` v1） | [`media-samples/image/animals/MANIFEST.md`](../media-samples/image/animals/MANIFEST.md) | 5 张 SVG | `HOMEMADE` | 仓库自制几何图形插画，无第三方图库素材 |
| 动物课示范音（`animals-001` v1） | [`media-samples/audio/animals/MANIFEST.md`](../media-samples/audio/animals/MANIFEST.md) | 10 段 MP3 | `OFFLINE_TTS` | 维护端 `espeak-ng` 按 `0.80` 倍速离线合成英文示范音；待正式教材音替换与人工听审 |
| 颜色课插图（`colors-001` v1） | [`media-samples/image/colors/MANIFEST.md`](../media-samples/image/colors/MANIFEST.md) | 5 张 SVG | `HOMEMADE` | 仓库自制几何色卡插画 |
| 颜色课示范音（`colors-001` v1） | [`media-samples/audio/colors/MANIFEST.md`](../media-samples/audio/colors/MANIFEST.md) | 10 段 MP3 | `OFFLINE_TTS` | 维护端 `espeak-ng` 离线合成英文示范音；待人工听审 |
| 数字课插图（`numbers-001` v1） | [`media-samples/image/numbers/MANIFEST.md`](../media-samples/image/numbers/MANIFEST.md) | 10 张 SVG | `HOMEMADE` | 仓库自制计数点卡 SVG |
| 数字课示范音（`numbers-001` v1） | [`media-samples/audio/numbers/MANIFEST.md`](../media-samples/audio/numbers/MANIFEST.md) | 15 段 MP3 | `OFFLINE_TTS` | 维护端 `espeak-ng` 离线合成英文示范音；待人工听审 |
| 短绘本《小猫找家》（v1） | [`media-samples/book/little-cat-finds-home/v1/MANIFEST.md`](../media-samples/book/little-cat-finds-home/v1/MANIFEST.md) | 6 页 SVG + 6 段 MP3 | `HOMEMADE` / `OFFLINE_TTS` | 自编六页短绘本与离线合成点读音，不含商业绘本扫描件 |
| 动物词自然拼读（v1） | [`media-samples/phonics/animals/v1/MANIFEST.md`](../media-samples/phonics/animals/v1/MANIFEST.md) | 6 段字母音 MP3（复用动物课图文） | `OFFLINE_TTS` | 维护端离线合成字母音；清单已注明待人工听审 |
| 动物课示范音（`animals-001` v2） | [`media-samples/audio/animals/v2/MANIFEST.md`](../media-samples/audio/animals/v2/MANIFEST.md) | 10 段 MP3 | `OFFLINE_TTS` | 维护端 `Kokoro-82M v1.0`（`af_heart`，Apache-2.0）按 `0.80` 倍速离线合成慢速温暖示范音 |
| 颜色课示范音（`colors-001` v2） | [`media-samples/audio/colors/v2/MANIFEST.md`](../media-samples/audio/colors/v2/MANIFEST.md) | 10 段 MP3 | `OFFLINE_TTS` | 维护端 `Kokoro-82M v1.0`（`af_heart`，Apache-2.0）离线合成慢速温暖示范音 |
| 数字课示范音（`numbers-001` v2） | [`media-samples/audio/numbers/v2/MANIFEST.md`](../media-samples/audio/numbers/v2/MANIFEST.md) | 15 段 MP3 | `OFFLINE_TTS` | 维护端 `Kokoro-82M v1.0`（`af_heart`，Apache-2.0）离线合成慢速温暖示范音 |
| 短绘本《小猫找家》（v2 点读音） | [`media-samples/book/little-cat-finds-home/v2/MANIFEST.md`](../media-samples/book/little-cat-finds-home/v2/MANIFEST.md) | 6 段 MP3（复用 v1 原创 WebP 插图） | `OFFLINE_TTS` | 维护端 `Kokoro-82M v1.0`（`af_heart`，Apache-2.0）离线合成绘本点读音 |
| 动物词自然拼读（v2） | [`media-samples/phonics/animals/v2/MANIFEST.md`](../media-samples/phonics/animals/v2/MANIFEST.md) | 6 段字母音 MP3（复用动物课 v2 熟词与 v1 图） | `OFFLINE_TTS` | 维护端从 `Kokoro-82M v1.0` 熟词波形按音素边界截取纯辅音示范音 |

---

## 6. 维护规则

1. 新增 Maven、npm、Python 或容器依赖前，先确认许可证兼容性（禁止将 GPL/AGPL 库引入前后端运行时代码），并在同一 PR 更新本文件。
2. 新增或替换课程图片、音频、绘本素材时，必须同步更新对应目录的 `MANIFEST.md`、资源包版本号与文件 SHA-256，并在本表登记新集合。
3. 任何时候不得向仓库提交真实儿童姓名、真实跟读录音、家庭地址、设备令牌、PIN、私钥或未授权第三方商业素材。
