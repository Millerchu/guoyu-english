package com.guoyu.english.report.web;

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
import com.guoyu.english.report.api.ParentLearningReport;
import com.guoyu.english.report.application.ParentLearningReportService;

@RestController
@RequestMapping("/api/v1/parent/reports")
public class ParentLearningReportController {

    private final ParentLearningReportService reports;

    public ParentLearningReportController(ParentLearningReportService reports) {
        this.reports = reports;
    }

    @GetMapping("/weekly")
    public ResponseEntity<ApiResponse<ParentLearningReport>> weekly(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId, @RequestParam(value = "weekStart", required = false) String start) {
        return response(reports.weekly(authorization, childId, start));
    }

    @GetMapping("/monthly")
    public ResponseEntity<ApiResponse<ParentLearningReport>> monthly(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId, @RequestParam(value = "month", required = false) String month) {
        return response(reports.monthly(authorization, childId, month));
    }

    private static ResponseEntity<ApiResponse<ParentLearningReport>> response(ParentLearningReport report) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponses.ok(report));
    }
}
