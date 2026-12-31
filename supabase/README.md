# Guita Supabase Migrations

Proyecto: **`guita`** (`nibuivprszkefhyqtkcn`, `sa-east-1`).

Migraciones aplicadas directamente en Supabase:
1. `initial_schema` — 21 tablas relacionales con `NUMERIC(18,2)` para dinero y `NUMERIC(18,6)` para tipos de cambio.
2. `rls_views_rpcs` — RLS estricto `(select auth.uid()) = user_id`, vistas con `security_invoker = true` (`v_account_balances`, `v_fund_balances`, `v_currency_summary`) y 6 RPCs atómicas (`rpc_seed_user_defaults`, `rpc_create_transfer`, `rpc_pay_credit_card_statement`, `rpc_confirm_allocation_proposal`, `rpc_create_installment_plan`, `rpc_confirm_workshop_payment`).
3. `lock_function_search_paths` — `search_path = public, pg_temp` en todas las funciones (0 warnings de seguridad en Supabase Advisors).

La base de datos del taller (`wwquxjhyvbwmiivzkkib`) permanece intacta y se consulta únicamente en modo solo lectura.
