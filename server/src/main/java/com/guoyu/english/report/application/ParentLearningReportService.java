package com.guoyu.english.report.application;

import java.time.DateTimeException;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.ParentPrincipal;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.calendar.api.LearningCalendarDayResponse;
import com.guoyu.english.calendar.infrastructure.CalendarChildRow;
import com.guoyu.english.calendar.infrastructure.LearningCalendarMapper;
import com.guoyu.english.child.domain.ChildProfileRules;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.report.api.ParentLearningReport;
import com.guoyu.english.report.api.ReportSpeakSkips;
import com.guoyu.english.report.infrastructure.ParentDashboardMapper;
import com.guoyu.english.report.infrastructure.ParentLearningReportMapper;
import com.guoyu.english.report.infrastructure.TodaySpeakSkipRow;
import com.guoyu.english.reward.infrastructure.RewardMapper;

@Service
public class ParentLearningReportService {

    private static final Pattern DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    private static final Pattern MONTH = Pattern.compile("[0-9]{4}-[0-9]{2}");

    private final ParentAuthenticator parents;
    private final TimeSource clock;
    private final LearningCalendarMapper calendar;
    private final ParentDashboardMapper dashboard;
    private final ParentLearningReportMapper reports;
    private final RewardMapper rewards;

    public ParentLearningReportService(ParentAuthenticator parents, TimeSource clock,
            LearningCalendarMapper calendar, ParentDashboardMapper dashboard, ParentLearningReportMapper reports,
            RewardMapper rewards) {
        this.parents = parents;
        this.clock = clock;
        this.calendar = calendar;
        this.dashboard = dashboard;
        this.reports = reports;
        this.rewards = rewards;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ParentLearningReport weekly(String authorization, long childId, String rawWeekStart) {
        ZoneId zone = authorizedZone(authorization, childId);
        LocalDate today = clock.now().atZone(zone).toLocalDate();
        LocalDate start = rawWeekStart == null
                ? today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) : parseWeekStart(rawWeekStart);
        return readReport(childId, zone, today, start, start.plusDays(6));
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ParentLearningReport monthly(String authorization, long childId, String rawMonth) {
        ZoneId zone = authorizedZone(authorization, childId);
        LocalDate today = clock.now().atZone(zone).toLocalDate();
        YearMonth month = rawMonth == null ? YearMonth.from(today) : parseMonth(rawMonth);
        return readReport(childId, zone, today, month.atDay(1), month.atEndOfMonth());
    }

    private ZoneId authorizedZone(String authorization, long childId) {
        ParentPrincipal parent = parents.require(authorization);
        CalendarChildRow child = childId > 0 ? calendar.findChildInFamily(childId, parent.getFamilyId()) : null;
        if (child == null) {
            throw invalidArgument();
        }
        return ChildProfileRules.resolveStoredZone(child.getTimezoneId());
    }

    private ParentLearningReport readReport(long childId, ZoneId zone, LocalDate today, LocalDate start, LocalDate end) {
        if (start.getYear() < 1 || end.getYear() > 9999) {
            throw invalidArgument();
        }
        Set<LocalDate> completed = Set.copyOf(calendar.listCompletedDays(childId, start, end));
        List<LearningCalendarDayResponse> days = start.datesUntil(end.plusDays(1))
                .map(day -> new LearningCalendarDayResponse(day, completed.contains(day)))
                .toList();
        LocalDate streakAsOf = end.isBefore(today) ? end : today;
        int consecutive = rewards.findStreakProgress(childId, streakAsOf).consecutiveDays();
        return new ParentLearningReport(childId, zone.getId(), start, end, days, completed.size(), completed.size(),
                null, reports.countFirstReadBooks(childId, start, end), reports.countFamiliarWords(childId),
                consecutive, streakAsOf, countSkips(dashboard.listSpeakSkips(childId, start, end)));
    }

    private static ReportSpeakSkips countSkips(List<TodaySpeakSkipRow> skips) {
        int pending = 0;
        int denied = 0;
        int unavailable = 0;
        for (TodaySpeakSkipRow skip : skips) {
            if (!skip.isSupplemented()) {
                pending++;
            }
            if ("MIC_PERMISSION_DENIED".equals(skip.getReason())) {
                denied++;
            } else if ("MIC_UNAVAILABLE".equals(skip.getReason())) {
                unavailable++;
            }
        }
        return new ReportSpeakSkips(skips.size(), pending, denied, unavailable);
    }

    private static LocalDate parseWeekStart(String raw) {
        if (!DATE.matcher(raw).matches()) {
            throw invalidArgument();
        }
        try {
            LocalDate start = LocalDate.parse(raw);
            if (start.getDayOfWeek() != DayOfWeek.MONDAY) {
                throw invalidArgument();
            }
            return start;
        } catch (DateTimeException exception) {
            throw invalidArgument();
        }
    }

    private static YearMonth parseMonth(String raw) {
        if (!MONTH.matcher(raw).matches()) {
            throw invalidArgument();
        }
        try {
            return YearMonth.parse(raw);
        } catch (DateTimeException exception) {
            throw invalidArgument();
        }
    }

    private static ApiException invalidArgument() {
        return new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
    }
}
