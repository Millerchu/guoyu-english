-- S24 自然拼读练习版本独立发布，选项只引用已有课节版本的熟词及其素材。
CREATE TABLE phonics_pack (
    pack_id varchar(64) NOT NULL,
    pack_version integer NOT NULL CHECK (pack_version > 0),
    PRIMARY KEY (pack_id, pack_version)
);

CREATE TABLE phonics_item (
    pack_id varchar(64) NOT NULL,
    pack_version integer NOT NULL,
    item_id varchar(64) NOT NULL,
    letter varchar(1) NOT NULL CHECK (letter ~ '^[A-Z]$'),
    phoneme varchar(16) NOT NULL,
    phoneme_position varchar(8) NOT NULL CHECK (phoneme_position IN ('INITIAL', 'FINAL')),
    audio_asset_id varchar(80) NOT NULL REFERENCES media_asset (asset_id),
    correct_option_id varchar(64) NOT NULL,
    sort_order integer NOT NULL CHECK (sort_order > 0),
    PRIMARY KEY (pack_id, pack_version, item_id),
    UNIQUE (pack_id, pack_version, sort_order),
    FOREIGN KEY (pack_id, pack_version) REFERENCES phonics_pack (pack_id, pack_version)
);

CREATE TABLE phonics_option (
    pack_id varchar(64) NOT NULL,
    pack_version integer NOT NULL,
    item_id varchar(64) NOT NULL,
    lesson_id varchar(64) NOT NULL,
    lesson_version integer NOT NULL,
    lexeme_id varchar(64) NOT NULL,
    sort_order integer NOT NULL CHECK (sort_order > 0),
    PRIMARY KEY (pack_id, pack_version, item_id, lexeme_id),
    UNIQUE (pack_id, pack_version, item_id, sort_order),
    FOREIGN KEY (pack_id, pack_version, item_id) REFERENCES phonics_item (pack_id, pack_version, item_id),
    FOREIGN KEY (lesson_id, lesson_version, lexeme_id) REFERENCES lesson_lexeme (lesson_id, lesson_version, lexeme_id)
);

-- 在同一出版事务中载入题目和选项，并验证每道题的答案出现在本题的选项中。
ALTER TABLE phonics_item ADD CONSTRAINT fk_phonics_item_correct_option
    FOREIGN KEY (pack_id, pack_version, item_id, correct_option_id)
    REFERENCES phonics_option (pack_id, pack_version, item_id, lexeme_id)
    DEFERRABLE INITIALLY DEFERRED;

INSERT INTO phonics_pack (pack_id, pack_version) VALUES ('phonics-001', 1);

-- 元数据与 media-samples/phonics/animals/v1/metadata.json 的发布文件一致。
INSERT INTO media_asset (asset_id, storage_key, source, tool, voice, style, speech_rate,
                         pause_between_words_ms, pause_between_sentences_ms, pause_after_prompt_ms,
                         source_text, generated_at, mime, size_bytes, sha256)
SELECT 'phonics-animals-v1-' || letter, 'phonics/animals/v1/' || letter || '.mp3', 'OFFLINE_TTS',
       'eSpeak NG (Echogarden Emscripten 0.4.1) + FFmpeg 6.1.1', 'en-us+m3', 'animal-phoneme-excerpt',
       0.80, 0, 0, 500, source_text, TIMESTAMPTZ '2026-12-03T03:03:25Z', 'audio/mpeg', size_bytes, sha256
FROM (VALUES
    ('c', 'cat', 15795, 'c1c422eae8b383c7248073b263969f8b584a3cd6da6a1236e2dfed6faf2d2e14'),
    ('d', 'dog', 15168, 'afbd397b42648fb3940eb7b33cac8ac06c882deb95fb85f9f458a34c6b3b67a6'),
    ('b', 'bird', 15795, 'b7b1fc2528bc9696ca227346eba96ed7b59186191f69feff9eb31d190e780511'),
    ('f', 'fish', 16735, 'acad3c83595e80a0bb44edc8d078b5784faf1d5ea85bec4808bfa3ad74d84bcf'),
    ('r', 'rabbit', 17049, 'e12458571f3980270f0106bd88ba0d56f576bc854070de84a79cab60a5622b37'),
    ('t', 'cat', 16108, 'd19a4f6029f923aa728b4c8ca3ae6f09538299851a232aeb2909ce66d0859757')
) AS audio (letter, source_text, size_bytes, sha256);

INSERT INTO phonics_item (pack_id, pack_version, item_id, letter, phoneme, phoneme_position,
                          audio_asset_id, correct_option_id, sort_order) VALUES
    ('phonics-001', 1, 'letter-c', 'C', '/k/', 'INITIAL', 'phonics-animals-v1-c', 'lexeme-cat', 1),
    ('phonics-001', 1, 'letter-d', 'D', '/d/', 'INITIAL', 'phonics-animals-v1-d', 'lexeme-dog', 2),
    ('phonics-001', 1, 'letter-b', 'B', '/b/', 'INITIAL', 'phonics-animals-v1-b', 'lexeme-bird', 3),
    ('phonics-001', 1, 'letter-f', 'F', '/f/', 'INITIAL', 'phonics-animals-v1-f', 'lexeme-fish', 4),
    ('phonics-001', 1, 'letter-r', 'R', '/r/', 'INITIAL', 'phonics-animals-v1-r', 'lexeme-rabbit', 5),
    ('phonics-001', 1, 'letter-t', 'T', '/t/', 'FINAL', 'phonics-animals-v1-t', 'lexeme-cat', 6);

INSERT INTO phonics_option (pack_id, pack_version, item_id, lesson_id, lesson_version, lexeme_id, sort_order)
SELECT 'phonics-001', 1, item_id, 'animals-001', 1, lexeme_id, sort_order
FROM (VALUES
    ('letter-c', 'lexeme-cat', 1),
    ('letter-c', 'lexeme-bird', 2),
    ('letter-c', 'lexeme-fish', 3),
    ('letter-d', 'lexeme-rabbit', 1),
    ('letter-d', 'lexeme-dog', 2),
    ('letter-d', 'lexeme-cat', 3),
    ('letter-b', 'lexeme-fish', 1),
    ('letter-b', 'lexeme-dog', 2),
    ('letter-b', 'lexeme-bird', 3),
    ('letter-f', 'lexeme-fish', 1),
    ('letter-f', 'lexeme-bird', 2),
    ('letter-f', 'lexeme-dog', 3),
    ('letter-r', 'lexeme-cat', 1),
    ('letter-r', 'lexeme-rabbit', 2),
    ('letter-r', 'lexeme-fish', 3),
    ('letter-t', 'lexeme-dog', 1),
    ('letter-t', 'lexeme-bird', 2),
    ('letter-t', 'lexeme-cat', 3)
) AS options (item_id, lexeme_id, sort_order);
