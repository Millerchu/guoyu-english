package com.guoyu.english.calendar.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.calendar.api.LearningCalendarResponse;
import com.guoyu.english.calendar.application.LearningCalendarService;
import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;

/**
 * 最小学习日历接口。授权设备或家长会话按月读取 daily_checkin 完成日。
 */
@RestController
@RequestMapping("/api/v1/learning")
public class LearningCalendarController {

    private final LearningCalendarService calendarService;

    public LearningCalendarController(LearningCalendarService calendarService) {
        this.calendarService = calendarService;
    }

    @GetMapping(path = "/calendar", produces = "application/json;charset=UTF-8")
    public ResponseEntity<ApiResponse<LearningCalendarResponse>> getMonth(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam("childId") long childId,
            @RequestParam(value = "month", required = false) String month) {
        LearningCalendarResponse response = calendarService.getMonth(authorization, childId, month);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(response));
    }
}
