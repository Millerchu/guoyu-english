# 颜色课示范音频清单（v2 · Kokoro 神经语音）

用途：颜色课 `colors-001` 版本 2（资源包 `colors-l0` v2）的五个单词和五个句子。本文件与同目录 `metadata.json` 由生成脚本同次写出。

这些文件由本机开源神经网络 TTS 模型 Kokoro-82M（`af_heart` 温暖美式女声，Apache-2.0）按 0.80 倍慢速离线合成，自然连读，不是真人录音，也不是商业教材配音。

开头预留 400 毫秒缓冲静音，整句自然慢速朗读后在末尾预留 900 毫秒跟读留白。播放端按原速播放即可，无需二次降速或叠加静音。

## 生成参数

| 字段 | 值 |
| --- | --- |
| generated_at | 2026-12-07T08:44:01Z |
| provider | kokoro-local |
| source | OFFLINE_TTS |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| voice | af_heart |
| voice_requested | af_heart |
| speech_rate | 0.80 |
| style | clear-warm |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |

## 文件

### audio/colors/v2/red-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/red-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-red |
| sentence_id | （无） |
| source_text | red |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 22745 |
| sha256 | 03652b49f0cb871d3d9af20e81efe07d4f821977df8b81a440de933a67c88c04 |
| duration_ms | 1848 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课听一听、认一认，lexeme-red |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/blue-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/blue-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-blue |
| sentence_id | （无） |
| source_text | blue |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 24186 |
| sha256 | 7639f3481a2b9f9625be11fa5ca1331927d2813542e986d43df2bc53cfe8bf2a |
| duration_ms | 1968 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课听一听、认一认，lexeme-blue |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/yellow-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/yellow-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-yellow |
| sentence_id | （无） |
| source_text | yellow |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 25052 |
| sha256 | 7e8fca4498e5d812463b5b8c852c68e2fdb1aa26f1022ba5f5a41bd3e6df6185 |
| duration_ms | 2040 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课听一听、认一认，lexeme-yellow |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/green-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/green-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-green |
| sentence_id | （无） |
| source_text | green |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 25339 |
| sha256 | ccabc3bc0b8e945c6397e18b245b4545045213dcc782c1bb4c2d20ef0ba1f525 |
| duration_ms | 2064 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课听一听、认一认，lexeme-green |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/black-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/black-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-black |
| sentence_id | （无） |
| source_text | black |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 23611 |
| sha256 | cbd89c36b684f4ba64fd8c0dff5ad6c3df8a92da0d490e174a5fa071bf6fd965 |
| duration_ms | 1920 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课听一听、认一认，lexeme-black |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/it-is-red-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/it-is-red-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-it-is-red |
| source_text | It is red. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 26496 |
| sha256 | d3bcfd7b24b2ed9613c3f531012384e57f7cb1198facc7760e70e42e352f99e2 |
| duration_ms | 2160 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课跟我说、读一句，sent-it-is-red |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/it-is-blue-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/it-is-blue-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-it-is-blue |
| source_text | It is blue. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 27649 |
| sha256 | 2e04cc5cdb2df912260faa65cd49a9ca0b426a9f743261e768e4393eac832b17 |
| duration_ms | 2256 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课跟我说、读一句，sent-it-is-blue |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/i-like-yellow-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/i-like-yellow-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-like-yellow |
| source_text | I like yellow. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 28804 |
| sha256 | 17586562f7020e7fbcbac3730c890bb8ce130a02d2eb00c154354d2d08d2de5a |
| duration_ms | 2352 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课跟我说、读一句，sent-i-like-yellow |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/i-see-green-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/i-see-green-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-green |
| source_text | I see green. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 28802 |
| sha256 | cd884ed5658d8dab6d5e8dd69592418f16684d452853b2aba81e79b7d16aba78 |
| duration_ms | 2352 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课跟我说、读一句，sent-i-see-green |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/colors/v2/it-is-black-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/colors/v2/it-is-black-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-it-is-black |
| source_text | It is black. |
| source | OFFLINE_TTS |
| speech_rate | 0.80 |
| style | clear-warm |
| voice | af_heart |
| pause_between_words_ms | 0 |
| pause_between_sentences_ms | 900 |
| pause_after_prompt_ms | 400 |
| tool | Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg 6.1.1-essentials_build-www.gyan.dev |
| generated_at | 2026-12-07T08:44:01Z |
| mime | audio/mpeg |
| size_bytes | 27650 |
| sha256 | c9f190ec429477b36689aab5058377d1d0ffff8bf4bbd9a8f5944344b89280eb |
| duration_ms | 2256 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 颜色课跟我说、读一句，sent-it-is-black |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

机器可读副本：`audio/colors/v2/metadata.json`。
