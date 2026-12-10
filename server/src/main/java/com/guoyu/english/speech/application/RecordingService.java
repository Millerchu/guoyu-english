package com.guoyu.english.speech.application;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.BearerTokens;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.auth.infrastructure.persistence.AdvisoryLockMapper;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.speech.api.RecordingSettings;
import com.guoyu.english.speech.domain.RecordingAudio;
import com.guoyu.english.speech.domain.RecordingState;
import com.guoyu.english.speech.domain.RecordingTombstone;
import com.guoyu.english.speech.domain.RecordingUpload;
import com.guoyu.english.speech.domain.VerifiedRecording;
import com.guoyu.english.speech.infrastructure.RecordingFiles;
import com.guoyu.english.speech.infrastructure.RecordingMapper;
import com.guoyu.english.speech.infrastructure.RecordingMediaProbe;
import com.guoyu.english.speech.infrastructure.RecordingRow;
import com.guoyu.english.sync.SyncMapper;

@Service
public class RecordingService {

    private static final Logger LOG = LoggerFactory.getLogger(RecordingService.class);
    private static final Pattern SHA256 = Pattern.compile("[0-9a-f]{64}");
    private static final int MAX_FILE_BYTES = 5 * 1024 * 1024;
    private static final long RECORDING_LOCK_NAMESPACE = 0x5350454543484c4bL;

    private final DeviceAuthenticator devices;
    private final ParentAuthenticator parents;
    private final AdvisoryLockMapper locks;
    private final SyncMapper sync;
    private final RecordingMapper recordings;
    private final RecordingFiles files;
    private final RecordingMediaProbe media;
    private final TimeSource clock;
    private final TransactionTemplate transactions;

    public RecordingService(DeviceAuthenticator devices, ParentAuthenticator parents, AdvisoryLockMapper locks,
                            SyncMapper sync, RecordingMapper recordings, RecordingFiles files, RecordingMediaProbe media,
                            TimeSource clock, TransactionTemplate transactions) {
        this.devices = devices;
        this.parents = parents;
        this.locks = locks;
        this.sync = sync;
        this.recordings = recordings;
        this.files = files;
        this.media = media;
        this.clock = clock;
        this.transactions = transactions;
    }

    public RecordingSettings settings(String authorization, long childId) {
        return new RecordingSettings(requireParentChild(authorization, childId));
    }

    public RecordingSettings updateSettings(String authorization, long childId, RecordingSettings settings) {
        long familyId = parents.require(authorization).getFamilyId();
        if (settings.recordingSyncEnabled() == null) {
            throw error(ApiCode.INVALID_ARGUMENT);
        }
        if (recordings.updateSettings(familyId, childId, settings.recordingSyncEnabled()) == 0) {
            throw error(ApiCode.FORBIDDEN);
        }
        return settings;
    }

    public boolean upload(String authorization, UUID id, RecordingUpload upload, MultipartFile file) {
        DevicePrincipal device = devices.requireActive(authorization);
        boolean enabled = requireDeviceChild(device, upload.childId());
        // 检查墓碑后再处理文件。同一墓碑即使后来关闭同步，也始终终止重传。
        RecordingRow existing = checkAvailable(id, device.getFamilyId(), upload.childId());
        if (!enabled) {
            throw error(ApiCode.FORBIDDEN);
        }
        if (upload.durationMs() < 1 || !SHA256.matcher(upload.sha256()).matches() || file.isEmpty()) {
            throw error(ApiCode.INVALID_ARGUMENT);
        }
        if (upload.durationMs() > RecordingMediaProbe.MAX_DURATION_MS || file.getSize() > MAX_FILE_BYTES) {
            throw error(ApiCode.RECORDING_TOO_LARGE);
        }

        Path staged = null;
        try {
            byte[] bytes = file.getBytes();
            if (!Digests.sha256Hex(bytes).equals(upload.sha256())) {
                throw error(ApiCode.INVALID_ARGUMENT);
            }
            requireSameContent(existing, upload.sha256());
            staged = files.stage(bytes);
            VerifiedRecording verified = media.verify(staged, file.getContentType(), bytes.length);
            Path ready = staged;
            return Boolean.TRUE.equals(transactions.execute(transaction -> publish(device, id, upload, ready, verified)));
        } catch (IOException ex) {
            throw storageFailure(ex);
        } finally {
            if (staged != null) {
                try {
                    Files.deleteIfExists(staged);
                } catch (IOException ex) {
                    LOG.warn("录音暂存文件清理失败，将重试", ex);
                }
            }
        }
    }

    private boolean publish(DevicePrincipal device, UUID id, RecordingUpload upload, Path staged,
                            VerifiedRecording verified) {
        long familyId = device.getFamilyId();
        lock(id);
        sync.lockStream(familyId);
        boolean enabled = requireDeviceChild(device, upload.childId());
        RecordingRow existing = checkAvailable(id, familyId, upload.childId());
        if (!enabled) {
            throw error(ApiCode.FORBIDDEN);
        }
        requireSameContent(existing, upload.sha256());
        try {
            if (existing != null && existing.state() == RecordingState.READY
                    && files.readVerifiedAudio(id, existing.storageKey(), existing.sizeBytes(), existing.sha256()) != null) {
                return false;
            }
            files.publish(id, staged);
        } catch (IOException ex) {
            throw storageFailure(ex);
        }
        recordings.publish(id, upload, files.key(id), verified);
        recordings.change(upload.childId(), id, "UPSERT");
        return existing == null;
    }

    public RecordingAudio read(String authorization, UUID id, long childId) {
        RecordingAudio audio = transactions.execute(transaction -> {
            lock(id);
            long familyId = authorizeRead(authorization, childId);
            RecordingRow row = checkAvailable(id, familyId, childId);
            if (row == null || row.state() != RecordingState.READY) {
                return null;
            }
            try {
                byte[] bytes = files.readVerifiedAudio(id, row.storageKey(), row.sizeBytes(), row.sha256());
                if (bytes == null) {
                    recordings.markMissing(id);
                    return null;
                }
                return new RecordingAudio(row.mimeType(), bytes);
            } catch (IOException ex) {
                throw storageFailure(ex);
            }
        });
        if (audio == null) {
            throw error(ApiCode.RECORDING_MISSING);
        }
        return audio;
    }

    public void delete(String authorization, UUID id, long childId) {
        transactions.executeWithoutResult(transaction -> {
            lock(id);
            long familyId = parents.require(authorization).getFamilyId();
            if (recordings.settings(familyId, childId) == null) {
                throw error(ApiCode.FORBIDDEN);
            }
            deleteLocked(id, familyId, childId);
        });
        purgeCommittedAudio(id);
    }

    public void expire(UUID id, Instant cutoff) {
        Boolean deleted = transactions.execute(transaction -> {
            lock(id);
            RecordingRow row = recordings.find(id);
            if (row == null || row.state() == RecordingState.DELETED || row.createdAt().toInstant().isAfter(cutoff)) {
                return false;
            }
            deleteLocked(id, row.familyId(), row.childId());
            return true;
        });
        if (Boolean.TRUE.equals(deleted)) {
            purgeCommittedAudio(id);
        }
    }

    public void reconcileTombstone(UUID id) {
        RecordingRow projected = recordings.find(id);
        if (projected != null && projected.state() == RecordingState.DELETED) {
            return;
        }
        transactions.executeWithoutResult(transaction -> {
            lock(id);
            RecordingTombstone marker = tombstone(id);
            if (marker != null) {
                deleteLocked(id, marker.familyId(), marker.childId());
            }
        });
    }

    public void reconcileAudio(UUID id) {
        RecordingRow projected = recordings.find(id);
        if (projected != null && projected.state() != RecordingState.DELETED) {
            return;
        }
        transactions.executeWithoutResult(transaction -> {
            lock(id);
            RecordingRow row = recordings.find(id);
            if (row == null || row.state() == RecordingState.DELETED) {
                purgeCommittedAudio(id);
            }
        });
    }

    private void deleteLocked(UUID id, long familyId, long childId) {
        RecordingRow row = recordings.find(id);
        RecordingTombstone marker = tombstone(id);
        requireScope(row, marker, familyId, childId);
        if (marker == null) {
            Instant deletedAt = row != null && row.deletedAt() != null ? row.deletedAt().toInstant() : clock.now();
            marker = new RecordingTombstone(familyId, childId, deletedAt);
        }
        try {
            // 先持久化删除屏障。即使下面的数据库事务失败，后续请求也不能读到文件。
            files.appendTombstone(id, marker);
        } catch (IOException ex) {
            throw storageFailure(ex);
        }
        sync.lockStream(familyId);
        if (recordings.tombstone(id, childId, marker.deletedAt().atOffset(ZoneOffset.UTC)) > 0) {
            recordings.change(childId, id, "DELETE");
        }
    }

    private RecordingRow checkAvailable(UUID id, long familyId, long childId) {
        RecordingRow row = recordings.find(id);
        RecordingTombstone marker = tombstone(id);
        requireScope(row, marker, familyId, childId);
        if (marker != null || (row != null && row.state() == RecordingState.DELETED)) {
            throw error(ApiCode.RECORDING_DELETED);
        }
        return row;
    }

    private void requireScope(RecordingRow row, RecordingTombstone marker, long familyId, long childId) {
        if ((row != null && (row.familyId() != familyId || row.childId() != childId))
                || (marker != null && (marker.familyId() != familyId || marker.childId() != childId))) {
            throw error(ApiCode.RECORDING_MISSING);
        }
    }

    private void requireSameContent(RecordingRow existing, String sha256) {
        if (existing != null && !sha256.equals(existing.sha256())) {
            throw error(ApiCode.EVENT_CONFLICT);
        }
    }

    private long authorizeRead(String authorization, long childId) {
        String token = BearerTokens.token(authorization);
        if (token != null && token.startsWith(SecretGenerator.PARENT_PREFIX)) {
            long familyId = parents.require(authorization).getFamilyId();
            if (recordings.settings(familyId, childId) == null) {
                throw error(ApiCode.FORBIDDEN);
            }
            return familyId;
        }
        DevicePrincipal device = devices.requireActive(authorization);
        requireDeviceChild(device, childId);
        return device.getFamilyId();
    }

    private boolean requireParentChild(String authorization, long childId) {
        long familyId = parents.require(authorization).getFamilyId();
        Boolean enabled = recordings.settings(familyId, childId);
        if (enabled == null) {
            throw error(ApiCode.FORBIDDEN);
        }
        return enabled;
    }

    private boolean requireDeviceChild(DevicePrincipal device, long childId) {
        Boolean enabled = recordings.deviceSettings(device.getDeviceId(), device.getFamilyId(), childId);
        if (enabled == null) {
            if (sync.activeDevice(device.getDeviceId()) == null) {
                throw error(ApiCode.DEVICE_REVOKED);
            }
            throw error(ApiCode.FORBIDDEN);
        }
        return enabled;
    }

    private RecordingTombstone tombstone(UUID id) {
        try {
            return files.readTombstone(id);
        } catch (IOException ex) {
            throw storageFailure(ex);
        }
    }

    private void purgeCommittedAudio(UUID id) {
        try {
            files.purgeAudio(id);
        } catch (IOException ex) {
            LOG.warn("私有录音文件清理失败，将重试", ex);
        }
    }

    private void lock(UUID id) {
        locks.lock(RECORDING_LOCK_NAMESPACE ^ id.getMostSignificantBits() ^ id.getLeastSignificantBits());
    }

    private ApiException error(ApiCode code) {
        return new ApiException(code, code.name());
    }

    private ApiException storageFailure(IOException ex) {
        return new ApiException(ApiCode.INTERNAL_ERROR, ApiCode.INTERNAL_ERROR.name(), ex);
    }
}
