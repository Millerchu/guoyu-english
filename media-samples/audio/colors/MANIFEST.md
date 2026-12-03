# 颜色课示范音频清单

用途：颜色课 `colors-001` 版本 1 的五个单词和五个句子。`storage_key` 是相对 `media-samples/` 的路径，也是写入 `media_asset.storage_key` 的值。本文件和同目录的 `metadata.json` 由同一次生成写出，不要手改哈希、字节数或原文。

这些文件是离线合成的示范音，音质不像人声，不是真人录音，也不是已审过的正式教材音。

默认语速 0.80，并在词与词之间留出停顿，是为了让幼儿园大班的孩子听清并跟着说。说明见 `media-samples/README.md`。

停顿已经写进每个 mp3：开头是开口前的静音，句子里的单词之间是词间静音，结尾留给孩子跟读。播放时按原速即可，不要再把语速乘一次 0.80，也不要再叠一段同样的静音。

## 生成参数

| 字段 | 值 |
| --- | --- |
| generated_at | 2026-12-03T07:05:05Z |
| provider | offline |
| source | OFFLINE_TTS |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| voice | en-us+m3 |
| voice_requested | （空） |
| speech_rate | 0.80 |
| style | clear-warm |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| config_file | {"pauseAfterPromptMs": 400, "pauseBetweenSentencesMs": 900, "pauseBetweenWordsMs": 600, "speechRate": 0.8, "style": "clear-warm", "voice": ""} |

## 文件

### audio/colors/red-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/red-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-red |
| sentence_id | （无） |
| source_text | red |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 22476 |
| sha256 | 9a2988fbae38738f530d26c3371138c47a8ffed50d3e5de64a5ca6a6ff4469e1 |
| duration_ms | 1830 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["red"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课听一听、认一认，lexeme-red |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/blue-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/blue-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-blue |
| sentence_id | （无） |
| source_text | blue |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 21536 |
| sha256 | 5c57fac7c82aa482e9820ceb595e18d16657ba9df9dfb2e2dccd674f98873154 |
| duration_ms | 1750 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["blue"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课听一听、认一认，lexeme-blue |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/yellow-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/yellow-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-yellow |
| sentence_id | （无） |
| source_text | yellow |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 22792 |
| sha256 | c3b513635f47ef0a0433238a1493c6109ca8bcf345d7359dee8733bca32ed4b3 |
| duration_ms | 1850 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["yellow"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课听一听、认一认，lexeme-yellow |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/green-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/green-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-green |
| sentence_id | （无） |
| source_text | green |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 22164 |
| sha256 | c3f481256d06a2a6f847ab975a6873c68c769fde5494db8dda1192c790d2ef6b |
| duration_ms | 1800 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["green"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课听一听、认一认，lexeme-green |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/black-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/black-v1.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-black |
| sentence_id | （无） |
| source_text | black |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 21851 |
| sha256 | e74ac769447ae9948e6a2f329c4524b433e7d4a1e20c0d0a158d84ad19e0ee7e |
| duration_ms | 1780 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["black"], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课听一听、认一认，lexeme-black |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/it-is-red-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/it-is-red-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-it-is-red |
| source_text | It is red. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 45053 |
| sha256 | f07edca3670e3c3c5f788abdeda06ee5aa7fecd67a06cb8f34640f5f86931672 |
| duration_ms | 3710 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["It", "is", "red."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课跟我说、读一句，sent-it-is-red |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/it-is-blue-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/it-is-blue-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-it-is-blue |
| source_text | It is blue. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 44113 |
| sha256 | f039f6b32a63c44247125955a13e2027b8bccddbcda93fe37e5b51ef12e57e7b |
| duration_ms | 3630 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["It", "is", "blue."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课跟我说、读一句，sent-it-is-blue |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/i-like-yellow-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/i-like-yellow-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-like-yellow |
| source_text | I like yellow. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 46937 |
| sha256 | 25cbe3b56d735e307213a1e6084fd4b574ae3f4a7516be6c47c2a637d642d3d2 |
| duration_ms | 3870 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["I", "like", "yellow."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课跟我说、读一句，sent-i-like-yellow |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/i-see-green-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/i-see-green-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-green |
| source_text | I see green. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 45368 |
| sha256 | 08656c55e79c0e5a7c8ae78e930808f6be8b409a6cb3895985a24575a4a9ccdc |
| duration_ms | 3740 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["I", "see", "green."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课跟我说、读一句，sent-i-see-green |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

### audio/colors/it-is-black-v1.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/it-is-black-v1.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-it-is-black |
| source_text | It is black. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | en-us+m3 |
| pause_between_words_ms | 600 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | eSpeak NG (Echogarden Emscripten 0.3.5) + ffmpeg 4.3.1 |
| generated_at | 2026-12-03T07:05:05Z |
| mime | audio/mpeg |
| size_bytes | 44741 |
| sha256 | 4c254766024266b86bb885f847ed3baa99799e190d7cf4ba63065a975bc8778a |
| duration_ms | 3680 |
| engine_parameters | {"adapter": "@echogarden/espeak-ng-emscripten", "amplitude": 100, "espeak_tokens": ["It", "is", "black."], "pauses_applied_by": "tool", "pitch": 42, "sample_rate_hz": 22050, "speech_rate": 0.8, "speech_rate_applied": true, "speed_basis_wpm": 175, "speed_wpm": 140, "voice": "en-us+m3"} |
| license | 合成示范音。生成程序 eSpeak NG 为 GPL-3.0，本仓库不包含其源码。音频是程序输出，不是真人录音，没有单独的教材授权。 |
| attribution | 不要把合成音写成真人录音或官方教材音。工具名称见 tool。 |
| credential | 无。生成时不把 API Key 写入清单。 |
| version | 1 |
| purpose | 颜色课跟我说、读一句，sent-it-is-black |
| warning | 离线合成音，音质不像人声，不是真人录音，也不是正式教材录音。 |

机器可读副本：`audio/colors/metadata.json`。字段用 `speech_rate`、`source_text`、`generated_at` 这些名称，与 `media_asset` 对齐，不另起一套。
