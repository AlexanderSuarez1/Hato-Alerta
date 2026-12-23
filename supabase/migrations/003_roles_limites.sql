create or replace function public.validar_limite_y_finca_activa()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_activa boolean;
  v_limite integer;
  v_total integer;
begin
  select activa, limite_animales
    into v_activa, v_limite
  from public.fincas
  where id = new.finca_id;

  if v_activa is null or v_activa = false then
    raise exception 'FINCA_INACTIVA';
  end if;

  select count(*)
    into v_total
  from public.animales
  where finca_id = new.finca_id;

  if v_total >= v_limite then
    raise exception 'LIMITE_ANIMALES_ALCANZADO';
  end if;

  return new;
end;
$$;

drop trigger if exists animales_validar_limite on public.animales;

create trigger animales_validar_limite
  before insert on public.animales
  for each row
  execute function public.validar_limite_y_finca_activa();

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;

alter table public.fincas
  drop constraint if exists fincas_propietario_id_fkey,
  add constraint fincas_propietario_id_fkey
    foreign key (propietario_id) references auth.users(id) on delete cascade;

alter table public.perfiles
  drop constraint if exists perfiles_finca_id_fkey,
  add constraint perfiles_finca_id_fkey
    foreign key (finca_id) references public.fincas(id) on delete cascade;

alter table public.eventos
  drop constraint if exists eventos_creado_por_fkey,
  add constraint eventos_creado_por_fkey
    foreign key (creado_por) references auth.users(id) on delete set null;
