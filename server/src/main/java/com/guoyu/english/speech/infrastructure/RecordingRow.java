package com.guoyu.english.speech.infrastructure;

import java.time.OffsetDateTime;

import com.guoyu.english.speech.domain.RecordingState;

public record RecordingRow(long familyId, long childId, RecordingState state, String storageKey, String sha256,
                           String mimeType, int sizeBytes, OffsetDateTime createdAt, OffsetDateTime deletedAt) {
}
