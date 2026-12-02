package com.guoyu.english.recovery;

import java.util.List;

public record ReplayBatch(String streamEpoch, List<ReplayItem> items) {
}
