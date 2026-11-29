package com.guoyu.english.learning.infrastructure;

/** 已发行任务的读取投影，保留数据库中原有的快照和摘要。 */
public record DailyAssignmentRow(String taskId, String snapshotJson, String snapshotHash) {
}
