# ERP Modular (Backend Base)

Este proyecto implementa la base de un ERP modular desarrollado en Node.js + TypeScript. El objetivo es ofrecer una arquitectura limpia, segura y extensible que cubra los módulos esenciales solicitados: inventarios, ventas, compras, finanzas, CRM y analítica/reportes.

## Módulos incluidos

- **Autenticación y seguridad**: registro inicial seguro, login con JWT, control de roles (`admin`, `manager`, `analyst`, `viewer`).
- **Gestión de inventario y almacén**: productos, almacenes, stock en tiempo real, movimientos IN/OUT/ajustes.
- **Ventas y facturación**: órdenes de venta con cálculo de totales y descuentos, emisión de facturas, integración con finanzas.
- **Compras y proveedores**: órdenes de compra, recepción con impacto automático en inventario y asientos contables.
- **Contabilidad y finanzas**: libro mayor, registro de pagos, conciliación contra facturas, resúmenes financieros.
- **Gestión de clientes (CRM)**: alta y actualización de clientes, histórico de interacciones multicanal.
- **Reportes y analítica**: tablero de métricas clave, comparación ventas vs compras, valor de vida del cliente.

## Stack tecnológico

- **Node.js 20+**, **TypeScript**
- **Express** como framework HTTP
- **Prisma ORM** (configurado para PostgreSQL; se puede adaptar a otros motores soportados)
- **Zod** para validación de entrada
- **Pino** para logging estructurado
- **JWT** + **bcrypt** para autenticación y gestión de contraseñas

## Estructura del proyecto

```
backend/
 ├── prisma/              # Definición del modelo de datos (schema.prisma)
 └── src/
     ├── config/          # Configuración de entorno y logger
     ├── middleware/      # Middlewares reutilizables (auth, errores)
     ├── modules/         # Cada dominio del ERP (auth, inventory, sales...)
     └── shared/          # Utilidades compartidas (cliente de Prisma)

frontend/
 ├── src/
 │   ├── api/             # Cliente HTTP y servicios por módulo
 │   ├── components/      # Layout general y rutas protegidas
 │   ├── context/         # Contexto de autenticación
 │   └── pages/           # Pantallas (Dashboard, Inventario, Ventas...)
 └── public/              # Recursos estáticos de la SPA
```

Cada módulo del backend expone endpoints REST bajo `/api/<modulo>`. El frontend los consume mediante los helpers definidos en `frontend/src/api/services.ts`, gestionando sesión y refresco de datos con React Query.

## Configuración y ejecución

1. Clonar o descargar el repositorio.
2. Entrar en `backend/` e instalar dependencias:
   ```bash
   cd backend
   npm install
   ```
3. Crear el archivo `.env` a partir de `.env.example` y ajustar, por ejemplo:
   ```
   DATABASE_URL="postgresql://usuario:password@localhost:5432/erp"
   JWT_SECRET="cambiaesta_clave"
   PORT=3000
   ```
   > Si necesitas un PostgreSQL rápido: `docker run --name erp-postgres -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:16`
4. Generar el cliente de Prisma y la base local:
   ```bash
   npx prisma migrate dev --name init
   ```
   > Para otro motor soportado (MySQL, SQL Server, CockroachDB...) actualiza `provider` en `prisma/schema.prisma` y la `DATABASE_URL`.
5. Levantar el servidor en modo desarrollo:
   ```bash
   npm run dev
   ```
6. Probar el health-check: `GET http://localhost:3000/health`

### Frontend (React)

1. Entrar en `frontend/` e instalar dependencias:
   ```bash
   cd frontend
   npm install
   ```
2. Crear `.env` a partir de `.env.example` y ajustar `VITE_API_URL` si el backend corre en otra URL.
3. Levantar el entorno de desarrollo:
   ```bash
   npm run dev
   ```
   La aplicación estará disponible en `http://localhost:5173`.
4. Autenticarse con las credenciales creadas vía `/api/auth/bootstrap`.
5. Para construir la versión de producción:
   ```bash
   npm run build
   ```
   > Vite requiere Node.js v20.19+ o v22.12+. Con v20.17 se mostrará sólo un aviso durante el build.

### Bootstrap del primer usuario

- `POST /api/auth/bootstrap` con body:
  ```json
  {
    "email": "admin@example.com",
    "password": "SuperSecreto123",
    "name": "Administrador"
  }
  ```
- Devuelve un usuario administrador. A partir del segundo usuario, usar `POST /api/auth/register` con un token JWT de un administrador autenticado.
- `POST /api/auth/login` entrega `token` y datos del usuario.

### Flujos principales (resumen)

- **Inventario:** crear productos (`POST /api/inventory/products`), crear almacenes (`POST /api/inventory/warehouses`), registrar movimientos (`POST /api/inventory/movements`), consultar stock (`GET /api/inventory/stock`), recibir lecturas móviles (`POST /api/inventory/scans`).
- **Ventas:** crear orden (`POST /api/sales/orders`), listar (`GET /api/sales/orders`), actualizar estado (`PATCH /api/sales/orders/:id/status`), emitir factura (`POST /api/sales/orders/:id/invoices`).
- **Compras:** crear orden (`POST /api/procurement/orders`), gestionar proveedores (`GET/POST /api/procurement/suppliers`), marcar como recibida (`POST /api/procurement/orders/:id/receive`) — esto ajusta automáticamente el inventario.
- **Facturación:** listar facturas (`GET /api/sales/invoices`), registrar pagos (`POST /api/finance/payments`).
- **Finanzas:** consultar libro diario (`GET /api/finance/ledger`), generar resumen (`GET /api/finance/summary`).
- **CRM:** crear cliente (`POST /api/crm/customers`), registrar interacción (`POST /api/crm/interactions`), listar interacciones (`GET /api/crm/interactions`).
- **Reportes:** dashboard consolidado (`GET /api/reporting/dashboard`), ventas vs compras (`GET /api/reporting/sales-vs-purchases`), valor de vida del cliente (`GET /api/reporting/lifetime-value/:customerId`).

## Buenas prácticas incluidas

- Validación exhaustiva de entradas con Zod.
- Separación clara entre capa HTTP (rutas) y lógica de dominio (servicios).
- Manejo centralizado de errores y logs estructurados.
- Control de roles en cada endpoint.
- Transacciones Prisma para operaciones que afectan múltiples tablas (órdenes de venta/compra, pagos).
- Esquema Prisma preparado para migrar a motores relacionales empresariales.

## Próximos pasos sugeridos

- Añadir pruebas automáticas (unitarias y contract tests con supertest).
- Incorporar auditoría de cambios (trail) y soft-deletes.
- Extender el frontend con dashboards gráficos, reportes personalizados y flujos parametrizables.
- Añadir soporte multi-moneda y multi-compañía si se requiere.
- Desplegar en contenedores (Docker) con CI/CD y configuraciones de seguridad adicionales.

---

Este punto de partida permite crecer de forma controlada, añadiendo nuevos módulos o integraciones (BI, e-commerce, etc.) sin comprometer la mantenibilidad ni la seguridad.
