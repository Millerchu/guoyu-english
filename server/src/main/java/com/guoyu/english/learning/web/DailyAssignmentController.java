package com.guoyu.english.learning.web;

import java.time.LocalDate;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.learning.api.AssignmentWindowResponse;
import com.guoyu.english.learning.application.DailyAssignmentService;

/** 绑定设备领取未来学习任务的入口。 */
@RestController
@RequestMapping("/api/v1/learning/assignments")
public class DailyAssignmentController {

    private final DailyAssignmentService dailyAssignmentService;

    public DailyAssignmentController(DailyAssignmentService dailyAssignmentService) {
        this.dailyAssignmentService = dailyAssignmentService;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<AssignmentWindowResponse>> assignments(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId,
            @RequestParam(value = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(value = "days", defaultValue = "7") int days) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(dailyAssignmentService.getAssignments(authorization, childId, from, days)));
    }
}
