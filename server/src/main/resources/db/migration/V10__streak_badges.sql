-- S25 连续徽章独立于每日贴纸，每个儿童的每个里程碑只发一次。
CREATE TABLE streak_badge_award (
    child_id bigint NOT NULL,
    milestone integer NOT NULL CHECK (milestone IN (3, 7, 14, 30)),
    awarded_day date NOT NULL,
    PRIMARY KEY (child_id, milestone),
    FOREIGN KEY (child_id, awarded_day) REFERENCES daily_checkin (child_id, learning_day)
);

CREATE VIEW reward_streak_interval AS
SELECT child_id, min(learning_day) AS first_day, max(learning_day) AS last_day
FROM (
    SELECT child_id, learning_day,
           learning_day - row_number() OVER (PARTITION BY child_id ORDER BY learning_day)::integer AS date_group
    FROM daily_checkin
) completed
GROUP BY child_id, date_group;

CREATE VIEW reward_streak_eligible_badge AS
SELECT i.child_id, tiers.milestone, min(i.first_day + (tiers.milestone - 1)) AS awarded_day
FROM reward_streak_interval i
CROSS JOIN (VALUES (3), (7), (14), (30)) AS tiers(milestone)
WHERE i.last_day - i.first_day + 1 >= tiers.milestone
GROUP BY i.child_id, tiers.milestone;

-- 当前连续天数取截至指定儿童学习日的最近一段。今天尚未打卡时保留昨天的连续天数。
CREATE FUNCTION reward_streak_progress(subject_child_id bigint, as_of_day date)
RETURNS TABLE (consecutive_days integer, latest_completed_day date)
LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN latest.last_day >= as_of_day - 1 THEN latest.last_day - latest.first_day + 1 ELSE 0 END,
           latest.last_day
    FROM (VALUES (subject_child_id)) AS child(id)
    LEFT JOIN LATERAL (
        SELECT i.first_day, least(i.last_day, as_of_day) AS last_day
        FROM reward_streak_interval i
        WHERE i.child_id = child.id AND i.first_day <= as_of_day
        ORDER BY i.first_day DESC
        LIMIT 1
    ) latest ON true;
$$;

INSERT INTO streak_badge_award (child_id, milestone, awarded_day)
SELECT child_id, milestone, awarded_day FROM reward_streak_eligible_badge;

-- 已同步过的设备也能从增量 Pull 读到存量连续徽章。
WITH child_clock AS (
    SELECT c.id AS child_id, (CURRENT_TIMESTAMP AT TIME ZONE COALESCE(z.name, 'Asia/Shanghai'))::date AS as_of_day
    FROM child_profile c
    LEFT JOIN pg_timezone_names z ON z.name = btrim(c.timezone_id)
    WHERE EXISTS (SELECT 1 FROM daily_checkin d WHERE d.child_id = c.id)
)
INSERT INTO sync_change_log (child_id, resource, value)
SELECT c.child_id, 'streak_summary:' || c.child_id,
       jsonb_build_object('consecutiveDays', progress.consecutive_days, 'asOfLearningDay', c.as_of_day,
                          'latestCompletedDay', progress.latest_completed_day, 'awards', COALESCE(a.items, '[]'::jsonb))
FROM child_clock c
CROSS JOIN LATERAL reward_streak_progress(c.child_id, c.as_of_day) progress
LEFT JOIN LATERAL (
    SELECT jsonb_agg(jsonb_build_object('milestone', milestone, 'awardedDay', awarded_day) ORDER BY milestone) AS items
    FROM streak_badge_award WHERE child_id = c.child_id AND awarded_day <= c.as_of_day
) a ON true;
