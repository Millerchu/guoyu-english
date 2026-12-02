package com.guoyu.english.report.api;

import java.time.LocalDate;
import java.util.List;

/**
 * 家长今日概览中的单个儿童今日状态摘要。
 */
public class ParentDashboardChildResponse {

    private long childId;

    private String nickname;

    private String ageBand;

    private String timezoneId;

    private LocalDate learningDay;

    private boolean todayTaskIssued;

    private String taskId;

    private boolean todayCompleted;

    private boolean stickerGranted;

    private List<String> requiredStepIds;

    private List<String> completedStepIds;

    private int confirmedStarsTotal;

    private int todayConfirmedStars;

    private int todaySkippedSpeakCount;

    private int todayPendingSpeakSupplementCount;

    private List<ParentDashboardSpeakSkipResponse> todaySpeakSkips;

    private long lastSyncCursor;

    private String lastEventOccurredAt;

    public long getChildId() {
        return childId;
    }

    public void setChildId(long childId) {
        this.childId = childId;
    }

    public String getNickname() {
        return nickname;
    }

    public void setNickname(String nickname) {
        this.nickname = nickname;
    }

    public String getAgeBand() {
        return ageBand;
    }

    public void setAgeBand(String ageBand) {
        this.ageBand = ageBand;
    }

    public String getTimezoneId() {
        return timezoneId;
    }

    public void setTimezoneId(String timezoneId) {
        this.timezoneId = timezoneId;
    }

    public LocalDate getLearningDay() {
        return learningDay;
    }

    public void setLearningDay(LocalDate learningDay) {
        this.learningDay = learningDay;
    }

    public boolean isTodayTaskIssued() {
        return todayTaskIssued;
    }

    public void setTodayTaskIssued(boolean todayTaskIssued) {
        this.todayTaskIssued = todayTaskIssued;
    }

    public String getTaskId() {
        return taskId;
    }

    public void setTaskId(String taskId) {
        this.taskId = taskId;
    }

    public boolean isTodayCompleted() {
        return todayCompleted;
    }

    public void setTodayCompleted(boolean todayCompleted) {
        this.todayCompleted = todayCompleted;
    }

    public boolean isStickerGranted() {
        return stickerGranted;
    }

    public void setStickerGranted(boolean stickerGranted) {
        this.stickerGranted = stickerGranted;
    }

    public List<String> getRequiredStepIds() {
        return requiredStepIds;
    }

    public void setRequiredStepIds(List<String> requiredStepIds) {
        this.requiredStepIds = requiredStepIds;
    }

    public List<String> getCompletedStepIds() {
        return completedStepIds;
    }

    public void setCompletedStepIds(List<String> completedStepIds) {
        this.completedStepIds = completedStepIds;
    }

    public int getConfirmedStarsTotal() {
        return confirmedStarsTotal;
    }

    public void setConfirmedStarsTotal(int confirmedStarsTotal) {
        this.confirmedStarsTotal = confirmedStarsTotal;
    }

    public int getTodayConfirmedStars() {
        return todayConfirmedStars;
    }

    public void setTodayConfirmedStars(int todayConfirmedStars) {
        this.todayConfirmedStars = todayConfirmedStars;
    }

    public int getTodaySkippedSpeakCount() {
        return todaySkippedSpeakCount;
    }

    public void setTodaySkippedSpeakCount(int todaySkippedSpeakCount) {
        this.todaySkippedSpeakCount = todaySkippedSpeakCount;
    }

    public int getTodayPendingSpeakSupplementCount() {
        return todayPendingSpeakSupplementCount;
    }

    public void setTodayPendingSpeakSupplementCount(int todayPendingSpeakSupplementCount) {
        this.todayPendingSpeakSupplementCount = todayPendingSpeakSupplementCount;
    }

    public List<ParentDashboardSpeakSkipResponse> getTodaySpeakSkips() {
        return todaySpeakSkips;
    }

    public void setTodaySpeakSkips(List<ParentDashboardSpeakSkipResponse> todaySpeakSkips) {
        this.todaySpeakSkips = todaySpeakSkips;
    }

    public long getLastSyncCursor() {
        return lastSyncCursor;
    }

    public void setLastSyncCursor(long lastSyncCursor) {
        this.lastSyncCursor = lastSyncCursor;
    }

    public String getLastEventOccurredAt() {
        return lastEventOccurredAt;
    }

    public void setLastEventOccurredAt(String lastEventOccurredAt) {
        this.lastEventOccurredAt = lastEventOccurredAt;
    }
}
