-- ai-assisted: I-05, who may read and change what (table in docs/data-model-proposal.md).
--
-- Two layers: grants decide which columns can be touched at all, policies decide which rows.
-- Visitors who are not signed in (anon) still get nothing.

grant select on public.profiles, public.courses, public.course_lecturers, public.materials
  to authenticated;
-- No status or review columns: a new material can only start as pending.
grant insert (course_id, uploaded_by, kind, title, year, file_path) on public.materials
  to authenticated;
-- Only the decision itself. Who decided and when is filled in by the trigger below.
grant update (status) on public.materials to authenticated;

-- There is no write grant on profiles, so nobody can change a role, not even their own.
create policy "read own profile" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "read all courses" on public.courses
  for select to authenticated
  using (true);

create policy "lecturers read their own courses list" on public.course_lecturers
  for select to authenticated
  using (lecturer_id = (select auth.uid()));

-- Approved: everyone signed in. Pending or rejected: the uploader and the course's lecturers.
create policy "read approved, own or taught material" on public.materials
  for select to authenticated
  using (
    status = 'approved'
    or uploaded_by = (select auth.uid())
    or course_id in (
      select course_id from public.course_lecturers where lecturer_id = (select auth.uid())
    )
  );

create policy "upload in own name, as pending" on public.materials
  for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and status = 'pending');

create policy "course lecturers approve or reject" on public.materials
  for update to authenticated
  using (
    course_id in (
      select course_id from public.course_lecturers where lecturer_id = (select auth.uid())
    )
  )
  with check (
    status in ('approved', 'rejected')
    and course_id in (
      select course_id from public.course_lecturers where lecturer_id = (select auth.uid())
    )
  );

-- Records the reviewer, so a lecturer cannot sign a decision in someone else's name.
-- Also lets the team approve by hand in the SQL editor by changing only the status.
create function private.stamp_review() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'pending' then
    new.reviewed_by := null;
    new.reviewed_at := null;
  elsif auth.uid() is not null then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
  else
    new.reviewed_at := coalesce(new.reviewed_at, now());
  end if;
  return new;
end;
$$;

revoke all on function private.stamp_review() from public;

create trigger materials_stamp_review before update of status on public.materials
  for each row when (old.status is distinct from new.status)
  execute function private.stamp_review();
