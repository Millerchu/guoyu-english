package com.guoyu.english.calendar;

import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.TimeZone;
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
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.sync.PushBatch;
import com.guoyu.english.sync.PushEvent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** S17 最小学习日历 PostgreSQL 集成测试：验证同日两批去重、上海 23:30/00:30 跨日与鉴权。 */
@SpringBootTest
@AutoConfigureMockMvc
class LearningCalendarIntegrationTest {

    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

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
                         device_child_binding, client_device, child_profile, family_account
                RESTART IDENTITY CASCADE
                """);
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String local = System.getenv("S07_TEST_DATABASE");
        if (local == null) {
            properties.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///calendar");
            properties.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s17_" + UUID.randomUUID().toString().replace("-", "");
            properties.add("spring.flyway.schemas", () -> schema);
            properties.add("spring.datasource.url", () -> local + "?currentSchema=" + schema);
            properties.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            properties.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @Test
    void deduplicatesSameDayBatchesAndSplitsShanghaiMidnightBoundary() throws Exception {
        long family = db.queryForObject("INSERT INTO family_account DEFAULT VALUES RETURNING id", Long.class);
        long child = insertChild(family, "果果");
        long otherChild = insertChild(family, "豆豆");
        String deviceOne = insertDevice(family, child);
        String deviceTwo = insertDevice(family, child);
        String epoch = readJson("/api/v1/sync/status", deviceOne, 200).at("/data/streamEpoch").asText();

        List<String> speakSentences = db.queryForList(
                "SELECT sentence_id FROM lesson_step_sentence WHERE step_id='step-speak' ORDER BY sort_order",
                String.class);

        // 选择当前月内连续两天（避开 1 号跨月，确保两天落在同一个查询月份内）
        LocalDate todayShanghai = LocalDate.now(SHANGHAI);
        LocalDate dayTwo = todayShanghai.getDayOfMonth() >= 2 ? todayShanghai : todayShanghai;
        LocalDate dayOne = dayTwo.getDayOfMonth() >= 2 ? dayTwo.minusDays(1) : dayTwo.minusDays(2);
        if (dayOne.getMonth() != dayTwo.getMonth()) {
            dayTwo = dayOne;
            dayOne = dayTwo.minusDays(1);
        }
        YearMonth queryMonth = YearMonth.from(dayOne);

        // 上海时间 dayOne 23:30 与 dayTwo 00:30（UTC 同一天，但上海时区跨日）
        Instant shanghai2330 = dayOne.atTime(23, 30).atZone(SHANGHAI).toInstant();
        Instant shanghaiNext0030 = dayTwo.atTime(0, 30).atZone(SHANGHAI).toInstant();

        TimeZone original = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("UTC"));

            // 第一批：上海 dayOne 23:30 完成当日三步任务
            completeDayThreeSteps(deviceOne, epoch, child, shanghai2330, speakSentences);
            // 第二批：同一学习日（上海 dayOne 23:45）另一台设备再次提交完成事件，只应算 1 个完成日
            Instant shanghai2345 = dayOne.atTime(23, 45).atZone(SHANGHAI).toInstant();
            completeDayThreeSteps(deviceTwo, epoch, child, shanghai2345, speakSentences);

            // 上海次日 00:30 完成任务，应落到不同学习日 dayTwo
            completeDayThreeSteps(deviceOne, epoch, child, shanghaiNext0030, speakSentences);

            JsonNode calendar = readJson(
                    "/api/v1/learning/calendar?childId=" + child + "&month=" + queryMonth,
                    deviceOne,
                    200).get("data");

            assertThat(calendar.path("month").asText()).isEqualTo(queryMonth.toString());
            assertThat(calendar.path("timezoneId").asText()).isEqualTo("Asia/Shanghai");
            assertThat(calendar.path("completedDayCount").asInt()).isEqualTo(2);
            assertThat(calendar.path("completedDays")).hasSize(2);
            assertThat(calendar.path("completedDays").get(0).asText()).isEqualTo(dayOne.toString());
            assertThat(calendar.path("completedDays").get(1).asText()).isEqualTo(dayTwo.toString());
            assertThat(calendar.path("days")).hasSize(queryMonth.lengthOfMonth());
            assertThat(calendar.has("streakDays")).isFalse();
            assertThat(calendar.has("totalDurationSec")).isFalse();
        } finally {
            TimeZone.setDefault(original);
        }

        // 未绑定儿童拒绝访问
        readJson("/api/v1/learning/calendar?childId=" + otherChild + "&month=" + queryMonth, deviceOne, 400);
        // 撤销设备返回 DEVICE_REVOKED
        db.update("UPDATE client_device SET revoked = true WHERE token_hash = ?", Digests.sha256Hex(deviceOne));
        JsonNode revoked = readJson(
                "/api/v1/learning/calendar?childId=" + child + "&month=" + queryMonth,
                deviceOne,
                401);
        assertThat(revoked.path("code").asText()).isEqualTo("DEVICE_REVOKED");
    }

    private void completeDayThreeSteps(
            String token,
            String epoch,
            long childId,
            Instant occurredAt,
            List<String> speakSentences) throws Exception {
        push(token, epoch, new PushEvent(
                UUID.randomUUID().toString(), childId, occurredAt, "STEP_FINISHED", "step-listen", null, null, null));
        push(token, epoch, new PushEvent(
                UUID.randomUUID().toString(), childId, occurredAt, "STEP_FINISHED", "step-recognize", null, null, null));
        for (String sentenceId : speakSentences) {
            push(token, epoch, new PushEvent(
                    UUID.randomUUID().toString(), childId, occurredAt, "STEP_FINISHED", "step-speak",
                    sentenceId, null, null));
        }
    }

    private long insertChild(long familyId, String nickname) {
        return db.queryForObject(
                "INSERT INTO child_profile(family_id, nickname, age_band, timezone_id) VALUES (?, ?, 'AGE_5', 'Asia/Shanghai') RETURNING id",
                Long.class,
                familyId,
                nickname);
    }

    private String insertDevice(long familyId, long childId) {
        UUID deviceId = UUID.randomUUID();
        String token = "dt." + deviceId.toString().replace("-", "");
        db.update(
                "INSERT INTO client_device(device_id, family_id, platform, token_hash) VALUES (?, ?, 'H5', ?)",
                deviceId,
                familyId,
                Digests.sha256Hex(token));
        db.update(
                "INSERT INTO device_child_binding(device_id, child_id) VALUES (?, ?)",
                deviceId,
                childId);
        return token;
    }

    private void push(String token, String epoch, PushEvent... events) throws Exception {
        List<JsonNode> nodes = java.util.Arrays.stream(events)
                .<JsonNode>map(json::valueToTree)
                .toList();
        String body = json.writeValueAsString(new PushBatch(2, epoch, nodes));
        String response = http.perform(post("/api/v1/sync/push")
                        .header("Authorization", "Bearer " + token)
                        .contentType("application/json")
                        .content(body))
                .andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(response).path("code").asText()).isEqualTo("OK");
    }

    private JsonNode readJson(String url, String token, int expectedStatus) throws Exception {
        var result = http.perform(get(url).header("Authorization", "Bearer " + token)).andReturn().getResponse();
        assertThat(result.getStatus()).isEqualTo(expectedStatus);
        return json.readTree(result.getContentAsString());
    }
}
