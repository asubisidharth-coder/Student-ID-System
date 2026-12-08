# StudentID — Deployment & Supabase Setup Guide

Complete QR-Based Digital Student Identity & Campus Management System built with HTML, CSS, Vanilla JavaScript, Supabase (PostgreSQL, Auth, Storage, Edge Functions), and Cloudflare Pages.

## 1. Files Included
- `index.html` — Public landing page
- `student.html` — Student Portal (login, self-registration with administrator approval, digital ID + PDF download, announcements, attendance, private documents, profile update requests, support tickets, password/photo)
- `admin.html` & `admin-inline.js` — Admin Portal (metrics, charts, student CRUD, invitations, bulk registration review, profile request approvals, ID status controls, college directory, bulk attendance, documents/certificates, announcements, support tickets, CSV exports, timeline, admin settings)
- `verify.html` — Public QR Verification Centre (camera scanner with torch & fullscreen, QR image upload, manual token entry, URL token auto-verify, current-tab history)
- `credits.html` — Credits & architecture information
- `brand.css` — Shared colourful dark theme (responsive for desktop, tablet, Android, iPhone)
- `supabase-config.js` — Centralized Supabase URL, publishable/anon key, and shared helpers
- `studentid-logo.png`, `studentid-logo-dark.webp`, `studentid-logo-light.webp`, `studentid-favicon.png` — Brand assets
- `supabase/migrations/003_student_self_registration_and_profile_approval.sql` and `004_approved_college_profile_updates.sql` — Self-registration trigger and approval-gated profile updates

## 2. Supabase Configuration Steps
1. Open your Supabase Dashboard for project **`StudentID-System`** (`https://gpbueqbyqpubrcfuaaoi.supabase.co`).
2. **Database workflow migration:**
   - `003_student_self_registration_and_profile_approval.sql` and `004_approved_college_profile_updates.sql` have already been applied to the connected `StudentID-System` database.
   - Keep this migration in GitHub for version control. Do not run the original `001_studentid_schema.sql` against this existing database because it describes a different schema.
   - Existing student records, tables, and storage buckets are preserved.
3. **Supabase email confirmation:**
   - Student registration requests are created by the database trigger even when email confirmation is enabled.
   - If **Confirm email** is enabled, students must confirm using Supabase Auth's built-in email before they can sign in. The platform uses Supabase Auth's built-in confirmation email.
   - If you disable confirmation, students can sign in immediately, but their account remains blocked by the administrator-approval status.
4. **Administrator account:**
   - Use the administrator account already configured in `public.profiles` with `role = 'admin'`.
   - The existing project exposes the admin identity through its compatibility view. Do not insert a duplicate administrator into a separate table.
5. **Connect Frontend Publishable/Anon Key:**
   - Go to **Project Settings → API** and copy your **anon / publishable** key (NEVER use `service_role`).
   - Open `supabase-config.js` and replace `"YOUR_SUPABASE_ANON_KEY"` with your publishable/anon key.
6. **Registration and approval workflow:**
   - Students self-register with email, register number, college, and password.
   - A database trigger creates the student profile and a pending registration request automatically.
   - Administrators approve or reject the request in the Admin Portal.
   - After approval, the student logs in and submits their initial profile and photograph for a second administrator approval.
   - All later profile corrections also require administrator approval.

## 3. Deploy to GitHub & Cloudflare Pages
1. Commit all root files (`index.html`, `student.html`, `admin.html`, `verify.html`, `credits.html`, `brand.css`, `supabase-config.js`, `admin-inline.js`, logo/favicon assets, and `supabase/`) to `asubisidharth-coder/StudentID`.
2. Connect the repository in **Cloudflare Pages** with:
   - **Build command:** *(none / empty)*
   - **Build output directory:** `/`
3. Attach custom domain `smartyugamacademy.com` and verify HTTPS is active (required for mobile camera QR scanning on `verify.html`).

## 4. Recommended Live Verification Checklist
- [ ] Admin login succeeds on `admin.html`; student account login on `admin.html` is rejected and signed out.
- [ ] Student submits registration request on `student.html` → pending approval gate appears.
- [ ] Admin approves registration → student logs in and submits first profile + photo for approval → admin approves profile → student logs in to access dashboard.
- [ ] Scan student QR on `verify.html` (active vs deactivated status; confirm DOB/phone/email are NOT exposed).
- [ ] Upload a private PDF document as admin → verify student downloads via short-lived signed URL.
- [ ] Test attendance individual + bulk upsert, announcements, profile correction request, support tickets, CSV exports, and permanent deletion on a dummy student account.
