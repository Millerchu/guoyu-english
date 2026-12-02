ALTER TABLE child_profile ADD COLUMN recording_sync_enabled boolean NOT NULL DEFAULT false;

CREATE TABLE speech_record (
    recording_id uuid PRIMARY KEY,
    child_id bigint NOT NULL REFERENCES child_profile(id),
    source_event_id uuid,
    storage_key text,
    sha256 varchar(64),
    mime_type text,
    duration_ms integer,
    size_bytes integer,
    state text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at timestamptz,
    CONSTRAINT ck_speech_record_state CHECK (
        (state = 'DELETED' AND deleted_at IS NOT NULL AND source_event_id IS NULL AND storage_key IS NULL
            AND sha256 IS NULL AND mime_type IS NULL AND duration_ms IS NULL AND size_bytes IS NULL)
        OR
        (state IN ('READY', 'MISSING') AND deleted_at IS NULL AND source_event_id IS NOT NULL
            AND storage_key IS NOT NULL AND sha256 IS NOT NULL AND sha256 ~ '^[0-9a-f]{64}$'
            AND mime_type IS NOT NULL AND duration_ms IS NOT NULL AND duration_ms BETWEEN 1 AND 30000
            AND size_bytes IS NOT NULL AND size_bytes BETWEEN 1 AND 5242880)
    )
);

CREATE INDEX ix_speech_record_retention ON speech_record(created_at) WHERE state IN ('READY', 'MISSING');

ALTER TABLE sync_change_log ADD COLUMN operation text NOT NULL DEFAULT 'UPSERT'
    CHECK (operation IN ('UPSERT', 'DELETE'));
