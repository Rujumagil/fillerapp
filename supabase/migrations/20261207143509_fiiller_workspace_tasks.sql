create table public.filler_workspace_tasks (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 160),
 notes text not null default '' check (char_length(notes)<=2000),
 category text not null default 'General' check (category in ('General','Cafetería','Almacén','Eventos','Cotizaciones','Personal','Correos','Recetas','Reportes')),
 priority text not null default 'Media' check (priority in ('Alta','Media','Baja')),
 status text not null default 'Pendiente' check (status in ('Pendiente','En proceso','Completada')),
 due_date date,
 created_at timestamptz not null default now()
);
alter table public.filler_workspace_tasks enable row level security;
revoke all on public.filler_workspace_tasks from public, anon, authenticated;
grant select,insert,update,delete on public.filler_workspace_tasks to authenticated;
create policy workspace_owner_admin on public.filler_workspace_tasks for all to authenticated
using (owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin'))
with check (owner_id=(select auth.uid()) and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin'));
create index filler_workspace_owner_due on public.filler_workspace_tasks(owner_id,due_date);
