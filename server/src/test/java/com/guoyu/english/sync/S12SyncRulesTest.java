package com.guoyu.english.sync;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.Test;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.auth.infrastructure.persistence.ClientDeviceMapper;
import com.guoyu.english.auth.infrastructure.persistence.ClientDeviceRow;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.course.application.LessonQueryService;
import com.guoyu.english.course.infrastructure.LessonHeaderRow;
import com.guoyu.english.course.infrastructure.LessonLexemeRow;
import com.guoyu.english.course.infrastructure.LessonQueryMapper;
import com.guoyu.english.course.infrastructure.LessonStepRow;
import com.guoyu.english.learning.api.TodayTaskResponse;
import com.guoyu.english.learning.application.DailyAssignmentService;
import com.guoyu.english.learning.domain.DailyAssignmentSnapshot;
import com.guoyu.english.learning.infrastructure.AssignmentIssuanceState;
import com.guoyu.english.learning.infrastructure.DailyAssignmentMapper;
import com.guoyu.english.learning.infrastructure.DailyAssignmentRow;
import com.guoyu.english.reward.DailyRewards;
import com.guoyu.english.reward.application.StreakRewards;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

/** 验证 S12 读一句与课程小游戏的事件白名单、哈希防重、奖励键和任务快照兼容规则。 */
class S12SyncRulesTest {

    private static final ObjectMapper JSON = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);

    @Test
    void readAndCourseGameEventsValidateShapeTargetHashAndGrantKeys() {
        UUID deviceId = UUID.randomUUID();
        long childId = 11L;
        String epoch = "epoch-1";
        Instant now = Instant.parse("2026-12-01T02:00:00Z");

        String legacyEventId = UUID.randomUUID().toString();
        String legacyHash = Digests.sha256Hex(
                deviceId + "|" + childId + "|" + now + "|step-speak|sent-i-see-a-cat");

        Map<UUID, String> storedHashes = new HashMap<>();
        storedHashes.put(UUID.fromString(legacyEventId), legacyHash);
        List<String> recordedStars = new ArrayList<>();
        List<String> recordedProgress = new ArrayList<>();
        AtomicLong seqCounter = new AtomicLong(5L);

        SyncMapper mapper = (SyncMapper) Proxy.newProxyInstance(
                SyncMapper.class.getClassLoader(),
                new Class<?>[] {SyncMapper.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "lockStream":
                            return epoch;
                        case "boundDevice":
                            return deviceId.toString();
                        case "hash":
                            return storedHashes.get(args[0]);
                        case "settledCursor":
                            return 5L;
                        case "sentenceTarget":
                            return "step-read".equals(args[0]) && "sent-i-see-a-cat".equals(args[1]);
                        case "assignedGameTarget":
                            return Long.valueOf(childId).equals(args[0]) && LocalDate.of(2026, 12, 1).equals(args[1])
                                    && "animals-001".equals(args[2]);
                        case "insertEvent": {
                            UUID id = (UUID) args[0];
                            if (storedHashes.containsKey(id)) {
                                return 0;
                            }
                            storedHashes.put(id, (String) args[7]);
                            return 1;
                        }
                        case "star":
                            recordedStars.add((String) args[1]);
                            return 1;
                        case "allSentencesDone":
                            return false;
                        case "progress":
                            recordedProgress.add((String) args[2]);
                            return 1;
                        case "checkin":
                            return 0;
                        case "change":
                        case "rewardSummary":
                        case "settle":
                        case "stampReceipt":
                        case "acceptedAt":
                        case "sticker":
                            return null;
                        case "lastSeq":
                            return seqCounter.incrementAndGet();
                        default:
                            throw new UnsupportedOperationException("Unexpected SyncMapper call: " + method.getName());
                    }
                });

        DailyRewards rewards = new DailyRewards(mapper, JSON, mock(StreakRewards.class));
        TimeSource clock = () -> now;
        SyncService service = new SyncService(mapper, rewards, clock, JSON, null,
                new com.guoyu.english.recovery.RecoveryProofs(new com.guoyu.english.recovery.RecoveryControl("")));
        DevicePrincipal device = new DevicePrincipal(1L, deviceId);

        // 非法事件形状直接拒绝
        EventAck missingContextGame = service.accept(device, epoch, new PushEvent(
                UUID.randomUUID().toString(), childId, now, "GAME_FINISHED", "step-game", "animals-001", null));
        assertThat(missingContextGame.status()).isEqualTo("REJECTED");
        assertThat(missingContextGame.code()).isEqualTo("INVALID_ARGUMENT");

        EventAck freeGame = service.accept(device, epoch, new PushEvent(
                UUID.randomUUID().toString(), childId, now, "GAME_FINISHED", "step-game", "animals-001", "FREE"));
        assertThat(freeGame.status()).isEqualTo("REJECTED");
        assertThat(freeGame.code()).isEqualTo("INVALID_ARGUMENT");

        EventAck wrongTypeGame = service.accept(device, epoch, new PushEvent(
                UUID.randomUUID().toString(), childId, now, "STEP_FINISHED", "step-game", "animals-001", "COURSE"));
        assertThat(wrongTypeGame.status()).isEqualTo("REJECTED");

        EventAck readMissingTarget = service.accept(device, epoch, new PushEvent(
                UUID.randomUUID().toString(), childId, now, "STEP_FINISHED", "step-read", null, null));
        assertThat(readMissingTarget.status()).isEqualTo("REJECTED");

        // 合法 step-read 与 GAME_FINISHED 返回对应奖励键
        String readEventId = UUID.randomUUID().toString();
        EventAck readAck = service.accept(device, epoch, new PushEvent(
                readEventId, childId, now, "STEP_FINISHED", "step-read", "sent-i-see-a-cat", null));
        assertThat(readAck.status()).isEqualTo("ACCEPTED");
        assertThat(readAck.grantOutcomes()).containsExactly(
                new GrantOutcome("11:2026-12-01:READ_STAR:sent-i-see-a-cat", "CONFIRMED", 1));

        String gameEventId = UUID.randomUUID().toString();
        EventAck gameAck = service.accept(device, epoch, new PushEvent(
                gameEventId, childId, now, "GAME_FINISHED", "step-game", "animals-001", "COURSE"));
        assertThat(gameAck.status()).isEqualTo("ACCEPTED");
        assertThat(gameAck.grantOutcomes()).containsExactly(
                new GrantOutcome("11:2026-12-01:COURSE_GAME_STAR:animals-001", "CONFIRMED", 1));
        assertThat(recordedStars).containsExactly(
                "11:2026-12-01:READ_STAR:sent-i-see-a-cat",
                "11:2026-12-01:COURSE_GAME_STAR:animals-001");
        assertThat(recordedProgress).containsExactly("step-game");

        // 旧版 STEP_FINISHED(context=null) 与扩展字段哈希防篡改校验
        EventAck legacyDup = service.accept(device, epoch, new PushEvent(
                legacyEventId, childId, now, "STEP_FINISHED", "step-speak", "sent-i-see-a-cat", null));
        assertThat(legacyDup.status()).isEqualTo("DUPLICATE");

        EventAck contextMutated = service.accept(device, epoch, new PushEvent(
                legacyEventId, childId, now, "STEP_FINISHED", "step-speak", "sent-i-see-a-cat", "COURSE"));
        assertThat(contextMutated.status()).isEqualTo("REJECTED");
        assertThat(contextMutated.code()).isEqualTo("EVENT_ID_REUSED");
    }

    @Test
    void todayTaskIssuesFiveStepsForNewDayAndPreservesLegacyThreeSteps() throws Exception {
        UUID deviceId = UUID.randomUUID();
        String rawToken = SecretGenerator.DEVICE_PREFIX + "test-token";
        String tokenHash = Digests.sha256Hex(rawToken);
        ClientDeviceMapper deviceMapper = (ClientDeviceMapper) Proxy.newProxyInstance(
                ClientDeviceMapper.class.getClassLoader(),
                new Class<?>[] {ClientDeviceMapper.class},
                (proxy, method, args) -> {
                    if ("findByTokenHash".equals(method.getName()) && tokenHash.equals(args[0])) {
                        ClientDeviceRow row = new ClientDeviceRow();
                        row.setDeviceId(deviceId);
                        row.setFamilyId(1L);
                        row.setRevoked(false);
                        return row;
                    }
                    return null;
                });
        DeviceAuthenticator authenticator = new DeviceAuthenticator(deviceMapper);

        LessonQueryMapper lessonQueryMapper = (LessonQueryMapper) Proxy.newProxyInstance(
                LessonQueryMapper.class.getClassLoader(),
                new Class<?>[] {LessonQueryMapper.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "findLesson": {
                            LessonHeaderRow header = new LessonHeaderRow();
                            header.setLessonId("animals-001");
                            header.setVersion(1);
                            header.setThemeId("theme-animals");
                            header.setThemeNameZh("动物");
                            header.setThemeNameEn("Animals");
                            return header;
                        }
                        case "findLexemes":
                            return List.of(
                                    lexemeRow("lexeme-cat", "cat", "猫"),
                                    lexemeRow("lexeme-dog", "dog", "狗"),
                                    lexemeRow("lexeme-rabbit", "rabbit", "兔子"),
                                    lexemeRow("lexeme-bird", "bird", "鸟"),
                                    lexemeRow("lexeme-fish", "fish", "鱼"));
                        case "findSentences":
                        case "findStepSentences":
                        case "findQuestionOptions":
                            return List.of();
                        case "findSteps":
                            return List.of(
                                    stepRow("step-listen", "LISTEN", 1, true),
                                    stepRow("step-speak", "SPEAK", 2, true),
                                    stepRow("step-recognize", "RECOGNIZE", 3, true),
                                    stepRow("step-read", "READ", 4, false));
                        default:
                            throw new UnsupportedOperationException("Unexpected LessonQueryMapper call: " + method.getName());
                    }
                });
        LessonQueryService lessonQueryService = new LessonQueryService(lessonQueryMapper);

        Instant now = Instant.parse("2026-12-01T02:00:00Z");
        ZoneId shanghai = ZoneId.of("Asia/Shanghai");
        LocalDate day = now.atZone(shanghai).toLocalDate();
        Map<Long, Map<LocalDate, DailyAssignmentRow>> rowsByChild = Map.of(5L, new HashMap<>(), 6L, new HashMap<>());
        DailyAssignmentSnapshot legacySnapshot = new DailyAssignmentSnapshot(
                day,
                "Asia/Shanghai",
                1,
                1,
                1,
                List.of("step-listen", "step-speak", "step-recognize"),
                lessonQueryService.getLesson("animals-001", 1));
        rowsByChild.get(6L).put(day, new DailyAssignmentRow(
                "task-6-20261201", day, day.atStartOfDay(shanghai).toOffsetDateTime(),
                day.plusDays(1).atStartOfDay(shanghai).toOffsetDateTime(), now.atOffset(ZoneOffset.UTC),
                JSON.writeValueAsString(legacySnapshot),
                "a".repeat(64)));

        AtomicReference<String> insertedSnapshot = new AtomicReference<>();
        DailyAssignmentMapper assignmentMapper = (DailyAssignmentMapper) Proxy.newProxyInstance(
                DailyAssignmentMapper.class.getClassLoader(),
                new Class<?>[] {DailyAssignmentMapper.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "lockAuthorizedChild":
                            return new AssignmentIssuanceState(1, null);
                        case "listLearningDays":
                            return List.copyOf(rowsByChild.get(args[0]).keySet());
                        case "list":
                            return List.of(rowsByChild.get(args[0]).get(args[1]));
                        case "insert": {
                            long child = (Long) args[1];
                            LocalDate learningDay = (LocalDate) args[2];
                            String snapshotJson = (String) args[6];
                            insertedSnapshot.set(snapshotJson);
                            rowsByChild.get(child).putIfAbsent(learningDay, new DailyAssignmentRow(
                                    (String) args[0], learningDay, (OffsetDateTime) args[3],
                                    (OffsetDateTime) args[4], (OffsetDateTime) args[5], snapshotJson, "0".repeat(64)));
                            return 1;
                        }
                        case "advanceIssuedThrough":
                            return 1;
                        default:
                            throw new UnsupportedOperationException("Unexpected DailyAssignmentMapper call: " + method.getName());
                    }
                });

        DailyAssignmentService taskService = new DailyAssignmentService(
                authenticator, assignmentMapper, lessonQueryService, () -> now, JSON);

        TodayTaskResponse response = taskService.getToday("Bearer " + rawToken, 5L);
        assertThat(insertedSnapshot.get()).isNotBlank();
        assertThat(response.requiredStepIds())
                .containsExactly("step-listen", "step-speak", "step-recognize", "step-read", "step-game");
        assertThat(response.stepProgress()).containsOnlyKeys(
                "step-listen", "step-speak", "step-recognize", "step-read", "step-game");
        assertThat(response.snapshot().completionRuleVersion()).isEqualTo(3);
        assertThat(response.snapshot().rewardRuleVersion()).isEqualTo(2);
        assertThat(response.snapshot().lesson().getSteps()).hasSize(5);
        assertThat(response.snapshot().lesson().getSteps().get(3).isRequired()).isTrue();
        assertThat(response.snapshot().lesson().getSteps().get(4).getStepId()).isEqualTo("step-game");
        assertThat(response.snapshot().lesson().getSteps().get(4).getStepType()).isEqualTo("GAME");
        assertThat(response.snapshot().lesson().getSteps().get(4).getLexemeIds())
                .containsExactly("lexeme-cat", "lexeme-dog", "lexeme-rabbit", "lexeme-bird", "lexeme-fish");

        // 已有旧 3 步快照保持原样透传
        TodayTaskResponse legacyResponse = taskService.getToday("Bearer " + rawToken, 6L);
        assertThat(legacyResponse.snapshotHash()).isEqualTo("a".repeat(64));
        assertThat(legacyResponse.requiredStepIds())
                .containsExactly("step-listen", "step-speak", "step-recognize");
        assertThat(legacyResponse.stepProgress()).containsOnlyKeys("step-listen", "step-speak", "step-recognize");
        assertThat(legacyResponse.snapshot().lesson().getSteps()).hasSize(4);
    }

    private static LessonLexemeRow lexemeRow(String id, String english, String chinese) {
        String slug = id.substring("lexeme-".length());
        String zeroHash = "0".repeat(64);
        LessonLexemeRow row = new LessonLexemeRow();
        row.setLexemeId(id);
        row.setEnglish(english);
        row.setChinese(chinese);
        row.setImageStorageKey("image/animals/" + slug + ".svg");
        row.setImageSource("HOMEMADE");
        row.setImageMime("image/svg+xml");
        row.setImageSizeBytes(1000L);
        row.setImageSha256(zeroHash);
        row.setAudioStorageKey("audio/animals/" + slug + "-v1.mp3");
        row.setAudioSource("OFFLINE_TTS");
        row.setAudioMime("audio/mpeg");
        row.setAudioSizeBytes(20000L);
        row.setAudioSha256(zeroHash);
        return row;
    }

    private static LessonStepRow stepRow(String id, String type, int sortOrder, boolean required) {
        LessonStepRow row = new LessonStepRow();
        row.setStepId(id);
        row.setStepType(type);
        row.setSortOrder(sortOrder);
        row.setRequiredForFirstTask(required);
        return row;
    }
}
