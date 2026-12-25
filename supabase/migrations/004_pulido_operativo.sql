alter table public.animales
  add column if not exists activa boolean not null default true,
  add column if not exists motivo_baja text check (motivo_baja in ('Vendida', 'Muerta', 'Descarte')),
  add column if not exists fecha_baja date;

alter table public.animales
  drop constraint if exists animales_finca_id_numero_key;

create unique index if not exists animales_finca_numero_activo_idx
  on public.animales (finca_id, numero)
  where activa = true;

create index if not exists animales_finca_activa_idx
  on public.animales (finca_id, activa);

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
  if new.activa is distinct from true then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.activa = true then
    return new;
  end if;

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
  where finca_id = new.finca_id and activa = true;

  if v_total >= v_limite then
    raise exception 'LIMITE_ANIMALES_ALCANZADO';
  end if;

  return new;
end;
$$;

drop trigger if exists animales_validar_limite on public.animales;

create trigger animales_validar_limite
  before insert or update of activa on public.animales
  for each row
  execute function public.validar_limite_y_finca_activa();
