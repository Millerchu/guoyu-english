package com.guoyu.english.recovery;

import java.sql.Timestamp;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.api.ParentSessionResponse;
import com.guoyu.english.auth.application.ParentSessionService;
import com.guoyu.english.auth.domain.PinRules;
import com.guoyu.english.auth.domain.TimeSource;
import com.guoyu.english.auth.infrastructure.Argon2PinHasher;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.common.security.Digests;

@Service
public class ParentRecoveryService {

    private final JdbcTemplate db;
    private final Argon2PinHasher hasher;
    private final ParentSessionService sessions;
    private final TimeSource clock;

    public ParentRecoveryService(JdbcTemplate db, Argon2PinHasher hasher, ParentSessionService sessions,
            TimeSource clock) {
        this.db = db;
        this.hasher = hasher;
        this.sessions = sessions;
        this.clock = clock;
    }

    @Transactional(rollbackFor = Exception.class)
    public ParentSessionResponse recover(ParentRecoveryRequest request) {
        if (request == null || request.code() == null || !request.code().matches("[a-f0-9]{32}")) {
            throw invalid();
        }
        PinRules.check(request.newPin());
        List<Long> families = db.queryForList("SELECT id FROM family_account FOR UPDATE", Long.class);
        Timestamp now = Timestamp.from(clock.now());
        if (families.isEmpty() || db.update("""
                DELETE FROM parent_recovery_code WHERE family_id = ? AND code_hash = ? AND expires_at > ?
                """, families.get(0), Digests.sha256Hex(request.code()), now) != 1) {
            throw invalid();
        }
        long family = families.get(0);
        db.update("UPDATE family_account SET auth_generation = auth_generation + 1 WHERE id = ?", family);
        db.update("UPDATE client_device SET revoked = true, revoked_at = ? WHERE family_id = ? AND NOT revoked",
                now, family);
        db.update("UPDATE parent_session SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL",
                now, family);
        db.update("UPDATE pair_code SET consumed_at = ? WHERE family_id = ? AND consumed_at IS NULL", now, family);
        db.update("DELETE FROM pin_attempt WHERE family_id = ?", family);
        db.update("UPDATE parent_credential SET pin_hash = ?, updated_at = ? WHERE family_id = ?",
                hasher.hash(request.newPin()), now, family);
        return sessions.issue(family, null);
    }

    private static ApiException invalid() {
        return new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
    }
}
