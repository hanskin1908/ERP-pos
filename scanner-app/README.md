# Lector de Codigos ERP (Android)

Aplicacion nativa Android (Java + Android Studio) pensada para complementar el ERP. Permite escanear codigos de barras o QR utilizando la libreria ZXing Embedded y enviar la cadena obtenida al backend del ERP mediante JSON.

## Estructura

- `settings.gradle`, `build.gradle`: configuracion base del proyecto.
- `app/src/main/java/com/example/barcodeapp/LoginActivity.java`: pantalla de acceso al ERP.
- `app/src/main/java/com/example/barcodeapp/MainActivity.java`: escaneo + envio.
- `app/src/main/java/com/example/barcodeapp/SessionManager.java`: almacenamiento del token JWT.
- `app/src/main/res/layout/activity_main.xml`: interfaz con toggles de linterna/beep/vibracion y botones de escaneo/envio.

## Requisitos

- Android Studio Flamingo o superior.
- SDK Android 34 (target) y minimo 24.
- Android Gradle Plugin 8.0.2 (configurado en `build.gradle`).

## Como importar

1. Abrir Android Studio y elegir *Open an existing project*.
2. Seleccionar la carpeta `scanner-app` dentro del repositorio.
3. Esperar la sincronizacion de Gradle.
4. Conectar un dispositivo fisico (recomendado) o usar un emulador con camara.
5. Ejecutar la app (`Run > Run 'app'`).

## Flujo de la app

1. Al iniciar, se muestra la pantalla de login. Introduce URL del ERP (por defecto `http://192.168.80.12:3000`), correo y contrasena.
2. Tras autenticarse se guarda el token JWT y se muestra el nombre del usuario activo.
3. Configura los toggles (linterna, beep, vibracion) segun necesidad y pulsa **Escanear codigo**.
4. El codigo leido aparece en **Ultimo codigo**. Si no cumple la validacion minima (>=3 caracteres) se muestra advertencia.
5. **Enviar al ERP** realiza `POST /api/inventory/scans` con el token. El ERP responde con los datos del producto. Si la sesion expira se solicita login nuevamente.
6. Usa **Cerrar sesion** para limpiar el token en el dispositivo.

## Integracion con el ERP

- Endpoint: `POST /api/inventory/scans` (implementado en el backend del ERP).
- Cabecera: `Authorization: Bearer <token>`.
- Cuerpo base:
  ```json
  {
    "code": "SKU123",
    "mode": "LOOKUP"
  }
  ```
- Para registrar movimientos agrega `mode = "MOVEMENT"`, `warehouseId`, `quantity` y `movementType` (`INBOUND`, `OUTBOUND`, `ADJUSTMENT`).

## Extensiones sugeridas

- Reemplazar el Toast final por una notificacion Snackbar con mas contexto.
- Guardar historico local con Room y sincronizar en lote.
- Integrar selector de movimiento/almacen antes de enviar al ERP.

## Identidad visual KmSoft
- Paleta de colores definida en es/values/colors.xml y es/values-night/colors.xml (km_brand_green, kmcore_primary, kmpoint_primary, km_text_dark, km_white, neutros para superficies).
- Temas base y modulares en es/values/themes.xml (Theme.KmSoft, Theme.KmSoft.KmCore, Theme.KmSoft.KmPoint) con equivalentes nocturnos.
- Splash y degradado KmPERP en es/drawable/kmperp_gradient.xml y es/drawable/splash_screen.xml; la nueva SplashActivity aplica Theme.KmSoft.Splash y transiciona con fade-in.
- Componentes comunes (botones Material, cards) consumen los estilos Widget.KmSoft.Button y Widget.KmSoft.Button.Outlined para respetar el color del módulo activo.
- Layouts actualizados (ctivity_login.xml, ctivity_main.xml, ctivity_splash.xml) usan la nueva paleta y superficies claras con contraste AA.
