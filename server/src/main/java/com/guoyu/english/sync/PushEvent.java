package com.guoyu.english.sync;

import java.time.Instant;

public record PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
        String targetId, String context, MicrophoneSkipReason reason, QuestionAnswer payload) {

    public PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
            String targetId, String context, MicrophoneSkipReason reason) {
        this(eventId, childId, occurredAt, eventType, stepId, targetId, context, reason, null);
    }

    public PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
            String targetId, String context) {
        this(eventId, childId, occurredAt, eventType, stepId, targetId, context, null);
    }
}
