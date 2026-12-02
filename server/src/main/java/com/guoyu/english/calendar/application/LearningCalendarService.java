package com.guoyu.english.calendar.application;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.BearerTokens;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.domain.ParentPrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.calendar.api.LearningCalendarDayResponse;
import com.guoyu.english.calendar.api.LearningCalendarResponse;
import com.guoyu.english.calendar.infrastructure.CalendarChildRow;
import com.guoyu.english.calendar.infrastructure.LearningCalendarMapper;
import com.guoyu.english.child.domain.ChildProfileRules;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;

/**
 * 最小学习日历服务：按儿童档案时区与月份返回 daily_checkin 派生的整月完成日。
 */
@Service
public class LearningCalendarService {

    private static final Pattern MONTH_PATTERN = Pattern.compile("^\\d{4}-\\d{2}$");

    private final DeviceAuthenticator deviceAuthenticator;

    private final ParentAuthenticator parentAuthenticator;

    private final LearningCalendarMapper calendarMapper;

    private final TimeSource timeSource;

    public LearningCalendarService(
            DeviceAuthenticator deviceAuthenticator,
            ParentAuthenticator parentAuthenticator,
            LearningCalendarMapper calendarMapper,
            TimeSource timeSource) {
        this.deviceAuthenticator = deviceAuthenticator;
        this.parentAuthenticator = parentAuthenticator;
        this.calendarMapper = calendarMapper;
        this.timeSource = timeSource;
    }

    @Transactional(readOnly = true)
    public LearningCalendarResponse getMonth(String authorization, long childId, String rawMonth) {
        if (childId < 1) {
            throw invalidArgument();
        }
        CalendarChildRow child = resolveAuthorizedChild(authorization, childId);
        ZoneId childZone = resolveChildZone(child.getTimezoneId());
        YearMonth yearMonth = parseMonth(rawMonth, childZone);
        LocalDate monthStart = yearMonth.atDay(1);
        LocalDate monthEnd = yearMonth.atEndOfMonth();

        List<LocalDate> rawCompletedDays = calendarMapper.listCompletedDays(childId, monthStart, monthEnd);
        Set<LocalDate> completedSet = new LinkedHashSet<>();
        for (LocalDate day : rawCompletedDays) {
            if (day != null && !day.isBefore(monthStart) && !day.isAfter(monthEnd)) {
                completedSet.add(day);
            }
        }
        List<LocalDate> completedDays = completedSet.stream().sorted().toList();

        List<LearningCalendarDayResponse> days = new ArrayList<>(yearMonth.lengthOfMonth());
        for (int dayOfMonth = 1; dayOfMonth <= yearMonth.lengthOfMonth(); dayOfMonth++) {
            LocalDate date = yearMonth.atDay(dayOfMonth);
            days.add(new LearningCalendarDayResponse(date, completedSet.contains(date)));
        }

        return new LearningCalendarResponse(
                childId,
                yearMonth.toString(),
                childZone.getId(),
                completedDays,
                completedDays.size(),
                days);
    }

    private CalendarChildRow resolveAuthorizedChild(String authorization, long childId) {
        String token = BearerTokens.token(authorization);
        if (token != null && token.startsWith(SecretGenerator.PARENT_PREFIX)) {
            ParentPrincipal parent = parentAuthenticator.require(authorization);
            CalendarChildRow child = calendarMapper.findChildInFamily(childId, parent.getFamilyId());
            if (child == null) {
                throw invalidArgument();
            }
            return child;
        }
        DevicePrincipal device = deviceAuthenticator.requireActive(authorization);
        CalendarChildRow child = calendarMapper.findAuthorizedChildForDevice(
                childId, device.getFamilyId(), device.getDeviceId());
        if (child == null) {
            throw invalidArgument();
        }
        return child;
    }

    private YearMonth parseMonth(String rawMonth, ZoneId childZone) {
        if (rawMonth == null || rawMonth.isBlank()) {
            return YearMonth.from(timeSource.now().atZone(childZone));
        }
        String trimmed = rawMonth.trim();
        if (!MONTH_PATTERN.matcher(trimmed).matches()) {
            throw invalidArgument();
        }
        try {
            return YearMonth.parse(trimmed);
        } catch (DateTimeException exception) {
            throw invalidArgument();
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
