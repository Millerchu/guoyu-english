package com.guoyu.english.speech.web;

import java.util.UUID;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.speech.api.RecordingResponse;
import com.guoyu.english.speech.application.RecordingService;
import com.guoyu.english.speech.domain.RecordingAudio;
import com.guoyu.english.speech.domain.RecordingUpload;

@RestController
@RequestMapping("/api/v1/speech/records/{recordingId}")
public class RecordingController {

    private final RecordingService service;

    public RecordingController(RecordingService service) {
        this.service = service;
    }

    @PutMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<RecordingResponse>> upload(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable UUID recordingId, @RequestParam long childId, @RequestParam UUID sourceEventId,
            @RequestParam int durationMs, @RequestParam String sha256, @RequestParam MultipartFile file) {
        boolean created = service.upload(authorization, recordingId,
                new RecordingUpload(childId, sourceEventId, durationMs, sha256), file);
        return ResponseEntity.status(created ? HttpStatus.CREATED : HttpStatus.OK)
                .cacheControl(CacheControl.noStore()).body(ApiResponses.ok(new RecordingResponse(recordingId)));
    }

    @GetMapping
    public ResponseEntity<ByteArrayResource> get(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable UUID recordingId, @RequestParam long childId) {
        RecordingAudio audio = service.read(authorization, recordingId, childId);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(audio.mimeType()))
                .body(new ByteArrayResource(audio.bytes()));
    }

    @DeleteMapping
    public ResponseEntity<Void> delete(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable UUID recordingId, @RequestParam long childId) {
        service.delete(authorization, recordingId, childId);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
}
