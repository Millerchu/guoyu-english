package com.guoyu.english.learning.api;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;

/** 首页当天任务与服务端确认状态。 */
public record TodayTaskResponse(
        String taskId,
        String lessonId,
        Integer lessonVersion,
        LocalDate learningDay,
        List<String> requiredStepIds,
        Map<String, Integer> stepProgress,
        Integer confirmedStars,
        Boolean stickerGranted,
        String snapshotHash,
        DailyAssignmentSnapshot snapshot) {
}
