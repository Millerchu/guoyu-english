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
import org.springframework.transaction.annotation.Propagation;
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
import com.guoyu.english.learning.api.AssignmentWindowResponse;
import com.guoyu.english.learning.api.DailyAssignmentResponse;
import com.guoyu.english.learning.api.TodayTaskResponse;
import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;
import com.guoyu.english.learning.infrastructure.AssignmentIssuanceState;
import com.guoyu.english.learning.infrastructure.DailyAssignmentMapper;
import com.guoyu.english.learning.infrastructure.DailyAssignmentRow;

/** 按学习日发行和读取冻结的动物课任务。 */
@Service
public class DailyAssignmentService {

    private static final ZoneId LEARNING_ZONE = ZoneId.of("Asia/Shanghai");

    private static final int WINDOW_DAYS = 7;

    private static final String LESSON_ID = "animals-001";

    private static final int LESSON_VERSION = 1;

    private static final int COMPLETION_RULE_VERSION = DailyAssignmentSnapshot.SERVER_GRADED_RECOGNIZE;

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

    public DailyAssignmentService(DeviceAuthenticator deviceAuthenticator, DailyAssignmentMapper assignmentMapper,
            LessonQueryService lessonQueryService, TimeSource timeSource, ObjectMapper objectMapper) {
        this.deviceAuthenticator = deviceAuthenticator;
        this.assignmentMapper = assignmentMapper;
        this.lessonQueryService = lessonQueryService;
        this.timeSource = timeSource;
        this.objectMapper = objectMapper;
    }

    /** 首页在已发行窗口内只领取当天的任务。 */
    @Transactional(rollbackFor = Exception.class)
    public TodayTaskResponse getToday(String authorization, long childId) {
        AssignmentIssuanceState state = lockAuthorizedChild(authorization, childId);
        Instant now = timeSource.now();
        LocalDate today = learningDay(now);
        ensureIssued(childId, state, today, today, now);
        List<DailyAssignmentRow> assignments = assignmentMapper.list(childId, today, today);
        if (assignments.isEmpty()) {
            throw new IllegalStateException("无法读取已发行的每日任务");
        }
        return toTodayResponse(assignments.get(0));
    }

    @Transactional(rollbackFor = Exception.class)
    public AssignmentWindowResponse getAssignments(String authorization, long childId, LocalDate from, int days) {
        AssignmentIssuanceState state = lockAuthorizedChild(authorization, childId);
        Instant now = timeSource.now();
        LocalDate today = learningDay(now);
        LocalDate first = from == null ? today : from;
        if (days < 1 || days > WINDOW_DAYS || first.isBefore(today)
                || first.isAfter(today.plusDays(WINDOW_DAYS - days))) {
            throw invalidArgument();
        }

        LocalDate last = first.plusDays(days - 1L);
        LocalDate issuedThrough = ensureIssued(childId, state, today, last, now);
        return new AssignmentWindowResponse(issuedThrough, listAssignments(childId, first, last));
    }

    /** 新儿童行由建档事务创建并持有写锁。 */
    @Transactional(propagation = Propagation.MANDATORY, rollbackFor = Exception.class)
    public AssignmentWindowResponse issueInitial(long childId, int timezoneVersion, Instant createdAt) {
        LocalDate first = learningDay(createdAt);
        LocalDate last = first.plusDays(WINDOW_DAYS - 1L);
        freezeMissing(childId, timezoneVersion, first, last, createdAt);
        assignmentMapper.advanceIssuedThrough(childId, last);
        return new AssignmentWindowResponse(last, listAssignments(childId, first, last));
    }

    /** 建档重试在档案共享锁内读取最初七个学习日的已发行任务。 */
    public List<DailyAssignmentResponse> getInitialAssignments(long childId, Instant createdAt) {
        LocalDate first = learningDay(createdAt);
        return listAssignments(childId, first, first.plusDays(WINDOW_DAYS - 1L));
    }

    private AssignmentIssuanceState lockAuthorizedChild(String authorization, long childId) {
        if (childId < 1) {
            throw invalidArgument();
        }
        DevicePrincipal device = deviceAuthenticator.requireActive(authorization);
        AssignmentIssuanceState state = assignmentMapper.lockAuthorizedChild(
                childId, device.getFamilyId(), device.getDeviceId());
        if (state == null) {
            throw invalidArgument();
        }
        return state;
    }

    private LocalDate ensureIssued(long childId, AssignmentIssuanceState state, LocalDate today,
            LocalDate requestedThrough, Instant now) {
        LocalDate issuedThrough = state.issuedThrough();
        LocalDate through = issuedThrough == null || issuedThrough.isBefore(today)
                ? today.plusDays(WINDOW_DAYS - 1L) : requestedThrough;
        freezeMissing(childId, state.timezoneVersion(), today, through, now);
        if (issuedThrough == null || issuedThrough.isBefore(through)) {
            assignmentMapper.advanceIssuedThrough(childId, through);
            return through;
        }
        return issuedThrough;
    }

    private void freezeMissing(long childId, int timezoneVersion, LocalDate first, LocalDate last, Instant now) {
        List<LocalDate> existingDays = assignmentMapper.listLearningDays(childId, first, last);
        if (existingDays.size() == ChronoUnit.DAYS.between(first, last) + 1) {
            return;
        }
        LessonDetail lesson = loadAnimalLesson();
        // PostgreSQL 保存到微秒，截断避免午夜前的发行时间被进位到次日。
        Instant issuedAt = now.truncatedTo(ChronoUnit.MICROS);
        for (LocalDate day = first; !day.isAfter(last); day = day.plusDays(1)) {
            if (!existingDays.contains(day)) {
                insertAssignment(childId, day, timezoneVersion, issuedAt, lesson);
            }
        }
    }

    private LessonDetail loadAnimalLesson() {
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
        return lesson;
    }

    private void insertAssignment(long childId, LocalDate day, int timezoneVersion, Instant issuedAt,
            LessonDetail lesson) {
        DailyAssignmentSnapshot snapshot = new DailyAssignmentSnapshot(day, LEARNING_ZONE.getId(),
                timezoneVersion, COMPLETION_RULE_VERSION, REWARD_RULE_VERSION, REQUIRED_STEPS, lesson);
        String taskId = "task-" + childId + "-" + day.format(DateTimeFormatter.BASIC_ISO_DATE);
        assignmentMapper.insert(taskId, childId, day,
                day.atStartOfDay(LEARNING_ZONE).toOffsetDateTime(),
                day.plusDays(1).atStartOfDay(LEARNING_ZONE).toOffsetDateTime(),
                Timestamps.offset(issuedAt), serialize(snapshot));
    }

    private TodayTaskResponse toTodayResponse(DailyAssignmentRow row) {
        DailyAssignmentSnapshot snapshot = readSnapshot(row);
        Map<String, Integer> stepProgress = new LinkedHashMap<>(snapshot.requiredStepIds().size());
        for (String stepId : snapshot.requiredStepIds()) {
            stepProgress.put(stepId, 0);
        }
        // 首页通过 Pull 读取实际进度和奖励，这里提供任务的初始值。
        return new TodayTaskResponse(row.taskId(), snapshot.lesson().getLessonId(), snapshot.lesson().getVersion(),
                snapshot.learningDay(), snapshot.requiredStepIds(), stepProgress, 0, false, row.snapshotHash(),
                snapshot);
    }

    private List<DailyAssignmentResponse> listAssignments(long childId, LocalDate from, LocalDate through) {
        return assignmentMapper.list(childId, from, through).stream()
                .map(row -> new DailyAssignmentResponse(row.taskId(), row.learningDay(),
                        Timestamps.instant(row.activeFrom()), Timestamps.instant(row.activeUntil()),
                        Timestamps.instant(row.issuedAt()), row.snapshotHash(), readSnapshot(row)))
                .toList();
    }

    private DailyAssignmentSnapshot readSnapshot(DailyAssignmentRow row) {
        try {
            return objectMapper.readValue(row.snapshotJson(), DailyAssignmentSnapshot.class);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("无法读取每日任务快照", exception);
        }
    }

    private String serialize(DailyAssignmentSnapshot snapshot) {
        try {
            return objectMapper.writeValueAsString(snapshot);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("无法保存每日任务快照", exception);
        }
    }

    private static LocalDate learningDay(Instant time) {
        return time.atZone(LEARNING_ZONE).toLocalDate();
    }

    private static ApiException invalidArgument() {
        return new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
    }
}
