package com.guoyu.english.recovery;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.channels.FileChannel;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

@Component
public class RecoveryControl implements ApplicationRunner {

    private final Path root;
    private volatile byte[] key;

    public RecoveryControl(@Value("${guoyu.recovery.control-root:}") String directory) {
        root = directory.isBlank() ? null : Path.of(directory);
    }

    @Override
    public void run(ApplicationArguments args) throws IOException {
        if (root == null) {
            return;
        }
        Path active = root.resolve("receipt-key");
        if (Files.notExists(active) && Files.notExists(root.resolve("restored-epoch"))) {
            Path staging = Files.createTempFile(root, ".receipt-", ".tmp",
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
            try {
                byte[] generated = new byte[32];
                new SecureRandom().nextBytes(generated);
                Files.write(staging, generated);
                force(staging, StandardOpenOption.WRITE);
                try {
                    Files.createLink(active, staging);
                    force(root, StandardOpenOption.READ);
                } catch (FileAlreadyExistsException ignored) {
                    // 另一个启动实例已发布同一控制目录的密钥。
                }
            } finally {
                Files.deleteIfExists(staging);
            }
        }
        if (!Files.isRegularFile(active, LinkOption.NOFOLLOW_LINKS) || Files.size(active) != 32) {
            throw new IOException("恢复控制密钥缺失或损坏");
        }
        key = Files.readAllBytes(active);
    }

    public String sign(String message) {
        byte[] signingKey = key;
        if (signingKey == null) {
            return null;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingKey, "HmacSHA256"));
            return Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("恢复签名不可用", ex);
        }
    }

    public boolean restored(String epoch) {
        if (key == null) {
            return false;
        }
        try {
            Path marker = root.resolve("restored-epoch");
            return Files.isRegularFile(marker, LinkOption.NOFOLLOW_LINKS)
                    && Files.readString(marker).strip().equals(epoch);
        } catch (IOException ex) {
            throw new IllegalStateException("无法检查恢复代次", ex);
        }
    }

    public void recordRevocation(UUID deviceId) {
        if (key == null) {
            return;
        }
        try {
            Files.createFile(root.resolve(deviceId + ".revoked"),
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
            force(root, StandardOpenOption.READ);
        } catch (FileAlreadyExistsException ignored) {
            // 同设备的历史撤销标记必须跨备份保留。
        } catch (IOException ex) {
            throw new IllegalStateException("无法持久化设备撤销控制", ex);
        }
    }

    private static void force(Path path, StandardOpenOption option) throws IOException {
        try (FileChannel channel = FileChannel.open(path, option)) {
            channel.force(true);
        }
    }

    public boolean wasRevoked(UUID deviceId) {
        return key == null || !Files.notExists(root.resolve(deviceId + ".revoked"), LinkOption.NOFOLLOW_LINKS);
    }
}
