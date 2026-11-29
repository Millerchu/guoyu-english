-- S08: one immutable assignment per child and learning day.
CREATE TABLE daily_assignment (
    task_id varchar(100) PRIMARY KEY,
    child_id bigint NOT NULL REFERENCES child_profile (id),
    learning_day date NOT NULL,
    active_from timestamptz NOT NULL,
    active_until timestamptz NOT NULL,
    issued_at timestamptz NOT NULL,
    snapshot_json jsonb NOT NULL,
    snapshot_hash varchar(64) NOT NULL,
    required_step_ids jsonb NOT NULL,
    CONSTRAINT uq_daily_assignment_child_day UNIQUE (child_id, learning_day),
    CONSTRAINT ck_daily_assignment_window CHECK (active_from <= issued_at AND issued_at < active_until),
    CONSTRAINT ck_daily_assignment_snapshot_object CHECK (jsonb_typeof(snapshot_json) = 'object'),
    CONSTRAINT ck_daily_assignment_snapshot_hash CHECK (snapshot_hash ~ '^[0-9a-f]{64}$'),
    CONSTRAINT ck_daily_assignment_steps CHECK (
        jsonb_typeof(required_step_ids) = 'array'
        AND (snapshot_json -> 'requiredStepIds') IS NOT DISTINCT FROM required_step_ids
    )
);
