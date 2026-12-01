package com.guoyu.english.learning;

import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.persistence.Timestamps;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.course.application.LessonQueryService;
import com.guoyu.english.course.dto.LessonDetail;
import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;
import com.guoyu.english.learning.infrastructure.DailyAssignmentMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.BDDMockito.given;

/** 使用 PostgreSQL 和真实 HTTP 验收领取、冻结及设备权限。 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TodayTaskTest {

    private static final String TODAY = "/api/v1/home/today?childId=";

    private static final String ASSIGNMENTS = "/api/v1/learning/assignments?childId=";

    private static final String CHILD_TIMEZONE = "America/Los_Angeles";

    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private LessonQueryService lessonQueryService;

    @Autowired
    private DailyAssignmentMapper assignmentMapper;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private TimeSource timeSource;

    private long familyId;

    @DynamicPropertySource
    static void registerDataSource(DynamicPropertyRegistry registry) {
        String local = System.getenv("S07_TEST_DATABASE");
        if (local == null) {
            registry.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///today");
            registry.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s08_" + UUID.randomUUID().toString().replace("-", "");
            registry.add("spring.flyway.schemas", () -> schema);
            registry.add("spring.datasource.url", () -> local + "?currentSchema=" + schema);
            registry.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            registry.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @BeforeEach
    void prepareFamilyAndClock() {
        jdbcTemplate.update("INSERT INTO family_account DEFAULT VALUES ON CONFLICT DO NOTHING");
        familyId = jdbcTemplate.queryForObject("SELECT id FROM family_account", Long.class);
        given(timeSource.now()).willReturn(Instant.parse("2026-11-05T15:59:59.999999999Z"));
    }

    @Test
    void concurrentDevicesShareFrozenTasksForSevenShanghaiDays() throws Exception {
        long child = createChild();
        String firstToken = bindDevice(child);
        String secondToken = bindDevice(child);
        CountDownLatch release = new CountDownLatch(1);
        CompletableFuture<JsonNode> firstRequest = requestOnRelease(release, () -> data(today(child, firstToken)));
        CompletableFuture<JsonNode> secondRequest = requestOnRelease(release,
                () -> data(assignments(child, secondToken, "")));
        release.countDown();

        JsonNode first = firstRequest.get(15, TimeUnit.SECONDS);
        JsonNode window = secondRequest.get(15, TimeUnit.SECONDS);
        JsonNode frozen = window.path("assignments");
        assertThat(frozen).hasSize(7);
        assertThat(window.path("issuedThrough").asText()).isEqualTo("2026-11-11");
        assertThat(issuedThrough(child)).isEqualTo(LocalDate.of(2026, 11, 11));
        assertThat(data(assignments(child, firstToken, ""))).isEqualTo(window);
        assertThat(frozen.get(0).path("snapshot")).isEqualTo(first.path("snapshot"));
        assertThat(frozen.get(0).path("taskId")).isEqualTo(first.path("taskId"));
        assertThat(frozen.get(0).path("snapshotHash")).isEqualTo(first.path("snapshotHash"));
        assertThat(Instant.parse(frozen.get(1).path("issuedAt").asText()))
                .isBefore(Instant.parse(frozen.get(1).path("activeFrom").asText()));
        assertThat(frozen.get(1).path("activeFrom").asText()).isEqualTo("2026-11-05T16:00:00Z");
        assertThat(frozen.get(1).path("activeUntil").asText()).isEqualTo("2026-11-06T16:00:00Z");
        assertThat(first.path("lessonId").asText()).isEqualTo("animals-001");
        assertThat(first.path("lessonVersion").asInt()).isEqualTo(1);
        assertThat(first.path("learningDay").asText()).isEqualTo("2026-11-05");
        assertThat(first.path("requiredStepIds")).map(JsonNode::asText)
                .containsExactly("step-listen", "step-speak", "step-recognize", "step-read", "step-game");
        JsonNode progress = first.path("stepProgress");
        assertThat(progress.size()).isEqualTo(5);
        for (String stepId : List.of("step-listen", "step-speak", "step-recognize", "step-read", "step-game")) {
            assertThat(progress.path(stepId).asInt(-1)).isZero();
        }
        assertThat(first.path("confirmedStars").asInt(-1)).isZero();
        assertThat(first.path("stickerGranted").isBoolean()).isTrue();
        assertThat(first.path("stickerGranted").booleanValue()).isFalse();
        JsonNode snapshot = first.path("snapshot");
        assertThat(snapshot.path("timezoneId").asText()).isEqualTo("Asia/Shanghai");
        assertThat(snapshot.path("completionRuleVersion").asInt()).isEqualTo(2);
        assertThat(snapshot.path("rewardRuleVersion").asInt()).isEqualTo(2);
        JsonNode questions = snapshot.at("/lesson/steps/2/questions");
        assertThat(questions).map(question -> question.path("questionId").asText())
                .containsExactly("q-cat", "q-dog", "q-rabbit", "q-bird", "q-fish");
        assertThat(questions.get(1).path("options")).map(option -> option.path("lexemeId").asText())
                .containsExactly("lexeme-dog", "lexeme-rabbit", "lexeme-bird");
        assertThat(snapshot.at("/lesson/steps/3/stepId").asText()).isEqualTo("step-read");
        assertThat(snapshot.at("/lesson/steps/3/required").asBoolean()).isTrue();
        JsonNode gameStep = snapshot.at("/lesson/steps/4");
        assertThat(gameStep.path("stepId").asText()).isEqualTo("step-game");
        assertThat(gameStep.path("stepType").asText()).isEqualTo("GAME");
        assertThat(gameStep.path("required").asBoolean()).isTrue();
        assertThat(gameStep.path("lexemeIds")).map(JsonNode::asText)
                .containsExactly("lexeme-cat", "lexeme-dog", "lexeme-rabbit", "lexeme-bird", "lexeme-fish");
        assertThat(assignmentCount(child)).isEqualTo(7);

        String persistedSnapshot = jdbcTemplate.queryForObject("""
                SELECT CAST(snapshot_json AS text) FROM daily_assignment WHERE task_id = ?
                """, String.class, first.path("taskId").asText());
        assertThat(first.path("snapshotHash").asText()).isEqualTo(Digests.sha256Hex(persistedSnapshot));

        jdbcTemplate.update("UPDATE course_theme SET name_zh = ? WHERE theme_id = ?", "改版动物", "theme-animals");
        try {
            LocalDate initialDay = LocalDate.of(2026, 11, 5);
            for (int index = 0; index < 7; index++) {
                LocalDate day = initialDay.plusDays(index);
                given(timeSource.now()).willReturn(day.atStartOfDay(SHANGHAI).toInstant());
                JsonNode task = data(today(child, secondToken));
                assertThat(task.path("learningDay").asText()).isEqualTo(day.toString());
                assertThat(task.path("taskId")).isEqualTo(frozen.get(index).path("taskId"));
                assertThat(task.path("snapshotHash")).isEqualTo(frozen.get(index).path("snapshotHash"));
                assertThat(task.path("snapshot")).isEqualTo(frozen.get(index).path("snapshot"));
                assertThat(assignmentCount(child)).isEqualTo(7);
            }

            given(timeSource.now()).willReturn(Instant.parse("2026-11-11T16:00:00Z"));
            JsonNode nextWindow = data(today(child, secondToken));
            assertThat(nextWindow.path("learningDay").asText()).isEqualTo("2026-11-12");
            assertThat(nextWindow.at("/snapshot/lesson/themeNameZh").asText()).isEqualTo("改版动物");
            assertThat(assignmentCount(child)).isEqualTo(14);
            assertThat(issuedThrough(child)).isEqualTo(LocalDate.of(2026, 11, 18));
        } finally {
            jdbcTemplate.update("UPDATE course_theme SET name_zh = ? WHERE theme_id = ?", "动物", "theme-animals");
        }
    }

    @Test
    void explicitRangeOnlyExtendsMissingDaysWithinSevenDayHorizon() {
        long child = createChild();
        String token = bindDevice(child);
        assertError(assignments(child, token, "&from=2026-11-04&days=1"), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(assignments(child, token, "&from=2026-11-11&days=2"), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(assignments(child, token, "&days=0"), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(assignments(child, token, "&days=8"), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(assignments(child, token, "&from=invalid"), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertThat(assignmentCount(child)).isZero();
        assertThat(issuedThrough(child)).isNull();

        JsonNode initial = data(assignments(child, token, ""));
        given(timeSource.now()).willReturn(Instant.parse("2026-11-05T16:00:00Z"));
        String query = "&from=2026-11-11&days=2";
        JsonNode extended = data(assignments(child, token, query));
        assertThat(extended.path("issuedThrough").asText()).isEqualTo("2026-11-12");
        assertThat(extended.path("assignments")).hasSize(2);
        assertThat(extended.at("/assignments/0")).isEqualTo(initial.at("/assignments/6"));
        assertThat(extended.at("/assignments/1/learningDay").asText()).isEqualTo("2026-11-12");
        assertThat(data(assignments(child, token, query))).isEqualTo(extended);
        assertThat(assignmentCount(child)).isEqualTo(8);
        assertThat(issuedThrough(child)).isEqualTo(LocalDate.of(2026, 11, 12));
    }

    @Test
    void databaseRejectsUpdatesToIssuedSnapshots() {
        long child = createChild();
        String token = bindDevice(child);
        JsonNode initial = data(assignments(child, token, ""));
        String taskId = initial.at("/assignments/1/taskId").asText();
        assertThatThrownBy(() -> jdbcTemplate.update("""
                UPDATE daily_assignment SET snapshot_json = snapshot_json || '{"changed": true}'::jsonb
                WHERE task_id = ?
                """, taskId))
                .isInstanceOf(DataIntegrityViolationException.class)
                .rootCause().isInstanceOfSatisfying(SQLException.class, exception -> {
                    assertThat(exception.getSQLState()).isEqualTo("23514");
                    assertThat(exception.getMessage()).contains("Issued daily assignments are immutable");
                });
        assertThat(data(assignments(child, token, ""))).isEqualTo(initial);
    }

    @Test
    void existingThreeStepSnapshotRemainsUnchangedAndKeepsOriginalHash() throws Exception {
        long child = createChild();
        String token = bindDevice(child);
        LocalDate legacyDay = LocalDate.of(2026, 11, 5);
        LessonDetail legacyLesson = lessonQueryService.getLesson("animals-001", 1);
        DailyAssignmentSnapshot legacySnapshot = new DailyAssignmentSnapshot(
                legacyDay,
                SHANGHAI.getId(),
                1,
                1,
                1,
                List.of("step-listen", "step-speak", "step-recognize"),
                legacyLesson);
        String legacyTaskId = "task-" + child + "-20261105";
        assignmentMapper.insert(
                legacyTaskId,
                child,
                legacyDay,
                legacyDay.atStartOfDay(SHANGHAI).toOffsetDateTime(),
                legacyDay.plusDays(1).atStartOfDay(SHANGHAI).toOffsetDateTime(),
                Timestamps.offset(Instant.parse("2026-11-05T01:00:00Z")),
                objectMapper.writeValueAsString(legacySnapshot));
        String originalHash = jdbcTemplate.queryForObject(
                "SELECT snapshot_hash FROM daily_assignment WHERE task_id = ?",
                String.class,
                legacyTaskId);

        JsonNode legacyResponse = data(today(child, token));
        assertThat(legacyResponse.path("taskId").asText()).isEqualTo(legacyTaskId);
        assertThat(legacyResponse.path("snapshotHash").asText()).isEqualTo(originalHash);
        assertThat(legacyResponse.path("requiredStepIds")).map(JsonNode::asText)
                .containsExactly("step-listen", "step-speak", "step-recognize");
        assertThat(legacyResponse.path("stepProgress").size()).isEqualTo(3);
        assertThat(legacyResponse.at("/snapshot/completionRuleVersion").asInt()).isEqualTo(1);
        assertThat(legacyResponse.at("/snapshot/lesson/steps").size()).isEqualTo(4);
        assertThat(legacyResponse.at("/snapshot/lesson/steps/3/required").asBoolean()).isFalse();
        assertThat(assignmentCount(child)).isEqualTo(7);

        given(timeSource.now()).willReturn(Instant.parse("2026-11-05T16:00:00Z"));
        JsonNode nextDay = data(today(child, token));
        assertThat(nextDay.path("learningDay").asText()).isEqualTo("2026-11-06");
        assertThat(nextDay.path("requiredStepIds")).map(JsonNode::asText)
                .containsExactly("step-listen", "step-speak", "step-recognize", "step-read", "step-game");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT snapshot_hash FROM daily_assignment WHERE task_id = ?",
                String.class,
                legacyTaskId)).isEqualTo(originalHash);
    }

    @Test
    void unavailableOrUnboundDevicesCannotReadOrIssueATask() {
        long boundChild = createChild();
        long unboundChild = createChild();
        String token = bindDevice(boundChild);

        assertError(today(unboundChild, token), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(today(boundChild, null), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertError(assignments(unboundChild, token, ""), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(assignments(boundChild, null, ""), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertThat(assignmentCount(unboundChild)).isZero();
        assertThat(assignmentCount(boundChild)).isZero();

        data(today(boundChild, token));
        jdbcTemplate.update("UPDATE client_device SET revoked = TRUE WHERE token_hash = ?", Digests.sha256Hex(token));
        assertError(today(boundChild, token), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertError(assignments(boundChild, token, ""), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertThat(assignmentCount(boundChild)).isEqualTo(7);
    }

    private long createChild() {
        return jdbcTemplate.queryForObject("""
                INSERT INTO child_profile (family_id, nickname, age_band, timezone_id)
                VALUES (?, ?, ?, ?) RETURNING id
                """, Long.class, familyId, "测试儿童", "AGE_6", CHILD_TIMEZONE);
    }

    private String bindDevice(long child) {
        UUID device = UUID.randomUUID();
        String token = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        jdbcTemplate.update("""
                INSERT INTO client_device (device_id, family_id, platform, token_hash) VALUES (?, ?, ?, ?)
                """, device, familyId, "H5", Digests.sha256Hex(token));
        jdbcTemplate.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", device, child);
        return token;
    }

    private CompletableFuture<JsonNode> requestOnRelease(CountDownLatch release, Supplier<JsonNode> request) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                assertThat(release.await(5, TimeUnit.SECONDS)).isTrue();
                return request.get();
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("并发领取被中断", exception);
            }
        });
    }

    private ResponseEntity<JsonNode> today(long child, String token) {
        return get(TODAY + child + "&timezoneId=" + CHILD_TIMEZONE, token);
    }

    private ResponseEntity<JsonNode> assignments(long child, String token, String query) {
        return get(ASSIGNMENTS + child + query, token);
    }

    private ResponseEntity<JsonNode> get(String path, String token) {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) {
            headers.setBearerAuth(token);
        }
        return restTemplate.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
    }

    private long assignmentCount(long child) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM daily_assignment WHERE child_id = ?",
                Long.class, child);
    }

    private LocalDate issuedThrough(long child) {
        return jdbcTemplate.queryForObject("SELECT issued_through FROM child_profile WHERE id = ?",
                LocalDate.class, child);
    }

    private static JsonNode data(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        JsonNode body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.path("code").asText()).isEqualTo("OK");
        return body.path("data");
    }

    private static void assertError(ResponseEntity<JsonNode> response, HttpStatus status, String code) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().path("code").asText()).isEqualTo(code);
        assertThat(response.getBody().path("data").isNull()).isTrue();
    }
}
