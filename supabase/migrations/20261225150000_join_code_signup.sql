-- ai-assisted: S-01, only people who hold the join code can create an account (decision 5).
--
-- Set or replace the code by hand in the SQL editor. Never commit the real code:
--   insert into private.join_code (code) values ('<the code>')
--   on conflict (id) do update set code = excluded.code, updated_at = now();
--
-- Until a code is set, every sign-up is rejected. This also applies to users
-- created from the Supabase dashboard.

-- Not exposed through the API, so no app user can read the code.
create schema private;
revoke all on schema private from public;

create table private.join_code (
  id boolean primary key default true check (id), -- at most one row
  code text not null check (code = trim(code) and length(code) >= 8),
  updated_at timestamptz not null default now()
);

-- Rejects a sign-up without the right code.
create function private.check_join_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.join_code
    where code = trim(new.raw_user_meta_data ->> 'join_code')
  ) then
    raise exception 'invalid join code';
  end if;
  return new;
end;
$$;

-- User metadata is copied into tokens, so the code must not stay there.
create function private.strip_join_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.raw_user_meta_data := new.raw_user_meta_data - 'join_code';
  return new;
end;
$$;

-- Every account gets a profile. The role is never taken from what the user sent.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'display_name'), 80), ''), 'משתמש/ת')
  );
  return new;
end;
$$;

revoke all on function private.check_join_code(), private.strip_join_code(), private.create_profile()
  from public;

-- Triggers of the same kind run in name order: check first, then strip.
create trigger signup_1_check_join_code before insert on auth.users
  for each row execute function private.check_join_code();
create trigger signup_2_strip_join_code before insert or update of raw_user_meta_data on auth.users
  for each row execute function private.strip_join_code();
create trigger signup_3_create_profile after insert on auth.users
  for each row execute function private.create_profile();
