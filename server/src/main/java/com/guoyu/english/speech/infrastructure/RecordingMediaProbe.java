package com.guoyu.english.speech.infrastructure;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.speech.domain.VerifiedRecording;

@Component
public class RecordingMediaProbe {

    public static final int MAX_DURATION_MS = 30_000;
    private static final int MAX_PROBE_BYTES = 2 * 1024 * 1024;
    private static final Map<String, String> CONTAINERS = Map.of(
            "audio/aac", "aac", "audio/mp4", "mov,mp4,m4a,3gp,3g2,mj2", "audio/ogg", "ogg",
            "audio/webm", "matroska,webm");

    private final String executable;
    private final ObjectMapper json;

    public RecordingMediaProbe(@Value("${guoyu.speech.ffprobe}") String executable, ObjectMapper json) {
        this.executable = executable;
        this.json = json;
    }

    public VerifiedRecording verify(Path staged, String contentType, int size) throws IOException {
        String mime = contentType == null ? "" : contentType.split(";", 2)[0].strip().toLowerCase(Locale.ROOT);
        String container = CONTAINERS.get(mime);
        if (container == null || (mime.equals("audio/webm") && !isWebm(staged))) {
            throw unsupported();
        }
        JsonNode inspection = inspect(staged);
        JsonNode format = inspection.path("format");
        JsonNode streams = inspection.path("streams");
        JsonNode stream = streams.path(0);
        String codec = mime.equals("audio/aac") || mime.equals("audio/mp4") ? "aac" : "opus";
        if (!container.equals(format.path("format_name").asText())
                || format.path("nb_streams").asInt() != 1 || streams.size() != 1
                || !"audio".equals(stream.path("codec_type").asText())
                || !codec.equals(stream.path("codec_name").asText())) {
            throw unsupported();
        }
        if (mime.equals("audio/mp4")) {
            String brand = format.path("tags").path("major_brand").asText().strip();
            if (brand.isEmpty() || brand.equals("qt")) {
                throw unsupported();
            }
        }
        return new VerifiedRecording(mime, durationMs(inspection, stream.path("sample_rate").asInt()), size);
    }

    private JsonNode inspect(Path staged) throws IOException {
        Process probe = new ProcessBuilder(executable, "-v", "error", "-max_alloc", "16777216",
                "-protocol_whitelist", "file", "-format_whitelist", "aac,mov,matroska,webm,ogg",
                "-threads", "1", "-select_streams", "a", "-show_frames", "-show_streams", "-show_format",
                "-show_entries", "frame=best_effort_timestamp_time,nb_samples:stream=codec_type,codec_name,sample_rate"
                        + ":format=format_name,duration,nb_streams:format_tags=major_brand",
                "-of", "json", staged.toAbsolutePath().toString())
                .redirectError(ProcessBuilder.Redirect.DISCARD).start();
        probe.onExit().orTimeout(8, TimeUnit.SECONDS).exceptionally(error -> probe.destroyForcibly());
        try (var output = probe.getInputStream()) {
            probe.getOutputStream().close();
            byte[] bytes = output.readNBytes(MAX_PROBE_BYTES + 1);
            if (bytes.length > MAX_PROBE_BYTES || probe.waitFor() != 0) {
                throw unsupported();
            }
            return json.readTree(bytes);
        } catch (JsonProcessingException ex) {
            throw unsupported();
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IOException("Recording inspection interrupted", ex);
        } finally {
            probe.destroyForcibly();
        }
    }

    private int durationMs(JsonNode inspection, int sampleRate) {
        if (sampleRate <= 0) {
            throw unsupported();
        }
        BigDecimal samplesPerSecond = BigDecimal.valueOf(sampleRate);
        BigDecimal first = null;
        BigDecimal end = null;
        long totalSamples = 0;
        for (JsonNode frame : inspection.path("frames")) {
            BigDecimal position = timestamp(frame.path("best_effort_timestamp_time"));
            int samples = frame.path("nb_samples").asInt();
            if (position == null || samples <= 0) {
                throw unsupported();
            }
            totalSamples += samples;
            first = first == null ? position : first.min(position);
            BigDecimal frameEnd = position.add(seconds(samples, samplesPerSecond));
            end = end == null ? frameEnd : end.max(frameEnd);
        }
        if (first == null || end == null) {
            throw unsupported();
        }
        BigDecimal duration = end.subtract(first.max(BigDecimal.ZERO)).max(seconds(totalSamples, samplesPerSecond));
        BigDecimal reported = timestamp(inspection.path("format").path("duration"));
        if (reported != null) {
            duration = duration.max(reported);
        }
        BigDecimal millis = duration.movePointRight(3).setScale(0, RoundingMode.CEILING);
        if (millis.signum() <= 0 || millis.compareTo(BigDecimal.valueOf(MAX_DURATION_MS)) > 0) {
            throw new ApiException(ApiCode.RECORDING_TOO_LARGE, "RECORDING_TOO_LARGE");
        }
        return millis.intValueExact();
    }

    private BigDecimal seconds(long samples, BigDecimal sampleRate) {
        return BigDecimal.valueOf(samples).divide(sampleRate, 9, RoundingMode.HALF_UP);
    }

    private BigDecimal timestamp(JsonNode node) {
        String text = node.asText();
        return text.matches("-?\\d{1,12}(\\.\\d{1,9})?") ? new BigDecimal(text) : null;
    }

    /** FFprobe 对 Matroska 和 WebM 返回相同 demuxer 名称，读取 EBML DocType 来区分。 */
    private boolean isWebm(Path staged) throws IOException {
        byte[] header;
        try (var input = Files.newInputStream(staged)) {
            header = input.readNBytes(256);
        }
        if (header.length < 12 || header[0] != 0x1a || header[1] != 0x45
                || (header[2] & 0xff) != 0xdf || (header[3] & 0xff) != 0xa3) {
            return false;
        }
        // 常见浏览器写入的 EBML 头长度和各子元素长度均可放进一个字节。
        int end = 5 + (header[4] & 0x7f);
        if ((header[4] & 0x80) == 0 || end > header.length) {
            return false;
        }
        for (int offset = 5; offset + 2 < end; ) {
            int id = (header[offset] & 0xff) << 8 | (header[offset + 1] & 0xff);
            int size = header[offset + 2] & 0xff;
            int start = offset + 3;
            int next = start + (size & 0x7f);
            if ((size & 0x80) == 0 || next > end) {
                return false;
            }
            if (id == 0x4282) {
                return next - start == 4 && header[start] == 'w' && header[start + 1] == 'e'
                        && header[start + 2] == 'b' && header[start + 3] == 'm';
            }
            offset = next;
        }
        return false;
    }

    private ApiException unsupported() {
        return new ApiException(ApiCode.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE");
    }
}
