package com.guoyu.english.course;

import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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

/**
 * 在 PostgreSQL 16 上验收 S27 Colors 主题课程查询、资源包清单以及动物课未受影响。
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ColorsThemeIntegrationTest {

    private static final String COLORS_LESSON = "/api/v1/lessons/colors-001?version=1";
    private static final String ANIMALS_LESSON = "/api/v1/lessons/animals-001?version=1";
    private static final String PACKS = "/api/v1/content/packs";
    private static final String COLORS_MANIFEST = PACKS + "/colors-l0/manifest?version=1";
    private static final String TODAY = "/api/v1/home/today";

    private static final List<String> LEXEME_IDS = List.of(
            "lexeme-red", "lexeme-blue", "lexeme-yellow", "lexeme-green", "lexeme-black");

    private static final List<String> ENGLISH = List.of("red", "blue", "yellow", "green", "black");

    private static final List<String> CHINESE = List.of("红色", "蓝色", "黄色", "绿色", "黑色");

    private static final List<String> SENTENCE_IDS = List.of(
            "sent-it-is-red",
            "sent-it-is-blue",
            "sent-i-like-yellow",
            "sent-i-see-green",
            "sent-it-is-black");

    private static final List<String> SENTENCE_ENGLISH = List.of(
            "It is red.",
            "It is blue.",
            "I like yellow.",
            "I see green.",
            "It is black.");

    private static final List<String> SENTENCE_CHINESE = List.of(
            "它是红色的。",
            "它是蓝色的。",
            "我喜欢黄色。",
            "我看见绿色。",
            "它是黑色的。");

    private static final Map<String, List<String>> QUESTION_OPTIONS = new LinkedHashMap<>();

    static {
        QUESTION_OPTIONS.put("q-red", List.of("opt-red", "opt-blue"));
        QUESTION_OPTIONS.put("q-blue", List.of("opt-blue", "opt-yellow", "opt-green"));
        QUESTION_OPTIONS.put("q-yellow", List.of("opt-yellow", "opt-red"));
        QUESTION_OPTIONS.put("q-green", List.of("opt-green", "opt-black", "opt-blue"));
        QUESTION_OPTIONS.put("q-black", List.of("opt-black", "opt-yellow"));
    }

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private JdbcTemplate db;

    private final ObjectMapper objectMapper = new ObjectMapper();

    private String deviceToken;
    private long childId;

    @DynamicPropertySource
    static void dataSource(DynamicPropertyRegistry registry) {
        String database = System.getenv("S07_TEST_DATABASE");
        if (database == null) {
            registry.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///colors");
            registry.add("spring.datasource.driver-class-name",
                    () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "s27_" + UUID.randomUUID().toString().replace("-", "");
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
        childId = db.queryForObject("""
                INSERT INTO child_profile (family_id, nickname, age_band)
                VALUES (?, '颜色测试童', 'AGE_6') RETURNING id
                """, Long.class, familyId);
        deviceToken = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        UUID deviceId = UUID.randomUUID();
        db.update("""
                INSERT INTO client_device (device_id, family_id, platform, token_hash)
                VALUES (?, ?, 'H5', ?)
                """, deviceId, familyId, Digests.sha256Hex(deviceToken));
        db.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", deviceId, childId);
    }

    @Test
    void colorsLessonIsQueryableAndFollowsAnimalLessonContract() throws Exception {
        ResponseEntity<String> response = http.getForEntity(COLORS_LESSON, String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode root = objectMapper.readTree(response.getBody());
        assertThat(root.path("code").asText()).isEqualTo("OK");

        JsonNode data = root.path("data");
        assertThat(data.path("lessonId").asText()).isEqualTo("colors-001");
        assertThat(data.path("version").asInt()).isEqualTo(1);
        assertThat(data.path("themeId").asText()).isEqualTo("theme-colors");
        assertThat(data.path("themeNameZh").asText()).isEqualTo("颜色");
        assertThat(data.path("themeNameEn").asText()).isEqualTo("Colors");

        JsonNode lexemes = data.path("lexemes");
        assertThat(lexemes).hasSize(5);
        for (int i = 0; i < 5; i++) {
            JsonNode lexeme = lexemes.get(i);
            assertThat(lexeme.path("lexemeId").asText()).isEqualTo(LEXEME_IDS.get(i));
            assertThat(lexeme.path("english").asText()).isEqualTo(ENGLISH.get(i));
            assertThat(lexeme.path("chinese").asText()).isEqualTo(CHINESE.get(i));
            assertAssetMatchesDisk(lexeme.path("image"), "image/colors/" + ENGLISH.get(i) + ".svg", "image/svg+xml");
            assertAssetMatchesDisk(lexeme.path("audio"), "audio/colors/" + ENGLISH.get(i) + "-v1.mp3", "audio/mpeg");
            assertTtsDefaults(lexeme.path("audio"), ENGLISH.get(i));
        }

        JsonNode sentences = data.path("sentences");
        assertThat(sentences).hasSize(5);
        for (int i = 0; i < 5; i++) {
            JsonNode sentence = sentences.get(i);
            assertThat(sentence.path("sentenceId").asText()).isEqualTo(SENTENCE_IDS.get(i));
            assertThat(sentence.path("english").asText()).isEqualTo(SENTENCE_ENGLISH.get(i));
            assertThat(sentence.path("chinese").asText()).isEqualTo(SENTENCE_CHINESE.get(i));
            String fileName = SENTENCE_IDS.get(i).substring("sent-".length()) + "-v1.mp3";
            assertAssetMatchesDisk(sentence.path("audio"), "audio/colors/" + fileName, "audio/mpeg");
            assertTtsDefaults(sentence.path("audio"), SENTENCE_ENGLISH.get(i));
        }

        JsonNode steps = data.path("steps");
        assertThat(steps).hasSize(4);
        assertThat(steps.get(0).path("stepId").asText()).isEqualTo("step-listen");
        assertThat(steps.get(0).path("stepType").asText()).isEqualTo("LISTEN");
        assertThat(steps.get(0).path("required").asBoolean()).isTrue();
        assertThat(textList(steps.get(0).path("lexemeIds"))).containsExactlyElementsOf(LEXEME_IDS);

        assertThat(steps.get(1).path("stepId").asText()).isEqualTo("step-speak");
        assertThat(steps.get(1).path("stepType").asText()).isEqualTo("SPEAK");
        assertThat(steps.get(1).path("required").asBoolean()).isTrue();
        assertThat(textList(steps.get(1).path("sentenceIds"))).containsExactlyElementsOf(SENTENCE_IDS);

        assertThat(steps.get(2).path("stepId").asText()).isEqualTo("step-recognize");
        assertThat(steps.get(2).path("stepType").asText()).isEqualTo("RECOGNIZE");
        assertThat(steps.get(2).path("required").asBoolean()).isTrue();
        JsonNode questions = steps.get(2).path("questions");
        assertThat(questions).hasSize(5);
        int idx = 0;
        for (Map.Entry<String, List<String>> expected : QUESTION_OPTIONS.entrySet()) {
            JsonNode q = questions.get(idx++);
            assertThat(q.path("questionId").asText()).isEqualTo(expected.getKey());
            String slug = expected.getKey().substring("q-".length());
            assertThat(q.path("correctLexemeId").asText()).isEqualTo("lexeme-" + slug);
            assertThat(q.path("options")).map(opt -> opt.path("optionId").asText())
                    .containsExactlyElementsOf(expected.getValue());
        }

        assertThat(steps.get(3).path("stepId").asText()).isEqualTo("step-read");
        assertThat(steps.get(3).path("stepType").asText()).isEqualTo("READ");
        assertThat(steps.get(3).path("required").asBoolean()).isFalse();
        assertThat(textList(steps.get(3).path("sentenceIds"))).containsExactlyElementsOf(SENTENCE_IDS);

        ResponseEntity<String> missingVersion = http.getForEntity("/api/v1/lessons/colors-001?version=2", String.class);
        assertThat(missingVersion.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(objectMapper.readTree(missingVersion.getBody()).path("code").asText())
                .isEqualTo("INVALID_ARGUMENT");
    }

    @Test
    void colorsContentPackIsFrozenAndAnimalsLessonAndTodayTaskRemainIntact() throws Exception {
        JsonNode catalogue = authorizedData(PACKS + "?childId=" + childId);
        assertThat(catalogue.path("packs")).map(p -> p.path("packId").asText())
                .containsSubsequence("animals-l0", "colors-l0");

        JsonNode manifest = authorizedData(COLORS_MANIFEST);
        assertThat(manifest.path("packId").asText()).isEqualTo("colors-l0");
        assertThat(manifest.path("version").asInt()).isEqualTo(1);
        assertThat(manifest.path("lessonId").asText()).isEqualTo("colors-001");
        assertThat(manifest.path("lessonVersion").asInt()).isEqualTo(1);
        assertThat(manifest.path("minAppVersion").asText()).isEqualTo("0.0.0");

        JsonNode assets = manifest.path("assets");
        assertThat(assets).hasSize(15);
        Set<String> seen = new HashSet<>();
        for (JsonNode asset : assets) {
            String key = asset.path("path").asText();
            assertThat(seen.add(key)).isTrue();
            byte[] bytes = Files.readAllBytes(RepoPaths.mediaSamples().resolve(key));
            assertThat(asset.path("size").asLong()).isEqualTo(bytes.length);
            assertThat(asset.path("sha256").asText()).isEqualTo(sha256(bytes));
            assertThat(asset.path("mime").asText()).isEqualTo(key.endsWith(".mp3") ? "audio/mpeg" : "image/svg+xml");
        }

        // 动物课查询和今日任务冻结快照仍保持原样
        ResponseEntity<String> animalsResponse = http.getForEntity(ANIMALS_LESSON, String.class);
        assertThat(animalsResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode animals = objectMapper.readTree(animalsResponse.getBody()).path("data");
        assertThat(animals.path("lessonId").asText()).isEqualTo("animals-001");
        assertThat(animals.path("lexemes")).map(item -> item.path("lexemeId").asText())
                .containsExactly("lexeme-cat", "lexeme-dog", "lexeme-rabbit", "lexeme-bird", "lexeme-fish");

        JsonNode today = authorizedData(TODAY + "?childId=" + childId);
        assertThat(today.path("lessonId").asText()).isEqualTo("animals-001");
        assertThat(today.path("lessonVersion").asInt()).isEqualTo(1);
        assertThat(today.path("requiredStepIds")).map(JsonNode::asText)
                .containsExactly("step-listen", "step-speak", "step-recognize", "step-read", "step-game");
    }

    private JsonNode authorizedData(String path) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(deviceToken);
        ResponseEntity<JsonNode> response = http.exchange(path, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().path("code").asText()).isEqualTo("OK");
        return response.getBody().path("data");
    }

    private static void assertAssetMatchesDisk(JsonNode asset, String expectedKey, String expectedMime)
            throws Exception {
        assertThat(asset.path("storageKey").asText()).isEqualTo(expectedKey);
        assertThat(asset.path("mime").asText()).isEqualTo(expectedMime);
        byte[] bytes = Files.readAllBytes(RepoPaths.mediaSamples().resolve(expectedKey));
        assertThat(asset.path("sizeBytes").asLong()).isEqualTo(bytes.length);
        assertThat(asset.path("sha256").asText()).isEqualTo(sha256(bytes));
    }

    private static void assertTtsDefaults(JsonNode audio, String sourceText) {
        assertThat(audio.path("source").asText()).isEqualTo("OFFLINE_TTS");
        assertThat(audio.path("sourceText").asText()).isEqualTo(sourceText);
        assertThat(audio.path("speechRate").decimalValue()).isEqualByComparingTo("0.80");
        assertThat(audio.path("voice").asText()).isEqualTo("en-us+m3");
        assertThat(audio.path("style").asText()).isEqualTo("clear-warm");
        assertThat(audio.path("pauseBetweenWordsMs").asInt()).isEqualTo(600);
        assertThat(audio.path("pauseBetweenSentencesMs").asInt()).isEqualTo(900);
        assertThat(audio.path("pauseAfterPromptMs").asInt()).isEqualTo(400);
    }

    private static List<String> textList(JsonNode array) {
        List<String> values = new ArrayList<>();
        array.forEach(item -> values.add(item.asText()));
        return values;
    }

    private static String sha256(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
}
