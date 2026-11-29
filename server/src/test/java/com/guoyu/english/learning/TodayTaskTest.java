package com.guoyu.english.learning;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.security.Digests;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;

/** 使用 PostgreSQL 和真实 HTTP 验收领取、冻结及设备权限。 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class TodayTaskTest {

    private static final String TODAY = "/api/v1/home/today?childId=";

    private static final String CHILD_TIMEZONE = "America/Los_Angeles";

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16");

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @MockitoBean
    private TimeSource timeSource;

    private long familyId;

    @DynamicPropertySource
    static void registerDataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void prepareFamilyAndClock() {
        jdbcTemplate.update("INSERT INTO family_account DEFAULT VALUES ON CONFLICT DO NOTHING");
        familyId = jdbcTemplate.queryForObject("SELECT id FROM family_account", Long.class);
        given(timeSource.now()).willReturn(Instant.parse("2026-11-05T15:59:59.999999999Z"));
    }

    @Test
    void concurrentDevicesReceiveOneFrozenTaskUntilShanghaiMidnight() throws Exception {
        long child = createChild();
        String firstToken = bindDevice(child);
        String secondToken = bindDevice(child);
        CountDownLatch release = new CountDownLatch(1);
        CompletableFuture<JsonNode> firstRequest = requestOnRelease(release, child, firstToken);
        CompletableFuture<JsonNode> secondRequest = requestOnRelease(release, child, secondToken);
        release.countDown();

        JsonNode first = firstRequest.get(15, TimeUnit.SECONDS);
        JsonNode second = secondRequest.get(15, TimeUnit.SECONDS);
        assertThat(first).isEqualTo(second);
        assertThat(first.path("lessonId").asText()).isEqualTo("animals-001");
        assertThat(first.path("lessonVersion").asInt()).isEqualTo(1);
        assertThat(first.path("learningDay").asText()).isEqualTo("2026-11-05");
        assertThat(first.path("requiredStepIds")).map(JsonNode::asText)
                .containsExactly("step-listen", "step-speak", "step-recognize");
        JsonNode progress = first.path("stepProgress");
        assertThat(progress.size()).isEqualTo(3);
        for (String stepId : List.of("step-listen", "step-speak", "step-recognize")) {
            assertThat(progress.path(stepId).asInt(-1)).isZero();
        }
        assertThat(first.path("confirmedStars").asInt(-1)).isZero();
        assertThat(first.path("stickerGranted").isBoolean()).isTrue();
        assertThat(first.path("stickerGranted").booleanValue()).isFalse();
        JsonNode snapshot = first.path("snapshot");
        assertThat(snapshot.path("timezoneId").asText()).isEqualTo("Asia/Shanghai");
        JsonNode questions = snapshot.at("/lesson/steps/2/questions");
        assertThat(questions).map(question -> question.path("questionId").asText())
                .containsExactly("q-cat", "q-dog", "q-rabbit", "q-bird", "q-fish");
        assertThat(questions.get(1).path("options")).map(option -> option.path("lexemeId").asText())
                .containsExactly("lexeme-dog", "lexeme-rabbit", "lexeme-bird");
        assertThat(assignmentCount(child)).isEqualTo(1);

        String persistedSnapshot = jdbcTemplate.queryForObject("""
                SELECT CAST(snapshot_json AS text) FROM daily_assignment WHERE child_id = ?
                """, String.class, child);
        assertThat(first.path("snapshotHash").asText()).isEqualTo(Digests.sha256Hex(persistedSnapshot));

        jdbcTemplate.update("UPDATE course_theme SET name_zh = ? WHERE theme_id = ?", "改版动物", "theme-animals");
        try {
            assertThat(data(today(child, firstToken))).isEqualTo(first);

            given(timeSource.now()).willReturn(Instant.parse("2026-11-05T16:00:00Z"));
            JsonNode nextDay = data(today(child, secondToken));
            assertThat(nextDay.path("learningDay").asText()).isEqualTo("2026-11-06");
            assertThat(nextDay.path("taskId").asText()).isNotEqualTo(first.path("taskId").asText());
            assertThat(nextDay.path("snapshotHash").asText()).isNotEqualTo(first.path("snapshotHash").asText());
            assertThat(nextDay.at("/snapshot/lesson/themeNameZh").asText()).isEqualTo("改版动物");
            assertThat(assignmentCount(child)).isEqualTo(2);
        } finally {
            jdbcTemplate.update("UPDATE course_theme SET name_zh = ? WHERE theme_id = ?", "动物", "theme-animals");
        }
    }

    @Test
    void unavailableOrUnboundDevicesCannotReadOrIssueATask() {
        long boundChild = createChild();
        long unboundChild = createChild();
        String token = bindDevice(boundChild);

        assertError(today(unboundChild, token), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(today(boundChild, null), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertThat(assignmentCount(unboundChild)).isZero();
        assertThat(assignmentCount(boundChild)).isZero();

        data(today(boundChild, token));
        jdbcTemplate.update("UPDATE client_device SET revoked = TRUE WHERE token_hash = ?", Digests.sha256Hex(token));
        assertError(today(boundChild, token), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertThat(assignmentCount(boundChild)).isEqualTo(1);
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

    private CompletableFuture<JsonNode> requestOnRelease(CountDownLatch release, long child, String token) {
        return CompletableFuture.supplyAsync(() -> {
            try {
                assertThat(release.await(5, TimeUnit.SECONDS)).isTrue();
                return data(today(child, token));
            } catch (InterruptedException exception) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException("并发领取被中断", exception);
            }
        });
    }

    private ResponseEntity<JsonNode> today(long child, String token) {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) {
            headers.setBearerAuth(token);
        }
        return restTemplate.exchange(TODAY + child + "&timezoneId=" + CHILD_TIMEZONE, HttpMethod.GET,
                new HttpEntity<>(headers), JsonNode.class);
    }

    private long assignmentCount(long child) {
        return jdbcTemplate.queryForObject("SELECT count(*) FROM daily_assignment WHERE child_id = ?",
                Long.class, child);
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
