package com.guoyu.english.common.api;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;

class ApiCodeTest {

    @Test
    void namesStayOnTheSharedContract() {
        assertThat(ApiCode.values()).extracting(Enum::name).containsExactly(
                "OK",
                "INVALID_ARGUMENT",
                "DEVICE_REVOKED",
                "EVENT_CONFLICT",
                "ATTEMPT_CONFLICT",
                "EVENT_ID_REUSED",
                "STREAM_EPOCH_CHANGED",
                "PACK_VERSION_EXPIRED",
                "INTERNAL_ERROR");
    }

    @Test
    void httpStatusFollowsTheDesignTable() {
        assertThat(ApiCode.OK.httpStatus()).isEqualTo(HttpStatus.OK);
        assertThat(ApiCode.INVALID_ARGUMENT.httpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(ApiCode.DEVICE_REVOKED.httpStatus()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(ApiCode.EVENT_CONFLICT.httpStatus()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(ApiCode.ATTEMPT_CONFLICT.httpStatus()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(ApiCode.EVENT_ID_REUSED.httpStatus()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(ApiCode.PACK_VERSION_EXPIRED.httpStatus()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(ApiCode.INTERNAL_ERROR.httpStatus()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
    }
}
