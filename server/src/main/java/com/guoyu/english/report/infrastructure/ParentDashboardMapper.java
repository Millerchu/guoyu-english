package com.guoyu.english.report.infrastructure;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 家长今日概览只读查询，直接聚合服务端权威账本与投影表。
 */
@Mapper
public interface ParentDashboardMapper {

    @Select("SELECT stream_epoch::text FROM family_account WHERE id = #{familyId}")
    String findStreamEpoch(@Param("familyId") long familyId);

    @Select("""
            SELECT task_id, required_step_ids::text AS required_step_ids_json
            FROM daily_assignment
            WHERE child_id = #{childId}
              AND learning_day = #{learningDay}
            """)
    TodayAssignmentSummaryRow findTodayAssignment(
            @Param("childId") long childId,
            @Param("learningDay") LocalDate learningDay);

    @Select("""
            SELECT step_id
            FROM daily_step_progress
            WHERE child_id = #{childId}
              AND learning_day = #{learningDay}
            ORDER BY step_id
            """)
    List<String> listCompletedStepIds(
            @Param("childId") long childId,
            @Param("learningDay") LocalDate learningDay);

    @Select("""
            SELECT EXISTS (
                SELECT 1
                FROM daily_checkin
                WHERE child_id = #{childId}
                  AND learning_day = #{learningDay}
            )
            """)
    boolean hasDailyCheckin(
            @Param("childId") long childId,
            @Param("learningDay") LocalDate learningDay);

    @Select("""
            SELECT EXISTS (
                SELECT 1
                FROM badge_award
                WHERE child_id = #{childId}
                  AND learning_day = #{learningDay}
                  AND badge_code = 'CHECKIN_STICKER'
            )
            """)
    boolean hasCheckinSticker(
            @Param("childId") long childId,
            @Param("learningDay") LocalDate learningDay);

    @Select("SELECT COALESCE(SUM(delta), 0) FROM star_ledger WHERE child_id = #{childId}")
    int sumConfirmedStarsTotal(@Param("childId") long childId);

    @Select("""
            SELECT COALESCE(SUM(delta), 0)
            FROM star_ledger
            WHERE child_id = #{childId}
              AND learning_day = #{learningDay}
            """)
    int sumConfirmedStarsOnDay(
            @Param("childId") long childId,
            @Param("learningDay") LocalDate learningDay);

    @Select("""
            WITH latest_skips AS (
                SELECT DISTINCT ON (split_part(resource, ':', 3), value ->> 'targetId')
                    split_part(resource, ':', 3) AS learning_day_key,
                    value ->> 'targetId' AS target_id,
                    value ->> 'reason' AS reason
                FROM sync_change_log
                WHERE child_id = #{childId}
                  AND starts_with(resource, 'daily_speak_skip:' || CAST(#{childId} AS text) || ':')
                  AND split_part(resource, ':', 3) BETWEEN CAST(#{start} AS text) AND CAST(#{end} AS text)
                  AND value ->> 'targetId' IS NOT NULL
                ORDER BY split_part(resource, ':', 3), value ->> 'targetId', seq DESC
            )
            SELECT
                ls.target_id,
                ls.reason,
                EXISTS (
                    SELECT 1
                    FROM star_ledger sl
                    WHERE sl.child_id = #{childId}
                      AND sl.grant_key = CAST(#{childId} AS text) || ':' || ls.learning_day_key || ':SPEAK_STAR:' || ls.target_id
                ) AS supplemented
            FROM latest_skips ls
            ORDER BY ls.learning_day_key, ls.target_id
            """)
    List<TodaySpeakSkipRow> listSpeakSkips(@Param("childId") long childId,
                                         @Param("start") LocalDate start, @Param("end") LocalDate end);

    default List<TodaySpeakSkipRow> listTodaySpeakSkips(long childId, LocalDate learningDay) {
        return listSpeakSkips(childId, learningDay, learningDay);
    }

    @Select("SELECT COALESCE(MAX(seq), 0) FROM sync_change_log WHERE child_id = #{childId}")
    long findLastSyncCursor(@Param("childId") long childId);

    @Select("SELECT MAX(occurred_at) FROM learning_event WHERE child_id = #{childId} AND context = 'COURSE'")
    OffsetDateTime findLastEventOccurredAt(@Param("childId") long childId);
}
