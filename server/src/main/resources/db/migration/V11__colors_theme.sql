-- S27: Colors theme (theme-colors / colors-001 v1) and frozen content pack (colors-l0 v1).
-- 课结构、步骤、媒体元数据与既有首课一致；不修改任何已发布课程数据与奖励规则。

INSERT INTO course_theme (theme_id, name_zh, name_en)
VALUES ('theme-colors', $txt$颜色$txt$, 'Colors');

INSERT INTO media_asset (
    asset_id, storage_key, source, tool, voice, style, speech_rate,
    pause_between_words_ms, pause_between_sentences_ms, pause_after_prompt_ms,
    source_text, generated_at, mime, size_bytes, sha256
) VALUES
(
    'image-colors-red',
    'image/colors/red.svg',
    'HOMEMADE',
    'handmade-svg',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    timestamptz '2026-12-03T07:03:00Z',
    'image/svg+xml',
    957,
    '542f9e321efe8b0bd9b34c3229a3f4bde081ec21281d665c79279e5c86f6ac47'
),
(
    'image-colors-blue',
    'image/colors/blue.svg',
    'HOMEMADE',
    'handmade-svg',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    timestamptz '2026-12-03T07:03:00Z',
    'image/svg+xml',
    1037,
    'c466b53e14c9fe4e85fdeddf6535779d72a1d9fafd5b147c818cd829de36ce66'
),
(
    'image-colors-yellow',
    'image/colors/yellow.svg',
    'HOMEMADE',
    'handmade-svg',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    timestamptz '2026-12-03T07:03:00Z',
    'image/svg+xml',
    1158,
    'dc215d000ff56c8f0f0b70fe6ff190ccb9329429e278c45c15ee5a0fcea30873'
),
(
    'image-colors-green',
    'image/colors/green.svg',
    'HOMEMADE',
    'handmade-svg',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    timestamptz '2026-12-03T07:03:00Z',
    'image/svg+xml',
    955,
    'e3fa784802f0695e0ecdae09c4770c252e88cb65173c09a96bfaf41b53344dd6'
),
(
    'image-colors-black',
    'image/colors/black.svg',
    'HOMEMADE',
    'handmade-svg',
    NULL, NULL, NULL, NULL, NULL, NULL, NULL,
    timestamptz '2026-12-03T07:03:00Z',
    'image/svg+xml',
    956,
    'ad10755f357f24b883893ba3e1ec5e5291f63946e15a0d896e6372b11f41dbd3'
),
(
    'audio-colors-red',
    'audio/colors/red-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$red$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    22476,
    '9a2988fbae38738f530d26c3371138c47a8ffed50d3e5de64a5ca6a6ff4469e1'
),
(
    'audio-colors-blue',
    'audio/colors/blue-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$blue$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    21536,
    '5c57fac7c82aa482e9820ceb595e18d16657ba9df9dfb2e2dccd674f98873154'
),
(
    'audio-colors-yellow',
    'audio/colors/yellow-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$yellow$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    22792,
    'c3b513635f47ef0a0433238a1493c6109ca8bcf345d7359dee8733bca32ed4b3'
),
(
    'audio-colors-green',
    'audio/colors/green-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$green$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    22164,
    'c3f481256d06a2a6f847ab975a6873c68c769fde5494db8dda1192c790d2ef6b'
),
(
    'audio-colors-black',
    'audio/colors/black-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$black$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    21851,
    'e74ac769447ae9948e6a2f329c4524b433e7d4a1e20c0d0a158d84ad19e0ee7e'
),
(
    'audio-colors-it-is-red',
    'audio/colors/it-is-red-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$It is red.$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    45053,
    'f07edca3670e3c3c5f788abdeda06ee5aa7fecd67a06cb8f34640f5f86931672'
),
(
    'audio-colors-it-is-blue',
    'audio/colors/it-is-blue-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$It is blue.$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    44113,
    'f039f6b32a63c44247125955a13e2027b8bccddbcda93fe37e5b51ef12e57e7b'
),
(
    'audio-colors-i-like-yellow',
    'audio/colors/i-like-yellow-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$I like yellow.$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    46937,
    '25cbe3b56d735e307213a1e6084fd4b574ae3f4a7516be6c47c2a637d642d3d2'
),
(
    'audio-colors-i-see-green',
    'audio/colors/i-see-green-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$I see green.$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    45368,
    '08656c55e79c0e5a7c8ae78e930808f6be8b409a6cb3895985a24575a4a9ccdc'
),
(
    'audio-colors-it-is-black',
    'audio/colors/it-is-black-v1.mp3',
    'OFFLINE_TTS',
    $txt$eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1$txt$,
    'en-us+m3',
    'clear-warm',
    0.80, 600, 900, 400,
    $txt$It is black.$txt$,
    timestamptz '2026-12-03T07:05:05Z',
    'audio/mpeg',
    44741,
    '4c254766024266b86bb885f847ed3baa99799e190d7cf4ba63065a975bc8778a'
);

INSERT INTO lexeme (lexeme_id, theme_id, english, chinese) VALUES
    ('lexeme-red', 'theme-colors', 'red', $txt$红色$txt$),
    ('lexeme-blue', 'theme-colors', 'blue', $txt$蓝色$txt$),
    ('lexeme-yellow', 'theme-colors', 'yellow', $txt$黄色$txt$),
    ('lexeme-green', 'theme-colors', 'green', $txt$绿色$txt$),
    ('lexeme-black', 'theme-colors', 'black', $txt$黑色$txt$);

INSERT INTO lesson (lesson_id, version, theme_id)
VALUES ('colors-001', 1, 'theme-colors');

INSERT INTO lesson_step (
    lesson_id, lesson_version, step_id, step_type, sort_order, required_for_first_task, definition_json
) VALUES
    ('colors-001', 1, 'step-listen', 'LISTEN', 1, true, '{"lexemeIds": ["lexeme-red", "lexeme-blue", "lexeme-yellow", "lexeme-green", "lexeme-black"]}'::jsonb),
    ('colors-001', 1, 'step-speak', 'SPEAK', 2, true, '{"sentenceIds": ["sent-it-is-red", "sent-it-is-blue", "sent-i-like-yellow", "sent-i-see-green", "sent-it-is-black"]}'::jsonb),
    ('colors-001', 1, 'step-recognize', 'RECOGNIZE', 3, true, '{"questions": [{"questionId": "q-red", "correctLexemeId": "lexeme-red", "optionIds": ["opt-red", "opt-blue"]}, {"questionId": "q-blue", "correctLexemeId": "lexeme-blue", "optionIds": ["opt-blue", "opt-yellow", "opt-green"]}, {"questionId": "q-yellow", "correctLexemeId": "lexeme-yellow", "optionIds": ["opt-yellow", "opt-red"]}, {"questionId": "q-green", "correctLexemeId": "lexeme-green", "optionIds": ["opt-green", "opt-black", "opt-blue"]}, {"questionId": "q-black", "correctLexemeId": "lexeme-black", "optionIds": ["opt-black", "opt-yellow"]}]}'::jsonb),
    ('colors-001', 1, 'step-read', 'READ', 4, false, '{"sentenceIds": ["sent-it-is-red", "sent-it-is-blue", "sent-i-like-yellow", "sent-i-see-green", "sent-it-is-black"]}'::jsonb);

INSERT INTO lesson_lexeme (
    lesson_id, lesson_version, lexeme_id, image_asset_id, audio_asset_id, sort_order
) VALUES
    ('colors-001', 1, 'lexeme-red', 'image-colors-red', 'audio-colors-red', 1),
    ('colors-001', 1, 'lexeme-blue', 'image-colors-blue', 'audio-colors-blue', 2),
    ('colors-001', 1, 'lexeme-yellow', 'image-colors-yellow', 'audio-colors-yellow', 3),
    ('colors-001', 1, 'lexeme-green', 'image-colors-green', 'audio-colors-green', 4),
    ('colors-001', 1, 'lexeme-black', 'image-colors-black', 'audio-colors-black', 5);

INSERT INTO lesson_sentence (
    lesson_id, lesson_version, sentence_id, english, chinese, audio_asset_id, sort_order
) VALUES
    ('colors-001', 1, 'sent-it-is-red', $txt$It is red.$txt$, $txt$它是红色的。$txt$, 'audio-colors-it-is-red', 1),
    ('colors-001', 1, 'sent-it-is-blue', $txt$It is blue.$txt$, $txt$它是蓝色的。$txt$, 'audio-colors-it-is-blue', 2),
    ('colors-001', 1, 'sent-i-like-yellow', $txt$I like yellow.$txt$, $txt$我喜欢黄色。$txt$, 'audio-colors-i-like-yellow', 3),
    ('colors-001', 1, 'sent-i-see-green', $txt$I see green.$txt$, $txt$我看见绿色。$txt$, 'audio-colors-i-see-green', 4),
    ('colors-001', 1, 'sent-it-is-black', $txt$It is black.$txt$, $txt$它是黑色的。$txt$, 'audio-colors-it-is-black', 5);

INSERT INTO lesson_step_sentence (
    lesson_id, lesson_version, step_id, sentence_id, sort_order
) VALUES
    ('colors-001', 1, 'step-speak', 'sent-it-is-red', 1),
    ('colors-001', 1, 'step-speak', 'sent-it-is-blue', 2),
    ('colors-001', 1, 'step-speak', 'sent-i-like-yellow', 3),
    ('colors-001', 1, 'step-speak', 'sent-i-see-green', 4),
    ('colors-001', 1, 'step-speak', 'sent-it-is-black', 5),
    ('colors-001', 1, 'step-read', 'sent-it-is-red', 1),
    ('colors-001', 1, 'step-read', 'sent-it-is-blue', 2),
    ('colors-001', 1, 'step-read', 'sent-i-like-yellow', 3),
    ('colors-001', 1, 'step-read', 'sent-i-see-green', 4),
    ('colors-001', 1, 'step-read', 'sent-it-is-black', 5);

INSERT INTO lesson_option (lesson_id, lesson_version, option_id, lexeme_id) VALUES
    ('colors-001', 1, 'opt-red', 'lexeme-red'),
    ('colors-001', 1, 'opt-blue', 'lexeme-blue'),
    ('colors-001', 1, 'opt-yellow', 'lexeme-yellow'),
    ('colors-001', 1, 'opt-green', 'lexeme-green'),
    ('colors-001', 1, 'opt-black', 'lexeme-black');

INSERT INTO lesson_question (
    lesson_id, lesson_version, question_id, step_id, correct_lexeme_id, sort_order
) VALUES
    ('colors-001', 1, 'q-red', 'step-recognize', 'lexeme-red', 1),
    ('colors-001', 1, 'q-blue', 'step-recognize', 'lexeme-blue', 2),
    ('colors-001', 1, 'q-yellow', 'step-recognize', 'lexeme-yellow', 3),
    ('colors-001', 1, 'q-green', 'step-recognize', 'lexeme-green', 4),
    ('colors-001', 1, 'q-black', 'step-recognize', 'lexeme-black', 5);

INSERT INTO lesson_question_option (
    lesson_id, lesson_version, question_id, option_id, sort_order
) VALUES
    ('colors-001', 1, 'q-red', 'opt-red', 1),
    ('colors-001', 1, 'q-red', 'opt-blue', 2),
    ('colors-001', 1, 'q-blue', 'opt-blue', 1),
    ('colors-001', 1, 'q-blue', 'opt-yellow', 2),
    ('colors-001', 1, 'q-blue', 'opt-green', 3),
    ('colors-001', 1, 'q-yellow', 'opt-yellow', 1),
    ('colors-001', 1, 'q-yellow', 'opt-red', 2),
    ('colors-001', 1, 'q-green', 'opt-green', 1),
    ('colors-001', 1, 'q-green', 'opt-black', 2),
    ('colors-001', 1, 'q-green', 'opt-blue', 3),
    ('colors-001', 1, 'q-black', 'opt-black', 1),
    ('colors-001', 1, 'q-black', 'opt-yellow', 2);

INSERT INTO content_pack (pack_id, pack_version, lesson_id, lesson_version, min_app_version)
VALUES ('colors-l0', 1, 'colors-001', 1, '0.0.0');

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
WHERE pack.pack_id = 'colors-l0' AND pack.pack_version = 1;
