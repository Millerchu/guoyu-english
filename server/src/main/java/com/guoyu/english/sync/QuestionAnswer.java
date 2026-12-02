package com.guoyu.english.sync;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** 认一认的答题事实。客户端的 result 只用于即时反馈。 */
@JsonIgnoreProperties("result")
public record QuestionAnswer(String taskId, String activityType, String questionId, Integer questionVersion,
        String lexemeId, UUID attemptGroupId, UUID attemptId, Integer attemptNo, List<String> selectedOptionIds,
        UUID sessionId, Long deviceActionSeq) {

    private static final long MAX_SAFE_INTEGER = 9_007_199_254_740_991L;

    String hashFields() {
        return String.join("|", taskId, activityType, questionId, questionVersion.toString(), lexemeId,
                attemptGroupId.toString(), attemptId.toString(), attemptNo.toString(), selectedOptionIds.get(0),
                sessionId.toString(), deviceActionSeq.toString());
    }

    boolean isValid() {
        return taskId != null && taskId.matches("[A-Za-z0-9._:-]{1,100}")
                && "RECOGNIZE".equals(activityType)
                && questionId != null && questionId.matches("[A-Za-z0-9._:-]{1,80}")
                && questionVersion != null && questionVersion > 0
                && lexemeId != null && lexemeId.matches("[A-Za-z0-9._:-]{1,80}")
                && attemptGroupId != null && attemptId != null && sessionId != null
                && attemptNo != null && attemptNo > 0
                && deviceActionSeq != null && deviceActionSeq > 0 && deviceActionSeq <= MAX_SAFE_INTEGER
                && selectedOptionIds != null && selectedOptionIds.size() == 1
                && selectedOptionIds.get(0) != null && selectedOptionIds.get(0).matches("opt-[A-Za-z0-9._:-]{1,76}");
    }
}
