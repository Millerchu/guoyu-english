# 数字课示范音频清单

用途：数字课 `numbers-001` 版本 1 的十个单词和五个句子。`storage_key` 是相对 `media-samples/` 的路径，也是以后写入 `media_asset.storage_key` 的值。本文件和同目录的 `metadata.json` 由同一次生成写出，不要手改哈希、字节数或原文。

这些文件是离线合成的示范音，音质不像人声，不是真人录音，也不是已审过的正式教材音。

默认语速 0.80，并在词与词之间留出停顿，是为了让幼儿园大班的孩子听清并跟着说。说明见 `media-samples/README.md`。

停顿已经写进每个 mp3：开头是开口前的静音，句子里的单词之间是词间静音，结尾留给孩子跟读。播放时按原速即可，不要再把语速乘一次 0.80，也不要再叠一段同样的静音。

## 生成参数

| 字段 | 值 |
| --- | --- |
| generated_at | 2026-12-03T08:43:18Z |
| provider | offline |
| source | OFFLINE_TTS |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| voice | en-us+m3 |
| voice_requested | （空） |
| speech_rate | 0.80 |
| style | clear-warm |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| config_file | {"pauseAfterPromptMs": 400, "pauseBetweenSentencesMs": 900, "pauseBetweenWordsMs": 600, "speechRate": 0.8, "style": "clear-warm", "voice": ""} |

## 文件

### audio/numbers/one-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/one-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-one |
| sentence_id | （无） |
| source_text | one |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 22162 |
| sha256 | c5c1a6b8eef9d11cf38b0ca07b7c21aa60217300b974b7449aae4d5ccb91306d |
| duration_ms | 1802 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["one"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-one |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/two-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/two-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-two |
| sentence_id | （无） |
| source_text | two |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 21222 |
| sha256 | 77a165e3a182fd64e29e69d5344d4ef7e4264f70980d31a51c260aa2590fac27 |
| duration_ms | 1724 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["two"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-two |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/three-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/three-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-three |
| sentence_id | （无） |
| source_text | three |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 21851 |
| sha256 | c7671773584476e77e6ae0e5c0cb3b320c801659f1c6fd376adfcb4d8d217fe4 |
| duration_ms | 1776 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["three"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-three |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/four-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/four-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-four |
| sentence_id | （无） |
| source_text | four |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 22163 |
| sha256 | c4987e47c2c72a6f7d2077da4e72e1299ed5c8d097d466ec4a765462f113699d |
| duration_ms | 1802 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["four"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-four |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/five-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/five-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-five |
| sentence_id | （无） |
| source_text | five |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 23417 |
| sha256 | f5d31f138016df2d8cc9584f836ecaf44126ee7530ed96f456ae093e4030ff8d |
| duration_ms | 1907 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["five"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-five |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/six-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/six-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-six |
| sentence_id | （无） |
| source_text | six |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 23103 |
| sha256 | 224123bffe576d7b03d77a197f980bed470258e77f2529106145bea5b480109f |
| duration_ms | 1881 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["six"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-six |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/seven-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/seven-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-seven |
| sentence_id | （无） |
| source_text | seven |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 23732 |
| sha256 | bb834b70abd9c17f84058e5ca08322344a723412c160d0ebb8d9b403c18f9b79 |
| duration_ms | 1933 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["seven"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-seven |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/eight-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/eight-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-eight |
| sentence_id | （无） |
| source_text | eight |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 21224 |
| sha256 | 95866b749810fd1d083fecd1002b28a4ea2c073ad3feba3f4b7e0787a72da120 |
| duration_ms | 1724 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["eight"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-eight |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/nine-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/nine-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-nine |
| sentence_id | （无） |
| source_text | nine |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 23104 |
| sha256 | 8860a231a01fa4671540e20007eeb91d7442b76559253b85589b5fddf783bd0d |
| duration_ms | 1881 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["nine"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-nine |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/ten-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/ten-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-ten |
| sentence_id | （无） |
| source_text | ten |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 22162 |
| sha256 | 8ab59e77838118f4016681567fb08cc9bf9684ee856d3269c0f0763e66a5898f |
| duration_ms | 1802 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["ten"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课听一听、认一认，lexeme-ten |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/i-see-one-dot-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/i-see-one-dot-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-one-dot |
| source_text | I see one dot. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 57282 |
| sha256 | 37cbb3088a9ce81f3698e86828570b19b5b14913a3629ba1f1420d2c0a9154ba |
| duration_ms | 4728 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["I", "see", "one", "dot."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课跟我说、读一句，sent-i-see-one-dot |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/i-see-two-dots-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/i-see-two-dots-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-two-dots |
| source_text | I see two dots. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 57596 |
| sha256 | 8f1b04de7715217e3ce72930d6d3e5839af8f0712780da2c62104fbc455b039f |
| duration_ms | 4754 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["I", "see", "two", "dots."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课跟我说、读一句，sent-i-see-two-dots |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/i-see-four-dots-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/i-see-four-dots-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-four-dots |
| source_text | I see four dots. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 58851 |
| sha256 | 9d09dca41670cd4a32d0dfe155f6b7b445ca6e560e5e0a9afcd64e57213bd35d |
| duration_ms | 4859 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["I", "see", "four", "dots."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课跟我说、读一句，sent-i-see-four-dots |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/i-see-six-dots-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/i-see-six-dots-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-six-dots |
| source_text | I see six dots. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 59477 |
| sha256 | e29d0c681a80754d6e778eb80430628354b012138bae50dc52672f05adb28980 |
| duration_ms | 4911 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["I", "see", "six", "dots."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课跟我说、读一句，sent-i-see-six-dots |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/numbers/i-see-ten-dots-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/i-see-ten-dots-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-ten-dots |
| source_text | I see ten dots. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | espeak-ng 1.52.0 + ffmpeg 7.1.5-0+deb13u1 |
| generated_at | 2026-12-03T08:43:18Z |
| mime | audio/mpeg |
| size_bytes | 58850 |
| sha256 | a78ecd9ac3ed561f854ba87a56dae1fc6886ff8c8ed04c8744617e81b2dad957 |
| duration_ms | 4859 |
| engine_parameters | {"adapter": "espeak-ng", "amplitude": 100, "espeak_tokens": ["I", "see", "ten", "dots."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 数字课跟我说、读一句，sent-i-see-ten-dots |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

机器可读副本：`audio/numbers/metadata.json`。字段用 `speech_rate`、`source_text`、`generated_at` 这些名称，方便以后抄进 `media_asset`，不另起一套。
