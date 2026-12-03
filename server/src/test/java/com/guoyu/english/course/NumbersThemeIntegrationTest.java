package com.guoyu.english.course;

import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.support.RepoPaths;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.assertj.core.api.Assertions.assertThat;

/** 数字课查询与冻结资源包使用同一套可部署媒体。 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class NumbersThemeIntegrationTest {

    private static final List<String> WORDS = List.of(
            "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten");
    private static final List<String> SENTENCES = List.of(
            "I see one dot.", "I see two dots.", "I see four dots.", "I see six dots.", "I see ten dots.");

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private JdbcTemplate db;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String local = System.getenv("S07_TEST_DATABASE");
        if (local == null) {
            properties.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///numbers");
            properties.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s27_numbers_" + UUID.randomUUID().toString().replace("-", "");
            properties.add("spring.flyway.schemas", () -> schema);
            properties.add("spring.datasource.url", () -> local + "?currentSchema=" + schema);
            properties.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            properties.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @Test
    void numbersLessonAndPackResolveAllCountCardsAndDemonstrations() throws Exception {
        JsonNode lesson = get("/api/v1/lessons/numbers-001?version=1", new HttpHeaders());
        assertThat(lesson.path("themeId").asText()).isEqualTo("theme-numbers");
        assertThat(lesson.path("themeNameEn").asText()).isEqualTo("Numbers");
        JsonNode lexemes = lesson.path("lexemes");
        JsonNode sentences = lesson.path("sentences");
        assertThat(lexemes).map(node -> node.path("english").asText()).containsExactlyElementsOf(WORDS);
        assertThat(sentences).map(node -> node.path("english").asText()).containsExactlyElementsOf(SENTENCES);

        JsonNode steps = lesson.path("steps");
        assertThat(steps).map(node -> node.path("stepType").asText())
                .containsExactly("LISTEN", "SPEAK", "RECOGNIZE", "READ");
        assertThat(steps.get(0).path("lexemeIds")).map(JsonNode::asText)
                .containsExactlyElementsOf(WORDS.stream().map(word -> "lexeme-" + word).toList());
        assertThat(steps.get(1).path("sentenceIds")).map(JsonNode::asText)
                .containsExactlyElementsOf(ids(sentences, "sentenceId"));
        assertThat(steps.get(3).path("sentenceIds")).isEqualTo(steps.get(1).path("sentenceIds"));

        JsonNode questions = steps.get(2).path("questions");
        assertThat(questions).map(node -> node.path("correctLexemeId").asText())
                .containsExactlyElementsOf(ids(lexemes, "lexemeId"));
        for (JsonNode question : questions) {
            List<String> options = ids(question.path("options"), "lexemeId");
            assertThat(options).hasSize(3).doesNotHaveDuplicates()
                    .contains(question.path("correctLexemeId").asText());
            assertThat(ids(lexemes, "lexemeId")).containsAll(options);
        }

        Map<String, JsonNode> lessonAssets = new HashMap<>();
        for (JsonNode lexeme : lexemes) {
            JsonNode image = lexeme.path("image");
            assertThat(image.path("storageKey").asText())
                    .isEqualTo("image/numbers/" + lexeme.path("english").asText() + ".svg");
            lessonAssets.put(image.path("storageKey").asText(), image);
            addAudio(lessonAssets, lexeme);
        }
        for (JsonNode sentence : sentences) {
            addAudio(lessonAssets, sentence);
        }
        assertThat(lessonAssets).hasSize(25);

        HttpHeaders device = bindDevice();
        JsonNode manifest = get("/api/v1/content/packs/numbers-l0/manifest?version=1", device);
        assertThat(manifest.path("lessonId").asText()).isEqualTo("numbers-001");
        assertThat(manifest.path("lessonVersion").asInt()).isEqualTo(1);
        JsonNode assets = manifest.path("assets");
        assertThat(ids(assets, "path")).containsExactlyInAnyOrderElementsOf(lessonAssets.keySet());
        for (JsonNode asset : assets) {
            String key = asset.path("path").asText();
            JsonNode lessonAsset = lessonAssets.get(key);
            byte[] bytes = Files.readAllBytes(RepoPaths.mediaSamples().resolve(key));
            String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
            assertThat(asset.path("sha256").asText()).isEqualTo(hash).isEqualTo(lessonAsset.path("sha256").asText());
            assertThat(asset.path("size").asLong()).isEqualTo(bytes.length)
                    .isEqualTo(lessonAsset.path("sizeBytes").asLong());
            assertThat(asset.path("mime").asText()).isEqualTo(key.endsWith(".svg") ? "image/svg+xml" : "audio/mpeg")
                    .isEqualTo(lessonAsset.path("mime").asText());
        }
    }

    private static List<String> ids(JsonNode list, String field) {
        return list.valueStream().map(node -> node.path(field).asText()).toList();
    }

    private static void addAudio(Map<String, JsonNode> assets, JsonNode item) {
        JsonNode audio = item.path("audio");
        assertThat(audio.path("sourceText").asText()).isEqualTo(item.path("english").asText());
        assertThat(audio.path("source").asText()).isEqualTo("OFFLINE_TTS");
        assertThat(audio.path("speechRate").decimalValue()).isEqualByComparingTo("0.80");
        assertThat(audio.path("pauseBetweenWordsMs").asInt()).isEqualTo(600);
        assertThat(audio.path("pauseBetweenSentencesMs").asInt()).isEqualTo(900);
        assertThat(audio.path("pauseAfterPromptMs").asInt()).isEqualTo(400);
        assets.put(audio.path("storageKey").asText(), audio);
    }

    private HttpHeaders bindDevice() {
        long family = db.queryForObject("INSERT INTO family_account DEFAULT VALUES RETURNING id", Long.class);
        long child = db.queryForObject("""
                INSERT INTO child_profile (family_id, nickname, age_band)
                VALUES (?, '数字试学', 'AGE_6') RETURNING id
                """, Long.class, family);
        String token = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        UUID device = UUID.randomUUID();
        db.update("""
                INSERT INTO client_device (device_id, family_id, platform, token_hash)
                VALUES (?, ?, 'H5', ?)
                """, device, family, Digests.sha256Hex(token));
        db.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", device, child);
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        return headers;
    }

    private JsonNode get(String path, HttpHeaders headers) {
        var response = http.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().path("code").asText()).isEqualTo("OK");
        return response.getBody().path("data");
    }
}
