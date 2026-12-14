-- StudentID V15: student self-registration + admin approval queue (NO EMAIL WORKFLOW)
-- Run once in Supabase SQL Editor. Safe to re-run.

create table if not exists public.student_registration_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  email text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id)
);

alter table public.student_registration_requests enable row level security;
grant select, insert on public.student_registration_requests to authenticated;

drop policy if exists "Students create own registration request" on public.student_registration_requests;
create policy "Students create own registration request"
  on public.student_registration_requests for insert to authenticated
  with check (user_id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt()->>'email',''))
    and status = 'pending');

drop policy if exists "Students read own registration request" on public.student_registration_requests;
create policy "Students read own registration request"
  on public.student_registration_requests for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Admins read registration requests" on public.student_registration_requests;
create policy "Admins read registration requests"
  on public.student_registration_requests for select to authenticated
  using ((select public.is_admin()));

-- Students call this immediately after signup. Their profile remains inactive until admin approval.
create or replace function public.submit_student_registration_request()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_email text;
begin
  if auth.uid() is null then raise exception 'You must be signed in'; end if;
  v_email := lower(coalesce(auth.jwt()->>'email',''));
  if v_email = '' then raise exception 'Account email is unavailable'; end if;
  if not exists (select 1 from public.profiles p where p.id=auth.uid() and p.role='student') then
    raise exception 'Student profile not found';
  end if;
  if exists (select 1 from public.student_registration_requests r where r.user_id=auth.uid() and r.status='approved') then
    raise exception 'This registration has already been approved. Please sign in.';
  end if;
  update public.profiles set status='inactive', updated_at=now()
    where id=auth.uid() and role='student';
  insert into public.student_registration_requests(user_id,email,status)
    values(auth.uid(),v_email,'pending')
    on conflict(user_id) do update set email=excluded.email,status='pending',created_at=now(),reviewed_at=null,reviewed_by=null;
end;
$$;

revoke all on function public.submit_student_registration_request() from public, anon;
grant execute on function public.submit_student_registration_request() to authenticated;

-- Admin approves/rejects a request. Approval unlocks the student's first profile form.
create or replace function public.admin_review_student_registration_request(p_request_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_user_id uuid; v_status text;
begin
  if not public.is_admin() then raise exception 'Admin access required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select user_id,status into v_user_id,v_status
    from public.student_registration_requests where id=p_request_id for update;
  if not found then raise exception 'Registration request not found'; end if;
  if v_status <> 'pending' then raise exception 'This request has already been reviewed'; end if;
  update public.student_registration_requests
    set status=p_decision, reviewed_at=now(), reviewed_by=auth.uid()
    where id=p_request_id;
  if p_decision='approved' then
    update public.profiles set status='active',updated_at=now()
      where id=v_user_id and role='student' and profile_completed=false;
    if not found then raise exception 'Student profile is missing or already completed'; end if;
  else
    update public.profiles set status='inactive',updated_at=now()
      where id=v_user_id and role='student';
  end if;
end;
$$;

revoke all on function public.admin_review_student_registration_request(uuid,text) from public, anon;
grant execute on function public.admin_review_student_registration_request(uuid,text) to authenticated;

-- Replace the first-profile function so the student can enter their register number after approval.
drop function if exists public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text);
create function public.complete_student_profile(
  p_full_name text,
  p_phone text,
  p_department text,
  p_course text,
  p_year text,
  p_dob date,
  p_blood_group text,
  p_address text,
  p_photo_url text default null,
  p_gender text default null,
  p_college_name text default null,
  p_student_id text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Not authenticated'; end if;
  if nullif(trim(p_student_id),'') is null then raise exception 'Register number is required'; end if;
  if exists(select 1 from public.profiles x where x.student_id=trim(p_student_id) and x.id<>auth.uid()) then
    raise exception 'This register number is already assigned to another student';
  end if;
  if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='student'
    and p.status='active' and p.student_id is null and p.profile_completed=false) then
    raise exception 'Your account must be approved before completing the student profile';
  end if;
  update public.profiles set student_id=trim(p_student_id), full_name=p_full_name, phone=p_phone,
    department=p_department, course=p_course, year_of_study=p_year, date_of_birth=p_dob,
    blood_group=p_blood_group, address=p_address, photo_url=p_photo_url, gender=p_gender,
    college_name=nullif(trim(p_college_name),''), profile_completed=true, profile_locked=true,
    updated_at=now() where id=auth.uid();
end;
$$;

revoke all on function public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text,text) from public, anon;
grant execute on function public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text,text) to authenticated;

notify pgrst, 'reload schema';
