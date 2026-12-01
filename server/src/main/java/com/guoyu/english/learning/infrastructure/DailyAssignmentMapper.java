package com.guoyu.english.learning.infrastructure;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/** 按儿童串行发行任务，已有快照只读。 */
@Mapper
public interface DailyAssignmentMapper {

    @Select("""
            SELECT child.timezone_version, child.issued_through
            FROM child_profile child
            JOIN device_child_binding binding ON binding.child_id = child.id
            WHERE child.id = #{childId}
              AND child.family_id = #{familyId}
              AND binding.device_id = #{deviceId}
            FOR NO KEY UPDATE OF child
            """)
    AssignmentIssuanceState lockAuthorizedChild(@Param("childId") long childId,
            @Param("familyId") long familyId, @Param("deviceId") UUID deviceId);

    @Select("""
            SELECT learning_day
            FROM daily_assignment
            WHERE child_id = #{childId} AND learning_day BETWEEN #{from} AND #{through}
            """)
    List<LocalDate> listLearningDays(@Param("childId") long childId, @Param("from") LocalDate from,
            @Param("through") LocalDate through);

    @Select("""
            SELECT task_id, learning_day, active_from, active_until, issued_at,
                   CAST(snapshot_json AS text) AS snapshot_json, snapshot_hash
            FROM daily_assignment
            WHERE child_id = #{childId} AND learning_day BETWEEN #{from} AND #{through}
            ORDER BY learning_day
            """)
    List<DailyAssignmentRow> list(@Param("childId") long childId, @Param("from") LocalDate from,
            @Param("through") LocalDate through);

    @Update("""
            UPDATE child_profile
            SET issued_through = #{through}
            WHERE id = #{childId} AND (issued_through IS NULL OR issued_through < #{through})
            """)
    int advanceIssuedThrough(@Param("childId") long childId, @Param("through") LocalDate through);

    @Insert("""
            INSERT INTO daily_assignment (
                task_id, child_id, learning_day, active_from, active_until,
                issued_at, snapshot_json, snapshot_hash, required_step_ids
            )
            SELECT #{taskId}, #{childId}, #{learningDay}, #{activeFrom}, #{activeUntil},
                   #{issuedAt}, snapshot,
                   encode(sha256(convert_to(CAST(snapshot AS text), 'UTF8')), 'hex'),
                   snapshot -> 'requiredStepIds'
            FROM (SELECT CAST(#{snapshotJson} AS jsonb) AS snapshot) frozen
            ON CONFLICT (child_id, learning_day) DO NOTHING
            """)
    int insert(@Param("taskId") String taskId, @Param("childId") long childId,
            @Param("learningDay") LocalDate learningDay, @Param("activeFrom") OffsetDateTime activeFrom,
            @Param("activeUntil") OffsetDateTime activeUntil, @Param("issuedAt") OffsetDateTime issuedAt,
            @Param("snapshotJson") String snapshotJson);
}
