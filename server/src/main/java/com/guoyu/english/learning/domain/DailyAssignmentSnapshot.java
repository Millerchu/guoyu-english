package com.guoyu.english.learning.domain;

import java.time.LocalDate;
import java.util.List;

import com.guoyu.english.course.dto.LessonDetail;

/** 首次发行冻结的课程内容、学习日及规则版本。 */
public record DailyAssignmentSnapshot(
        LocalDate learningDay,
        String timezoneId,
        Integer timezoneVersion,
        Integer completionRuleVersion,
        Integer rewardRuleVersion,
        List<String> requiredStepIds,
        LessonDetail lesson) {

    public static final int SERVER_GRADED_RECOGNIZE = 3;
}
