package com.guoyu.english.book;

import java.time.Instant;
import java.util.UUID;

public record BookRead(String bookId, Integer bookVersion, String pageId, String itemId, UUID playbackId,
        String playbackResult, Instant startedAt, UUID sessionId, UUID readingCycleId) {

    public boolean valid(Instant endedAt, String eventId, String targetId) {
        return validId(bookId) && bookVersion != null && bookVersion > 0 && validId(pageId)
                && validId(itemId) && itemId.equals(targetId) && playbackId != null
                && playbackId.toString().equalsIgnoreCase(eventId) && sessionId != null
                && "ended".equals(playbackResult) && startedAt != null && startedAt.isBefore(endedAt);
    }

    public String hashFields() {
        return bookId + "|" + bookVersion + "|" + pageId + "|" + itemId + "|" + playbackId
                + "|" + playbackResult + "|" + startedAt + "|" + sessionId + "|" + readingCycleId;
    }

    private static boolean validId(String value) {
        return value != null && value.matches("[a-z0-9-]{1,64}");
    }
}
