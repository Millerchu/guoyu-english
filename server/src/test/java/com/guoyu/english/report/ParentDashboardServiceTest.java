package com.guoyu.english.report;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.TimeZone;
import java.util.UUID;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.Test;

import com.guoyu.english.auth.application.DeviceAdministrationService;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.auth.infrastructure.persistence.ClientDeviceMapper;
import com.guoyu.english.auth.infrastructure.persistence.ClientDeviceRow;
import com.guoyu.english.auth.infrastructure.persistence.DeviceChildBindingMapper;
import com.guoyu.english.auth.infrastructure.persistence.ParentSessionMapper;
import com.guoyu.english.auth.infrastructure.persistence.ParentSessionRow;
import com.guoyu.english.child.infrastructure.persistence.ChildProfileMapper;
import com.guoyu.english.child.infrastructure.persistence.ChildProfileRow;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.persistence.Timestamps;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.report.api.ParentDashboardChildResponse;
import com.guoyu.english.report.api.ParentDashboardResponse;
import com.guoyu.english.report.application.ParentDashboardService;
import com.guoyu.english.report.infrastructure.ParentDashboardMapper;
import com.guoyu.english.report.infrastructure.TodayAssignmentSummaryRow;
import com.guoyu.english.report.infrastructure.TodaySpeakSkipRow;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** S16 家长今日概览服务单元测试：验证会话鉴权、跨家庭隔离、S13 跳过聚合与设备摘要。 */
class ParentDashboardServiceTest {

    private static final ObjectMapper JSON = new ObjectMapper().registerModule(new JavaTimeModule());

    @Test
    void aggregatesTodayStatusConfirmedStarsSpeakSkipsAndDevicesUsingChildTimezone() {
        UUID currentDeviceId = UUID.randomUUID();
        String parentToken = SecretGenerator.PARENT_PREFIX + "valid-parent-token";
        Instant now = Instant.parse("2026-10-31T16:30:00Z"); // 上海时间为 2026-11-01 00:30

        ParentSessionRow sessionRow = parentSession(100L, currentDeviceId, parentToken, now.plusSeconds(900), null);
        ChildProfileRow child = childRow(11L, 100L, "果果", "Asia/Shanghai");

        ClientDeviceRow deviceRow = new ClientDeviceRow();
        deviceRow.setDeviceId(currentDeviceId);
        deviceRow.setFamilyId(100L);
        deviceRow.setPlatform("H5");
        deviceRow.setDisplayName("客厅平板");
        deviceRow.setRevoked(false);

        TodayAssignmentSummaryRow assignment = new TodayAssignmentSummaryRow();
        assignment.setTaskId("task-11-20261101");
        assignment.setRequiredStepIdsJson("[\"step-listen\",\"step-speak\",\"step-recognize\",\"step-read\",\"step-game\"]");

        TodaySpeakSkipRow pendingSkip = new TodaySpeakSkipRow();
        pendingSkip.setTargetId("sent-i-see-a-cat");
        pendingSkip.setReason("MIC_PERMISSION_DENIED");
        pendingSkip.setSupplemented(false);

        TodaySpeakSkipRow supplementedSkip = new TodaySpeakSkipRow();
        supplementedSkip.setTargetId("sent-i-see-a-dog");
        supplementedSkip.setReason("MIC_UNAVAILABLE");
        supplementedSkip.setSupplemented(true);

        ParentDashboardMapper dashboardMapper = (ParentDashboardMapper) Proxy.newProxyInstance(
                ParentDashboardMapper.class.getClassLoader(),
                new Class<?>[] {ParentDashboardMapper.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "findStreamEpoch":
                            return "epoch-100";
                        case "findTodayAssignment":
                            assertThat(args[1]).isEqualTo(LocalDate.of(2026, 11, 1));
                            return assignment;
                        case "listCompletedStepIds":
                            return List.of("step-listen", "step-speak");
                        case "hasDailyCheckin":
                            return false;
                        case "hasCheckinSticker":
                            return false;
                        case "sumConfirmedStarsTotal":
                            return 9;
                        case "sumConfirmedStarsOnDay":
                            return 4;
                        case "listTodaySpeakSkips":
                            return List.of(pendingSkip, supplementedSkip);
                        case "findLastSyncCursor":
                            return 42L;
                        case "findLastEventOccurredAt":
                            return OffsetDateTime.ofInstant(now.minusSeconds(60), ZoneOffset.UTC);
                        default:
                            throw new UnsupportedOperationException(method.getName());
                    }
                });

        TimeSource clock = () -> now;
        ParentDashboardService service = new ParentDashboardService(
                new ParentAuthenticator(sessionMapper(sessionRow), clock),
                childMapper(List.of(child)),
                new DeviceAdministrationService(
                        deviceMapper(List.of(deviceRow)),
                        bindingMapper(List.of(11L)),
                        sessionMapper(sessionRow),
                        clock, new com.guoyu.english.recovery.RecoveryControl("")),
                dashboardMapper,
                clock,
                JSON);

        TimeZone original = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
            ParentDashboardResponse response = service.getDashboard("Bearer " + parentToken, null);
            assertThat(response.getFamilyId()).isEqualTo(100L);
            assertThat(response.getSelectedChildId()).isEqualTo(11L);
            assertThat(response.getCurrentDeviceId()).isEqualTo(currentDeviceId.toString());
            assertThat(response.getStreamEpoch()).isEqualTo("epoch-100");
            assertThat(response.getDevices()).hasSize(1);
            assertThat(response.getDevices().get(0).getDeviceName()).isEqualTo("客厅平板");

            assertThat(response.getChildren()).hasSize(1);
            ParentDashboardChildResponse summary = response.getChildren().get(0);
            assertThat(summary.getLearningDay()).isEqualTo(LocalDate.of(2026, 11, 1));
            assertThat(summary.isTodayTaskIssued()).isTrue();
            assertThat(summary.getRequiredStepIds()).hasSize(5);
            assertThat(summary.getCompletedStepIds()).containsExactly("step-listen", "step-speak");
            assertThat(summary.getConfirmedStarsTotal()).isEqualTo(9);
            assertThat(summary.getTodayConfirmedStars()).isEqualTo(4);
            assertThat(summary.getTodaySkippedSpeakCount()).isEqualTo(2);
            assertThat(summary.getTodayPendingSpeakSupplementCount()).isEqualTo(1);
            assertThat(summary.getLastSyncCursor()).isEqualTo(42L);
            assertThat(summary.getLastEventOccurredAt()).isEqualTo("2026-10-31T16:29:00Z");
        } finally {
            TimeZone.setDefault(original);
        }
    }

    @Test
    void rejectsMissingOrRevokedParentSessionAndCrossFamilyChildId() {
        String validToken = SecretGenerator.PARENT_PREFIX + "ok-token";
        String revokedToken = SecretGenerator.PARENT_PREFIX + "revoked-token";
        Instant now = Instant.parse("2026-11-10T02:00:00Z");

        ParentSessionRow validRow = parentSession(10L, UUID.randomUUID(), validToken, now.plusSeconds(600), null);
        ParentSessionRow revokedRow = parentSession(10L, UUID.randomUUID(), revokedToken, now.plusSeconds(600), now);

        ParentSessionMapper sessions = (ParentSessionMapper) Proxy.newProxyInstance(
                ParentSessionMapper.class.getClassLoader(),
                new Class<?>[] {ParentSessionMapper.class},
                (proxy, method, args) -> {
                    if ("findByTokenHash".equals(method.getName())) {
                        String hash = (String) args[0];
                        if (validRow.getTokenHash().equals(hash)) {
                            return validRow;
                        }
                        if (revokedRow.getTokenHash().equals(hash)) {
                            return revokedRow;
                        }
                        return null;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });

        TimeSource clock = () -> now;
        ParentDashboardService service = new ParentDashboardService(
                new ParentAuthenticator(sessions, clock),
                childMapper(List.of(childRow(1L, 10L, "果果", "Asia/Shanghai"))),
                new DeviceAdministrationService(deviceMapper(List.of()), bindingMapper(List.of()), sessions, clock,
                        new com.guoyu.english.recovery.RecoveryControl("")),
                (ParentDashboardMapper) Proxy.newProxyInstance(
                        ParentDashboardMapper.class.getClassLoader(),
                        new Class<?>[] {ParentDashboardMapper.class},
                        (proxy, method, args) -> null),
                clock,
                JSON);

        assertThatThrownBy(() -> service.getDashboard(null, null))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.INVALID_ARGUMENT);

        assertThatThrownBy(() -> service.getDashboard("Bearer " + revokedToken, null))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.DEVICE_REVOKED);

        assertThatThrownBy(() -> service.getDashboard("Bearer " + validToken, 999L))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.INVALID_ARGUMENT);
    }

    private static ParentSessionRow parentSession(
            long familyId, UUID deviceId, String token, Instant expiresAt, Instant revokedAt) {
        ParentSessionRow row = new ParentSessionRow();
        row.setId(1L);
        row.setFamilyId(familyId);
        row.setDeviceId(deviceId);
        row.setTokenHash(Digests.sha256Hex(token));
        row.setExpiresAt(Timestamps.offset(expiresAt));
        row.setRevokedAt(revokedAt == null ? null : Timestamps.offset(revokedAt));
        return row;
    }

    private static ChildProfileRow childRow(long id, long familyId, String nickname, String timezoneId) {
        ChildProfileRow row = new ChildProfileRow();
        row.setId(id);
        row.setFamilyId(familyId);
        row.setNickname(nickname);
        row.setAgeBand("AGE_5");
        row.setTimezoneId(timezoneId);
        return row;
    }

    private static ParentSessionMapper sessionMapper(ParentSessionRow expected) {
        return (ParentSessionMapper) Proxy.newProxyInstance(
                ParentSessionMapper.class.getClassLoader(),
                new Class<?>[] {ParentSessionMapper.class},
                (proxy, method, args) -> {
                    if ("findByTokenHash".equals(method.getName())) {
                        return expected != null && expected.getTokenHash().equals(args[0]) ? expected : null;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }

    private static ChildProfileMapper childMapper(List<ChildProfileRow> rows) {
        return (ChildProfileMapper) Proxy.newProxyInstance(
                ChildProfileMapper.class.getClassLoader(),
                new Class<?>[] {ChildProfileMapper.class},
                (proxy, method, args) -> {
                    if ("listByFamily".equals(method.getName())) {
                        return rows;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }

    private static ClientDeviceMapper deviceMapper(List<ClientDeviceRow> rows) {
        return (ClientDeviceMapper) Proxy.newProxyInstance(
                ClientDeviceMapper.class.getClassLoader(),
                new Class<?>[] {ClientDeviceMapper.class},
                (proxy, method, args) -> {
                    if ("listByFamily".equals(method.getName())) {
                        return rows;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }

    private static DeviceChildBindingMapper bindingMapper(List<Long> childIds) {
        return (DeviceChildBindingMapper) Proxy.newProxyInstance(
                DeviceChildBindingMapper.class.getClassLoader(),
                new Class<?>[] {DeviceChildBindingMapper.class},
                (proxy, method, args) -> {
                    if ("listChildIds".equals(method.getName())) {
                        return childIds;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }
}
