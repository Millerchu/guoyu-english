package com.guoyu.english.report.api;

/**
 * 家长今日概览中的单句跟读跳过记录（对接 S13 STEP_SKIPPED 与补录结果）。
 */
public class ParentDashboardSpeakSkipResponse {

    private String targetId;

    private String reason;

    private boolean supplemented;

    public ParentDashboardSpeakSkipResponse() {
    }

    public ParentDashboardSpeakSkipResponse(String targetId, String reason, boolean supplemented) {
        this.targetId = targetId;
        this.reason = reason;
        this.supplemented = supplemented;
    }

    public String getTargetId() {
        return targetId;
    }

    public void setTargetId(String targetId) {
        this.targetId = targetId;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public boolean isSupplemented() {
        return supplemented;
    }

    public void setSupplemented(boolean supplemented) {
        this.supplemented = supplemented;
    }
}
