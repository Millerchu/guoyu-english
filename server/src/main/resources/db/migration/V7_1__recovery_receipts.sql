-- S22: receipt age is anchored to the original server acceptance.
ALTER TABLE learning_event ADD COLUMN accepted_at timestamptz, ADD COLUMN accepted_epoch uuid;

CREATE TABLE parent_recovery_code (
    family_id bigint PRIMARY KEY REFERENCES family_account(id),
    code_hash char(64) NOT NULL,
    expires_at timestamptz NOT NULL
);
