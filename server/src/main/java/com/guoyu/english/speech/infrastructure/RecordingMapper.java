package com.guoyu.english.speech.infrastructure;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import com.guoyu.english.speech.domain.RecordingUpload;
import com.guoyu.english.speech.domain.VerifiedRecording;

@Mapper
public interface RecordingMapper {

    @Select("""
            SELECT recording_sync_enabled FROM child_profile WHERE id = #{child} AND family_id = #{family}
            """)
    Boolean settings(long family, long child);

    @Update("""
            UPDATE child_profile SET recording_sync_enabled = #{enabled} WHERE id = #{child} AND family_id = #{family}
            """)
    int updateSettings(long family, long child, boolean enabled);

    @Select("""
            SELECT c.recording_sync_enabled
            FROM client_device d JOIN device_child_binding b USING (device_id)
            JOIN child_profile c ON c.id = b.child_id AND c.family_id = d.family_id
            WHERE d.device_id = #{device} AND d.family_id = #{family} AND NOT d.revoked AND c.id = #{child}
            FOR SHARE OF d, b, c
            """)
    Boolean deviceSettings(UUID device, long family, long child);

    @Select("""
            SELECT c.family_id, s.child_id, s.state, s.storage_key, s.sha256, s.mime_type,
              COALESCE(s.size_bytes, 0) AS size_bytes, s.created_at, s.deleted_at
            FROM speech_record s JOIN child_profile c ON c.id = s.child_id WHERE s.recording_id = #{id}
            """)
    RecordingRow find(UUID id);

    @Insert("""
            INSERT INTO speech_record (recording_id, child_id, source_event_id, storage_key, sha256, mime_type,
              duration_ms, size_bytes, state)
            VALUES (#{id}, #{upload.childId}, #{upload.sourceEventId}, #{key}, #{upload.sha256},
              #{verified.mimeType}, #{verified.durationMs}, #{verified.sizeBytes}, 'READY')
            ON CONFLICT (recording_id) DO UPDATE SET state = 'READY', storage_key = EXCLUDED.storage_key,
              mime_type = EXCLUDED.mime_type, duration_ms = EXCLUDED.duration_ms, size_bytes = EXCLUDED.size_bytes
            """)
    void publish(UUID id, RecordingUpload upload, String key, VerifiedRecording verified);

    @Update("UPDATE speech_record SET state = 'MISSING' WHERE recording_id = #{id} AND state = 'READY'")
    void markMissing(UUID id);

    @Insert("""
            INSERT INTO speech_record (recording_id, child_id, state, deleted_at)
            VALUES (#{id}, #{child}, 'DELETED', #{deletedAt})
            ON CONFLICT (recording_id) DO UPDATE SET state = 'DELETED', deleted_at = EXCLUDED.deleted_at,
              source_event_id = NULL, storage_key = NULL, sha256 = NULL, mime_type = NULL,
              duration_ms = NULL, size_bytes = NULL
            WHERE speech_record.state <> 'DELETED'
            """)
    int tombstone(UUID id, long child, OffsetDateTime deletedAt);

    @Insert("""
            INSERT INTO sync_change_log (child_id, resource, operation, value)
            VALUES (#{child}, 'speech_record:' || CAST(#{id} AS text), #{operation},
              jsonb_build_object('recordingId', CAST(#{id} AS text)))
            """)
    void change(long child, UUID id, String operation);

    @Select("""
            SELECT recording_id FROM speech_record WHERE state IN ('READY', 'MISSING') AND created_at <= #{cutoff}
            ORDER BY created_at, recording_id
            """)
    List<UUID> expired(OffsetDateTime cutoff);
}
