# POS Frontend

Interfaz ligera para operar el módulo de punto de venta construido sobre el backend del ERP.

## Configuración rápida

```bash
cp .env.example .env            # ajusta VITE_API_BASE_URL si es necesario
npm install
npm run dev
```

## Funcionalidades actuales

- Inicio de sesión reutilizando `/auth/login` del ERP y almacenamiento del JWT en localStorage.
- Consulta de terminales POS, apertura y cierre de turnos activos.
- Alta de ventas rápidas ligadas a turnos abiertos, con cálculo automático de totales e impuestos.
- Visualización de turnos abiertos y ventas recientes para seguimiento diario.

El frontend consume los nuevos endpoints POS (`/pos/terminals`, `/pos/sessions`, `/pos/sales`) expuestos por el backend ERP.

## Credenciales por defecto

Configura `VITE_POS_DEFAULT_EMAIL` y `VITE_POS_DEFAULT_PASSWORD` en `.env` para que el formulario de login aparezca precargado cada vez que se abre la interfaz POS.
