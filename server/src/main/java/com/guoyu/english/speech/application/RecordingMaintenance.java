package com.guoyu.english.speech.application;

import java.io.IOException;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.speech.infrastructure.RecordingFiles;
import com.guoyu.english.speech.infrastructure.RecordingMapper;

@Component
@EnableScheduling
public class RecordingMaintenance {

    private static final Logger LOG = LoggerFactory.getLogger(RecordingMaintenance.class);

    private final RecordingService service;
    private final RecordingMapper recordings;
    private final RecordingFiles files;
    private final TimeSource clock;

    public RecordingMaintenance(RecordingService service, RecordingMapper recordings, RecordingFiles files,
                                TimeSource clock) {
        this.service = service;
        this.recordings = recordings;
        this.files = files;
        this.clock = clock;
    }

    @Scheduled(cron = "0 0 3 * * *", zone = "Asia/Shanghai")
    public void expire() {
        Instant cutoff = clock.now().minus(30, ChronoUnit.DAYS);
        for (UUID id : recordings.expired(cutoff.atOffset(ZoneOffset.UTC))) {
            safely(id, recording -> service.expire(recording, cutoff));
        }
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 300_000)
    public void reconcile() {
        try {
            files.forEachControlTombstone(id -> safely(id, service::reconcileTombstone));
        } catch (IOException | RuntimeException ex) {
            LOG.warn("录音删除标记扫描失败，将重试", ex);
        }
        try {
            files.forEachStoredRecording(id -> safely(id, service::reconcileAudio));
        } catch (IOException | RuntimeException ex) {
            LOG.warn("录音数据目录扫描失败，将重试", ex);
        }
        try {
            files.cleanStaging(clock.now().minus(1, ChronoUnit.HOURS));
        } catch (IOException | RuntimeException ex) {
            LOG.warn("录音暂存目录清理失败，将重试", ex);
        }
    }

    private void safely(UUID id, Consumer<UUID> action) {
        try {
            action.accept(id);
        } catch (RuntimeException ex) {
            LOG.warn("录音后台维护失败，将重试", ex);
        }
    }
}
