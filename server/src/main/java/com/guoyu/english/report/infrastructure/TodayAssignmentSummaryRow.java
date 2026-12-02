package com.guoyu.english.report.infrastructure;

/**
 * 当日已发行任务的最小摘要行。
 */
public class TodayAssignmentSummaryRow {

    private String taskId;

    private String requiredStepIdsJson;

    public String getTaskId() {
        return taskId;
    }

    public void setTaskId(String taskId) {
        this.taskId = taskId;
    }

    public String getRequiredStepIdsJson() {
        return requiredStepIdsJson;
    }

    public void setRequiredStepIdsJson(String requiredStepIdsJson) {
        this.requiredStepIdsJson = requiredStepIdsJson;
    }
}
