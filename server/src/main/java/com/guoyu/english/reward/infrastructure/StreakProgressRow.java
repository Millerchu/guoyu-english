package com.guoyu.english.reward.infrastructure;

import java.time.LocalDate;

/** 截至指定学习日的最近连续区间投影。 */
public record StreakProgressRow(int consecutiveDays, LocalDate latestCompletedDay) {
}
