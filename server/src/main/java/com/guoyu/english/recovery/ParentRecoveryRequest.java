package com.guoyu.english.recovery;

public record ParentRecoveryRequest(String code, String newPin) {
    @Override
    public String toString() {
        return "ParentRecoveryRequest{redacted}";
    }
}
