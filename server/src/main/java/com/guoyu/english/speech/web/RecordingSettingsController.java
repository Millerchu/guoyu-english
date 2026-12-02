package com.guoyu.english.speech.web;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.speech.api.RecordingSettings;
import com.guoyu.english.speech.application.RecordingService;

@RestController
@RequestMapping("/api/v1/parent/children/{childId}/recording-settings")
public class RecordingSettingsController {

    private final RecordingService service;

    public RecordingSettingsController(RecordingService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<RecordingSettings>> get(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable long childId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(service.settings(authorization, childId)));
    }

    @PutMapping
    public ResponseEntity<ApiResponse<RecordingSettings>> update(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable long childId, @RequestBody RecordingSettings settings) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(service.updateSettings(authorization, childId, settings)));
    }
}
