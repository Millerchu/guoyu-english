package com.guoyu.english.reward.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.calendar.infrastructure.CalendarChildRow;
import com.guoyu.english.calendar.infrastructure.LearningCalendarMapper;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.reward.api.RewardSummary;
import com.guoyu.english.reward.api.StreakSummary;
import com.guoyu.english.reward.infrastructure.RewardMapper;
import com.guoyu.english.sync.SyncMapper;

/** 同时读取账本总额、徽章与最新已提交的投影游标。 */
@Service
public class RewardSummaryService {

    private final DeviceAuthenticator devices;
    private final LearningCalendarMapper calendar;
    private final RewardMapper rewards;
    private final StreakRewards streaks;
    private final SyncMapper sync;

    public RewardSummaryService(DeviceAuthenticator devices, LearningCalendarMapper calendar, RewardMapper rewards,
            StreakRewards streaks, SyncMapper sync) {
        this.devices = devices;
        this.calendar = calendar;
        this.rewards = rewards;
        this.streaks = streaks;
        this.sync = sync;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public RewardSummary getSummary(String authorization, long childId) {
        DevicePrincipal device = devices.requireActive(authorization);
        CalendarChildRow child = calendar.findAuthorizedChildForDevice(childId, device.getFamilyId(),
                device.getDeviceId());
        if (childId < 1 || child == null) {
            throw new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
        }

        StreakSummary streak = streaks.summary(childId, child.getTimezoneId());
        return new RewardSummary(childId, sync.epoch(device.getFamilyId()), Long.toString(sync.lastSeq(childId)),
                rewards.sumConfirmedStars(childId), streak.consecutiveDays(), streak.asOfLearningDay(),
                streak.latestCompletedDay(), streak.awards());
    }
}
