package com.guoyu.english.recovery;

public record ReplayDecision(String eventId, String code, String replayToken) {
}
