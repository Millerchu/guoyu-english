# 动物课示范音频清单（v2 · Kokoro 神经语音）

用途：动物课 `animals-001` 版本 2（资源包 `animals-l0` v2）的五个单词和五个句子。本文件与同目录 `metadata.json` 由生成脚本同次写出。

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

### audio/animals/v2/cat-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/cat-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-cat |
| sentence_id | （无） |
| source_text | cat |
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
| size_bytes | 22746 |
| sha256 | 6409282b8d0a7533e7a863328156e4483529d9db894f4ed816d8a02b8a4e9f9b |
| duration_ms | 1848 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课听一听、认一认，lexeme-cat |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/dog-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/dog-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-dog |
| sentence_id | （无） |
| source_text | dog |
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
| sha256 | 938c553081a749cc676e2df14b0904d2d5fbc2f32b5213bcd36c505772cc998a |
| duration_ms | 1968 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课听一听、认一认，lexeme-dog |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/rabbit-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/rabbit-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-rabbit |
| sentence_id | （无） |
| source_text | rabbit |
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
| size_bytes | 25053 |
| sha256 | e501340c4ec1ddb1bb779a8af40f7e090656e451323dede90ff64a34232f4c44 |
| duration_ms | 2040 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课听一听、认一认，lexeme-rabbit |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/bird-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/bird-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-bird |
| sentence_id | （无） |
| source_text | bird |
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
| size_bytes | 24475 |
| sha256 | e18492829ec4ef47742a988330bdab6e1f4e2d8b83245156b029e0780be6440d |
| duration_ms | 1992 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课听一听、认一认，lexeme-bird |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/fish-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/fish-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-fish |
| sentence_id | （无） |
| source_text | fish |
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
| size_bytes | 23323 |
| sha256 | 521a4f25ac147efc802bea348e4fdd5d5da8cd88068d4c8cd58fd7fde7165b68 |
| duration_ms | 1896 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课听一听、认一认，lexeme-fish |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/i-see-a-cat-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/i-see-a-cat-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-a-cat |
| source_text | I see a cat. |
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
| size_bytes | 28227 |
| sha256 | 6c02e90a56061ba5bc0ad362b2f80f5d8e509b86e851b2b89104a90bfbc3f3e1 |
| duration_ms | 2304 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课跟我说、读一句，sent-i-see-a-cat |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/i-see-a-dog-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/i-see-a-dog-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-a-dog |
| source_text | I see a dog. |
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
| size_bytes | 28227 |
| sha256 | 58ae4a07380ddb7afac2728c0f2b01148ab40e20fe5735c80e91f964c5b96c65 |
| duration_ms | 2304 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课跟我说、读一句，sent-i-see-a-dog |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/i-like-rabbits-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/i-like-rabbits-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-like-rabbits |
| source_text | I like rabbits. |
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
| size_bytes | 30246 |
| sha256 | 53fb6da717a8b166cd601be0763c959adcf3b44bb6877daf6d2a25ebc3b31147 |
| duration_ms | 2472 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课跟我说、读一句，sent-i-like-rabbits |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/its-a-dog-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/its-a-dog-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-its-a-dog |
| source_text | It's a dog. |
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
| size_bytes | 27074 |
| sha256 | c116e4a72f626dbfb376819fed2168bf45e7d52a7405f191e07d660554540c12 |
| duration_ms | 2208 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课跟我说、读一句，sent-its-a-dog |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/animals/v2/whats-this-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/animals/v2/whats-this-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-whats-this |
| source_text | What's this? |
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
| size_bytes | 26499 |
| sha256 | 9f522e585c4725e59bebd8f2e2d07dea3d029db333bd5958a0259daa93b98901 |
| duration_ms | 2160 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 动物课跟我说、读一句，sent-whats-this |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

机器可读副本：`audio/animals/v2/metadata.json`。
