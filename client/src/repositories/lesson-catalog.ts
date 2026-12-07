import type { LocalDatabase } from "./local-database";
import { lessonKeyOf } from "./record-parse";
import type { LearningStepId } from "./types";

export const ANIMALS_LESSON_ID = "animals-001";
export const ANIMALS_LESSON_VERSION = 1;
export const ANIMALS_LESSON_SUPPORTED_VERSIONS: readonly number[] = [1, 2];

export const ANIMALS_LESSON_STEPS: readonly LearningStepId[] = [
  "step-listen",
  "step-speak",
  "step-recognize",
  "step-read",
];

export async function seedContractLessons(db: LocalDatabase): Promise<void> {
  await db.transaction("readwrite", async (tx) => {
    for (const version of ANIMALS_LESSON_SUPPORTED_VERSIONS) {
      const lessonKey = lessonKeyOf(ANIMALS_LESSON_ID, version);
      const existing = await tx.get("lesson", lessonKey);
      if (existing) {
        continue;
      }
      await tx.put("lesson", {
        lessonKey,
        lessonId: ANIMALS_LESSON_ID,
        version,
        stepsJson: JSON.stringify(ANIMALS_LESSON_STEPS),
      });
    }
  });
}
