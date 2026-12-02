package com.guoyu.english.sync;

public record SyncStatus(String streamEpoch, int authGeneration) {
}
