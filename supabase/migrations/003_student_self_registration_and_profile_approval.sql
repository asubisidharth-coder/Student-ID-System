-- StudentID: self-registration + two-stage profile approval.
-- Existing student data and portal tables are preserved.

CREATE UNIQUE INDEX IF NOT EXISTS profiles_student_id_unique
ON public.profiles (upper(student_id))
WHERE role = 'student' AND student_id IS NOT NULL AND btrim(student_id) <> '';

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_register_number text := nullif(upper(btrim(COALESCE(NEW.raw_user_meta_data ->> 'student_id', ''))), '');
  v_college_name text := nullif(btrim(COALESCE(NEW.raw_user_meta_data ->> 'college_name', '')), '');
BEGIN
  IF v_register_number IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.role = 'student'
      AND upper(p.student_id) = v_register_number
      AND p.id <> NEW.id
  ) THEN
    RAISE EXCEPTION 'This register number is already registered. Please contact your administrator.';
  END IF;

  INSERT INTO public.profiles
    (id, email, role, student_id, college_name, status, id_status, profile_completed, profile_locked)
  VALUES
    (NEW.id, COALESCE(NEW.email, ''), 'student', v_register_number, v_college_name,
     'inactive', 'deactivated', false, false)
  ON CONFLICT (id) DO NOTHING;

  IF v_register_number IS NOT NULL THEN
    INSERT INTO public.student_registration_requests
      (user_id, email, status, register_number, college_name)
    VALUES
      (NEW.id, COALESCE(NEW.email, ''), 'pending', v_register_number, COALESCE(v_college_name, ''));
  END IF;

  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_review_profile_update_request(
  p_request_id uuid,
  p_decision text,
  p_notes text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_req public.update_requests%ROWTYPE;
  v_changes jsonb;
  v_is_initial_profile boolean;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;

  SELECT * INTO v_req
  FROM public.update_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND OR v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Pending profile request not found';
  END IF;

  v_changes := COALESCE(v_req.requested_changes, '{}'::jsonb);
  v_is_initial_profile := COALESCE((v_changes ->> '__initial_profile')::boolean, false);

  IF p_decision = 'approved' THEN
    UPDATE public.profiles
    SET
      full_name = COALESCE(v_changes ->> 'full_name', full_name),
      course = COALESCE(v_changes ->> 'course', course),
      department = COALESCE(v_changes ->> 'department', department),
      year_of_study = COALESCE(v_changes ->> 'academic_year', year_of_study),
      phone = COALESCE(v_changes ->> 'contact_number', phone),
      date_of_birth = COALESCE((v_changes ->> 'date_of_birth')::date, date_of_birth),
      photo_url = COALESCE(v_changes ->> 'photo_url', photo_url),
      photo_path = COALESCE(v_changes ->> 'photo_path', photo_path),
      profile_completed = CASE WHEN v_is_initial_profile THEN true ELSE profile_completed END,
      updated_at = now()
    WHERE id = v_req.student_id
      AND role = 'student';

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Student profile not found';
    END IF;
  END IF;

  UPDATE public.update_requests
  SET
    status = p_decision,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    admin_note = COALESCE(p_notes, '')
  WHERE id = p_request_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.admin_review_profile_update_request(uuid, text, text) TO authenticated;
NOTIFY pgrst, 'reload schema';
