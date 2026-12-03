# server/ — 后端服务

Java 17 + Spring Boot 3.5.16，**模块化单体**。给一个家用 NAS 装微服务是过度设计，Nacos / Redis / MQ / Seata 一律不引入。

S01 已落地可编译的骨架：Maven Wrapper、统一响应、`GET /api/v1/system/health`、Flyway `V1__baseline.sql`。V1 只执行 `SELECT 1`，不建业务表。S04 在 `V2__course_media.sql` 写入课程、词条、媒体和认一认题目，并提供 `GET /api/v1/lessons/{lessonId}?version=`。S06 增加身份：`auth`、`child` 和 Flyway `V3__family_child_device.sql`。S07 的 V4 新增事件、每日进度、跟读星、贴纸与 Pull 日志。S08 的 V5 增加当天动物课任务。集成测试用 Docker 里的 `postgres:16`。家庭 NAS 尚未验收。

下面的模块划分里，还没有控制器的目录仍是后续阶段的目标。健康检查、动物课查询、身份、同步和今日任务接口已经实现。

## 技术基线

| 项 | 选型 |
| --- | --- |
| JDK | Java 17，编译目标 17 |
| 框架 | Spring Boot 3.5.16（2026-10-29 时 Maven Central 的 3.x 最新正式版） |
| Maven | Wrapper，发行版 3.9.16 |
| Maven groupId / 根包 | `com.guoyu` / `com.guoyu.english` |
| ArtifactId | `guoyu-english-server` |
| ORM | MyBatis-Plus 3.5.18。不引入 Spring Data JPA |
| 数据库 | PostgreSQL 16+。集成测试镜像 `postgres:16` |
| 迁移 | Flyway，脚本放 `src/main/resources/db/migration`，当前迁移至 `V11__colors_theme.sql` |

## 模块划分

每个模块内部统一四层：`controller / application / domain / infrastructure`。MyBatis-Plus 会扫描 `com.guoyu.english` 下带 `@Mapper` 的接口。课程查询使用 `LessonQueryMapper`。身份和儿童档案使用注解 SQL，不把数据库行直接当作接口响应。同步模块还没有 Mapper。

```
com.guoyu.english
├── auth          # 家长 PIN、设备会话、设备配对与撤销
├── child         # 儿童档案、时区、每日目标步数
├── course        # 主题 / 课节 / 步骤 / 词条
├── learning      # 今日任务、进度聚合、复习池
├── book          # 绘本、页面、阅读进度
├── phonics       # 自然拼读
├── game          # 游戏题目与结果
├── reward        # 星星账本、徽章、连续学习
├── calendar      # 打卡聚合、学习日历
├── report        # 家长周报 / 月报
├── content       # 离线资源包 manifest 与版本
├── sync          # Push / Pull / 幂等 / 变更日志
├── media         # 媒体资源元数据
├── speech        # 私有录音授权、文件传输与删除墓碑
└── common        # 统一响应、异常、枚举、时间工具
```

## 接口目录

统一前缀 `/api/v1`，JSON UTF-8。响应体固定五个字段：`requestId`、`code`、`message`、`data`、`serverTime`。`serverTime` 为 UTC ISO-8601，以 `Z` 结尾。`requestId` 取请求头 `X-Request-Id`；缺失、空白，或去掉控制字符后为空时，服务端生成 UUID。传入值会去掉回车换行等控制字符，并截断到 128 个字符。响应头也会回传同一个 `X-Request-Id`。

业务码枚举在 `com.guoyu.english.common.api.ApiCode`，名称固定为 `OK`、`INVALID_ARGUMENT`、`DEVICE_REVOKED`、`EVENT_CONFLICT`、`EVENT_ID_REUSED`、`INTERNAL_ERROR`。本阶段成功响应使用 `OK`。HTTP 对照沿用详设第 24.4 节已列出的关系：`OK` 200、`INVALID_ARGUMENT` 400、`EVENT_CONFLICT` 与 `EVENT_ID_REUSED` 409、`INTERNAL_ERROR` 500。`DEVICE_REVOKED` 在详设里写成 401/403，这里的响应使用 401。

健康检查的 `data` 以开发计划共享契约为准，只有 `status=UP` 和构建版本 `version`（取 POM 版本）。详设 24.2 还写了 `ready`，本阶段没有另加字段，也没有改共享契约。

已实现：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/system/health` | 无需令牌。`data` 只有 `status` 与 `version`。不返回口令、地址、令牌或 `MEDIA_ROOT` |
| GET | `/api/v1/home/today?childId=` | 有效设备令牌且绑定该儿童。按上海学习日领取当天动物课任务，首次领取或发行窗口用尽时补齐七天 |
| GET | `/api/v1/learning/assignments?childId=&from=&days=` | 有效设备令牌且绑定该儿童。领取今日起最多七天内的冻结任务，默认取七天 |
| GET | `/api/v1/content/packs?childId=&cursor=` | 有效设备令牌且绑定该儿童。列出资源包与适用课程版本 |
| GET | `/api/v1/content/packs/{packId}/manifest?version=` | 有效设备令牌。返回指定版本的冻结清单 |
| GET | `/api/v1/phonics/today?childId=` | 有效设备令牌且绑定该儿童。领取六道自然拼读题与媒体清单，供本机作答 |
| GET | `/api/v1/rewards/summary?childId=` | 有效设备令牌且绑定该儿童。查询确认星总数、连续天数和已获得徽章 |
| GET | `/api/v1/lessons/{lessonId}?version=` | 已发布课程。已发布 `animals-001` 与 `colors-001` 的 `version=1`，返回主题、五个词、五个句子和听、说、认、读四步。未知课或未知版本为 400 `INVALID_ARGUMENT`。本接口仍不校验设备令牌 |
| POST | `/api/v1/parent/bootstrap` | 正文是引导码和新 PIN，请求头带 `Idempotency-Key`。成功后创建唯一家庭并返回 15 分钟 `parentToken` |
| POST | `/api/v1/parent/children` | 家长会话。昵称、`ageBand`（`AGE_5` / `AGE_6` / `AGE_7`）、每日分钟数、IANA 时区。建档同事务发行七天任务，相同幂等键和载荷返回原儿童 |
| GET | `/api/v1/parent/children` | 家长会话。空库时 `data` 为 `[]` |
| POST | `/api/v1/parent/pair-codes` | 家长会话换 5 分钟一次性配对码，请求里带 `childIds` |
| POST | `/api/v1/devices/pair` | `pairCode`、`deviceId`、`platform`（`ANDROID` 或 `H5`）换设备令牌。正文出现 `pin` 或 `newPin` 时拒绝，并且不消费配对码 |
| POST | `/api/v1/parent/sessions` | 设备令牌加 PIN 换 15 分钟家长会话。不返回设备令牌 |
| GET | `/api/v1/parent/devices` | 家长会话。设备摘要，不含令牌 |
| DELETE | `/api/v1/parent/devices/{deviceId}` | 家长会话撤销设备。重复调用仍然是已撤销。撤销后该设备令牌访问受保护接口返回 `DEVICE_REVOKED` |
| GET | `/api/v1/parent/dashboard?childId=` | 家长会话。今日任务与完成状态、累计及今日确认星、S13 跟读跳过与补录明细、设备摘要（不含周月报与任何密钥） |
| GET | `/api/v1/learning/calendar?childId=&month=YYYY-MM` | 绑定设备或同家庭家长会话。按儿童档案时区（默认 `Asia/Shanghai`）一次性返回整月 `daily_checkin` 完成日，无独立签到、连续徽章与时长统计 |
| GET / PUT | `/api/v1/parent/children/{childId}/recording-settings` | 同家庭家长会话查询和修改儿童录音同步开关，默认关闭 |
| PUT / GET / DELETE | `/api/v1/speech/records/{recordingId}` | 私有录音上传、Range 读取和删除。见 [API v1](../docs/api/api-v1.md#s20-私有录音) |

示例：

```json
{
  "requestId": "11111111-2222-4333-8444-555555555555",
  "code": "OK",
  "message": "OK",
  "data": {
    "status": "UP",
    "version": "0.0.1-SNAPSHOT"
  },
  "serverTime": "2026-10-29T14:47:00.123Z"
}
```

`animals-001` 版本 1 的 `data` 含 `lessonId`、`version`、`themeId`、`themeNameZh`（动物）、`themeNameEn`（Animals）、`lexemes`、`sentences`、`steps`。听一步是五个 `lexemeId`，说一步和读一步是五个 `sentenceId`，认一步是 `q-cat` 到 `q-fish`，选项只有 `optionId` 和 `lexemeId`。图片 `storageKey` 形如 `image/animals/cat.svg`，音频形如 `audio/animals/cat-v1.mp3`，都是相对路径。音频字段来自 `media-samples/audio/animals/metadata.json`，不重写 mp3。

详设 23.2 把句子放在 `lesson_step.definition_json`。这里的正文在 `lesson_sentence`，步骤 JSON 只存有序 id，避免说和读各写一份。查询从句子表取中英文和音频。详设 24.2 写课程接口要授权设备。S06 已经有设备令牌，但课程查询这次仍不强制带令牌，响应没有儿童、口令或绝对路径。详设目录里的「五步」含小游戏，共享契约 P03 规定这版种子不含小游戏，所以这一版只有四步，读一步不是第一张任务的必做步骤。

H5 能否显示这些 SVG 留到 S10。若到时不能显示，再把同一图形转成自制栅格图，并同时改哈希，不在课程查询里换图库。

身份接口的成功响应也是上面的五字段外壳，HTTP 200，`code=OK`。详设里建档写了 201，共享契约的 `OK` 固定为 200，不新增业务码。同幂等键换了载荷时返回已有的 `EVENT_ID_REUSED`（409），对应详设里的 `IDEMPOTENCY_KEY_REUSED`，不重复建档。

建档响应包含 `childId`、`profileVersion=1`、`timezoneVersion=1` 和 `issuedThrough`。`issuedThrough` 目前为 null。详设要求建档时同时生成 7 日任务；共享契约把任务表放在 V5，并写明 `issued_through` 只在 V3 建列、由 S14 写入。建档不因课程尚未被这次请求读取而拒绝，也不写 `daily_assignment`。

引导码只放环境变量 `GUOYU_BOOTSTRAP_CODE`。仓库里的默认值是空字符串，空值表示不能建家庭。Compose 示例使用 `CHANGE_ME` 占位符。相同幂等键、相同 PIN 和仍然正确的引导码，在成功后 10 分钟内重试会返回同一个 `familyId`，并另签一张家长会话；明文令牌不入库。超过窗口或换一把幂等键都不再创建家庭。全凭证丢失后的恢复码属于 S22，这里没有实现。

家长 PIN 为 4–6 位数字，使用 Argon2id，随机盐，参数是 memory 64 MiB（`m=65536`）、iterations 3、parallelism 1。连续失败 5 次后按家庭和设备写入 `pin_attempt.locked_until`：30 秒、1 分钟、5 分钟、15 分钟。未满 5 次不锁定。锁定期间不再校验 PIN。配对码和令牌只存 SHA-256，PIN 和引导请求指纹走 Argon2id。日志不记录 PIN、引导码、配对码和令牌。

### 今日任务

`GET /api/v1/home/today?childId=<儿童 ID>` 使用设备 Bearer 令牌。未绑定或未知儿童返回
`INVALID_ARGUMENT`，令牌缺失、无效或已撤销返回 `DEVICE_REVOKED`。成功响应带
`Cache-Control: no-store`，学习日按服务端时钟和 `Asia/Shanghai` 计算。

`data` 返回 `taskId`、`lessonId`、`lessonVersion`、`learningDay`、
`requiredStepIds`、`stepProgress`、`confirmedStars`、`stickerGranted`、
`snapshotHash` 和 `snapshot`。快照冻结动物课版本 1 的内容、题目顺序、时区和规则版本。
S12 起新发行的任务冻结五个必做步骤（`step-listen`、`step-speak`、`step-recognize`、`step-read`、`step-game`），并开放 `READ_STAR`、`COURSE_GAME_STAR`（`GAME_FINISHED` + `context=COURSE`）以及按快照 `required_step_ids` 判定每日 `CHECKIN_STICKER`；已发行的旧三步快照及原哈希保持不变。

S13 的 `STEP_SKIPPED` 计入跟读句子进度，跳过原因随 `daily_speak_skip` 变更写入同一事务。跳过不发 `SPEAK_STAR`，首次成功补录仍使用原有的跟读奖励键。服务端沿用 V4 同步账本和 V5 任务快照。
`stepProgress` 以步骤 ID 为键，S08 返回 0，`confirmedStars` 返回 0，
`stickerGranted` 返回 false。S11 首页通过 Pull 读取已确认的进度和奖励投影，接口字段见 [API v1](../docs/api/api-v1.md)。

同一儿童同一学习日只有一条 `daily_assignment`。首次领取写入快照，随后读取原行。
`snapshotHash` 是数据库中 JSONB 转为文本后以 UTF-8 计算的 SHA-256，客户端可用它识别快照版本。
Flyway 按版本执行同步账本、任务发行和资源包发布迁移。V6 从动物课已有媒体元数据冻结版本 1 的清单，使用现有同源媒体目录供端侧下载。

下面其余路径仍是目标目录，还没有控制器。

### 业务接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/books/{id}/pages` | 页码、分词、音频映射 |
| POST | `/books/{bookId}/progress` | 提交阅读进度 |
| POST | `/games/{gameId}/submit` | 提交小游戏结果 |
| GET | `/learning/calendar/{date}` | 指定日期明细 |
| GET | `/parent/reports/weekly` | 周报 |
| GET | `/parent/reports/monthly?month=YYYY-MM` | 月报 |

### 设备 / 同步 / 内容

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/devices/pair` | 已实现。配对码换设备令牌，不接受 PIN |
| POST | `/sync/push` | 批量上报，逐条 `eventId` 幂等 |
| GET | `/sync/pull?childId=&streamEpoch=&cursor=&limit=` | 指定绑定儿童的增量变更和 `nextCursor` |
| GET | `/sync/status` | 当前设备所属家庭的 `streamEpoch` |
| GET | `/system/health` | 已实现，见上一节。进程存活与构建版本，不探测 NAS |

## 幂等与事务——这块做错整个项目就废了

**事件是「发生过什么」，投影表是「当前显示什么」。** 两者必须在同一个事务里。

单次 Push 对每条事件的处理顺序：

1. 校验设备与儿童绑定关系，禁止跨儿童写入。
2. `INSERT INTO learning_event ... ON CONFLICT (event_id) DO NOTHING`
3. `inserted == 0` → 返回 `DUPLICATE`，**不执行二次奖励**，直接结束。
4. `inserted == 1` → 更新进度 / 日历 / 奖励 → 写 `sync_change_log` → 提交。

两个不可动摇的约束：

- `learning_event.event_id` 是 UUID 主键，全局去重。客户端超时重试必须能安全拿到重复 ACK。
- `star_ledger(child_id, grant_key)` 唯一索引。`grantKey` 由服务端按 `childId:learningDay:rewardRule` 生成，保证同一天重复完成课程不会重复发签到星。

打卡**没有独立签到接口**。`daily_checkin` 由服务端按 `child_id + learning_day` 唯一聚合派生，儿童端点一下不该算签到。

## 关键表清单

`child_profile`、`client_device`、`course_theme`、`lesson`、`lesson_step`、`lexeme`、`media_asset`、`picture_book`、`picture_book_page`、`learning_event`、`daily_checkin`、`star_ledger`、`word_mastery`、`reading_progress`、`content_pack`、`content_pack_asset`、`sync_change_log`、`device_sync_cursor`、`speech_record`。

`streak_badge_award` 从 `daily_checkin` 派生，按儿童与 3、7、14、30 天里程碑唯一。正常 Push 和恢复重放写入新完成日时，同一事件事务结算徽章并写入 `streak_summary` Pull 投影。V10 对存量完成日补算。徽章从达到日期起展示，写入后永久保留。

约定：

- 主键 `BIGINT`，家庭单实例用 Identity 就够，不必上雪花。
- 媒体字段存**相对路径或 storage_key**，绝不存 NAS 绝对路径。
- 学习记录追加写，不覆盖历史。
- 时间统一 `timestamptz`，儿童日归属按 `child_profile.timezone_id`（默认 `Asia/Shanghai`）计算。
- 枚举字段统一在 `common` 里定义，禁止魔法字符串。

## 配置项

与 `deploy/` 的 Compose 对齐，通过环境变量注入：

| 变量 | 示例 | 说明 |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` | |
| `DB_HOST` | `db` | Compose 服务名 |
| `DB_PORT` | `5432` | 不对宿主机暴露 |
| `DB_NAME` | `guoyu_english` | |
| `DB_USER` | `guoyu` | 用受限业务账号，别用 postgres 超级用户 |
| `DB_PASSWORD` | `${DB_PASSWORD}` | 从 `.env` 读，不进仓库 |
| `MEDIA_ROOT` | `/data/media` | 媒体只读挂载 |
| `GUOYU_BOOTSTRAP_CODE` | `CHANGE_ME` | 一次性引导码。不要把真实值写进仓库或日志 |

## 安全红线

- 禁止客户端直连数据库。
- 家长 PIN 使用 Argon2id，参数见上文。4–6 位 PIN 只防误触，不能当成强密码。设备令牌可撤销。
- 日志不记录录音内容、家庭 PIN、引导码、配对码或 Bearer Token。
- 不要增加用 PIN 直接换设备令牌的接口。`/parent/sessions` 只换家长会话。
- 上传走 MIME 白名单 + 大小限制 + 路径规范化，防目录穿越；媒体目录默认只读。
- Flyway 只向前迁移。升级前备份 PG + 媒体目录。

## 启动与测试

在 `server/` 下执行。需要 JDK 17。`./mvnw test` 还需要本机 Docker，由 Testcontainers 启动 `postgres:16`。

```bash
cd server
./mvnw test
```

交互启动需要一套可连接的 PostgreSQL。口令和地址只放在环境变量里，不写入仓库：

```bash
cd server
export DB_HOST=localhost
export DB_PORT=5432
export DB_NAME=guoyu_english
export DB_USER=guoyu
export DB_PASSWORD=CHANGE_ME
export MEDIA_ROOT=/data/media
export SPRING_PROFILES_ACTIVE=local
./mvnw spring-boot:run
```

目前没有单独的 `application-local.yml`。未设置 `DB_PASSWORD` 时口令为空，数据库拒绝连接则进程起不来。健康检查不回传这些配置。

```bash
curl -sS http://127.0.0.1:8080/api/v1/system/health
```

本机 Compose 在 `deploy/`。家庭 NAS 尚未验收。
