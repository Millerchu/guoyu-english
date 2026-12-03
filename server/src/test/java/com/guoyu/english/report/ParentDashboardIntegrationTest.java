package com.guoyu.english.report;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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
import com.guoyu.english.auth.LogCapture;
import com.guoyu.english.sync.MicrophoneSkipReason;
import com.guoyu.english.sync.PushBatch;
import com.guoyu.english.sync.PushEvent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** S16 家长今日概览 PostgreSQL 集成测试：验证错 PIN 拒绝、概览与服务端一致、S13 跳过回显与撤销设备拒 Push。 */
@SpringBootTest
@AutoConfigureMockMvc
class ParentDashboardIntegrationTest {

    private static final String BOOTSTRAP_CODE = "S16-TEST-BOOTSTRAP";

    private static final String VALID_PIN = "246810";

    private static final String WRONG_PIN = "111111";

    @Autowired
    MockMvc http;

    @Autowired
    JdbcTemplate db;

    @Autowired
    ObjectMapper json;

    @BeforeEach
    void cleanRuntimeTables() {
        db.execute("""
                TRUNCATE sync_change_log, badge_award, daily_checkin, star_ledger,
                         daily_step_progress, learning_event, daily_assignment,
                         pair_code_child, pair_code, device_child_binding, client_device,
                         parent_session, pin_attempt, parent_credential, request_idempotency,
                         child_profile, family_account
                RESTART IDENTITY CASCADE
                """);
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("guoyu.auth.bootstrap-code", () -> BOOTSTRAP_CODE);
        String local = System.getenv("S07_TEST_DATABASE");
        if (local == null) {
            properties.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///dashboard");
            properties.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s16_" + UUID.randomUUID().toString().replace("-", "");
            properties.add("spring.flyway.schemas", () -> schema);
            properties.add("spring.datasource.url", () -> local + "?currentSchema=" + schema);
            properties.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            properties.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @Test
    void wrongPinCannotEnterDashboardMatchesServerAndRevokedDeviceCannotPush() throws Exception {
        try (LogCapture logs = new LogCapture()) {
            // 1. 引导家庭、建档并配对两台设备
            JsonNode bootstrap = postJson(
                    "/api/v1/parent/bootstrap",
                    null,
                    Map.of("bootstrapCode", BOOTSTRAP_CODE, "newPin", VALID_PIN),
                    "boot-" + UUID.randomUUID(),
                    200);
            String bootstrapParentToken = bootstrap.at("/data/parentToken").asText();

            JsonNode childCreated = postJson(
                    "/api/v1/parent/children",
                    bootstrapParentToken,
                    Map.of("nickname", "果果", "ageBand", "AGE_5", "dailyMinutes", 15, "timezoneId", "Asia/Shanghai"),
                    "child-" + UUID.randomUUID(),
                    200);
            long childId = childCreated.at("/data/childId").asLong();

            String pairCodeOne = postJson(
                    "/api/v1/parent/pair-codes",
                    bootstrapParentToken,
                    Map.of("childIds", List.of(childId), "deviceName", "儿童平板"),
                    null,
                    200).at("/data/pairCode").asText();
            UUID childDeviceId = UUID.randomUUID();
            String childDeviceToken = postJson(
                    "/api/v1/devices/pair",
                    null,
                    Map.of("pairCode", pairCodeOne, "deviceId", childDeviceId.toString(), "platform", "H5"),
                    null,
                    200).at("/data/deviceToken").asText();

            String pairCodeTwo = postJson(
                    "/api/v1/parent/pair-codes",
                    bootstrapParentToken,
                    Map.of("childIds", List.of(childId), "deviceName", "家长手机"),
                    null,
                    200).at("/data/pairCode").asText();
            UUID parentDeviceId = UUID.randomUUID();
            String parentDeviceToken = postJson(
                    "/api/v1/devices/pair",
                    null,
                    Map.of("pairCode", pairCodeTwo, "deviceId", parentDeviceId.toString(), "platform", "H5"),
                    null,
                    200).at("/data/deviceToken").asText();

            // 2. 错 PIN 无法建立家长会话，无法进入概览
            JsonNode wrongPinResp = postJson(
                    "/api/v1/parent/sessions",
                    parentDeviceToken,
                    Map.of("pin", WRONG_PIN),
                    null,
                    400);
            assertThat(wrongPinResp.path("code").asText()).isEqualTo("INVALID_ARGUMENT");

            // 未携带家长令牌访问概览被拒
            JsonNode noAuthResp = getJson("/api/v1/parent/dashboard", childDeviceToken, 400);
            assertThat(noAuthResp.path("code").asText()).isEqualTo("INVALID_ARGUMENT");

            // 3. 儿童设备推送今日学习进度（含 S13 跳过录音与部分补录）
            String epoch = getJson("/api/v1/sync/status", childDeviceToken, 200).at("/data/streamEpoch").asText();
            List<String> speakSentences = db.queryForList(
                    "SELECT sentence_id FROM lesson_step_sentence WHERE lesson_id='animals-001' AND lesson_version=1 AND step_id='step-speak' ORDER BY sort_order",
                    String.class);
            Instant now = Instant.now();
            push(childDeviceToken, epoch, new PushEvent(
                    UUID.randomUUID().toString(), childId, now, "STEP_FINISHED", "step-listen", null, "COURSE", null));
            // 第 1 句跳过录音且未补录
            push(childDeviceToken, epoch, new PushEvent(
                    UUID.randomUUID().toString(), childId, now, "STEP_SKIPPED", "step-speak",
                    speakSentences.get(0), "COURSE", MicrophoneSkipReason.MIC_PERMISSION_DENIED));
            push(parentDeviceToken, epoch, new PushEvent(
                    UUID.randomUUID().toString(), childId, now, "STEP_SKIPPED", "step-speak",
                    speakSentences.get(0), "COURSE", MicrophoneSkipReason.MIC_PERMISSION_DENIED));
            // 第 2 句先跳过再补录成功
            push(childDeviceToken, epoch, new PushEvent(
                    UUID.randomUUID().toString(), childId, now, "STEP_SKIPPED", "step-speak",
                    speakSentences.get(1), "COURSE", MicrophoneSkipReason.MIC_UNAVAILABLE));
            push(childDeviceToken, epoch, new PushEvent(
                    UUID.randomUUID().toString(), childId, now, "STEP_FINISHED", "step-speak",
                    speakSentences.get(1), "COURSE", null));

            // 4. 正确 PIN 换取家长会话并查看今日概览
            String parentToken = postJson(
                    "/api/v1/parent/sessions",
                    parentDeviceToken,
                    Map.of("pin", VALID_PIN),
                    null,
                    200).at("/data/parentToken").asText();

            JsonNode dashboard = getJson("/api/v1/parent/dashboard?childId=" + childId, parentToken, 200).get("data");
            assertThat(dashboard.path("selectedChildId").asLong()).isEqualTo(childId);
            assertThat(dashboard.path("currentDeviceId").asText()).isEqualTo(parentDeviceId.toString());
            assertThat(dashboard.path("streamEpoch").asText()).isEqualTo(epoch);
            assertThat(dashboard.path("devices")).hasSize(2);

            JsonNode childSummary = dashboard.path("children").get(0);
            assertThat(childSummary.path("todayTaskIssued").asBoolean()).isTrue();
            assertThat(childSummary.path("todayCompleted").asBoolean()).isFalse();
            assertThat(childSummary.path("confirmedStarsTotal").asInt()).isEqualTo(1);
            assertThat(childSummary.path("todayConfirmedStars").asInt()).isEqualTo(1);
            assertThat(childSummary.path("todaySkippedSpeakCount").asInt()).isEqualTo(2);
            assertThat(childSummary.path("todayPendingSpeakSupplementCount").asInt()).isEqualTo(1);
            assertThat(childSummary.path("todaySpeakSkips")).hasSize(2);

            for (String period : List.of("weekly", "monthly")) {
                String reportUrl = "/api/v1/parent/reports/" + period + "?childId=" + childId;
                getJson(reportUrl, childDeviceToken, 400);
                JsonNode report = getJson(reportUrl, parentToken, 200).path("data");
                assertThat(report.at("/speakSkips/skippedCount").asInt()).isEqualTo(2);
                assertThat(report.at("/speakSkips/pendingSupplementCount").asInt()).isEqualTo(1);
                assertThat(report.at("/speakSkips/microphonePermissionDeniedCount").asInt()).isEqualTo(1);
                assertThat(report.at("/speakSkips/microphoneUnavailableCount").asInt()).isEqualTo(1);
                assertThat(report.path("activeDurationSec").isNull()).isTrue();
            }

            // 5. 家长撤销儿童设备后，该设备 Push 被拒（DEVICE_REVOKED）
            var revokeResult = http.perform(delete("/api/v1/parent/devices/" + childDeviceId)
                            .header("Authorization", "Bearer " + parentToken))
                    .andReturn().getResponse();
            assertThat(revokeResult.getStatus()).isEqualTo(200);
            assertThat(json.readTree(revokeResult.getContentAsString()).at("/data/revoked").asBoolean()).isTrue();

            String pushBody = json.writeValueAsString(new PushBatch(2, epoch, List.of(json.valueToTree(new PushEvent(
                    UUID.randomUUID().toString(), childId, Instant.now(), "STEP_FINISHED", "step-recognize",
                    null, "COURSE", null)))));
            var rejectedPush = http.perform(post("/api/v1/sync/push")
                            .header("Authorization", "Bearer " + childDeviceToken)
                            .contentType("application/json")
                            .content(pushBody))
                    .andReturn().getResponse();
            assertThat(rejectedPush.getStatus()).isEqualTo(401);
            assertThat(json.readTree(rejectedPush.getContentAsString()).path("code").asText())
                    .isEqualTo("DEVICE_REVOKED");

            // 6. 日志不泄露 PIN、引导码或令牌
            String capturedLogs = logs.text();
            assertThat(capturedLogs).doesNotContain(VALID_PIN);
            assertThat(capturedLogs).doesNotContain(WRONG_PIN);
            assertThat(capturedLogs).doesNotContain(BOOTSTRAP_CODE);
            assertThat(capturedLogs).doesNotContain(parentToken);
            assertThat(capturedLogs).doesNotContain(childDeviceToken);
        }
    }

    @Test
    void reportWindowsMatchCalendarAndCountOnlyFirstBookCompletion() throws Exception {
        String parent = postJson("/api/v1/parent/bootstrap", null,
                Map.of("bootstrapCode", BOOTSTRAP_CODE, "newPin", VALID_PIN), "report-bootstrap", 200)
                .at("/data/parentToken").asText();
        long child = reportChild(parent, "Report A");
        long other = reportChild(parent, "Report B");
        String pairCode = postJson("/api/v1/parent/pair-codes", parent,
                Map.of("childIds", List.of(child), "deviceName", "Report device"), null, 200)
                .at("/data/pairCode").asText();
        UUID device = UUID.randomUUID();
        postJson("/api/v1/devices/pair", null, Map.of("deviceId", device, "pairCode", pairCode, "platform", "H5"),
                null, 200);

        for (String date : List.of("2024-02-25", "2024-02-26", "2024-02-29", "2024-03-01", "2024-03-03", "2024-03-04")) {
            db.update("INSERT INTO daily_checkin VALUES (?, ?)", child, LocalDate.parse(date));
        }
        db.update("INSERT INTO daily_checkin VALUES (?, DATE '2024-02-27')", other);
        recordBookCycle(child, device, OffsetDateTime.parse("2024-02-29T10:00:00Z"), null);
        recordBookCycle(child, device, OffsetDateTime.parse("2024-03-02T10:00:00Z"), UUID.randomUUID());

        String base = "/api/v1/parent/reports/";
        JsonNode week = getJson(base + "weekly?childId=" + child + "&weekStart=2024-02-26", parent, 200).path("data");
        assertThat(week.path("days")).hasSize(7);
        assertThat(week.path("periodEnd").asText()).isEqualTo("2024-03-03");
        assertThat(week.path("completedDayCount").asInt()).isEqualTo(4);
        assertThat(week.path("completedCourseCount").asInt()).isEqualTo(4);
        assertThat(week.path("firstReadBookCount").asLong()).isEqualTo(1);
        assertThat(week.path("consecutiveDays").asInt()).isEqualTo(1);

        JsonNode month = getJson(base + "monthly?childId=" + child + "&month=2024-02", parent, 200).path("data");
        JsonNode calendar = getJson("/api/v1/learning/calendar?childId=" + child + "&month=2024-02", parent, 200)
                .path("data");
        assertThat(month.path("days")).hasSize(29).isEqualTo(calendar.path("days"));
        assertThat(month.path("completedDayCount").asInt()).isEqualTo(3);
        assertThat(month.path("firstReadBookCount").asInt()).isEqualTo(1);
        JsonNode march = getJson(base + "monthly?childId=" + child + "&month=2024-03", parent, 200).path("data");
        assertThat(march.path("firstReadBookCount").asInt()).isZero();
        JsonNode otherReport = getJson(base + "monthly?childId=" + other + "&month=2024-02", parent, 200).path("data");
        assertThat(otherReport.path("completedDayCount").asInt()).isEqualTo(1);
        assertThat(otherReport.path("firstReadBookCount").asInt()).isZero();
        getJson(base + "weekly?childId=" + child + "&weekStart=2024-02-27", parent, 400);
        getJson(base + "monthly?childId=" + child + "&month=2024-13", parent, 400);
        getJson(base + "monthly?childId=999999", parent, 400);

        db.update("UPDATE parent_session SET expires_at = CURRENT_TIMESTAMP - interval '1 minute'");
        getJson(base + "weekly?childId=" + child, parent, 400);
    }

    private long reportChild(String parent, String nickname) throws Exception {
        return postJson("/api/v1/parent/children", parent, Map.of("nickname", nickname, "ageBand", "AGE_6"),
                "child-" + UUID.randomUUID(), 200).at("/data/childId").asLong();
    }

    private void recordBookCycle(long child, UUID device, OffsetDateTime endedAt, UUID cycle) {
        String book = "little-cat-finds-home";
        List<String> items = db.queryForList("SELECT item_id FROM book_required_item WHERE book_id = ? AND version = 1",
                String.class, book);
        for (String item : items) {
            UUID event = UUID.randomUUID();
            db.update("""
                    INSERT INTO learning_event(event_id, child_id, device_id, learning_day, occurred_at,
                                               step_id, target_id, request_hash, context)
                    VALUES (?, ?, ?, ?, ?, 'step-book', ?, repeat('a',64), 'FREE')
                    """, event, child, device, endedAt.toLocalDate(), endedAt, item);
            db.update("INSERT INTO book_read_event VALUES (?, ?, ?, 1, ?, ?, ?)",
                    event, child, book, item, cycle, endedAt);
        }
    }

    private void push(String token, String epoch, PushEvent event) throws Exception {
        String body = json.writeValueAsString(new PushBatch(2, epoch, List.of(json.valueToTree(event))));
        var res = http.perform(post("/api/v1/sync/push")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(body))
                .andReturn().getResponse();
        assertThat(res.getStatus()).isEqualTo(200);
        assertThat(json.readTree(res.getContentAsString()).at("/data/results/0/status").asText())
                .isEqualTo("ACCEPTED");
    }

    private JsonNode postJson(
            String url, String bearer, Object payload, String idempotencyKey, int expectedStatus) throws Exception {
        var req = post(url)
                .contentType("application/json")
                .content(json.writeValueAsString(payload));
        if (bearer != null) {
            req.header("Authorization", "Bearer " + bearer);
        }
        if (idempotencyKey != null) {
            req.header("Idempotency-Key", idempotencyKey);
        }
        var res = http.perform(req).andReturn().getResponse();
        assertThat(res.getStatus()).isEqualTo(expectedStatus);
        return json.readTree(res.getContentAsString());
    }

    private JsonNode getJson(String url, String bearer, int expectedStatus) throws Exception {
        var req = get(url);
        if (bearer != null) {
            req.header("Authorization", "Bearer " + bearer);
        }
        var res = http.perform(req).andReturn().getResponse();
        assertThat(res.getStatus()).isEqualTo(expectedStatus);
        return json.readTree(res.getContentAsString());
    }
}
