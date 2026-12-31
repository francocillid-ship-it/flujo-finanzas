# Guita — Finanzas Personales

Aplicación web de gestión financiera personal diseñada para ingresos variables y trabajo independiente en Argentina (`ARS` principal, `USD` secundaria, zona horaria `America/Argentina/Buenos_Aires`, interfaz 100% en español rioplatense).

## Inicio rápido

1. Instalar dependencias:
   ```bash
   npm install
   ```
2. Configurar `.env.local` (ver `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (proyecto `guita`: `nibuivprszkefhyqtkcn`).
   - `WORKSHOP_SUPABASE_URL` y `WORKSHOP_TALLER_ID` (proyecto taller existente: `wwquxjhyvbwmiivzkkib`).
   - `WORKSHOP_SUPABASE_SERVICE_ROLE_KEY`: pegá la clave `service_role` del proyecto del taller para habilitar la sincronización **solo lectura** (solo servidor, jamás prefijar con `NEXT_PUBLIC_`).
3. Ejecutar en desarrollo:
   ```bash
   npm run dev
   ```
4. Tests financieros y verificación:
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```

Ver detalles técnicos en [docs/architecture.md](docs/architecture.md).
