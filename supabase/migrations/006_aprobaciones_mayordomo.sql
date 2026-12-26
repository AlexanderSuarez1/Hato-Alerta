create or replace function public.mi_rol()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select rol
  from public.perfiles
  where id = auth.uid() and activo = true
  limit 1;
$$;

drop policy if exists "animales_select_finca" on public.animales;
drop policy if exists "animales_insert_finca" on public.animales;
drop policy if exists "animales_update_finca" on public.animales;
drop policy if exists "animales_delete_finca" on public.animales;

create policy "animales_select_finca"
  on public.animales for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "animales_insert_propietario"
  on public.animales for insert to authenticated
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "animales_update_propietario"
  on public.animales for update to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario')
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "animales_delete_propietario"
  on public.animales for delete to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

drop policy if exists "eventos_select_finca" on public.eventos;
drop policy if exists "eventos_insert_finca" on public.eventos;
drop policy if exists "eventos_update_finca" on public.eventos;
drop policy if exists "eventos_delete_finca" on public.eventos;

create policy "eventos_select_finca"
  on public.eventos for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "eventos_insert_propietario"
  on public.eventos for insert to authenticated
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "eventos_update_propietario"
  on public.eventos for update to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario')
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "eventos_delete_propietario"
  on public.eventos for delete to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

drop policy if exists "alertas_select_finca" on public.alertas;
drop policy if exists "alertas_insert_finca" on public.alertas;
drop policy if exists "alertas_update_finca" on public.alertas;
drop policy if exists "alertas_delete_finca" on public.alertas;

create policy "alertas_select_finca"
  on public.alertas for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "alertas_insert_propietario"
  on public.alertas for insert to authenticated
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "alertas_update_propietario"
  on public.alertas for update to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario')
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "alertas_delete_propietario"
  on public.alertas for delete to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create table if not exists public.solicitudes_cambio (
  id uuid primary key default gen_random_uuid(),
  finca_id uuid not null references public.fincas(id) on delete cascade,
  solicitado_por uuid not null references auth.users(id) on delete cascade,
  solicitante_nombre text not null,
  tipo text not null check (tipo in ('AGREGAR_VACA', 'EDITAR_VACA', 'REGISTRAR_EVENTO', 'EDITAR_EVENTO', 'MARCAR_HECHA')),
  animal_id uuid references public.animales(id) on delete set null,
  resumen text not null,
  payload jsonb not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada')),
  nota_propietario text,
  resuelto_por uuid references auth.users(id) on delete set null,
  resuelto_en timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists solicitudes_cambio_finca_estado_idx
  on public.solicitudes_cambio (finca_id, estado, created_at desc);

alter table public.solicitudes_cambio enable row level security;

create policy "solicitudes_select_finca"
  on public.solicitudes_cambio for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "solicitudes_insert_mayordomo"
  on public.solicitudes_cambio for insert to authenticated
  with check (
    finca_id = public.mi_finca_id()
    and public.mi_rol() = 'mayordomo'
    and solicitado_por = auth.uid()
    and estado = 'pendiente'
  );

create policy "solicitudes_update_propietario"
  on public.solicitudes_cambio for update to authenticated
  using (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario')
  with check (finca_id = public.mi_finca_id() and public.mi_rol() = 'propietario');

create policy "solicitudes_delete_finca"
  on public.solicitudes_cambio for delete to authenticated
  using (
    finca_id = public.mi_finca_id()
    and (
      public.mi_rol() = 'propietario'
      or (solicitado_por = auth.uid() and estado = 'pendiente')
    )
  );

grant execute on function public.mi_rol() to authenticated;
grant select, insert, update, delete on public.solicitudes_cambio to authenticated;
grant all privileges on public.solicitudes_cambio to service_role;
