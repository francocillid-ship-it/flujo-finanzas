-- Optional Read-Only SQL View for the existing workshop Supabase project (wwquxjhyvbwmiivzkkib).
-- NOTE: Guita does NOT apply this automatically to keep the workshop database 100% untouched.
-- Apply manually only if you prefer exposing a restricted SQL view / read-only Postgres role.

create or replace view public.v_guita_workshop_orders
with (security_invoker = true) as
select
  t.id as external_work_order_id,
  t.taller_id,
  t.status,
  t.descripcion,
  t.fecha_entrada,
  t.fecha_programada,
  t.fecha_salida,
  t.costo_estimado,
  t.costo_mano_de_obra,
  t.partes,
  t.is_quick_budget,
  trim(coalesce(c.nombre, '') || ' ' || coalesce(c.apellido, '')) as client_label,
  trim(coalesce(v.marca, '') || ' ' || coalesce(v.modelo, '') || ' ' || coalesce(v.matricula, '')) as vehicle_label
from public.trabajos t
left join public.clientes c on c.id = t.cliente_id
left join public.vehiculos v on v.id = t.vehiculo_id
where t.status <> 'Presupuesto';

create or replace view public.v_guita_workshop_expenses
with (security_invoker = true) as
select
  g.id as external_expense_id,
  g.taller_id,
  g.fecha,
  g.descripcion,
  g.monto,
  g.categoria,
  g.es_fijo
from public.gastos g;
