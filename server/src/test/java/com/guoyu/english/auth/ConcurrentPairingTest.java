package com.guoyu.english.auth;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import com.guoyu.english.auth.api.PairDeviceRequest;
import com.guoyu.english.auth.application.PairingService;
import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.security.Digests;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;

@SpringBootTest
class ConcurrentPairingTest {

    @Autowired private JdbcTemplate db;
    @Autowired private PairingService pairing;
    @MockitoSpyBean private SecretGenerator secrets;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        String url = System.getenv("S07_TEST_DATABASE");
        if (url == null) {
            properties.add("spring.datasource.url", () -> "jdbc:tc:postgresql:16:///pairing");
            properties.add("spring.datasource.driver-class-name", () -> "org.testcontainers.jdbc.ContainerDatabaseDriver");
        } else {
            String schema = "pair_" + UUID.randomUUID().toString().replace("-", "");
            properties.add("spring.flyway.schemas", () -> schema);
            properties.add("spring.datasource.url", () -> url + "?currentSchema=" + schema);
            properties.add("spring.datasource.username", () -> System.getenv("S07_TEST_USER"));
            properties.add("spring.datasource.password", () -> System.getenv("S07_TEST_PASSWORD"));
        }
    }

    @Test
    void concurrentFirstPairingKeepsOnlyWinningBindingAndDoesNotConsumeLosingCode() throws Exception {
        long family = db.queryForObject("INSERT INTO family_account DEFAULT VALUES RETURNING id", Long.class);
        UUID device = UUID.randomUUID();
        String first = UUID.randomUUID().toString();
        String second = UUID.randomUUID().toString();
        long firstChild = prepare(family, first);
        long secondChild = prepare(family, second);
        // 两笔独立事务都已检查“设备尚不存在”，再允许它们竞争主键。
        CyclicBarrier beforeInsert = new CyclicBarrier(2);
        doAnswer(call -> {
            beforeInsert.await(10, TimeUnit.SECONDS);
            return call.callRealMethod();
        }).when(secrets).deviceToken();
        var pool = Executors.newFixedThreadPool(2);
        try {
            var a = pool.submit(() -> pair(device, first));
            var b = pool.submit(() -> pair(device, second));
            ApiCode result = a.get(20, TimeUnit.SECONDS);
            assertThat(List.of(result, b.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(ApiCode.OK, ApiCode.INVALID_ARGUMENT);
            assertThat(db.queryForList("SELECT child_id FROM device_child_binding WHERE device_id = ?",
                    Long.class, device)).containsExactly(result == ApiCode.OK ? firstChild : secondChild);
            assertThat(db.queryForList("SELECT code_hash FROM pair_code WHERE consumed_at IS NULL", String.class))
                    .containsExactly(Digests.sha256Hex(result == ApiCode.OK ? second : first));
        } finally {
            pool.shutdownNow();
        }
    }

    private long prepare(long family, String code) {
        long child = db.queryForObject("""
                INSERT INTO child_profile(family_id, nickname, age_band) VALUES (?, 'demo', 'AGE_5') RETURNING id
                """, Long.class, family);
        long id = db.queryForObject("""
                INSERT INTO pair_code(family_id, code_hash, expires_at)
                VALUES (?, ?, CURRENT_TIMESTAMP + interval '5 minutes') RETURNING id
                """, Long.class, family, Digests.sha256Hex(code));
        db.update("INSERT INTO pair_code_child(pair_code_id, child_id) VALUES (?, ?)", id, child);
        return child;
    }

    private ApiCode pair(UUID device, String code) {
        PairDeviceRequest request = new PairDeviceRequest();
        request.setDeviceId(device.toString());
        request.setPairCode(code);
        request.setPlatform("H5");
        try {
            pairing.pair(request);
            return ApiCode.OK;
        } catch (ApiException ex) {
            return ex.getCode();
        }
    }
}
