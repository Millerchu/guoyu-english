package com.guoyu.english.reward.api;

import java.time.LocalDate;
import java.util.List;

/** 连续天数以 asOfLearningDay 为准。奖章列表保留永久已获得项。 */
public record StreakSummary(int consecutiveDays, LocalDate asOfLearningDay, LocalDate latestCompletedDay,
                            List<StreakBadge> awards) {
}
