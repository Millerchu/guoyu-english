package com.guoyu.english.learning.infrastructure;

import java.time.LocalDate;

/** 锁定儿童档案后读取到的任务发行状态。 */
public record AssignmentIssuanceState(int timezoneVersion, LocalDate issuedThrough) {
}
