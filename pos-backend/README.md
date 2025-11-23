
# POS Backend

El backend principal del ERP ahora expone los endpoints POS bajo `/api/pos` trabajando sobre el nuevo esquema PostgreSQL `pos`.

## Endpoints clave

- `GET /api/pos/terminals`: listar terminales y turnos abiertos.
- `POST /api/pos/sessions`: abrir turno en un terminal (`terminalId`, `openingFloat?`).
- `POST /api/pos/sessions/:id/close`: cerrar turno activo y fijar `closingFloat?`.
- `POST /api/pos/sales`: registrar venta rápida (items, pagos, cliente opcional, IVA).
- `GET /api/pos/sales`: ventas recientes con items, pagos y terminal.

Todos los endpoints reutilizan autenticación JWT y roles (`authenticate(...)`) del backend existente.

## Migraciones y cliente Prisma

```bash
npm run build                 # compila TypeScript
npx prisma migrate deploy     # aplica 20251019073100_add_pos_module
npx prisma generate --no-engine
```

> El módulo sincroniza inventario (`InventoryStock`, `InventoryMovement`) y registra asiento contable (`LedgerEntry`) para cada venta POS.
