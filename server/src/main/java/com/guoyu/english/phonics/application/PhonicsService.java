package com.guoyu.english.phonics.application;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guoyu.english.auth.application.DeviceAuthenticator;
import com.guoyu.english.auth.domain.DevicePrincipal;
import com.guoyu.english.auth.infrastructure.persistence.DeviceChildBindingMapper;
import com.guoyu.english.common.api.ApiCode;
import com.guoyu.english.common.api.ApiException;
import com.guoyu.english.content.api.ContentPackAsset;
import com.guoyu.english.phonics.api.PhonicsItem;
import com.guoyu.english.phonics.api.PhonicsOption;
import com.guoyu.english.phonics.api.PhonicsPractice;
import com.guoyu.english.phonics.infrastructure.PhonicsMapper;
import com.guoyu.english.phonics.infrastructure.PhonicsOptionRow;

/** 向绑定设备下发一组自然拼读练习，供儿童本机作答。 */
@Service
public class PhonicsService {

    private static final String PACK_ID = "phonics-001";

    private final DeviceAuthenticator devices;
    private final DeviceChildBindingMapper bindings;
    private final PhonicsMapper phonics;

    public PhonicsService(DeviceAuthenticator devices, DeviceChildBindingMapper bindings, PhonicsMapper phonics) {
        this.devices = devices;
        this.bindings = bindings;
        this.phonics = phonics;
    }

    @Transactional(readOnly = true)
    public PhonicsPractice today(String authorization, long childId) {
        DevicePrincipal device = devices.requireActive(authorization);
        if (childId < 1 || !bindings.listChildIds(device.getDeviceId()).contains(childId)) {
            throw new ApiException(ApiCode.INVALID_ARGUMENT, ApiCode.INVALID_ARGUMENT.name());
        }

        Integer version = phonics.findLatestVersion(PACK_ID);
        if (version == null) {
            throw new IllegalStateException("缺少已发布的自然拼读练习 " + PACK_ID);
        }

        Map<String, List<PhonicsOption>> optionsByItem = phonics.listOptions(PACK_ID, version).stream()
                .collect(Collectors.groupingBy(PhonicsOptionRow::itemId,
                        Collectors.mapping(option -> new PhonicsOption(option.optionId(), option.word(),
                                option.image(), option.audio()), Collectors.toUnmodifiableList())));
        List<PhonicsItem> items = phonics.listItems(PACK_ID, version).stream()
                .map(item -> new PhonicsItem(item.itemId(), item.letter(), item.phoneme(), item.position(),
                        item.audio(), item.correctOptionId(), optionsByItem.get(item.itemId())))
                .toList();
        List<ContentPackAsset> assets = phonics.listAssets(PACK_ID, version).stream()
                .map(asset -> new ContentPackAsset(asset.storageKey(), asset.sizeBytes(), asset.sha256(), asset.mime()))
                .toList();
        if (items.isEmpty() || assets.isEmpty()) {
            throw new IllegalStateException("自然拼读练习缺少题目或文件 " + PACK_ID + ":" + version);
        }
        return new PhonicsPractice(PACK_ID, version, items, assets);
    }
}
