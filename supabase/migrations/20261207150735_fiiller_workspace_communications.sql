alter table public.filler_workspace_tasks
 add column communication_channel text check (communication_channel in ('Outlook','Correo','WhatsApp','Teléfono','Presencial','Otro')),
 add column communication_contact text not null default '' check (char_length(communication_contact)<=200),
 add column communication_status text not null default 'Por responder' check (communication_status in ('Por responder','Esperando respuesta','Respondido','Cerrado')),
 add column communication_received date,
 add column communication_reference text not null default '' check (char_length(communication_reference)<=500);
create index filler_workspace_communications_owner on public.filler_workspace_tasks(owner_id,communication_status) where communication_channel is not null;
