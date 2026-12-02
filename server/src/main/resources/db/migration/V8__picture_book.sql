-- S23: immutable content versions and required reading items.
CREATE TABLE picture_book (
    book_id varchar(64) NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    title text NOT NULL,
    title_zh text NOT NULL,
    PRIMARY KEY (book_id, version)
);

CREATE TABLE book_required_item (
    book_id varchar(64) NOT NULL,
    version integer NOT NULL,
    page_id varchar(64) NOT NULL,
    item_id varchar(64) NOT NULL,
    page_number integer NOT NULL CHECK (page_number > 0),
    image_id varchar(80) NOT NULL REFERENCES media_asset(asset_id),
    audio_id varchar(80) NOT NULL REFERENCES media_asset(asset_id),
    duration_ms integer NOT NULL CHECK (duration_ms > 0),
    PRIMARY KEY (book_id, version, item_id),
    FOREIGN KEY (book_id, version) REFERENCES picture_book(book_id, version)
);

CREATE TABLE book_read_event (
    event_id uuid PRIMARY KEY REFERENCES learning_event(event_id),
    child_id bigint NOT NULL REFERENCES child_profile(id),
    book_id varchar(64) NOT NULL,
    version integer NOT NULL,
    item_id varchar(64) NOT NULL,
    reading_cycle_id uuid,
    occurred_at timestamptz NOT NULL,
    FOREIGN KEY (book_id, version, item_id) REFERENCES book_required_item(book_id, version, item_id)
);
CREATE INDEX ix_book_read_event_progress ON book_read_event(child_id, book_id, version, item_id);

CREATE VIEW book_first_completion AS
SELECT DISTINCT ON (child_id, book_id) child_id, book_id, version, completed_at,
       (completed_at AT TIME ZONE 'Asia/Shanghai')::date AS learning_day
FROM (
    SELECT child_id, book_id, version, max(first_ended_at) AS completed_at
    FROM (
        SELECT child_id, book_id, version, item_id, min(occurred_at) AS first_ended_at
        FROM book_read_event GROUP BY child_id, book_id, version, item_id
    ) items
    GROUP BY child_id, book_id, version
    HAVING count(*) = (
        SELECT count(*) FROM book_required_item required
        WHERE required.book_id = items.book_id AND required.version = items.version
    )
) completed
ORDER BY child_id, book_id, completed_at, version;

CREATE VIEW book_reread_completion AS
SELECT reads.child_id, reads.book_id, reads.version, reads.reading_cycle_id
FROM book_read_event reads
JOIN book_first_completion first_read USING (child_id, book_id)
WHERE reads.reading_cycle_id IS NOT NULL
GROUP BY reads.child_id, reads.book_id, reads.version, reads.reading_cycle_id, first_read.completed_at
HAVING min(reads.occurred_at) > first_read.completed_at AND count(DISTINCT reads.item_id) = (
    SELECT count(*) FROM book_required_item required
    WHERE required.book_id = reads.book_id AND required.version = reads.version
);

INSERT INTO picture_book VALUES ('little-cat-finds-home', 1, 'Little Cat Finds Home', '小猫找家');

INSERT INTO media_asset (asset_id, storage_key, source, tool, voice, style, speech_rate, pause_between_words_ms, pause_between_sentences_ms, pause_after_prompt_ms, source_text, generated_at, mime, size_bytes, sha256) VALUES
    ('catbook-v1-page-01-audio', 'book/little-cat-finds-home/v1/page-01.mp3', 'OFFLINE_TTS', 'espeak-ng 1.52.0 + ffmpeg 9.1', 'en-us+m3', 'clear-warm', 0.8, 600, 900, 400, 'Little Cat is lost.', '2026-12-02T17:40:35Z', 'audio/mpeg', 59165, '06b4addbe499cb5f2694dc328a44651b16e1f7916e4ac4c80d8e4889a40763b2'),
    ('catbook-v1-page-02-audio', 'book/little-cat-finds-home/v1/page-02.mp3', 'OFFLINE_TTS', 'espeak-ng 1.52.0 + ffmpeg 9.1', 'en-us+m3', 'clear-warm', 0.8, 600, 900, 400, 'Little Cat sees a dog.', '2026-12-02T17:40:35Z', 'audio/mpeg', 70139, '6a511a573dcfe07800cf872d49647b5f79b107e6ec204b975c1a9fc4283d5a21'),
    ('catbook-v1-page-03-audio', 'book/little-cat-finds-home/v1/page-03.mp3', 'OFFLINE_TTS', 'espeak-ng 1.52.0 + ffmpeg 9.1', 'en-us+m3', 'clear-warm', 0.8, 600, 900, 400, 'Little Cat sees a duck.', '2026-12-02T17:40:35Z', 'audio/mpeg', 68886, '22866e2b01106d6cec66f7fc091f569b4afa81916413814f307be4b21e1ea575'),
    ('catbook-v1-page-04-audio', 'book/little-cat-finds-home/v1/page-04.mp3', 'OFFLINE_TTS', 'espeak-ng 1.52.0 + ffmpeg 9.1', 'en-us+m3', 'clear-warm', 0.8, 600, 900, 400, 'Little Cat sees a bird.', '2026-12-02T17:40:35Z', 'audio/mpeg', 70140, '8c1cc1d362fde714a973bf42fd95928e12af3ceb05ce4a3b60d6d79a9016985a'),
    ('catbook-v1-page-05-audio', 'book/little-cat-finds-home/v1/page-05.mp3', 'OFFLINE_TTS', 'espeak-ng 1.52.0 + ffmpeg 9.1', 'en-us+m3', 'clear-warm', 0.8, 600, 900, 400, 'Little Cat sees a red door.', '2026-12-02T17:40:35Z', 'audio/mpeg', 82370, 'cfaa84b679f555ebcbc3d1dd402114730e29e72b57e24f8123b9ee595f8aa136'),
    ('catbook-v1-page-06-audio', 'book/little-cat-finds-home/v1/page-06.mp3', 'OFFLINE_TTS', 'espeak-ng 1.52.0 + ffmpeg 9.1', 'en-us+m3', 'clear-warm', 0.8, 600, 900, 400, 'Little Cat is home!', '2026-12-02T17:40:35Z', 'audio/mpeg', 59478, '425471ce18b308781612a21982b79cc6c3d38a974b406cdea58ab44353378607');

INSERT INTO media_asset (asset_id, storage_key, source, mime, size_bytes, sha256) VALUES
    ('catbook-v1-page-01-image', 'book/little-cat-finds-home/v1/page-01.webp', 'HOMEMADE', 'image/webp', 11564, '22c00c8264dc16f426c9d2ede357ce1a42c15893ecdac6bc94dadd3e9eb628da'),
    ('catbook-v1-page-02-image', 'book/little-cat-finds-home/v1/page-02.webp', 'HOMEMADE', 'image/webp', 11024, '2ff9ab3870c105888cf6b09f194e63fa90ef4880c90646b7c53dc5bbcc0ec5d3'),
    ('catbook-v1-page-03-image', 'book/little-cat-finds-home/v1/page-03.webp', 'HOMEMADE', 'image/webp', 12248, '4fb0c9af4d3458ba7be4de1796bbf93929896d57e43e95f53af22f8116b25498'),
    ('catbook-v1-page-04-image', 'book/little-cat-finds-home/v1/page-04.webp', 'HOMEMADE', 'image/webp', 11788, '4a29f43c6743e95b3cccd98f260ce4bf7dff01c411fbf70022379968acb9b056'),
    ('catbook-v1-page-05-image', 'book/little-cat-finds-home/v1/page-05.webp', 'HOMEMADE', 'image/webp', 10528, '1b43a835cf1e9d56d5842cb6348ae5e57f4dddf26809297f8ffdc1435798f937'),
    ('catbook-v1-page-06-image', 'book/little-cat-finds-home/v1/page-06.webp', 'HOMEMADE', 'image/webp', 10878, '4bd92598426dd79edb002a5fda4a292b87b7df3ae9f935514b5871653b11ea31');

INSERT INTO book_required_item VALUES
    ('little-cat-finds-home', 1, 'page-01', 'line-01', 1, 'catbook-v1-page-01-image', 'catbook-v1-page-01-audio', 4854),
    ('little-cat-finds-home', 1, 'page-02', 'line-02', 2, 'catbook-v1-page-02-image', 'catbook-v1-page-02-audio', 5750),
    ('little-cat-finds-home', 1, 'page-03', 'line-03', 3, 'catbook-v1-page-03-image', 'catbook-v1-page-03-audio', 5657),
    ('little-cat-finds-home', 1, 'page-04', 'line-04', 4, 'catbook-v1-page-04-image', 'catbook-v1-page-04-audio', 5758),
    ('little-cat-finds-home', 1, 'page-05', 'line-05', 5, 'catbook-v1-page-05-image', 'catbook-v1-page-05-audio', 6774),
    ('little-cat-finds-home', 1, 'page-06', 'line-06', 6, 'catbook-v1-page-06-image', 'catbook-v1-page-06-audio', 4859);
