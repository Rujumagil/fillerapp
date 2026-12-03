-- Caja: exponer la clasificación existente, solo en el RPC autenticado.
create or replace function public.filler_cashier_inventory_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor_id uuid:=fiiller_caja_internal.require_cashier();
begin
  return pg_catalog.jsonb_build_object(
    'products', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',p.id,'name',p.name,'category',p.category,
        'product_type',p.product_type,'quantity',p.stock,'paused',pause.product_id is not null,'unit','pza') order by p.category,p.name,p.id)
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

