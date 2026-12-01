package com.guoyu.english.learning.api;

import java.time.LocalDate;
import java.util.List;

/** 发行终点与本次领取的快照，按学习日升序。 */
public record AssignmentWindowResponse(LocalDate issuedThrough, List<DailyAssignmentResponse> assignments) {
}
