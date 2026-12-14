-- StudentID private document delivery setup
-- This migration has already been applied to the configured Supabase project.

ALTER TABLE public.student_documents
  ADD COLUMN IF NOT EXISTS delivery_mode text NOT NULL DEFAULT 'external_url',
  ADD COLUMN IF NOT EXISTS storage_path text,
  ADD COLUMN IF NOT EXISTS file_name text;

ALTER TABLE public.student_documents
  DROP CONSTRAINT IF EXISTS student_documents_delivery_mode_check;
ALTER TABLE public.student_documents
  ADD CONSTRAINT student_documents_delivery_mode_check
  CHECK (delivery_mode IN ('external_url', 'uploaded', 'generated'));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('student-documents', 'student-documents', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

DROP POLICY IF EXISTS "Admins upload student documents" ON storage.objects;
CREATE POLICY "Admins upload student documents"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'student-documents' AND public.is_admin());

DROP POLICY IF EXISTS "Admins update student documents" ON storage.objects;
CREATE POLICY "Admins update student documents"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'student-documents' AND public.is_admin())
WITH CHECK (bucket_id = 'student-documents' AND public.is_admin());

DROP POLICY IF EXISTS "Admins delete student documents" ON storage.objects;
CREATE POLICY "Admins delete student documents"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'student-documents' AND public.is_admin());

DROP POLICY IF EXISTS "Students and admins read their documents" ON storage.objects;
CREATE POLICY "Students and admins read their documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'student-documents'
  AND (
    public.is_admin()
    OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
);
