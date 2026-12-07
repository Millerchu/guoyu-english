# 数字课示范音频清单（v2 · Kokoro 神经语音）

用途：数字课 `numbers-001` 版本 2（资源包 `numbers-l0` v2）的十个单词和五个句子。本文件与同目录 `metadata.json` 由生成脚本同次写出。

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

### audio/numbers/v2/one-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/one-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-one |
| sentence_id | （无） |
| source_text | one |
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
| size_bytes | 23034 |
| sha256 | 8616681b128d99e6fc3b8eb96d2840478360f1ea7391cd64645e3e017db4a349 |
| duration_ms | 1872 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-one |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/two-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/two-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-two |
| sentence_id | （无） |
| source_text | two |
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
| size_bytes | 23898 |
| sha256 | f595fcaedc64c3ee2daac9c035979676f78196419513dfa9ae50d268d42600f7 |
| duration_ms | 1944 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-two |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/three-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/three-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-three |
| sentence_id | （无） |
| source_text | three |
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
| size_bytes | 24476 |
| sha256 | 061a1ec966bc8f359954ce24ef6ebcee5a53109f6c520d57cd1fca4d52ea0b0f |
| duration_ms | 1992 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-three |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/four-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/four-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-four |
| sentence_id | （无） |
| source_text | four |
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
| size_bytes | 24187 |
| sha256 | 5d8e3664330a1c22b15dad6e04f68041b4813d90e5915d4a509930f4cb610405 |
| duration_ms | 1968 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-four |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/five-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/five-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-five |
| sentence_id | （无） |
| source_text | five |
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
| size_bytes | 24763 |
| sha256 | e5b24f283cde4a30ea9b4bec7555d6814ea613c2afbc1c09cb4c55245ac82c0b |
| duration_ms | 2016 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-five |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/six-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/six-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-six |
| sentence_id | （无） |
| source_text | six |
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
| size_bytes | 24762 |
| sha256 | d43c7fd40cfcb99ca5b6cea2d886f635d7e059d2bc5a293af5271bf3a1ec4199 |
| duration_ms | 2016 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-six |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/seven-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/seven-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-seven |
| sentence_id | （无） |
| source_text | seven |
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
| sha256 | 1eb0157a76e7857cd0750d25fafe121c86d9f187e659b85a6750b79d5e9435ab |
| duration_ms | 2040 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-seven |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/eight-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/eight-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-eight |
| sentence_id | （无） |
| source_text | eight |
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
| size_bytes | 23036 |
| sha256 | 4bf47e8e92b999e7e28ca873b48ea3f52d9b24df9617246b75e39eafb16431b9 |
| duration_ms | 1872 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-eight |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/nine-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/nine-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-nine |
| sentence_id | （无） |
| source_text | nine |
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
| size_bytes | 24187 |
| sha256 | e44f4d7218fb3c2283e013b4fec6fb2d17ece4fdc582a989d5f4e70201aa0659 |
| duration_ms | 1968 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-nine |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/ten-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/ten-v2.mp3 |
| type | 音频 |
| kind | word |
| lexeme_id | lexeme-ten |
| sentence_id | （无） |
| source_text | ten |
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
| size_bytes | 23034 |
| sha256 | 8d9a5a07c7e92fdeccd3d413c947e6628195ce472bc5d9c4f531c355b177e658 |
| duration_ms | 1872 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"carrier-sentence-gap","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课听一听、认一认，lexeme-ten |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/i-see-one-dot-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/i-see-one-dot-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-one-dot |
| source_text | I see one dot. |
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
| size_bytes | 29669 |
| sha256 | 7aedcc781c3516a18f34ca411abcea42ef2f766d91ee3213d4beab7660ba3e73 |
| duration_ms | 2424 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课跟我说、读一句，sent-i-see-one-dot |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/i-see-two-dots-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/i-see-two-dots-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-two-dots |
| source_text | I see two dots. |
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
| size_bytes | 31110 |
| sha256 | d7c9fad2ebda7050a1d1a418cf2ae19254e2e98d11b0607c58ea7fe1b3afda16 |
| duration_ms | 2544 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课跟我说、读一句，sent-i-see-two-dots |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/i-see-four-dots-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/i-see-four-dots-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-four-dots |
| source_text | I see four dots. |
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
| size_bytes | 31399 |
| sha256 | 689b65d66dc64299343e49e7fa8b6cb19a35d49a8ca9878f0a559aa2fd5df960 |
| duration_ms | 2568 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课跟我说、读一句，sent-i-see-four-dots |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/i-see-six-dots-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/i-see-six-dots-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-six-dots |
| source_text | I see six dots. |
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
| size_bytes | 31686 |
| sha256 | 8d9746934fad95bbcb82f69ca645dc4bfa96ef8822cd0fe40ff63c6863066002 |
| duration_ms | 2592 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课跟我说、读一句，sent-i-see-six-dots |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

### audio/numbers/v2/i-see-ten-dots-v2.mp3

| 字段 | 值 |
| --- | --- |
| path | audio/numbers/v2/i-see-ten-dots-v2.mp3 |
| type | 音频 |
| kind | sentence |
| lexeme_id | （无） |
| sentence_id | sent-i-see-ten-dots |
| source_text | I see ten dots. |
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
| size_bytes | 31974 |
| sha256 | 7373a8e6f58fa86cdbf1f98e4de93e7f6e6c3cccc5be580c0a81f9ab9e9dd764 |
| duration_ms | 2616 |
| engine_parameters | {"adapter":"kokoro-js","dtype":"fp32","isolation_mode":"full-sentence","model_id":"onnx-community/Kokoro-82M-v1.0-ONNX","pauses_applied_by":"tool-lead-trail-natural-prosody","sample_rate_hz":24000,"speech_rate":0.8,"speech_rate_applied":true,"voice":"af_heart"} |
| license | 离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。 |
| attribution | 按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。 |
| credential | 无。本机离线推理生成，无需云端 API Key。 |
| version | 2 |
| purpose | 数字课跟我说、读一句，sent-i-see-ten-dots |
| warning | 开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。 |

机器可读副本：`audio/numbers/v2/metadata.json`。
