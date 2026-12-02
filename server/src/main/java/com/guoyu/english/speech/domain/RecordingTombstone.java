package com.guoyu.english.speech.domain;

import java.time.Instant;

public record RecordingTombstone(long familyId, long childId, Instant deletedAt) {
}
