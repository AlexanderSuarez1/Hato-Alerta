create or replace function public.mi_finca_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select finca_id
  from public.perfiles
  where id = auth.uid() and activo = true
  limit 1;
$$;

create table if not exists public.animales (
  id uuid primary key default gen_random_uuid(),
  finca_id uuid not null references public.fincas(id) on delete cascade,
  numero text not null,
  nombre text not null,
  raza text not null,
  edad integer not null check (edad >= 0),
  estado text not null check (estado in ('Vacía', 'Vigilancia celo', 'Servida', 'Preñada', 'Seca')),
  ultimo_parto date,
  ultimo_servicio date,
  created_at timestamptz not null default now(),
  unique (finca_id, numero)
);

create table if not exists public.eventos (
  id uuid primary key default gen_random_uuid(),
  finca_id uuid not null references public.fincas(id) on delete cascade,
  animal_id uuid not null references public.animales(id) on delete cascade,
  tipo text not null check (tipo in ('Parto', 'Celo', 'Servicio', 'Tacto', 'Secado')),
  fecha date not null,
  detalle text not null default '',
  creado_por uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.alertas (
  id uuid primary key default gen_random_uuid(),
  finca_id uuid not null references public.fincas(id) on delete cascade,
  animal_id uuid not null references public.animales(id) on delete cascade,
  tipo text not null check (tipo in ('Fin de espera', 'Próximo celo', 'Tacto', 'Parto probable', 'Secado', 'Vigilar celo')),
  fecha date not null,
  estado text not null default 'Pendiente' check (estado in ('Pendiente', 'Hecha')),
  created_at timestamptz not null default now()
);

create index if not exists animales_finca_id_idx on public.animales (finca_id);
create index if not exists eventos_finca_id_idx on public.eventos (finca_id);
create index if not exists eventos_animal_id_idx on public.eventos (animal_id);
create index if not exists alertas_finca_id_idx on public.alertas (finca_id);
create index if not exists alertas_animal_id_idx on public.alertas (animal_id);

alter table public.animales enable row level security;
alter table public.eventos enable row level security;
alter table public.alertas enable row level security;

create policy "animales_select_finca"
  on public.animales for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "animales_insert_finca"
  on public.animales for insert to authenticated
  with check (finca_id = public.mi_finca_id());

create policy "animales_update_finca"
  on public.animales for update to authenticated
  using (finca_id = public.mi_finca_id())
  with check (finca_id = public.mi_finca_id());

create policy "animales_delete_finca"
  on public.animales for delete to authenticated
  using (finca_id = public.mi_finca_id());

create policy "eventos_select_finca"
  on public.eventos for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "eventos_insert_finca"
  on public.eventos for insert to authenticated
  with check (finca_id = public.mi_finca_id());

create policy "eventos_update_finca"
  on public.eventos for update to authenticated
  using (finca_id = public.mi_finca_id())
  with check (finca_id = public.mi_finca_id());

create policy "eventos_delete_finca"
  on public.eventos for delete to authenticated
  using (finca_id = public.mi_finca_id());

create policy "alertas_select_finca"
  on public.alertas for select to authenticated
  using (finca_id = public.mi_finca_id());

create policy "alertas_insert_finca"
  on public.alertas for insert to authenticated
  with check (finca_id = public.mi_finca_id());

create policy "alertas_update_finca"
  on public.alertas for update to authenticated
  using (finca_id = public.mi_finca_id())
  with check (finca_id = public.mi_finca_id());

create policy "alertas_delete_finca"
  on public.alertas for delete to authenticated
  using (finca_id = public.mi_finca_id());

grant execute on function public.mi_finca_id() to authenticated;
grant select, insert, update, delete on public.animales, public.eventos, public.alertas to authenticated;
