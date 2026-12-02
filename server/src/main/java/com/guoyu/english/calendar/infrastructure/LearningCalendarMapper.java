package com.guoyu.english.calendar.infrastructure;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/**
 * 学习日历只读查询。完成日完全从 daily_checkin 读取，不提供独立签到写入。
 */
@Mapper
public interface LearningCalendarMapper {

    @Select("""
            SELECT c.id, c.timezone_id
            FROM child_profile c
            JOIN device_child_binding b ON b.child_id = c.id
            JOIN client_device d ON d.device_id = b.device_id
            WHERE c.id = #{childId}
              AND c.family_id = #{familyId}
              AND d.device_id = #{deviceId}
              AND d.family_id = #{familyId}
              AND NOT d.revoked
            """)
    CalendarChildRow findAuthorizedChildForDevice(
            @Param("childId") long childId,
            @Param("familyId") long familyId,
            @Param("deviceId") UUID deviceId);

    @Select("""
            SELECT id, timezone_id
            FROM child_profile
            WHERE id = #{childId}
              AND family_id = #{familyId}
            """)
    CalendarChildRow findChildInFamily(@Param("childId") long childId, @Param("familyId") long familyId);

    @Select("""
            SELECT DISTINCT learning_day
            FROM daily_checkin
            WHERE child_id = #{childId}
              AND learning_day >= #{monthStart}
              AND learning_day <= #{monthEnd}
            ORDER BY learning_day
            """)
    List<LocalDate> listCompletedDays(
            @Param("childId") long childId,
            @Param("monthStart") LocalDate monthStart,
            @Param("monthEnd") LocalDate monthEnd);
}
