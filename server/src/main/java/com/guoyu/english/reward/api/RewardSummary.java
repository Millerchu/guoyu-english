package com.guoyu.english.reward.api;

import java.time.LocalDate;
import java.util.List;

/** 奖励页的服务端确认数据。投影游标用于识别读到的版本。 */
public record RewardSummary(long childId, String streamEpoch, String projectionCursor, long confirmedStars,
                            int consecutiveDays, LocalDate asOfLearningDay, LocalDate latestCompletedDay,
                            List<StreakBadge> awards) {
}
