create table public.filler_workspace_finance (
 event_id uuid primary key references public.filler_workspace_events(id) on delete restrict,
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 plan_materials numeric(12,2) check(plan_materials>=0),
 actual_materials numeric(12,2) check(actual_materials>=0),
 plan_staff numeric(12,2) check(plan_staff>=0),
 actual_staff numeric(12,2) check(actual_staff>=0),
 plan_logistics numeric(12,2) check(plan_logistics>=0),
 actual_logistics numeric(12,2) check(actual_logistics>=0),
 plan_equipment numeric(12,2) check(plan_equipment>=0),
 actual_equipment numeric(12,2) check(actual_equipment>=0),
 plan_other numeric(12,2) check(plan_other>=0),
 actual_other numeric(12,2) check(actual_other>=0),
 actual_income numeric(12,2) check(actual_income>=0),
 financial_closed boolean not null default false,
 notes text not null default '' check(char_length(notes)<=2000),
 created_at timestamptz not null default now(),
 check(not financial_closed or (actual_income is not null and actual_materials is not null and actual_staff is not null and actual_logistics is not null and actual_equipment is not null and actual_other is not null))
);
alter table public.filler_workspace_finance enable row level security;
revoke all on public.filler_workspace_finance from public,anon,authenticated;
grant select,insert,update on public.filler_workspace_finance to authenticated;
create policy workspace_finance_owner_admin on public.filler_workspace_finance for all to authenticated
using(owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin') and exists(select 1 from public.filler_workspace_events e where e.id=event_id and e.owner_id=(select auth.uid())))
with check(owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin') and exists(select 1 from public.filler_workspace_events e where e.id=event_id and e.owner_id=(select auth.uid())));
create index filler_workspace_finance_owner on public.filler_workspace_finance(owner_id);