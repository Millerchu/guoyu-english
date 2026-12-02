package com.guoyu.english.content.web;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.content.api.ContentPackManifest;
import com.guoyu.english.content.api.ContentPackPage;
import com.guoyu.english.content.application.ContentPackService;

/** 资源包目录和清单入口。文件由同源媒体目录提供。 */
@RestController
@RequestMapping("/api/v1/content/packs")
public class ContentPackController {

    private final ContentPackService service;

    public ContentPackController(ContentPackService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<ContentPackPage>> list(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @RequestParam("childId") long childId,
            @RequestParam(value = "cursor", defaultValue = "") String cursor) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(service.list(authorization, childId, cursor)));
    }

    @GetMapping("/{packId}/manifest")
    public ResponseEntity<ApiResponse<ContentPackManifest>> manifest(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable("packId") String packId,
            @RequestParam("version") int version) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponses.ok(service.manifest(authorization, packId, version)));
    }
}
