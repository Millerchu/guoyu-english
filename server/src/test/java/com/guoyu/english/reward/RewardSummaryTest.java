package com.guoyu.english.reward;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import javax.sql.DataSource;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.recovery.ReplayBatch;
import com.guoyu.english.recovery.ReplayItem;
import com.guoyu.english.sync.PushEvent;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
class RewardSummaryTest {

    private static final String REWARDS = "/api/v1/rewards/summary";
    private static final String PULL = "/api/v1/sync/pull";
    private static final String PUSH = "/api/v1/sync/push";
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 3);
    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

    @TempDir static Path recoveryControl;

    @Autowired private MockMvc http;
    @Autowired private JdbcTemplate db;
    @Autowired private DataSource dataSource;
    @Autowired private ObjectMapper json;
    @MockitoBean private TimeSource timeSource;

    private long family;
    private String epoch;

    @DynamicPropertySource
    static void dataSource(DynamicPropertyRegistry registry) {
        registry.add("guoyu.recovery.control-root", RewardSummaryTest::recoveryControlPath);
        String database = System.getenv("S07_TEST_DATABASE");
        if (database == null) {
            registry.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///rewards");
            registry.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s25_" + UUID.randomUUID().toString().replace("-", "");
            registry.add("spring.flyway.schemas", () -> schema);
            registry.add("spring.datasource.url", () -> database + "?currentSchema=" + schema);
            registry.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            registry.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    private static String recoveryControlPath() {
        Path key = recoveryControl.resolve("receipt-key");
        if (Files.notExists(key)) {
            byte[] bytes = new byte[32];
            new SecureRandom().nextBytes(bytes);
            try {
                Files.write(key, bytes);
            } catch (IOException exception) {
                throw new UncheckedIOException(exception);
            }
        }
        return recoveryControl.toString();
    }

    @BeforeEach
    void setUp() {
        given(timeSource.now()).willReturn(Instant.parse("2026-12-03T04:00:00Z"));
        db.update("INSERT INTO family_account DEFAULT VALUES ON CONFLICT DO NOTHING");
        family = db.queryForObject("SELECT id FROM family_account", Long.class);
        epoch = db.queryForObject("SELECT stream_epoch::text FROM family_account", String.class);
    }

    @Test
    void delayedCheckinJoinsTwoRunsAndSettlesWithPullWhileDuplicateAndGapKeepExistingAwards() throws Exception {
        long child = newChild("Asia/Shanghai");
        String first = bindDevice(child);
        String second = bindDevice(child);
        LocalDate runStart = TODAY.minusDays(8);
        for (int offset : List.of(2, 0, 1, 7, 6, 5, 4)) {
            LocalDate day = runStart.plusDays(offset);
            assertThat(push(first, prepareCheckin(child, day), 200).path("status").asText()).isEqualTo("ACCEPTED");
        }
        JsonNode before = summary(first, child, 200).path("data");
        assertThat(before.path("consecutiveDays").asInt()).isEqualTo(4);
        assertThat(milestones(before)).containsExactly(3);

        LocalDate bridge = runStart.plusDays(3);
        PushEvent closingEvent = prepareCheckin(child, bridge);
        db.execute("""
                ALTER TABLE sync_change_log ADD CONSTRAINT test_reject_streak_log
                CHECK (resource NOT LIKE 'streak_summary:%') NOT VALID
                """);
        try {
            assertThat(push(second, closingEvent, 500).asText()).isEqualTo("INTERNAL_ERROR");
        } finally {
            db.execute("ALTER TABLE sync_change_log DROP CONSTRAINT test_reject_streak_log");
        }
        assertThat(db.queryForObject("SELECT count(*) FROM learning_event WHERE event_id = ?", Long.class,
                UUID.fromString(closingEvent.eventId()))).isZero();
        assertThat(db.queryForObject("""
                SELECT count(*) FROM daily_checkin WHERE child_id = ? AND learning_day = ?
                """, Long.class, child, bridge)).isZero();
        assertThat(milestones(summary(first, child, 200).path("data"))).containsExactly(3);

        JsonNode ack = push(second, closingEvent, 200);
        assertThat(ack.path("status").asText()).isEqualTo("ACCEPTED");
        JsonNode after = summary(first, child, 200).path("data");
        assertThat(after.path("projectionCursor").isTextual()).isTrue();
        assertThat(after.path("projectionCursor").asText()).isEqualTo(ack.path("commitCursor").asText());
        assertThat(after.path("streamEpoch").asText()).isEqualTo(epoch);
        assertThat(after.path("latestCompletedDay").asText()).isEqualTo(TODAY.minusDays(1).toString());
        assertThat(after.path("consecutiveDays").asInt()).isEqualTo(8);
        assertThat(milestones(after)).containsExactly(3, 7);
        assertThat(after.at("/awards/0/awardedDay").asText()).isEqualTo(runStart.plusDays(2).toString());
        assertThat(after.at("/awards/1/awardedDay").asText()).isEqualTo(runStart.plusDays(6).toString());

        JsonNode changes = pull(first, child, before.path("projectionCursor").asText());
        JsonNode streakChange = findChange(changes, "streak_summary:" + child);
        assertThat(streakChange.path("seq").asText()).isEqualTo(after.path("projectionCursor").asText());
        assertThat(streakChange.path("value").path("awards")).isEqualTo(after.path("awards"));
        assertThat(streakChange.at("/value/consecutiveDays").asInt()).isEqualTo(8);

        assertThat(push(second, closingEvent, 200).path("status").asText()).isEqualTo("DUPLICATE");
        assertThat(push(first, event(child, bridge, "step-listen", null), 200).path("status").asText())
                .isEqualTo("ACCEPTED");
        assertThat(pull(first, child, after.path("projectionCursor").asText())).isEmpty();

        LocalDate spokenDay = TODAY.minusDays(1);
        assertThat(push(first, event(child, spokenDay, "step-speak", "sent-i-see-a-cat"), 200).path("status").asText())
                .isEqualTo("ACCEPTED");
        JsonNode starChanges = pull(first, child, after.path("projectionCursor").asText());
        JsonNode stars = findChange(starChanges, "reward_summary:" + child).path("value");
        assertThat(stars.path("confirmedStars").asInt()).isEqualTo(1);
        assertThat(stars.at("/grants/0/grantKey").asText())
                .isEqualTo(child + ":" + spokenDay + ":SPEAK_STAR:sent-i-see-a-cat");

        given(timeSource.now()).willReturn(Instant.parse("2026-12-04T04:00:00Z"));
        JsonNode afterGap = summary(second, child, 200).path("data");
        assertThat(afterGap.path("consecutiveDays").asInt()).isZero();
        assertThat(afterGap.path("confirmedStars").asInt()).isEqualTo(1);
        assertThat(afterGap.path("awards")).isEqualTo(after.path("awards"));
    }

    @Test
    void readsOnlyForBoundDevicesAndCountsThroughTheChildsLocalDay() throws Exception {
        long child = newChild("America/Los_Angeles");
        long unbound = newChild("Asia/Shanghai");
        String device = bindDevice(child);
        JsonNode empty = summary(device, child, 200).path("data");
        assertThat(empty.path("latestCompletedDay").isNull()).isTrue();
        assertThat(empty.path("awards")).isEmpty();
        assertThat(empty.path("projectionCursor").asText()).isEqualTo("0");
        for (int offset = 2; offset >= 0; offset--) {
            PushEvent completion = prepareCheckin(child, TODAY.minusDays(offset));
            assertThat(push(device, completion, 200).path("status").asText()).isEqualTo("ACCEPTED");
        }
        JsonNode observed = summary(device, child, 200).path("data");
        assertThat(observed.path("asOfLearningDay").asText()).isEqualTo("2026-12-02");
        assertThat(observed.path("latestCompletedDay").asText()).isEqualTo("2026-12-02");
        assertThat(observed.path("consecutiveDays").asInt()).isEqualTo(2);
        assertThat(milestones(observed)).isEmpty();
        assertThat(db.queryForObject("SELECT awarded_day FROM streak_badge_award WHERE child_id = ?", LocalDate.class,
                child)).isEqualTo(TODAY);
        for (JsonNode change : pull(device, child, "0")) {
            if (("streak_summary:" + child).equals(change.path("resource").asText())) {
                assertThat(milestones(change.path("value"))).isEmpty();
            }
        }

        given(timeSource.now()).willReturn(Instant.parse("2026-12-03T08:30:00Z"));
        JsonNode tomorrow = summary(device, child, 200).path("data");
        assertThat(tomorrow.path("asOfLearningDay").asText()).isEqualTo("2026-12-03");
        assertThat(tomorrow.path("consecutiveDays").asInt()).isEqualTo(3);
        assertThat(milestones(tomorrow)).containsExactly(3);
        assertThat(summary(device, unbound, 400).path("code").asText()).isEqualTo("INVALID_ARGUMENT");

        db.update("UPDATE client_device SET revoked = true WHERE token_hash = ?", Digests.sha256Hex(device));
        assertThat(summary(device, child, 401).path("code").asText()).isEqualTo("DEVICE_REVOKED");
    }

    @Test
    void approvedRecoveryReplayAddsTheMissingCheckinAndPublishesOneBadge() throws Exception {
        long child = newChild("Asia/Shanghai");
        String device = bindDevice(child);
        for (int offset : List.of(3, 2)) {
            PushEvent completion = prepareCheckin(child, TODAY.minusDays(offset));
            assertThat(push(device, completion, 200).path("status").asText()).isEqualTo("ACCEPTED");
        }
        String before = summary(device, child, 200).at("/data/projectionCursor").asText();
        UUID nextEpoch = UUID.randomUUID();
        db.update("UPDATE family_account SET stream_epoch = ? WHERE id = ?", nextEpoch, family);
        epoch = nextEpoch.toString();
        Files.writeString(recoveryControl.resolve("restored-epoch"), epoch);

        String parent = SecretGenerator.PARENT_PREFIX + UUID.randomUUID();
        db.update("""
                INSERT INTO parent_session (family_id, device_id, token_hash, expires_at)
                SELECT family_id, device_id, ?, ? FROM client_device WHERE token_hash = ?
                """, Digests.sha256Hex(parent), timeSource.now().plusSeconds(900).atOffset(ZoneOffset.UTC),
                Digests.sha256Hex(device));
        PushEvent missing = prepareCheckin(child, TODAY.minusDays(1));
        ReplayBatch review = new ReplayBatch(epoch, List.of(new ReplayItem(missing, null, null)));
        JsonNode approval = postReplay("/api/v1/parent/recovery-replays", parent, review);
        assertThat(approval.at("/data/0/code").asText()).isEqualTo("OK");
        String ticket = approval.at("/data/0/replayToken").asText();
        assertThat(ticket).isNotBlank();
        ReplayBatch replay = new ReplayBatch(epoch, List.of(new ReplayItem(missing, null, ticket)));
        assertThat(postReplay("/api/v1/sync/replay", device, replay).at("/data/0/status").asText())
                .isEqualTo("ACCEPTED");
        assertThat(postReplay("/api/v1/sync/replay", device, replay).at("/data/0/status").asText())
                .isEqualTo("DUPLICATE");

        JsonNode changes = pull(device, child, before);
        assertThat(milestones(findChange(changes, "streak_summary:" + child).path("value"))).containsExactly(3);
        assertThat(db.queryForList("SELECT milestone FROM streak_badge_award WHERE child_id = ?", Integer.class, child))
                .containsExactly(3);
    }

    @Test
    void versionTenBackfillsExistingRunsAndPublishesToPreviouslySyncedChildren() throws Exception {
        String schema = "s25_upgrade_" + UUID.randomUUID().toString().replace("-", "");
        Flyway.configure().dataSource(dataSource).schemas(schema).target("9").load().migrate();
        long priorFamily = db.queryForObject("INSERT INTO " + schema + ".family_account DEFAULT VALUES RETURNING id",
                Long.class);
        long priorChild = db.queryForObject("INSERT INTO " + schema
                + ".child_profile (family_id, nickname, age_band, timezone_id)"
                + " VALUES (?, '升级测试', 'AGE_6', 'Unknown/Legacy') RETURNING id", Long.class, priorFamily);
        db.update("INSERT INTO " + schema + ".daily_checkin (child_id, learning_day)"
                + " SELECT ?, date '2026-09-10' + n FROM generate_series(0, 34) n", priorChild);
        long oldCursor = db.queryForObject("INSERT INTO " + schema
                + ".sync_change_log (child_id, resource, value) VALUES (?, 'old_projection', '{}') RETURNING seq",
                Long.class, priorChild);

        Flyway.configure().dataSource(dataSource).schemas(schema).load().migrate();
        assertThat(db.queryForList("SELECT awarded_day FROM " + schema
                + ".streak_badge_award WHERE child_id = ? ORDER BY milestone", LocalDate.class, priorChild))
                .containsExactly(LocalDate.of(2026, 9, 12), LocalDate.of(2026, 9, 16),
                        LocalDate.of(2026, 9, 23), LocalDate.of(2026, 10, 9));
        String published = db.queryForObject("SELECT value::text FROM " + schema
                + ".sync_change_log WHERE child_id = ? AND seq > ? AND resource = ?",
                String.class, priorChild, oldCursor, "streak_summary:" + priorChild);
        assertThat(milestones(json.readTree(published))).containsExactly(3, 7, 14, 30);
    }

    private long newChild(String timeZone) {
        return db.queryForObject("""
                INSERT INTO child_profile (family_id, nickname, age_band, timezone_id)
                VALUES (?, '徽章测试', 'AGE_6', ?) RETURNING id
                """, Long.class, family, timeZone);
    }

    private String bindDevice(long child) {
        String token = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        UUID deviceId = UUID.randomUUID();
        db.update("INSERT INTO client_device (device_id, family_id, platform, token_hash) VALUES (?, ?, 'H5', ?)",
                deviceId, family, Digests.sha256Hex(token));
        db.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", deviceId, child);
        return token;
    }

    private PushEvent prepareCheckin(long child, LocalDate day) {
        db.update("""
                INSERT INTO daily_step_progress (child_id, learning_day, step_id)
                VALUES (?, ?, 'step-speak'), (?, ?, 'step-recognize')
                """, child, day, child, day);
        return event(child, day, "step-listen", null);
    }

    private PushEvent event(long child, LocalDate day, String step, String target) {
        return new PushEvent(UUID.randomUUID().toString(), child, day.atStartOfDay(SHANGHAI).toInstant(),
                "STEP_FINISHED", step, target, null);
    }

    private JsonNode push(String token, PushEvent event, int status) throws Exception {
        String payload = json.writeValueAsString(Map.of("schemaVersion", 2, "streamEpoch", epoch, "events",
                List.of(event)));
        var response = http.perform(post(PUSH).header("Authorization", "Bearer " + token)
                .contentType("application/json").content(payload)).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(status);
        return json.readTree(response.getContentAsByteArray()).at(status == 200 ? "/data/results/0" : "/code");
    }

    private JsonNode summary(String token, long child, int status) throws Exception {
        var response = http.perform(get(REWARDS).header("Authorization", "Bearer " + token)
                .param("childId", Long.toString(child))).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(status);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
        return json.readTree(response.getContentAsByteArray());
    }

    private JsonNode pull(String token, long child, String cursor) throws Exception {
        var response = http.perform(get(PULL).header("Authorization", "Bearer " + token)
                .param("childId", Long.toString(child)).param("streamEpoch", epoch)
                .param("cursor", cursor)).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(200);
        return json.readTree(response.getContentAsByteArray()).at("/data/changes");
    }

    private JsonNode postReplay(String path, String token, ReplayBatch request) throws Exception {
        var response = http.perform(post(path).header("Authorization", "Bearer " + token)
                .contentType("application/json").content(json.writeValueAsString(request))).andReturn().getResponse();
        assertThat(response.getStatus()).isEqualTo(200);
        return json.readTree(response.getContentAsByteArray());
    }

    private static JsonNode findChange(JsonNode changes, String resource) {
        for (JsonNode change : changes) {
            if (resource.equals(change.path("resource").asText())) {
                return change;
            }
        }
        throw new AssertionError("缺少 Pull 变更 " + resource);
    }

    private static List<Integer> milestones(JsonNode summary) {
        List<Integer> days = new ArrayList<>();
        summary.path("awards").forEach(award -> days.add(award.path("milestone").asInt()));
        return days;
    }
}
