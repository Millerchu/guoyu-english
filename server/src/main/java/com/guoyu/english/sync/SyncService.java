package com.guoyu.english.sync;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.book.PictureBooks;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.course.dto.LessonOptionView;
import com.guoyu.english.course.dto.LessonQuestionView;
import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;
import com.guoyu.english.reward.DailyRewards;
import com.guoyu.english.recovery.RecoveryProofs;
import com.guoyu.english.recovery.ReplayDecision;
import com.guoyu.english.recovery.ReplayItem;

@Service
public class SyncService {
    private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");
    private static final Set<String> STEP_FINISHED_STEPS = Set.of(
            "step-listen", "step-speak", "step-recognize", "step-read");
    private static final String STEP_SPEAK = "step-speak";
    private static final String STEP_SKIPPED = "STEP_SKIPPED";
    private static final String STEP_GAME = "step-game";
    private static final String CONTEXT_COURSE = "COURSE";
    private static final String CONTEXT_FREE = "FREE";
    private static final String STEP_RECOGNIZE = "step-recognize";
    private static final String QUESTION_ANSWERED = "QUESTION_ANSWERED";
    private static final String PRACTICE_FINISHED = "PRACTICE_FINISHED";
    private static final String BOOK_PAGE_READ = "BOOK_PAGE_READ";
    private final PictureBooks books;
    private final RecoveryProofs recovery;
    private final SyncMapper mapper;
    private final DailyRewards rewards;
    private final TimeSource clock;
    private final ObjectMapper json;

    public SyncService(SyncMapper mapper, DailyRewards rewards, TimeSource clock, ObjectMapper json, PictureBooks books,
            RecoveryProofs recovery) {
        this.recovery = recovery;
        this.books = books;
        this.mapper = mapper;
        this.rewards = rewards;
        this.clock = clock;
        this.json = json;
    }

    public SyncStatus status(DevicePrincipal device) {
        return new SyncStatus(mapper.epoch(device.getFamilyId()), mapper.authGeneration(device.getFamilyId()));
    }

    public void requireEpoch(String expected, String supplied) {
        if (expected == null || !expected.equals(supplied)) {
            throw new ApiException(ApiCode.STREAM_EPOCH_CHANGED, "STREAM_EPOCH_CHANGED");
        }
    }

    private void authorize(DevicePrincipal device, long child) {
        if (mapper.boundDevice(device.getDeviceId(), device.getFamilyId(), child) == null) {
            ApiCode code = mapper.activeDevice(device.getDeviceId()) == null
                    ? ApiCode.DEVICE_REVOKED : ApiCode.INVALID_ARGUMENT;
            throw new ApiException(code, code.name());
        }
    }

    @Transactional(rollbackFor = Exception.class)
    public EventAck accept(DevicePrincipal device, String epoch, PushEvent event) {
        return apply(device, epoch, event, false);
    }

    @Transactional(rollbackFor = Exception.class)
    public ReplayDecision approve(DevicePrincipal device, String epoch, ReplayItem item) {
        requireEpoch(mapper.lockStream(device.getFamilyId()), epoch);
        PushEvent event = item.event();
        String error = replayRejection(device, epoch, item);
        return error == null
                ? new ReplayDecision(event.eventId(), "OK",
                        recovery.authorize(device, event, requestHash(device, event), epoch, item.receipt(), clock.now()))
                : new ReplayDecision(event == null ? null : event.eventId(), error, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public EventAck replay(DevicePrincipal device, String epoch, ReplayItem item) {
        requireEpoch(mapper.lockStream(device.getFamilyId()), epoch);
        PushEvent event = item.event();
        String error = replayRejection(device, epoch, item);
        if (error != null) {
            return reject(event == null ? null : event.eventId(), error);
        }
        if (!recovery.approved(device, event, requestHash(device, event), epoch, item.receipt(),
                item.replayToken(), clock.now())) {
            return reject(event.eventId(), "FORBIDDEN");
        }
        return apply(device, epoch, event, item.receipt() != null);
    }

    private String replayRejection(DevicePrincipal device, String epoch, ReplayItem item) {
        PushEvent event = item.event();
        if (!isValidEvent(event)) {
            return "INVALID_ARGUMENT";
        }
        if (!recovery.permits(device, epoch)
                || mapper.boundDevice(device.getDeviceId(), device.getFamilyId(), event.childId()) == null) {
            return "FORBIDDEN";
        }
        Instant now = clock.now();
        if (event.occurredAt().isAfter(now.plus(Duration.ofMinutes(5)))) {
            return "TIME_REVIEW_REQUIRED";
        }
        if (item.receipt() != null) {
            return recovery.validReceipt(device, event, requestHash(device, event), epoch, item.receipt(), now)
                    ? null : "FORBIDDEN";
        }
        return event.occurredAt().isBefore(now.minus(Duration.ofDays(30))) ? "EVENT_TOO_OLD" : null;
    }

    private static boolean isValidEvent(PushEvent event) {
        return event != null && event.eventId() != null
                && event.eventId().matches("[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")
                && isValidEventShape(event);
    }

    private EventAck apply(DevicePrincipal device, String epoch, PushEvent event, boolean receiptVerified) {
        String rawId = event.eventId();
        if (!isValidEvent(event)) {
            return reject(rawId, "INVALID_ARGUMENT");
        }
        UUID id = UUID.fromString(rawId);
        long child = event.childId();
        requireEpoch(mapper.lockStream(device.getFamilyId()), epoch);
        if (mapper.boundDevice(device.getDeviceId(), device.getFamilyId(), child) == null) {
            if (mapper.activeDevice(device.getDeviceId()) == null) {
                throw new ApiException(ApiCode.DEVICE_REVOKED, "DEVICE_REVOKED");
            }
            return reject(rawId, "INVALID_ARGUMENT");
        }
        String hash = requestHash(device, event);
        String existing = mapper.hash(id);
        if (existing != null) {
            return duplicate(device, event, epoch, id, hash, existing);
        }
        Instant now = clock.now();
        Instant occurred = event.occurredAt();
        if (!receiptVerified && occurred.isBefore(now.minus(Duration.ofDays(30)))) {
            return reject(rawId, "EVENT_TOO_OLD");
        }
        if (occurred.isAfter(now.plus(Duration.ofMinutes(5)))) {
            return reject(rawId, "TIME_REVIEW_REQUIRED");
        }
        LocalDate day = occurred.atZone(SHANGHAI).toLocalDate();
        if (STEP_RECOGNIZE.equals(event.stepId())) {
            DailyAssignmentSnapshot snapshot = assignmentSnapshot(child, day);
            if (QUESTION_ANSWERED.equals(event.eventType())) {
                return acceptAnswer(device, epoch, event, id, hash, day, snapshot);
            }
            if (usesServerGrading(snapshot) || (snapshot == null && !day.isBefore(now.atZone(SHANGHAI).toLocalDate()))) {
                return reject(rawId, "INVALID_ARGUMENT");
            }
        }
        if (BOOK_PAGE_READ.equals(event.eventType())
                ? !books.validItem(event.bookRead(), occurred) : !isValidTarget(event, day)) {
            return reject(rawId, "INVALID_ARGUMENT");
        }
        if (mapper.insertEvent(id, child, device.getDeviceId(), day, occurred.atOffset(ZoneOffset.UTC),
                event.stepId(), event.targetId(), hash) == 0) {
            return duplicate(device, event, epoch, id, hash, mapper.hash(id));
        }
        if (BOOK_PAGE_READ.equals(event.eventType())) {
            mapper.markFreeContext(id);
            books.read(id, child, event.bookRead(), occurred);
            return settle(device, event, epoch, id, hash);
        }
        if (PRACTICE_FINISHED.equals(event.eventType())) {
            mapper.markFreeContext(id);
            mapper.change(child, "free_practice:" + id, json.createObjectNode()
                    .put("context", CONTEXT_FREE)
                    .put("lessonId", event.targetId())
                    .put("occurredAt", occurred.toString())
                    .toString());
            return settle(device, event, epoch, id, hash);
        }
        boolean skipped = STEP_SKIPPED.equals(event.eventType());
        if (skipped) {
            mapper.change(child, "daily_speak_skip:" + child + ":" + day + ":" + event.targetId(),
                    json.createObjectNode()
                            .put("eventId", id.toString())
                            .put("learningDay", day.toString())
                            .put("targetId", event.targetId())
                            .put("reason", event.reason().name())
                            .toString());
        }
        rewards.apply(child, day, id, event.stepId(), event.targetId(), !skipped, epoch,
                now.atZone(SHANGHAI).toLocalDate().minusDays(30));
        return settle(device, event, epoch, id, hash);
    }

    private EventAck acceptAnswer(DevicePrincipal device, String epoch, PushEvent event, UUID id, String hash,
            LocalDate day, DailyAssignmentSnapshot snapshot) {
        long child = event.childId();
        QuestionAnswer answer = event.payload();
        if (!usesServerGrading(snapshot) || !answer.taskId().equals(mapper.assignmentId(child, day))
                || !answer.questionVersion().equals(snapshot.lesson().getVersion())) {
            return reject(event.eventId(), "INVALID_ARGUMENT");
        }
        List<LessonQuestionView> questions = snapshot.lesson().getSteps().stream()
                .filter(step -> STEP_RECOGNIZE.equals(step.getStepId()))
                .flatMap(step -> step.getQuestions().stream()).toList();
        LessonQuestionView question = questions.stream()
                .filter(item -> answer.questionId().equals(item.getQuestionId())).findFirst().orElse(null);
        if (question == null || !answer.lexemeId().equals(question.getCorrectLexemeId())) {
            return reject(event.eventId(), "INVALID_ARGUMENT");
        }
        LessonOptionView selected = question.getOptions().stream()
                .filter(option -> answer.selectedOptionIds().get(0).equals(option.getOptionId()))
                .findFirst().orElse(null);
        if (selected == null) {
            return reject(event.eventId(), "INVALID_ARGUMENT");
        }
        UUID deviceId = device.getDeviceId();
        if (mapper.conflictingAttempt(answer.taskId(), answer.questionId(), deviceId,
                answer.attemptGroupId(), answer.attemptNo())) {
            return reject(event.eventId(), ApiCode.ATTEMPT_CONFLICT.name());
        }
        if (mapper.insertEvent(id, child, deviceId, day, event.occurredAt().atOffset(ZoneOffset.UTC),
                event.stepId(), event.targetId(), hash) == 0) {
            return duplicate(device, event, epoch, id, hash, mapper.hash(id));
        }
        boolean correct = answer.lexemeId().equals(selected.getLexemeId());
        boolean independent = questions.stream().filter(item -> answer.lexemeId().equals(item.getCorrectLexemeId()))
                .findFirst().orElseThrow() == question;
        if (mapper.insertAttempt(id, deviceId, answer, correct, independent) == 0) {
            mapper.discardUnsettledEvent(id);
            return reject(event.eventId(), ApiCode.ATTEMPT_CONFLICT.name());
        }
        Set<String> answered = Set.copyOf(mapper.correctQuestions(answer.taskId()));
        if (questions.stream().map(LessonQuestionView::getQuestionId).allMatch(answered::contains)) {
            rewards.completeStep(child, day, event.stepId());
        }
        return settle(device, event, epoch, id, hash);
    }

    private DailyAssignmentSnapshot assignmentSnapshot(long child, LocalDate day) {
        String frozen = mapper.assignmentSnapshot(child, day);
        if (frozen == null) {
            return null;
        }
        try {
            return json.readValue(frozen, DailyAssignmentSnapshot.class);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Invalid stored daily assignment", ex);
        }
    }

    private static boolean usesServerGrading(DailyAssignmentSnapshot snapshot) {
        return snapshot != null && snapshot.completionRuleVersion() != null
                && snapshot.completionRuleVersion() >= DailyAssignmentSnapshot.SERVER_GRADED_RECOGNIZE;
    }

    private EventAck settle(DevicePrincipal device, PushEvent event, String epoch, UUID id, String hash) {
        long cursor = mapper.lastSeq(event.childId());
        mapper.settle(id, cursor);
        Instant now = clock.now();
        mapper.stampReceipt(id, epoch, now.atOffset(ZoneOffset.UTC));
        return confirmed(event, epoch, cursor, "ACCEPTED", recovery.receipt(device, event, hash, epoch, now));
    }

    @Transactional(rollbackFor = Exception.class)
    public PullResult pull(DevicePrincipal device, long child, String epoch, long cursor, int limit) {
        authorize(device, child);
        requireEpoch(mapper.epoch(device.getFamilyId()), epoch);
        if (cursor < 0 || limit < 1 || limit > 500) {
            throw new ApiException(ApiCode.INVALID_ARGUMENT, "INVALID_ARGUMENT");
        }
        if (cursor > mapper.lastSeq(child)) {
            throw new ApiException(ApiCode.EVENT_CONFLICT, "EVENT_CONFLICT");
        }
        // 奖励快照包含近 30 天的键集合，每页限定条数以适配客户端 1 MiB 响应上限。
        int pageSize = Math.min(limit, 20);
        List<String> rows = mapper.page(child, cursor, pageSize + 1);
        List<PullChange> changes = new ArrayList<>();
        try {
            for (int i = 0; i < Math.min(pageSize, rows.size()); i++) {
                changes.add(json.readValue(rows.get(i), PullChange.class));
            }
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Invalid stored sync change", ex);
        }
        long next = changes.isEmpty() ? cursor : changes.get(changes.size() - 1).seq();
        return new PullResult(epoch, changes, Long.toString(next), rows.size() > pageSize);
    }

    private EventAck duplicate(DevicePrincipal device, PushEvent event, String epoch, UUID id, String hash,
            String previous) {
        if (!hash.equals(previous)) {
            return reject(event.eventId(), "EVENT_ID_REUSED");
        }
        var accepted = mapper.acceptedAt(id);
        String receipt = accepted == null ? null
                : recovery.receipt(device, event, hash, mapper.acceptedEpoch(id), accepted.toInstant());
        return confirmed(event, epoch, mapper.settledCursor(id), "DUPLICATE", receipt);
    }

    private static boolean isValidEventShape(PushEvent event) {
        if (event.childId() == null || event.occurredAt() == null
                || event.stepId() == null || event.eventType() == null) {
            return false;
        }
        if (event.targetId() != null && !event.targetId().matches("[A-Za-z0-9._:-]{1,80}")) {
            return false;
        }
        if (BOOK_PAGE_READ.equals(event.eventType())) {
            return "step-book".equals(event.stepId()) && CONTEXT_FREE.equals(event.context())
                    && event.reason() == null && event.payload() == null && event.bookRead() != null
                    && event.bookRead().valid(event.occurredAt(), event.eventId(), event.targetId());
        }
        if (event.bookRead() != null) {
            return false;
        }
        if (QUESTION_ANSWERED.equals(event.eventType())) {
            return STEP_RECOGNIZE.equals(event.stepId()) && CONTEXT_COURSE.equals(event.context())
                    && event.reason() == null && event.payload() != null && event.payload().isValid()
                    && event.payload().questionId().equals(event.targetId());
        }
        if (event.payload() != null) {
            return false;
        }
        if (PRACTICE_FINISHED.equals(event.eventType())) {
            return STEP_GAME.equals(event.stepId()) && CONTEXT_FREE.equals(event.context()) && event.reason() == null;
        }
        if (STEP_SKIPPED.equals(event.eventType())) {
            return STEP_SPEAK.equals(event.stepId()) && event.targetId() != null && event.reason() != null
                    && (event.context() == null || CONTEXT_COURSE.equals(event.context()));
        }
        if (event.reason() != null) {
            return false;
        }
        if ("STEP_FINISHED".equals(event.eventType())) {
            return STEP_FINISHED_STEPS.contains(event.stepId())
                    && (event.context() == null || CONTEXT_COURSE.equals(event.context()));
        }
        if ("GAME_FINISHED".equals(event.eventType())) {
            return STEP_GAME.equals(event.stepId()) && CONTEXT_COURSE.equals(event.context());
        }
        return false;
    }

    private static String requestHash(DevicePrincipal device, PushEvent event) {
        String base = device.getDeviceId() + "|" + event.childId() + "|" + event.occurredAt()
                + "|" + event.stepId() + "|" + (event.targetId() == null ? "" : event.targetId());
        if ("STEP_FINISHED".equals(event.eventType()) && event.context() == null) {
            return Digests.sha256Hex(base);
        }
        String typed = base + "|" + event.eventType() + "|" + (event.context() == null ? "" : event.context());
        if (event.bookRead() != null) {
            return Digests.sha256Hex(typed + "|" + event.bookRead().hashFields());
        }
        if (event.payload() != null) {
            return Digests.sha256Hex(typed + "|" + event.payload().hashFields());
        }
        return Digests.sha256Hex(event.reason() == null ? typed : typed + "|" + event.reason().name());
    }

    private boolean isValidTarget(PushEvent event, LocalDate day) {
        String stepId = event.stepId();
        String targetId = event.targetId();
        if (STEP_SPEAK.equals(stepId) || "step-read".equals(stepId)) {
            return targetId != null && mapper.sentenceTarget(stepId, targetId);
        }
        if (STEP_GAME.equals(stepId)) {
            return targetId != null && (PRACTICE_FINISHED.equals(event.eventType())
                    ? mapper.gameTarget(targetId)
                    : mapper.assignedGameTarget(event.childId(), day, targetId));
        }
        return targetId == null || mapper.activityTarget(stepId, targetId);
    }

    private static EventAck confirmed(PushEvent event, String epoch, long cursor, String status, String receipt) {
        return new EventAck(event.eventId(), status, null, epoch, Long.toString(cursor), grantOutcomes(event), receipt);
    }

    private static List<GrantOutcome> grantOutcomes(PushEvent event) {
        if (STEP_SKIPPED.equals(event.eventType())) {
            return List.of();
        }
        LocalDate day = event.occurredAt().atZone(SHANGHAI).toLocalDate();
        String prefix = event.childId() + ":" + day + ":";
        if (STEP_SPEAK.equals(event.stepId())) {
            return List.of(new GrantOutcome(prefix + "SPEAK_STAR:" + event.targetId(), "CONFIRMED", 1));
        }
        if ("step-read".equals(event.stepId())) {
            return List.of(new GrantOutcome(prefix + "READ_STAR:" + event.targetId(), "CONFIRMED", 1));
        }
        if (STEP_GAME.equals(event.stepId()) && CONTEXT_COURSE.equals(event.context())) {
            return List.of(new GrantOutcome(prefix + "COURSE_GAME_STAR:" + event.targetId(), "CONFIRMED", 1));
        }
        return List.of();
    }

    static EventAck reject(String id, String reason) {
        return new EventAck(id, "REJECTED", reason, null, null, null, null);
    }
}
