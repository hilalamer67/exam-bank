-- ai-assisted: I-04, core tables for courses, users and materials.
--
-- Row level security is enabled here WITHOUT policies, and API roles get no
-- grants, so nothing is reachable from the browser yet. I-05 opens access.

-- One row per signed-up user. The team sets the lecturer role by hand (decision 7).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 1 and 80),
  role text not null default 'student' check (role in ('student', 'lecturer')),
  created_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(trim(code)) between 1 and 20),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);

-- Which lecturers may approve material in which course.
create table public.course_lecturers (
  course_id uuid not null references public.courses (id) on delete cascade,
  lecturer_id uuid not null references public.profiles (id) on delete cascade,
  primary key (course_id, lecturer_id)
);

create index course_lecturers_lecturer_idx on public.course_lecturers (lecturer_id);

-- An exam or a summary. The file itself is in private Storage; only its path is here.
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  -- A course that still has material cannot be deleted by accident.
  course_id uuid not null references public.courses (id) on delete restrict,
  -- Material outlives the account that uploaded it.
  uploaded_by uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('exam', 'summary')),
  title text not null check (length(trim(title)) between 1 and 200),
  year smallint not null check (year between 1990 and 2100),
  file_path text not null unique check (length(file_path) > 0),
  -- Everything waits for a lecturer before it is published (decisions 2 and 6).
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  -- Pending material has no review; approved or rejected material always has a review time.
  constraint materials_review_matches_status check (
    case
      when status = 'pending' then reviewed_at is null and reviewed_by is null
      else reviewed_at is not null
    end
  )
);

-- Serves the course page: approved material of one course, by year.
create index materials_course_status_year_idx on public.materials (course_id, status, year desc);
create index materials_uploaded_by_idx on public.materials (uploaded_by);
create index materials_reviewed_by_idx on public.materials (reviewed_by);

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.course_lecturers enable row level security;
alter table public.materials enable row level security;

-- Explicit, so the result does not depend on the project's default privileges.
revoke all on public.profiles, public.courses, public.course_lecturers, public.materials
  from anon, authenticated;
grant select, insert, update, delete
  on public.profiles, public.courses, public.course_lecturers, public.materials
  to service_role;
