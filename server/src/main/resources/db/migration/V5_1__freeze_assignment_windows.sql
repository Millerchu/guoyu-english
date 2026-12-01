ALTER TABLE daily_assignment
    DROP CONSTRAINT ck_daily_assignment_window,
    ADD CONSTRAINT ck_daily_assignment_window CHECK (active_from < active_until AND issued_at < active_until);

CREATE FUNCTION reject_daily_assignment_update() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Issued daily assignments are immutable' USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER daily_assignment_immutable
    BEFORE UPDATE ON daily_assignment
    FOR EACH ROW EXECUTE FUNCTION reject_daily_assignment_update();
