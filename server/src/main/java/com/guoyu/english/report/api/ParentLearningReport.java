package com.guoyu.english.report.api;

import java.time.LocalDate;
import java.util.List;

import com.guoyu.english.calendar.api.LearningCalendarDayResponse;

/** 家长可见的完整周或月学习窗口。有效时长未采集时返回 null。 */
public record ParentLearningReport(
        long childId, String timezoneId, LocalDate periodStart, LocalDate periodEnd,
        List<LearningCalendarDayResponse> days, int completedDayCount, int completedCourseCount,
        Long activeDurationSec, long firstReadBookCount, long currentFamiliarWordCount,
        int consecutiveDays, LocalDate streakAsOfDay, ReportSpeakSkips speakSkips) {
}
