package com.example.barcodeapp;

import android.content.Context;
import android.content.SharedPreferences;

public class SessionManager {
    private static final String PREF_NAME = "erp_scanner_prefs";
    private static final String TOKEN_KEY = "token";
    private static final String USER_NAME_KEY = "user_name";
    private static final String BASE_URL_KEY = "base_url";
    private static final String DEFAULT_BASE_URL = "http://192.168.80.12:3000";

    private final SharedPreferences preferences;

    public SessionManager(Context context) {
        this.preferences = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public void saveSession(String token, String userName, String baseUrl) {
        String normalizedBaseUrl = normalizeBaseUrl(baseUrl);
        preferences.edit()
                .putString(TOKEN_KEY, token)
                .putString(USER_NAME_KEY, userName)
                .putString(BASE_URL_KEY, normalizedBaseUrl)
                .apply();
    }

    public String getToken() {
        return preferences.getString(TOKEN_KEY, null);
    }

    public boolean hasToken() {
        return getToken() != null;
    }

    public String getUserName() {
        return preferences.getString(USER_NAME_KEY, "");
    }

    public String getBaseUrl() {
        String stored = preferences.getString(BASE_URL_KEY, DEFAULT_BASE_URL);
        return normalizeBaseUrl(stored);
    }

    public void clear() {
        preferences.edit().clear().apply();
    }

    public static String normalizeBaseUrl(String baseUrl) {
        if (baseUrl == null) {
            return DEFAULT_BASE_URL;
        }
        String trimmed = baseUrl.trim();
        if (trimmed.isEmpty()) {
            return DEFAULT_BASE_URL;
        }

        // Drop trailing slashes to avoid accidental double separators
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }

        // If the user provided the API suffix, remove it so we can append paths consistently
        if (trimmed.endsWith("/api")) {
            trimmed = trimmed.substring(0, trimmed.length() - 4);
        }

        return trimmed.isEmpty() ? DEFAULT_BASE_URL : trimmed;
    }
}
