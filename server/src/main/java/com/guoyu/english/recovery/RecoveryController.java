package com.guoyu.english.recovery;

import java.io.IOException;
import java.util.List;
import java.util.Objects;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.guoyu.english.auth.api.ParentSessionResponse;
import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.application.ParentAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.domain.ParentPrincipal;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.api.ApiResponse;
import com.guoyu.english.common.api.ApiResponses;
import com.guoyu.english.sync.EventAck;
import com.guoyu.english.sync.SyncService;

@RestController
public class RecoveryController {

    private static final int MAX_BYTES = 256 * 1024;
    private final ParentRecoveryService recovery;
    private final ParentAuthenticator parents;
    private final DeviceAuthenticator devices;
    private final SyncService sync;
    private final ObjectMapper json;

    public RecoveryController(ParentRecoveryService recovery, ParentAuthenticator parents,
            DeviceAuthenticator devices, SyncService sync, ObjectMapper json) {
        this.recovery = recovery;
        this.parents = parents;
        this.devices = devices;
        this.sync = sync;
        this.json = json;
    }

    @PostMapping(path = "/api/v1/parent/recovery", consumes = "application/json")
    public ApiResponse<ParentSessionResponse> redeem(@RequestBody ParentRecoveryRequest request) {
        return ApiResponses.ok(recovery.recover(request));
    }

    @PostMapping(path = "/api/v1/parent/recovery-replays", consumes = "application/json")
    public ApiResponse<List<ReplayDecision>> approve(HttpServletRequest request) throws IOException {
        ParentPrincipal parent = parents.require(request.getHeader("Authorization"));
        if (parent.getDeviceId() == null) {
            throw new ApiException(ApiCode.FORBIDDEN, ApiCode.FORBIDDEN.name());
        }
        ReplayBatch batch = readBatch(request);
        DevicePrincipal device = new DevicePrincipal(parent.getFamilyId(), parent.getDeviceId());
        return ApiResponses.ok(batch.items().stream().map(item -> sync.approve(device, batch.streamEpoch(), item))
                .toList());
    }

    @PostMapping(path = "/api/v1/sync/replay", consumes = "application/json")
    public ApiResponse<List<EventAck>> replay(HttpServletRequest request) throws IOException {
        DevicePrincipal device = devices.requireActive(request.getHeader("Authorization"));
        ReplayBatch batch = readBatch(request);
        return ApiResponses.ok(batch.items().stream().map(item -> sync.replay(device, batch.streamEpoch(), item))
                .toList());
    }

    private ReplayBatch readBatch(HttpServletRequest request) throws IOException {
        byte[] body = request.getInputStream().readNBytes(MAX_BYTES + 1);
        if (body.length > MAX_BYTES) {
            throw invalid();
        }
        try {
            ReplayBatch batch = json.readerFor(ReplayBatch.class)
                    .with(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                            DeserializationFeature.FAIL_ON_TRAILING_TOKENS,
                            DeserializationFeature.FAIL_ON_NUMBERS_FOR_ENUMS)
                    .without(DeserializationFeature.ACCEPT_FLOAT_AS_INT).readValue(body);
            if (batch == null || batch.streamEpoch() == null || batch.items() == null
                    || batch.items().isEmpty() || batch.items().size() > 100
                    || batch.items().stream().anyMatch(Objects::isNull)) {
                throw invalid();
            }
            return batch;
        } catch (JsonProcessingException ex) {
            throw invalid();
        }
    }

    private static ApiException invalid() {
        return new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
    }
}
