-- StudentID college affiliation and public verification card update.
-- This migration has already been applied to the connected Supabase project.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS college_name text;
ALTER TABLE public.student_invites ADD COLUMN IF NOT EXISTS college_name text;
ALTER TABLE public.public_student_cards ADD COLUMN IF NOT EXISTS college_name text;

CREATE OR REPLACE FUNCTION public.claim_student_invite()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_email text; v_invite public.student_invites%rowtype;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'You must be signed in'; END IF;
 v_email := lower(coalesce(auth.jwt()->>'email',''));
 SELECT * INTO v_invite FROM public.student_invites
  WHERE lower(email)=v_email AND claimed_by IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No available student invitation for this account'; END IF;
 UPDATE public.student_invites SET claimed_by=auth.uid(),claimed_at=now() WHERE id=v_invite.id;
 UPDATE public.profiles SET student_id=v_invite.student_id,full_name=v_invite.full_name,
  phone=v_invite.phone,department=v_invite.department,course=v_invite.course,
  year_of_study=v_invite.year_of_study,date_of_birth=v_invite.date_of_birth,
  photo_url=v_invite.photo_url,gender=v_invite.gender,address=v_invite.address,
  college_name=v_invite.college_name,updated_at=now()
  WHERE id=auth.uid() AND role='student' AND student_id IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Student profile not found or invitation already claimed'; END IF;
 RETURN jsonb_build_object('student_id',v_invite.student_id,'college_name',v_invite.college_name);
END; $function$;

DROP FUNCTION IF EXISTS public.complete_student_profile(text,text,text,text,text,date,text,text,text,text);
CREATE OR REPLACE FUNCTION public.complete_student_profile(
 p_full_name text,p_phone text,p_department text,p_course text,p_year text,
 p_dob date,p_blood_group text,p_address text,p_photo_url text DEFAULT NULL,
 p_gender text DEFAULT NULL,p_college_name text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='student'
   AND p.student_id IS NOT NULL AND p.profile_completed=false) THEN
  RAISE EXCEPTION 'Profile cannot be completed for this account';
 END IF;
 UPDATE public.profiles SET full_name=p_full_name,phone=p_phone,department=p_department,
  course=p_course,year_of_study=p_year,date_of_birth=p_dob,blood_group=p_blood_group,
  address=p_address,photo_url=p_photo_url,gender=p_gender,
  college_name=nullif(trim(p_college_name),''),profile_completed=true,
  profile_locked=true,updated_at=now() WHERE id=auth.uid();
END; $function$;
REVOKE EXECUTE ON FUNCTION public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_student_profile(text,text,text,text,text,date,text,text,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_profile_update(p_changes jsonb,p_reason text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.role='student' AND p.profile_locked=true) THEN
  RAISE EXCEPTION 'Only completed student profiles can request changes'; END IF;
 IF jsonb_typeof(p_changes)<>'object' OR p_changes='{}'::jsonb THEN RAISE EXCEPTION 'Please provide requested changes'; END IF;
 IF coalesce(length(trim(p_reason)),0)<10 THEN RAISE EXCEPTION 'Please provide a valid reason (at least 10 characters)'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_changes) k WHERE k NOT IN
  ('full_name','phone','department','course','year_of_study','date_of_birth','blood_group','address','photo_url','gender','college_name')) THEN
  RAISE EXCEPTION 'Unsupported profile field'; END IF;
 IF EXISTS(SELECT 1 FROM public.update_requests WHERE student_id=auth.uid() AND status='pending') THEN
  RAISE EXCEPTION 'You already have a pending request. Wait for the admin decision.'; END IF;
 INSERT INTO public.update_requests(student_id,requested_changes,reason)
  VALUES(auth.uid(),p_changes,p_reason) RETURNING id INTO v_id;
 RETURN v_id;
END; $function$;

CREATE OR REPLACE FUNCTION public.review_update_request(p_request_id uuid,p_approve boolean,p_admin_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_req public.update_requests%rowtype;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Admin access required'; END IF;
 SELECT * INTO v_req FROM public.update_requests WHERE id=p_request_id AND status='pending' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pending request not found'; END IF;
 IF p_approve THEN
  UPDATE public.profiles SET
   full_name=CASE WHEN v_req.requested_changes ? 'full_name' THEN v_req.requested_changes->>'full_name' ELSE full_name END,
   phone=CASE WHEN v_req.requested_changes ? 'phone' THEN v_req.requested_changes->>'phone' ELSE phone END,
   department=CASE WHEN v_req.requested_changes ? 'department' THEN v_req.requested_changes->>'department' ELSE department END,
   course=CASE WHEN v_req.requested_changes ? 'course' THEN v_req.requested_changes->>'course' ELSE course END,
   year_of_study=CASE WHEN v_req.requested_changes ? 'year_of_study' THEN v_req.requested_changes->>'year_of_study' ELSE year_of_study END,
   date_of_birth=CASE WHEN v_req.requested_changes ? 'date_of_birth' THEN nullif(v_req.requested_changes->>'date_of_birth','')::date ELSE date_of_birth END,
   blood_group=CASE WHEN v_req.requested_changes ? 'blood_group' THEN v_req.requested_changes->>'blood_group' ELSE blood_group END,
   address=CASE WHEN v_req.requested_changes ? 'address' THEN v_req.requested_changes->>'address' ELSE address END,
   photo_url=CASE WHEN v_req.requested_changes ? 'photo_url' THEN v_req.requested_changes->>'photo_url' ELSE photo_url END,
   gender=CASE WHEN v_req.requested_changes ? 'gender' THEN v_req.requested_changes->>'gender' ELSE gender END,
   college_name=CASE WHEN v_req.requested_changes ? 'college_name' THEN nullif(v_req.requested_changes->>'college_name','') ELSE college_name END,
   updated_at=now() WHERE id=v_req.student_id;
 END IF;
 UPDATE public.update_requests SET status=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
  reviewed_by=auth.uid(),reviewed_at=now(),admin_note=p_admin_note WHERE id=p_request_id;
END; $function$;

CREATE OR REPLACE FUNCTION public.sync_public_student_card()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
BEGIN
 IF TG_OP='DELETE' THEN
  DELETE FROM public.public_student_cards WHERE qr_token=old.qr_token;
  RETURN old;
 END IF;
 IF new.role='student' AND new.profile_completed=true AND new.status='active' THEN
  INSERT INTO public.public_student_cards(qr_token,student_id,full_name,department,course,year_of_study,photo_url,college_name,updated_at)
  VALUES(new.qr_token,new.student_id,new.full_name,new.department,new.course,new.year_of_study,new.photo_url,new.college_name,now())
  ON CONFLICT(qr_token) DO UPDATE SET student_id=excluded.student_id,full_name=excluded.full_name,
   department=excluded.department,course=excluded.course,year_of_study=excluded.year_of_study,
   photo_url=excluded.photo_url,college_name=excluded.college_name,updated_at=now();
 ELSE
  DELETE FROM public.public_student_cards WHERE qr_token=new.qr_token;
 END IF;
 IF TG_OP='UPDATE' AND old.qr_token IS DISTINCT FROM new.qr_token THEN
  DELETE FROM public.public_student_cards WHERE qr_token=old.qr_token;
 END IF;
 RETURN new;
END; $function$;
