package com.guoyu.english.phonics.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.phonics.api.PhonicsPractice;
import com.guoyu.english.phonics.application.PhonicsService;

/** 自然拼读练习的只读入口。 */
@RestController
public class PhonicsController {

    private final PhonicsService service;

    public PhonicsController(PhonicsService service) {
        this.service = service;
    }

    @GetMapping("/api/v1/phonics/today")
    public ResponseEntity<ApiResponse<PhonicsPractice>> today(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(service.today(authorization, childId)));
    }
}
