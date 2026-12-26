create table if not exists public.suscripciones_push (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references auth.users(id) on delete cascade,
  finca_id uuid not null references public.fincas(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  activa boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists suscripciones_push_finca_id_idx
  on public.suscripciones_push (finca_id);

create index if not exists suscripciones_push_usuario_id_idx
  on public.suscripciones_push (usuario_id);

alter table public.suscripciones_push enable row level security;

create policy "suscripciones_select_propia"
  on public.suscripciones_push for select to authenticated
  using (usuario_id = auth.uid() and finca_id = public.mi_finca_id());

create policy "suscripciones_insert_propia"
  on public.suscripciones_push for insert to authenticated
  with check (usuario_id = auth.uid() and finca_id = public.mi_finca_id());

create policy "suscripciones_update_propia"
  on public.suscripciones_push for update to authenticated
  using (usuario_id = auth.uid() and finca_id = public.mi_finca_id())
  with check (usuario_id = auth.uid() and finca_id = public.mi_finca_id());

create policy "suscripciones_delete_propia"
  on public.suscripciones_push for delete to authenticated
  using (usuario_id = auth.uid() and finca_id = public.mi_finca_id());

grant select, insert, update, delete on public.suscripciones_push to authenticated;
grant all privileges on public.suscripciones_push to service_role;
