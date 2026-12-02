package com.guoyu.english.recovery;

import java.time.Duration;
import java.time.Instant;

import org.springframework.stereotype.Component;

import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.common.security.Digests;
import com.guoyu.english.sync.PushEvent;

@Component
public class RecoveryProofs {

    private final RecoveryControl control;

    public RecoveryProofs(RecoveryControl control) {
        this.control = control;
    }

    public String receipt(DevicePrincipal device, PushEvent event, String hash, String epoch, Instant acceptedAt) {
        if (acceptedAt == null || epoch == null) {
            return null;
        }
        String header = epoch + "." + acceptedAt.getEpochSecond();
        String signature = control.sign("receipt|" + header + "|" + identity(device, event, hash));
        return signature == null ? null : header + "." + signature;
    }

    public boolean validReceipt(DevicePrincipal device, PushEvent event, String hash, String epoch, String receipt,
            Instant now) {
        if (receipt == null || !receipt.matches("[0-9a-f-]{36}\\.\\d{1,12}\\.[A-Za-z0-9_-]{43}")) {
            return false;
        }
        String[] parts = receipt.split("\\.");
        Instant acceptedAt = Instant.ofEpochSecond(Long.parseLong(parts[1]));
        return !parts[0].equals(epoch) && !acceptedAt.isAfter(now)
                && !acceptedAt.plus(Duration.ofDays(30)).isBefore(now)
                && Digests.constantEquals(receipt, receipt(device, event, hash, parts[0], acceptedAt));
    }

    public boolean permits(DevicePrincipal device, String epoch) {
        return control.restored(epoch) && !control.wasRevoked(device.getDeviceId());
    }

    public String authorize(DevicePrincipal device, PushEvent event, String hash, String epoch, String receipt,
            Instant now) {
        // 固定签发时段使重复确认返回相同令牌，令牌寿命最多 15 分钟。
        long expires = (now.getEpochSecond() / 60) * 60 + 900;
        return ticket(device, event, hash, epoch, receipt, expires);
    }

    public boolean approved(DevicePrincipal device, PushEvent event, String hash, String epoch, String receipt,
            String token, Instant now) {
        if (token == null || !token.matches("\\d{1,12}\\.[A-Za-z0-9_-]{43}")) {
            return false;
        }
        long expires = Long.parseLong(token.split("\\.")[0]);
        return now.getEpochSecond() < expires
                && Digests.constantEquals(token, ticket(device, event, hash, epoch, receipt, expires));
    }

    private String ticket(DevicePrincipal device, PushEvent event, String hash, String epoch, String receipt,
            long expires) {
        String signature = control.sign("replay|" + epoch + "|" + expires + "|" + identity(device, event, hash)
                + "|" + Digests.sha256Hex(receipt));
        return signature == null ? null : expires + "." + signature;
    }

    private static String identity(DevicePrincipal device, PushEvent event, String hash) {
        return device.getFamilyId() + "|" + device.getDeviceId() + "|" + event.childId() + "|"
                + event.eventId().toLowerCase(java.util.Locale.ROOT) + "|" + hash;
    }
}
