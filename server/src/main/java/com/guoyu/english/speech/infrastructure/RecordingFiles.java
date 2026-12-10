package com.guoyu.english.speech.infrastructure;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.regex.Pattern;

import com.guoyu.english.common.security.Digests;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.guoyu.english.speech.domain.RecordingTombstone;

@Component
public class RecordingFiles {

    private static final Logger LOG = LoggerFactory.getLogger(RecordingFiles.class);
    private static final Pattern STORED_ID = Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    private static final String AUDIO_SUFFIX = ".audio";
    private static final String TOMBSTONE_SUFFIX = ".deleted";
    private final Path audioRoot;
    private final Path stagingRoot;
    private final Path controlRoot;

    public RecordingFiles(@Value("${guoyu.speech.recording-root}") Path recordingRoot,
                          @Value("${guoyu.speech.control-root}") Path controlRoot) {
        this.audioRoot = recordingRoot.resolve("audio");
        this.stagingRoot = recordingRoot.resolve("staging");
        this.controlRoot = controlRoot;
    }

    public Path stage(byte[] bytes) throws IOException {
        Files.createDirectories(stagingRoot);
        Path staged = Files.createTempFile(stagingRoot, "upload-", ".part");
        try {
            Files.write(staged, bytes);
            return staged;
        } catch (IOException ex) {
            try {
                Files.deleteIfExists(staged);
            } catch (IOException cleanup) {
                ex.addSuppressed(cleanup);
            }
            throw ex;
        }
    }

    public void publish(UUID id, Path staged) throws IOException {
        Files.createDirectories(audioRoot);
        force(staged, StandardOpenOption.WRITE);
        Files.move(staged, audioRoot.resolve(key(id)), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        force(audioRoot, StandardOpenOption.READ);
        force(audioRoot.getParent(), StandardOpenOption.READ);
    }

    public String key(UUID id) {
        return id + AUDIO_SUFFIX;
    }

    public byte[] readVerifiedAudio(UUID id, String key, int size, String sha256) throws IOException {
        if (!key(id).equals(key)) {
            return null;
        }
        try (var input = Files.newInputStream(audioRoot.resolve(key))) {
            byte[] bytes = input.readNBytes(size + 1);
            return bytes.length == size && Digests.sha256Hex(bytes).equals(sha256) ? bytes : null;
        } catch (NoSuchFileException ex) {
            return null;
        }
    }

    public RecordingTombstone readTombstone(UUID id) throws IOException {
        try {
            List<String> lines = Files.readAllLines(controlRoot.resolve(id + TOMBSTONE_SUFFIX));
            if (lines.size() != 3) {
                throw new IOException("Invalid recording tombstone");
            }
            return new RecordingTombstone(Long.parseLong(lines.get(0)), Long.parseLong(lines.get(1)),
                    Instant.parse(lines.get(2)));
        } catch (NoSuchFileException ex) {
            return null;
        }
    }

    /** 调用方持有录音锁。已发布的控制标记只追加，且在数据库提交之前持久化。 */
    public void appendTombstone(UUID id, RecordingTombstone tombstone) throws IOException {
        Files.createDirectories(controlRoot);
        Path target = controlRoot.resolve(id + TOMBSTONE_SUFFIX);
        if (readTombstone(id) == null) {
            Path staged = Files.createTempFile(controlRoot, "delete-", ".part");
            try {
                Files.writeString(staged, tombstone.familyId() + "\n" + tombstone.childId() + "\n"
                        + tombstone.deletedAt() + "\n");
                force(staged, StandardOpenOption.WRITE);
                Files.move(staged, target, StandardCopyOption.ATOMIC_MOVE);
            } finally {
                Files.deleteIfExists(staged);
            }
        }
        force(controlRoot, StandardOpenOption.READ);
        force(controlRoot.toAbsolutePath().getParent(), StandardOpenOption.READ);
    }

    public void purgeAudio(UUID id) throws IOException {
        if (Files.deleteIfExists(audioRoot.resolve(key(id)))) {
            force(audioRoot, StandardOpenOption.READ);
        }
    }

    public void forEachStoredRecording(Consumer<UUID> operation) throws IOException {
        forEachId(audioRoot, AUDIO_SUFFIX, operation);
    }

    public void forEachControlTombstone(Consumer<UUID> operation) throws IOException {
        forEachId(controlRoot, TOMBSTONE_SUFFIX, operation);
    }

    public void cleanStaging(Instant cutoff) throws IOException {
        cleanStaging(stagingRoot, cutoff);
        cleanStaging(controlRoot, cutoff);
    }

    private void cleanStaging(Path directory, Instant cutoff) throws IOException {
        if (Files.notExists(directory)) {
            return;
        }
        try (var files = Files.newDirectoryStream(directory, "*.part")) {
            for (Path file : files) {
                try {
                    if (Files.getLastModifiedTime(file).toInstant().isBefore(cutoff)) {
                        Files.deleteIfExists(file);
                    }
                } catch (NoSuchFileException ex) {
                    // 上传、删除或另一实例已移走暂存件。
                }
            }
        }
    }

    private void forEachId(Path directory, String suffix, Consumer<UUID> operation) throws IOException {
        if (Files.notExists(directory)) {
            return;
        }
        try (var files = Files.newDirectoryStream(directory, "*" + suffix)) {
            for (Path file : files) {
                String name = file.getFileName().toString();
                String rawId = name.substring(0, name.length() - suffix.length());
                if (STORED_ID.matcher(rawId).matches()) {
                    operation.accept(UUID.fromString(rawId));
                } else {
                    LOG.warn("录音维护跳过名称无效的 {} 文件", suffix);
                }
            }
        }
    }

    private void force(Path file, StandardOpenOption mode) throws IOException {
        try (FileChannel channel = FileChannel.open(file, mode)) {
            channel.force(true);
        }
    }
}
