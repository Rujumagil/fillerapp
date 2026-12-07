create table public.filler_workspace_requisitions (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 event_id uuid references public.filler_workspace_events(id) on delete restrict,
 kind text not null default 'Insumo' check(kind in ('General','Insumo')),
 title text not null check(char_length(btrim(title)) between 1 and 160),
 reference text not null default '' check(char_length(reference)<=160),
 supplier text not null default '' check(char_length(supplier)<=160),
 unit text not null default '' check(char_length(unit)<=40),
 requested_qty numeric(12,3),
 received_qty numeric(12,3) not null default 0 check(received_qty>=0),
 sent boolean not null default false,
 receipt_confirmed boolean not null default false,
 cancelled boolean not null default false,
 expected_date date,
 notes text not null default '' check(char_length(notes)<=2000),
 created_at timestamptz not null default now(),
 check((kind='General' and requested_qty is null and received_qty=0) or (kind='Insumo' and requested_qty is not null and requested_qty>0 and received_qty<=requested_qty and char_length(btrim(unit))>0 and not receipt_confirmed)),
 check(sent or (received_qty=0 and not receipt_confirmed))
);
alter table public.filler_workspace_requisitions enable row level security;
revoke all on public.filler_workspace_requisitions from public,anon,authenticated;
grant select,insert,update on public.filler_workspace_requisitions to authenticated;
create policy workspace_requisitions_owner_admin on public.filler_workspace_requisitions for all to authenticated
using(owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin'))
with check(owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin') and (event_id is null or exists(select 1 from public.filler_workspace_events e where e.id=event_id and e.owner_id=(select auth.uid()))));
create index filler_workspace_requisitions_owner_date on public.filler_workspace_requisitions(owner_id,expected_date);
create index filler_workspace_requisitions_event on public.filler_workspace_requisitions(event_id);