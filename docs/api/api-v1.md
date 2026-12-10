# 果语 API v1

前缀为 `/api/v1`。JSON 响应使用 UTF-8，包含 `requestId`、`code`、`message`、`data` 和 UTC ISO-8601 `serverTime`。设备和家长会话都通过 `Authorization: Bearer <token>` 传递，接口按各自要求校验令牌。录音另外使用 multipart 上传、二进制读取和空响应删除。

## 配对与任务

| 方法与路径 | 权限及输入 | 成功响应的 `data` |
| --- | --- | --- |
| GET `/system/health` | 无 | `status`、应用构建 `version` |
| POST `/parent/bootstrap` | `Idempotency-Key`，正文 `bootstrapCode`、`newPin` | 家庭引导结果和 15 分钟 `parentToken` |
| POST `/parent/sessions` | 设备令牌，正文 `pin` | 15 分钟家长会话 |
| GET `/parent/children` | 家长令牌 | 儿童档案列表，`issuedThrough` 为已发行到的最后一个学习日，旧档案首次发行前为 `null` |
| POST `/parent/children` | 家长令牌、`Idempotency-Key`，正文 `nickname`、`ageBand`、`dailyMinutes`、`timezoneId` | HTTP 200，档案含 `childId`、`issuedThrough` 及建档时发行的 `assignments` |
| POST `/parent/pair-codes` | 家长令牌，正文 `deviceName`、`childIds` | `pairCode`、`childIds`、`expiresAt`，配对码 5 分钟内可兑换一次 |
| POST `/devices/pair` | 正文 `pairCode`、UUID `deviceId`、`platform`（`H5` 或 `ANDROID`） | `deviceId`、`deviceToken`、`childIds` |
| GET `/parent/devices` | 家长令牌 | 设备摘要及绑定儿童 |
| DELETE `/parent/devices/{deviceId}` | 家长令牌 | 撤销结果，重复撤销返回已撤销 |
| GET `/parent/dashboard?childId=` | 家长令牌（`childId` 可选） | 家长今日概览：家庭 `streamEpoch`、儿童今日任务与完成状态、累计及今日已确认星星、S13 跳过录音及补录摘要、已绑定设备列表 |
| GET `/learning/calendar?childId=&month=` | 设备令牌（须绑定该儿童）或同家庭家长令牌；`month` 格式 `YYYY-MM`，缺省按儿童档案时区取当月 | `childId`、`month`、`timezoneId`、`completedDays`、`completedDayCount` 与整月 `days` 数组 |
| GET `/lessons/{lessonId}?version=` | 无，查询发布的指定课程版本 | 课程主题、词条、句子、步骤与媒体元数据 |
| GET `/home/today?childId=` | 设备令牌，须绑定该儿童 | `taskId`、`lessonId`、`lessonVersion`、`learningDay`、`requiredStepIds`、`snapshotHash`、`snapshot`，以及初始 `stepProgress`、`confirmedStars`、`stickerGranted` |
| GET `/learning/assignments?childId=&from=&days=` | 设备令牌，须绑定该儿童。`from` 默认今日，格式为 `YYYY-MM-DD`。`days` 默认 7，范围为 1–7 | `issuedThrough` 和按学习日升序排列的 `assignments` |

两个不同的有效配对码同时首次绑定同一设备时，只允许一个成功。另一个请求返回 400 `INVALID_ARGUMENT`，其配对码仍可在有效期内使用，已成功的设备绑定保持不变。

建档在同一事务写入档案、今日起七天的任务和幂等记录。相同键和载荷重试返回当前档案与最初七个学习日的已发行任务。旧档案的建档重试只读已有任务。

任务发行、首页和同步按 `Asia/Shanghai` 计算学习日。首次领取或窗口用尽时，服务端补齐今日起七天。首页在已发行窗口内读取当天任务。批量领取的范围须落在今日至未来第六天内，服务端按需补齐截至请求末日的缺失任务。

`assignments` 每项含 `taskId`、`learningDay`、UTC 时间 `issuedAt`、`activeFrom`、`activeUntil`、`snapshotHash` 和 `snapshot`。生效区间包含起点，排除终点。未来任务可早于 `activeFrom` 发行。同一儿童同一天重复领取返回原快照与哈希。范围无效或设备未绑定该儿童返回 400 `INVALID_ARGUMENT`，无效或已撤销的设备令牌返回 401 `DEVICE_REVOKED`。

已发行的旧三步快照按原步骤完成。S12 起新发行的 `animals-001` 版本 1 任务必做步骤为五步（`step-listen`、`step-speak`、`step-recognize`、`step-read`、`step-game`）。当前 H5 首页通过 `/home/today` 取当天任务，并从 Pull 读取进度和奖励。

## 资源包

| 方法与路径 | 权限及输入 | 成功响应的 `data` |
| --- | --- | --- |
| GET `/content/packs?childId=&cursor=` | 设备令牌，须绑定指定儿童。首页省略 `cursor` | `packs`、`nextCursor` |
| GET `/content/packs/{packId}/manifest?version=` | 设备令牌，指定正整数版本 | 资源包版本信息及 `assets` |

版本信息含 `packId`、`version`、`lessonId`、`lessonVersion`、`minAppVersion`。目录按包 ID 升序、同包按版本降序分页，每页最多 20 条。下一页传回原 `nextCursor`，末页为 `null`。目录游标用于资源包查询。

`assets` 每项含相对路径 `path`、字节数 `size`、小写十六进制 `sha256` 和 `mime`，文件由同源 `/media/{path}` 提供。当前发布 `animals-l0`、`colors-l0` 和 `numbers-l0`，均为版本 1，分别对应 `animals-001`、`colors-001` 和 `numbers-001` 的版本 1。版本的文件元数据在发布时冻结。素材变更时发布新路径及包版本。

参数无效或设备未绑定指定儿童返回 400 `INVALID_ARGUMENT`，设备令牌失效返回 401 `DEVICE_REVOKED`，指定版本不存在返回 409 `PACK_VERSION_EXPIRED`。H5 读取目录后领取与当天课节匹配的指定版本。失败时继续使用已安装资源，并在下次在线同步重新读取目录。

## S24 自然拼读

`GET /phonics/today?childId=` 返回当前发布的练习版本。`childId` 为必填正整数，设备令牌须绑定该儿童。参数无效或未绑定返回 400 `INVALID_ARGUMENT`，令牌无效或已撤销返回 401 `DEVICE_REVOKED`。接口可以在没有当天必做任务时调用。

| `data` 字段 | 含义 |
| --- | --- |
| `packId`、`version` | 独立练习包，当前为 `phonics-001` 版本 1 |
| `items` | 按练习顺序返回。每题含 `itemId`、`letter`、`phoneme`、`position`（`INITIAL` 词首或 `FINAL` 词尾）及字母音相对路径 `audio` |
| `items[].options`、`items[].correctOptionId` | 每个选项含词条 `optionId`、英文 `word`、图片 `image` 及词音 `audio`。`correctOptionId` 指向本题唯一正确选项，供本机即时反馈 |
| `assets` | 本版练习使用的字母音、图片及词音。沿用资源包的 `path`、`size`、`sha256`、`mime`，从同源 `/media/{path}` 读取 |

H5 校验本版完整文件后可离线练习。S24 的作答与进度保存在本机，当前阶段无拼读作答接口或同步事件。练习不产生星星、课程步骤或每日打卡记录。

## S26 家长学习报告

| 方法与路径 | 周期 |
| --- | --- |
| GET `/parent/reports/weekly?childId=&weekStart=` | `weekStart` 可省略。指定时采用 `YYYY-MM-DD`，日期须为周一。范围含周一至周日 |
| GET `/parent/reports/monthly?childId=&month=` | `month` 可省略。指定时采用 `YYYY-MM`，范围为自然月 |

两条接口均需有效家长令牌和同家庭儿童 ID，响应包含 `Cache-Control: no-store`。参数无效、会话缺失或过期、儿童不属于该家庭返回 400 `INVALID_ARGUMENT`，绑定设备的家长会话已撤销返回 401 `DEVICE_REVOKED`。缺省周期用服务端时间与儿童档案时区确定，默认时区为 `Asia/Shanghai`。报告保留已入账的 `learningDay`。

| `data` 字段 | 口径 |
| --- | --- |
| `childId`、`timezoneId`、`periodStart`、`periodEnd` | 儿童和报告周期，两端日期均包含 |
| `days`、`completedDayCount`、`completedCourseCount` | `days` 逐日返回 `{learningDay,completed}`。S17 `daily_checkin` 提供完成日，每个完成日对应一节已完成的每日课程 |
| `firstReadBookCount` | 从 `book_first_completion` 按首读完成学习日计数。重复阅读另记 |
| `currentFamiliarWordCount` | `lexeme_familiarity` 中当前熟悉的词汇数。回看历史报告时也标为当前值 |
| `consecutiveDays`、`streakAsOfDay` | 复用 S25 连续天数，取报告末日与儿童当前学习日中较早者作为基准 |
| `speakSkips` | `skippedCount`、`pendingSupplementCount`、`microphonePermissionDeniedCount`、`microphoneUnavailableCount`。同儿童同日同一句合并多设备记录，按最新跳过原因分类。完成补录仍保留跳过记录，待补录减少 |
| `activeDurationSec` | 当前为 `null`，表示暂无权威会话时长。录音长度和事件时间差不计入有效学习时长 |

## S25 奖励页与连续徽章

`GET /rewards/summary?childId=` 返回奖励摘要，响应使用 `Cache-Control: no-store`。设备令牌须绑定该儿童。`childId` 无效或未绑定返回 400 `INVALID_ARGUMENT`，令牌无效或已撤销返回 401 `DEVICE_REVOKED`。

| `data` 字段 | 含义 |
| --- | --- |
| `childId`、`streamEpoch`、`projectionCursor` | 儿童、同步代次、读取时该儿童最后已提交的变更序号。序号用字符串表示，读取摘要不会推进设备 Pull 游标 |
| `confirmedStars` | 星星账本的累计已确认总数。应用按 `reward_summary` 的确认范围合并本机预估 |
| `consecutiveDays`、`asOfLearningDay` | 以儿童档案时区的服务器当日为基准。今天已打卡时从今天计算，今天仍可补齐时从昨天计算，两个日期均未打卡则为 0 |
| `latestCompletedDay` | 截至 `asOfLearningDay` 最近一次已打卡日期，无记录时为 `null` |
| `awards` | 按里程碑升序返回截至 `asOfLearningDay` 已获得的 `{milestone, awardedDay}`。`milestone` 为 3、7、14 或 30，`awardedDay` 是首次结算时达标那段连续记录中的第 N 个学习日 |

连续日期取自与 S17 日历相同的 `daily_checkin`。升级时按已有打卡补发。离线补传填平断档时重新计算相连日期，可补发多个里程碑。每个儿童每个里程碑只发一次，断档后保留已获得的徽章。查阅和获得徽章不产生星星。

## 同步

以下接口使用有效设备令牌。Push 逐条校验儿童绑定，Pull 校验指定儿童。有效设备 Pull 未绑定或不存在的儿童时返回 400 `INVALID_ARGUMENT`，不返回儿童数据，客户端保留配对。失效或已撤销的设备令牌仍返回 401 `DEVICE_REVOKED`。应用先取得代次，再 Push 本设备绑定儿童的待处理事件，然后领取今日任务并 Pull 当前儿童的变更。

| 方法与路径 | 请求 | 成功响应的 `data` |
| --- | --- | --- |
| GET `/sync/status` | 无查询参数 | `streamEpoch`、`authGeneration` |
| POST `/sync/push` | `schemaVersion: 2`、`streamEpoch`、`events`，最多 100 条且 UTF-8 正文不超过 256 KiB | `streamEpoch`、逐条 `results` |
| GET `/sync/pull` | `childId`、`streamEpoch`、`cursor`（首次用 `0`）、`limit`（1–500，服务端单页最多 20 条） | `streamEpoch`、`changes`、字符串 `nextCursor`、`hasMore` |

事件包含 UUID `eventId`、数值 `childId`、UTC ISO-8601 `occurredAt`、`eventType`、`stepId`，以及按事件类型填写的 `targetId`、`context`、`reason` 或 `payload`。听、说和读使用 `STEP_FINISHED`，分别传 `lexemeId` 或 `sentenceId`。已发行的规则 v1/v2 冻结任务仍接收原 `step-recognize` 完成事件。更早、没有快照且已经结束的学习日继续兼容原有同步。课程小游戏使用 `GAME_FINISHED`、`stepId=step-game`、`context=COURSE`。`targetId` 须等于该儿童在事件所属上海学习日的冻结课节 ID（目前为 `animals-001`），且必做步骤包含 `step-game`。错课、无快照或旧三步任务的新游戏事件逐条返回 `REJECTED / INVALID_ARGUMENT`，不记进度或奖励。相同已结算事件沿用原幂等回执。重试保持事件 ID、儿童、时间、类型、上下文和载荷。服务端按动作发生时间计算上海学习日，对新事件检查过去 30 天和未来 5 分钟窗口。缺少儿童或发生时间的历史本地事件保留在端侧。

`STEP_SKIPPED` 仅用于 `step-speak`。`targetId` 必须是本课句子 ID，`reason` 必须是 `MIC_PERMISSION_DENIED` 或 `MIC_UNAVAILABLE`，`context` 可缺省或填 `COURSE`。违反这组条件的事件逐条以 `INVALID_ARGUMENT` 拒绝。客户端在录音不可用且当前句示范自然结束后提供显式跳过。该句计入必做进度，`ACCEPTED` 和 `DUPLICATE` 的 `grantOutcomes` 均为空数组。补录另写 `STEP_FINISHED`，同一儿童、学习日、句子最多确认一颗 `SPEAK_STAR`。重复提交同一个跳过事件时，修改事件类型或原因会被拒绝。

每条 ACK 返回 `eventId` 和 `status`。状态为 `ACCEPTED` 或 `DUPLICATE` 时，返回 `streamEpoch`、字符串 `commitCursor` 和 `grantOutcomes`。状态为 `REJECTED` 时，返回 `code`，客户端保留被拒记录及其原因。相同事件 ID 携带不同载荷时以 `EVENT_ID_REUSED` 拒绝。事件、奖励和变更日志按单条事务提交，一个批次可以部分成功。每日贴纸 `CHECKIN_STICKER` 按当日 `daily_assignment.required_step_ids` 全部完成后触发（旧三步任务仍按三步完成，新五步任务需五步全部完成）。

Pull 条目包含递增 `seq`、`resource`、`operation`（`UPSERT` 或 `DELETE`）和 `value`。客户端按代次和儿童持久化变更与游标，两者在同一端侧事务提交。

| `resource` | `value` 与用途 |
| --- | --- |
| `reward_summary:{childId}` | `streamEpoch`、`settlementCursor`、累计 `confirmedStars`、接收窗口内的 `grants`。首页累计确认星加上该快照尚未覆盖的本机预估星 |
| `star_ledger:{grantKey}` | `grantKey`、`delta`。跟读键 `{childId}:{learningDay}:SPEAK_STAR:{sentenceId}`，读一句键 `{childId}:{learningDay}:READ_STAR:{sentenceId}`，课程小游戏键 `{childId}:{learningDay}:COURSE_GAME_STAR:{lessonId}` |
| `daily_step_progress:{childId}:{learningDay}:{stepId}` | `learningDay`、`stepId`、`completed`，回显已完成的步骤 |
| `daily_speak_skip:{childId}:{learningDay}:{sentenceId}` | `eventId`、`learningDay`、`targetId`、`reason`，回显跳过的句子。同一句存在 `SPEAK_STAR` 时回显已跟读 |
| `daily_checkin:{childId}:{learningDay}` | `learningDay`、`sticker: "CHECKIN_STICKER"`，回显当日贴纸 |
| `streak_summary:{childId}` | `consecutiveDays`、`asOfLearningDay`、`latestCompletedDay`、`awards`。子投影随迁移补发或新打卡写入，离线可显示最近确认结果 |
| `free_practice:{eventId}` | `context: "FREE"`、`lessonId`、`occurredAt`，记录已完成的自由复习 |
| `book_progress:{bookId}:{bookVersion}` | `bookId`、`bookVersion`、有效 `itemIds`、整本 `completed`、`rereadCount` |
| `speech_record:{recordingId}` | 仅含 `recordingId`。`UPSERT` 表示已发布私有录音，`DELETE` 表示该 ID 已永久删除 |

### S22 恢复

- `POST /parent/recovery` 接收 NAS 本地生成的 `code` 和 `newPin`。一次性码有效十分钟。原子消费并轮换旧设备、家长会话及配对码，返回短期家长会话用于重新配对。
- 在配置独立控制卷的部署上，正常 Push 已接受的 ACK 附 `receipt`。重复 ACK 使用原接受时间和代次签发相同凭据。旧 ACK 的凭据验证期为原接受后 30 天。
- `POST /parent/recovery-replays` 由重绑原设备并验证 PIN 的家长提交 `{streamEpoch, items: [{event, receipt?}]}`。逐条返回 `eventId`、`code` 和获准时的至多 15 分钟 `replayToken`。批准绑定当前代次、原设备、儿童和完整事件。缺凭据的待同步事件继续适用普通时间窗。
- `POST /sync/replay` 使用重绑后的设备令牌，正文同上并为每条附批准的 `replayToken`。仍以 100 条和 256 KiB 为上限，逐条返回 ACK。保留 `eventId`、`occurredAt` 和原奖励键，随后 Pull 新代次收敛。独立控制卷中已显式撤销的设备、签名或事件载荷不符、儿童已解绑、批准到期和超窗的未确认事件均拒绝。

### S23 绘本点读

`GET /books/current` 使用设备令牌，返回当前发布的 `bookId`、`version`、`title`、`titleZh`、有序 `items` 以及可校验播放文件的 `assets`。每个必读项包含 `pageId`、`itemId`、`pageNumber`、英文 `text`、图片和音频相对路径，以及时长 `durationMs`。H5 成功校验全套文件后缓存该版本。

点读事件使用 `BOOK_PAGE_READ`、`stepId=step-book`、`context=FREE` 和 `targetId=itemId`。正文的 `bookRead` 含 `bookId`、`bookVersion`、`pageId`、`itemId`、`playbackId`（与 `eventId` 相同）、`playbackResult=ended`、UTC `startedAt`、UUID `sessionId` 及可选 `readingCycleId`。客户端仅在对应可听音频自然结束时写入 outbox。服务端校验内容版本、必读项和播放时间，按儿童合并各设备的阅读记录。同一版本齐备后可计入首次整本完成，同书跨版本总本数最多为 1。显式重读轮次另计。绘本点读无课程奖励。

### S18 认一认作答

新发行的 `snapshot.completionRuleVersion=3` 任务通过 `QUESTION_ANSWERED` 提交每次选图。外层使用 `stepId=step-recognize`、`context=COURSE`、`targetId=questionId`。`payload` 包含：

| 字段 | 取值 |
| --- | --- |
| `taskId`、`activityType` | 当前学习日的冻结任务 ID、`RECOGNIZE` |
| `questionId`、`questionVersion`、`lexemeId` | 冻结题目 ID、课节版本、本题考查的词条 ID |
| `attemptGroupId`、`attemptId`、`attemptNo` | 设备在该任务题目的作答组 UUID、单次作答 UUID、从 1 递增的序号 |
| `sessionId`、`deviceActionSeq` | 当次页面会话 UUID、设备递增的作答顺序 |
| `selectedOptionIds` | 单元素数组，值为本题的稳定 `opt-*` ID |

服务端从快照读取选项和正确词条，忽略 `payload.result`。不属于该题的选项、当前学习日缺少已发行任务或 v3 任务使用旧认一认完成事件时，逐条返回 `INVALID_ARGUMENT`。设备以另一个事件占用同一题的同一尝试序号，或更换作答组，返回 `ATTEMPT_CONFLICT`。重复发送相同事件返回 `DUPLICATE`。乱序作答先保存，前序补齐后才计入答对进度。每题最终答对且覆盖所有冻结题目后确认步骤完成。

每个任务、词条只取冻结顺序中的第一道识图题。跨设备首次答案按发生时间、设备 ID、动作序号和事件 ID 排序，取最早一条作为独立样本。先错后对可完成题目，首答仍为错。熟悉度按最近两个独立任务的首次结果及有效跟读计算。

### S19 自由复习

`PRACTICE_FINISHED` 使用 `stepId=step-game`、`targetId=animals-001`、`context=FREE`。适用设备身份校验、时间窗口和逐条幂等规则。成功和重复 ACK 的 `grantOutcomes` 为空。复习写入独立 Pull 变更，星星、课程步骤和 `daily_checkin` 保持原值。复习可在没有当天任务时完成。

## S20 私有录音

| 方法与路径 | 权限及输入 | 成功响应 |
| --- | --- | --- |
| GET `/parent/children/{childId}/recording-settings` | 同家庭家长会话 | 200，`data.recordingSyncEnabled`，默认 `false` |
| PUT `/parent/children/{childId}/recording-settings` | 同家庭家长会话，正文 `{"recordingSyncEnabled": true}` 或 `{"recordingSyncEnabled": false}` | 200，返回更新后的设置 |
| PUT `/speech/records/{recordingId}` | 绑定儿童的设备令牌，须已开启同步。multipart 字段 `childId`、UUID `sourceEventId`、`durationMs`、小写十六进制 `sha256`、`file` | 201 新建，200 同 ID 同儿童同哈希重试，`data.recordingId` |
| GET `/speech/records/{recordingId}?childId=` | 绑定儿童的设备令牌或同家庭家长会话 | 200 音频或 206 Range，`Cache-Control: no-store` |
| DELETE `/speech/records/{recordingId}?childId=` | 同家庭家长会话 | 204。未知 ID 也在指定儿童作用域建立墓碑，重复删除仍为 204 |

每次新录制使用新的 UUID。允许录音文件先于学习事件抵达。录音单文件最多 5 MiB、30 秒，multipart 请求上限 6 MiB。服务端验证 SHA-256、容器、音轨及实际时长，支持 `audio/mp4`（AAC）、`audio/aac`、`audio/webm`（Opus）和 `audio/ogg`（Opus）。上传、关闭和删除与学习进度、打卡、奖励独立。关闭后拒绝新上传，已存文件仍可鉴权读取或由家长删除。服务端每日上海时间 03:00 清理满 30 天的录音。

同步关闭或身份未授权对应儿童返回 403 `FORBIDDEN`，无效或撤销的设备令牌返回 401 `DEVICE_REVOKED`。同 ID 内容冲突返回 409 `EVENT_CONFLICT`。哈希或参数错误返回 400 `INVALID_ARGUMENT`，尺寸或时长超限返回 413 `RECORDING_TOO_LARGE`，不支持或伪装的容器或音轨返回 415 `UNSUPPORTED_MEDIA_TYPE`。无记录、文件缺失或已存音频与登记的长度或 SHA-256 不符时，读取返回 404 `RECORDING_MISSING`。允许上传时，同 ID、同原始哈希的有效重传可修复损坏文件。已写入墓碑的 ID 在原授权范围内读取或上传时始终返回 410 `RECORDING_DELETED`。客户端收到 410 后终止该 ID 的上传。

删除先持久化独立控制卷的墓碑，再更新数据库和 Pull，最后清理录音文件。数据库投影或文件清理发生故障时由后台补齐，已持久化的墓碑继续阻止播放和上传。S20 提供服务端接口，现有 H5 和 Android 学习页面仍沿用设备本地回放。

## 家长今日概览与最小学习日历

- `GET /api/v1/parent/dashboard` 仅接受有效的 15 分钟家长会话令牌（`pt.`），响应带 `Cache-Control: no-store`。可选查询参数 `childId` 须归属当前家长家庭，越权或无效参数返回 400 `INVALID_ARGUMENT`，对应设备已被撤销导致会话失效返回 401 `DEVICE_REVOKED`。接口返回 `familyId`、`selectedChildId`、`currentDeviceId`、`streamEpoch`、`children`（每项含 `learningDay`、`todayTaskIssued`、`taskId`、`todayCompleted`、`stickerGranted`、`requiredStepIds`、`completedStepIds`、`confirmedStarsTotal`、`todayConfirmedStars`、`todaySkippedSpeakCount`、`todayPendingSpeakSupplementCount`、`todaySpeakSkips`、`lastSyncCursor`、`lastEventOccurredAt`）以及 `devices`（复用 `/parent/devices` 摘要，不含任何令牌或 PIN）。
- `GET /api/v1/learning/calendar?childId=&month=YYYY-MM` 支持绑定该儿童的活跃设备令牌或同家庭家长令牌，响应带 `Cache-Control: no-store`。完成日完全来自 `daily_checkin`（不提供独立签到接口），同一学习日多批完成事件只算 1 个完成日；`month` 缺省时按儿童档案 `timezone_id`（默认 `Asia/Shanghai`）计算当月，绝不使用服务器本地时区。响应一次性返回当月全部日期的 `days` 与升序去重的 `completedDays`、`completedDayCount`，不包含连续天数徽章或时长累计。

## 错误与重试

| 结果 | 客户端处理 |
| --- | --- |
| HTTP 400 `INVALID_ARGUMENT` | 检查请求、当前绑定或配对码 |
| HTTP 401 `DEVICE_REVOKED` | 停止同步，引导家长重新配对，保留本地学习记录 |
| HTTP 409 `EVENT_CONFLICT` / `STREAM_EPOCH_CHANGED` | 停止本轮同步，保留原队列。同步代次变化时提示家长检查家庭服务 |
| 单条 `EVENT_TOO_OLD`、`TIME_REVIEW_REQUIRED`、`EVENT_ID_REUSED`、`ATTEMPT_CONFLICT` | 记录该条拒绝原因 |
| HTTP 413 | 保留记录并按约定限制拆批 |
| HTTP 429 或网络、服务临时错误 | 保留队列。限流按 `Retry-After`，其他临时错误按退避间隔重试 |
