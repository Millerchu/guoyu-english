package com.guoyu.english.sync;

import java.time.Instant;

import com.guoyu.english.book.BookRead;

public record PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
        String targetId, String context, MicrophoneSkipReason reason, QuestionAnswer payload, BookRead bookRead) {

    public PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
            String targetId, String context, MicrophoneSkipReason reason, QuestionAnswer payload) {
        this(eventId, childId, occurredAt, eventType, stepId, targetId, context, reason, payload, null);
    }

    public PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
            String targetId, String context, MicrophoneSkipReason reason) {
        this(eventId, childId, occurredAt, eventType, stepId, targetId, context, reason, null, null);
    }

    public PushEvent(String eventId, Long childId, Instant occurredAt, String eventType, String stepId,
            String targetId, String context) {
        this(eventId, childId, occurredAt, eventType, stepId, targetId, context, null);
    }
}
