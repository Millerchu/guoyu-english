package com.guoyu.english.report.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.report.api.ParentDashboardResponse;
import com.guoyu.english.report.application.ParentDashboardService;

/**
 * 家长今日概览接口。需要 15 分钟家长会话令牌，不返回 PIN 或设备令牌。
 */
@RestController
@RequestMapping("/api/v1/parent")
public class ParentDashboardController {

    private final ParentDashboardService dashboardService;

    public ParentDashboardController(ParentDashboardService dashboardService) {
        this.dashboardService = dashboardService;
    }

    @GetMapping(path = "/dashboard", produces = "application/json;charset=UTF-8")
    public ResponseEntity<ApiResponse<ParentDashboardResponse>> getDashboard(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam(value = "childId", required = false) Long childId) {
        ParentDashboardResponse response = dashboardService.getDashboard(authorization, childId);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(response));
    }
}
