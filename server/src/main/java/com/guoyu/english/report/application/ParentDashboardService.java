package com.guoyu.english.report.application;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.guoyu.english.auth.application.DeviceAdministrationService;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.ParentPrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.child.domain.ChildProfileRules;
import com.guoyu.english.child.infrastructure.persistence.ChildProfileMapper;
import com.guoyu.english.child.infrastructure.persistence.ChildProfileRow;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.persistence.Timestamps;
import com.guoyu.english.report.api.ParentDashboardChildResponse;
import com.guoyu.english.report.api.ParentDashboardResponse;
import com.guoyu.english.report.api.ParentDashboardSpeakSkipResponse;
import com.guoyu.english.report.infrastructure.ParentDashboardMapper;
import com.guoyu.english.report.infrastructure.TodayAssignmentSummaryRow;
import com.guoyu.english.report.infrastructure.TodaySpeakSkipRow;

/**
 * 家长今日概览服务：校验 15 分钟家长会话后返回家庭内儿童的今日学习状态、星星、跳过录音与设备列表。
 */
@Service
public class ParentDashboardService {

    private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {
    };

    private final ParentAuthenticator parentAuthenticator;

    private final ChildProfileMapper childProfileMapper;

    private final DeviceAdministrationService deviceAdministrationService;

    private final ParentDashboardMapper dashboardMapper;

    private final TimeSource timeSource;

    private final ObjectMapper objectMapper;

    public ParentDashboardService(
            ParentAuthenticator parentAuthenticator,
            ChildProfileMapper childProfileMapper,
            DeviceAdministrationService deviceAdministrationService,
            ParentDashboardMapper dashboardMapper,
            TimeSource timeSource,
            ObjectMapper objectMapper) {
        this.parentAuthenticator = parentAuthenticator;
        this.childProfileMapper = childProfileMapper;
        this.deviceAdministrationService = deviceAdministrationService;
        this.dashboardMapper = dashboardMapper;
        this.timeSource = timeSource;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public ParentDashboardResponse getDashboard(String authorization, Long requestedChildId) {
        if (requestedChildId != null && requestedChildId < 1) {
            throw invalidArgument();
        }
        ParentPrincipal parent = parentAuthenticator.require(authorization);
        List<ChildProfileRow> familyChildren = childProfileMapper.listByFamily(parent.getFamilyId());
        List<ChildProfileRow> targetChildren = selectTargetChildren(familyChildren, requestedChildId);

        Instant now = timeSource.now();
        List<ParentDashboardChildResponse> childSummaries = new ArrayList<>(targetChildren.size());
        for (ChildProfileRow child : targetChildren) {
            childSummaries.add(buildChildSummary(child, now));
        }

        ParentDashboardResponse response = new ParentDashboardResponse();
        response.setFamilyId(parent.getFamilyId());
        response.setSelectedChildId(requestedChildId != null
                ? requestedChildId
                : (childSummaries.isEmpty() ? null : childSummaries.get(0).getChildId()));
        response.setCurrentDeviceId(parent.getDeviceId() == null ? null : parent.getDeviceId().toString());
        response.setStreamEpoch(dashboardMapper.findStreamEpoch(parent.getFamilyId()));
        response.setChildren(childSummaries);
        response.setDevices(deviceAdministrationService.list(parent));
        return response;
    }

    private List<ChildProfileRow> selectTargetChildren(List<ChildProfileRow> familyChildren, Long requestedChildId) {
        if (requestedChildId == null) {
            return familyChildren;
        }
        for (ChildProfileRow child : familyChildren) {
            if (child.getId() != null && child.getId().equals(requestedChildId)) {
                return List.of(child);
            }
        }
        throw invalidArgument();
    }

    private ParentDashboardChildResponse buildChildSummary(ChildProfileRow child, Instant now) {
        long childId = child.getId();
        ZoneId childZone = resolveChildZone(child.getTimezoneId());
        LocalDate learningDay = now.atZone(childZone).toLocalDate();

        TodayAssignmentSummaryRow assignment = dashboardMapper.findTodayAssignment(childId, learningDay);
        List<String> requiredStepIds = assignment == null
                ? List.of()
                : parseRequiredStepIds(assignment.getRequiredStepIdsJson());
        List<String> completedStepIds = dashboardMapper.listCompletedStepIds(childId, learningDay);
        boolean todayCompleted = dashboardMapper.hasDailyCheckin(childId, learningDay);
        boolean stickerGranted = dashboardMapper.hasCheckinSticker(childId, learningDay);
        int confirmedStarsTotal = dashboardMapper.sumConfirmedStarsTotal(childId);
        int todayConfirmedStars = dashboardMapper.sumConfirmedStarsOnDay(childId, learningDay);

        List<TodaySpeakSkipRow> skipRows = dashboardMapper.listTodaySpeakSkips(childId, learningDay);
        List<ParentDashboardSpeakSkipResponse> skips = new ArrayList<>(skipRows.size());
        int pendingSupplementCount = 0;
        for (TodaySpeakSkipRow row : skipRows) {
            if (!row.isSupplemented()) {
                pendingSupplementCount++;
            }
            skips.add(new ParentDashboardSpeakSkipResponse(
                    row.getTargetId(),
                    row.getReason(),
                    row.isSupplemented()));
        }

        long lastSyncCursor = dashboardMapper.findLastSyncCursor(childId);
        OffsetDateTime lastEvent = dashboardMapper.findLastEventOccurredAt(childId);
        Instant lastEventInstant = Timestamps.instant(lastEvent);

        ParentDashboardChildResponse summary = new ParentDashboardChildResponse();
        summary.setChildId(childId);
        summary.setNickname(child.getNickname());
        summary.setAgeBand(child.getAgeBand());
        summary.setTimezoneId(childZone.getId());
        summary.setLearningDay(learningDay);
        summary.setTodayTaskIssued(assignment != null);
        summary.setTaskId(assignment == null ? null : assignment.getTaskId());
        summary.setTodayCompleted(todayCompleted);
        summary.setStickerGranted(stickerGranted);
        summary.setRequiredStepIds(requiredStepIds);
        summary.setCompletedStepIds(completedStepIds);
        summary.setConfirmedStarsTotal(confirmedStarsTotal);
        summary.setTodayConfirmedStars(todayConfirmedStars);
        summary.setTodaySkippedSpeakCount(skips.size());
        summary.setTodayPendingSpeakSupplementCount(pendingSupplementCount);
        summary.setTodaySpeakSkips(skips);
        summary.setLastSyncCursor(lastSyncCursor);
        summary.setLastEventOccurredAt(lastEventInstant == null
                ? null
                : DateTimeFormatter.ISO_INSTANT.format(lastEventInstant));
        return summary;
    }

    private List<String> parseRequiredStepIds(String requiredStepIdsJson) {
        if (requiredStepIdsJson == null || requiredStepIdsJson.isBlank()) {
            return List.of();
        }
        try {
            List<String> parsed = objectMapper.readValue(requiredStepIdsJson, STRING_LIST_TYPE);
            return parsed == null ? List.of() : List.copyOf(parsed);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("无法解析今日任务必做步骤列表", exception);
        }
    }

    private ZoneId resolveChildZone(String timezoneId) {
        String candidate = (timezoneId == null || timezoneId.isBlank())
                ? ChildProfileRules.DEFAULT_TIMEZONE
                : timezoneId.trim();
        try {
            return ZoneId.of(candidate);
        } catch (DateTimeException exception) {
            return ZoneId.of(ChildProfileRules.DEFAULT_TIMEZONE);
        }
    }

    private static ApiException invalidArgument() {
        return new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
    }
}
