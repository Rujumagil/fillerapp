-- Caja: movimientos internos y pausa temporal sin tocar precios ni permisos de catálogo.
begin;
create schema fiiller_caja_internal;
revoke all on schema fiiller_caja_internal from public, anon, authenticated;

create table fiiller_caja_internal.product_pauses (
  product_id text primary key references public.filler_products(id) on delete cascade,
  actor uuid not null,
  paused_at timestamptz not null default now()
);
create table fiiller_caja_internal.adjustments (
  request_id uuid primary key, actor uuid not null,
  kind text not null, item_id text not null, item_name text not null, unit text not null,
  action text not null, amount numeric, reason text not null,
  quantity_before numeric not null, quantity_after numeric not null, paused_after boolean,
  created_at timestamptz not null default now()
);
create index fiiller_caja_adjustments_recent on fiiller_caja_internal.adjustments (created_at desc);
alter table fiiller_caja_internal.product_pauses enable row level security;
alter table fiiller_caja_internal.adjustments enable row level security;
revoke all on all tables in schema fiiller_caja_internal from public, anon, authenticated;

create function fiiller_caja_internal.require_cashier() returns uuid
language plpgsql stable security invoker set search_path = '' as $$
declare actor_id uuid:=auth.uid();
begin
  if actor_id is null or not exists (
    select 1 from public.filler_staff s where s.user_id=actor_id and s.role in ('cajera','admin')
  ) then
    raise exception using errcode='42501',message='Acceso exclusivo para Caja.';
  end if;
  return actor_id;
end;
$$;

-- La sincronización anterior del menú manda active=true. No levanta una pausa de Caja.
create function fiiller_caja_internal.keep_product_paused() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from fiiller_caja_internal.product_pauses p where p.product_id=new.id) then
    if new.active then
      new.active:=false;
    elsif not old.active then
      -- Una baja explícita posterior de Administración prevalece sobre la pausa.
      delete from fiiller_caja_internal.product_pauses where product_id=new.id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function fiiller_caja_internal.keep_product_paused() from public, anon, authenticated;
create trigger fiiller_keep_cashier_pause before update of active on public.filler_products
for each row execute function fiiller_caja_internal.keep_product_paused();

create function public.filler_cashier_inventory_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor_id uuid:=fiiller_caja_internal.require_cashier();
begin
  return pg_catalog.jsonb_build_object(
    'products', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'name',p.name,'category',p.category,
        'quantity',p.stock,'paused',pause.product_id is not null,'unit','pza') order by p.category,p.name,p.id)
      from public.filler_products p left join fiiller_caja_internal.product_pauses pause on pause.product_id=p.id
      where p.active or pause.product_id is not null
    ), '[]'::jsonb),
    'ingredients', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',i.id,'name',i.name,'category',i.category,
        'quantity',i.quantity,'unit',i.unit) order by i.category,i.name,i.id)
      from public.filler_inventory_items i
    ), '[]'::jsonb),
    'history', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('name',a.item_name,'kind',a.kind,'action',a.action,
        'before',a.quantity_before,'after',a.quantity_after,'unit',a.unit,'reason',a.reason,'mine',a.actor=actor_id,
        'created_at',a.created_at) order by a.created_at desc,a.request_id)
      from (select * from fiiller_caja_internal.adjustments order by created_at desc,request_id limit 25) a
    ), '[]'::jsonb)
  );
end;
$$;

create function public.filler_cashier_inventory_adjust(
  p_request uuid, p_kind text, p_id text, p_action text, p_amount numeric, p_reason text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor_id uuid:=fiiller_caja_internal.require_cashier();
  previous fiiller_caja_internal.adjustments%rowtype;
  product public.filler_products%rowtype;
  ingredient public.filler_inventory_items%rowtype;
  reason text:=pg_catalog.btrim(coalesce(p_reason,''));
  before_qty numeric; after_qty numeric; paused boolean; label text; unit_name text;
begin
  if p_request is null or p_kind is null or p_kind not in ('product','ingredient')
    or p_action is null or p_action not in ('add','remove','pause','resume')
    or coalesce(pg_catalog.length(p_id),0) not between 1 and 120
    or pg_catalog.length(reason) not between 3 and 180 then
    raise exception using errcode='22023',message='Datos de ajuste inválidos. Registra un motivo.';
  end if;
  if p_action in ('pause','resume') then
    if p_kind<>'product' or p_amount is not null then raise exception using errcode='22023',message='Solo se pueden pausar productos de venta.';end if;
  elsif p_amount is null or not (p_amount>0 and p_amount<=1000000)
    or (p_kind='product' and p_amount<>pg_catalog.trunc(p_amount))
    or p_amount<>pg_catalog.round(p_amount,3) then
    raise exception using errcode='22023',message='Cantidad inválida. Usa piezas enteras o hasta tres decimales en insumos.';
  end if;
  -- Un reintento del mismo movimiento no vuelve a cambiar la existencia.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request::text,0));
  select * into previous from fiiller_caja_internal.adjustments a where a.request_id=p_request;
  if found then
    if previous.actor<>actor_id or previous.kind<>p_kind or previous.item_id<>p_id or previous.action<>p_action
      or previous.amount is distinct from p_amount or previous.reason<>reason then
      raise exception using errcode='22023',message='La referencia ya está registrada para otro movimiento.';
    end if;
    return pg_catalog.jsonb_build_object('quantity',previous.quantity_after,'paused',previous.paused_after,'repeated',true);
  end if;
  if p_kind='product' then
    -- El sistema de pedidos ya usa este mismo bloqueo de fila al descontar unidades.
    select * into product from public.filler_products p where p.id=p_id for update;
    if not found then raise exception using errcode='22023',message='Producto no disponible para Caja.';end if;
    paused:=exists(select 1 from fiiller_caja_internal.product_pauses p where p.product_id=product.id);
    if not product.active and not paused then
      raise exception using errcode='22023',message='El producto fue retirado del menú por Administración.';
    end if;
    before_qty:=product.stock;after_qty:=before_qty;label:=product.name;unit_name:='pza';
    if p_action='pause' then
      if paused then raise exception using errcode='22023',message='El producto ya está pausado.';end if;
      insert into fiiller_caja_internal.product_pauses(product_id,actor) values(product.id,actor_id);
      update public.filler_products set active=false,updated_at=now() where id=product.id;
      paused:=true;
    elsif p_action='resume' then
      if not paused then raise exception using errcode='22023',message='El producto no tiene una pausa de Caja.';end if;
      delete from fiiller_caja_internal.product_pauses where product_id=product.id;
      update public.filler_products set active=true,updated_at=now() where id=product.id;
      paused:=false;
    else
      after_qty:=before_qty+case when p_action='add' then p_amount else -p_amount end;
      if after_qty<0 or after_qty>2147483647 then raise exception using errcode='22023',message='Cantidad fuera de la existencia permitida.';end if;
      update public.filler_products set stock=after_qty::integer,updated_at=now() where id=product.id;
    end if;
  else
    if p_id !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then
      raise exception using errcode='22023',message='Insumo no válido.';
    end if;
    select * into ingredient from public.filler_inventory_items i where i.id=p_id::uuid for update;
    if not found then raise exception using errcode='22023',message='Insumo no encontrado.';end if;
    before_qty:=ingredient.quantity;
    after_qty:=before_qty+case when p_action='add' then p_amount else -p_amount end;
    if after_qty<0 then raise exception using errcode='22023',message='Existencia de insumo insuficiente.';end if;
    label:=ingredient.name;unit_name:=ingredient.unit;
    update public.filler_inventory_items set quantity=after_qty,updated_at=now() where id=ingredient.id;
    insert into public.filler_inventory_movements(item_id,type,quantity_change,previous_quantity,new_quantity,note,created_by)
    values(ingredient.id,case when p_action='add' then 'entrada' else 'salida' end,
      after_qty-before_qty,before_qty,after_qty,reason,actor_id);
  end if;
  insert into fiiller_caja_internal.adjustments(request_id,actor,kind,item_id,item_name,unit,action,amount,reason,quantity_before,quantity_after,paused_after)
    values(p_request,actor_id,p_kind,p_id,label,unit_name,p_action,p_amount,reason,before_qty,after_qty,paused);
  return pg_catalog.jsonb_build_object('quantity',after_qty,'paused',paused,'repeated',false);
end;
$$;

revoke all on function public.filler_cashier_inventory_list(),public.filler_cashier_inventory_adjust(uuid,text,text,text,numeric,text)
  from public, anon, authenticated;
grant execute on function public.filler_cashier_inventory_list(),public.filler_cashier_inventory_adjust(uuid,text,text,text,numeric,text)
  to authenticated;
commit;
