# Guita — Arquitectura y Decisiones Técnicas

## 1. Proyectos Supabase (aislamiento total)
- **Guita (app de finanzas personales)**: proyecto nuevo `guita` (`nibuivprszkefhyqtkcn`, región `sa-east-1`).
- **Taller Mecánico (existente)**: `wwquxjhyvbwmiivzkkib` (región `us-east-2`), `taller_id = f4fad490-7fd2-4042-8f0d-a249038b1117` (`Franco Cilli Damonte`).
- La base del taller **no se modifica nunca** y se consulta únicamente mediante `SELECT` del lado del servidor (`src/lib/workshop/client.ts`).

## 2. Hallazgo clave del esquema real del taller
En `wwquxjhyvbwmiivzkkib` no existe tabla `pagos`: los cobros están embebidos en `public.trabajos.partes` (`jsonb[]`) con:
- `nombre = '__PAGO_REGISTRADO__'`
- `fecha` (ISO UTC), `cantidad` (`1`), `precioUnitario` (monto cobrado ARS)
- `paymentType` (`'labor'`, `'items'` o `null` en registros previos a dic 2025)

Reglas de extracción (`src/lib/workshop/parser.ts`):
1. Se ignoran encabezados de categoría (`isCategory = true`).
2. `labor_billed` = suma de ítems con `isService = true` (fallback a `costo_mano_de_obra` solo si no hay ítems de servicio).
3. `parts_workshop_billed` = `isService = false` y `clientPaidDirectly = false`.
4. `parts_client_direct` = `clientPaidDirectly = true` (se excluye del cobrable del taller).
5. **Atribución por defecto `parts_first` (conservadora)**: los pagos contra `'items'` cubren primero repuestos facturados por el taller; el excedente es mano de obra personal.
6. Identificador idempotente determinístico: `SHA-256(source_system:work_order_id:fecha_iso:amount:paymentType:occurrence_index)`.

## 3. Reglas contables invariantes
- **Decimal-safe**: PostgreSQL `NUMERIC(18,2)` + `decimal.js` en TypeScript (cero floats nativos para dinero).
- **Transferencias**: crean dos patas vinculadas (`transfer_out`, `transfer_in`) en RPC atómico; jamás alteran ingresos ni gastos.
- **Tarjetas de crédito**: el gasto se registra en la fecha de compra; el pago del resumen es una transferencia (cero doble conteo).
- **Fondos virtuales**: son reservas sobre el dinero líquido real (`disponible = líquido - reservado`). Reservar dinero nunca crea un gasto.
- **Proyecciones (30/60/90d)**: usan percentiles `P25` (Conservador), `P50/Mediana` (Normal) y `P75` (Optimista) de la mano de obra histórica. Los ingresos esperados jamás se suman al saldo disponible actual.

## 4. Integraciones futuras (solo arquitectura preparada)
Las tablas `integration_connections` y `external_inbox_events` están listas para futuras integraciones de **Mercado Pago** y **Gmail** (OAuth solo lectura, revisión previa antes de confirmar).
