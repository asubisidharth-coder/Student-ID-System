-- StudentID: fix approved students' first-time profile completion.
-- Applied to Supabase project gpbueqbyqpubrcfuaaoi on 2026-12-14.
-- The authenticated RPC sets a transaction-local marker; the trigger permits
-- only the one-time transition for an approved, incomplete student.
-- Direct student edits to protected account fields remain blocked.

BEGIN;

CREATE OR REPLACE FUNCTION public.guard_student_profile_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_completion_uid text;
BEGIN
  IF auth.uid() = OLD.id AND NOT public.is_admin() AND
     (
       NEW.role IS DISTINCT FROM OLD.role OR
       NEW.student_id IS DISTINCT FROM OLD.student_id OR
       NEW.status IS DISTINCT FROM OLD.status OR
       NEW.id_status IS DISTINCT FROM OLD.id_status OR
       NEW.profile_locked IS DISTINCT FROM OLD.profile_locked OR
       NEW.qr_token IS DISTINCT FROM OLD.qr_token OR
       NEW.email IS DISTINCT FROM OLD.email
     )
  THEN
    v_completion_uid := pg_catalog.current_setting('studentid.profile_completion_uid', true);

    -- The only student-side exception is the one-time completion of an
    -- approved, not-yet-completed student profile through the RPC below.
    IF v_completion_uid IS DISTINCT FROM auth.uid()::text
       OR OLD.role IS DISTINCT FROM 'student'
       OR OLD.status IS DISTINCT FROM 'active'
       OR OLD.student_id IS NOT NULL
       OR OLD.profile_completed IS DISTINCT FROM false
       OR NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.id_status IS DISTINCT FROM OLD.id_status
       OR NEW.qr_token IS DISTINCT FROM OLD.qr_token
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.student_id IS NULL
       OR NEW.profile_locked IS DISTINCT FROM true
       OR NEW.profile_completed IS DISTINCT FROM true
    THEN
      RAISE EXCEPTION 'Protected student account fields cannot be changed by the student';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_student_profile(
  p_full_name text,
  p_phone text,
  p_department text,
  p_course text,
  p_year text,
  p_dob date,
  p_blood_group text,
  p_address text,
  p_photo_url text DEFAULT NULL,
  p_gender text DEFAULT NULL,
  p_college_name text DEFAULT NULL,
  p_student_id text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF nullif(trim(p_student_id), '') IS NULL THEN
    RAISE EXCEPTION 'Register number is required';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.profiles x
    WHERE x.student_id = trim(p_student_id)
      AND x.id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'This register number is already assigned to another student';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'student'
      AND p.status = 'active'
      AND p.student_id IS NULL
      AND p.profile_completed = false
  ) THEN
    RAISE EXCEPTION 'Your account must be approved before completing the student profile';
  END IF;

  -- This transaction-local marker authorizes the trigger exception only
  -- inside this authenticated RPC transaction.
  PERFORM pg_catalog.set_config(
    'studentid.profile_completion_uid',
    auth.uid()::text,
    true
  );

  UPDATE public.profiles
  SET student_id = trim(p_student_id),
      full_name = p_full_name,
      phone = p_phone,
      department = p_department,
      course = p_course,
      year_of_study = p_year,
      date_of_birth = p_dob,
      blood_group = p_blood_group,
      address = p_address,
      photo_url = p_photo_url,
      gender = p_gender,
      college_name = nullif(trim(p_college_name), ''),
      profile_completed = true,
      profile_locked = true,
      updated_at = now()
  WHERE id = auth.uid()
    AND role = 'student'
    AND status = 'active'
    AND student_id IS NULL
    AND profile_completed = false;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Your profile is no longer eligible for first-time completion';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text,text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
