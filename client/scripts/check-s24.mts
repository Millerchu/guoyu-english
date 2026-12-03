import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchPhonicsPractice, parsePhonicsPractice } from "../src/api/phonics.ts";
import { saveDeviceSession } from "../src/learning/device-session.ts";
import { currentPhonicsScope, readPhonicsProgress, savePhonicsProgress } from "../src/learning/phonics-practice.ts";

const examples = [
  ["C", "/k/", "cat"],
  ["D", "/d/", "dog"],
  ["B", "/b/", "bird"],
  ["F", "/f/", "fish"],
  ["R", "/r/", "rabbit"],
  ["T", "/t/", "cat"],
];
const words = ["cat", "dog", "bird", "fish", "rabbit"];
const image = (word: string): string => `image/animals/${word}.svg`;
const wordAudio = (word: string): string => `audio/animals/${word}-v1.mp3`;
const cue = (letter: string): string => `phonics/animals/v1/${letter.toLowerCase()}.mp3`;
const asset = (path: string, mime: string) => ({ path, mime, size: 10, sha256: "0".repeat(64) });

function fixture() {
  return {
    packId: "phonics-001",
    version: 1,
    items: examples.map(([letter, phoneme, word]) => ({
      itemId: `letter-${letter.toLowerCase()}`,
      letter,
      phoneme,
      position: letter === "T" ? "FINAL" : "INITIAL",
      audio: cue(letter),
      correctOptionId: `lexeme-${word}`,
      options: [word, ...words.filter((other) => word !== other).slice(0, 2)].map((option) => ({
        optionId: `lexeme-${option}`, word: option, image: image(option), audio: wordAudio(option),
      })),
    })),
    assets: [
      ...examples.map(([letter]) => asset(cue(letter), "audio/mpeg")),
      ...words.flatMap((word) => [asset(image(word), "image/svg+xml"), asset(wordAudio(word), "audio/mpeg")]),
    ],
  };
}

test("拼读查询带所选儿童及设备令牌，保留熟词收尾音题", async () => {
  const data = fixture();
  const practice = await fetchPhonicsPractice(41, {
    deviceToken: "test-device-token",
    fetchImpl: async (url, init) => {
      assert.equal(url, "/api/v1/phonics/today?childId=41");
      assert.equal(init.method, "GET");
      assert.equal(init.headers.Authorization, "Bearer test-device-token");
      return new Response(JSON.stringify({
        requestId: "test-request", code: "OK", message: "ok", serverTime: "2026-12-03T01:00:00Z", data,
      }));
    },
  });
  assert.equal(practice.pack.packId, "phonics-001");
  assert.equal(practice.items.length, 6);
  assert.equal(practice.items[5]?.position, "FINAL");
  assert.equal(practice.items[5]?.correctOptionId, "lexeme-cat");
  assert.equal(practice.items[5]?.options.find(({ word }) => word === "cat")?.audio, wordAudio("cat"));
});

test("缺少音频、正确项、题目或合法音位时拒绝目录", () => {
  const data = fixture();
  const [first, ...rest] = data.items;
  assert.equal(parsePhonicsPractice({ ...data, assets: data.assets.slice(1) }), null);
  assert.equal(parsePhonicsPractice({ ...data, items: rest }), null);
  assert.equal(parsePhonicsPractice({ ...data, items: [{ ...first, correctOptionId: "unknown-option" }, ...rest] }), null);
  assert.equal(parsePhonicsPractice({ ...data, items: [{ ...first, position: "MIDDLE" }, ...rest] }), null);
});

test("拼读进度可续练，切换儿童、设备或版本保持各自的进度", (t) => {
  const entries = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  } });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, "localStorage", before);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });

  const bind = (deviceId: string, childId: number) => saveDeviceSession({
    binding: { deviceId, deviceToken: "dt." + "0".repeat(43), childIds: [41, 42] },
    selectedChildId: childId, streamEpoch: "test", task: null,
  });
  const practice = parsePhonicsPractice(fixture());
  const newer = parsePhonicsPractice({ ...fixture(), version: 2 });
  assert.ok(practice && newer);
  bind("00000000-0000-4000-8000-000000000001", 41);
  const first = currentPhonicsScope();
  assert.ok(first);
  assert.equal(savePhonicsProgress(first, practice, 2), true);
  assert.equal(readPhonicsProgress(first, practice), 2);
  assert.equal(readPhonicsProgress(first, newer), 0);

  bind(first.deviceId, 42);
  const second = currentPhonicsScope();
  assert.ok(second);
  assert.equal(savePhonicsProgress(first, practice, 3), false);
  assert.equal(readPhonicsProgress(second, practice), 0);

  bind("00000000-0000-4000-8000-000000000002", 41);
  const third = currentPhonicsScope();
  assert.ok(third);
  assert.equal(readPhonicsProgress(third, practice), 0);
  assert.equal(readPhonicsProgress(first, practice), 2);
});
