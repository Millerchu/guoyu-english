package com.guoyu.english.reward.application;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.ZoneId;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.child.domain.ChildProfileRules;
import com.guoyu.english.reward.api.StreakSummary;
import com.guoyu.english.reward.infrastructure.RewardMapper;
import com.guoyu.english.reward.infrastructure.StreakProgressRow;
import com.guoyu.english.sync.SyncMapper;

/** 连续学习进度只使用服务端已确认的日历打卡记录。 */
@Component
public class StreakRewards {

    private static final ZoneId DEFAULT_ZONE = ZoneId.of(ChildProfileRules.DEFAULT_TIMEZONE);

    private final RewardMapper rewards;
    private final SyncMapper sync;
    private final TimeSource timeSource;
    private final ObjectMapper json;

    public StreakRewards(RewardMapper rewards, SyncMapper sync, TimeSource timeSource, ObjectMapper json) {
        this.rewards = rewards;
        this.sync = sync;
        this.timeSource = timeSource;
        this.json = json;
    }

    /** 在学习事件事务和家庭同步流锁内写入徽章与 Pull 投影。 */
    @Transactional(propagation = Propagation.MANDATORY)
    public void recordCompletedDay(long childId) {
        rewards.grantEligibleBadges(childId);
        StreakSummary summary = summary(childId, rewards.findTimezoneId(childId));
        sync.change(childId, "streak_summary:" + childId, json.valueToTree(summary).toString());
    }

    public StreakSummary summary(long childId, String timezoneId) {
        LocalDate asOfDay = timeSource.now().atZone(childZone(timezoneId)).toLocalDate();
        StreakProgressRow progress = rewards.findStreakProgress(childId, asOfDay);
        return new StreakSummary(progress.consecutiveDays(), asOfDay, progress.latestCompletedDay(),
                rewards.listAwards(childId, asOfDay));
    }

    private static ZoneId childZone(String timezoneId) {
        if (timezoneId == null || timezoneId.isBlank()) {
            return DEFAULT_ZONE;
        }
        try {
            return ZoneId.of(timezoneId.trim());
        } catch (DateTimeException exception) {
            return DEFAULT_ZONE;
        }
    }
}
