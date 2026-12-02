ALTER TABLE learning_event ADD COLUMN context text NOT NULL DEFAULT 'COURSE'
    CHECK (context IN ('COURSE', 'FREE'));

CREATE TABLE question_attempt (
    event_id uuid PRIMARY KEY REFERENCES learning_event(event_id),
    task_id varchar(100) NOT NULL REFERENCES daily_assignment(task_id),
    device_id uuid NOT NULL REFERENCES client_device(device_id),
    question_id varchar(80) NOT NULL,
    lexeme_id varchar(80) NOT NULL,
    question_version integer NOT NULL CHECK (question_version > 0),
    attempt_group_id uuid NOT NULL,
    attempt_id uuid UNIQUE NOT NULL,
    attempt_no integer NOT NULL CHECK (attempt_no > 0),
    selected_option_id varchar(80) NOT NULL,
    session_id uuid NOT NULL,
    device_action_seq bigint NOT NULL CHECK (device_action_seq > 0),
    correct boolean NOT NULL,
    independent boolean NOT NULL,
    UNIQUE (task_id, question_id, device_id, attempt_no)
);

-- 每个冻结任务和词条只有一个独立样本。迟到的首次作答按稳定顺序参与选择。
CREATE VIEW recognize_first_answer AS
SELECT DISTINCT ON (a.child_id, q.task_id, q.lexeme_id)
    a.child_id, q.task_id, q.lexeme_id, a.learning_day, a.active_from, e.event_id, q.correct
FROM question_attempt q
JOIN learning_event e USING (event_id)
JOIN daily_assignment a USING (task_id)
WHERE q.attempt_no = 1 AND q.independent
ORDER BY a.child_id, q.task_id, q.lexeme_id, e.occurred_at, q.device_id, q.device_action_seq, e.event_id;

CREATE VIEW lexeme_familiarity AS
WITH ranked AS (
    SELECT child_id, lexeme_id, correct,
        row_number() OVER (PARTITION BY child_id, lexeme_id ORDER BY active_from DESC, task_id DESC) AS position
    FROM recognize_first_answer
)
SELECT r.child_id, r.lexeme_id,
    count(*) FILTER (WHERE r.position <= 2 AND r.correct) = 2 AND EXISTS (
        SELECT 1 FROM star_ledger s
        JOIN learning_event e ON e.event_id = s.event_id
        JOIN (VALUES
            ('sent-i-see-a-cat', 'lexeme-cat'),
            ('sent-i-see-a-dog', 'lexeme-dog'),
            ('sent-i-like-rabbits', 'lexeme-rabbit'),
            ('sent-its-a-dog', 'lexeme-dog')
        ) AS speaks(sentence_id, lexeme_id) ON speaks.sentence_id = e.target_id
        WHERE s.child_id = r.child_id AND e.step_id = 'step-speak' AND speaks.lexeme_id = r.lexeme_id
    ) AS familiar
FROM ranked r
GROUP BY r.child_id, r.lexeme_id;
