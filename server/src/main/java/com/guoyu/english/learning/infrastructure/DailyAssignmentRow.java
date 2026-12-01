package com.guoyu.english.learning.infrastructure;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/** 已发行任务的读取投影，保留数据库中原有的快照和摘要。 */
public record DailyAssignmentRow(
        String taskId,
        LocalDate learningDay,
        OffsetDateTime activeFrom,
        OffsetDateTime activeUntil,
        OffsetDateTime issuedAt,
        String snapshotJson,
        String snapshotHash) {
}
