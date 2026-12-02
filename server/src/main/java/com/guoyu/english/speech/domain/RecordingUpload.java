package com.guoyu.english.speech.domain;

import java.util.UUID;

public record RecordingUpload(long childId, UUID sourceEventId, int durationMs, String sha256) {
}
