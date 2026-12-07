-- V13: 开源神经网络 TTS（Kokoro-82M v1.0, af_heart, Apache-2.0）v2 示范音频与版本化课程、资源包、绘本、自然拼读发布。
-- 保持全部 v1 媒体、课版本、资源包、已冻结每日任务快照与历史学习账本不可变。

INSERT INTO media_asset (
    asset_id, storage_key, source, tool, voice, style, speech_rate,
    pause_between_words_ms, pause_between_sentences_ms, pause_after_prompt_ms,
    source_text, generated_at, mime, size_bytes, sha256
) VALUES
    ('audio-animals-v2-cat', 'audio/animals/v2/cat-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'cat', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 22746, '6409282b8d0a7533e7a863328156e4483529d9db894f4ed816d8a02b8a4e9f9b'),
    ('audio-animals-v2-dog', 'audio/animals/v2/dog-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'dog', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24186, '938c553081a749cc676e2df14b0904d2d5fbc2f32b5213bcd36c505772cc998a'),
    ('audio-animals-v2-rabbit', 'audio/animals/v2/rabbit-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'rabbit', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 25053, 'e501340c4ec1ddb1bb779a8af40f7e090656e451323dede90ff64a34232f4c44'),
    ('audio-animals-v2-bird', 'audio/animals/v2/bird-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'bird', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24475, 'e18492829ec4ef47742a988330bdab6e1f4e2d8b83245156b029e0780be6440d'),
    ('audio-animals-v2-fish', 'audio/animals/v2/fish-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'fish', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 23323, '521a4f25ac147efc802bea348e4fdd5d5da8cd88068d4c8cd58fd7fde7165b68'),
    ('audio-animals-v2-i-see-a-cat', 'audio/animals/v2/i-see-a-cat-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see a cat.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 28227, '6c02e90a56061ba5bc0ad362b2f80f5d8e509b86e851b2b89104a90bfbc3f3e1'),
    ('audio-animals-v2-i-see-a-dog', 'audio/animals/v2/i-see-a-dog-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see a dog.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 28227, '58ae4a07380ddb7afac2728c0f2b01148ab40e20fe5735c80e91f964c5b96c65'),
    ('audio-animals-v2-i-like-rabbits', 'audio/animals/v2/i-like-rabbits-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I like rabbits.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 30246, '53fb6da717a8b166cd601be0763c959adcf3b44bb6877daf6d2a25ebc3b31147'),
    ('audio-animals-v2-its-a-dog', 'audio/animals/v2/its-a-dog-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'It''s a dog.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 27074, 'c116e4a72f626dbfb376819fed2168bf45e7d52a7405f191e07d660554540c12'),
    ('audio-animals-v2-whats-this', 'audio/animals/v2/whats-this-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'What''s this?', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 26499, '9f522e585c4725e59bebd8f2e2d07dea3d029db333bd5958a0259daa93b98901'),
    ('audio-colors-v2-red', 'audio/colors/v2/red-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'red', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 22745, '03652b49f0cb871d3d9af20e81efe07d4f821977df8b81a440de933a67c88c04'),
    ('audio-colors-v2-blue', 'audio/colors/v2/blue-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'blue', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24186, '7639f3481a2b9f9625be11fa5ca1331927d2813542e986d43df2bc53cfe8bf2a'),
    ('audio-colors-v2-yellow', 'audio/colors/v2/yellow-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'yellow', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 25052, '7e8fca4498e5d812463b5b8c852c68e2fdb1aa26f1022ba5f5a41bd3e6df6185'),
    ('audio-colors-v2-green', 'audio/colors/v2/green-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'green', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 25339, 'ccabc3bc0b8e945c6397e18b245b4545045213dcc782c1bb4c2d20ef0ba1f525'),
    ('audio-colors-v2-black', 'audio/colors/v2/black-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'black', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 23611, 'cbd89c36b684f4ba64fd8c0dff5ad6c3df8a92da0d490e174a5fa071bf6fd965'),
    ('audio-colors-v2-it-is-red', 'audio/colors/v2/it-is-red-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'It is red.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 26496, 'd3bcfd7b24b2ed9613c3f531012384e57f7cb1198facc7760e70e42e352f99e2'),
    ('audio-colors-v2-it-is-blue', 'audio/colors/v2/it-is-blue-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'It is blue.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 27649, '2e04cc5cdb2df912260faa65cd49a9ca0b426a9f743261e768e4393eac832b17'),
    ('audio-colors-v2-i-like-yellow', 'audio/colors/v2/i-like-yellow-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I like yellow.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 28804, '17586562f7020e7fbcbac3730c890bb8ce130a02d2eb00c154354d2d08d2de5a'),
    ('audio-colors-v2-i-see-green', 'audio/colors/v2/i-see-green-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see green.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 28802, 'cd884ed5658d8dab6d5e8dd69592418f16684d452853b2aba81e79b7d16aba78'),
    ('audio-colors-v2-it-is-black', 'audio/colors/v2/it-is-black-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'It is black.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 27650, 'c9f190ec429477b36689aab5058377d1d0ffff8bf4bbd9a8f5944344b89280eb'),
    ('audio-numbers-v2-one', 'audio/numbers/v2/one-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'one', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 23034, '8616681b128d99e6fc3b8eb96d2840478360f1ea7391cd64645e3e017db4a349'),
    ('audio-numbers-v2-two', 'audio/numbers/v2/two-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'two', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 23898, 'f595fcaedc64c3ee2daac9c035979676f78196419513dfa9ae50d268d42600f7'),
    ('audio-numbers-v2-three', 'audio/numbers/v2/three-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'three', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24476, '061a1ec966bc8f359954ce24ef6ebcee5a53109f6c520d57cd1fca4d52ea0b0f'),
    ('audio-numbers-v2-four', 'audio/numbers/v2/four-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'four', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24187, '5d8e3664330a1c22b15dad6e04f68041b4813d90e5915d4a509930f4cb610405'),
    ('audio-numbers-v2-five', 'audio/numbers/v2/five-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'five', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24763, 'e5b24f283cde4a30ea9b4bec7555d6814ea613c2afbc1c09cb4c55245ac82c0b'),
    ('audio-numbers-v2-six', 'audio/numbers/v2/six-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'six', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24762, 'd43c7fd40cfcb99ca5b6cea2d886f635d7e059d2bc5a293af5271bf3a1ec4199'),
    ('audio-numbers-v2-seven', 'audio/numbers/v2/seven-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'seven', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 25052, '1eb0157a76e7857cd0750d25fafe121c86d9f187e659b85a6750b79d5e9435ab'),
    ('audio-numbers-v2-eight', 'audio/numbers/v2/eight-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'eight', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 23036, '4bf47e8e92b999e7e28ca873b48ea3f52d9b24df9617246b75e39eafb16431b9'),
    ('audio-numbers-v2-nine', 'audio/numbers/v2/nine-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'nine', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 24187, 'e44f4d7218fb3c2283e013b4fec6fb2d17ece4fdc582a989d5f4e70201aa0659'),
    ('audio-numbers-v2-ten', 'audio/numbers/v2/ten-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'ten', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 23034, '8d9a5a07c7e92fdeccd3d413c947e6628195ce472bc5d9c4f531c355b177e658'),
    ('audio-numbers-v2-i-see-one-dot', 'audio/numbers/v2/i-see-one-dot-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see one dot.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 29669, '7aedcc781c3516a18f34ca411abcea42ef2f766d91ee3213d4beab7660ba3e73'),
    ('audio-numbers-v2-i-see-two-dots', 'audio/numbers/v2/i-see-two-dots-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see two dots.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 31110, 'd7c9fad2ebda7050a1d1a418cf2ae19254e2e98d11b0607c58ea7fe1b3afda16'),
    ('audio-numbers-v2-i-see-four-dots', 'audio/numbers/v2/i-see-four-dots-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see four dots.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 31399, '689b65d66dc64299343e49e7fa8b6cb19a35d49a8ca9878f0a559aa2fd5df960'),
    ('audio-numbers-v2-i-see-six-dots', 'audio/numbers/v2/i-see-six-dots-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see six dots.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 31686, '8d9746934fad95bbcb82f69ca645dc4bfa96ef8822cd0fe40ff63c6863066002'),
    ('audio-numbers-v2-i-see-ten-dots', 'audio/numbers/v2/i-see-ten-dots-v2.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'I see ten dots.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 31974, '7373a8e6f58fa86cdbf1f98e4de93e7f6e6c3cccc5be580c0a81f9ab9e9dd764'),
    ('catbook-v2-page-01-audio', 'book/little-cat-finds-home/v2/page-01.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'Little Cat is lost.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 32838, 'f9e8db40db363d1246c590ab6d6b2ac8beadad9afd947c584b3fccd41615b8fc'),
    ('catbook-v2-page-02-audio', 'book/little-cat-finds-home/v2/page-02.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'Little Cat sees a dog.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 35145, 'a82258075d2340003ff58ff69bdd60d0a22674f87d76824edbbb8dac60b2a880'),
    ('catbook-v2-page-03-audio', 'book/little-cat-finds-home/v2/page-03.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'Little Cat sees a duck.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 34858, 'f48cace428d5482050382d97e7e138b5fef06c9a5459eb532eab3c4841e7f12d'),
    ('catbook-v2-page-04-audio', 'book/little-cat-finds-home/v2/page-04.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'Little Cat sees a bird.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 34282, '9a46ab43f3c6cf7526cef72e2576dd559cbf51a2310cb0f2aa967b70daa606e5'),
    ('catbook-v2-page-05-audio', 'book/little-cat-finds-home/v2/page-05.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'Little Cat sees a red door.', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 37166, '3f7d4555a3f88e4cf2bd04ef9938fe352081625077225aa5919eb9e170e07bc7'),
    ('catbook-v2-page-06-audio', 'book/little-cat-finds-home/v2/page-06.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'clear-warm', 0.80, 0, 900, 400, 'Little Cat is home!', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 31686, 'b4163ee16e0c0fe47a545d0a9866a349021aa690154d808dfef6bdd3ad3d884a'),
    ('phonics-animals-v2-c', 'phonics/animals/v2/c.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'animal-phoneme-excerpt', 0.80, 0, 0, 500, 'cat', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 16110, '858fb784612b48dd1abdca5701b513091018588db9a36f131d5454fc2eeac44a'),
    ('phonics-animals-v2-d', 'phonics/animals/v2/d.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'animal-phoneme-excerpt', 0.80, 0, 0, 500, 'dog', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 15822, '6c5b7096faec4d435625794adabf49b683a2a1bd8b51ab185f07efb411286827'),
    ('phonics-animals-v2-b', 'phonics/animals/v2/b.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'animal-phoneme-excerpt', 0.80, 0, 0, 500, 'bird', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 15822, 'a7a0a052320785331323714ef8df90f19fc19f17f5a79546043460e2e4ccd43c'),
    ('phonics-animals-v2-f', 'phonics/animals/v2/f.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'animal-phoneme-excerpt', 0.80, 0, 0, 500, 'fish', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 16686, 'd2adba8f3d632118ef8610301c5a0438e68528294288eb26863c016069774312'),
    ('phonics-animals-v2-r', 'phonics/animals/v2/r.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'animal-phoneme-excerpt', 0.80, 0, 0, 500, 'rabbit', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 16686, '8a1856f05e6d1aec7bc159c24f00c9a60c25d1d139b1e1eb20e8a8e5468bf564'),
    ('phonics-animals-v2-t', 'phonics/animals/v2/t.mp3', 'OFFLINE_TTS', 'Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev', 'af_heart', 'animal-phoneme-excerpt', 0.80, 0, 0, 500, 'cat', timestamptz '2026-12-07T08:44:01Z', 'audio/mpeg', 16686, 'd49c3b4682c39b7af2c0e7d58d484c7be408f239c68990aef5d9ee6e2f12df50');

-- 发布动物课、颜色课、数字课的 version 2（复用原词条、图文结构与选项，切换至 v2 示范音频）
INSERT INTO lesson (lesson_id, version, theme_id)
SELECT lesson_id, 2, theme_id
FROM lesson
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND version = 1;

INSERT INTO lesson_step (lesson_id, lesson_version, step_id, step_type, sort_order, required_for_first_task, definition_json)
SELECT lesson_id, 2, step_id, step_type, sort_order, required_for_first_task, definition_json
FROM lesson_step
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

INSERT INTO lesson_lexeme (lesson_id, lesson_version, lexeme_id, image_asset_id, audio_asset_id, sort_order)
SELECT lesson_id, 2, lexeme_id, image_asset_id,
       regexp_replace(audio_asset_id, '^(audio-[a-z]+)-', '\1-v2-'),
       sort_order
FROM lesson_lexeme
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

INSERT INTO lesson_sentence (lesson_id, lesson_version, sentence_id, english, chinese, audio_asset_id, sort_order)
SELECT lesson_id, 2, sentence_id, english, chinese,
       regexp_replace(audio_asset_id, '^(audio-[a-z]+)-', '\1-v2-'),
       sort_order
FROM lesson_sentence
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

INSERT INTO lesson_step_sentence (lesson_id, lesson_version, step_id, sentence_id, sort_order)
SELECT lesson_id, 2, step_id, sentence_id, sort_order
FROM lesson_step_sentence
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

INSERT INTO lesson_option (lesson_id, lesson_version, option_id, lexeme_id)
SELECT lesson_id, 2, option_id, lexeme_id
FROM lesson_option
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

INSERT INTO lesson_question (lesson_id, lesson_version, question_id, step_id, correct_lexeme_id, sort_order)
SELECT lesson_id, 2, question_id, step_id, correct_lexeme_id, sort_order
FROM lesson_question
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

INSERT INTO lesson_question_option (lesson_id, lesson_version, question_id, option_id, sort_order)
SELECT lesson_id, 2, question_id, option_id, sort_order
FROM lesson_question_option
WHERE lesson_id IN ('animals-001', 'colors-001', 'numbers-001') AND lesson_version = 1;

-- 冻结三门课的 v2 资源包清单
INSERT INTO content_pack (pack_id, pack_version, lesson_id, lesson_version, min_app_version) VALUES
    ('animals-l0', 2, 'animals-001', 2, '0.0.0'),
    ('colors-l0', 2, 'colors-001', 2, '0.0.0'),
    ('numbers-l0', 2, 'numbers-001', 2, '0.0.0');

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
WHERE pack.pack_version = 2 AND pack.pack_id IN ('animals-l0', 'colors-l0', 'numbers-l0');

-- 发布《小猫找家》版本 2（复用 v1 WebP 插画，切换至 v2 点读音频与真实时长）
INSERT INTO picture_book (book_id, version, title, title_zh)
VALUES ('little-cat-finds-home', 2, 'Little Cat Finds Home', '小猫找家');

INSERT INTO book_required_item (book_id, version, page_id, item_id, page_number, image_id, audio_id, duration_ms) VALUES
    ('little-cat-finds-home', 2, 'page-01', 'line-01', 1, 'catbook-v1-page-01-image', 'catbook-v2-page-01-audio', 2688),
    ('little-cat-finds-home', 2, 'page-02', 'line-02', 2, 'catbook-v1-page-02-image', 'catbook-v2-page-02-audio', 2880),
    ('little-cat-finds-home', 2, 'page-03', 'line-03', 3, 'catbook-v1-page-03-image', 'catbook-v2-page-03-audio', 2856),
    ('little-cat-finds-home', 2, 'page-04', 'line-04', 4, 'catbook-v1-page-04-image', 'catbook-v2-page-04-audio', 2808),
    ('little-cat-finds-home', 2, 'page-05', 'line-05', 5, 'catbook-v1-page-05-image', 'catbook-v2-page-05-audio', 3048),
    ('little-cat-finds-home', 2, 'page-06', 'line-06', 6, 'catbook-v1-page-06-image', 'catbook-v2-page-06-audio', 2592);

-- 发布动物词自然拼读练习版本 2（切换至 v2 辅音示范音及 animals-001 v2 熟词音频）
INSERT INTO phonics_pack (pack_id, pack_version) VALUES ('phonics-001', 2);

INSERT INTO phonics_item (pack_id, pack_version, item_id, letter, phoneme, phoneme_position,
                          audio_asset_id, correct_option_id, sort_order) VALUES
    ('phonics-001', 2, 'letter-c', 'C', '/k/', 'INITIAL', 'phonics-animals-v2-c', 'lexeme-cat', 1),
    ('phonics-001', 2, 'letter-d', 'D', '/d/', 'INITIAL', 'phonics-animals-v2-d', 'lexeme-dog', 2),
    ('phonics-001', 2, 'letter-b', 'B', '/b/', 'INITIAL', 'phonics-animals-v2-b', 'lexeme-bird', 3),
    ('phonics-001', 2, 'letter-f', 'F', '/f/', 'INITIAL', 'phonics-animals-v2-f', 'lexeme-fish', 4),
    ('phonics-001', 2, 'letter-r', 'R', '/r/', 'INITIAL', 'phonics-animals-v2-r', 'lexeme-rabbit', 5),
    ('phonics-001', 2, 'letter-t', 'T', '/t/', 'FINAL', 'phonics-animals-v2-t', 'lexeme-cat', 6);

INSERT INTO phonics_option (pack_id, pack_version, item_id, lesson_id, lesson_version, lexeme_id, sort_order)
SELECT 'phonics-001', 2, item_id, 'animals-001', 2, lexeme_id, sort_order
FROM phonics_option
WHERE pack_id = 'phonics-001' AND pack_version = 1;
