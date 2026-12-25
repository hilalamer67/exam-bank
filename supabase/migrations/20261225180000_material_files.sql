-- ai-assisted: T-03a, private storage for the PDF files behind public.materials.
--
-- Files are stored as "<uploader id>/<random name>.pdf". The upload order is:
-- first the file, then the materials row that points to it.

-- The browser check (T-03b) can be bypassed, so the bucket enforces the same limits.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materials', 'materials', false, 20 * 1024 * 1024, array['application/pdf']);

create policy "upload material files to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'materials'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- The inner select obeys the policies on materials, so whoever may see the
-- material may open its file, and nobody else.
create policy "open files of visible material" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'materials'
    and exists (select 1 from public.materials m where m.file_path = name)
  );

-- No update or delete policy: a file cannot be swapped after a lecturer approved it.

-- Without this, a user could add a row that points to someone else's file and read it.
alter policy "upload in own name, as pending" on public.materials
  with check (
    uploaded_by = (select auth.uid())
    and status = 'pending'
    and split_part(file_path, '/', 1) = (select auth.uid())::text
  );
