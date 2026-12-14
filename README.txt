STUDENTID — QR-BASED DIGITAL STUDENT IDENTITY SYSTEM
====================================================

FILES
-----
index.html       Landing page
student.html     Student login, registration, profile and update requests
admin.html       Admin dashboard, student invitations, profile management and QR creation
verify.html      Public QR verification and camera scanner
brand.css        Shared glossy responsive theme
studentid-logo.png  StudentID logo

LOCAL TESTING
-------------
Run a local static server from this folder (do not open the HTML files with file://):
  python -m http.server 3000
Then open http://localhost:3000

SUPABASE
--------
Project: StudentID-System
Project ref: gpbueqbyqpubrcfuaaoi
Project URL: https://gpbueqbyqpubrcfuaaoi.supabase.co
The browser uses the project's publishable key. Never put a secret/service-role key in these files.

AUTH REDIRECTS
--------------
In Supabase Authentication > URL Configuration add:
  http://localhost:3000/**
  https://YOUR-CLOUDFLARE-PAGES-DOMAIN/**
Set Site URL to the local URL for local testing, then change it to the production URL after deployment.

EMAIL NOTIFICATIONS
-------------------
The studentid-email Edge Function is deployed with JWT verification enabled.
To deliver transactional emails, configure RESEND_API_KEY and RESEND_FROM_EMAIL in Supabase > Edge Functions > Secrets.
RESEND_FROM_EMAIL must use a sender domain verified in Resend. Admin notification recipient: asubisidharth@gmail.com.
Supabase Auth confirmation emails are separate; configure the Auth email templates and SMTP provider if you want branded verification emails.

PHOTO STORAGE
-------------
The student-photos bucket is created. Photos are JPG, PNG or WebP up to 5 MB. The bucket is public-read for image display and QR verification; uploads, replacements and deletes are protected by storage policies. The HTML forms use file upload controls, not user-entered photo URLs.

IMPORTANT
---------
Test with dummy accounts before using real student records. Email delivery is not active until Resend secrets and a verified sender domain are configured. Review the Supabase security warnings and test student/admin RLS permissions. Do not expose service-role keys.

STUDENT PORTAL FEATURES
-----------------------
Student dashboard now includes: digital ID card and QR verification link, PDF ID download, announcements, attendance summary, certificates/documents, profile update requests, support tickets, and password changes. Attendance and documents are populated by an administrator in Admin Portal > Campus tools. Announcements can be published to all students or a department.

NEW DATABASE TABLES (migration: studentid_student_portal_features)
--------------------------------------------------------------------
announcements        Admin-published student notices
attendance_records   Attendance records per student/date/subject
student_documents    Certificate and document links issued to a student
support_tickets      Student help requests and admin replies
All four tables have Row Level Security. Students can read only their own attendance/documents/tickets, create their own support tickets, and read published announcements for their audience. Admin access uses the existing is_admin() authorization function.

DOCUMENT LINKS
---------------
The admin document form stores a URL to the issued file. Use a secure, institution-approved file location. Do not paste private or publicly accessible links for sensitive documents without reviewing access permissions.

PDF ID CARD
-----------
The browser-generated PDF includes student identity fields and the verification QR. Keep the online verification page available for current status checks.

EXTERNAL LIBRARIES
------------------
The pages load Supabase JS, QRCode.js and jsPDF from public CDNs; an internet connection is required for those features.

December 2026 update:
- Student ID status now displays ID Active / ID Deactivated. Deactivated students can open a notice and go to the student request page.
- College name is captured on admin invitations and first-time student profile completion, and is displayed on the dashboard, digital ID, QR card, Admin student records and public verification page.
- Supabase database changes for college_name and the related RPC/trigger functions have already been applied to the connected project. The SQL file database-update-college-and-id-status.sql is included for reference/rebuilding another environment.
- Existing profiles with no college_name remain blank until an administrator edits the record or the student submits a college-name correction request for approval.


ADMIN PORTAL — DECEMBER 2026 REDESIGN
-------------------------------------
The Admin Portal now includes a premium responsive administration workspace:
- Overview metrics for total accounts, completed profiles, active/deactivated IDs, pending invitations, profile requests, ID status requests and open support tickets.
- Student records and invitations with search, college/status filters, edit/cancel actions, photo management, QR card preview and CSV export.
- Profile correction queue with protected approve/reject workflow and admin notes.
- Digital ID activation/status request queue. Approving a request calls the protected admin_set_student_status function; rejecting a request does not change ID status.
- Announcement creation, editing, publish/unpublish and delete controls.
- Attendance entry plus recent attendance records.
- Certificate/document issuing plus recently issued document list.
- Student support inbox with administrator replies and ticket status management.
- Administrator profile drawer, photo update, admin settings shortcuts and welcome/sign-out animations.
- Branded student QR identity card with college, course, department, year, date of birth, contact number, ID status, token and downloadable PNG.

The redesign reuses the existing Supabase tables, RLS policies and protected RPC functions. No new database schema migration was required for this Admin UI update. The Admin role is still verified from the profiles table; the visual interface does not grant permissions. Invitation creation stores an invitation record but does not send an email automatically. Email notifications still require the Resend secrets and verified sender domain described above.

ADMIN TESTING CHECKLIST
-----------------------
1. Sign in using an existing Admin account; confirm a student account is denied.
2. Invite a test student with college name and verify it appears as a pending invitation.
3. Edit a student record, update a photo and verify the dashboard reflects the details.
4. Search/filter student records and export the CSV.
5. Deactivate a test ID, then reactivate it.
6. Submit a profile correction from a student account; approve and reject separate test requests.
7. Submit an ID activation request from a deactivated student account; approve it and verify the ID becomes active. Reject a separate test request and verify its status stays unchanged.
8. Publish/unpublish an announcement and confirm student audience visibility.
9. Record attendance and issue a test document; verify both appear in the student portal.
10. Submit a general support ticket, reply from Admin and verify the reply/status in the student portal.
11. Test the Admin QR card PNG and confirm it opens the public verification page.
12. Test sign-out and responsive navigation on mobile.


ADMIN PORTAL VISUAL CLEANUP
---------------------------
- Removed the extra outer page-header logo while the authenticated Admin dashboard is visible; the sidebar now owns the single dashboard logo.
- Hid browser and sidebar scrollbar tracks while retaining scroll functionality.
- Kept the sidebar navigation scrollable on smaller-height desktop screens and horizontally scrollable on mobile.


ADVANCED ADMIN CONTROL CENTER UPDATE
- Added live dashboard analytics: six-month registration trend, college distribution,
  recent registrations and pending-work shortcuts.
- Added College Directory page (derived from college_name in student profiles).
- Added Reports & Exports page with CSV downloads for students, invitations,
  profile requests and college summary.
- Added Activity Timeline page based on available student registration and profile
  request timestamps. This is an operational timeline, not a tamper-resistant audit log.
- All added sections use the existing multi-page hash navigation and existing Supabase
  client. No new database tables are required for these additions.
- Student data exports contain personal information; store and share them securely.


PERMANENT STUDENT DELETION
--------------------------
The Admin portal calls the deployed Supabase Edge Function:
  studentid-delete-student

The function requires an authenticated administrator and removes the
student's stored photo files, issued files stored in Supabase Storage,
public QR card, invitation records, email event records, profile and
Supabase Auth account. Related attendance, student documents, support
tickets and profile update requests are removed through profile foreign-key
cascades.

The admin UI shows a compact confirmation under the Delete Record button.
After the server confirms deletion, it shows an animated green success
notification and refreshes the records list. If deletion fails, an error
notification is shown.

IMPORTANT: Permanent deletion cannot be undone. The student will no longer
be able to sign in. Back up records first if retention is required by your
organization's policies.
