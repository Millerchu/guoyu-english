import type { LearningStepId } from "../repositories/types";

export interface AnimalLexeme {
  readonly lexemeId: string;
  readonly wordEn: string;
  readonly wordZh: string;
  readonly imageKey: string;
  readonly audioKey: string;
}

export interface AnimalSentence {
  readonly sentenceId: string;
  readonly textEn: string;
  readonly textZh: string;
  readonly audioKey: string;
  readonly illustrationLexemeId?: string;
}

export interface RecognizeOption {
  readonly optionId: string;
  readonly lexemeId: string;
  readonly imageKey: string;
}

export interface RecognizeQuestion {
  readonly questionId: string;
  readonly correctLexemeId: string;
  readonly audioKey: string;
  readonly options: readonly RecognizeOption[];
}

export interface AnimalsLessonContent {
  readonly themeId: string;
  readonly themeNameZh: string;
  readonly themeNameEn: string;
  readonly lessonId: string;
  readonly version: number;
  readonly defaultRequiredStepIds: readonly LearningStepId[];
  readonly lexemes: readonly AnimalLexeme[];
  readonly sentences: readonly AnimalSentence[];
  readonly questions: readonly RecognizeQuestion[];
}

const LEXEME_LIST: readonly AnimalLexeme[] = [
  {
    lexemeId: "lexeme-cat",
    wordEn: "cat",
    wordZh: "猫",
    imageKey: "image/animals/cat.svg",
    audioKey: "audio/animals/cat-v1.mp3",
  },
  {
    lexemeId: "lexeme-dog",
    wordEn: "dog",
    wordZh: "狗",
    imageKey: "image/animals/dog.svg",
    audioKey: "audio/animals/dog-v1.mp3",
  },
  {
    lexemeId: "lexeme-rabbit",
    wordEn: "rabbit",
    wordZh: "兔子",
    imageKey: "image/animals/rabbit.svg",
    audioKey: "audio/animals/rabbit-v1.mp3",
  },
  {
    lexemeId: "lexeme-bird",
    wordEn: "bird",
    wordZh: "鸟",
    imageKey: "image/animals/bird.svg",
    audioKey: "audio/animals/bird-v1.mp3",
  },
  {
    lexemeId: "lexeme-fish",
    wordEn: "fish",
    wordZh: "鱼",
    imageKey: "image/animals/fish.svg",
    audioKey: "audio/animals/fish-v1.mp3",
  },
];

const LEXEME_BY_ID: Readonly<Record<string, AnimalLexeme>> = Object.fromEntries(
  LEXEME_LIST.map((item) => [item.lexemeId, item]),
);

function requireLexeme(lexemeId: string): AnimalLexeme {
  const found = LEXEME_BY_ID[lexemeId];
  if (!found) {
    throw new Error(`未知词条：${lexemeId}`);
  }
  return found;
}

function optionFor(lexemeId: string): RecognizeOption {
  const lexeme = requireLexeme(lexemeId);
  const slug = lexeme.lexemeId.replace(/^lexeme-/, "");
  return {
    optionId: `opt-${slug}`,
    lexemeId: lexeme.lexemeId,
    imageKey: lexeme.imageKey,
  };
}

const SENTENCE_LIST: readonly AnimalSentence[] = [
  {
    sentenceId: "sent-i-see-a-cat",
    textEn: "I see a cat.",
    textZh: "我看见一只猫。",
    audioKey: "audio/animals/i-see-a-cat-v1.mp3",
    illustrationLexemeId: "lexeme-cat",
  },
  {
    sentenceId: "sent-i-see-a-dog",
    textEn: "I see a dog.",
    textZh: "我看见一只狗。",
    audioKey: "audio/animals/i-see-a-dog-v1.mp3",
    illustrationLexemeId: "lexeme-dog",
  },
  {
    sentenceId: "sent-i-like-rabbits",
    textEn: "I like rabbits.",
    textZh: "我喜欢兔子。",
    audioKey: "audio/animals/i-like-rabbits-v1.mp3",
    illustrationLexemeId: "lexeme-rabbit",
  },
  {
    sentenceId: "sent-its-a-dog",
    textEn: "It's a dog.",
    textZh: "这是一只狗。",
    audioKey: "audio/animals/its-a-dog-v1.mp3",
    illustrationLexemeId: "lexeme-dog",
  },
  {
    sentenceId: "sent-whats-this",
    textEn: "What's this?",
    textZh: "这是什么？",
    audioKey: "audio/animals/whats-this-v1.mp3",
  },
];

const QUESTION_LIST: readonly RecognizeQuestion[] = [
  {
    questionId: "q-cat",
    correctLexemeId: "lexeme-cat",
    audioKey: requireLexeme("lexeme-cat").audioKey,
    options: [optionFor("lexeme-cat"), optionFor("lexeme-dog")],
  },
  {
    questionId: "q-dog",
    correctLexemeId: "lexeme-dog",
    audioKey: requireLexeme("lexeme-dog").audioKey,
    options: [optionFor("lexeme-dog"), optionFor("lexeme-rabbit"), optionFor("lexeme-bird")],
  },
  {
    questionId: "q-rabbit",
    correctLexemeId: "lexeme-rabbit",
    audioKey: requireLexeme("lexeme-rabbit").audioKey,
    options: [optionFor("lexeme-rabbit"), optionFor("lexeme-cat")],
  },
  {
    questionId: "q-bird",
    correctLexemeId: "lexeme-bird",
    audioKey: requireLexeme("lexeme-bird").audioKey,
    options: [optionFor("lexeme-bird"), optionFor("lexeme-fish"), optionFor("lexeme-dog")],
  },
  {
    questionId: "q-fish",
    correctLexemeId: "lexeme-fish",
    audioKey: requireLexeme("lexeme-fish").audioKey,
    options: [optionFor("lexeme-fish"), optionFor("lexeme-rabbit")],
  },
];

/**
 * 共享契约 animals-001 v1 的静态内容定义。
 * 词条、句子、题目和选项顺序严格与 docs/roadmap.md 共享契约一致。
 */
export const ANIMALS_LESSON_V1: AnimalsLessonContent = {
  themeId: "theme-animals",
  themeNameZh: "动物",
  themeNameEn: "Animals",
  lessonId: "animals-001",
  version: 1,
  defaultRequiredStepIds: ["step-listen", "step-speak", "step-recognize"],
  lexemes: LEXEME_LIST,
  sentences: SENTENCE_LIST,
  questions: QUESTION_LIST,
};

const LEXEME_LIST_V2: readonly AnimalLexeme[] = LEXEME_LIST.map((item) => ({
  ...item,
  audioKey: item.audioKey.replace(/^audio\/animals\/(.+)-v1\.mp3$/, "audio/animals/v2/$1-v2.mp3"),
}));

const LEXEME_V2_BY_ID: Readonly<Record<string, AnimalLexeme>> = Object.fromEntries(
  LEXEME_LIST_V2.map((item) => [item.lexemeId, item]),
);

const SENTENCE_LIST_V2: readonly AnimalSentence[] = SENTENCE_LIST.map((item) => ({
  ...item,
  audioKey: item.audioKey.replace(/^audio\/animals\/(.+)-v1\.mp3$/, "audio/animals/v2/$1-v2.mp3"),
}));

const QUESTION_LIST_V2: readonly RecognizeQuestion[] = QUESTION_LIST.map((item) => ({
  ...item,
  audioKey: LEXEME_V2_BY_ID[item.correctLexemeId]?.audioKey ?? item.audioKey,
}));

/**
 * 动物课 animals-001 v2（Kokoro-82M 神经网络慢速示范音）。
 * 保持与 v1 相同的词条、句子、题目和选项结构。
 */
export const ANIMALS_LESSON_V2: AnimalsLessonContent = {
  ...ANIMALS_LESSON_V1,
  version: 2,
  lexemes: LEXEME_LIST_V2,
  sentences: SENTENCE_LIST_V2,
  questions: QUESTION_LIST_V2,
};

export const FULL_COURSE_REQUIRED_STEP_IDS: readonly LearningStepId[] = [
  "step-listen",
  "step-speak",
  "step-recognize",
  "step-read",
  "step-game",
];

export interface ReadWordToken {
  readonly key: string;
  readonly displayText: string;
  readonly audioKey: string;
  readonly lexemeId?: string;
  readonly isKeyword: boolean;
}

const READ_WORD_LEXEME_ALIAS: Readonly<Record<string, string>> = {
  cat: "lexeme-cat",
  dog: "lexeme-dog",
  rabbit: "lexeme-rabbit",
  rabbits: "lexeme-rabbit",
  bird: "lexeme-bird",
  birds: "lexeme-bird",
  fish: "lexeme-fish",
};

export function tokenizeSentenceForRead(sentence: AnimalSentence): readonly ReadWordToken[] {
  const version = sentence.audioKey.startsWith("audio/animals/v2/") ? 2 : 1;
  const parts = sentence.textEn.trim().split(/\s+/).filter((part) => part.length > 0);
  return parts.map((part, index) => {
    const normalized = part.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "");
    const lexemeId = READ_WORD_LEXEME_ALIAS[normalized];
    const lexeme = lexemeId ? getLexemeById(lexemeId, version) : null;
    return {
      key: `${sentence.sentenceId}:${index}:${part}`,
      displayText: part,
      audioKey: lexeme ? lexeme.audioKey : sentence.audioKey,
      ...(lexeme ? { lexemeId: lexeme.lexemeId, isKeyword: true } : { isKeyword: false }),
    };
  });
}

export const COURSE_GAME_WORD_ORDER: readonly string[] = [
  "lexeme-rabbit",
  "lexeme-cat",
  "lexeme-fish",
  "lexeme-dog",
  "lexeme-bird",
];

export interface CourseGameBoard {
  readonly images: readonly AnimalLexeme[];
  readonly words: readonly AnimalLexeme[];
}

export function buildCourseGameBoard(lesson: AnimalsLessonContent): CourseGameBoard {
  const byId = new Map(lesson.lexemes.map((item) => [item.lexemeId, item]));
  const words: AnimalLexeme[] = [];
  for (const id of COURSE_GAME_WORD_ORDER) {
    const found = byId.get(id);
    if (found) {
      words.push(found);
    }
  }
  for (const item of lesson.lexemes) {
    if (!words.some((w) => w.lexemeId === item.lexemeId)) {
      words.push(item);
    }
  }
  return {
    images: lesson.lexemes,
    words,
  };
}

export function findAnimalsLessonContent(lessonId: string, version: number): AnimalsLessonContent | null {
  if (lessonId === ANIMALS_LESSON_V2.lessonId && version === ANIMALS_LESSON_V2.version) {
    return ANIMALS_LESSON_V2;
  }
  if (lessonId === ANIMALS_LESSON_V1.lessonId && version === ANIMALS_LESSON_V1.version) {
    return ANIMALS_LESSON_V1;
  }
  return null;
}

export function getLexemeById(lexemeId: string, version = 1): AnimalLexeme | null {
  const map = version === 2 ? LEXEME_V2_BY_ID : LEXEME_BY_ID;
  return map[lexemeId] ?? null;
}

export function listAnimalsMediaKeys(version = 1): readonly string[] {
  const lesson = version === 2 ? ANIMALS_LESSON_V2 : ANIMALS_LESSON_V1;
  const keys = new Set<string>();
  for (const lexeme of lesson.lexemes) {
    keys.add(lexeme.imageKey);
    keys.add(lexeme.audioKey);
  }
  for (const sentence of lesson.sentences) {
    keys.add(sentence.audioKey);
  }
  return Array.from(keys);
}

export const STEP_TITLES: Readonly<Record<LearningStepId, string>> = {
  "step-listen": "听一听",
  "step-speak": "跟我说",
  "step-recognize": "认一认",
  "step-read": "读一句",
  "step-game": "小游戏",
};

export const STEP_ROUTES: Readonly<Record<LearningStepId, string>> = {
  "step-listen": "/pages/learn/listen",
  "step-speak": "/pages/learn/speak",
  "step-recognize": "/pages/learn/recognize",
  "step-read": "/pages/learn/read",
  "step-game": "/pages/learn/game",
};

export const COMPLETE_ROUTE = "/pages/learn/complete";
export const HOME_ROUTE = "/pages/index/index";
