package com.guoyu.english.sync;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.springframework.transaction.support.TransactionTemplate;
import com.guoyu.english.auth.application.DeviceAuthenticator;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.guoyu.english.book.BookRead;
import com.guoyu.english.common.persistence.Timestamps;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.course.application.LessonQueryService;
import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;
import com.guoyu.english.learning.infrastructure.DailyAssignmentMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
class SyncLedgerTest {
    @Autowired MockMvc http;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired TransactionTemplate transactions;
    @Autowired SyncService service;
    @Autowired DeviceAuthenticator devices;
    @Autowired LessonQueryService lessonQueryService;
    @Autowired DailyAssignmentMapper assignmentMapper;

    @BeforeEach
    void cleanRuntimeTables() {
        db.execute("""
                TRUNCATE sync_change_log, badge_award, daily_checkin, star_ledger,
                         daily_step_progress, learning_event, daily_assignment,
                         device_child_binding, client_device, child_profile, family_account
                RESTART IDENTITY CASCADE
                """);
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String local = System.getenv("S07_TEST_DATABASE");
        if (local == null) {
            properties.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///sync");
            properties.add("spring.datasource.driver-class-name", () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            // Flyway 创建独立 schema，每次运行都从空库开始。
            String schema = "s07_" + UUID.randomUUID().toString().replace("-", "");
            properties.add("spring.flyway.schemas", () -> schema);
            properties.add("spring.datasource.url", () -> local + "?currentSchema=" + schema);
            properties.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            properties.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @Test
    void offlineEventsConvergeAcrossDevicesWithAtomicRewardsAndScopedPull() throws Exception {
        long family = db.queryForObject("insert into family_account default values returning id", Long.class);
        long child = child(family);
        long other = child(family);
        String first = device(family, child);
        String second = device(family, child);
        String epoch = read("/status", first, 200).at("/data/streamEpoch").asText();
        assertThat(epoch).isNotBlank();
        Instant time = LocalDate.now(ZoneId.of("Asia/Shanghai")).minusDays(1)
                .atStartOfDay(ZoneId.of("Asia/Shanghai")).toInstant();
        List<String> sentences = db.queryForList(
                "select sentence_id from lesson_step_sentence where lesson_id='animals-001' and lesson_version=1 and step_id='step-speak' order by sort_order",
                String.class);
        PushEvent speak = event(child, time, "step-speak", sentences.get(0));
        CompletableFuture<JsonNode> parallel = CompletableFuture.supplyAsync(() -> {
            try {
                return push(first, epoch, speak);
            } catch (Exception ex) {
                throw new IllegalStateException(ex);
            }
        });
        assertThat(List.of(status(push(first, epoch, speak)), status(parallel.get())))
                .containsExactlyInAnyOrder("ACCEPTED", "DUPLICATE");
        assertThat(status(push(second, epoch, event(child, time, "step-speak", sentences.get(0))))).isEqualTo("ACCEPTED");
        assertThat(count("star_ledger")).isEqualTo(1);
        JsonNode ack = push(first, epoch, speak).at("/data/results/0");
        assertThat(ack.path("grantOutcomes").get(0).path("status").asText()).isEqualTo("CONFIRMED");
        assertThat(ack.path("commitCursor").asLong()).isPositive();
        assertThat(push(first, epoch, speak).at("/data/results/0")).isEqualTo(ack);
        assertThat(db.queryForObject("select learning_day::text from star_ledger", String.class))
                .isEqualTo(time.atZone(ZoneId.of("Asia/Shanghai")).toLocalDate().toString());
        PushEvent changed = new PushEvent(speak.eventId(), child, time, "STEP_FINISHED", "step-listen", null, null);
        assertThat(push(first, epoch, changed).at("/data/results/0/code").asText()).isEqualTo("EVENT_ID_REUSED");
        JsonNode mixed = push(first, epoch, event(other,time,"step-listen",null),event(child,time,"step-listen",null));
        assertThat(status(mixed)).isEqualTo("REJECTED");
        assertThat(mixed.at("/data/results/1/status").asText()).isEqualTo("ACCEPTED");
        push(first, epoch, event(child,time,"step-recognize",null));
        assertThat(count("badge_award")).isZero();
        for (String sentence : sentences) {
            push(second, epoch, event(child,time,"step-speak",sentence));
        }
        push(first, epoch, event(child,time,"step-listen",null));
        assertThat(count("star_ledger")).isEqualTo(5);
        assertThat(count("daily_checkin")).isEqualTo(1);
        assertThat(count("badge_award")).isEqualTo(1);
        String path = "/pull?streamEpoch=" + epoch + "&childId=" + child + "&limit=1&cursor=";
        JsonNode page = read(path + "0", first, 200).get("data");
        assertThat(read(path + "0", first, 200).get("data")).isEqualTo(page);
        assertThat(page.get("hasMore").asBoolean()).isTrue();
        long cursor = 0;
        int seen = 0;
        do {
            page = read(path + cursor, first, 200).get("data");
            assertThat(page.get("changes").size()).isOne();
            long next = page.get("nextCursor").asLong();
            assertThat(next).isGreaterThan(cursor);
            cursor = next;
            seen++;
        } while (page.get("hasMore").asBoolean());
        assertThat(seen).isEqualTo(count("sync_change_log"));
        assertThat(read(path + cursor, first, 200).at("/data/changes").size()).isZero();
        JsonNode denied = read("/pull?streamEpoch=" + epoch + "&childId=" + other, first, 400);
        assertThat(denied.path("code").asText()).isEqualTo("INVALID_ARGUMENT");
        assertThat(denied.path("data").isNull()).isTrue();
        read(path + "0", first, 200);
        read("/pull?streamEpoch=stale&childId=" + child, first, 409);
        assertThat(push(first, epoch, event(child,time.minusSeconds(31L*86400),"step-listen",null))
                .at("/data/results/0/code").asText()).isEqualTo("EVENT_TOO_OLD");
        // 在事务最后的日志写入点制造真实 PostgreSQL 失败，之后可重试同一事件。
        PushEvent retry = event(child, Instant.now(), "step-speak", sentences.get(0));
        db.execute("alter table sync_change_log add constraint test_failure check (false) not valid");
        String body = body(epoch, retry);
        assertThat(http.perform(post("/api/v1/sync/push").header("Authorization", first)
                .contentType("application/json").content(body)).andReturn().getResponse().getStatus()).isEqualTo(500);
        assertThat(db.queryForObject("select count(*) from learning_event where event_id=?",
                Integer.class, UUID.fromString(retry.eventId()))).isZero();
        assertThat(count("star_ledger")).isEqualTo(5);
        db.execute("alter table sync_change_log drop constraint test_failure");
        assertThat(status(push(first, epoch, retry))).isEqualTo("ACCEPTED");
        var tooLarge = http.perform(post("/api/v1/sync/push").header("Authorization", first)
                .contentType("application/json").content(" ".repeat(256 * 1024 + 1))).andReturn().getResponse();
        assertThat(tooLarge.getStatus()).isEqualTo(413);
        verifyItemProgress(first, epoch, child, time.minusSeconds(86400));
        verifyCommitOrder(first, second, epoch, child);
        db.update("update client_device set revoked=true");
        assertThat(read(path + "0", first, 401).path("code").asText()).isEqualTo("DEVICE_REVOKED");
    }

    @Test
    void fiveStepTaskAndLegacyThreeStepSnapshotCompleteByFrozenRequiredSteps() throws Exception {
        long family = db.queryForObject("insert into family_account default values returning id", Long.class);
        long fiveStepChild = child(family);
        long legacyChild = child(family);
        String first = device(family, fiveStepChild);
        String second = device(family, fiveStepChild);
        db.update("insert into device_child_binding values (?,?)",
                devices.requireActive(first).getDeviceId(), legacyChild);
        String epoch = read("/status", first, 200).at("/data/streamEpoch").asText();

        // 1. 新五步任务通过 /home/today 冻结 requiredStepIds（含 step-read、step-game）
        var todayResponse = http.perform(get("/api/v1/home/today?childId=" + fiveStepChild)
                .header("Authorization", first)).andReturn().getResponse();
        assertThat(todayResponse.getStatus()).isEqualTo(200);
        JsonNode todayData = json.readTree(todayResponse.getContentAsByteArray()).path("data");
        assertThat(todayData.path("requiredStepIds")).map(JsonNode::asText)
                .containsExactly("step-listen", "step-speak", "step-recognize", "step-read", "step-game");
        LocalDate todayDay = LocalDate.parse(todayData.path("learningDay").asText());
        Instant now = todayDay.atStartOfDay(ZoneId.of("Asia/Shanghai")).toInstant();

        List<String> sentences = db.queryForList(
                "select sentence_id from lesson_step_sentence where lesson_id='animals-001' and lesson_version=1 and step_id='step-read' order by sort_order",
                String.class);
        assertThat(sentences).hasSize(5);

        push(first, epoch, event(fiveStepChild, now, "step-listen", null));
        for (String sentence : sentences) {
            push(first, epoch, event(fiveStepChild, now, "step-speak", sentence));
        }
        answerAll(first, epoch, fiveStepChild, now, todayData.path("taskId").asText());
        assertThat(countForChild("star_ledger", fiveStepChild)).isEqualTo(5);
        assertThat(countForChild("daily_checkin", fiveStepChild)).isZero();
        assertThat(countForChild("badge_award", fiveStepChild)).isZero();

        // 2. 读一句校验：缺目标/非法目标拒绝；同句不重复发星；与 SPEAK_STAR 独立
        assertThat(status(push(first, epoch, event(fiveStepChild, now, "step-read", null)))).isEqualTo("REJECTED");
        assertThat(status(push(first, epoch, event(fiveStepChild, now, "step-read", "unknown")))).isEqualTo("REJECTED");

        PushEvent readFirst = event(fiveStepChild, now, "STEP_FINISHED", "step-read", sentences.get(0), null);
        JsonNode readAck = push(first, epoch, readFirst).at("/data/results/0");
        assertThat(readAck.path("status").asText()).isEqualTo("ACCEPTED");
        assertThat(readAck.at("/grantOutcomes/0/grantKey").asText())
                .isEqualTo(fiveStepChild + ":" + todayDay + ":READ_STAR:" + sentences.get(0));
        assertThat(push(first, epoch, readFirst).at("/data/results/0/status").asText()).isEqualTo("DUPLICATE");
        assertThat(status(push(second, epoch, event(fiveStepChild, now, "step-read", sentences.get(0)))))
                .isEqualTo("ACCEPTED");
        assertThat(countForChild("star_ledger", fiveStepChild)).isEqualTo(6);

        for (String sentence : sentences.subList(1, sentences.size())) {
            push(first, epoch, event(fiveStepChild, now, "step-read", sentence));
        }
        assertThat(countForChild("star_ledger", fiveStepChild)).isEqualTo(10);
        assertThat(db.queryForObject(
                "select count(*) from daily_step_progress where child_id=? and step_id='step-read'",
                Integer.class, fiveStepChild)).isEqualTo(1);
        assertThat(countForChild("daily_checkin", fiveStepChild)).isZero();
        assertThat(countForChild("badge_award", fiveStepChild)).isZero();

        // 3. 课程小游戏校验：无 context、FREE、STEP_FINISHED+step-game、未知课程均拒绝
        assertThat(status(push(first, epoch, event(fiveStepChild, now, "GAME_FINISHED", "step-game", "animals-001", null))))
                .isEqualTo("REJECTED");
        assertThat(status(push(first, epoch, event(fiveStepChild, now, "GAME_FINISHED", "step-game", "animals-001", "FREE"))))
                .isEqualTo("REJECTED");
        assertThat(status(push(first, epoch, event(fiveStepChild, now, "STEP_FINISHED", "step-game", "animals-001", "COURSE"))))
                .isEqualTo("REJECTED");
        assertThat(status(push(first, epoch, event(fiveStepChild, now, "GAME_FINISHED", "step-game", "other-001", "COURSE"))))
                .isEqualTo("REJECTED");
        assertThat(countForChild("star_ledger", fiveStepChild)).isEqualTo(10);

        for (String otherLesson : List.of("colors-001", "numbers-001")) {
            assertCourseGameRejected(first, epoch, fiveStepChild, now, otherLesson);
        }
        assertCourseGameRejected(first, epoch, fiveStepChild, now.minusSeconds(86400), "animals-001");
        assertCourseGameRejected(first, epoch, legacyChild, now, "animals-001");

        // 4. 合法 COURSE 小游戏发 1 星并完成五步打卡贴纸，重放或跨设备重玩不重复发奖
        PushEvent gameEvent = event(fiveStepChild, now, "GAME_FINISHED", "step-game", "animals-001", "COURSE");
        JsonNode gameAck = push(first, epoch, gameEvent).at("/data/results/0");
        assertThat(gameAck.path("status").asText()).isEqualTo("ACCEPTED");
        assertThat(gameAck.at("/grantOutcomes/0/grantKey").asText())
                .isEqualTo(fiveStepChild + ":" + todayDay + ":COURSE_GAME_STAR:animals-001");
        assertThat(gameAck.at("/grantOutcomes/0/delta").asInt()).isEqualTo(1);
        assertThat(countForChild("star_ledger", fiveStepChild)).isEqualTo(11);
        assertThat(countForChild("daily_checkin", fiveStepChild)).isEqualTo(1);
        assertThat(countForChild("badge_award", fiveStepChild)).isEqualTo(1);

        assertThat(push(first, epoch, gameEvent).at("/data/results/0/status").asText()).isEqualTo("DUPLICATE");
        assertThat(status(push(second, epoch,
                event(fiveStepChild, now, "GAME_FINISHED", "step-game", "animals-001", "COURSE"))))
                .isEqualTo("ACCEPTED");
        PushEvent mutatedGame = new PushEvent(
                gameEvent.eventId(), fiveStepChild, now.plusSeconds(1), "GAME_FINISHED", "step-game", "animals-001", "COURSE");
        assertThat(push(first, epoch, mutatedGame).at("/data/results/0/code").asText()).isEqualTo("EVENT_ID_REUSED");
        assertThat(countForChild("star_ledger", fiveStepChild)).isEqualTo(11);
        assertThat(countForChild("daily_checkin", fiveStepChild)).isEqualTo(1);
        assertThat(countForChild("badge_award", fiveStepChild)).isEqualTo(1);

        // Pull 含 READ_STAR、COURSE_GAME_STAR、step-read/step-game 进度、11 颗确认星和当日贴纸
        List<String> resources = new java.util.ArrayList<>();
        int confirmedStars = -1;
        String pullCursor = "0";
        JsonNode pullData;
        do {
            pullData = read("/pull?streamEpoch=" + epoch + "&childId=" + fiveStepChild
                    + "&limit=100&cursor=" + pullCursor, first, 200).path("data");
            for (JsonNode change : pullData.path("changes")) {
                String resource = change.path("resource").asText();
                resources.add(resource);
                if (("reward_summary:" + fiveStepChild).equals(resource)) {
                    confirmedStars = change.path("value").path("confirmedStars").asInt(-1);
                }
            }
            pullCursor = pullData.path("nextCursor").asText();
        } while (pullData.path("hasMore").asBoolean());
        assertThat(confirmedStars).isEqualTo(11);
        assertThat(resources).contains(
                "star_ledger:" + fiveStepChild + ":" + todayDay + ":READ_STAR:" + sentences.get(0),
                "star_ledger:" + fiveStepChild + ":" + todayDay + ":COURSE_GAME_STAR:animals-001",
                "daily_step_progress:" + fiveStepChild + ":" + todayDay + ":step-read",
                "daily_step_progress:" + fiveStepChild + ":" + todayDay + ":step-game",
                "daily_checkin:" + fiveStepChild + ":" + todayDay);

        // 5. 旧三步快照：冻结为听、说、认时，三步完成即发放每日贴纸，不要求读一句与小游戏
        ZoneId shanghai = ZoneId.of("Asia/Shanghai");
        DailyAssignmentSnapshot legacySnapshot = new DailyAssignmentSnapshot(
                todayDay,
                shanghai.getId(),
                1,
                1,
                1,
                List.of("step-listen", "step-speak", "step-recognize"),
                lessonQueryService.getLesson("animals-001", 1));
        assignmentMapper.insert(
                "task-" + legacyChild + "-legacy",
                legacyChild,
                todayDay,
                todayDay.atStartOfDay(shanghai).toOffsetDateTime(),
                todayDay.plusDays(1).atStartOfDay(shanghai).toOffsetDateTime(),
                Timestamps.offset(now),
                json.writeValueAsString(legacySnapshot));

        assertCourseGameRejected(first, epoch, legacyChild, now, "animals-001");
        push(first, epoch, event(legacyChild, now, "step-listen", null));
        for (String sentence : sentences) {
            push(first, epoch, event(legacyChild, now, "step-speak", sentence));
        }
        push(first, epoch, event(legacyChild, now, "step-recognize", null));
        assertThat(countForChild("star_ledger", legacyChild)).isEqualTo(5);
        assertThat(countForChild("daily_checkin", legacyChild)).isEqualTo(1);
        assertThat(countForChild("badge_award", legacyChild)).isEqualTo(1);
    }

    @Test
    void microphoneSkipsCompleteSpeakWithoutStarsAndAllowOneRecordingReward() throws Exception {
        long family = db.queryForObject("insert into family_account default values returning id", Long.class);
        long child = child(family);
        String first = device(family, child);
        String second = device(family, child);
        String epoch = read("/status", first, 200).at("/data/streamEpoch").asText();
        var today = http.perform(get("/api/v1/home/today?childId=" + child).header("Authorization", first))
                .andReturn().getResponse();
        assertThat(today.getStatus()).isEqualTo(200);
        JsonNode task = json.readTree(today.getContentAsByteArray()).path("data");
        LocalDate day = LocalDate.parse(task.path("learningDay").asText());
        Instant time = day.atStartOfDay(ZoneId.of("Asia/Shanghai")).toInstant();
        List<String> sentences = db.queryForList(
                "select sentence_id from lesson_step_sentence where lesson_id='animals-001' and lesson_version=1 and step_id='step-speak' order by sort_order",
                String.class);
        assertThat(sentences).hasSize(5);
        String target = sentences.get(0);
        PushEvent skip = skipEvent(child, time, target, MicrophoneSkipReason.MIC_PERMISSION_DENIED);

        PushEvent noReason = event(child, time, "STEP_SKIPPED", "step-speak", target, null);
        PushEvent wrongStep = new PushEvent(UUID.randomUUID().toString(), child, time, "STEP_SKIPPED",
                "step-read", target, null, MicrophoneSkipReason.MIC_UNAVAILABLE);
        PushEvent wrongTarget = skipEvent(child, time, "no-such-sentence", MicrophoneSkipReason.MIC_UNAVAILABLE);
        JsonNode rejected = push(first, epoch, noReason, wrongStep, wrongTarget).at("/data/results");
        assertThat(rejected).map(ack -> ack.path("code").asText()).containsExactly(
                "INVALID_ARGUMENT", "INVALID_ARGUMENT", "INVALID_ARGUMENT");
        ObjectNode invalidReasonBody = (ObjectNode) json.readTree(body(epoch, skip));
        ((ObjectNode) invalidReasonBody.at("/events/0")).put("reason", 0);
        assertThat(pushJson(first, invalidReasonBody.toString()).at("/data/results/0/code").asText())
                .isEqualTo("INVALID_ARGUMENT");
        assertThat(count("learning_event")).isZero();

        db.execute("alter table sync_change_log add constraint reject_skip check (false) not valid");
        try {
            var failed = http.perform(post("/api/v1/sync/push").header("Authorization", first)
                    .contentType("application/json").content(body(epoch, skip))).andReturn().getResponse();
            assertThat(failed.getStatus()).isEqualTo(500);
            assertThat(count("learning_event")).isZero();
        } finally {
            db.execute("alter table sync_change_log drop constraint reject_skip");
        }

        JsonNode accepted = push(first, epoch, skip).at("/data/results/0");
        assertThat(accepted.path("status").asText()).isEqualTo("ACCEPTED");
        assertThat(accepted.path("grantOutcomes")).isEmpty();
        JsonNode duplicate = push(first, epoch, skip).at("/data/results/0");
        assertThat(duplicate.path("status").asText()).isEqualTo("DUPLICATE");
        assertThat(duplicate.path("commitCursor")).isEqualTo(accepted.path("commitCursor"));
        assertThat(duplicate.path("grantOutcomes")).isEmpty();
        PushEvent changedReason = new PushEvent(skip.eventId(), child, time, skip.eventType(), skip.stepId(), target,
                null, MicrophoneSkipReason.MIC_UNAVAILABLE);
        PushEvent changedType = new PushEvent(skip.eventId(), child, time, "STEP_FINISHED", skip.stepId(), target, null);
        assertThat(push(first, epoch, changedReason, changedType).at("/data/results"))
                .map(ack -> ack.path("code").asText()).containsExactly("EVENT_ID_REUSED", "EVENT_ID_REUSED");

        String pullPath = "/pull?streamEpoch=" + epoch + "&childId=" + child;
        JsonNode change = read(pullPath, second, 200).at("/data/changes/0");
        assertThat(change.path("resource").asText()).isEqualTo("daily_speak_skip:" + child + ":" + day + ":" + target);
        assertThat(change.at("/value/eventId").asText()).isEqualTo(skip.eventId());
        assertThat(change.at("/value/reason").asText()).isEqualTo("MIC_PERMISSION_DENIED");
        assertThat(count("sync_change_log")).isOne();
        assertThat(status(push(second, epoch, skipEvent(child, time, target, MicrophoneSkipReason.MIC_UNAVAILABLE))))
                .isEqualTo("ACCEPTED");
        assertThat(count("daily_step_progress")).isZero();

        for (String sentence : sentences.subList(1, sentences.size())) {
            assertThat(status(push(second, epoch, skipEvent(child, time, sentence, MicrophoneSkipReason.MIC_UNAVAILABLE))))
                    .isEqualTo("ACCEPTED");
        }
        assertThat(db.queryForList("select step_id from daily_step_progress", String.class)).containsExactly("step-speak");
        assertThat(count("star_ledger")).isZero();

        push(first, epoch, event(child, time, "step-listen", null));
        answerAll(first, epoch, child, time, task.path("taskId").asText());
        for (String sentence : sentences) {
            push(first, epoch, event(child, time, "step-read", sentence));
        }
        assertThat(count("badge_award")).isZero();
        push(first, epoch, event(child, time, "GAME_FINISHED", "step-game", "animals-001", "COURSE"));
        assertThat(count("badge_award")).isOne();

        PushEvent recorded = event(child, time, "step-speak", target);
        String grantKey = child + ":" + day + ":SPEAK_STAR:" + target;
        assertThat(push(second, epoch, recorded).at("/data/results/0/grantOutcomes/0/grantKey").asText()).isEqualTo(grantKey);
        assertThat(status(push(second, epoch, recorded))).isEqualTo("DUPLICATE");
        assertThat(status(push(first, epoch, event(child, time, "step-speak", target)))).isEqualTo("ACCEPTED");
        assertThat(db.queryForList("select grant_key from star_ledger where grant_key like '%:SPEAK_STAR:%'", String.class))
                .containsExactly(grantKey);
        assertThat(count("badge_award")).isOne();
    }

    @Test
    void frozenRecognizeUsesStableOptionsAndOnlyCountsIndependentFirstAnswers() throws Exception {
        long family = db.queryForObject("insert into family_account default values returning id", Long.class);
        long child = child(family);
        String token = device(family, child);
        String second = device(family, child);
        String epoch = read("/status", token, 200).at("/data/streamEpoch").asText();
        ZoneId zone = ZoneId.of("Asia/Shanghai");
        Instant now = LocalDate.now(zone).atStartOfDay(zone).toInstant();
        PushEvent bypass = event(child, now, "step-recognize", null);
        assertThat(status(push(token, epoch, bypass))).isEqualTo("REJECTED");
        var issued = http.perform(get("/api/v1/home/today?childId=" + child).header("Authorization", token))
                .andReturn().getResponse();
        JsonNode task = json.readTree(issued.getContentAsByteArray()).path("data");
        String taskId = task.path("taskId").asText();
        assertThat(status(push(token, epoch, bypass))).isEqualTo("REJECTED");
        assertThat(task.at("/snapshot/completionRuleVersion").asInt()).isEqualTo(3);

        UUID catGroup = UUID.randomUUID();
        PushEvent firstWrong = answer(child, now.plusSeconds(2), taskId, "cat", "opt-dog", catGroup, 1);
        PushEvent retryCorrect = answer(child, now.plusSeconds(3), taskId, "cat", "opt-cat", catGroup, 2);
        assertThat(status(push(token, epoch, retryCorrect))).isEqualTo("ACCEPTED");
        assertThat(count("recognize_first_answer")).isZero();
        for (String animal : List.of("dog", "rabbit", "bird", "fish")) {
            assertThat(status(push(token, epoch, answer(child, now, taskId, animal, "opt-" + animal,
                    UUID.randomUUID(), 1)))).isEqualTo("ACCEPTED");
        }
        assertThat(count("daily_step_progress")).isZero();

        ObjectNode sent = (ObjectNode) json.readTree(body(epoch, firstWrong));
        ((ObjectNode) sent.at("/events/0/payload")).put("result", "CORRECT");
        assertThat(status(pushJson(token, sent.toString()))).isEqualTo("ACCEPTED");
        assertThat(db.queryForObject("select correct from question_attempt where event_id=?", Boolean.class,
                UUID.fromString(firstWrong.eventId()))).isFalse();
        assertThat(db.queryForObject("select correct from recognize_first_answer where lexeme_id='lexeme-cat'",
                Boolean.class)).isFalse();
        assertThat(db.queryForObject("select familiar from lexeme_familiarity where lexeme_id='lexeme-cat'",
                Boolean.class)).isFalse();
        assertThat(db.queryForList("select step_id from daily_step_progress", String.class))
                .containsExactly("step-recognize");
        assertThat(status(push(token, epoch, firstWrong))).isEqualTo("DUPLICATE");

        PushEvent changedAttempt = answer(child, now, taskId, "cat", "opt-cat", catGroup, 1);
        PushEvent changedGroup = answer(child, now, taskId, "cat", "opt-cat", UUID.randomUUID(), 3);
        PushEvent foreignOption = answer(child, now, taskId, "cat", "opt-fish", catGroup, 3);
        assertThat(push(token, epoch, changedAttempt, changedGroup, foreignOption).at("/data/results"))
                .map(ack -> ack.path("code").asText())
                .containsExactly("ATTEMPT_CONFLICT", "ATTEMPT_CONFLICT", "INVALID_ARGUMENT");

        // 另一设备较早的首次答案在迟到后成为同一任务的唯一样本，已完成的课程进度保留。
        assertThat(status(push(second, epoch, answer(child, now.plusSeconds(1), taskId, "cat", "opt-cat",
                UUID.randomUUID(), 1)))).isEqualTo("ACCEPTED");
        assertThat(db.queryForList("select correct from recognize_first_answer where lexeme_id='lexeme-cat'",
                Boolean.class)).containsExactly(true);
        assertThat(count("daily_step_progress")).isOne();
        assertThat(count("star_ledger")).isZero();
        assertThat(db.queryForObject("select snapshot_hash from daily_assignment where task_id=?", String.class,
                taskId)).isEqualTo(task.path("snapshotHash").asText());
    }

    @Test
    void freePracticeSyncsOnceWithoutCourseProgressStarsOrCheckin() throws Exception {
        long family = db.queryForObject("insert into family_account default values returning id", Long.class);
        long child = child(family);
        String token = device(family, child);
        String epoch = read("/status", token, 200).at("/data/streamEpoch").asText();
        Instant time = Instant.now();
        push(token, epoch, event(child, time, "step-speak", "sent-i-see-a-cat"));
        int starsBefore = count("star_ledger");
        int checkinsBefore = count("daily_checkin");
        int progressBefore = count("daily_step_progress");
        PushEvent practice = event(child, time, "PRACTICE_FINISHED", "step-game", "animals-001", "FREE");
        assertThat(push(token, epoch, practice).at("/data/results/0/grantOutcomes")).isEmpty();
        assertThat(status(push(token, epoch, practice))).isEqualTo("DUPLICATE");
        assertThat(status(push(token, epoch,
                event(child, time, "PRACTICE_FINISHED", "step-game", "animals-001", "COURSE"))))
                .isEqualTo("REJECTED");
        assertThat(count("daily_assignment")).isZero();
        assertThat(count("star_ledger")).isEqualTo(starsBefore);
        assertThat(count("daily_checkin")).isEqualTo(checkinsBefore);
        assertThat(count("daily_step_progress")).isEqualTo(progressBefore);
        assertThat(db.queryForList("select context from learning_event where step_id='step-game'", String.class))
                .containsExactly("FREE");
        assertThat(read("/pull?streamEpoch=" + epoch + "&childId=" + child, token, 200).at("/data/changes"))
                .filteredOn(change -> change.path("resource").asText().startsWith("free_practice:"))
                .singleElement().satisfies(change -> assertThat(change.at("/value/context").asText()).isEqualTo("FREE"));
    }

    @Test
    void pictureBookRequiresEveryItemAndCountsOneBookAcrossDevicesAndRereads() throws Exception {
        long family = db.queryForObject("insert into family_account default values returning id", Long.class);
        long child = child(family);
        String first = device(family, child);
        String second = device(family, child);
        String epoch = read("/status", first, 200).at("/data/streamEpoch").asText();
        Instant time = Instant.now().minusSeconds(20);

        PushEvent last = bookRead(child, time, 6, "ended", null);
        assertThat(status(push(first, epoch, last))).isEqualTo("ACCEPTED");
        assertThat(status(push(first, epoch, last))).isEqualTo("DUPLICATE");
        assertThat(status(push(first, epoch, bookRead(child, time, 1, "stopped", null)))).isEqualTo("REJECTED");
        assertThat(count("book_first_completion")).isZero();
        for (int page = 1; page <= 5; page++) {
            assertThat(status(push(second, epoch, bookRead(child, time.minusSeconds(page), page, "ended", null))))
                    .isEqualTo("ACCEPTED");
        }
        assertThat(count("book_first_completion")).isOne();

        UUID cycle = UUID.randomUUID();
        for (int page = 1; page <= 6; page++) {
            assertThat(status(push(first, epoch, bookRead(child, time.plusSeconds(page), page, "ended", cycle))))
                    .isEqualTo("ACCEPTED");
        }
        assertThat(count("book_first_completion")).isOne();
        assertThat(count("book_reread_completion")).isOne();
        assertThat(db.queryForList("select distinct context from learning_event where step_id='step-book'",
                String.class)).containsExactly("FREE");
        assertThat(count("star_ledger")).isZero();
        assertThat(count("daily_step_progress")).isZero();
    }

    private static PushEvent bookRead(long child, Instant time, int page, String result, UUID cycle) {
        UUID id = UUID.randomUUID();
        String item = "line-0" + page;
        BookRead fact = new BookRead("little-cat-finds-home", 1, "page-0" + page, item, id, result,
                time.minusSeconds(12), UUID.randomUUID(), cycle);
        return new PushEvent(id.toString(), child, time, "BOOK_PAGE_READ", "step-book", item, "FREE", null, null, fact);
    }

    private void answerAll(String token, String epoch, long child, Instant time, String taskId) throws Exception {
        for (String animal : List.of("cat", "dog", "rabbit", "bird", "fish")) {
            assertThat(status(push(token, epoch, answer(child, time, taskId, animal, "opt-" + animal,
                    UUID.randomUUID(), 1)))).isEqualTo("ACCEPTED");
        }
    }

    private PushEvent answer(long child, Instant time, String taskId, String animal, String option,
            UUID group, int attempt) {
        UUID id = UUID.randomUUID();
        String question = "q-" + animal;
        return new PushEvent(id.toString(), child, time, "QUESTION_ANSWERED", "step-recognize", question,
                "COURSE", null, new QuestionAnswer(taskId, "RECOGNIZE", question, 2, "lexeme-" + animal,
                        group, id, attempt, List.of(option), group, (long) attempt));
    }

    private void verifyItemProgress(String token, String epoch, long child, Instant time) throws Exception {
        int before = count("daily_step_progress");
        assertThat(status(push(token, epoch, event(child, time, "step-listen", "unrelated")))).isEqualTo("REJECTED");
        for (String animal : List.of("cat", "dog", "rabbit", "bird")) {
            push(token, epoch, event(child, time, "step-listen", "lexeme-" + animal));
            push(token, epoch, event(child, time, "step-recognize", "q-" + animal));
        }
        assertThat(count("daily_step_progress")).isEqualTo(before);
        push(token, epoch, event(child, time, "step-listen", "lexeme-fish"));
        push(token, epoch, event(child, time, "step-recognize", "q-fish"));
        assertThat(count("daily_step_progress")).isEqualTo(before + 2);
    }

    private void verifyCommitOrder(String first, String second, String epoch, long child) throws Exception {
        long start = db.queryForObject("select max(seq) from sync_change_log", Long.class);
        String path = "/pull?streamEpoch=" + epoch + "&childId=" + child + "&cursor=" + start;
        CountDownLatch inserted = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        Instant today = Instant.now().minusSeconds(4 * 86400);
        var device = devices.requireActive(first);
        var writer = CompletableFuture.runAsync(() -> transactions.executeWithoutResult(tx -> {
            service.accept(device, epoch, event(child,today,"step-listen",null));
            inserted.countDown();
            try {
                if (!release.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("commit barrier timed out");
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(error);
            }
        }));
        assertThat(inserted.await(10, TimeUnit.SECONDS)).isTrue();
        var later = CompletableFuture.supplyAsync(() -> service.accept(devices.requireActive(second),
                epoch, event(child,today,"step-recognize",null)));
        try {
            JsonNode waiting = read(path, first, 200).get("data");
            assertThat(waiting.get("changes").size()).isZero();
            assertThat(waiting.get("nextCursor").asLong()).isEqualTo(start);
        } finally {
            release.countDown();
        }
        writer.get(10, TimeUnit.SECONDS);
        assertThat(later.get(10, TimeUnit.SECONDS).status()).isEqualTo("ACCEPTED");
        assertThat(read(path, first, 200).at("/data/changes").size()).isEqualTo(2);
    }

    private void assertCourseGameRejected(String token, String epoch, long child, Instant time, String lesson)
            throws Exception {
        List<String> tables = List.of("learning_event", "daily_step_progress", "star_ledger",
                "daily_checkin", "badge_award", "sync_change_log");
        List<Integer> before = tables.stream().map(table -> countForChild(table, child)).toList();
        JsonNode ack = push(token, epoch, event(child, time, "GAME_FINISHED", "step-game", lesson, "COURSE"))
                .at("/data/results/0");
        assertThat(ack.path("status").asText()).isEqualTo("REJECTED");
        assertThat(ack.path("code").asText()).isEqualTo("INVALID_ARGUMENT");
        assertThat(tables.stream().map(table -> countForChild(table, child)).toList()).isEqualTo(before);
    }

    private int count(String table) {
        return db.queryForObject("select count(*) from " + table, Integer.class);
    }

    private int countForChild(String table, long childId) {
        return db.queryForObject("select count(*) from " + table + " where child_id=?", Integer.class, childId);
    }

    private long child(long family) {
        return db.queryForObject("insert into child_profile(family_id,nickname,age_band) values (?,'demo','AGE_5') returning id",
                Long.class, family);
    }

    private String device(long family, long child) {
        UUID id = UUID.randomUUID();
        String token = "dt." + UUID.randomUUID();
        db.update("insert into client_device(device_id,family_id,platform,token_hash) values (?,?,'H5',?)",
                id, family, Digests.sha256Hex(token));
        db.update("insert into device_child_binding values (?,?)", id, child);
        return "Bearer " + token;
    }

    private PushEvent event(long child, Instant time, String step, String target) {
        return event(child, time, "STEP_FINISHED", step, target, null);
    }

    private PushEvent event(long child, Instant time, String eventType, String step, String target, String context) {
        return new PushEvent(UUID.randomUUID().toString(), child, time, eventType, step, target, context);
    }

    private PushEvent skipEvent(long child, Instant time, String target, MicrophoneSkipReason reason) {
        return new PushEvent(UUID.randomUUID().toString(), child, time, "STEP_SKIPPED", "step-speak", target, null, reason);
    }

    private String status(JsonNode envelope) {
        return envelope.at("/data/results/0/status").asText();
    }

    private String body(String epoch, PushEvent... events) throws Exception {
        return json.writeValueAsString(json.createObjectNode().put("schemaVersion", 2)
                .put("streamEpoch", epoch).set("events", json.valueToTree(events)));
    }

    private JsonNode push(String token, String epoch, PushEvent... events) throws Exception {
        return pushJson(token, body(epoch, events));
    }

    private JsonNode pushJson(String token, String body) throws Exception {
        var response = http.perform(post("/api/v1/sync/push").header("Authorization", token)
                .contentType("application/json").content(body)).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(200);
        return json.readTree(response.getContentAsByteArray());
    }

    private JsonNode read(String path, String token, int expected) throws Exception {
        var response = http.perform(get("/api/v1/sync" + path).header("Authorization", token))
                .andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(expected);
        return json.readTree(response.getContentAsByteArray());
    }
}
