package com.guoyu.english.media;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import com.guoyu.english.support.RepoPaths;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 核验全部 47 段 Kokoro-82M v2 神经网络示范音频、5 份清单与 V13 迁移脚本字节级一致。
 */
class KokoroNeuralAudioV2ManifestTest {

    private static final List<String> MANIFEST_DIRS = List.of(
            "audio/animals/v2",
            "audio/colors/v2",
            "audio/numbers/v2",
            "book/little-cat-finds-home/v2",
            "phonics/animals/v2");

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    void allFortySevenNeuralV2AudioAssetsMatchManifestsAndV13Migration() throws Exception {
        String migration = Files.readString(
                RepoPaths.repoRoot().resolve("server/src/main/resources/db/migration/V13__kokoro_neural_audio_v2.sql"),
                StandardCharsets.UTF_8);

        int totalAssets = 0;
        for (String relDir : MANIFEST_DIRS) {
            Path dir = RepoPaths.mediaSamples().resolve(relDir);
            String manifestMd = Files.readString(dir.resolve("MANIFEST.md"), StandardCharsets.UTF_8);
            JsonNode metadata = objectMapper.readTree(
                    Files.readString(dir.resolve("metadata.json"), StandardCharsets.UTF_8));
            assertThat(metadata.path("manifest_version").asInt()).isEqualTo(2);

            JsonNode assets = metadata.path("assets");
            assertThat(assets.isArray()).isTrue();
            for (JsonNode asset : assets) {
                totalAssets++;
                String storageKey = asset.path("storage_key").asText();
                assertThat(storageKey).startsWith(relDir + "/").endsWith(".mp3");

                Path mp3Path = RepoPaths.mediaSamples().resolve(storageKey);
                assertThat(Files.isRegularFile(mp3Path)).isTrue();
                byte[] bytes = Files.readAllBytes(mp3Path);
                String hash = sha256(bytes);

                assertThat(bytes.length).isGreaterThan(1000).isLessThanOrEqualTo(500_000);
                assertThat(hasMp3Header(bytes)).isTrue();
                assertThat(asset.path("size_bytes").asLong()).isEqualTo(bytes.length);
                assertThat(asset.path("sha256").asText()).isEqualTo(hash);
                assertThat(asset.path("mime").asText()).isEqualTo("audio/mpeg");
                assertThat(asset.path("source").asText()).isEqualTo("OFFLINE_TTS");
                assertThat(asset.path("voice").asText()).isEqualTo("af_heart");
                assertThat(asset.path("speech_rate").decimalValue()).isEqualByComparingTo("0.80");
                assertThat(asset.path("duration_ms").asInt()).isGreaterThan(1000);
                assertThat(asset.path("version").asInt()).isEqualTo(2);

                assertThat(manifestMd).contains(asset.path("source_text").asText());
                assertThat(migration).contains("'" + storageKey + "'");
                assertThat(migration).contains("'" + hash + "'");
                assertThat(migration).contains(Integer.toString(bytes.length));
            }
        }
        assertThat(totalAssets).isEqualTo(47);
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
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
}
