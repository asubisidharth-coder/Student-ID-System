StudentID V30 – QR Verification Centre

Updated verify.html with:
- Responsive verification layout and method tabs
- Camera scanning controls, camera switching, optional torch and fullscreen
- QR image upload and manual token/link verification
- Improved identity result presentation and error handling
- Current-tab session scan history and clear controls
- Back to Admin Dashboard arrow for admin-origin navigation

No database schema or RLS changes were made. Existing public_student_cards lookup and student-photos public URL behavior are retained.

Validation performed: HTML parsed, inline JavaScript syntax checked, ZIP integrity checked. Live camera, Supabase query, torch and fullscreen still require browser/device testing over HTTPS.
