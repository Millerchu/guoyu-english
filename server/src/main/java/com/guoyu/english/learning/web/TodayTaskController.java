package com.guoyu.english.learning.web;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.learning.api.TodayTaskResponse;
import com.guoyu.english.learning.application.TodayTaskService;

/** 首页的今日任务入口。 */
@RestController
@RequestMapping("/api/v1/home")
public class TodayTaskController {

    private final TodayTaskService todayTaskService;

    public TodayTaskController(TodayTaskService todayTaskService) {
        this.todayTaskService = todayTaskService;
    }

    @GetMapping("/today")
    public ResponseEntity<ApiResponse<TodayTaskResponse>> today(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId) {
        if (childId < 1) {
            throw new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(todayTaskService.getToday(authorization, childId)));
    }
}
