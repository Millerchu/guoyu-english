package com.guoyu.english.recovery;

import com.guoyu.english.sync.PushEvent;

public record ReplayItem(PushEvent event, String receipt, String replayToken) {
}
