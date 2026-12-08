-- No schema changes are needed: align client calls to the existing
-- admin_set_student_status(p_student_id text, p_status text) function
-- and support_tickets columns (status, admin_reply, updated_at).
-- Refresh PostgREST metadata after deployment.
NOTIFY pgrst, 'reload schema';
