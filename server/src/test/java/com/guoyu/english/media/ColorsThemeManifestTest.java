package com.guoyu.english.media;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.List;
import java.util.stream.Stream;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import com.guoyu.english.support.RepoPaths;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 核验 Colors 主题自制 SVG、离线示范音频、清单与 V11 迁移三方一致。
 */
class ColorsThemeManifestTest {

    private static final List<String> WORDS = List.of("red", "blue", "yellow", "green", "black");

    private static final List<String> AUDIO_FILES = List.of(
            "red-v1.mp3",
            "blue-v1.mp3",
            "yellow-v1.mp3",
            "green-v1.mp3",
            "black-v1.mp3",
            "it-is-red-v1.mp3",
            "it-is-blue-v1.mp3",
            "i-like-yellow-v1.mp3",
            "i-see-green-v1.mp3",
            "it-is-black-v1.mp3");

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void colorsImagesAudioManifestsAndV11MigrationMatchDiskBytes() throws Exception {
        Path imageDir = RepoPaths.mediaSamples().resolve("image/colors");
        Path audioDir = RepoPaths.mediaSamples().resolve("audio/colors");
        String imageManifest = Files.readString(imageDir.resolve("MANIFEST.md"), StandardCharsets.UTF_8);
        String audioManifest = Files.readString(audioDir.resolve("MANIFEST.md"), StandardCharsets.UTF_8);
        JsonNode audioMetadata = objectMapper.readTree(
                Files.readString(audioDir.resolve("metadata.json"), StandardCharsets.UTF_8));
        String migration = Files.readString(
                RepoPaths.repoRoot().resolve("server/src/main/resources/db/migration/V11__colors_theme.sql"),
                StandardCharsets.UTF_8);

        try (Stream<Path> files = Files.list(imageDir)) {
            assertThat(files.map(path -> path.getFileName().toString()))
                    .containsExactlyInAnyOrder(
                            "red.svg", "blue.svg", "yellow.svg", "green.svg", "black.svg", "MANIFEST.md");
        }

        for (String name : WORDS) {
            String storageKey = "image/colors/" + name + ".svg";
            byte[] bytes = Files.readAllBytes(imageDir.resolve(name + ".svg"));
            String svg = new String(bytes, StandardCharsets.UTF_8);
            String hash = sha256(bytes);
            assertThat(svg).doesNotContain("<script");
            assertThat(svg).doesNotContain("<text");
            assertThat(svg).doesNotContain("xlink:href");
            assertThat(svg.toLowerCase()).doesNotContain(name);
            assertThat(imageManifest).contains("| path | " + storageKey + " |");
            assertThat(imageManifest).contains("| sha256 | " + hash + " |");
            assertThat(imageManifest).contains("| size_bytes | " + bytes.length + " |");
            assertThat(imageManifest).contains("| source | HOMEMADE |");
            assertThat(imageManifest).contains("| mime | image/svg+xml |");
            assertThat(migration).contains("'" + storageKey + "'");
            assertThat(migration).contains("'" + hash + "'");
            assertThat(migration).contains(Integer.toString(bytes.length));
        }

        assertThat(audioMetadata.path("lesson_id").asText()).isEqualTo("colors-001");
        assertThat(audioMetadata.path("lesson_version").asInt()).isEqualTo(1);
        assertThat(audioMetadata.path("speech_rate").decimalValue()).isEqualByComparingTo("0.80");
        assertThat(audioMetadata.path("style").asText()).isEqualTo("clear-warm");
        assertThat(audioMetadata.path("pause_between_words_ms").asInt()).isEqualTo(600);
        assertThat(audioMetadata.path("pause_between_sentences_ms").asInt()).isEqualTo(900);
        assertThat(audioMetadata.path("pause_after_prompt_ms").asInt()).isEqualTo(400);

        JsonNode assets = audioMetadata.path("assets");
        assertThat(assets).hasSize(AUDIO_FILES.size());
        for (int i = 0; i < AUDIO_FILES.size(); i++) {
            String fileName = AUDIO_FILES.get(i);
            String storageKey = "audio/colors/" + fileName;
            JsonNode asset = assets.get(i);
            byte[] bytes = Files.readAllBytes(audioDir.resolve(fileName));
            String hash = sha256(bytes);
            assertThat(bytes.length).isGreaterThan(1000);
            assertThat(hasMp3Header(bytes)).isTrue();
            assertThat(asset.path("storage_key").asText()).isEqualTo(storageKey);
            assertThat(asset.path("size_bytes").asLong()).isEqualTo(bytes.length);
            assertThat(asset.path("sha256").asText()).isEqualTo(hash);
            assertThat(asset.path("mime").asText()).isEqualTo("audio/mpeg");
            assertThat(asset.path("source").asText()).isEqualTo("OFFLINE_TTS");
            assertThat(asset.path("duration_ms").asInt()).isGreaterThan(1000);
            assertThat(audioManifest).contains("| path | " + storageKey + " |");
            assertThat(audioManifest).contains("| sha256 | " + hash + " |");
            assertThat(audioManifest).contains("| size_bytes | " + bytes.length + " |");
            assertThat(migration).contains("'" + storageKey + "'");
            assertThat(migration).contains("'" + hash + "'");
            assertThat(migration).contains(Integer.toString(bytes.length));
        }

        assertThat(migration).doesNotContain("animals-001");
        assertThat(migration).doesNotContain("theme-animals");
        assertThat(migration).doesNotContain("child_profile");
        assertThat(migration.toLowerCase()).doesNotContain("password");
    }

    private static boolean hasMp3Header(byte[] bytes) {
        if (bytes.length < 3) {
            return false;
        }
        if (bytes[0] == 'I' && bytes[1] == 'D' && bytes[2] == '3') {
            return true;
        }
        return (bytes[0] & 0xFF) == 0xFF && (bytes[1] & 0xE0) == 0xE0;
    }

    private static String sha256(byte[] bytes) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(bytes);
        StringBuilder hex = new StringBuilder(digest.length * 2);
        for (byte current : digest) {
            hex.append(String.format("%02x", current));
        }
        return hex.toString();
    }
}
