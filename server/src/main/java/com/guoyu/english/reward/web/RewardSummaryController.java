package com.guoyu.english.reward.web;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.reward.api.RewardSummary;
import com.guoyu.english.reward.application.RewardSummaryService;

/** 绑定设备读取儿童奖励页。 */
@RestController
public class RewardSummaryController {

    private final RewardSummaryService rewards;

    public RewardSummaryController(RewardSummaryService rewards) {
        this.rewards = rewards;
    }

    @GetMapping("/api/v1/rewards/summary")
    public ResponseEntity<ApiResponse<RewardSummary>> summary(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(rewards.getSummary(authorization, childId)));
    }
}
