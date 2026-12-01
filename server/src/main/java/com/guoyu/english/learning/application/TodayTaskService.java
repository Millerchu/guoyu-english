package com.guoyu.english.learning.application;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.persistence.Timestamps;
import com.guoyu.english.course.application.LessonQueryService;
import com.guoyu.english.course.domain.StepType;
import com.guoyu.english.course.dto.LessonDetail;
import com.guoyu.english.course.dto.LessonLexemeView;
import com.guoyu.english.course.dto.LessonStepView;
import com.guoyu.english.learning.api.TodayTaskResponse;
import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;
import com.guoyu.english.learning.infrastructure.DailyAssignmentMapper;
import com.guoyu.english.learning.infrastructure.DailyAssignmentRow;

/** 为已授权设备读取或首次发行当天的动物课任务。 */
@Service
public class TodayTaskService {

    private static final ZoneId LEARNING_ZONE = ZoneId.of("Asia/Shanghai");

    private static final String LESSON_ID = "animals-001";

    private static final int LESSON_VERSION = 1;

    private static final int COMPLETION_RULE_VERSION = 2;

    private static final int REWARD_RULE_VERSION = 2;

    private static final List<String> SEEDED_STEPS = List.of(
            "step-listen", "step-speak", "step-recognize", "step-read");

    private static final List<String> REQUIRED_STEPS = List.of(
            "step-listen", "step-speak", "step-recognize", "step-read", "step-game");

    private final DeviceAuthenticator deviceAuthenticator;

    private final DailyAssignmentMapper assignmentMapper;

    private final LessonQueryService lessonQueryService;

    private final TimeSource timeSource;

    private final ObjectMapper objectMapper;

    public TodayTaskService(DeviceAuthenticator deviceAuthenticator, DailyAssignmentMapper assignmentMapper,
            LessonQueryService lessonQueryService, TimeSource timeSource, ObjectMapper objectMapper) {
        this.deviceAuthenticator = deviceAuthenticator;
        this.assignmentMapper = assignmentMapper;
        this.lessonQueryService = lessonQueryService;
        this.timeSource = timeSource;
        this.objectMapper = objectMapper;
    }

    /** 同一儿童的首次发行和后续读取使用同一个数据库事务边界。 */
    @Transactional(rollbackFor = Exception.class)
    public TodayTaskResponse getToday(String authorization, long childId) {
        DevicePrincipal device = deviceAuthenticator.requireActive(authorization);
        Integer timezoneVersion = assignmentMapper.lockAuthorizedChildTimezoneVersion(
                childId, device.getFamilyId(), device.getDeviceId());
        if (timezoneVersion == null) {
            throw new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
        }

        // PostgreSQL 只保存到微秒，截断避免午夜前的发行时间被四舍五入到次日。
        Instant now = timeSource.now().truncatedTo(ChronoUnit.MICROS);
        LocalDate learningDay = now.atZone(LEARNING_ZONE).toLocalDate();
        DailyAssignmentRow row = assignmentMapper.find(childId, learningDay);
        if (row == null) {
            issue(childId, learningDay, timezoneVersion, now);
            row = assignmentMapper.find(childId, learningDay);
            if (row == null) {
                throw new IllegalStateException("无法读取刚发行的每日任务");
            }
        }
        return toResponse(row);
    }

    private void issue(long childId, LocalDate learningDay, int timezoneVersion, Instant now) {
        LessonDetail lesson = lessonQueryService.getLesson(LESSON_ID, LESSON_VERSION);
        List<String> seededStepIds = lesson.getSteps().stream()
                .map(LessonStepView::getStepId)
                .toList();
        if (!SEEDED_STEPS.equals(seededStepIds)
                || lesson.getLexemes() == null
                || lesson.getLexemes().isEmpty()) {
            throw new IllegalStateException("动物课的步骤与今日任务约定不一致");
        }

        List<LessonStepView> snapshotSteps = new ArrayList<>(lesson.getSteps());
        for (LessonStepView step : snapshotSteps) {
            if ("step-read".equals(step.getStepId())) {
                step.setRequired(true);
            }
        }
        LessonStepView gameStep = new LessonStepView();
        gameStep.setStepId("step-game");
        gameStep.setStepType(StepType.GAME.name());
        gameStep.setRequired(true);
        gameStep.setLexemeIds(lesson.getLexemes().stream()
                .map(LessonLexemeView::getLexemeId)
                .toList());
        snapshotSteps.add(gameStep);
        lesson.setSteps(snapshotSteps);

        DailyAssignmentSnapshot snapshot = new DailyAssignmentSnapshot(learningDay, LEARNING_ZONE.getId(),
                timezoneVersion, COMPLETION_RULE_VERSION, REWARD_RULE_VERSION, REQUIRED_STEPS, lesson);
        String taskId = "task-" + childId + "-" + learningDay.format(DateTimeFormatter.BASIC_ISO_DATE);
        assignmentMapper.insert(taskId, childId, learningDay,
                learningDay.atStartOfDay(LEARNING_ZONE).toOffsetDateTime(),
                learningDay.plusDays(1).atStartOfDay(LEARNING_ZONE).toOffsetDateTime(),
                Timestamps.offset(now), serialize(snapshot));
    }

    private TodayTaskResponse toResponse(DailyAssignmentRow row) {
        DailyAssignmentSnapshot snapshot;
        try {
            snapshot = objectMapper.readValue(row.snapshotJson(), DailyAssignmentSnapshot.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("无法读取每日任务快照", exception);
        }
        Map<String, Integer> stepProgress = new LinkedHashMap<>(snapshot.requiredStepIds().size());
        for (String stepId : snapshot.requiredStepIds()) {
            stepProgress.put(stepId, 0);
        }
        // S11 联调时接入服务端投影。本阶段只提供任务的初始进度。
        return new TodayTaskResponse(row.taskId(), snapshot.lesson().getLessonId(), snapshot.lesson().getVersion(),
                snapshot.learningDay(), snapshot.requiredStepIds(), stepProgress, 0, false, row.snapshotHash(),
                snapshot);
    }

    private String serialize(DailyAssignmentSnapshot snapshot) {
        try {
            return objectMapper.writeValueAsString(snapshot);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("无法保存每日任务快照", exception);
        }
    }
}
