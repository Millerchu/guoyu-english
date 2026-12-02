package com.guoyu.english.calendar.api;

import java.time.LocalDate;
import java.util.List;

/**
 * 单月最小学习日历响应。数据完全来自 daily_checkin，不含连续天数徽章和时长累计。
 */
public class LearningCalendarResponse {

    private long childId;

    private String month;

    private String timezoneId;

    private List<LocalDate> completedDays;

    private int completedDayCount;

    private List<LearningCalendarDayResponse> days;

    public LearningCalendarResponse() {
    }

    public LearningCalendarResponse(
            long childId,
            String month,
            String timezoneId,
            List<LocalDate> completedDays,
            int completedDayCount,
            List<LearningCalendarDayResponse> days) {
        this.childId = childId;
        this.month = month;
        this.timezoneId = timezoneId;
        this.completedDays = completedDays;
        this.completedDayCount = completedDayCount;
        this.days = days;
    }

    public long getChildId() {
        return childId;
    }

    public void setChildId(long childId) {
        this.childId = childId;
    }

    public String getMonth() {
        return month;
    }

    public void setMonth(String month) {
        this.month = month;
    }

    public String getTimezoneId() {
        return timezoneId;
    }

    public void setTimezoneId(String timezoneId) {
        this.timezoneId = timezoneId;
    }

    public List<LocalDate> getCompletedDays() {
        return completedDays;
    }

    public void setCompletedDays(List<LocalDate> completedDays) {
        this.completedDays = completedDays;
    }

    public int getCompletedDayCount() {
        return completedDayCount;
    }

    public void setCompletedDayCount(int completedDayCount) {
        this.completedDayCount = completedDayCount;
    }

    public List<LearningCalendarDayResponse> getDays() {
        return days;
    }

    public void setDays(List<LearningCalendarDayResponse> days) {
        this.days = days;
    }
}
