StudentID V20 — Registration Approvals Workspace

Based on the supplied StudentID V19 package.

Changes:
- Added live registration request summary counts (pending, approved, rejected, total).
- Added Pending / Approved / Rejected / All filters and email search.
- Added registration request detail dialog using fields already present in student_registration_requests.
- Added bulk selection and sequential approve/reject actions using the existing admin_review_student_registration_request RPC.
- Added a recent registration decision history section using existing reviewed_at/reviewed_by fields.
- Improved optional unused-invitation list with search and clearer metadata.
- Added direct link to the existing Student directory.
- Kept existing Supabase tables, RLS, and RPCs; no SQL migration required.

Important data limitation:
The current student_registration_requests table stores user_id, email, status, created_at, reviewed_at, and reviewed_by. It does not store an application reason, phone, college, or other academic details at registration-request stage. The details dialog states this rather than inventing information. Students enter academic details after approval in the existing profile completion flow.

Testing performed:
- Inline JavaScript syntax check (Node.js).
- ZIP integrity check.
- Static review of event handlers and DOM IDs.

Not yet verified:
- Live Supabase approve/reject calls, bulk operations, and browser rendering must be tested in the user's project.
