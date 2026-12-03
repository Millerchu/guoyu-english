-- S27: Numbers, counting one through ten in lesson numbers-001 and pack numbers-l0.
-- 各媒体文件的字节数、哈希和 TTS 参数来自 media-samples 下的数字课清单。

INSERT INTO course_theme (theme_id, name_zh, name_en)
VALUES ('theme-numbers', '数字', 'Numbers');

INSERT INTO media_asset (
    asset_id, storage_key, source, tool, generated_at, mime, size_bytes, sha256
)
SELECT asset_id, storage_key, 'HOMEMADE', 'handmade-svg',
       timestamptz '2026-12-03T08:43:18Z', 'image/svg+xml', size_bytes, sha256
FROM (VALUES
    ('image-numbers-one', 'image/numbers/one.svg', 478, '5ee742c45852603c1b7c2a21967cad58d23ef5acc57c8df455301d9abb22aa72'),
    ('image-numbers-two', 'image/numbers/two.svg', 516, 'cb1c6b22059d8bef69207bcff3764bacdf0c817afe90aa6d825131dcd508dbb0'),
    ('image-numbers-three', 'image/numbers/three.svg', 556, 'a3ac33c1e381c9baad6dd5581bd86a5c97e4dabd78bfc893fa4bccf58d6c1ea1'),
    ('image-numbers-four', 'image/numbers/four.svg', 593, 'c739959306b0999101f4b99ee4178c145a07907cc54a3689547d05e8a4be9ec7'),
    ('image-numbers-five', 'image/numbers/five.svg', 631, 'e6b9f1d05207f737c935197db9dfa16c7e4679038805745a01036464d8555261'),
    ('image-numbers-six', 'image/numbers/six.svg', 668, 'c92ef94851794accb93133afc28686e3ad5d12f943c2f2c3f90c32427ea65216'),
    ('image-numbers-seven', 'image/numbers/seven.svg', 708, 'd719e74f7ebd8d66e6252bae379c13a0d5686ab08c7a817faa02a01bdc8c3048'),
    ('image-numbers-eight', 'image/numbers/eight.svg', 747, '305c7bdf5dda544b9b2678ea285a3c07bc767e087c243c618954e0b3bd05201f'),
    ('image-numbers-nine', 'image/numbers/nine.svg', 785, '69b671b12274a92c26bce981a0f42bf531a5e6b009ad0809d3e169deeeac7d7a'),
    ('image-numbers-ten', 'image/numbers/ten.svg', 823, '79f54ea7fa23cc66d574f3dcc6a8689a95fbf1967977f59453cb1171e0dcd5e1')
) AS images(asset_id, storage_key, size_bytes, sha256);

INSERT INTO media_asset (
    asset_id, storage_key, source, tool, voice, style, speech_rate,
    pause_between_words_ms, pause_between_sentences_ms, pause_after_prompt_ms,
    source_text, generated_at, mime, size_bytes, sha256
)
SELECT asset_id, storage_key, 'OFFLINE_TTS',
       'espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1', 'en-us+m3', 'clear-warm',
       0.80, 600,
       900, 400,
       source_text, timestamptz '2026-12-03T08:43:18Z', 'audio/mpeg', size_bytes, sha256
FROM (VALUES
    ('audio-numbers-one', 'audio/numbers/one-v1.mp3', 'one', 22162, 'c5c1a6b8eef9d11cf38b0ca07b7c21aa60217300b974b7449aae4d5ccb91306d'),
    ('audio-numbers-two', 'audio/numbers/two-v1.mp3', 'two', 21222, '77a165e3a182fd64e29e69d5344d4ef7e4264f70980d31a51c260aa2590fac27'),
    ('audio-numbers-three', 'audio/numbers/three-v1.mp3', 'three', 21851, 'c7671773584476e77e6ae0e5c0cb3b320c801659f1c6fd376adfcb4d8d217fe4'),
    ('audio-numbers-four', 'audio/numbers/four-v1.mp3', 'four', 22163, 'c4987e47c2c72a6f7d2077da4e72e1299ed5c8d097d466ec4a765462f113699d'),
    ('audio-numbers-five', 'audio/numbers/five-v1.mp3', 'five', 23417, 'f5d31f138016df2d8cc9584f836ecaf44126ee7530ed96f456ae093e4030ff8d'),
    ('audio-numbers-six', 'audio/numbers/six-v1.mp3', 'six', 23103, '224123bffe576d7b03d77a197f980bed470258e77f2529106145bea5b480109f'),
    ('audio-numbers-seven', 'audio/numbers/seven-v1.mp3', 'seven', 23732, 'bb834b70abd9c17f84058e5ca08322344a723412c160d0ebb8d9b403c18f9b79'),
    ('audio-numbers-eight', 'audio/numbers/eight-v1.mp3', 'eight', 21224, '95866b749810fd1d083fecd1002b28a4ea2c073ad3feba3f4b7e0787a72da120'),
    ('audio-numbers-nine', 'audio/numbers/nine-v1.mp3', 'nine', 23104, '8860a231a01fa4671540e20007eeb91d7442b76559253b85589b5fddf783bd0d'),
    ('audio-numbers-ten', 'audio/numbers/ten-v1.mp3', 'ten', 22162, '8ab59e77838118f4016681567fb08cc9bf9684ee856d3269c0f0763e66a5898f'),
    ('audio-numbers-i-see-one-dot', 'audio/numbers/i-see-one-dot-v1.mp3', 'I see one dot.', 57282, '37cbb3088a9ce81f3698e86828570b19b5b14913a3629ba1f1420d2c0a9154ba'),
    ('audio-numbers-i-see-two-dots', 'audio/numbers/i-see-two-dots-v1.mp3', 'I see two dots.', 57596, '8f1b04de7715217e3ce72930d6d3e5839af8f0712780da2c62104fbc455b039f'),
    ('audio-numbers-i-see-four-dots', 'audio/numbers/i-see-four-dots-v1.mp3', 'I see four dots.', 58851, '9d09dca41670cd4a32d0dfe155f6b7b445ca6e560e5e0a9afcd64e57213bd35d'),
    ('audio-numbers-i-see-six-dots', 'audio/numbers/i-see-six-dots-v1.mp3', 'I see six dots.', 59477, 'e29d0c681a80754d6e778eb80430628354b012138bae50dc52672f05adb28980'),
    ('audio-numbers-i-see-ten-dots', 'audio/numbers/i-see-ten-dots-v1.mp3', 'I see ten dots.', 58850, 'a78ecd9ac3ed561f854ba87a56dae1fc6886ff8c8ed04c8744617e81b2dad957')
) AS audio(asset_id, storage_key, source_text, size_bytes, sha256);

INSERT INTO lexeme (lexeme_id, theme_id, english, chinese) VALUES
    ('lexeme-one', 'theme-numbers', 'one', '一'),
    ('lexeme-two', 'theme-numbers', 'two', '二'),
    ('lexeme-three', 'theme-numbers', 'three', '三'),
    ('lexeme-four', 'theme-numbers', 'four', '四'),
    ('lexeme-five', 'theme-numbers', 'five', '五'),
    ('lexeme-six', 'theme-numbers', 'six', '六'),
    ('lexeme-seven', 'theme-numbers', 'seven', '七'),
    ('lexeme-eight', 'theme-numbers', 'eight', '八'),
    ('lexeme-nine', 'theme-numbers', 'nine', '九'),
    ('lexeme-ten', 'theme-numbers', 'ten', '十');

INSERT INTO lesson (lesson_id, version, theme_id)
VALUES ('numbers-001', 1, 'theme-numbers');

INSERT INTO lesson_step (
    lesson_id, lesson_version, step_id, step_type, sort_order, required_for_first_task, definition_json
) VALUES
    ('numbers-001', 1, 'step-listen', 'LISTEN', 1, true,
     '{"lexemeIds": ["lexeme-one", "lexeme-two", "lexeme-three", "lexeme-four", "lexeme-five", "lexeme-six", "lexeme-seven", "lexeme-eight", "lexeme-nine", "lexeme-ten"]}'::jsonb),
    ('numbers-001', 1, 'step-speak', 'SPEAK', 2, true,
     '{"sentenceIds": ["sent-i-see-one-dot", "sent-i-see-two-dots", "sent-i-see-four-dots", "sent-i-see-six-dots", "sent-i-see-ten-dots"]}'::jsonb),
    ('numbers-001', 1, 'step-recognize', 'RECOGNIZE', 3, true,
     '{"questions": [
        {"questionId": "q-one", "correctLexemeId": "lexeme-one", "optionIds": ["opt-one", "opt-ten", "opt-two"]},
        {"questionId": "q-two", "correctLexemeId": "lexeme-two", "optionIds": ["opt-one", "opt-two", "opt-three"]},
        {"questionId": "q-three", "correctLexemeId": "lexeme-three", "optionIds": ["opt-two", "opt-four", "opt-three"]},
        {"questionId": "q-four", "correctLexemeId": "lexeme-four", "optionIds": ["opt-four", "opt-three", "opt-five"]},
        {"questionId": "q-five", "correctLexemeId": "lexeme-five", "optionIds": ["opt-four", "opt-five", "opt-six"]},
        {"questionId": "q-six", "correctLexemeId": "lexeme-six", "optionIds": ["opt-five", "opt-seven", "opt-six"]},
        {"questionId": "q-seven", "correctLexemeId": "lexeme-seven", "optionIds": ["opt-seven", "opt-six", "opt-eight"]},
        {"questionId": "q-eight", "correctLexemeId": "lexeme-eight", "optionIds": ["opt-seven", "opt-eight", "opt-nine"]},
        {"questionId": "q-nine", "correctLexemeId": "lexeme-nine", "optionIds": ["opt-eight", "opt-ten", "opt-nine"]},
        {"questionId": "q-ten", "correctLexemeId": "lexeme-ten", "optionIds": ["opt-ten", "opt-nine", "opt-one"]}
    ]}'::jsonb),
    ('numbers-001', 1, 'step-read', 'READ', 4, false,
     '{"sentenceIds": ["sent-i-see-one-dot", "sent-i-see-two-dots", "sent-i-see-four-dots", "sent-i-see-six-dots", "sent-i-see-ten-dots"]}'::jsonb);

INSERT INTO lesson_lexeme (
    lesson_id, lesson_version, lexeme_id, image_asset_id, audio_asset_id, sort_order
) VALUES
    ('numbers-001', 1, 'lexeme-one', 'image-numbers-one', 'audio-numbers-one', 1),
    ('numbers-001', 1, 'lexeme-two', 'image-numbers-two', 'audio-numbers-two', 2),
    ('numbers-001', 1, 'lexeme-three', 'image-numbers-three', 'audio-numbers-three', 3),
    ('numbers-001', 1, 'lexeme-four', 'image-numbers-four', 'audio-numbers-four', 4),
    ('numbers-001', 1, 'lexeme-five', 'image-numbers-five', 'audio-numbers-five', 5),
    ('numbers-001', 1, 'lexeme-six', 'image-numbers-six', 'audio-numbers-six', 6),
    ('numbers-001', 1, 'lexeme-seven', 'image-numbers-seven', 'audio-numbers-seven', 7),
    ('numbers-001', 1, 'lexeme-eight', 'image-numbers-eight', 'audio-numbers-eight', 8),
    ('numbers-001', 1, 'lexeme-nine', 'image-numbers-nine', 'audio-numbers-nine', 9),
    ('numbers-001', 1, 'lexeme-ten', 'image-numbers-ten', 'audio-numbers-ten', 10);

INSERT INTO lesson_sentence (
    lesson_id, lesson_version, sentence_id, english, chinese, audio_asset_id, sort_order
) VALUES
    ('numbers-001', 1, 'sent-i-see-one-dot', 'I see one dot.', '我看见一个圆点。', 'audio-numbers-i-see-one-dot', 1),
    ('numbers-001', 1, 'sent-i-see-two-dots', 'I see two dots.', '我看见两个圆点。', 'audio-numbers-i-see-two-dots', 2),
    ('numbers-001', 1, 'sent-i-see-four-dots', 'I see four dots.', '我看见四个圆点。', 'audio-numbers-i-see-four-dots', 3),
    ('numbers-001', 1, 'sent-i-see-six-dots', 'I see six dots.', '我看见六个圆点。', 'audio-numbers-i-see-six-dots', 4),
    ('numbers-001', 1, 'sent-i-see-ten-dots', 'I see ten dots.', '我看见十个圆点。', 'audio-numbers-i-see-ten-dots', 5);

INSERT INTO lesson_step_sentence (
    lesson_id, lesson_version, step_id, sentence_id, sort_order
) VALUES
    ('numbers-001', 1, 'step-speak', 'sent-i-see-one-dot', 1),
    ('numbers-001', 1, 'step-speak', 'sent-i-see-two-dots', 2),
    ('numbers-001', 1, 'step-speak', 'sent-i-see-four-dots', 3),
    ('numbers-001', 1, 'step-speak', 'sent-i-see-six-dots', 4),
    ('numbers-001', 1, 'step-speak', 'sent-i-see-ten-dots', 5),
    ('numbers-001', 1, 'step-read', 'sent-i-see-one-dot', 1),
    ('numbers-001', 1, 'step-read', 'sent-i-see-two-dots', 2),
    ('numbers-001', 1, 'step-read', 'sent-i-see-four-dots', 3),
    ('numbers-001', 1, 'step-read', 'sent-i-see-six-dots', 4),
    ('numbers-001', 1, 'step-read', 'sent-i-see-ten-dots', 5);

INSERT INTO lesson_option (lesson_id, lesson_version, option_id, lexeme_id) VALUES
    ('numbers-001', 1, 'opt-one', 'lexeme-one'),
    ('numbers-001', 1, 'opt-two', 'lexeme-two'),
    ('numbers-001', 1, 'opt-three', 'lexeme-three'),
    ('numbers-001', 1, 'opt-four', 'lexeme-four'),
    ('numbers-001', 1, 'opt-five', 'lexeme-five'),
    ('numbers-001', 1, 'opt-six', 'lexeme-six'),
    ('numbers-001', 1, 'opt-seven', 'lexeme-seven'),
    ('numbers-001', 1, 'opt-eight', 'lexeme-eight'),
    ('numbers-001', 1, 'opt-nine', 'lexeme-nine'),
    ('numbers-001', 1, 'opt-ten', 'lexeme-ten');

INSERT INTO lesson_question (
    lesson_id, lesson_version, question_id, step_id, correct_lexeme_id, sort_order
) VALUES
    ('numbers-001', 1, 'q-one', 'step-recognize', 'lexeme-one', 1),
    ('numbers-001', 1, 'q-two', 'step-recognize', 'lexeme-two', 2),
    ('numbers-001', 1, 'q-three', 'step-recognize', 'lexeme-three', 3),
    ('numbers-001', 1, 'q-four', 'step-recognize', 'lexeme-four', 4),
    ('numbers-001', 1, 'q-five', 'step-recognize', 'lexeme-five', 5),
    ('numbers-001', 1, 'q-six', 'step-recognize', 'lexeme-six', 6),
    ('numbers-001', 1, 'q-seven', 'step-recognize', 'lexeme-seven', 7),
    ('numbers-001', 1, 'q-eight', 'step-recognize', 'lexeme-eight', 8),
    ('numbers-001', 1, 'q-nine', 'step-recognize', 'lexeme-nine', 9),
    ('numbers-001', 1, 'q-ten', 'step-recognize', 'lexeme-ten', 10);

INSERT INTO lesson_question_option (
    lesson_id, lesson_version, question_id, option_id, sort_order
) VALUES
    ('numbers-001', 1, 'q-one', 'opt-one', 1),
    ('numbers-001', 1, 'q-one', 'opt-ten', 2),
    ('numbers-001', 1, 'q-one', 'opt-two', 3),
    ('numbers-001', 1, 'q-two', 'opt-one', 1),
    ('numbers-001', 1, 'q-two', 'opt-two', 2),
    ('numbers-001', 1, 'q-two', 'opt-three', 3),
    ('numbers-001', 1, 'q-three', 'opt-two', 1),
    ('numbers-001', 1, 'q-three', 'opt-four', 2),
    ('numbers-001', 1, 'q-three', 'opt-three', 3),
    ('numbers-001', 1, 'q-four', 'opt-four', 1),
    ('numbers-001', 1, 'q-four', 'opt-three', 2),
    ('numbers-001', 1, 'q-four', 'opt-five', 3),
    ('numbers-001', 1, 'q-five', 'opt-four', 1),
    ('numbers-001', 1, 'q-five', 'opt-five', 2),
    ('numbers-001', 1, 'q-five', 'opt-six', 3),
    ('numbers-001', 1, 'q-six', 'opt-five', 1),
    ('numbers-001', 1, 'q-six', 'opt-seven', 2),
    ('numbers-001', 1, 'q-six', 'opt-six', 3),
    ('numbers-001', 1, 'q-seven', 'opt-seven', 1),
    ('numbers-001', 1, 'q-seven', 'opt-six', 2),
    ('numbers-001', 1, 'q-seven', 'opt-eight', 3),
    ('numbers-001', 1, 'q-eight', 'opt-seven', 1),
    ('numbers-001', 1, 'q-eight', 'opt-eight', 2),
    ('numbers-001', 1, 'q-eight', 'opt-nine', 3),
    ('numbers-001', 1, 'q-nine', 'opt-eight', 1),
    ('numbers-001', 1, 'q-nine', 'opt-ten', 2),
    ('numbers-001', 1, 'q-nine', 'opt-nine', 3),
    ('numbers-001', 1, 'q-ten', 'opt-ten', 1),
    ('numbers-001', 1, 'q-ten', 'opt-nine', 2),
    ('numbers-001', 1, 'q-ten', 'opt-one', 3);

INSERT INTO content_pack (pack_id, pack_version, lesson_id, lesson_version, min_app_version)
VALUES ('numbers-l0', 1, 'numbers-001', 1, '0.0.0');

INSERT INTO content_pack_asset (pack_id, pack_version, asset_id, storage_key, size_bytes, sha256, mime)
SELECT pack.pack_id, pack.pack_version, asset.asset_id, asset.storage_key, asset.size_bytes, asset.sha256, asset.mime
FROM content_pack pack
CROSS JOIN LATERAL (
    SELECT image_asset_id AS asset_id FROM lesson_lexeme
    WHERE lesson_id = pack.lesson_id AND lesson_version = pack.lesson_version
    UNION
    SELECT audio_asset_id FROM lesson_lexeme
    WHERE lesson_id = pack.lesson_id AND lesson_version = pack.lesson_version
    UNION
    SELECT audio_asset_id FROM lesson_sentence
    WHERE lesson_id = pack.lesson_id AND lesson_version = pack.lesson_version
) linked
JOIN media_asset asset ON asset.asset_id = linked.asset_id
WHERE pack.pack_id = 'numbers-l0' AND pack.pack_version = 1;
