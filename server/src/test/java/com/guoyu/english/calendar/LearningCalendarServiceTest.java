package com.guoyu.english.calendar;

import java.lang.reflect.Proxy;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.TimeZone;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.auth.infrastructure.persistence.ClientDeviceMapper;
import com.guoyu.english.auth.infrastructure.persistence.ClientDeviceRow;
import com.guoyu.english.auth.infrastructure.persistence.ParentSessionMapper;
import com.guoyu.english.auth.infrastructure.persistence.ParentSessionRow;
import com.guoyu.english.calendar.api.LearningCalendarResponse;
import com.guoyu.english.calendar.application.LearningCalendarService;
import com.guoyu.english.calendar.infrastructure.CalendarChildRow;
import com.guoyu.english.calendar.infrastructure.LearningCalendarMapper;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.persistence.Timestamps;
import com.guoyu.english.common.security.Digests;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** S17 最小学习日历服务单元测试：校验月度聚合、去重、儿童时区边界与权限隔离。 */
class LearningCalendarServiceTest {

    @Test
    void returnsFullMonthFromDailyCheckinUsingChildTimezone() {
        UUID deviceId = UUID.randomUUID();
        String deviceToken = SecretGenerator.DEVICE_PREFIX + "calendar-device-token";
        Instant utcEdge = Instant.parse("2026-10-31T16:30:00Z"); // Asia/Shanghai 为 2026-11-01 00:30
        ClientDeviceRow deviceRow = activeDevice(deviceId, 10L, deviceToken, false);

        CalendarChildRow childRow = new CalendarChildRow();
        childRow.setId(7L);
        childRow.setTimezoneId("Asia/Shanghai");

        LearningCalendarMapper mapper = calendarMapper(
                childRow,
                null,
                List.of(LocalDate.of(2026, 11, 12), LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 12)));

        LearningCalendarService service = new LearningCalendarService(
                new DeviceAuthenticator(deviceMapper(deviceRow)),
                new ParentAuthenticator(sessionMapper(null), () -> utcEdge),
                mapper,
                () -> utcEdge);

        TimeZone original = TimeZone.getDefault();
        try {
            // 即使服务器默认时区为 UTC，缺省月份仍应按儿童档案时区落到 2026-11。
            TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
            LearningCalendarResponse response = service.getMonth("Bearer " + deviceToken, 7L, null);
            assertThat(response.getChildId()).isEqualTo(7L);
            assertThat(response.getMonth()).isEqualTo("2026-11");
            assertThat(response.getTimezoneId()).isEqualTo("Asia/Shanghai");
            assertThat(response.getCompletedDays())
                    .containsExactly(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 12));
            assertThat(response.getCompletedDayCount()).isEqualTo(2);
            assertThat(response.getDays()).hasSize(30);
            assertThat(response.getDays().get(0).getLearningDay()).isEqualTo(LocalDate.of(2026, 11, 1));
            assertThat(response.getDays().get(0).isCompleted()).isTrue();
            assertThat(response.getDays().get(1).isCompleted()).isFalse();
            assertThat(response.getDays().get(11).isCompleted()).isTrue();
        } finally {
            TimeZone.setDefault(original);
        }
    }

    @Test
    void rejectsInvalidMonthRevokedDeviceAndUnboundChild() {
        UUID deviceId = UUID.randomUUID();
        String activeToken = SecretGenerator.DEVICE_PREFIX + "active-token";
        String revokedToken = SecretGenerator.DEVICE_PREFIX + "revoked-token";
        Instant now = Instant.parse("2026-11-10T02:00:00Z");

        CalendarChildRow childRow = new CalendarChildRow();
        childRow.setId(5L);
        childRow.setTimezoneId("Asia/Shanghai");

        ClientDeviceRow activeRow = activeDevice(deviceId, 1L, activeToken, false);
        ClientDeviceRow revokedRow = activeDevice(UUID.randomUUID(), 1L, revokedToken, true);
        ClientDeviceMapper devices = (ClientDeviceMapper) Proxy.newProxyInstance(
                ClientDeviceMapper.class.getClassLoader(),
                new Class<?>[] {ClientDeviceMapper.class},
                (proxy, method, args) -> {
                    if ("findByTokenHash".equals(method.getName())) {
                        String hash = (String) args[0];
                        if (activeRow.getTokenHash().equals(hash)) {
                            return activeRow;
                        }
                        if (revokedRow.getTokenHash().equals(hash)) {
                            return revokedRow;
                        }
                        return null;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });

        LearningCalendarService service = new LearningCalendarService(
                new DeviceAuthenticator(devices),
                new ParentAuthenticator(sessionMapper(null), () -> now),
                calendarMapper(childRow, null, List.of()),
                () -> now);

        assertThatThrownBy(() -> service.getMonth("Bearer " + activeToken, 5L, "2026-13"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.INVALID_ARGUMENT);

        assertThatThrownBy(() -> service.getMonth("Bearer " + activeToken, 5L, "2026-1"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.INVALID_ARGUMENT);

        assertThatThrownBy(() -> service.getMonth("Bearer " + activeToken, 999L, "2026-11"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.INVALID_ARGUMENT);

        assertThatThrownBy(() -> service.getMonth("Bearer " + revokedToken, 5L, "2026-11"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.DEVICE_REVOKED);
    }

    @Test
    void allowsParentSessionWithinSameFamilyAndBlocksCrossFamilyChild() {
        String parentToken = SecretGenerator.PARENT_PREFIX + "parent-session-token";
        Instant now = Instant.parse("2026-11-15T05:00:00Z");

        ParentSessionRow sessionRow = new ParentSessionRow();
        sessionRow.setId(1L);
        sessionRow.setFamilyId(20L);
        sessionRow.setDeviceId(UUID.randomUUID());
        sessionRow.setTokenHash(Digests.sha256Hex(parentToken));
        sessionRow.setExpiresAt(Timestamps.offset(now.plusSeconds(600)));

        CalendarChildRow childRow = new CalendarChildRow();
        childRow.setId(3L);
        childRow.setTimezoneId("Asia/Shanghai");

        TimeSource clock = () -> now;
        LearningCalendarService service = new LearningCalendarService(
                new DeviceAuthenticator(deviceMapper(null)),
                new ParentAuthenticator(sessionMapper(sessionRow), clock),
                calendarMapper(null, childRow, List.of(LocalDate.of(2026, 2, 28))),
                clock);

        LearningCalendarResponse response = service.getMonth("Bearer " + parentToken, 3L, "2026-02");
        assertThat(response.getDays()).hasSize(28);
        assertThat(response.getCompletedDayCount()).isEqualTo(1);

        assertThatThrownBy(() -> service.getMonth("Bearer " + parentToken, 4L, "2026-02"))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getCode())
                .isEqualTo(ApiCode.INVALID_ARGUMENT);
    }

    private static ClientDeviceRow activeDevice(UUID deviceId, long familyId, String token, boolean revoked) {
        ClientDeviceRow row = new ClientDeviceRow();
        row.setDeviceId(deviceId);
        row.setFamilyId(familyId);
        row.setPlatform("H5");
        row.setTokenHash(Digests.sha256Hex(token));
        row.setRevoked(revoked);
        return row;
    }

    private static ClientDeviceMapper deviceMapper(ClientDeviceRow expected) {
        return (ClientDeviceMapper) Proxy.newProxyInstance(
                ClientDeviceMapper.class.getClassLoader(),
                new Class<?>[] {ClientDeviceMapper.class},
                (proxy, method, args) -> {
                    if ("findByTokenHash".equals(method.getName())) {
                        return expected != null && expected.getTokenHash().equals(args[0]) ? expected : null;
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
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

    private static LearningCalendarMapper calendarMapper(
            CalendarChildRow deviceChild,
            CalendarChildRow familyChild,
            List<LocalDate> completedDays) {
        return (LearningCalendarMapper) Proxy.newProxyInstance(
                LearningCalendarMapper.class.getClassLoader(),
                new Class<?>[] {LearningCalendarMapper.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "findAuthorizedChildForDevice":
                            return deviceChild != null && deviceChild.getId().equals(args[0]) ? deviceChild : null;
                        case "findChildInFamily":
                            return familyChild != null && familyChild.getId().equals(args[0]) ? familyChild : null;
                        case "listCompletedDays":
                            return completedDays;
                        default:
                            throw new UnsupportedOperationException(method.getName());
                    }
                });
    }
}
