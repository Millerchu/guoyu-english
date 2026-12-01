package com.guoyu.english.learning.api;

import java.time.Instant;
import java.time.LocalDate;

import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;

/** 一天的已发行任务及其 UTC 生效区间。 */
public record DailyAssignmentResponse(
        String taskId,
        LocalDate learningDay,
        Instant activeFrom,
        Instant activeUntil,
        Instant issuedAt,
        String snapshotHash,
        DailyAssignmentSnapshot snapshot) {
}
