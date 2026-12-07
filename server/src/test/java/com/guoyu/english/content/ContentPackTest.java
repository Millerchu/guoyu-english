package com.guoyu.english.content;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.HexFormat;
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
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.support.RepoPaths;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
class ContentPackTest {

    private static final String PACKS = "/api/v1/content/packs";
    private static final String ANIMALS_MANIFEST = PACKS + "/animals-l0/manifest?version=1";
    private static final String ANIMALS_V2_MANIFEST = PACKS + "/animals-l0/manifest?version=2";

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16");

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private JdbcTemplate jdbc;

    private String deviceToken;
    private long childId;
    private long unboundChildId;

    @DynamicPropertySource
    static void dataSource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void bindDevice() {
        jdbc.update("INSERT INTO family_account DEFAULT VALUES ON CONFLICT DO NOTHING");
        long familyId = jdbc.queryForObject("SELECT id FROM family_account", Long.class);
        childId = insertChild(familyId);
        unboundChildId = insertChild(familyId);
        deviceToken = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        UUID deviceId = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO client_device (device_id, family_id, platform, token_hash)
                VALUES (?, ?, 'H5', ?)
                """, deviceId, familyId, Digests.sha256Hex(deviceToken));
        jdbc.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", deviceId, childId);
    }

    @Test
    void publishedManifestMatchesEveryAnimalAssetAndKeepsFrozenMetadata() throws Exception {
        JsonNode catalogue = data(get(cataloguePath(childId), deviceToken));
        assertThat(catalogue.path("packs"))
                .map(pack -> pack.path("packId").asText() + ":" + pack.path("version").asInt())
                .containsExactly("animals-l0:2", "animals-l0:1", "colors-l0:2", "colors-l0:1",
                        "numbers-l0:2", "numbers-l0:1");
        assertThat(catalogue.at("/packs/0/packId").asText()).isEqualTo("animals-l0");
        assertThat(catalogue.at("/packs/0/version").asInt()).isEqualTo(2);
        assertThat(catalogue.at("/packs/0/lessonId").asText()).isEqualTo("animals-001");
        assertThat(catalogue.at("/packs/0/lessonVersion").asInt()).isEqualTo(2);
        assertThat(catalogue.at("/packs/1/packId").asText()).isEqualTo("animals-l0");
        assertThat(catalogue.at("/packs/1/version").asInt()).isEqualTo(1);
        assertThat(catalogue.at("/packs/1/lessonId").asText()).isEqualTo("animals-001");
        assertThat(catalogue.at("/packs/1/lessonVersion").asInt()).isEqualTo(1);
        assertThat(catalogue.at("/packs/2/packId").asText()).isEqualTo("colors-l0");
        assertThat(catalogue.at("/packs/2/version").asInt()).isEqualTo(2);
        assertThat(catalogue.at("/packs/2/lessonId").asText()).isEqualTo("colors-001");
        assertThat(catalogue.at("/packs/2/lessonVersion").asInt()).isEqualTo(2);
        assertThat(catalogue.path("nextCursor").isNull()).isTrue();

        JsonNode manifestV2 = data(get(ANIMALS_V2_MANIFEST, deviceToken));
        Set<String> expectedV2 = new HashSet<>();
        addSamplePaths(expectedV2, "audio/animals/v2", ".mp3");
        addSamplePaths(expectedV2, "image/animals", ".svg");
        assertThat(manifestV2.path("assets")).hasSize(15);
        Set<String> actualV2 = new HashSet<>();
        for (JsonNode asset : manifestV2.path("assets")) {
            String key = asset.path("path").asText();
            assertThat(actualV2.add(key)).isTrue();
            byte[] bytes = Files.readAllBytes(RepoPaths.mediaSamples().resolve(key));
            assertThat(asset.path("size").asLong()).isEqualTo(bytes.length);
            assertThat(asset.path("sha256").asText())
                    .isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)));
        }
        assertThat(actualV2).containsExactlyInAnyOrderElementsOf(expectedV2);

        JsonNode manifest = data(get(ANIMALS_MANIFEST, deviceToken));
        assertThat(manifest.path("minAppVersion").asText()).isEqualTo("0.0.0");
        JsonNode assets = manifest.path("assets");
        assertThat(assets).hasSize(15);
        Set<String> actual = new HashSet<>();
        for (JsonNode asset : assets) {
            String key = asset.path("path").asText();
            assertThat(actual.add(key)).isTrue();
            byte[] bytes = Files.readAllBytes(RepoPaths.mediaSamples().resolve(key));
            assertThat(asset.path("size").asLong()).isEqualTo(bytes.length);
            assertThat(asset.path("sha256").asText())
                    .isEqualTo(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes)));
            assertThat(asset.path("mime").asText()).isEqualTo(key.endsWith(".mp3") ? "audio/mpeg" : "image/svg+xml");
        }
        Set<String> expected = new HashSet<>();
        addSamplePaths(expected, "audio/animals", ".mp3");
        addSamplePaths(expected, "image/animals", ".svg");
        assertThat(actual).containsExactlyInAnyOrderElementsOf(expected);

        jdbc.update("UPDATE media_asset SET size_bytes = size_bytes + 1 WHERE asset_id = 'image-animals-cat'");
        try {
            assertThat(data(get(ANIMALS_MANIFEST, deviceToken))).isEqualTo(manifest);
        } finally {
            jdbc.update("UPDATE media_asset SET size_bytes = size_bytes - 1 WHERE asset_id = 'image-animals-cat'");
        }
    }

    @Test
    void catalogueContinuesAfterTheLastVersionOnThePreviousPage() {
        jdbc.update("""
                INSERT INTO content_pack (pack_id, pack_version, lesson_id, lesson_version, min_app_version)
                SELECT 'catalogue-test', version, 'animals-001', 1, '0.0.0' FROM generate_series(1, 22) AS version
                """);
        try {
            JsonNode first = data(get(cataloguePath(childId), deviceToken));
            assertThat(first.path("packs")).hasSize(20);
            assertThat(first.at("/packs/2/version").asInt()).isEqualTo(22);
            assertThat(first.at("/packs/19/version").asInt()).isEqualTo(5);
            String cursor = first.path("nextCursor").asText();
            JsonNode second = data(get(cataloguePath(childId) + "&cursor=" + cursor, deviceToken));
            assertThat(second.path("packs")).map(pack -> pack.path("packId").asText() + ":" + pack.path("version").asInt())
                    .containsExactly("catalogue-test:4", "catalogue-test:3", "catalogue-test:2", "catalogue-test:1",
                            "colors-l0:2", "colors-l0:1", "numbers-l0:2", "numbers-l0:1");
            assertThat(second.path("nextCursor").isNull()).isTrue();
        } finally {
            jdbc.update("DELETE FROM content_pack WHERE pack_id = 'catalogue-test'");
        }
    }

    @Test
    void rejectsUnboundOrRevokedDevicesAndDoesNotSubstituteUnknownVersions() {
        assertError(get(cataloguePath(unboundChildId), deviceToken), HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(get(cataloguePath(childId) + "&cursor=invalid", deviceToken),
                HttpStatus.BAD_REQUEST, "INVALID_ARGUMENT");
        assertError(get(ANIMALS_MANIFEST, null), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertError(get(PACKS + "/animals-l0/manifest?version=3", deviceToken),
                HttpStatus.CONFLICT, "PACK_VERSION_EXPIRED");

        jdbc.update("UPDATE client_device SET revoked = TRUE WHERE token_hash = ?", Digests.sha256Hex(deviceToken));
        assertError(get(cataloguePath(childId), deviceToken), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
        assertError(get(ANIMALS_MANIFEST, deviceToken), HttpStatus.UNAUTHORIZED, "DEVICE_REVOKED");
    }

    private long insertChild(long familyId) {
        return jdbc.queryForObject("""
                INSERT INTO child_profile (family_id, nickname, age_band)
                VALUES (?, '测试儿童', 'AGE_6') RETURNING id
                """, Long.class, familyId);
    }

    private static void addSamplePaths(Set<String> paths, String dir, String suffix) throws Exception {
        Path root = RepoPaths.mediaSamples();
        try (var files = Files.list(root.resolve(dir))) {
            files.filter(file -> file.getFileName().toString().endsWith(suffix))
                    .map(file -> dir + "/" + file.getFileName())
                    .forEach(paths::add);
        }
    }

    private static String cataloguePath(long childId) {
        return PACKS + "?childId=" + childId;
    }

    private ResponseEntity<JsonNode> get(String path, String token) {
        HttpHeaders headers = new HttpHeaders();
        if (token != null) {
            headers.setBearerAuth(token);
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
        assertThat(response.getBody().path("data").isNull()).isTrue();
    }
}
