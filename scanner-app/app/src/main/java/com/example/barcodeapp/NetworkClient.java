package com.example.barcodeapp;

import okhttp3.OkHttpClient;
import okhttp3.logging.HttpLoggingInterceptor;

public class NetworkClient {
    private static OkHttpClient instance;

    public static OkHttpClient getInstance() {
        if (instance == null) {
            HttpLoggingInterceptor interceptor = new HttpLoggingInterceptor();
            interceptor.setLevel(HttpLoggingInterceptor.Level.BASIC);
            instance = new OkHttpClient.Builder()
                    .addInterceptor(interceptor)
                    .build();
        }
        return instance;
    }
}
