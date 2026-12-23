create table if not exists public.fincas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  propietario_id uuid not null references auth.users(id),
  plan text not null default 'trial',
  limite_animales integer not null default 50,
  activa boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  rol text not null check (rol in ('super_admin', 'propietario', 'mayordomo')),
  finca_id uuid references public.fincas(id),
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.fincas enable row level security;
alter table public.perfiles enable row level security;

create policy "perfiles_select_propio"
  on public.perfiles
  for select
  to authenticated
  using (auth.uid() = id);

-- perfiles solo evalúa auth.uid() = id, evitando recursión entre políticas
create policy "fincas_select_propia"
  on public.fincas
  for select
  to authenticated
  using (
    propietario_id = auth.uid()
    or id = (
      select p.finca_id
      from public.perfiles p
      where p.id = auth.uid()
    )
  );

grant usage on schema public to authenticated;
grant select on public.perfiles, public.fincas to authenticated;
