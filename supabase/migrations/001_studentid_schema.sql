-- ============================================================================
-- StudentID — QR-Based Digital Student Identity & Campus Management System
-- Complete Supabase PostgreSQL Schema, RLS Policies, Storage & Protected RPCs
-- Project Ref: gpbueqbyqpubrcfuaaoi
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. CORE TABLES
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL DEFAULT 'Administrator',
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    register_number TEXT NOT NULL,
    college_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'claimed', 'revoked')),
    invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    claimed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    claimed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_student_invitations_email_reg UNIQUE (email, register_number)
);

CREATE INDEX IF NOT EXISTS idx_student_invitations_email ON public.student_invitations (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_student_invitations_status ON public.student_invitations (status);

CREATE TABLE IF NOT EXISTS public.student_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    register_number TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    college_name TEXT NOT NULL DEFAULT '',
    course TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT '',
    academic_year TEXT NOT NULL DEFAULT '',
    date_of_birth DATE,
    contact_number TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    photo_path TEXT DEFAULT '',
    account_status TEXT NOT NULL DEFAULT 'pending' CHECK (account_status IN ('pending', 'approved', 'rejected')),
    id_status TEXT NOT NULL DEFAULT 'deactivated' CHECK (id_status IN ('active', 'deactivated')),
    profile_completed BOOLEAN NOT NULL DEFAULT FALSE,
    verification_token TEXT UNIQUE NOT NULL DEFAULT ('SID-' || UPPER(ENCODE(gen_random_bytes(8), 'hex'))),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_profiles_college ON public.student_profiles (college_name);
CREATE INDEX IF NOT EXISTS idx_student_profiles_status ON public.student_profiles (account_status, id_status);
CREATE INDEX IF NOT EXISTS idx_student_profiles_token ON public.student_profiles (verification_token);

-- Dedicated public verification table (contains ONLY authorized public fields)
CREATE TABLE IF NOT EXISTS public.public_student_cards (
    student_id UUID PRIMARY KEY REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    verification_token TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL DEFAULT '',
    register_number TEXT NOT NULL DEFAULT '',
    college_name TEXT NOT NULL DEFAULT '',
    course TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT '',
    academic_year TEXT NOT NULL DEFAULT '',
    id_status TEXT NOT NULL CHECK (id_status IN ('active', 'deactivated')),
    photo_url TEXT DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_student_cards_token ON public.public_student_cards (verification_token);

CREATE TABLE IF NOT EXISTS public.registration_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    invitation_id UUID REFERENCES public.student_invitations(id) ON DELETE SET NULL,
    email TEXT NOT NULL,
    register_number TEXT NOT NULL,
    college_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_notes TEXT DEFAULT '',
    reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_registration_requests_status ON public.registration_requests (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.profile_update_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    requested_changes JSONB NOT NULL DEFAULT '{}'::JSONB,
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_notes TEXT DEFAULT '',
    reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profile_update_requests_student ON public.profile_update_requests (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.id_status_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    requested_status TEXT NOT NULL CHECK (requested_status IN ('active', 'deactivated')),
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_notes TEXT DEFAULT '',
    reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_id_status_requests_status ON public.id_status_requests (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.announcements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    audience_type TEXT NOT NULL DEFAULT 'all' CHECK (audience_type IN ('all', 'department', 'student')),
    target_department TEXT DEFAULT '',
    target_student_id UUID REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    published_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_pub ON public.announcements (is_published, created_at DESC);

CREATE TABLE IF NOT EXISTS public.attendance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    subject TEXT NOT NULL DEFAULT 'General',
    status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'late')),
    remarks TEXT DEFAULT '',
    marked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_attendance_student_date_subject UNIQUE (student_id, attendance_date, subject)
);

CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance_records (student_id, attendance_date DESC);

CREATE TABLE IF NOT EXISTS public.student_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    delivery_type TEXT NOT NULL CHECK (delivery_type IN ('external_url', 'generated_pdf', 'uploaded_pdf')),
    external_url TEXT DEFAULT '',
    storage_path TEXT DEFAULT '',
    file_size_bytes BIGINT DEFAULT 0,
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    issued_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_documents_student ON public.student_documents (student_id, issue_date DESC);

CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES public.student_profiles(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    admin_reply TEXT DEFAULT '',
    replied_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    replied_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_student ON public.support_tickets (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. HELPER FUNCTIONS & TRIGGERS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_users_updated ON public.admin_users;
CREATE TRIGGER trg_admin_users_updated
BEFORE UPDATE ON public.admin_users
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_student_profiles_updated ON public.student_profiles;
CREATE TRIGGER trg_student_profiles_updated
BEFORE UPDATE ON public.student_profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_announcements_updated ON public.announcements;
CREATE TRIGGER trg_announcements_updated
BEFORE UPDATE ON public.announcements
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_support_tickets_updated ON public.support_tickets;
CREATE TRIGGER trg_support_tickets_updated
BEFORE UPDATE ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Prevent students from escalating privileged columns directly
CREATE OR REPLACE FUNCTION public.protect_student_profile_admin_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF current_setting('app.bypass_student_guard', true) = 'true' OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.id_status IS DISTINCT FROM OLD.id_status
       OR NEW.verification_token IS DISTINCT FROM OLD.verification_token
       OR NEW.register_number IS DISTINCT FROM OLD.register_number
       OR NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Unauthorized modification of protected student account fields.';
    END IF;

    IF OLD.account_status <> 'approved' THEN
        RAISE EXCEPTION 'Account must be approved by an administrator before editing profile.';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_student_profile ON public.student_profiles;
CREATE TRIGGER trg_protect_student_profile
BEFORE UPDATE ON public.student_profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_student_profile_admin_fields();

-- Auto-sync approved student cards to public_student_cards
CREATE OR REPLACE FUNCTION public.sync_public_student_card()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        DELETE FROM public.public_student_cards WHERE student_id = OLD.id;
        RETURN OLD;
    END IF;

    IF NEW.account_status = 'approved' THEN
        INSERT INTO public.public_student_cards (
            student_id, verification_token, full_name, register_number,
            college_name, course, department, academic_year, id_status, photo_url, updated_at
        )
        VALUES (
            NEW.id, NEW.verification_token, NEW.full_name, NEW.register_number,
            NEW.college_name, NEW.course, NEW.department, NEW.academic_year, NEW.id_status, NEW.photo_url, NOW()
        )
        ON CONFLICT (student_id) DO UPDATE SET
            verification_token = EXCLUDED.verification_token,
            full_name = EXCLUDED.full_name,
            register_number = EXCLUDED.register_number,
            college_name = EXCLUDED.college_name,
            course = EXCLUDED.course,
            department = EXCLUDED.department,
            academic_year = EXCLUDED.academic_year,
            id_status = EXCLUDED.id_status,
            photo_url = EXCLUDED.photo_url,
            updated_at = NOW();
    ELSE
        DELETE FROM public.public_student_cards WHERE student_id = NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_public_student_card ON public.student_profiles;
CREATE TRIGGER trg_sync_public_student_card
AFTER INSERT OR UPDATE OR DELETE ON public.student_profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_public_student_card();

-- ----------------------------------------------------------------------------
-- 3. PROTECTED RPC FUNCTIONS
-- ----------------------------------------------------------------------------

-- Pre-signup check so students can verify they have a valid pending invitation
CREATE OR REPLACE FUNCTION public.check_student_invitation(
    p_email TEXT,
    p_register_number TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_invite RECORD;
BEGIN
    SELECT id, email, register_number, college_name, status
    INTO v_invite
    FROM public.student_invitations
    WHERE LOWER(TRIM(email)) = LOWER(TRIM(p_email))
      AND UPPER(TRIM(register_number)) = UPPER(TRIM(p_register_number))
      AND status = 'pending'
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'valid', FALSE,
            'message', 'No active invitation found matching this email and register number. Please contact your administrator.'
        );
    END IF;

    RETURN jsonb_build_object(
        'valid', TRUE,
        'invitation_id', v_invite.id,
        'college_name', v_invite.college_name
    );
END;
$$;

-- Claim invitation right after Supabase Auth signUp (keeps account pending until admin approves)
CREATE OR REPLACE FUNCTION public.claim_student_invitation(
    p_email TEXT,
    p_register_number TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_invite RECORD;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Authentication required to claim invitation.';
    END IF;

    SELECT *
    INTO v_invite
    FROM public.student_invitations
    WHERE LOWER(TRIM(email)) = LOWER(TRIM(p_email))
      AND UPPER(TRIM(register_number)) = UPPER(TRIM(p_register_number))
      AND status = 'pending'
    FOR UPDATE
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No matching pending invitation found for this email and register number.';
    END IF;

    PERFORM set_config('app.bypass_student_guard', 'true', true);

    UPDATE public.student_invitations
    SET status = 'claimed',
        claimed_by = v_uid,
        claimed_at = NOW()
    WHERE id = v_invite.id;

    INSERT INTO public.student_profiles (
        id, email, register_number, college_name,
        account_status, id_status, profile_completed
    )
    VALUES (
        v_uid,
        LOWER(TRIM(v_invite.email)),
        UPPER(TRIM(v_invite.register_number)),
        v_invite.college_name,
        'pending',
        'deactivated',
        FALSE
    )
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.registration_requests (
        student_id, invitation_id, email, register_number, college_name, status
    )
    VALUES (
        v_uid,
        v_invite.id,
        LOWER(TRIM(v_invite.email)),
        UPPER(TRIM(v_invite.register_number)),
        v_invite.college_name,
        'pending'
    );

    RETURN jsonb_build_object(
        'success', TRUE,
        'status', 'pending',
        'college_name', v_invite.college_name,
        'register_number', v_invite.register_number
    );
END;
$$;

-- Admin review of student registration requests (single or called in bulk)
CREATE OR REPLACE FUNCTION public.admin_review_student_registration_request(
    p_request_id UUID,
    p_decision TEXT,
    p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_req RECORD;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Forbidden: Administrator access required.';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid decision. Must be approved or rejected.';
    END IF;

    SELECT * INTO v_req
    FROM public.registration_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Registration request not found.';
    END IF;

    PERFORM set_config('app.bypass_student_guard', 'true', true);

    UPDATE public.registration_requests
    SET status = p_decision,
        admin_notes = COALESCE(p_notes, ''),
        reviewed_by = auth.uid(),
        reviewed_at = NOW()
    WHERE id = p_request_id;

    IF p_decision = 'approved' THEN
        UPDATE public.student_profiles
        SET account_status = 'approved',
            id_status = 'active'
        WHERE id = v_req.student_id;
    ELSE
        UPDATE public.student_profiles
        SET account_status = 'rejected',
            id_status = 'deactivated'
        WHERE id = v_req.student_id;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'request_id', p_request_id,
        'student_id', v_req.student_id,
        'decision', p_decision
    );
END;
$$;

-- Admin digital ID status management (preserves current status if a student request is rejected)
CREATE OR REPLACE FUNCTION public.admin_set_student_status(
    p_student_id UUID,
    p_new_status TEXT DEFAULT NULL,
    p_request_id UUID DEFAULT NULL,
    p_request_decision TEXT DEFAULT NULL,
    p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_current_status TEXT;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Forbidden: Administrator access required.';
    END IF;

    SELECT id_status INTO v_current_status
    FROM public.student_profiles
    WHERE id = p_student_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Student profile not found.';
    END IF;

    PERFORM set_config('app.bypass_student_guard', 'true', true);

    -- If rejecting a student's ID status request, DO NOT alter current student_profiles.id_status
    IF p_request_id IS NOT NULL AND p_request_decision = 'rejected' THEN
        UPDATE public.id_status_requests
        SET status = 'rejected',
            admin_notes = COALESCE(p_notes, ''),
            reviewed_by = auth.uid(),
            reviewed_at = NOW()
        WHERE id = p_request_id;

        RETURN jsonb_build_object(
            'success', TRUE,
            'student_id', p_student_id,
            'id_status', v_current_status,
            'request_status', 'rejected'
        );
    END IF;

    IF p_new_status NOT IN ('active', 'deactivated') THEN
        RAISE EXCEPTION 'Invalid ID status. Must be active or deactivated.';
    END IF;

    UPDATE public.student_profiles
    SET id_status = p_new_status
    WHERE id = p_student_id;

    IF p_request_id IS NOT NULL THEN
        UPDATE public.id_status_requests
        SET status = 'approved',
            admin_notes = COALESCE(p_notes, ''),
            reviewed_by = auth.uid(),
            reviewed_at = NOW()
        WHERE id = p_request_id;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'student_id', p_student_id,
        'id_status', p_new_status
    );
END;
$$;

-- Admin review of profile correction requests (applies allow-listed fields on approval)
CREATE OR REPLACE FUNCTION public.admin_review_profile_update_request(
    p_request_id UUID,
    p_decision TEXT,
    p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_req RECORD;
    v_changes JSONB;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Forbidden: Administrator access required.';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Invalid decision.';
    END IF;

    SELECT * INTO v_req
    FROM public.profile_update_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Profile update request not found.';
    END IF;

    PERFORM set_config('app.bypass_student_guard', 'true', true);

    UPDATE public.profile_update_requests
    SET status = p_decision,
        admin_notes = COALESCE(p_notes, ''),
        reviewed_by = auth.uid(),
        reviewed_at = NOW()
    WHERE id = p_request_id;

    IF p_decision = 'approved' THEN
        v_changes := COALESCE(v_req.requested_changes, '{}'::JSONB);
        UPDATE public.student_profiles
        SET full_name = COALESCE(NULLIF(TRIM(v_changes->>'full_name'), ''), full_name),
            college_name = COALESCE(NULLIF(TRIM(v_changes->>'college_name'), ''), college_name),
            course = COALESCE(NULLIF(TRIM(v_changes->>'course'), ''), course),
            department = COALESCE(NULLIF(TRIM(v_changes->>'department'), ''), department),
            academic_year = COALESCE(NULLIF(TRIM(v_changes->>'academic_year'), ''), academic_year),
            contact_number = COALESCE(NULLIF(TRIM(v_changes->>'contact_number'), ''), contact_number),
            date_of_birth = CASE
                WHEN NULLIF(TRIM(v_changes->>'date_of_birth'), '') IS NOT NULL
                THEN (v_changes->>'date_of_birth')::DATE
                ELSE date_of_birth
            END
        WHERE id = v_req.student_id;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'request_id', p_request_id,
        'decision', p_decision
    );
END;
$$;

-- Protected permanent student deletion (returns storage paths to remove + deletes DB & auth records)
CREATE OR REPLACE FUNCTION public.admin_delete_student_account(
    p_student_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_photo_path TEXT;
    v_doc_paths TEXT[];
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Forbidden: Administrator access required.';
    END IF;

    IF p_student_id = auth.uid() THEN
        RAISE EXCEPTION 'Cannot delete your own administrator account.';
    END IF;

    SELECT photo_path INTO v_photo_path
    FROM public.student_profiles
    WHERE id = p_student_id;

    SELECT COALESCE(ARRAY_AGG(storage_path), ARRAY[]::TEXT[])
    INTO v_doc_paths
    FROM public.student_documents
    WHERE student_id = p_student_id AND COALESCE(storage_path, '') <> '';

    -- Delete profile (cascades to cards, requests, attendance, documents, tickets)
    DELETE FROM public.student_profiles WHERE id = p_student_id;
    -- Clean up invitation link
    DELETE FROM public.student_invitations WHERE claimed_by = p_student_id;
    -- Delete auth user
    DELETE FROM auth.users WHERE id = p_student_id;

    RETURN jsonb_build_object(
        'success', TRUE,
        'photo_path', COALESCE(v_photo_path, ''),
        'document_paths', v_doc_paths
    );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_student_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registration_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_update_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.id_status_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

-- admin_users
DROP POLICY IF EXISTS "Admins read admin_users" ON public.admin_users;
CREATE POLICY "Admins read admin_users" ON public.admin_users
FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "Admins update own profile" ON public.admin_users;
CREATE POLICY "Admins update own profile" ON public.admin_users
FOR UPDATE USING (user_id = auth.uid() AND public.is_admin())
WITH CHECK (user_id = auth.uid() AND public.is_admin());

-- student_invitations
DROP POLICY IF EXISTS "Admins manage invitations" ON public.student_invitations;
CREATE POLICY "Admins manage invitations" ON public.student_invitations
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- student_profiles
DROP POLICY IF EXISTS "Students read own profile" ON public.student_profiles;
CREATE POLICY "Students read own profile" ON public.student_profiles
FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Students update own approved profile" ON public.student_profiles;
CREATE POLICY "Students update own approved profile" ON public.student_profiles
FOR UPDATE USING (id = auth.uid() AND account_status = 'approved')
WITH CHECK (id = auth.uid() AND account_status = 'approved');

DROP POLICY IF EXISTS "Admins manage all student profiles" ON public.student_profiles;
CREATE POLICY "Admins manage all student profiles" ON public.student_profiles
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- public_student_cards (public QR lookup — contains zero private fields)
DROP POLICY IF EXISTS "Public verify student cards" ON public.public_student_cards;
CREATE POLICY "Public verify student cards" ON public.public_student_cards
FOR SELECT TO anon, authenticated USING (TRUE);

-- registration_requests
DROP POLICY IF EXISTS "Students read own registration requests" ON public.registration_requests;
CREATE POLICY "Students read own registration requests" ON public.registration_requests
FOR SELECT USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage registration requests" ON public.registration_requests;
CREATE POLICY "Admins manage registration requests" ON public.registration_requests
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- profile_update_requests
DROP POLICY IF EXISTS "Students read own profile requests" ON public.profile_update_requests;
CREATE POLICY "Students read own profile requests" ON public.profile_update_requests
FOR SELECT USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Students create own profile requests" ON public.profile_update_requests;
CREATE POLICY "Students create own profile requests" ON public.profile_update_requests
FOR INSERT WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage profile requests" ON public.profile_update_requests;
CREATE POLICY "Admins manage profile requests" ON public.profile_update_requests
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- id_status_requests
DROP POLICY IF EXISTS "Students read own id status requests" ON public.id_status_requests;
CREATE POLICY "Students read own id status requests" ON public.id_status_requests
FOR SELECT USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Students create own id status requests" ON public.id_status_requests;
CREATE POLICY "Students create own id status requests" ON public.id_status_requests
FOR INSERT WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage id status requests" ON public.id_status_requests;
CREATE POLICY "Admins manage id status requests" ON public.id_status_requests
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- announcements
DROP POLICY IF EXISTS "Students read targeted published announcements" ON public.announcements;
CREATE POLICY "Students read targeted published announcements" ON public.announcements
FOR SELECT USING (
    public.is_admin()
    OR (
        is_published = TRUE
        AND (
            audience_type = 'all'
            OR (audience_type = 'student' AND target_student_id = auth.uid())
            OR (
                audience_type = 'department'
                AND EXISTS (
                    SELECT 1 FROM public.student_profiles sp
                    WHERE sp.id = auth.uid()
                      AND LOWER(TRIM(sp.department)) = LOWER(TRIM(announcements.target_department))
                )
            )
        )
    )
);

DROP POLICY IF EXISTS "Admins manage announcements" ON public.announcements;
CREATE POLICY "Admins manage announcements" ON public.announcements
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- attendance_records
DROP POLICY IF EXISTS "Students read own attendance" ON public.attendance_records;
CREATE POLICY "Students read own attendance" ON public.attendance_records
FOR SELECT USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage attendance" ON public.attendance_records;
CREATE POLICY "Admins manage attendance" ON public.attendance_records
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- student_documents
DROP POLICY IF EXISTS "Students read own documents" ON public.student_documents;
CREATE POLICY "Students read own documents" ON public.student_documents
FOR SELECT USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Admins manage documents" ON public.student_documents;
CREATE POLICY "Admins manage documents" ON public.student_documents
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- support_tickets
DROP POLICY IF EXISTS "Students read own tickets" ON public.support_tickets;
CREATE POLICY "Students read own tickets" ON public.support_tickets
FOR SELECT USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Students create own tickets" ON public.support_tickets;
CREATE POLICY "Students create own tickets" ON public.support_tickets
FOR INSERT WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage tickets" ON public.support_tickets;
CREATE POLICY "Admins manage tickets" ON public.support_tickets
FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. SUPABASE STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------

-- Student photographs bucket: public-read, 5 MB limit, JPG/PNG/WebP
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'student-photos',
    'student-photos',
    TRUE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = TRUE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- Private student documents bucket: PRIVATE, 10 MB limit, PDF only
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'student-documents',
    'student-documents',
    FALSE,
    10485760,
    ARRAY['application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
    public = FALSE,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

-- Storage policies: student-photos
DROP POLICY IF EXISTS "Public read student photos" ON storage.objects;
CREATE POLICY "Public read student photos" ON storage.objects
FOR SELECT USING (bucket_id = 'student-photos');

DROP POLICY IF EXISTS "Students upload own photo or admin uploads" ON storage.objects;
CREATE POLICY "Students upload own photo or admin uploads" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
    bucket_id = 'student-photos'
    AND (
        public.is_admin()
        OR (storage.foldername(name))[1] = auth.uid()::TEXT
    )
);

DROP POLICY IF EXISTS "Students update own photo or admin updates" ON storage.objects;
CREATE POLICY "Students update own photo or admin updates" ON storage.objects
FOR UPDATE TO authenticated
USING (
    bucket_id = 'student-photos'
    AND (
        public.is_admin()
        OR (storage.foldername(name))[1] = auth.uid()::TEXT
    )
);

DROP POLICY IF EXISTS "Students delete own photo or admin deletes" ON storage.objects;
CREATE POLICY "Students delete own photo or admin deletes" ON storage.objects
FOR DELETE TO authenticated
USING (
    bucket_id = 'student-photos'
    AND (
        public.is_admin()
        OR (storage.foldername(name))[1] = auth.uid()::TEXT
    )
);

-- Storage policies: student-documents (PRIVATE — signed URLs only)
DROP POLICY IF EXISTS "Authorized read own student documents" ON storage.objects;
CREATE POLICY "Authorized read own student documents" ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'student-documents'
    AND (
        public.is_admin()
        OR (storage.foldername(name))[1] = auth.uid()::TEXT
    )
);

DROP POLICY IF EXISTS "Admins manage student documents storage" ON storage.objects;
CREATE POLICY "Admins manage student documents storage" ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'student-documents' AND public.is_admin());

DROP POLICY IF EXISTS "Admins update student documents storage" ON storage.objects;
CREATE POLICY "Admins update student documents storage" ON storage.objects
FOR UPDATE TO authenticated
USING (bucket_id = 'student-documents' AND public.is_admin());

DROP POLICY IF EXISTS "Admins delete student documents storage" ON storage.objects;
CREATE POLICY "Admins delete student documents storage" ON storage.objects
FOR DELETE TO authenticated
USING (bucket_id = 'student-documents' AND public.is_admin());

-- Grant RPC execution permissions
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_student_invitation(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_student_invitation(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_student_registration_request(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_student_status(UUID, TEXT, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_profile_update_request(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_student_account(UUID) TO authenticated;
