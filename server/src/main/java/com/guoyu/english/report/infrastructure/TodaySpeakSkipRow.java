package com.guoyu.english.report.infrastructure;

/**
 * 每个学习日和句子的跳过录音及补录状态。
 */
public class TodaySpeakSkipRow {

    private String targetId;

    private String reason;

    private boolean supplemented;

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
