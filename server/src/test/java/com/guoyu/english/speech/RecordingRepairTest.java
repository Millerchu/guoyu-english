package com.guoyu.english.speech;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.infrastructure.persistence.AdvisoryLockMapper;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.speech.application.RecordingService;
import com.guoyu.english.speech.domain.RecordingState;
import com.guoyu.english.speech.domain.RecordingUpload;
import com.guoyu.english.speech.domain.VerifiedRecording;
import com.guoyu.english.speech.infrastructure.RecordingFiles;
import com.guoyu.english.speech.infrastructure.RecordingMapper;
import com.guoyu.english.speech.infrastructure.RecordingMediaProbe;
import com.guoyu.english.speech.infrastructure.RecordingRow;
import com.guoyu.english.sync.SyncMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RecordingRepairTest {

    @TempDir Path root;

    @Test
    void retryRepairsReadyFileAndNextRetryMakesNoFurtherChange() throws Exception {
        UUID id = UUID.randomUUID();
        DevicePrincipal device = new DevicePrincipal(1L, UUID.randomUUID());
        byte[] original = {1, 2, 3};
        String digest = Digests.sha256Hex(original);
        RecordingUpload upload = new RecordingUpload(2L, UUID.randomUUID(), 100, digest);
        MockMultipartFile audio = new MockMultipartFile("file", "sample.ogg", "audio/ogg", original);
        RecordingFiles files = spy(new RecordingFiles(root, root.resolve("control")));
        String key = files.key(id);
        Path stored = Files.createDirectories(root.resolve("audio")).resolve(key);
        Files.write(stored, new byte[]{3, 2, 1});
        // 用可移植的文件替换模拟发布边界。目录 fsync 由 Linux 集成测试覆盖。
        doAnswer(call -> {
            Path staged = call.getArgument(1);
            Files.write(stored, Files.readAllBytes(staged));
            return null;
        }).when(files).publish(eq(id), any(Path.class));
        DeviceAuthenticator devices = mock(DeviceAuthenticator.class);
        when(devices.requireActive("fixture")).thenReturn(device);
        RecordingMapper mapper = mock(RecordingMapper.class);
        when(mapper.deviceSettings(device.getDeviceId(), 1L, 2L)).thenReturn(true);
        when(mapper.find(id)).thenReturn(new RecordingRow(1L, 2L, RecordingState.READY,
                key, digest, "audio/ogg", 3, null, null));
        RecordingMediaProbe probe = mock(RecordingMediaProbe.class);
        when(probe.verify(any(Path.class), eq("audio/ogg"), eq(3)))
                .thenReturn(new VerifiedRecording("audio/ogg", 100, 3));
        RecordingService service = new RecordingService(devices, mock(ParentAuthenticator.class),
                mock(AdvisoryLockMapper.class), mock(SyncMapper.class), mapper, files, probe, Instant::now,
                new TransactionTemplate(mock(PlatformTransactionManager.class)));

        assertThat(service.upload("fixture", id, upload, audio)).isFalse();
        assertThat(Files.readAllBytes(stored)).containsExactly(original);
        assertThat(service.upload("fixture", id, upload, audio)).isFalse();
        verify(files).publish(eq(id), any(Path.class));
        verify(mapper).change(2L, id, "UPSERT");
    }
}
