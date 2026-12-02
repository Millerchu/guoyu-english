/**
 * 客户端仓储签名。字段只使用共享契约已经点名的标识。
 * S09 实现这些方法；未实现时必须失败，不能假装已经保存。
 */

export type LearningStepId =
  | "step-listen"
  | "step-speak"
  | "step-recognize"
  | "step-read"
  | "step-game";

export type LearningEventType =
  "STEP_FINISHED" | "STEP_SKIPPED" | "GAME_FINISHED" | "QUESTION_ANSWERED" | "PRACTICE_FINISHED";

export type LearningContext = "COURSE" | "FREE";

export interface QuestionSelection {
  readonly taskId: string;
  readonly questionId: string;
  readonly questionVersion: number;
  readonly lexemeId: string;
  readonly selectedOptionIds: readonly [string];
  readonly sessionId: string;
}

export interface QuestionAnswerPayload extends QuestionSelection {
  readonly activityType: "RECOGNIZE";
  readonly attemptGroupId: string;
  readonly attemptId: string;
  readonly attemptNo: number;
  readonly deviceActionSeq: number;
}

export type MicrophoneSkipReason = "MIC_PERMISSION_DENIED" | "MIC_UNAVAILABLE";

export interface LearningAction {
  readonly childId: number;
  readonly occurredAt: string;
  readonly eventId: string;
  readonly eventType?: LearningEventType;
  readonly stepId: LearningStepId;
  readonly targetId?: string;
  readonly context?: LearningContext;
  readonly reason?: MicrophoneSkipReason;
  readonly selection?: QuestionSelection & { readonly correct: boolean };
}

export interface EventSettlement {
  readonly streamEpoch: string;
  readonly commitCursor: string;
  readonly grantOutcomes: readonly { readonly grantKey: string; readonly status: "CONFIRMED"; readonly delta: number }[];
}

export type OutboxAckResult = "ACCEPTED" | "DUPLICATE" | "REJECTED";

/**
 * 待推送事件。eventId 由调用方在创建时给出，仓储和重试都不更换。
 * 保留动作发生时的儿童与 UTC 时间。
 */
export interface OutboxEntry {
  readonly childId: number;
  readonly occurredAt: string;
  readonly eventId: string;
  readonly eventType: LearningEventType;
  readonly stepId: LearningStepId;
  readonly targetId?: string;
  readonly context?: LearningContext;
  readonly reason?: MicrophoneSkipReason;
  readonly payload?: QuestionAnswerPayload;
}

/**
 * Pull 变更按 JSON 落盘。S11 读取时校验服务端已实现的投影。
 */
export type SyncChange = Readonly<Record<string, unknown>>;

export interface LessonStep {
  readonly stepId: LearningStepId;
}

export interface LessonSnapshot {
  readonly lessonId: string;
  readonly version: number;
  readonly steps: readonly LessonStep[];
}

export interface LearningRepository {
  saveLearningAction(action: LearningAction): Promise<void>;
  listOutbox(limit: number, childIds?: readonly number[]): Promise<readonly OutboxEntry[]>;
  ackOutbox(eventId: string, result: OutboxAckResult, settlement?: EventSettlement, rejectionCode?: string): Promise<void>;
  savePullPage(changes: readonly SyncChange[], nextCursor: string, scope?: string): Promise<void>;
  getLesson(lessonId: string, version: number): Promise<LessonSnapshot>;
}

export interface TaskActivityItem {
  readonly stepId: LearningStepId;
  readonly targetId: string | null;
  readonly eventType?: "STEP_SKIPPED";
}

export interface TaskActivity {
  readonly items: readonly TaskActivityItem[];
  readonly pendingOutboxCount: number;
  readonly rejectedOutboxCount: number;
  readonly confirmedStars: number;
  readonly estimatedStars: number;
  readonly stickerGranted: boolean;
}

export interface ConnectedLearningRepository extends LearningRepository {
  readTaskActivity(childId: number, learningDay: string, streamEpoch?: string): Promise<TaskActivity>;
  readPullCursor(scope: string): Promise<string>;
}
