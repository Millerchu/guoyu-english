package com.guoyu.english.phonics;

import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;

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

import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.support.RepoPaths;

import static org.assertj.core.api.Assertions.assertThat;

/** 在 PostgreSQL 上验证正式迁移、练习授权及真实素材清单。 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PhonicsPracticeTest {

    private static final String PHONICS = "/api/v1/phonics/today";
    private static final String TODAY = "/api/v1/home/today";
    private static final Set<String> ANIMAL_WORDS = Set.of("cat", "dog", "bird", "fish", "rabbit");

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private JdbcTemplate db;

    private String token;
    private UUID deviceId;
    private long childId;
    private long unboundChildId;

    @DynamicPropertySource
    static void dataSource(DynamicPropertyRegistry registry) {
        String database = System.getenv("S07_TEST_DATABASE");
        if (database == null) {
            registry.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///phonics");
            registry.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s24_" + UUID.randomUUID().toString().replace("-", "");
            registry.add("spring.flyway.schemas", () -> schema);
            registry.add("spring.datasource.url", () -> database + "?currentSchema=" + schema);
            registry.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            registry.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @BeforeEach
    void bindDevice() {
        db.update("INSERT INTO family_account DEFAULT VALUES ON CONFLICT DO NOTHING");
        long familyId = db.queryForObject("SELECT id FROM family_account", Long.class);
        childId = insertChild(familyId);
        unboundChildId = insertChild(familyId);
        token = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        deviceId = UUID.randomUUID();
        db.update("""
                INSERT INTO client_device (device_id, family_id, platform, token_hash) VALUES (?, ?, 'H5', ?)
                """, deviceId, familyId, Digests.sha256Hex(token));
        db.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", deviceId, childId);
    }

    @Test
    void publishesPlayableVersionWithoutChangingFrozenTasksOrLearningLedger() throws Exception {
        String query = "?childId=" + childId;
        JsonNode before = data(get(TODAY + query, token));
        List<String> assignmentsBefore = assignmentHashes();

        JsonNode practice = data(get(PHONICS + query, token));
        assertThat(practice.path("packId").asText()).isEqualTo("phonics-001");
        assertThat(practice.path("version").asInt()).isEqualTo(2);
        JsonNode items = practice.path("items");
        assertThat(items).map(item -> item.path("letter").asText()).containsExactly("C", "D", "B", "F", "R", "T");
        assertThat(items).map(item -> item.path("phoneme").asText())
                .containsExactly("/k/", "/d/", "/b/", "/f/", "/r/", "/t/");
        assertThat(items).map(item -> item.path("correctOptionId").asText()).containsExactly(
                "lexeme-cat", "lexeme-dog", "lexeme-bird", "lexeme-fish", "lexeme-rabbit", "lexeme-cat");
        assertThat(items).map(item -> item.path("position").asText()).containsExactly(
                "INITIAL", "INITIAL", "INITIAL", "INITIAL", "INITIAL", "FINAL");
        assertThat(items.get(5).path("options")).map(option -> option.path("word").asText())
                .doesNotContain("rabbit");
        verifyManifest(practice);
        assertThat(data(get(PHONICS + query, token))).isEqualTo(practice);

        JsonNode after = data(get(TODAY + query, token));
        assertThat(after.path("requiredStepIds")).isEqualTo(before.path("requiredStepIds"));
        assertThat(after.path("snapshotHash")).isEqualTo(before.path("snapshotHash"));
        assertThat(assignmentHashes()).isEqualTo(assignmentsBefore);
        assertThat(db.queryForObject("SELECT count(*) FROM learning_event WHERE child_id = ?", Long.class, childId))
                .isZero();
        assertThat(db.queryForObject("SELECT count(*) FROM star_ledger WHERE child_id = ?", Long.class, childId))
                .isZero();
        assertThat(db.queryForObject("SELECT count(*) FROM sync_change_log WHERE child_id = ?", Long.class, childId))
                .isZero();
    }

    @Test
    void rejectsUnboundChildrenAndMissingOrRevokedDevices() {
        String query = "?childId=" + childId;
        assertError(get(PHONICS + query, null), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertError(get(PHONICS + "?childId=" + unboundChildId, token), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(get(PHONICS, token), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");

        db.update("UPDATE client_device SET revoked = TRUE WHERE device_id = ?", deviceId);
        assertError(get(PHONICS + query, token), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
    }

    private static void verifyManifest(JsonNode practice) throws Exception {
        Set<String> requiredPaths = new HashSet<>();
        for (JsonNode item : practice.path("items")) {
            assertThat(requiredPaths.add(item.path("audio").asText())).isTrue();
            assertThat(item.path("audio").asText()).startsWith("phonics/animals/v2/").endsWith(".mp3");
            JsonNode options = item.path("options");
            assertThat(options).hasSize(3);
            assertThat(options).map(option -> option.path("optionId").asText())
                    .doesNotHaveDuplicates().contains(item.path("correctOptionId").asText());
            for (JsonNode option : options) {
                assertThat(ANIMAL_WORDS).contains(option.path("word").asText());
                requiredPaths.add(option.path("image").asText());
                requiredPaths.add(option.path("audio").asText());
            }
        }

        Set<String> manifestPaths = new HashSet<>();
        for (JsonNode asset : practice.path("assets")) {
            String path = asset.path("path").asText();
            assertThat(manifestPaths.add(path)).isTrue();
            byte[] bytes = Files.readAllBytes(RepoPaths.mediaSamples().resolve(path));
            assertThat(asset.path("size").asLong()).isEqualTo(bytes.length);
            assertThat(asset.path("sha256").asText())
                    .isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)));
            assertThat(asset.path("mime").asText()).isEqualTo(path.endsWith(".mp3") ? "audio/mpeg" : "image/svg+xml");
        }
        assertThat(manifestPaths).hasSize(16).containsExactlyInAnyOrderElementsOf(requiredPaths);
    }

    private List<String> assignmentHashes() {
        return db.queryForList("""
                SELECT snapshot_hash FROM daily_assignment WHERE child_id = ? ORDER BY learning_day
                """, String.class, childId);
    }

    private long insertChild(long familyId) {
        return db.queryForObject("""
                INSERT INTO child_profile (family_id, nickname, age_band)
                VALUES (?, '测试儿童', 'AGE_6') RETURNING id
                """, Long.class, familyId);
    }

    private ResponseEntity<JsonNode> get(String path, String authorization) {
        HttpHeaders headers = new HttpHeaders();
        if (authorization != null) {
            headers.setBearerAuth(authorization);
        }
        return http.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
    }

    private static JsonNode data(ResponseEntity<JsonNode> response) {
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getHeaders().getCacheControl()).isEqualTo("no-store");
        assertThat(response.getBody().path("code").asText()).isEqualTo("OK");
        return response.getBody().path("data");
    }

    private static void assertError(ResponseEntity<JsonNode> response, HttpStatus status, String code) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody().path("code").asText()).isEqualTo(code);
    }
}
