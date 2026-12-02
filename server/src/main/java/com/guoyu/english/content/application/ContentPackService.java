package com.guoyu.english.content.application;

import java.util.List;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.infrastructure.persistence.DeviceChildBindingMapper;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.content.api.ContentPackAsset;
import com.guoyu.english.content.api.ContentPackManifest;
import com.guoyu.english.content.api.ContentPackPage;
import com.guoyu.english.content.api.ContentPackVersion;
import com.guoyu.english.content.infrastructure.ContentPackMapper;
import com.guoyu.english.content.infrastructure.ContentPackRow;

/** 对已配对设备提供资源包目录和固定版本的文件清单。 */
@Service
public class ContentPackService {

    private static final int PAGE_SIZE = 20;
    private static final int MAX_PACK_ID_LENGTH = 64;
    private static final Pattern PACK_ID = Pattern.compile("^[a-z0-9]+(?:-[a-z0-9]+)*$");
    private static final Pattern CURSOR_VERSION = Pattern.compile("^[1-9][0-9]{0,9}$");

    private final DeviceAuthenticator deviceAuthenticator;
    private final DeviceChildBindingMapper bindingMapper;
    private final ContentPackMapper packMapper;

    public ContentPackService(DeviceAuthenticator deviceAuthenticator, DeviceChildBindingMapper bindingMapper,
            ContentPackMapper packMapper) {
        this.deviceAuthenticator = deviceAuthenticator;
        this.bindingMapper = bindingMapper;
        this.packMapper = packMapper;
    }

    @Transactional(readOnly = true)
    public ContentPackPage list(String authorization, long childId, String cursor) {
        DevicePrincipal device = deviceAuthenticator.requireActive(authorization);
        if (childId < 1 || !bindingMapper.listChildIds(device.getDeviceId()).contains(childId)) {
            throw invalidArgument();
        }

        List<ContentPackRow> rows;
        if (cursor.isEmpty()) {
            rows = packMapper.page("", 0, PAGE_SIZE + 1);
        } else {
            if (cursor.length() > MAX_PACK_ID_LENGTH + 11) {
                throw invalidArgument();
            }
            String[] parts = cursor.split(":", -1);
            if (parts.length != 2 || !validPackId(parts[0]) || !CURSOR_VERSION.matcher(parts[1]).matches()) {
                throw invalidArgument();
            }
            rows = packMapper.page(parts[0], parseVersion(parts[1]), PAGE_SIZE + 1);
        }

        List<ContentPackVersion> packs = rows.stream().limit(PAGE_SIZE)
                .map(row -> new ContentPackVersion(row.packId(), row.packVersion(), row.lessonId(),
                        row.lessonVersion(), row.minAppVersion()))
                .toList();
        String nextCursor = null;
        if (rows.size() > PAGE_SIZE) {
            ContentPackVersion last = packs.get(PAGE_SIZE - 1);
            nextCursor = last.packId() + ":" + last.version();
        }
        return new ContentPackPage(packs, nextCursor);
    }

    @Transactional(readOnly = true)
    public ContentPackManifest manifest(String authorization, String packId, int version) {
        deviceAuthenticator.requireActive(authorization);
        if (!validPackId(packId) || version < 1) {
            throw invalidArgument();
        }
        ContentPackRow row = packMapper.find(packId, version);
        if (row == null) {
            throw new ApiException(ApiCode.PACK_VERSION_EXPIRED, ApiCode.PACK_VERSION_EXPIRED.name());
        }

        List<ContentPackAsset> assets = packMapper.listAssets(packId, version).stream()
                .map(asset -> new ContentPackAsset(asset.storageKey(), asset.sizeBytes(), asset.sha256(), asset.mime()))
                .toList();
        if (assets.isEmpty()) {
            throw new IllegalStateException("资源包版本缺少文件清单");
        }
        return new ContentPackManifest(row.packId(), row.packVersion(), row.lessonId(), row.lessonVersion(),
                row.minAppVersion(), assets);
    }

    private static boolean validPackId(String packId) {
        return packId.length() <= MAX_PACK_ID_LENGTH && PACK_ID.matcher(packId).matches();
    }

    private static int parseVersion(String value) {
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException exception) {
            throw invalidArgument();
        }
    }

    private static ApiException invalidArgument() {
        return new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
    }
}
