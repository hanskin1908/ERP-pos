# ERP Frontend (React)

Interfaz administrativa para el backend ERP. Ofrece panel de control, gestión de inventario, ventas, compras, finanzas y CRM consumiendo la API REST construida en Express/Prisma.

## Características principales

- Autenticación con JWT (login y cierre de sesión).
- Dashboard con métricas financieras e indicadores de inventario.
- Listados operativos por módulo (inventario, ventas, compras, finanzas, CRM).
- Formularios ligeros para movimientos de stock, alta de productos y almacenes, registro de pagos, creación de facturas y clientes, además de interacciones.
- Manejo de estado asincrónico con React Query y almacenamiento local de sesión.

## Requisitos

- Node.js 20.19+ (o 22.12+)  
  > Con Node 20.17 funciona en modo desarrollo, pero Vite mostrará un aviso durante el build.
- Backend ejecutándose en `http://localhost:3000` (o configura tu propio host).

## Configuración

1. Instalar dependencias:
   ```bash
   cd frontend
   npm install
   ```
2. Crear `.env` a partir de `.env.example` y ajustar la URL del backend:
   ```
   VITE_API_URL=http://localhost:3000
   ```
3. Ejecutar en modo desarrollo:
   ```bash
   npm run dev
   ```
   El sitio queda disponible en `http://localhost:5173`.

## Scripts útiles

- `npm run dev` – servidor de desarrollo con HMR.
- `npm run build` – build de producción.
- `npm run preview` – sirve la build generada.
- `npm run lint` (pendiente) – puedes añadir ESLint/Prettier si lo necesitas.

## Flujos operativos

- **Login**: `POST /api/auth/login`, guarda token en localStorage y lo adjunta automáticamente a futuras peticiones.
- **Dashboard**: Usa `/api/reporting/dashboard` para métricas y top productos.
- **Inventario**: Consulta `/api/inventory/stock`, permite registrar productos (`/api/inventory/products`), almacenes (`/api/inventory/warehouses`) y movimientos (`/api/inventory/movements`).
- **Ventas**: Visualiza órdenes de venta, crea órdenes nuevas, cambia estado y genera facturas (`/api/sales/...`).
- **Compras**: Crea órdenes de compra, lista órdenes y registra recepción para impactar inventario (`/api/procurement/...`).
- **Facturación**: Registro de facturas y pagos en un solo módulo (`/api/sales/invoices`, `/api/finance/payments`).
- **Finanzas**: Resumen y libro mayor (`/api/finance/...`).
- **CRM**: Alta de clientes e interacciones (`/api/crm/...`).

Sigue ampliando componentes (tableros, filtros avanzados, gráficos) reutilizando los servicios en `src/api/services.ts`.
