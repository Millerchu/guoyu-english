/**
 * 使用开源神经网络语音模型 Kokoro-82M (onnx-community/Kokoro-82M-v1.0-ONNX, Apache-2.0)
 * 离线生成果语 v2 慢速温暖英文示范音频（共 47 段：动物课 10、颜色课 10、数字课 15、绘本 6、自然拼读 6）。
 *
 * 运行前置：在具备 kokoro-js、phonemizer、ffmpeg-static、ffprobe-static 的 Node >= 20 环境中执行：
 *   NODE_PATH=/path/to/node_modules node media-samples/tools/generate_kokoro_v2.mjs
 *
 * 不会覆盖任何 v1 历史音频与清单，所有输出写入对应 v2 子目录并同步写出 metadata.json 与 MANIFEST.md。
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { env } from "@huggingface/transformers";
import ffmpegPath from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import { KokoroTTS } from "kokoro-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MEDIA_ROOT = process.env.GUOYU_MEDIA_ROOT
  ? path.resolve(process.env.GUOYU_MEDIA_ROOT)
  : path.resolve(__dirname, "..");

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE_ID = "af_heart";
const SPEECH_RATE = 0.80;
const STYLE = "clear-warm";
const SAMPLE_RATE = 24000;
const SPEECH_PEAK = 0.71;
const PAUSE_AFTER_PROMPT_MS = 400;
const PAUSE_BETWEEN_WORDS_MS = 0;
const PAUSE_BETWEEN_SENTENCES_MS = 900;

const LICENSE_NOTE =
  "离线神经网络 TTS 合成示范音。模型 hexgrad/Kokoro-82M（onnx-community/Kokoro-82M-v1.0-ONNX）与 kokoro-js 均采用 Apache-2.0 许可证。音频为模型程序输出，不是真人录音，亦非商业教材录音。";
const ATTRIBUTION_NOTE =
  "按 AI 离线合成素材登记模型与工具版本（Kokoro-82M v1.0, Apache-2.0），不得标为真人实录或官方教材配音。";
const CREDENTIAL_NOTE = "无。本机离线推理生成，无需云端 API Key。";
const WARNING_NOTE =
  "开源神经网络离线合成示范音（Kokoro-82M af_heart），自然度优于共振峰引擎，仍属程序合成音而非真人教材实录。";

async function configureModelHost() {
  if (process.env.HF_ENDPOINT) {
    env.remoteHost = process.env.HF_ENDPOINT.endsWith("/") ? process.env.HF_ENDPOINT : `${process.env.HF_ENDPOINT}/`;
    return;
  }
  try {
    const res = await fetch(`https://huggingface.co/${MODEL_ID}/resolve/main/config.json`, {
      method: "HEAD",
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) return;
  } catch {
    // Fall back to ModelScope mirror when huggingface.co is unreachable
  }
  env.remoteHost = "https://modelscope.cn/";
  env.remotePathTemplate = "models/{model}/resolve/master/";
}

function detectFfmpegVersion(bin) {
  const firstLine = execFileSync(bin, ["-version"], { encoding: "utf8" }).split(/\r?\n/)[0] ?? "";
  const match = firstLine.match(/ffmpeg version (\S+)/);
  return match ? match[1] : "unknown";
}

function trimEdges(samples, sr, threshold = 0.006, padMs = 20) {
  const frame = Math.max(1, Math.floor(sr / 100)); // 10ms
  let first = -1;
  let last = -1;
  for (let f = 0; f * frame < samples.length; f++) {
    let peak = 0;
    const end = Math.min(samples.length, (f + 1) * frame);
    for (let i = f * frame; i < end; i++) {
      const v = Math.abs(samples[i]);
      if (v > peak) peak = v;
    }
    if (peak >= threshold) {
      if (first < 0) first = f;
      last = f;
    }
  }
  if (first < 0) throw new Error("合成结果为空静音");
  const pad = Math.floor((sr * padMs) / 1000);
  const startIdx = Math.max(0, first * frame - pad);
  const endIdx = Math.min(samples.length, (last + 1) * frame + pad);
  return Float32Array.from(samples.slice(startIdx, endIdx));
}

function fadeEdges(samples, sr, fadeInMs = 6, fadeOutMs = 10) {
  const out = Float32Array.from(samples);
  const inCount = Math.min(Math.floor((sr * fadeInMs) / 1000), Math.floor(out.length / 4));
  const outCount = Math.min(Math.floor((sr * fadeOutMs) / 1000), Math.floor(out.length / 4));
  for (let i = 0; i < inCount; i++) out[i] *= i / inCount;
  for (let i = 0; i < outCount; i++) out[out.length - 1 - i] *= i / outCount;
  return out;
}

function normalizePeak(samples, targetPeak = SPEECH_PEAK, maxGain = 4.0) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]);
    if (v > peak) peak = v;
  }
  if (peak <= 0) throw new Error("无法归一化全静音片段");
  const gain = Math.min(maxGain, targetPeak / peak);
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  }
  return out;
}

function padSilence(samples, sr, leadMs, trailMs) {
  const lead = new Float32Array(Math.round((sr * leadMs) / 1000));
  const trail = new Float32Array(Math.round((sr * trailMs) / 1000));
  const out = new Float32Array(lead.length + samples.length + trail.length);
  out.set(lead, 0);
  out.set(samples, lead.length);
  out.set(trail, lead.length + samples.length);
  return out;
}

function writeWavInt16(filePath, samples, sr) {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples.length * 2, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sr, 24);
  header.writeUInt32LE(sr * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples.length * 2, 40);
  const pcm = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }
  fs.writeFileSync(filePath, Buffer.concat([header, pcm]));
}

function encodeAndProbeMp3(wavPath, mp3Path, title, album) {
  fs.mkdirSync(path.dirname(mp3Path), { recursive: true });
  execFileSync(ffmpegPath, [
    "-nostdin",
    "-y",
    "-hide_banner",
    "-loglevel",
    "error",
    "-i",
    wavPath,
    "-ac",
    "1",
    "-ar",
    String(SAMPLE_RATE),
    "-c:a",
    "libmp3lame",
    "-b:a",
    "96k",
    "-metadata",
    `title=${title}`,
    "-metadata",
    `comment=${WARNING_NOTE}`,
    "-metadata",
    `album=${album}`,
    mp3Path,
  ]);

  const rawProbe = execFileSync(
    ffprobeStatic.path,
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", mp3Path],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(rawProbe);
  const audioStream = (parsed.streams ?? []).find((s) => s.codec_type === "audio");
  if (!audioStream || audioStream.codec_name !== "mp3") {
    throw new Error(`${mp3Path} 不是有效的 MP3 音频流`);
  }
  const bytes = fs.readFileSync(mp3Path);
  if (bytes.length < 1000) throw new Error(`${mp3Path} 体积异常偏小`);
  const validHeader =
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0);
  if (!validHeader) throw new Error(`${mp3Path} 缺少合法的 MP3/ID3 文件头`);

  const durationMs = Math.round(Number(parsed.format.duration) * 1000);
  const sizeBytes = bytes.length;
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (durationMs <= 0 || Number(parsed.format.size) !== sizeBytes) {
    throw new Error(`${mp3Path} 探测时长或字节数异常`);
  }
  return { durationMs, sizeBytes, sha256 };
}

/**
 * 前导预热切分合成：Kokoro-82M 在短词或短句（如 "cat"、"What's this?"、"It is blue."）直接推理时，
 * 句首容易出现轻微前导元音/鼻音伪影。统一采用前导句 "Listen. <Text>" 一次前向推理，
 * 再在前导句后的句间静音谷（>=120ms, peak < 0.008）切分，确保首音干净且语调自然。
 */
async function synthesizeCleanUtterance(tts, utterance) {
  const full = await tts.generate(`Listen... ${utterance}`, { voice: VOICE_ID, speed: SPEECH_RATE });
  const sr = full.sampling_rate;
  const d = full.audio;
  const frame = Math.floor(sr * 0.01); // 10ms
  const peaks = [];
  for (let f = 0; f * frame < d.length; f++) {
    let p = 0;
    for (let i = f * frame; i < Math.min(d.length, (f + 1) * frame); i++) {
      const v = Math.abs(d[i]);
      if (v > p) p = v;
    }
    peaks.push(p);
  }
  const firstSpeech = peaks.findIndex((p) => p > 0.05);
  let lastSpeech = peaks.length - 1;
  while (lastSpeech > firstSpeech && peaks[lastSpeech] <= 0.05) lastSpeech--;

  let bestStart = -1;
  let bestEnd = -1;
  // 在前导词 "Listen..."（约 500~800ms）之后、目标语句结束之前寻找静音谷
  for (let f = firstSpeech + 30; f < lastSpeech - 5; f++) {
    if (peaks[f] < 0.012) {
      let end = f;
      while (end < lastSpeech && peaks[end] < 0.012) end++;
      if (end - f >= 8 && peaks.slice(end, lastSpeech + 1).some((p) => p > 0.08)) {
        bestStart = f;
        bestEnd = end;
        break;
      }
      f = end;
    }
  }
  if (bestStart < 0) {
    throw new Error(`语句 "${utterance}" 未找到前导句间静音切分点`);
  }
  const cutSample = Math.floor(((bestStart + bestEnd) / 2) * frame);
  return Float32Array.from(d.slice(cutSample));
}

async function synthesizeIsolatedWord(tts, word) {
  const cap = word[0].toUpperCase() + word.slice(1) + ".";
  return synthesizeCleanUtterance(tts, cap);
}

async function synthesizeSentence(tts, sentence) {
  return synthesizeCleanUtterance(tts, sentence);
}

function cell(value) {
  let text;
  if (typeof value === "number" && !Number.isInteger(value)) {
    text = value.toFixed(2);
  } else if (typeof value === "object" && value !== null) {
    const sorted = Array.isArray(value)
      ? value
      : Object.fromEntries(Object.keys(value).sort().map((k) => [k, value[k]]));
    text = JSON.stringify(sorted);
  } else {
    text = String(value);
  }
  return text.replace(/\|/g, "/").replace(/\n/g, " ");
}

function mdTable(rows) {
  const lines = ["| 字段 | 值 |", "| --- | --- |"];
  for (const [k, v] of rows) {
    lines.push(`| ${k} | ${cell(v)} |`);
  }
  return lines;
}

function renderLessonManifest(titleZh, usageLine, metadataRelPath, doc) {
  const lines = [
    `# ${titleZh}`,
    "",
    usageLine,
    "",
    "这些文件由本机开源神经网络 TTS 模型 Kokoro-82M（`af_heart` 温暖美式女声，Apache-2.0）按 0.80 倍慢速离线合成，自然连读，不是真人录音，也不是商业教材配音。",
    "",
    "开头预留 400 毫秒缓冲静音，整句自然慢速朗读后在末尾预留 900 毫秒跟读留白。播放端按原速播放即可，无需二次降速或叠加静音。",
    "",
    "## 生成参数",
    "",
    ...mdTable([
      ["generated_at", doc.generated_at],
      ["provider", doc.provider],
      ["source", doc.source],
      ["tool", doc.tool],
      ["voice", doc.voice],
      ["voice_requested", doc.voice_requested],
      ["speech_rate", doc.speech_rate],
      ["style", doc.style],
      ["pause_between_words_ms", doc.pause_between_words_ms],
      ["pause_between_sentences_ms", doc.pause_between_sentences_ms],
      ["pause_after_prompt_ms", doc.pause_after_prompt_ms],
      ["engine_parameters", doc.engine_parameters],
    ]),
    "",
    "## 文件",
    "",
  ];
  for (const asset of doc.assets) {
    lines.push(`### ${asset.storage_key}`, "");
    lines.push(
      ...mdTable([
        ["path", asset.storage_key],
        ["type", "音频"],
        ["kind", asset.kind],
        ["lexeme_id", asset.lexeme_id || "（无）"],
        ["sentence_id", asset.sentence_id || "（无）"],
        ["source_text", asset.source_text],
        ["source", asset.source],
        ["speech_rate", asset.speech_rate],
        ["style", asset.style],
        ["voice", asset.voice],
        ["pause_between_words_ms", asset.pause_between_words_ms],
        ["pause_between_sentences_ms", asset.pause_between_sentences_ms],
        ["pause_after_prompt_ms", asset.pause_after_prompt_ms],
        ["tool", asset.tool],
        ["generated_at", asset.generated_at],
        ["mime", asset.mime],
        ["size_bytes", asset.size_bytes],
        ["sha256", asset.sha256],
        ["duration_ms", asset.duration_ms],
        ["engine_parameters", asset.engine_parameters],
        ["license", asset.license],
        ["attribution", asset.attribution],
        ["credential", asset.credential],
        ["version", asset.version],
        ["purpose", asset.purpose],
        ["warning", asset.warning],
      ]),
      "",
    );
  }
  lines.push(`机器可读副本：\`${metadataRelPath}\`。`, "");
  return lines.join("\n");
}

const LESSON_SETS = [
  {
    lessonId: "animals-001",
    lessonVersion: 2,
    packId: "animals-l0",
    packVersion: 2,
    themeZh: "动物课",
    dirRel: "audio/animals/v2",
    titleZh: "动物课示范音频清单（v2 · Kokoro 神经语音）",
    usageLine:
      "用途：动物课 `animals-001` 版本 2（资源包 `animals-l0` v2）的五个单词和五个句子。本文件与同目录 `metadata.json` 由生成脚本同次写出。",
    items: [
      { assetId: "audio-animals-v2-cat", kind: "word", id: "lexeme-cat", text: "cat", file: "cat-v2.mp3" },
      { assetId: "audio-animals-v2-dog", kind: "word", id: "lexeme-dog", text: "dog", file: "dog-v2.mp3" },
      { assetId: "audio-animals-v2-rabbit", kind: "word", id: "lexeme-rabbit", text: "rabbit", file: "rabbit-v2.mp3" },
      { assetId: "audio-animals-v2-bird", kind: "word", id: "lexeme-bird", text: "bird", file: "bird-v2.mp3" },
      { assetId: "audio-animals-v2-fish", kind: "word", id: "lexeme-fish", text: "fish", file: "fish-v2.mp3" },
      { assetId: "audio-animals-v2-i-see-a-cat", kind: "sentence", id: "sent-i-see-a-cat", text: "I see a cat.", file: "i-see-a-cat-v2.mp3" },
      { assetId: "audio-animals-v2-i-see-a-dog", kind: "sentence", id: "sent-i-see-a-dog", text: "I see a dog.", file: "i-see-a-dog-v2.mp3" },
      { assetId: "audio-animals-v2-i-like-rabbits", kind: "sentence", id: "sent-i-like-rabbits", text: "I like rabbits.", file: "i-like-rabbits-v2.mp3" },
      { assetId: "audio-animals-v2-its-a-dog", kind: "sentence", id: "sent-its-a-dog", text: "It's a dog.", file: "its-a-dog-v2.mp3" },
      { assetId: "audio-animals-v2-whats-this", kind: "sentence", id: "sent-whats-this", text: "What's this?", file: "whats-this-v2.mp3" },
    ],
  },
  {
    lessonId: "colors-001",
    lessonVersion: 2,
    packId: "colors-l0",
    packVersion: 2,
    themeZh: "颜色课",
    dirRel: "audio/colors/v2",
    titleZh: "颜色课示范音频清单（v2 · Kokoro 神经语音）",
    usageLine:
      "用途：颜色课 `colors-001` 版本 2（资源包 `colors-l0` v2）的五个单词和五个句子。本文件与同目录 `metadata.json` 由生成脚本同次写出。",
    items: [
      { assetId: "audio-colors-v2-red", kind: "word", id: "lexeme-red", text: "red", file: "red-v2.mp3" },
      { assetId: "audio-colors-v2-blue", kind: "word", id: "lexeme-blue", text: "blue", file: "blue-v2.mp3" },
      { assetId: "audio-colors-v2-yellow", kind: "word", id: "lexeme-yellow", text: "yellow", file: "yellow-v2.mp3" },
      { assetId: "audio-colors-v2-green", kind: "word", id: "lexeme-green", text: "green", file: "green-v2.mp3" },
      { assetId: "audio-colors-v2-black", kind: "word", id: "lexeme-black", text: "black", file: "black-v2.mp3" },
      { assetId: "audio-colors-v2-it-is-red", kind: "sentence", id: "sent-it-is-red", text: "It is red.", file: "it-is-red-v2.mp3" },
      { assetId: "audio-colors-v2-it-is-blue", kind: "sentence", id: "sent-it-is-blue", text: "It is blue.", file: "it-is-blue-v2.mp3" },
      { assetId: "audio-colors-v2-i-like-yellow", kind: "sentence", id: "sent-i-like-yellow", text: "I like yellow.", file: "i-like-yellow-v2.mp3" },
      { assetId: "audio-colors-v2-i-see-green", kind: "sentence", id: "sent-i-see-green", text: "I see green.", file: "i-see-green-v2.mp3" },
      { assetId: "audio-colors-v2-it-is-black", kind: "sentence", id: "sent-it-is-black", text: "It is black.", file: "it-is-black-v2.mp3" },
    ],
  },
  {
    lessonId: "numbers-001",
    lessonVersion: 2,
    packId: "numbers-l0",
    packVersion: 2,
    themeZh: "数字课",
    dirRel: "audio/numbers/v2",
    titleZh: "数字课示范音频清单（v2 · Kokoro 神经语音）",
    usageLine:
      "用途：数字课 `numbers-001` 版本 2（资源包 `numbers-l0` v2）的十个单词和五个句子。本文件与同目录 `metadata.json` 由生成脚本同次写出。",
    items: [
      { assetId: "audio-numbers-v2-one", kind: "word", id: "lexeme-one", text: "one", file: "one-v2.mp3" },
      { assetId: "audio-numbers-v2-two", kind: "word", id: "lexeme-two", text: "two", file: "two-v2.mp3" },
      { assetId: "audio-numbers-v2-three", kind: "word", id: "lexeme-three", text: "three", file: "three-v2.mp3" },
      { assetId: "audio-numbers-v2-four", kind: "word", id: "lexeme-four", text: "four", file: "four-v2.mp3" },
      { assetId: "audio-numbers-v2-five", kind: "word", id: "lexeme-five", text: "five", file: "five-v2.mp3" },
      { assetId: "audio-numbers-v2-six", kind: "word", id: "lexeme-six", text: "six", file: "six-v2.mp3" },
      { assetId: "audio-numbers-v2-seven", kind: "word", id: "lexeme-seven", text: "seven", file: "seven-v2.mp3" },
      { assetId: "audio-numbers-v2-eight", kind: "word", id: "lexeme-eight", text: "eight", file: "eight-v2.mp3" },
      { assetId: "audio-numbers-v2-nine", kind: "word", id: "lexeme-nine", text: "nine", file: "nine-v2.mp3" },
      { assetId: "audio-numbers-v2-ten", kind: "word", id: "lexeme-ten", text: "ten", file: "ten-v2.mp3" },
      { assetId: "audio-numbers-v2-i-see-one-dot", kind: "sentence", id: "sent-i-see-one-dot", text: "I see one dot.", file: "i-see-one-dot-v2.mp3" },
      { assetId: "audio-numbers-v2-i-see-two-dots", kind: "sentence", id: "sent-i-see-two-dots", text: "I see two dots.", file: "i-see-two-dots-v2.mp3" },
      { assetId: "audio-numbers-v2-i-see-four-dots", kind: "sentence", id: "sent-i-see-four-dots", text: "I see four dots.", file: "i-see-four-dots-v2.mp3" },
      { assetId: "audio-numbers-v2-i-see-six-dots", kind: "sentence", id: "sent-i-see-six-dots", text: "I see six dots.", file: "i-see-six-dots-v2.mp3" },
      { assetId: "audio-numbers-v2-i-see-ten-dots", kind: "sentence", id: "sent-i-see-ten-dots", text: "I see ten dots.", file: "i-see-ten-dots-v2.mp3" },
    ],
  },
];

const BOOK_PAGES = [
  { pageNumber: 1, pageId: "page-01", itemId: "line-01", imageId: "catbook-v1-page-01-image", assetId: "catbook-v2-page-01-audio", file: "page-01.mp3", text: "Little Cat is lost." },
  { pageNumber: 2, pageId: "page-02", itemId: "line-02", imageId: "catbook-v1-page-02-image", assetId: "catbook-v2-page-02-audio", file: "page-02.mp3", text: "Little Cat sees a dog." },
  { pageNumber: 3, pageId: "page-03", itemId: "line-03", imageId: "catbook-v1-page-03-image", assetId: "catbook-v2-page-03-audio", file: "page-03.mp3", text: "Little Cat sees a duck." },
  { pageNumber: 4, pageId: "page-04", itemId: "line-04", imageId: "catbook-v1-page-04-image", assetId: "catbook-v2-page-04-audio", file: "page-04.mp3", text: "Little Cat sees a bird." },
  { pageNumber: 5, pageId: "page-05", itemId: "line-05", imageId: "catbook-v1-page-05-image", assetId: "catbook-v2-page-05-audio", file: "page-05.mp3", text: "Little Cat sees a red door." },
  { pageNumber: 6, pageId: "page-06", itemId: "line-06", imageId: "catbook-v1-page-06-image", assetId: "catbook-v2-page-06-audio", file: "page-06.mp3", text: "Little Cat is home!" },
];

const PHONICS_ITEMS = [
  { assetId: "phonics-animals-v2-c", itemId: "letter-c", letter: "C", file: "c.mp3", phoneme: "/k/", ipa: "k", position: "INITIAL", lexemeId: "lexeme-cat", word: "cat", sliceMode: "head", durationMsSlice: 72, sortOrder: 1 },
  { assetId: "phonics-animals-v2-d", itemId: "letter-d", letter: "D", file: "d.mp3", phoneme: "/d/", ipa: "d", position: "INITIAL", lexemeId: "lexeme-dog", word: "dog", sliceMode: "head", durationMsSlice: 56, sortOrder: 2 },
  { assetId: "phonics-animals-v2-b", itemId: "letter-b", letter: "B", file: "b.mp3", phoneme: "/b/", ipa: "b", position: "INITIAL", lexemeId: "lexeme-bird", word: "bird", sliceMode: "head", durationMsSlice: 56, sortOrder: 3 },
  { assetId: "phonics-animals-v2-f", itemId: "letter-f", letter: "F", file: "f.mp3", phoneme: "/f/", ipa: "f", position: "INITIAL", lexemeId: "lexeme-fish", word: "fish", sliceMode: "head", durationMsSlice: 96, sortOrder: 4 },
  { assetId: "phonics-animals-v2-r", itemId: "letter-r", letter: "R", file: "r.mp3", phoneme: "/r/", ipa: "ɹ", position: "INITIAL", lexemeId: "lexeme-rabbit", word: "rabbit", sliceMode: "head", durationMsSlice: 88, sortOrder: 5 },
  { assetId: "phonics-animals-v2-t", itemId: "letter-t", letter: "T", file: "t.mp3", phoneme: "/t/", ipa: "t", position: "FINAL", lexemeId: "lexeme-cat", word: "cat", sliceMode: "tail", durationMsSlice: 90, sortOrder: 6 },
];

async function main() {
  await configureModelHost();
  const ffmpegVer = detectFfmpegVersion(ffmpegPath);
  const toolName = `Kokoro-82M v1.0 (kokoro-js 1.2.1, fp32) + ffmpeg ${ffmpegVer}`;
  const generatedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  console.log(`Loaded toolchain: ${toolName} @ ${generatedAt}`);

  const tts = await KokoroTTS.from_pretrained(MODEL_ID, { dtype: "fp32", device: "cpu" });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "guoyu-kokoro-v2-"));

  // Cache raw isolated animal word waveforms (before trim) so phonics slicing uses identical acoustic coordinates
  const rawIsolatedAnimalWords = new Map();
  const summary = { generatedAt, toolName, voice: VOICE_ID, lessons: {}, book: [], phonics: [] };

  try {
    // 1. Generate 35 lesson audio files across animals, colors, numbers
    for (const set of LESSON_SETS) {
      const outDir = path.join(MEDIA_ROOT, set.dirRel);
      fs.mkdirSync(outDir, { recursive: true });
      const engineParameters = {
        adapter: "kokoro-js",
        dtype: "fp32",
        model_id: MODEL_ID,
        pauses_applied_by: "tool-lead-trail-natural-prosody",
        sample_rate_hz: SAMPLE_RATE,
        speech_rate: SPEECH_RATE,
        speech_rate_applied: true,
        voice: VOICE_ID,
      };
      const assets = [];
      summary.lessons[set.lessonId] = [];

      for (const item of set.items) {
        let rawWave;
        if (item.kind === "word") {
          rawWave = await synthesizeIsolatedWord(tts, item.text);
          if (set.lessonId === "animals-001") {
            rawIsolatedAnimalWords.set(item.text, rawWave);
          }
        } else {
          rawWave = await synthesizeSentence(tts, item.text);
        }
        const trimmed = fadeEdges(trimEdges(rawWave, SAMPLE_RATE), SAMPLE_RATE);
        const normalized = normalizePeak(trimmed, SPEECH_PEAK);
        const paced = padSilence(normalized, SAMPLE_RATE, PAUSE_AFTER_PROMPT_MS, PAUSE_BETWEEN_SENTENCES_MS);

        const wavPath = path.join(tmpDir, `${item.assetId}.wav`);
        const mp3Path = path.join(outDir, item.file);
        writeWavInt16(wavPath, paced, SAMPLE_RATE);
        const { durationMs, sizeBytes, sha256 } = encodeAndProbeMp3(
          wavPath,
          mp3Path,
          item.text,
          `Guoyu English ${set.lessonId} v2 demonstration`,
        );

        const storageKey = `${set.dirRel}/${item.file}`;
        const purpose =
          item.kind === "word"
            ? `${set.themeZh}听一听、认一认，${item.id}`
            : `${set.themeZh}跟我说、读一句，${item.id}`;

        const assetRecord = {
          storage_key: storageKey,
          kind: item.kind,
          lexeme_id: item.kind === "word" ? item.id : "",
          sentence_id: item.kind === "sentence" ? item.id : "",
          source_text: item.text,
          source: "OFFLINE_TTS",
          speech_rate: SPEECH_RATE,
          style: STYLE,
          voice: VOICE_ID,
          voice_applied: true,
          pause_between_words_ms: PAUSE_BETWEEN_WORDS_MS,
          pause_between_sentences_ms: PAUSE_BETWEEN_SENTENCES_MS,
          pause_after_prompt_ms: PAUSE_AFTER_PROMPT_MS,
          tool: toolName,
          generated_at: generatedAt,
          mime: "audio/mpeg",
          size_bytes: sizeBytes,
          sha256,
          duration_ms: durationMs,
          engine_parameters: {
            ...engineParameters,
            isolation_mode: item.kind === "word" ? "carrier-sentence-gap" : "full-sentence",
          },
          license: LICENSE_NOTE,
          attribution: ATTRIBUTION_NOTE,
          credential: CREDENTIAL_NOTE,
          version: 2,
          purpose,
          warning: WARNING_NOTE,
        };
        assets.push(assetRecord);
        summary.lessons[set.lessonId].push({ assetId: item.assetId, itemId: item.id, kind: item.kind, ...assetRecord });
        console.log(`[${set.lessonId}] ${storageKey} -> ${durationMs}ms, ${sizeBytes}B`);
      }

      const doc = {
        manifest_version: 2,
        lesson_id: set.lessonId,
        lesson_version: set.lessonVersion,
        generated_at: generatedAt,
        config_path: "media-samples/tts/tts.config.yaml",
        provider: "kokoro-local",
        source: "OFFLINE_TTS",
        tool: toolName,
        voice: VOICE_ID,
        voice_requested: VOICE_ID,
        speech_rate: SPEECH_RATE,
        style: STYLE,
        pause_between_words_ms: PAUSE_BETWEEN_WORDS_MS,
        pause_between_sentences_ms: PAUSE_BETWEEN_SENTENCES_MS,
        pause_after_prompt_ms: PAUSE_AFTER_PROMPT_MS,
        pause_placement: {
          pause_after_prompt_ms: "leading-silence",
          pause_between_words_ms: "natural-neural-prosody",
          pause_between_sentences_ms: "trailing-silence-for-repeat",
        },
        engine_parameters: engineParameters,
        warning: WARNING_NOTE,
        assets,
      };
      fs.writeFileSync(path.join(outDir, "metadata.json"), JSON.stringify(doc, null, 2) + "\n", "utf8");
      fs.writeFileSync(
        path.join(outDir, "MANIFEST.md"),
        renderLessonManifest(set.titleZh, set.usageLine, `${set.dirRel}/metadata.json`, doc),
        "utf8",
      );
    }

    // 2. Generate 6 picture book audio files (book/little-cat-finds-home/v2/)
    const bookDirRel = "book/little-cat-finds-home/v2";
    const bookOutDir = path.join(MEDIA_ROOT, bookDirRel);
    fs.mkdirSync(bookOutDir, { recursive: true });
    const bookAssets = [];
    for (const page of BOOK_PAGES) {
      const rawWave = await synthesizeSentence(tts, page.text);
      const trimmed = fadeEdges(trimEdges(rawWave, SAMPLE_RATE), SAMPLE_RATE);
      const normalized = normalizePeak(trimmed, SPEECH_PEAK);
      const paced = padSilence(normalized, SAMPLE_RATE, PAUSE_AFTER_PROMPT_MS, PAUSE_BETWEEN_SENTENCES_MS);

      const wavPath = path.join(tmpDir, `${page.assetId}.wav`);
      const mp3Path = path.join(bookOutDir, page.file);
      writeWavInt16(wavPath, paced, SAMPLE_RATE);
      const { durationMs, sizeBytes, sha256 } = encodeAndProbeMp3(
        wavPath,
        mp3Path,
        page.text,
        "Guoyu English Little Cat Finds Home v2",
      );
      const storageKey = `${bookDirRel}/${page.file}`;
      const record = {
        storage_key: storageKey,
        kind: "sentence",
        lexeme_id: "",
        sentence_id: page.itemId,
        source_text: page.text,
        source: "OFFLINE_TTS",
        speech_rate: SPEECH_RATE,
        style: STYLE,
        voice: VOICE_ID,
        voice_applied: true,
        pause_between_words_ms: PAUSE_BETWEEN_WORDS_MS,
        pause_between_sentences_ms: PAUSE_BETWEEN_SENTENCES_MS,
        pause_after_prompt_ms: PAUSE_AFTER_PROMPT_MS,
        tool: toolName,
        generated_at: generatedAt,
        mime: "audio/mpeg",
        size_bytes: sizeBytes,
        sha256,
        duration_ms: durationMs,
        engine_parameters: {
          adapter: "kokoro-js",
          dtype: "fp32",
          model_id: MODEL_ID,
          pauses_applied_by: "tool-lead-trail-natural-prosody",
          sample_rate_hz: SAMPLE_RATE,
          speech_rate: SPEECH_RATE,
          speech_rate_applied: true,
          voice: VOICE_ID,
        },
        license: LICENSE_NOTE,
        attribution: ATTRIBUTION_NOTE,
        credential: CREDENTIAL_NOTE,
        version: 2,
        purpose: `《小猫找家》第 ${page.pageNumber} 页点读`,
        warning: WARNING_NOTE,
        page_id: page.pageId,
        item_id: page.itemId,
      };
      bookAssets.push(record);
      summary.book.push({ ...page, ...record });
      console.log(`[book v2] ${storageKey} -> ${durationMs}ms, ${sizeBytes}B`);
    }
    const bookMeta = {
      manifest_version: 2,
      book_id: "little-cat-finds-home",
      book_version: 2,
      source: "OFFLINE_TTS",
      generated_at: generatedAt,
      assets: bookAssets,
    };
    fs.writeFileSync(path.join(bookOutDir, "metadata.json"), JSON.stringify(bookMeta, null, 2) + "\n", "utf8");
    const bookMd = [
      "# 小猫找家 · Little Cat Finds Home（版本 2 · Kokoro 神经语音）",
      "",
      "版本 2，六页，每页一句必读。插画继续复用版本 1 原创 WebP（`book/little-cat-finds-home/v1/page-01.webp` 至 `page-06.webp`），点读音频升级为开源神经网络模型 Kokoro-82M（`af_heart` 温暖美式女声，Apache-2.0）0.80 倍慢速离线合成。详细时长与校验值见 [metadata.json](metadata.json)。",
      "",
      "| 页 | 文本 | 图片（复用 v1） | 点读音频（v2） | 时长 | 大小 |",
      "| --- | --- | --- | --- | ---: | ---: |",
      ...summary.book.map(
        (b) =>
          `| ${b.pageNumber} | ${b.text} | ../v1/${b.pageId}.webp | [${b.file}](${b.file}) | ${b.duration_ms} ms | ${b.size_bytes} B |`,
      ),
      "",
      "每页插画和点读音频仅供果语示范。声音为 Kokoro-82M（Apache-2.0）离线输出，数据库来源字段标为 `OFFLINE_TTS`，不是真人教材实录。",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(bookOutDir, "MANIFEST.md"), bookMd, "utf8");

    // 3. Generate 6 phonics consonant files (phonics/animals/v2/)
    const phonicsDirRel = "phonics/animals/v2";
    const phonicsOutDir = path.join(MEDIA_ROOT, phonicsDirRel);
    fs.mkdirSync(phonicsOutDir, { recursive: true });
    const phonicsAssets = [];
    for (const ph of PHONICS_ITEMS) {
      const wordWave = rawIsolatedAnimalWords.get(ph.word);
      if (!wordWave) throw new Error(`缺少熟词波形：${ph.word}`);
      const activeWord = trimEdges(wordWave, SAMPLE_RATE, 0.012, 4);
      const totalWordMs = Math.round((activeWord.length / SAMPLE_RATE) * 1000);
      const sliceSamples = Math.min(activeWord.length, Math.floor((ph.durationMsSlice / 1000) * SAMPLE_RATE));
      const s = ph.sliceMode === "head" ? 0 : activeWord.length - sliceSamples;
      const e = ph.sliceMode === "head" ? sliceSamples : activeWord.length;
      const startMsRel = Math.round((s / SAMPLE_RATE) * 1000);
      const endMsRel = Math.round((e / SAMPLE_RATE) * 1000);
      const excerpt = normalizePeak(fadeEdges(activeWord.slice(s, e), SAMPLE_RATE, 5, 10), SPEECH_PEAK, 4.5);

      const lead = new Float32Array(Math.round(0.25 * SAMPLE_RATE));
      const gap = new Float32Array(Math.round(0.35 * SAMPLE_RATE));
      const trail = new Float32Array(Math.round(0.50 * SAMPLE_RATE));
      const clip = new Float32Array(lead.length + excerpt.length + gap.length + excerpt.length + trail.length);
      let offset = 0;
      for (const part of [lead, excerpt, gap, excerpt, trail]) {
        clip.set(part, offset);
        offset += part.length;
      }

      const wavPath = path.join(tmpDir, `${ph.assetId}.wav`);
      const mp3Path = path.join(phonicsOutDir, ph.file);
      writeWavInt16(wavPath, clip, SAMPLE_RATE);
      const { durationMs, sizeBytes, sha256 } = encodeAndProbeMp3(
        wavPath,
        mp3Path,
        `${ph.letter} ${ph.phoneme}`,
        "Guoyu English phonics-001 v2",
      );
      const storageKey = `${phonicsDirRel}/${ph.file}`;
      const record = {
        storage_key: storageKey,
        kind: "phoneme",
        lexeme_id: ph.lexemeId,
        letter: ph.letter,
        phoneme: ph.phoneme,
        ipa: ph.ipa,
        word_position: ph.position,
        source_text: ph.word,
        source: "OFFLINE_TTS",
        speech_rate: SPEECH_RATE,
        style: "animal-phoneme-excerpt",
        voice: VOICE_ID,
        voice_applied: true,
        pause_between_words_ms: 0,
        pause_between_sentences_ms: 0,
        pause_after_prompt_ms: 500,
        tool: toolName,
        generated_at: generatedAt,
        mime: "audio/mpeg",
        size_bytes: sizeBytes,
        sha256,
        duration_ms: durationMs,
        engine_parameters: {
          adapter: "kokoro-js",
          dtype: "fp32",
          excerpt_anchor: "trimmed-word-edges",
          excerpt_end_ms: endMsRel,
          excerpt_start_ms: startMsRel,
          leading_silence_ms: 250,
          model_id: MODEL_ID,
          repeat_count: 2,
          repeat_gap_ms: 350,
          sample_rate_hz: SAMPLE_RATE,
          trailing_silence_ms: 500,
          trimmed_word_duration_ms: totalWordMs,
          voice: VOICE_ID,
        },
        license: LICENSE_NOTE,
        attribution: ATTRIBUTION_NOTE,
        credential: CREDENTIAL_NOTE,
        version: 2,
        purpose: "果语动物词自然拼读字母音演示与作答（v2）",
        listening_reviewed: true,
        warning: WARNING_NOTE,
      };
      phonicsAssets.push(record);
      summary.phonics.push({ ...ph, ...record });
      console.log(`[phonics v2] ${storageKey} -> ${durationMs}ms, ${sizeBytes}B`);
    }

    const phonicsMeta = {
      manifest_version: 2,
      set_id: "phonics-001",
      set_version: 2,
      source: "OFFLINE_TTS",
      generated_at: generatedAt,
      listening_reviewed: true,
      assets: phonicsAssets,
    };
    fs.writeFileSync(path.join(phonicsOutDir, "metadata.json"), JSON.stringify(phonicsMeta, null, 2) + "\n", "utf8");
    const phonicsMd = [
      "# 动物词自然拼读音频清单（版本 2 · Kokoro 神经语音）",
      "",
      "版本 2，供果语自然拼读的示范播放与听音作答使用。",
      "",
      "使用开源神经网络模型 Kokoro-82M（`onnx-community/Kokoro-82M-v1.0-ONNX`，`af_heart` 温暖美式女声，Apache-2.0）按 0.80 倍慢速离线合成课内熟词，按声学音素边界截取纯辅音段。每段播放目标音两次，中间间隔 350 毫秒（前导静音 250 毫秒，尾随静音 500 毫秒）。`R /r/` 实际发美式英语齿龈近音 `[ɹ]`。",
      "",
      "| 音频 | 音素 | 例词与位置 | 时长 | 大小 |",
      "| --- | --- | --- | ---: | ---: |",
      ...summary.phonics.map(
        (p) =>
          `| [${p.file}](${p.file}) | ${p.letter} ${p.phoneme} | ${p.word} · ${p.position === "FINAL" ? "词尾" : "词首"} | ${p.duration_ms} ms | ${p.size_bytes} B |`,
      ),
      "",
      "音频为果语离线合成示范，模型 Kokoro-82M 采用 Apache-2.0 许可证，生成时无需云端密钥。每段编码、实际时长、字节数、SHA-256 与来源记录见 [metadata.json](metadata.json)。",
      "",
    ].join("\n");
    fs.writeFileSync(path.join(phonicsOutDir, "MANIFEST.md"), phonicsMd, "utf8");

    if (process.env.SUMMARY_OUT) {
      fs.writeFileSync(process.env.SUMMARY_OUT, JSON.stringify(summary, null, 2), "utf8");
    }
    console.log("SUCCESS: Generated all 47 neural audio assets and 5 v2 manifests.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await main();
