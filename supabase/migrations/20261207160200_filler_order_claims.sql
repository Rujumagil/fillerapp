begin;

-- Ownership is staff-only and recorded in the same transaction as acceptance.
create table public.filler_order_claims (
  order_id uuid primary key references public.filler_orders(id) on delete cascade,
  accepted_by uuid not null,
  accepted_label text not null,
  accepted_at timestamptz not null default statement_timestamp()
);
alter table public.filler_order_claims enable row level security;
revoke all on public.filler_order_claims from public, anon, authenticated;
grant select(order_id,accepted_label,accepted_at) on public.filler_order_claims to authenticated;
create policy filler_order_claim_staff_read on public.filler_order_claims
  for select to authenticated
  using (exists (
    select 1 from public.filler_staff s where s.user_id = (select auth.uid())
  ));

create function public.filler_record_order_claim() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  actor_role text;
  account_alias text;
  label text;
begin
  select s.role into actor_role from public.filler_staff s where s.user_id=actor;
  if actor_role not in ('cajera','admin','cocina') or actor_role is null then
    return new;
  end if;
  select lower(split_part(u.email,'@',1)) into account_alias from auth.users u where u.id=actor;
  label := case
    when actor_role='cajera' and account_alias='filler.cajera1' then 'Caja 1'
    when actor_role='cajera' and account_alias='filler.cajera2' then 'Caja 2'
    else (case actor_role when 'cajera' then 'Caja' when 'admin' then 'Administración' else 'Cocina' end)
      || ' · ' || upper(right(actor::text,6))
    end;
  insert into public.filler_order_claims(order_id,accepted_by,accepted_label)
    values(new.id,actor,label) on conflict(order_id) do nothing;
  return new;
end;
$$;
revoke all on function public.filler_record_order_claim() from public, anon, authenticated;
create trigger filler_record_order_claim
  after update of status on public.filler_orders
  for each row when (old.status='Nuevo' and new.status='Preparando')
  execute function public.filler_record_order_claim();

commit;
