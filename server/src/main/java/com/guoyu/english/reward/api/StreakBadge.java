package com.guoyu.english.reward.api;

import java.time.LocalDate;

/** 已获得的连续学习里程碑及其达到日期。 */
public record StreakBadge(int milestone, LocalDate awardedDay) {
}
