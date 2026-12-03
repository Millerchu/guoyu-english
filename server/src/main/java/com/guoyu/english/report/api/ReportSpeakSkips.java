package com.guoyu.english.report.api;

/** 跟我说的逐日逐句跳过汇总，完成补录后仍保留原跳过记录。 */
public record ReportSpeakSkips(int skippedCount, int pendingSupplementCount,
                               int microphonePermissionDeniedCount, int microphoneUnavailableCount) {
}
