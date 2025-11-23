package com.example.barcodeapp;

import android.os.Bundle;
import android.text.TextUtils;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class LoginActivity extends AppCompatActivity {

    private EditText emailInput;
    private EditText passwordInput;
    private EditText baseUrlInput;
    private TextView errorLabel;
    private Button loginButton;
    private SessionManager sessionManager;
    private OkHttpClient client;

    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_login);

        sessionManager = new SessionManager(this);
        client = NetworkClient.getInstance();

        baseUrlInput = findViewById(R.id.baseUrlInput);
        emailInput = findViewById(R.id.emailInput);
        passwordInput = findViewById(R.id.passwordInput);
        errorLabel = findViewById(R.id.loginError);
        loginButton = findViewById(R.id.loginButton);

        baseUrlInput.setText(sessionManager.getBaseUrl());
        if (TextUtils.isEmpty(emailInput.getText())) {
            emailInput.setText("admin@example.com");
        }
        if (TextUtils.isEmpty(passwordInput.getText())) {
            passwordInput.setText("SuperSecreto123");
        }

        loginButton.setOnClickListener(v -> attemptLogin());
    }

    private void attemptLogin() {
        final String email = emailInput.getText().toString().trim();
        final String password = passwordInput.getText().toString();
        final String inputBaseUrl = baseUrlInput.getText().toString().trim();
        final String baseUrl = SessionManager.normalizeBaseUrl(inputBaseUrl);

        if (TextUtils.isEmpty(email) || TextUtils.isEmpty(password)) {
            errorLabel.setText(getString(R.string.login_error));
            errorLabel.setVisibility(TextView.VISIBLE);
            return;
        }

        loginButton.setEnabled(false);
        errorLabel.setVisibility(TextView.GONE);

        new Thread(() -> {
            try {
                String bodyJson = "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}";
                RequestBody body = RequestBody.create(bodyJson, JSON);
                Request request = new Request.Builder()
                        .url(baseUrl + "/api/auth/login")
                        .post(body)
                        .build();

                try (Response response = client.newCall(request).execute()) {
                    if (!response.isSuccessful()) {
                        String responseBody = response.body() != null ? response.body().string() : "";
                        showError("Error " + response.code() + ": " + (responseBody.isEmpty() ? "Inicio de sesión rechazado" : responseBody));
                        return;
                    }

                    String responseBody = response.body() != null ? response.body().string() : "";
                    JsonObject json = JsonParser.parseString(responseBody).getAsJsonObject();
                    String token = json.get("token").getAsString();
                    JsonObject userJson = json.getAsJsonObject("user");
                    String userName = userJson.get("name").getAsString();

                    sessionManager.saveSession(token, userName, baseUrl);
                    runOnUiThread(this::finish);
                }
            } catch (IOException e) {
                showError("No fue posible conectarse con el servidor.");
            }
        }).start();
    }

    private void showError(String message) {
        runOnUiThread(() -> {
            loginButton.setEnabled(true);
            errorLabel.setText(getString(R.string.login_error));
            errorLabel.setVisibility(TextView.VISIBLE);
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
        });
    }
}



