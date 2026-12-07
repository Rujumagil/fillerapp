create table public.filler_workspace_events (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 160),
 client text not null check (char_length(btrim(client)) between 1 and 160),
 service_date date,
 service_time time,
 location text not null default '' check(char_length(location)<=240),
 guests integer check(guests between 1 and 100000),
 quote_ref text not null default '' check(char_length(quote_ref)<=120),
 quote_amount numeric(12,2) check(quote_amount>=0),
 quote_status text not null default 'Pendiente' check(quote_status in ('Pendiente','Enviada','Autorizada','Rechazada')),
 status text not null default 'Solicitud' check(status in ('Solicitud','Planeación','Preparación','Ejecutado','Cerrado','Cancelado')),
 responsible text not null default '' check(char_length(responsible)<=160),
 supplies text not null default '' check(char_length(supplies)<=4000),
 logistics text not null default '' check(char_length(logistics)<=4000),
 evidence text not null default '' check(char_length(evidence)<=4000),
 notes text not null default '' check(char_length(notes)<=4000),
 supplies_ready boolean not null default false,
 logistics_ready boolean not null default false,
 staff_ready boolean not null default false,
 evidence_ready boolean not null default false,
 created_at timestamptz not null default now()
);
alter table public.filler_workspace_events enable row level security;
revoke all on public.filler_workspace_events from public,anon,authenticated;
grant select,insert,update on public.filler_workspace_events to authenticated;
create policy workspace_event_owner_admin on public.filler_workspace_events for all to authenticated
using (owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin'))
with check (owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin'));
create index filler_workspace_events_owner_date on public.filler_workspace_events(owner_id,service_date);
