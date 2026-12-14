StudentID V8 - Three document issuing options

1) External URL
   - Admin pastes an HTTPS URL that the student is allowed to access.
   - The student sees an Open document link in Student Portal.

2) Generate PDF automatically
   - Admin enters the document title, issue date and optional certificate text.
   - Student profile fields (name, register number, college, course, department and year) are inserted into a generated PDF.
   - PDF is uploaded to the private student-documents bucket.

3) Upload existing PDF
   - Admin uploads an existing PDF (maximum 10 MB).
   - It is stored in the private student-documents bucket.

Student download
   - Documents appear under Student Portal > Certificates & documents.
   - Private PDFs are delivered using short-lived signed URLs after the student signs in.
   - External URLs remain external and depend on their own permissions and availability.

Supabase setup
   - The migration student-documents-storage.sql was applied to the configured StudentID Supabase project.
   - It adds delivery_mode, storage_path and file_name to student_documents.
   - It creates/locks the private student-documents bucket (PDF only, 10 MB) and adds Storage RLS policies:
       * admins can upload/update/delete;
       * admins and the student whose auth UID is the first folder segment can read.
   - Do not make this bucket public.

Generated PDF note
   - This is a basic StudentID-generated document template, not a digitally signed institutional certificate. The administrator must verify the content and obtain any required institutional authorization before issuing it as an official document.
