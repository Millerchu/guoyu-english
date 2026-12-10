package com.guoyu.english.speech;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import com.guoyu.english.auth.infrastructure.SecretGenerator;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.speech.api.RecordingSettings;
import com.guoyu.english.speech.application.RecordingMaintenance;
import com.guoyu.english.speech.domain.RecordingTombstone;
import com.guoyu.english.speech.domain.VerifiedRecording;
import com.guoyu.english.speech.infrastructure.RecordingFiles;
import com.guoyu.english.speech.infrastructure.RecordingMediaProbe;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
class RecordingIntegrationTest {

    private static final String RECORDS = "/api/v1/speech/records/";
    private static final String SETTINGS = "/api/v1/parent/children/%d/recording-settings";
    private static final String MIME = "audio/ogg";
    private static final byte[] AUDIO = "synthetic-test-audio".getBytes(StandardCharsets.UTF_8);

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16");

    @TempDir
    static Path privateStorage;

    @Autowired
    private MockMvc http;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private JdbcTemplate db;

    @Autowired
    private RecordingFiles files;

    @Autowired
    private RecordingMaintenance maintenance;

    @MockitoBean
    private RecordingMediaProbe probe;

    private long familyId;
    private long childId;
    private long otherChildId;
    private String device;
    private String parent;
    private String epoch;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("guoyu.speech.recording-root", () -> privateStorage.resolve("audio-volume").toString());
        registry.add("guoyu.speech.control-root", () -> privateStorage.resolve("control-volume").toString());
    }

    @BeforeEach
    void bindDevice() throws Exception {
        db.update("INSERT INTO family_account DEFAULT VALUES ON CONFLICT DO NOTHING");
        familyId = db.queryForObject("SELECT id FROM family_account", Long.class);
        epoch = db.queryForObject("SELECT stream_epoch::text FROM family_account", String.class);
        childId = addChild();
        otherChildId = addChild();

        UUID deviceId = UUID.randomUUID();
        device = SecretGenerator.DEVICE_PREFIX + UUID.randomUUID();
        db.update("INSERT INTO client_device (device_id, family_id, platform, token_hash) VALUES (?, ?, 'H5', ?)",
                deviceId, familyId, Digests.sha256Hex(device));
        db.update("INSERT INTO device_child_binding (device_id, child_id) VALUES (?, ?)", deviceId, childId);

        parent = SecretGenerator.PARENT_PREFIX + UUID.randomUUID();
        db.update("""
                INSERT INTO parent_session (family_id, token_hash, expires_at)
                VALUES (?, ?, CURRENT_TIMESTAMP + interval '15 minutes')
                """, familyId, Digests.sha256Hex(parent));

        when(probe.verify(any(), eq(MIME), anyInt()))
                .thenAnswer(call -> new VerifiedRecording(MIME, 100, call.getArgument(2)));
    }

    @Test
    void defaultRejectsUploadButLearningStillCommits() throws Exception {
        UUID id = UUID.randomUUID();
        http.perform(get(SETTINGS.formatted(childId)).header(HttpHeaders.AUTHORIZATION, bearer(parent)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.recordingSyncEnabled").value(false));
        upload(id, childId, AUDIO, Digests.sha256Hex(AUDIO), 100)
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        verifyNoInteractions(probe);

        String event = """
                {"schemaVersion":2,"streamEpoch":"%s","events":[{"eventId":"%s","childId":%d,
                "occurredAt":"%s","eventType":"STEP_FINISHED","stepId":"step-speak","targetId":"sent-i-see-a-cat"}]}
                """.formatted(epoch, UUID.randomUUID(), childId, Instant.now());
        http.perform(post("/api/v1/sync/push").header(HttpHeaders.AUTHORIZATION, bearer(device))
                        .contentType(MediaType.APPLICATION_JSON).content(event))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.results[0].status").value("ACCEPTED"))
                .andExpect(jsonPath("$.data.results[0].grantOutcomes[0].status").value("CONFIRMED"));
        assertThat(state(id)).isEmpty();
    }

    @Test
    void retriesDeduplicateAndPlaybackRequiresChildAuthorization() throws Exception {
        setEnabled(true);
        UUID id = UUID.randomUUID();
        upload(id, childId, AUDIO, Digests.sha256Hex(AUDIO), 100).andExpect(status().isCreated());
        upload(id, childId, AUDIO, Digests.sha256Hex(AUDIO), 100).andExpect(status().isOk());
        byte[] different = "another-synthetic-sample".getBytes(StandardCharsets.UTF_8);
        upload(id, childId, different, Digests.sha256Hex(different), 100).andExpect(status().isConflict());
        assertThat(changeCount(id)).isEqualTo(1);

        http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device))
                        .header(HttpHeaders.RANGE, "bytes=0-8"))
                .andExpect(status().isPartialContent())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, "no-store"))
                .andExpect(content().string("synthetic"));
        http.perform(get(path(id, otherChildId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                .andExpect(status().isForbidden());
        http.perform(get(path(id, otherChildId)).header(HttpHeaders.AUTHORIZATION, bearer(parent)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RECORDING_MISSING"));

        setEnabled(false);
        upload(UUID.randomUUID(), childId, AUDIO, Digests.sha256Hex(AUDIO), 100).andExpect(status().isForbidden());
        http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(parent)))
                .andExpect(status().isOk()).andExpect(content().bytes(AUDIO));
        db.update("UPDATE client_device SET revoked = true WHERE token_hash = ?", Digests.sha256Hex(device));
        http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void verifiedRetryRestoresCorruptAudioWithOrWithoutAnInterveningRead() throws Exception {
        setEnabled(true);
        UUID id = UUID.randomUUID();
        String hash = Digests.sha256Hex(AUDIO);
        Path stored = privateStorage.resolve("audio-volume/audio").resolve(files.key(id));
        upload(id, childId, AUDIO, hash, 100).andExpect(status().isCreated());
        for (boolean readFirst : List.of(false, true)) {
            byte[] damaged = AUDIO.clone();
            damaged[0] ^= 1;
            Files.write(stored, damaged);
            if (readFirst) {
                http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                        .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RECORDING_MISSING"));
                assertThat(state(id)).containsExactly("MISSING");
            }
            upload(id, childId, AUDIO, hash, 100).andExpect(status().isOk());
            http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                    .andExpect(status().isOk()).andExpect(content().bytes(AUDIO));
        }
        assertThat(changeCount(id)).isEqualTo(3);
    }

    @Test
    void validatesHashDurationAndMissingFile() throws Exception {
        setEnabled(true);
        UUID id = UUID.randomUUID();
        String hash = Digests.sha256Hex(AUDIO);
        upload(id, childId, AUDIO, "0".repeat(64), 100).andExpect(status().isBadRequest());
        upload(id, childId, AUDIO, hash, 30_001).andExpect(status().isPayloadTooLarge());
        byte[] oversized = new byte[5 * 1024 * 1024 + 1];
        upload(id, childId, oversized, Digests.sha256Hex(oversized), 100).andExpect(status().isPayloadTooLarge());
        upload(id, childId, AUDIO, hash, 100).andExpect(status().isCreated());
        files.purgeAudio(id);
        http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RECORDING_MISSING"));
        assertThat(state(id)).containsExactly("MISSING");
        upload(id, childId, AUDIO, hash, 100).andExpect(status().isOk());
        assertThat(state(id)).containsExactly("READY");
    }

    @Test
    void deleteDuringUploadWinsAndPullPublishesExactlyOneTombstone() throws Exception {
        setEnabled(true);
        UUID id = UUID.randomUUID();
        CountDownLatch staged = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        doAnswer(call -> {
            staged.countDown();
            assertThat(release.await(10, TimeUnit.SECONDS)).isTrue();
            return new VerifiedRecording(MIME, 100, call.getArgument(2));
        }).when(probe).verify(any(), eq(MIME), anyInt());
        CompletableFuture<Integer> pending = CompletableFuture.supplyAsync(() -> {
            try {
                return upload(id, childId, AUDIO, Digests.sha256Hex(AUDIO), 100).andReturn().getResponse().getStatus();
            } catch (Exception ex) {
                throw new IllegalStateException(ex);
            }
        });
        try {
            assertThat(staged.await(10, TimeUnit.SECONDS)).isTrue();
            http.perform(delete(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(parent)))
                    .andExpect(status().isNoContent());
        } finally {
            release.countDown();
        }
        assertThat(pending.get(10, TimeUnit.SECONDS)).isEqualTo(410);
        http.perform(delete(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(parent)))
                .andExpect(status().isNoContent());
        http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                .andExpect(status().isGone()).andExpect(jsonPath("$.code").value("RECORDING_DELETED"));
        http.perform(get("/api/v1/sync/pull").param("childId", Long.toString(childId))
                        .param("streamEpoch", epoch).param("cursor", "0").param("limit", "20")
                        .header(HttpHeaders.AUTHORIZATION, bearer(device)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.changes.length()").value(1))
                .andExpect(jsonPath("$.data.changes[0].operation").value("DELETE"))
                .andExpect(jsonPath("$.data.changes[0].value.recordingId").value(id.toString()));
        assertThat(changeCount(id)).isEqualTo(1);
        assertThat(state(id)).containsExactly("DELETED");
    }

    @Test
    void durableTombstoneBlocksAccessBeforeDatabaseRecoveryAndPurgesTheFile() throws Exception {
        setEnabled(true);
        UUID id = UUID.randomUUID();
        String hash = Digests.sha256Hex(AUDIO);
        upload(id, childId, AUDIO, hash, 100).andExpect(status().isCreated());
        Path audioPath = privateStorage.resolve("audio-volume/audio").resolve(files.key(id));
        assertThat(audioPath).exists();

        files.appendTombstone(id, new RecordingTombstone(familyId, childId, Instant.now()));
        assertThat(state(id)).containsExactly("READY");
        http.perform(get(path(id, childId)).header(HttpHeaders.AUTHORIZATION, bearer(device)))
                .andExpect(status().isGone());
        upload(id, childId, AUDIO, hash, 100).andExpect(status().isGone());
        maintenance.reconcile();
        assertThat(state(id)).containsExactly("DELETED");
        assertThat(audioPath).doesNotExist();
        assertThat(changeCount(id)).isEqualTo(2);

        setEnabled(false);
        assertThat(Files.isRegularFile(privateStorage.resolve("control-volume").resolve(id + ".deleted"))).isTrue();
        upload(id, childId, AUDIO, hash, 100).andExpect(status().isGone());
    }

    @Test
    void expirationUsesTheSameTombstoneAndLeavesRecentRecordingsAvailable() throws Exception {
        setEnabled(true);
        UUID expired = UUID.randomUUID();
        UUID recent = UUID.randomUUID();
        String hash = Digests.sha256Hex(AUDIO);
        upload(expired, childId, AUDIO, hash, 100).andExpect(status().isCreated());
        upload(recent, childId, AUDIO, hash, 100).andExpect(status().isCreated());
        db.update("UPDATE speech_record SET created_at = CURRENT_TIMESTAMP - interval '31 days' WHERE recording_id = ?",
                expired);
        maintenance.expire();
        assertThat(state(expired)).containsExactly("DELETED");
        assertThat(state(recent)).containsExactly("READY");
        assertThat(changeCount(expired)).isEqualTo(2);
        assertThat(privateStorage.resolve("audio-volume/audio").resolve(files.key(expired))).doesNotExist();
        upload(expired, childId, AUDIO, hash, 100).andExpect(status().isGone());
    }

    @Test
    void upgradeFromVersionSixKeepsExistingChildrenOffAndPullRowsAsUpserts() {
        String schema = "previous_" + UUID.randomUUID().toString().replace("-", "");
        var migration = Flyway.configure().schemas(schema)
                .dataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        migration.target("6.1").load().migrate();
        db.update("INSERT INTO " + schema + ".family_account DEFAULT VALUES");
        db.update("INSERT INTO " + schema + ".child_profile (family_id, nickname, age_band) VALUES (1, '既有儿童', 'AGE_6')");
        db.update("INSERT INTO " + schema + ".sync_change_log (child_id, resource, value) VALUES (1, 'legacy', '{}')");
        migration.target("7").load().migrate();

        assertThat(db.queryForObject("SELECT recording_sync_enabled FROM " + schema + ".child_profile", Boolean.class))
                .isFalse();
        assertThat(db.queryForObject("SELECT operation FROM " + schema + ".sync_change_log", String.class))
                .isEqualTo("UPSERT");
    }

    private void setEnabled(boolean enabled) throws Exception {
        http.perform(put(SETTINGS.formatted(childId)).header(HttpHeaders.AUTHORIZATION, bearer(parent))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new RecordingSettings(enabled))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.recordingSyncEnabled").value(enabled));
    }

    private ResultActions upload(UUID id, long child, byte[] bytes, String hash, int duration) throws Exception {
        return http.perform(multipart(HttpMethod.PUT, RECORDS + id)
                .file(new MockMultipartFile("file", "fixture.ogg", MIME, bytes))
                .param("childId", Long.toString(child)).param("sourceEventId", UUID.randomUUID().toString())
                .param("durationMs", Integer.toString(duration)).param("sha256", hash)
                .header(HttpHeaders.AUTHORIZATION, bearer(device)));
    }

    private long addChild() {
        return db.queryForObject("INSERT INTO child_profile(family_id,nickname,age_band) VALUES (?, '测试', 'AGE_6') RETURNING id",
                Long.class, familyId);
    }

    private List<String> state(UUID id) {
        return db.queryForList("SELECT state FROM speech_record WHERE recording_id = ?", String.class, id);
    }

    private long changeCount(UUID id) {
        return db.queryForObject("SELECT count(*) FROM sync_change_log WHERE resource = ?", Long.class,
                "speech_record:" + id);
    }

    private static String path(UUID id, long child) {
        return RECORDS + id + "?childId=" + child;
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
