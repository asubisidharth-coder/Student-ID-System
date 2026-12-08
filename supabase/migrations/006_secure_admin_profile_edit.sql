-- Secure administrator operations for existing StudentID schema.
CREATE OR REPLACE FUNCTION public.admin_update_student_profile(
  p_student_id uuid,
  p_full_name text,
  p_register_number text,
  p_college_name text,
  p_course text,
  p_department text,
  p_academic_year text,
  p_date_of_birth date,
  p_contact_number text,
  p_photo_url text DEFAULT NULL,
  p_photo_path text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  UPDATE public.profiles
  SET full_name=NULLIF(btrim(p_full_name),''),
      student_id=NULLIF(upper(btrim(p_register_number)),''),
      college_name=NULLIF(btrim(p_college_name),''),
      course=NULLIF(btrim(p_course),''),
      department=NULLIF(btrim(p_department),''),
      year_of_study=NULLIF(btrim(p_academic_year),''),
      date_of_birth=p_date_of_birth,
      phone=NULLIF(btrim(p_contact_number),''),
      photo_url=COALESCE(p_photo_url,photo_url),
      photo_path=COALESCE(p_photo_path,photo_path),
      updated_at=now()
  WHERE id=p_student_id AND role='student';
  IF NOT FOUND THEN RAISE EXCEPTION 'Student profile not found'; END IF;
END;
$function$;
GRANT EXECUTE ON FUNCTION public.admin_update_student_profile(uuid,text,text,text,text,text,text,date,text,text,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
