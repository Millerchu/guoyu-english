package com.guoyu.english.speech;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.guoyu.english.common.security.Digests;
import com.guoyu.english.speech.application.RecordingMaintenance;
import com.guoyu.english.speech.application.RecordingService;
import com.guoyu.english.speech.infrastructure.RecordingFiles;
import com.guoyu.english.speech.infrastructure.RecordingMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class RecordingFileMaintenanceTest {

    @TempDir Path root;

    @Test
    void verificationDetectsMissingTruncatedAndSameSizeCorruptFiles() throws Exception {
        RecordingFiles files = new RecordingFiles(root, root.resolve("control"));
        UUID id = UUID.randomUUID();
        String key = files.key(id);
        Path audio = Files.createDirectories(root.resolve("audio")).resolve(key);
        byte[] original = {1, 2, 3};
        String digest = Digests.sha256Hex(original);
        assertThat(files.readVerifiedAudio(id, key, 3, digest)).isNull();
        Files.write(audio, new byte[]{1, 2});
        assertThat(files.readVerifiedAudio(id, key, 3, digest)).isNull();
        Files.write(audio, new byte[]{3, 2, 1});
        assertThat(files.readVerifiedAudio(id, key, 3, digest)).isNull();
        Files.write(audio, original);
        assertThat(files.readVerifiedAudio(id, key, 3, digest)).containsExactly(original);
    }

    @Test
    void unavailableControlDirectoryDoesNotBlockAudioScanOrStagingCleanup() throws Exception {
        Path control = Files.createFile(root.resolve("control"));
        UUID orphan = UUID.randomUUID();
        Files.createFile(Files.createDirectory(root.resolve("audio")).resolve(orphan + ".audio"));
        RecordingFiles files = new RecordingFiles(root, control);
        Path staged = files.stage(new byte[]{1});
        Files.setLastModifiedTime(staged, FileTime.from(Instant.EPOCH));
        RecordingService service = mock(RecordingService.class);
        new RecordingMaintenance(service, mock(RecordingMapper.class), files, Instant::now).reconcile();
        verify(service).reconcileAudio(orphan);
        assertThat(staged).doesNotExist();
    }

    @Test
    void maintenanceSkipsInvalidNamesAndContinuesWithValidEntriesAndStaging() throws Exception {
        Path control = Files.createDirectory(root.resolve("control"));
        Path audio = Files.createDirectory(root.resolve("audio"));
        Path invalid = Files.createFile(control.resolve("z".repeat(36) + ".deleted"));
        UUID marker = UUID.randomUUID();
        Files.createFile(control.resolve(marker + ".deleted"));
        UUID orphan = UUID.randomUUID();
        Files.createFile(audio.resolve(orphan + ".audio"));
        RecordingFiles files = new RecordingFiles(root, control);
        Path staged = files.stage(new byte[]{1});
        Files.setLastModifiedTime(staged, FileTime.from(Instant.EPOCH));
        RecordingService service = mock(RecordingService.class);
        new RecordingMaintenance(service, mock(RecordingMapper.class), files, Instant::now).reconcile();
        verify(service).reconcileTombstone(marker);
        verify(service).reconcileAudio(orphan);
        assertThat(staged).doesNotExist();
        assertThat(invalid).exists();
    }
}
