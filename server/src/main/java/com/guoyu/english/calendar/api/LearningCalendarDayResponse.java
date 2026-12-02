package com.guoyu.english.calendar.api;

import java.time.LocalDate;

/**
 * 学习日历单日条目。只表达该学习日是否已在服务端完成打卡。
 */
public class LearningCalendarDayResponse {

    private LocalDate learningDay;

    private boolean completed;

    public LearningCalendarDayResponse() {
    }

    public LearningCalendarDayResponse(LocalDate learningDay, boolean completed) {
        this.learningDay = learningDay;
        this.completed = completed;
    }

    public LocalDate getLearningDay() {
        return learningDay;
    }

    public void setLearningDay(LocalDate learningDay) {
        this.learningDay = learningDay;
    }

    public boolean isCompleted() {
        return completed;
    }

    public void setCompleted(boolean completed) {
        this.completed = completed;
    }
}
