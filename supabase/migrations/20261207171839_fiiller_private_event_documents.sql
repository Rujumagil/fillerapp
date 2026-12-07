insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('filler-event-documents','filler-event-documents',false,6291456,array['application/pdf','image/jpeg','image/png','image/webp']);
create policy filler_event_docs_select on storage.objects for select to authenticated using (
 bucket_id='filler-event-documents'
 and split_part(name,'/',1)=(select auth.uid())::text
 and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin')
 and exists(select 1 from public.filler_workspace_events e where e.owner_id=(select auth.uid()) and e.id::text=split_part(storage.objects.name,'/',2))
);
create policy filler_event_docs_insert on storage.objects for insert to authenticated with check (
 bucket_id='filler-event-documents'
 and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}/(cotizacion|requisicion|recepcion|evidencia|otro)_[a-f0-9-]{36}_[A-Za-z0-9_.-]{1,140}$'
 and split_part(name,'/',1)=(select auth.uid())::text
 and exists(select 1 from public.filler_staff s where s.user_id=(select auth.uid()) and s.role='admin')
 and exists(select 1 from public.filler_workspace_events e where e.owner_id=(select auth.uid()) and e.id::text=split_part(storage.objects.name,'/',2))
);