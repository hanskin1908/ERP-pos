package com.example.barcodeapp;

import android.Manifest;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.text.InputType;
import android.text.TextUtils;
import android.view.View;
import android.view.LayoutInflater;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ArrayAdapter;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AlertDialog;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import android.util.Log;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.journeyapps.barcodescanner.ScanContract;
import com.journeyapps.barcodescanner.ScanOptions;
import com.google.android.material.tabs.TabLayout;
import com.google.android.material.textfield.MaterialAutoCompleteTextView;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

public class MainActivity extends AppCompatActivity {

    private TextView lastScanValue;
    private TextView validationMessage;
    private TextView currentUserValue;
    private TextInputLayout productNameLayout;
    private TextInputLayout productPriceLayout;
    private TextInputEditText productNameInput;
    private TextInputEditText productPriceInput;
    private Button addToInvoiceButton;
    private Button clearInvoiceButton;
    private Button generateInvoiceButton;
    private RecyclerView invoiceItemsRecycler;
    private TextView invoiceTotalValue;
    private TextInputLayout customerLayout;
    private MaterialAutoCompleteTextView customerAutoComplete;
    private Button addToPosDraftButton;
    private Button clearPosDraftButton;
    private Button generatePosDraftButton;
    private RecyclerView posDraftItemsRecycler;
    private TextView posDraftTotalValue;
    private TextInputLayout posCustomerLayout;
    private MaterialAutoCompleteTextView posCustomerAutoComplete;
    private LinearLayout posDraftSectionContainer;
    private TextInputLayout movementProductIdLayout;
    private TextInputEditText movementProductIdInput;
    private TextView movementProductNameValue;
    private LinearLayout productSectionContainer;
    private LinearLayout movementSectionContainer;
    private LinearLayout invoiceSectionContainer;
    private TabLayout sectionTabs;
    private TextInputLayout movementWarehouseLayout;
    private MaterialAutoCompleteTextView movementWarehouseInput;
    private TextInputLayout movementTypeLayout;
    private MaterialAutoCompleteTextView movementTypeInput;
    private TextInputLayout movementQuantityLayout;
    private TextInputEditText movementQuantityInput;
    private Button registerMovementButton;
    private final List<InvoiceItem> invoiceItems = new ArrayList<>();
    private InvoiceItemsAdapter invoiceItemsAdapter;
    private boolean invoiceSubmissionInProgress = false;
    private final List<InvoiceItem> posDraftItems = new ArrayList<>();
    private InvoiceItemsAdapter posDraftItemsAdapter;
    private boolean posDraftSubmissionInProgress = false;
    private final List<CustomerOption> customerOptions = new ArrayList<>();
    private ArrayAdapter<String> customerAdapter;
    private String selectedCustomerId;
    private String selectedPosCustomerId;
    private Button updateProductButton;
    private boolean customersLoaded = false;
    private final List<WarehouseOption> warehouseOptions = new ArrayList<>();
    private ArrayAdapter<String> movementWarehouseAdapter;
    private boolean warehousesLoaded = false;
    private String selectedWarehouseId;
    private String lastCode;
    private boolean torchEnabled = false;
    private boolean beepEnabled = true;
    private boolean vibrateEnabled = true;
    private ArrayAdapter<String> movementTypeAdapter;
    private int currentSection = TAB_PRODUCT;

    private SessionManager sessionManager;
    private OkHttpClient httpClient;
    private boolean launchingLogin = false;
    private String lastProductId;
    private String lastProductSku;
    private String lastProductName;
    private boolean productCreatedThisAttempt = false;
    private boolean lastProductLookupNotFound = false;
    private static final int CAMERA_PERMISSION_REQUEST = 1001;
    private static final int TAB_PRODUCT = 0;
    private static final int TAB_MOVEMENT = 1;
    private static final int TAB_INVOICE = 2;
    private static final int TAB_POS = 3;

    private static final MediaType JSON = MediaType.get("application/json; charset=utf-8");

    private final androidx.activity.result.ActivityResultLauncher<ScanOptions> scanLauncher =
            registerForActivityResult(new ScanContract(), result -> {
                if (result.getContents() != null) {
                    resetProductFormForNewScan();
                    lastCode = result.getContents();
                    lastScanValue.setText(lastCode);
                    if (isValidCode(lastCode)) {
                        validationMessage.setVisibility(View.GONE);
                        if (addToInvoiceButton != null) {
                            addToInvoiceButton.setEnabled(true);
                            if (addToPosDraftButton != null) {
                                addToPosDraftButton.setEnabled(true);
                            }
                        }
                        if (currentSection == TAB_MOVEMENT) {
                            if (movementProductIdLayout != null) {
                                movementProductIdLayout.setError(null);
                            }
                            if (movementProductIdInput != null) {
                                movementProductIdInput.setText(lastCode);
                            }
                            if (movementProductNameValue != null) {
                                movementProductNameValue.setText(getString(R.string.movement_product_loading));
                            }
                            fetchMovementProductDetails(lastCode);
                        }
                    } else {
                        validationMessage.setVisibility(View.VISIBLE);
                        validationMessage.setText(getString(R.string.invalid_code));
                        if (addToInvoiceButton != null) {
            addToInvoiceButton.setEnabled(false);
            if (addToPosDraftButton != null) {
                addToPosDraftButton.setEnabled(false);
            }
        }
        if (addToPosDraftButton != null) {
            addToPosDraftButton.setEnabled(false);
        }
                        if (movementProductIdInput != null) {
                            movementProductIdInput.setText("");
                        }
                        if (movementProductNameValue != null) {
                            movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
                        }
                        selectedWarehouseId = null;
                        if (movementWarehouseInput != null) {
                            movementWarehouseInput.setText("", false);
                            movementWarehouseInput.setEnabled(warehousesLoaded && !warehouseOptions.isEmpty());
                        }
                        if (movementWarehouseLayout != null) {
                            movementWarehouseLayout.setError(null);
                        }
                        if (movementProductIdLayout != null) {
                            movementProductIdLayout.setError(null);
                        }
                        lastProductLookupNotFound = false;
                    }
                    if (vibrateEnabled) {
                        vibrateDevice();
                    }
                } else {
                    Toast.makeText(this, "Lectura cancelada", Toast.LENGTH_SHORT).show();
                }
            });

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        sessionManager = new SessionManager(this);
        httpClient = NetworkClient.getInstance();

        lastScanValue = findViewById(R.id.lastScanValue);
        validationMessage = findViewById(R.id.validationMessage);
        currentUserValue = findViewById(R.id.currentUserValue);
        productNameLayout = findViewById(R.id.productNameLayout);
        productPriceLayout = findViewById(R.id.productPriceLayout);
        productNameInput = findViewById(R.id.productNameInput);
        productPriceInput = findViewById(R.id.productPriceInput);
        addToInvoiceButton = findViewById(R.id.addToInvoiceButton);
        clearInvoiceButton = findViewById(R.id.clearInvoiceButton);
        generateInvoiceButton = findViewById(R.id.generateInvoiceButton);
        invoiceItemsRecycler = findViewById(R.id.invoiceItemsRecycler);
        invoiceTotalValue = findViewById(R.id.invoiceTotalValue);
        customerLayout = findViewById(R.id.customerLayout);
        customerAutoComplete = findViewById(R.id.customerAutoComplete);
        posCustomerLayout = findViewById(R.id.posCustomerLayout);
        posCustomerAutoComplete = findViewById(R.id.posCustomerAutoComplete);
        posDraftSectionContainer = findViewById(R.id.posSection);
        posDraftItemsRecycler = findViewById(R.id.posDraftItemsRecycler);
        posDraftTotalValue = findViewById(R.id.posDraftTotalValue);
        addToPosDraftButton = findViewById(R.id.addToPosDraftButton);
        clearPosDraftButton = findViewById(R.id.clearPosDraftButton);
        generatePosDraftButton = findViewById(R.id.generatePosDraftButton);
        movementProductIdLayout = findViewById(R.id.movementProductIdLayout);
        movementProductIdInput = findViewById(R.id.movementProductIdInput);
        movementProductNameValue = findViewById(R.id.movementProductNameValue);
        updateProductButton = findViewById(R.id.updateProductButton);
        Button scanButton = findViewById(R.id.scanButton);
        Button sendButton = findViewById(R.id.sendButton);
        Button logoutButton = findViewById(R.id.logoutButton);
        Switch torchSwitch = findViewById(R.id.torchSwitch);
        Switch beepSwitch = findViewById(R.id.beepSwitch);
        Switch vibrateSwitch = findViewById(R.id.vibrateSwitch);

        invoiceItemsAdapter = new InvoiceItemsAdapter(invoiceItems, this::removeInvoiceItem);
        invoiceItemsRecycler.setLayoutManager(new LinearLayoutManager(this));
        invoiceItemsRecycler.setAdapter(invoiceItemsAdapter);

        if (posDraftItemsRecycler != null) {
            posDraftItemsAdapter = new InvoiceItemsAdapter(posDraftItems, this::removePosDraftItem);
            posDraftItemsRecycler.setLayoutManager(new LinearLayoutManager(this));
            posDraftItemsRecycler.setAdapter(posDraftItemsAdapter);
        }

        customerAdapter = new ArrayAdapter<>(this, android.R.layout.simple_dropdown_item_1line, new ArrayList<>());
        customerAutoComplete.setAdapter(customerAdapter);
        customerAutoComplete.setThreshold(0);
        customerAutoComplete.setEnabled(false);
        customerAutoComplete.setOnItemClickListener((adapterView, view1, position, id) -> {
            if (position >= 0 && position < customerOptions.size()) {
                CustomerOption option = customerOptions.get(position);
                selectedCustomerId = option.id;
                customerLayout.setError(null);
            }
        });
        customerAutoComplete.setOnFocusChangeListener((v, hasFocus) -> {
            if (hasFocus && customerAdapter != null && customerAdapter.getCount() > 0) {
                customerAutoComplete.showDropDown();
            }
        });
        customerAutoComplete.setOnClickListener(v -> {
            if (customerAdapter != null && customerAdapter.getCount() > 0) {
                customerAutoComplete.showDropDown();
            }
        });

        if (posCustomerAutoComplete != null) {
            posCustomerAutoComplete.setAdapter(customerAdapter);
            posCustomerAutoComplete.setThreshold(0);
            posCustomerAutoComplete.setEnabled(false);
            posCustomerAutoComplete.setOnItemClickListener((adapterView, view1, position, id) -> {
                if (position >= 0 && position < customerOptions.size()) {
                    CustomerOption option = customerOptions.get(position);
                    selectedPosCustomerId = option.id;
                    if (posCustomerLayout != null) {
                        posCustomerLayout.setError(null);
                    }
                }
            });
            posCustomerAutoComplete.setOnFocusChangeListener((v, hasFocus) -> {
                if (hasFocus && customerAdapter != null && customerAdapter.getCount() > 0) {
                    posCustomerAutoComplete.showDropDown();
                }
            });
            posCustomerAutoComplete.setOnClickListener(v -> {
                if (customerAdapter != null && customerAdapter.getCount() > 0) {
                    posCustomerAutoComplete.showDropDown();
                }
            });
        }

        productSectionContainer = findViewById(R.id.productSection);
        movementSectionContainer = findViewById(R.id.movementSection);
        invoiceSectionContainer = findViewById(R.id.invoiceSection);
        sectionTabs = findViewById(R.id.sectionTabs);
        movementWarehouseLayout = findViewById(R.id.movementWarehouseLayout);
        movementWarehouseInput = findViewById(R.id.movementWarehouseInput);
        movementTypeLayout = findViewById(R.id.movementTypeLayout);
        movementTypeInput = findViewById(R.id.movementTypeInput);
        movementQuantityLayout = findViewById(R.id.movementQuantityLayout);
        movementQuantityInput = findViewById(R.id.movementQuantityInput);
        registerMovementButton = findViewById(R.id.registerMovementButton);

        movementWarehouseAdapter = new ArrayAdapter<>(this, android.R.layout.simple_dropdown_item_1line, new ArrayList<>());
        movementWarehouseInput.setAdapter(movementWarehouseAdapter);
        movementWarehouseInput.setThreshold(0);
        movementWarehouseInput.setEnabled(false);
        movementWarehouseInput.setOnItemClickListener((adapterView, view1, position, id) -> {
            if (position >= 0 && position < warehouseOptions.size()) {
                WarehouseOption option = warehouseOptions.get(position);
                selectedWarehouseId = option.id;
                lastProductLookupNotFound = false;
                if (movementWarehouseLayout != null) {
                    movementWarehouseLayout.setError(null);
                }
                if (movementWarehouseInput != null) {
                    movementWarehouseInput.setText(option.display, false);
                }
            }
        });
        movementWarehouseInput.setOnFocusChangeListener((v, hasFocus) -> {
            if (hasFocus) {
                if (!warehousesLoaded) {
                    loadWarehouses();
                } else {
                    movementWarehouseInput.showDropDown();
                }
            }
        });
        movementWarehouseInput.setOnClickListener(v -> {
            if (!warehousesLoaded) {
                loadWarehouses();
            } else {
                movementWarehouseInput.showDropDown();
            }
        });

        movementTypeAdapter = new ArrayAdapter<>(this, android.R.layout.simple_dropdown_item_1line,
                getResources().getStringArray(R.array.movement_type_options));
        movementTypeInput.setAdapter(movementTypeAdapter);
        movementTypeInput.setOnFocusChangeListener((v, hasFocus) -> {
            if (hasFocus) {
                movementTypeInput.showDropDown();
            }
        });
        movementTypeInput.setOnClickListener(v -> movementTypeInput.showDropDown());

        sectionTabs.removeAllTabs();
        sectionTabs.addTab(sectionTabs.newTab().setText(R.string.section_product), TAB_PRODUCT == currentSection);
        sectionTabs.addTab(sectionTabs.newTab().setText(R.string.section_movement), TAB_MOVEMENT == currentSection);
        sectionTabs.addTab(sectionTabs.newTab().setText(R.string.section_invoice), TAB_INVOICE == currentSection);
        sectionTabs.addTab(sectionTabs.newTab().setText(R.string.section_pos), TAB_POS == currentSection);
        sectionTabs.addOnTabSelectedListener(new TabLayout.OnTabSelectedListener() {
            @Override
            public void onTabSelected(TabLayout.Tab tab) {
                if (tab != null) {
                    showSection(tab.getPosition());
                }
            }

            @Override
            public void onTabUnselected(TabLayout.Tab tab) {
                // no-op
            }

            @Override
            public void onTabReselected(TabLayout.Tab tab) {
                if (tab != null) {
                    showSection(tab.getPosition());
                }
            }
        });
        TabLayout.Tab initialTab = sectionTabs.getTabAt(currentSection);
        if (initialTab != null) {
            initialTab.select();
        }
        showSection(currentSection);

        currentUserValue.setText(getString(R.string.no_session));
        scanButton.setOnClickListener(v -> launchScanner());
        sendButton.setOnClickListener(v -> sendToErp());
        addToInvoiceButton.setOnClickListener(v -> addCurrentProductToInvoice());
        clearInvoiceButton.setOnClickListener(v -> clearInvoiceItems(true));
        generateInvoiceButton.setOnClickListener(v -> generateInvoice());
        addToPosDraftButton.setOnClickListener(v -> addCurrentProductToPosDraft());
        clearPosDraftButton.setOnClickListener(v -> clearPosDraftItems(true));
        generatePosDraftButton.setOnClickListener(v -> generatePosDraft());
        registerMovementButton.setOnClickListener(v -> submitMovement());
        updateProductButton.setOnClickListener(v -> submitProductUpdate());
        logoutButton.setOnClickListener(v -> {
            sessionManager.clear();
            navigateToLogin();
        });

        torchSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> torchEnabled = isChecked);
        beepSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> beepEnabled = isChecked);
        vibrateSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> vibrateEnabled = isChecked);

        addToInvoiceButton.setEnabled(false);

        if (addToPosDraftButton != null) {

            addToPosDraftButton.setEnabled(false);

        }
        updateInvoiceTotal();
        updateInvoiceActionButtons();

        ensureCameraPermission();
        if (!sessionManager.hasToken()) {
            navigateToLogin();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!sessionManager.hasToken()) {
            currentUserValue.setText(getString(R.string.no_session));
            customersLoaded = false;
            selectedCustomerId = null;
            warehousesLoaded = false;
            selectedWarehouseId = null;
            if (customerAdapter != null) {
                customerAdapter.clear();
                customerAdapter.notifyDataSetChanged();
            }
            if (customerAutoComplete != null) {
                customerAutoComplete.setText("", false);
                customerAutoComplete.setEnabled(false);
            }
            if (posCustomerAutoComplete != null) {
                posCustomerAutoComplete.setText("", false);
                posCustomerAutoComplete.setEnabled(false);
            }
            if (movementWarehouseAdapter != null) {
                movementWarehouseAdapter.clear();
                movementWarehouseAdapter.notifyDataSetChanged();
            }
            if (movementWarehouseInput != null) {
                movementWarehouseInput.setText("", false);
                movementWarehouseInput.setEnabled(false);
            }
            if (movementWarehouseLayout != null) {
                movementWarehouseLayout.setError(null);
            }
            clearInvoiceItems(false);
            updateInvoiceActionButtons();
            if (!launchingLogin) {
                navigateToLogin();
            }
        } else {
            launchingLogin = false;
            currentUserValue.setText(sessionManager.getUserName());
            if (!customersLoaded) {
                loadCustomers();
            }
            if (!warehousesLoaded) {
                loadWarehouses();
            }
            if (registerMovementButton != null) {
                registerMovementButton.setEnabled(true);
            }
            if (addToInvoiceButton != null) {
                addToInvoiceButton.setEnabled(isValidCode(lastCode));
                if (addToPosDraftButton != null) {
                    addToPosDraftButton.setEnabled(isValidCode(lastCode));
                }
            }
            if (customerAutoComplete != null) {
                customerAutoComplete.setEnabled(customersLoaded && !customerOptions.isEmpty());
            }
            if (movementWarehouseInput != null) {
                movementWarehouseInput.setEnabled(warehousesLoaded && !warehouseOptions.isEmpty());
            }
        }
        showSection(currentSection);
    }

    private void navigateToLogin() {
        launchingLogin = true;
        Intent intent = new Intent(this, LoginActivity.class);
        startActivity(intent);
    }

    private void launchScanner() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            Toast.makeText(this, "Se requiere permiso de camara.", Toast.LENGTH_SHORT).show();
            ensureCameraPermission();
            return;
        }

        ScanOptions options = new ScanOptions();
        options.setPrompt("Enfoca el codigo de barras");
        options.setBeepEnabled(beepEnabled);
        options.setOrientationLocked(false);
        options.setDesiredBarcodeFormats(ScanOptions.ALL_CODE_TYPES);
        options.setTorchEnabled(torchEnabled);
        scanLauncher.launch(options);
    }

    private void resetProductFormForNewScan() {
        lastProductId = null;
        lastProductSku = null;
        lastProductName = null;
        lastProductLookupNotFound = false;
        productCreatedThisAttempt = false;
        if (productNameLayout != null) {
            productNameLayout.setError(null);
        }
        if (productPriceLayout != null) {
            productPriceLayout.setError(null);
        }
        if (productNameInput != null) {
            productNameInput.setText("");
        }
        if (productPriceInput != null) {
            productPriceInput.setText("");
        }
        if (movementProductIdLayout != null) {
            movementProductIdLayout.setError(null);
        }
        if (movementProductIdInput != null) {
            movementProductIdInput.setText("");
        }
        if (movementProductNameValue != null) {
            movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
        }
        if (updateProductButton != null) {
            updateProductButton.setVisibility(View.GONE);
            updateProductButton.setEnabled(true);
        }
        if (addToInvoiceButton != null) {
            addToInvoiceButton.setEnabled(false);
            if (addToPosDraftButton != null) {
                addToPosDraftButton.setEnabled(false);
            }
        }
        if (addToPosDraftButton != null) {
            addToPosDraftButton.setEnabled(false);
        }
    }

    private void showSection(int section) {
        currentSection = section;
        if (productSectionContainer != null) {
            productSectionContainer.setVisibility(section == TAB_PRODUCT ? View.VISIBLE : View.GONE);
        }
        if (movementSectionContainer != null) {
            movementSectionContainer.setVisibility(section == TAB_MOVEMENT ? View.VISIBLE : View.GONE);
        }
        if (invoiceSectionContainer != null) {
            invoiceSectionContainer.setVisibility(section == TAB_INVOICE ? View.VISIBLE : View.GONE);
        }
        if (posDraftSectionContainer != null) {
            posDraftSectionContainer.setVisibility(section == TAB_POS ? View.VISIBLE : View.GONE);
        }
        if (sectionTabs != null && sectionTabs.getSelectedTabPosition() != section) {
            TabLayout.Tab tab = sectionTabs.getTabAt(section);
            if (tab != null) {
                tab.select();
            }
        }
        if (section == TAB_MOVEMENT) {
            if (!warehousesLoaded) {
                loadWarehouses();
            } else if (movementWarehouseInput != null) {
                movementWarehouseInput.setEnabled(!warehouseOptions.isEmpty());
            }
            populateMovementFields();
            if (isValidCode(lastCode) && TextUtils.isEmpty(lastProductName) && !lastProductLookupNotFound) {
                fetchMovementProductDetails(lastCode);
            } else if (!isValidCode(lastCode) && movementProductNameValue != null) {
                movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
            }
        } else if (section == TAB_POS) {
            if (!customersLoaded) {
                loadCustomers();
            }
            if (posCustomerAutoComplete != null) {
                posCustomerAutoComplete.setEnabled(customersLoaded && !customerOptions.isEmpty());
                if (selectedPosCustomerId == null && customersLoaded && !customerOptions.isEmpty()) {
                    posCustomerAutoComplete.setText(getString(R.string.pos_customer_walkin), false);
                }
            }
            if (addToPosDraftButton != null) {
                boolean hasCode = isValidCode(lastCode);
                addToPosDraftButton.setEnabled(hasCode);
                if (hasCode && TextUtils.isEmpty(lastProductId) && !lastProductLookupNotFound) {
                    new Thread(() -> ensureProductDetails(lastCode, false)).start();
                }
            }
            updatePosDraftActionButtons();
        }
    }

    private void populateMovementFields() {
        if (movementProductIdInput != null) {
            String displayCode = "";
            if (!TextUtils.isEmpty(lastCode)) {
                displayCode = lastCode.trim();
            } else if (!TextUtils.isEmpty(lastProductSku)) {
                displayCode = lastProductSku;
            }
            movementProductIdInput.setText(displayCode);
        }
        if (movementProductNameValue != null) {
            if (!TextUtils.isEmpty(lastProductName)) {
                movementProductNameValue.setText(lastProductName);
            } else if (lastProductLookupNotFound) {
                movementProductNameValue.setText(getString(R.string.movement_product_not_found));
            } else if (TextUtils.isEmpty(lastCode)) {
                movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
            }
        }
        if (movementProductIdLayout != null) {
            movementProductIdLayout.setError(lastProductLookupNotFound
                    ? getString(R.string.movement_product_not_found)
                    : null);
        }
        if (movementWarehouseInput != null) {
            if (!TextUtils.isEmpty(selectedWarehouseId) && warehousesLoaded) {
                String display = null;
                for (WarehouseOption option : warehouseOptions) {
                    if (option.id.equals(selectedWarehouseId)) {
                        display = option.display;
                        break;
                    }
                }
                if (display != null) {
                    movementWarehouseInput.setText(display, false);
                }
            }
            movementWarehouseInput.setEnabled(warehousesLoaded && !warehouseOptions.isEmpty());
        }
        if (movementWarehouseLayout != null) {
            movementWarehouseLayout.setError(null);
        }
    }

    private void fetchMovementProductDetails(String code) {
        if (TextUtils.isEmpty(code)) {
            if (movementProductNameValue != null) {
                movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
            }
            return;
        }
        lastProductLookupNotFound = false;
        if (movementProductIdLayout != null) {
            movementProductIdLayout.setError(null);
        }
        if (movementProductNameValue != null) {
            movementProductNameValue.setText(getString(R.string.movement_product_loading));
        }
        new Thread(() -> {
            boolean ready = ensureProductDetails(code, false);
            runOnUiThread(() -> {
                if (ready && !TextUtils.isEmpty(lastProductName)) {
                    populateMovementFields();
                } else if (lastProductLookupNotFound) {
                    if (movementProductNameValue != null) {
                        movementProductNameValue.setText(getString(R.string.movement_product_not_found));
                    }
                    if (movementProductIdLayout != null) {
                        movementProductIdLayout.setError(getString(R.string.movement_product_not_found));
                    }
                } else if (movementProductNameValue != null) {
                    movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
                }
            });
        }).start();
    }

    private void sendToErp() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        if (!isValidCode(lastCode)) {
            validationMessage.setVisibility(View.VISIBLE);
            validationMessage.setText(getString(R.string.invalid_code));
            Toast.makeText(this, "Primero escanea un codigo.", Toast.LENGTH_SHORT).show();
            return;
        }

        validationMessage.setVisibility(View.GONE);

        new Thread(() -> {
            String trimmedCode = lastCode.trim();
            productCreatedThisAttempt = false;
            try {
                processScanWithAutoCreation(trimmedCode);
            } catch (IOException e) {
                runOnUiThread(() ->
                        Toast.makeText(this, "Fallo de red al contactar el ERP.", Toast.LENGTH_SHORT).show());
            }
        }).start();
    }

    private void processScanWithAutoCreation(String code) throws IOException {
        Response response = executeScanLookup(code);
        try {
            if (response.isSuccessful()) {
                handleScanSuccess(response);
                return;
            }

            int status = response.code();
            if (status == 401) {
                handleSessionExpired();
                return;
            }

            if (status == 404) {
                if (attemptAutoCreateProduct(code)) {
                    Response retryResponse = executeScanLookup(code);
                    try {
                        if (retryResponse.isSuccessful()) {
                            handleScanSuccess(retryResponse);
                        } else {
                            int retryStatus = retryResponse.code();
                            if (retryStatus == 401) {
                                handleSessionExpired();
                            } else {
                                showScanError(retryStatus, true);
                            }
                        }
                    } finally {
                        retryResponse.close();
                    }
                } else {
                    showScanError(404, false);
                }
                return;
            }

            showScanError(status, false);
        } finally {
            response.close();
        }
    }

    private Response executeScanLookup(String code) throws IOException {
        JsonObject payload = new JsonObject();
        payload.addProperty("code", code);
        payload.addProperty("mode", "LOOKUP");

        RequestBody body = RequestBody.create(payload.toString(), JSON);
        Request request = new Request.Builder()
                .url(sessionManager.getBaseUrl() + "/api/inventory/scans")
                .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                .post(body)
                .build();

        return httpClient.newCall(request).execute();
    }

    private boolean attemptAutoCreateProduct(String code) {
        String name = productNameInput != null && productNameInput.getText() != null
                ? productNameInput.getText().toString().trim()
                : "";
        String priceText = productPriceInput != null && productPriceInput.getText() != null
                ? productPriceInput.getText().toString().trim()
                : "";

        boolean valid = true;

        if (TextUtils.isEmpty(name)) {
            runOnUiThread(() -> {
                if (productNameLayout != null) {
                    productNameLayout.setError(getString(R.string.product_create_missing_name));
                }
                if (productNameInput != null) {
                    productNameInput.requestFocus();
                }
            });
            valid = false;
        } else {
            runOnUiThread(() -> {
                if (productNameLayout != null) {
                    productNameLayout.setError(null);
                }
            });
        }

        Double priceValue = parsePriceValue(priceText);
        if (priceValue == null || priceValue < 0) {
            runOnUiThread(() -> {
                if (productPriceLayout != null) {
                    productPriceLayout.setError(getString(R.string.product_create_missing_price));
                }
                if (productPriceInput != null) {
                    productPriceInput.requestFocus();
                }
            });
            valid = false;
        } else {
            runOnUiThread(() -> {
                if (productPriceLayout != null) {
                    productPriceLayout.setError(null);
                }
            });
        }

        if (!valid) {
            return false;
        }

        JsonObject payload = new JsonObject();
        payload.addProperty("sku", code);
        payload.addProperty("name", name);
        payload.addProperty("description", "Creado automaticamente desde el lector movil");
        payload.addProperty("unitPrice", priceValue);

        RequestBody body = RequestBody.create(payload.toString(), JSON);
        Request request = new Request.Builder()
                .url(sessionManager.getBaseUrl() + "/api/inventory/products")
                .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                .post(body)
                .build();

        try (Response response = httpClient.newCall(request).execute()) {
            if (response.isSuccessful()) {
                String responseBody = response.body() != null ? response.body().string() : "";
                try {
                    JsonObject product = JsonParser.parseString(responseBody).getAsJsonObject();
                    lastProductId = product.has("id") && !product.get("id").isJsonNull()
                            ? product.get("id").getAsString()
                            : null;
                    lastProductSku = product.has("sku") && !product.get("sku").isJsonNull()
                            ? product.get("sku").getAsString()
                            : code;
                } catch (Exception parseException) {
                    Log.e("ScannerApp", "Error parseando producto creado", parseException);
                    lastProductId = null;
                    lastProductSku = code;
                }
                lastProductName = name;
                lastProductLookupNotFound = false;
                productCreatedThisAttempt = true;
                runOnUiThread(() -> {
                    if (productNameLayout != null) {
                        productNameLayout.setError(null);
                    }
                    if (productPriceLayout != null) {
                        productPriceLayout.setError(null);
                    }
                    if (currentSection == TAB_MOVEMENT) {
                        populateMovementFields();
                    }
                    Toast.makeText(this, "Producto creado correctamente.", Toast.LENGTH_SHORT).show();
                });
                return true;
            }

            int status = response.code();
            if (status == 401) {
                handleSessionExpired();
                return false;
            }

            if (status == 409) {
                runOnUiThread(() ->
                        Toast.makeText(this, "El producto ya existia, reintentando consulta.", Toast.LENGTH_SHORT).show());
                return true;
            }

            runOnUiThread(() ->
                    Toast.makeText(this, "No se pudo crear el producto (" + status + ")", Toast.LENGTH_SHORT).show());
        } catch (IOException e) {
            runOnUiThread(() ->
                    Toast.makeText(this, "Fallo de red al crear el producto.", Toast.LENGTH_SHORT).show());
        }

        return false;
    }

    private void handleScanSuccess(Response response) throws IOException {
        try {
            String responseBody = response.body() != null ? response.body().string() : "";
            JsonObject json = JsonParser.parseString(responseBody).getAsJsonObject();
            JsonObject product = json.getAsJsonObject("product");
            String productId = product.get("id").getAsString();
            String productSku = product.get("sku").getAsString();
            String productName = product.get("name").getAsString();
            double unitPrice = product.has("unitPrice") && !product.get("unitPrice").isJsonNull()
                    ? product.get("unitPrice").getAsDouble()
                    : 0d;

            runOnUiThread(() -> {
                lastProductId = productId;
                lastProductSku = productSku;
                lastProductName = productName;
                lastProductLookupNotFound = false;
                if (productNameLayout != null) {
                    productNameLayout.setError(null);
                }
                if (productPriceLayout != null) {
                    productPriceLayout.setError(null);
                }
                if (productNameInput != null) {
                    productNameInput.setText(productName);
                }
                if (productPriceInput != null) {
                    productPriceInput.setText(formatPrice(unitPrice));
                }
                if (updateProductButton != null) {
                    updateProductButton.setEnabled(true);
                }
                if (addToInvoiceButton != null) {
                    addToInvoiceButton.setEnabled(true);
                    if (addToPosDraftButton != null) {
                        addToPosDraftButton.setEnabled(true);
                    }
                }

                    if (productCreatedThisAttempt) {
                        productCreatedThisAttempt = false;
                        if (updateProductButton != null) {
                            updateProductButton.setVisibility(View.GONE);
                        }
                        showSuccessToast(productName, productSku);
                        return;
                    }

                    if (currentSection == TAB_MOVEMENT) {
                        if (movementProductIdLayout != null) {
                            movementProductIdLayout.setError(null);
                        }
                        if (movementProductIdInput != null) {
                            movementProductIdInput.setText(!TextUtils.isEmpty(lastCode) ? lastCode : productSku);
                        }
                        if (movementProductNameValue != null) {
                            movementProductNameValue.setText(productName);
                        }
                        if (movementTypeInput != null) {
                            movementTypeInput.requestFocus();
                        }
                        return;
                    }

                    new AlertDialog.Builder(this)
                        .setTitle(getString(R.string.product_found_title))
                        .setMessage(getString(R.string.product_found_message))
                        .setPositiveButton(getString(R.string.product_modify_positive), (dialog, which) -> {
                            if (updateProductButton != null) {
                                updateProductButton.setVisibility(View.VISIBLE);
                            }
                            Toast.makeText(this, getString(R.string.product_update_prompt), Toast.LENGTH_LONG).show();
                        })
                        .setNegativeButton(getString(R.string.product_modify_negative), (dialog, which) -> {
                            if (updateProductButton != null) {
                                updateProductButton.setVisibility(View.GONE);
                            }
                            showSuccessToast(productName, productSku);
                        })
                        .setOnCancelListener(d -> {
                            if (updateProductButton != null) {
                                updateProductButton.setVisibility(View.GONE);
                            }
                            showSuccessToast(productName, productSku);
                        })
                        .show();
            });
        } catch (Exception parseException) {
            Log.e("ScannerApp", "Error parseando respuesta del ERP", parseException);
            runOnUiThread(() ->
                    Toast.makeText(this, "Respuesta inesperada del ERP.", Toast.LENGTH_SHORT).show());
        } finally {
            productCreatedThisAttempt = false;
        }
    }

    private void handleSessionExpired() {
        sessionManager.clear();
        runOnUiThread(() -> {
            if (updateProductButton != null) {
                updateProductButton.setVisibility(View.GONE);
                updateProductButton.setEnabled(true);
            }
            if (addToInvoiceButton != null) {
            addToInvoiceButton.setEnabled(false);
            if (addToPosDraftButton != null) {
                addToPosDraftButton.setEnabled(false);
            }
        }
        if (addToPosDraftButton != null) {
            addToPosDraftButton.setEnabled(false);
        }
            if (registerMovementButton != null) {
                registerMovementButton.setEnabled(false);
            }
            lastProductId = null;
            lastProductSku = null;
            lastProductName = null;
            lastProductLookupNotFound = false;
            if (movementProductIdLayout != null) {
                movementProductIdLayout.setError(null);
            }
            if (movementProductIdInput != null) {
                movementProductIdInput.setText("");
            }
            if (movementProductNameValue != null) {
                movementProductNameValue.setText(getString(R.string.movement_product_name_placeholder));
            }
            warehousesLoaded = false;
            selectedWarehouseId = null;
            if (movementWarehouseAdapter != null) {
                movementWarehouseAdapter.clear();
                movementWarehouseAdapter.notifyDataSetChanged();
            }
            if (movementWarehouseInput != null) {
                movementWarehouseInput.setText("", false);
                movementWarehouseInput.setEnabled(false);
            }
            if (movementWarehouseLayout != null) {
                movementWarehouseLayout.setError(null);
            }
            if (generateInvoiceButton != null) {
                generateInvoiceButton.setEnabled(false);
                generateInvoiceButton.setText(getString(R.string.generate_invoice_button));
            }
            if (clearInvoiceButton != null) {
                clearInvoiceButton.setEnabled(false);
            }
            selectedCustomerId = null;
            customersLoaded = false;
            invoiceSubmissionInProgress = false;
            if (customerAdapter != null) {
                customerAdapter.clear();
                customerAdapter.notifyDataSetChanged();
            }
            if (customerAutoComplete != null) {
                customerAutoComplete.setText("", false);
            }
            if (customerLayout != null) {
                customerLayout.setError(null);
            }
            clearInvoiceItems(false);
            updateInvoiceTotal();
            updateInvoiceActionButtons();
            Toast.makeText(this, "Sesion expirada. Inicia nuevamente.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
        });
    }

    private void showScanError(int statusCode, boolean afterCreation) {
        String message = afterCreation
                ? "Error al obtener el producto recien creado (" + statusCode + ")"
                : "Error al enviar al ERP (" + statusCode + ")";
        runOnUiThread(() -> {
            if (updateProductButton != null) {
                updateProductButton.setEnabled(true);
            }
            if (addToInvoiceButton != null) {
                addToInvoiceButton.setEnabled(true);
                if (addToPosDraftButton != null) {
                    addToPosDraftButton.setEnabled(true);
                }
            }
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
        });
    }

    private void submitProductUpdate() {
        String productId = lastProductId;
        if (TextUtils.isEmpty(productId)) {
            Toast.makeText(this, "No hay producto para actualizar.", Toast.LENGTH_SHORT).show();
            if (updateProductButton != null) {
                updateProductButton.setVisibility(View.GONE);
            }
            return;
        }

        String name = productNameInput != null && productNameInput.getText() != null
                ? productNameInput.getText().toString().trim()
                : "";
        String priceText = productPriceInput != null && productPriceInput.getText() != null
                ? productPriceInput.getText().toString().trim()
                : "";

        boolean valid = true;

        if (TextUtils.isEmpty(name)) {
            if (productNameLayout != null) {
                productNameLayout.setError(getString(R.string.product_create_missing_name));
            }
            if (productNameInput != null) {
                productNameInput.requestFocus();
            }
            valid = false;
        } else {
            if (productNameLayout != null) {
                productNameLayout.setError(null);
            }
        }

        Double priceValue = parsePriceValue(priceText);
        if (priceValue == null || priceValue < 0) {
            if (productPriceLayout != null) {
                productPriceLayout.setError(getString(R.string.product_create_missing_price));
            }
            if (productPriceInput != null) {
                productPriceInput.requestFocus();
            }
            valid = false;
        } else {
            if (productPriceLayout != null) {
                productPriceLayout.setError(null);
            }
        }

        if (!valid) {
            return;
        }

        if (updateProductButton != null) {
            updateProductButton.setEnabled(false);
        }
        final double sanitizedPrice = priceValue;
        final String sanitizedName = name;

        new Thread(() -> {
            try {
                JsonObject payload = new JsonObject();
                payload.addProperty("name", sanitizedName);
                payload.addProperty("unitPrice", sanitizedPrice);

                RequestBody body = RequestBody.create(payload.toString(), JSON);
                Request request = new Request.Builder()
                        .url(sessionManager.getBaseUrl() + "/api/inventory/products/" + productId)
                        .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                        .patch(body)
                        .build();

                try (Response response = httpClient.newCall(request).execute()) {
                    if (!response.isSuccessful()) {
                        int status = response.code();
                        if (status == 401) {
                            handleSessionExpired();
                        } else {
                            runOnUiThread(() -> {
                                Toast.makeText(this, getString(R.string.product_update_error, status), Toast.LENGTH_SHORT).show();
                                if (updateProductButton != null) {
                                    updateProductButton.setEnabled(true);
                                }
                            });
                        }
                        return;
                    }

                    String responseBody = response.body() != null ? response.body().string() : "";
                    JsonObject updated = JsonParser.parseString(responseBody).getAsJsonObject();
                    String updatedName = updated.get("name").getAsString();
                    double updatedPrice = updated.has("unitPrice") && !updated.get("unitPrice").isJsonNull()
                            ? updated.get("unitPrice").getAsDouble()
                            : sanitizedPrice;
                    String updatedSku = updated.has("sku") && !updated.get("sku").isJsonNull()
                            ? updated.get("sku").getAsString()
                            : lastProductSku;

                    runOnUiThread(() -> {
                        if (productNameLayout != null) {
                            productNameLayout.setError(null);
                        }
                        if (productPriceLayout != null) {
                            productPriceLayout.setError(null);
                        }
                        if (productNameInput != null) {
                            productNameInput.setText(updatedName);
                        }
                        if (productPriceInput != null) {
                            productPriceInput.setText(formatPrice(updatedPrice));
                        }
                        if (updateProductButton != null) {
                            updateProductButton.setVisibility(View.GONE);
                            updateProductButton.setEnabled(true);
                        }
                        lastProductSku = updatedSku;
                        showSuccessToast(updatedName, updatedSku);
                    });
                }
            } catch (IOException e) {
                runOnUiThread(() -> {
                    if (updateProductButton != null) {
                        updateProductButton.setEnabled(true);
                    }
                    Toast.makeText(this, "Fallo de red al actualizar el producto.", Toast.LENGTH_SHORT).show();
                });
            }
        }).start();
    }

    private void addCurrentProductToInvoice() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        String code = lastCode != null ? lastCode.trim() : "";
        if (!isValidCode(code)) {
            Toast.makeText(this, "Primero escanea un codigo.", Toast.LENGTH_SHORT).show();
            return;
        }

        String productId = lastProductId;
        if (TextUtils.isEmpty(productId)) {
            productId = "";
        }

        String name = productNameInput != null && productNameInput.getText() != null
                ? productNameInput.getText().toString().trim()
                : "";
        if (TextUtils.isEmpty(name)) {
            if (productNameLayout != null) {
                productNameLayout.setError(getString(R.string.product_create_missing_name));
            }
            if (productNameInput != null) {
                productNameInput.requestFocus();
            }
            return;
        } else if (productNameLayout != null) {
            productNameLayout.setError(null);
        }

        String priceText = productPriceInput != null && productPriceInput.getText() != null
                ? productPriceInput.getText().toString().trim()
                : "";
        Double priceValue = parsePriceValue(priceText);
        if (priceValue == null || priceValue < 0) {
            if (productPriceLayout != null) {
                productPriceLayout.setError(getString(R.string.product_create_missing_price));
            }
            if (productPriceInput != null) {
                productPriceInput.requestFocus();
            }
            return;
        } else if (productPriceLayout != null) {
            productPriceLayout.setError(null);
        }

        String skuValue = !TextUtils.isEmpty(lastProductSku) ? lastProductSku
                : (!TextUtils.isEmpty(lastCode) ? lastCode : productId);

        if (TextUtils.isEmpty(lastProductId)) {
            addToInvoiceButton.setEnabled(false);
            if (addToPosDraftButton != null) {
                addToPosDraftButton.setEnabled(false);
            }
            final double capturedPrice = priceValue;
            final String capturedSku = skuValue;
            new Thread(() -> {
                boolean ready = ensureProductDetails(code, true);
                runOnUiThread(() -> {
                    addToInvoiceButton.setEnabled(true);
                    if (addToPosDraftButton != null) {
                        addToPosDraftButton.setEnabled(true);
                    }
                    if (ready && !TextUtils.isEmpty(lastProductId)) {
                        String currentName = productNameInput != null && productNameInput.getText() != null
                                ? productNameInput.getText().toString().trim()
                                : name;
                        Double parsedCurrentPrice = parsePriceValue(
                                productPriceInput != null && productPriceInput.getText() != null
                                        ? productPriceInput.getText().toString().trim()
                                        : "");
                        double currentPrice = parsedCurrentPrice != null ? parsedCurrentPrice : capturedPrice;
                        String currentSku = !TextUtils.isEmpty(lastProductSku) ? lastProductSku : capturedSku;
                        promptQuantityDialog(lastProductId, currentSku, currentName, currentPrice);
                    } else {
                        Toast.makeText(this, getString(R.string.product_lookup_failed), Toast.LENGTH_SHORT).show();
                    }
                });
            }).start();
            return;
        }

        promptQuantityDialog(lastProductId, skuValue, name, priceValue);
    }

    private void promptQuantityDialog(String productId, String sku, String name, double unitPrice) {
        TextInputLayout quantityLayout = new TextInputLayout(this);
        quantityLayout.setHint(getString(R.string.invoice_quantity_prompt));
        TextInputEditText quantityInput = new TextInputEditText(this);
        quantityInput.setInputType(InputType.TYPE_CLASS_NUMBER);
        quantityInput.setText("1");
        quantityInput.setSelectAllOnFocus(true);
        quantityLayout.addView(quantityInput, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        int padding = (int) (16 * getResources().getDisplayMetrics().density);
        quantityLayout.setPadding(padding, padding, padding, 0);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(getString(R.string.invoice_quantity_prompt))
                .setView(quantityLayout)
                .setPositiveButton(android.R.string.ok, null)
                .setNegativeButton(android.R.string.cancel, (dialogInterface, which) -> dialogInterface.dismiss())
                .create();

        dialog.setOnShowListener((DialogInterface d) -> {
            Button positiveButton = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            positiveButton.setOnClickListener(v -> {
                String quantityText = quantityInput.getText() != null
                        ? quantityInput.getText().toString().trim()
                        : "";
                int quantity;
                try {
                    quantity = Integer.parseInt(quantityText);
                } catch (NumberFormatException ex) {
                    quantityLayout.setError(getString(R.string.invoice_quantity_invalid));
                    return;
                }
                if (quantity <= 0) {
                    quantityLayout.setError(getString(R.string.invoice_quantity_invalid));
                    return;
                }
                quantityLayout.setError(null);
                addInvoiceItemInternal(productId, sku, name, unitPrice, quantity);
                dialog.dismiss();
            });
        });

        dialog.show();
    }

    private void addInvoiceItemInternal(String productId, String sku, String name, double unitPrice, int quantity) {
        int existingIndex = -1;
        for (int i = 0; i < invoiceItems.size(); i++) {
            InvoiceItem existing = invoiceItems.get(i);
            if (existing.productId.equals(productId) && Double.compare(existing.unitPrice, unitPrice) == 0) {
                existingIndex = i;
                break;
            }
        }

        if (existingIndex >= 0) {
            InvoiceItem existing = invoiceItems.get(existingIndex);
            existing.quantity += quantity;
            invoiceItemsAdapter.notifyItemChanged(existingIndex);
        } else {
            InvoiceItem newItem = new InvoiceItem(productId, sku, name, unitPrice, quantity);
            invoiceItems.add(newItem);
            invoiceItemsAdapter.notifyItemInserted(invoiceItems.size() - 1);
        }

        updateInvoiceTotal();
        updateInvoiceActionButtons();
        Toast.makeText(this, getString(R.string.invoice_item_added), Toast.LENGTH_SHORT).show();
    }

    private void removeInvoiceItem(int position) {
        if (position < 0 || position >= invoiceItems.size()) {
            return;
        }
        invoiceItems.remove(position);
        if (invoiceItemsAdapter != null) {
            invoiceItemsAdapter.notifyItemRemoved(position);
        }
        updateInvoiceTotal();
        updateInvoiceActionButtons();
        Toast.makeText(this, getString(R.string.invoice_item_removed), Toast.LENGTH_SHORT).show();
    }

    private void clearInvoiceItems(boolean showFeedback) {
        invoiceItems.clear();
        if (invoiceItemsAdapter != null) {
            invoiceItemsAdapter.notifyDataSetChanged();
        }
        updateInvoiceTotal();
        updateInvoiceActionButtons();
        if (showFeedback) {
            Toast.makeText(this, getString(R.string.invoice_clear_confirm), Toast.LENGTH_SHORT).show();
        }
    }

    private void updateInvoiceTotal() {
        double total = 0d;
        for (InvoiceItem item : invoiceItems) {
            total += item.unitPrice * item.quantity;
        }
        if (invoiceTotalValue != null) {
            invoiceTotalValue.setText(getString(R.string.invoice_total_label, total));
        }
    }

    private void updateInvoiceActionButtons() {
        boolean hasItems = !invoiceItems.isEmpty();
        if (clearInvoiceButton != null) {
            clearInvoiceButton.setEnabled(hasItems);
        }
        if (generateInvoiceButton != null) {
            generateInvoiceButton.setEnabled(hasItems && !invoiceSubmissionInProgress);
        }
    }

    private void submitMovement() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        String code = lastCode != null ? lastCode.trim() : "";
        if (!isValidCode(code)) {
            Toast.makeText(this, "Primero escanea un codigo.", Toast.LENGTH_SHORT).show();
            return;
        }

        String warehouseDisplay = movementWarehouseInput != null && movementWarehouseInput.getText() != null
                ? movementWarehouseInput.getText().toString().trim()
                : "";
        String resolvedWarehouseId = selectedWarehouseId;
        if (TextUtils.isEmpty(resolvedWarehouseId) && !TextUtils.isEmpty(warehouseDisplay)) {
            for (WarehouseOption option : warehouseOptions) {
                if (option.display.equalsIgnoreCase(warehouseDisplay) || option.id.equalsIgnoreCase(warehouseDisplay)) {
                    resolvedWarehouseId = option.id;
                    warehouseDisplay = option.display;
                    break;
                }
            }
        }
        if (TextUtils.isEmpty(resolvedWarehouseId)) {
            movementWarehouseLayout.setError(getString(R.string.movement_warehouse_required));
            movementWarehouseInput.requestFocus();
            return;
        } else {
            selectedWarehouseId = resolvedWarehouseId;
            movementWarehouseLayout.setError(null);
            if (movementWarehouseInput != null) {
                movementWarehouseInput.setText(warehouseDisplay, false);
            }
        }

        String quantityText = movementQuantityInput != null && movementQuantityInput.getText() != null
                ? movementQuantityInput.getText().toString().trim()
                : "";
        int quantity;
        try {
            quantity = Integer.parseInt(quantityText);
        } catch (NumberFormatException ex) {
            movementQuantityLayout.setError(getString(R.string.movement_quantity_invalid));
            movementQuantityInput.requestFocus();
            return;
        }
        if (quantity <= 0) {
            movementQuantityLayout.setError(getString(R.string.movement_quantity_invalid));
            movementQuantityInput.requestFocus();
            return;
        } else {
            movementQuantityLayout.setError(null);
        }

        String movementTypeText = movementTypeInput != null && movementTypeInput.getText() != null
                ? movementTypeInput.getText().toString().trim()
                : "";
        if (TextUtils.isEmpty(movementTypeText)) {
            movementTypeLayout.setError(getString(R.string.movement_type_required));
            movementTypeInput.requestFocus();
            return;
        }
        String normalizedType = movementTypeText.toUpperCase(Locale.US);
        if (!"INBOUND".equals(normalizedType) && !"OUTBOUND".equals(normalizedType) && !"ADJUSTMENT".equals(normalizedType)) {
            movementTypeLayout.setError(getString(R.string.movement_type_required));
            movementTypeInput.requestFocus();
            return;
        } else {
            movementTypeLayout.setError(null);
        }

        registerMovementButton.setEnabled(false);
        if (movementProductIdLayout != null) {
            movementProductIdLayout.setError(null);
        }

        final String finalWarehouseId = resolvedWarehouseId;
        final int finalQuantity = quantity;
        final String finalMovementType = normalizedType;

        new Thread(() -> {
            boolean ready = ensureProductDetails(code, false);
            if (!ready || TextUtils.isEmpty(lastProductId)) {
                runOnUiThread(() -> {
                    registerMovementButton.setEnabled(true);
                    if (movementProductIdLayout != null) {
                        movementProductIdLayout.setError(lastProductLookupNotFound
                                ? getString(R.string.movement_product_not_found)
                                : getString(R.string.movement_product_required));
                    }
                    if (movementProductNameValue != null) {
                        movementProductNameValue.setText(lastProductLookupNotFound
                                ? getString(R.string.movement_product_not_found)
                                : getString(R.string.movement_product_name_placeholder));
                    }
                    String message = lastProductLookupNotFound
                            ? getString(R.string.movement_product_not_found)
                            : getString(R.string.product_lookup_failed);
                    Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
                });
                return;
            }

            runOnUiThread(() -> {
                populateMovementFields();
                if (movementProductIdLayout != null) {
                    movementProductIdLayout.setError(null);
                }
            });

            JsonObject payload = new JsonObject();
            payload.addProperty("productId", lastProductId);
            payload.addProperty("warehouseId", finalWarehouseId);
            payload.addProperty("quantity", finalQuantity);
            payload.addProperty("type", finalMovementType);

            RequestBody body = RequestBody.create(payload.toString(), JSON);
            Request request = new Request.Builder()
                    .url(sessionManager.getBaseUrl() + "/api/inventory/movements")
                    .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                    .post(body)
                    .build();

            try (Response response = httpClient.newCall(request).execute()) {
                if (!response.isSuccessful()) {
                    int status = response.code();
                    if (status == 401) {
                        handleSessionExpired();
                    } else {
                        runOnUiThread(() -> {
                            registerMovementButton.setEnabled(true);
                            Toast.makeText(this, getString(R.string.movement_error, status), Toast.LENGTH_SHORT).show();
                        });
                    }
                    return;
                }

                runOnUiThread(() -> {
                    registerMovementButton.setEnabled(true);
                    movementWarehouseLayout.setError(null);
                    movementQuantityLayout.setError(null);
                    movementTypeLayout.setError(null);
                    if (movementQuantityInput != null) {
                        movementQuantityInput.setText("");
                    }
                    Toast.makeText(this, getString(R.string.movement_success), Toast.LENGTH_SHORT).show();
                });
            } catch (IOException e) {
                runOnUiThread(() -> {
                    registerMovementButton.setEnabled(true);
                    Toast.makeText(this, getString(R.string.movement_network_error), Toast.LENGTH_SHORT).show();
                });
            }
        }).start();
    }

    private boolean ensureProductDetails(String code, boolean allowAutoCreate) {
        if (TextUtils.isEmpty(code)) {
            return false;
        }
        try (Response response = executeScanLookup(code)) {
            if (response.isSuccessful()) {
                String responseBody = response.body() != null ? response.body().string() : "";
                try {
                    JsonObject json = JsonParser.parseString(responseBody).getAsJsonObject();
                    JsonObject product = json.getAsJsonObject("product");
                    String productId = product.get("id").getAsString();
                    String productSku = product.get("sku").getAsString();
                    String productName = product.get("name").getAsString();
                    double unitPrice = product.has("unitPrice") && !product.get("unitPrice").isJsonNull()
                            ? product.get("unitPrice").getAsDouble()
                            : 0d;
                    runOnUiThread(() -> {
                        lastProductId = productId;
                        lastProductSku = productSku;
                        lastProductName = productName;
                        lastProductLookupNotFound = false;
                        if (productNameInput != null) {
                            productNameInput.setText(productName);
                        }
                        if (productPriceInput != null) {
                            productPriceInput.setText(formatPrice(unitPrice));
                        }
                        if (currentSection == TAB_MOVEMENT) {
                            populateMovementFields();
                        }
                        if (addToPosDraftButton != null) {
                            addToPosDraftButton.setEnabled(isValidCode(lastCode));
                        }
                    });
                    return true;
                } catch (Exception parseException) {
                    Log.e("ScannerApp", "Error parseando producto para factura", parseException);
                    lastProductLookupNotFound = false;
                    runOnUiThread(() ->
                            Toast.makeText(this, "Respuesta inesperada del ERP.", Toast.LENGTH_SHORT).show());
                    return false;
                }
            }

            int status = response.code();
            if (status == 404 && allowAutoCreate) {
                boolean created = attemptAutoCreateProduct(code);
                if (created) {
                    try (Response retry = executeScanLookup(code)) {
                        if (retry.isSuccessful()) {
                            String retryBody = retry.body() != null ? retry.body().string() : "";
                            try {
                                JsonObject retryJson = JsonParser.parseString(retryBody).getAsJsonObject();
                                JsonObject product = retryJson.getAsJsonObject("product");
                                if (product != null) {
                                    String productId = product.get("id").getAsString();
                                    String productSku = product.get("sku").getAsString();
                                    String productName = product.get("name").getAsString();
                                    double unitPrice = product.has("unitPrice") && !product.get("unitPrice").isJsonNull()
                                            ? product.get("unitPrice").getAsDouble()
                                            : 0d;
                                    runOnUiThread(() -> {
                                        lastProductId = productId;
                                        lastProductSku = productSku;
                                        lastProductName = productName;
                                        lastProductLookupNotFound = false;
                                        if (productNameInput != null) {
                                            productNameInput.setText(productName);
                                        }
                                        if (productPriceInput != null) {
                                            productPriceInput.setText(formatPrice(unitPrice));
                                        }
                                        if (currentSection == TAB_MOVEMENT) {
                                            populateMovementFields();
                                        }
                                        if (addToPosDraftButton != null) {
                                            addToPosDraftButton.setEnabled(isValidCode(lastCode));
                                        }
                                    });
                                    return true;
                                }
                            } catch (Exception parseException) {
                                Log.e("ScannerApp", "Error parseando producto recien creado", parseException);
                            }
                        }
                    }
                }
                return created && !TextUtils.isEmpty(lastProductId);
            } else if (status == 404) {
                runOnUiThread(() -> {
                    lastProductId = null;
                    lastProductSku = null;
                    lastProductName = null;
                    lastProductLookupNotFound = true;
                    if (currentSection == TAB_MOVEMENT) {
                        populateMovementFields();
                    }
                    if (addToPosDraftButton != null) {
                        addToPosDraftButton.setEnabled(false);
                    }
                });
                return false;
            }

            runOnUiThread(() ->
                    Toast.makeText(this, "No se pudo obtener el producto (" + status + ")", Toast.LENGTH_SHORT).show());
            lastProductLookupNotFound = false;
            return false;
        } catch (IOException e) {
            runOnUiThread(() ->
                    Toast.makeText(this, "Fallo de red al contactar el ERP.", Toast.LENGTH_SHORT).show());
            lastProductLookupNotFound = false;
            return false;
        }
    }

    private void loadWarehouses() {
        if (!sessionManager.hasToken()) {
            return;
        }
        new Thread(() -> {
            Request request = new Request.Builder()
                    .url(sessionManager.getBaseUrl() + "/api/inventory/warehouses")
                    .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                    .get()
                    .build();
            try (Response response = httpClient.newCall(request).execute()) {
                if (!response.isSuccessful()) {
                    int status = response.code();
                    if (status == 401) {
                        handleSessionExpired();
                    } else {
                        runOnUiThread(() -> {
                            Toast.makeText(this, getString(R.string.movement_fetch_warehouses_error, status), Toast.LENGTH_SHORT).show();
                            if (movementWarehouseInput != null) {
                                movementWarehouseInput.setEnabled(false);
                                movementWarehouseInput.setText("", false);
                            }
                            if (movementWarehouseLayout != null) {
                                movementWarehouseLayout.setError(null);
                            }
                            selectedWarehouseId = null;
                        });
                    }
                    warehousesLoaded = false;
                    return;
                }

                String body = response.body() != null ? response.body().string() : "";
                JsonArray values = new JsonArray();
                try {
                    JsonElement parsed = JsonParser.parseString(body);
                    if (parsed.isJsonArray()) {
                        values = parsed.getAsJsonArray();
                    } else if (parsed.isJsonObject() && parsed.getAsJsonObject().has("value")
                            && parsed.getAsJsonObject().get("value").isJsonArray()) {
                        values = parsed.getAsJsonObject().getAsJsonArray("value");
                    }
                } catch (Exception parseException) {
                    Log.e("ScannerApp", "Error parseando almacenes", parseException);
                    runOnUiThread(() -> {
                        Toast.makeText(this, getString(R.string.movement_fetch_warehouses_network), Toast.LENGTH_SHORT).show();
                        if (movementWarehouseInput != null) {
                            movementWarehouseInput.setEnabled(false);
                            movementWarehouseInput.setText("", false);
                        }
                        if (movementWarehouseLayout != null) {
                            movementWarehouseLayout.setError(null);
                        }
                        selectedWarehouseId = null;
                    });
                    warehousesLoaded = false;
                    return;
                }

                List<WarehouseOption> fetchedOptions = new ArrayList<>();
                List<String> displayNames = new ArrayList<>();
                for (int i = 0; i < values.size(); i++) {
                    try {
                        JsonObject item = values.get(i).getAsJsonObject();
                        String id = item.get("id").getAsString();
                        String name = item.has("name") && !item.get("name").isJsonNull()
                                ? item.get("name").getAsString()
                                : "";
                        String display = TextUtils.isEmpty(name) ? id : name + " (" + id + ")";
                        fetchedOptions.add(new WarehouseOption(id, display));
                        displayNames.add(display);
                    } catch (Exception ignore) {
                        // skip malformed
                    }
                }

                runOnUiThread(() -> {
                    warehouseOptions.clear();
                    warehouseOptions.addAll(fetchedOptions);
                    if (movementWarehouseAdapter != null) {
                        movementWarehouseAdapter.clear();
                        movementWarehouseAdapter.addAll(displayNames);
                        movementWarehouseAdapter.notifyDataSetChanged();
                    }
                    warehousesLoaded = true;
                    if (movementWarehouseInput != null) {
                        movementWarehouseInput.setEnabled(!warehouseOptions.isEmpty());
                        if (movementWarehouseLayout != null) {
                            movementWarehouseLayout.setError(null);
                        }
                        boolean found = false;
                        if (!TextUtils.isEmpty(selectedWarehouseId)) {
                            for (WarehouseOption option : warehouseOptions) {
                                if (option.id.equals(selectedWarehouseId)) {
                                    movementWarehouseInput.setText(option.display, false);
                                    found = true;
                                    break;
                                }
                            }
                        }
                        if (!found) {
                            selectedWarehouseId = null;
                            movementWarehouseInput.setText("", false);
                        }
                        if (movementWarehouseInput.hasFocus()) {
                            movementWarehouseInput.showDropDown();
                        }
                    }
                });
            } catch (IOException e) {
                runOnUiThread(() -> {
                    Toast.makeText(this, getString(R.string.movement_fetch_warehouses_network), Toast.LENGTH_SHORT).show();
                    if (movementWarehouseInput != null) {
                        movementWarehouseInput.setEnabled(false);
                        movementWarehouseInput.setText("", false);
                    }
                    if (movementWarehouseLayout != null) {
                        movementWarehouseLayout.setError(null);
                    }
                    selectedWarehouseId = null;
                });
                warehousesLoaded = false;
            }
        }).start();
    }

    private void loadCustomers() {
        if (!sessionManager.hasToken()) {
            return;
        }
        new Thread(() -> {
            Request request = new Request.Builder()
                    .url(sessionManager.getBaseUrl() + "/api/crm/customers")
                    .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                    .get()
                    .build();
            try (Response response = httpClient.newCall(request).execute()) {
                if (!response.isSuccessful()) {
                    int status = response.code();
                    if (status == 401) {
                        handleSessionExpired();
                    } else {
                        runOnUiThread(() -> {
                            Toast.makeText(this, getString(R.string.invoice_fetch_customers_error, status), Toast.LENGTH_SHORT).show();
                            if (customerAutoComplete != null) {
                                customerAutoComplete.setEnabled(false);
                            }
                        });
                    }
                    return;
                }

                String body = response.body() != null ? response.body().string() : "";
                JsonArray values = new JsonArray();
                try {
                    JsonElement parsed = JsonParser.parseString(body);
                    if (parsed.isJsonArray()) {
                        values = parsed.getAsJsonArray();
                    } else if (parsed.isJsonObject() && parsed.getAsJsonObject().has("value")
                            && parsed.getAsJsonObject().get("value").isJsonArray()) {
                        values = parsed.getAsJsonObject().getAsJsonArray("value");
                    }
                } catch (Exception parseException) {
                    Log.e("ScannerApp", "Error parseando clientes", parseException);
                    runOnUiThread(() -> {
                            Toast.makeText(this, getString(R.string.invoice_fetch_customers_network), Toast.LENGTH_SHORT).show();
                            if (customerAutoComplete != null) {
                                customerAutoComplete.setEnabled(false);
                            }
                        });
                    return;
                }

                List<CustomerOption> fetchedOptions = new ArrayList<>();
                List<String> displayNames = new ArrayList<>();
                fetchedOptions.add(new CustomerOption(null, getString(R.string.pos_customer_walkin_short)));
                displayNames.add(getString(R.string.pos_customer_walkin));
                for (int i = 0; i < values.size(); i++) {
                    try {
                        JsonObject item = values.get(i).getAsJsonObject();
                        String id = item.get("id").getAsString();
                        String name = item.has("name") && !item.get("name").isJsonNull()
                                ? item.get("name").getAsString()
                                : "";
                        String email = item.has("email") && !item.get("email").isJsonNull()
                                ? item.get("email").getAsString()
                                : "";
                        String display = name.isEmpty() ? email : (email.isEmpty() ? name : name + " (" + email + ")");
                        fetchedOptions.add(new CustomerOption(id, display));
                        displayNames.add(display);
                    } catch (Exception ignore) {
                        // Skip malformed entries
                    }
                }

                runOnUiThread(() -> {
                    customerOptions.clear();
                    customerOptions.addAll(fetchedOptions);
                    if (customerAdapter != null) {
                        customerAdapter.clear();
                        customerAdapter.addAll(displayNames);
                        customerAdapter.notifyDataSetChanged();
                    }
                    boolean hasOptions = !customerOptions.isEmpty();
                    if (customerAutoComplete != null) {
                        customerAutoComplete.setEnabled(hasOptions);
                        if (customerAutoComplete.hasFocus()) {
                            customerAutoComplete.showDropDown();
                        }
                    }
                    if (posCustomerAutoComplete != null) {
                        posCustomerAutoComplete.setEnabled(hasOptions);
                        if (posCustomerAutoComplete.hasFocus()) {
                            posCustomerAutoComplete.showDropDown();
                        }
                        if (selectedPosCustomerId == null) {
                            posCustomerAutoComplete.setText(getString(R.string.pos_customer_walkin), false);
                            selectedPosCustomerId = null;
                        }
                    }
                    customersLoaded = true;
                });
            } catch (IOException e) {
                runOnUiThread(() -> {
                        Toast.makeText(this, getString(R.string.invoice_fetch_customers_network), Toast.LENGTH_SHORT).show();
                        if (customerAutoComplete != null) {
                            customerAutoComplete.setEnabled(false);
                        }
                    });
            }
        }).start();
    }

    private void showInvoiceError(int statusCode) {
        runOnUiThread(() -> {
            invoiceSubmissionInProgress = false;
            String message = statusCode <= 0
                    ? getString(R.string.invoice_creation_network_error)
                    : getString(R.string.invoice_creation_error, statusCode);
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
            if (generateInvoiceButton != null) {
                generateInvoiceButton.setText(getString(R.string.generate_invoice_button));
                generateInvoiceButton.setEnabled(!invoiceItems.isEmpty());
            }
            updateInvoiceActionButtons();
        });
    }

    private void generateInvoice() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        if (invoiceItems.isEmpty()) {
            Toast.makeText(this, getString(R.string.invoice_items_required), Toast.LENGTH_SHORT).show();
            return;
        }

        String customerText = customerAutoComplete != null && customerAutoComplete.getText() != null
                ? customerAutoComplete.getText().toString().trim()
                : "";
        if (TextUtils.isEmpty(customerText)) {
            if (customerLayout != null) {
                customerLayout.setError(getString(R.string.invoice_customer_required));
            }
            Toast.makeText(this, getString(R.string.invoice_customer_required), Toast.LENGTH_SHORT).show();
            return;
        }

        String resolvedCustomerId = null;
        for (CustomerOption option : customerOptions) {
            if (option.display.equals(customerText)) {
                resolvedCustomerId = option.id;
                break;
            }
        }

        if (resolvedCustomerId == null) {
            if (customerLayout != null) {
                customerLayout.setError(getString(R.string.invoice_customer_required));
            }
            Toast.makeText(this, getString(R.string.invoice_customer_required), Toast.LENGTH_SHORT).show();
            return;
        }

        if (customerLayout != null) {
            customerLayout.setError(null);
        }
        selectedCustomerId = resolvedCustomerId;
        invoiceSubmissionInProgress = true;
        if (generateInvoiceButton != null) {
            generateInvoiceButton.setEnabled(false);
            generateInvoiceButton.setText(getString(R.string.invoice_generating));
        }
        updateInvoiceActionButtons();

        JsonArray itemsArray = new JsonArray();
        for (InvoiceItem item : invoiceItems) {
            JsonObject itemJson = new JsonObject();
            itemJson.addProperty("productId", item.productId);
            itemJson.addProperty("quantity", item.quantity);
            itemJson.addProperty("unitPrice", item.unitPrice);
            itemsArray.add(itemJson);
        }

        JsonObject payload = new JsonObject();
        payload.addProperty("customerId", resolvedCustomerId);
        payload.add("items", itemsArray);

        new Thread(() -> {
            try {
                RequestBody body = RequestBody.create(payload.toString(), JSON);
                Request orderRequest = new Request.Builder()
                        .url(sessionManager.getBaseUrl() + "/api/sales/orders")
                        .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                        .post(body)
                        .build();

                try (Response orderResponse = httpClient.newCall(orderRequest).execute()) {
                    if (!orderResponse.isSuccessful()) {
                        int status = orderResponse.code();
                        if (status == 401) {
                            handleSessionExpired();
                        } else {
                            showInvoiceError(status);
                        }
                        return;
                    }

                    String orderBody = orderResponse.body() != null ? orderResponse.body().string() : "";
                    String orderId;
                    try {
                        JsonObject orderJson = JsonParser.parseString(orderBody).getAsJsonObject();
                        orderId = orderJson.get("id").getAsString();
                    } catch (Exception parseException) {
                        Log.e("ScannerApp", "Error parseando orden de venta", parseException);
                        showInvoiceError(0);
                        return;
                    }

                    Request invoiceRequest = new Request.Builder()
                            .url(sessionManager.getBaseUrl() + "/api/sales/orders/" + orderId + "/invoices")
                            .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                            .post(RequestBody.create("{}", JSON))
                            .build();

                    try (Response invoiceResponse = httpClient.newCall(invoiceRequest).execute()) {
                        if (!invoiceResponse.isSuccessful()) {
                            int status = invoiceResponse.code();
                            if (status == 401) {
                                handleSessionExpired();
                            } else {
                                showInvoiceError(status);
                            }
                            return;
                        }

                        runOnUiThread(() -> {
                            invoiceSubmissionInProgress = false;
                            Toast.makeText(this, getString(R.string.invoice_creation_success), Toast.LENGTH_SHORT).show();
                            clearInvoiceItems(false);
                            if (generateInvoiceButton != null) {
                                generateInvoiceButton.setText(getString(R.string.generate_invoice_button));
                                generateInvoiceButton.setEnabled(false);
                            }
                            updateInvoiceActionButtons();
                        });
                    }
                }
            } catch (Exception e) {
                Log.e("ScannerApp", "Error generando factura", e);
                runOnUiThread(() -> {
                    invoiceSubmissionInProgress = false;
                    Toast.makeText(this, getString(R.string.invoice_creation_network_error), Toast.LENGTH_SHORT).show();
                    if (generateInvoiceButton != null) {
                        generateInvoiceButton.setText(getString(R.string.generate_invoice_button));
                        generateInvoiceButton.setEnabled(!invoiceItems.isEmpty());
                    }
                    updateInvoiceActionButtons();
                });
            }
        }).start();
    }

    private void generatePosDraft() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        if (posDraftItems.isEmpty()) {
            Toast.makeText(this, getString(R.string.pos_items_required), Toast.LENGTH_SHORT).show();
            return;
        }

        String customerText = posCustomerAutoComplete != null && posCustomerAutoComplete.getText() != null
                ? posCustomerAutoComplete.getText().toString().trim()
                : "";

        String resolvedCustomerId = null;
        if (!TextUtils.isEmpty(customerText)) {
            for (CustomerOption option : customerOptions) {
                if (option.display.equals(customerText)) {
                    resolvedCustomerId = option.id;
                    break;
                }
            }

            if (resolvedCustomerId == null) {
                if (posCustomerLayout != null) {
                    posCustomerLayout.setError(getString(R.string.pos_customer_required));
                }
                Toast.makeText(this, getString(R.string.pos_customer_required), Toast.LENGTH_SHORT).show();
                return;
            }
        }

        if (posCustomerLayout != null) {
            posCustomerLayout.setError(null);
        }
        selectedPosCustomerId = resolvedCustomerId;
        posDraftSubmissionInProgress = true;
        if (generatePosDraftButton != null) {
            generatePosDraftButton.setEnabled(false);
            generatePosDraftButton.setText(getString(R.string.pos_generating));
        }
        updatePosDraftActionButtons();

        JsonArray itemsArray = new JsonArray();
        for (InvoiceItem item : posDraftItems) {
            JsonObject itemJson = new JsonObject();
            itemJson.addProperty("productId", item.productId);
            itemJson.addProperty("quantity", item.quantity);
            itemJson.addProperty("unitPrice", item.unitPrice);
            itemJson.addProperty("discountPct", 0);
            itemsArray.add(itemJson);
        }

        JsonObject payload = new JsonObject();
        if (resolvedCustomerId != null) {
            payload.addProperty("customerId", resolvedCustomerId);
        }
        payload.add("items", itemsArray);

        new Thread(() -> {
            try {
        RequestBody body = RequestBody.create(payload.toString(), JSON);
        Request draftRequest = new Request.Builder()
                .url(sessionManager.getBaseUrl() + "/api/pos/pre-sales")
                .addHeader("Authorization", "Bearer " + sessionManager.getToken())
                .post(body)
                .build();

                try (Response draftResponse = httpClient.newCall(draftRequest).execute()) {
                    if (!draftResponse.isSuccessful()) {
                        int status = draftResponse.code();
                        if (status == 401) {
                            handleSessionExpired();
                        } else {
                            showPosDraftError(status);
                        }
                        return;
                    }

                    String responseBody = draftResponse.body() != null ? draftResponse.body().string() : "";
                    String draftCode = "";
                    try {
                        JsonObject draftJson = JsonParser.parseString(responseBody).getAsJsonObject();
                        if (draftJson.has("code") && !draftJson.get("code").isJsonNull()) {
                            draftCode = draftJson.get("code").getAsString();
                        }
                    } catch (Exception parseException) {
                        Log.w("ScannerApp", "No se pudo leer el codigo del borrador POS", parseException);
                    }

                    final String finalDraftCode = draftCode;
                    runOnUiThread(() -> {
                        posDraftSubmissionInProgress = false;
                        Toast.makeText(
                                this,
                                finalDraftCode.isEmpty()
                                        ? getString(R.string.pos_creation_success)
                                        : getString(R.string.pos_creation_success) + " (" + finalDraftCode + ")",
                                Toast.LENGTH_SHORT
                        ).show();
                        clearPosDraftItems(false);
                        if (generatePosDraftButton != null) {
                            generatePosDraftButton.setText(getString(R.string.generate_pos_button));
                            generatePosDraftButton.setEnabled(false);
                        }
                        updatePosDraftActionButtons();
                    });
                }
            } catch (Exception e) {
                Log.e("ScannerApp", "Error generando venta POS", e);
                runOnUiThread(() -> {
                    posDraftSubmissionInProgress = false;
                    Toast.makeText(this, getString(R.string.pos_creation_network_error), Toast.LENGTH_SHORT).show();
                    if (generatePosDraftButton != null) {
                        generatePosDraftButton.setText(getString(R.string.generate_pos_button));
                        generatePosDraftButton.setEnabled(!posDraftItems.isEmpty());
                    }
                    updatePosDraftActionButtons();
                });
            }
        }).start();
    }

    private void showPosDraftError(int statusCode) {
        runOnUiThread(() -> {
            posDraftSubmissionInProgress = false;
            String message = statusCode <= 0
                    ? getString(R.string.pos_creation_network_error)
                    : getString(R.string.pos_creation_error, statusCode);
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
            if (generatePosDraftButton != null) {
                generatePosDraftButton.setText(getString(R.string.generate_pos_button));
                generatePosDraftButton.setEnabled(!posDraftItems.isEmpty());
            }
            updatePosDraftActionButtons();
        });
    }

    private void addCurrentProductToPosDraft() {
        if (!sessionManager.hasToken()) {
            Toast.makeText(this, "Inicia sesion primero.", Toast.LENGTH_SHORT).show();
            navigateToLogin();
            return;
        }

        String code = lastCode != null ? lastCode.trim() : "";
        if (!isValidCode(code)) {
            Toast.makeText(this, "Primero escanea un codigo.", Toast.LENGTH_SHORT).show();
            return;
        }

        String productId = lastProductId;
        if (TextUtils.isEmpty(productId)) {
            productId = "";
        }

        String name = productNameInput != null && productNameInput.getText() != null
                ? productNameInput.getText().toString().trim()
                : "";
        if (TextUtils.isEmpty(name)) {
            if (productNameLayout != null) {
                productNameLayout.setError(getString(R.string.product_create_missing_name));
            }
            if (productNameInput != null) {
                productNameInput.requestFocus();
            }
            return;
        } else if (productNameLayout != null) {
            productNameLayout.setError(null);
        }

        String priceText = productPriceInput != null && productPriceInput.getText() != null
                ? productPriceInput.getText().toString().trim()
                : "";
        Double priceValue = parsePriceValue(priceText);
        if (priceValue == null || priceValue < 0) {
            if (productPriceLayout != null) {
                productPriceLayout.setError(getString(R.string.product_create_missing_price));
            }
            if (productPriceInput != null) {
                productPriceInput.requestFocus();
            }
            return;
        } else if (productPriceLayout != null) {
            productPriceLayout.setError(null);
        }

        String skuValue = !TextUtils.isEmpty(lastProductSku) ? lastProductSku
                : (!TextUtils.isEmpty(lastCode) ? lastCode : productId);

        if (TextUtils.isEmpty(lastProductId)) {
            if (addToPosDraftButton != null) {
                addToPosDraftButton.setEnabled(false);
            }
            final double capturedPrice = priceValue;
            final String capturedSku = skuValue;
            new Thread(() -> {
                boolean ready = ensureProductDetails(code, true);
                runOnUiThread(() -> {
                    if (addToPosDraftButton != null) {
                        addToPosDraftButton.setEnabled(true);
                    }
                    if (ready && !TextUtils.isEmpty(lastProductId)) {
                        String currentName = productNameInput != null && productNameInput.getText() != null
                                ? productNameInput.getText().toString().trim()
                                : name;
                        Double parsedCurrentPrice = parsePriceValue(
                                productPriceInput != null && productPriceInput.getText() != null
                                        ? productPriceInput.getText().toString().trim()
                                        : "");
                        double currentPrice = parsedCurrentPrice != null ? parsedCurrentPrice : capturedPrice;
                        String currentSku = !TextUtils.isEmpty(lastProductSku) ? lastProductSku : capturedSku;
                        promptPosQuantityDialog(lastProductId, currentSku, currentName, currentPrice);
                    } else {
                        Toast.makeText(this, getString(R.string.product_lookup_failed), Toast.LENGTH_SHORT).show();
                    }
                });
            }).start();
            return;
        }

        promptPosQuantityDialog(lastProductId, skuValue, name, priceValue);
    }

    private void promptPosQuantityDialog(String productId, String sku, String name, double unitPrice) {
        TextInputLayout quantityLayout = new TextInputLayout(this);
        quantityLayout.setHint(getString(R.string.invoice_quantity_prompt));
        TextInputEditText quantityInput = new TextInputEditText(this);
        quantityInput.setInputType(InputType.TYPE_CLASS_NUMBER);
        quantityInput.setText("1");
        quantityInput.setSelectAllOnFocus(true);
        quantityLayout.addView(quantityInput, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));

        int padding = (int) (16 * getResources().getDisplayMetrics().density);
        quantityLayout.setPadding(padding, padding, padding, 0);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle(getString(R.string.invoice_quantity_prompt))
                .setView(quantityLayout)
                .setPositiveButton(android.R.string.ok, null)
                .setNegativeButton(android.R.string.cancel, (dialogInterface, which) -> dialogInterface.dismiss())
                .create();

        dialog.setOnShowListener((DialogInterface d) -> {
            Button positiveButton = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            positiveButton.setOnClickListener(v -> {
                String quantityText = quantityInput.getText() != null
                        ? quantityInput.getText().toString().trim()
                        : "";
                int quantity;
                try {
                    quantity = Integer.parseInt(quantityText);
                } catch (NumberFormatException ex) {
                    quantityLayout.setError(getString(R.string.invoice_quantity_invalid));
                    return;
                }
                if (quantity <= 0) {
                    quantityLayout.setError(getString(R.string.invoice_quantity_invalid));
                    return;
                }
                quantityLayout.setError(null);
                addPosDraftItemInternal(productId, sku, name, unitPrice, quantity);
                dialog.dismiss();
            });
        });

        dialog.show();
    }

    private void addPosDraftItemInternal(String productId, String sku, String name, double unitPrice, int quantity) {
        int existingIndex = -1;
        for (int i = 0; i < posDraftItems.size(); i++) {
            InvoiceItem existing = posDraftItems.get(i);
            if (existing.productId.equals(productId) && Double.compare(existing.unitPrice, unitPrice) == 0) {
                existingIndex = i;
                break;
            }
        }

        if (existingIndex >= 0) {
            InvoiceItem existing = posDraftItems.get(existingIndex);
            existing.quantity += quantity;
            if (posDraftItemsAdapter != null) {
                posDraftItemsAdapter.notifyItemChanged(existingIndex);
            }
        } else {
            InvoiceItem newItem = new InvoiceItem(productId, sku, name, unitPrice, quantity);
            posDraftItems.add(newItem);
            if (posDraftItemsAdapter != null) {
                posDraftItemsAdapter.notifyItemInserted(posDraftItems.size() - 1);
            }
        }

        updatePosDraftTotal();
        updatePosDraftActionButtons();
        Toast.makeText(this, getString(R.string.invoice_item_added), Toast.LENGTH_SHORT).show();
    }

    private void removePosDraftItem(int position) {
        if (position < 0 || position >= posDraftItems.size()) {
            return;
        }
        posDraftItems.remove(position);
        if (posDraftItemsAdapter != null) {
            posDraftItemsAdapter.notifyItemRemoved(position);
        }
        updatePosDraftTotal();
        updatePosDraftActionButtons();
        Toast.makeText(this, getString(R.string.invoice_item_removed), Toast.LENGTH_SHORT).show();
    }

    private void clearPosDraftItems(boolean showFeedback) {
        posDraftItems.clear();
        if (posDraftItemsAdapter != null) {
            posDraftItemsAdapter.notifyDataSetChanged();
        }
        updatePosDraftTotal();
        updatePosDraftActionButtons();
        if (showFeedback) {
            Toast.makeText(this, getString(R.string.invoice_clear_confirm), Toast.LENGTH_SHORT).show();
        }
    }

    private void updatePosDraftTotal() {
        double total = 0d;
        for (InvoiceItem item : posDraftItems) {
            total += item.unitPrice * item.quantity;
        }
        if (posDraftTotalValue != null) {
            posDraftTotalValue.setText(getString(R.string.pos_total_label, total));
        }
    }

    private void updatePosDraftActionButtons() {
        boolean hasItems = !posDraftItems.isEmpty();
        if (clearPosDraftButton != null) {
            clearPosDraftButton.setEnabled(hasItems && !posDraftSubmissionInProgress);
        }
        if (generatePosDraftButton != null) {
            generatePosDraftButton.setEnabled(hasItems && !posDraftSubmissionInProgress);
        }
    }

    private static class InvoiceItem {
        final String productId;
        final String sku;
        final String name;
        final double unitPrice;
        int quantity;

        InvoiceItem(String productId, String sku, String name, double unitPrice, int quantity) {
            this.productId = productId;
            this.sku = sku;
            this.name = name;
            this.unitPrice = unitPrice;
            this.quantity = quantity;
        }

        double getLineTotal() {
            return unitPrice * quantity;
        }
    }

    private static class WarehouseOption {
        final String id;
        final String display;

        WarehouseOption(String id, String display) {
            this.id = id;
            this.display = display;
        }
    }

    private static class CustomerOption {
        final String id;
        final String display;

        CustomerOption(String id, String display) {
            this.id = id;
            this.display = display;
        }
    }

    private interface OnRemoveItemListener {
        void onRemove(int position);
    }

    private class InvoiceItemsAdapter extends RecyclerView.Adapter<InvoiceItemsAdapter.InvoiceItemViewHolder> {
        private final List<InvoiceItem> items;
        private final OnRemoveItemListener removeListener;

        InvoiceItemsAdapter(List<InvoiceItem> items, OnRemoveItemListener removeListener) {
            this.items = items;
            this.removeListener = removeListener;
        }

        @NonNull
        @Override
        public InvoiceItemViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            View view = LayoutInflater.from(parent.getContext()).inflate(R.layout.item_invoice_product, parent, false);
            return new InvoiceItemViewHolder(view);
        }

        @Override
        public void onBindViewHolder(@NonNull InvoiceItemViewHolder holder, int position) {
            InvoiceItem item = items.get(position);
            holder.productName.setText(item.name);
            holder.productSku.setText(item.sku);
            holder.productPrice.setText(String.format(Locale.US, "$%.2f (Total $%.2f)", item.unitPrice, item.getLineTotal()));
            holder.quantity.setText(String.format(Locale.US, "x%d", item.quantity));
            holder.removeButton.setOnClickListener(v -> {
                int adapterPosition = holder.getAdapterPosition();
                if (adapterPosition != RecyclerView.NO_POSITION && removeListener != null) {
                    removeListener.onRemove(adapterPosition);
                }
            });
        }

        @Override
        public int getItemCount() {
            return items.size();
        }

        class InvoiceItemViewHolder extends RecyclerView.ViewHolder {
            final TextView productName;
            final TextView productSku;
            final TextView productPrice;
            final TextView quantity;
            final Button removeButton;

            InvoiceItemViewHolder(@NonNull View itemView) {
                super(itemView);
                productName = itemView.findViewById(R.id.itemProductName);
                productSku = itemView.findViewById(R.id.itemProductSku);
                productPrice = itemView.findViewById(R.id.itemProductPrice);
                quantity = itemView.findViewById(R.id.itemQuantity);
                removeButton = itemView.findViewById(R.id.itemRemoveButton);
            }
        }
    }

    private void showSuccessToast(String productName, String productSku) {
        if (updateProductButton != null) {
            updateProductButton.setVisibility(View.GONE);
            updateProductButton.setEnabled(true);
        }
        if (addToInvoiceButton != null) {
            addToInvoiceButton.setEnabled(true);
            if (addToPosDraftButton != null) {
                addToPosDraftButton.setEnabled(true);
            }
        }
        Toast.makeText(this, "Registro enviado: " + productName + " (" + productSku + ")", Toast.LENGTH_SHORT).show();
    }

    private String formatPrice(double price) {
        return String.format(Locale.US, "%.2f", price);
    }

    private Double parsePriceValue(String raw) {
        if (raw == null) {
            return null;
        }
        String normalized = raw.trim();
        if (normalized.isEmpty()) {
            return null;
        }
        normalized = normalized.replace(',', '.');
        try {
            return Double.parseDouble(normalized);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private boolean isValidCode(String code) {
        return code != null && !code.trim().isEmpty() && code.trim().length() >= 3;
    }

    private void ensureCameraPermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA}, CAMERA_PERMISSION_REQUEST);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == CAMERA_PERMISSION_REQUEST) {
            if (grantResults.length == 0 || grantResults[0] != PackageManager.PERMISSION_GRANTED) {
                Toast.makeText(this, "Se requiere permiso de camara para escanear codigos.", Toast.LENGTH_SHORT).show();
            }
        }
    }

    private void vibrateDevice() {
        Vibrator vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null) {
            return;
        }
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            vibrator.vibrate(VibrationEffect.createOneShot(120, VibrationEffect.DEFAULT_AMPLITUDE));
        } else {
            vibrator.vibrate(120);
        }
    }
}










